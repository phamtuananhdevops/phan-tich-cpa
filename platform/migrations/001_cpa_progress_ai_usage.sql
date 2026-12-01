-- CPA Platform V0.2 / Supabase SQL migration
-- Run in the intended Supabase project after review.
-- This does NOT alter existing subject-site tables.
create table if not exists public.cpa_user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{"schemaVersion":1,"attempts":[],"completedLessons":[]}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint cpa_progress_payload_size check (octet_length(payload::text) < 200000)
);
alter table public.cpa_user_progress enable row level security;

drop policy if exists "cpa_progress_select_own" on public.cpa_user_progress;
create policy "cpa_progress_select_own" on public.cpa_user_progress
for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "cpa_progress_insert_own" on public.cpa_user_progress;
create policy "cpa_progress_insert_own" on public.cpa_user_progress
for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "cpa_progress_update_own" on public.cpa_user_progress;
create policy "cpa_progress_update_own" on public.cpa_user_progress
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on public.cpa_user_progress from anon;
grant select, insert, update on public.cpa_user_progress to authenticated;

-- Daily AI usage counters: no direct client select/insert/update grants.
-- The SECURITY DEFINER function atomically increments only for the caller's auth.uid().
create table if not exists public.cpa_ai_daily_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  requests integer not null default 0 check (requests >= 0),
  primary key (user_id, usage_date)
);
alter table public.cpa_ai_daily_usage enable row level security;
revoke all on public.cpa_ai_daily_usage from anon, authenticated;

create or replace function public.consume_cpa_ai_credit()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_limit integer := 5; -- Free-tier default. Server/provider must still enforce spending limits.
  v_count integer;
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  insert into public.cpa_ai_daily_usage (user_id, usage_date, requests)
  values (v_user, (now() at time zone 'UTC')::date, 1)
  on conflict (user_id, usage_date)
  do update set requests = public.cpa_ai_daily_usage.requests + 1
  where public.cpa_ai_daily_usage.requests < v_limit
  returning requests into v_count;

  if v_count is null then
    return jsonb_build_object('allowed', false, 'remaining', 0, 'limit', v_limit);
  end if;
  return jsonb_build_object('allowed', true, 'remaining', v_limit - v_count, 'limit', v_limit);
end;
$$;
revoke all on function public.consume_cpa_ai_credit() from public, anon;
grant execute on function public.consume_cpa_ai_credit() to authenticated;

-- TODO production: enforce provider-level monthly spending caps and token telemetry,
-- add paid entitlements ONLY from verified payment webhooks, add pgTAP RLS tests.
