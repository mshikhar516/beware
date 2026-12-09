-- ============================================================================
-- BEWARE — COMPLETE CONSOLIDATED SUPABASE DATABASE SCHEMA & RLS POLICIES
-- ============================================================================
-- Safe to execute repeatedly in the Supabase SQL Editor.
-- Covers Profiles, RBAC Roles, Incidents, Regions, Operator Assignments,
-- Help Requests (with atomic race-safe acceptance), Volunteer Availability,
-- Zone Discussions, and Audit Logs.
-- ============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 2. PROFILES TABLE & NEW USER HOOK
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  avatar_url TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'operator', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure column 'role' exists if profiles was previously created without it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'operator', 'admin'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- Helper functions for RBAC checks in RLS policies
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT AS $$
  SELECT COALESCE(role, 'citizen') FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_operator()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND role IN ('operator', 'admin')
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Trigger to automatically create a profile when a new user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, avatar_url, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    NEW.raw_user_meta_data->>'avatar_url',
    'citizen' -- Force default citizen role on signup
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 3. REGIONS TABLE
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

-- Seed standard metro regions if not present
INSERT INTO public.regions (name, code, description, center_lat, center_lng, radius_km, status)
VALUES
  ('Central District', 'REG-CENTRAL', 'Downtown, Commercial hub & Transit centers', 12.9716, 77.5946, 10.0, 'active'),
  ('North Sector', 'REG-NORTH', 'Airport corridor, Residential zones & Tech parks', 13.0358, 77.5970, 15.0, 'active'),
  ('East Tech Zone', 'REG-EAST', 'IT Corridor, Whitefield & Outer Ring Road', 12.9833, 77.7499, 15.0, 'active'),
  ('South District', 'REG-SOUTH', 'Koramangala, Jayanagar & Educational institutions', 12.9250, 77.5938, 12.0, 'active'),
  ('West Sector', 'REG-WEST', 'Industrial belt & Western suburbs', 12.9784, 77.5342, 14.0, 'active')
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 4. OPERATOR REGIONS ASSIGNMENTS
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
-- 5. INCIDENTS (DANGER ZONES) TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT DEFAULT 'Community member',
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  severity TEXT NOT NULL DEFAULT 'medium',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  confirm_count INT NOT NULL DEFAULT 0,
  rating DOUBLE PRECISION NOT NULL DEFAULT 0,
  image_url TEXT,
  region_id UUID REFERENCES public.regions(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upgrade existing incidents table if columns are missing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'incidents' AND column_name = 'region_id') THEN
    ALTER TABLE public.incidents ADD COLUMN region_id UUID REFERENCES public.regions(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'incidents' AND column_name = 'priority') THEN
    ALTER TABLE public.incidents ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'incidents' AND column_name = 'verified_by') THEN
    ALTER TABLE public.incidents ADD COLUMN verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'incidents' AND column_name = 'resolution_notes') THEN
    ALTER TABLE public.incidents ADD COLUMN resolution_notes TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'incidents' AND column_name = 'resolved_at') THEN
    ALTER TABLE public.incidents ADD COLUMN resolved_at TIMESTAMPTZ;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_incidents_lat_lng ON public.incidents(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_incidents_category ON public.incidents(category);
CREATE INDEX IF NOT EXISTS idx_incidents_severity ON public.incidents(severity);
CREATE INDEX IF NOT EXISTS idx_incidents_priority ON public.incidents(priority);
CREATE INDEX IF NOT EXISTS idx_incidents_region_id ON public.incidents(region_id);
CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON public.incidents(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_user_id ON public.incidents(user_id);

-- Automatic nearest region assignment trigger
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

-- ============================================================================
-- 6. COMMUNITY HELP REQUESTS & VOLUNTEER AVAILABILITY
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.help_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  requester_name TEXT DEFAULT 'Community member',
  type TEXT NOT NULL DEFAULT 'Need assistance',
  description TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'completed', 'cancelled')),
  responder_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  responder_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_help_requests_status ON public.help_requests(status);
CREATE INDEX IF NOT EXISTS idx_help_requests_created_at ON public.help_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_help_requests_user_id ON public.help_requests(user_id);

-- Atomic stored procedure to prevent volunteer acceptance race conditions:
CREATE OR REPLACE FUNCTION public.accept_help_request_atomic(
  p_request_id UUID,
  p_responder_id UUID,
  p_responder_name TEXT
)
RETURNS JSONB AS $$
DECLARE
  v_updated RECORD;
BEGIN
  UPDATE public.help_requests
  SET 
    status = 'accepted',
    responder_id = p_responder_id,
    responder_name = p_responder_name,
    updated_at = NOW()
  WHERE id = p_request_id 
    AND status = 'open' 
    AND responder_id IS NULL
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Request is no longer open or was already accepted by another volunteer.');
  END IF;

  RETURN jsonb_build_object('success', true, 'data', row_to_json(v_updated));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TABLE IF NOT EXISTS public.volunteer_availability (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Community volunteer',
  skills TEXT[] NOT NULL DEFAULT ARRAY['first_aid'],
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  radius_km DOUBLE PRECISION NOT NULL DEFAULT 3,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_volunteer_available ON public.volunteer_availability(available);
CREATE INDEX IF NOT EXISTS idx_volunteer_lat_lng ON public.volunteer_availability(latitude, longitude);

-- ============================================================================
-- 7. ZONE DISCUSSIONS & AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.zone_discussions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id TEXT NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_name TEXT DEFAULT 'Anonymous',
  comment TEXT NOT NULL,
  rating INT DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_discussions_zone_id ON public.zone_discussions(zone_id);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES public.incidents(id) ON DELETE CASCADE,
  region_id UUID REFERENCES public.regions(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT,
  actor_role TEXT,
  action_type TEXT NOT NULL,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_incident ON public.audit_logs(incident_id);
CREATE INDEX IF NOT EXISTS idx_audit_region ON public.audit_logs(region_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON public.audit_logs(created_at DESC);

-- ============================================================================
-- 8. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operator_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zone_discussions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES RLS
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone"
  ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id AND (
      public.is_admin() OR role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles"
  ON public.profiles FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- REGIONS RLS
DROP POLICY IF EXISTS "Active regions viewable by all" ON public.regions;
CREATE POLICY "Active regions viewable by all"
  ON public.regions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage regions" ON public.regions;
CREATE POLICY "Admins can manage regions"
  ON public.regions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- OPERATOR REGIONS RLS
DROP POLICY IF EXISTS "Operator assignments viewable by authenticated users" ON public.operator_regions;
CREATE POLICY "Operator assignments viewable by authenticated users"
  ON public.operator_regions FOR SELECT
  USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Admins can manage operator assignments" ON public.operator_regions;
CREATE POLICY "Admins can manage operator assignments"
  ON public.operator_regions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- INCIDENTS RLS
DROP POLICY IF EXISTS "Incidents are viewable by everyone" ON public.incidents;
CREATE POLICY "Incidents are viewable by everyone"
  ON public.incidents FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can create incidents" ON public.incidents;
CREATE POLICY "Authenticated users can create incidents"
  ON public.incidents FOR INSERT
  WITH CHECK (auth.role() = 'authenticated' AND (user_id IS NULL OR user_id = auth.uid()));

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

DROP POLICY IF EXISTS "Creators or Admins can delete incidents" ON public.incidents;
CREATE POLICY "Creators or Admins can delete incidents"
  ON public.incidents FOR DELETE
  USING (auth.uid() = user_id OR public.is_admin());

-- HELP REQUESTS RLS
DROP POLICY IF EXISTS "Help requests viewable by authenticated users" ON public.help_requests;
CREATE POLICY "Help requests viewable by authenticated users"
  ON public.help_requests FOR SELECT
  USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Users can create help requests" ON public.help_requests;
CREATE POLICY "Users can create help requests"
  ON public.help_requests FOR INSERT
  WITH CHECK (auth.role() = 'authenticated' AND user_id = auth.uid());

DROP POLICY IF EXISTS "Users and helpers can update help requests" ON public.help_requests;
CREATE POLICY "Users and helpers can update help requests"
  ON public.help_requests FOR UPDATE
  USING (
    auth.role() = 'authenticated' AND (
      user_id = auth.uid()
      OR responder_id = auth.uid()
      OR (status = 'open' AND responder_id IS NULL)
    )
  )
  WITH CHECK (
    auth.role() = 'authenticated' AND (
      user_id = auth.uid()
      OR responder_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Requesters can delete their requests" ON public.help_requests;
CREATE POLICY "Requesters can delete their requests"
  ON public.help_requests FOR DELETE
  USING (auth.uid() = user_id);

-- VOLUNTEER AVAILABILITY RLS
DROP POLICY IF EXISTS "Available volunteers viewable by authenticated users" ON public.volunteer_availability;
CREATE POLICY "Available volunteers viewable by authenticated users"
  ON public.volunteer_availability FOR SELECT
  USING (auth.role() = 'authenticated' AND (available = true OR user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can insert their availability" ON public.volunteer_availability;
CREATE POLICY "Users can insert their availability"
  ON public.volunteer_availability FOR INSERT
  WITH CHECK (auth.role() = 'authenticated' AND user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their availability" ON public.volunteer_availability;
CREATE POLICY "Users can update their availability"
  ON public.volunteer_availability FOR UPDATE
  USING (auth.role() = 'authenticated' AND user_id = auth.uid())
  WITH CHECK (auth.role() = 'authenticated' AND user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their availability" ON public.volunteer_availability;
CREATE POLICY "Users can delete their availability"
  ON public.volunteer_availability FOR DELETE
  USING (auth.role() = 'authenticated' AND user_id = auth.uid());

-- ZONE DISCUSSIONS RLS
DROP POLICY IF EXISTS "Discussions viewable by everyone" ON public.zone_discussions;
CREATE POLICY "Discussions viewable by everyone"
  ON public.zone_discussions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can post discussions" ON public.zone_discussions;
CREATE POLICY "Authenticated users can post discussions"
  ON public.zone_discussions FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

-- AUDIT LOGS RLS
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

DROP POLICY IF EXISTS "Operators and Admins can insert audit logs" ON public.audit_logs;
CREATE POLICY "Operators and Admins can insert audit logs"
  ON public.audit_logs FOR INSERT
  WITH CHECK (public.is_operator());

-- ============================================================================
-- 9. REALTIME PUBLICATION ENABLEMENT
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'incidents') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.incidents;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'help_requests') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.help_requests;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'volunteer_availability') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.volunteer_availability;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'regions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.regions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'operator_regions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.operator_regions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'zone_discussions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.zone_discussions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'audit_logs') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_logs;
  END IF;
END $$;

-- ============================================================================
-- 10. ADMIN RPC FOR SECURE ROLE MANAGEMENT
-- ============================================================================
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

  INSERT INTO public.audit_logs (actor_id, actor_role, action_type, details)
  VALUES (
    auth.uid(),
    'admin',
    'ROLE_CHANGE',
    jsonb_build_object('target_user_id', target_user_id, 'new_role', new_role)
  );

  RETURN jsonb_build_object('success', true, 'target_user_id', target_user_id, 'new_role', new_role);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grants
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated;
