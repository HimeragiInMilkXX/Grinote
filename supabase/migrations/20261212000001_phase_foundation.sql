-- Add the phase foundation without changing existing application RPC signatures.
-- The legacy wizard can still create its first phase when it inserts the root.
create schema if not exists grinote_private;
revoke all on schema grinote_private from public, anon, authenticated;

alter table public.projects
  add column roadmap_version integer not null default 0 check (roadmap_version >= 0),
  add column expansion_prompts jsonb not null default '{}'::jsonb check (jsonb_typeof(expansion_prompts) = 'object'),
  add column status text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  add constraint projects_id_owner_key unique (id, user_id);

create table public.project_phases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null,
  position integer not null check (position > 0),
  title text not null check (char_length(btrim(title)) between 1 and 400),
  description text not null default '' check (char_length(description) <= 4000),
  objective text not null check (char_length(btrim(objective)) between 1 and 4000),
  completion_criteria text not null default '' check (char_length(completion_criteria) <= 4000),
  status text not null default 'upcoming' check (status in ('upcoming', 'active', 'completed', 'skipped')),
  review_ready_at timestamptz,
  origin text not null check (origin in ('initial', 'manual', 'ai', 'consolidation')),
  activated_at timestamptz,
  closed_at timestamptz,
  close_outcome text check (close_outcome in ('advance', 'consolidate', 'redirect', 'complete_project')),
  reflection jsonb not null default '{}'::jsonb check (jsonb_typeof(reflection) = 'object'),
  summary jsonb check (jsonb_typeof(summary) = 'object'),
  summary_status text not null default 'none' check (summary_status in ('none', 'pending', 'ready', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade,
  unique (id, project_id),
  unique (id, project_id, user_id),
  unique (project_id, position) deferrable initially immediate
);

create unique index one_active_phase_per_project on public.project_phases (project_id)
  where status = 'active';

create table public.phase_events (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects (id) on delete cascade,
  phase_id uuid,
  kind text not null check (kind <> ''),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  foreign key (phase_id, project_id) references public.project_phases (id, project_id) on delete set null (phase_id)
);
create index phase_events_project_history on public.phase_events (project_id, created_at, id);

create table public.project_status_events (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects (id) on delete cascade,
  status text not null check (status in ('active', 'paused', 'completed', 'archived')),
  created_at timestamptz not null default now()
);
create index project_status_events_project_history on public.project_status_events (project_id, created_at, id);

alter table public.project_phases enable row level security;
alter table public.phase_events enable row level security;
alter table public.project_status_events enable row level security;
revoke all on public.project_phases, public.phase_events, public.project_status_events from public, anon, authenticated;
grant select on public.project_phases, public.phase_events, public.project_status_events to authenticated;
create policy phase_owner_read on public.project_phases for select to authenticated
  using (user_id = (select auth.uid()));
create policy phase_event_owner_read on public.phase_events for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));
create policy project_status_owner_read on public.project_status_events for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));

alter table public.nodes add column phase_id uuid;
alter table public.records add column phase_id uuid;
alter table public.task_journals add column phase_id uuid;

-- Refuse to guess at a broken legacy tree. Existing root labels and all task snapshots are preserved.
do $$
begin
  if exists (
    select p.id from public.projects p left join public.nodes n on n.project_id = p.id and n."isRoot"
    group by p.id having count(n.id) <> 1
  ) then
    raise exception 'phase_backfill_requires_one_root_per_project';
  end if;
end;
$$;

insert into public.project_phases (
  project_id, user_id, position, title, description, objective, origin, status, activated_at, created_at, updated_at
)
select p.id, p.user_id, 1, coalesce(nullif(btrim(left(n.task_name, 400)), ''), 'フェーズ 1'),
       left(coalesce(p.description, ''), 4000),
       coalesce(nullif(btrim(left(n.description, 4000)), ''), nullif(btrim(left(p.final_goal, 4000)), ''), 'フェーズ 1'),
       'initial', 'active', p.created_at, p.created_at, p.created_at
from public.projects p join public.nodes n on n.project_id = p.id and n."isRoot";

update public.nodes n set phase_id = p.id from public.project_phases p where n.project_id = p.project_id;
-- Do not advance timer/journal optimistic tokens merely because a phase was assigned.
alter table public.records disable trigger set_records_updated_at;
update public.records r set phase_id = p.id from public.project_phases p where r.project_id = p.project_id;
alter table public.records enable trigger set_records_updated_at;
alter table public.task_journals disable trigger trg_task_journals_guard;
update public.task_journals j set phase_id = r.phase_id from public.records r where j.record_id = r.id;
alter table public.task_journals enable trigger trg_task_journals_guard;

alter table public.nodes
  alter column phase_id set not null,
  add constraint nodes_phase_project_fk foreign key (phase_id, project_id)
    references public.project_phases (id, project_id) on delete cascade,
  add constraint nodes_id_phase_project_key unique (id, phase_id, project_id),
  add constraint nodes_parent_phase_fk foreign key (parent_node_id, phase_id, project_id)
    references public.nodes (id, phase_id, project_id) deferrable initially deferred,
  add constraint nodes_root_has_no_parent check ("isRoot" is not true or parent_node_id is null);

create unique index one_root_per_phase on public.nodes (phase_id) where "isRoot";
create index nodes_project_phase_idx on public.nodes (project_id, phase_id);
create index nodes_parent_phase_idx on public.nodes (parent_node_id, phase_id, project_id);

alter table public.records
  alter column phase_id set not null,
  add constraint records_phase_owner_fk foreign key (phase_id, project_id, user_id)
    references public.project_phases (id, project_id, user_id) on delete cascade,
  add constraint records_node_phase_fk foreign key (node_id, phase_id, project_id)
    references public.nodes (id, phase_id, project_id) deferrable initially deferred,
  add constraint records_id_phase_owner_key unique (id, phase_id, project_id, user_id);
create index records_project_phase_idx on public.records (project_id, phase_id);
create index records_node_phase_idx on public.records (node_id, phase_id, project_id);

alter table public.task_journals
  alter column phase_id set not null,
  add constraint journals_record_phase_owner_fk foreign key (record_id, phase_id, project_id, user_id)
    references public.records (id, phase_id, project_id, user_id) on delete cascade,
  add constraint journals_node_phase_fk foreign key (node_id, phase_id, project_id)
    references public.nodes (id, phase_id, project_id) deferrable initially deferred;
create index journals_project_phase_idx on public.task_journals (project_id, phase_id);

create function grinote_private.require_working_phase(p_project_id uuid, p_phase_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1
  from public.project_phases ph join public.projects p on p.id = ph.project_id
  where ph.project_id = p_project_id and ph.id = p_phase_id
    and ph.status = 'active' and p.status = 'active'
  for share of ph;
  if not found then
    raise exception 'phase_not_active';
  end if;
end;
$$;

create function grinote_private.protect_roadmap_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.roadmap_version <> 0 or new.status <> 'active' or new.expansion_prompts <> '{}'::jsonb then
        raise exception 'project_roadmap_locked';
      end if;
    elsif (new.roadmap_version, new.status, new.expansion_prompts)
      is distinct from (old.roadmap_version, old.status, old.expansion_prompts) then
      raise exception 'project_roadmap_locked';
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_projects_protect_roadmap_fields before insert or update on public.projects
  for each row execute function grinote_private.protect_roadmap_fields();

create function grinote_private.guard_phase_node()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p public.projects%rowtype;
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

    -- Compatibility for the old wizard between the additive migration and app cutover.
    if new.phase_id is null and new."isRoot" then
      select * into p from public.projects
      where id = new.project_id and user_id = (select auth.uid()) and status = 'active' for update;
      if not found then
        raise exception 'project_not_found';
      end if;
      if exists (select 1 from public.project_phases where project_id = p.id) then
        raise exception 'phase_not_active';
      end if;
      insert into public.project_phases (project_id, user_id, position, title, description, objective, origin, status, activated_at)
      values (p.id, p.user_id, 1, coalesce(nullif(btrim(left(new.task_name, 400)), ''), 'フェーズ 1'),
        left(coalesce(p.description, ''), 4000),
        coalesce(nullif(btrim(left(new.description, 4000)), ''), nullif(btrim(left(p.final_goal, 4000)), ''), 'フェーズ 1'),
        'initial', 'active', now())
      returning id into new.phase_id;
      update public.projects set roadmap_version = roadmap_version + 1 where id = p.id;
    end if;
  end if;

  perform grinote_private.require_working_phase(new.project_id, new.phase_id);
  return new;
end;
$$;
create trigger trg_guard_phase_node before insert or update or delete on public.nodes
  for each row execute function grinote_private.guard_phase_node();

create function grinote_private.guard_phase_record()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_phase uuid;
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.projects where id = old.project_id)
      and exists (select 1 from public.project_phases where id = old.phase_id) then
      perform grinote_private.require_working_phase(old.project_id, old.phase_id);
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if (new.id, new.project_id, new.user_id, new.phase_id, new.node_id)
      is distinct from (old.id, old.project_id, old.user_id, old.phase_id, old.node_id) then
      raise exception 'phase_scope_locked';
    end if;
    if new.reward_redeemed and not old.reward_redeemed and old.status = 'completed'
      and (to_jsonb(new) - 'reward_redeemed' - 'updated_at') = (to_jsonb(old) - 'reward_redeemed' - 'updated_at') then
      return new;
    end if;
  else
    if new.node_id is null then
      select id into target_phase from public.project_phases where project_id = new.project_id and status = 'active';
    else
      select n.phase_id into target_phase from public.nodes n where n.id = new.node_id and n.project_id = new.project_id;
    end if;
    if new.phase_id is not null and new.phase_id is distinct from target_phase then
      raise exception 'phase_scope_locked';
    end if;
    new.phase_id := target_phase;
  end if;
  perform grinote_private.require_working_phase(new.project_id, new.phase_id);
  return new;
end;
$$;
create trigger trg_guard_phase_record before insert or update or delete on public.records
  for each row execute function grinote_private.guard_phase_record();

create function grinote_private.guard_phase_journal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.records%rowtype;
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.projects where id = old.project_id)
      and exists (select 1 from public.project_phases where id = old.phase_id) then
      perform grinote_private.require_working_phase(old.project_id, old.phase_id);
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    select * into r from public.records where id = new.record_id;
    if not found or (new.project_id, new.user_id, new.node_id) is distinct from (r.project_id, r.user_id, r.node_id)
      or (new.phase_id is not null and new.phase_id is distinct from r.phase_id) then
      raise exception 'phase_scope_locked';
    end if;
    new.phase_id := r.phase_id;
  else
    if new.phase_id is distinct from old.phase_id then
      raise exception 'phase_scope_locked';
    end if;
    -- Narrow privacy exception, including journals from abandoned spontaneous tasks.
    if (to_jsonb(new) - 'evidence' - 'updated_at') = (to_jsonb(old) - 'evidence' - 'updated_at')
      and jsonb_typeof(new.evidence) = 'array' and jsonb_array_length(new.evidence) < jsonb_array_length(old.evidence)
      and not exists (
        select 1 from jsonb_array_elements(new.evidence) e
        where not exists (select 1 from jsonb_array_elements(old.evidence) o where o = e)
      ) then
      return new;
    end if;
  end if;
  perform grinote_private.require_working_phase(new.project_id, new.phase_id);
  return new;
end;
$$;
create trigger trg_guard_phase_journal before insert or update or delete on public.task_journals
  for each row execute function grinote_private.guard_phase_journal();

create function grinote_private.guard_related_phase()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_phase uuid;
  target_project uuid;
  target_node uuid;
begin
  if tg_op = 'DELETE' then
    target_project := old.project_id;
    target_node := old.node_id;
  else
    target_project := new.project_id;
    target_node := new.node_id;
    if tg_op = 'UPDATE' and (new.project_id, new.node_id) is distinct from (old.project_id, old.node_id) then
      raise exception 'phase_scope_locked';
    end if;
  end if;

  select n.phase_id into target_phase
  from public.nodes n where n.id = target_node and n.project_id = target_project;
  if tg_op = 'DELETE' then
    if not found or not exists (select 1 from public.projects where id = target_project)
      or not exists (select 1 from public.project_phases where id = target_phase)
      or (tg_table_name = 'material_nodes' and not exists (
        select 1 from public.materials where id = (to_jsonb(old)->>'material_id')::bigint
      )) then
      return old;
    end if;
  end if;

  -- A record FK may detach a schedule row while its project is being cascaded.
  if tg_op = 'UPDATE' and not exists (select 1 from public.projects where id = target_project) then
    return new;
  end if;
  perform grinote_private.require_working_phase(target_project, target_phase);
  if tg_op = 'DELETE' then return old; end if;

  if tg_table_name = 'material_nodes' and not exists (
    select 1 from public.materials m
    where m.id = (to_jsonb(new)->>'material_id')::bigint and m.project_id = target_project
  ) then
    raise exception 'phase_scope_locked';
  end if;
  if tg_table_name = 'schedule_items' and (to_jsonb(new)->>'record_id') is not null and not exists (
    select 1 from public.records r where r.id = (to_jsonb(new)->>'record_id')::bigint
      and r.phase_id = target_phase and r.node_id = target_node and r.project_id = target_project
  ) then
    raise exception 'phase_scope_locked';
  end if;
  return new;
end;
$$;
create trigger trg_guard_phase_material_link before insert or update or delete on public.material_nodes
  for each row execute function grinote_private.guard_related_phase();
create trigger trg_guard_phase_schedule before insert or update or delete on public.schedule_items
  for each row execute function grinote_private.guard_related_phase();

revoke all on all functions in schema grinote_private from public, anon, authenticated;
