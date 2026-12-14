-- D12 project reset and a durable queue for post-commit private evidence cleanup.
create table grinote_private.project_reset_scopes (
  transaction_id bigint not null,
  project_id uuid not null,
  phase_id uuid not null,
  primary key (transaction_id, project_id, phase_id)
);

create table grinote_private.project_reset_receipts (
  request_id uuid primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  mode text not null,
  phase_id uuid,
  result jsonb not null
);

create table grinote_private.reset_evidence_cleanup (
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null,
  record_id text not null check (record_id ~ '^[0-9]+$'),
  primary key (user_id, project_id, record_id)
);

revoke all on grinote_private.project_reset_scopes, grinote_private.project_reset_receipts,
  grinote_private.reset_evidence_cleanup from public, anon, authenticated;

create or replace function grinote_private.require_working_phase(p_project_id uuid, p_phase_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  -- Only project_reset can create these private, phase-specific transaction rows.
  if exists (
    select 1 from grinote_private.project_reset_scopes
    where transaction_id = txid_current_if_assigned() and project_id = p_project_id and phase_id = p_phase_id
  ) then return; end if;
  perform 1 from public.projects where id = p_project_id and status = 'active' for share;
  if not found then raise exception 'phase_not_active'; end if;
  perform 1 from public.project_phases
    where project_id = p_project_id and id = p_phase_id and status = 'active' for share;
  if not found then raise exception 'phase_not_active'; end if;
end;
$$;

create or replace function grinote_private.activate_upcoming_phase(p_project_id uuid, p_phase_id uuid)
returns void language plpgsql set search_path = '' as $$
declare
  ph public.project_phases%rowtype;
begin
  update public.project_phases set status = 'active', activated_at = now(), updated_at = now()
    where id = p_phase_id and project_id = p_project_id and status = 'upcoming' returning * into ph;
  if not found then raise exception 'upcoming_phase_not_found'; end if;
  -- A previously active phase can retain its root after a reset of an earlier phase.
  if not exists (select 1 from public.nodes where phase_id = ph.id and "isRoot") then
    insert into public.nodes (id, project_id, phase_id, task_name, description, "isRoot")
      values (gen_random_uuid(), p_project_id, ph.id, ph.title, ph.objective, true);
  else
    update public.nodes set task_name = ph.title, description = ph.objective
      where phase_id = ph.id and "isRoot";
  end if;
end;
$$;

create function grinote_private.project_reset_scope(p_project_id uuid, p_mode text, p_phase_id uuid)
returns uuid[] language plpgsql stable set search_path = '' as $$
declare
  from_position integer;
  ids uuid[];
begin
  if p_mode = 'phase' then
    select position into from_position from public.project_phases
      where project_id = p_project_id and id = p_phase_id and status in ('completed', 'active');
    if not found then raise exception 'reset_phase_not_found'; end if;
  elsif p_mode is distinct from 'full' or p_phase_id is not null then
    raise exception 'invalid_reset_mode';
  end if;
  select coalesce(array_agg(id order by position), '{}'::uuid[]) into ids
    from public.project_phases where project_id = p_project_id
      and (p_mode = 'full' or (position >= from_position and status in ('completed', 'active')));
  return ids;
end;
$$;

create function grinote_private.project_reset_snapshot(p_project_id uuid, p_phase_ids uuid[])
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'record_count', count(*),
    'task_xp', coalesce(sum(e.amount), 0),
    'unattributed_count', count(*) filter (
      where r.status = 'completed' and coalesce(r.xp_change, 0) > 0
        and (e.id is null or e.amount is distinct from r.xp_change::numeric)
    )
  )
  from public.records r
  left join public.character_xp_events e on e.project_id = r.project_id and e.record_id = r.id and e.kind = 'task'
  where r.project_id = p_project_id and r.phase_id = any(p_phase_ids);
$$;

create function public.project_reset_preview(p_project_id uuid, p_mode text, p_phase_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  version integer;
  ids uuid[];
begin
  select roadmap_version into version from public.projects
    where id = p_project_id and user_id = (select auth.uid());
  if not found then raise exception 'project_not_found'; end if;
  perform grinote_private.require_no_open_record(p_project_id);
  ids := grinote_private.project_reset_scope(p_project_id, p_mode, p_phase_id);
  return grinote_private.project_reset_snapshot(p_project_id, ids)
    || jsonb_build_object('phase_count', cardinality(ids), 'roadmap_version', version);
end;
$$;

create function grinote_private.reset_phase_inventory(p_project_id uuid, p_record_ids bigint[])
returns void language plpgsql set search_path = '' as $$
declare
  inventory jsonb;
  stock jsonb;
  grant_item record;
  remaining numeric;
  saved_time_bonus jsonb;
begin
  select state into inventory from public.project_inventory where project_id = p_project_id for update;
  if not found then return; end if;
  stock := coalesce(inventory->'items', '{}'::jsonb);
  for grant_item in
    with grants as (
      select grant_value->>'kind' as kind, grant_value->>'key' as item_key, 1::numeric as quantity
      from public.records r cross join lateral jsonb_array_elements(coalesce(r.loot->'grants', '[]'::jsonb)) grant_value
      where r.project_id = p_project_id and r.id = any(p_record_ids)
        and grant_value->>'outcome' in ('added', 'added_locked', 'unlocked')
      union all
      select grant_value->>'kind', grant_value->>'key', (grant_value->>'qty')::numeric
      from public.inventory_events ev cross join lateral jsonb_array_elements(coalesce(ev.payload->'granted', '[]'::jsonb)) grant_value
      where ev.project_id = p_project_id and ev.kind = 'claim' and ev.record_id = any(p_record_ids)
    )
    select kind, item_key, sum(quantity) as quantity from grants
      where item_key is not null and quantity > 0 group by kind, item_key
  loop
    if grant_item.kind = 'recipe' then
      inventory := jsonb_set(inventory, '{recipes}', coalesce(inventory->'recipes', '[]'::jsonb) - grant_item.item_key);
    elsif grant_item.kind = 'discovery' then
      inventory := jsonb_set(inventory, '{discoveries}', coalesce(inventory->'discoveries', '[]'::jsonb) - grant_item.item_key);
    else
      remaining := greatest(0, coalesce((stock->>grant_item.item_key)::numeric, 0) - grant_item.quantity);
      if remaining = 0 then stock := stock - grant_item.item_key;
      else stock := jsonb_set(stock, array[grant_item.item_key], to_jsonb(remaining)); end if;
    end if;
  end loop;

  -- A phase reset clears the suffix of completed work. The first deleted task
  -- snapshots the accumulator immediately before this suffix began.
  select r.loot#>'{timeBonus,before}' into saved_time_bonus from public.records r
    where r.project_id = p_project_id and r.id = any(p_record_ids)
      and jsonb_typeof(r.loot#>'{timeBonus,before}') = 'number'
    order by r.completed_at, r.id limit 1;
  if found then inventory := jsonb_set(inventory, '{timeBonus}', saved_time_bonus); end if;
  update public.project_inventory set state = jsonb_set(inventory, '{items}', stock),
    version = version + 1, updated_at = now() where project_id = p_project_id;
end;
$$;

create function grinote_private.streak_after_reset(p_project_id uuid)
returns numeric language sql stable set search_path = '' as $$
  with project as (
    select (now() at time zone 'Asia/Tokyo')::date as today,
      (p.created_at at time zone 'Asia/Tokyo')::date as first_day, p.work_days,
      coalesce(i.state->'streakRestores', '[]'::jsonb) as restores
    from public.projects p left join public.project_inventory i on i.project_id = p.id
    where p.id = p_project_id
  ), event_days as (
    select status, (created_at at time zone 'Asia/Tokyo')::date as start_day,
      lead((created_at at time zone 'Asia/Tokyo')::date) over (order by created_at, id) as end_day
    from public.project_status_events where project_id = p_project_id and created_at <= now()
  ), worked as (
    select distinct (completed_at at time zone 'Asia/Tokyo')::date as day
    from public.records where project_id = p_project_id and status = 'completed' and completed_at is not null
  ), days as (
    select project.today - n as day, worked.day is not null as done,
      coalesce(cardinality(project.work_days), 0) = 0
        or extract(isodow from project.today - n)::smallint = any(project.work_days) as work_day,
      exists(select 1 from event_days e where e.status = 'paused' and project.today - n >= e.start_day
        and (e.end_day is null or project.today - n < e.end_day)) as paused
    from project cross join lateral generate_series(0, project.today - project.first_day) n
    left join worked on worked.day = project.today - n
  ), ranked as (
    select *, count(*) filter (where not paused) over (order by day desc) as unpaused
    from days
  ), recent as (
    select * from ranked where unpaused <= 400
  ), broken as (
    select max(day) as break_day from recent, project
      where day < today and not done and not paused and work_day
  ), anchor as (
    select max(worked.day) as anchor_day from worked, broken, project
      where worked.day < break_day and worked.day >= greatest(first_day, break_day - 400,
        coalesce((select min(day) from ranked where unpaused <= 401), first_day))
  )
  select (select count(*) from recent, broken where done and (break_day is null or day > break_day))
    + coalesce((select max((restored->>'amount')::numeric) from project, broken, anchor,
        lateral jsonb_array_elements(restores) restored
        where restored->>'anchorKey' = anchor_day::text and restored->>'usedOnKey' > break_day::text
          and jsonb_typeof(restored->'amount') = 'number'), 0);
$$;

create function public.project_reset(
  p_project_id uuid, p_mode text, p_phase_id uuid, p_confirm_name text, p_expected_roadmap_version integer,
  p_expected_record_count bigint, p_request_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.projects%rowtype;
  receipt grinote_private.project_reset_receipts%rowtype;
  phase_ids uuid[];
  record_ids bigint[];
  snapshot jsonb;
  new_version integer;
  result jsonb;
begin
  select * into p from public.projects where id = p_project_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'project_not_found'; end if;
  if p_request_id is null or btrim(p_confirm_name) is distinct from btrim(p.name) then raise exception 'reset_name_mismatch'; end if;
  select * into receipt from grinote_private.project_reset_receipts where request_id = p_request_id;
  if found then
    if (receipt.project_id, receipt.mode, receipt.phase_id) is distinct from (p_project_id, p_mode, p_phase_id) then
      raise exception 'roadmap_request_conflict';
    end if;
    return receipt.result;
  end if;
  if p.roadmap_version is distinct from p_expected_roadmap_version then raise exception 'roadmap_version_conflict'; end if;
  perform grinote_private.require_no_open_record(p_project_id);
  phase_ids := grinote_private.project_reset_scope(p_project_id, p_mode, p_phase_id);
  snapshot := grinote_private.project_reset_snapshot(p_project_id, phase_ids);
  if (snapshot->>'record_count')::bigint is distinct from p_expected_record_count then raise exception 'reset_preview_changed'; end if;
  if p_mode = 'phase' and (snapshot->>'unattributed_count')::integer > 0 then raise exception 'reset_legacy_xp'; end if;
  select coalesce(array_agg(id), '{}'::bigint[]) into record_ids from public.records
    where project_id = p_project_id and phase_id = any(phase_ids);

  -- Only old record folders are queued, so a new task can safely upload after reset.
  insert into grinote_private.reset_evidence_cleanup(user_id, project_id, record_id)
    select distinct p.user_id, p.id, split_part(o.name, '/', 3) from storage.objects o
      where o.bucket_id = 'journey_evidence' and o.name like p.user_id::text || '/' || p.id::text || '/%'
        and split_part(o.name, '/', 3) ~ '^[0-9]+$'
        and (p_mode = 'full' or split_part(o.name, '/', 3) = any(record_ids::text[]))
    on conflict do nothing;

  insert into grinote_private.project_reset_scopes
    select txid_current(), p.id, scope.phase_id from unnest(phase_ids) as scope(phase_id);

  if p_mode = 'full' then
    delete from public.next_actions where project_id = p.id;
    delete from public.inventory_events where project_id = p.id;
    delete from public.reward_mailbox where project_id = p.id;
    delete from public.project_inventory where project_id = p.id;
    delete from public.character_xp_events where project_id = p.id;
    delete from grinote_private.character_operations where project_id = p.id;
    delete from public.project_characters where project_id = p.id and slot <> 1;
    update public.project_characters set is_active = true, growth_xp = 0, overflow_xp = 0,
      lifetime_xp = 0, received_xp = 0, level = 1, evolved_at = null, name_changed_at = null, version = version + 1
      where project_id = p.id and slot = 1;
    delete from public.phase_events where project_id = p.id;
    delete from public.project_status_events where project_id = p.id;
  else
    perform grinote_private.reset_phase_inventory(p.id, record_ids);
    with earned as (
      select project_character_id,
        coalesce(sum(amount) filter (where kind = 'task' and record_id = any(record_ids)), 0) as reversal,
        coalesce(sum(growth_xp) filter (where kind = 'feed'), 0) as fed_growth
      from public.character_xp_events where project_id = p.id group by project_character_id
    ), balances as (
      select c.id, greatest(0, c.overflow_xp - e.reversal) as overflow,
        greatest(least(c.growth_xp, c.received_xp + e.fed_growth),
          c.growth_xp - greatest(0, e.reversal - c.overflow_xp)) as growth
      from public.project_characters c join earned e on e.project_character_id = c.id
      where c.project_id = p.id and e.reversal > 0
    )
    update public.project_characters c set growth_xp = b.growth, overflow_xp = b.overflow,
      level = grinote_private.character_level(catalog.growth_step, b.growth, c.xp_cap), version = c.version + 1
      from balances b, public.characters catalog where c.id = b.id and catalog.id = c.character_id;

    -- Retain earned lifetime totals and transfer/feeding events. Remove task
    -- events tied to the reset records so the replacement completions earn once.
    delete from public.character_xp_events where project_id = p.id and kind = 'task' and record_id = any(record_ids);
    delete from public.inventory_events where project_id = p.id and record_id = any(record_ids);
    delete from public.reward_mailbox where project_id = p.id and record_id = any(record_ids);
    delete from public.next_actions a where a.project_id = p.id
      and exists (select 1 from public.nodes n where n.phase_id = any(phase_ids)
        and n.id in (a.progress_node_id, a.practice_node_id));
    delete from public.phase_events where project_id = p.id and phase_id = any(phase_ids);
    if p.status <> 'active' then insert into public.project_status_events (project_id, status) values (p.id, 'active'); end if;
  end if;

  delete from public.schedule_items s using public.nodes n
    where s.project_id = p.id and s.node_id = n.id and n.phase_id = any(phase_ids);
  delete from public.records where project_id = p.id and id = any(record_ids);
  if p_mode = 'full' then
    delete from public.project_phases where project_id = p.id;
  else
    delete from public.nodes where project_id = p.id and phase_id = any(phase_ids) and phase_id <> p_phase_id and not "isRoot";
    update public.nodes set "isCompleted" = false, repetitions_completed = 0
      where project_id = p.id and phase_id = any(phase_ids);
    update public.project_phases set status = 'upcoming', activated_at = null, closed_at = null, close_outcome = null,
      reflection = '{}'::jsonb, summary = null, summary_status = 'none', review_ready_at = null, review_dismissed_at = null,
      updated_at = now() where project_id = p.id and id = any(phase_ids) and id <> p_phase_id;
    update public.project_phases set status = 'active', activated_at = now(), closed_at = null, close_outcome = null,
      reflection = '{}'::jsonb, summary = null, summary_status = 'none', review_ready_at = null, review_dismissed_at = null,
      updated_at = now() where project_id = p.id and id = p_phase_id;
  end if;

  update public.projects set status = 'active', roadmap_version = roadmap_version + 1,
    expansion_prompts = case when p_mode = 'full' then '{}'::jsonb
      else grinote_private.current_expansion_state(p.id) - 'offer' - 'grant' end,
    streak = case when p_mode = 'full' then 0 else grinote_private.streak_after_reset(p.id) end
    where id = p.id returning roadmap_version into new_version;
  delete from grinote_private.project_reset_scopes where transaction_id = txid_current() and project_id = p.id;
  result := snapshot || jsonb_build_object('roadmap_version', new_version, 'phase_id', p_phase_id);
  insert into grinote_private.project_reset_receipts values (p_request_id, p.id, p_mode, p_phase_id, result);
  return result;
end;
$$;

create function public.pending_reset_evidence(p_project_id uuid)
returns table(record_id text) language sql stable security definer set search_path = '' as $$
  select q.record_id from grinote_private.reset_evidence_cleanup q
    where q.user_id = (select auth.uid()) and q.project_id = p_project_id order by record_id limit 50;
$$;

create function public.finish_reset_evidence(p_project_id uuid, p_record_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  requesting_user_id uuid := (select auth.uid());
begin
  if p_record_id is null or p_record_id !~ '^[0-9]+$' then return false; end if;
  if exists(select 1 from storage.objects o where o.bucket_id = 'journey_evidence'
    and o.name like requesting_user_id::text || '/' || p_project_id::text || '/' || p_record_id || '/%') then return false; end if;
  delete from grinote_private.reset_evidence_cleanup
    where user_id = requesting_user_id and project_id = p_project_id and record_id = p_record_id;
  return true;
end;
$$;

revoke all on function grinote_private.project_reset_scope(uuid, text, uuid),
  grinote_private.project_reset_snapshot(uuid, uuid[]), grinote_private.reset_phase_inventory(uuid, bigint[]),
  grinote_private.streak_after_reset(uuid) from public, anon, authenticated;
revoke all on function public.project_reset_preview(uuid, text, uuid), public.project_reset(uuid, text, uuid, text, integer, bigint, uuid),
  public.pending_reset_evidence(uuid), public.finish_reset_evidence(uuid, text) from public, anon, authenticated;
grant execute on function public.project_reset_preview(uuid, text, uuid), public.project_reset(uuid, text, uuid, text, integer, bigint, uuid),
  public.pending_reset_evidence(uuid), public.finish_reset_evidence(uuid, text) to authenticated;
