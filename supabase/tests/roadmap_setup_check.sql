-- Package 02 CP5. The fixture is rolled back.
begin;
do $$
declare
  owner_id uuid;
  other_id uuid;
  project uuid;
  phase uuid;
  request_id uuid := gen_random_uuid();
  catalog bigint;
  draft jsonb;
  n integer;
begin
  select min(id::text)::uuid,max(id::text)::uuid into owner_id,other_id from auth.users;
  select min(id) into catalog from public.characters;
  draft := jsonb_build_object('name','CP5 SQL fixture','description','Fixture','final_goal','A dream',
    'achieve_date_goal',current_date+7,'work_days',jsonb_build_array(1,2,3,4,5,6,7),'daily_time_goal','00:20:00',
    'color','teal','character_id',catalog,'character_given_name','Fixture');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  for n in 1..3 loop
    request_id := gen_random_uuid();
    project := public.create_roadmap_project(draft,request_id);
    if public.create_roadmap_project(draft,request_id) <> project then raise exception 'wizard replay failed'; end if;
    if exists(select 1 from public.project_phases where project_id=project)
      or exists(select 1 from public.nodes where project_id=project)
      or (select count(*) from public.project_characters where project_id=project and is_active) <> 1
    then raise exception 'wizard setup state invalid'; end if;
    phase := (public.roadmap_create_initial(project,0,gen_random_uuid(),
      (select jsonb_agg(jsonb_build_object('title','Phase '||i,'objective','Task') order by i) from generate_series(1,n) i))->>'phase_id')::uuid;
    if (select count(*) from public.project_phases where project_id=project) <> n
      or (select count(*) from public.nodes where project_id=project) <> 1
      or not exists(select 1 from public.nodes where phase_id=phase and "isRoot")
    then raise exception 'initial roadmap invariant failed'; end if;
  end loop;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_id,'role','authenticated')::text,true);
  begin
    perform public.create_roadmap_project(draft,request_id);
    raise exception 'another user obtained setup receipt';
  exception when raise_exception then if sqlerrm <> 'roadmap_request_conflict' then raise; end if;
  end;
end $$;
select 'CP5 setup checks passed';
rollback;
