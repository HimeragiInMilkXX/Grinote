-- MVP 8.6
-- 1. projects.last_opened_at: the project list is ordered by it (written when a project page opens).
-- 2. nodes.suggested_timer: the AI timer suggestion for a task, cached so the picker calls the
--    model once per task version ({mode, flowSuggestMin?, reason, model, basis}; basis = hash of
--    the task fields it was made from). saveGraphToNodes never writes it.
-- 3. task_journals.analysis_status 'skipped': the user sent an empty report (no reflections, no
--    files). No AI run, ai_score 0 (no AI bonus). complete_task_with_reward accepts it and
--    confirms it as 'confirmed_without_ai'.
-- 4. records_tick_schedule: a completion ticks today's entry first, then the oldest overdue
--    one, then the next future one. Overdue entries are no longer carried to today silently;
--    the user moves or deletes them (持ち越し dialog).

-- 1 ------------------------------------------------------------------------------------------
do $$
begin
  if not exists ( select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'projects' and column_name = 'last_opened_at' ) then
    alter table public.projects add column last_opened_at timestamptz default now();
    -- existing projects: never opened since this column, so start from their creation time
    update public.projects set last_opened_at = coalesce( created_at, now() );
  end if;
end $$;

-- 2 ------------------------------------------------------------------------------------------
alter table public.nodes add column if not exists suggested_timer jsonb;

-- 3 ------------------------------------------------------------------------------------------
alter table public.task_journals drop constraint if exists task_journals_analysis_status_check;
alter table public.task_journals add constraint task_journals_analysis_status_check
  check (analysis_status in ('draft', 'analyzing', 'needs_clarification', 'analyzed', 'failed', 'skipped', 'confirmed', 'confirmed_without_ai'));

create or replace function public.complete_task_with_reward(p_record_id bigint, p_duration bigint, p_xp integer, p_breakdown jsonb, p_formula_version text, p_loot jsonb, p_expected_xp numeric, p_new_level bigint, p_new_streak numeric, p_inventory_state jsonb, p_expected_inventory_version integer, p_events jsonb, p_mailbox jsonb)
 returns jsonb
 language plpgsql
 set search_path to ''
as $function$
declare
    r public.records%rowtype;
    p public.projects%rowtype;
    n public.nodes%rowtype;
    j public.task_journals%rowtype;
    inv public.project_inventory%rowtype;
    snapshot_score numeric;
    ev jsonb;
    mb jsonb;
begin
    select * into r from public.records where id = p_record_id for update;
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

    select * into j from public.task_journals where record_id = r.id for update;
    if not found or j.analysis_status not in ( 'analyzed', 'failed', 'skipped' ) then
        raise exception 'journal_required';
    end if;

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

    if p_xp is null or p_xp < 0 or p_duration is null or p_duration < 0 or p_new_level < 1 or p_new_streak < 0 then
        raise exception 'invalid_reward';
    end if;

    if p_inventory_state is null or jsonb_typeof( p_inventory_state ) <> 'object' then
        raise exception 'invalid_inventory';
    end if;

    select * into p from public.projects where id = r.project_id for update;
    if not found then
        raise exception 'project_not_found';
    end if;

    if p.character_xp is distinct from p_expected_xp then
        raise exception 'xp_conflict';
    end if;

    select * into inv from public.project_inventory where project_id = p.id for update;
    if not found then
        insert into public.project_inventory ( project_id, user_id ) values ( p.id, p.user_id )
        returning * into inv;
    end if;

    if inv.version is distinct from p_expected_inventory_version then
        raise exception 'inventory_conflict';
    end if;

    select * into n from public.nodes where id = r.node_id and project_id = r.project_id for update;
    if not found then
        raise exception 'node_not_found';
    end if;

    if coalesce( n."isCompleted", false ) then
        raise exception 'node_already_completed';
    end if;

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

    if n."isLoop" then
        update public.nodes
        set repetitions_completed = coalesce( repetitions_completed, 0 ) + 1,
            "isCompleted" = coalesce( repetitions_completed, 0 ) + 1 >= coalesce( repetitions_required, 1 )
        where id = n.id;
    else
        update public.nodes set "isCompleted" = true where id = n.id;
    end if;

    update public.projects
    set character_xp = character_xp + p_xp,
        character_level = p_new_level,
        streak = p_new_streak
    where id = p.id;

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

-- 4 ------------------------------------------------------------------------------------------
create or replace function public.records_tick_schedule()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  today date := ( coalesce( new.completed_at, now() ) at time zone 'Asia/Tokyo' )::date;
begin
  update public.schedule_items s
  set done_at = coalesce(new.completed_at, now()),
      record_id = new.id
  where s.id = (
    select s2.id from public.schedule_items s2
    where s2.node_id = new.node_id
      and s2.project_id = new.project_id
      and s2.done_at is null
    -- today's entry, then the oldest overdue one, then the next future one
    order by case when s2.scheduled_for = today then 0 when s2.scheduled_for < today then 1 else 2 end,
             s2.scheduled_for, s2.created_at
    limit 1
  );
  return new;
end;
$function$;
