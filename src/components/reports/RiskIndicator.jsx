import React from 'react';
import { getRiskColor } from '../../utils/riskUtils';

export default function RiskIndicator({ score, meta, details }) {
  const color = getRiskColor(score);
  const isTraffic = details?.hasLiveTraffic;

  return (
    <div
      style={{
        background: 'var(--card-bg)',
        border: '1px solid var(--border)',
        borderRadius: '14px',
        padding: '10px 14px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        maxWidth: '260px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
          Route Estimate
        </div>
        <div
          style={{
            backgroundColor: color,
            color: '#fff',
            fontWeight: 800,
            fontSize: '12px',
            padding: '3px 8px',
            borderRadius: '8px',
          }}
        >
          {score}/100
        </div>
      </div>

      {meta && (
        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', display: 'flex', gap: '8px' }}>
          {meta.distanceKm && <span>📏 {meta.distanceKm} km</span>}
          {meta.durationMins && <span>⏱️ ~{meta.durationMins} min</span>}
        </div>
      )}

      <div style={{ fontSize: '10px', color: 'var(--text-secondary)', lineHeight: 1.3 }}>
        {details?.nearbyCount > 0 ? (
          <span style={{ color: '#ef4444' }}>⚠️ {details.nearbyCount} reported incident(s) nearby</span>
        ) : (
          <span style={{ color: '#10b981' }}>✓ No direct reported hazards</span>
        )}
        {isTraffic && <span> • 🚦 Live Traffic Active</span>}
      </div>
    </div>
  );
}
