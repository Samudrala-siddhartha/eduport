-- Minimal per-user daily AI quota.
--
-- The table has RLS enabled and no table privileges for anon/authenticated.
-- Counting happens inside a SECURITY DEFINER function so clients cannot reset
-- their own quota; they can only ask the server to consume one unit.

create table if not exists public.ai_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  usage_day date not null,
  count int not null default 0,
  primary key (user_id, usage_day)
);

alter table public.ai_usage enable row level security;

revoke all on table public.ai_usage from anon, authenticated;
grant all on table public.ai_usage to service_role;

create or replace function public.consume_ai_quota(_limit int default 20)
returns int
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller uuid := auth.uid();
  used int;
begin
  if caller is null then
    raise exception 'not authenticated';
  end if;
  if _limit is null or _limit < 1 or _limit > 1000 then
    _limit := 20;
  end if;

  insert into public.ai_usage (user_id, usage_day, count)
  values (caller, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, usage_day)
  do update set count = ai_usage.count + 1
  returning count into used;

  return used;
end;
$$;

revoke all on function public.consume_ai_quota(int) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(int) to authenticated;
