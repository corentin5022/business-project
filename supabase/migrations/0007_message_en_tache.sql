-- =====================================================================
-- 0007 : « message → tâche » : fonctionne aussi pour le message d'un autre membre
--        (un membre ne peut modifier que ses propres messages, d'où cette fonction)
-- =====================================================================
create or replace function public.create_task_from_message(p_message uuid, p_project uuid, p_title text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_body text; v_task uuid;
begin
  if not public.can_access_message(p_message) or not public.can_access_project(p_project) then
    raise exception 'Accès refusé';
  end if;
  select body into v_body from public.messages where id = p_message;
  insert into public.tasks (project_id, title, description, created_by)
    values (p_project, left(trim(p_title), 200), v_body, auth.uid()) returning id into v_task;
  update public.messages set task_id = v_task where id = p_message;
  return v_task;
end $$;
revoke execute on function public.create_task_from_message(uuid, uuid, text) from public, anon;
grant  execute on function public.create_task_from_message(uuid, uuid, text) to authenticated;
