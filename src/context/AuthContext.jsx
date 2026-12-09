import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../services/api/supabase';
import { authService } from '../services/api/authService';
import { rbacService } from '../services/api/rbacService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [session, setSession] = useState(null);
  const [assignedRegions, setAssignedRegions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const isConfigured = isSupabaseConfigured();

  // Load user profile & assigned regions from Supabase
  const loadProfile = useCallback(async (userId) => {
    if (!userId || !isConfigured) return;
    try {
      const data = await authService.getProfile(userId);
      if (data) {
        setProfile(data);
        if (data.role === 'operator' || data.role === 'admin') {
          const regions = await rbacService.fetchOperatorRegions(userId);
          setAssignedRegions(regions);
        } else {
          setAssignedRegions([]);
        }
      }
    } catch (err) {
      console.warn('Failed to load user profile:', err);
    }
  }, [isConfigured]);

  const refreshProfile = useCallback(async () => {
    if (user?.id) {
      await loadProfile(user.id);
    }
  }, [user, loadProfile]);

  useEffect(() => {
    if (!isConfigured) {
      // In standalone/demo mode without Supabase, provide fallback guest user
      const guestId = 'guest_' + Math.random().toString(36).substring(2, 9);
      setUser({ id: guestId, email: 'guest@beware.app', isGuest: true });
      setProfile({ id: guestId, full_name: 'Guest User', email: 'guest@beware.app', role: 'citizen' });
      setLoading(false);
      return;
    }

    // 1. Check existing active session on mount
    supabase.auth.getSession().then(({ data: { session: activeSession } }) => {
      setSession(activeSession);
      const currentUser = activeSession?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        loadProfile(currentUser.id);
      }
      setLoading(false);
    }).catch((err) => {
      console.warn('Error checking Supabase session:', err);
      setLoading(false);
    });

    // 2. Listen to real-time auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        setSession(newSession);
        const currentUser = newSession?.user ?? null;
        setUser(currentUser);

        if (currentUser) {
          await loadProfile(currentUser.id);
        } else {
          setProfile(null);
          setAssignedRegions([]);
        }
        setLoading(false);
      }
    );

    return () => {
      subscription?.unsubscribe();
    };
  }, [isConfigured, loadProfile]);

  const login = async (email, password) => {
    if (!isConfigured) {
      throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env');
    }
    const { data, error } = await authService.signIn({ email, password });
    if (error) throw error;
    return data;
  };

  const register = async (email, password, fullName) => {
    if (!isConfigured) {
      throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env');
    }
    const { data, error } = await authService.signUp({ email, password, fullName });
    if (error) throw error;
    return data;
  };

  const logout = async () => {
    if (!isConfigured) {
      setUser(null);
      setProfile(null);
      setAssignedRegions([]);
      return;
    }
    await authService.signOut();
    setUser(null);
    setProfile(null);
    setSession(null);
    setAssignedRegions([]);
  };

  const resetPassword = async (email) => {
    if (!isConfigured) {
      throw new Error('Supabase is not configured.');
    }
    const { error } = await authService.resetPassword(email);
    if (error) throw error;
  };

  const updateProfile = async (updates) => {
    if (!user || user.isGuest) return;
    const { data, error } = await authService.updateProfile(user.id, updates);
    if (error) throw error;
    if (data) setProfile(data);
    return data;
  };

  const openAuthModal = () => setAuthModalOpen(true);
  const closeAuthModal = () => setAuthModalOpen(false);

  const role = profile?.role || 'citizen';
  const isAdmin = role === 'admin';
  const isOperator = role === 'operator' || role === 'admin';
  const isCitizen = role === 'citizen';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        role,
        isAdmin,
        isOperator,
        isCitizen,
        assignedRegions,
        refreshProfile,
        loading,
        isConfigured,
        login,
        register,
        logout,
        resetPassword,
        updateProfile,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
