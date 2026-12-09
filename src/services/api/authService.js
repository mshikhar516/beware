import { supabase, isSupabaseConfigured } from './supabase';

export const authService = {
  /**
   * Register a new user with email, password, and optional full name.
   */
  async signUp({ email, password, fullName }) {
    if (!isSupabaseConfigured()) {
      return { data: null, error: new Error('Supabase is not configured.') };
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName || email.split('@')[0],
        },
      },
    });
    return { data, error };
  },

  /**
   * Sign in with email and password.
   */
  async signIn({ email, password }) {
    if (!isSupabaseConfigured()) {
      return { data: null, error: new Error('Supabase is not configured.') };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { data, error };
  },

  /**
   * Sign out the currently active user.
   */
  async signOut() {
    if (!isSupabaseConfigured()) return;
    const { error } = await supabase.auth.signOut();
    if (error) console.warn('Supabase signOut error:', error.message);
  },

  /**
   * Send a password reset email.
   */
  async resetPassword(email) {
    if (!isSupabaseConfigured()) {
      return { error: new Error('Supabase is not configured.') };
    }
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/`,
    });
    return { data, error };
  },

  /**
   * Update the user's password once logged in or via reset link.
   */
  async updatePassword(newPassword) {
    if (!isSupabaseConfigured()) {
      return { error: new Error('Supabase is not configured.') };
    }
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    return { data, error };
  },

  /**
   * Get the active session.
   */
  async getSession() {
    if (!isSupabaseConfigured()) return null;
    const { data } = await supabase.auth.getSession();
    return data?.session || null;
  },

  /**
   * Fetch the profile row from public.profiles for a given user ID.
   */
  async getProfile(userId) {
    if (!isSupabaseConfigured() || !userId) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (error) {
      console.warn('Could not fetch profile:', error.message);
      return null;
    }
    return data;
  },

  /**
   * Update the user's profile row in public.profiles.
   */
  async updateProfile(userId, updates) {
    if (!isSupabaseConfigured() || !userId) {
      return { data: null, error: new Error('Not configured or missing user ID') };
    }
    const { data, error } = await supabase
      .from('profiles')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select()
      .single();
    return { data, error };
  },
};
