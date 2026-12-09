import { supabase, isSupabaseConfigured } from './supabase';

export const helpNetworkService = {
  // =========================================================================
  // HELP REQUESTS
  // =========================================================================

  /**
   * Fetch open and recent help requests from Supabase.
   */
  async fetchHelpRequests() {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await supabase
      .from('help_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) {
      console.warn('Error fetching help requests from Supabase:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Create a new help request in Supabase.
   */
  async createHelpRequest(request) {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase is not configured.');
    }
    const { data, error } = await supabase
      .from('help_requests')
      .insert([
        {
          user_id: request.user_id,
          requester_name: request.requester_name || 'Community member',
          type: request.type || 'Need assistance',
          description: request.notes || request.description || '',
          latitude: Number(request.latitude),
          longitude: Number(request.longitude),
          status: 'open',
        },
      ])
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Accept an open help request as a volunteer.
   * Uses atomic database procedure to prevent race conditions if available,
   * with conditional update fallback (matching status='open' and responder_id IS NULL).
   */
  async acceptHelpRequest(requestId, responderId, responderName) {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase is not configured.');
    }

    // Attempt atomic stored procedure first (prevents simultaneous acceptance)
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('accept_help_request_atomic', {
        p_request_id: requestId,
        p_responder_id: responderId,
        p_responder_name: responderName || 'Community volunteer',
      });

      if (!rpcError && rpcData) {
        if (!rpcData.success) {
          throw new Error(rpcData.message || 'Request is already accepted by another volunteer.');
        }
        return rpcData.data;
      }
    } catch (rpcErr) {
      if (rpcErr.message && rpcErr.message.includes('already accepted')) {
        throw rpcErr;
      }
      // If RPC is not installed yet in Supabase, fall back to safe conditional query below
    }

    // Safe conditional update ensuring status is still 'open' and responder_id is null
    const { data, error } = await supabase
      .from('help_requests')
      .update({
        status: 'accepted',
        responder_id: responderId,
        responder_name: responderName || 'Community volunteer',
        updated_at: new Date().toISOString(),
      })
      .eq('id', requestId)
      .eq('status', 'open')
      .is('responder_id', null)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new Error('This request is no longer open or was already accepted by another volunteer.');
    }
    return data;
  },

  /**
   * Cancel or withdraw a help request (by creator).
   */
  async cancelHelpRequest(requestId) {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase is not configured.');
    }
    const { data, error } = await supabase
      .from('help_requests')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString(),
      })
      .eq('id', requestId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Real-time subscription for help requests table.
   */
  subscribeHelpRequests(onEvent) {
    if (!isSupabaseConfigured()) return () => {};

    const channelName = `help_requests_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'help_requests' },
        (payload) => {
          if (onEvent) onEvent(payload);
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch (err) {
        console.warn('Error removing help requests channel:', err);
      }
    };
  },

  // =========================================================================
  // VOLUNTEER AVAILABILITY
  // =========================================================================

  /**
   * Fetch all volunteers currently marked available.
   */
  async fetchVolunteerAvailability() {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await supabase
      .from('volunteer_availability')
      .select('*')
      .eq('available', true)
      .order('updated_at', { ascending: false });

    if (error) {
      console.warn('Error fetching volunteer availability:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Fetch a specific volunteer's availability profile.
   */
  async getVolunteerProfile(userId) {
    if (!isSupabaseConfigured() || !userId) return null;
    const { data, error } = await supabase
      .from('volunteer_availability')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      console.warn('Error fetching volunteer profile:', error.message);
      return null;
    }
    return data;
  },

  /**
   * Upsert volunteer availability (set ON or refresh details).
   */
  async upsertVolunteerAvailability(availability) {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase is not configured.');
    }
    const { data, error } = await supabase
      .from('volunteer_availability')
      .upsert(
        {
          user_id: availability.user_id,
          name: availability.name || 'Community volunteer',
          skills: availability.skills || ['first_aid'],
          latitude: Number(availability.latitude),
          longitude: Number(availability.longitude),
          radius_km: Number(availability.radius_km || 3),
          available: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Turn off volunteer availability.
   */
  async setVolunteerAvailability(userId, isAvailable) {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase is not configured.');
    }
    const { data, error } = await supabase
      .from('volunteer_availability')
      .update({
        available: isAvailable,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Real-time subscription for volunteer availability table.
   */
  subscribeVolunteerAvailability(onEvent) {
    if (!isSupabaseConfigured()) return () => {};

    const channelName = `volunteer_avail_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'volunteer_availability' },
        (payload) => {
          if (onEvent) onEvent(payload);
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch (err) {
        console.warn('Error removing volunteer availability channel:', err);
      }
    };
  },
};
