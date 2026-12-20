-- 0022 : sondages dans le chat, @tous, heures calmes, duplication de projet.

-- =====================================================================
-- 1) SONDAGES (un sondage = un message du chat + ses options + les votes)
-- =====================================================================
create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 200),
  multiple boolean not null default false,
  closed boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 100),
  position int not null default 0
);
create table if not exists public.poll_votes (
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (option_id, user_id)
);
create index if not exists poll_options_poll_idx on public.poll_options(poll_id);
create index if not exists poll_votes_poll_idx on public.poll_votes(poll_id);

alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;

drop policy if exists "polls: lecture" on public.polls;
create policy "polls: lecture" on public.polls for select to authenticated using (public.can_access_message(message_id));
drop policy if exists "poll_options: lecture" on public.poll_options;
create policy "poll_options: lecture" on public.poll_options for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and public.can_access_message(p.message_id)));
drop policy if exists "poll_votes: lecture" on public.poll_votes;
create policy "poll_votes: lecture" on public.poll_votes for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and public.can_access_message(p.message_id)));

-- Aucune écriture directe : tout passe par les fonctions ci-dessous.
revoke all on public.polls, public.poll_options, public.poll_votes from anon, authenticated;
grant select on public.polls, public.poll_options, public.poll_votes to authenticated;
grant select, insert, update, delete on public.polls, public.poll_options, public.poll_votes to service_role;

create or replace function public.create_poll(p_channel uuid, p_question text, p_options text[], p_multiple boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); q text := btrim(coalesce(p_question, '')); mid uuid; pid uuid; o text; i int := 0; opts text[] := '{}';
begin
  if uid is null then raise exception 'Connexion requise.'; end if;
  if not public.can_access_channel(p_channel) then raise exception 'Canal inaccessible.'; end if;
  if q = '' or char_length(q) > 200 then raise exception 'La question doit faire entre 1 et 200 caractères.'; end if;
  foreach o in array coalesce(p_options, '{}') loop
    o := btrim(o);
    if o <> '' and not (o = any (opts)) then opts := opts || left(o, 100); end if;
  end loop;
  if array_length(opts, 1) is null or array_length(opts, 1) < 2 then raise exception 'Il faut au moins 2 choix différents.'; end if;
  if array_length(opts, 1) > 10 then raise exception '10 choix au maximum.'; end if;
  insert into public.messages (channel_id, author_id, body) values (p_channel, uid, '📊 Sondage : ' || q) returning id into mid;
  insert into public.polls (message_id, question, multiple, created_by) values (mid, q, coalesce(p_multiple, false), uid) returning id into pid;
  foreach o in array opts loop
    insert into public.poll_options (poll_id, label, position) values (pid, o, i);
    i := i + 1;
  end loop;
  return mid;
end $$;

create or replace function public.vote_poll(p_option uuid, p_on boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pl public.polls%rowtype; opt public.poll_options%rowtype;
begin
  if uid is null then raise exception 'Connexion requise.'; end if;
  select * into opt from public.poll_options where id = p_option;
  if not found then raise exception 'Choix introuvable.'; end if;
  select * into pl from public.polls where id = opt.poll_id;
  if not public.can_access_message(pl.message_id) then raise exception 'Sondage inaccessible.'; end if;
  if pl.closed then raise exception 'Ce sondage est clos.'; end if;
  if coalesce(p_on, true) then
    if not pl.multiple then delete from public.poll_votes where poll_id = pl.id and user_id = uid and option_id <> p_option; end if;
    insert into public.poll_votes (poll_id, option_id, user_id) values (pl.id, p_option, uid) on conflict do nothing;
  else
    delete from public.poll_votes where option_id = p_option and user_id = uid;
  end if;
end $$;

create or replace function public.close_poll(p_poll uuid, p_closed boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pl public.polls%rowtype; ws uuid;
begin
  select * into pl from public.polls where id = p_poll;
  if not found or not public.can_access_message(pl.message_id) then raise exception 'Sondage introuvable.'; end if;
  select c.workspace_id into ws from public.messages m join public.channels c on c.id = m.channel_id where m.id = pl.message_id;
  if pl.created_by is distinct from uid and not public.is_workspace_admin(ws) then
    raise exception 'Seul l''auteur du sondage ou un administrateur peut le clore.';
  end if;
  update public.polls set closed = coalesce(p_closed, true) where id = p_poll;
end $$;

revoke execute on function public.create_poll(uuid, text, text[], boolean) from public, anon;
revoke execute on function public.vote_poll(uuid, boolean) from public, anon;
revoke execute on function public.close_poll(uuid, boolean) from public, anon;
grant execute on function public.create_poll(uuid, text, text[], boolean) to authenticated;
grant execute on function public.vote_poll(uuid, boolean) to authenticated;
grant execute on function public.close_poll(uuid, boolean) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['polls', 'poll_options', 'poll_votes'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- 2) @tous / @équipe : prévient tout l'espace
-- =====================================================================
create or replace function public.trg_notify_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare ch public.channels%rowtype; who text; r record; mentioned uuid[] := '{}'; link text;
begin
  select * into ch from public.channels where id = new.channel_id;
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = new.author_id;
  link := '/chat/' || ch.id || '?msg=' || new.id;
  insert into public.channel_follows (channel_id, user_id, following, last_read_at)
    values (ch.id, new.author_id, false, now())
    on conflict (channel_id, user_id) do update set last_read_at = now();
  -- mentions @prénom et @tous / @équipe (prioritaires)
  for r in
    select distinct p.id from public.profiles p
    join public.workspace_members m on m.user_id = p.id and m.workspace_id = ch.workspace_id
    where (p.first_name <> '' and exists (
             select 1 from regexp_matches(new.body, '@([[:alpha:]-]+)', 'g') as x where lower(x[1]) = lower(p.first_name)))
       or exists (
             select 1 from regexp_matches(new.body, '@([[:alpha:]-]+)', 'g') as x
             where lower(x[1]) in ('tous', 'toutes', 'équipe', 'equipe', 'everyone'))
  loop
    mentioned := mentioned || r.id;
    perform public.notify(r.id, 'mention', who || ' t''a mentionné dans #' || ch.name, left(new.body, 160), link, 'message', new.id, new.author_id);
  end loop;
  for r in select user_id from public.channel_follows where channel_id = ch.id and following loop
    if not (r.user_id = any (mentioned)) then
      perform public.notify(r.user_id, 'channel_message', who || ' · #' || ch.name, left(new.body, 160), link, 'message', new.id, new.author_id);
    end if;
  end loop;
  return new;
end $$;

-- =====================================================================
-- 3) HEURES CALMES : pas de e-mail ni de push entre deux heures (heure de Paris)
-- =====================================================================
alter table public.profiles add column if not exists quiet_start smallint check (quiet_start between 0 and 23);
alter table public.profiles add column if not exists quiet_end smallint check (quiet_end between 0 and 23);
grant update (first_name, last_name, avatar_url, quiet_start, quiet_end) on public.profiles to authenticated;

create or replace function public.quiet_user_ids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(p.id), '{}')
  from public.profiles p, lateral (select extract(hour from now() at time zone 'Europe/Paris')::int as h) x
  where p.quiet_start is not null and p.quiet_end is not null and p.quiet_start <> p.quiet_end
    and case when p.quiet_start < p.quiet_end then x.h >= p.quiet_start and x.h < p.quiet_end
             else x.h >= p.quiet_start or x.h < p.quiet_end end;
$$;
revoke execute on function public.quiet_user_ids() from public, anon, authenticated;
grant execute on function public.quiet_user_ids() to service_role;

-- =====================================================================
-- 4) DUPLIQUER UN PROJET (structure seulement : tâches, sous-tâches, dépendances ; ni dates, ni responsables)
-- =====================================================================
create or replace function public.duplicate_project(p_project uuid, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); src public.projects%rowtype; newp uuid; t record; nid uuid; m jsonb := '{}'::jsonb; d record;
begin
  if uid is null then raise exception 'Connexion requise.'; end if;
  select * into src from public.projects where id = p_project;
  if not found or not public.is_workspace_member(src.workspace_id) then raise exception 'Projet introuvable.'; end if;
  if btrim(coalesce(p_name, '')) = '' then raise exception 'Donne un nom au nouveau projet.'; end if;
  insert into public.projects (workspace_id, name, color, description, created_by)
    values (src.workspace_id, left(btrim(p_name), 120), src.color, src.description, uid) returning id into newp;
  for t in select * from public.tasks where project_id = p_project order by position, created_at loop
    insert into public.tasks (project_id, title, description, priority, position, created_by)
      values (newp, t.title, t.description, t.priority, t.position, uid) returning id into nid;
    m := m || jsonb_build_object(t.id::text, nid);
    insert into public.subtasks (task_id, title, done, position)
      select nid, s.title, false, s.position from public.subtasks s where s.task_id = t.id;
  end loop;
  for d in select * from public.task_dependencies x where x.task_id in (select id from public.tasks where project_id = p_project) loop
    if (m ? d.task_id::text) and (m ? d.depends_on_task_id::text) then
      insert into public.task_dependencies (task_id, depends_on_task_id)
        values ((m ->> d.task_id::text)::uuid, (m ->> d.depends_on_task_id::text)::uuid) on conflict do nothing;
    end if;
  end loop;
  return newp;
end $$;
revoke execute on function public.duplicate_project(uuid, text) from public, anon;
grant execute on function public.duplicate_project(uuid, text) to authenticated;
