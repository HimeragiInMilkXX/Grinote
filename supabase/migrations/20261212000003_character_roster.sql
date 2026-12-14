-- Acquire the existing character as slot 1. Historical XP remains a balance, without invented ledger events.
create table public.project_characters (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null,
  character_id bigint not null references public.characters (id),
  given_name text not null check (char_length(btrim(given_name)) between 1 and 160),
  name_changed_at timestamptz,
  slot smallint not null check (slot between 1 and 3),
  is_active boolean not null default false,
  growth_xp numeric not null default 0,
  xp_cap numeric not null check (xp_cap > 0),
  level bigint not null default 1 check (level between 1 and 50),
  lifetime_xp numeric not null default 0 check (lifetime_xp >= 0),
  received_xp numeric not null default 0 check (received_xp >= 0),
  overflow_xp numeric not null default 0 check (overflow_xp >= 0),
  version integer not null default 0 check (version >= 0),
  acquired_at timestamptz not null default now(),
  evolved_at timestamptz,
  constraint project_character_growth_bounds check (growth_xp between 0 and xp_cap),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade,
  unique (project_id, slot),
  unique (id, project_id, user_id)
);

create unique index one_active_character_per_project on public.project_characters (project_id) where is_active;

create table public.character_xp_events (
  id bigint generated always as identity primary key,
  project_id uuid not null,
  user_id uuid not null,
  project_character_id uuid not null,
  kind text not null check (kind in ('task', 'feed', 'transfer_out', 'transfer_in')),
  amount numeric not null check (amount >= 0),
  growth_xp numeric not null check (growth_xp >= 0),
  overflow_xp numeric not null check (overflow_xp >= 0),
  record_id bigint references public.records (id) on delete set null,
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  foreign key (project_character_id, project_id, user_id)
    references public.project_characters (id, project_id, user_id) on delete cascade,
  check (amount = growth_xp + overflow_xp)
);

create unique index character_xp_task_once on public.character_xp_events (record_id)
  where kind = 'task' and record_id is not null;
create index character_xp_ledger_character_idx on public.character_xp_events (project_character_id, created_at);

alter table public.project_characters enable row level security;
alter table public.character_xp_events enable row level security;
revoke all on public.project_characters, public.character_xp_events from public, anon, authenticated;
grant select on public.project_characters, public.character_xp_events to authenticated;
create policy project_character_owner_read on public.project_characters for select to authenticated
  using (user_id = (select auth.uid()));
create policy character_ledger_owner_read on public.character_xp_events for select to authenticated
  using (user_id = (select auth.uid()));

-- Match buildLevelCurve and totalXpAtLevel, including the default curve.
create function grinote_private.character_thresholds(p_growth_steps jsonb)
returns table (level bigint, total_xp numeric) language sql immutable set search_path = '' as $$
  with valid_steps as (
    select key::numeric as at_level, greatest(1, round((value #>> '{}')::numeric * 5)) as xp_per_level
    from jsonb_each(case when jsonb_typeof(p_growth_steps) = 'object' then p_growth_steps else '{}'::jsonb end)
    where key ~ '^[0-9]+$' and jsonb_typeof(value) = 'number' and (value #>> '{}')::numeric > 0
  ), steps as (
    select at_level, xp_per_level from valid_steps
    union all
    select * from (values (1, 250), (5, 500), (10, 750), (25, 1000), (45, 2000), (50, 2500)) defaults
    where not exists (select 1 from valid_steps)
  )
  select n::bigint, coalesce(sum(need.xp_per_level) over (order by n rows between unbounded preceding and 1 preceding), 0)
  from generate_series(1, 50) n
  cross join lateral (
    select xp_per_level from steps
    order by (at_level <= n) desc, case when at_level <= n then -at_level else at_level end
    limit 1
  ) need;
$$;

create function grinote_private.character_level(p_steps jsonb, p_growth_xp numeric, p_cap numeric)
returns bigint language sql immutable set search_path = '' as $$
  select case when p_growth_xp >= p_cap then 50 else max(level) filter (where level < 50 and total_xp <= p_growth_xp) end
  from grinote_private.character_thresholds(p_steps);
$$;

insert into public.project_characters (
  project_id, user_id, character_id, given_name, name_changed_at, slot, is_active,
  growth_xp, xp_cap, level, lifetime_xp, overflow_xp, acquired_at, evolved_at
)
select p.id, p.user_id, c.id, p.character_given_name, p.character_name_changed_at, 1, true,
  least(p.character_xp, cap.total_xp), cap.total_xp, least(50, p.character_level), p.character_xp,
  greatest(0, p.character_xp - cap.total_xp), p.created_at,
  case when p.character_xp >= cap.total_xp then now() end
from public.projects p join public.characters c on c.id = p.character_id
cross join lateral (select total_xp from grinote_private.character_thresholds(c.growth_step) where level = 50) cap;

create function grinote_private.require_active_character(
  p_project_id uuid, p_character_id uuid, p_expected_version integer
) returns public.project_characters language plpgsql set search_path = '' as $$
declare
  active public.project_characters%rowtype;
begin
  select * into active from public.project_characters where project_id = p_project_id and is_active for update;
  if not found or (active.id, active.version) is distinct from (p_character_id, p_expected_version) then
    raise exception 'xp_conflict';
  end if;
  return active;
end;
$$;

create function grinote_private.award_character_xp(
  p_character public.project_characters, p_amount integer, p_kind text, p_record_id bigint, p_request_id uuid
) returns public.project_characters language plpgsql set search_path = '' as $$
declare
  growth numeric;
  excess numeric;
  steps jsonb;
  awarded public.project_characters%rowtype;
begin
  if p_amount is null or p_amount < 0 or p_request_id is null or p_kind not in ('task', 'feed') then
    raise exception 'invalid_reward';
  end if;
  select growth_step into strict steps from public.characters where id = p_character.character_id;
  growth := least(p_amount, p_character.xp_cap - p_character.growth_xp);
  excess := p_amount - growth;
  update public.project_characters
    set growth_xp = growth_xp + growth, overflow_xp = overflow_xp + excess, lifetime_xp = lifetime_xp + p_amount,
        level = grinote_private.character_level(steps, growth_xp + growth, xp_cap), version = version + 1,
        evolved_at = case when growth_xp + growth >= xp_cap then coalesce(evolved_at, now()) else evolved_at end
    where id = p_character.id returning * into awarded;
  insert into public.character_xp_events (
    project_id, user_id, project_character_id, kind, amount, growth_xp, overflow_xp, record_id, request_id
  ) values (awarded.project_id, awarded.user_id, awarded.id, p_kind, p_amount, growth, excess, p_record_id, p_request_id);
  return awarded;
end;
$$;

-- Compatibility for project creation while the legacy column cleanup is pending.
create function grinote_private.seed_first_project_character()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.project_characters
    (project_id, user_id, character_id, given_name, slot, is_active, xp_cap, acquired_at)
  select new.id, new.user_id, c.id, new.character_given_name, 1, true, cap.total_xp, new.created_at
  from public.characters c cross join lateral (
    select total_xp from grinote_private.character_thresholds(c.growth_step) where level = 50
  ) cap where c.id = new.character_id;
  return new;
end;
$$;
create trigger trg_seed_first_project_character after insert on public.projects
  for each row execute function grinote_private.seed_first_project_character();

create function public.create_phase_project(p_project jsonb, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := (select auth.uid());
  project_id uuid;
  ambition text := btrim(p_project->>'final_goal');
  draft jsonb;
begin
  if owner_id is null then raise exception 'project_not_found'; end if;
  if p_request_id is null or jsonb_typeof(p_project) is distinct from 'object' or nullif(ambition, '') is null then
    raise exception 'invalid_project';
  end if;
  -- The wizard reuses the existing single-phase entry point until roadmap onboarding is added.
  insert into public.projects (
    user_id, name, description, final_goal, achieve_date_goal, work_days, daily_time_goal, color, character_id, character_given_name
  ) values (
    owner_id, p_project->>'name', p_project->>'description', ambition, (p_project->>'achieve_date_goal')::date,
    array(select value::smallint from jsonb_array_elements_text(p_project->'work_days')),
    (p_project->>'daily_time_goal')::interval, p_project->>'color',
    (p_project->>'character_id')::bigint, p_project->>'character_given_name'
  ) returning id into project_id;
  draft := jsonb_build_object(
    'title', left(ambition, 400), 'description', left(coalesce(p_project->>'description', ''), 4000), 'objective', left(ambition, 4000)
  );
  perform public.roadmap_create_initial(project_id, 0, p_request_id, jsonb_build_array(draft));
  return project_id;
end;
$$;

-- Preserve the current one-time rename and project settings transaction.
create function public.update_phase_project_settings(p_project_id uuid, p_patch jsonb)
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
    color = case when p_patch ? 'color' then p_patch->>'color' else color end,
    character_given_name = coalesce(given, character_given_name)
  where id = p_project_id;
end;
$$;

create function grinote_private.lock_legacy_character_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.character_xp <> 0 or new.character_level <> 1 or new.character_name_changed_at is not null then
        raise exception 'project_character_locked';
      end if;
    elsif (new.character_xp, new.character_level, new.character_given_name, new.character_name_changed_at)
      is distinct from (old.character_xp, old.character_level, old.character_given_name, old.character_name_changed_at) then
      raise exception 'project_character_locked';
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_lock_legacy_character_fields before insert or update on public.projects
  for each row execute function grinote_private.lock_legacy_character_fields();

-- The interactive reset is deferred until it can account for the XP ledger.
revoke all on function public.reset_project_progress(uuid) from public, anon, authenticated;
revoke all on function public.create_phase_project(jsonb, uuid), public.update_phase_project_settings(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_phase_project(jsonb, uuid), public.update_phase_project_settings(uuid, jsonb)
  to authenticated;

-- Only server-validated reward payloads may write protected XP or inventory.
-- The actor UUID is from the verified user session, and each RPC checks ownership again.
drop function public.complete_task_with_reward(bigint, bigint, integer, jsonb, text, jsonb, numeric, bigint, numeric, jsonb, integer, jsonb, jsonb);
drop function public.commit_inventory(uuid, integer, jsonb, jsonb, jsonb, bigint, jsonb, integer, numeric, bigint, integer);

create function public.complete_task_with_reward(p_record_id bigint, p_duration bigint, p_xp integer, p_breakdown jsonb, p_formula_version text, p_loot jsonb, p_actor_id uuid, p_character_id uuid, p_expected_character_version integer, p_request_id uuid, p_new_streak numeric, p_inventory_state jsonb, p_expected_inventory_version integer, p_events jsonb, p_mailbox jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
    r public.records%rowtype;
    p public.projects%rowtype;
    active public.project_characters%rowtype;
    awarded public.project_characters%rowtype;
    n public.nodes%rowtype;
    j public.task_journals%rowtype;
    inv public.project_inventory%rowtype;
    snapshot_score numeric;
    ev jsonb;
    mb jsonb;
begin
    select project_id into r.project_id from public.records where id = p_record_id and user_id = p_actor_id;
    if not found then raise exception 'record_not_found'; end if;

    select * into p from public.projects where id = r.project_id and user_id = p_actor_id for update;
    if not found then raise exception 'project_not_found'; end if;

    select * into r from public.records where id = p_record_id and user_id = p_actor_id for update;
    if not found then
        raise exception 'record_not_found';
    end if;

    -- retry of an already rewarded completion: award nothing
    if r.status = 'completed' then
        return jsonb_build_object( 'record_id', r.id, 'already_completed', true, 'xp_change', r.xp_change );
    end if;

    if r.status <> 'reviewing' then
        raise exception 'record_not_active';
    end if;

    perform grinote_private.require_working_phase(r.project_id, r.phase_id);

    select * into j from public.task_journals where record_id = r.id for update;
    if not found or j.analysis_status not in ( 'analyzed', 'failed', 'skipped' ) then
        raise exception 'journal_required';
    end if;

    -- a 単発タスク has no node: it must carry its snapshot and the AI must have found it relevant
    -- to the project's goal (never after a failed analysis)
    if r.node_id is null then
        if r.spontaneous is null then
            raise exception 'invalid_reward';
        end if;
        if j.analysis_status not in ( 'analyzed', 'skipped' ) or coalesce( j.goal_relevance ->> 'relevant', '' ) <> 'true' then
            raise exception 'spontaneous_not_relevant';
        end if;
    end if;

    if jsonb_typeof(p_breakdown) is distinct from 'object' then raise exception 'invalid_reward'; end if;
    snapshot_score := ( p_breakdown #>> '{inputs,ai,score}' )::numeric;
    if j.analysis_status = 'analyzed' and snapshot_score is distinct from j.ai_score::numeric then
        raise exception 'invalid_reward';
    end if;
    if j.analysis_status = 'failed' and snapshot_score is not null then
        raise exception 'invalid_reward';
    end if;
    -- an empty report scores 0
    if j.analysis_status = 'skipped' and ( snapshot_score is distinct from 0 or j.ai_score is distinct from 0 ) then
        raise exception 'invalid_reward';
    end if;

    if p_xp is null or p_xp < 0 or p_duration is null or p_duration < 0 or p_request_id is null or p_new_streak is null or p_new_streak < 0 then
        raise exception 'invalid_reward';
    end if;

    if p_inventory_state is null or jsonb_typeof( p_inventory_state ) <> 'object' then
        raise exception 'invalid_inventory';
    end if;

    active := grinote_private.require_active_character(p.id, p_character_id, p_expected_character_version);

    select * into inv from public.project_inventory where project_id = p.id for update;
    if not found then
        insert into public.project_inventory ( project_id, user_id ) values ( p.id, p.user_id )
        returning * into inv;
    end if;

    if inv.version is distinct from p_expected_inventory_version then
        raise exception 'inventory_conflict';
    end if;

    if r.node_id is not null then
        select * into n from public.nodes where id = r.node_id and project_id = r.project_id and phase_id = r.phase_id for update;
        if not found then
            raise exception 'node_not_found';
        end if;

        if coalesce( n."isCompleted", false ) then
            raise exception 'node_already_completed';
        end if;
    end if;

    awarded := grinote_private.award_character_xp(active, p_xp, 'task', r.id, p_request_id);
    p_breakdown := p_breakdown || jsonb_build_object(
        'characterId', active.id,
        'overflowXp', awarded.overflow_xp - active.overflow_xp,
        'before', jsonb_build_object('totalXp', active.growth_xp, 'level', active.level),
        'after', jsonb_build_object('totalXp', awarded.growth_xp, 'level', awarded.level)
    );

    update public.records
    set status = 'completed',
        duration = p_duration,
        completed_at = coalesce( r.ended_at, now() ),
        xp_change = p_xp,
        reward_breakdown = p_breakdown,
        formula_version = p_formula_version,
        loot = p_loot,
        reward_redeemed = false
    where id = r.id;

    update public.task_journals
    set analysis_status = case when j.analysis_status = 'analyzed' then 'confirmed' else 'confirmed_without_ai' end,
        confirmed_at = now()
    where record_id = r.id;

    if r.node_id is not null then
        if n."isLoop" then
            update public.nodes
            set repetitions_completed = coalesce( repetitions_completed, 0 ) + 1,
                "isCompleted" = coalesce( repetitions_completed, 0 ) + 1 >= coalesce( repetitions_required, 1 )
            where id = n.id;
        else
            update public.nodes set "isCompleted" = true where id = n.id;
        end if;
    end if;

    update public.projects set streak = p_new_streak where id = p.id;

    update public.project_inventory
    set state = p_inventory_state, version = inv.version + 1, updated_at = now()
    where project_id = p.id;

    for ev in select value from jsonb_array_elements( coalesce( p_events, '[]'::jsonb ) ) loop
        insert into public.inventory_events ( project_id, user_id, kind, payload, xp, record_id )
        values ( p.id, p.user_id, ev ->> 'kind', coalesce( ev -> 'payload', '{}'::jsonb ),
                 coalesce( ( ev ->> 'xp' )::integer, 0 ), r.id );
    end loop;

    for mb in select value from jsonb_array_elements( coalesce( p_mailbox, '[]'::jsonb ) ) loop
        insert into public.reward_mailbox ( project_id, user_id, kind, payload, record_id )
        values ( p.id, p.user_id, mb ->> 'kind', coalesce( mb -> 'payload', '{}'::jsonb ), r.id );
    end loop;

    return jsonb_build_object( 'record_id', r.id, 'already_completed', false, 'xp_change', p_xp );
end;
$function$;

create function public.commit_inventory(
    p_project_id uuid,
    p_expected_version integer,
    p_state jsonb,
    p_events jsonb,
    p_mailbox_add jsonb,
    p_claim_id bigint,
    p_claim jsonb,
    p_xp integer,
    p_actor_id uuid,
    p_character_id uuid,
    p_expected_character_version integer,
    p_request_id uuid,
    -- effective project streak after the change (streak restores), null = unchanged
    p_new_streak integer default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
    p public.projects%rowtype;
    active public.project_characters%rowtype;
    prior public.character_xp_events%rowtype;
    inv public.project_inventory%rowtype;
    ev jsonb;
    mb jsonb;
    claimed integer;
begin
    if p_state is null or jsonb_typeof( p_state ) <> 'object' then
        raise exception 'invalid_inventory';
    end if;

    if p_xp is null or p_xp < 0 or p_request_id is null then
        raise exception 'invalid_reward';
    end if;

    select * into p from public.projects where id = p_project_id and user_id = p_actor_id for update;
    if not found then
        raise exception 'project_not_found';
    end if;

    select * into prior from public.character_xp_events where request_id = p_request_id;
    if found then
        if (prior.project_id, prior.user_id, prior.kind) is distinct from (p.id, p_actor_id, 'feed') then
            raise exception 'character_request_conflict';
        end if;
        return jsonb_build_object('version', (select version from public.project_inventory where project_id = p.id));
    end if;

    active := grinote_private.require_active_character(p.id, p_character_id, p_expected_character_version);
    select * into inv from public.project_inventory where project_id = p_project_id for update;
    if not found then
        insert into public.project_inventory ( project_id, user_id ) values ( p.id, p.user_id )
        returning * into inv;
    end if;

    if inv.version is distinct from p_expected_version then
        raise exception 'inventory_conflict';
    end if;

    if p_xp > 0 then
        if not exists (select 1 from public.project_phases where project_id = p.id and status = 'active') then
            raise exception 'phase_not_active';
        end if;
        perform grinote_private.award_character_xp(active, p_xp, 'feed', null, p_request_id);
    end if;

    if p_new_streak is not null then
        if p_new_streak < 0 then
            raise exception 'invalid_reward';
        end if;
        update public.projects set streak = p_new_streak where id = p.id;
    end if;

    if p_claim_id is not null then
        update public.reward_mailbox
        set claimed_at = now(), claim = coalesce( p_claim, '{}'::jsonb )
        where id = p_claim_id and project_id = p.id and claimed_at is null;
        get diagnostics claimed = row_count;
        if claimed = 0 then
            raise exception 'mailbox_already_claimed';
        end if;
    end if;

    update public.project_inventory
    set state = p_state, version = inv.version + 1, updated_at = now()
    where project_id = p.id;

    for ev in select value from jsonb_array_elements( coalesce( p_events, '[]'::jsonb ) ) loop
        insert into public.inventory_events ( project_id, user_id, kind, payload, xp, record_id )
        values ( p.id, p.user_id, ev ->> 'kind', coalesce( ev -> 'payload', '{}'::jsonb ),
                 coalesce( ( ev ->> 'xp' )::integer, 0 ), ( ev ->> 'record_id' )::bigint );
    end loop;

    for mb in select value from jsonb_array_elements( coalesce( p_mailbox_add, '[]'::jsonb ) ) loop
        insert into public.reward_mailbox ( project_id, user_id, kind, payload, record_id )
        values ( p.id, p.user_id, mb ->> 'kind', coalesce( mb -> 'payload', '{}'::jsonb ), ( mb ->> 'record_id' )::bigint );
    end loop;

    return jsonb_build_object( 'version', inv.version + 1 );
end;
$$;

revoke all on function public.complete_task_with_reward(bigint, bigint, integer, jsonb, text, jsonb, uuid, uuid, integer, uuid, numeric, jsonb, integer, jsonb, jsonb), public.commit_inventory(uuid, integer, jsonb, jsonb, jsonb, bigint, jsonb, integer, uuid, uuid, integer, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.complete_task_with_reward(bigint, bigint, integer, jsonb, text, jsonb, uuid, uuid, integer, uuid, numeric, jsonb, integer, jsonb, jsonb), public.commit_inventory(uuid, integer, jsonb, jsonb, jsonb, bigint, jsonb, integer, uuid, uuid, integer, uuid, integer)
  to service_role;

revoke insert, update on public.project_inventory from public, anon, authenticated;
revoke insert, update on public.reward_mailbox from public, anon, authenticated;
revoke insert on public.inventory_events from public, anon, authenticated;

create function grinote_private.lock_record_reward_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.status = 'completed' or new.xp_change is not null or new.reward_breakdown is not null
        or new.formula_version is not null or new.loot is not null then
        raise exception 'record_reward_locked';
      end if;
    elsif (new.xp_change, new.reward_breakdown, new.formula_version, new.loot)
      is distinct from (old.xp_change, old.reward_breakdown, old.formula_version, old.loot)
      or ((new.status = 'completed' or old.status = 'completed') and new.status <> old.status) then
      raise exception 'record_reward_locked';
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_lock_record_reward_fields before insert or update on public.records
  for each row execute function grinote_private.lock_record_reward_fields();

revoke all on all functions in schema grinote_private from public, anon, authenticated;
