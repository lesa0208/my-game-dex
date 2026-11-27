-- Rollback of 20261227100000_m18b_evidence_reads: removes the two staff reads. Nothing else
-- changed; no evidence, release or copy is touched. Run it in one transaction (psql -1); then
-- remove the migration's row from supabase_migrations.schema_migrations to apply it again.

drop function if exists public.list_releases_needing_evidence(uuid, integer);
drop function if exists public.get_release_evidence(uuid);
