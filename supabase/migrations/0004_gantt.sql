-- =====================================================================
-- 0004 : Gantt — déplacer / rallonger une tâche (met à jour les dates ET l'historique,
--        marqué « gantt » pour le distinguer d'une modification par formulaire)
-- =====================================================================
create or replace function public.move_task_dates(p_task uuid, p_start date, p_due timestamptz)
returns void language plpgsql set search_path = public as $$
begin
  -- lu par le déclencheur tasks_before_update (valable seulement pour cette transaction)
  perform set_config('app.change_source', 'gantt', true);
  update public.tasks set start_date = p_start, due_at = p_due where id = p_task;
  if not found then
    raise exception 'Tâche introuvable ou accès refusé';
  end if;
end $$;

revoke execute on function public.move_task_dates(uuid, date, timestamptz) from public, anon;
grant  execute on function public.move_task_dates(uuid, date, timestamptz) to authenticated;
