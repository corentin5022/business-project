-- Chaque personne assignée coche SA part d'une tâche : on sait qui l'a faite, quand, et comment (note facultative).
alter table public.task_assignees add column if not exists done_at timestamptz;
alter table public.task_assignees add column if not exists done_note text not null default '' check (char_length(done_note) <= 500);

-- Garde-fou : seule la personne concernée coche / décoche sa propre part ; l'heure est celle du serveur.
create or replace function public.task_assignee_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.done_at := null; new.done_note := '';
    return new;
  end if;
  if new.done_at is distinct from old.done_at or new.done_note is distinct from old.done_note then
    if auth.uid() is not null and auth.uid() <> new.user_id then
      raise exception 'Seule la personne concernée peut cocher sa part.';
    end if;
    if new.done_at is not null and old.done_at is null then new.done_at := now();
    elsif new.done_at is not null then new.done_at := old.done_at;   -- l'heure initiale ne bouge plus
    else new.done_note := ''; end if;
  end if;
  return new;
end $$;
drop trigger if exists task_assignee_guard on public.task_assignees;
create trigger task_assignee_guard before insert or update on public.task_assignees
  for each row execute function public.task_assignee_guard();

-- Quand tout le monde a fini sa part, la tâche passe en « Terminé » ; si quelqu'un décoche, elle repasse « En cours ».
create or replace function public.task_assignee_progress()
returns trigger language plpgsql security definer set search_path = public as $$
declare total int; fini int;
begin
  if new.done_at is not distinct from old.done_at then return new; end if;
  select count(*), count(done_at) into total, fini from public.task_assignees where task_id = new.task_id;
  if total > 0 and fini = total then
    update public.tasks set status = 'done' where id = new.task_id and status <> 'done';
  elsif new.done_at is null then
    update public.tasks set status = 'in_progress' where id = new.task_id and status = 'done';
  elsif fini > 0 then
    update public.tasks set status = 'in_progress' where id = new.task_id and status = 'todo';
  end if;
  return new;
end $$;
drop trigger if exists task_assignee_progress on public.task_assignees;
create trigger task_assignee_progress after update of done_at on public.task_assignees
  for each row execute function public.task_assignee_progress();
