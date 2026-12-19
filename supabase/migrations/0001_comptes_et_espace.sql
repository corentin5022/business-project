-- =====================================================================
-- 0001 : comptes, profils, espace d'équipe, code d'invitation, sécurité (RLS)
-- À coller dans Supabase > SQL Editor > Run. Peut être relancé sans danger.
-- =====================================================================

-- ---------- TABLES ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  first_name  text not null default '',
  last_name   text not null default '',
  avatar_url  text,
  created_at  timestamptz not null default now()
);

create table if not exists public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  invite_code text not null unique
              default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         text not null default 'member' check (role in ('admin', 'member')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

alter table public.profiles          enable row level security;
alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;

-- ---------- FONCTIONS D'AIDE (évitent les boucles infinies dans les règles RLS) ----------
create or replace function public.is_workspace_member(ws uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.workspace_members
                 where workspace_id = ws and user_id = auth.uid());
$$;

create or replace function public.is_workspace_admin(ws uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.workspace_members
                 where workspace_id = ws and user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.shares_workspace_with(other uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.workspace_members a
    join public.workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and b.user_id = other);
$$;

-- ---------- PROFIL CRÉÉ AUTOMATIQUEMENT À L'INSCRIPTION ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, first_name, last_name)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'first_name', ''),
          coalesce(new.raw_user_meta_data->>'last_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- CRÉER / REJOINDRE UN ESPACE (fonctions appelées par l'appli) ----------
create or replace function public.create_workspace(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'Le nom est obligatoire'; end if;
  insert into public.workspaces (name, created_by) values (trim(p_name), auth.uid())
    returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role)
    values (ws, auth.uid(), 'admin');
  return ws;
end $$;

create or replace function public.join_workspace(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  select id into ws from public.workspaces where invite_code = upper(trim(coalesce(p_code, '')));
  if ws is null then raise exception 'Code d''invitation invalide'; end if;
  insert into public.workspace_members (workspace_id, user_id, role)
    values (ws, auth.uid(), 'member')
    on conflict do nothing;
  return ws;
end $$;

-- ---------- RÈGLES RLS ----------
drop policy if exists "profiles: lecture" on public.profiles;
create policy "profiles: lecture" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_workspace_with(id));

drop policy if exists "profiles: modifier le sien" on public.profiles;
create policy "profiles: modifier le sien" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "workspaces: lecture membres" on public.workspaces;
create policy "workspaces: lecture membres" on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));

drop policy if exists "workspaces: modification admin" on public.workspaces;
create policy "workspaces: modification admin" on public.workspaces for update to authenticated
  using (public.is_workspace_admin(id)) with check (public.is_workspace_admin(id));

drop policy if exists "membres: lecture" on public.workspace_members;
create policy "membres: lecture" on public.workspace_members for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "membres: changer un rôle (admin)" on public.workspace_members;
create policy "membres: changer un rôle (admin)" on public.workspace_members for update to authenticated
  using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));

drop policy if exists "membres: retirer (admin) ou quitter" on public.workspace_members;
create policy "membres: retirer (admin) ou quitter" on public.workspace_members for delete to authenticated
  using (public.is_workspace_admin(workspace_id) or user_id = auth.uid());

-- ---------- DROITS D'ACCÈS (l'API n'expose rien par défaut) ----------
grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant update (first_name, last_name, avatar_url) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name) on public.workspaces to authenticated;
grant select, delete on public.workspace_members to authenticated;
grant update (role) on public.workspace_members to authenticated;

revoke execute on function public.is_workspace_member(uuid)   from public, anon;
revoke execute on function public.is_workspace_admin(uuid)    from public, anon;
revoke execute on function public.shares_workspace_with(uuid) from public, anon;
revoke execute on function public.handle_new_user()           from public, anon, authenticated;
revoke execute on function public.create_workspace(text)      from public, anon;
revoke execute on function public.join_workspace(text)        from public, anon;
grant execute on function public.is_workspace_member(uuid)   to authenticated;
grant execute on function public.is_workspace_admin(uuid)    to authenticated;
grant execute on function public.shares_workspace_with(uuid) to authenticated;
grant execute on function public.create_workspace(text)      to authenticated;
grant execute on function public.join_workspace(text)        to authenticated;

-- ---------- PHOTOS DE PROFIL (Supabase Storage) ----------
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
  on conflict (id) do nothing;

drop policy if exists "avatars: lecture" on storage.objects;
create policy "avatars: lecture" on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "avatars: envoi dans son dossier" on storage.objects;
create policy "avatars: envoi dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: remplacer le sien" on storage.objects;
create policy "avatars: remplacer le sien" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: supprimer le sien" on storage.objects;
create policy "avatars: supprimer le sien" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
