-- Package 01 character and reward checks. Fixture data is rolled back.
begin;
do $$
declare
  owner_id uuid;
  other_id uuid;
  catalog_id bigint;
  project uuid;
  active_id uuid;
  active_phase uuid;
  receiver_id uuid;
  transfer_id uuid := gen_random_uuid();
  schedule_id uuid;
  task_id uuid := gen_random_uuid();
  task_record bigint;
  active public.project_characters%rowtype;
  initial_inventory_version integer;
  feed_id uuid := gen_random_uuid();
  task_req uuid := gen_random_uuid();
  result jsonb;
begin
  select min(id::text)::uuid, max(id::text)::uuid into owner_id, other_id from auth.users;
  select min(id) into catalog_id from public.characters;
  if owner_id is null or owner_id = other_id or catalog_id is null then
    raise exception 'Character checks require two users and a catalog character';
  end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  project := public.create_phase_project(jsonb_build_object(
    'name', 'Character SQL fixture', 'final_goal', 'Fixture ambition', 'achieve_date_goal', current_date + 7,
    'work_days', '[1,2,3,4,5,6,7]'::jsonb, 'daily_time_goal', '00:30:00', 'color', 'teal',
    'character_id', catalog_id, 'character_given_name', 'Fixture'
  ), gen_random_uuid());

  select * into strict active from public.project_characters where project_id = project and is_active;
  active_id := active.id;
  select id into strict active_phase from public.project_phases where project_id = project and status = 'active';
  if active.slot <> 1 or active.growth_xp <> 0 or active.xp_cap <> 44750 or active.level <> 1 then
    raise exception 'first character has invalid initial values';
  end if;
  perform public.update_phase_project_settings(project, '{"character_given_name":"Renamed"}');
  select * into strict active from public.project_characters where id = active_id;
  if active.given_name <> 'Renamed' or active.name_changed_at is null or active.version <> 1 then
    raise exception 'character rename was not written to the roster';
  end if;

  begin
    update public.project_characters set growth_xp = 100 where id = active_id;
    raise exception 'direct XP write unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.commit_inventory(project, 0, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb, null, null,
      100, owner_id, active_id, active.version, feed_id, null);
    raise exception 'client called the trusted reward RPC';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', other_id, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.project_characters where project_id = project) then
    raise exception 'another user can read the roster';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);

  insert into public.nodes(id, project_id, phase_id, parent_node_id, task_name, "isAction", "isLoop",
    repetitions_required, repetitions_completed)
  values(task_id, project, active_phase, (select id from public.nodes where phase_id = active_phase and "isRoot"),
    'Fixture task', true, true, 2, 0);
  insert into public.schedule_items(project_id, user_id, node_id, scheduled_for)
    values(project, owner_id, task_id, (now() at time zone 'Asia/Tokyo')::date + 1) returning id into schedule_id;
  insert into public.records(node_id, project_id, user_id, phase_id, status)
    values(task_id, project, owner_id, active_phase, 'active') returning id into task_record;
  insert into public.record_mini_tools(record_id, project_id, user_id, counter) values (task_record, project, owner_id, 5);
  update public.records set status = 'reviewing', duration = 900000, ended_at = now() where id = task_record;
  insert into public.task_journals(record_id, project_id, user_id, node_id, phase_id, task_name)
    values(task_record, project, owner_id, task_id, active_phase, 'Fixture task');
  update public.task_journals set analysis_status = 'skipped', ai_score = 0 where record_id = task_record;
  select version into initial_inventory_version from public.project_inventory where project_id = project;

  execute 'set local role service_role';
  begin
    perform public.commit_inventory(project, initial_inventory_version, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb,
      null, null, 30, other_id, active_id, active.version, feed_id, null);
    raise exception 'wrong actor credited XP';
  exception when raise_exception then
    if sqlerrm <> 'project_not_found' then raise; end if;
  end;
  result := public.commit_inventory(project, initial_inventory_version, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb,
    null, null, 44740, owner_id, active_id, active.version, feed_id, null);
  if (result->>'version')::integer <> initial_inventory_version + 1 then raise exception 'feed version incorrect'; end if;
  result := public.commit_inventory(project, initial_inventory_version, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb,
    null, null, 44740, owner_id, active_id, active.version, feed_id, null);
  if (result->>'version')::integer <> initial_inventory_version + 1 then raise exception 'feed replay did not match'; end if;

  begin
    perform public.complete_task_with_reward(task_record, 900000, 60, '{"inputs":{"ai":{"score":0}}}', 'fixture',
      '{}'::jsonb, owner_id, active_id, active.version, task_req, 1,
      '{}'::jsonb, initial_inventory_version + 1, '[]'::jsonb, '[]'::jsonb);
    raise exception 'stale character version accepted';
  exception when raise_exception then
    if sqlerrm <> 'xp_conflict' then raise; end if;
  end;

  result := public.complete_task_with_reward(task_record, 900000, 60, '{"inputs":{"ai":{"score":0}}}', 'fixture',
    '{}'::jsonb, owner_id, active_id, active.version + 1, task_req, 1,
    '{}'::jsonb, initial_inventory_version + 1, '[]'::jsonb, '[]'::jsonb);
  if (result->>'already_completed')::boolean then raise exception 'first reward was reported as a retry'; end if;
  result := public.complete_task_with_reward(task_record, 900000, 60, '{"inputs":{"ai":{"score":0}}}', 'fixture',
    '{}'::jsonb, owner_id, active_id, active.version + 1, task_req, 1,
    '{}'::jsonb, initial_inventory_version + 1, '[]'::jsonb, '[]'::jsonb);
  if not (result->>'already_completed')::boolean then raise exception 'task retry attempted a new reward'; end if;

  execute 'reset role';
  select * into strict active from public.project_characters where id = active_id;
  if active.growth_xp <> 44750 or active.overflow_xp <> 50 or active.lifetime_xp <> 44800
    or active.level <> 50 or active.evolved_at is null then
    raise exception 'incorrect growth or overflow award';
  end if;
  if (select count(*) from public.character_xp_events where project_id = project) <> 2
    or not exists (select 1 from public.character_xp_events where record_id = task_record and growth_xp = 10 and overflow_xp = 50)
    or not exists (
      select 1 from public.records where id = task_record and xp_change = 60
        and (reward_breakdown->>'characterId')::uuid = active_id and (reward_breakdown->>'overflowXp')::integer = 50
    )
    or not exists (
      select 1 from public.nodes where id = task_id and repetitions_completed = 1 and "isCompleted" is false
    )
    or not exists (select 1 from public.schedule_items where id = schedule_id and record_id = task_record and done_at is not null)
    or not exists (select 1 from public.record_mini_tools where record_id = task_record and counter = 5)
    or not exists (select 1 from public.task_journals where record_id = task_record and analysis_status = 'confirmed_without_ai') then
    raise exception 'ledger, snapshot or finite loop progress differs from the award';
  end if;

  begin
    insert into public.project_characters (project_id, user_id, character_id, given_name, slot, xp_cap)
    values (project, owner_id, catalog_id, 'Out of range', 4, 44750);
    raise exception 'slot four unexpectedly permitted';
  exception when check_violation then null;
  end;
  begin
    insert into public.project_characters (project_id, user_id, character_id, given_name, slot, xp_cap, is_active)
    values (project, owner_id, catalog_id, 'Duplicate active', 2, 44750, true);
    raise exception 'second active character unexpectedly permitted';
  exception when unique_violation then null;
  end;

  if to_regprocedure('public.character_acquire(uuid,uuid,uuid,integer,bigint,text)') is not null then
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
    result := public.character_acquire(project, gen_random_uuid(), active_id, active.version, catalog_id, 'Second');
    receiver_id := (result->>'character_id')::uuid;
    select * into strict active from public.project_characters where id = active_id;
    begin
      perform public.character_acquire(project, gen_random_uuid(), active_id, active.version, catalog_id, 'Still locked');
      raise exception 'one evolution opened two slots';
    exception when raise_exception then
      if sqlerrm <> 'character_slot_locked' then raise; end if;
    end;
    result := public.character_transfer_overflow(project, transfer_id, active_id, active.version, receiver_id, 0, 100);
    if (result->>'amount')::integer <> 50 then raise exception 'transfer amount not limited to the balance'; end if;
    result := public.character_transfer_overflow(project, transfer_id, active_id, active.version, receiver_id, 0, 100);
    if (result->>'amount')::integer <> 50 then raise exception 'transfer replay returned a different result'; end if;
    if not exists (select 1 from public.project_characters where id = active_id and overflow_xp = 0 and lifetime_xp = 44800)
      or not exists (select 1 from public.project_characters where id = receiver_id and growth_xp = 50
        and received_xp = 50 and lifetime_xp = 0) then
      raise exception 'transfer spent twice or changed lifetime XP';
    end if;

    result := public.character_set_active(project, gen_random_uuid(), active_id, active.version + 1, receiver_id, 1);
    if (result->>'character_id')::uuid <> receiver_id then raise exception 'wrong active character'; end if;
  end if;
end;
$$;
select 'character checks passed' as verification;
rollback;
