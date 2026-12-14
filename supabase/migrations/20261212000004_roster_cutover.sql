-- The Package 01 app reads roster-backed project data and uses the atomic creation RPC.
-- Remove the compatibility paths after reconciling the staged roster backfill.
drop trigger trg_seed_first_project_character on public.projects;
drop function grinote_private.seed_first_project_character();
drop trigger trg_lock_legacy_character_fields on public.projects;
drop function grinote_private.lock_legacy_character_fields();
drop function public.reset_project_progress(uuid);
revoke insert on public.projects from public, anon, authenticated;

create or replace function public.projects_guard_settings()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.final_goal, new.user_id, new.created_at) is distinct from (old.final_goal, old.user_id, old.created_at) then
    raise exception 'project_locked_field';
  end if;
  if (new.name, new.description, new.achieve_date_goal, new.daily_time_goal, new.work_days)
    is distinct from (old.name, old.description, old.achieve_date_goal, old.daily_time_goal, old.work_days) then
    if exists (
      select 1 from public.records r where r.project_id = new.id and r.status in ('active', 'paused', 'reviewing')
    ) then
      raise exception 'project_active_task';
    end if;
  end if;
  return new;
end;
$$;

create or replace function grinote_private.guard_phase_node()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.projects where id = old.project_id)
      or not exists (select 1 from public.project_phases where id = old.phase_id) then
      return old;
    end if;
    perform grinote_private.require_working_phase(old.project_id, old.phase_id);
    if old."isRoot" then
      raise exception 'phase_root_locked';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if (new.id, new.project_id, new.phase_id, new."isRoot")
      is distinct from (old.id, old.project_id, old.phase_id, old."isRoot") then
      raise exception 'phase_scope_locked';
    end if;
  elsif new.phase_id is null then
    select id into new.phase_id from public.project_phases
    where project_id = new.project_id and status = 'active';

  end if;

  perform grinote_private.require_working_phase(new.project_id, new.phase_id);
  return new;
end;
$$;

create or replace function public.create_phase_project(p_project jsonb, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := (select auth.uid());
  project_id uuid;
  ambition text := btrim(p_project->>'final_goal');
  draft jsonb;
  roster_character_id bigint := (p_project->>'character_id')::bigint;
begin
  if owner_id is null then raise exception 'project_not_found'; end if;
  if p_request_id is null or jsonb_typeof(p_project) is distinct from 'object' or nullif(ambition, '') is null then
    raise exception 'invalid_project';
  end if;
  -- The wizard reuses the existing single-phase entry point until roadmap onboarding is added.
  insert into public.projects (
    user_id, name, description, final_goal, achieve_date_goal, work_days, daily_time_goal, color
  ) values (
    owner_id, p_project->>'name', p_project->>'description', ambition, (p_project->>'achieve_date_goal')::date,
    array(select value::smallint from jsonb_array_elements_text(p_project->'work_days')),
    (p_project->>'daily_time_goal')::interval, p_project->>'color'
  ) returning id into project_id;
  insert into public.project_characters (project_id, user_id, character_id, given_name, slot, is_active, xp_cap)
  select project_id, owner_id, c.id, btrim(p_project->>'character_given_name'), 1, true, cap.total_xp
  from public.characters c cross join lateral (
    select total_xp from grinote_private.character_thresholds(c.growth_step) where level = 50
  ) cap where c.id = roster_character_id;
  if not found then raise exception 'character_not_found'; end if;
  draft := jsonb_build_object(
    'title', left(ambition, 400), 'description', left(coalesce(p_project->>'description', ''), 4000), 'objective', left(ambition, 4000)
  );
  perform public.roadmap_create_initial(project_id, 0, p_request_id, jsonb_build_array(draft));
  return project_id;
end;
$$;

create or replace function public.update_phase_project_settings(p_project_id uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  project_row public.projects%rowtype;
  active public.project_characters%rowtype;
  given text;
begin
  select * into project_row from public.projects where id = p_project_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'project_not_found'; end if;
  perform grinote_private.require_no_open_record(p_project_id);
  if jsonb_typeof(p_patch) is distinct from 'object' or
    (p_patch - array['name', 'description', 'achieve_date_goal', 'daily_time_goal', 'work_days', 'color', 'character_given_name']) <> '{}'::jsonb then
    raise exception 'invalid_project_settings';
  end if;
  if p_patch ? 'character_given_name' then
    select * into strict active from public.project_characters where project_id = p_project_id and is_active for update;
    given := btrim(p_patch->>'character_given_name');
    if active.given_name is distinct from given then
      if active.name_changed_at is not null then raise exception 'project_character_name_locked'; end if;
      update public.project_characters set given_name = given, name_changed_at = now(), version = version + 1 where id = active.id;
    end if;
  end if;
  update public.projects set
    name = case when p_patch ? 'name' then p_patch->>'name' else name end,
    description = case when p_patch ? 'description' then p_patch->>'description' else description end,
    achieve_date_goal = case when p_patch ? 'achieve_date_goal' then (p_patch->>'achieve_date_goal')::date else achieve_date_goal end,
    daily_time_goal = case when p_patch ? 'daily_time_goal' then (p_patch->>'daily_time_goal')::interval else daily_time_goal end,
    work_days = case when p_patch ? 'work_days' then array(select value::smallint from jsonb_array_elements_text(p_patch->'work_days')) else work_days end,
    color = case when p_patch ? 'color' then p_patch->>'color' else color end
  where id = p_project_id;
end;
$$;

alter table public.projects
  drop column character_id,
  drop column character_given_name,
  drop column character_name_changed_at,
  drop column character_xp,
  drop column character_level;

-- Roster operation receipts let a repeated request return its original result before version checks.
create table grinote_private.character_operations (
  request_id uuid primary key,
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('acquire', 'set_active', 'transfer')),
  result jsonb not null
);

create function grinote_private.open_character_operation(p_project_id uuid, p_request_id uuid, p_kind text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  prior grinote_private.character_operations%rowtype;
begin
  if p_request_id is null then raise exception 'character_request_required'; end if;
  perform 1 from public.projects where id = p_project_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'project_not_found'; end if;
  select * into prior from grinote_private.character_operations where request_id = p_request_id;
  if found and (prior.project_id, prior.kind) is distinct from (p_project_id, p_kind) then
    raise exception 'character_request_conflict';
  end if;
  return prior.result;
end;
$$;

create function public.character_acquire(
  p_project_id uuid, p_request_id uuid, p_active_character_id uuid, p_expected_active_version integer,
  p_catalog_id bigint, p_given_name text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  count_acquired integer;
  unlocked integer;
  new_id uuid;
  active public.project_characters%rowtype;
begin
  result := grinote_private.open_character_operation(p_project_id, p_request_id, 'acquire');
  if result is not null then return result; end if;
  active := grinote_private.require_active_character(p_project_id, p_active_character_id, p_expected_active_version);
  select count(*), least(3, 1 + count(*) filter (where evolved_at is not null))
    into count_acquired, unlocked from public.project_characters where project_id = p_project_id;
  if count_acquired >= unlocked then raise exception 'character_slot_locked'; end if;
  insert into public.project_characters (project_id, user_id, character_id, given_name, slot, xp_cap)
  select p_project_id, active.user_id, c.id, btrim(p_given_name), count_acquired + 1, cap.total_xp
    from public.characters c cross join lateral (
      select total_xp from grinote_private.character_thresholds(c.growth_step) where level = 50
    ) cap where c.id = p_catalog_id returning id into new_id;
  if not found then raise exception 'character_not_found'; end if;
  update public.project_characters set version = version + 1 where id = active.id;
  result := jsonb_build_object('character_id', new_id, 'slot', count_acquired + 1);
  insert into grinote_private.character_operations values (p_request_id, p_project_id, 'acquire', result);
  return result;
end;
$$;

create function public.character_set_active(
  p_project_id uuid, p_request_id uuid, p_active_character_id uuid, p_expected_active_version integer,
  p_target_character_id uuid, p_expected_target_version integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  active public.project_characters%rowtype;
  target public.project_characters%rowtype;
begin
  result := grinote_private.open_character_operation(p_project_id, p_request_id, 'set_active');
  if result is not null then return result; end if;
  -- Task starts share-lock the active phase, so the open-task check is serialized with inserts.
  perform 1 from public.project_phases where project_id = p_project_id and status = 'active' for update;
  perform grinote_private.require_no_open_record(p_project_id);
  active := grinote_private.require_active_character(p_project_id, p_active_character_id, p_expected_active_version);
  select * into target from public.project_characters where project_id = p_project_id and id = p_target_character_id for update;
  if not found or target.version is distinct from p_expected_target_version then raise exception 'xp_conflict'; end if;
  if active.id <> target.id then
    update public.project_characters set is_active = false, version = version + 1 where id = active.id;
    update public.project_characters set is_active = true, version = version + 1 where id = target.id;
  end if;
  result := jsonb_build_object('character_id', target.id);
  insert into grinote_private.character_operations values (p_request_id, p_project_id, 'set_active', result);
  return result;
end;
$$;

create function public.character_transfer_overflow(
  p_project_id uuid, p_request_id uuid, p_donor_id uuid, p_expected_donor_version integer,
  p_recipient_id uuid, p_expected_recipient_version integer, p_amount integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  donor public.project_characters%rowtype;
  recipient public.project_characters%rowtype;
  amount numeric;
  growth numeric;
  steps jsonb;
begin
  result := grinote_private.open_character_operation(p_project_id, p_request_id, 'transfer');
  if result is not null then return result; end if;
  if p_donor_id is not distinct from p_recipient_id or p_amount is null or p_amount <= 0 then
    raise exception 'invalid_character_transfer';
  end if;
  select * into donor from public.project_characters where project_id = p_project_id and id = p_donor_id for update;
  if not found or donor.version is distinct from p_expected_donor_version then raise exception 'xp_conflict'; end if;
  select * into recipient from public.project_characters where project_id = p_project_id and id = p_recipient_id for update;
  if not found or recipient.version is distinct from p_expected_recipient_version then raise exception 'xp_conflict'; end if;

  amount := least(p_amount, donor.overflow_xp, recipient.xp_cap - recipient.growth_xp);
  if amount <= 0 then raise exception 'invalid_character_transfer'; end if;
  growth := recipient.growth_xp + amount;
  select growth_step into strict steps from public.characters where id = recipient.character_id;
  update public.project_characters set overflow_xp = overflow_xp - amount, version = version + 1 where id = donor.id;
  update public.project_characters
    set growth_xp = growth, received_xp = received_xp + amount, version = version + 1,
        level = grinote_private.character_level(steps, growth, xp_cap),
        evolved_at = case when growth >= xp_cap then coalesce(evolved_at, now()) else evolved_at end
    where id = recipient.id;
  -- Transfers can change the highest roster stage used by a pending reward quote.
  update public.project_characters set version = version + 1
    where project_id = p_project_id and is_active and id not in (donor.id, recipient.id);

  insert into public.character_xp_events(
    project_id, user_id, project_character_id, kind, amount, growth_xp, overflow_xp, request_id
  ) values
    (p_project_id, donor.user_id, donor.id, 'transfer_out', amount, 0, amount, p_request_id),
    (p_project_id, recipient.user_id, recipient.id, 'transfer_in', amount, amount, 0, gen_random_uuid());
  result := jsonb_build_object('amount', amount, 'donor_id', donor.id, 'recipient_id', recipient.id);
  insert into grinote_private.character_operations values (p_request_id, p_project_id, 'transfer', result);
  return result;
end;
$$;

revoke all on all functions in schema grinote_private from public, anon, authenticated;
revoke all on function public.character_acquire(uuid, uuid, uuid, integer, bigint, text),
  public.character_set_active(uuid, uuid, uuid, integer, uuid, integer),
  public.character_transfer_overflow(uuid, uuid, uuid, integer, uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.character_acquire(uuid, uuid, uuid, integer, bigint, text),
  public.character_set_active(uuid, uuid, uuid, integer, uuid, integer),
  public.character_transfer_overflow(uuid, uuid, uuid, integer, uuid, integer, integer)
  to authenticated;

-- Next actions and material links keep their project-level storage and inherit node scope.
create function grinote_private.guard_next_action_phase()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  node_ids uuid[] := '{}'::uuid[];
  node_id uuid;
  project uuid;
  phase uuid;
begin
  if tg_op <> 'INSERT' then
    project := old.project_id;
    node_ids := array[old.progress_node_id, old.practice_node_id];
  end if;
  if tg_op <> 'DELETE' then
    project := new.project_id;
    node_ids := node_ids || array[new.progress_node_id, new.practice_node_id];
  end if;
  if not exists (select 1 from public.projects where id = project) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  foreach node_id in array node_ids loop
    if node_id is not null then
      select n.phase_id into phase from public.nodes n where n.id = node_id and n.project_id = project;
      -- An existing ON DELETE SET NULL removes the old reference before the parent is visible.
      if found then perform grinote_private.require_working_phase(project, phase); end if;
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger trg_guard_next_action_phase before insert or update or delete on public.next_actions
  for each row execute function grinote_private.guard_next_action_phase();

create function grinote_private.guard_material_root()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.nodes where id = new.node_id and "isRoot") then
    raise exception 'material_phase_root_locked';
  end if;
  return new;
end;
$$;

create trigger trg_guard_material_root before insert or update on public.material_nodes
  for each row execute function grinote_private.guard_material_root();

revoke all on all functions in schema grinote_private from public, anon, authenticated;
