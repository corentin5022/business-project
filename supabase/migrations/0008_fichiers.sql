-- =====================================================================
-- 0008 : fichiers (stockés dans le Google Drive du groupe)
--   - table files : une ligne par fichier (le contenu est dans Drive)
--   - les écritures passent TOUTES par l'Edge Function « drive » (service role)
--   - notification « file_uploaded » aux membres de l'espace
-- =====================================================================

create table if not exists public.files (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  project_id    uuid references public.projects(id) on delete cascade,
  task_id       uuid references public.tasks(id) on delete cascade,
  message_id    uuid references public.messages(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 255),
  mime_type     text,
  size_bytes    bigint not null default 0,
  drive_file_id text not null,
  uploaded_by   uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists files_workspace_idx on public.files (workspace_id, created_at desc);
create index if not exists files_project_idx   on public.files (project_id);
create index if not exists files_task_idx      on public.files (task_id);
create index if not exists files_message_idx   on public.files (message_id);

-- Dossiers Drive déjà créés (clé : 'root', 'general', 'project:<uuid>')
create table if not exists public.drive_folders (
  key        text primary key,
  drive_id   text not null,
  created_at timestamptz not null default now()
);

-- Fichiers Drive à mettre à la corbeille (quand une ligne files disparaît en cascade)
create table if not exists public.drive_trash_queue (
  drive_file_id text primary key,
  queued_at     timestamptz not null default now()
);

alter table public.files            enable row level security;
alter table public.drive_folders    enable row level security;
alter table public.drive_trash_queue enable row level security;

drop policy if exists "fichiers: lecture" on public.files;
create policy "fichiers: lecture" on public.files for select to authenticated
  using (public.is_workspace_member(workspace_id));

-- Lecture seule pour l'appli ; tout le reste passe par la fonction serveur.
grant select on public.files to authenticated;
grant all on public.files, public.drive_folders, public.drive_trash_queue to service_role;

-- Quand une ligne files est supprimée (par la fonction OU par cascade), on note le fichier Drive à jeter.
create or replace function public.trg_files_queue_trash() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.drive_trash_queue (drive_file_id) values (old.drive_file_id) on conflict do nothing;
  return old;
end $$;
drop trigger if exists files_queue_trash on public.files;
create trigger files_queue_trash after delete on public.files
  for each row execute function public.trg_files_queue_trash();

-- Notification « Nouveau fichier déposé » (pas pour les pièces jointes de chat : le message notifie déjà)
create or replace function public.trg_notify_file() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who text; ctx text; link text; r record;
begin
  if new.message_id is not null then return new; end if;
  select coalesce(first_name, 'Quelqu''un') into who from public.profiles where id = new.uploaded_by;
  if new.project_id is not null then
    select name into ctx from public.projects where id = new.project_id;
    link := '/projets/' || new.project_id || case when new.task_id is not null then '?tache=' || new.task_id else '?onglet=fichiers' end;
  else
    ctx := 'Général';
    link := '/fichiers';
  end if;
  for r in select user_id from public.workspace_members where workspace_id = new.workspace_id loop
    perform public.notify(r.user_id, 'file_uploaded', coalesce(who, 'Quelqu''un') || ' a déposé un fichier',
      new.name || ' · ' || coalesce(ctx, ''), link, 'file', new.id, new.uploaded_by);
  end loop;
  return new;
end $$;
drop trigger if exists files_notify on public.files;
create trigger files_notify after insert on public.files
  for each row execute function public.trg_notify_file();

revoke execute on function public.trg_files_queue_trash() from public, anon, authenticated;
revoke execute on function public.trg_notify_file() from public, anon, authenticated;

-- Temps réel
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'files') then
    alter publication supabase_realtime add table public.files;
  end if;
end $$;
