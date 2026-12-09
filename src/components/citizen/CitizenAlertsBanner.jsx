import React, { useState, useEffect } from 'react';
import { useReports } from '../../hooks/useReports';

export default function CitizenAlertsBanner() {
  const { reports } = useReports();
  const [activeAlert, setActiveAlert] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!reports || reports.length === 0) {
      setActiveAlert(null);
      return;
    }

    // Find the highest priority or recent high severity incident
    const urgent = reports.find(
      (r) =>
        (r.priority === 'urgent' || r.severity === 'high' || r.severity === 'danger') &&
        r.status !== 'resolved'
    );

    setActiveAlert(urgent || null);
  }, [reports]);

  if (!activeAlert || dismissed) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: '72px',
        left: '10px',
        right: '10px',
        maxWidth: '500px',
        margin: '0 auto',
        zIndex: 490,
        background: activeAlert.priority === 'urgent' ? 'rgba(239, 68, 68, 0.95)' : 'rgba(245, 158, 11, 0.95)',
        color: '#fff',
        borderRadius: '12px',
        padding: '10px 14px',
        boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        animation: 'slideDown 0.3s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
        <span style={{ fontSize: '20px' }}>⚠️</span>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            {activeAlert.priority === 'urgent' ? 'URGENT SAFETY ALERT' : 'SAFETY ADVISORY'}
          </div>
          <div
            style={{
              fontSize: '13px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '320px',
            }}
          >
            {activeAlert.title}
          </div>
        </div>
      </div>

      <button
        onClick={() => setDismissed(true)}
        style={{
          background: 'none',
          border: 'none',
          color: '#fff',
          fontSize: '18px',
          fontWeight: 'bold',
          cursor: 'pointer',
          padding: '4px',
          opacity: 0.8,
        }}
        title="Dismiss alert"
      >
        ✕
      </button>
    </div>
  );
}
