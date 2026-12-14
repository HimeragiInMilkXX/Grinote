-- Package 02 CP8. The fixture is rolled back.
begin;
do $$
declare
  owner_id uuid;
  project uuid;
  working uuid;
  boundary uuid;
  s jsonb;
  result jsonb;
  n integer;
  v integer;
  adds jsonb := '[{"kind":"add","draft":{"title":"Expansion","objective":"New direction"}}]';
begin
  select id into owner_id from auth.users limit 1;
  for n in 1..3 loop
    execute 'reset role';
    insert into public.projects(user_id,name,final_goal,achieve_date_goal,work_days,color)
      values(owner_id,'CP8 SQL fixture','Fixture',current_date+7,array[1,2,3,4,5,6,7]::smallint[],'teal') returning id into project;
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
    result := public.roadmap_create_initial(project,0,gen_random_uuid(),
      (select jsonb_agg(jsonb_build_object('title','Phase '||i,'objective','Task') order by i) from generate_series(1,n) i));
    v := 1;
    working := (result->>'phase_id')::uuid;
    select expansion_prompts into s from public.projects where id=project;
    boundary := (s->>'boundary_phase_id')::uuid;
    if boundary is null or s ? 'offer' or s->'shown' <> '{}'::jsonb then raise exception 'onboarding emitted an invite'; end if;

    begin
      perform public.roadmap_apply(project,v,gen_random_uuid(),adds,'ai_expansion',boundary);
      raise exception 'unearned AI expansion accepted';
    exception when raise_exception then if sqlerrm <> 'phase_expansion_not_eligible' then raise; end if;
    end;
    begin
      perform public.roadmap_apply(project,v,gen_random_uuid(),adds,'ai_modify');
      raise exception 'AI modification expanded the roadmap';
    exception when raise_exception then if sqlerrm <> 'invalid_phase_count' then raise; end if;
    end;

    if n >= 2 then
      result := public.phase_transition(project,v,gen_random_uuid(),working,'advance','{}');
      v := (result->>'roadmap_version')::integer;
      working := (result->>'active_phase_id')::uuid;
      select expansion_prompts into s from public.projects where id=project;
      if s #> '{offer,kinds}' is distinct from (case when n=2 then '["C","B"]' else '["C"]' end)::jsonb then
        raise exception 'incorrect activation invitation for % initial phases: %', n, s;
      end if;
      perform public.phase_expansion_prompt(project,working,boundary,'activation','open');
      s := public.phase_expansion_prompt(project,working,boundary,'activation','dismiss');
      if s ? 'offer' or s ? 'grant' or not (s->'dismissed' ? 'C') then raise exception 'dismissal not persisted'; end if;
      begin
        perform public.roadmap_apply(project,v,gen_random_uuid(),adds,'ai_expansion',boundary);
        raise exception 'dismissed invitation qualified';
      exception when raise_exception then if sqlerrm <> 'phase_expansion_not_eligible' then raise; end if;
      end;
    end if;
    if n=3 then
      result := public.phase_transition(project,v,gen_random_uuid(),working,'advance','{}');
      v := (result->>'roadmap_version')::integer;
      working := (result->>'active_phase_id')::uuid;
      select expansion_prompts into s from public.projects where id=project;
      if s #> '{offer,kinds}' is distinct from '["B"]'::jsonb then raise exception 'expected B on phase three'; end if;
      result := public.roadmap_apply(project,v,gen_random_uuid(),adds,'ai_expansion');
    else
      s := public.phase_expansion_prompt(project,working,boundary,'review','open');
      if not (s->'shown' ? 'A') or s #>> '{grant,phase_id}' is distinct from working::text then raise exception 'final review A grant missing'; end if;
      result := public.roadmap_apply(project,v,gen_random_uuid(),adds,'ai_expansion',boundary);
    end if;
    v := (result->>'roadmap_version')::integer;
    select expansion_prompts into s from public.projects where id=project;
    if s->>'boundary_phase_id' = boundary::text or s ? 'offer' or s ? 'grant' or s->'shown' <> '{}'::jsonb then raise exception 'expansion did not reset the boundary'; end if;
    if exists(select 1 from public.nodes n2 join public.project_phases ph on ph.id=n2.phase_id where ph.project_id=project and ph.status='upcoming') then raise exception 'upcoming phase has a detailed tree'; end if;
    begin
      perform public.phase_expansion_prompt(project,working,boundary,'review','open');
      raise exception 'old invitation still works';
    exception when raise_exception then if sqlerrm <> 'obsolete_expansion_invitation' then raise; end if;
    end;
    perform public.roadmap_apply(project,v,gen_random_uuid(),adds,'manual');
  end loop;
end $$;
select 'CP8 adaptive expansion checks passed';
rollback;
