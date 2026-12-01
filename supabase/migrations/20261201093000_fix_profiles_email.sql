-- Fix: profiles.email was never populated at signup.
--
-- The profiles.email column was added later (migration
-- 20260705060623) but the handle_new_user() trigger created in
-- 20260704165753 still only inserted (id, full_name, avatar_url),
-- so every profile created since then has email = NULL and the
-- admin Users page cannot show an email address for new users.
--
-- This updates the trigger to copy NEW.email into profiles.email
-- (covers email + Google signups), and backfills all existing
-- profiles from auth.users (visible to the SQL editor / service role).
-- Run this in Supabase SQL Editor before (or together with) merging
-- the admin Users Email column.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url, email)
  VALUES (NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.email)
  ON CONFLICT (id) DO UPDATE SET email = COALESCE(public.profiles.email, EXCLUDED.email);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END; $$;

-- Backfill: fill email for all existing profiles from auth.users.
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id AND p.email IS NULL;
