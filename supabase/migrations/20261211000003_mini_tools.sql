-- MVP 8.9: ミニツール (counter / calculator / mini timer used while a task is on air)
-- One row per record: the counter value, calculator use and mini-timer runs. It is context for the
-- report analysis and the journey, never a reward input.
--
-- Why a separate table: `records` has the set_records_updated_at trigger and the work timer's
-- optimistic check uses records.updated_at, so counter clicks written there would make timer
-- actions fail with 「別のタブで…」.
--
-- RLS: the owner can select their rows. Insert / update are allowed for the owner and checked by the
-- guard trigger (same user + project as the record, record active or paused, ids never change), so
-- the data is frozen from `reviewing` on. No delete policy: it cascades with the record (reset, node
-- delete and project delete are covered).
--
-- Known limitation (same as ai_score): the owner writes their own values directly through RLS.

create table if not exists public.record_mini_tools (
  record_id   bigint primary key references public.records(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  counter     integer not null default 0 check (counter between 0 and 999999),
  calculator  jsonb not null default '{"opens":0,"calculations":0}'::jsonb
              check (jsonb_typeof(calculator) = 'object'),
  -- [{ mode: 'up' | 'down', set_ms, elapsed_ms, finished }], capped at 20 by the app
  timer_runs  jsonb not null default '[]'::jsonb
              check (jsonb_typeof(timer_runs) = 'array' and jsonb_array_length(timer_runs) <= 20),
  updated_at  timestamptz not null default now()
);

create index if not exists record_mini_tools_project_id_idx on public.record_mini_tools (project_id);
create index if not exists record_mini_tools_user_id_idx on public.record_mini_tools (user_id);

alter table public.record_mini_tools enable row level security;

drop policy if exists "Users read their mini tools" on public.record_mini_tools;
create policy "Users read their mini tools" on public.record_mini_tools
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users create their mini tools" on public.record_mini_tools;
create policy "Users create their mini tools" on public.record_mini_tools
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update their mini tools" on public.record_mini_tools;
create policy "Users update their mini tools" on public.record_mini_tools
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.record_mini_tools_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.record_id is distinct from old.record_id
       or new.project_id is distinct from old.project_id
       or new.user_id is distinct from old.user_id then
      raise exception 'mini_tools_locked_field';
    end if;
  end if;

  -- the record must be the owner's, in the same project, and still open for work
  if not exists (
    select 1 from public.records r
    where r.id = new.record_id
      and r.user_id = new.user_id
      and r.project_id = new.project_id
      and r.status in ('active', 'paused')
  ) then
    raise exception 'mini_tools_record_not_open';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists record_mini_tools_guard on public.record_mini_tools;
create trigger record_mini_tools_guard
  before insert or update on public.record_mini_tools
  for each row execute function public.record_mini_tools_guard();
