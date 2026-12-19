-- =====================================================================
-- 0011 : recherche globale (français) : messages, tâches, fichiers, notes, liens Canva
-- search_all() s'exécute avec les droits de l'appelant : la sécurité (RLS) s'applique,
-- on ne trouve donc que ce que l'on a le droit de voir.
-- =====================================================================
alter table public.tasks    add column if not exists fts tsvector
  generated always as (to_tsvector('french', coalesce(title, '') || ' ' || coalesce(description, ''))) stored;
alter table public.messages add column if not exists fts tsvector
  generated always as (to_tsvector('french', coalesce(body, ''))) stored;
alter table public.files    add column if not exists fts tsvector
  generated always as (to_tsvector('french', replace(replace(replace(coalesce(name, ''), '_', ' '), '.', ' '), '-', ' '))) stored;

create index if not exists tasks_fts_idx    on public.tasks    using gin (fts);
create index if not exists messages_fts_idx on public.messages using gin (fts);
create index if not exists files_fts_idx    on public.files    using gin (fts);

-- Transforme « rapp fin » en requête « rapp:* & fin:* » (recherche par début de mot, tolérante aux symboles).
create or replace function public.search_query(q text)
returns tsquery language plpgsql immutable as $$
declare parts text[]; w text; out_parts text[] := '{}';
begin
  foreach w in array regexp_split_to_array(trim(coalesce(q, '')), '\s+') loop
    w := regexp_replace(w, '[^[:alnum:]àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ]', '', 'g');
    if length(w) > 0 then out_parts := out_parts || (w || ':*'); end if;
  end loop;
  if array_length(out_parts, 1) is null then return null; end if;
  return to_tsquery('french', array_to_string(out_parts, ' & '));
end $$;

create or replace function public.search_all(p_query text)
returns table (kind text, id uuid, title text, snippet text, project_id uuid, channel_id uuid, task_id uuid, created_at timestamptz, rank real)
language plpgsql stable security invoker set search_path = public as $$
declare tq tsquery := public.search_query(p_query);
        hl text := 'StartSel=<<, StopSel=>>, MaxWords=24, MinWords=8, MaxFragments=1';
begin
  if tq is null or length(trim(p_query)) < 2 then return; end if;
  return query
  select * from (
    (select 'task'::text, t.id, t.title, ts_headline('french', coalesce(nullif(t.description, ''), t.title), tq, hl),
            t.project_id, null::uuid, t.id, t.created_at, ts_rank(t.fts, tq)
       from tasks t where t.fts @@ tq order by 9 desc limit 15)
    union all
    (select 'message'::text, m.id, left(m.body, 80), ts_headline('french', m.body, tq, hl),
            null::uuid, m.channel_id, m.task_id, m.created_at, ts_rank(m.fts, tq)
       from messages m where m.fts @@ tq order by 9 desc, m.created_at desc limit 15)
    union all
    (select 'file'::text, f.id, f.name, ''::text, f.project_id, null::uuid, f.task_id, f.created_at, ts_rank(f.fts, tq)
       from files f where f.fts @@ tq or f.name ilike '%' || replace(replace(trim(p_query), '%', ''), '_', '\_') || '%'
       order by 9 desc limit 15)
    union all
    (select 'note'::text, n.id, n.title, ts_headline('french', coalesce(nullif(n.text_content, ''), n.title), tq, hl),
            n.project_id, null::uuid, null::uuid, n.updated_at, ts_rank(n.fts, tq)
       from notes n where n.fts @@ tq order by 9 desc limit 15)
    union all
    (select 'canva'::text, c.id, c.title, ''::text, c.project_id, null::uuid, c.task_id, c.created_at, ts_rank(c.fts, tq)
       from canva_links c where c.fts @@ tq order by 9 desc limit 15)
  ) r;
end $$;

revoke all on function public.search_query(text) from public, anon;
revoke all on function public.search_all(text)   from public, anon;
grant execute on function public.search_query(text) to authenticated;
grant execute on function public.search_all(text)   to authenticated;
