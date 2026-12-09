import React from 'react';
import BottomSheet from '../ui/BottomSheet';
import toast from 'react-hot-toast';

// Official Uttar Pradesh Police 112 channels
const UP_POLICE_112_WHATSAPP = '917570000100';
const UP_POLICE_112_SMS = '7233000100';

export default function EmergencyModal({ isOpen, onClose, location }) {
  const lat = location?.latitude ?? location?.lat;
  const lng = location?.longitude ?? location?.lng;
  const hasCoordinates = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  const mapsLink = hasCoordinates ? `https://maps.google.com/?q=${lat},${lng}` : '';
  const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  const alertMessage = [
    '🚨 BEWARE EMERGENCY ALERT 🚨',
    'I need urgent assistance. Please contact me and arrange help.',
    hasCoordinates ? `My current location: ${mapsLink}` : 'My GPS location could not be retrieved. Please contact me immediately.',
    hasCoordinates ? `Coordinates: ${lat}, ${lng}` : '',
    `Time: ${timestamp} (IST)`,
    'Prepared via BeWare emergency system.'
  ].filter(Boolean).join('\n\n');

  const callEmergency = () => {
    window.location.href = 'tel:112';
    toast.success('Initiating phone call to emergency number 112...');
  };

  const openPoliceWhatsApp = () => {
    const url = `https://wa.me/${UP_POLICE_112_WHATSAPP}?text=${encodeURIComponent(alertMessage)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    toast.success('Opening UP Police 112 WhatsApp chat. Review and press send.');
  };

  const openPoliceSMS = () => {
    const url = `sms:${UP_POLICE_112_SMS}?body=${encodeURIComponent(alertMessage)}`;
    window.location.href = url;
    toast.success('Opening SMS app with UP Police 112 pre-filled.');
  };

  const shareGeneral = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: '🚨 EMERGENCY ALERT',
          text: alertMessage,
        });
        toast.success('Emergency alert sent via share sheet.');
      } catch (e) {
        // user cancelled or share failed
      }
    } else {
      await navigator.clipboard.writeText(alertMessage);
      toast.success('Emergency message and location link copied to clipboard!');
    }
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose}>
      <h2 style={{ color: '#e63946', margin: '0 0 8px', fontSize: '20px', fontWeight: 800 }}>
        🚨 Emergency Response (India / UP)
      </h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '0 0 16px', lineHeight: 1.4 }}>
        Select an emergency dispatch option. Messages are prepared for your review and not sent silently.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button
          onClick={callEmergency}
          style={{
            padding: '14px',
            background: '#dc2626',
            color: 'white',
            border: 'none',
            borderRadius: '10px',
            fontSize: '15px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <span>📞</span> Call National Emergency (112)
        </button>

        <button
          onClick={openPoliceWhatsApp}
          style={{
            padding: '13px',
            background: '#25D366',
            color: 'white',
            border: 'none',
            borderRadius: '10px',
            fontSize: '14px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <span>💬</span> UP Police 112 WhatsApp (7570000100)
        </button>

        <button
          onClick={openPoliceSMS}
          style={{
            padding: '13px',
            background: '#2563eb',
            color: 'white',
            border: 'none',
            borderRadius: '10px',
            fontSize: '14px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <span>✉️</span> UP Police 112 SMS (7233000100)
        </button>

        <button
          onClick={shareGeneral}
          style={{
            padding: '12px',
            background: 'var(--card-bg)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            fontSize: '14px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <span>📍</span> Share Location & Details to Contacts
        </button>

        <button
          onClick={onClose}
          style={{
            padding: '10px',
            background: 'none',
            color: 'var(--text-secondary)',
            border: 'none',
            fontSize: '13px',
            cursor: 'pointer',
            marginTop: '4px',
          }}
        >
          Close
        </button>
      </div>
    </BottomSheet>
  );
}
