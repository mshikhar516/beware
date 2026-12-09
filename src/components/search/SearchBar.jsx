import React, { useState } from 'react';
import SourceInput from './SourceInput';
import DestinationInput from './DestinationInput';
import { useRouteContext } from '../../context/RouteContext';

export default function SearchBar({ onSearch }) {
  const [source, setSource] = useState(null);
  const [destination, setDestination] = useState(null);
  const { travelMode, setTravelMode } = useRouteContext();

  const isValid =
    source &&
    destination &&
    Number.isFinite(Number(source.lat)) &&
    Number.isFinite(Number(source.lng)) &&
    Number.isFinite(Number(destination.lat)) &&
    Number.isFinite(Number(destination.lng));

  const handleClick = () => {
    if (isValid) onSearch(source, destination);
  };

  const modes = [
    { id: 'walking', label: 'Walking', icon: '🚶' },
    { id: 'driving', label: 'Driving', icon: '🚗' },
    { id: 'cycling', label: 'Cycling', icon: '🚲' },
  ];

  return (
    <div
      style={{
        background: 'var(--card-bg)',
        border: '1px solid var(--border)',
        borderRadius: '16px',
        padding: '16px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
        backdropFilter: 'blur(10px)',
        transition: 'all 0.3s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
        <h3 style={{ margin: 0, color: 'var(--primary)', fontSize: '16px', fontWeight: '800' }}>
          🗺️ Plan Safety Route
        </h3>
        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
          Scores are community estimates
        </span>
      </div>

      <SourceInput onSelect={setSource} />
      <DestinationInput onSelect={setDestination} />

      {/* Travel Mode Selector */}
      <div style={{ display: 'flex', gap: '8px', margin: '10px 0' }}>
        {modes.map((m) => {
          const active = travelMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setTravelMode(m.id)}
              style={{
                flex: 1,
                padding: '6px 8px',
                borderRadius: '8px',
                border: active ? '1px solid var(--primary)' : '1px solid var(--border)',
                background: active ? 'rgba(30, 60, 114, 0.15)' : 'var(--bg-secondary)',
                color: active ? 'var(--primary)' : 'var(--text)',
                fontWeight: active ? '700' : '500',
                fontSize: '12px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                transition: 'all 0.15s ease',
              }}
            >
              <span>{m.icon}</span>
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      <button
        onClick={handleClick}
        disabled={!isValid}
        style={{
          width: '100%',
          padding: '12px',
          background: isValid
            ? 'linear-gradient(135deg, var(--primary), var(--primary-light))'
            : 'var(--text-secondary)',
          color: '#fff',
          border: 'none',
          borderRadius: '10px',
          fontWeight: '700',
          fontSize: '14px',
          cursor: isValid ? 'pointer' : 'not-allowed',
          transition: 'all 0.2s ease',
          opacity: isValid ? 1 : 0.5,
          boxShadow: isValid ? '0 4px 12px rgba(30,60,114,0.3)' : 'none',
        }}
      >
        🔍 Find Safest Route
      </button>
    </div>
  );
}
