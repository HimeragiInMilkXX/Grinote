-- Ready and dismissed are separate stamps on the working phase.
alter table public.project_phases add column review_dismissed_at timestamptz;

create function grinote_private.phase_is_ready(p_phase_id uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(bool_and(n."isCompleted" is true and (
    n."isLoop" is not true or coalesce(n.repetitions_completed, 0) >= n.repetitions_required
  )), false)
  from public.nodes n where n.phase_id = p_phase_id and n."isAction" is true and n."isRoot" is not true;
$$;

create or replace function public.phase_set_review_ready(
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
  if p_ready is null or (p_ready and not grinote_private.phase_is_ready(p_phase_id)) then
    raise exception 'phase_not_ready';
  end if;
  update public.project_phases
    set review_ready_at = case when p_ready then coalesce(review_ready_at, now()) end,
        review_dismissed_at = case when p_ready then review_dismissed_at end, updated_at = now()
    where id = p_phase_id;
  return grinote_private.finish_roadmap_write(p_project_id, p_phase_id, p_request_id, 'phase_set_review_ready', jsonb_build_object('ready', p_ready));
end;
$$;

create function public.phase_review_signal(p_project_id uuid, p_phase_id uuid, p_dismiss boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  phase_row public.project_phases%rowtype;
  eligible boolean;
begin
  perform 1 from public.projects
    where id = p_project_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'project_not_found'; end if;
  perform grinote_private.require_active_project(p_project_id);
  select * into phase_row from public.project_phases
    where project_id = p_project_id and id = p_phase_id and status = 'active' for update;
  if not found then raise exception 'phase_not_active'; end if;
  if p_dismiss is null then raise exception 'invalid_phase_review'; end if;
  eligible := grinote_private.phase_is_ready(p_phase_id);
  if not eligible and phase_row.review_ready_at is not null then
    update public.project_phases set review_ready_at = null, review_dismissed_at = null, updated_at = now()
      where id = p_phase_id;
  elsif eligible and not p_dismiss and phase_row.review_ready_at is null then
    update public.project_phases set review_ready_at = now(), review_dismissed_at = null, updated_at = now()
      where id = p_phase_id;
  elsif eligible and p_dismiss and phase_row.review_ready_at is not null and phase_row.review_dismissed_at is null then
    update public.project_phases set review_dismissed_at = now(), updated_at = now() where id = p_phase_id;
  end if;
  return eligible;
end;
$$;

create function public.phase_extend(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid, p_phase_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'phase_extend');
  if replay is not null then return replay; end if;
  perform grinote_private.require_active_project(p_project_id);
  perform 1 from public.project_phases where project_id = p_project_id and id = p_phase_id and status = 'active' for update;
  if not found then raise exception 'phase_not_active'; end if;
  perform grinote_private.require_no_open_record(p_project_id);
  update public.project_phases set review_ready_at = null, review_dismissed_at = null, updated_at = now() where id = p_phase_id;
  return grinote_private.finish_roadmap_write(p_project_id, p_phase_id, p_request_id, 'phase_extend',
    jsonb_build_object('outcome', 'extend', 'active_phase_id', p_phase_id));
end;
$$;

revoke all on function grinote_private.phase_is_ready(uuid) from public, anon, authenticated;
revoke all on function public.phase_review_signal(uuid, uuid, boolean), public.phase_extend(uuid, integer, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.phase_review_signal(uuid, uuid, boolean), public.phase_extend(uuid, integer, uuid, uuid)
  to authenticated;
