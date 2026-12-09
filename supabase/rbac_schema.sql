-- ============================================================================
-- BEWARE - ROLE-BASED ACCESS CONTROL (RBAC) SCHEMA & RLS POLICIES
-- ============================================================================
-- This migration upgrades BeWare into a multi-role safety platform:
-- 1. CITIZEN (Default end-user)
-- 2. REGIONAL OPERATOR (Assigned to specific geographical regions)
-- 3. GLOBAL ADMINISTRATOR (Global management, regions, roles & audits)
-- ============================================================================

-- 1. UPGRADE PROFILES WITH ROLES
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'citizen' 
  CHECK (role IN ('citizen', 'operator', 'admin'));

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- Helper function: Get role of currently authenticated user
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT AS $$
  SELECT COALESCE(role, 'citizen') FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Helper function: Check if currently authenticated user is an admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Helper function: Check if currently authenticated user is an operator or admin
CREATE OR REPLACE FUNCTION public.is_operator()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND role IN ('operator', 'admin')
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ============================================================================
-- 2. REGIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  radius_km DOUBLE PRECISION NOT NULL DEFAULT 15.0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_regions_center ON public.regions(center_lat, center_lng);
CREATE INDEX IF NOT EXISTS idx_regions_status ON public.regions(status);

-- Seed initial default regions (e.g. Bangalore / Metro areas, expandable globally)
INSERT INTO public.regions (name, code, description, center_lat, center_lng, radius_km, status)
VALUES
  ('Central District', 'REG-CENTRAL', 'Downtown, Commercial hub & Transit centers', 12.9716, 77.5946, 10.0, 'active'),
  ('North Sector', 'REG-NORTH', 'Airport corridor, Residential zones & Tech parks', 13.0358, 77.5970, 15.0, 'active'),
  ('East Tech Zone', 'REG-EAST', 'IT Corridor, Whitefield & Outer Ring Road', 12.9833, 77.7499, 15.0, 'active'),
  ('South District', 'REG-SOUTH', 'Koramangala, Jayanagar & Educational institutions', 12.9250, 77.5938, 12.0, 'active'),
  ('West Sector', 'REG-WEST', 'Industrial belt & Western suburbs', 12.9784, 77.5342, 14.0, 'active')
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 3. OPERATOR REGIONS ASSIGNMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.operator_regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  region_id UUID NOT NULL REFERENCES public.regions(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(operator_id, region_id)
);

CREATE INDEX IF NOT EXISTS idx_operator_regions_op ON public.operator_regions(operator_id);
CREATE INDEX IF NOT EXISTS idx_operator_regions_reg ON public.operator_regions(region_id);

-- Helper function: Check if operator is assigned to a specific region
CREATE OR REPLACE FUNCTION public.is_operator_for_region(target_region_id UUID)
RETURNS BOOLEAN AS $$
  SELECT (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.operator_regions 
      WHERE operator_id = auth.uid() AND region_id = target_region_id
    )
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ============================================================================
-- 4. UPGRADE INCIDENTS TABLE
-- ============================================================================
ALTER TABLE public.incidents
  ADD COLUMN IF NOT EXISTS region_id UUID REFERENCES public.regions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_incidents_region_id ON public.incidents(region_id);
CREATE INDEX IF NOT EXISTS idx_incidents_priority ON public.incidents(priority);
CREATE INDEX IF NOT EXISTS idx_incidents_verified_by ON public.incidents(verified_by);

-- Function to automatically assign closest region when incident coordinates are provided
CREATE OR REPLACE FUNCTION public.assign_incident_region()
RETURNS TRIGGER AS $$
DECLARE
  closest_region_id UUID;
BEGIN
  IF NEW.region_id IS NULL AND NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
    SELECT id INTO closest_region_id
    FROM public.regions
    WHERE status = 'active'
    ORDER BY (
      (center_lat - NEW.latitude)^2 + (center_lng - NEW.longitude)^2
    ) ASC
    LIMIT 1;
    
    NEW.region_id := closest_region_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_incident_region ON public.incidents;
CREATE TRIGGER trg_assign_incident_region
  BEFORE INSERT OR UPDATE OF latitude, longitude ON public.incidents
  FOR EACH ROW EXECUTE FUNCTION public.assign_incident_region();

-- Populate existing incidents with nearest regions
UPDATE public.incidents
SET region_id = (
  SELECT id FROM public.regions WHERE status = 'active'
  ORDER BY ((center_lat - latitude)^2 + (center_lng - longitude)^2) ASC
  LIMIT 1
)
WHERE region_id IS NULL;

-- ============================================================================
-- 5. AUDIT LOGS & ACTION HISTORY TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES public.incidents(id) ON DELETE CASCADE,
  region_id UUID REFERENCES public.regions(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT,
  actor_role TEXT,
  action_type TEXT NOT NULL, -- e.g. 'VERIFY', 'REJECT', 'STATUS_CHANGE', 'PRIORITY_UPDATE', 'ASSIGN_OPERATOR', 'ROLE_CHANGE', 'REGION_CREATE'
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_incident ON public.audit_logs(incident_id);
CREATE INDEX IF NOT EXISTS idx_audit_region ON public.audit_logs(region_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON public.audit_logs(created_at DESC);

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES FOR RBAC
-- ============================================================================

ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operator_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- REGIONS POLICIES:
-- Everyone (citizens, operators, admins, anon) can view active regions
DROP POLICY IF EXISTS "Active regions viewable by all" ON public.regions;
CREATE POLICY "Active regions viewable by all"
  ON public.regions FOR SELECT
  USING (true);

-- Only admins can insert, update, or delete regions
DROP POLICY IF EXISTS "Admins can manage regions" ON public.regions;
CREATE POLICY "Admins can manage regions"
  ON public.regions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- OPERATOR REGIONS POLICIES:
-- Authenticated users can view operator assignments
DROP POLICY IF EXISTS "Operator assignments viewable by authenticated users" ON public.operator_regions;
CREATE POLICY "Operator assignments viewable by authenticated users"
  ON public.operator_regions FOR SELECT
  USING (auth.role() = 'authenticated');

-- Only admins can manage operator assignments
DROP POLICY IF EXISTS "Admins can manage operator assignments" ON public.operator_regions;
CREATE POLICY "Admins can manage operator assignments"
  ON public.operator_regions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- PROFILES SECURITY:
-- Prevent citizens & operators from elevating their own role
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id AND (
      public.is_admin() OR role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    )
  );

-- Admins can update any profile (e.g. promote/demote roles)
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles"
  ON public.profiles FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- AUDIT LOGS POLICIES:
-- Operators and Admins can view audit logs
DROP POLICY IF EXISTS "Operators and Admins can view audit logs" ON public.audit_logs;
CREATE POLICY "Operators and Admins can view audit logs"
  ON public.audit_logs FOR SELECT
  USING (
    public.is_admin() OR (
      public.is_operator() AND (
        region_id IS NULL OR public.is_operator_for_region(region_id)
      )
    )
  );

-- Operators and Admins can insert audit logs
DROP POLICY IF EXISTS "Operators and Admins can insert audit logs" ON public.audit_logs;
CREATE POLICY "Operators and Admins can insert audit logs"
  ON public.audit_logs FOR INSERT
  WITH CHECK (public.is_operator());

-- INCIDENTS UPDATE ENHANCEMENT:
-- Operators can update incidents in their assigned region; Admins can update any incident
DROP POLICY IF EXISTS "Operators and Admins can verify and update incidents" ON public.incidents;
CREATE POLICY "Operators and Admins can verify and update incidents"
  ON public.incidents FOR UPDATE
  USING (
    public.is_admin() OR 
    (public.is_operator() AND (region_id IS NULL OR public.is_operator_for_region(region_id))) OR
    (auth.uid() = user_id)
  )
  WITH CHECK (
    public.is_admin() OR 
    (public.is_operator() AND (region_id IS NULL OR public.is_operator_for_region(region_id))) OR
    (auth.uid() = user_id)
  );

-- Admins can delete any incident (moderation); Users can delete their own
DROP POLICY IF EXISTS "Creators or Admins can delete incidents" ON public.incidents;
CREATE POLICY "Creators or Admins can delete incidents"
  ON public.incidents FOR DELETE
  USING (auth.uid() = user_id OR public.is_admin());

-- ============================================================================
-- 7. REALTIME PUBLICATION
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'regions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.regions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'operator_regions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.operator_regions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'audit_logs') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_logs;
  END IF;
END $$;

-- ============================================================================
-- 8. PERMISSIONS & GRANTS
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated;

-- Function for Admins to quickly assign a user to role
CREATE OR REPLACE FUNCTION public.set_user_role(target_user_id UUID, new_role TEXT)
RETURNS JSONB AS $$
DECLARE
  calling_role TEXT;
BEGIN
  SELECT role INTO calling_role FROM public.profiles WHERE id = auth.uid();
  IF calling_role <> 'admin' THEN
    RAISE EXCEPTION 'Only administrators can change user roles.';
  END IF;

  IF new_role NOT IN ('citizen', 'operator', 'admin') THEN
    RAISE EXCEPTION 'Invalid role. Must be citizen, operator, or admin.';
  END IF;

  UPDATE public.profiles
  SET role = new_role, updated_at = NOW()
  WHERE id = target_user_id;

  INSERT INTO public.audit_logs (actor_id, actor_name, actor_role, action_type, details)
  VALUES (
    auth.uid(),
    (SELECT full_name FROM public.profiles WHERE id = auth.uid()),
    'admin',
    'ROLE_CHANGE',
    jsonb_build_object('target_user_id', target_user_id, 'new_role', new_role)
  );

  RETURN jsonb_build_object('success', true, 'user_id', target_user_id, 'role', new_role);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
