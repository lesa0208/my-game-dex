-- Catalog data completion: the Wikidata facts already stored for published games, for Game Details.
--
-- Every published game imported from Wikidata keeps its source record (private.provider_records,
-- provider 'wikidata', status promoted or matched), whose payload names the game's developers,
-- publishers and genres as Wikidata item ids (payload -> 'source'). Game Details could not read
-- them: the records are private, and get_game_source_facts is for catalog editors. This read
-- returns only those three id lists (and the item id), for published, unmerged games, so the app
-- server can resolve them into names and show them where IGDB has nothing for that field.
--
-- No table, column or stored label: labels are looked up by the app server (cached). Only ids
-- matching Q<digits> are returned, at most 8 developers, 8 publishers and 12 genres. The record
-- must be matched to this game and the game linked to that Wikidata item: one game's facts never
-- appear on another.
--
-- Grants: service_role only (the app server), as get_game_provider_metadata: no new public API.
-- Wikidata's data is CC0 (cleared for commercial use in private.external_providers); the read
-- still requires that clearance, so withdrawing it hides the facts.

create function private.wikidata_item_list(p_value jsonb, p_limit integer)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case when pg_catalog.jsonb_typeof(p_value) = 'array' then coalesce((
    select pg_catalog.array_agg(e.v order by e.o)
    from (
      select a.v, min(a.o) o from pg_catalog.jsonb_array_elements_text(p_value) with ordinality a(v, o)
      where a.v ~ '^Q[1-9][0-9]{0,11}$' group by a.v order by min(a.o) limit greatest(p_limit, 0)
    ) e
  ), '{}') else '{}' end;
$$;

create function public.get_game_wikidata_facts(p_games uuid[])
returns table (
  game_id uuid,
  wikidata_id text,
  developers text[],
  publishers text[],
  genres text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, x.external_id,
    private.wikidata_item_list(r.payload -> 'source' -> 'developers', 8),
    private.wikidata_item_list(r.payload -> 'source' -> 'publishers', 8),
    private.wikidata_item_list(r.payload -> 'source' -> 'genres', 12)
  from public.games g
  join private.external_references x on x.game_id = g.id and x.entity_type = 'game' and x.provider_code = 'wikidata'
    and x.external_id ~ '^Q[1-9][0-9]{0,11}$'
  join private.external_providers p on p.code = x.provider_code and p.commercial_use_cleared
  join lateral (
    select pr.payload from private.provider_records pr
    where pr.provider_code = 'wikidata' and pr.entity_type = 'game' and pr.external_id = x.external_id
      and pr.status in ('promoted', 'matched') and pr.matched_game_id = g.id
    order by pr.created_at desc limit 1
  ) r on true
  where g.id = any(p_games[1:200]) and g.status = 'published' and g.merged_into_id is null;
$$;

revoke all on function private.wikidata_item_list(jsonb, integer) from public, anon, authenticated, service_role, catalog_importer;
revoke all on function public.get_game_wikidata_facts(uuid[]) from public, anon, authenticated, service_role, catalog_importer;
grant execute on function public.get_game_wikidata_facts(uuid[]) to service_role;
