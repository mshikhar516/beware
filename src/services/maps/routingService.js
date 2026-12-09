const OSRM_BASE = 'https://router.project-osrm.org';
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';
const MAPBOX_DIRECTIONS_URL = 'https://api.mapbox.com/directions/v5/mapbox';

const PROFILE_MAP = {
  walking: 'foot',
  driving: 'car',
  cycling: 'bike'
};

const SEVERITY_WEIGHTS = {
  high: 1.5,
  danger: 1.5,
  urgent: 1.5,
  medium: 1.0,
  low: 0.6,
  unverified: 0.8
};

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(Δφ / 2) ** 2 +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeCoord(c) {
  if (!c) return null;
  const lat = Number(c.lat ?? c.latitude ?? (Array.isArray(c) ? c[1] : NaN));
  const lng = Number(c.lng ?? c.lon ?? c.longitude ?? (Array.isArray(c) ? c[0] : NaN));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

async function fetchRoute(coordsArray, mode = 'walking') {
  const validCoords = coordsArray.map(normalizeCoord).filter(Boolean);
  if (validCoords.length < 2) {
    throw new Error('At least 2 valid coordinates required for routing');
  }

  const profile = PROFILE_MAP[mode] || 'foot';
  const coordsStr = validCoords.map(c => `${c.lng},${c.lat}`).join(';');
  const url = `${OSRM_BASE}/route/v1/${profile}/${coordsStr}?overview=full&geometries=geojson&steps=true&alternatives=true`;
  
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OSRM routing failed with status ${res.status}`);
  const data = await res.json();
  if (data.code !== 'Ok' || !data.routes?.length) {
    throw new Error(data.message || 'No route found between coordinates');
  }
  return data.routes;
}

// Evaluates a route against danger zones using distance and severity weighting
function scoreRoute(route, dangerZones = []) {
  const rawCoords = route?.geometry?.coordinates;
  if (!rawCoords || !rawCoords.length || !dangerZones.length) {
    return { score: 100, nearZones: [], totalPenalty: 0 };
  }

  let totalPenalty = 0;
  const nearZones = [];
  const seenIds = new Set();

  rawCoords.forEach(c => {
    // GeoJSON coordinates are [longitude, latitude]
    const pLng = c[0];
    const pLat = c[1];

    dangerZones.forEach(zone => {
      const zLat = Number(zone.latitude ?? zone.lat);
      const zLng = Number(zone.longitude ?? zone.lng);
      if (!Number.isFinite(zLat) || !Number.isFinite(zLng)) return;

      const dist = calculateDistance(pLat, pLng, zLat, zLng);
      // Penalize incidents within a 400m radius
      if (dist < 400) {
        const proximityFactor = Math.max(0, 1 - dist / 400); // 1 = right at hazard, 0 = at 400m
        const severityMultiplier = SEVERITY_WEIGHTS[zone.severity] || 1.0;
        totalPenalty += proximityFactor * severityMultiplier;

        const zoneId = zone.id || `${zLat}-${zLng}`;
        if (!seenIds.has(zoneId)) {
          nearZones.push({ ...zone, distanceMeters: Math.round(dist) });
          seenIds.add(zoneId);
        }
      }
    });
  });

  // Normalize by number of coordinate samples
  const densityRisk = rawCoords.length > 0 ? (totalPenalty / rawCoords.length) * 15 : 0;
  const rawScore = 100 - (nearZones.length * 8 + densityRisk);
  const score = Math.max(10, Math.min(100, Math.round(rawScore)));

  return { score, nearZones, totalPenalty };
}

// Fetch traffic congestion penalty from Mapbox only if token & mode are driving
async function getTrafficPenalty(routeCoords, mode = 'walking') {
  if (!MAPBOX_TOKEN || mode !== 'driving' || !routeCoords || routeCoords.length < 2) {
    return 1;
  }
  
  // Sample up to 25 coordinates to comply with Mapbox directions coordinate limit
  const step = Math.max(1, Math.floor(routeCoords.length / 24));
  const sampled = [];
  for (let i = 0; i < routeCoords.length; i += step) {
    sampled.push(routeCoords[i]);
  }
  if (sampled[sampled.length - 1] !== routeCoords[routeCoords.length - 1]) {
    sampled.push(routeCoords[routeCoords.length - 1]);
  }

  const coordsStr = sampled.map(c => `${c[0]},${c[1]}`).join(';');
  const url = `${MAPBOX_DIRECTIONS_URL}/driving-traffic/${coordsStr}?geometries=geojson&access_token=${MAPBOX_TOKEN}&annotations=congestion`;
  
  try {
    const res = await fetch(url);
    if (!res.ok) return 1;
    const data = await res.json();
    if (!data.routes || !data.routes[0]) return 1;
    
    const legs = data.routes[0].legs || [];
    let totalCongestion = 0;
    let segments = 0;
    
    legs.forEach(leg => {
      leg.annotation?.congestion?.forEach(level => {
        const weight = level === 'severe' ? 2 : level === 'heavy' ? 1.5 : level === 'moderate' ? 1.2 : 1;
        totalCongestion += weight;
        segments++;
      });
    });
    return segments ? totalCongestion / segments : 1;
  } catch (e) {
    console.warn('Mapbox traffic check skipped or failed:', e);
    return 1;
  }
}

function getAvoidWaypoint(zone, routeStart, routeEnd) {
  const dx = routeEnd.lng - routeStart.lng;
  const dy = routeEnd.lat - routeStart.lat;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const perpX = -dy / len;
  const perpY = dx / len;
  const offset = 0.005; // ~350m detour offset
  const zLat = Number(zone.latitude ?? zone.lat);
  const zLng = Number(zone.longitude ?? zone.lng);
  return {
    lat: zLat + perpY * offset,
    lng: zLng + perpX * offset
  };
}

export async function getSafeRoute(
  startCoords,
  endCoords,
  mode = 'walking',
  dangerZones = [],
  applyTraffic = false
) {
  const normStart = normalizeCoord(startCoords);
  const normEnd = normalizeCoord(endCoords);

  if (!normStart || !normEnd) {
    throw new Error('Valid starting and destination coordinates are required.');
  }

  // Filter valid danger zones with numeric lat/lng
  const validZones = (dangerZones || []).filter(z => {
    const lat = Number(z.latitude ?? z.lat);
    const lng = Number(z.longitude ?? z.lng);
    return Number.isFinite(lat) && Number.isFinite(lng);
  });

  async function computeFinalScore(route) {
    const { score: dangerScore, nearZones } = scoreRoute(route, validZones);
    let trafficPenalty = 1;
    if (applyTraffic && MAPBOX_TOKEN) {
      trafficPenalty = await getTrafficPenalty(route.geometry.coordinates, mode);
    }
    const finalScore = Math.min(100, Math.max(10, Math.round(dangerScore / trafficPenalty)));
    return {
      finalScore,
      dangerScore,
      nearZones,
      trafficPenalty
    };
  }

  // Step 1: Retrieve available routes from OSRM
  let routes = await fetchRoute([normStart, normEnd], mode);
  let best = null;
  let bestScore = -1;
  let bestNearZones = [];
  let bestTrafficPenalty = 1;

  for (const r of routes) {
    const { finalScore, nearZones, trafficPenalty } = await computeFinalScore(r);
    if (finalScore > bestScore) {
      bestScore = finalScore;
      best = r;
      bestNearZones = nearZones;
      bestTrafficPenalty = trafficPenalty;
    }
  }

  // Step 2: If the best route traverses a high-risk zone (score < 65) and near zones exist, try detour waypoint
  if (bestScore < 65 && bestNearZones.length > 0) {
    const avoidZone = bestNearZones[0];
    const waypoint = getAvoidWaypoint(avoidZone, normStart, normEnd);
    try {
      const viaRoutes = await fetchRoute([normStart, waypoint, normEnd], mode);
      if (viaRoutes?.length) {
        let viaBest = null;
        let viaBestScore = -1;
        let viaBestNear = [];

        for (const r of viaRoutes) {
          const { finalScore, nearZones } = await computeFinalScore(r);
          if (finalScore > viaBestScore) {
            viaBestScore = finalScore;
            viaBest = r;
            viaBestNear = nearZones;
          }
        }

        if (viaBestScore > bestScore) {
          best = viaBest;
          bestScore = viaBestScore;
          bestNearZones = viaBestNear;
        }
      }
    } catch (e) {
      console.warn('Detour route generation skipped:', e);
    }
  }

  const selectedRoute = best || routes[0];
  const distanceKm = selectedRoute.distance ? (selectedRoute.distance / 1000).toFixed(1) : null;
  const durationMins = selectedRoute.duration ? Math.round(selectedRoute.duration / 60) : null;

  return {
    route: selectedRoute,
    safetyScore: bestScore >= 0 ? bestScore : 100,
    allRoutes: routes,
    distanceKm,
    durationMins,
    mode,
    nearDangerZones: bestNearZones,
    details: {
      nearbyCount: bestNearZones.length,
      trafficPenalty: bestTrafficPenalty,
      hasLiveTraffic: applyTraffic && Boolean(MAPBOX_TOKEN) && mode === 'driving'
    }
  };
}
