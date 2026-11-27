-- Rollback of 20261224100000_m18b_copy_release_linking: removes the copy-to-release linking
-- functions and their helpers. No table, column, policy or table grant was changed, so nothing
-- else is put back.
--
-- No copy is changed: copies already linked stay linked (a link is an ordinary identity change,
-- recorded in each copy's history), and set_my_copy_identity can change them as before.
-- Run it in one transaction (psql -1); then remove the migration's row from
-- supabase_migrations.schema_migrations if the migration is to be applied again.

drop function if exists public.link_my_copy_to_release(uuid, uuid, bigint, jsonb);
drop function if exists public.get_my_linkable_copies(uuid);
drop function if exists private.copy_link_comparison(public.collection_items, public.releases);
drop function if exists private.copy_link_conflicts(public.collection_items, public.releases);
drop function if exists private.release_link_problem(public.releases);
