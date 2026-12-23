-- =====================================================================
-- 0031 : étiquettes « Nouveau » et « Vu par »
--   section_unread renvoie aussi la date de dernière visite (« since »).
--   mark_channel_read renvoie la date de lecture précédente (pour le repère « Nouveaux messages »).
--   channel_readers : jusqu'où chaque membre a lu une discussion.
--   Les anciennes versions de l'appli continuent de fonctionner (elles ignorent ces ajouts).
-- =====================================================================

drop function if exists public.section_unread();
create function public.section_unread()
returns table (section text, unread bigint, since timestamptz) language sql security definer stable set search_path = public as $$
  with me as (
    select m.workspace_id, s.section, coalesce(v.seen_at, m.created_at) as since
    from public.workspace_members m
    cross join unnest(array['actualite', 'taches', 'calendrier', 'idees', 'fichiers', 'notes', 'equipe']) as s(section)
    left join public.section_seen v on v.user_id = m.user_id and v.section = s.section
    where m.user_id = auth.uid()
  )
  select me.section, case me.section
    when 'actualite' then
      (select count(*) from public.posts p where p.workspace_id = me.workspace_id
         and p.author_id is distinct from auth.uid() and p.created_at > me.since)
      + (select count(*) from public.post_comments c join public.posts p on p.id = c.post_id
         where p.workspace_id = me.workspace_id and c.author_id is distinct from auth.uid() and c.created_at > me.since)
    when 'taches' then
      (select count(*) from public.task_assignees a
         join public.tasks t on t.id = a.task_id join public.projects p on p.id = t.project_id
         where p.workspace_id = me.workspace_id and a.user_id = auth.uid() and a.done_at is null and t.status <> 'done'
         and a.assigned_by is distinct from auth.uid() and a.created_at > me.since)
    when 'calendrier' then
      (select count(*) from public.calendar_events e where e.workspace_id = me.workspace_id
         and e.created_by is distinct from auth.uid() and e.created_at > me.since)
    when 'idees' then
      (select count(*) from public.ideas i where i.workspace_id = me.workspace_id
         and i.created_by is distinct from auth.uid() and i.created_at > me.since)
    when 'fichiers' then
      (select count(*) from public.files f where f.workspace_id = me.workspace_id and f.message_id is null
         and f.uploaded_by is distinct from auth.uid() and f.created_at > me.since)
    when 'notes' then
      (select count(*) from public.notes n where n.workspace_id = me.workspace_id
         and coalesce(n.updated_by, n.created_by) is distinct from auth.uid() and n.updated_at > me.since)
    else
      (select count(*) from public.workspace_members m where m.workspace_id = me.workspace_id
         and m.user_id <> auth.uid() and m.created_at > me.since)
  end, me.since
  from me;
$$;
revoke execute on function public.section_unread() from public, anon;
grant execute on function public.section_unread() to authenticated;

drop function if exists public.mark_channel_read(uuid);
create function public.mark_channel_read(p_channel uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare previous timestamptz;
begin
  if not public.can_access_channel(p_channel) then return null; end if;
  select coalesce(f.last_read_at, m.created_at) into previous
  from public.channels c
  join public.workspace_members m on m.workspace_id = c.workspace_id and m.user_id = auth.uid()
  left join public.channel_follows f on f.channel_id = c.id and f.user_id = auth.uid()
  where c.id = p_channel;
  insert into public.channel_follows (channel_id, user_id, following, last_read_at)
  values (p_channel, auth.uid(), false, now())
  on conflict (channel_id, user_id) do update set last_read_at = now();
  return previous;
end $$;
revoke execute on function public.mark_channel_read(uuid) from public, anon;
grant execute on function public.mark_channel_read(uuid) to authenticated;

create or replace function public.channel_readers(p_channel uuid)
returns table (user_id uuid, last_read_at timestamptz) language sql security definer stable set search_path = public as $$
  select f.user_id, f.last_read_at
  from public.channel_follows f
  join public.channels c on c.id = f.channel_id
  join public.workspace_members m on m.workspace_id = c.workspace_id and m.user_id = f.user_id
  where f.channel_id = p_channel and public.can_access_channel(p_channel);
$$;
revoke execute on function public.channel_readers(uuid) from public, anon;
grant execute on function public.channel_readers(uuid) to authenticated;
