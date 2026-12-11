-- MVP 8.7: self-declared identity on the profile (free text, optional, max 30 characters).
-- The owner can already update every profile column (table grant + RLS "manage their own profile");
-- profile_guard only checks user_id / username / notification_email / birthday, so nothing else is needed.
alter table public.profile add column if not exists self_identity text;
alter table public.profile drop constraint if exists profile_self_identity_length;
alter table public.profile add constraint profile_self_identity_length
  check (self_identity is null or char_length(btrim(self_identity)) between 1 and 30);
