-- CP10: both D12 reset modes. All database changes are rolled back.
begin;
do $$
declare
  owner_id uuid;
  other_id uuid;
  catalog_id bigint;
  project uuid;
  first_phase uuid;
  later_phase uuid;
  skipped uuid;
  first_action uuid := gen_random_uuid();
  later_action uuid := gen_random_uuid();
  later_root uuid;
  first_record bigint;
  later_record bigint;
  main_character public.project_characters%rowtype;
  another_character uuid;
  reset_request uuid := gen_random_uuid();
  preview jsonb;
  receipt jsonb;
  version integer;
begin
  select min(id::text)::uuid, max(id::text)::uuid into owner_id, other_id from auth.users;
  select min(id) into catalog_id from public.characters;
  if owner_id is null or owner_id = other_id then raise exception 'reset checks require two accounts'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  project := public.create_phase_project(jsonb_build_object(
    'name','CP10 Reset SQL fixture','final_goal','Reset fixture ambition','achieve_date_goal',current_date+7,
    'work_days','[1,2,3,4,5,6,7]'::jsonb,'daily_time_goal','00:30:00','color','teal',
    'character_id',catalog_id,'character_given_name','First'),gen_random_uuid());
  select id into strict first_phase from public.project_phases where project_id=project and status='active';
  execute 'reset role';

  insert into public.project_phases(project_id,user_id,position,title,objective,origin,status)
    values(project,owner_id,2,'Skipped','Skip it','manual','skipped') returning id into skipped;
  insert into public.project_phases(project_id,user_id,position,title,objective,origin)
    values(project,owner_id,3,'Later','Original objective','manual') returning id into later_phase;
  insert into public.nodes(id,project_id,phase_id,parent_node_id,task_name,"isAction","isLoop",repetitions_required,repetitions_completed,"isCompleted")
    values(first_action,project,first_phase,(select id from public.nodes where phase_id=first_phase and "isRoot"),
      'Retained action',true,true,2,2,true);
  insert into public.records(node_id,project_id,user_id,phase_id,status,ended_at,completed_at,duration,xp_change,loot)
    values(first_action,project,owner_id,first_phase,'completed',now(),now(),1000,80,
      '{"grants":[{"kind":"food","key":"fresh_fish","outcome":"added"}],"timeBonus":{"before":0.5}}')
    returning id into first_record;
  update public.project_phases set status='completed',closed_at=now(),reflection='{"progress":"done"}' where id=first_phase;
  perform grinote_private.activate_upcoming_phase(project,later_phase);
  select id into strict later_root from public.nodes where phase_id=later_phase and "isRoot";
  insert into public.nodes(id,project_id,phase_id,parent_node_id,task_name,"isAction")
    values(later_action,project,later_phase,later_root,'Cleared action',true);
  insert into public.records(node_id,project_id,user_id,phase_id,status,ended_at,completed_at,duration,xp_change)
    values(later_action,project,owner_id,later_phase,'completed',now(),now(),2000,70) returning id into later_record;

  select * into strict main_character from public.project_characters where project_id=project and is_active;
  main_character := grinote_private.award_character_xp(main_character,65,'feed',null,gen_random_uuid());
  main_character := grinote_private.award_character_xp(main_character,80,'task',first_record,gen_random_uuid());
  update public.project_characters set evolved_at=now() where id=main_character.id;
  update public.project_inventory set state='{"items":{"fresh_fish":1,"wild_apple":2},"timeBonus":0.9}' where project_id=project;
  select roadmap_version into version from public.projects where id=project;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub',other_id,'role','authenticated')::text, true);
  begin
    perform public.project_reset_preview(project,'full',null);
    raise exception 'another owner previewed the reset';
  exception when raise_exception then if sqlerrm <> 'project_not_found' then raise; end if;
  end;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',owner_id,'role','authenticated')::text, true);
  preview := public.project_reset_preview(project,'phase',first_phase);
  if (preview->>'phase_count')::int <> 2 or (preview->>'record_count')::int <> 2
    or (preview->>'unattributed_count')::int <> 1 then raise exception 'legacy reset preview differs'; end if;
  begin
    perform public.project_reset(project,'phase',first_phase,'CP10 Reset SQL fixture',version,2,reset_request);
    raise exception 'legacy reset executed';
  exception when raise_exception then if sqlerrm <> 'reset_legacy_xp' then raise; end if;
  end;
  begin
    perform public.project_reset(project,'full',null,'Incorrect name',version,2,reset_request);
    raise exception 'wrong confirmation accepted';
  exception when raise_exception then if sqlerrm <> 'reset_name_mismatch' then raise; end if;
  end;

  execute 'reset role';
  select * into strict main_character from public.project_characters where id=main_character.id;
  main_character := grinote_private.award_character_xp(main_character,70,'task',later_record,gen_random_uuid());
  insert into grinote_private.reset_evidence_cleanup values(owner_id,project,'99999999999');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub',owner_id,'role','authenticated')::text, true);
  another_character := (public.character_acquire(project,gen_random_uuid(),main_character.id,main_character.version,catalog_id,'Second')->>'character_id')::uuid;
  receipt := public.project_reset(project,'phase',first_phase,'CP10 Reset SQL fixture',version,2,reset_request);
  if receipt is distinct from public.project_reset(project,'phase',first_phase,'CP10 Reset SQL fixture',version,2,reset_request)
    then raise exception 'reset replay changed'; end if;
  if not exists(select 1 from public.project_phases where id=first_phase and status='active' and reflection='{}')
    or not exists(select 1 from public.project_phases where id=skipped and status='skipped' and position=2)
    or not exists(select 1 from public.project_phases where id=later_phase and status='upcoming' and position=3 and objective='Original objective')
    or not exists(select 1 from public.nodes where id=first_action and not "isCompleted" and repetitions_completed=0)
    or not exists(select 1 from public.nodes where id=later_root and "isRoot")
    or exists(select 1 from public.nodes where id=later_action)
    or exists(select 1 from public.records where project_id=project)
    or not exists(select 1 from public.project_characters where id=main_character.id and growth_xp=65 and lifetime_xp=215 and evolved_at is not null)
    or not exists(select 1 from public.project_characters where id=another_character)
    or not exists(select 1 from public.project_inventory where project_id=project and state->'items'='{"wild_apple":2}' and state->'timeBonus'='0.5')
    then raise exception 'partial reset did not preserve or reverse the expected data'; end if;

  if not exists(select 1 from public.pending_reset_evidence(project) where record_id='99999999999')
    then raise exception 'queued evidence folder not found'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', other_id, 'role', 'authenticated')::text, true);
  if exists(select 1 from public.pending_reset_evidence(project)) then raise exception 'other user saw cleanup work'; end if;
  perform public.finish_reset_evidence(project,'99999999999');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  if not exists(select 1 from public.pending_reset_evidence(project) where record_id='99999999999')
    then raise exception 'other user removed cleanup work'; end if;
  if not public.finish_reset_evidence(project,'99999999999') then raise exception 'evidence cleanup did not acknowledge empty folder'; end if;
  if not public.finish_reset_evidence(project,'99999999999') then raise exception 'duplicate evidence acknowledgement failed'; end if;
  if exists(select 1 from public.pending_reset_evidence(project)) then raise exception 'evidence cleanup acknowledgement was not persisted'; end if;

  version := (receipt->>'roadmap_version')::integer;
  receipt := public.project_reset(project,'full',null,'CP10 Reset SQL fixture',version,0,gen_random_uuid());
  if exists(select 1 from public.project_phases where project_id=project)
    or exists(select 1 from public.project_inventory where project_id=project)
    or exists(select 1 from public.project_characters where id=another_character)
    or not exists(select 1 from public.project_characters where id=main_character.id and is_active and slot=1
      and level=1 and growth_xp=0 and lifetime_xp=0 and received_xp=0 and overflow_xp=0 and evolved_at is null)
    or not exists(select 1 from public.projects where id=project and final_goal='Reset fixture ambition' and status='active' and streak=0)
    then raise exception 'full reset did not return to blank roadmap setup'; end if;
  delete from public.projects where id=project;
  if exists(select 1 from public.projects where id=project)
    or exists(select 1 from public.project_characters where project_id=project)
    then raise exception 'disposable project deletion did not cascade'; end if;
end;
$$;
select 'project reset checks passed' as verification;
rollback;
