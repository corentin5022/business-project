-- =====================================================================
-- 0003 : notifications (cloche, bureau, + base pour email/push), préférences,
--        déclencheurs : tâche assignée, deadline modifiée, commentaire, @mention
-- =====================================================================

create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text not null default '',
  link        text,
  entity_type text,
  entity_id   uuid,
  actor_id    uuid references auth.users(id) on delete set null,
  -- canaux décidés au moment de la création, selon les préférences du membre
  in_app      boolean not null default true,
  desktop     boolean not null default true,
  email       boolean not null default false,
  push        boolean not null default false,
  email_sent_at timestamptz,
  push_sent_at  timestamptz,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);

create table if not exists public.notification_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  type    text not null,
  in_app  boolean not null default true,
  desktop boolean not null default true,
  email   boolean not null default false,
  push    boolean not null default true,
  primary key (user_id, type)
);

alter table public.notifications            enable row level security;
alter table public.notification_preferences enable row level security;

drop policy if exists "notifs: lecture des siennes" on public.notifications;
create policy "notifs: lecture des siennes" on public.notifications for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "notifs: marquer lue" on public.notifications;
create policy "notifs: marquer lue" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "notifs: supprimer les siennes" on public.notifications;
create policy "notifs: supprimer les siennes" on public.notifications for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "préfs: tout sur les siennes" on public.notification_preferences;
create policy "préfs: tout sur les siennes" on public.notification_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, update, delete on public.notification_preferences to authenticated;

-- ---------- FONCTION CENTRALE : créer une notification en respectant les préférences ----------
-- Valeurs par défaut (sans préférence enregistrée) : cloche + bureau + push oui ; email seulement pour les types importants.
-- (La même table de valeurs par défaut existe côté appli dans src/lib/notificationTypes.ts)
create or replace function public.notify(
  p_user uuid, p_type text, p_title text, p_body text, p_link text,
  p_entity_type text, p_entity_id uuid, p_actor uuid, p_force boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  pr public.notification_preferences%rowtype;
  v_in boolean := true;
  v_desk boolean := true;
  v_mail boolean := p_type in ('reminder_7d','reminder_48h','reminder_day_of','task_assigned','deadline_changed','mention');
  v_push boolean := p_type <> 'daily_digest';
begin
  if p_actor is not null and p_user = p_actor and not p_force then return; end if;
  if p_force then
    v_in := true; v_desk := true; v_mail := true; v_push := true;
  else
    select * into pr from public.notification_preferences where user_id = p_user and type = p_type;
    if found then v_in := pr.in_app; v_desk := pr.desktop; v_mail := pr.email; v_push := pr.push; end if;
  end if;
  if not (v_in or v_desk or v_mail or v_push) then return; end if;
  insert into public.notifications (user_id, type, title, body, link, entity_type, entity_id, actor_id, in_app, desktop, email, push)
  values (p_user, p_type, p_title, coalesce(p_body, ''), p_link, p_entity_type, p_entity_id, p_actor, v_in, v_desk, v_mail, v_push);
end $$;

-- ---------- DÉCLENCHEURS ----------
-- 1) tâche assignée à quelqu'un
create or replace function public.trg_notify_assigned()
returns trigger language plpgsql security definer set search_path = public as $$
declare t public.tasks%rowtype; who text;
begin
  select * into t from public.tasks where id = new.task_id;
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = auth.uid();
  perform public.notify(new.user_id, 'task_assigned', coalesce(who, 'Quelqu''un') || ' t''a assigné une tâche', t.title,
    '/projets/' || t.project_id || '?tache=' || t.id, 'task', t.id, auth.uid());
  return new;
end $$;
drop trigger if exists notify_assigned on public.task_assignees;
create trigger notify_assigned after insert on public.task_assignees
  for each row execute function public.trg_notify_assigned();

-- 2) deadline modifiée : prévient les responsables ET les membres du projet
create or replace function public.trg_notify_deadline()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record; who text; fmt text := 'DD/MM/YYYY "à" HH24:MI';
begin
  if new.due_at is not distinct from old.due_at then return new; end if;
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = auth.uid();
  for r in
    select user_id from public.task_assignees where task_id = new.id
    union select user_id from public.project_members where project_id = new.project_id
  loop
    perform public.notify(r.user_id, 'deadline_changed',
      'Deadline modifiée : ' || new.title,
      coalesce(who, 'Quelqu''un') || ' : '
        || coalesce(to_char(old.due_at at time zone 'Europe/Paris', fmt), 'aucune') || ' → '
        || coalesce(to_char(new.due_at at time zone 'Europe/Paris', fmt), 'aucune'),
      '/projets/' || new.project_id || '?tache=' || new.id, 'task', new.id, auth.uid());
  end loop;
  return new;
end $$;
drop trigger if exists notify_deadline on public.tasks;
create trigger notify_deadline after update of due_at on public.tasks
  for each row execute function public.trg_notify_deadline();

-- 3) commentaire : @mention (prioritaire) puis responsables et créateur de la tâche
create or replace function public.trg_notify_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare t public.tasks%rowtype; r record; who text; mentioned uuid[] := '{}';
begin
  select * into t from public.tasks where id = new.task_id;
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = new.author_id;
  for r in
    select distinct p.id from public.profiles p
    join public.workspace_members m on m.user_id = p.id
    join public.projects pj on pj.workspace_id = m.workspace_id and pj.id = t.project_id
    where p.first_name <> '' and exists (
      select 1 from regexp_matches(new.body, '@([[:alpha:]-]+)', 'g') as x where lower(x[1]) = lower(p.first_name))
  loop
    mentioned := mentioned || r.id;
    perform public.notify(r.id, 'mention', coalesce(who, 'Quelqu''un') || ' t''a mentionné', t.title || ' : ' || left(new.body, 140),
      '/projets/' || t.project_id || '?tache=' || t.id, 'task', t.id, new.author_id);
  end loop;
  for r in
    select user_id from public.task_assignees where task_id = t.id
    union select t.created_by where t.created_by is not null
  loop
    if not (r.user_id = any (mentioned)) then
      perform public.notify(r.user_id, 'task_comment', coalesce(who, 'Quelqu''un') || ' a commenté', t.title || ' : ' || left(new.body, 140),
        '/projets/' || t.project_id || '?tache=' || t.id, 'task', t.id, new.author_id);
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists notify_comment on public.task_comments;
create trigger notify_comment after insert on public.task_comments
  for each row execute function public.trg_notify_comment();

-- ---------- BOUTON CACHÉ « NOTIFICATION TEST » ----------
create or replace function public.send_test_notification()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  perform public.notify(auth.uid(), 'test', 'Notification de test', 'Si tu vois ceci, ce canal fonctionne ✓', '/notifications', null, null, null, true);
end $$;

-- ---------- DROITS ----------
revoke execute on function public.notify(uuid,text,text,text,text,text,uuid,uuid,boolean) from public, anon, authenticated;
revoke execute on function public.trg_notify_assigned() from public, anon, authenticated;
revoke execute on function public.trg_notify_deadline() from public, anon, authenticated;
revoke execute on function public.trg_notify_comment()  from public, anon, authenticated;
revoke execute on function public.send_test_notification() from public, anon;
grant  execute on function public.send_test_notification() to authenticated;

-- ---------- TEMPS RÉEL ----------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
