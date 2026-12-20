-- Emploi du temps synchronisé (lien iCal, ex. NetYpareo).
-- Le lien contient un jeton privé : il n'est lisible QUE par la fonction serveur « schedule »
-- (aucun droit pour les comptes, même administrateurs : l'appli ne le revoit jamais).
create table if not exists public.schedule_feeds (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  label        text not null default 'Emploi du temps',
  url          text not null,
  updated_by   uuid references auth.users(id) on delete set null,
  updated_at   timestamptz not null default now()
);
alter table public.schedule_feeds enable row level security;
revoke all on public.schedule_feeds from anon, authenticated;
grant select, insert, update, delete on public.schedule_feeds to service_role;
