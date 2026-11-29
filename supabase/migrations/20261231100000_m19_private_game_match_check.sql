-- M19 Phase 4: the monthly check of private games for a catalog game they may be.
--
-- Design: docs/architecture/private-games-discovery-m19.md (section 5, Phase 4 as built).
--
-- - What it checks: the owner's private games (every one is unlinked: Phase 3's link removes
--   it), each at most once every 30 days, and again at once after its title, platform or
--   Wikidata item changes, or if the game it suggested is no longer a published game on its
--   platform. Run on the owner's own visit (the app asks after My Collection loads); there is no
--   scheduler, and none is needed while suggestions are shown only on the owner's own pages.
-- - How it matches: in the database only, with the catalog's own records. No provider is asked,
--   so nothing about the collector or their copies leaves the database.
--     'wikidata': the published game carrying the private game's Wikidata item, published on its
--                 platform (the catalog's external references, as catalog_games_for_wikidata);
--     'title':    otherwise, published games on its platform with exactly its title (any letter
--                 case): uncertain, and named only when there is exactly one.
-- - What it stores: one suggestion per private game (three columns), replaced by each check, so
--   repeated checks never add another. Nothing else is written: no copy, catalog record,
--   notification or task. Linking still needs the owner's confirmation (Phase 3).
-- - Owner-only, as the rest of the row (RLS and the existing select grant); no client writes.
--
-- Rollback: supabase/rollbacks/20261231100000_m19_private_game_match_check.rollback.sql.

alter table public.private_games
  add column catalog_checked_at timestamptz,
  add column catalog_match_game_id uuid references public.games (id) on delete set null,
  add column catalog_match_kind text,
  add constraint private_games_catalog_match check (
    (catalog_match_kind is null and catalog_match_game_id is null)
    or (catalog_match_kind = 'wikidata' and catalog_match_game_id is not null)
    or catalog_match_kind = 'title');

create index private_games_catalog_match_idx on public.private_games (catalog_match_game_id) where catalog_match_game_id is not null;

-- A changed title, platform or Wikidata item is checked again on the next visit.
create function private.reset_private_game_match()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.catalog_checked_at := null;
  new.catalog_match_game_id := null;
  new.catalog_match_kind := null;
  return new;
end;
$$;

create trigger reset_private_game_match
  before update of title, platform_id, wikidata_id on public.private_games
  for each row when ((new.title, new.platform_id, new.wikidata_id) is distinct from (old.title, old.platform_id, old.wikidata_id))
  execute function private.reset_private_game_match();

revoke all on function private.reset_private_game_match() from public, anon, authenticated, service_role;

-- Checks up to p_limit (1-100) of the caller's private games that are due, oldest check first.
-- Returns {checked, matches, changed}: how many were checked, how many have a suggestion now,
-- and how many suggestions changed. Nothing due: all zero.
-- Errors: 42501 'not permitted' (signed out, or not a live session); 22023 'invalid limit'.
create function public.check_my_private_game_matches(p_limit integer default 25)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_game public.private_games;
  v_kind text;
  v_match uuid;
  v_titles integer;
  v_checked integer := 0;
  v_matches integer := 0;
  v_changed integer := 0;
begin
  if v_me is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'invalid limit' using errcode = '22023';
  end if;

  for v_game in
    select * from public.private_games g
    where g.owner_id = v_me
      and (g.catalog_checked_at is null
           or g.catalog_checked_at < pg_catalog.now() - interval '30 days'
           -- A suggestion that went stale (unpublished, merged, gone from the platform) is checked again.
           or (g.catalog_match_game_id is not null and not exists (
                 select 1 from public.games x join public.game_platforms gp on gp.game_id = x.id
                 where x.id = g.catalog_match_game_id and x.status = 'published' and gp.platform_id = g.platform_id and gp.status = 'published')))
    order by g.catalog_checked_at nulls first, g.id
    limit p_limit
    for update skip locked
  loop
    v_kind := null;
    v_match := null;
    if v_game.wikidata_id is not null then
      select x.id into v_match
      from private.external_references xr
      join public.games x on x.id = xr.game_id
      where xr.provider_code = 'wikidata' and xr.entity_type = 'game' and xr.external_id = v_game.wikidata_id and x.status = 'published'
        and exists (select 1 from public.game_platforms gp where gp.game_id = x.id and gp.platform_id = v_game.platform_id and gp.status = 'published')
      order by x.id
      limit 1;
      if v_match is not null then
        v_kind := 'wikidata';
      end if;
    end if;
    if v_kind is null then
      select pg_catalog.count(*)::integer, pg_catalog.min(x.id::text)::uuid into v_titles, v_match
      from public.games x
      where x.status = 'published' and pg_catalog.lower(x.title) = pg_catalog.lower(v_game.title)
        and exists (select 1 from public.game_platforms gp where gp.game_id = x.id and gp.platform_id = v_game.platform_id and gp.status = 'published');
      if v_titles > 0 then
        v_kind := 'title';
        -- Several games with the title: uncertain which, so none is named.
        if v_titles > 1 then
          v_match := null;
        end if;
      else
        v_match := null;
      end if;
    end if;

    if (v_kind, v_match) is distinct from (v_game.catalog_match_kind, v_game.catalog_match_game_id) then
      v_changed := v_changed + 1;
    end if;
    update public.private_games g
    set catalog_checked_at = pg_catalog.now(), catalog_match_kind = v_kind, catalog_match_game_id = v_match
    where g.id = v_game.id;
    v_checked := v_checked + 1;
    if v_kind is not null then
      v_matches := v_matches + 1;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object('checked', v_checked, 'matches', v_matches, 'changed', v_changed);
end;
$$;

revoke all on function public.check_my_private_game_matches(integer) from public, anon, authenticated, service_role;
grant execute on function public.check_my_private_game_matches(integer) to authenticated;
