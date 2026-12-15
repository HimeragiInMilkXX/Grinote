-- Phase gates: restore op, "add needs a completed phase", AI usage caps and the saved_chats limit. Rolled back.
begin;
do $$
declare
  owner_id uuid;
  project uuid;
  p1 uuid; p2 uuid; p3 uuid;
  result jsonb;
  v integer;
  pos integer;
  n integer;
  add_op jsonb := '[{"kind":"add","draft":{"title":"Extra","objective":"More practice"}}]';
begin
  select id into owner_id from auth.users limit 1;
  execute 'reset role';
  insert into public.projects(user_id,name,final_goal,achieve_date_goal,work_days,color)
    values(owner_id,'Gates SQL fixture','Fixture',current_date+7,array[1,2,3,4,5,6,7]::smallint[],'teal') returning id into project;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);

  result := public.roadmap_create_initial(project,0,gen_random_uuid(),
    '[{"title":"P1","objective":"o"},{"title":"P2","objective":"o"},{"title":"P3","objective":"o"}]'::jsonb);
  v := (result->>'roadmap_version')::integer;
  p1 := (result->>'phase_id')::uuid;
  select id into p2 from public.project_phases where project_id=project and position=2;
  select id into p3 from public.project_phases where project_id=project and position=3;

  -- adding needs a completed phase (manual context)
  begin
    perform public.roadmap_apply(project,v,gen_random_uuid(),add_op,'manual');
    raise exception 'add accepted with no completed phase';
  exception when raise_exception then if sqlerrm <> 'phase_expansion_not_eligible' then raise; end if;
  end;

  -- skip P2, then restore: nothing after it is active/completed, so it keeps position 2
  result := public.roadmap_apply(project,v,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','skip','phaseId',p2)),'manual');
  v := (result->>'roadmap_version')::integer;
  result := public.roadmap_apply(project,v,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','restore','phaseId',p2)),'manual');
  v := (result->>'roadmap_version')::integer;
  select position into pos from public.project_phases where id=p2;
  if pos <> 2 or (select status from public.project_phases where id=p2) <> 'upcoming'
     or (select closed_at from public.project_phases where id=p2) is not null then
    raise exception 'restore did not return the phase to its place (position %)', pos;
  end if;

  -- restoring something that is not skipped fails; restore is manual only
  begin
    perform public.roadmap_apply(project,v,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','restore','phaseId',p2)),'manual');
    raise exception 'restore of an upcoming phase accepted';
  exception when raise_exception then if sqlerrm <> 'skipped_phase_not_found' then raise; end if;
  end;
  begin
    perform public.roadmap_apply(project,v,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','restore','phaseId',p2)),'ai_modify');
    raise exception 'AI restore accepted';
  exception when raise_exception then if sqlerrm <> 'invalid_phase_operation' then raise; end if;
  end;

  -- skip P2, advance P1 -> P3 becomes active, so restoring P2 goes to the end (position 4)
  result := public.roadmap_apply(project,v,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','skip','phaseId',p2)),'manual');
  v := (result->>'roadmap_version')::integer;
  result := public.phase_transition(project,v,gen_random_uuid(),p1,'advance','{}');
  v := (result->>'roadmap_version')::integer;
  result := public.roadmap_apply(project,v,gen_random_uuid(),jsonb_build_array(jsonb_build_object('kind','restore','phaseId',p2)),'manual');
  v := (result->>'roadmap_version')::integer;
  select position into pos from public.project_phases where id=p2;
  if pos <> 4 then raise exception 'restore after an active phase expected position 4, got %', pos; end if;

  -- with a completed phase, a manual add is accepted
  perform public.roadmap_apply(project,v,gen_random_uuid(),add_op,'manual');

  -- usage caps: 10 score runs, 3 judge runs per project and day
  for n in 1..10 loop perform public.phase_ai_usage_consume(project,'score'); end loop;
  begin
    perform public.phase_ai_usage_consume(project,'score');
    raise exception 'score cap not enforced';
  exception when raise_exception then if sqlerrm <> 'phase_ai_limit_reached' then raise; end if;
  end;
  for n in 1..3 loop perform public.phase_ai_usage_consume(project,'judge'); end loop;
  begin
    perform public.phase_ai_usage_consume(project,'judge');
    raise exception 'judge cap not enforced';
  exception when raise_exception then if sqlerrm <> 'phase_ai_limit_reached' then raise; end if;
  end;
  if (select count from public.phase_ai_usage where project_id=project and kind='score') <> 10 then
    raise exception 'usage count wrong';
  end if;
  begin
    update public.phase_ai_usage set count = 0 where project_id=project;
    if found then raise exception 'usage table writable by owner'; end if;
  exception when insufficient_privilege then null;
  end;

  -- saved_chats: 3 per account, 4th refused; owner-only
  for n in 1..3 loop
    insert into public.saved_chats(project_id,project_name,title,messages) values(project,'Gates SQL fixture','chat '||n,'[{"id":"m"}]'::jsonb);
  end loop;
  begin
    insert into public.saved_chats(project_id,project_name,title,messages) values(project,'x','chat 4','[]'::jsonb);
    raise exception 'fourth saved chat accepted';
  exception when raise_exception then if sqlerrm <> 'saved_chats_limit_reached' then raise; end if;
  end;
end;
$$;
rollback;
