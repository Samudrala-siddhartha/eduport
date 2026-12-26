-- 0006_extend_roles_and_cross_user_access.sql
--
-- Phase 4: Extend EduPort schema for multi-role (Student / HOD / HR / Admin).
--
-- Changes:
--   1. Extend public.app_role enum with 'hod' and 'hr'.
--   2. Add soft-delete (deleted_at) columns to all user-owned tables.
--   3. Create institutional tables: departments, academic_years.
--   4. Create assignment tables: hod_assignments, hr_assignments.
--   5. Create explicit profile-share table: profile_shares (Admin/HOD -> HR).
--   6. Create workshop_requests table (Student -> HOD).
--   7. Create audit_logs table (security audit trail).
--   8. Create two_factor_secrets table (Admin 2FA TOTP).
--   9. Create certification_recommendations table (AI career-gap output).
--  10. Enable RLS and least-privilege grants on all new tables.
--  11. Update existing RLS policies to exclude soft-deleted rows.

-- ============================================================
-- 1. Extend app_role enum (PostgreSQL: ADD VALUE only, never remove)
-- ============================================================
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'hod';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'hr';

-- ============================================================
-- 2. Soft-delete columns on all user-owned tables
-- ============================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.education ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.experience ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.skills ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.target_roles ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.skill_gap_assessments ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.roadmaps ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.task_completions ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.user_data ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- ============================================================
-- 3. Institutional tables
-- ============================================================

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  head_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  year text not null unique,           -- e.g. "2024-25"
  is_active boolean not null default false,
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ============================================================
-- 4. Role assignment tables
-- ============================================================

create table public.hod_assignments (
  id uuid primary key default gen_random_uuid(),
  hod_id uuid not null references public.profiles(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null, -- admin who assigned
  assigned_at timestamptz not null default now(),
  active boolean not null default true,
  deleted_at timestamptz,
  unique (hod_id, department_id)
);

create table public.hr_assignments (
  id uuid primary key default gen_random_uuid(),
  hr_id uuid not null references public.profiles(id) on delete cascade,
  permissions jsonb not null default '{}'::jsonb, -- e.g. {"view_portfolios": true, "view_resumes": true}
  assigned_by uuid references public.profiles(id) on delete set null, -- admin who assigned
  assigned_at timestamptz not null default now(),
  active boolean not null default true,
  deleted_at timestamptz,
  unique (hr_id)
);

-- ============================================================
-- 5. Explicit profile shares (Admin / HOD -> HR)
-- ============================================================

create table public.profile_shares (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  shared_by uuid not null references public.profiles(id) on delete cascade, -- admin or hod
  shared_with_hr_id uuid not null references public.profiles(id) on delete cascade,
  access_level text not null default 'view', -- 'view' | 'review'
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ============================================================
-- 6. Workshop / event requests (Student -> HOD)
-- ============================================================

create table public.workshop_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null default '',
  event_date timestamptz,
  location text not null default '',
  status text not null default 'pending', -- 'pending' | 'approved' | 'rejected'
  reviewed_by uuid references public.profiles(id) on delete set null, -- hod who reviewed
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ============================================================
-- 7. Audit log (security audit trail)
-- ============================================================

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role public.app_role,
  action text not null,                 -- e.g. 'account.create', 'profile.share', 'account.revoke'
  target_type text not null,            -- e.g. 'profile', 'department', 'workshop_request'
  target_id text,                       -- id of the affected row (text to allow various types)
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  ip_address text
);

-- ============================================================
-- 8. Two-factor secrets (Admin 2FA TOTP)
-- ============================================================

create table public.two_factor_secrets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  secret_hash text not null,            -- hashed TOTP secret (bcrypt/argon2)
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

-- ============================================================
-- 9. Certification recommendations (AI career-gap output)
-- ============================================================

create table public.certification_recommendations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  roadmap_id uuid references public.roadmaps(id) on delete set null,
  certification_name text not null,
  issuer text not null default '',
  url text not null default '',
  cost text not null default 'free',    -- 'free' | 'paid' | 'varies'
  relevance_score int not null default 0 check (relevance_score between 0 and 100),
  recommended_at timestamptz not null default now(),
  acknowledged boolean not null default false,
  deleted_at timestamptz
);

-- ============================================================
-- 10. RLS on all new tables
-- ============================================================

alter table public.departments enable row level security;
alter table public.academic_years enable row level security;
alter table public.hod_assignments enable row level security;
alter table public.hr_assignments enable row level security;
alter table public.profile_shares enable row level security;
alter table public.workshop_requests enable row level security;
alter table public.audit_logs enable row level security;
alter table public.two_factor_secrets enable row level security;
alter table public.certification_recommendations enable row level security;

-- ============================================================
-- 11. Least-privilege grants (service_role = all, authenticated = limited)
-- ============================================================

revoke all on table
  public.departments,
  public.academic_years,
  public.hod_assignments,
  public.hr_assignments,
  public.profile_shares,
  public.workshop_requests,
  public.audit_logs,
  public.two_factor_secrets,
  public.certification_recommendations
from anon, authenticated;

grant all on table
  public.departments,
  public.academic_years,
  public.hod_assignments,
  public.hr_assignments,
  public.profile_shares,
  public.workshop_requests,
  public.audit_logs,
  public.two_factor_secrets,
  public.certification_recommendations
to service_role;

grant select on table
  public.departments,
  public.academic_years
to authenticated;

grant select, insert on table public.hod_assignments to authenticated;
grant select on table public.hr_assignments to authenticated;
grant select, insert on table public.profile_shares to authenticated;
grant select, insert on table public.workshop_requests to authenticated;
grant select on table public.audit_logs to authenticated;
grant select, insert on table public.two_factor_secrets to authenticated;
grant select on table public.certification_recommendations to authenticated;

-- ============================================================
-- 12. RLS policies: existing tables exclude soft-deleted rows
-- ============================================================

-- Recreate existing policies to add deleted_at IS NULL check
-- (DROP and re-create to avoid duplicates)

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid() and deleted_at is null);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid() and deleted_at is null);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid() and deleted_at is null)
  with check (id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own education" on public.education;
create policy "Users can manage their own education"
  on public.education for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own experience" on public.experience;
create policy "Users can manage their own experience"
  on public.experience for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own skills" on public.skills;
create policy "Users can manage their own skills"
  on public.skills for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own target roles" on public.target_roles;
create policy "Users can manage their own target roles"
  on public.target_roles for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own assessments" on public.skill_gap_assessments;
create policy "Users can manage their own assessments"
  on public.skill_gap_assessments for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own roadmaps" on public.roadmaps;
create policy "Users can manage their own roadmaps"
  on public.roadmaps for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own task completions" on public.task_completions;
create policy "Users can manage their own task completions"
  on public.task_completions for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own portfolio" on public.portfolio;
create policy "Users can manage their own portfolio"
  on public.portfolio for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

drop policy if exists "Users can manage their own private data" on public.user_data;
create policy "Users can manage their own private data"
  on public.user_data for all to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

-- ============================================================
-- 13. RLS policies: new tables
-- ============================================================

-- Departments: authenticated can view active departments
create policy "Authenticated can view active departments"
  on public.departments for select to authenticated
  using (deleted_at is null);

-- Academic years: authenticated can view active years
create policy "Authenticated can view active academic years"
  on public.academic_years for select to authenticated
  using (deleted_at is null);

-- HOD assignments: users can view their own; admins/HODs can view dept assignments
create policy "Users can view their own HOD assignment"
  on public.hod_assignments for select to authenticated
  using (hod_id = auth.uid() and active and deleted_at is null);

create policy "Admins can manage all HOD assignments"
  on public.hod_assignments for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- HR assignments: users can view their own; admins can manage all
create policy "Users can view their own HR assignment"
  on public.hr_assignments for select to authenticated
  using (hr_id = auth.uid() and active and deleted_at is null);

create policy "Admins can manage all HR assignments"
  on public.hr_assignments for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Profile shares: HR can view shares to them; creators can manage their shares
create policy "HR can view shares to them"
  on public.profile_shares for select to authenticated
  using (shared_with_hr_id = auth.uid() and revoked_at is null and deleted_at is null);

create policy "Creators can manage their own profile shares"
  on public.profile_shares for all to authenticated
  using (shared_by = auth.uid() and deleted_at is null)
  with check (shared_by = auth.uid() and deleted_at is null);

-- Workshop requests: students manage their own; HODs/Admins view dept requests
create policy "Students can manage their own workshop requests"
  on public.workshop_requests for all to authenticated
  using (student_id = auth.uid() and deleted_at is null)
  with check (student_id = auth.uid() and deleted_at is null);

create policy "HODs and admins can view workshop requests"
  on public.workshop_requests for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.hod_assignments ha
      where ha.hod_id = auth.uid() and ha.active and ha.deleted_at is null
    )
  );

-- Audit logs: admins can view; system/service inserts
create policy "Admins can view audit logs"
  on public.audit_logs for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- Two-factor secrets: users view their own; admins manage all
create policy "Users can view their own 2FA secret"
  on public.two_factor_secrets for select to authenticated
  using (user_id = auth.uid());

create policy "Admins can manage all 2FA secrets"
  on public.two_factor_secrets for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Certification recommendations: students view their own
create policy "Students can view their own certification recommendations"
  on public.certification_recommendations for select to authenticated
  using (student_id = auth.uid() and deleted_at is null);

create policy "System can manage certification recommendations"
  on public.certification_recommendations for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or student_id = auth.uid())
  with check (public.has_role(auth.uid(), 'admin') or student_id = auth.uid());

-- ============================================================
-- 14. Indexes for performance
-- ============================================================

create index idx_departments_head on public.departments(head_id);
create index idx_hod_assignments_hod on public.hod_assignments(hod_id);
create index idx_hod_assignments_dept on public.hod_assignments(department_id);
create index idx_hr_assignments_hr on public.hr_assignments(hr_id);
create index idx_profile_shares_student on public.profile_shares(student_id);
create index idx_profile_shares_hr on public.profile_shares(shared_with_hr_id);
create index idx_workshop_requests_student on public.workshop_requests(student_id);
create index idx_workshop_requests_status on public.workshop_requests(status);
create index idx_audit_logs_actor on public.audit_logs(actor_id);
create index idx_audit_logs_created on public.audit_logs(created_at);
create index idx_two_factor_secrets_user on public.two_factor_secrets(user_id);
create index idx_cert_recs_student on public.certification_recommendations(student_id);
create index idx_profiles_deleted on public.profiles(deleted_at);
