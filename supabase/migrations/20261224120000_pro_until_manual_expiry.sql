-- Manual Pro grants (admin "Give Premium") expire after 1 month.
--
-- profiles.pro_until holds the expiry date for manually granted Pro.
-- Paid plans keep pro_until = NULL (the payment webhook clears it), so
-- the daily job below only ever expires manual grants, never paying users.
--
-- Run this in the Supabase SQL editor BEFORE merging the code change,
-- otherwise the admin users page cannot read pro_until.

alter table public.profiles
  add column if not exists pro_until timestamptz;

comment on column public.profiles.pro_until is
  'Expiry for manually granted Pro (admin Give Premium = +1 month). NULL for paid plans and free users.';

-- Daily job: downgrade manual Pro grants past their pro_until date.
create extension if not exists pg_cron;

select cron.unschedule('expire-manual-pro')
where exists (select 1 from cron.job where jobname = 'expire-manual-pro');

select cron.schedule(
  'expire-manual-pro',
  '15 3 * * *',
  $$
    update public.profiles
    set plan = 'free', pro_until = null
    where plan = 'pro'
      and pro_until is not null
      and pro_until < now();
  $$
);
