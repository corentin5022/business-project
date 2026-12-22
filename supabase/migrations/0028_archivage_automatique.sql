-- =====================================================================
-- 0028 : archivage automatique des projets finis
--   Règle : au moins une tâche, toutes terminées, ET date de rendu passée depuis 14 jours.
--   Rien n'est supprimé ni compressé. Un projet désarchivé à la main n'est plus réarchivé
--   tout seul, sauf si on change sa date de rendu.
-- =====================================================================

alter table public.projects add column if not exists keep_active boolean not null default false;

create or replace function public.trg_project_keep_active() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.end_date is distinct from old.end_date then
    new.keep_active := false;                                  -- nouvelle date : la règle s'applique de nouveau
  elsif old.archived_at is not null and new.archived_at is null then
    new.keep_active := true;                                   -- désarchivé à la main : on respecte ce choix
  end if;
  return new;
end $$;
drop trigger if exists project_keep_active on public.projects;
create trigger project_keep_active before update of archived_at, end_date on public.projects
  for each row execute function public.trg_project_keep_active();
revoke execute on function public.trg_project_keep_active() from public, anon, authenticated;

create or replace function public.auto_archive_projects() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.projects p set archived_at = now()
  where p.archived_at is null
    and not p.keep_active
    and p.end_date <= (now() at time zone 'Europe/Paris')::date - 14
    and exists (select 1 from public.tasks t where t.project_id = p.id)
    and not exists (select 1 from public.tasks t where t.project_id = p.id and t.status <> 'done');
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.auto_archive_projects() from public, anon, authenticated;

-- chaque nuit
select cron.unschedule(jobid) from cron.job where jobname = 'bp-auto-archive';
select cron.schedule('bp-auto-archive', '30 3 * * *', $$select public.auto_archive_projects()$$);
