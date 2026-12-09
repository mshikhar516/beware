import { supabase, isSupabaseConfigured } from './supabase';

export const incidentsService = {
  /**
   * Fetch all active incidents ordered by creation time descending.
   * Optionally filtered by region.
   */
  async fetchIncidents(regionId = null) {
    if (!isSupabaseConfigured()) return [];
    let query = supabase
      .from('incidents')
      .select('*, regions (id, name, code)')
      .order('created_at', { ascending: false });

    if (regionId) {
      query = query.eq('region_id', regionId);
    }

    const { data, error } = await query;

    if (error) {
      console.warn('Error fetching incidents from Supabase:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Fetch incidents submitted by a specific user (for Citizen "My Reports")
   */
  async fetchUserReports(userId) {
    if (!isSupabaseConfigured() || !userId) return [];
    const { data, error } = await supabase
      .from('incidents')
      .select('*, regions (id, name, code)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Error fetching user reports:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Create a new incident report in Supabase.
   */
  async createIncident(incident) {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase is not configured.');
    }
    const { data, error } = await supabase
      .from('incidents')
      .insert([
        {
          user_id: incident.user_id || null,
          author_name: incident.author_name || 'Community member',
          title: incident.title || `Report - ${incident.type}`,
          description: incident.description || '',
          category: incident.type || 'other',
          severity: incident.severity || 'medium',
          latitude: Number(incident.latitude),
          longitude: Number(incident.longitude),
          location_name: incident.location_name || null,
          status: 'pending',
          verification_status: 'unverified',
          priority: incident.priority || 'normal',
          region_id: incident.region_id || null,
          confirm_count: 0,
          rating: 0,
        },
      ])
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Confirm an incident (increment confirm_count).
   */
  async confirmIncident(id, currentCount = 0) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabase
      .from('incidents')
      .update({
        confirm_count: currentCount + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) console.warn('Could not confirm incident:', error.message);
    return data;
  },

  /**
   * Rate an incident.
   */
  async rateIncident(id, rating) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabase
      .from('incidents')
      .update({
        rating: Number(rating),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) console.warn('Could not rate incident:', error.message);
    return data;
  },

  /**
   * Delete an incident (only allowed if the user is the creator under RLS).
   */
  async deleteIncident(id) {
    if (!isSupabaseConfigured()) return false;
    const { error } = await supabase.from('incidents').delete().eq('id', id);
    if (error) {
      console.warn('Could not delete incident:', error.message);
      return false;
    }
    return true;
  },

  /**
   * Subscribe to real-time incident changes (INSERT, UPDATE, DELETE).
   */
  subscribeIncidents(onEvent) {
    if (!isSupabaseConfigured()) return () => {};

    const channelName = `incidents_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'incidents' },
        (payload) => {
          if (onEvent) onEvent(payload);
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch (err) {
        console.warn('Error removing incidents channel:', err);
      }
    };
  },
};
