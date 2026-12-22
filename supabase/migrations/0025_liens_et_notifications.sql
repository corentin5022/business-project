-- =====================================================================
-- 0025 : liens dans les Fichiers (documents trop lourds pour l'envoi)
--        + savoir qui a activé les notifications sur son téléphone
-- =====================================================================

-- ---------- liens ----------
alter table public.files add column if not exists url text;
alter table public.files alter column drive_file_id drop not null;

alter table public.files drop constraint if exists files_contenu_check;
alter table public.files add constraint files_contenu_check check (
  (url is null and drive_file_id is not null)
  or (url is not null and char_length(url) <= 2000 and url ~* '^https?://')
);

-- Un lien n'a pas de fichier dans Drive : rien à mettre à la corbeille.
create or replace function public.trg_files_queue_trash() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.drive_file_id is not null then
    insert into public.drive_trash_queue (drive_file_id) values (old.drive_file_id) on conflict do nothing;
  end if;
  return old;
end $$;
revoke execute on function public.trg_files_queue_trash() from public, anon, authenticated;

-- Les membres peuvent ajouter un LIEN (les vrais fichiers passent toujours par la fonction serveur).
drop policy if exists "fichiers: ajouter un lien" on public.files;
create policy "fichiers: ajouter un lien" on public.files for insert to authenticated
  with check (
    url is not null and drive_file_id is null and task_id is null and message_id is null
    and uploaded_by = auth.uid()
    and public.is_workspace_member(workspace_id)
    and (project_id is null or exists (select 1 from public.projects pr where pr.id = files.project_id and pr.workspace_id = files.workspace_id))
    and (folder_id is null or exists (select 1 from public.file_folders f where f.id = files.folder_id and f.workspace_id = files.workspace_id and f.project_id is not distinct from files.project_id))
  );
grant insert (workspace_id, project_id, folder_id, name, url, mime_type, uploaded_by) on public.files to authenticated;

-- ---------- notifications sur téléphone : qui les a activées ----------
-- Renvoie seulement des identifiants de personnes, jamais les abonnements eux-mêmes.
create or replace function public.push_members(ws uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.user_id from public.workspace_members m
  where m.workspace_id = ws
    and public.is_workspace_member(ws)
    and exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
$$;
revoke execute on function public.push_members(uuid) from public, anon;
grant execute on function public.push_members(uuid) to authenticated;
