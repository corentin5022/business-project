-- Fonction minuscule appelée toutes les 3 jours par la GitHub Action « Garder Supabase actif ».
-- Elle ne lit aucune donnée : elle renvoie seulement l'heure du serveur.
create or replace function public.keep_alive() returns timestamptz
language sql stable security invoker set search_path = public as $$ select now() $$;

grant execute on function public.keep_alive() to anon, authenticated;
