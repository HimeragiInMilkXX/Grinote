-- Project settings checks for the roster-backed app. Fixture data is rolled back.
begin;
do $$
declare
  owner_id uuid;
  catalog_id bigint;
  fixture_id uuid;
  task_id uuid := gen_random_uuid();
begin
  select id into strict owner_id from auth.users order by id limit 1;
  select id into strict catalog_id from public.characters order by id limit 1;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  fixture_id := public.create_phase_project(jsonb_build_object(
    'name', 'Settings SQL fixture', 'final_goal', 'Fixture goal',
    'achieve_date_goal', current_date + 31, 'work_days', '[1,2,3,4,5]'::jsonb,
    'daily_time_goal', '00:30:00', 'color', 'teal',
    'character_id', catalog_id, 'character_given_name', 'Fixture'
  ), gen_random_uuid());

  begin
    update public.projects set final_goal = 'Changed' where id = fixture_id;
    raise exception 'locked project goal unexpectedly changed';
  exception when raise_exception then
    if sqlerrm <> 'project_locked_field' then raise; end if;
  end;
  begin
    perform public.update_phase_project_settings(fixture_id, '{"work_days":[0,8]}');
    raise exception 'invalid work days unexpectedly saved';
  exception when check_violation then null;
  end;

  perform public.update_phase_project_settings(fixture_id, '{"description":"Edited","character_given_name":"Renamed"}');
  if not exists (select 1 from public.projects p where p.id = fixture_id and p.description = 'Edited')
     or not exists (
       select 1 from public.project_characters c
       where c.project_id = fixture_id and c.is_active and c.given_name = 'Renamed' and c.name_changed_at is not null
     ) then
    raise exception 'project settings and roster rename did not persist';
  end if;
  begin
    perform public.update_phase_project_settings(fixture_id, '{"character_given_name":"Again"}');
    raise exception 'the one-time rename was available twice';
  exception when raise_exception then
    if sqlerrm <> 'project_character_name_locked' then raise; end if;
  end;

  insert into public.nodes(id, project_id, task_name, "isAction")
    values (task_id, fixture_id, 'Settings fixture task', true);
  insert into public.records(node_id, project_id, user_id) values(task_id, fixture_id, owner_id);
  begin
    perform public.update_phase_project_settings(fixture_id, '{"description":"While working"}');
    raise exception 'settings unexpectedly changed during an open task';
  exception when raise_exception then
    if sqlerrm <> 'project_active_task' then raise; end if;
  end;
  if to_regprocedure('public.reset_project_progress(uuid)') is not null then
    raise exception 'the legacy reset is still exposed';
  end if;
end;
$$;
select 'project settings checks passed' as verification;
rollback;
