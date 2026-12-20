-- 0019 : durcissement après audit de sécurité
--  1. une case « fait » ne peut plus être déplacée vers une autre personne (changement de user_id / task_id)
--  2. les membres ne peuvent modifier que les colonnes utiles (pas id, created_by, workspace_id, drive_folder_id…)
--  3. plus de droits TRUNCATE / TRIGGER / REFERENCES pour les rôles de l'API
--  4. un administrateur peut changer le code d'invitation (pour « fermer la porte » une fois l'équipe au complet)

-- 1. garde-fou des parts individuelles
create or replace function public.task_assignee_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.done_at := null; new.done_note := '';
    return new;
  end if;
  -- si on change la personne ou la tâche, c'est une nouvelle affectation : la case repart à zéro
  if new.user_id is distinct from old.user_id or new.task_id is distinct from old.task_id then
    new.done_at := null; new.done_note := '';
    return new;
  end if;
  if new.done_at is distinct from old.done_at or new.done_note is distinct from old.done_note then
    if auth.uid() is not null and auth.uid() <> new.user_id then
      raise exception 'Seule la personne concernée peut cocher sa part.';
    end if;
    if new.done_at is not null and old.done_at is null then new.done_at := now();
    elsif new.done_at is not null then new.done_at := old.done_at;
    else new.done_note := ''; end if;
  end if;
  return new;
end $$;

-- 2. colonnes modifiables (l'appli n'en utilise pas d'autres ; les fonctions serveur ne sont pas concernées)
revoke update on public.projects from authenticated;
grant update (name, color, description, start_date, end_date) on public.projects to authenticated;

revoke update on public.tasks from authenticated;
grant update (title, description, start_date, due_at, priority, status) on public.tasks to authenticated;

revoke update on public.subtasks from authenticated;
grant update (done, title, position) on public.subtasks to authenticated;

revoke update on public.messages from authenticated;
grant update (body) on public.messages to authenticated;

-- 3. droits inutiles
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

-- 4. changer le code d'invitation
create or replace function public.regenerate_invite_code(ws uuid)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.is_workspace_admin(ws) then
    raise exception 'Seul un administrateur peut changer le code d''invitation.';
  end if;
  c := upper(substr(md5(random()::text || clock_timestamp()::text || ws::text), 1, 8));
  update public.workspaces set invite_code = c where id = ws;
  return c;
end $$;
revoke all on function public.regenerate_invite_code(uuid) from public, anon;
grant execute on function public.regenerate_invite_code(uuid) to authenticated;
