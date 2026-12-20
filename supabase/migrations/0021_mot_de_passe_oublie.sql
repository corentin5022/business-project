-- 0021 : « Mot de passe oublié » — codes à usage unique (8 chiffres, valables 15 min, 5 essais).
-- Table lue/écrite UNIQUEMENT par l'Edge Function « reset-password » (clé service) : RLS activée, aucune politique.
create table if not exists public.password_resets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.password_resets enable row level security;
revoke all on public.password_resets from anon, authenticated;
grant select, insert, update, delete on public.password_resets to service_role;
