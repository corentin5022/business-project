-- 1) Emploi du temps PERSONNEL : un lien par personne (plus un lien pour tout le groupe).
alter table public.schedule_feeds add column if not exists user_id uuid references auth.users(id) on delete cascade;
delete from public.schedule_feeds where user_id is null;          -- ancien lien de groupe (aucun n'était encore enregistré)
alter table public.schedule_feeds alter column user_id set not null;
alter table public.schedule_feeds drop constraint if exists schedule_feeds_pkey;
alter table public.schedule_feeds add primary key (workspace_id, user_id);

-- 2) Événements importants du calendrier (visibles par tout le groupe).
create table if not exists public.calendar_events (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id   uuid references public.projects(id) on delete set null,
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  note         text not null default '' check (char_length(note) <= 2000),
  starts_at    timestamptz not null,
  ends_at      timestamptz,
  all_day      boolean not null default false,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index if not exists calendar_events_ws_idx on public.calendar_events (workspace_id, starts_at);
alter table public.calendar_events enable row level security;

drop policy if exists "evenements: lecture" on public.calendar_events;
create policy "evenements: lecture" on public.calendar_events for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "evenements: création" on public.calendar_events;
create policy "evenements: création" on public.calendar_events for insert to authenticated
  with check (
    public.is_workspace_member(workspace_id) and created_by = auth.uid()
    and (project_id is null or exists (select 1 from public.projects pr where pr.id = calendar_events.project_id and pr.workspace_id = calendar_events.workspace_id))
  );

drop policy if exists "evenements: modification" on public.calendar_events;
create policy "evenements: modification" on public.calendar_events for update to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id))
  with check (
    public.is_workspace_member(workspace_id)
    and (project_id is null or exists (select 1 from public.projects pr where pr.id = calendar_events.project_id and pr.workspace_id = calendar_events.workspace_id))
  );

drop policy if exists "evenements: suppression" on public.calendar_events;
create policy "evenements: suppression" on public.calendar_events for delete to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id));

grant select, insert, delete on public.calendar_events to authenticated;
grant update (title, note, starts_at, ends_at, all_day, project_id) on public.calendar_events to authenticated;
grant all on public.calendar_events to service_role;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'calendar_events') then
    alter publication supabase_realtime add table public.calendar_events;
  end if;
end $$;
