-- ROLLBACK for 20261231100000_m19_private_game_match_check.sql (M19 Phase 4 monthly check).
--
-- Kept outside supabase/migrations so that the CLI never applies it. To roll back, run it as a
-- forward migration in one transaction (copy it into supabase/migrations with a later
-- timestamp, or run it with psql -1 as the migration role), then remove the check from the app.
--
-- It removes the check function, the reset trigger and the three columns. They hold only
-- derived suggestions, recomputed by any later check, so nothing a collector entered is lost:
-- private games, their Wikidata items and their copies are untouched.

drop function public.check_my_private_game_matches(integer);
drop trigger reset_private_game_match on public.private_games;
drop function private.reset_private_game_match();
drop index public.private_games_catalog_match_idx;
alter table public.private_games
  drop constraint private_games_catalog_match,
  drop column catalog_match_kind,
  drop column catalog_match_game_id,
  drop column catalog_checked_at;
