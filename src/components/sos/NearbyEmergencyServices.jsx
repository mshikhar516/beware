import React, { useEffect, useMemo, useState } from 'react';
import { useGeolocation } from '../../hooks/useGeolocation';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

function distanceKm(a, b) {
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function getElementLocation(element) {
  if (Number.isFinite(element.lat) && Number.isFinite(element.lon)) return { lat: element.lat, lng: element.lon };
  if (element.center && Number.isFinite(element.center.lat) && Number.isFinite(element.center.lon)) {
    return { lat: element.center.lat, lng: element.center.lon };
  }
  return null;
}

export default function NearbyEmergencyServices() {
  const { location, error: locationError } = useGeolocation();
  const [places, setPlaces] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!location) return;
    const controller = new AbortController();
    const query = `[out:json][timeout:20];(node[amenity~"^(police|hospital|clinic|doctors|ambulance_station)$"](around:7000,${location.lat},${location.lng});way[amenity~"^(police|hospital|clinic|doctors|ambulance_station)$"](around:7000,${location.lat},${location.lng});relation[amenity~"^(police|hospital|clinic|doctors|ambulance_station)$"](around:7000,${location.lat},${location.lng}););out center tags;`;
    setLoading(true);
    setError('');
    fetch(`${OVERPASS_URL}?data=${encodeURIComponent(query)}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Nearby map directory is temporarily unavailable.');
        return response.json();
      })
      .then((data) => {
        const mapped = (data.elements || []).map((item) => {
          const coords = getElementLocation(item);
          if (!coords) return null;
          const category = item.tags?.amenity || 'service';
          const labels = { police: 'Police station', hospital: 'Hospital', clinic: 'Clinic', doctors: 'Medical centre', ambulance_station: 'Ambulance station' };
          return {
            id: `${item.type}-${item.id}`,
            name: item.tags?.name || labels[category] || 'Emergency service',
            category,
            label: labels[category] || 'Emergency service',
            ...coords,
            distance: distanceKm(location, coords),
          };
        }).filter(Boolean).sort((a, b) => a.distance - b.distance).slice(0, 12);
        setPlaces(mapped);
      })
      .catch((fetchError) => {
        if (fetchError.name !== 'AbortError') setError(fetchError.message || 'Could not load nearby services.');
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [location?.lat, location?.lng]);

  const mapSearch = useMemo(() => location
    ? `https://www.google.com/maps/search/police+station+hospital+near+me/@${location.lat},${location.lng},14z`
    : 'https://www.google.com/maps/search/police+station+hospital+near+me', [location]);

  const card = { background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 };

  return (
    <section style={{ marginTop: 28 }}>
      <h2 style={{ color: 'var(--text)', marginBottom: 8 }}>📍 Nearby emergency facilities</h2>
      <p style={{ color: 'var(--text-secondary)', marginTop: 0, fontSize: 13 }}>
        Facilities are looked up around your device's current GPS location using OpenStreetMap data. Listing a facility does not mean it has been contacted or is currently staffed.
      </p>
      {!location && <p style={{ ...card, color: 'var(--text-secondary)' }}>{locationError || 'Waiting for location permission to find nearby facilities…'}</p>}
      {loading && <p style={{ color: 'var(--text-secondary)' }}>Searching within 7 km…</p>}
      {error && <p style={{ ...card, color: 'var(--text-secondary)' }}>{error}</p>}
      {location && !loading && places.length === 0 && !error && <p style={{ ...card, color: 'var(--text-secondary)' }}>No facilities were returned by the map directory for this area.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 12 }}>
        {places.map((place) => (
          <div key={place.id} style={card}>
            <strong style={{ color: 'var(--text)' }}>{place.category === 'police' ? '👮' : '🏥'} {place.name}</strong>
            <div style={{ color: 'var(--text-secondary)', fontSize: 13, margin: '5px 0 10px' }}>{place.label} · {place.distance.toFixed(1)} km away</div>
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)', fontWeight: 600 }}>Directions</a>
          </div>
        ))}
      </div>
      <a href={mapSearch} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 12, color: 'var(--primary)' }}>Open nearby services in Google Maps ↗</a>
    </section>
  );
}
