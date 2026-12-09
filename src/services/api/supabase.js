import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isConfigured = Boolean(
  typeof supabaseUrl === 'string' &&
  supabaseUrl.trim() &&
  !supabaseUrl.includes('YOUR_SUPABASE') &&
  typeof supabaseAnonKey === 'string' &&
  supabaseAnonKey.trim() &&
  !supabaseAnonKey.includes('YOUR_SUPABASE')
);

export const supabase = isConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export const isSupabaseConfigured = () => Boolean(supabase);
