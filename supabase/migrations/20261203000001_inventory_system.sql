-- MVP 7.5: inventory system (foods, ingredients, recipes, enhancements, discoveries).
-- Replaces the old `resources` / `project_resources` tables and the `add_character_xp` RPC.
-- The item catalog and every rule live in TypeScript (src/lib/inventory); the DB only stores
-- each project's inventory document and writes it atomically with an optimistic version check.
-- See docs/inventory-system.md.

-- ---------------------------------------------------------------------------------------------
-- 1. Inventory document per project
-- ---------------------------------------------------------------------------------------------

create table if not exists public.project_inventory (
    project_id uuid primary key references public.projects (id) on delete cascade,
    user_id uuid not null default auth.uid(),
    -- InventoryState (src/lib/inventory/state.ts). '{}' = empty inventory (defaults filled in code).
    state jsonb not null default '{}'::jsonb,
    version integer not null default 0,
    updated_at timestamptz not null default now()
);

alter table public.project_inventory enable row level security;

drop policy if exists "Users can read their inventory" on public.project_inventory;
create policy "Users can read their inventory" on public.project_inventory
    for select to authenticated using ( user_id = auth.uid() );

drop policy if exists "Users can create their inventory" on public.project_inventory;
create policy "Users can create their inventory" on public.project_inventory
    for insert to authenticated with check (
        user_id = auth.uid()
        and exists ( select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid() )
    );

drop policy if exists "Users can update their inventory" on public.project_inventory;
create policy "Users can update their inventory" on public.project_inventory
    for update to authenticated using ( user_id = auth.uid() ) with check ( user_id = auth.uid() );

-- every project gets its inventory row on creation
create or replace function public.projects_create_inventory()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
    insert into public.project_inventory ( project_id, user_id ) values ( new.id, new.user_id )
    on conflict ( project_id ) do nothing;
    return new;
end;
$$;

drop trigger if exists trg_projects_create_inventory on public.projects;
create trigger trg_projects_create_inventory
    after insert on public.projects
    for each row execute function public.projects_create_inventory();

insert into public.project_inventory ( project_id, user_id )
select id, user_id from public.projects
on conflict ( project_id ) do nothing;

-- ---------------------------------------------------------------------------------------------
-- 2. History of every inventory change (loot, feeding, enhancements, claims, ...)
-- ---------------------------------------------------------------------------------------------

create table if not exists public.inventory_events (
    id bigint generated always as identity primary key,
    project_id uuid not null references public.projects (id) on delete cascade,
    user_id uuid not null default auth.uid(),
    kind text not null check ( kind in ( 'loot', 'feed', 'use_enhancement', 'claim', 'starter', 'test' ) ),
    payload jsonb not null default '{}'::jsonb,
    xp integer not null default 0,
    record_id bigint references public.records (id) on delete set null,
    created_at timestamptz not null default now()
);

create index if not exists inventory_events_project_created_idx on public.inventory_events ( project_id, created_at desc );

alter table public.inventory_events enable row level security;

drop policy if exists "Users can read their inventory events" on public.inventory_events;
create policy "Users can read their inventory events" on public.inventory_events
    for select to authenticated using ( user_id = auth.uid() );

drop policy if exists "Users can add their inventory events" on public.inventory_events;
create policy "Users can add their inventory events" on public.inventory_events
    for insert to authenticated with check (
        user_id = auth.uid()
        and exists ( select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid() )
    );

-- ---------------------------------------------------------------------------------------------
-- 3. Reward mailbox: rewards that need a choice (pick foods, pick a recipe or discovery)
-- ---------------------------------------------------------------------------------------------

create table if not exists public.reward_mailbox (
    id bigint generated always as identity primary key,
    project_id uuid not null references public.projects (id) on delete cascade,
    user_id uuid not null default auth.uid(),
    kind text not null check ( kind in ( 'pick_food', 'pick_recipe_or_discovery' ) ),
    -- { count, reason, ... } (src/lib/inventory/mailbox.ts)
    payload jsonb not null default '{}'::jsonb,
    record_id bigint references public.records (id) on delete set null,
    created_at timestamptz not null default now(),
    claimed_at timestamptz,
    claim jsonb
);

create index if not exists reward_mailbox_unclaimed_idx on public.reward_mailbox ( project_id ) where claimed_at is null;

alter table public.reward_mailbox enable row level security;

drop policy if exists "Users can read their mailbox" on public.reward_mailbox;
create policy "Users can read their mailbox" on public.reward_mailbox
    for select to authenticated using ( user_id = auth.uid() );

drop policy if exists "Users can add to their mailbox" on public.reward_mailbox;
create policy "Users can add to their mailbox" on public.reward_mailbox
    for insert to authenticated with check (
        user_id = auth.uid()
        and exists ( select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid() )
    );

drop policy if exists "Users can claim their mailbox" on public.reward_mailbox;
create policy "Users can claim their mailbox" on public.reward_mailbox
    for update to authenticated using ( user_id = auth.uid() ) with check ( user_id = auth.uid() );

drop policy if exists "Users can delete their mailbox" on public.reward_mailbox;
create policy "Users can delete their mailbox" on public.reward_mailbox
    for delete to authenticated using ( user_id = auth.uid() );

-- ---------------------------------------------------------------------------------------------
-- 4. commit_inventory: the one write path for inventory changes outside task completion
-- ---------------------------------------------------------------------------------------------

-- p_events:      [{ kind, payload, xp, record_id? }]
-- p_mailbox_add: [{ kind, payload, record_id? }]
-- p_claim_id / p_claim: marks one unclaimed mailbox item as claimed
-- p_xp:          character XP to add (0 = no XP change; then p_expected_xp / p_new_level are ignored)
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
    p_new_level bigint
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

revoke all on function public.commit_inventory( uuid, integer, jsonb, jsonb, jsonb, bigint, jsonb, integer, numeric, bigint ) from public, anon;
grant execute on function public.commit_inventory( uuid, integer, jsonb, jsonb, jsonb, bigint, jsonb, integer, numeric, bigint ) to authenticated;

drop function if exists public.add_character_xp( uuid, integer, numeric, bigint );

-- ---------------------------------------------------------------------------------------------
-- 5. Task completion writes the loot and the inventory in the same transaction
-- ---------------------------------------------------------------------------------------------

alter table public.records rename column resource_gained to loot;
-- the old fixed grants ({"1":1,"2":1,"3":1}) don't map to the new catalog
update public.records set loot = null where loot is not null and not ( loot ? 'version' );

drop function if exists public.complete_task_with_reward( bigint, bigint, integer, jsonb, text, jsonb, numeric, bigint, numeric );

create or replace function public.complete_task_with_reward(
    p_record_id bigint,
    p_duration bigint,
    p_xp integer,
    p_breakdown jsonb,
    p_formula_version text,
    p_loot jsonb,
    p_expected_xp numeric,
    p_new_level bigint,
    p_new_streak numeric,
    p_inventory_state jsonb,
    p_expected_inventory_version integer,
    p_events jsonb,
    p_mailbox jsonb
)
returns jsonb
language plpgsql
set search_path to ''
as $$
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
    if not found or j.analysis_status not in ( 'analyzed', 'failed' ) then
        raise exception 'journal_required';
    end if;

    snapshot_score := ( p_breakdown #>> '{inputs,ai,score}' )::numeric;
    if j.analysis_status = 'analyzed' and snapshot_score is distinct from j.ai_score::numeric then
        raise exception 'invalid_reward';
    end if;
    if j.analysis_status = 'failed' and snapshot_score is not null then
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
$$;

revoke all on function public.complete_task_with_reward( bigint, bigint, integer, jsonb, text, jsonb, numeric, bigint, numeric, jsonb, integer, jsonb, jsonb ) from public, anon;
grant execute on function public.complete_task_with_reward( bigint, bigint, integer, jsonb, text, jsonb, numeric, bigint, numeric, jsonb, integer, jsonb, jsonb ) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Reset clears the inventory (settings and materials are kept, as before)
-- ---------------------------------------------------------------------------------------------

create or replace function public.reset_project_progress( p_project_id uuid )
returns void
language plpgsql
set search_path to ''
as $$
begin
    if not exists ( select 1 from public.projects where id = p_project_id ) then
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

-- ---------------------------------------------------------------------------------------------
-- 7. Characters: 4 characters on the shared 5-stage Rive rig, each with food preferences
-- ---------------------------------------------------------------------------------------------

alter table public.characters
    add column if not exists preferred_foods text[] not null default '{}',
    add column if not exists disliked_foods text[] not null default '{}',
    add column if not exists rive_model text not null default 'one',
    add column if not exists rive_stage_levels integer[] not null default '{1,5,10,25,45}',
    add column if not exists thumbnail text;

update public.characters set name = 'ルナ', "group" = 'グリノートの仲間',
    description = '静かな夜が好きな夢見がちな子。海の幸と森の甘いものに目がない。',
    preferred_foods = '{fresh_fish,forest_berries}', disliked_foods = '{prime_meat,wild_mushroom}',
    rive_model = 'one', rive_stage_levels = '{1,5,10,25,45}', thumbnail = 'one.png'
where id = 1;

update public.characters set name = 'ポコ', "group" = 'グリノートの仲間',
    description = '元気いっぱいの食いしん坊。がっつりしたご飯でパワー全開。',
    preferred_foods = '{prime_meat,sun_grain}', disliked_foods = '{forest_berries,golden_carrot}',
    rive_model = 'one', rive_stage_levels = '{1,5,10,25,45}', thumbnail = 'one.png'
where id = 2;

update public.characters set name = 'モモ', "group" = 'グリノートの仲間',
    description = '甘くてみずみずしいものが大好きなのんびり屋。',
    preferred_foods = '{wild_apple,golden_carrot}', disliked_foods = '{fresh_fish,mystic_egg}',
    rive_model = 'one', rive_stage_levels = '{1,5,10,25,45}', thumbnail = 'one.png'
where id = 3;

update public.characters set name = 'ソラ', "group" = 'グリノートの仲間',
    description = '不思議なものに惹かれる探検家。森のきのこと神秘の卵を探している。',
    preferred_foods = '{wild_mushroom,mystic_egg}', disliked_foods = '{wild_apple,sun_grain}',
    rive_model = 'one', rive_stage_levels = '{1,5,10,25,45}', thumbnail = 'one.png'
where id = 4;

-- projects on the retired characters move to the new ones (character_id is otherwise locked)
alter table public.projects disable trigger trg_projects_guard_settings;
update public.projects set character_id = 1 where character_id = 5;
update public.projects set character_id = 2 where character_id = 6;
alter table public.projects enable trigger trg_projects_guard_settings;

delete from public.characters where id in ( 5, 6 );

-- ---------------------------------------------------------------------------------------------
-- 8. Old resources system
-- ---------------------------------------------------------------------------------------------

drop table if exists public.project_resources;
drop table if exists public.resources;
