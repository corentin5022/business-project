-- =====================================================================
-- 0023 : absences, boîte à idées, tâches bloquées, tâches répétées,
--        rappels personnels, messages épinglés, corbeille, jalons
-- =====================================================================

-- ---------- 1) Absences / examens ----------
create table if not exists public.absences (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  starts_on    date not null,
  ends_on      date not null,
  reason       text not null default 'absence' check (reason in ('absence', 'examens', 'stage', 'vacances')),
  note         text not null default '' check (char_length(note) <= 200),
  created_at   timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index if not exists absences_ws_idx on public.absences (workspace_id, starts_on);
alter table public.absences enable row level security;
drop policy if exists "absences: lecture" on public.absences;
create policy "absences: lecture" on public.absences for select to authenticated
  using (public.is_workspace_member(workspace_id));
drop policy if exists "absences: création" on public.absences;
create policy "absences: création" on public.absences for insert to authenticated
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));
drop policy if exists "absences: suppression" on public.absences;
create policy "absences: suppression" on public.absences for delete to authenticated
  using (user_id = auth.uid() or public.is_workspace_admin(workspace_id));
grant select, insert, delete on public.absences to authenticated;
grant all on public.absences to service_role;

-- ---------- 2) Boîte à idées ----------
create table if not exists public.ideas (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  body         text not null default '' check (char_length(body) <= 2000),
  status       text not null default 'open' check (status in ('open', 'retained', 'rejected')),
  task_id      uuid references public.tasks(id) on delete set null,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists ideas_ws_idx on public.ideas (workspace_id, created_at desc);
create table if not exists public.idea_votes (
  idea_id uuid not null references public.ideas(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (idea_id, user_id)
);
alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;

drop policy if exists "idees: lecture" on public.ideas;
create policy "idees: lecture" on public.ideas for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "idees: création" on public.ideas;
create policy "idees: création" on public.ideas for insert to authenticated
  with check (created_by = auth.uid() and status = 'open' and task_id is null and public.is_workspace_member(workspace_id));
drop policy if exists "idees: modification" on public.ideas;
create policy "idees: modification" on public.ideas for update to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_member(workspace_id));
drop policy if exists "idees: suppression" on public.ideas;
create policy "idees: suppression" on public.ideas for delete to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id));
grant select, insert, delete on public.ideas to authenticated;
grant update (title, body) on public.ideas to authenticated;
grant all on public.ideas to service_role;

drop policy if exists "votes idees: lecture" on public.idea_votes;
create policy "votes idees: lecture" on public.idea_votes for select to authenticated
  using (public.is_workspace_member((select i.workspace_id from public.ideas i where i.id = idea_id)));
drop policy if exists "votes idees: ajout" on public.idea_votes;
create policy "votes idees: ajout" on public.idea_votes for insert to authenticated
  with check (user_id = auth.uid() and public.is_workspace_member((select i.workspace_id from public.ideas i where i.id = idea_id)));
drop policy if exists "votes idees: retrait" on public.idea_votes;
create policy "votes idees: retrait" on public.idea_votes for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.idea_votes to authenticated;
grant all on public.idea_votes to service_role;

-- Une idée retenue devient une tâche du projet choisi.
create or replace function public.idea_to_task(p_idea uuid, p_project uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare i public.ideas%rowtype; pr public.projects%rowtype; tid uuid;
begin
  select * into i from public.ideas where id = p_idea;
  if not found or not public.is_workspace_member(i.workspace_id) then raise exception 'Idée introuvable.'; end if;
  select * into pr from public.projects where id = p_project;
  if not found or pr.workspace_id <> i.workspace_id or not public.can_access_project(p_project) then raise exception 'Projet introuvable.'; end if;
  if i.task_id is not null then raise exception 'Cette idée est déjà devenue une tâche.'; end if;
  insert into public.tasks (project_id, title, description, created_by)
  values (p_project, i.title, i.body, auth.uid()) returning id into tid;
  update public.ideas set status = 'retained', task_id = tid where id = p_idea;
  return tid;
end $$;

-- Écarter / rouvrir une idée (son auteur ou un administrateur).
create or replace function public.set_idea_status(p_idea uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare i public.ideas%rowtype;
begin
  if p_status not in ('open', 'rejected') then raise exception 'Statut invalide.'; end if;
  select * into i from public.ideas where id = p_idea;
  if not found or not public.is_workspace_member(i.workspace_id) then raise exception 'Idée introuvable.'; end if;
  if i.created_by is distinct from auth.uid() and not public.is_workspace_admin(i.workspace_id) then
    raise exception 'Seul l''auteur ou un administrateur peut écarter une idée.';
  end if;
  if i.status = 'retained' then raise exception 'Cette idée est déjà devenue une tâche.'; end if;
  update public.ideas set status = p_status where id = p_idea;
end $$;

-- ---------- 3) Tâches bloquées + date de fin + répétition ----------
alter table public.tasks add column if not exists blocked_reason text
  check (blocked_reason is null or char_length(btrim(blocked_reason)) between 1 and 300);
alter table public.tasks add column if not exists blocked_at timestamptz;
alter table public.tasks add column if not exists blocked_by uuid references public.profiles(id) on delete set null;
alter table public.tasks add column if not exists done_at timestamptz;
alter table public.tasks add column if not exists repeat_every text check (repeat_every in ('weekly', 'biweekly', 'monthly'));

-- Rattrapage : date de fin des tâches déjà terminées (sans toucher à updated_at ni aux historiques).
alter table public.tasks disable trigger user;
update public.tasks set done_at = updated_at where status = 'done' and done_at is null;
alter table public.tasks enable trigger user;

create or replace function public.tasks_done_at()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    new.done_at := now();
    new.blocked_reason := null; new.blocked_at := null; new.blocked_by := null;
  elsif new.status <> 'done' and old.status = 'done' then
    new.done_at := null;
  end if;
  return new;
end $$;
drop trigger if exists tasks_done_at on public.tasks;
create trigger tasks_done_at before update on public.tasks for each row execute function public.tasks_done_at();
revoke execute on function public.tasks_done_at() from public, anon, authenticated;

-- « Je suis bloqué(e) » : prévient les responsables et les membres du projet.
create or replace function public.set_task_blocked(p_task uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare t public.tasks%rowtype; r record; who text; why text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into t from public.tasks where id = p_task;
  if not found or not public.can_access_task(p_task) then raise exception 'Tâche introuvable.'; end if;
  if why is null then
    update public.tasks set blocked_reason = null, blocked_at = null, blocked_by = null where id = p_task;
    return;
  end if;
  if t.status = 'done' then raise exception 'Cette tâche est déjà terminée.'; end if;
  update public.tasks set blocked_reason = left(why, 300), blocked_at = now(), blocked_by = auth.uid() where id = p_task;
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = auth.uid();
  for r in
    select user_id from public.task_assignees where task_id = p_task
    union select user_id from public.project_members where project_id = t.project_id
  loop
    if r.user_id is distinct from auth.uid() then
      perform public.notify(r.user_id, 'task_blocked', who || ' est bloqué(e) sur une tâche', t.title || ' — ' || left(why, 300),
        '/projets/' || t.project_id || '?tache=' || t.id, 'task', t.id, auth.uid());
    end if;
  end loop;
end $$;

-- Tâche répétée : quand elle est terminée, la suivante est créée toute seule.
create or replace function public.tasks_repeat()
returns trigger language plpgsql security definer set search_path = public as $$
declare nd timestamptz; step interval; guard int := 0; delta int; nid uuid;
begin
  if not (new.status = 'done' and old.status <> 'done' and new.repeat_every is not null and new.due_at is not null) then return new; end if;
  step := case new.repeat_every when 'weekly' then interval '7 days' when 'biweekly' then interval '14 days' else interval '1 month' end;
  nd := ((new.due_at at time zone 'Europe/Paris') + step) at time zone 'Europe/Paris';
  while nd < now() and guard < 60 loop
    nd := ((nd at time zone 'Europe/Paris') + step) at time zone 'Europe/Paris';
    guard := guard + 1;
  end loop;
  delta := (nd at time zone 'Europe/Paris')::date - (new.due_at at time zone 'Europe/Paris')::date;
  insert into public.tasks (project_id, title, description, start_date, due_at, priority, status, position, created_by, repeat_every)
  values (new.project_id, new.title, new.description, case when new.start_date is null then null else new.start_date + delta end,
          nd, new.priority, 'todo', new.position, new.created_by, new.repeat_every)
  returning id into nid;
  perform set_config('app.silent', '1', true);
  insert into public.task_assignees (task_id, user_id) select nid, user_id from public.task_assignees where task_id = new.id;
  perform set_config('app.silent', '', true);
  insert into public.subtasks (task_id, title, done, position) select nid, title, false, position from public.subtasks where task_id = new.id;
  update public.tasks set repeat_every = null where id = new.id;
  return new;
end $$;
drop trigger if exists tasks_repeat on public.tasks;
create trigger tasks_repeat after update of status on public.tasks for each row execute function public.tasks_repeat();
revoke execute on function public.tasks_repeat() from public, anon, authenticated;

-- Notification « tâche assignée » : silencieuse pendant une restauration ou une répétition.
create or replace function public.trg_notify_assigned()
returns trigger language plpgsql security definer set search_path = public as $$
declare t public.tasks%rowtype; who text;
begin
  if current_setting('app.silent', true) = '1' then return new; end if;
  select * into t from public.tasks where id = new.task_id;
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = auth.uid();
  perform public.notify(new.user_id, 'task_assigned', coalesce(who, 'Quelqu''un') || ' t''a assigné une tâche', t.title,
    '/projets/' || t.project_id || '?tache=' || t.id, 'task', t.id, auth.uid());
  return new;
end $$;

-- ---------- 4) Rappels personnels ----------
create table if not exists public.reminders (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  link         text,
  remind_at    timestamptz not null,
  sent_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists reminders_due_idx on public.reminders (remind_at) where sent_at is null;
alter table public.reminders enable row level security;
drop policy if exists "rappels: lecture" on public.reminders;
create policy "rappels: lecture" on public.reminders for select to authenticated using (user_id = auth.uid());
drop policy if exists "rappels: création" on public.reminders;
create policy "rappels: création" on public.reminders for insert to authenticated
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id) and sent_at is null);
drop policy if exists "rappels: suppression" on public.reminders;
create policy "rappels: suppression" on public.reminders for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.reminders to authenticated;
grant all on public.reminders to service_role;

create or replace function public.fire_personal_reminders()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select * from public.reminders where sent_at is null and remind_at <= now() order by remind_at limit 200 for update skip locked loop
    perform public.notify(r.user_id, 'personal_reminder', 'Rappel : ' || r.title, '', r.link, 'reminder', r.id, null);
    update public.reminders set sent_at = now() where id = r.id;
    n := n + 1;
  end loop;
  delete from public.reminders where sent_at is not null and sent_at < now() - interval '30 days';
  return n;
end $$;
revoke execute on function public.fire_personal_reminders() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'bp-perso-rappels';
select cron.schedule('bp-perso-rappels', '* * * * *', $$select public.fire_personal_reminders()$$);

-- ---------- 5) Messages épinglés ----------
alter table public.messages add column if not exists pinned_at timestamptz;
alter table public.messages add column if not exists pinned_by uuid references public.profiles(id) on delete set null;
create or replace function public.pin_message(p_message uuid, p_pin boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_access_message(p_message) then raise exception 'Message introuvable.'; end if;
  if p_pin then
    update public.messages set pinned_at = now(), pinned_by = auth.uid() where id = p_message;
  else
    update public.messages set pinned_at = null, pinned_by = null where id = p_message;
  end if;
end $$;

-- ---------- 6) Jalons (affichés sur le Gantt) ----------
alter table public.calendar_events add column if not exists is_milestone boolean not null default false;
grant update (is_milestone) on public.calendar_events to authenticated;

-- ---------- 7) Corbeille (30 jours) ----------
create table if not exists public.trash (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind         text not null check (kind in ('task', 'note', 'project')),
  label        text not null,
  payload      jsonb not null,
  deleted_by   uuid references public.profiles(id) on delete set null,
  deleted_at   timestamptz not null default now()
);
create index if not exists trash_ws_idx on public.trash (workspace_id, deleted_at desc);
alter table public.trash enable row level security;
drop policy if exists "corbeille: lecture" on public.trash;
create policy "corbeille: lecture" on public.trash for select to authenticated
  using (deleted_by = auth.uid() or public.is_workspace_admin(workspace_id));
grant select on public.trash to authenticated;
grant all on public.trash to service_role;

-- Tâche supprimée seule (pas lors de la suppression de tout un projet : le projet la contient alors).
create or replace function public.trg_trash_task()
returns trigger language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  select workspace_id into ws from public.projects where id = old.project_id;
  if ws is null then return old; end if;
  insert into public.trash (workspace_id, kind, label, payload, deleted_by)
  values (ws, 'task', old.title, jsonb_build_object(
    'task', to_jsonb(old),
    'subtasks', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from public.subtasks s where s.task_id = old.id),
    'assignees', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from public.task_assignees a where a.task_id = old.id),
    'dependencies', (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from public.task_dependencies d where d.task_id = old.id or d.depends_on_task_id = old.id)
  ), auth.uid());
  return old;
end $$;
drop trigger if exists trash_task on public.tasks;
create trigger trash_task before delete on public.tasks for each row execute function public.trg_trash_task();
revoke execute on function public.trg_trash_task() from public, anon, authenticated;

create or replace function public.trg_trash_note()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.workspaces where id = old.workspace_id) then return old; end if;
  if old.project_id is not null and not exists (select 1 from public.projects where id = old.project_id) then return old; end if;
  insert into public.trash (workspace_id, kind, label, payload, deleted_by)
  values (old.workspace_id, 'note', old.title, jsonb_build_object('note', to_jsonb(old) - 'fts'), auth.uid());
  return old;
end $$;
drop trigger if exists trash_note on public.notes;
create trigger trash_note before delete on public.notes for each row execute function public.trg_trash_note();
revoke execute on function public.trg_trash_note() from public, anon, authenticated;

create or replace function public.trg_trash_project()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.workspaces where id = old.workspace_id) then return old; end if;
  insert into public.trash (workspace_id, kind, label, payload, deleted_by)
  values (old.workspace_id, 'project', old.name, jsonb_build_object(
    'project', to_jsonb(old),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.tasks t where t.project_id = old.id),
    'subtasks', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from public.subtasks s join public.tasks t on t.id = s.task_id where t.project_id = old.id),
    'assignees', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from public.task_assignees a join public.tasks t on t.id = a.task_id where t.project_id = old.id),
    'dependencies', (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from public.task_dependencies d join public.tasks t on t.id = d.task_id where t.project_id = old.id),
    'members', (select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) from public.project_members m where m.project_id = old.id),
    'notes', (select coalesce(jsonb_agg(to_jsonb(n) - 'fts'), '[]'::jsonb) from public.notes n where n.project_id = old.id)
  ), auth.uid());
  return old;
end $$;
drop trigger if exists trash_project on public.projects;
create trigger trash_project before delete on public.projects for each row execute function public.trg_trash_project();
revoke execute on function public.trg_trash_project() from public, anon, authenticated;

-- Colonnes à réinsérer (hors colonne générée « fts » des notes)
create or replace function public._restore_notes(p jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.notes (id, workspace_id, project_id, title, ydoc, text_content, created_by, updated_by, created_at, updated_at)
  select r.id, r.workspace_id, r.project_id, r.title, r.ydoc, r.text_content,
         (select pr.id from public.profiles pr where pr.id = r.created_by),
         (select pr.id from public.profiles pr where pr.id = r.updated_by), r.created_at, r.updated_at
  from jsonb_populate_recordset(null::public.notes, p) r
  on conflict do nothing
$$;
revoke execute on function public._restore_notes(jsonb) from public, anon, authenticated;

create or replace function public._restore_tasks(p jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.tasks (id, project_id, title, description, start_date, due_at, priority, status, position, created_by, created_at, updated_at,
                            blocked_reason, blocked_at, blocked_by, done_at, repeat_every)
  select r.id, r.project_id, r.title, r.description, r.start_date, r.due_at, r.priority, r.status, r.position,
         (select u.id from auth.users u where u.id = r.created_by), r.created_at, r.updated_at,
         r.blocked_reason, r.blocked_at, (select pr.id from public.profiles pr where pr.id = r.blocked_by), r.done_at, r.repeat_every
  from jsonb_populate_recordset(null::public.tasks, p) r
  on conflict do nothing
$$;
revoke execute on function public._restore_tasks(jsonb) from public, anon, authenticated;

create or replace function public.restore_trash(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare tr public.trash%rowtype;
begin
  select * into tr from public.trash where id = p_id;
  if not found then raise exception 'Élément introuvable dans la corbeille.'; end if;
  if tr.deleted_by is distinct from auth.uid() and not public.is_workspace_admin(tr.workspace_id) then
    raise exception 'Tu ne peux pas restaurer cet élément.';
  end if;
  perform set_config('app.silent', '1', true);

  if tr.kind = 'task' then
    if not exists (select 1 from public.projects where id = (tr.payload->'task'->>'project_id')::uuid) then raise exception 'Le projet de cette tâche a été supprimé : restaure d''abord le projet.'; end if;
    if exists (select 1 from public.tasks where id = (tr.payload->'task'->>'id')::uuid) then raise exception 'Cette tâche existe déjà.'; end if;
    perform public._restore_tasks(jsonb_build_array(tr.payload->'task'));
    insert into public.subtasks select * from jsonb_populate_recordset(null::public.subtasks, tr.payload->'subtasks') on conflict do nothing;
    insert into public.task_assignees select r.* from jsonb_populate_recordset(null::public.task_assignees, tr.payload->'assignees') r
      where exists (select 1 from public.profiles pr where pr.id = r.user_id) on conflict do nothing;
    insert into public.task_dependencies select r.* from jsonb_populate_recordset(null::public.task_dependencies, tr.payload->'dependencies') r
      where exists (select 1 from public.tasks a where a.id = r.task_id) and exists (select 1 from public.tasks b where b.id = r.depends_on_task_id) on conflict do nothing;

  elsif tr.kind = 'note' then
    if (tr.payload->'note'->>'project_id') is not null
       and not exists (select 1 from public.projects where id = (tr.payload->'note'->>'project_id')::uuid) then
      raise exception 'Le projet de cette note a été supprimé : restaure d''abord le projet.';
    end if;
    perform public._restore_notes(jsonb_build_array(tr.payload->'note'));

  else
    if exists (select 1 from public.projects where id = (tr.payload->'project'->>'id')::uuid) then raise exception 'Ce projet existe déjà.'; end if;
    insert into public.projects (id, workspace_id, name, color, description, start_date, end_date, drive_folder_id, created_by, created_at)
    select r.id, r.workspace_id, r.name, r.color, r.description, r.start_date, r.end_date, r.drive_folder_id,
           (select u.id from auth.users u where u.id = r.created_by), r.created_at
    from jsonb_populate_record(null::public.projects, tr.payload->'project') r;
    perform public._restore_tasks(tr.payload->'tasks');
    insert into public.subtasks select * from jsonb_populate_recordset(null::public.subtasks, tr.payload->'subtasks') on conflict do nothing;
    insert into public.task_assignees select r.* from jsonb_populate_recordset(null::public.task_assignees, tr.payload->'assignees') r
      where exists (select 1 from public.profiles pr where pr.id = r.user_id) on conflict do nothing;
    insert into public.task_dependencies select * from jsonb_populate_recordset(null::public.task_dependencies, tr.payload->'dependencies') on conflict do nothing;
    insert into public.project_members select r.* from jsonb_populate_recordset(null::public.project_members, tr.payload->'members') r
      where exists (select 1 from public.workspace_members wm where wm.workspace_id = tr.workspace_id and wm.user_id = r.user_id) on conflict do nothing;
    perform public._restore_notes(tr.payload->'notes');
  end if;

  perform set_config('app.silent', '', true);
  delete from public.trash where id = p_id;
  return tr.kind;
end $$;

-- Vider la corbeille : l'élément est supprimé pour de bon (auteur ou administrateur).
create or replace function public.purge_trash_item(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare tr public.trash%rowtype;
begin
  select * into tr from public.trash where id = p_id;
  if not found then return; end if;
  if tr.deleted_by is distinct from auth.uid() and not public.is_workspace_admin(tr.workspace_id) then
    raise exception 'Tu ne peux pas supprimer cet élément.';
  end if;
  delete from public.trash where id = p_id;
end $$;

create or replace function public.purge_old_trash()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.trash where deleted_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.purge_old_trash() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'bp-purge-trash';
select cron.schedule('bp-purge-trash', '20 4 * * *', $$select public.purge_old_trash()$$);

-- ---------- droits d'appel + temps réel ----------
revoke execute on function public.idea_to_task(uuid, uuid), public.set_idea_status(uuid, text), public.set_task_blocked(uuid, text),
  public.pin_message(uuid, boolean), public.restore_trash(uuid), public.purge_trash_item(uuid) from public, anon;
grant execute on function public.idea_to_task(uuid, uuid), public.set_idea_status(uuid, text), public.set_task_blocked(uuid, text),
  public.pin_message(uuid, boolean), public.restore_trash(uuid), public.purge_trash_item(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['absences', 'ideas', 'idea_votes', 'reminders', 'trash'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
