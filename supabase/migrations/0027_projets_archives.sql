-- =====================================================================
-- 0027 : archiver un projet (caché des listes, rappels coupés, rien n'est supprimé)
-- =====================================================================

alter table public.projects add column if not exists archived_at timestamptz;
grant update (archived_at) on public.projects to authenticated;

-- Plus de rappels ni de récapitulatif pour les tâches d'un projet archivé (mêmes fonctions qu'en 0005).
create or replace function public.generate_reminders()
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_kind text;
  v_label text;
  v_inserted int;
  paris_now timestamp := now() at time zone 'Europe/Paris';
begin
  for r in
    select t.id as task_id, t.title, t.project_id, t.due_at, t.created_at, a.user_id
    from public.tasks t
    join public.projects pr on pr.id = t.project_id and pr.archived_at is null
    join public.task_assignees a on a.task_id = t.id
    where t.status <> 'done' and t.due_at is not null and t.due_at > now()
      and t.due_at < now() + interval '7 days 1 hour'
  loop
    v_kind := null;
    if (r.due_at at time zone 'Europe/Paris')::date = paris_now::date and extract(hour from paris_now) >= 8 then
      v_kind := 'reminder_day_of'; v_label := 'est à rendre aujourd''hui';
    elsif r.due_at <= now() + interval '48 hours' and r.created_at <= r.due_at - interval '48 hours' then
      v_kind := 'reminder_48h';   v_label := 'est à rendre dans moins de 48 h';
    elsif r.due_at > now() + interval '48 hours' and r.created_at <= r.due_at - interval '7 days' then
      v_kind := 'reminder_7d';    v_label := 'est à rendre dans moins de 7 jours';
    end if;
    continue when v_kind is null;

    insert into public.reminder_log (task_id, user_id, kind, due_at)
      values (r.task_id, r.user_id, v_kind, r.due_at) on conflict do nothing;
    get diagnostics v_inserted = row_count;
    if v_inserted > 0 then
      perform public.notify(r.user_id, v_kind, 'Rappel : ' || r.title,
        '« ' || r.title || ' » ' || v_label || ' (' || to_char(r.due_at at time zone 'Europe/Paris', 'DD/MM/YYYY "à" HH24:MI') || ')',
        '/projets/' || r.project_id || '?tache=' || r.task_id, 'task', r.task_id, null);
    end if;
  end loop;
end $$;
revoke execute on function public.generate_reminders() from public, anon, authenticated;

create or replace function public.generate_daily_digest()
returns void language plpgsql security definer set search_path = public as $$
declare
  r record; v_lines text; v_count int;
  paris_now timestamp := now() at time zone 'Europe/Paris';
begin
  if extract(hour from paris_now) <> 7 then return; end if;
  for r in select user_id from public.notification_preferences where type = 'daily_digest' and (email or push or in_app) loop
    select count(*), string_agg('• ' || title || ' — ' || to_char(due_at at time zone 'Europe/Paris', 'DD/MM HH24:MI'), E'\n' order by due_at)
      into v_count, v_lines
      from (select t.title, t.due_at from public.tasks t
            join public.projects pr on pr.id = t.project_id and pr.archived_at is null
            join public.task_assignees a on a.task_id = t.id and a.user_id = r.user_id
            where t.status <> 'done' and t.due_at is not null
              and t.due_at between now() and now() + interval '7 days'
            order by t.due_at limit 15) x;
    if v_count > 0 and not exists (
        select 1 from public.notifications n where n.user_id = r.user_id and n.type = 'daily_digest'
          and (n.created_at at time zone 'Europe/Paris')::date = paris_now::date) then
      perform public.notify(r.user_id, 'daily_digest', 'Tes tâches de la semaine', v_lines, '/mes-taches', null, null, null);
    end if;
  end loop;
end $$;
revoke execute on function public.generate_daily_digest() from public, anon, authenticated;
