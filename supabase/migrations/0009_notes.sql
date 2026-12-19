-- =====================================================================
-- 0009 : notes partagées (texte enrichi Tiptap, édition à plusieurs via Yjs)
--   ydoc         = état complet du document Yjs (base64), seule source de vérité
--   text_content = texte brut extrait à l'enregistrement (pour la recherche)
-- =====================================================================

create table if not exists public.notes (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  project_id    uuid references public.projects(id) on delete cascade,
  title         text not null default 'Sans titre' check (char_length(title) between 1 and 200),
  ydoc          text not null default '',
  text_content  text not null default '',
  created_by    uuid references public.profiles(id) on delete set null,
  updated_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  fts           tsvector generated always as (
                  to_tsvector('french', coalesce(title, '') || ' ' || coalesce(text_content, ''))
                ) stored
);
create index if not exists notes_workspace_idx on public.notes (workspace_id, updated_at desc);
create index if not exists notes_project_idx   on public.notes (project_id);
create index if not exists notes_fts_idx       on public.notes using gin (fts);

alter table public.notes enable row level security;

drop policy if exists "notes: lecture" on public.notes;
create policy "notes: lecture" on public.notes for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "notes: création" on public.notes;
create policy "notes: création" on public.notes for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and created_by = auth.uid()
              and (project_id is null or public.can_access_project(project_id)));

-- Tout le monde peut modifier une note (c'est le but : écrire à plusieurs).
drop policy if exists "notes: modification" on public.notes;
create policy "notes: modification" on public.notes for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));

-- Suppression : l'auteur ou un administrateur de l'espace.
drop policy if exists "notes: suppression" on public.notes;
create policy "notes: suppression" on public.notes for delete to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id));

grant select, insert (workspace_id, project_id, title, created_by, ydoc, text_content) on public.notes to authenticated;
grant update (title, ydoc, text_content) on public.notes to authenticated;
grant delete on public.notes to authenticated;

-- updated_at automatique
create or replace function public.trg_notes_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists notes_touch on public.notes;
create trigger notes_touch before update on public.notes for each row execute function public.trg_notes_touch();

-- Temps réel (liste des notes)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notes') then
    alter publication supabase_realtime add table public.notes;
  end if;
end $$;
