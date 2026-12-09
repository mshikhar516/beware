import { supabase, isSupabaseConfigured } from './supabase';

export const rbacService = {
  // =========================================================================
  // REGIONS
  // =========================================================================

  /**
   * Fetch all regions (with optional status filter)
   */
  async fetchRegions(status = null) {
    if (!isSupabaseConfigured()) return [];
    let query = supabase.from('regions').select('*').order('name', { ascending: true });
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) {
      console.warn('Error fetching regions:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Create a new region (Admin only)
   */
  async createRegion(regionData) {
    if (!isSupabaseConfigured()) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase
      .from('regions')
      .insert([
        {
          name: regionData.name.trim(),
          code: regionData.code.trim().toUpperCase(),
          description: regionData.description || '',
          center_lat: Number(regionData.center_lat),
          center_lng: Number(regionData.center_lng),
          radius_km: Number(regionData.radius_km || 15),
          status: regionData.status || 'active',
        },
      ])
      .select()
      .single();

    if (error) throw error;

    await this.logAction({
      action_type: 'REGION_CREATE',
      region_id: data.id,
      details: { name: data.name, code: data.code },
    });

    return data;
  },

  /**
   * Update an existing region (Admin only)
   */
  async updateRegion(regionId, updates) {
    if (!isSupabaseConfigured()) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase
      .from('regions')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', regionId)
      .select()
      .single();

    if (error) throw error;

    await this.logAction({
      action_type: 'REGION_UPDATE',
      region_id: regionId,
      details: updates,
    });

    return data;
  },

  /**
   * Delete a region (Admin only)
   */
  async deleteRegion(regionId) {
    if (!isSupabaseConfigured()) return false;
    const { error } = await supabase.from('regions').delete().eq('id', regionId);
    if (error) {
      console.warn('Error deleting region:', error.message);
      return false;
    }
    return true;
  },

  // =========================================================================
  // OPERATOR - REGION ASSIGNMENTS
  // =========================================================================

  /**
   * Fetch assigned regions for a specific operator
   */
  async fetchOperatorRegions(operatorId) {
    if (!isSupabaseConfigured() || !operatorId) return [];
    const { data, error } = await supabase
      .from('operator_regions')
      .select('region_id, regions (*)')
      .eq('operator_id', operatorId);

    if (error) {
      console.warn('Error fetching operator regions:', error.message);
      return [];
    }
    return (data || []).map((row) => row.regions).filter(Boolean);
  },

  /**
   * Fetch all operator-region assignments across the system (Admin view)
   */
  async fetchAllAssignments() {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await supabase
      .from('operator_regions')
      .select('id, operator_id, region_id, assigned_at, profiles:operator_id (id, full_name, email), regions:region_id (id, name, code)');

    if (error) {
      console.warn('Error fetching all assignments:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Assign an operator to a region (Admin only)
   */
  async assignOperatorRegion(operatorId, regionId) {
    if (!isSupabaseConfigured()) throw new Error('Supabase is not configured.');
    const { data: user } = await supabase.auth.getUser();

    const { data, error } = await supabase
      .from('operator_regions')
      .insert([
        {
          operator_id: operatorId,
          region_id: regionId,
          assigned_by: user?.user?.id || null,
        },
      ])
      .select()
      .single();

    if (error) throw error;

    await this.logAction({
      action_type: 'ASSIGN_OPERATOR',
      region_id: regionId,
      details: { operator_id: operatorId },
    });

    return data;
  },

  /**
   * Remove an operator from a region (Admin only)
   */
  async removeOperatorRegion(operatorId, regionId) {
    if (!isSupabaseConfigured()) return false;
    const { error } = await supabase
      .from('operator_regions')
      .delete()
      .eq('operator_id', operatorId)
      .eq('region_id', regionId);

    if (error) {
      console.warn('Error removing operator from region:', error.message);
      return false;
    }

    await this.logAction({
      action_type: 'UNASSIGN_OPERATOR',
      region_id: regionId,
      details: { operator_id: operatorId },
    });

    return true;
  },

  // =========================================================================
  // USER PROFILES & ROLES (Admin management)
  // =========================================================================

  /**
   * Fetch all users and their roles (Admin only)
   */
  async fetchAllUsers() {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Error fetching users:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Change a user's role (Admin only)
   * role: 'citizen' | 'operator' | 'admin'
   */
  async setUserRole(userId, newRole) {
    if (!isSupabaseConfigured()) throw new Error('Supabase is not configured.');
    
    // First try RPC helper if exists
    const { data: rpcData, error: rpcError } = await supabase.rpc('set_user_role', {
      target_user_id: userId,
      new_role: newRole,
    });

    if (!rpcError && rpcData) {
      return rpcData;
    }

    // Direct update fallback (enforced by RLS)
    const { data, error } = await supabase
      .from('profiles')
      .update({ role: newRole, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;

    await this.logAction({
      action_type: 'ROLE_CHANGE',
      details: { target_user_id: userId, new_role: newRole },
    });

    return data;
  },

  // =========================================================================
  // OPERATOR INCIDENT ACTIONS (Verify, Status, Priority, Timeline)
  // =========================================================================

  /**
   * Verify or reject an incident report (Operator/Admin)
   */
  async updateIncidentStatus(incidentId, { verification_status, status, priority, resolution_notes, region_id }) {
    if (!isSupabaseConfigured()) throw new Error('Supabase is not configured.');
    const { data: userData } = await supabase.auth.getUser();
    const currentUser = userData?.user;

    const updates = {
      updated_at: new Date().toISOString(),
    };

    if (verification_status) {
      updates.verification_status = verification_status;
      updates.verified_by = currentUser?.id || null;
    }
    if (status) updates.status = status;
    if (priority) updates.priority = priority;
    if (resolution_notes !== undefined) updates.resolution_notes = resolution_notes;
    if (status === 'resolved') updates.resolved_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('incidents')
      .update(updates)
      .eq('id', incidentId)
      .select()
      .single();

    if (error) throw error;

    await this.logAction({
      action_type: 'INCIDENT_REVIEW',
      incident_id: incidentId,
      region_id: region_id || data?.region_id || null,
      details: updates,
    });

    return data;
  },

  // =========================================================================
  // AUDIT LOGS & ACTION HISTORY
  // =========================================================================

  /**
   * Log an operational or administrative action
   */
  async logAction({ action_type, incident_id = null, region_id = null, details = {} }) {
    if (!isSupabaseConfigured()) return null;
    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      let actorName = 'System';
      let actorRole = 'system';

      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name, role')
          .eq('id', user.id)
          .maybeSingle();

        actorName = profile?.full_name || user.email?.split('@')[0] || 'User';
        actorRole = profile?.role || 'citizen';
      }

      const { data, error } = await supabase.from('audit_logs').insert([
        {
          action_type,
          incident_id,
          region_id,
          actor_id: user?.id || null,
          actor_name: actorName,
          actor_role: actorRole,
          details,
        },
      ]);

      if (error) console.warn('Could not write audit log:', error.message);
      return data;
    } catch (err) {
      console.warn('Audit log write error:', err);
      return null;
    }
  },

  /**
   * Fetch audit logs (filtered by incident, region, or global)
   */
  async fetchAuditLogs({ incidentId = null, regionId = null, limit = 50 } = {}) {
    if (!isSupabaseConfigured()) return [];
    let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);

    if (incidentId) query = query.eq('incident_id', incidentId);
    if (regionId) query = query.eq('region_id', regionId);

    const { data, error } = await query;
    if (error) {
      console.warn('Error fetching audit logs:', error.message);
      return [];
    }
    return data || [];
  },

  // =========================================================================
  // REGIONAL & GLOBAL METRICS / HOTSPOT ANALYTICS
  // =========================================================================

  /**
   * Compute live incident statistics for an assigned region
   */
  async fetchRegionStats(regionId) {
    if (!isSupabaseConfigured() || !regionId) {
      return { total: 0, pending: 0, verified: 0, urgent: 0, resolved: 0 };
    }

    const { data, error } = await supabase
      .from('incidents')
      .select('id, status, verification_status, priority, created_at')
      .eq('region_id', regionId);

    if (error || !data) {
      return { total: 0, pending: 0, verified: 0, urgent: 0, resolved: 0 };
    }

    return {
      total: data.length,
      pending: data.filter((i) => i.verification_status === 'unverified' || i.status === 'pending').length,
      verified: data.filter((i) => i.verification_status === 'verified').length,
      urgent: data.filter((i) => i.priority === 'urgent' || i.priority === 'high').length,
      resolved: data.filter((i) => i.status === 'resolved').length,
    };
  },

  /**
   * Compute global metrics for Admin dashboard
   */
  async fetchGlobalStats() {
    if (!isSupabaseConfigured()) {
      return {
        totalIncidents: 0,
        activeRegions: 0,
        totalUsers: 0,
        totalOperators: 0,
        resolvedIncidents: 0,
        pendingIncidents: 0,
      };
    }

    const [incidentsRes, regionsRes, profilesRes] = await Promise.all([
      supabase.from('incidents').select('id, status, verification_status'),
      supabase.from('regions').select('id, status'),
      supabase.from('profiles').select('id, role'),
    ]);

    const incidents = incidentsRes.data || [];
    const regions = regionsRes.data || [];
    const profiles = profilesRes.data || [];

    return {
      totalIncidents: incidents.length,
      activeRegions: regions.filter((r) => r.status === 'active').length,
      totalUsers: profiles.length,
      totalOperators: profiles.filter((p) => p.role === 'operator' || p.role === 'admin').length,
      resolvedIncidents: incidents.filter((i) => i.status === 'resolved').length,
      pendingIncidents: incidents.filter((i) => i.verification_status === 'unverified' || i.status === 'pending').length,
    };
  },
};
