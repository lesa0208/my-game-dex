-- Schema guards. They inspect whatever exists, so they keep protecting every
-- later migration. Each one also has a negative test proving it detects a breach.
--
-- Later steps add deliberate access by extending the approved lists below.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Approved grants to API roles: object name, role.
create temp table approved_relation_grants (relation text, grantee text);
-- M1: reference data is publicly readable. Test 07 confirms it's SELECT only.
insert into approved_relation_grants
  select t, r from unnest(array['region_codes', 'markets', 'platforms', 'platform_names', 'media_formats', 'platform_media_formats', 'hardware_requirements', 'packaging_types']) as t
  cross join unnest(array['anon', 'authenticated', 'service_role']) as r;
-- M2: test 08 asserts the exact columns. service_role has no table access here.
insert into approved_relation_grants values
  ('profiles', 'anon'), ('profiles', 'authenticated'),
  ('user_preferences', 'authenticated'), ('staff_roles', 'authenticated');
-- M5a: the catalog is publicly readable under RLS, with column grants that leave out
-- who submitted or verified a record. No API role can write it.
insert into approved_relation_grants
  select t, r from unnest(array['games', 'game_platforms', 'game_relations', 'releases', 'release_markets', 'release_components', 'release_hardware_requirements']) as t
  cross join unnest(array['anon', 'authenticated']) as r;
-- M5c: editor-curated aliases, readable under RLS when their game is published.
insert into approved_relation_grants values ('game_aliases', 'anon'), ('game_aliases', 'authenticated');
-- M6b: owner-only collections. Signed-in users only, under owner-only RLS; no anon
-- or service_role access. Test 21 asserts the column grants.
insert into approved_relation_grants values
  ('collection_items', 'authenticated'), ('collection_item_private', 'authenticated'), ('collection_item_components', 'authenticated'),
  -- M12 W1: the owner reads their own wishlist rows (the export); writes go through functions.
  ('wishlist_items', 'authenticated'),
  -- M19: the owner reads their own private games (statistics, the export); writes go through functions.
  ('private_games', 'authenticated');
create temp table approved_function_grants (fn text, grantee text);
insert into approved_function_grants values
  ('claim_handle(text)', 'authenticated'),
  ('get_my_account()', 'authenticated'),
  ('set_avatar_path(uuid,text)', 'service_role'),
  -- M8a: the server's account deletion asks whether the account is the Owner's.
  ('account_deletion_blocked(uuid)', 'service_role'),
  -- M8b: registering one's own verified factors, from a live aal2 session.
  ('register_my_verified_factors()', 'authenticated'),
  ('private.is_active_user()', 'authenticated'),
  -- M11a session revocation: the live-session check, called from policies.
  ('private.session_is_live()', 'authenticated'),
  -- M3: clients act only through these. follows and blocked_users have no client grants.
  ('request_follow(uuid)', 'authenticated'),
  ('cancel_follow_request(uuid)', 'authenticated'),
  ('unfollow(uuid)', 'authenticated'),
  ('accept_follow_request(uuid)', 'authenticated'),
  ('reject_follow_request(uuid)', 'authenticated'),
  ('remove_follower(uuid)', 'authenticated'),
  ('block_user(uuid)', 'authenticated'),
  ('unblock_user(uuid)', 'authenticated'),
  ('get_follow_state(uuid)', 'authenticated'),
  ('get_followers(uuid,integer,timestamp with time zone,uuid)', 'authenticated'),
  ('get_following(uuid,integer,timestamp with time zone,uuid)', 'authenticated'),
  ('get_profile_counts(uuid)', 'authenticated'),
  ('get_received_follow_requests(integer,timestamp with time zone,uuid)', 'authenticated'),
  ('get_sent_follow_requests(integer,timestamp with time zone,uuid)', 'authenticated'),
  ('get_my_blocks(integer,timestamp with time zone,uuid)', 'authenticated'),
  ('grant_staff_role(uuid,staff_role,text)', 'authenticated'),
  ('revoke_staff_role(uuid,staff_role,text)', 'authenticated'),
  ('set_account_status(uuid,account_status,text)', 'authenticated'),
  -- get_audit_events (M8d) was retired in the M10 integration review; get_audit_log (M10e) replaces it.
  -- M8c: ownership transfer, succession and the app side of recovery. Each checks the caller itself.
  ('start_ownership_transfer(uuid,text)', 'authenticated'), ('accept_ownership_transfer(uuid)', 'authenticated'),
  ('cancel_ownership_transfer(uuid,text)', 'authenticated'), ('set_owner_successor(uuid,text)', 'authenticated'),
  ('register_succession_document(text,text)', 'authenticated'), ('confirm_owner_recovery(uuid)', 'authenticated'),
  ('cancel_owner_recovery(uuid,text)', 'authenticated'),
  -- M8d: reads for /admin and Settings → Security. Each checks the caller itself.
  ('get_my_admin_access()', 'authenticated'), ('find_account_by_handle(text)', 'authenticated'),
  ('get_ownership_status()', 'authenticated'), ('get_my_factor_status()', 'authenticated'),
  -- M10a: the /admin overview's counts, scoped by role. It checks the caller itself.
  ('get_admin_overview()', 'authenticated'),
  -- M10d: import monitoring and the system view, for administrators. Each checks the caller itself.
  ('get_import_providers()', 'authenticated'), ('get_import_runs(integer,uuid,text,text)', 'authenticated'), ('get_import_run(uuid)', 'authenticated'),
  ('get_import_run_records(uuid,text,integer,integer)', 'authenticated'), ('get_system_status()', 'authenticated'),
  -- M10e: account search and summary for moderators, the audit log and staff overview for
  -- administrators. Each checks the caller itself.
  ('search_accounts(text,integer)', 'authenticated'), ('get_account_summary(text)', 'authenticated'),
  ('get_audit_log(integer,uuid,text,text,text,text,text,timestamp with time zone,timestamp with time zone)', 'authenticated'), ('get_staff_overview()', 'authenticated'),
  -- M11a-1: invitations for administrators (recent MFA for every write), and the invitee's own
  -- onboarding. Each checks the caller itself.
  ('create_account_invitation(text,text)', 'authenticated'),
  ('request_invitation_resend(uuid,text)', 'authenticated'), ('request_invitation_revocation(uuid,text)', 'authenticated'),
  ('retry_invitation_revocation(uuid)', 'authenticated'),
  ('get_account_invitations(integer,uuid)', 'authenticated'), ('get_my_onboarding()', 'authenticated'), ('complete_my_password_setup()', 'authenticated'),
  -- M11a-2: the invitation steps that depend on Auth, for the server's secret key only.
  ('invitation_delivery_plan(uuid)', 'service_role'), ('record_invitation_delivery(uuid,text,text)', 'service_role'),
  ('invitation_revocation_target(uuid)', 'service_role'), ('reconcile_invitation(uuid)', 'service_role'),
  -- M11a-4a: per-account request limits, counted against the caller only.
  ('take_request_slot(text)', 'authenticated'),
  -- M10b: catalog search, records and history for editors. Each checks the caller itself.
  ('search_catalog_records(text,text,text,text,integer,text)', 'authenticated'), ('get_game_record(uuid)', 'authenticated'),
  ('get_release_record(uuid)', 'authenticated'), ('get_catalog_record_history(text,uuid,integer,uuid)', 'authenticated'),
  -- M4b: notifications have no client grants; clients use only these.
  ('get_my_notifications(integer,uuid)', 'authenticated'),
  ('get_unread_notification_count()', 'authenticated'),
  ('mark_notifications_read(uuid)', 'authenticated'),
  ('delete_notification(uuid)', 'authenticated'),
  -- M5a: catalog editor functions. Each checks the role itself.
  ('create_game(text,game_kind,text,text,date,date_precision,text)', 'authenticated'),
  ('update_game(uuid,jsonb,text)', 'authenticated'),
  ('verify_game(uuid,text,bigint)', 'authenticated'),
  ('set_game_platform(uuid,uuid,text)', 'authenticated'),
  ('set_game_relation(uuid,uuid,game_relation_type,smallint,text,text)', 'authenticated'),
  ('create_release(uuid,uuid,text,text,jsonb,text)', 'authenticated'),
  ('update_release(uuid,jsonb,text)', 'authenticated'),
  ('set_release_markets(uuid,text[],text)', 'authenticated'),
  ('set_release_components(uuid,jsonb,text)', 'authenticated'),
  ('set_release_requirements(uuid,jsonb,text)', 'authenticated'),
  ('verify_release(uuid,text,bigint)', 'authenticated'),
  ('publish_release(uuid,text,bigint)', 'authenticated'),
  ('set_catalog_field_lock(text,uuid,text,boolean,text)', 'authenticated'),
  -- M12c-B1: identity publication and pairing withdrawal (B1-M1), and review batches (B1-M2). Each checks the caller itself.
  ('verify_game_platform(uuid,uuid,jsonb,text,bigint)', 'authenticated'), ('publish_game_identity(uuid,uuid[],text,bigint)', 'authenticated'),
  ('create_review_batch(uuid,uuid,text)', 'authenticated'), ('record_batch_outcome(uuid,uuid,text,text,text)', 'authenticated'),
  ('approve_review_batch(uuid,text)', 'authenticated'), ('reject_review_batch(uuid,text)', 'authenticated'), ('get_review_batch(uuid)', 'authenticated'),
  ('get_pairing_withdrawal_preview(uuid,uuid)', 'authenticated'), ('withdraw_game_platform(uuid,uuid,text,bigint)', 'authenticated'), ('restore_game_platform(uuid,text,bigint)', 'authenticated'),
  -- M14c-1: the staff evidence read. It checks the caller itself.
  ('get_game_pairing_evidence(uuid)', 'authenticated'),
  -- M15 catalog UX: the import's source claims for a game, catalog editors with MFA only (checked inside).
  ('get_game_source_facts(uuid)', 'authenticated'),
  -- M15 submission enrichment: the editors' read and new-lookup request, and the submitter's own status (each checks the caller);
  -- the server's claim and record, for its secret key only, as set_avatar_path.
  ('get_submission_enrichment(uuid)', 'authenticated'), ('request_submission_enrichment(uuid)', 'authenticated'), ('my_submission_enrichment(uuid)', 'authenticated'),
  ('get_game_enrichment(uuid)', 'authenticated'), ('decide_submission_enrichment(uuid,text,text,text)', 'authenticated'),
  ('claim_submission_enrichments(uuid,integer)', 'service_role'), ('record_submission_enrichment(uuid,uuid,jsonb)', 'service_role'),
  -- M14c-2: the review-batch reads. Each checks the caller itself.
  ('list_review_batches(text,text,uuid,integer)', 'authenticated'), ('get_review_batch_overview(uuid)', 'authenticated'),
  ('list_review_batch_members(uuid,text,uuid,integer)', 'authenticated'), ('get_review_batch_member(uuid,uuid)', 'authenticated'),
  -- M14c-3: the approval preview and the publication queue. Each checks the caller itself.
  ('get_batch_approval_preview(uuid,integer)', 'authenticated'), ('list_publication_queue(text,text,timestamp with time zone,uuid,uuid,integer)', 'authenticated'),
  ('approve_review_batch_as_seen(uuid,text,integer)', 'authenticated'), ('publish_game_identity_as_seen(uuid,uuid[],text,bigint,timestamp with time zone[])', 'authenticated'),
  -- M5b: the editor review queue.
  ('get_catalog_review_queue(integer)', 'authenticated'), ('resolve_catalog_review(uuid,text)', 'authenticated'),
  -- M5c: editor aliases, and the public search, which anyone may call.
  ('add_game_alias(uuid,text,game_alias_kind,text,text,text)', 'authenticated'), ('remove_game_alias(uuid,text)', 'authenticated'),
  ('search_catalog(text,text[],integer,text)', 'anon'), ('search_catalog(text,text[],integer,text)', 'authenticated'),
  ('get_release_picker(text,text,text,uuid)', 'anon'), ('get_release_picker(text,text,text,uuid)', 'authenticated'),
  ('list_catalog_platforms()', 'anon'), ('list_catalog_platforms()', 'authenticated'),
  -- M18a: provider metadata (IGDB) of published games, for the app server's secret key only (20261222100000).
  ('get_game_provider_metadata(uuid[])', 'service_role'), ('provider_image_allowed(text,text)', 'service_role'),
  -- Catalog data completion: the stored Wikidata developers, publishers and genres (ids) of published games, app server only (20270101100000).
  ('get_game_wikidata_facts(uuid[])', 'service_role'),
  -- Catalog Integrity (20270102100100): whole-game exclusion and restoration, relation removal, the staff corrections read. Each checks the caller itself.
  ('get_game_exclusion_preview(uuid)', 'authenticated'), ('exclude_game(uuid,text,text,text,boolean)', 'authenticated'),
  ('restore_game_exclusion(uuid,integer,text)', 'authenticated'), ('remove_game_relation(uuid,uuid,game_relation_type,text)', 'authenticated'),
  ('get_game_corrections(uuid)', 'authenticated'),
  -- M6b: the collection functions. Each is SECURITY INVOKER, so RLS applies.
  ('add_collection_item(uuid,uuid,jsonb)', 'authenticated'), ('update_collection_item(uuid,jsonb)', 'authenticated'),
  ('remove_collection_item(uuid)', 'authenticated'), ('get_my_collection(text,text,text,text,text,integer,text)', 'authenticated'),
  ('get_my_collection_item(uuid)', 'authenticated'), ('get_my_release_copies(uuid)', 'authenticated'),
  ('get_my_collection_summary()', 'authenticated'),
  -- M7a: catalog submissions. SECURITY DEFINER, like the editor functions, because
  -- catalog tables have no client write grants.
  ('submit_release(uuid,text,text,text,jsonb,jsonb,text,boolean)', 'authenticated'),
  ('submit_game(text,game_kind,integer,text,text,text,jsonb,jsonb,text,boolean)', 'authenticated'),
  -- M12b: the same, made once per request.
  ('submit_release_once(uuid,uuid,text,text,text,jsonb,jsonb,text,boolean)', 'authenticated'),
  ('submit_game_once(uuid,text,game_kind,integer,text,text,text,jsonb,jsonb,text,boolean)', 'authenticated'),
  ('update_my_submission(uuid,jsonb)', 'authenticated'), ('withdraw_my_submission(uuid)', 'authenticated'),
  ('my_catalog_submissions(uuid,integer)', 'authenticated'), ('get_my_submission(uuid)', 'authenticated'),
  ('my_submission_for_release(uuid)', 'authenticated'),
  -- M7b-1: answering requested changes and resubmitting, and catalog review. Review
  -- functions check for an active catalog editor themselves.
  ('resubmit_my_submission(uuid,text)', 'authenticated'),
  ('start_submission_review(uuid,integer,text)', 'authenticated'),
  ('approve_submission(uuid,integer,bigint,bigint,text,text)', 'authenticated'),
  ('request_submission_changes(uuid,integer,text,text)', 'authenticated'), ('reject_submission(uuid,integer,text,text)', 'authenticated'),
  ('can_review_submissions()', 'authenticated'), ('get_submission_queue(text,uuid,integer)', 'authenticated'),
  ('get_submission_review(uuid)', 'authenticated'),
  -- M7b-2a's relink_my_copy and M12a's set_my_copy_identity are no longer granted (4B-1c, L2/L4).
  -- M12a: unidentified copies (an invoker add, like add_collection_item), the owner's
  -- identity changes and history, "Owned: Yes", and preserved claims.
  ('add_unidentified_copy(uuid,uuid,uuid,text,text,text,jsonb)', 'authenticated'),
  ('get_my_copy_history(uuid)', 'authenticated'), ('get_my_game_ownership(uuid)', 'authenticated'), ('get_my_owned_games(uuid[])', 'authenticated'), ('get_my_preserved_claim(uuid)', 'authenticated'),
  -- M18b 4B-1: an owner links their own unidentified copy to its exact, published release, and
  -- reads which of their copies could be it. Definers that check the caller themselves.
  ('get_my_linkable_copies(uuid)', 'authenticated'), ('link_my_copy_to_release(uuid,uuid,bigint,jsonb)', 'authenticated'),
  -- M18b 4B-1c: an explicit Move, a claim correction and what a Move would do, each checking the
  -- copy (and release) as the owner reviewed them.
  ('move_my_copy(uuid,uuid,jsonb,bigint,boolean)', 'authenticated'), ('set_my_copy_claim(uuid,jsonb,jsonb)', 'authenticated'), ('get_my_move_target(uuid,uuid)', 'authenticated'),
  -- M18b 4B-1b: physical evidence for a release, recorded and decided by catalog editors (each
  -- function checks the staff role, a recent TOTP check and that nobody accepts their own).
  ('record_release_evidence(uuid,bigint,text,text,text,uuid,text)', 'authenticated'), ('accept_release_evidence(uuid,bigint,text)', 'authenticated'),
  ('reject_release_evidence(uuid,text)', 'authenticated'), ('withdraw_release_evidence(uuid,text)', 'authenticated'),
  -- M18b 4B-1d: the editorial evidence interface's staff reads (each checks the staff role).
  ('get_release_evidence(uuid)', 'authenticated'), ('list_releases_needing_evidence(uuid,integer)', 'authenticated'),
  -- M19: private games. Definers that check the caller themselves: signed in, a live session,
  -- and an active account to add or edit.
  ('add_private_game(uuid,text,uuid,jsonb,jsonb)', 'authenticated'), ('add_private_game_copy(uuid,uuid,jsonb,jsonb)', 'authenticated'),
  ('update_private_game(uuid,text,uuid,integer)', 'authenticated'), ('set_my_private_copy_claim(uuid,jsonb)', 'authenticated'), ('remove_private_game(uuid)', 'authenticated'),
  -- M19 Phase 2: the Wikidata item an owner chose for their private game.
  ('link_private_game_wikidata(uuid,text)', 'authenticated'),
  -- M19 Phase 3: catalog games for Wikidata items, and the owner's confirmed link.
  ('catalog_games_for_wikidata(text[],uuid)', 'authenticated'), ('link_private_game_to_catalog(uuid,uuid,integer)', 'authenticated'),
  -- M19 Phase 4: the owner's check of their private games for catalog matches.
  ('check_my_private_game_matches(integer)', 'authenticated'),
  -- M12 W1: the wishlist. Definers that check the caller themselves: signed in, a live
  -- session, and an active account to add or edit.
  ('add_wishlist_item(uuid,jsonb,jsonb)', 'authenticated'), ('update_wishlist_item(uuid,jsonb)', 'authenticated'), ('remove_wishlist_item(uuid)', 'authenticated'),
  ('get_my_wishlist(text,text,text,integer,text,integer,text)', 'authenticated'), ('get_my_wishlist_for_game(uuid)', 'authenticated'), ('get_my_wishlist_item(uuid)', 'authenticated'),
  -- M7b-2b: excluding (editors) and restoring (administrators); each function checks
  -- the caller's staff role. Owners read what their preserved copies are on.
  ('get_exclusion_preview(uuid)', 'authenticated'), ('exclude_release(uuid,text,text,text,text,boolean,boolean)', 'authenticated'),
  ('restore_exclusion(uuid,integer,text)', 'authenticated'), ('get_exclusions(text,uuid,integer)', 'authenticated'), ('get_exclusion(uuid)', 'authenticated'),
  ('get_my_preserved_release(uuid)', 'authenticated'), ('get_my_preserved_titles(uuid[])', 'authenticated'),
  -- M7b-2c: merging (editors; administrators for a published source), each function
  -- checks the caller's staff role. A submitter reads where their merged submission
  -- went. Anyone may resolve a merged release's address, as for the catalog.
  ('get_merge_preview(uuid,uuid)', 'authenticated'), ('get_merge_candidates(uuid)', 'authenticated'),
  ('merge_release(uuid,uuid,text,text,text,text[],boolean)', 'authenticated'), ('get_merges(uuid,integer)', 'authenticated'),
  ('get_merge(uuid)', 'authenticated'), ('get_my_merged_submission(uuid)', 'authenticated'),
  ('resolve_merged_release(uuid)', 'anon'), ('resolve_merged_release(uuid)', 'authenticated'),
  -- M5a: called by catalog read policies.
  ('private.is_catalog_editor()', 'authenticated'),
  ('private.can_read_release(uuid)', 'anon'), ('private.can_read_release(uuid)', 'authenticated'),
  ('private.can_use_release(uuid)', 'authenticated'),
  -- M12a: called by the copy policies for a claim.
  ('private.can_claim(uuid,uuid)', 'authenticated'),
  -- M3: called by policies during reads. No role has USAGE on private.
  ('private.block_peers()', 'authenticated'),
  ('private.is_blocked_between(uuid)', 'anon'), ('private.is_blocked_between(uuid)', 'authenticated'),
  ('private.is_accepted_follower(uuid)', 'anon'), ('private.is_accepted_follower(uuid)', 'authenticated'),
  ('private.can_view_level(uuid,visibility_level)', 'anon'), ('private.can_view_level(uuid,visibility_level)', 'authenticated'),
  ('private.can_view_collection(uuid)', 'anon'), ('private.can_view_collection(uuid)', 'authenticated');
create temp table approved_schema_usage (schema_name text, grantee text);

-- Public tables without RLS
create temp view guard_rls_missing as
  select c.oid::regclass::text as object
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;

-- Application objects owned by a role other than the migration role. Default
-- privileges apply per creating role, so another owner would escape them.
create temp view guard_foreign_owner as
  select c.oid::regclass::text as object
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
     and pg_get_userbyid(c.relowner) <> 'postgres'
  union all
  select p.oid::regprocedure::text
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and pg_get_userbyid(p.proowner) <> 'postgres';

-- Unapproved table, view, sequence and column privileges for API roles or PUBLIC
create temp view guard_relation_grants as
  with entries as (
    select c.oid::regclass::text as relation, a.grantee as grantee_oid
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(coalesce(c.relacl, acldefault(case when c.relkind = 'S' then 's'::"char" else 'r'::"char" end, c.relowner))) a
     where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
    union all
    select c.oid::regclass::text, a.grantee
      from pg_attribute att join pg_class c on c.oid = att.attrelid join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(att.attacl) a
     where n.nspname in ('public', 'private') and att.attacl is not null
  )
  select distinct e.relation, coalesce(r.rolname, 'PUBLIC') as grantee
    from entries e left join pg_roles r on r.oid = e.grantee_oid
   where (e.grantee_oid = 0 or r.rolname in ('anon', 'authenticated', 'service_role'))
     and not exists (select 1 from approved_relation_grants x where x.relation = regexp_replace(e.relation, '^public\.', '') and x.grantee = coalesce(r.rolname, 'PUBLIC'));

-- Unapproved EXECUTE for API roles or PUBLIC
create temp view guard_function_grants as
  select distinct p.oid::regprocedure::text as fn, coalesce(r.rolname, 'PUBLIC') as grantee
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    left join pg_roles r on r.oid = a.grantee
   where n.nspname in ('public', 'private') and a.privilege_type = 'EXECUTE'
     and (a.grantee = 0 or r.rolname in ('anon', 'authenticated', 'service_role'))
     and not exists (select 1 from approved_function_grants x where x.fn = p.oid::regprocedure::text and x.grantee = coalesce(r.rolname, 'PUBLIC'));

-- SECURITY DEFINER functions must pin search_path to empty
create temp view guard_definer_search_path as
  select p.oid::regprocedure::text as fn
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not coalesce(p.proconfig @> array['search_path=""'], false);

-- Every application function should pin search_path
create temp view guard_function_search_path as
  select p.oid::regprocedure::text as fn
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private')
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) s where s like 'search_path=%');

-- Views must run with the caller's rights, or they silently bypass RLS
create temp view guard_views_definer as
  select c.oid::regclass::text as object
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'v'
     and not coalesce(c.reloptions @> array['security_invoker=true'], false);

-- Unapproved USAGE on the private schema
create temp view guard_private_usage as
  select r.rolname as grantee
    from unnest(array['anon', 'authenticated', 'service_role']) as r(rolname)
   where has_schema_privilege(r.rolname, 'private', 'usage')
     and not exists (select 1 from approved_schema_usage x where x.schema_name = 'private' and x.grantee = r.rolname);

-- The live schema passes every guard
select is_empty('select * from guard_rls_missing', 'every public table has RLS enabled');
select is_empty('select * from guard_foreign_owner', 'every application object is owned by the migration role');
select is_empty('select * from guard_relation_grants', 'no unapproved table, sequence or column privileges');
select is_empty('select * from guard_function_grants', 'no unapproved function EXECUTE');
select is_empty('select * from guard_definer_search_path', 'every SECURITY DEFINER function pins an empty search_path');
select is_empty('select * from guard_function_search_path', 'every application function pins search_path');
select is_empty('select * from guard_views_definer', 'every public view uses security_invoker');
select is_empty('select * from guard_private_usage', 'no unapproved usage on private');

-- Negative tests: each guard catches a real breach

create table public.__no_rls (id int primary key);
select isnt_empty('select * from guard_rls_missing', 'guard detects a public table without RLS');
alter table public.__no_rls enable row level security;

grant select on public.__no_rls to anon;
select isnt_empty('select * from guard_relation_grants', 'guard detects an unapproved table grant');
revoke select on public.__no_rls from anon;

grant select (id) on public.__no_rls to authenticated;
select isnt_empty('select * from guard_relation_grants', 'guard detects an unapproved column grant');
revoke select (id) on public.__no_rls from authenticated;

create function public.__bad_definer() returns int language sql security definer as 'select 1';
select isnt_empty('select * from guard_definer_search_path', 'guard detects SECURITY DEFINER without a fixed search_path');
drop function public.__bad_definer();

create function public.__bad_definer() returns int language sql security definer set search_path = public as 'select 1';
select isnt_empty('select * from guard_definer_search_path', 'guard rejects a SECURITY DEFINER search_path that is not empty');
drop function public.__bad_definer();

create function public.__no_path() returns int language sql as 'select 1';
select isnt_empty('select * from guard_function_search_path', 'guard detects a function with no search_path');
grant execute on function public.__no_path() to public;
select isnt_empty('select * from guard_function_grants', 'guard detects EXECUTE granted to PUBLIC');
drop function public.__no_path();

create view public.__bad_view as select id from public.__no_rls;
select isnt_empty('select * from guard_views_definer', 'guard detects a view without security_invoker');
drop view public.__bad_view;

grant usage on schema private to anon;
select isnt_empty('select * from guard_private_usage', 'guard detects unapproved usage on private');
revoke usage on schema private from anon;

-- A platform role can't be the owner of application objects. postgres can't
-- impersonate supabase_admin here, so reassign ownership of a throwaway to a role
-- postgres does control.
create role __guard_owner;
grant __guard_owner to postgres;
grant create on schema public to __guard_owner;
create table public.__foreign (id int primary key);
alter table public.__foreign enable row level security;
alter table public.__foreign owner to __guard_owner;
select isnt_empty('select * from guard_foreign_owner', 'guard detects an object owned by another role');
alter table public.__foreign owner to postgres;
drop table public.__foreign;
revoke create on schema public from __guard_owner;
revoke __guard_owner from postgres;
drop role __guard_owner;

select * from finish();
rollback;
