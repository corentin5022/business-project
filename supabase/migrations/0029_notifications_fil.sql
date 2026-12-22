-- =====================================================================
-- 0029 : prévenir l'équipe des publications et des commentaires du fil
--   Cloche, bureau et téléphone par défaut ; pas d'e-mail. Réglable dans les préférences.
--   (La restauration d'une sauvegarde désactive les déclencheurs : elle ne notifie personne.)
-- =====================================================================

create or replace function public.trg_notify_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; who text; extrait text;
begin
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = new.author_id;
  extrait := left(coalesce(nullif(btrim(new.body), ''), new.link_name, case when new.file_id is not null then 'Une photo ou un fichier' else new.url end, ''), 140);
  for r in select user_id from public.workspace_members where workspace_id = new.workspace_id and user_id <> new.author_id loop
    perform public.notify(r.user_id, 'feed_post', coalesce(who, 'Quelqu''un') || ' a publié dans l''Actualité', extrait, '/actualite', 'post', new.id, new.author_id);
  end loop;
  return new;
end $$;
drop trigger if exists notify_post on public.posts;
create trigger notify_post after insert on public.posts for each row execute function public.trg_notify_post();

create or replace function public.trg_notify_post_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; p public.posts%rowtype; who text;
begin
  select * into p from public.posts where id = new.post_id;
  select coalesce(nullif(first_name, ''), 'Quelqu''un') into who from public.profiles where id = new.author_id;
  -- l'auteur de la publication et ceux qui l'ont déjà commentée, tant qu'ils sont dans l'espace
  for r in
    select m.user_id from public.workspace_members m
    where m.workspace_id = p.workspace_id and m.user_id <> new.author_id
      and (m.user_id = p.author_id or exists (select 1 from public.post_comments c where c.post_id = p.id and c.author_id = m.user_id))
  loop
    perform public.notify(r.user_id, 'feed_comment',
      coalesce(who, 'Quelqu''un') || case when r.user_id = p.author_id then ' a commenté ta publication' else ' a aussi commenté une publication' end,
      left(new.body, 140), '/actualite', 'post', p.id, new.author_id);
  end loop;
  return new;
end $$;
drop trigger if exists notify_post_comment on public.post_comments;
create trigger notify_post_comment after insert on public.post_comments for each row execute function public.trg_notify_post_comment();

revoke execute on function public.trg_notify_post() from public, anon, authenticated;
revoke execute on function public.trg_notify_post_comment() from public, anon, authenticated;
