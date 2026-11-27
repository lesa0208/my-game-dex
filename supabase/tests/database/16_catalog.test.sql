-- M5a: catalog schema, editor operations, verification, publication and access.
-- Races are in db-catalog-checks.mjs. Deferred publication rules are checked here
-- with SET CONSTRAINTS ALL IMMEDIATE, because this file runs in one transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(162);

-- 4B-1c test support (scratch fixtures only). Publication now needs accepted physical evidence
-- for the release's revision (20261226100000): publish_with_evidence and approve_with_evidence
-- first give the release clearly synthetic accepted evidence, recorded and accepted by two
-- dedicated test identities that never publish, then call the real functions as the caller.
-- The gate itself is unchanged (its own cases are in 67). legacy_identity and legacy_relink
-- route the revoked set_my_copy_identity and relink_my_copy to link_my_copy_to_release,
-- move_my_copy (confirming another game) and set_my_copy_claim, with the copy's current
-- identity as the expected one, and answer in the old shape.
create function pg_temp.qualify_release(p_release uuid) returns void language plpgsql as $q4b$
declare
  v_role text := current_setting('role', true);
  v_rec uuid := '00000000-0000-4000-8000-0000000e71d1';
  v_acc uuid := '00000000-0000-4000-8000-0000000e71d2';
begin
  perform set_config('role', 'none', true);
  if not exists (select 1 from auth.users where id = v_acc) then
    insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
    values (v_rec, 'authenticated', 'authenticated', 'synthetic-evidence-recorder@example.test', now(), '00000000-0000-0000-0000-000000000000'),
           (v_acc, 'authenticated', 'authenticated', 'synthetic-evidence-acceptor@example.test', now(), '00000000-0000-0000-0000-000000000000');
  end if;
  insert into private.release_physical_evidence (release_id, recorded_revision, kind, note, recorded_by, status, attested_revision, accepted_by, accepted_at, decided_by, decided_at)
  select r.id, r.revision, 'item_photos', 'Synthetic test evidence, scratch only, never real evidence', v_rec, 'accepted', r.revision, v_acc, now(), v_acc, now()
  from public.releases r
  where r.id = p_release
    and not exists (select 1 from private.release_physical_evidence e where e.release_id = r.id and e.status = 'accepted' and e.attested_revision = r.revision);
  perform set_config('role', coalesce(nullif(v_role, ''), 'none'), true);
end $q4b$;
create function pg_temp.publish_with_evidence(p_release uuid, p_reason text, p_revision bigint) returns boolean language plpgsql as $q4b$
begin
  perform pg_temp.qualify_release(p_release);
  return public.publish_release(p_release, p_reason, p_revision);
end $q4b$;
create function pg_temp.approve_with_evidence(p_request uuid, p_version integer, p_release_revision bigint, p_game_revision bigint, p_reason text, p_note text default null)
returns jsonb language plpgsql as $q4b$
declare v_role text := current_setting('role', true); v_release uuid;
begin
  perform set_config('role', 'none', true);
  select s.release_id into v_release from public.catalog_change_requests s where s.id = p_request;
  perform set_config('role', coalesce(nullif(v_role, ''), 'none'), true);
  if v_release is not null then
    perform pg_temp.qualify_release(v_release);
  end if;
  return public.approve_submission(p_request, p_version, p_release_revision, p_game_revision, p_reason, p_note);
end $q4b$;
create function pg_temp.legacy_identity(p_item uuid, p_identity jsonb) returns jsonb language plpgsql as $q4b$
declare
  v_item public.collection_items;
  v_expected jsonb;
  v_target uuid;
  v_game uuid;
  v_revision bigint;
  v_result jsonb;
begin
  select * into v_item from public.collection_items c where c.id = p_item;
  v_expected := case when v_item.id is null then '{}'::jsonb
                     when v_item.release_id is not null then jsonb_build_object('release_id', v_item.release_id)
                     else jsonb_build_object('game_id', v_item.claimed_game_id, 'platform_id', v_item.claimed_platform_id, 'region_code', v_item.claimed_region_code,
                                             'edition_kind', v_item.claimed_edition_kind, 'edition_name', v_item.claimed_edition_name) end;
  if p_identity ? 'release_id' and jsonb_typeof(p_identity) = 'object' and (select count(*) from jsonb_object_keys(p_identity)) = 1 then
    begin
      v_target := (p_identity ->> 'release_id')::uuid;
    exception when others then
      raise exception 'invalid identity' using errcode = '22023';
    end;
    select r.game_id, r.revision into v_game, v_revision from public.releases r where r.id = v_target;
    if v_item.id is not null and v_item.release_id is null and v_game = v_item.claimed_game_id then
      v_result := public.link_my_copy_to_release(p_item, v_target, coalesce(v_revision, 0), v_expected);
    else
      v_result := public.move_my_copy(p_item, v_target, v_expected, coalesce(v_revision, 0), true);
    end if;
  elsif p_identity ? 'release_id' then
    raise exception 'invalid identity' using errcode = '22023';
  else
    v_result := public.set_my_copy_claim(p_item, p_identity, v_expected);
  end if;
  select * into v_item from public.collection_items c where c.id = p_item;
  return jsonb_build_object('changed', (v_result ->> 'changed')::boolean, 'identity', case when v_item.release_id is null then 'claim' else 'release' end,
    'release_id', v_item.release_id, 'record_status', v_item.record_status);
end $q4b$;
create function pg_temp.legacy_relink(p_item uuid, p_release uuid) returns jsonb language plpgsql as $q4b$
declare v jsonb;
begin
  if p_release is null then
    raise exception 'release unavailable' using errcode = 'P0001';
  end if;
  v := pg_temp.legacy_identity(p_item, jsonb_build_object('release_id', p_release));
  return jsonb_build_object('moved', (v ->> 'changed')::boolean, 'release_id', p_release, 'record_status', v ->> 'record_status');
end $q4b$;
grant execute on function pg_temp.qualify_release(uuid), pg_temp.publish_with_evidence(uuid, text, bigint),
  pg_temp.approve_with_evidence(uuid, integer, bigint, bigint, text, text), pg_temp.legacy_identity(uuid, jsonb), pg_temp.legacy_relink(uuid, uuid)
  to authenticated, anon;

-- M11b-1b: this file predates the packaging and cartridge-shell publication rules, which
-- 45_release_identity.test.sql covers. Within this rolled-back transaction only: a release
-- it creates without a packaging type gets 'cardboard-box', and the legacy rom-cartridge
-- format may still be newly published, so its fixtures stay as they were.
create function pg_temp.legacy_packaging() returns trigger language plpgsql as $lp$
begin
  if new.packaging_code = 'unclassified' then
    new.packaging_code := 'cardboard-box';
  end if;
  return new;
end $lp$;
create trigger aa_legacy_packaging before insert on public.releases for each row execute function pg_temp.legacy_packaging();
update public.platform_media_formats set accepts_new_publications = true where media_format_code = 'rom-cartridge';

-- M8b: staff privileges need a live aal2 session with a verified TOTP factor. These
-- rows have the shape GoTrue writes (31_auth_contract pins it down) and roll back with
-- the test; the check scripts and HTTP suites use real sessions from local GoTrue.
create function pg_temp.claims(p_user uuid) returns jsonb language plpgsql as $mfa$
begin
  if exists (select 1 from auth.users where id = p_user) then
    insert into auth.sessions (id, user_id, aal, factor_id, created_at, updated_at) values (p_user, p_user, 'aal2', p_user, now(), now()) on conflict (id) do nothing;
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
      select p_user, p_user, 'test session factor', 'totp', 'verified', now(), now()
      where not exists (select 1 from auth.mfa_factors where id = p_user);
    insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
      values (gen_random_uuid(), p_user, 'totp', now(), now()) on conflict do nothing;
  end if;
  return jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2', 'session_id', p_user);
end $mfa$;

create function pg_temp.u(s text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000000' || s)::uuid $$;
grant execute on function pg_temp.u(text) to authenticated, anon;

-- Runs a statement as a signed-in user, or as anon when p_actor is null, and returns
-- its result or the error as text.
create function pg_temp.as_user(p_actor text, p_sql text) returns text language plpgsql as $t$
declare r text;
begin
  if p_actor is null then
    perform set_config('request.jwt.claims', '{"role": "anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims', pg_temp.claims(pg_temp.u(p_actor))::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
  execute p_sql into r;
  perform set_config('role', 'none', true);
  return coalesce(r, '');
exception when others then
  return 'error: ' || sqlerrm;
end $t$;

-- What a client does: read the record's revision, then act on it.
create function pg_temp.verify_game(p uuid, r text) returns boolean language sql as $$ select public.verify_game(p, r, (select revision from public.games where id = p)) $$;
create function pg_temp.verify_release(p uuid, r text) returns boolean language sql as $$ select public.verify_release(p, r, (select revision from public.releases where id = p)) $$;
create function pg_temp.publish_release(p uuid, r text) returns boolean language sql as $$ select pg_temp.publish_with_evidence(p, r, (select revision from public.releases where id = p)) $$;
grant execute on function pg_temp.verify_game(uuid, text), pg_temp.verify_release(uuid, text), pg_temp.publish_release(uuid, text) to authenticated, anon;

create temp table ids (name text primary key, id uuid not null);
create function pg_temp.id(p text) returns uuid language sql stable as $$ select id from ids where name = p $$;
create function pg_temp.keep(p text, v text) returns text language plpgsql as $$
begin
  insert into ids values (p, v::uuid);
  return v;
exception when others then
  return 'error: ' || coalesce(v, 'null');
end $$;
create function pg_temp.platform(p text) returns uuid language sql stable as $$ select id from public.platforms where slug = p $$;
create function pg_temp.audits(p text) returns int language sql as $$ select count(*)::int from private.audit_events where action::text = p $$;

-- e1: catalog editor. a2: admin. c3: ordinary user. d4: moderator. b5: editor, later
-- suspended. a6: editor, later revoked. f7: editor role but an unverified email.
-- e9: a second catalog editor, who verifies and publishes what e1 creates (M10c, D2).
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', case when s = 'f7' then null else now() end, '00000000-0000-0000-0000-000000000000'
from unnest(array['e1', 'a2', 'c3', 'd4', 'b5', 'a6', 'f7', 'e9']) as s;
update public.profiles set handle = 'cat_' || right(id::text, 2), handle_changed_at = now()
where id in (select pg_temp.u(s) from unnest(array['e1', 'a2', 'c3', 'd4', 'b5', 'a6', 'f7', 'e9']) as s);
insert into public.staff_roles (user_id, role) values
  (pg_temp.u('e1'), 'catalog_editor'), (pg_temp.u('a2'), 'admin'), (pg_temp.u('d4'), 'moderator'),
  (pg_temp.u('b5'), 'catalog_editor'), (pg_temp.u('a6'), 'catalog_editor'), (pg_temp.u('f7'), 'catalog_editor'),
  (pg_temp.u('e9'), 'catalog_editor');

-- ---------------------------------------------------------------------------
-- Schema and access
-- ---------------------------------------------------------------------------
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('games', 'game_platforms', 'game_relations', 'releases', 'release_markets', 'release_components', 'release_hardware_requirements')
    and c.relrowsecurity), 7, 'the seven public catalog tables exist, with RLS');
select is((select count(*)::int from unnest(array['anon', 'authenticated', 'service_role']) r,
    unnest(array['games', 'game_platforms', 'game_relations', 'releases', 'release_markets', 'release_components', 'release_hardware_requirements']) t,
    unnest(array['insert', 'update', 'delete', 'truncate', 'references', 'trigger']) p
  where has_table_privilege(r, 'public.' || t, p)), 0, 'no API role can write any catalog table');
select is((select count(*)::int from unnest(array['games', 'game_platforms', 'game_relations', 'releases', 'release_markets', 'release_components', 'release_hardware_requirements']) t
  where has_table_privilege('service_role', 'public.' || t, 'select') or has_any_column_privilege('service_role', 'public.' || t, 'select')), 0, 'service_role can''t read the catalog');
select is((select count(*)::int from unnest(array['anon', 'authenticated', 'service_role']) r,
    unnest(array['external_providers', 'import_runs', 'provider_records', 'external_references', 'release_evidence', 'catalog_field_locks']) t,
    unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) p
  where has_table_privilege(r, 'private.' || t, p)), 0, 'no API role has any privilege on provenance tables');
select is((select count(*)::int from unnest(array['anon', 'authenticated']) r, unnest(array['public.games', 'public.releases']) t, unnest(array['submitted_by', 'verified_by']) c
  where has_column_privilege(r, t, c, 'select')), 0, 'clients can''t read who submitted or verified a record');
select is((select count(*)::int from unnest(array['anon', 'authenticated']) r where has_column_privilege(r, 'public.games', 'title', 'select') and has_column_privilege(r, 'public.releases', 'product_code', 'select')),
  2, 'clients can read the public columns');

create temp table editor_functions (sig text);
insert into editor_functions values
  ('public.create_game(text,public.game_kind,text,text,date,public.date_precision,text)'), ('public.update_game(uuid,jsonb,text)'), ('public.verify_game(uuid,text,bigint)'),
  ('public.set_game_platform(uuid,uuid,text)'), ('public.set_game_relation(uuid,uuid,public.game_relation_type,smallint,text,text)'),
  ('public.create_release(uuid,uuid,text,text,jsonb,text)'), ('public.update_release(uuid,jsonb,text)'), ('public.set_release_markets(uuid,text[],text)'),
  ('public.set_release_components(uuid,jsonb,text)'), ('public.set_release_requirements(uuid,jsonb,text)'), ('public.verify_release(uuid,text,bigint)'),
  ('public.publish_release(uuid,text,bigint)'), ('public.set_catalog_field_lock(text,uuid,text,boolean,text)');
select is((select count(*)::int from editor_functions f, unnest(array['anon', 'service_role']) r where has_function_privilege(r, f.sig, 'execute')), 0, 'anon and service_role can execute no editor function');
select is((select count(*)::int from editor_functions f where has_function_privilege('authenticated', f.sig, 'execute')), 13, 'signed-in users can call the 13 editor functions, which check the role');
select is((select count(*)::int from editor_functions f where (select p.prosrc from pg_proc p where p.oid = f.sig::regprocedure) not like '%v_me := private.begin_catalog_edit();%'),
  0, 'every editor function starts by locking and checking the caller');
select ok((select position('lock_catalog_edits' in prosrc) < position('require_active_staff' in prosrc) and position('require_active_staff' in prosrc) < position('for key share' in prosrc)
  from pg_proc where oid = 'private.begin_catalog_edit()'::regprocedure), 'the edit helper locks, then checks the caller, then locks the profile');
select ok((select prosrc like '%pg_advisory_xact_lock_shared(pg_catalog.hashtextextended(''staff-changes'', 0))%' from pg_proc where oid = 'private.lock_catalog_edits()'::regprocedure)
  and (select prosrc like '%pg_advisory_xact_lock(pg_catalog.hashtextextended(''staff-changes'', 0))%' from pg_proc where oid = 'private.lock_staff_changes()'::regprocedure),
  'catalog edits share the staff lock that staff changes take exclusively');
select is((select count(*)::int from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array[
    'private.lock_catalog_edits()', 'private.begin_catalog_edit()', 'private.record_catalog_audit(uuid,private.audit_action,text,uuid,text,jsonb)',
    'private.change_keys(jsonb,text[])', 'private.assign_game_slug(text)', 'private.lock_release_for_edit(uuid,text)', 'private.clear_release_verification(uuid)',
    'private.check_catalog_publication()', 'private.game_has_published_release(uuid)', 'private.guard_published_catalog_row()', 'private.validate_release_evidence()']) f
  where has_function_privilege(r, f, 'execute')), 0, 'no API role can execute a catalog helper');

-- Neo Geo MVS
select is((select kind::text || '/' || family from public.platforms where slug = 'neo-geo-mvs'), 'other/Neo Geo', 'Neo Geo MVS is its own platform, of kind other');
select is((select array_agg(p.slug order by p.slug) from public.platform_media_formats m join public.platforms p on p.id = m.platform_id where m.media_format_code = 'neo-geo-mvs-cartridge'),
  array['neo-geo-mvs'], 'only MVS uses the MVS cartridge format');
select is((select array_agg(media_format_code order by media_format_code) from public.platform_media_formats where platform_id = pg_temp.platform('neo-geo-mvs')),
  array['neo-geo-mvs-cartridge'], 'MVS uses only its own cartridge format');
select is((select count(*)::int from public.platforms where slug = 'neo-geo-aes' and notes like '%out of scope%'), 0, 'the AES note no longer calls MVS out of scope');

-- ---------------------------------------------------------------------------
-- Who can edit
-- ---------------------------------------------------------------------------
select is(pg_temp.as_user('c3', $$select public.create_game('Gradius III', 'game', p_reason => 'Fixture')::text$$), 'error: not permitted', 'an ordinary user can''t create a game');
select is(pg_temp.as_user('d4', $$select public.create_game('Gradius III', 'game', p_reason => 'Fixture')::text$$), 'error: not permitted', 'a moderator can''t create a game');
select is(pg_temp.as_user('f7', $$select public.create_game('Gradius III', 'game', p_reason => 'Fixture')::text$$), 'error: not permitted', 'an editor without a verified email can''t create a game');
select is(pg_temp.as_user(null, $$select public.create_game('Gradius III', 'game', p_reason => 'Fixture')::text$$), 'error: permission denied for function create_game', 'anon can''t call editor functions');
select is(pg_temp.as_user('e1', $$select public.create_game('Gradius III', 'game')::text$$), 'error: reason required', 'an editor must give a reason to create a game');
select is(pg_temp.as_user('e1', $$select public.create_game('Gradius III', 'game', p_reason => '   ')::text$$), 'error: reason required', 'and a blank one isn''t a reason');
select is(pg_temp.audits('catalog_record_created'), 0, 'refused calls record nothing');
select ok(pg_temp.keep('g1', pg_temp.as_user('e1', $$select public.create_game('Super Metroid', 'game', null, null, '1994-03-19', 'day', p_reason => 'Fixture')::text$$)) not like 'error%', 'a catalog editor creates a game');
select ok(pg_temp.keep('g2', pg_temp.as_user('a2', $$select public.create_game('Pulstar', 'game', p_reason => 'Fixture')::text$$)) not like 'error%', 'an admin creates a game');
select is((select status::text || '/' || sort_title || '/' || coalesce(verified_at::text, 'unverified') from public.games where id = pg_temp.id('g1')),
  'under_review/Super Metroid/unverified', 'a new game is under review and unverified');

-- ---------------------------------------------------------------------------
-- Unpublished records are private
-- ---------------------------------------------------------------------------
select ok(pg_temp.keep('r1', pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'rom-cartridge', 'ntsc-uc', '{"product_code": "SNS-RI-USA", "languages": ["en"]}', p_reason => 'Fixture')::text$$,
  pg_temp.id('g1'), pg_temp.platform('snes')))) not like 'error%', 'an editor creates a release candidate');
select is(pg_temp.as_user('e1', format($$select public.set_release_markets(%L, array['US', 'CA'], p_reason => 'Fixture')::text$$, pg_temp.id('r1'))), 'true', 'an editor records its markets');
select is(pg_temp.as_user(null, format($$select count(*)::text from public.games where id = %L$$, pg_temp.id('g1'))), '0', 'anon can''t see an unpublished game');
select is(pg_temp.as_user(null, format($$select count(*)::text from public.releases where id = %L$$, pg_temp.id('r1'))), '0', 'anon can''t see an unpublished release');
select is(pg_temp.as_user(null, format($$select count(*)::text from public.release_markets where release_id = %L$$, pg_temp.id('r1'))), '0', 'anon can''t see its markets');
select is(pg_temp.as_user(null, format($$select count(*)::text from public.game_platforms where game_id = %L$$, pg_temp.id('g1'))), '0', 'anon can''t see the unpublished platform pairing');
select is(pg_temp.as_user('c3', format($$select count(*)::text from public.releases where id = %L$$, pg_temp.id('r1'))), '0', 'an ordinary user can''t see it');
select is(pg_temp.as_user('d4', format($$select count(*)::text from public.games where id = %L$$, pg_temp.id('g1'))), '0', 'a moderator can''t see it');
select is(pg_temp.as_user('e1', format($$select count(*)::text from public.release_markets where release_id = %L$$, pg_temp.id('r1'))), '2', 'an editor sees the candidate and its markets');
select is(pg_temp.as_user('a2', format($$select count(*)::text from public.releases where id = %L$$, pg_temp.id('r1'))), '1', 'an admin sees it');

-- ---------------------------------------------------------------------------
-- Nothing is invented, and physical identity is enforced
-- ---------------------------------------------------------------------------
select is((select concat_ws('/', coalesce(edition_name, '-'), coalesce(edition_kind::text, '-'), coalesce(media_count::text, '-'), media_playability, release_date_precision)
  from public.releases where id = pg_temp.id('r1')), '-/-/-/unknown/unknown', 'a candidate has no edition, kind or medium count unless given');
select ok(pg_temp.keep('r2', pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'rom-cartridge', p_reason => 'Fixture')::text$$, pg_temp.id('g1'), pg_temp.platform('snes')))) not like 'error%',
  'an editor creates a second candidate without a region');
select is((select region_code || '/' || region_unknown_confirmed from public.releases where id = pg_temp.id('r2')), 'unknown/false', 'an unstated region is unknown, and unconfirmed');
select ok(pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'neo-geo-mvs-cartridge', p_reason => 'Fixture')::text$$, pg_temp.id('g1'), pg_temp.platform('snes')))
  like 'error: %releases_platform_id_media_format_code_fkey%', 'a release can''t use a format its platform doesn''t have');
select ok(pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'neo-geo-mvs-cartridge', p_reason => 'Fixture')::text$$, pg_temp.id('g2'), pg_temp.platform('neo-geo-aes')))
  like 'error: %releases_platform_id_media_format_code_fkey%', 'an AES release can''t be on an MVS cartridge');
select ok(pg_temp.keep('r3', pg_temp.as_user('a2', format($$select public.create_release(%L, %L, 'neo-geo-mvs-cartridge', 'asia', p_reason => 'Fixture')::text$$, pg_temp.id('g2'), pg_temp.platform('neo-geo-mvs')))) not like 'error%',
  'an MVS release uses the MVS cartridge');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"slug": "x"}', p_reason => 'Fixture')::text$$, pg_temp.id('r1'))), 'error: invalid changes', 'an unknown field is refused');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"status": "published"}', p_reason => 'Fixture')::text$$, pg_temp.id('r1'))), 'error: invalid changes', 'status can''t be set through an edit');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"verified_at": "2026-01-01"}', p_reason => 'Fixture')::text$$, pg_temp.id('r1'))), 'error: invalid changes', 'verification can''t be set through an edit');
select ok(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"barcode": "ABC123456"}', p_reason => 'Fixture')::text$$, pg_temp.id('r1'))) like 'error: %releases_barcode_check%', 'a barcode must be digits');
select ok(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"languages": ["English"]}', p_reason => 'Fixture')::text$$, pg_temp.id('r1'))) like 'error: %releases_languages_check%', 'languages must be language tags');
select ok(pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'rom-cartridge', 'pal', '{"region_unknown_confirmed": true}', p_reason => 'Fixture')::text$$, pg_temp.id('g1'), pg_temp.platform('snes')))
  like 'error: %releases_region_confirmation%', 'only an unknown region can be confirmed as unknown');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, 'Checked')::text$$, pg_temp.id('r1'))), 'error: release incomplete', 'a release without an edition can''t be verified');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, '')::text$$, pg_temp.id('r1'))), 'error: reason required', 'verification needs a reason');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1}', p_reason => 'Fixture')::text$$, pg_temp.id('r1'))),
  'true', 'an editor sets the edition and medium count');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1}', p_reason => 'Fixture')::text$$, pg_temp.id('r1'))),
  'false', 'repeating the same edit changes nothing');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1}', p_reason => 'Fixture')::text$$, pg_temp.id('r2'))),
  'true', 'the second candidate gets an edition too');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, 'Checked')::text$$, pg_temp.id('r2'))), 'error: release incomplete', 'an unknown region needs explicit confirmation');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"region_unknown_confirmed": true}', p_reason => 'Fixture')::text$$, pg_temp.id('r2'))), 'true', 'an editor confirms the region is unknown');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, 'Region genuinely unknown')::text$$, pg_temp.id('r2'))), 'true', 'then it can be verified');

-- ---------------------------------------------------------------------------
-- Verification, then publication
-- ---------------------------------------------------------------------------
select is(pg_temp.as_user('e9', format($$select pg_temp.publish_release(%L, 'Publish')::text$$, pg_temp.id('r1'))), 'error: release not verified', 'an unverified release can''t be published');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, 'Serial and region checked')::text$$, pg_temp.id('r1'))), 'true', 'another editor verifies the release');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, 'Again')::text$$, pg_temp.id('r1'))), 'false', 'verifying twice changes nothing');
select is((select status::text from public.releases where id = pg_temp.id('r1')), 'under_review', 'verification doesn''t publish');
select is(pg_temp.as_user('e9', format($$select pg_temp.publish_release(%L, '')::text$$, pg_temp.id('r1'))), 'error: reason required', 'publication needs a reason');
select is(pg_temp.as_user('e9', format($$select pg_temp.publish_release(%L, 'Publish')::text$$, pg_temp.id('r1'))), 'error: game not verified', 'a release can''t be published before its game is verified');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_game(%L, 'Title and date checked')::text$$, pg_temp.id('g1'))), 'true', 'another editor verifies the game');
select is((select status::text from public.games where id = pg_temp.id('g1')), 'under_review', 'a verified game stays unpublished until a release is');
select is(pg_temp.as_user('e9', format($$select pg_temp.publish_release(%L, 'First release published')::text$$, pg_temp.id('r1'))), 'true', 'that editor publishes the release');
select lives_ok('set constraints all immediate', 'the publication rules hold at commit');
set constraints all deferred;
select is((select g.status::text || '/' || g.slug || '/' || gp.status::text || '/' || r.status::text from public.games g
  join public.game_platforms gp on gp.game_id = g.id join public.releases r on r.game_id = g.id and r.platform_id = gp.platform_id
  where r.id = pg_temp.id('r1')), 'published/super-metroid/published/published', 'its game and platform were published with it, and the game has a slug');
select is((select count(*)::int from public.releases where id = pg_temp.id('r2') and status = 'published'), 0, 'other releases of the game stay unpublished');
select is(pg_temp.as_user('e9', format($$select pg_temp.publish_release(%L, 'Again')::text$$, pg_temp.id('r1'))), 'false', 'publishing twice changes nothing');
select is(pg_temp.as_user(null, format($$select count(*)::text from public.games g join public.releases r on r.game_id = g.id join public.release_markets m on m.release_id = r.id where r.id = %L$$, pg_temp.id('r1'))),
  '2', 'anon now sees the game, release and markets');
select is(pg_temp.as_user(null, format($$select count(*)::text from public.releases where id = %L$$, pg_temp.id('r2'))), '0', 'but not the unpublished candidate');

-- A second game with the same title gets a different slug
select ok(pg_temp.keep('g3', pg_temp.as_user('e1', $$select public.create_game('Super Metroid', 'game', p_reason => 'Fixture')::text$$)) not like 'error%', 'an editor creates a second game with the same title');
select ok(pg_temp.keep('r4', pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'rom-cartridge', 'ntsc-j', '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1}', p_reason => 'Fixture')::text$$,
  pg_temp.id('g3'), pg_temp.platform('snes')))) not like 'error%', 'with a complete release');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_game(%L, 'Checked')::text || pg_temp.verify_release(%L, 'Checked')::text || pg_temp.publish_release(%L, 'Checked')::text$$,
  pg_temp.id('g3'), pg_temp.id('r4'), pg_temp.id('r4'))), 'truetruetrue', 'verified and published');
select is((select slug from public.games where id = pg_temp.id('g3')), 'super-metroid-2', 'its slug doesn''t collide');

-- ---------------------------------------------------------------------------
-- Edits after verification and after publication
-- ---------------------------------------------------------------------------
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"packaging": "Cardboard box"}', p_reason => 'Fixture')::text$$, pg_temp.id('r2'))), 'true', 'an editor edits a verified, unpublished release');
select is((select verified_at is null and verified_by is null from public.releases where id = pg_temp.id('r2')), true, 'which clears its verification');
select is((select (metadata ->> 'verification_cleared')::boolean from private.audit_events where action = 'catalog_record_updated' and metadata ->> 'id' = pg_temp.id('r2')::text order by id desc limit 1),
  true, 'and the audit row says so');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"packaging": "Cardboard box"}')::text$$, pg_temp.id('r1'))), 'error: reason required', 'a published release needs a reason to change');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"packaging": "Cardboard box"}', 'Seen on the box')::text$$, pg_temp.id('r1'))), 'true', 'with a reason, it is corrected');
select is((select status::text || '/' || (verified_at is not null) from public.releases where id = pg_temp.id('r1')), 'published/true', 'and stays published and verified');
select is(pg_temp.as_user('e1', format($$select public.update_game(%L, '{"title": "Super Metroid (1994)"}', 'Disambiguation')::text$$, pg_temp.id('g1'))), 'true', 'a published game''s title can be corrected');
select is((select slug from public.games where id = pg_temp.id('g1')), 'super-metroid', 'without changing its slug');
select lives_ok('set constraints all immediate', 'a correction alone satisfies the publication rules at commit');
set constraints all deferred;
select throws_ok(format($$update public.games set slug = 'other' where id = %L$$, pg_temp.id('g1')), '23514', 'a published game''s slug can''t be changed', 'even the owner can''t change a published slug');
select throws_ok(format($$update public.releases set status = 'under_review' where id = %L$$, pg_temp.id('r1')), '23514', 'published catalog records can''t be unpublished', 'there''s no unpublishing');
select throws_ok(format($$update public.releases set verified_at = null where id = %L$$, pg_temp.id('r1')), '23514', null, 'a published release stays verified');

-- M10c (D-7): every edit of an unpublished record ends its verification
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, 'Box checked')::text$$, pg_temp.id('r2'))), 'true', 'an editor verifies the edited release again');
select is(pg_temp.as_user('e1', format($$select public.update_release(%L, '{"publisher_name": "Nintendo", "languages": ["en"], "release_date": "1994-04-18", "release_date_precision": "day"}', 'From the box')::text || public.set_release_markets(%L, array['GB'], 'From the box')::text || public.set_release_requirements(%L, '[]', 'None needed')::text$$,
  pg_temp.id('r2'), pg_temp.id('r2'), pg_temp.id('r2'))), 'truetruefalse', 'an editor edits descriptive fields');
select is((select verified_at is null and verified_by is null from public.releases where id = pg_temp.id('r2')), true, 'which ends the verification too');
select is((select count(*)::int from private.audit_events where action = 'catalog_record_updated' and metadata ->> 'id' = pg_temp.id('r2')::text and (metadata ->> 'verification_cleared')::boolean),
  2, 'and the audit row of the first edit says so; the later ones had nothing to clear');
select is(pg_temp.as_user('e1', format($$select public.set_release_components(%L, '[{"kind": "map", "label": "Fold-out map"}]', 'From the box')::text$$, pg_temp.id('r2'))), 'true', 'an editor changes what''s in the box');
select is((select verified_at is null from public.releases where id = pg_temp.id('r2')), true, 'which leaves it unverified');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_game(%L, 'Checked')::text || public.update_game(%L, '{"sort_title": "Pulstar"}', 'Description')::text$$, pg_temp.id('g2'), pg_temp.id('g2'))),
  'truefalse', 'a descriptive game edit that changes nothing returns false');
select is(pg_temp.as_user('e1', format($$select public.update_game(%L, '{"summary": "A side-scrolling shooter."}', 'Description')::text$$, pg_temp.id('g2'))), 'true', 'an editor describes a verified game');
select is((select verified_at is null from public.games where id = pg_temp.id('g2')), true, 'which ends its verification');
select is(pg_temp.as_user('e1', format($$select public.update_game(%L, '{"title": "Pulstar (Neo Geo)"}', 'Retitled')::text$$, pg_temp.id('g2'))), 'true', 'an editor retitles it');
select is((select verified_at is null from public.games where id = pg_temp.id('g2')), true, 'which leaves it unverified');

-- More releases for a game that is already published
select ok(pg_temp.keep('r5', pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'rom-cartridge', 'pal', '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1}', 'From the box')::text$$,
  pg_temp.id('g1'), pg_temp.platform('snes')))) not like 'error%', 'an editor adds another release to a published game');
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, 'Checked')::text || pg_temp.publish_release(%L, 'Second release')::text$$, pg_temp.id('r5'), pg_temp.id('r5'))),
  'truetrue', 'and verifies and publishes it on its own');
select lives_ok('set constraints all immediate', 'the publication rules hold at commit without the game changing');
set constraints all deferred;
select ok(pg_temp.keep('r6', pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'rom-cartridge', 'ntsc-uc', '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1}', 'From the box')::text$$,
  pg_temp.id('g1'), pg_temp.platform('nes')))) not like 'error%', 'an editor adds a release on a new platform for a published game');
select lives_ok('set constraints all immediate', 'a published game may have an unpublished pairing');
set constraints all deferred;
select is(pg_temp.as_user('e9', format($$select pg_temp.verify_release(%L, 'Checked')::text || pg_temp.publish_release(%L, 'New platform')::text$$, pg_temp.id('r6'), pg_temp.id('r6'))),
  'truetrue', 'and publishes it');
select lives_ok('set constraints all immediate', 'its pairing is published with it, at commit');
set constraints all deferred;
select is((select string_agg(gp.status::text, ',' order by p.slug) || '/' || g.slug || '/' || g.status from public.games g join public.game_platforms gp on gp.game_id = g.id join public.platforms p on p.id = gp.platform_id
  where g.id = pg_temp.id('g1') group by g.slug, g.status), 'published,published/super-metroid/published', 'both pairings are published, and the game keeps its slug');
select is((select count(*)::int from private.audit_events where action = 'catalog_record_published' and metadata ->> 'entity' = 'game' and metadata ->> 'id' = pg_temp.id('g1')::text),
  1, 'the game was published once, with its first release');

-- The publication rules, at commit
select throws_ok(format($$update public.releases set status = 'published', verified_at = now(), edition_name = 'Standard', edition_kind = 'standard', media_count = 1 where id = %L; set constraints all immediate$$, pg_temp.id('r3')),
  '23514', 'a release can be published only with its game and platform', 'a release can''t be published without its game');
set constraints all deferred;
select throws_ok(format($$update public.games set status = 'published', slug = 'pulstar', verified_at = now() where id = %L; set constraints all immediate$$, pg_temp.id('g2')),
  '23514', 'a game is published only with a published physical release', 'a game can''t be published without a physical release');
set constraints all deferred;
select throws_ok(format($$insert into public.releases (game_id, platform_id, region_code, edition_name, edition_kind, media_count, media_format_code, packaging, product_code, status, verified_at)
  select game_id, platform_id, region_code, edition_name, edition_kind, media_count, media_format_code, packaging, product_code, 'published', now() from public.releases where id = %L$$, pg_temp.id('r1')),
  '23505', null, 'two published releases can''t share a physical identity');
select throws_ok(format($$update public.releases set status = 'published', edition_name = null where id = %L$$, pg_temp.id('r2')), '23514', null, 'a release can''t be published without an edition');
select throws_ok(format($$update public.releases set status = 'published' where id = %L$$, pg_temp.id('r3')), '23514', null, 'a release can''t be published without verification');

-- ---------------------------------------------------------------------------
-- Relations, pairings and locks
-- ---------------------------------------------------------------------------
select is(pg_temp.as_user('e1', format($$select public.set_game_relation(%L, %L, 'contains', 1::smallint, null, 'Compilation contents')::text$$, pg_temp.id('g2'), pg_temp.id('g1'))),
  'error: only a compilation can contain other games', 'only a compilation can contain games');
select is(pg_temp.as_user('e1', format($$select public.set_game_relation(%L, %L, 'remake_of', null, null, '')::text$$, pg_temp.id('g3'), pg_temp.id('g1'))), 'error: reason required', 'classification needs a reason');
select is(pg_temp.as_user('e1', format($$select public.set_game_relation(%L, %L, 'remake_of', null, null, 'Rebuilt game')::text$$, pg_temp.id('g3'), pg_temp.id('g1'))), 'true', 'an editor records a remake');
select is(pg_temp.as_user(null, format($$select count(*)::text from public.game_relations where source_game_id = %L$$, pg_temp.id('g3'))), '1', 'a relation between published games is public');
select is(pg_temp.as_user('e1', format($$select public.set_game_platform(%L, %L, p_reason => 'Fixture')::text$$, pg_temp.id('g1'), pg_temp.platform('snes'))), 'false', 'an existing pairing isn''t added again');
select is(pg_temp.as_user('e1', format($$select public.set_catalog_field_lock('release', %L, 'product_code', true, 'From the label')::text$$, pg_temp.id('r1'))), 'true', 'an editor locks a field');
select is(pg_temp.as_user('e1', format($$select public.set_catalog_field_lock('release', %L, 'product_code', true, 'Again')::text$$, pg_temp.id('r1'))), 'false', 'locking twice changes nothing');
select is(pg_temp.as_user('e1', format($$select public.set_catalog_field_lock('release', %L, 'status', true, 'No')::text$$, pg_temp.id('r1'))), 'error: invalid changes', 'only editable fields can be locked');
select is(pg_temp.as_user('e1', format($$select public.set_catalog_field_lock('release', %L, 'product_code', false, 'Reopened')::text$$, pg_temp.id('r1'))), 'true', 'an editor unlocks it');

-- ---------------------------------------------------------------------------
-- Losing the role
-- ---------------------------------------------------------------------------
select ok(pg_temp.keep('g4', pg_temp.as_user('b5', $$select public.create_game('Axelay', 'game', p_reason => 'Fixture')::text$$)) not like 'error%', 'an editor works before being suspended');
update public.profiles set account_status = 'suspended' where id = pg_temp.u('b5');
select is(pg_temp.as_user('b5', format($$select public.update_game(%L, '{"summary": "Shooter."}', p_reason => 'Fixture')::text$$, pg_temp.id('g4'))), 'error: not permitted', 'a suspended editor can''t edit');
select is(pg_temp.as_user('b5', format($$select count(*)::text from public.games where id = %L$$, pg_temp.id('g4'))), '0', 'or see unpublished records');
delete from public.staff_roles where user_id = pg_temp.u('a6');
select is(pg_temp.as_user('a6', $$select public.create_game('Axelay', 'game', p_reason => 'Fixture')::text$$), 'error: not permitted', 'a revoked editor can''t edit');

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------
select is(pg_temp.audits('catalog_record_published'), 6, 'each publication is audited: two games and four releases');
select is((select count(*)::int from private.audit_events where action = 'catalog_record_verified' and reason = 'Serial and region checked' and actor_id = pg_temp.u('e9')
  and metadata ->> 'entity' = 'release' and metadata ->> 'id' = pg_temp.id('r1')::text), 1, 'verification records the editor, the reason and the release');
select is((select reason from private.audit_events where action = 'catalog_record_created' and metadata ->> 'id' = pg_temp.id('g1')::text), 'Fixture', 'the audit row keeps the editor''s own reason');
select is((select count(*)::int from private.audit_events where action::text like 'catalog_%' and reason = 'No reason given'), 0, 'no catalog audit row has a reason supplied for the editor');
select is((select count(*)::int from private.audit_events where action::text like 'catalog_%' and target_profile_id is not null), 0, 'catalog audit rows name no account as their target');

-- ---------------------------------------------------------------------------
-- Provenance
-- ---------------------------------------------------------------------------
insert into private.external_providers (code, name) values ('fixture', 'Fixture source');
select throws_ok($$update private.external_providers set commercial_use_cleared = true where code = 'fixture'$$, '23514', null, 'commercial use can''t be cleared without recorded terms');
insert into private.import_runs (id, provider_code, platform_id, source_name, source_sha256, source_fetched_at)
values (pg_temp.u('91'), 'fixture', pg_temp.platform('snes'), 'fixture.dat', repeat('a', 64), now());
insert into private.provider_records (id, provider_code, entity_type, external_id, payload, payload_sha256, import_run_id) values
  (pg_temp.u('92'), 'fixture', 'game', 'Q1', '{"title": "Super Metroid"}', repeat('b', 64), pg_temp.u('91')),
  (pg_temp.u('93'), 'fixture', 'release', 'R1', '{"serial": "SNS-RI-USA"}', repeat('c', 64), pg_temp.u('91'));
select throws_ok(format($$insert into private.provider_records (provider_code, entity_type, external_id, payload, payload_sha256, import_run_id) values ('fixture', 'release', 'R1', '{}', %L, %L)$$, repeat('c', 64), pg_temp.u('91')),
  '23505', null, 'the same source entry is stored once');
select throws_ok(format($$insert into private.release_evidence (release_id, field_name, provider_record_id) values (%L, 'product_code', %L)$$, pg_temp.id('r1'), pg_temp.u('92')),
  '23514', 'release evidence must come from a release-level source record', 'game-level data never counts as release evidence');
select throws_ok(format($$insert into private.release_evidence (release_id, field_name, provider_record_id) values (%L, 'product_code', %L)$$, pg_temp.id('r1'), pg_temp.u('93')),
  '23514', 'release evidence must come from a source record matched to that release', 'an unmatched source record isn''t evidence (M5b)');
update private.provider_records set matched_release_id = pg_temp.id('r1') where id = pg_temp.u('93');
select lives_ok(format($$insert into private.release_evidence (release_id, field_name, provider_record_id) values (%L, 'product_code', %L)$$, pg_temp.id('r1'), pg_temp.u('93')),
  'a release-level record matched to the release can support its fields');
select throws_ok(format($$insert into private.external_references (provider_code, external_id, game_id, release_id) values ('fixture', 'Q1', %L, %L)$$, pg_temp.id('g1'), pg_temp.id('r1')),
  '23514', null, 'an external reference identifies one record');

-- ---------------------------------------------------------------------------
-- Attaching copies, for M6
-- ---------------------------------------------------------------------------
-- Policies call these helpers. Clients can't reach the private schema directly, so
-- call them as the owner with the user's claims.
do $$ begin perform set_config('request.jwt.claims', pg_temp.claims(pg_temp.u('c3'))::text, true); end $$;
select is(private.can_use_release(pg_temp.id('r1')), true, 'a published release can be used');
select is(private.can_use_release(pg_temp.id('r2')), false, 'an unpublished candidate can''t');
select is(private.can_read_release(pg_temp.id('r2')), false, 'and an ordinary user can''t read it');
select ok(has_function_privilege('authenticated', 'private.can_use_release(uuid)', 'execute') and not has_function_privilege('anon', 'private.can_use_release(uuid)', 'execute'),
  'only signed-in users can use the helper, through policies');

-- ---------------------------------------------------------------------------
-- Verification against the reviewed revision (M5b)
-- ---------------------------------------------------------------------------
select ok(pg_temp.keep('r7', pg_temp.as_user('e1', format($$select public.create_release(%L, %L, 'rom-cartridge', 'ntsc-j', '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1}', 'From the box')::text$$,
  pg_temp.id('g1'), pg_temp.platform('snes')))) not like 'error%', 'an editor adds a release to review');
create temp table seen (name text primary key, revision bigint not null);
insert into seen select 'r7', revision from public.releases where id = pg_temp.id('r7');
select is(pg_temp.as_user('e1', format($$select revision::text from public.releases where id = %L$$, pg_temp.id('r7'))), (select revision::text from seen where name = 'r7'), 'the editor reads its revision with it');
-- An import fills an empty field after the editor read the record.
update public.releases set publisher_name = 'Nintendo' where id = pg_temp.id('r7');
select is((select revision from public.releases where id = pg_temp.id('r7')), (select revision + 1 from seen where name = 'r7'), 'any change raises the revision');
select is(pg_temp.as_user('e9', format($$select public.verify_release(%L, 'Checked', %s)::text$$, pg_temp.id('r7'), (select revision from seen where name = 'r7'))), 'error: record changed',
  'verifying a release that changed since it was reviewed is refused');
select is((select (verified_at is null)::text || '/' || (select count(*) from private.audit_events where action = 'catalog_record_verified' and metadata ->> 'id' = pg_temp.id('r7')::text)
  from public.releases where id = pg_temp.id('r7')), 'true/0', 'and verifies and audits nothing');
select is(pg_temp.as_user('e9', format($$select public.verify_release(%L, 'Checked', null)::text$$, pg_temp.id('r7'))), 'error: invalid changes', 'a revision is required');
update seen set revision = (select revision from public.releases where id = pg_temp.id('r7')) where name = 'r7';
select is(pg_temp.as_user('e1', format($$select public.set_release_markets(%L, array['JP'], 'From the box')::text$$, pg_temp.id('r7'))), 'true', 'an editor records markets');
select is((select revision from public.releases where id = pg_temp.id('r7')) > (select revision from seen where name = 'r7'), true, 'which raises the release''s revision too');
select is(pg_temp.as_user('e9', format($$select public.verify_release(%L, 'Checked', %s)::text$$, pg_temp.id('r7'), (select revision from seen where name = 'r7'))), 'error: record changed', 'so a review from before it is stale');
update seen set revision = (select revision from public.releases where id = pg_temp.id('r7')) where name = 'r7';
select is(pg_temp.as_user('e9', format($$select public.verify_release(%L, 'Checked', %s)::text$$, pg_temp.id('r7'), (select revision from seen where name = 'r7'))), 'true', 'verifying the reviewed, current revision works');
select is((select revision from public.releases where id = pg_temp.id('r7')), (select revision from seen where name = 'r7'), 'verifying doesn''t change the revision');
select is((select (metadata ->> 'revision')::bigint from private.audit_events where action = 'catalog_record_verified' and metadata ->> 'id' = pg_temp.id('r7')::text), (select revision from seen where name = 'r7'),
  'the audit row records the revision verified');
-- A change after verification ends it (M10c, D-7), and publishing needs a new review.
update public.releases set local_title = 'Super Metroid JP' where id = pg_temp.id('r7');
select is(pg_temp.as_user('e9', format($$select pg_temp.publish_with_evidence(%L, 'Publish', %s)::text$$, pg_temp.id('r7'), (select revision from seen where name = 'r7'))), 'error: record changed',
  'publishing a release that changed since it was reviewed is refused');
select is((select status::text from public.releases where id = pg_temp.id('r7')), 'under_review', 'and publishes nothing');
update seen set revision = (select revision from public.releases where id = pg_temp.id('r7')) where name = 'r7';
select is(pg_temp.as_user('e9', format($$select pg_temp.publish_with_evidence(%L, 'Publish', %s)::text$$, pg_temp.id('r7'), (select revision from seen where name = 'r7'))), 'error: release not verified',
  'the change ended its verification, so the current revision isn''t verified');
select is(pg_temp.as_user('e9', format($$select public.verify_release(%L, 'Checked again', %s)::text$$, pg_temp.id('r7'), (select revision from seen where name = 'r7'))), 'true', 'it''s verified again as it is');
select is(pg_temp.as_user('e9', format($$select pg_temp.publish_with_evidence(%L, 'Publish', %s)::text$$, pg_temp.id('r7'), (select revision from seen where name = 'r7'))), 'true', 'publishing the current revision works');
select lives_ok('set constraints all immediate', 'and the publication rules hold at commit');
set constraints all deferred;
update public.releases set revision = 1 where id = pg_temp.id('r7');
select is((select revision from public.releases where id = pg_temp.id('r7')) > (select revision from seen where name = 'r7'), true, 'a revision can''t be set back');
insert into seen select 'g2', revision from public.games where id = pg_temp.id('g2');
update public.games set summary = 'Changed after review.' where id = pg_temp.id('g2');
select is(pg_temp.as_user('e9', format($$select public.verify_game(%L, 'Checked', %s)::text$$, pg_temp.id('g2'), (select revision from seen where name = 'g2'))), 'error: record changed',
  'a game that changed since it was reviewed can''t be verified either');
select is((select count(*)::int from unnest(array['public.verify_game(uuid,text)', 'public.verify_release(uuid,text)', 'public.publish_release(uuid,text)']) f where to_regprocedure(f) is not null), 0,
  'the unchecked versions no longer exist');
select is((select count(*)::int from unnest(array['anon', 'authenticated']) r where has_column_privilege(r, 'public.releases', 'revision', 'select') and has_column_privilege(r, 'public.games', 'revision', 'select')
  and not has_column_privilege(r, 'public.releases', 'revision', 'update')), 2, 'clients can read revisions, never write them');

select * from finish();
rollback;
