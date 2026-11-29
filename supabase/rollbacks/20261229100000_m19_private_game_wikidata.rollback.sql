-- ROLLBACK for 20261229100000_m19_private_game_wikidata.sql (M19 Phase 2 Wikidata discovery).
--
-- Kept outside supabase/migrations so that the CLI never applies it. To roll back, run it as a
-- forward migration in one transaction (copy it into supabase/migrations with a later
-- timestamp, or run it with psql -1 as the migration role), then remove the discovery flow
-- from the app.
--
-- It removes link_private_game_wikidata and the private games' wikidata_id column. The ids
-- are the owners' choices and nothing else holds them, so it refuses while any private game
-- has one, unless told to discard them in the same transaction:
--
--   set local mgd.discard_private_game_wikidata = 'yes';

do $$
begin
  if exists (select 1 from public.private_games where wikidata_id is not null)
     and coalesce(current_setting('mgd.discard_private_game_wikidata', true), '') <> 'yes' then
    raise exception 'private game Wikidata rollback: some private games have a Wikidata id; set mgd.discard_private_game_wikidata = ''yes'' to discard them';
  end if;
end;
$$;

drop function public.link_private_game_wikidata(uuid, text);
alter table public.private_games drop constraint private_games_wikidata_id, drop column wikidata_id;
