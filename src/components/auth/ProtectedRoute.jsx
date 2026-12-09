import React from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, profile, loading, openAuthModal } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          color: 'var(--text-secondary)',
        }}
      >
        <div style={{ fontSize: '32px', animation: 'spin 1s linear infinite' }}>⏳</div>
        <div>Verifying security credentials…</div>
      </div>
    );
  }

  // Not authenticated
  if (!user || user.isGuest) {
    return (
      <div
        style={{
          minHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: '54px', marginBottom: '16px' }}>🔒</div>
        <h2 style={{ fontSize: '24px', fontWeight: 800, marginBottom: '8px' }}>
          Authentication Required
        </h2>
        <p
          style={{
            color: 'var(--text-secondary)',
            maxWidth: '440px',
            marginBottom: '24px',
            fontSize: '14px',
            lineHeight: 1.5,
          }}
        >
          This dashboard requires an authorized account. Please sign in to verify your role and access privileges.
        </p>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            onClick={openAuthModal}
            style={{
              padding: '10px 20px',
              background: 'var(--primary)',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Sign In Now
          </button>
          <Link
            to="/"
            style={{
              padding: '10px 20px',
              background: 'var(--bg-secondary)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const currentRole = profile?.role || 'citizen';

  // Check role authorization
  if (allowedRoles && !allowedRoles.includes(currentRole)) {
    return (
      <div
        style={{
          minHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: '54px', marginBottom: '16px' }}>🛡️</div>
        <h2 style={{ fontSize: '24px', fontWeight: 800, marginBottom: '8px' }}>
          Access Restricted
        </h2>
        <p
          style={{
            color: 'var(--text-secondary)',
            maxWidth: '460px',
            marginBottom: '8px',
            fontSize: '14px',
            lineHeight: 1.5,
          }}
        >
          You are signed in as <strong>{profile?.full_name || user.email}</strong> with role{' '}
          <span
            style={{
              textTransform: 'uppercase',
              fontWeight: 700,
              color: currentRole === 'admin' ? '#10b981' : currentRole === 'operator' ? '#3b82f6' : '#f59e0b',
            }}
          >
            [{currentRole}]
          </span>
          .
        </p>
        <p
          style={{
            color: 'var(--text-secondary)',
            maxWidth: '460px',
            marginBottom: '24px',
            fontSize: '13px',
          }}
        >
          This interface is strictly reserved for authorized{' '}
          <strong>{allowedRoles.join(' / ')}</strong> personnel.
        </p>
        <div style={{ display: 'flex', gap: '12px' }}>
          <Link
            to="/"
            style={{
              padding: '10px 20px',
              background: 'var(--primary)',
              color: '#fff',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 700,
            }}
          >
            Back to Citizen Dashboard
          </Link>
          {currentRole === 'operator' && (
            <Link
              to="/operator"
              style={{
                padding: '10px 20px',
                background: 'var(--bg-secondary)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                textDecoration: 'none',
                fontWeight: 600,
              }}
            >
              Operator Dashboard
            </Link>
          )}
          {currentRole === 'admin' && (
            <Link
              to="/admin"
              style={{
                padding: '10px 20px',
                background: '#10b981',
                color: '#fff',
                borderRadius: '8px',
                textDecoration: 'none',
                fontWeight: 700,
              }}
            >
              Admin Dashboard
            </Link>
          )}
        </div>
      </div>
    );
  }

  return children;
}
