-- Admin impersonation audit log.
-- Every "View as user" support session writes one row here BEFORE the
-- session swap happens (the server function refuses to start if this
-- insert fails), and stamps ended_at when the admin exits.
-- Run this in Supabase BEFORE merging/deploying feat/admin-impersonation.

create table if not exists public.admin_impersonation_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  admin_email text,
  target_user_id uuid not null,
  target_email text,
  reason text,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create index if not exists admin_impersonation_log_target_idx
  on public.admin_impersonation_log (target_user_id, started_at desc);

alter table public.admin_impersonation_log enable row level security;

-- Admins may read the log; nobody writes through RLS (the server
-- function uses the service role, which bypasses RLS).
drop policy if exists "admins read impersonation log" on public.admin_impersonation_log;
create policy "admins read impersonation log"
  on public.admin_impersonation_log
  for select
  using (public.has_role(auth.uid(), 'admin'));
