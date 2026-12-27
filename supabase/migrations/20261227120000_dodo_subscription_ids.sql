-- Dodo Payments subscription/customer ids on profiles.
-- Written by the /api/dodo-webhook handler so the panel can cancel the
-- right subscription and so stale events from an old subscription cannot
-- downgrade a user who already resubscribed. Code tolerates these columns
-- being absent (same fallback pattern as pro_until), but run this before
-- switching checkout to Dodo so cancellations work from day one.
alter table public.profiles
  add column if not exists dodo_customer_id text,
  add column if not exists dodo_subscription_id text;
