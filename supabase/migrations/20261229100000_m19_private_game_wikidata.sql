-- M19 Phase 2 Wikidata game discovery: a private game can remember the Wikidata item its owner
-- chose for it from "Search other sources", for matching it to a public catalog game later.
--
-- Design: docs/architecture/private-games-discovery-m19.md (`wikidata_id` on private_games).
--
-- - Only the item's id ("Q12345"), nullable. Nothing else from Wikidata is stored on it, and
--   nothing about the collector is sent to Wikidata (the app looks up the title and platform).
-- - It is the owner's choice, not a verified identity: no catalog game, release, candidate or
--   admin task is created, and the game stays private.
-- - Set once, through link_private_game_wikidata, right after the private game is created from
--   a chosen result. It never replaces another id: an existing private game isn't relinked.
-- - Owner-only, like the rest of the row (the existing RLS policy and select grant cover the
--   new column; there is still no client insert or update).
--
-- Rollback: supabase/rollbacks/20261229100000_m19_private_game_wikidata.rollback.sql.

alter table public.private_games
  add column wikidata_id text,
  add constraint private_games_wikidata_id check (wikidata_id ~ '^Q[1-9][0-9]{0,11}$');

-- Records the Wikidata item the owner chose for one of their private games.
-- Returns {changed, private_game_id}: changed false when it already has this id.
-- Errors: 42501 'not permitted'; 22023 'invalid wikidata id'; P0001 'account not active',
-- 'private game unavailable' (not one of theirs), 'already linked' (it has another id).
create function public.link_private_game_wikidata(p_private_game uuid, p_wikidata_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_game public.private_games;
begin
  if v_me is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_wikidata_id is null or p_wikidata_id !~ '^Q[1-9][0-9]{0,11}$' then
    raise exception 'invalid wikidata id' using errcode = '22023';
  end if;
  if not (select private.is_active_user()) then
    raise exception 'account not active' using errcode = 'P0001';
  end if;
  select * into v_game from public.private_games g where g.id = p_private_game and g.owner_id = v_me for update;
  if not found then
    raise exception 'private game unavailable' using errcode = 'P0001';
  end if;
  if v_game.wikidata_id = p_wikidata_id then
    return pg_catalog.jsonb_build_object('changed', false, 'private_game_id', v_game.id);
  end if;
  if v_game.wikidata_id is not null then
    raise exception 'already linked' using errcode = 'P0001';
  end if;
  update public.private_games g set wikidata_id = p_wikidata_id where g.id = v_game.id;
  return pg_catalog.jsonb_build_object('changed', true, 'private_game_id', v_game.id);
end;
$$;

revoke all on function public.link_private_game_wikidata(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.link_private_game_wikidata(uuid, text) to authenticated;
