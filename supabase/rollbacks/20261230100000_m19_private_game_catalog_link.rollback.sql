-- ROLLBACK for 20261230100000_m19_private_game_catalog_link.sql (M19 Phase 3 catalog link).
--
-- Kept outside supabase/migrations so that the CLI never applies it. To roll back, run it as a
-- forward migration in one transaction (copy it into supabase/migrations with a later
-- timestamp, or run it with psql -1 as the migration role), then remove the linking flow from
-- the app.
--
-- It removes the two functions only. Copies already linked stay unidentified copies of their
-- catalog game (their owners' confirmed choice, recorded in each copy's history); nothing is
-- turned back into a private game.

drop function public.link_private_game_to_catalog(uuid, uuid, integer);
drop function public.catalog_games_for_wikidata(text[], uuid);
