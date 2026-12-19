-- =====================================================================
-- 0005 : envoi des e-mails et des notifications push + rappels automatiques de deadline
--   - push_subscriptions : un abonnement par appareil (téléphone, navigateur)
--   - app_settings       : réglages internes (secret partagé entre la base et la fonction d'envoi)
--   - un déclencheur prévient la fonction d'envoi dès qu'une notification e-mail/push est créée
--   - pg_cron : filet de sécurité chaque minute, rappels (7 j / 48 h / jour J 8 h) chaque heure
-- =====================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ---------- abonnements push ----------
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push: tout sur les siens" on public.push_subscriptions;
create policy "push: tout sur les siens" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;

-- ---------- réglages internes (aucun accès depuis l'appli : pas de grant, RLS sans politique) ----------
create table if not exists public.app_settings (key text primary key, value text not null);
alter table public.app_settings enable row level security;
grant select on public.app_settings to service_role;
insert into public.app_settings (key, value)
  values ('deliver_secret', encode(gen_random_bytes(24), 'hex'))
  on conflict (key) do nothing;
insert into public.app_settings (key, value)
  values ('deliver_url', 'https://cfkxhomuhmwwxynxprwx.supabase.co/functions/v1/deliver')
  on conflict (key) do nothing;

-- la fonction d'envoi doit pouvoir lire/écrire les notifications
grant select, update (email_sent_at, push_sent_at) on public.notifications to service_role;
grant select on public.profiles to service_role;
grant select on public.tasks to service_role;

-- ---------- appeler la fonction d'envoi ----------
create or replace function public.kick_delivery()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url     := (select value from public.app_settings where key = 'deliver_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-deliver-secret', (select value from public.app_settings where key = 'deliver_secret')),
    body    := '{}'::jsonb);
exception when others then
  null; -- un échec d'envoi ne doit jamais empêcher la création d'une notification
end $$;
revoke execute on function public.kick_delivery() from public, anon, authenticated;

create or replace function public.trg_kick_delivery()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email or new.push then perform public.kick_delivery(); end if;
  return null;
end $$;
drop trigger if exists notifications_kick_delivery on public.notifications;
create trigger notifications_kick_delivery after insert on public.notifications
  for each row execute function public.trg_kick_delivery();

-- filet de sécurité : relance s'il reste des envois en attente (récents)
create or replace function public.kick_delivery_if_pending()
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.notifications
             where created_at > now() - interval '1 day'
               and ((email and email_sent_at is null) or (push and push_sent_at is null))) then
    perform public.kick_delivery();
  end if;
end $$;
revoke execute on function public.kick_delivery_if_pending() from public, anon, authenticated;

-- ---------- rappels automatiques de deadline ----------
create table if not exists public.reminder_log (
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind    text not null,
  due_at  timestamptz not null,   -- si la deadline change, les rappels repartent
  sent_at timestamptz not null default now(),
  primary key (task_id, user_id, kind, due_at)
);
alter table public.reminder_log enable row level security;  -- aucun accès depuis l'appli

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

-- ---------- récapitulatif quotidien (7 h Paris), seulement pour ceux qui l'ont activé dans leurs préférences ----------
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

-- ---------- planification ----------
select cron.unschedule(jobid) from cron.job where jobname in ('bp-deliver-pending', 'bp-reminders', 'bp-digest');
select cron.schedule('bp-deliver-pending', '* * * * *',  $$select public.kick_delivery_if_pending()$$);
select cron.schedule('bp-reminders',       '5 * * * *',  $$select public.generate_reminders()$$);
select cron.schedule('bp-digest',          '10 * * * *', $$select public.generate_daily_digest()$$);
