import React, { useState } from 'react';
import { useSOS } from '../../hooks/useSOS';
import toast from 'react-hot-toast';
import '../../index.css';
import '../../App.css';

// Official Uttar Pradesh Police 112 contact channels published by UP Police.
// WhatsApp: 7570000100 | SMS: 7233000100 | Emergency call: 112
const UP_POLICE_112_WHATSAPP = '917570000100';
const UP_POLICE_112_SMS = '7233000100';

function normalizeIndianPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length > 10) return digits;
  return '';
}

function makeWhatsAppUrl(phone, message) {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export default function SOSButton() {
  const { triggerSOS, sosActive, deactivateSOS, contacts = [] } = useSOS();
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [shareLinks, setShareLinks] = useState(null);

  const buildAndShowAlert = async (coords, locationNote = '') => {
    const lat = coords?.latitude ?? coords?.lat;
    const lng = coords?.longitude ?? coords?.lng;
    const hasCoordinates = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
    const mapsLink = hasCoordinates ? `https://maps.google.com/?q=${lat},${lng}` : '';
    const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const message = [
      '🚨 BEWARE EMERGENCY ALERT 🚨',
      'I need urgent assistance. Please contact me and arrange help.',
      hasCoordinates ? `My current location: ${mapsLink}` : 'My GPS location could not be retrieved. Please contact me immediately.',
      hasCoordinates ? `Coordinates: ${lat}, ${lng}` : '',
      `Time: ${timestamp} (IST)`,
      'Sent using BeWare.'
    ].filter(Boolean).join('\n\n');

    setAlertMessage(message);
    const contactLinks = contacts
      .map((contact) => ({
        id: contact.id,
        name: contact.name || 'Trusted contact',
        phone: normalizeIndianPhone(contact.phone),
        priority: Number(contact.priority || 0)
      }))
      .filter((contact) => contact.phone)
      .sort((a, b) => b.priority - a.priority)
      .map((contact) => ({ ...contact, url: makeWhatsAppUrl(contact.phone, message) }));

    setShareLinks({
      policeUrl: makeWhatsAppUrl(UP_POLICE_112_WHATSAPP, message),
      smsUrl: `sms:${UP_POLICE_112_SMS}?body=${encodeURIComponent(message)}`,
      contacts: contactLinks,
      hasCoordinates,
      locationNote
    });

    try {
      if (hasCoordinates) {
        localStorage.setItem('saferoute_last_location', JSON.stringify({ lat: Number(lat), lng: Number(lng), savedAt: Date.now() }));
        await triggerSOS({ lat: Number(lat), lng: Number(lng) });
      }
    } catch (error) {
      console.error('SOS activation failed:', error);
    }

    if (hasCoordinates) {
      toast.success('Location captured. Choose UP Police 112 and/or a trusted contact below to share the alert.');
    } else {
      toast.error('GPS location unavailable. You can still send an SOS message and call 112.');
    }
  };

  const handleSOS = () => {
    if (sosActive) {
      deactivateSOS();
      toast.success('SOS mode stopped on this device. Messages already sent are not cancelled.');
      return;
    }

    setShareLinks(null);
    setAlertMessage('');
    setRequestingLocation(true);

    if (!navigator.geolocation) {
      setRequestingLocation(false);
      buildAndShowAlert(null, 'This browser does not support geolocation.');
      return;
    }

    // Use a normal-accuracy request with a short timeout to avoid a long LOCATING state.
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        setRequestingLocation(false);
        await buildAndShowAlert(position.coords);
      },
      async (error) => {
        console.warn('Geolocation failed:', error);
        setRequestingLocation(false);
        // Try the last known app location before falling back to a location-less alert.
        const cached = localStorage.getItem('saferoute_last_location');
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            if (Number.isFinite(Number(parsed.lat)) && Number.isFinite(Number(parsed.lng))) {
              await buildAndShowAlert(parsed, 'Using the last saved location; verify it before relying on it.');
              return;
            }
          } catch (_) {
            // Ignore invalid cached coordinates.
          }
        }
        const reason = error.code === 1
          ? 'Location permission was denied.'
          : error.code === 3
            ? 'Location request timed out.'
            : 'Current location is unavailable.';
        await buildAndShowAlert(null, reason);
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <button
        className={`sos-button ${sosActive ? 'active' : ''}`}
        onClick={handleSOS}
        disabled={requestingLocation}
        aria-label={sosActive ? 'Stop SOS mode' : 'Activate emergency SOS'}
        style={{
          background: sosActive ? 'linear-gradient(135deg,#6c757d,#495057)' : 'linear-gradient(135deg,#ff1744,#d50000)',
          color: 'white', border: '3px solid rgba(255,255,255,0.3)', borderRadius: '50%',
          width: '85px', height: '85px', fontWeight: '800', fontSize: '18px',
          boxShadow: '0 0 30px rgba(255,23,68,0.5)', cursor: requestingLocation ? 'wait' : 'pointer',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          transition: 'all 0.3s ease', opacity: requestingLocation ? 0.7 : 1
        }}
      >
        <span style={{ fontSize: '24px' }}>🚨</span>
        <span style={{ fontSize: '13px', fontWeight: 700, letterSpacing: '1px' }}>
          {requestingLocation ? 'LOCATING' : sosActive ? 'STOP' : 'SOS'}
        </span>
      </button>

      {shareLinks && (
        <div style={{ width: 'min(340px, 90vw)', padding: 14, borderRadius: 14, background: 'var(--card-bg, #1e293b)', border: '1px solid var(--border, #475569)', color: 'var(--text, #fff)', textAlign: 'left' }}>
          <strong style={{ display: 'block', marginBottom: 8 }}>SOS message ready</strong>
          <p style={{ fontSize: 12, lineHeight: 1.5, margin: '0 0 10px', color: 'var(--text-secondary, #cbd5e1)' }}>
            {shareLinks.hasCoordinates ? 'Your coordinates are included.' : `${shareLinks.locationNote || 'Location unavailable'} The message can still be sent without coordinates.`}
            {' '}WhatsApp opens a pre-filled message; you must press Send in WhatsApp.
          </p>
          <a href={shareLinks.policeUrl} target="_blank" rel="noopener noreferrer" style={actionLinkStyle('#15803d')}>
            Send to UP Police 112 WhatsApp
          </a>
          <a href={shareLinks.smsUrl} style={actionLinkStyle('#1d4ed8')}>
            Send SMS to UP 112
          </a>
          <a href="tel:112" style={actionLinkStyle('#b91c1c')}>
            Call emergency number 112
          </a>
          {shareLinks.contacts.length > 0 && (
            <>
              <strong style={{ display: 'block', margin: '12px 0 7px', fontSize: 13 }}>Trusted contacts</strong>
              {shareLinks.contacts.map((contact) => (
                <a key={contact.id || contact.phone} href={contact.url} target="_blank" rel="noopener noreferrer" style={actionLinkStyle('#334155')}>
                  WhatsApp {contact.name}{contact.priority ? ' (High priority)' : ''}
                </a>
              ))}
            </>
          )}
          <button type="button" onClick={() => { navigator.clipboard?.writeText(alertMessage).then(() => toast.success('SOS message copied.')).catch(() => toast.error('Could not copy message.')); }} style={{ ...actionLinkStyle('transparent'), border: '1px solid var(--border, #64748b)', color: 'var(--text, #fff)', cursor: 'pointer' }}>
            Copy emergency message
          </button>
        </div>
      )}
    </div>
  );
}

function actionLinkStyle(background) {
  return {
    display: 'block', width: '100%', boxSizing: 'border-box', padding: '10px 12px',
    marginTop: 7, borderRadius: 9, background, color: '#fff', textAlign: 'center',
    textDecoration: 'none', fontSize: 13, fontWeight: 700
  };
}
