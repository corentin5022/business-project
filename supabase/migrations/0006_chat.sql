-- =====================================================================
-- 0006 : chat par canaux — canal Général + un canal par projet + canaux libres,
--        messages en temps réel, réponses en fil, réactions emoji, mentions @prénom,
--        messages non lus, « suivre » un canal, message → tâche.
--        (les pièces jointes arriveront avec les fichiers Google Drive)
-- =====================================================================

create table if not exists public.channels (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id   uuid references public.projects(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  kind         text not null check (kind in ('general', 'project', 'topic')),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create unique index if not exists channels_one_general on public.channels(workspace_id) where kind = 'general';
create unique index if not exists channels_one_per_project on public.channels(project_id) where kind = 'project';

create table if not exists public.channel_follows (
  channel_id   uuid not null references public.channels(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  following    boolean not null default true,       -- reçoit les notifications de ce canal
  last_read_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

create table if not exists public.messages (
  id         uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  author_id  uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 4000),
  parent_id  uuid references public.messages(id) on delete cascade,   -- réponse en fil
  task_id    uuid references public.tasks(id) on delete set null,     -- tâche créée à partir du message
  edited_at  timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists messages_channel_idx on public.messages(channel_id, created_at);
create index if not exists messages_parent_idx  on public.messages(parent_id);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

alter table public.channels          enable row level security;
alter table public.channel_follows   enable row level security;
alter table public.messages          enable row level security;
alter table public.message_reactions enable row level security;

-- ---------- fonctions d'aide ----------
create or replace function public.can_access_channel(cid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.channels c
                 join public.workspace_members m on m.workspace_id = c.workspace_id
                 where c.id = cid and m.user_id = auth.uid());
$$;
create or replace function public.can_access_message(mid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.messages x where x.id = mid and public.can_access_channel(x.channel_id));
$$;
revoke execute on function public.can_access_channel(uuid) from public, anon;
revoke execute on function public.can_access_message(uuid) from public, anon;
grant  execute on function public.can_access_channel(uuid) to authenticated;
grant  execute on function public.can_access_message(uuid) to authenticated;

-- ---------- politiques ----------
drop policy if exists "canaux: lecture" on public.channels;
create policy "canaux: lecture" on public.channels for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "canaux: création de sujets" on public.channels;
create policy "canaux: création de sujets" on public.channels for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and kind = 'topic' and created_by = auth.uid());
drop policy if exists "canaux: renommer" on public.channels;
create policy "canaux: renommer" on public.channels for update to authenticated
  using (kind = 'topic' and (created_by = auth.uid() or public.is_workspace_admin(workspace_id)))
  with check (kind = 'topic');
drop policy if exists "canaux: supprimer" on public.channels;
create policy "canaux: supprimer" on public.channels for delete to authenticated
  using (kind = 'topic' and (created_by = auth.uid() or public.is_workspace_admin(workspace_id)));

drop policy if exists "suivi: tout sur le sien" on public.channel_follows;
create policy "suivi: tout sur le sien" on public.channel_follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_access_channel(channel_id));

drop policy if exists "messages: lecture" on public.messages;
create policy "messages: lecture" on public.messages for select to authenticated using (public.can_access_channel(channel_id));
drop policy if exists "messages: écrire" on public.messages;
create policy "messages: écrire" on public.messages for insert to authenticated
  with check (author_id = auth.uid() and public.can_access_channel(channel_id));
drop policy if exists "messages: modifier les siens" on public.messages;
create policy "messages: modifier les siens" on public.messages for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
drop policy if exists "messages: supprimer" on public.messages;
create policy "messages: supprimer" on public.messages for delete to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.channels c where c.id = channel_id and public.is_workspace_admin(c.workspace_id)));

drop policy if exists "réactions: lecture" on public.message_reactions;
create policy "réactions: lecture" on public.message_reactions for select to authenticated using (public.can_access_message(message_id));
drop policy if exists "réactions: ajouter" on public.message_reactions;
create policy "réactions: ajouter" on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.can_access_message(message_id));
drop policy if exists "réactions: retirer" on public.message_reactions;
create policy "réactions: retirer" on public.message_reactions for delete to authenticated using (user_id = auth.uid());

grant select, insert, update (name), delete on public.channels to authenticated;
grant select, insert, update, delete on public.channel_follows to authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (body, task_id) on public.messages to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;
grant select on public.channels, public.messages, public.channel_follows to service_role;

-- ---------- création automatique des canaux ----------
-- Général : un par espace ; suivi par tous les membres
create or replace function public.trg_workspace_general_channel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.channels (workspace_id, name, kind, created_by) values (new.id, 'Général', 'general', new.created_by)
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists workspace_general_channel on public.workspaces;
create trigger workspace_general_channel after insert on public.workspaces
  for each row execute function public.trg_workspace_general_channel();

create or replace function public.trg_member_follows_general()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.channel_follows (channel_id, user_id)
  select c.id, new.user_id from public.channels c where c.workspace_id = new.workspace_id and c.kind = 'general'
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists member_follows_general on public.workspace_members;
create trigger member_follows_general after insert on public.workspace_members
  for each row execute function public.trg_member_follows_general();

-- un canal par projet (suit le nom du projet) ; les membres du projet le suivent
create or replace function public.trg_project_channel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.channels (workspace_id, project_id, name, kind, created_by)
    values (new.workspace_id, new.id, left(new.name, 60), 'project', new.created_by) on conflict do nothing;
  elsif new.name is distinct from old.name then
    update public.channels set name = left(new.name, 60) where project_id = new.id and kind = 'project';
  end if;
  return new;
end $$;
drop trigger if exists project_channel on public.projects;
create trigger project_channel after insert or update of name on public.projects
  for each row execute function public.trg_project_channel();

create or replace function public.trg_project_member_follows()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.channel_follows (channel_id, user_id)
  select c.id, new.user_id from public.channels c where c.project_id = new.project_id and c.kind = 'project'
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists project_member_follows on public.project_members;
create trigger project_member_follows after insert on public.project_members
  for each row execute function public.trg_project_member_follows();

create or replace function public.trg_topic_creator_follows()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into public.channel_follows (channel_id, user_id) values (new.id, new.created_by) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists topic_creator_follows on public.channels;
create trigger topic_creator_follows after insert on public.channels
  for each row execute function public.trg_topic_creator_follows();

-- rattrapage pour l'existant
insert into public.channels (workspace_id, name, kind, created_by)
  select w.id, 'Général', 'general', w.created_by from public.workspaces w on conflict do nothing;
insert into public.channels (workspace_id, project_id, name, kind, created_by)
  select p.workspace_id, p.id, left(p.name, 60), 'project', p.created_by from public.projects p on conflict do nothing;
insert into public.channel_follows (channel_id, user_id)
  select c.id, m.user_id from public.channels c join public.workspace_members m on m.workspace_id = c.workspace_id
  where c.kind = 'general' on conflict do nothing;
insert into public.channel_follows (channel_id, user_id)
  select c.id, pm.user_id from public.channels c join public.project_members pm on pm.project_id = c.project_id
  where c.kind = 'project' on conflict do nothing;

-- ---------- messages : date de modification + notifications ----------
create or replace function public.trg_message_edit()
returns trigger language plpgsql as $$
begin
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end $$;
drop trigger if exists message_edit on public.messages;
create trigger message_edit before update on public.messages
  for each row execute function public.trg_message_edit();

create or replace function public.trg_notify_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare ch public.channels%rowtype; who text; r record; mentioned uuid[] := '{}'; link text;
begin
  select * into ch from public.channels where id = new.channel_id;
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = new.author_id;
  link := '/chat/' || ch.id || '?msg=' || new.id;
  -- quelqu'un qui écrit a forcément « lu » le canal
  insert into public.channel_follows (channel_id, user_id, following, last_read_at)
    values (ch.id, new.author_id, false, now())
    on conflict (channel_id, user_id) do update set last_read_at = now();
  -- mentions @prénom (prioritaires)
  for r in
    select distinct p.id from public.profiles p
    join public.workspace_members m on m.user_id = p.id and m.workspace_id = ch.workspace_id
    where p.first_name <> '' and exists (
      select 1 from regexp_matches(new.body, '@([[:alpha:]-]+)', 'g') as x where lower(x[1]) = lower(p.first_name))
  loop
    mentioned := mentioned || r.id;
    perform public.notify(r.id, 'mention', who || ' t''a mentionné dans #' || ch.name, left(new.body, 160), link, 'message', new.id, new.author_id);
  end loop;
  -- les autres personnes qui suivent le canal
  for r in select user_id from public.channel_follows where channel_id = ch.id and following loop
    if not (r.user_id = any (mentioned)) then
      perform public.notify(r.user_id, 'channel_message', who || ' · #' || ch.name, left(new.body, 160), link, 'message', new.id, new.author_id);
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists notify_message on public.messages;
create trigger notify_message after insert on public.messages
  for each row execute function public.trg_notify_message();

revoke execute on function public.trg_workspace_general_channel() from public, anon, authenticated;
revoke execute on function public.trg_member_follows_general()    from public, anon, authenticated;
revoke execute on function public.trg_project_channel()           from public, anon, authenticated;
revoke execute on function public.trg_project_member_follows()    from public, anon, authenticated;
revoke execute on function public.trg_topic_creator_follows()     from public, anon, authenticated;
revoke execute on function public.trg_notify_message()            from public, anon, authenticated;

-- ---------- RPC : marquer lu / compter les non lus ----------
create or replace function public.mark_channel_read(p_channel uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.channel_follows (channel_id, user_id, following, last_read_at)
  select p_channel, auth.uid(), false, now() where public.can_access_channel(p_channel)
  on conflict (channel_id, user_id) do update set last_read_at = now();
$$;
create or replace function public.channel_unread()
returns table (channel_id uuid, unread bigint) language sql security definer stable set search_path = public as $$
  select c.id, count(x.id)
  from public.channels c
  join public.workspace_members m on m.workspace_id = c.workspace_id and m.user_id = auth.uid()
  left join public.channel_follows f on f.channel_id = c.id and f.user_id = auth.uid()
  left join public.messages x on x.channel_id = c.id and x.author_id <> auth.uid()
       and x.created_at > coalesce(f.last_read_at, m.created_at)
  group by c.id;
$$;
revoke execute on function public.mark_channel_read(uuid) from public, anon;
revoke execute on function public.channel_unread()        from public, anon;
grant  execute on function public.mark_channel_read(uuid) to authenticated;
grant  execute on function public.channel_unread()        to authenticated;

-- ---------- temps réel ----------
do $$
declare t text;
begin
  foreach t in array array['channels', 'channel_follows', 'messages', 'message_reactions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
