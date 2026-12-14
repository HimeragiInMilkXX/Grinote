-- Package 02 CP7. The fixture is rolled back.
begin;
do $$
declare
  owner_id uuid;
  other_id uuid;
  project uuid;
  active_id uuid;
  future_id uuid;
  request_id uuid := gen_random_uuid();
  root_id uuid;
  action_id uuid := gen_random_uuid();
  record_id bigint;
  version integer := 1;
  result jsonb;
begin
  select min(id::text)::uuid,max(id::text)::uuid into owner_id,other_id from auth.users;
  insert into public.projects(user_id,name,final_goal,achieve_date_goal,work_days,color)
    values(owner_id,'CP7 SQL fixture','Original dream',current_date+7,array[1,2,3,4,5,6,7]::smallint[],'teal') returning id into project;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  begin
    insert into public.nodes (project_id,task_name,"isRoot") values(project,'Premature',true);
    raise exception 'root creation bypassed roadmap';
  exception when raise_exception then if sqlerrm <> 'phase_not_active' then raise; end if;
  end;
  result := public.roadmap_create_initial(project,0,gen_random_uuid(),'[{"title":"First","objective":"First"},{"title":"Next","objective":"Next"}]');
  active_id := (result->>'phase_id')::uuid;
  select id into future_id from public.project_phases where project_id=project and status='upcoming';
  select id into root_id from public.nodes where phase_id=active_id and "isRoot";
  insert into public.nodes(id,project_id,phase_id,parent_node_id,task_name,"isAction") values(action_id,project,active_id,root_id,'Work',true);
  insert into public.records(node_id,project_id,user_id) values(action_id,project,owner_id) returning id into record_id;
  begin
    perform public.project_set_status(project,version,gen_random_uuid(),'paused');
    raise exception 'paused with an open record';
  exception when raise_exception then if sqlerrm <> 'project_active_task' then raise; end if;
  end;
  update public.records set status='abandoned' where id=record_id;
  result := public.project_set_status(project,version,request_id,'paused');
  if result is distinct from public.project_set_status(project,version,request_id,'paused') then raise exception 'pause replay failed'; end if;
  version := (result->>'roadmap_version')::integer;
  begin
    update public.nodes set description='Pause edit' where id=action_id;
    raise exception 'pause Tree edit passed';
  exception when raise_exception then if sqlerrm <> 'phase_not_active' then raise; end if;
  end;
  begin
    insert into public.records(node_id,project_id,user_id) values(action_id,project,owner_id);
    raise exception 'pause task start passed';
  exception when raise_exception then if sqlerrm <> 'phase_not_active' then raise; end if;
  end;
  result := public.project_set_status(project,version,gen_random_uuid(),'active');
  if (result->>'active_phase_id')::uuid <> active_id then raise exception 'resume changed active phase'; end if;
  version := (result->>'roadmap_version')::integer;
  result := public.project_set_dream(project,version,gen_random_uuid(),'Updated dream');
  version := (result->>'roadmap_version')::integer;
  if not exists(select 1 from public.phase_events where project_id=project and kind='project_set_dream' and payload->>'dream'='Updated dream')
    or not exists(select 1 from public.projects where id=project and final_goal='Updated dream') then raise exception 'dream update or history missing'; end if;
  result := public.phase_transition(project,version,gen_random_uuid(),active_id,'complete_project','{}');
  version := (result->>'roadmap_version')::integer;
  result := public.project_set_status(project,version,gen_random_uuid(),'archived');
  version := (result->>'roadmap_version')::integer;
  result := public.project_set_status(project,version,gen_random_uuid(),'active');
  if (result->>'active_phase_id')::uuid <> future_id or not exists(select 1 from public.nodes where phase_id=future_id and "isRoot") then
    raise exception 'reactivation did not activate next phase';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_id,'role','authenticated')::text,true);
  begin
    perform public.project_set_status(project,(result->>'roadmap_version')::integer,gen_random_uuid(),'paused');
    raise exception 'nonowner status succeeded';
  exception when raise_exception then if sqlerrm <> 'project_not_found' then raise; end if;
  end;
end $$;
select 'CP7 lifecycle checks passed';
rollback;
