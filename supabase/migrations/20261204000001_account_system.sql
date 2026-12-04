-- MVP 8.5: account system (docs/account-system.md)
-- Username login, Google / X sign-in, email verification gate, /account profile.
-- Auth itself is Supabase Auth; this file only adds the profile data, the cooldown stamps,
-- the server-only lookups and the avatar bucket.

-- 1. Profile columns
alter table public.profile
  add column if not exists username text,
  add column if not exists username_changed_at timestamptz,
  add column if not exists avatar_url text,
  add column if not exists avatar_path text,
  add column if not exists gender text,
  add column if not exists gender_custom text,
  add column if not exists bio text,
  add column if not exists birthday date,
  add column if not exists notification_email text,
  add column if not exists email_notifications boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.profile drop constraint if exists profile_username_format;
alter table public.profile add constraint profile_username_format
  check (username is null or username ~ '^[A-Za-z0-9_]{3,20}$');

create unique index if not exists profile_username_lower_key
  on public.profile (lower(username)) where username is not null;

alter table public.profile drop constraint if exists profile_gender_check;
-- coalesce(…, false): a NULL result would otherwise pass the CHECK (e.g. custom with no text)
alter table public.profile add constraint profile_gender_check check (
  coalesce(
    (gender is null and gender_custom is null)
    or (gender in ('male', 'female') and gender_custom is null)
    or (gender = 'custom' and gender_custom is not null and char_length(btrim(gender_custom)) between 1 and 30),
    false
  )
);

alter table public.profile drop constraint if exists profile_bio_length;
alter table public.profile add constraint profile_bio_length check (bio is null or char_length(bio) <= 200);

alter table public.profile drop constraint if exists profile_avatar_url_check;
alter table public.profile add constraint profile_avatar_url_check
  check (avatar_url is null or (avatar_url ~ '^https?://' and char_length(avatar_url) <= 2048));

-- 2. Deleting a user removes their data (projects cascade to everything else)
alter table public.profile drop constraint if exists profile_user_id_fkey;
alter table public.profile add constraint profile_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.projects drop constraint if exists projects_user_id_fkey;
alter table public.projects add constraint projects_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- 3. Cooldown stamps. Only triggers write them; the owner can read them.
create table if not exists public.account_security (
  user_id uuid primary key references auth.users(id) on delete cascade,
  password_changed_at timestamptz,
  email_changed_at timestamptz
);

alter table public.account_security enable row level security;

drop policy if exists "Users read their account security" on public.account_security;
create policy "Users read their account security" on public.account_security
  for select to authenticated using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.account_security from anon, authenticated;

insert into public.account_security (user_id)
select id from auth.users
on conflict (user_id) do nothing;

update public.profile p set notification_email = u.email
from auth.users u
where u.id = p.user_id and p.notification_email is null;

-- 4. New users: profile row with the signup username (if valid and free) and the OAuth photo.
--    Never fails the auth insert: a bad or taken username just stays null (/welcome asks again).
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted text := nullif(btrim(new.raw_user_meta_data->>'username'), '');
  photo text := coalesce(
    nullif(new.raw_user_meta_data->>'avatar_url', ''),
    nullif(new.raw_user_meta_data->>'picture', '')
  );
begin
  if photo is not null and (photo !~ '^https?://' or char_length(photo) > 2048) then
    photo := null;
  end if;

  if wanted is not null and (
    wanted !~ '^[A-Za-z0-9_]{3,20}$'
    or exists (select 1 from public.profile p where lower(p.username) = lower(wanted))
  ) then
    wanted := null;
  end if;

  begin
    insert into public.profile (user_id, username, avatar_url, notification_email)
    values (new.id, wanted, photo, new.email)
    on conflict (user_id) do nothing;
  exception when unique_violation then
    -- Someone took the username in the meantime
    insert into public.profile (user_id, avatar_url, notification_email)
    values (new.id, photo, new.email)
    on conflict (user_id) do nothing;
  end;

  insert into public.account_security (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- 5. Password / email changes stamp the cooldowns. The notification email follows a changed address.
create or replace function public.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password
     and coalesce(new.encrypted_password, '') <> '' then
    insert into public.account_security (user_id, password_changed_at) values (new.id, now())
    on conflict (user_id) do update set password_changed_at = excluded.password_changed_at;
  end if;

  if new.email is distinct from old.email and old.email is not null and new.email is not null then
    insert into public.account_security (user_id, email_changed_at) values (new.id, now())
    on conflict (user_id) do update set email_changed_at = excluded.email_changed_at;

    update public.profile
    set notification_email = new.email
    where user_id = new.id
      and (notification_email is null or lower(notification_email) = lower(old.email));
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_updated_account on auth.users;
create trigger on_auth_user_updated_account
  after update of encrypted_password, email on auth.users
  for each row execute function public.handle_auth_user_updated();

-- 6. A linked Google / X identity brings its photo when the profile has none.
create or replace function public.handle_identity_linked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  photo text := coalesce(
    nullif(new.identity_data->>'avatar_url', ''),
    nullif(new.identity_data->>'picture', '')
  );
begin
  if photo is not null and photo ~ '^https?://' and char_length(photo) <= 2048 then
    update public.profile set avatar_url = photo
    where user_id = new.user_id and avatar_url is null;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_identity_linked on auth.identities;
create trigger on_auth_identity_linked
  after insert on auth.identities
  for each row execute function public.handle_identity_linked();

-- 7. Profile guard: username once a month, notification email must be one of the user's own,
--    sane birthday, stamps can't be edited directly.
create or replace function public.profile_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id <> old.user_id then
    raise exception 'profile_locked_field';
  end if;

  if new.username is distinct from old.username then
    if new.username is null then
      raise exception 'profile_username_required';
    end if;
    if old.username is not null then
      if old.username_changed_at is not null and old.username_changed_at > now() - interval '1 month' then
        raise exception 'profile_username_locked';
      end if;
      new.username_changed_at := now();
    else
      new.username_changed_at := old.username_changed_at;
    end if;
  else
    new.username_changed_at := old.username_changed_at;
  end if;

  if new.notification_email is distinct from old.notification_email and new.notification_email is not null then
    if not exists (
      select 1 from auth.users u where u.id = new.user_id and lower(u.email) = lower(new.notification_email)
    ) and not exists (
      select 1 from auth.identities i where i.user_id = new.user_id and lower(i.email) = lower(new.notification_email)
    ) then
      raise exception 'profile_notification_email_invalid';
    end if;
  end if;

  if new.birthday is distinct from old.birthday and new.birthday is not null
     and (new.birthday < date '1900-01-01' or new.birthday > (now() at time zone 'Asia/Tokyo')::date) then
    raise exception 'profile_birthday_invalid';
  end if;

  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profile_guard on public.profile;
create trigger profile_guard
  before update on public.profile
  for each row execute function public.profile_guard();

-- 8. Server-only lookups (called with the secret key; never exposed to anon / authenticated)
create or replace function public.account_login_email(p_username text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email
  from public.profile p
  join auth.users u on u.id = p.user_id
  where lower(p.username) = lower(btrim(p_username)) and u.deleted_at is null
  limit 1;
$$;

create or replace function public.account_email_in_use(p_email text, p_exclude uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where (lower(u.email) = lower(btrim(p_email)) or lower(u.email_change) = lower(btrim(p_email)))
      and u.id is distinct from p_exclude
  ) or exists (
    select 1 from auth.identities i
    where lower(i.email) = lower(btrim(p_email)) and i.user_id is distinct from p_exclude
  );
$$;

create or replace function public.account_username_available(p_username text, p_exclude uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.profile p
    where lower(p.username) = lower(btrim(p_username)) and p.user_id is distinct from p_exclude
  );
$$;

revoke all on function public.account_login_email(text) from public, anon, authenticated;
revoke all on function public.account_email_in_use(text, uuid) from public, anon, authenticated;
revoke all on function public.account_username_available(text, uuid) from public, anon, authenticated;
grant execute on function public.account_login_email(text) to service_role;
grant execute on function public.account_email_in_use(text, uuid) to service_role;
grant execute on function public.account_username_available(text, uuid) to service_role;

revoke all on function public.handle_new_user_profile() from public, anon, authenticated;
revoke all on function public.handle_auth_user_updated() from public, anon, authenticated;
revoke all on function public.handle_identity_linked() from public, anon, authenticated;
revoke all on function public.profile_guard() from public, anon, authenticated;

-- 9. Avatar bucket: public read, owner folder {user_id}/... for writes
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read their avatars" on storage.objects;
create policy "Users read their avatars" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users upload their avatars" on storage.objects;
create policy "Users upload their avatars" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users update their avatars" on storage.objects;
create policy "Users update their avatars" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users delete their avatars" on storage.objects;
create policy "Users delete their avatars" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
