-- Keep a single foreign-key relationship for each existing PostgREST embed.
-- Phase membership is still required by composite FKs and immutable scope guards.
alter table public.nodes drop constraint fk_parent_node, drop constraint nodes_parent_phase_fk,
  add constraint fk_parent_node foreign key (parent_node_id, phase_id, project_id)
    references public.nodes (id, phase_id, project_id) on delete set null (parent_node_id)
    deferrable initially deferred;
alter table public.records drop constraint fk_records_nodes, drop constraint records_node_phase_fk,
  add constraint fk_records_nodes foreign key (node_id, phase_id, project_id)
    references public.nodes (id, phase_id, project_id) on delete cascade
    deferrable initially deferred;
alter table public.task_journals drop constraint journals_record_phase_owner_fk,
  add constraint journals_phase_owner_fk foreign key (phase_id, project_id, user_id)
    references public.project_phases (id, project_id, user_id) on delete cascade;

-- Request-scoped roadmap writes. Only these wrappers are callable by authenticated owners.
create function grinote_private.open_roadmap_write(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_kind text
) returns jsonb language plpgsql set search_path = '' as $$
declare
  version integer;
  event public.phase_events%rowtype;
begin
  if p_request_id is null or p_expected_roadmap_version is null then
    raise exception 'roadmap_request_required';
  end if;
  select roadmap_version into version from public.projects
    where id = p_project_id and user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'project_not_found';
  end if;
  select * into event from public.phase_events where request_id = p_request_id;
  if found then
    if (event.project_id, event.kind) is distinct from (p_project_id, p_kind) then
      raise exception 'roadmap_request_conflict';
    end if;
    return event.payload;
  end if;
  if version <> p_expected_roadmap_version then
    raise exception 'roadmap_version_conflict';
  end if;
  return null;
end;
$$;

create function grinote_private.finish_roadmap_write(
  p_project_id uuid, p_phase_id uuid, p_request_id uuid, p_kind text, p_payload jsonb default '{}'::jsonb
) returns jsonb language plpgsql set search_path = '' as $$
declare
  version integer;
  result jsonb;
begin
  update public.projects set roadmap_version = roadmap_version + 1 where id = p_project_id
    returning roadmap_version into version;
  result := p_payload || jsonb_build_object('roadmap_version', version, 'phase_id', p_phase_id);
  insert into public.phase_events (project_id, phase_id, kind, payload, request_id)
    values (p_project_id, p_phase_id, p_kind, result, p_request_id);
  return result;
end;
$$;

create function grinote_private.require_active_project(p_project_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.projects where id = p_project_id and status = 'active') then
    raise exception 'project_not_active';
  end if;
end;
$$;

create function grinote_private.require_no_open_record(p_project_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.records where project_id = p_project_id and status in ('active', 'paused', 'reviewing')) then
    raise exception 'project_active_task';
  end if;
end;
$$;

create function grinote_private.insert_upcoming_phase(
  p_project_id uuid, p_position integer, p_draft jsonb, p_origin text
) returns uuid language plpgsql set search_path = '' as $$
declare
  phase_id uuid;
begin
  if jsonb_typeof(p_draft) is distinct from 'object' then
    raise exception 'invalid_phase_draft';
  end if;
  insert into public.project_phases (project_id, user_id, position, title, description, objective, completion_criteria, origin)
    values (p_project_id, (select auth.uid()), p_position, btrim(p_draft->>'title'),
      btrim(coalesce(p_draft->>'description', '')), btrim(p_draft->>'objective'),
      btrim(coalesce(p_draft->>'completion_criteria', '')), p_origin)
    returning id into phase_id;
  return phase_id;
end;
$$;

create function grinote_private.activate_upcoming_phase(p_project_id uuid, p_phase_id uuid)
returns void language plpgsql set search_path = '' as $$
declare
  ph public.project_phases%rowtype;
begin
  update public.project_phases set status = 'active', activated_at = now(), updated_at = now()
    where id = p_phase_id and project_id = p_project_id and status = 'upcoming'
    returning * into ph;
  if not found then
    raise exception 'upcoming_phase_not_found';
  end if;
  insert into public.nodes (id, project_id, phase_id, task_name, description, "isRoot")
    values (gen_random_uuid(), p_project_id, ph.id, ph.title, ph.objective, true);
end;
$$;

create function public.roadmap_create_initial(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_phases jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
  draft jsonb;
  pos integer := 0;
  active_id uuid;
  inserted_id uuid;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'roadmap_create_initial');
  if replay is not null then return replay; end if;
  perform grinote_private.require_active_project(p_project_id);
  if exists (select 1 from public.project_phases where project_id = p_project_id) then
    raise exception 'roadmap_already_exists';
  end if;
  if jsonb_typeof(p_phases) is distinct from 'array' or jsonb_array_length(p_phases) not between 1 and 3 then
    raise exception 'invalid_phase_count';
  end if;
  for draft in select value from jsonb_array_elements(p_phases) loop
    pos := pos + 1;
    inserted_id := grinote_private.insert_upcoming_phase(p_project_id, pos, draft, 'initial');
    if pos = 1 then active_id := inserted_id; end if;
  end loop;
  perform grinote_private.activate_upcoming_phase(p_project_id, active_id);
  return grinote_private.finish_roadmap_write(p_project_id, active_id, p_request_id, 'roadmap_create_initial');
end;
$$;

create function grinote_private.apply_upcoming_ops(p_project_id uuid, p_ops jsonb, p_origin text)
returns void language plpgsql set search_path = '' as $$
declare
  op jsonb;
  ph public.project_phases%rowtype;
  neighbor public.project_phases%rowtype;
  pos integer;
  direction integer;
begin
  set constraints public.project_phases_project_id_position_key deferred;
  for op in select value from jsonb_array_elements(p_ops) loop
    if op->>'kind' = 'add' then
      select coalesce(max(position), 0) + 1 into pos from public.project_phases where project_id = p_project_id;
      perform grinote_private.insert_upcoming_phase(p_project_id, pos, op->'draft', p_origin);
    else
      select * into ph from public.project_phases
        where id = (op->>'phaseId')::uuid and project_id = p_project_id and status = 'upcoming';
      if not found then raise exception 'upcoming_phase_not_found'; end if;
      case op->>'kind'
        when 'edit' then
          update public.project_phases set
            title = btrim(coalesce(op #>> '{draft,title}', ph.title)),
            description = btrim(coalesce(op #>> '{draft,description}', ph.description)),
            objective = btrim(coalesce(op #>> '{draft,objective}', ph.objective)),
            completion_criteria = btrim(coalesce(op #>> '{draft,completion_criteria}', ph.completion_criteria)),
            updated_at = now()
          where id = ph.id;
        when 'delete' then
          delete from public.project_phases where id = ph.id;
        when 'skip' then
          update public.project_phases set status = 'skipped', closed_at = now(), updated_at = now() where id = ph.id;
        when 'move' then
          direction := (op->>'direction')::integer;
          if direction is null or direction not in (-1, 1) then raise exception 'invalid_phase_operation'; end if;
          select * into neighbor from public.project_phases
            where project_id = p_project_id and status = 'upcoming'
              and (position::bigint - ph.position) * direction > 0
            order by position::bigint * direction limit 1;
          if not found then raise exception 'invalid_phase_operation'; end if;
          update public.project_phases
            set position = case when id = ph.id then neighbor.position else ph.position end, updated_at = now()
            where id in (ph.id, neighbor.id);
        else
          raise exception 'invalid_phase_operation';
      end case;
    end if;
  end loop;
  set constraints public.project_phases_project_id_position_key immediate;
end;
$$;

create function public.roadmap_apply(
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
        and coalesce(invitations->'shown', '{}'::jsonb) ?| array['A', 'B', 'C']
      ) then
      raise exception 'phase_expansion_not_eligible';
    end if;
  end if;
  perform grinote_private.apply_upcoming_ops(p_project_id, p_ops, case when p_context = 'manual' then 'manual' else 'ai' end);
  return grinote_private.finish_roadmap_write(p_project_id, null, p_request_id, 'roadmap_apply', jsonb_build_object('ops', p_ops));
end;
$$;

create function public.phase_activate(p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
  next_id uuid;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'phase_activate');
  if replay is not null then return replay; end if;
  perform grinote_private.require_active_project(p_project_id);
  perform grinote_private.require_no_open_record(p_project_id);
  if exists (select 1 from public.project_phases where project_id = p_project_id and status = 'active') then
    raise exception 'phase_already_active';
  end if;
  select id into next_id from public.project_phases
    where project_id = p_project_id and status = 'upcoming' order by position limit 1;
  perform grinote_private.activate_upcoming_phase(p_project_id, next_id);
  return grinote_private.finish_roadmap_write(p_project_id, next_id, p_request_id, 'phase_activate');
end;
$$;

create function public.phase_set_review_ready(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_phase_id uuid, p_ready boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'phase_set_review_ready');
  if replay is not null then return replay; end if;
  perform grinote_private.require_active_project(p_project_id);
  perform 1 from public.project_phases where project_id = p_project_id and id = p_phase_id and status = 'active' for update;
  if not found then raise exception 'phase_not_active'; end if;
  if p_ready is null or (p_ready and exists (
    select 1 from public.nodes where phase_id = p_phase_id and "isAction" and "isCompleted" is not true
  )) then
    raise exception 'phase_not_ready';
  end if;
  update public.project_phases
    set review_ready_at = case when p_ready then coalesce(review_ready_at, now()) end, updated_at = now()
    where id = p_phase_id;
  return grinote_private.finish_roadmap_write(p_project_id, p_phase_id, p_request_id, 'phase_set_review_ready', jsonb_build_object('ready', p_ready));
end;
$$;

create function public.phase_save_reflection(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_phase_id uuid, p_reflection jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'phase_save_reflection');
  if replay is not null then return replay; end if;
  perform grinote_private.require_active_project(p_project_id);
  if jsonb_typeof(p_reflection) is distinct from 'object' or octet_length(p_reflection::text) > 64000 then
    raise exception 'invalid_phase_reflection';
  end if;
  update public.project_phases set reflection = p_reflection, updated_at = now()
    where project_id = p_project_id and id = p_phase_id and status = 'active';
  if not found then raise exception 'phase_not_active'; end if;
  return grinote_private.finish_roadmap_write(p_project_id, p_phase_id, p_request_id, 'phase_save_reflection');
end;
$$;

create function public.phase_transition(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_phase_id uuid,
  p_outcome text, p_reflection jsonb, p_phase_ops jsonb default '[]'::jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
  pos integer;
  next_id uuid;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'phase_transition');
  if replay is not null then return replay; end if;
  perform grinote_private.require_active_project(p_project_id);
  select position into pos from public.project_phases
    where project_id = p_project_id and id = p_phase_id and status = 'active' for update;
  if not found then raise exception 'phase_not_active'; end if;

  -- Guarded task inserts take a shared lock on the phase. Verify after taking the exclusive lock.
  perform grinote_private.require_no_open_record(p_project_id);

  if p_outcome is null or p_outcome not in ('advance', 'consolidate', 'redirect', 'complete_project')
    or jsonb_typeof(p_reflection) is distinct from 'object' or octet_length(p_reflection::text) > 64000
    or jsonb_typeof(p_phase_ops) is distinct from 'array' or jsonb_array_length(p_phase_ops) > 100
    or (p_outcome = 'complete_project' and jsonb_array_length(p_phase_ops) <> 0)
    or (p_outcome = 'redirect' and jsonb_array_length(p_phase_ops) = 0)
    or (select count(*) from jsonb_array_elements(p_phase_ops) where value->>'kind' = 'add') > 3 then
    raise exception 'invalid_phase_transition';
  end if;

  if p_outcome = 'consolidate' then
    if jsonb_array_length(p_phase_ops) <> 1 or (p_phase_ops #>> '{0,kind}') is distinct from 'add' then
      raise exception 'invalid_phase_transition';
    end if;
    set constraints public.project_phases_project_id_position_key deferred;
    update public.project_phases set position = position + 1, updated_at = now() where project_id = p_project_id and position > pos;
    next_id := grinote_private.insert_upcoming_phase(p_project_id, pos + 1, p_phase_ops #> '{0,draft}', 'consolidation');
    set constraints public.project_phases_project_id_position_key immediate;
  elsif p_outcome in ('redirect', 'advance') then
    perform grinote_private.apply_upcoming_ops(p_project_id, p_phase_ops, 'manual');
    select id into next_id from public.project_phases
      where project_id = p_project_id and status = 'upcoming' order by position limit 1;
    if next_id is null then raise exception 'upcoming_phase_not_found'; end if;
  end if;

  delete from public.schedule_items s using public.nodes n
    where s.node_id = n.id and n.phase_id = p_phase_id and s.project_id = p_project_id and s.done_at is null;
  update public.next_actions set status = 'expired' where project_id = p_project_id and status = 'draft';

  update public.project_phases
    set status = 'completed', closed_at = now(), close_outcome = p_outcome, reflection = p_reflection,
        summary_status = 'pending', updated_at = now()
    where id = p_phase_id;
  if p_outcome = 'complete_project' then
    update public.projects set status = 'completed' where id = p_project_id;
    insert into public.project_status_events (project_id, status) values (p_project_id, 'completed');
  else
    perform grinote_private.activate_upcoming_phase(p_project_id, next_id);
  end if;
  return grinote_private.finish_roadmap_write(p_project_id, p_phase_id, p_request_id, 'phase_transition',
    jsonb_build_object('outcome', p_outcome, 'active_phase_id', next_id));
end;
$$;

create function public.phase_set_summary(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_phase_id uuid, p_summary_status text, p_summary jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'phase_set_summary');
  if replay is not null then return replay; end if;
  if p_summary_status is null or p_summary_status not in ('pending', 'ready', 'failed')
    or (p_summary_status = 'ready' and (
      jsonb_typeof(p_summary) is distinct from 'object'
      or not p_summary ?& array['recorded_facts', 'user_reported', 'ai_interpretation', 'recommendations']
      or octet_length(p_summary::text) > 64000
    ))
    or (p_summary_status <> 'ready' and p_summary is not null) then
    raise exception 'invalid_phase_summary';
  end if;
  update public.project_phases set summary = p_summary, summary_status = p_summary_status, updated_at = now()
    where project_id = p_project_id and id = p_phase_id and status = 'completed' and summary_status <> 'ready';
  if not found then raise exception 'phase_summary_locked'; end if;
  return grinote_private.finish_roadmap_write(p_project_id, p_phase_id, p_request_id, 'phase_set_summary',
    jsonb_build_object('summary_status', p_summary_status));
end;
$$;

revoke all on all functions in schema grinote_private from public, anon, authenticated;
revoke all on function public.roadmap_create_initial(uuid, integer, uuid, jsonb),
  public.roadmap_apply(uuid, integer, uuid, jsonb, text, uuid),
  public.phase_activate(uuid, integer, uuid),
  public.phase_set_review_ready(uuid, integer, uuid, uuid, boolean),
  public.phase_save_reflection(uuid, integer, uuid, uuid, jsonb),
  public.phase_transition(uuid, integer, uuid, uuid, text, jsonb, jsonb),
  public.phase_set_summary(uuid, integer, uuid, uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.roadmap_create_initial(uuid, integer, uuid, jsonb),
  public.roadmap_apply(uuid, integer, uuid, jsonb, text, uuid),
  public.phase_activate(uuid, integer, uuid),
  public.phase_set_review_ready(uuid, integer, uuid, uuid, boolean),
  public.phase_save_reflection(uuid, integer, uuid, uuid, jsonb),
  public.phase_transition(uuid, integer, uuid, uuid, text, jsonb, jsonb),
  public.phase_set_summary(uuid, integer, uuid, uuid, text, jsonb)
  to authenticated;
