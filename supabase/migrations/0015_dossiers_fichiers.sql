-- Dossiers dans la page Fichiers (comme l'explorateur Windows) + remplacement de fichier (compression).
create table if not exists public.file_folders (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id   uuid references public.projects(id) on delete cascade,      -- null = « Général »
  parent_id    uuid references public.file_folders(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists file_folders_ws_idx     on public.file_folders (workspace_id);
create index if not exists file_folders_parent_idx on public.file_folders (parent_id);

alter table public.files add column if not exists folder_id uuid references public.file_folders(id) on delete set null;
create index if not exists files_folder_idx on public.files (folder_id);

alter table public.file_folders enable row level security;

drop policy if exists "dossiers: lecture" on public.file_folders;
create policy "dossiers: lecture" on public.file_folders for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "dossiers: création" on public.file_folders;
create policy "dossiers: création" on public.file_folders for insert to authenticated
  with check (
    public.is_workspace_member(workspace_id)
    and created_by = auth.uid()
    and (project_id is null or exists (select 1 from public.projects pr where pr.id = file_folders.project_id and pr.workspace_id = file_folders.workspace_id))
    and (parent_id is null or exists (select 1 from public.file_folders p where p.id = file_folders.parent_id and p.workspace_id = file_folders.workspace_id and p.project_id is not distinct from file_folders.project_id))
  );

drop policy if exists "dossiers: renommer" on public.file_folders;
create policy "dossiers: renommer" on public.file_folders for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));

drop policy if exists "dossiers: suppression" on public.file_folders;
create policy "dossiers: suppression" on public.file_folders for delete to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id));

grant select, insert, delete on public.file_folders to authenticated;
grant update (name) on public.file_folders to authenticated;   -- on ne déplace pas un dossier : pas de boucle possible
grant all on public.file_folders to service_role;

-- Ranger / renommer un fichier : tout membre de l'espace ; le dossier doit être du même espace et du même projet.
drop policy if exists "fichiers: ranger" on public.files;
create policy "fichiers: ranger" on public.files for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (
    public.is_workspace_member(workspace_id)
    and (folder_id is null or exists (select 1 from public.file_folders f where f.id = files.folder_id and f.workspace_id = files.workspace_id and f.project_id is not distinct from files.project_id))
  );
grant update (folder_id, name) on public.files to authenticated;

-- Les collègues voient les dossiers apparaître en direct.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'file_folders') then
    alter publication supabase_realtime add table public.file_folders;
  end if;
end $$;
