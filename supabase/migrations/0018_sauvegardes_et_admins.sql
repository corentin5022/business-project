-- 0018 : sauvegardes automatiques + garde-fou « au moins un administrateur »
--
--  * workspace_backups : instantané complet de l'espace (JSON), pris chaque dimanche à 3 h (pg_cron)
--    et à la demande par un administrateur. On garde les 8 derniers par espace.
--  * seul un administrateur peut lire les sauvegardes ; personne ne peut les écrire depuis l'appli.
--  * trigger : impossible de retirer ou de rétrograder le dernier administrateur d'un espace.

create table if not exists public.workspace_backups (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_at   timestamptz not null default now(),
  kind         text not null default 'auto' check (kind in ('auto', 'manuel')),
  counts       jsonb not null default '{}'::jsonb,
  data         jsonb not null
);
create index if not exists workspace_backups_ws_idx on public.workspace_backups(workspace_id, created_at desc);

alter table public.workspace_backups enable row level security;
drop policy if exists "sauvegardes: lecture admin" on public.workspace_backups;
create policy "sauvegardes: lecture admin" on public.workspace_backups for select to authenticated
  using (public.is_workspace_admin(workspace_id));

revoke all on public.workspace_backups from anon, authenticated;
grant select on public.workspace_backups to authenticated;

-- Construit et enregistre un instantané ; garde les 8 derniers.
create or replace function public.take_backup(ws uuid, k text default 'auto')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  d jsonb; c jsonb; new_id uuid;
  pids uuid[]; tids uuid[]; cids uuid[]; mids uuid[];
begin
  select coalesce(array_agg(id), '{}') into pids from projects where workspace_id = ws;
  select coalesce(array_agg(id), '{}') into tids from tasks where project_id = any(pids);
  select coalesce(array_agg(id), '{}') into cids from channels where workspace_id = ws;
  select coalesce(array_agg(id), '{}') into mids from messages where channel_id = any(cids);

  d := jsonb_build_object(
    'taken_at', now(),
    'workspace', (select to_jsonb(w) from workspaces w where w.id = ws),
    'members', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from workspace_members m where m.workspace_id = ws),
    'profiles', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'first_name', p.first_name, 'last_name', p.last_name, 'email', p.email)), '[]')
                   from profiles p where p.id in (select user_id from workspace_members where workspace_id = ws)),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from projects x where x.workspace_id = ws),
    'project_members', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from project_members x where x.project_id = any(pids)),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(x) - 'fts'), '[]') from tasks x where x.id = any(tids)),
    'task_assignees', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from task_assignees x where x.task_id = any(tids)),
    'subtasks', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from subtasks x where x.task_id = any(tids)),
    'task_dependencies', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from task_dependencies x where x.task_id = any(tids)),
    'task_comments', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from task_comments x where x.task_id = any(tids)),
    'task_deadline_history', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from task_deadline_history x where x.task_id = any(tids)),
    'channels', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from channels x where x.workspace_id = ws),
    'messages', (select coalesce(jsonb_agg(to_jsonb(x) - 'fts'), '[]') from messages x where x.id = any(mids)),
    'message_reactions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from message_reactions x where x.message_id = any(mids)),
    'notes', (select coalesce(jsonb_agg(to_jsonb(x) - 'fts'), '[]') from notes x where x.workspace_id = ws),
    'canva_links', (select coalesce(jsonb_agg(to_jsonb(x) - 'fts'), '[]') from canva_links x where x.workspace_id = ws),
    'files', (select coalesce(jsonb_agg(to_jsonb(x) - 'fts'), '[]') from files x where x.workspace_id = ws),
    'file_folders', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from file_folders x where x.workspace_id = ws),
    'calendar_events', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from calendar_events x where x.workspace_id = ws)
  );

  c := jsonb_build_object(
    'projets', jsonb_array_length(d->'projects'), 'taches', jsonb_array_length(d->'tasks'),
    'messages', jsonb_array_length(d->'messages'), 'notes', jsonb_array_length(d->'notes'),
    'fichiers', jsonb_array_length(d->'files'), 'evenements', jsonb_array_length(d->'calendar_events'),
    'membres', jsonb_array_length(d->'members'));

  insert into workspace_backups (workspace_id, kind, counts, data) values (ws, k, c, d) returning id into new_id;

  delete from workspace_backups where workspace_id = ws and id not in
    (select id from workspace_backups where workspace_id = ws order by created_at desc limit 8);
  return new_id;
end $$;
revoke all on function public.take_backup(uuid, text) from public, anon, authenticated;

-- Appelée par un administrateur depuis l'appli (« Sauvegarder maintenant »).
create or replace function public.backup_now(ws uuid)
returns table (id uuid, created_at timestamptz, kind text, counts jsonb)
language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if not public.is_workspace_admin(ws) then
    raise exception 'Seul un administrateur peut sauvegarder les données.';
  end if;
  new_id := public.take_backup(ws, 'manuel');
  return query select b.id, b.created_at, b.kind, b.counts from workspace_backups b where b.id = new_id;
end $$;
revoke all on function public.backup_now(uuid) from public, anon;
grant execute on function public.backup_now(uuid) to authenticated;

-- Chaque dimanche à 3 h (heure du serveur, UTC) : une sauvegarde par espace.
create or replace function public.take_all_backups() returns void
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  for w in select id from workspaces loop perform public.take_backup(w.id, 'auto'); end loop;
end $$;
revoke all on function public.take_all_backups() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'bp-backup-weekly';
select cron.schedule('bp-backup-weekly', '0 3 * * 0', $$select public.take_all_backups()$$);

-- Garde-fou : il doit toujours rester au moins un administrateur.
create or replace function public.keep_one_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin')
     and exists (select 1 from workspaces w where w.id = old.workspace_id)
     and not exists (select 1 from workspace_members m
                     where m.workspace_id = old.workspace_id and m.role = 'admin' and m.user_id <> old.user_id) then
    raise exception 'Il faut garder au moins un administrateur : nomme d''abord quelqu''un d''autre.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.keep_one_admin() from public, anon, authenticated;

drop trigger if exists keep_one_admin_upd on public.workspace_members;
create trigger keep_one_admin_upd before update of role on public.workspace_members
  for each row execute function public.keep_one_admin();
drop trigger if exists keep_one_admin_del on public.workspace_members;
create trigger keep_one_admin_del before delete on public.workspace_members
  for each row execute function public.keep_one_admin();
