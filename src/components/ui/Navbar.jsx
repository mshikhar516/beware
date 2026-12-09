import React, { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import AuthModal from '../auth/AuthModal';

export default function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const { user, profile, role, isOperator, isAdmin, logout, authModalOpen, openAuthModal, closeAuthModal } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const isAuthenticated = user && !user.isGuest;
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'User';

  return (
    <>
      <nav className="bottom-nav">
        <NavLink to="/" className="nav-item" end>
          <span className="nav-icon">🗺️</span>
          <span>Map</span>
        </NavLink>
        <NavLink to="/sos" className="nav-item">
          <span className="nav-icon">🆘</span>
          <span>SOS</span>
        </NavLink>
        <NavLink to="/contacts" className="nav-item">
          <span className="nav-icon">👥</span>
          <span>Contacts</span>
        </NavLink>
        <NavLink to="/reports" className="nav-item">
          <span className="nav-icon">📋</span>
          <span>Reports</span>
        </NavLink>

        {/* Operator Dashboard quick link for authorized staff */}
        {isOperator && (
          <NavLink to="/operator" className="nav-item">
            <span className="nav-icon">🛡️</span>
            <span>Operator</span>
          </NavLink>
        )}

        {/* Global Admin Console quick link for administrators */}
        {isAdmin && (
          <NavLink to="/admin" className="nav-item">
            <span className="nav-icon">⚡</span>
            <span>Admin</span>
          </NavLink>
        )}

        {/* Account / Auth button */}
        {isAuthenticated ? (
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="nav-item"
              style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              title={`Logged in as ${displayName} (${role})`}
            >
              <span
                className="nav-icon"
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  background: isAdmin ? '#10b981' : isOperator ? '#3b82f6' : 'var(--primary)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px',
                  fontWeight: 'bold',
                }}
              >
                {displayName.charAt(0).toUpperCase()}
              </span>
              <span style={{ maxWidth: '60px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {displayName.split(' ')[0]}
              </span>
            </button>

            {menuOpen && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '60px',
                  right: '0',
                  background: 'var(--card-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '14px',
                  minWidth: '220px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
                  zIndex: 2000,
                  color: 'var(--text)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <div style={{ fontWeight: 800, fontSize: '14px' }}>{displayName}</div>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '2px 6px',
                      borderRadius: '6px',
                      background: isAdmin ? '#10b98120' : isOperator ? '#3b82f620' : '#f59e0b20',
                      color: isAdmin ? '#10b981' : isOperator ? '#3b82f6' : '#f59e0b',
                      textTransform: 'uppercase',
                    }}
                  >
                    {role}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '12px', wordBreak: 'break-all' }}>
                  {user.email}
                </div>

                {/* Role Switcher Shortcuts */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
                  <Link
                    to="/"
                    onClick={() => setMenuOpen(false)}
                    style={{
                      fontSize: '12px',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text)',
                      textDecoration: 'none',
                      fontWeight: 600,
                    }}
                  >
                    🗺️ Citizen Safety Map
                  </Link>

                  {isOperator && (
                    <Link
                      to="/operator"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        fontSize: '12px',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        background: 'rgba(59, 130, 246, 0.1)',
                        color: '#3b82f6',
                        textDecoration: 'none',
                        fontWeight: 700,
                      }}
                    >
                      🛡️ Operator Desk
                    </Link>
                  )}

                  {isAdmin && (
                    <Link
                      to="/admin"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        fontSize: '12px',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        background: 'rgba(16, 185, 129, 0.1)',
                        color: '#10b981',
                        textDecoration: 'none',
                        fontWeight: 700,
                      }}
                    >
                      ⚡ Admin Console
                    </Link>
                  )}
                </div>

                <button
                  onClick={() => {
                    logout();
                    setMenuOpen(false);
                  }}
                  style={{
                    width: '100%',
                    background: '#ef4444',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={openAuthModal}
            className="nav-item"
            style={{ background: 'none', border: 'none', cursor: 'pointer' }}
          >
            <span className="nav-icon">👤</span>
            <span>Account</span>
          </button>
        )}

        <button onClick={toggleTheme} className="nav-item" style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
          <span className="nav-icon">{theme === 'dark' ? '☀️' : '🌙'}</span>
          <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </nav>

      <AuthModal isOpen={authModalOpen} onClose={closeAuthModal} />
    </>
  );
}
