-- EduPort core schema. Every table is user-scoped: rows belong to exactly one account.

create type public.app_role as enum ('student', 'admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  headline text not null default '',
  bio text not null default '',
  location text not null default '',
  college text not null default '',
  graduation_year text not null default '',
  phone text not null default '',
  links jsonb not null default '{}'::jsonb,
  avatar_seed text not null default 'edu',
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Roles live ONLY here (never on profiles), checked via has_role().
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create table public.education (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  institution text not null default '',
  degree text not null default '',
  field text not null default '',
  start_year text not null default '',
  end_year text not null default '',
  grade text not null default ''
);

create table public.experience (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default '',
  org text not null default '',
  type text not null default 'internship',
  start_month text not null default '',
  end_month text,
  summary text not null default ''
);

create table public.skills (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  category text not null default '',
  level int not null default 1 check (level between 1 and 5),
  source text not null default 'self',
  updated_at timestamptz not null default now()
);

create table public.target_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id text not null,
  title text not null default '',
  added_at timestamptz not null default now(),
  primary key (user_id, role_id)
);

create table public.skill_gap_assessments (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id text not null default '',
  role_title text not null default '',
  created_at timestamptz not null default now(),
  items jsonb not null default '[]'::jsonb,
  readiness int not null default 0,
  readiness_explainer jsonb not null default '[]'::jsonb
);

create table public.roadmaps (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '',
  role_id text not null default '',
  role_title text not null default '',
  created_at timestamptz not null default now(),
  start_date date,
  duration_weeks int not null default 12,
  weekly_hours int not null default 8,
  budget text not null default 'free-first',
  topics jsonb not null default '[]'::jsonb,
  phases jsonb not null default '[]'::jsonb,
  tasks jsonb not null default '[]'::jsonb,
  feasibility jsonb not null default '{}'::jsonb,
  status text not null default 'active'
);

-- One row per completed task; the composite id makes completion idempotent.
create table public.task_completions (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  roadmap_id text not null,
  task_id text not null,
  activity_date date not null,
  completed_at timestamptz not null default now(),
  activity_minutes int not null default 30
);

create table public.portfolio (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  title text not null default '',
  slug text not null default '',
  sections jsonb not null default '[]'::jsonb,
  share_links jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Evidence vault items, resume sections, immutable snapshots, opportunities,
-- credentials, notifications and AI suggestions, stored per-user as JSON.
create table public.user_data (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index idx_education_user on public.education(user_id);
create index idx_experience_user on public.experience(user_id);
create index idx_skills_user on public.skills(user_id);
create index idx_target_roles_user on public.target_roles(user_id);
create index idx_assessments_user on public.skill_gap_assessments(user_id);
create index idx_roadmaps_user on public.roadmaps(user_id);
create index idx_completions_user on public.task_completions(user_id);
create index idx_completions_roadmap on public.task_completions(roadmap_id);

-- ===== Grants (required for the Data API; RLS alone is not enough) =====
grant select, insert, update, delete on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
grant select, insert, update, delete on
  public.education, public.experience, public.skills, public.target_roles,
  public.skill_gap_assessments, public.roadmaps, public.task_completions,
  public.portfolio, public.user_data
  to authenticated;
grant all on
  public.education, public.experience, public.skills, public.target_roles,
  public.skill_gap_assessments, public.roadmaps, public.task_completions,
  public.portfolio, public.user_data
  to service_role;

-- ===== Row Level Security: each user can only touch their own rows =====
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.education enable row level security;
alter table public.experience enable row level security;
alter table public.skills enable row level security;
alter table public.target_roles enable row level security;
alter table public.skill_gap_assessments enable row level security;
alter table public.roadmaps enable row level security;
alter table public.task_completions enable row level security;
alter table public.portfolio enable row level security;
alter table public.user_data enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid());
create policy "Users can insert their own profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "Users can view their own roles"
  on public.user_roles for select to authenticated
  using (user_id = auth.uid());

create policy "Users can manage their own education"
  on public.education for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users can manage their own experience"
  on public.experience for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users can manage their own skills"
  on public.skills for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users can manage their own target roles"
  on public.target_roles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users can manage their own assessments"
  on public.skill_gap_assessments for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users can manage their own roadmaps"
  on public.roadmaps for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users can manage their own task completions"
  on public.task_completions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users can manage their own portfolio"
  on public.portfolio for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users can manage their own private data"
  on public.user_data for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ===== Create a profile (+ student role) automatically at signup =====
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_seed)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'student'), '@', 1)),
    md5(new.id::text)
  )
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role)
  values (new.id, 'student')
  on conflict (user_id, role) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();