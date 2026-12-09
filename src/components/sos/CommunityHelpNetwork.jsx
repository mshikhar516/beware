import React, { useEffect, useMemo, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { helpNetworkService } from '../../services/api/helpNetworkService';
import { isSupabaseConfigured } from '../../services/api/supabase';

const HELPERS_KEY = 'beware_community_helpers_local';
const REQUESTS_KEY = 'beware_community_requests_local';

const skills = [
  { id: 'first_aid', label: 'First aid' },
  { id: 'safe_escort', label: 'Safe escort' },
  { id: 'roadside', label: 'Roadside help' },
  { id: 'medical', label: 'Medical support' },
];

const readList = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

function distanceKm(a, b) {
  if (!a || !b || a.lat == null || a.lng == null || b.lat == null || b.lng == null) return Infinity;
  const rad = (n) => (n * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function captureLocation(totalTimeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    if (!navigator || !navigator.geolocation) {
      return reject(new Error('This browser does not support location services.'));
    }

    let settled = false;
    const globalTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Location request timed out. Please check your GPS signal and try again.'));
      }
    }, totalTimeoutMs);

    const onFinish = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(globalTimer);
      fn(arg);
    };

    const tryGetPosition = (highAccuracy, isRetry = false) => {
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (settled) return;
            if (
              !pos ||
              !pos.coords ||
              typeof pos.coords.latitude !== 'number' ||
              typeof pos.coords.longitude !== 'number' ||
              isNaN(pos.coords.latitude) ||
              isNaN(pos.coords.longitude)
            ) {
              return onFinish(reject, new Error('Invalid GPS coordinates received.'));
            }
            onFinish(resolve, {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            });
          },
          (err) => {
            if (settled) return;
            if (!isRetry && highAccuracy && err && (err.code === 2 || err.code === 3)) {
              tryGetPosition(false, true);
              return;
            }
            let msg = 'Could not get your current location. Please try again.';
            if (err) {
              switch (err.code) {
                case 1:
                  msg = 'Location permission denied. Please allow location access to use community assistance.';
                  break;
                case 2:
                  msg = 'GPS location unavailable. Please check your device location settings.';
                  break;
                case 3:
                  msg = 'Location request timed out. Please try again.';
                  break;
                default:
                  if (err.message) msg = err.message;
              }
            }
            onFinish(reject, new Error(msg));
          },
          { enableHighAccuracy: highAccuracy, timeout: highAccuracy ? 6000 : 8000, maximumAge: 60000 }
        );
      } catch (e) {
        if (!isRetry && highAccuracy) {
          tryGetPosition(false, true);
          return;
        }
        onFinish(reject, new Error(e?.message || 'Failed to request location.'));
      }
    };

    tryGetPosition(true, false);
  });
}

function getDeviceId() {
  let id = localStorage.getItem('beware_demo_device_id');
  if (!id) {
    id = `device_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    localStorage.setItem('beware_demo_device_id', id);
  }
  return id;
}

export default function CommunityHelpNetwork() {
  const { user, profile, openAuthModal } = useAuth();
  const isCloudActive = isSupabaseConfigured();
  const deviceId = useMemo(() => getDeviceId(), []);
  const currentUserId = user && !user.isGuest ? user.id : deviceId;

  const [helpers, setHelpers] = useState(() => readList(HELPERS_KEY));
  const [requests, setRequests] = useState(() => readList(REQUESTS_KEY));
  const [location, setLocation] = useState(null);
  const [manualLocationOpen, setManualLocationOpen] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [name, setName] = useState(profile?.full_name || 'Community volunteer');
  const [selectedSkills, setSelectedSkills] = useState(['first_aid']);
  const [radius, setRadius] = useState(3);
  const [requestType, setRequestType] = useState('Need assistance');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyStatus, setBusyStatus] = useState('');

  // Synchronize name with profile when authenticated user profile loads
  useEffect(() => {
    if (profile?.full_name) {
      setName(profile.full_name);
    }
  }, [profile?.full_name]);

  // Load and subscribe to Supabase Realtime when cloud is active
  useEffect(() => {
    let unsubHelpers = () => {};
    let unsubRequests = () => {};

    if (isCloudActive) {
      // 1. Fetch initial live data
      helpNetworkService.fetchVolunteerAvailability().then((data) => {
        if (Array.isArray(data)) {
          const mapped = data.map((item) => ({
            id: item.user_id,
            uid: item.user_id,
            name: item.name,
            skills: item.skills || [],
            location: { lat: item.latitude, lng: item.longitude },
            radiusKm: item.radius_km,
            available: item.available,
            updatedAt: item.updated_at,
          }));
          setHelpers(mapped);
          localStorage.setItem(HELPERS_KEY, JSON.stringify(mapped));
        }
      });

      helpNetworkService.fetchHelpRequests().then((data) => {
        if (Array.isArray(data)) {
          const mapped = data.map((item) => ({
            id: item.id,
            requesterUid: item.user_id,
            requesterName: item.requester_name,
            type: item.type,
            notes: item.description,
            location: { lat: item.latitude, lng: item.longitude },
            status: item.status,
            responderUid: item.responder_id,
            responderName: item.responder_name,
            createdAt: item.created_at,
          }));
          setRequests(mapped);
          localStorage.setItem(REQUESTS_KEY, JSON.stringify(mapped));
        }
      });

      // 2. Subscribe to realtime updates for volunteers
      unsubHelpers = helpNetworkService.subscribeVolunteerAvailability((payload) => {
        const { eventType, new: newRec } = payload;
        if (eventType === 'INSERT' || eventType === 'UPDATE') {
          setHelpers((prev) => {
            const mapped = {
              id: newRec.user_id,
              uid: newRec.user_id,
              name: newRec.name,
              skills: newRec.skills || [],
              location: { lat: newRec.latitude, lng: newRec.longitude },
              radiusKm: newRec.radius_km,
              available: newRec.available,
              updatedAt: newRec.updated_at,
            };
            if (!newRec.available) {
              return prev.filter((h) => h.id !== newRec.user_id && h.uid !== newRec.user_id);
            }
            return [mapped, ...prev.filter((h) => h.id !== newRec.user_id && h.uid !== newRec.user_id)];
          });
        } else if (eventType === 'DELETE') {
          setHelpers((prev) => prev.filter((h) => h.id !== payload.old?.user_id && h.uid !== payload.old?.user_id));
        }
      });

      // 3. Subscribe to realtime updates for help requests
      unsubRequests = helpNetworkService.subscribeHelpRequests((payload) => {
        const { eventType, new: newRec, old: oldRec } = payload;
        if (eventType === 'INSERT') {
          const fresh = {
            id: newRec.id,
            requesterUid: newRec.user_id,
            requesterName: newRec.requester_name,
            type: newRec.type,
            notes: newRec.description,
            location: { lat: newRec.latitude, lng: newRec.longitude },
            status: newRec.status,
            responderUid: newRec.responder_id,
            responderName: newRec.responder_name,
            createdAt: newRec.created_at,
          };
          setRequests((prev) => [fresh, ...prev.filter((r) => r.id !== fresh.id)]);
        } else if (eventType === 'UPDATE') {
          setRequests((prev) =>
            prev.map((r) =>
              r.id === newRec.id
                ? {
                    ...r,
                    status: newRec.status,
                    responderUid: newRec.responder_id,
                    responderName: newRec.responder_name,
                  }
                : r
            )
          );
        } else if (eventType === 'DELETE') {
          setRequests((prev) => prev.filter((r) => r.id !== oldRec.id));
        }
      });
    }

    return () => {
      unsubHelpers();
      unsubRequests();
    };
  }, [isCloudActive]);

  // Persist locally for offline demo mode
  useEffect(() => {
    if (!isCloudActive) {
      localStorage.setItem(HELPERS_KEY, JSON.stringify(helpers));
    }
  }, [helpers, isCloudActive]);

  useEffect(() => {
    if (!isCloudActive) {
      localStorage.setItem(REQUESTS_KEY, JSON.stringify(requests));
    }
  }, [requests, isCloudActive]);

  const myHelper = helpers.find(
    (helper) =>
      helper.id === currentUserId ||
      helper.uid === currentUserId ||
      helper.deviceId === deviceId
  );

  const nearbyHelpers = useMemo(() => {
    if (!location) return [];
    return helpers
      .filter(
        (h) =>
          h.available &&
          h.id !== currentUserId &&
          h.uid !== currentUserId &&
          h.deviceId !== deviceId &&
          h.location
      )
      .map((h) => ({ ...h, distance: distanceKm(location, h.location) }))
      .filter((h) => Number.isFinite(h.distance) && h.distance <= radius)
      .sort((a, b) => a.distance - b.distance);
  }, [helpers, location, radius, currentUserId, deviceId]);

  const toggleSkill = (skill) => {
    setSelectedSkills((current) =>
      current.includes(skill) ? current.filter((x) => x !== skill) : [...current, skill]
    );
  };

  const handleManualLocationSubmit = () => {
    const lat = parseFloat(manualLat);
    const lng = parseFloat(manualLng);
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      toast.error('Please enter valid coordinates (Latitude -90 to 90, Longitude -180 to 180).');
      return;
    }
    const coords = { lat, lng };
    setLocation(coords);
    setManualLocationOpen(false);
    toast.success(`Location set manually: ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
  };

  // Get coordinates with manual fallback prompt
  const getCoordinates = async () => {
    if (location) return location;
    try {
      const coords = await captureLocation();
      setLocation(coords);
      return coords;
    } catch (err) {
      setManualLocationOpen(true);
      throw new Error(`${err.message} You can also enter coordinates manually below.`);
    }
  };

  const becomeHelper = async () => {
    if (!selectedSkills.length) {
      return toast.error('Choose at least one type of assistance.');
    }

    if (isCloudActive && (!user || user.isGuest)) {
      toast('Please sign in or create an account to share availability with other users.', { icon: '🔐' });
      openAuthModal();
      return;
    }

    setBusy(true);
    setBusyStatus('Getting location…');
    try {
      const coords = await getCoordinates();

      setBusyStatus('Saving availability…');
      const volunteerName = (name || profile?.full_name || 'Community volunteer').trim();

      if (isCloudActive && user && !user.isGuest) {
        await helpNetworkService.upsertVolunteerAvailability({
          user_id: user.id,
          name: volunteerName,
          skills: selectedSkills,
          latitude: coords.lat,
          longitude: coords.lng,
          radius_km: radius,
        });
        toast.success('You are now visible to other nearby BeWare users in real time!');
      } else {
        const local = {
          id: deviceId,
          uid: deviceId,
          deviceId,
          name: volunteerName,
          skills: selectedSkills,
          location: coords,
          radiusKm: Number(radius),
          available: true,
          updatedAt: new Date().toISOString(),
        };
        setHelpers((current) => [local, ...current.filter((x) => x.id !== deviceId && x.deviceId !== deviceId)]);
        toast.success('Volunteer availability saved (standalone demo mode).');
      }
    } catch (error) {
      toast.error(error.message || 'Could not update availability.');
    } finally {
      setBusy(false);
      setBusyStatus('');
    }
  };

  const stopHelping = async () => {
    setBusy(true);
    setBusyStatus('Updating…');
    try {
      if (isCloudActive && user && !user.isGuest) {
        await helpNetworkService.setVolunteerAvailability(user.id, false);
      }
      setHelpers((current) =>
        current.map((h) =>
          h.id === currentUserId || h.uid === currentUserId || h.deviceId === deviceId
            ? { ...h, available: false }
            : h
        )
      );
      toast.success('Your volunteer availability is now off.');
    } catch (error) {
      toast.error(error.message || 'Could not update availability.');
    } finally {
      setBusy(false);
      setBusyStatus('');
    }
  };

  const createRequest = async () => {
    if (isCloudActive && (!user || user.isGuest)) {
      toast('Please sign in to send help requests to the community.', { icon: '🔐' });
      openAuthModal();
      return;
    }

    setBusy(true);
    setBusyStatus('Getting location…');
    try {
      const coords = await getCoordinates();

      setBusyStatus('Sharing request…');
      const requesterName = (profile?.full_name || name || 'Community member').trim();

      if (isCloudActive && user && !user.isGuest) {
        await helpNetworkService.createHelpRequest({
          user_id: user.id,
          requester_name: requesterName,
          type: requestType,
          description: notes.trim(),
          latitude: coords.lat,
          longitude: coords.lng,
        });
        toast.success('Help request shared with the BeWare community!');
      } else {
        const localRequest = {
          id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          requesterUid: deviceId,
          requesterDeviceId: deviceId,
          requesterName,
          type: requestType,
          notes: notes.trim(),
          location: coords,
          createdAt: new Date().toISOString(),
          status: 'open',
        };
        setRequests((current) => [localRequest, ...current]);
        toast.success('Help request saved (standalone demo mode).');
      }
      setNotes('');
    } catch (error) {
      toast.error(error.message || 'Could not create help request.');
    } finally {
      setBusy(false);
      setBusyStatus('');
    }
  };

  const respondToRequest = async (request) => {
    if (isCloudActive && (!user || user.isGuest)) {
      toast('Please sign in to accept community help requests.', { icon: '🔐' });
      openAuthModal();
      return;
    }

    try {
      const responderName = profile?.full_name || name || 'Community volunteer';
      if (isCloudActive && user && !user.isGuest) {
        await helpNetworkService.acceptHelpRequest(request.id, user.id, responderName);
        toast.success(`You accepted ${request.requesterName || 'user'}'s request! Coordinate via safe channels.`);
      } else {
        setRequests((current) =>
          current.map((r) =>
            r.id === request.id ? { ...r, status: 'accepted', responderUid: deviceId, responderName } : r
          )
        );
        toast.success('Your response has been recorded (demo mode).');
      }
    } catch (error) {
      toast.error(error.message || 'Could not accept help request.');
    }
  };

  const cancelMyRequest = async (requestId) => {
    try {
      if (isCloudActive && user && !user.isGuest) {
        await helpNetworkService.cancelHelpRequest(requestId);
        toast.success('Help request cancelled.');
      } else {
        setRequests((current) =>
          current.map((r) => (r.id === requestId ? { ...r, status: 'cancelled' } : r))
        );
        toast.success('Request cancelled.');
      }
    } catch (error) {
      toast.error(error.message || 'Could not cancel request.');
    }
  };

  const card = {
    background: 'var(--card-bg)',
    border: '1px solid var(--border)',
    borderRadius: 14,
    padding: 16,
    color: 'var(--text)',
  };
  const button = {
    border: 0,
    borderRadius: 9,
    padding: '10px 14px',
    fontWeight: 700,
    cursor: 'pointer',
  };

  return (
    <section style={{ marginTop: 28, ...card }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: '0 0 5px' }}>🤝 Community help network</h2>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
            Opt-in volunteers can offer first aid, safe escort or roadside support.
          </p>
        </div>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: isCloudActive ? '#166534' : '#b45309',
            background: isCloudActive ? '#dcfce7' : '#fef3c7',
            padding: '6px 9px',
            borderRadius: 20,
          }}
        >
          {isCloudActive ? '⚡ MULTI-USER LIVE (SUPABASE)' : 'LOCAL DEMO MODE'}
        </span>
      </div>

      {!isCloudActive && (
        <p style={noticeStyle}>
          <strong>Standalone Demo Mode:</strong> Data is currently stored in this browser. To enable genuine multi-user sync across different phones and laptops, provide your Supabase credentials in <code>.env</code>.
        </p>
      )}

      {/* Manual GPS fallback panel if GPS times out or is denied */}
      {manualLocationOpen && (
        <div style={{ margin: '14px 0', padding: 12, borderRadius: 10, background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>📍 Manual Location Entry (GPS Fallback)</div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 8px' }}>
            If device GPS is slow or unavailable, enter your latitude and longitude manually:
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="number"
              step="any"
              placeholder="Latitude (e.g. 28.6139)"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
              style={{ ...inputStyle, width: '170px', margin: 0 }}
            />
            <input
              type="number"
              step="any"
              placeholder="Longitude (e.g. 77.2090)"
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
              style={{ ...inputStyle, width: '170px', margin: 0 }}
            />
            <button
              onClick={handleManualLocationSubmit}
              style={{ ...button, background: '#2563eb', color: '#fff', padding: '9px 14px' }}
            >
              Set Location
            </button>
            <button
              onClick={() => setManualLocationOpen(false)}
              style={{ ...button, background: 'var(--border)', color: 'var(--text)', padding: '9px 12px' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(250px,1fr))', gap: 14, marginTop: 16 }}>
        {/* Volunteer panel */}
        <div style={panelStyle}>
          <h3 style={{ marginTop: 0 }}>Offer help</h3>
          <label style={labelStyle}>Display name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            style={inputStyle}
          />
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>What can you help with?</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
            {skills.map((s) => (
              <label key={s.id} style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={selectedSkills.includes(s.id)}
                  onChange={() => toggleSkill(s.id)}
                />
                {s.label}
              </label>
            ))}
          </div>
          <label style={{ ...labelStyle, marginTop: 12 }}>Your availability radius</label>
          <select value={radius} onChange={(e) => setRadius(Number(e.target.value))} style={inputStyle}>
            <option value={1}>1 km</option>
            <option value={3}>3 km</option>
            <option value={5}>5 km</option>
            <option value={10}>10 km</option>
          </select>
          <button
            disabled={busy}
            onClick={becomeHelper}
            style={{ ...button, background: '#15803d', color: '#fff', width: '100%', marginTop: 10 }}
          >
            {busy
              ? (busyStatus || 'Getting location…')
              : myHelper?.available
              ? 'Refresh my availability'
              : 'I can help nearby'}
          </button>
          {myHelper?.available && (
            <button
              disabled={busy}
              onClick={stopHelping}
              style={{ ...button, background: 'var(--border)', color: 'var(--text)', width: '100%', marginTop: 7 }}
            >
              Turn off availability
            </button>
          )}
          <p style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            Your approximate coordinates are shared with authenticated BeWare users only while availability is turned ON. Turn availability off when you finish.
          </p>
        </div>

        {/* Request assistance panel */}
        <div style={panelStyle}>
          <h3 style={{ marginTop: 0 }}>Request assistance</h3>
          <label style={labelStyle}>Type of help</label>
          <select value={requestType} onChange={(e) => setRequestType(e.target.value)} style={inputStyle}>
            <option>Need assistance</option>
            <option>First aid needed</option>
            <option>Safe escort requested</option>
            <option>Roadside breakdown</option>
            <option>Medical support</option>
          </select>
          <label style={{ ...labelStyle, marginTop: 10 }}>Additional details (optional)</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={240}
            rows={3}
            placeholder="Briefly describe what help you need"
            style={{ ...inputStyle, resize: 'vertical' }}
          />
          <button
            disabled={busy}
            onClick={createRequest}
            style={{ ...button, background: '#1d4ed8', color: '#fff', width: '100%', marginTop: 10 }}
          >
            {busy ? (busyStatus || 'Getting location…') : 'Request nearby help'}
          </button>
          <p style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            Requests notify nearby available volunteers in real time. For immediate danger, call 112 and use official police/ambulance services.
          </p>
        </div>
      </div>

      {/* Nearby volunteers list */}
      <div style={{ marginTop: 18 }}>
        <h3 style={{ marginBottom: 8 }}>Nearby available volunteers</h3>
        {!location && (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
            Share your location through either action above to calculate distances to nearby volunteers.
          </p>
        )}
        {location && nearbyHelpers.length === 0 && (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
            No other available volunteers found within {radius} km at this moment.
          </p>
        )}
        {nearbyHelpers.map((h) => (
          <div
            key={h.uid || h.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 10,
              alignItems: 'center',
              padding: '10px 0',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <div>
              <strong>{h.name}</strong>
              <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                {(h.skills || []).map((x) => skills.find((s) => s.id === x)?.label || x).join(' · ')}
              </div>
            </div>
            <span style={{ fontSize: 12, whiteSpace: 'nowrap', fontWeight: 600, color: 'var(--primary)' }}>
              {h.distance.toFixed(1)} km away
            </span>
          </div>
        ))}
      </div>

      {/* Community help requests list */}
      <div style={{ marginTop: 18 }}>
        <h3 style={{ marginBottom: 8 }}>Recent community help requests</h3>
        {requests.length === 0 && (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>No active community help requests.</p>
        )}
        {requests.slice(0, 8).map((r) => {
          const isMine = r.requesterUid === currentUserId;
          return (
            <div
              key={r.id}
              style={{
                padding: 12,
                marginTop: 8,
                borderRadius: 10,
                background: 'var(--bg)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <div>
                  <strong>{r.type}</strong>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginLeft: 8 }}>
                    by {r.requesterName || 'Community member'} {isMine && '(You)'}
                  </span>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '3px 8px',
                    borderRadius: 10,
                    background: r.status === 'open' ? '#fef3c7' : r.status === 'accepted' ? '#dcfce7' : '#f1f5f9',
                    color: r.status === 'open' ? '#b45309' : r.status === 'accepted' ? '#166534' : '#64748b',
                  }}
                >
                  {r.status}
                </span>
              </div>

              {r.notes && <p style={{ margin: '6px 0', fontSize: 13, color: 'var(--text)' }}>{r.notes}</p>}

              {r.status === 'accepted' && r.responderName && (
                <p style={{ margin: '4px 0', fontSize: 12, color: '#166534', fontWeight: 600 }}>
                  🤝 Responder: {r.responderName}
                </p>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, flexWrap: 'wrap', gap: 6 }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
                  {r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : 'Just now'}
                </span>

                <div style={{ display: 'flex', gap: 6 }}>
                  {r.status === 'open' && !isMine && (
                    <button
                      onClick={() => respondToRequest(r)}
                      style={{ ...button, background: '#15803d', color: '#fff', padding: '6px 12px', fontSize: 11 }}
                    >
                      Accept request
                    </button>
                  )}
                  {isMine && r.status === 'open' && (
                    <button
                      onClick={() => cancelMyRequest(r.id)}
                      style={{ ...button, background: '#ef4444', color: '#fff', padding: '6px 10px', fontSize: 11 }}
                    >
                      Cancel request
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p
        style={{
          margin: '16px 0 0',
          padding: 10,
          borderRadius: 9,
          background: 'rgba(245,158,11,.10)',
          color: 'var(--text-secondary)',
          fontSize: 11,
          lineHeight: 1.5,
        }}
      >
        <strong>Safety:</strong> This is a community coordination feature, not an official emergency dispatch service. Authenticated accounts allow real-time mutual aid between nearby users. In any life-threatening emergency, always call 112 directly.
      </p>
    </section>
  );
}

const labelStyle = { display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 5 };
const inputStyle = { width: '100%', boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 10px', background: 'var(--card-bg)', color: 'var(--text)' };
const panelStyle = { background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 };
const noticeStyle = { fontSize: 12, color: 'var(--text-secondary)', background: 'rgba(245,158,11,.10)', padding: 10, borderRadius: 8, marginTop: 10 };
