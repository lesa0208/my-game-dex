-- Rollback of 20270103100100_acp1_auto_publication.sql (forward). Removes the automated
-- publication functions and tables. It refuses while any record was published by the policy:
-- published records can't be unpublished (guard_published_catalog_row), and their decision rows
-- are the record of why they are public. Withdraw or exclude those through the existing tools
-- first, or keep this migration. The audit action added by 20270103100000 stays (an enum value
-- can't be removed), unused.
do $$
begin
  if exists (select 1 from private.auto_publication_decisions where decision = 'published') then
    raise exception 'records were published by the automated policy; keep this migration';
  end if;
end $$;
drop function if exists private.auto_publish_import_run(uuid, text, text[], integer);
drop function if exists private.auto_publication_assess(uuid, text, text[]);
drop function if exists private.auto_publication_check_policy(text, text[]);
drop table if exists private.auto_publication_decisions;
drop table if exists private.auto_publication_platforms;
drop table if exists private.catalog_distribution_formats;
