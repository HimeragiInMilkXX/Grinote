-- One invitation boundary per roadmap. Only activation evaluates C and B.
create function grinote_private.roadmap_boundary(p_project_id uuid)
returns uuid language sql stable set search_path = '' as $$
  select id from public.project_phases where project_id = p_project_id and status in ('active','upcoming')
    order by position desc limit 1;
$$;

create function grinote_private.current_expansion_state(p_project_id uuid)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  boundary uuid := grinote_private.roadmap_boundary(p_project_id);
  existing jsonb;
begin
  select expansion_prompts into existing from public.projects where id = p_project_id;
  if (existing->>'boundary_phase_id') is not distinct from boundary::text and existing ? 'shown' then
    return existing;
  end if;
  return jsonb_build_object('boundary_phase_id', boundary, 'shown', '{}'::jsonb, 'dismissed', '{}'::jsonb);
end;
$$;

create function grinote_private.sync_expansion_boundary()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  state jsonb;
begin
  state := grinote_private.current_expansion_state(new.project_id);
  update public.projects set expansion_prompts = state
    where id = new.project_id and expansion_prompts is distinct from state;
  return new;
end;
$$;

create trigger trg_sync_expansion_boundary after insert on public.phase_events
for each row execute function grinote_private.sync_expansion_boundary();

create function grinote_private.phase_expansion_at_activation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  state jsonb;
  offered text[] := array[]::text[];
  upcoming integer;
begin
  state := grinote_private.current_expansion_state(new.project_id) - 'offer' - 'grant';
  if exists(select 1 from public.project_phases where project_id = new.project_id and status = 'completed') then
    select count(*) into upcoming from public.project_phases where project_id = new.project_id and status = 'upcoming';
    if upcoming < 2 and not (state->'shown' ? 'C') then
      offered := array_append(offered, 'C');
      state := jsonb_set(state, '{shown,C}', 'true'::jsonb);
    end if;
    if upcoming = 0 and not (state->'shown' ? 'B') then
      offered := array_append(offered, 'B');
      state := jsonb_set(state, '{shown,B}', 'true'::jsonb);
    end if;
    if cardinality(offered) > 0 then
      state := state || jsonb_build_object('offer', jsonb_build_object('phase_id', new.id, 'kinds', offered, 'opened', false));
    end if;
  end if;
  update public.projects set expansion_prompts = state where id = new.project_id;
  return new;
end;
$$;
create trigger trg_phase_expansion_at_activation after update of status on public.project_phases
for each row when (old.status = 'upcoming' and new.status = 'active')
execute function grinote_private.phase_expansion_at_activation();

create function public.phase_expansion_prompt(
  p_project_id uuid, p_phase_id uuid, p_boundary_phase_id uuid, p_source text, p_action text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  state jsonb;
  kind text;
begin
  perform 1 from public.projects where id = p_project_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'project_not_found'; end if;
  perform grinote_private.require_active_project(p_project_id);
  if not exists(select 1 from public.project_phases where id = p_phase_id and project_id = p_project_id and status = 'active') then
    raise exception 'phase_not_active';
  end if;
  state := grinote_private.current_expansion_state(p_project_id);
  if p_boundary_phase_id is null or (state->>'boundary_phase_id') is distinct from p_boundary_phase_id::text
    or p_action is null or p_action not in ('open','dismiss') or p_source is null then
    raise exception 'obsolete_expansion_invitation';
  end if;
  if p_source = 'activation' then
    if (state #>> '{offer,phase_id}') is distinct from p_phase_id::text then raise exception 'obsolete_expansion_invitation'; end if;
    if p_action = 'open' then
      state := jsonb_set(state, '{offer,opened}', 'true'::jsonb);
    else
      for kind in select value from jsonb_array_elements_text(state #> '{offer,kinds}') loop
        state := jsonb_set(state, array['dismissed',kind], 'true'::jsonb);
      end loop;
      state := state - 'offer';
    end if;
  elsif p_source = 'review' then
    if p_phase_id <> p_boundary_phase_id
      or exists(select 1 from public.project_phases where project_id = p_project_id and status = 'upcoming')
      or state->'dismissed' ? 'A' then raise exception 'obsolete_expansion_invitation'; end if;
    state := jsonb_set(state, '{shown,A}', 'true'::jsonb);
    if p_action = 'dismiss' then state := jsonb_set(state, '{dismissed,A}', 'true'::jsonb); end if;
  else
    raise exception 'obsolete_expansion_invitation';
  end if;
  if p_action = 'open' then
    state := state || jsonb_build_object('grant', jsonb_build_object('phase_id', p_phase_id, 'source', p_source));
  elsif state #>> '{grant,source}' = p_source then
    state := state - 'grant';
  end if;
  update public.projects set expansion_prompts = state where id = p_project_id;
  return state;
end;
$$;

create or replace function public.roadmap_apply(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid,
  p_ops jsonb, p_context text, p_boundary_phase_id uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
  added integer;
  removed integer;
  completed integer;
  counted integer;
  boundary uuid;
  invitations jsonb;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'roadmap_apply');
  if replay is not null then return replay; end if;
  perform grinote_private.require_active_project(p_project_id);
  if not exists (select 1 from public.project_phases where project_id = p_project_id) then
    raise exception 'roadmap_required';
  end if;
  if jsonb_typeof(p_ops) is distinct from 'array' or jsonb_array_length(p_ops) not between 1 and 100
    or p_context is null or p_context not in ('manual', 'ai_modify', 'ai_expansion') then
    raise exception 'invalid_phase_operation';
  end if;
  select count(*) filter (where value->>'kind' = 'add'),
         count(*) filter (where value->>'kind' in ('delete', 'skip'))
  into added, removed from jsonb_array_elements(p_ops);
  if added > 3 or (p_context = 'ai_modify' and added > removed) or (p_context = 'ai_expansion' and added = 0) then
    raise exception 'invalid_phase_count';
  end if;
  if p_context = 'ai_expansion' then
    select count(*) filter (where status = 'completed'), count(*) filter (where status <> 'skipped')
      into completed, counted from public.project_phases where project_id = p_project_id;
    select id into boundary from public.project_phases
      where project_id = p_project_id and status in ('active', 'upcoming') order by position desc limit 1;
    select expansion_prompts into invitations from public.projects where id = p_project_id;
    if (counted = 0 or completed::bigint * 3 < counted::bigint * 2)
      and not (
        boundary is not null and p_boundary_phase_id is not distinct from boundary
        and coalesce(invitations->>'boundary_phase_id', '') = boundary::text
        and exists (
          select 1 from public.project_phases ph where ph.project_id = p_project_id and ph.status = 'active'
            and invitations #>> '{grant,phase_id}' = ph.id::text
        )
      ) then
      raise exception 'phase_expansion_not_eligible';
    end if;
  end if;
  perform grinote_private.apply_upcoming_ops(p_project_id, p_ops, case when p_context = 'manual' then 'manual' else 'ai' end);
  return grinote_private.finish_roadmap_write(p_project_id, null, p_request_id, 'roadmap_apply', jsonb_build_object('ops', p_ops));
end;
$$;

revoke all on function grinote_private.roadmap_boundary(uuid), grinote_private.current_expansion_state(uuid),
  grinote_private.sync_expansion_boundary(), grinote_private.phase_expansion_at_activation() from public, anon, authenticated;
revoke all on function public.phase_expansion_prompt(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.phase_expansion_prompt(uuid, uuid, uuid, text, text) to authenticated;
