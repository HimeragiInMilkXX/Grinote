-- Package 01 phase checks. Fixture data is rolled back.
begin;
do $$
declare
  owner_id uuid;
  other_id uuid;
  catalog_id bigint;
  has_legacy_character boolean;
  project uuid;
  active_id uuid;
  next_id uuid;
  root_id uuid;
  next_root_id uuid;
  label_id uuid := gen_random_uuid();
  action_id uuid := gen_random_uuid();
  sibling_id uuid := gen_random_uuid();
  tested_record bigint;
  version integer;
  result jsonb;
  replay jsonb;
  request_id uuid := gen_random_uuid();
  transition_id uuid := gen_random_uuid();
begin
  select min(id::text)::uuid, max(id::text)::uuid into owner_id, other_id from auth.users;
  select min(id) into catalog_id from public.characters;
  if owner_id is null or owner_id = other_id or catalog_id is null then
    raise exception 'Phase checks require two users and a catalog character';
  end if;

  select exists (
    select 1 from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'character_id'
  ) into has_legacy_character;

  -- A temporary fixture owned by an existing user. No existing project is edited.
  if has_legacy_character then
    execute 'insert into public.projects (user_id, name, final_goal, achieve_date_goal, work_days, color, character_id, character_given_name)
      values ($1, $2, $3, current_date + 7, array[1,2,3,4,5,6,7]::smallint[], ''teal'', $4, ''Fixture'') returning id'
      into project using owner_id, 'Phase SQL fixture', 'Fixture ambition', catalog_id;
  else
    insert into public.projects (user_id, name, final_goal, achieve_date_goal, work_days, color)
      values (owner_id, 'Phase SQL fixture', 'Fixture ambition', current_date + 7, array[1,2,3,4,5,6,7]::smallint[], 'teal')
      returning id into project;
  end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  result := public.roadmap_create_initial(project, 0, request_id,
    '[{"title":"First","objective":"First objective"},{"title":"Second","objective":"Second objective"}]'::jsonb);
  replay := public.roadmap_create_initial(project, 0, request_id, '[]'::jsonb);
  if replay is distinct from result or (result->>'roadmap_version')::integer <> 1 then raise exception 'initial result not idempotent'; end if;
  active_id := (result->>'phase_id')::uuid;
  select id into next_id from public.project_phases where project_id = project and status = 'upcoming';
  select id into root_id from public.nodes where phase_id = active_id and "isRoot";
  if root_id is null or next_id is null or exists (select 1 from public.nodes where phase_id = next_id) then
    raise exception 'initial roots incorrect';
  end if;

  begin
    insert into public.project_phases(project_id, user_id, position, title, objective, origin)
      values (project, owner_id, 3, 'Direct', 'Direct', 'manual');
    raise exception 'direct phase write unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.roadmap_apply(project, 0, gen_random_uuid(), '[{"kind":"add","draft":{"title":"Stale","objective":"Stale"}}]', 'manual');
    raise exception 'stale roadmap write unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm <> 'roadmap_version_conflict' then raise; end if;
  end;

  insert into public.nodes (id, project_id, parent_node_id, task_name, "isAction")
    values (label_id, project, root_id, 'Group', false);
  insert into public.nodes (id, project_id, parent_node_id, task_name, "isAction")
    values (action_id, project, label_id, 'Action', true),
           (sibling_id, project, label_id, 'Sibling', true);
  insert into public.records (node_id, project_id, user_id) values (action_id, project, owner_id) returning id into tested_record;
  begin
    perform public.phase_transition(project, 1, transition_id, active_id, 'advance', '{}'::jsonb);
    raise exception 'transition with open task unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm <> 'project_active_task' then raise; end if;
  end;

  update public.records set status = 'abandoned' where id = tested_record;
  update public.nodes set "isCompleted" = true where id = action_id;
  if not exists (select 1 from public.nodes where id = label_id and "isCompleted" is false) then
    raise exception 'group completed before all children';
  end if;
  update public.nodes set "isCompleted" = true where id = sibling_id;
  if not exists (select 1 from public.nodes where id = label_id and "isCompleted" is true) then
    raise exception 'non-action parent was not completed';
  end if;
  result := public.phase_transition(project, 1, transition_id, active_id, 'advance', '{}'::jsonb);
  replay := public.phase_transition(project, 1, transition_id, active_id, 'advance', '{}'::jsonb);
  if replay is distinct from result or (result->>'active_phase_id')::uuid is distinct from next_id then
    raise exception 'transition result incorrect';
  end if;
  select id into next_root_id from public.nodes where phase_id = next_id and "isRoot";
  if next_root_id is null then raise exception 'activation did not create a root'; end if;
  if not exists (
    select 1 from public.nodes
    where id = label_id and phase_id = active_id and "isCompleted" is true
  ) then
    raise exception 'owner cannot read the preserved historical group';
  end if;

  begin
    update public.nodes set task_name = 'Edited' where id = action_id;
    raise exception 'closed phase node update unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm <> 'phase_not_active' then raise; end if;
  end;
  begin
    insert into public.nodes (id, project_id, phase_id, task_name) values (gen_random_uuid(), project, active_id, 'Closed insert');
    raise exception 'closed phase insertion unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm <> 'phase_not_active' then raise; end if;
  end;
  begin
    insert into public.nodes (id, project_id, phase_id, parent_node_id, task_name)
      values (gen_random_uuid(), project, next_id, root_id, 'Wrong parent');
    set constraints public.fk_parent_node immediate;
    raise exception 'cross-phase parent unexpectedly succeeded';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.records (node_id, project_id, user_id, phase_id)
      values (action_id, project, owner_id, next_id);
    raise exception 'cross-phase record unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm <> 'phase_scope_locked' then raise; end if;
  end;
  begin
    insert into public.nodes (id, project_id, phase_id, task_name, "isRoot")
      values (gen_random_uuid(), project, next_id, 'Duplicate root', true);
    raise exception 'duplicate root unexpectedly succeeded';
  exception when unique_violation then null;
  end;
  execute 'reset role';
  begin
    insert into public.project_phases(project_id, user_id, position, title, objective, origin, status)
      values (project, owner_id, 3, 'Duplicate active', 'Fixture', 'manual', 'active');
    raise exception 'second active phase unexpectedly succeeded';
  exception when unique_violation then null;
  end;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', other_id, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.project_phases where project_id = project)
    or exists (select 1 from public.phase_events where project_id = project) then
    raise exception 'another user can see the phase or event';
  end if;
  begin
    perform public.phase_activate(project, 2, gen_random_uuid());
    raise exception 'another user activated the phase';
  exception when raise_exception then
    if sqlerrm <> 'project_not_found' then raise; end if;
  end;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  delete from public.projects where id = project;
  if exists (select 1 from public.project_phases where project_id = project)
    or exists (select 1 from public.records where project_id = project) then
    raise exception 'project deletion did not cascade phase data';
  end if;
end;
$$;
select 'phase checks passed' as verification;
rollback;
