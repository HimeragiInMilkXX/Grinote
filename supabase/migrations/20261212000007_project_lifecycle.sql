-- Lifecycle mutations share the roadmap lock and retain all project progress.
create or replace function grinote_private.require_working_phase(p_project_id uuid, p_phase_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.projects where id = p_project_id and status = 'active' for share;
  if not found then raise exception 'phase_not_active'; end if;
  perform 1 from public.project_phases
    where project_id = p_project_id and id = p_phase_id and status = 'active' for share;
  if not found then raise exception 'phase_not_active'; end if;
end;
$$;

-- The phased wizard now has an explicit setup RPC. A root cannot implicitly create a phase.
create or replace function grinote_private.guard_phase_node()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.projects where id = old.project_id)
      or not exists (select 1 from public.project_phases where id = old.phase_id) then
      return old;
    end if;
    perform grinote_private.require_working_phase(old.project_id, old.phase_id);
    if old."isRoot" then raise exception 'phase_root_locked'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if (new.id, new.project_id, new.phase_id, new."isRoot")
      is distinct from (old.id, old.project_id, old.phase_id, old."isRoot") then
      raise exception 'phase_scope_locked';
    end if;
  elsif new.phase_id is null then
    select id into new.phase_id from public.project_phases where project_id = new.project_id and status = 'active';
  end if;
  perform grinote_private.require_working_phase(new.project_id, new.phase_id);
  return new;
end;
$$;

create function public.project_set_status(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_status text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
  prior_status text;
  active_id uuid;
  next_id uuid;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'project_set_status');
  if replay is not null then return replay; end if;
  select status into prior_status from public.projects where id = p_project_id;
  if p_status is null or not (
    (prior_status = 'active' and p_status in ('paused', 'completed', 'archived')) or
    (prior_status = 'paused' and p_status in ('active', 'archived')) or
    (prior_status = 'completed' and p_status in ('active', 'archived')) or
    (prior_status = 'archived' and p_status = 'active')
  ) then raise exception 'invalid_project_status'; end if;

  select id into active_id from public.project_phases where project_id = p_project_id and status = 'active' for update;
  perform grinote_private.require_no_open_record(p_project_id);
  if p_status = 'completed' and active_id is not null then raise exception 'project_use_phase_review'; end if;

  update public.projects set status = p_status where id = p_project_id;
  insert into public.project_status_events (project_id, status) values (p_project_id, p_status);

  if p_status = 'active' and active_id is null then
    select id into next_id from public.project_phases
      where project_id = p_project_id and status = 'upcoming' order by position limit 1;
    if next_id is not null then
      perform grinote_private.activate_upcoming_phase(p_project_id, next_id);
      active_id := next_id;
    end if;
  end if;
  return grinote_private.finish_roadmap_write(p_project_id, active_id, p_request_id, 'project_set_status',
    jsonb_build_object('status', p_status, 'previous_status', prior_status, 'active_phase_id', active_id));
end;
$$;

create or replace function public.projects_guard_settings()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.user_id, new.created_at) is distinct from (old.user_id, old.created_at)
    or (new.final_goal is distinct from old.final_goal and current_user in ('authenticated', 'anon')) then
    raise exception 'project_locked_field';
  end if;
  if (new.name, new.final_goal, new.description, new.achieve_date_goal, new.daily_time_goal, new.work_days)
    is distinct from (old.name, old.final_goal, old.description, old.achieve_date_goal, old.daily_time_goal, old.work_days) then
    if exists (select 1 from public.records r where r.project_id = new.id and r.status in ('active','paused','reviewing')) then
      raise exception 'project_active_task';
    end if;
  end if;
  return new;
end;
$$;

create function public.project_set_dream(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_dream text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
  previous_dream text;
  dream text := btrim(p_dream);
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'project_set_dream');
  if replay is not null then return replay; end if;
  perform grinote_private.require_no_open_record(p_project_id);
  if dream is null or char_length(dream) not between 1 and 4000 then raise exception 'invalid_project_dream'; end if;
  select final_goal into previous_dream from public.projects where id = p_project_id;
  if previous_dream is distinct from dream then
    update public.projects set final_goal = dream where id = p_project_id;
    return grinote_private.finish_roadmap_write(p_project_id, null, p_request_id, 'project_set_dream',
      jsonb_build_object('previous_dream', previous_dream, 'dream', dream));
  end if;
  return jsonb_build_object('roadmap_version', p_expected_roadmap_version);
end;
$$;

revoke all on function public.project_set_status(uuid, integer, uuid, text), public.project_set_dream(uuid, integer, uuid, text)
  from public, anon, authenticated;
grant execute on function public.project_set_status(uuid, integer, uuid, text), public.project_set_dream(uuid, integer, uuid, text)
  to authenticated;
