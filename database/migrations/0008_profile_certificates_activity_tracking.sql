-- 0008_profile_certificates_activity_tracking.sql
--
-- Phase 6: Profile images, certificate gallery, student activity tracking,
-- and enhanced sharing for cross-role access.

-- ============================================================
-- 1. Add avatar_url and last_activity_at to profiles
-- ============================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_activity_at timestamptz;

-- ============================================================
-- 2. Certificates table (dedicated certificate storage with gallery)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  issuer TEXT NOT NULL DEFAULT '',
  credential_id TEXT NOT NULL DEFAULT '',
  issue_date DATE,
  expiry_date DATE,
  description TEXT NOT NULL DEFAULT '',
  file_name TEXT,
  file_size_kb INT,
  mime_type TEXT,
  storage_path TEXT,
  thumbnail_path TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified', -- 'unverified' | 'pending' | 'verified' | 'rejected' | 'expired'
  verification_note TEXT NOT NULL DEFAULT '',
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  duplicate_of UUID REFERENCES public.certificates(id) ON DELETE SET NULL,
  document_fingerprint TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  visible_in_portfolio BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_certificates_user ON public.certificates(user_id);
CREATE INDEX IF NOT EXISTS idx_certificates_status ON public.certificates(verification_status);
CREATE INDEX IF NOT EXISTS idx_certificates_deleted ON public.certificates(deleted_at);

-- ============================================================
-- 3. Student activity tracking (for HOD idle detection)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.student_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_type TEXT NOT NULL, -- 'upload' | 'roadmap_progress' | 'profile_update' | 'login' | 'certificate_add'
  activity_date DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'utc')::DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_activity_student ON public.student_activity(student_id);
CREATE INDEX IF NOT EXISTS idx_student_activity_date ON public.student_activity(activity_date);

-- ============================================================
-- 4. HOD verification status (Admin verifies HOD accounts)
-- ============================================================
ALTER TABLE public.hod_assignments ADD COLUMN IF NOT EXISTS verified_by_admin BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.hod_assignments ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE public.hod_assignments ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- ============================================================
-- 5. Profile sharing access log (track who views shared portfolios)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profile_share_access_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  share_id UUID NOT NULL REFERENCES public.profile_shares(id) ON DELETE CASCADE,
  viewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewer_role public.app_role NOT NULL,
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address TEXT
);

CREATE INDEX IF NOT EXISTS idx_share_access_log_share ON public.profile_share_access_log(share_id);
CREATE INDEX IF NOT EXISTS idx_share_access_log_viewer ON public.profile_share_access_log(viewer_id);

-- ============================================================
-- 6. RLS on new tables
-- ============================================================
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_share_access_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.certificates, public.student_activity, public.profile_share_access_log FROM anon, authenticated;
GRANT ALL ON TABLE public.certificates, public.student_activity, public.profile_share_access_log TO service_role;

-- Certificates: users manage their own
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.certificates TO authenticated;
CREATE POLICY "Users can manage their own certificates"
  ON public.certificates FOR ALL TO authenticated
  USING (user_id = auth.uid() AND deleted_at IS NULL)
  WITH CHECK (user_id = auth.uid() AND deleted_at IS NULL);
-- Admins/HODs/HR can view certificates of students they're authorized for
CREATE POLICY "Authorized roles can view certificates"
  ON public.certificates FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL AND (
      public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'hr')
      OR EXISTS (
        SELECT 1 FROM public.hod_assignments ha
        WHERE ha.hod_id = auth.uid() AND ha.active AND ha.deleted_at IS NULL
      )
    )
  );

-- Student activity: students insert their own, HODs/Admins view
GRANT SELECT, INSERT ON TABLE public.student_activity TO authenticated;
CREATE POLICY "Students can insert their own activity"
  ON public.student_activity FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid());
CREATE POLICY "HODs and admins can view student activity"
  ON public.student_activity FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.hod_assignments ha
      WHERE ha.hod_id = auth.uid() AND ha.active AND ha.deleted_at IS NULL
    )
  );

-- Share access log: system inserts, authorized roles view
GRANT SELECT, INSERT ON TABLE public.profile_share_access_log TO authenticated;
CREATE POLICY "System can insert share access logs"
  ON public.profile_share_access_log FOR INSERT TO authenticated
  WITH CHECK (true);
CREATE POLICY "Authorized roles can view share access logs"
  ON public.profile_share_access_log FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR viewer_id = auth.uid()
  );

-- ============================================================
-- 7. Update profile RLS to include avatar_url
-- ============================================================
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() AND deleted_at IS NULL);

-- ============================================================
-- 8. Indexes for performance
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_profiles_avatar ON public.profiles(avatar_url);
CREATE INDEX IF NOT EXISTS idx_profiles_last_activity ON public.profiles(last_activity_at);
