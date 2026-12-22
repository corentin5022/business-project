-- =====================================================================
-- 0026 : fil d'actualité avec publications (texte, raccourci, photo), commentaires et 👍
--        + les publications entrent dans les sauvegardes
-- =====================================================================

create table if not exists public.posts (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  author_id    uuid references public.profiles(id) on delete set null,
  body         text not null default '' check (char_length(body) <= 4000),
  url          text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  link_name    text check (link_name is null or char_length(link_name) <= 255),
  file_id      uuid references public.files(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists posts_ws_idx on public.posts (workspace_id, created_at desc);

create table if not exists public.post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  author_id  uuid references public.profiles(id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);

create table if not exists public.post_likes (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.posts         enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_likes    enable row level security;

drop policy if exists "publications: lecture" on public.posts;
create policy "publications: lecture" on public.posts for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "publications: ajout" on public.posts;
create policy "publications: ajout" on public.posts for insert to authenticated
  with check (
    public.is_workspace_member(workspace_id) and author_id = auth.uid()
    and (btrim(body) <> '' or url is not null or file_id is not null)
    and (file_id is null or exists (select 1 from public.files f where f.id = posts.file_id and f.workspace_id = posts.workspace_id))
  );
drop policy if exists "publications: suppression" on public.posts;
create policy "publications: suppression" on public.posts for delete to authenticated
  using (public.is_workspace_member(workspace_id) and (author_id = auth.uid() or public.is_workspace_admin(workspace_id)));

-- commentaires et 👍 : les droits suivent ceux de la publication
drop policy if exists "commentaires publication: lecture" on public.post_comments;
create policy "commentaires publication: lecture" on public.post_comments for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_comments.post_id and public.is_workspace_member(p.workspace_id)));
drop policy if exists "commentaires publication: ajout" on public.post_comments;
create policy "commentaires publication: ajout" on public.post_comments for insert to authenticated
  with check (author_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_comments.post_id and public.is_workspace_member(p.workspace_id)));
drop policy if exists "commentaires publication: suppression" on public.post_comments;
create policy "commentaires publication: suppression" on public.post_comments for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_comments.post_id and public.is_workspace_member(p.workspace_id)
                 and (post_comments.author_id = auth.uid() or public.is_workspace_admin(p.workspace_id))));

drop policy if exists "j'aime: lecture" on public.post_likes;
create policy "j'aime: lecture" on public.post_likes for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_likes.post_id and public.is_workspace_member(p.workspace_id)));
drop policy if exists "j'aime: ajout" on public.post_likes;
create policy "j'aime: ajout" on public.post_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_likes.post_id and public.is_workspace_member(p.workspace_id)));
drop policy if exists "j'aime: retrait" on public.post_likes;
create policy "j'aime: retrait" on public.post_likes for delete to authenticated using (user_id = auth.uid());

revoke all on public.posts, public.post_comments, public.post_likes from anon, authenticated;
grant select, insert, delete on public.posts, public.post_comments, public.post_likes to authenticated;
grant all on public.posts, public.post_comments, public.post_likes to service_role;

do $$
declare t text;
begin
  foreach t in array array['posts', 'post_comments', 'post_likes'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- sauvegardes et restauration : mêmes fonctions qu'en 0020, avec les publications ----------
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
    'calendar_events', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from calendar_events x where x.workspace_id = ws),
    'posts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from posts x where x.workspace_id = ws),
    'post_comments', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from post_comments x join posts p on p.id = x.post_id where p.workspace_id = ws),
    'post_likes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from post_likes x join posts p on p.id = x.post_id where p.workspace_id = ws)
  );

  c := jsonb_build_object(
    'projets', jsonb_array_length(d->'projects'), 'taches', jsonb_array_length(d->'tasks'),
    'messages', jsonb_array_length(d->'messages'), 'notes', jsonb_array_length(d->'notes'),
    'fichiers', jsonb_array_length(d->'files'), 'evenements', jsonb_array_length(d->'calendar_events'),
    'membres', jsonb_array_length(d->'members'));

  insert into workspace_backups (workspace_id, kind, counts, data) values (ws, k, c, d) returning id into new_id;

  delete from workspace_backups where workspace_id = ws and kind <> 'avant_restauration' and id not in
    (select id from workspace_backups where workspace_id = ws and kind <> 'avant_restauration' order by created_at desc limit 8);
  delete from workspace_backups where workspace_id = ws and kind = 'avant_restauration' and id not in
    (select id from workspace_backups where workspace_id = ws and kind = 'avant_restauration' order by created_at desc limit 3);
  return new_id;
end $$;
revoke all on function public.take_backup(uuid, text) from public, anon, authenticated;

create or replace function public.restore_backup(bid uuid, dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b record; d jsonb; ws uuid;
  -- ordre = les « parents » avant les « enfants »
  tabs text[] := array['projects', 'project_members', 'tasks', 'task_assignees', 'subtasks', 'task_dependencies',
                       'task_comments', 'task_deadline_history', 'channels', 'messages', 'message_reactions',
                       'notes', 'canva_links', 'calendar_events', 'file_folders',
                       'posts', 'post_comments', 'post_likes'];
  t text; col record; fk record; cols text; sel text; wh text; n int; res jsonb := '{}'::jsonb;
begin
  select * into b from public.workspace_backups where id = bid;
  if not found then raise exception 'Sauvegarde introuvable.'; end if;
  ws := b.workspace_id;
  if not public.is_workspace_admin(ws) then
    raise exception 'Seul un administrateur peut restaurer une sauvegarde.';
  end if;
  d := b.data;

  begin  -- sous-transaction : annulée entièrement si dry = true ou en cas d'erreur
    if not dry then perform public.take_backup(ws, 'avant_restauration'); end if;

    foreach t in array tabs loop
      execute format('alter table public.%I disable trigger user', t);
    end loop;

    foreach t in array tabs loop
      cols := ''; sel := ''; wh := 'true';
      for col in
        select c.column_name::text as name, (c.is_nullable = 'NO') as notnull
        from information_schema.columns c
        where c.table_schema = 'public' and c.table_name = t and c.is_generated = 'NEVER'
        order by c.ordinal_position
      loop
        cols := cols || case when cols = '' then '' else ', ' end || quote_ident(col.name);
        select k.confrelid::regclass::text as ptab, pa.attname::text as pcol into fk
          from pg_constraint k
          join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
          join pg_attribute pa on pa.attrelid = k.confrelid and pa.attnum = k.confkey[1]
          where k.contype = 'f' and array_length(k.conkey, 1) = 1
            and k.conrelid = ('public.' || quote_ident(t))::regclass and a.attname = col.name
          limit 1;
        if fk.ptab is not null and fk.ptab <> 'public.' || quote_ident(t) and fk.ptab <> quote_ident(t) then
          if col.notnull then
            sel := sel || case when sel = '' then '' else ', ' end || format('r.%I', col.name);
            wh := wh || format(' and exists (select 1 from %s p where p.%I = r.%I)', fk.ptab, fk.pcol, col.name);
          else
            sel := sel || case when sel = '' then '' else ', ' end ||
              format('case when r.%1$I is null or exists (select 1 from %2$s p where p.%3$I = r.%1$I) then r.%1$I end', col.name, fk.ptab, fk.pcol);
          end if;
        else
          sel := sel || case when sel = '' then '' else ', ' end || format('r.%I', col.name);
        end if;
      end loop;

      execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) r where %s on conflict do nothing',
                     t, cols, sel, t, wh) using d -> t;
      get diagnostics n = row_count;
      if n > 0 then res := res || jsonb_build_object(t, n); end if;
    end loop;

    foreach t in array tabs loop
      execute format('alter table public.%I enable trigger user', t);
    end loop;

    if dry then raise exception 'apercu' using errcode = 'P0777'; end if;
  exception when sqlstate 'P0777' then
    null;  -- aperçu : tout est annulé, seul le résultat (res) est gardé
  end;

  return res;
end $$;
revoke all on function public.restore_backup(uuid, boolean) from public, anon;
grant execute on function public.restore_backup(uuid, boolean) to authenticated;
