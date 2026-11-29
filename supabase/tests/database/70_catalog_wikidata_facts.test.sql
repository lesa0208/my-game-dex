-- Catalog data completion: public.get_game_wikidata_facts (migration 20270101100000), the stored
-- Wikidata developers, publishers and genres (item ids) of published games, for the app server.
-- Synthetic data.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create function pg_temp.g(p_slug text) returns uuid language sql stable as $$ select id from public.games where slug = p_slug $$;
create function pg_temp.facts(p_slug text) returns jsonb language sql stable as $$
  select to_jsonb(f) - 'game_id' from public.get_game_wikidata_facts(array[pg_temp.g(p_slug)]) f $$;

-- Wikidata's clearance is an operator step (cleared on the demo and the pilot); recorded here, inside the test's transaction.
select private.record_provider_clearance('wikidata', true, 'https://www.wikidata.org/wiki/Wikidata:Licensing', repeat('3', 64), 'Wikidata facts test basis');
insert into public.games (slug, title, sort_title, kind, status, first_release_date, first_release_precision, verified_at) values
  ('zqw-alpha', 'Zqw Alpha', 'Zqw Alpha', 'game', 'published', '1991-01-01', 'year', now()),
  ('zqw-beta', 'Zqw Beta', 'Zqw Beta', 'game', 'published', '1992-01-01', 'year', now()),
  ('zqw-hidden', 'Zqw Hidden', 'Zqw Hidden', 'game', 'under_review', '1993-01-01', 'year', null),
  ('zqw-bare', 'Zqw Bare', 'Zqw Bare', 'game', 'published', '1994-01-01', 'year', now()),
  ('zqw-unlinked', 'Zqw Unlinked', 'Zqw Unlinked', 'game', 'published', '1995-01-01', 'year', now());
insert into private.import_runs (provider_code, platform_id, source_name, source_sha256, source_fetched_at, status, reason, finished_at)
select 'wikidata', p.id, 'zqw.json', repeat('d', 64), now(), 'completed', 'wikidata facts test', now() from public.platforms p where p.slug = 'snes';
create function pg_temp.record(p_slug text, p_item text, p_status text, p_source jsonb, p_at timestamptz) returns void language sql as $$
  insert into private.provider_records (provider_code, entity_type, external_id, payload, payload_sha256, import_run_id, status, matched_game_id, created_at)
  values ('wikidata', 'game', p_item, jsonb_build_object('title', p_slug, 'source', p_source), encode(sha256(convert_to(p_slug || p_status || p_at::text, 'UTF8')), 'hex'),
    (select id from private.import_runs where source_name = 'zqw.json'), p_status::public.provider_record_status, pg_temp.g(p_slug), p_at) $$;

-- Alpha: an older promoted record, then a newer matched one (the newer is read); junk and repeats dropped.
select pg_temp.record('zqw-alpha', 'Q9100001', 'promoted', '{"developers": ["Q1"], "publishers": ["Q2"], "genres": ["Q3"]}', now() - interval '2 days');
select pg_temp.record('zqw-alpha', 'Q9100001', 'matched',
  '{"developers": ["Q11", "Q11", "not-an-id", "Q0", 5, "Q12"], "publishers": ["Q21"], "genres": ["Q31", "Q32", "Q33", "Q34", "Q35", "Q36", "Q37", "Q38", "Q39", "Q40", "Q41", "Q42", "Q43", "Q44"]}', now() - interval '1 day');
-- Beta: its own facts; a held record for it is ignored.
select pg_temp.record('zqw-beta', 'Q9100002', 'promoted', '{"developers": ["Q51"], "genres": ["Q53"]}', now() - interval '2 days');
select pg_temp.record('zqw-beta', 'Q9100002', 'needs_review', '{"developers": ["Q99"], "publishers": ["Q99"], "genres": ["Q99"]}', now());
select pg_temp.record('zqw-hidden', 'Q9100003', 'promoted', '{"developers": ["Q61"]}', now());
select pg_temp.record('zqw-bare', 'Q9100004', 'promoted', '{"developers": "Q71"}', now());
select pg_temp.record('zqw-unlinked', 'Q9100005', 'promoted', '{"developers": ["Q81"]}', now());
insert into private.external_references (provider_code, external_id, game_id)
select 'wikidata', 'Q910000' || n, pg_temp.g(s) from (values ('zqw-alpha', 1), ('zqw-beta', 2), ('zqw-hidden', 3), ('zqw-bare', 4)) v(s, n);

-- 1. The newest promoted or matched record of the game, its ids only.
select is(pg_temp.facts('zqw-alpha') ->> 'wikidata_id', 'Q9100001', 'the game''s Wikidata item');
select is(pg_temp.facts('zqw-alpha') -> 'developers', '["Q11", "Q12"]'::jsonb, 'developers: valid item ids only, each once, in order, from the newest record');
select is(pg_temp.facts('zqw-alpha') -> 'publishers', '["Q21"]'::jsonb, 'publishers from the same record');
select is(jsonb_array_length(pg_temp.facts('zqw-alpha') -> 'genres'), 12, 'at most 12 genres');

-- 2. Each game reads its own record only; a held record is never read.
select is(pg_temp.facts('zqw-beta'), '{"wikidata_id": "Q9100002", "developers": ["Q51"], "publishers": [], "genres": ["Q53"]}'::jsonb,
  'another game''s facts are its own; a missing field is empty, never borrowed; a held record is ignored');
select is((select count(*)::int from public.get_game_wikidata_facts(array[pg_temp.g('zqw-alpha'), pg_temp.g('zqw-beta')])), 2, 'one row per game');

-- 3. Published, linked games only; malformed lists are empty, never guessed.
select is(pg_temp.facts('zqw-hidden'), null, 'an unpublished game has no facts');
select is(pg_temp.facts('zqw-unlinked'), null, 'a game not linked to the item has no facts');
select is(pg_temp.facts('zqw-bare') -> 'developers', '[]'::jsonb, 'a list that isn''t a list is empty');
select is((select count(*)::int from public.get_game_wikidata_facts(array[]::uuid[])), 0, 'no games, no rows');

-- 4. Withdrawing Wikidata's clearance hides the facts.
update private.external_providers set commercial_use_cleared = false where code = 'wikidata';
select is(pg_temp.facts('zqw-alpha'), null, 'not shown while Wikidata isn''t cleared');
update private.external_providers set commercial_use_cleared = true where code = 'wikidata';

-- 5. The app server only.
select is((select string_agg(r, ',' order by r) from unnest(array['anon', 'authenticated', 'service_role', 'catalog_importer']) r
  where has_function_privilege(r, 'public.get_game_wikidata_facts(uuid[])', 'execute')), 'service_role', 'only service_role may call the read');
select is((select string_agg(r, ',' order by r) from unnest(array['anon', 'authenticated', 'service_role', 'catalog_importer']) r
  where has_function_privilege(r, 'private.wikidata_item_list(jsonb,integer)', 'execute')), null, 'the helper is callable by none of them');
select ok((select prosecdef from pg_proc where oid = 'public.get_game_wikidata_facts(uuid[])'::regprocedure), 'security definer, with an empty search_path');

select * from finish();
rollback;
