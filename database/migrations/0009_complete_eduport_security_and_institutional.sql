-- 0009_complete_eduport_security_and_institutional.sql
--
-- EduPort Final Production Hardening & Multi-Role Institutional Migration.
-- SAFE & IDEMPOTENT: Does NOT drop existing tables or overwrite production data.
-- SUPERSEDES unsafe draft policies in 0006/0007/0008 (specifically:
--   - revokes UPDATE on user_roles from authenticated
--   - removes client-controlled account_type trust in handle_new_user()
--   - enforces strict department isolation on certificates & student_activity
--   - prevents students from self-verifying credentials
--   - adds private bucket 'eduport-private-media' with owner-scoped RLS)
--
-- ROLLBACK STRATEGY:
--   All new tables are additive. To roll back, restore previous trigger/policy
--   definitions from 0000/0003/0004 and drop only newly added tables if empty.
--   Never run destructive drops on tables holding production data.

-- ============================================================
-- 1. Roles enum (safe, additive)
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('student', 'hod', 'hr', 'admin');
  ELSE
    ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'hod';
    ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'hr';
  END IF;
END $$;

-- ============================================================
-- 2. Extend existing profiles & user_roles safely
-- ============================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_activity_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_account_status_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_account_status_check
      CHECK (account_status IN ('pending', 'active', 'suspended', 'rejected'));
  END IF;
END $$;

ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_roles_status_check'
  ) THEN
    ALTER TABLE public.user_roles
      ADD CONSTRAINT user_roles_status_check
      CHECK (status IN ('pending', 'active', 'revoked'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_roles_user_status ON public.user_roles(user_id, status);

-- CRITICAL SECURITY FIX: Clients may NEVER write or mutate public.user_roles directly.
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM anon, authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

-- Preserve exact signature: has_role(_user_id uuid, _role public.app_role)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- CRITICAL SECURITY FIX: handle_new_user() NEVER trusts client metadata for privileged roles.
-- Every new signup starts strictly as an active 'student'.
-- HOD and HR roles must be requested via public.account_requests and approved by an Admin.
-- Admin role is NEVER granted by signup metadata or client email matching.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_seed, account_status)
  VALUES (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, 'student'), '@', 1)),
    md5(new.id::text),
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role, status)
  VALUES (new.id, 'student'::public.app_role, 'active')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN new;
END;
$$;

-- Trusted server-only bootstrap for the initial administrator (service_role ONLY).
-- Never callable from browsers or authenticated users.
CREATE OR REPLACE FUNCTION public.bootstrap_initial_admin(_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  _target_id uuid;
BEGIN
  IF lower(trim(_email)) <> 'siddu.dude.dev@gmail.com' THEN
    RAISE EXCEPTION 'Only the designated initial administrator email may be bootstrapped';
  END IF;

  SELECT u.id INTO _target_id
  FROM auth.users u
  WHERE lower(u.email) = 'siddu.dude.dev@gmail.com'
    AND u.email_confirmed_at IS NOT NULL
  LIMIT 1;

  IF _target_id IS NULL THEN
    RAISE EXCEPTION 'Designated admin user not found or email not confirmed';
  END IF;

  INSERT INTO public.user_roles (user_id, role, status, approved_at)
  VALUES (_target_id, 'admin'::public.app_role, 'active', now())
  ON CONFLICT (user_id, role) DO UPDATE
    SET status = 'active', approved_at = now(), updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_initial_admin(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_initial_admin(text) TO service_role;

-- ============================================================
-- 3. Private Storage Bucket: eduport-private-media (10 MB max)
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'eduport-private-media',
  'eduport-private-media',
  false,
  10485760,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "eduport media owner select" ON storage.objects;
CREATE POLICY "eduport media owner select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'eduport-private-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "eduport media owner insert" ON storage.objects;
CREATE POLICY "eduport media owner insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'eduport-private-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "eduport media owner update" ON storage.objects;
CREATE POLICY "eduport media owner update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'eduport-private-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'eduport-private-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "eduport media owner delete" ON storage.objects;
CREATE POLICY "eduport media owner delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'eduport-private-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================
-- 4. Audit logs (append-only, admin-readable)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role public.app_role,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  outcome text NOT NULL DEFAULT 'success',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS outcome text NOT NULL DEFAULT 'success';

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_logs FROM anon, authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;

DROP POLICY IF EXISTS "Admins can view audit logs" ON public.audit_logs;
CREATE POLICY "Admins can view audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action);

-- ============================================================
-- 5. Departments, Sections, Memberships & Multi-HOD Assignments
-- ============================================================
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  head_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.department_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  name text NOT NULL,
  batch text NOT NULL DEFAULT '',
  academic_year text NOT NULL DEFAULT '',
  semester text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (department_id, name, batch, academic_year, semester)
);

CREATE TABLE IF NOT EXISTS public.department_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  section_id uuid REFERENCES public.department_sections(id) ON DELETE SET NULL,
  batch text NOT NULL DEFAULT '',
  academic_year text NOT NULL DEFAULT '',
  semester text NOT NULL DEFAULT '',
  membership_type text NOT NULL CHECK (membership_type IN ('primary', 'secondary')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'inactive')),
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, department_id)
);

-- At most one active/pending PRIMARY department per student
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_primary_membership
  ON public.department_memberships(student_id)
  WHERE membership_type = 'primary' AND status IN ('pending', 'approved');

CREATE TABLE IF NOT EXISTS public.hod_department_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hod_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  assignment_type text NOT NULL CHECK (assignment_type IN ('primary', 'secondary')),
  permissions jsonb NOT NULL DEFAULT '{"view_students": true, "view_analytics": true, "review_credentials": false, "manage_workshops": false}'::jsonb,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hod_id, department_id)
);

-- At most one active PRIMARY HOD per department
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_primary_hod_per_dept
  ON public.hod_department_assignments(department_id)
  WHERE assignment_type = 'primary' AND status = 'active';

-- Authorization helpers (fixed search_path)
CREATE OR REPLACE FUNCTION public.is_hod_for_department(_hod_id uuid, _department_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT public.has_role(_hod_id, 'hod')
    AND EXISTS (
      SELECT 1 FROM public.hod_department_assignments hda
      WHERE hda.hod_id = _hod_id
        AND hda.department_id = _department_id
        AND hda.status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_hod_for_student(_hod_id uuid, _student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT public.has_role(_hod_id, 'hod')
    AND EXISTS (
      SELECT 1
      FROM public.hod_department_assignments hda
      JOIN public.department_memberships dm ON dm.department_id = hda.department_id
      WHERE hda.hod_id = _hod_id
        AND hda.status = 'active'
        AND dm.student_id = _student_id
        AND dm.status = 'approved'
    );
$$;

REVOKE ALL ON FUNCTION public.is_hod_for_department(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_hod_for_student(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_hod_for_department(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_hod_for_student(uuid, uuid) TO authenticated, service_role;

ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hod_department_assignments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.departments, public.department_sections, public.department_memberships, public.hod_department_assignments FROM anon, authenticated;
GRANT ALL ON public.departments, public.department_sections, public.department_memberships, public.hod_department_assignments TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.departments, public.department_sections, public.department_memberships, public.hod_department_assignments TO authenticated;

DROP POLICY IF EXISTS "Authenticated can view active departments" ON public.departments;
CREATE POLICY "Authenticated can view active departments"
  ON public.departments FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND is_active = true);

DROP POLICY IF EXISTS "Admins manage departments" ON public.departments;
CREATE POLICY "Admins manage departments"
  ON public.departments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Authenticated can view active sections" ON public.department_sections;
CREATE POLICY "Authenticated can view active sections"
  ON public.department_sections FOR SELECT TO authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Admins manage department sections" ON public.department_sections;
CREATE POLICY "Admins manage department sections"
  ON public.department_sections FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Students view own department memberships" ON public.department_memberships;
CREATE POLICY "Students view own department memberships"
  ON public.department_memberships FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR public.is_hod_for_department(auth.uid(), department_id)
  );

DROP POLICY IF EXISTS "Students request own department membership" ON public.department_memberships;
CREATE POLICY "Students request own department membership"
  ON public.department_memberships FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() AND status = 'pending');

DROP POLICY IF EXISTS "Admins manage department memberships" ON public.department_memberships;
CREATE POLICY "Admins manage department memberships"
  ON public.department_memberships FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "HODs view own assignments; admins view all" ON public.hod_department_assignments;
CREATE POLICY "HODs view own assignments; admins view all"
  ON public.hod_department_assignments FOR SELECT TO authenticated
  USING (hod_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins manage HOD assignments" ON public.hod_department_assignments;
CREATE POLICY "Admins manage HOD assignments"
  ON public.hod_department_assignments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ============================================================
-- 6. Account Requests & Approval Workflow (HOD / HR only)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.account_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_role public.app_role NOT NULL CHECK (requested_role IN ('hod', 'hr')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  full_name text NOT NULL,
  institutional_email text NOT NULL,
  employee_id text NOT NULL DEFAULT '',
  designation text NOT NULL DEFAULT '',
  institution text NOT NULL DEFAULT '',
  organization text NOT NULL DEFAULT '',
  requested_department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  requested_department_name text NOT NULL DEFAULT '',
  supporting_notes text NOT NULL DEFAULT '',
  supporting_document_path text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  decision_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_account_request
  ON public.account_requests(user_id, requested_role)
  WHERE status = 'pending';

ALTER TABLE public.account_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_requests FROM anon, authenticated;
GRANT ALL ON public.account_requests TO service_role;
GRANT SELECT, INSERT ON public.account_requests TO authenticated;

DROP POLICY IF EXISTS "Users view own requests; admins view all" ON public.account_requests;
CREATE POLICY "Users view own requests; admins view all"
  ON public.account_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users submit own pending request" ON public.account_requests;
CREATE POLICY "Users submit own pending request"
  ON public.account_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'pending'
    AND requested_role IN ('hod', 'hr')
  );

-- Transactional Admin approval/rejection RPC (prevents self-approval & duplicate role rows)
CREATE OR REPLACE FUNCTION public.review_account_request(
  _request_id uuid,
  _decision text,
  _reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  _req public.account_requests%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only authorized administrators can review account requests';
  END IF;

  IF _decision NOT IN ('approved', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Invalid decision: %', _decision;
  END IF;

  SELECT * INTO _req FROM public.account_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account request not found';
  END IF;

  IF _req.user_id = auth.uid() THEN
    RAISE EXCEPTION 'Self-approval is prohibited';
  END IF;

  UPDATE public.account_requests
  SET status = _decision,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      decision_reason = coalesce(_reason, ''),
      updated_at = now()
  WHERE id = _request_id;

  IF _decision = 'approved' THEN
    INSERT INTO public.user_roles (user_id, role, status, approved_by, approved_at)
    VALUES (_req.user_id, _req.requested_role, 'active', auth.uid(), now())
    ON CONFLICT (user_id, role) DO UPDATE
      SET status = 'active',
          approved_by = auth.uid(),
          approved_at = now(),
          updated_at = now();

    IF _req.requested_role = 'hod' AND _req.requested_department_id IS NOT NULL THEN
      INSERT INTO public.hod_department_assignments (hod_id, department_id, assignment_type, status, assigned_by)
      VALUES (_req.user_id, _req.requested_department_id, 'secondary', 'active', auth.uid())
      ON CONFLICT (hod_id, department_id) DO UPDATE
        SET status = 'active', updated_at = now();
    END IF;
  ELSIF _decision = 'suspended' THEN
    UPDATE public.user_roles
    SET status = 'revoked', updated_at = now()
    WHERE user_id = _req.user_id AND role = _req.requested_role;
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, outcome, metadata)
  VALUES (
    auth.uid(),
    'admin',
    'account_request.' || _decision,
    'account_request',
    _request_id::text,
    'success',
    jsonb_build_object(
      'target_user_id', _req.user_id,
      'requested_role', _req.requested_role,
      'reason', coalesce(_reason, '')
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_account_request(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_account_request(uuid, text, text) TO authenticated;

-- ============================================================
-- 7. Two-Level Credential Verification (HOD -> Admin + Separate Issuer Status)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.credential_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  credential_id text NOT NULL,
  certificate_title text NOT NULL DEFAULT '',
  issuer text NOT NULL DEFAULT '',
  hod_status text NOT NULL DEFAULT 'pending' CHECK (hod_status IN ('pending', 'approved', 'rejected')),
  hod_reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  hod_reviewed_at timestamptz,
  hod_reason text NOT NULL DEFAULT '',
  admin_status text NOT NULL DEFAULT 'pending' CHECK (admin_status IN ('pending', 'verified', 'rejected')),
  admin_reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_reviewed_at timestamptz,
  admin_reason text NOT NULL DEFAULT '',
  issuer_status text NOT NULL DEFAULT 'not_checked' CHECK (issuer_status IN ('not_checked', 'pending', 'verified', 'failed')),
  issuer_checked_at timestamptz,
  issuer_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, credential_id)
);

CREATE TABLE IF NOT EXISTS public.credential_verification_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_id uuid NOT NULL REFERENCES public.credential_verifications(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_role public.app_role NOT NULL,
  level text NOT NULL CHECK (level IN ('hod', 'admin', 'issuer')),
  status text NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.credential_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credential_verification_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.credential_verifications, public.credential_verification_history FROM anon, authenticated;
GRANT ALL ON public.credential_verifications, public.credential_verification_history TO service_role;
GRANT SELECT, INSERT ON public.credential_verifications TO authenticated;
GRANT SELECT ON public.credential_verification_history TO authenticated;

DROP POLICY IF EXISTS "View credential verifications" ON public.credential_verifications;
CREATE POLICY "View credential verifications"
  ON public.credential_verifications FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR public.is_hod_for_student(auth.uid(), student_id)
  );

DROP POLICY IF EXISTS "Students submit own verification request" ON public.credential_verifications;
CREATE POLICY "Students submit own verification request"
  ON public.credential_verifications FOR INSERT TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND hod_status = 'pending'
    AND admin_status = 'pending'
    AND issuer_status = 'not_checked'
  );

DROP POLICY IF EXISTS "View verification history" ON public.credential_verification_history;
CREATE POLICY "View verification history"
  ON public.credential_verification_history FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.credential_verifications cv
      WHERE cv.id = verification_id
        AND (
          cv.student_id = auth.uid()
          OR public.has_role(auth.uid(), 'admin')
          OR public.is_hod_for_student(auth.uid(), cv.student_id)
        )
    )
  );

CREATE OR REPLACE FUNCTION public.review_credential_verification(
  _verification_id uuid,
  _level text,
  _status text,
  _reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  _cv public.credential_verifications%ROWTYPE;
  _role public.app_role;
BEGIN
  SELECT * INTO _cv FROM public.credential_verifications WHERE id = _verification_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Credential verification record not found';
  END IF;

  IF _cv.student_id = auth.uid() THEN
    RAISE EXCEPTION 'Students cannot verify their own credentials';
  END IF;

  IF _level = 'hod' THEN
    IF NOT public.is_hod_for_student(auth.uid(), _cv.student_id) THEN
      RAISE EXCEPTION 'Not authorized to review credentials for this student department';
    END IF;
    IF _status NOT IN ('approved', 'rejected') THEN
      RAISE EXCEPTION 'Invalid HOD review status';
    END IF;
    _role := 'hod';
    UPDATE public.credential_verifications
    SET hod_status = _status,
        hod_reviewer_id = auth.uid(),
        hod_reviewed_at = now(),
        hod_reason = coalesce(_reason, ''),
        updated_at = now()
    WHERE id = _verification_id;

  ELSIF _level = 'admin' THEN
    IF NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Only administrators can perform institutional verification';
    END IF;
    IF _status NOT IN ('verified', 'rejected') THEN
      RAISE EXCEPTION 'Invalid admin verification status';
    END IF;
    _role := 'admin';
    UPDATE public.credential_verifications
    SET admin_status = _status,
        admin_reviewer_id = auth.uid(),
        admin_reviewed_at = now(),
        admin_reason = coalesce(_reason, ''),
        updated_at = now()
    WHERE id = _verification_id;

  ELSIF _level = 'issuer' THEN
    IF NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Only administrators can record external issuer verification status';
    END IF;
    IF _status NOT IN ('not_checked', 'pending', 'verified', 'failed') THEN
      RAISE EXCEPTION 'Invalid external issuer status';
    END IF;
    _role := 'admin';
    UPDATE public.credential_verifications
    SET issuer_status = _status,
        issuer_checked_at = now(),
        issuer_note = coalesce(_reason, ''),
        updated_at = now()
    WHERE id = _verification_id;
  ELSE
    RAISE EXCEPTION 'Invalid verification level: %', _level;
  END IF;

  INSERT INTO public.credential_verification_history (verification_id, reviewer_id, reviewer_role, level, status, reason)
  VALUES (_verification_id, auth.uid(), _role, _level, _status, coalesce(_reason, ''));

  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, outcome, metadata)
  VALUES (
    auth.uid(),
    _role,
    'credential_verification.' || _level || '.' || _status,
    'credential_verification',
    _verification_id::text,
    'success',
    jsonb_build_object('student_id', _cv.student_id, 'reason', coalesce(_reason, ''))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_credential_verification(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_credential_verification(uuid, text, text, text) TO authenticated;

-- Harden existing certificates RLS if table exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'certificates') THEN
    DROP POLICY IF EXISTS "Authorized roles can view certificates" ON public.certificates;
    CREATE POLICY "Authorized roles can view certificates"
      ON public.certificates FOR SELECT TO authenticated
      USING (
        deleted_at IS NULL AND (
          user_id = auth.uid()
          OR public.has_role(auth.uid(), 'admin')
          OR public.is_hod_for_student(auth.uid(), user_id)
        )
      );
  END IF;
END $$;

-- ============================================================
-- 8. HR / Recruiter Portal Tables (strictly share-gated)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.job_postings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization text NOT NULL,
  title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('job', 'internship')),
  location text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  required_skills text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'closed')),
  deadline date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'shortlisted', 'interviewing', 'offered', 'rejected')),
  share_token text,
  student_note text NOT NULL DEFAULT '',
  recruiter_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, student_id)
);

ALTER TABLE public.job_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.job_postings, public.job_applications FROM anon, authenticated;
GRANT ALL ON public.job_postings, public.job_applications TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.job_postings, public.job_applications TO authenticated;

DROP POLICY IF EXISTS "View open jobs or own postings" ON public.job_postings;
CREATE POLICY "View open jobs or own postings"
  ON public.job_postings FOR SELECT TO authenticated
  USING (
    status = 'open'
    OR recruiter_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS "HR manages own job postings" ON public.job_postings;
CREATE POLICY "HR manages own job postings"
  ON public.job_postings FOR INSERT TO authenticated
  WITH CHECK (recruiter_id = auth.uid() AND public.has_role(auth.uid(), 'hr'));

DROP POLICY IF EXISTS "HR updates own job postings" ON public.job_postings;
CREATE POLICY "HR updates own job postings"
  ON public.job_postings FOR UPDATE TO authenticated
  USING (recruiter_id = auth.uid() AND public.has_role(auth.uid(), 'hr'))
  WITH CHECK (recruiter_id = auth.uid() AND public.has_role(auth.uid(), 'hr'));

DROP POLICY IF EXISTS "View own or recruiter job applications" ON public.job_applications;
CREATE POLICY "View own or recruiter job applications"
  ON public.job_applications FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.job_postings jp
      WHERE jp.id = job_id AND jp.recruiter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Students submit own application" ON public.job_applications;
CREATE POLICY "Students submit own application"
  ON public.job_applications FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() AND status = 'applied');

DROP POLICY IF EXISTS "HR updates applications for own jobs" ON public.job_applications;
CREATE POLICY "HR updates applications for own jobs"
  ON public.job_applications FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'hr')
    AND EXISTS (
      SELECT 1 FROM public.job_postings jp
      WHERE jp.id = job_id AND jp.recruiter_id = auth.uid()
    )
  );

-- ============================================================
-- 9. Received Portfolio Links (HOD / HR inbox)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.received_portfolio_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_role public.app_role NOT NULL CHECK (recipient_role IN ('hod', 'hr', 'admin')),
  share_token text NOT NULL,
  candidate_name text NOT NULL DEFAULT '',
  portfolio_title text NOT NULL DEFAULT '',
  expires_at timestamptz,
  internal_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recipient_id, share_token)
);

ALTER TABLE public.received_portfolio_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.received_portfolio_links FROM anon, authenticated;
GRANT ALL ON public.received_portfolio_links TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.received_portfolio_links TO authenticated;

DROP POLICY IF EXISTS "Recipients manage own received portfolio links" ON public.received_portfolio_links;
CREATE POLICY "Recipients manage own received portfolio links"
  ON public.received_portfolio_links FOR ALL TO authenticated
  USING (
    recipient_id = auth.uid()
    AND (
      public.has_role(auth.uid(), 'hod')
      OR public.has_role(auth.uid(), 'hr')
      OR public.has_role(auth.uid(), 'admin')
    )
  )
  WITH CHECK (
    recipient_id = auth.uid()
    AND (
      public.has_role(auth.uid(), 'hod')
      OR public.has_role(auth.uid(), 'hr')
      OR public.has_role(auth.uid(), 'admin')
    )
  );

-- ============================================================
-- 10. Inactivity Engine (strictly qualifying activities; idempotent)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.inactivity_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  period_start_date date NOT NULL,
  threshold_days int NOT NULL CHECK (threshold_days IN (21, 45)),
  message text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, period_start_date, threshold_days)
);

ALTER TABLE public.inactivity_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inactivity_notifications FROM anon, authenticated;
GRANT ALL ON public.inactivity_notifications TO service_role;
GRANT SELECT, UPDATE ON public.inactivity_notifications TO authenticated;

DROP POLICY IF EXISTS "Students manage own inactivity notifications" ON public.inactivity_notifications;
CREATE POLICY "Students manage own inactivity notifications"
  ON public.inactivity_notifications FOR SELECT TO authenticated
  USING (student_id = auth.uid());

DROP POLICY IF EXISTS "Students mark own inactivity notifications read" ON public.inactivity_notifications;
CREATE POLICY "Students mark own inactivity notifications read"
  ON public.inactivity_notifications FOR UPDATE TO authenticated
  USING (student_id = auth.uid())
  WITH CHECK (student_id = auth.uid());

-- Harden student_activity if present: HOD sees ONLY assigned department students
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'student_activity') THEN
    DROP POLICY IF EXISTS "HODs and admins can view student activity" ON public.student_activity;
    CREATE POLICY "HODs and admins can view student activity"
      ON public.student_activity FOR SELECT TO authenticated
      USING (
        student_id = auth.uid()
        OR public.has_role(auth.uid(), 'admin')
        OR public.is_hod_for_student(auth.uid(), student_id)
      );
  END IF;
END $$;

-- Harden profile_share_access_log if present: remove WITH CHECK (true)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profile_share_access_log') THEN
    DROP POLICY IF EXISTS "System can insert share access logs" ON public.profile_share_access_log;
    CREATE POLICY "System can insert share access logs"
      ON public.profile_share_access_log FOR INSERT TO authenticated
      WITH CHECK (viewer_id = auth.uid());
  END IF;
END $$;

-- Server-side idempotent inactivity evaluation helper
CREATE OR REPLACE FUNCTION public.evaluate_student_inactivity(_student_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  _target uuid := coalesce(_student_id, auth.uid());
  _last_task timestamptz;
  _last_cert timestamptz;
  _last_qual timestamptz;
  _days int;
  _period date;
BEGIN
  IF _target IS NULL THEN
    RAISE EXCEPTION 'Target student required';
  END IF;

  IF _target <> auth.uid() AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT max(tc.completed_at) INTO _last_task
  FROM public.task_completions tc
  WHERE tc.user_id = _target;

  SELECT max(sa.created_at) INTO _last_cert
  FROM public.student_activity sa
  WHERE sa.student_id = _target
    AND sa.activity_type IN ('task_completion', 'evidence_upload', 'certificate_upload', 'upload', 'certificate_add', 'roadmap_progress');

  _last_qual := greatest(_last_task, _last_cert);

  IF _last_qual IS NULL THEN
    SELECT p.created_at INTO _last_qual FROM public.profiles p WHERE p.id = _target;
  END IF;

  IF _last_qual IS NULL THEN
    RETURN jsonb_build_object('days_inactive', 0, 'warning_21', false, 'warning_45', false);
  END IF;

  _days := greatest(0, floor(extract(epoch FROM (now() - _last_qual)) / 86400)::int);
  _period := (_last_qual AT TIME ZONE 'UTC')::date;

  IF _days < 21 THEN
    UPDATE public.inactivity_notifications
    SET resolved_at = now()
    WHERE student_id = _target AND resolved_at IS NULL;
  END IF;

  IF _days >= 21 THEN
    INSERT INTO public.inactivity_notifications (student_id, period_start_date, threshold_days, message)
    VALUES (
      _target,
      _period,
      21,
      'Time to get back on track! It''s been 3 weeks since your last milestone.'
    )
    ON CONFLICT (student_id, period_start_date, threshold_days) DO NOTHING;
  END IF;

  IF _days >= 45 THEN
    INSERT INTO public.inactivity_notifications (student_id, period_start_date, threshold_days, message)
    VALUES (
      _target,
      _period,
      45,
      'Notice: Extended Inactivity (45+ days). Your academic progress and roadmap momentum are currently paused.'
    )
    ON CONFLICT (student_id, period_start_date, threshold_days) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'last_qualifying_activity', _last_qual,
    'days_inactive', _days,
    'warning_21', _days >= 21,
    'warning_45', _days >= 45
  );
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_student_inactivity(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluate_student_inactivity(uuid) TO authenticated, service_role;
