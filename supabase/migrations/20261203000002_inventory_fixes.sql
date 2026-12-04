-- Inventory system fixes (follow-up to 20261203000001_inventory_system.sql, found in review)
--  1. reset_project_progress (security invoker) couldn't delete inventory_events: no DELETE policy,
--     so the history survived a reset
--  2. a mailbox item could be set back to unclaimed and claimed again: claims are now one-way
--  3. commit_inventory gains p_new_streak (a streak restore keeps projects.streak in step)
--  4. reset_project_progress locks the project first (same lock order as the other inventory
--     writes, so a reset can't deadlock with feeding in another tab)

-- 1 ----------------------------------------------------------------------------------------------
drop policy if exists "Users can delete their inventory events" on public.inventory_events;
create policy "Users can delete their inventory events" on public.inventory_events
    for delete to authenticated using ( user_id = auth.uid() );

-- 2 ----------------------------------------------------------------------------------------------
drop policy if exists "Users can claim their mailbox" on public.reward_mailbox;
create policy "Users can claim their mailbox" on public.reward_mailbox
    for update to authenticated
    using ( user_id = auth.uid() and claimed_at is null )
    with check ( user_id = auth.uid() and claimed_at is not null );

-- 3 ----------------------------------------------------------------------------------------------
-- the 10-argument version from 20261203000001 is replaced
drop function if exists public.commit_inventory( uuid, integer, jsonb, jsonb, jsonb, bigint, jsonb, integer, numeric, bigint );

create or replace function public.commit_inventory(
    p_project_id uuid,
    p_expected_version integer,
    p_state jsonb,
    p_events jsonb,
    p_mailbox_add jsonb,
    p_claim_id bigint,
    p_claim jsonb,
    p_xp integer,
    p_expected_xp numeric,
    p_new_level bigint,
    -- effective project streak after the change (streak restores), null = unchanged
    p_new_streak integer default null
)
returns jsonb
language plpgsql
set search_path to ''
as $$
declare
    p public.projects%rowtype;
    inv public.project_inventory%rowtype;
    ev jsonb;
    mb jsonb;
    claimed integer;
begin
    if p_state is null or jsonb_typeof( p_state ) <> 'object' then
        raise exception 'invalid_inventory';
    end if;

    if p_xp is null or p_xp < 0 then
        raise exception 'invalid_reward';
    end if;

    select * into p from public.projects where id = p_project_id for update;
    if not found then
        raise exception 'project_not_found';
    end if;

    select * into inv from public.project_inventory where project_id = p_project_id for update;
    if not found then
        insert into public.project_inventory ( project_id, user_id ) values ( p.id, p.user_id )
        returning * into inv;
    end if;

    if inv.version is distinct from p_expected_version then
        raise exception 'inventory_conflict';
    end if;

    if p_xp > 0 then
        if p.character_xp is distinct from p_expected_xp then
            raise exception 'xp_conflict';
        end if;
        if p_new_level is null or p_new_level < 1 then
            raise exception 'invalid_reward';
        end if;
        update public.projects
        set character_xp = character_xp + p_xp, character_level = p_new_level
        where id = p.id;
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

revoke all on function public.commit_inventory( uuid, integer, jsonb, jsonb, jsonb, bigint, jsonb, integer, numeric, bigint, integer ) from public, anon;
grant execute on function public.commit_inventory( uuid, integer, jsonb, jsonb, jsonb, bigint, jsonb, integer, numeric, bigint, integer ) to authenticated;

-- 4 ----------------------------------------------------------------------------------------------
create or replace function public.reset_project_progress( p_project_id uuid )
returns void
language plpgsql
set search_path to ''
as $$
begin
    -- lock the project first: same lock order as commit_inventory / complete_task_with_reward
    perform 1 from public.projects where id = p_project_id for update;
    if not found then
        raise exception 'project_not_found';
    end if;

    if exists (
        select 1 from public.records r
        where r.project_id = p_project_id and r.status in ( 'active', 'paused', 'reviewing' )
    ) then
        raise exception 'project_active_task';
    end if;

    delete from public.next_actions where project_id = p_project_id;

    -- non-root nodes (cascades their records, journals and material_nodes links)
    delete from public.nodes
    where project_id = p_project_id and coalesce( "isRoot", false ) = false;

    delete from public.records where project_id = p_project_id;

    delete from public.inventory_events where project_id = p_project_id;
    delete from public.reward_mailbox where project_id = p_project_id;
    update public.project_inventory
    set state = '{}'::jsonb, version = version + 1, updated_at = now()
    where project_id = p_project_id;

    update public.nodes
    set "isCompleted" = false, repetitions_completed = 0
    where project_id = p_project_id and coalesce( "isRoot", false ) = true;

    update public.projects
    set character_xp = 0, character_level = 1, streak = 0
    where id = p_project_id;
end;
$$;
