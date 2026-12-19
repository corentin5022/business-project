-- =====================================================================
-- 0010 : liens Canva (galerie par projet, lien optionnel vers une tâche)
-- =====================================================================
create table if not exists public.canva_links (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id   uuid not null references public.projects(id) on delete cascade,
  task_id      uuid references public.tasks(id) on delete set null,
  title        text not null check (char_length(title) between 1 and 200),
  url          text not null check (url ~* '^https://(www\.)?canva\.com/design/[A-Za-z0-9_-]+'),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  fts          tsvector generated always as (to_tsvector('french', coalesce(title, ''))) stored
);
create index if not exists canva_links_project_idx on public.canva_links (project_id, created_at desc);
create index if not exists canva_links_task_idx    on public.canva_links (task_id);
create index if not exists canva_links_fts_idx     on public.canva_links using gin (fts);

alter table public.canva_links enable row level security;

drop policy if exists "canva: lecture" on public.canva_links;
create policy "canva: lecture" on public.canva_links for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "canva: création" on public.canva_links;
create policy "canva: création" on public.canva_links for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and created_by = auth.uid()
              and public.can_access_project(project_id)
              and (task_id is null or public.can_access_task(task_id)));

drop policy if exists "canva: modification" on public.canva_links;
create policy "canva: modification" on public.canva_links for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id) and (task_id is null or public.can_access_task(task_id)));

drop policy if exists "canva: suppression" on public.canva_links;
create policy "canva: suppression" on public.canva_links for delete to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id));

grant select on public.canva_links to authenticated;
grant insert (workspace_id, project_id, task_id, title, url, created_by) on public.canva_links to authenticated;
grant update (title, task_id) on public.canva_links to authenticated;
grant delete on public.canva_links to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'canva_links') then
    alter publication supabase_realtime add table public.canva_links;
  end if;
end $$;
