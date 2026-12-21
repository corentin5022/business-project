-- =====================================================================
-- 0024 : Dossier Business Plan
--   bp_data      : auto-évaluation, checklist, carte d'identité, chiffres clés (clé/valeur partagée)
--   bp_questions : banque de questions du jury et réponses préparées
-- =====================================================================

create table if not exists public.bp_data (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind         text not null check (kind in ('ecrit', 'oral', 'check', 'carte', 'chiffre')),
  key          text not null check (char_length(key) between 1 and 60),
  value        text not null default '' check (char_length(value) <= 4000),
  updated_by   uuid references public.profiles(id) on delete set null,
  updated_at   timestamptz not null default now(),
  primary key (workspace_id, kind, key)
);
alter table public.bp_data enable row level security;
drop policy if exists "bp_data: lecture" on public.bp_data;
create policy "bp_data: lecture" on public.bp_data for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "bp_data: ajout" on public.bp_data;
create policy "bp_data: ajout" on public.bp_data for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and updated_by = auth.uid());
drop policy if exists "bp_data: modification" on public.bp_data;
create policy "bp_data: modification" on public.bp_data for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id) and updated_by = auth.uid());
drop policy if exists "bp_data: suppression" on public.bp_data;
create policy "bp_data: suppression" on public.bp_data for delete to authenticated using (public.is_workspace_member(workspace_id));
grant select, insert, update, delete on public.bp_data to authenticated;
grant all on public.bp_data to service_role;

create or replace function public.bp_data_touch()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists bp_data_touch on public.bp_data;
create trigger bp_data_touch before update on public.bp_data for each row execute function public.bp_data_touch();

create table if not exists public.bp_questions (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  theme        text not null default 'autre' check (theme in ('concept', 'offre', 'marche', 'operations', 'juridique', 'finances', 'autre')),
  question     text not null check (char_length(btrim(question)) between 1 and 500),
  answer       text not null default '' check (char_length(answer) <= 2000),
  answered_by  uuid references public.profiles(id) on delete set null,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists bp_questions_ws_idx on public.bp_questions (workspace_id, created_at);
alter table public.bp_questions enable row level security;
drop policy if exists "questions jury: lecture" on public.bp_questions;
create policy "questions jury: lecture" on public.bp_questions for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "questions jury: ajout" on public.bp_questions;
create policy "questions jury: ajout" on public.bp_questions for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and created_by = auth.uid());
drop policy if exists "questions jury: modification" on public.bp_questions;
create policy "questions jury: modification" on public.bp_questions for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
drop policy if exists "questions jury: suppression" on public.bp_questions;
create policy "questions jury: suppression" on public.bp_questions for delete to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id));
grant select, insert, delete on public.bp_questions to authenticated;
grant update (theme, question, answer, answered_by) on public.bp_questions to authenticated;
grant all on public.bp_questions to service_role;

do $$
declare t text;
begin
  foreach t in array array['bp_data', 'bp_questions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
