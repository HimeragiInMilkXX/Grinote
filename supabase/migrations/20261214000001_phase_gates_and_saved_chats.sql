-- Phase gates (addition needs a completed phase, restore op), AI usage caps, saved assistant chats.

-- 1. restore op: a skipped phase returns to its original spot when nothing after it is active/completed,
--    otherwise to the end of the upcoming phases.
create or replace function grinote_private.apply_upcoming_ops(p_project_id uuid, p_ops jsonb, p_origin text)
returns void language plpgsql set search_path = '' as $$
declare
  op jsonb;
  ph public.project_phases%rowtype;
  neighbor public.project_phases%rowtype;
  pos integer;
  direction integer;
begin
  set constraints public.project_phases_project_id_position_key deferred;
  for op in select value from jsonb_array_elements(p_ops) loop
    if op->>'kind' = 'add' then
      select coalesce(max(position), 0) + 1 into pos from public.project_phases where project_id = p_project_id;
      perform grinote_private.insert_upcoming_phase(p_project_id, pos, op->'draft', p_origin);
    elsif op->>'kind' = 'restore' then
      select * into ph from public.project_phases
        where id = (op->>'phaseId')::uuid and project_id = p_project_id and status = 'skipped';
      if not found then raise exception 'skipped_phase_not_found'; end if;
      if exists (select 1 from public.project_phases
          where project_id = p_project_id and position > ph.position and status in ('active', 'completed')) then
        select max(position) + 1 into pos from public.project_phases where project_id = p_project_id;
        update public.project_phases set status = 'upcoming', closed_at = null, position = pos, updated_at = now() where id = ph.id;
      else
        update public.project_phases set status = 'upcoming', closed_at = null, updated_at = now() where id = ph.id;
      end if;
    else
      select * into ph from public.project_phases
        where id = (op->>'phaseId')::uuid and project_id = p_project_id and status = 'upcoming';
      if not found then raise exception 'upcoming_phase_not_found'; end if;
      case op->>'kind'
        when 'edit' then
          update public.project_phases set
            title = btrim(coalesce(op #>> '{draft,title}', ph.title)),
            description = btrim(coalesce(op #>> '{draft,description}', ph.description)),
            objective = btrim(coalesce(op #>> '{draft,objective}', ph.objective)),
            completion_criteria = btrim(coalesce(op #>> '{draft,completion_criteria}', ph.completion_criteria)),
            updated_at = now()
          where id = ph.id;
        when 'delete' then
          delete from public.project_phases where id = ph.id;
        when 'skip' then
          update public.project_phases set status = 'skipped', closed_at = now(), updated_at = now() where id = ph.id;
        when 'move' then
          direction := (op->>'direction')::integer;
          if direction is null or direction not in (-1, 1) then raise exception 'invalid_phase_operation'; end if;
          select * into neighbor from public.project_phases
            where project_id = p_project_id and status = 'upcoming'
              and (position::bigint - ph.position) * direction > 0
            order by position::bigint * direction limit 1;
          if not found then raise exception 'invalid_phase_operation'; end if;
          update public.project_phases
            set position = case when id = ph.id then neighbor.position else ph.position end, updated_at = now()
            where id in (ph.id, neighbor.id);
        else
          raise exception 'invalid_phase_operation';
      end case;
    end if;
  end loop;
  set constraints public.project_phases_project_id_position_key immediate;
end;
$$;

-- 2. roadmap_apply: "2/3 completed" becomes "at least one completed"; manual add needs one too; restore is manual only.
create or replace function public.roadmap_apply(
  p_project_id uuid, p_expected_roadmap_version integer, p_request_id uuid,
  p_ops jsonb, p_context text, p_boundary_phase_id uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  replay jsonb;
  added integer;
  removed integer;
  restored integer;
  completed integer;
  boundary uuid;
  invitations jsonb;
begin
  replay := grinote_private.open_roadmap_write(p_project_id, p_expected_roadmap_version, p_request_id, 'roadmap_apply');
  if replay is not null then return replay; end if;
  perform grinote_private.require_active_project(p_project_id);
  if not exists (select 1 from public.project_phases where project_id = p_project_id) then
    raise exception 'roadmap_required';
  end if;
  if jsonb_typeof(p_ops) is distinct from 'array' or jsonb_array_length(p_ops) not between 1 and 100
    or p_context is null or p_context not in ('manual', 'ai_modify', 'ai_expansion') then
    raise exception 'invalid_phase_operation';
  end if;
  select count(*) filter (where value->>'kind' = 'add'),
         count(*) filter (where value->>'kind' in ('delete', 'skip')),
         count(*) filter (where value->>'kind' = 'restore')
  into added, removed, restored from jsonb_array_elements(p_ops);
  if restored > 0 and p_context <> 'manual' then raise exception 'invalid_phase_operation'; end if;
  if added > 3 or (p_context = 'ai_modify' and added > removed) or (p_context = 'ai_expansion' and added = 0) then
    raise exception 'invalid_phase_count';
  end if;
  select count(*) filter (where status = 'completed') into completed
    from public.project_phases where project_id = p_project_id;
  if p_context = 'manual' and added > 0 and completed = 0 then
    raise exception 'phase_expansion_not_eligible';
  end if;
  if p_context = 'ai_expansion' then
    select id into boundary from public.project_phases
      where project_id = p_project_id and status in ('active', 'upcoming') order by position desc limit 1;
    select expansion_prompts into invitations from public.projects where id = p_project_id;
    if completed = 0
      and not (
        boundary is not null and p_boundary_phase_id is not distinct from boundary
        and coalesce(invitations->>'boundary_phase_id', '') = boundary::text
        and exists (
          select 1 from public.project_phases ph where ph.project_id = p_project_id and ph.status = 'active'
            and invitations #>> '{grant,phase_id}' = ph.id::text
        )
      ) then
      raise exception 'phase_expansion_not_eligible';
    end if;
  end if;
  perform grinote_private.apply_upcoming_ops(p_project_id, p_ops, case when p_context = 'manual' then 'manual' else 'ai' end);
  return grinote_private.finish_roadmap_write(p_project_id, null, p_request_id, 'roadmap_apply', jsonb_build_object('ops', p_ops));
end;
$$;

-- 3. Daily AI usage caps (score runs / judge runs), per project and Tokyo day.
create table public.phase_ai_usage (
  project_id uuid not null references public.projects (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('score', 'judge')),
  count integer not null default 0 check (count >= 0),
  primary key (project_id, day, kind)
);
alter table public.phase_ai_usage enable row level security;
create policy phase_ai_usage_owner_select on public.phase_ai_usage for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));
revoke all on public.phase_ai_usage from public, anon, authenticated;
grant select on public.phase_ai_usage to authenticated;

create function public.phase_ai_usage_consume(p_project_id uuid, p_kind text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  cap integer;
  today date := (now() at time zone 'Asia/Tokyo')::date;
  used integer;
begin
  if p_kind not in ('score', 'judge') then raise exception 'invalid_phase_operation'; end if;
  if not exists (select 1 from public.projects where id = p_project_id and user_id = (select auth.uid())) then
    raise exception 'project_not_found';
  end if;
  cap := case p_kind when 'score' then 10 else 3 end;
  insert into public.phase_ai_usage (project_id, day, kind, count) values (p_project_id, today, p_kind, 0)
    on conflict do nothing;
  select count into used from public.phase_ai_usage
    where project_id = p_project_id and day = today and kind = p_kind for update;
  if used >= cap then raise exception 'phase_ai_limit_reached'; end if;
  update public.phase_ai_usage set count = count + 1 where project_id = p_project_id and day = today and kind = p_kind;
  return cap - used - 1;
end;
$$;
revoke all on function public.phase_ai_usage_consume(uuid, text) from public, anon;
grant execute on function public.phase_ai_usage_consume(uuid, text) to authenticated;

-- 4. Saved assistant chats (max 3 per account).
create table public.saved_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  project_name text not null default '' check (char_length(project_name) <= 200),
  title text not null check (char_length(btrim(title)) between 1 and 40),
  messages jsonb not null check (jsonb_typeof(messages) = 'array' and octet_length(messages::text) <= 2097152),
  created_at timestamptz not null default now()
);
create index saved_chats_user on public.saved_chats (user_id, created_at);
alter table public.saved_chats enable row level security;
create policy saved_chats_select on public.saved_chats for select to authenticated using (user_id = (select auth.uid()));
create policy saved_chats_insert on public.saved_chats for insert to authenticated with check (user_id = (select auth.uid()));
create policy saved_chats_delete on public.saved_chats for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.saved_chats from public, anon;
grant select, insert, delete on public.saved_chats to authenticated;

create function grinote_private.saved_chats_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.saved_chats where user_id = new.user_id) >= 3 then
    raise exception 'saved_chats_limit_reached';
  end if;
  return new;
end;
$$;
create trigger trg_saved_chats_limit before insert on public.saved_chats
  for each row execute function grinote_private.saved_chats_limit();
