-- Share atomic project and first-character creation between the old wizard and roadmap setup.
create function grinote_private.create_project_with_character(p_project jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare
  owner_id uuid := (select auth.uid());
  new_project_id uuid;
  ambition text := btrim(p_project->>'final_goal');
begin
  if owner_id is null then raise exception 'project_not_found'; end if;
  if jsonb_typeof(p_project) is distinct from 'object' or nullif(ambition, '') is null then
    raise exception 'invalid_project';
  end if;
  insert into public.projects (
    user_id, name, description, final_goal, achieve_date_goal, work_days, daily_time_goal, color
  ) values (
    owner_id, p_project->>'name', p_project->>'description', ambition, (p_project->>'achieve_date_goal')::date,
    array(select value::smallint from jsonb_array_elements_text(p_project->'work_days')),
    (p_project->>'daily_time_goal')::interval, p_project->>'color'
  ) returning id into new_project_id;
  insert into public.project_characters (project_id, user_id, character_id, given_name, slot, is_active, xp_cap)
  select new_project_id, owner_id, c.id, btrim(p_project->>'character_given_name'), 1, true, cap.total_xp
  from public.characters c cross join lateral (
    select total_xp from grinote_private.character_thresholds(c.growth_step) where level = 50
  ) cap where c.id = (p_project->>'character_id')::bigint;
  if not found then raise exception 'character_not_found'; end if;
  return new_project_id;
end;
$$;

create or replace function public.create_phase_project(p_project jsonb, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_project_id uuid;
  ambition text := btrim(p_project->>'final_goal');
begin
  if p_request_id is null then raise exception 'invalid_project'; end if;
  new_project_id := grinote_private.create_project_with_character(p_project);
  perform public.roadmap_create_initial(new_project_id, 0, p_request_id, jsonb_build_array(jsonb_build_object(
    'title', left(ambition, 400), 'description', left(coalesce(p_project->>'description', ''), 4000), 'objective', left(ambition, 4000)
  )));
  return new_project_id;
end;
$$;

create table grinote_private.roadmap_setup_requests (
  request_id uuid primary key,
  project_id uuid not null,
  user_id uuid not null,
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);

create function public.create_roadmap_project(p_project jsonb, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := (select auth.uid());
  receipt grinote_private.roadmap_setup_requests%rowtype;
  new_project_id uuid;
begin
  if owner_id is null then raise exception 'project_not_found'; end if;
  if p_request_id is null then raise exception 'invalid_project'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select * into receipt from grinote_private.roadmap_setup_requests where request_id = p_request_id;
  if found then
    if receipt.user_id <> owner_id then raise exception 'roadmap_request_conflict'; end if;
    return receipt.project_id;
  end if;
  new_project_id := grinote_private.create_project_with_character(p_project);
  insert into grinote_private.roadmap_setup_requests values (p_request_id, new_project_id, owner_id);
  return new_project_id;
end;
$$;

revoke all on function grinote_private.create_project_with_character(jsonb) from public, anon, authenticated;
revoke all on grinote_private.roadmap_setup_requests from public, anon, authenticated;
revoke all on function public.create_roadmap_project(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.create_roadmap_project(jsonb, uuid) to authenticated;
