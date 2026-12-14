-- Package 02 CP6. The fixture is rolled back.
begin;
do $$
declare
  owner_id uuid;
  project uuid;
  working uuid;
  root_id uuid;
  action_id uuid := gen_random_uuid();
  version integer := 1;
  request_id uuid := gen_random_uuid();
  result jsonb;
begin
  select id into owner_id from auth.users limit 1;
  insert into public.projects (user_id,name,final_goal,achieve_date_goal,work_days,color)
    values (owner_id,'CP6 SQL fixture','Fixture',current_date+7,array[1,2,3,4,5,6,7]::smallint[],'teal') returning id into project;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  result := public.roadmap_create_initial(project,0,gen_random_uuid(),
    '[{"title":"First","objective":"First"},{"title":"Second","objective":"Second"},{"title":"Third","objective":"Third"}]');
  working := (result->>'phase_id')::uuid;
  if public.phase_review_signal(project,working,false) then raise exception 'empty phase ready'; end if;
  select id into root_id from public.nodes where phase_id=working and "isRoot";
  insert into public.nodes (id,project_id,phase_id,parent_node_id,task_name,"isAction") values (action_id,project,working,root_id,'Action',true);
  if public.phase_review_signal(project,working,false) then raise exception 'unfinished phase ready'; end if;
  update public.nodes set "isCompleted"=true where id=action_id;
  if not public.phase_review_signal(project,working,false) then raise exception 'complete phase not ready'; end if;
  perform public.phase_review_signal(project,working,true);
  perform public.phase_review_signal(project,working,false);
  if not exists(select 1 from public.project_phases where id=working and review_dismissed_at is not null) then raise exception 'dismissal lost'; end if;
  result := public.phase_extend(project,version,request_id,working);
  if result is distinct from public.phase_extend(project,version,request_id,working)
    or not exists(select 1 from public.project_phases where id=working and status='active' and review_ready_at is null)
  then raise exception 'extend result invalid'; end if;
  version := (result->>'roadmap_version')::integer;
  result := public.phase_save_reflection(project,version,gen_random_uuid(),working,'{"progress":"Practiced"}');
  version := (result->>'roadmap_version')::integer;

  request_id := gen_random_uuid();
  result := public.phase_transition(project,version,request_id,working,'advance','{"progress":"Practiced"}');
  if result is distinct from public.phase_transition(project,version,request_id,working,'advance','{}')
    or not exists(select 1 from public.project_phases where id=working and status='completed' and reflection->>'progress'='Practiced')
  then raise exception 'advance invalid'; end if;
  version := (result->>'roadmap_version')::integer;
  result := public.phase_set_summary(project,version,gen_random_uuid(),working,'failed',null);
  version := (result->>'roadmap_version')::integer;
  result := public.phase_set_summary(project,version,gen_random_uuid(),working,'ready',
    '{"recorded_facts":[],"user_reported":[],"ai_interpretation":[],"recommendations":[]}');
  version := (result->>'roadmap_version')::integer;
  select id into working from public.project_phases where project_id=project and status='active';
  result := public.phase_transition(project,version,gen_random_uuid(),working,'consolidate','{}',
    '[{"kind":"add","draft":{"title":"Consolidation","objective":"Practice"}}]');
  version := (result->>'roadmap_version')::integer;
  working := (result->>'active_phase_id')::uuid;
  if not exists(select 1 from public.project_phases where id=working and origin='consolidation' and position=3) then raise exception 'consolidation order invalid'; end if;
  result := public.phase_transition(project,version,gen_random_uuid(),working,'redirect','{}',
    '[{"kind":"add","draft":{"title":"Redirected","objective":"Change direction"}}]');
  version := (result->>'roadmap_version')::integer;
  working := (result->>'active_phase_id')::uuid;
  if not exists(select 1 from public.project_phases where id=working and title='Third') then raise exception 'redirect successor invalid'; end if;
  result := public.phase_transition(project,version,gen_random_uuid(),working,'complete_project','{}');
  if not exists(select 1 from public.projects where id=project and status='completed')
    or exists(select 1 from public.project_phases where project_id=project and status='active')
    or (select count(*) from public.project_phases where project_id=project and status='completed') <> 4
  then raise exception 'project completion invalid'; end if;
end $$;
select 'CP6 review checks passed';
rollback;
