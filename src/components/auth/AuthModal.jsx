import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';

export default function AuthModal({ isOpen, onClose }) {
  const { login, register, resetPassword, isConfigured } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isOpen) return null;

  const resetForm = () => {
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setFullName('');
    setErrorMessage('');
  };

  const handleClose = () => {
    if (!submitting) {
      resetForm();
      onClose();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email.trim()) {
      setErrorMessage('Please enter your email address.');
      return;
    }

    if (mode !== 'forgot' && !password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    if (mode === 'register') {
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
        toast.success('Welcome back to BeWare!');
        handleClose();
      } else if (mode === 'register') {
        const data = await register(email.trim(), password, fullName.trim());
        if (data?.session) {
          toast.success('Account created and logged in!');
        } else {
          toast.success('Registration successful! Check your email to confirm if confirmation is enabled.');
        }
        handleClose();
      } else if (mode === 'forgot') {
        await resetPassword(email.trim());
        toast.success('Password reset instructions sent to your email.');
        setMode('login');
      }
    } catch (err) {
      console.error('Auth error:', err);
      let msg = err.message || 'Authentication failed.';
      if (msg.includes('Invalid login credentials')) {
        msg = 'Incorrect email or password. Please try again.';
      } else if (msg.includes('User already registered')) {
        msg = 'An account with this email already exists. Please log in.';
      } else if (msg.includes('rate limit')) {
        msg = 'Too many attempts. Please wait a minute and try again.';
      }
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const modalOverlay = {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    padding: '16px',
  };

  const modalContent = {
    background: 'var(--card-bg, #1e293b)',
    border: '1px solid var(--border, #334155)',
    borderRadius: '16px',
    padding: '24px',
    maxWidth: '420px',
    width: '100%',
    color: 'var(--text, #f8fafc)',
    boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
    boxSizing: 'border-box',
    animation: 'fadeIn 0.2s ease-out',
  };

  const inputStyle = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '12px 14px',
    marginTop: '6px',
    marginBottom: '14px',
    borderRadius: '10px',
    border: '1px solid var(--border, #475569)',
    background: 'var(--bg, #0f172a)',
    color: 'var(--text, #f8fafc)',
    fontSize: '14px',
    outline: 'none',
  };

  const tabStyle = (active) => ({
    flex: 1,
    padding: '10px 0',
    textAlign: 'center',
    background: active ? 'var(--primary, #3b82f6)' : 'transparent',
    color: active ? '#ffffff' : 'var(--text-secondary, #94a3b8)',
    border: 'none',
    borderRadius: '8px',
    fontWeight: 700,
    cursor: 'pointer',
    fontSize: '13px',
    transition: 'all 0.2s',
  });

  return (
    <div style={modalOverlay} onClick={handleClose}>
      <div style={modalContent} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: 'var(--text)' }}>
              🛡️ BeWare Account
            </h2>
            <span style={{ fontSize: '11px', color: isConfigured ? '#10b981' : '#f59e0b', fontWeight: 600 }}>
              {isConfigured ? '● Supabase Cloud Active' : '○ Standalone / Local Mode'}
            </span>
          </div>
          <button
            onClick={handleClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '22px', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {!isConfigured && (
          <div style={{ padding: '10px 12px', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '10px', fontSize: '12px', color: 'var(--text)', marginBottom: '16px', lineHeight: 1.4 }}>
            💡 <strong>Configuration Note:</strong> Add your <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env</code> to connect live authentication.
          </div>
        )}

        {/* Tab switcher */}
        <div style={{ display: 'flex', gap: '6px', background: 'var(--bg, #0f172a)', padding: '4px', borderRadius: '10px', marginBottom: '20px' }}>
          <button type="button" style={tabStyle(mode === 'login')} onClick={() => { setMode('login'); setErrorMessage(''); }}>
            Log In
          </button>
          <button type="button" style={tabStyle(mode === 'register')} onClick={() => { setMode('register'); setErrorMessage(''); }}>
            Register
          </button>
          <button type="button" style={tabStyle(mode === 'forgot')} onClick={() => { setMode('forgot'); setErrorMessage(''); }}>
            Reset
          </button>
        </div>

        {errorMessage && (
          <div style={{ padding: '10px 12px', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', color: '#ef4444', fontSize: '12px', marginBottom: '14px', lineHeight: 1.4 }}>
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>Full Name</label>
              <input
                type="text"
                placeholder="Alex Johnson"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={50}
                style={inputStyle}
              />
            </div>
          )}

          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>Email Address</label>
            <input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              style={inputStyle}
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => { setMode('forgot'); setErrorMessage(''); }}
                    style={{ background: 'none', border: 'none', color: 'var(--primary, #3b82f6)', fontSize: '11px', cursor: 'pointer', padding: 0 }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                style={inputStyle}
              />
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>Confirm Password</label>
              <input
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                style={inputStyle}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            style={{
              width: '100%',
              padding: '13px',
              borderRadius: '10px',
              border: 'none',
              background: 'var(--primary, #3b82f6)',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '14px',
              cursor: submitting ? 'not-allowed' : 'pointer',
              opacity: submitting ? 0.7 : 1,
              marginTop: '4px',
              transition: 'opacity 0.2s',
            }}
          >
            {submitting ? 'Please wait…' : mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : 'Send Reset Link'}
          </button>
        </form>

        <p style={{ margin: '18px 0 0', textAlign: 'center', fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
          {mode === 'login' && (
            <>Don't have an account yet? <span style={{ color: 'var(--primary, #3b82f6)', cursor: 'pointer', fontWeight: 700 }} onClick={() => setMode('register')}>Register now</span></>
          )}
          {mode === 'register' && (
            <>Already have an account? <span style={{ color: 'var(--primary, #3b82f6)', cursor: 'pointer', fontWeight: 700 }} onClick={() => setMode('login')}>Sign In</span></>
          )}
          {mode === 'forgot' && (
            <span style={{ color: 'var(--primary, #3b82f6)', cursor: 'pointer', fontWeight: 700 }} onClick={() => setMode('login')}>← Back to Sign In</span>
          )}
        </p>
      </div>
    </div>
  );
}
