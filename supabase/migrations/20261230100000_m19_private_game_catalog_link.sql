-- M19 Phase 3: link a private game to a published catalog game, with the owner's confirmation.
--
-- Design: docs/architecture/private-games-discovery-m19.md (Phase 3).
--
-- Why a migration: the catalog's Wikidata ids (private.external_references) aren't readable by
-- collectors, and a private game's copies can't be given a catalog game by any client function
-- (check_moved_copy_release refuses it). Two functions, no table or policy change:
--
-- - catalog_games_for_wikidata: which published catalog games carry these Wikidata items, and
--   whether each is published on a platform. Only published games; nothing about collectors.
-- - link_private_game_to_catalog: the owner's confirmed link. Every copy of the private game
--   becomes an unidentified copy of the catalog game (the copy's game identity only: no release,
--   edition or variant is chosen), keeping its id and everything recorded on it (region and
--   edition it claims, condition, completeness, pieces, notes, purchase, storage, visibility,
--   history), and the emptied private game is removed. One transaction: all or nothing. The
--   owner confirms exactly how many copies move, as for a platform change.
--
-- Rollback: supabase/rollbacks/20261230100000_m19_private_game_catalog_link.rollback.sql.

-- Published catalog games for up to 10 Wikidata items, with whether each is published on
-- p_platform (null: not asked). Returns a JSON array of {wikidata_id, game_id, slug, title,
-- on_platform}; items no published game carries are left out.
-- Errors: 42501 'not permitted' (signed out, or not a live session).
create function public.catalog_games_for_wikidata(p_ids text[], p_platform uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'wikidata_id', xr.external_id, 'game_id', g.id, 'slug', g.slug, 'title', g.title,
             'on_platform', p_platform is not null and exists (
               select 1 from public.game_platforms gp where gp.game_id = g.id and gp.platform_id = p_platform and gp.status = 'published'))
           order by xr.external_id)
    from private.external_references xr
    join public.games g on g.id = xr.game_id
    where xr.provider_code = 'wikidata' and xr.entity_type = 'game' and g.status = 'published'
      and xr.external_id = any (
        select i from pg_catalog.unnest(p_ids[1:10]) i where i ~ '^Q[1-9][0-9]{0,11}$')), '[]'::jsonb);
end;
$$;

-- Links one of the owner's private games to a published catalog game. p_confirm_copies must be
-- exactly how many copies the game has (what the owner was shown). Returns {item_ids, game_id}.
-- Errors: 42501 'not permitted'; P0001 'account not active', 'private game unavailable' (not
-- one of theirs, or already linked), 'game unavailable' (not published), 'confirm copies'
-- (the count the owner confirmed isn't the game's).
create function public.link_private_game_to_catalog(p_private_game uuid, p_game uuid, p_confirm_copies integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_game public.private_games;
  v_items uuid[];
  v_item uuid;
begin
  if v_me is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if not (select private.is_active_user()) then
    raise exception 'account not active' using errcode = 'P0001';
  end if;
  select * into v_game from public.private_games g where g.id = p_private_game and g.owner_id = v_me for update;
  if not found then
    raise exception 'private game unavailable' using errcode = 'P0001';
  end if;
  perform private.lock_claimable_game(p_game, v_game.platform_id);

  select pg_catalog.array_agg(c.id order by c.id) into v_items
  from (select c.id from public.collection_items c where c.private_game_id = v_game.id order by c.id for update) c;
  if p_confirm_copies is distinct from coalesce(pg_catalog.array_length(v_items, 1), 0) then
    raise exception 'confirm copies' using errcode = 'P0001';
  end if;

  -- One copy at a time, so each history row names the owner as its source.
  foreach v_item in array coalesce(v_items, '{}') loop
    perform pg_catalog.set_config('mgd.copy_identity_change', v_item::text, true);
    update public.collection_items c set claimed_game_id = p_game, private_game_id = null where c.id = v_item;
  end loop;
  perform pg_catalog.set_config('mgd.copy_identity_change', '', true);
  delete from public.private_games g where g.id = v_game.id;
  return pg_catalog.jsonb_build_object('item_ids', pg_catalog.to_jsonb(coalesce(v_items, '{}')), 'game_id', p_game);
end;
$$;

revoke all on function public.catalog_games_for_wikidata(text[], uuid) from public, anon, authenticated, service_role;
revoke all on function public.link_private_game_to_catalog(uuid, uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.catalog_games_for_wikidata(text[], uuid) to authenticated;
grant execute on function public.link_private_game_to_catalog(uuid, uuid, integer) to authenticated;
