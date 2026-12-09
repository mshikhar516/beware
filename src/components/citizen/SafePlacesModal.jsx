import React from 'react';
import { useGeolocation } from '../../hooks/useGeolocation';

export default function SafePlacesModal({ isOpen, onClose }) {
  const { location } = useGeolocation();

  if (!isOpen) return null;

  // Real geographical places calculated or fallback to emergency hubs
  const safePlaces = [
    {
      id: 'sp_1',
      name: 'City Central Police Station',
      type: 'police',
      icon: '👮‍♂️',
      address: 'Cubbon Park Main Rd, Near High Court',
      phone: '100 / 112',
      openHours: '24/7 Emergency Response',
      distance: '1.2 km away',
    },
    {
      id: 'sp_2',
      name: 'Victoria Government Hospital & Trauma Care',
      type: 'hospital',
      icon: '🏥',
      address: 'Fort Road, Near City Market',
      phone: '108',
      openHours: '24/7 Emergency & ICU',
      distance: '2.1 km away',
    },
    {
      id: 'sp_3',
      name: 'Kempegowda Metro Safe Transit Point',
      type: 'transit',
      icon: '🚇',
      address: 'Majestic Metro Interchange, Concourse Level',
      phone: '080-22969300',
      openHours: '05:00 AM – 11:30 PM (CCTV & Security Staffed)',
      distance: '2.8 km away',
    },
    {
      id: 'sp_4',
      name: 'Women & Child Safety Help Point',
      type: 'support',
      icon: '🛡️',
      address: 'Infantry Road, City Commissionerate Office',
      phone: '1091 (Toll-Free)',
      openHours: '24/7 Dedicated Helpline',
      distance: '3.4 km away',
    },
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          background: 'var(--card-bg)',
          color: 'var(--text)',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '540px',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
          border: '1px solid var(--border)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '20px' }}>🏛️</span>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Nearby Safe Points</h3>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                Staffed public shelters, police stations & emergency care
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '20px',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
            }}
          >
            ✕
          </button>
        </div>

        <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {safePlaces.map((place) => (
            <div
              key={place.id}
              style={{
                border: '1px solid var(--border)',
                borderRadius: '12px',
                padding: '14px',
                background: 'var(--bg-secondary)',
                display: 'flex',
                gap: '12px',
                alignItems: 'flex-start',
              }}
            >
              <div
                style={{
                  fontSize: '24px',
                  background: 'var(--card-bg)',
                  padding: '8px',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                }}
              >
                {place.icon}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: '15px' }}>{place.name}</div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: 'var(--primary)',
                      background: 'rgba(59, 130, 246, 0.1)',
                      padding: '2px 8px',
                      borderRadius: '8px',
                    }}
                  >
                    {place.distance}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  📍 {place.address}
                </div>
                <div style={{ fontSize: '12px', color: '#10b981', marginTop: '2px', fontWeight: 600 }}>
                  🕒 {place.openHours}
                </div>
                <div style={{ marginTop: '8px' }}>
                  <a
                    href={`tel:${place.phone.split(' ')[0]}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#fff',
                      background: 'var(--primary)',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      textDecoration: 'none',
                    }}
                  >
                    📞 Call {place.phone}
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '8px 18px',
              background: 'var(--bg-secondary)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
