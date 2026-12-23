-- =====================================================================
-- 0030 : pastilles « nouveautés non vues » par section
--   Une date de dernière visite par personne et par section (valable sur tous ses appareils).
--   Le chat garde son propre compteur (channel_unread, migration 0006).
-- =====================================================================

create table if not exists public.section_seen (
  user_id uuid not null references auth.users(id) on delete cascade,
  section text not null check (section in ('actualite', 'taches', 'calendrier', 'idees', 'fichiers', 'notes', 'equipe')),
  seen_at timestamptz not null default now(),
  primary key (user_id, section)
);
alter table public.section_seen enable row level security;
revoke all on public.section_seen from anon, authenticated;
grant select on public.section_seen to authenticated; -- lecture seule : sert au temps réel entre appareils
drop policy if exists section_seen_read on public.section_seen;
create policy section_seen_read on public.section_seen for select to authenticated using (user_id = auth.uid());

-- Pour savoir qu'une attribution est nouvelle, et qu'elle ne vient pas de soi-même.
alter table public.task_assignees add column if not exists created_at timestamptz default now();
alter table public.task_assignees add column if not exists assigned_by uuid default auth.uid();

-- Ce qui existait avant la mise en place est considéré comme déjà vu.
insert into public.section_seen (user_id, section)
select distinct m.user_id, s from public.workspace_members m
cross join unnest(array['actualite', 'taches', 'calendrier', 'idees', 'fichiers', 'notes', 'equipe']) s
on conflict do nothing;

create or replace function public.section_unread()
returns table (section text, unread bigint) language sql security definer stable set search_path = public as $$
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
    when 'fichiers' then -- les pièces jointes du chat sont déjà comptées avec les messages
      (select count(*) from public.files f where f.workspace_id = me.workspace_id and f.message_id is null
         and f.uploaded_by is distinct from auth.uid() and f.created_at > me.since)
    when 'notes' then -- nouvelles ou modifiées par quelqu'un d'autre
      (select count(*) from public.notes n where n.workspace_id = me.workspace_id
         and coalesce(n.updated_by, n.created_by) is distinct from auth.uid() and n.updated_at > me.since)
    else
      (select count(*) from public.workspace_members m where m.workspace_id = me.workspace_id
         and m.user_id <> auth.uid() and m.created_at > me.since)
  end
  from me;
$$;

create or replace function public.mark_section_seen(p_section text)
returns void language sql security definer set search_path = public as $$
  insert into public.section_seen (user_id, section, seen_at) values (auth.uid(), p_section, now())
  on conflict (user_id, section) do update set seen_at = now();
$$;

revoke execute on function public.section_unread() from public, anon;
revoke execute on function public.mark_section_seen(text) from public, anon;
grant execute on function public.section_unread() to authenticated;
grant execute on function public.mark_section_seen(text) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'section_seen') then
    alter publication supabase_realtime add table public.section_seen;
  end if;
end $$;
