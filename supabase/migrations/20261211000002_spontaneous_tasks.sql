-- MVP 8.8: 単発タスク (spontaneous one-time task)
-- A task the user defines on the spot, without a tree node. It runs through the same timer,
-- report, AI review and reward pipeline as a normal task.
--
-- 1. records.node_id nullable + records.spontaneous jsonb (the task snapshot and its pre-check):
--    { task_name, description, time_limit (interval text), precheck: { reason, clarifications[],
--      model, at }, rejected?: { reason, model, at } }
--    CHECK: (node_id is null) = (spontaneous is not null)
-- 2. task_journals.node_id nullable + task_journals.goal_relevance jsonb
--    ({ relevant, reason, model, at, phase }); the insert guard forces it to null.
-- 3. task_journals insert policy + insert guard: node_id compared with `is not distinct from`.
-- 4. complete_task_with_reward: a 単発 record (node_id null) needs `spontaneous`, a journal that is
--    analysed or skipped (never failed) and goal_relevance.relevant = true. It has no node to
--    look up or update; everything else (XP, streak, loot, journal confirm) is unchanged.
-- 5. records_tick_schedule: nothing to tick for a 単発 record.
--
-- Known limitation (same as ai_score): the owner can update their own records / journals rows
-- directly through RLS, so goal_relevance is not tamper-proof.

-- 1 ------------------------------------------------------------------------------------------
alter table public.records alter column node_id drop not null;
alter table public.records add column if not exists spontaneous jsonb;

alter table public.records drop constraint if exists records_spontaneous_check;
alter table public.records add constraint records_spontaneous_check
  check ((node_id is null) = (spontaneous is not null) and (spontaneous is null or jsonb_typeof(spontaneous) = 'object'));

-- 2 ------------------------------------------------------------------------------------------
alter table public.task_journals alter column node_id drop not null;
alter table public.task_journals add column if not exists goal_relevance jsonb;

-- 3 ------------------------------------------------------------------------------------------
drop policy if exists "Users create journals for their records" on public.task_journals;
create policy "Users create journals for their records" on public.task_journals
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.records r
      where r.id = task_journals.record_id
        and r.user_id = (select auth.uid())
        and r.project_id = task_journals.project_id
        and r.node_id is not distinct from task_journals.node_id
    )
  );

create or replace function public.task_journals_insert_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.records r
    where r.id = new.record_id and r.status = 'reviewing'
      and r.user_id = new.user_id and r.project_id = new.project_id
      and r.node_id is not distinct from new.node_id
  ) then
    raise exception 'journal_record_not_reviewing';
  end if;

  new.analysis := null;
  new.ai_score := null;
  new.model := null;
  new.goal_relevance := null;
  new.analysis_status := 'draft';
  new.analysis_runs := 0;
  new.clarification_rounds := 0;
  new.clarifications := '[]'::jsonb;
  new.evidence := '[]'::jsonb;
  new.verification := 'self_report';
  new.analyzed_at := null;
  new.confirmed_at := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

-- 4 ------------------------------------------------------------------------------------------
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

    if r.node_id is not null then
        select * into n from public.nodes where id = r.node_id and project_id = r.project_id for update;
        if not found then
            raise exception 'node_not_found';
        end if;

        if coalesce( n."isCompleted", false ) then
            raise exception 'node_already_completed';
        end if;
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

-- 5 ------------------------------------------------------------------------------------------
create or replace function public.records_tick_schedule()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  today date := ( coalesce( new.completed_at, now() ) at time zone 'Asia/Tokyo' )::date;
begin
  -- a 単発タスク is not on the schedule
  if new.node_id is null then
    return new;
  end if;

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
