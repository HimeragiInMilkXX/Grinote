-- Package 02 CP4. The fixture is rolled back.
begin;
do $$
declare
  owner_id uuid;
  project uuid;
  active_id uuid;
  upcoming_id uuid;
  second_id uuid;
  request_id uuid := gen_random_uuid();
  result jsonb;
begin
  select id into owner_id from auth.users limit 1;
  insert into public.projects (user_id, name, final_goal, achieve_date_goal, work_days, color)
  values (owner_id, 'CP4 SQL fixture', 'Fixture', current_date + 7, array[1,2,3,4,5,6,7]::smallint[], 'teal') returning id into project;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  result := public.roadmap_create_initial(project, 0, gen_random_uuid(),
    '[{"title":"First","objective":"First"},{"title":"Second","objective":"Second"},{"title":"Third","objective":"Third"}]');
  active_id := (result->>'phase_id')::uuid;
  select id into upcoming_id from public.project_phases where project_id=project and position=2;
  select id into second_id from public.project_phases where project_id=project and position=3;
  result := public.roadmap_apply(project, 1, request_id, jsonb_build_array(
    jsonb_build_object('kind','move','phaseId',second_id,'direction',-1),
    jsonb_build_object('kind','edit','phaseId',upcoming_id,'draft',jsonb_build_object('title','Revised'))
  ), 'manual');
  if result is distinct from public.roadmap_apply(project, 1, request_id, '[]', 'manual') then raise exception 'roadmap replay differs'; end if;
  if not exists(select 1 from public.project_phases where id=second_id and position=2)
    or not exists(select 1 from public.project_phases where id=upcoming_id and position=3 and title='Revised') then raise exception 'roadmap edits failed'; end if;
  perform public.roadmap_apply(project,2,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','skip','phaseId',upcoming_id)),'manual');
  perform public.phase_transition(project,3,gen_random_uuid(),active_id,'advance','{}');
  begin
    perform public.roadmap_apply(project,4,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','delete','phaseId',active_id)),'manual');
    raise exception 'closed delete unexpectedly succeeded';
  exception when raise_exception then if sqlerrm <> 'upcoming_phase_not_found' then raise; end if;
  end;
  result := public.roadmap_apply(project,4,gen_random_uuid(),'[{"kind":"add","draft":{"title":"Temporary","objective":"Temporary"}}]','manual');
  select id into upcoming_id from public.project_phases where project_id=project and title='Temporary';
  perform public.roadmap_apply(project,(result->>'roadmap_version')::integer,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','delete','phaseId',upcoming_id)),'manual');
  if exists(select 1 from public.project_phases where id=upcoming_id) then raise exception 'upcoming delete did not apply'; end if;
  begin
    update public.nodes set description='closed edit' where phase_id=active_id;
    raise exception 'closed write unexpectedly succeeded';
  exception when raise_exception then if sqlerrm <> 'phase_not_active' then raise; end if;
  end;
end $$;
select 'CP4 roadmap checks passed';
rollback;
