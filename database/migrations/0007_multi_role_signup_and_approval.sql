-- 0007_multi_role_signup_and_approval.sql
--
-- Phase 5: Multi-role signup and account approval flow.
--
-- Changes:
--   1. Add `status` column to user_roles ('pending' | 'active' | 'revoked').
--   2. Update handle_new_user() trigger to read account_type from user metadata
--      and assign the appropriate role (student auto-active; hod/hr/admin pending).
--   3. Create server-side functions for admin to approve/revoke roles.
--   4. Grant execute on new functions to authenticated (for self-service) and service_role.

-- ============================================================
-- 1. Add approval status to user_roles
-- ============================================================

alter table public.user_roles add column if not exists status text not null default 'active';
alter table public.user_roles add column if not exists approved_by uuid references public.profiles(id) on delete set null;
alter table public.user_roles add column if not exists approved_at timestamptz;

create index if not exists idx_user_roles_user_status on public.user_roles(user_id, status);
create index if not exists idx_user_roles_status on public.user_roles(status);

-- ============================================================
-- 2. Update handle_new_user() trigger for multi-role assignment
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _account_type text;
  _role public.app_role;
  _status text;
begin
  _account_type := coalesce(new.raw_user_meta_data ->> 'account_type', 'student');

  -- Map account type to DB role. Only 'student' is auto-active; all others need admin approval.
  case _account_type
    when 'student' then _role := 'student'::public.app_role;
    when 'hod' then _role := 'hod'::public.app_role;
    when 'hr' then _role := 'hr'::public.app_role;
    when 'admin' then _role := 'admin'::public.app_role;
    else _role := 'student'::public.app_role;
  end case;

  _status := case when _role = 'student' then 'active' else 'pending' end;

  insert into public.profiles (id, email, full_name, avatar_seed)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'student'), '@', 1)),
    md5(new.id::text)
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role, status)
  values (new.id, _role, _status)
  on conflict (user_id, role) do update
    set status = excluded.status,
        updated_at = now();

  return new;
end;
$$;

-- ============================================================
-- 3. Server-side role management functions (admin only)
-- ============================================================

-- Approve a pending role (admin only)
create or replace function public.approve_user_role(
  _target_user_id uuid,
  _role public.app_role
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'only admins can approve roles';
  end if;

  update public.user_roles
  set status = 'active',
      approved_by = auth.uid(),
      approved_at = now(),
      updated_at = now()
  where user_id = _target_user_id
    and role = _role
    and status = 'pending';

  -- Log the action
  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, metadata)
  values (
    auth.uid(),
    'admin',
    'role.approve',
    'user_role',
    _target_user_id::text,
    jsonb_build_object('role', _role, 'approved_by', auth.uid())
  );
end;
$$;

-- Revoke a role (admin only)
create or replace function public.revoke_user_role(
  _target_user_id uuid,
  _role public.app_role
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'only admins can revoke roles';
  end if;

  update public.user_roles
  set status = 'revoked',
      updated_at = now()
  where user_id = _target_user_id
    and role = _role
    and status in ('active', 'pending');

  -- Log the action
  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, metadata)
  values (
    auth.uid(),
    'admin',
    'role.revoke',
    'user_role',
    _target_user_id::text,
    jsonb_build_object('role', _role, 'revoked_by', auth.uid())
  );
end;
$$;

-- ============================================================
-- 4. Grants
-- ============================================================

revoke all on function public.approve_user_role(uuid, public.app_role) from public, anon, authenticated;
grant execute on function public.approve_user_role(uuid, public.app_role) to authenticated;

revoke all on function public.revoke_user_role(uuid, public.app_role) from public, anon, authenticated;
grant execute on function public.revoke_user_role(uuid, public.app_role) to authenticated;

-- Allow authenticated users to update their own profile metadata (account type at signup)
grant update on public.user_roles to authenticated;
