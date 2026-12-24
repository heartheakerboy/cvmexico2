-- AI daily limits (Pro gating) + public endpoint rate limits.
--
-- ai_daily_usage: one counter row per user per day (America/Mexico_City),
-- incremented atomically by increment_ai_daily_usage() before each AI
-- generation. Free plan limit 10/day, Pro 200/day, admin overrides in
-- ai_user_limits (disabled / unlimited / daily_limit / bonus_credits).
--
-- public_rate_limits: same idea for logged-out endpoints, keyed by
-- e.g. 'ats-public:<ip>', 'ats-email:<ip>', 'ats-email-to:<email>'.
--
-- Run this in the Supabase SQL editor BEFORE merging the code change.
-- Until it runs, the code fails open (tools work, limits inactive).

create table if not exists public.ai_daily_usage (
  user_id uuid not null,
  day date not null default (now() at time zone 'America/Mexico_City')::date,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_daily_usage enable row level security;

create table if not exists public.public_rate_limits (
  key text not null,
  day date not null default (now() at time zone 'America/Mexico_City')::date,
  count int not null default 0,
  primary key (key, day)
);
alter table public.public_rate_limits enable row level security;

create or replace function public.increment_ai_daily_usage(p_user_id uuid)
returns int
language sql
security definer
set search_path = public
as $$
  insert into public.ai_daily_usage (user_id, day, count)
  values (p_user_id, (now() at time zone 'America/Mexico_City')::date, 1)
  on conflict (user_id, day)
  do update set count = public.ai_daily_usage.count + 1
  returning count;
$$;

create or replace function public.increment_public_rate_limit(p_key text)
returns int
language sql
security definer
set search_path = public
as $$
  insert into public.public_rate_limits (key, day, count)
  values (p_key, (now() at time zone 'America/Mexico_City')::date, 1)
  on conflict (key, day)
  do update set count = public.public_rate_limits.count + 1
  returning count;
$$;

revoke execute on function public.increment_ai_daily_usage(uuid) from public, anon, authenticated;
revoke execute on function public.increment_public_rate_limit(text) from public, anon, authenticated;
grant execute on function public.increment_ai_daily_usage(uuid) to service_role;
grant execute on function public.increment_public_rate_limit(text) to service_role;
