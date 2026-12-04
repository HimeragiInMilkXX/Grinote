-- Checks profile_guard, the profile constraints and the account RPC grants.
-- Always ends with an exception, so every change is rolled back. The error text holds the results.
-- Set uid to any user id.
do $$
declare
  uid uuid := (select id from auth.users order by created_at limit 1);
  out text := '';
begin
  -- start from no username (bypassing the guard, which forbids clearing it)
  alter table public.profile disable trigger profile_guard;
  update public.profile set username = null, username_changed_at = null where user_id = uid;
  alter table public.profile enable trigger profile_guard;

  -- 1 first username is free (no stamp)
  update public.profile set username = 'guard_test' where user_id = uid;
  out := out || '1:stamp_null=' || ((select username_changed_at from public.profile where user_id = uid) is null) || ' ';

  -- 2 a rename is allowed once and stamped
  update public.profile set username = 'guard_test2' where user_id = uid;
  out := out || '2:stamped=' || ((select username_changed_at from public.profile where user_id = uid) is not null) || ' ';

  -- 3 a second rename within a month is blocked
  begin update public.profile set username = 'guard_test3' where user_id = uid; out := out || '3:ALLOWED(bad) ';
  exception when others then out := out || '3:' || sqlerrm || ' '; end;

  -- 4 the stamp can't be cleared directly
  update public.profile set username_changed_at = null where user_id = uid;
  out := out || '4:still_stamped=' || ((select username_changed_at from public.profile where user_id = uid) is not null) || ' ';

  -- 5 username can't be cleared
  begin update public.profile set username = null where user_id = uid; out := out || '5:ALLOWED(bad) ';
  exception when others then out := out || '5:' || sqlerrm || ' '; end;

  -- 6 bad format rejected
  alter table public.profile disable trigger profile_guard;
  begin update public.profile set username = 'a@b' where user_id = uid; out := out || '6:ALLOWED(bad) ';
  exception when others then out := out || '6:' || sqlerrm || ' '; end;
  alter table public.profile enable trigger profile_guard;

  -- 7 notification email must be the user's
  begin update public.profile set notification_email = 'someone@else.test' where user_id = uid; out := out || '7:ALLOWED(bad) ';
  exception when others then out := out || '7:' || sqlerrm || ' '; end;
  update public.profile set notification_email = (select email from auth.users where id = uid) where user_id = uid;
  out := out || '7b:own_ok ';

  -- 8 future birthday rejected, past accepted
  begin update public.profile set birthday = current_date + 2 where user_id = uid; out := out || '8:ALLOWED(bad) ';
  exception when others then out := out || '8:' || sqlerrm || ' '; end;
  update public.profile set birthday = date '2000-02-29' where user_id = uid; out := out || '8b:past_ok ';

  -- 9 gender rules
  begin update public.profile set gender = 'custom', gender_custom = null where user_id = uid; out := out || '9:ALLOWED(bad) ';
  exception when others then out := out || '9:' || sqlerrm || ' '; end;
  update public.profile set gender = 'custom', gender_custom = 'ノンバイナリー' where user_id = uid; out := out || '9b:custom_ok ';

  -- 10 RPCs only for the service role
  out := out || '10:anon=' || has_function_privilege('anon', 'public.account_login_email(text)', 'execute')
     || ' authenticated=' || has_function_privilege('authenticated', 'public.account_email_in_use(text, uuid)', 'execute')
     || ' service=' || has_function_privilege('service_role', 'public.account_username_available(text, uuid)', 'execute') || ' ';

  -- 11 lookups
  out := out || '11:login_email=' || coalesce(public.account_login_email('GUARD_TEST2') = (select email from auth.users where id = uid), false)
     || ' in_use_self_excluded=' || public.account_email_in_use((select email from auth.users where id = uid), uid)
     || ' in_use_other=' || public.account_email_in_use((select email from auth.users where id = uid), null)
     || ' available=' || public.account_username_available('guard_test2', null);

  raise exception 'RESULTS(rolled back): %', out;
end $$;
