-- =====================================================================
-- 0002 : projets, tâches, sous-tâches, dépendances, commentaires,
--        historique des deadlines (automatique), temps réel
-- =====================================================================

create table if not exists public.projects (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  name          text not null,
  color         text not null default '#6366f1',
  description   text not null default '',
  start_date    date,
  end_date      date,
  drive_folder_id text,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  primary key (project_id, user_id)
);

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  title       text not null,
  description text not null default '',
  start_date  date,
  due_at      timestamptz,
  priority    text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  status      text not null default 'todo' check (status in ('todo','in_progress','in_review','done')),
  position    double precision not null default 0,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists tasks_project_idx on public.tasks(project_id);
create index if not exists tasks_due_idx on public.tasks(due_at);

create table if not exists public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (task_id, user_id)
);

create table if not exists public.task_dependencies (
  task_id            uuid not null references public.tasks(id) on delete cascade,
  depends_on_task_id uuid not null references public.tasks(id) on delete cascade,
  primary key (task_id, depends_on_task_id)
);

create table if not exists public.subtasks (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  title      text not null,
  done       boolean not null default false,
  position   double precision not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.task_comments (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  author_id  uuid not null references auth.users(id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.task_deadline_history (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  changed_by uuid references auth.users(id) on delete set null,
  old_due_at timestamptz,
  new_due_at timestamptz,
  old_start  date,
  new_start  date,
  source     text not null default 'form',
  changed_at timestamptz not null default now()
);
create index if not exists deadline_history_task_idx on public.task_deadline_history(task_id, changed_at desc);

alter table public.projects              enable row level security;
alter table public.project_members       enable row level security;
alter table public.tasks                 enable row level security;
alter table public.task_assignees        enable row level security;
alter table public.task_dependencies     enable row level security;
alter table public.subtasks              enable row level security;
alter table public.task_comments         enable row level security;
alter table public.task_deadline_history enable row level security;

-- ---------- FONCTIONS D'AIDE ----------
create or replace function public.can_access_project(pid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.projects p
                 join public.workspace_members m on m.workspace_id = p.workspace_id
                 where p.id = pid and m.user_id = auth.uid());
$$;

create or replace function public.can_access_task(tid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.tasks t
                 join public.projects p on p.id = t.project_id
                 join public.workspace_members m on m.workspace_id = p.workspace_id
                 where t.id = tid and m.user_id = auth.uid());
$$;

create or replace function public.is_project_workspace_admin(pid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.projects p
                 join public.workspace_members m on m.workspace_id = p.workspace_id
                 where p.id = pid and m.user_id = auth.uid() and m.role = 'admin');
$$;

-- ---------- TRIGGERS ----------
-- 1) date de mise à jour + HISTORIQUE AUTOMATIQUE des changements de deadline
create or replace function public.tasks_before_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if new.due_at is distinct from old.due_at or new.start_date is distinct from old.start_date then
    insert into public.task_deadline_history
      (task_id, changed_by, old_due_at, new_due_at, old_start, new_start, source)
    values
      (old.id, auth.uid(), old.due_at, new.due_at, old.start_date, new.start_date,
       coalesce(nullif(current_setting('app.change_source', true), ''), 'form'));
  end if;
  return new;
end $$;
drop trigger if exists tasks_before_update on public.tasks;
create trigger tasks_before_update before update on public.tasks
  for each row execute function public.tasks_before_update();

-- 2) le créateur d'un projet en devient membre
create or replace function public.projects_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into public.project_members (project_id, user_id) values (new.id, new.created_by)
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists projects_after_insert on public.projects;
create trigger projects_after_insert after insert on public.projects
  for each row execute function public.projects_after_insert();

-- 3) un responsable de tâche devient membre du projet
create or replace function public.assignee_joins_project()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.project_members (project_id, user_id)
  select t.project_id, new.user_id from public.tasks t where t.id = new.task_id
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists assignee_joins_project on public.task_assignees;
create trigger assignee_joins_project after insert on public.task_assignees
  for each row execute function public.assignee_joins_project();

-- 4) dépendances : même projet, pas de boucle
create or replace function public.check_dependency()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.task_id = new.depends_on_task_id then
    raise exception 'Une tâche ne peut pas dépendre d''elle-même';
  end if;
  if (select project_id from public.tasks where id = new.task_id)
     is distinct from (select project_id from public.tasks where id = new.depends_on_task_id) then
    raise exception 'Les deux tâches doivent être dans le même projet';
  end if;
  if exists (
    with recursive chain as (
      select depends_on_task_id as id from public.task_dependencies where task_id = new.depends_on_task_id
      union
      select d.depends_on_task_id from public.task_dependencies d join chain c on d.task_id = c.id
    ) select 1 from chain where id = new.task_id) then
    raise exception 'Cette dépendance créerait une boucle';
  end if;
  return new;
end $$;
drop trigger if exists check_dependency on public.task_dependencies;
create trigger check_dependency before insert on public.task_dependencies
  for each row execute function public.check_dependency();

-- ---------- RÈGLES RLS ----------
-- Projets : tous les membres de l'espace voient/créent/modifient ; seul un admin supprime
drop policy if exists "projets: lecture" on public.projects;
create policy "projets: lecture" on public.projects for select to authenticated
  using (public.is_workspace_member(workspace_id));
drop policy if exists "projets: création" on public.projects;
create policy "projets: création" on public.projects for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and created_by = auth.uid());
drop policy if exists "projets: modification" on public.projects;
create policy "projets: modification" on public.projects for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
drop policy if exists "projets: suppression admin" on public.projects;
create policy "projets: suppression admin" on public.projects for delete to authenticated
  using (public.is_workspace_admin(workspace_id));

-- Membres du projet
drop policy if exists "membres projet: lecture" on public.project_members;
create policy "membres projet: lecture" on public.project_members for select to authenticated
  using (public.can_access_project(project_id));
drop policy if exists "membres projet: ajout" on public.project_members;
create policy "membres projet: ajout" on public.project_members for insert to authenticated
  with check (public.can_access_project(project_id) and public.shares_workspace_with(user_id));
drop policy if exists "membres projet: retrait" on public.project_members;
create policy "membres projet: retrait" on public.project_members for delete to authenticated
  using (public.can_access_project(project_id));

-- Tâches et tout ce qui en dépend : accessible à tout membre de l'espace du projet
drop policy if exists "tâches: tout" on public.tasks;
create policy "tâches: tout" on public.tasks for all to authenticated
  using (public.can_access_project(project_id)) with check (public.can_access_project(project_id));

drop policy if exists "responsables: tout" on public.task_assignees;
create policy "responsables: tout" on public.task_assignees for all to authenticated
  using (public.can_access_task(task_id))
  with check (public.can_access_task(task_id) and public.shares_workspace_with(user_id));

drop policy if exists "dépendances: tout" on public.task_dependencies;
create policy "dépendances: tout" on public.task_dependencies for all to authenticated
  using (public.can_access_task(task_id)) with check (public.can_access_task(task_id));

drop policy if exists "sous-tâches: tout" on public.subtasks;
create policy "sous-tâches: tout" on public.subtasks for all to authenticated
  using (public.can_access_task(task_id)) with check (public.can_access_task(task_id));

drop policy if exists "commentaires: lecture" on public.task_comments;
create policy "commentaires: lecture" on public.task_comments for select to authenticated
  using (public.can_access_task(task_id));
drop policy if exists "commentaires: écriture" on public.task_comments;
create policy "commentaires: écriture" on public.task_comments for insert to authenticated
  with check (public.can_access_task(task_id) and author_id = auth.uid());
drop policy if exists "commentaires: supprimer les siens" on public.task_comments;
create policy "commentaires: supprimer les siens" on public.task_comments for delete to authenticated
  using (author_id = auth.uid());

drop policy if exists "historique: lecture" on public.task_deadline_history;
create policy "historique: lecture" on public.task_deadline_history for select to authenticated
  using (public.can_access_task(task_id));

-- ---------- DROITS D'ACCÈS ----------
grant select, insert, update, delete on public.projects, public.tasks, public.task_assignees,
  public.task_dependencies, public.subtasks, public.project_members to authenticated;
grant select, insert, delete on public.task_comments to authenticated;
grant select on public.task_deadline_history to authenticated;

revoke execute on function public.can_access_project(uuid)            from public, anon;
revoke execute on function public.can_access_task(uuid)               from public, anon;
revoke execute on function public.is_project_workspace_admin(uuid)    from public, anon;
grant  execute on function public.can_access_project(uuid)            to authenticated;
grant  execute on function public.can_access_task(uuid)               to authenticated;
grant  execute on function public.is_project_workspace_admin(uuid)    to authenticated;
revoke execute on function public.tasks_before_update()  from public, anon, authenticated;
revoke execute on function public.projects_after_insert() from public, anon, authenticated;
revoke execute on function public.assignee_joins_project() from public, anon, authenticated;
revoke execute on function public.check_dependency()     from public, anon, authenticated;

-- ---------- TEMPS RÉEL : les changements arrivent en direct chez tout le monde ----------
do $$
declare t text;
begin
  foreach t in array array['projects','tasks','task_assignees','task_dependencies','subtasks','task_comments','task_deadline_history','project_members']
  loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
