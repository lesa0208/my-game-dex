-- M7b-1 follow-up: imports and private submissions. A source entry whose title matches a
-- Since M11b-1a this runs on mega-drive, a cartridge platform with one format, so the automatic
-- candidate path is still covered: snes now has several cartridge formats, and its release
-- entries are held for an editor (44_physical_media_formats.test.sql).
-- collector's pending submission never matches it, changes it or takes it over;
-- published records and import-owned candidates are matched as before.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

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
create temp table ids (name text primary key, id uuid not null);
grant all on ids to authenticated, anon;
create function pg_temp.id(p text) returns uuid language sql stable as $$ select id from ids where name = p $$;
grant execute on function pg_temp.id(text) to authenticated, anon;

create function pg_temp.as_user(p_actor text, p_sql text) returns text language plpgsql as $t$
declare r text;
begin
  perform set_config('request.jwt.claims', pg_temp.claims(pg_temp.u(p_actor))::text, true);
  perform set_config('role', 'authenticated', true);
  execute p_sql into r;
  perform set_config('role', 'none', true);
  return coalesce(r, '');
exception when others then
  perform set_config('role', 'none', true);
  return 'error: ' || sqlerrm;
end $t$;
-- A new game submitted by a collector, naming its game and release.
create function pg_temp.subgame(p_name text, p_actor text, p_title text) returns void language plpgsql as $$
declare r jsonb := pg_temp.as_user(p_actor, format('select public.submit_game(%L, %L, %L, %L, %L, %L, %L, %L, %L, %L)::text',
  p_title, 'game', null, 'mega-drive', 'rom-cartridge', 'pal', '{}', '[]', null, true))::jsonb;
begin
  insert into ids values (p_name || '-g', (r ->> 'game_id')::uuid), (p_name || '-r', (r ->> 'release_id')::uuid);
end $$;

create function pg_temp.rec(p_external_id text) returns uuid language sql stable as $$
  select id from private.provider_records where provider_code = 'fixture-private' and external_id = p_external_id order by id desc limit 1 $$;
create function pg_temp.run() returns uuid language sql stable as $$ select id from private.import_runs where provider_code = 'fixture-private' and status = 'running' limit 1 $$;
create function pg_temp.apply(p_external_id text) returns jsonb language sql as $$
  select catalog_import.apply_record(pg_temp.run(), pg_temp.u('e9'), pg_temp.rec(p_external_id), null) $$;
create function pg_temp.stage(p jsonb) returns jsonb language sql as $$ select catalog_import.stage_records(pg_temp.run(), pg_temp.u('e9'), p, null) $$;
-- Everything about a game an import could change: its row, its releases, pairings,
-- title keys and source links.
create function pg_temp.footprint(p_game uuid) returns text language sql stable as $$
  select concat_ws('/', g.revision, g.status, g.first_release_precision,
    (select count(*) from public.releases r where r.game_id = g.id),
    (select count(*) from public.game_platforms gp where gp.game_id = g.id),
    (select count(*) from private.game_title_keys k where k.game_id = g.id),
    (select count(*) from private.external_references x where x.game_id = g.id),
    (select count(*) from private.provider_records pr where pr.matched_game_id = g.id))
  from public.games g where g.id = p_game $$;

-- a1, a2: collectors (a2's account is deleted later). e5: catalog editor.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['a1', 'a2', 'e5']) as s;
update public.profiles set handle = 'imp_' || right(id::text, 2), handle_changed_at = now() where id in (pg_temp.u('a1'), pg_temp.u('a2'), pg_temp.u('e5'));
insert into public.staff_roles (user_id, role) values (pg_temp.u('e5'), 'catalog_editor');

-- M10c (D2): nobody verifies, publishes, excludes or merges a record they created, so
-- the fixtures' records are created by a second catalog editor, fe.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
values (pg_temp.u('fe'), 'authenticated', 'authenticated', 'fe@example.test', now(), '00000000-0000-0000-0000-000000000000');
update public.profiles set handle = 'imp_fx', handle_changed_at = now() where id = pg_temp.u('fe');
insert into public.staff_roles (user_id, role) values (pg_temp.u('fe'), 'catalog_editor');
select pg_temp.claims(pg_temp.u('fe')) is not null as fixture_editor_ready;
create function pg_temp.fx_on() returns void language plpgsql as $fx$
begin
  perform set_config('test.claims_before_fixture', coalesce(current_setting('request.jwt.claims', true), ''), true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u('fe'), 'role', 'authenticated', 'aal', 'aal2', 'session_id', pg_temp.u('fe'))::text, true);
end $fx$;
create function pg_temp.fx_off() returns void language plpgsql as $fx$
begin
  perform set_config('request.jwt.claims', current_setting('test.claims_before_fixture', true), true);
end $fx$;
grant execute on function pg_temp.fx_on(), pg_temp.fx_off() to authenticated, anon;

-- Published and editor-made games, which imports keep matching.
select set_config('request.jwt.claims', pg_temp.claims(pg_temp.u('e5'))::text, true);
select set_config('role', 'authenticated', true);
select pg_temp.fx_on();
insert into ids select 'pub', public.create_game('Zqp Harbor Run', 'game', null, null, null, 'unknown', 'Import privacy tests');
select pg_temp.fx_off();
select public.verify_game(pg_temp.id('pub'), 'Import privacy tests', (select revision from public.games where id = pg_temp.id('pub')));
select pg_temp.fx_on();
insert into ids select 'pub-r', public.create_release(pg_temp.id('pub'), (select id from public.platforms where slug = 'mega-drive'), 'rom-cartridge', 'ntsc-uc',
  '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1, "product_code": "ZQP-PUB"}', 'Import privacy tests');
select pg_temp.fx_off();
select public.verify_release(pg_temp.id('pub-r'), 'Import privacy tests', (select revision from public.releases where id = pg_temp.id('pub-r')));
select pg_temp.publish_with_evidence(pg_temp.id('pub-r'), 'Import privacy tests', (select revision from public.releases where id = pg_temp.id('pub-r')));
select pg_temp.fx_on();
insert into ids select 'draft', public.create_game('Zqp Editor Draft', 'game', null, null, null, 'unknown', 'Import privacy tests');
select pg_temp.fx_off();
select public.set_game_platform(pg_temp.id('draft'), (select id from public.platforms where slug = 'mega-drive'), 'Import privacy tests');
select set_config('role', 'none', true);

-- Private submissions with titles an import will collide with.
select pg_temp.subgame('lantern', 'a1', 'Zqp Lantern Sails');
select pg_temp.subgame('copper', 'a1', 'Zqp Copper Harbor');
select pg_temp.subgame('moon', 'a1', 'Zqp Moon Saga');
select pg_temp.subgame('orphan', 'a2', 'Zqp Orphan Isle');
insert into ids select 'serial-r', (pg_temp.as_user('a1', format('select public.submit_release(%L, %L, %L, %L, %L, %L, %L, %L)::text',
  pg_temp.id('pub'), 'mega-drive', 'rom-cartridge', 'pal', '{"product_code": "ZQP-SER"}', '[]', null, true))::jsonb ->> 'release_id')::uuid;
delete from auth.users where id = pg_temp.u('a2');
create temp table before as select name, pg_temp.footprint(id) as f from ids where name like '%-g';

select is((select submitted_by is null from public.games where id = pg_temp.id('orphan-g')), true, 'one submitter''s account is deleted, leaving an unowned submission');
select ok(not has_function_privilege('catalog_importer', 'private.import_private_game(public.games)', 'execute')
          and not has_function_privilege('authenticated', 'private.import_private_release(public.releases)', 'execute'), 'the new checks are private');

insert into private.external_providers (code, name) values ('fixture-private', 'Private submissions fixture');
select private.record_provider_clearance('fixture-private', true, null, repeat('6', 64), 'Import privacy test fixture');
select ok(catalog_import.start_run('fixture-private', 'mega-drive', 'private.json', repeat('5', 64), now(), repeat('6', 64), 'Import privacy tests', pg_temp.u('e9')) is not null, 'an import starts');

-- ---------------------------------------------------------------------------
-- Games with a pending submission's title
-- ---------------------------------------------------------------------------
select is(pg_temp.stage('[
  {"entity_type": "game", "external_id": "ZP1", "payload": {"title": "Zqp Lantern Sails", "titles": ["Zqp Lantern Sails"]}},
  {"entity_type": "game", "external_id": "ZP2", "payload": {"title": "Zqp CopperHarbor", "titles": ["Zqp CopperHarbor"]}},
  {"entity_type": "game", "external_id": "ZP3", "payload": {"title": "Zqp Editor Draft", "titles": ["Zqp Editor Draft"]}}]') ->> 'new', '3', 'game entries are staged');
select is(pg_temp.apply('ZP1') ->> 'outcome', 'created', 'a game with a pending submission''s exact title gets its own candidate');
select isnt((select x.game_id from private.external_references x where x.provider_code = 'fixture-private' and x.external_id = 'ZP1'), pg_temp.id('lantern-g'),
            'not the submission');
select is((select status::text from public.games g join private.external_references x on x.game_id = g.id where x.provider_code = 'fixture-private' and x.external_id = 'ZP1'),
          'under_review', 'which waits for review like any candidate');
select is(pg_temp.apply('ZP2') ->> 'outcome', 'created', 'equal ignoring word breaks: also its own candidate');
select ok(not exists (select 1 from private.provider_records pr where pr.provider_code = 'fixture-private'
            and (pr.match_notes ->> 'candidates') like '%' || pg_temp.id('copper-g')::text || '%'), 'the submission is never named as a candidate');
select is(pg_temp.apply('ZP3') ->> 'outcome', 'ambiguous', 'an editor''s unpublished game is still found as a possible duplicate');

-- ---------------------------------------------------------------------------
-- Releases with a pending submission's title or serial
-- ---------------------------------------------------------------------------
select is(pg_temp.stage('[
  {"entity_type": "release", "external_id": "Zqp Lantern Sails (Japan)", "payload": {"title": "Zqp Lantern Sails", "region_codes": ["ntsc-j"]}},
  {"entity_type": "release", "external_id": "Zqp Orphan Isle (USA)", "payload": {"title": "Zqp Orphan Isle", "region_codes": ["ntsc-uc"]}},
  {"entity_type": "release", "external_id": "Zqp Moon Saga - The Return (Japan)", "payload": {"title": "Zqp Moon Saga - The Return", "region_codes": ["ntsc-j"]}},
  {"entity_type": "release", "external_id": "Zqp Harbor Run (Europe)", "payload": {"title": "Zqp Harbor Run", "region_codes": ["pal"], "serial": "ZQP-SER"}}]') ->> 'new', '4', 'release entries are staged');
select is(pg_temp.apply('Zqp Lantern Sails (Japan)') ->> 'game_id', (select x.game_id::text from private.external_references x where x.provider_code = 'fixture-private' and x.external_id = 'ZP1'),
          'a release titled like a submission goes on the import''s own game');
select is(pg_temp.apply('Zqp Orphan Isle (USA)') ->> 'outcome', 'unmatched', 'with only an unowned submission of that title, it matches nothing');
select is(pg_temp.apply('Zqp Moon Saga - The Return (Japan)') ->> 'outcome', 'unmatched', 'a submission is never suggested by its main title either');
select is(pg_temp.apply('Zqp Harbor Run (Europe)') ->> 'outcome', 'created', 'a release of a published game is created as before');
select is((select r.game_id from public.releases r join private.external_references x on x.release_id = r.id where x.provider_code = 'fixture-private' and x.external_id = 'Zqp Harbor Run (Europe)'),
          pg_temp.id('pub'), 'on the published game');
select ok(not ((select match_notes from private.provider_records where id = pg_temp.rec('Zqp Harbor Run (Europe)')) ? 'serial_also_on'),
          'and a pending submission with the same serial isn''t noted against it');

-- ---------------------------------------------------------------------------
-- The submissions are untouched
-- ---------------------------------------------------------------------------
select is((select string_agg(b.name || '=' || (b.f = pg_temp.footprint(pg_temp.id(b.name)))::text, ',' order by b.name) from before b),
          'copper-g=true,lantern-g=true,moon-g=true,orphan-g=true', 'no submitted game changed: no release, pairing, title key, source link or field added');
select is((select count(*)::int from private.release_evidence e where e.release_id in (pg_temp.id('lantern-r'), pg_temp.id('serial-r'), pg_temp.id('orphan-r'))), 0,
          'no source evidence is attached to a submitted release');
select is((select string_agg(status::text, ',' order by id) from public.catalog_change_requests where game_id in (pg_temp.id('lantern-g'), pg_temp.id('copper-g'), pg_temp.id('moon-g'), pg_temp.id('orphan-g'))),
          'open,open,open,open', 'and their review requests are still open');

-- ---------------------------------------------------------------------------
-- Once published, a submission is matched like any record
-- ---------------------------------------------------------------------------
-- The review table has no client grant, so its id and versions are read here, as a page would get them.
insert into ids select 'moon', id from public.catalog_change_requests where game_id = pg_temp.id('moon-g');
create function pg_temp.ver() returns integer language sql as $$ select version from public.catalog_change_requests where id = pg_temp.id('moon') $$;
select pg_temp.as_user('e5', format('select public.start_submission_review(%L, %L, %L)::text', pg_temp.id('moon'), pg_temp.ver(), 'Import privacy tests'));
select pg_temp.as_user('e5', format('select public.update_release(%L, %L, %L)::text', pg_temp.id('moon-r'),
  '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1}', 'Import privacy tests'));
select pg_temp.as_user('e5', format('select pg_temp.approve_with_evidence(%L, %L, %L, %L, %L, null)::text', pg_temp.id('moon'), pg_temp.ver(),
  (select revision from public.releases where id = pg_temp.id('moon-r')), (select revision from public.games where id = pg_temp.id('moon-g')), 'Import privacy tests'));
select is((select status::text from public.games where id = pg_temp.id('moon-g')), 'published', 'a submitted game is approved and published');
select is(pg_temp.stage('[{"entity_type": "release", "external_id": "Zqp Moon Saga (USA)", "payload": {"title": "Zqp Moon Saga", "region_codes": ["ntsc-uc"]}}]') ->> 'new', '1',
          'a release entry with its title is staged');
select is(pg_temp.apply('Zqp Moon Saga (USA)') ->> 'game_id', pg_temp.id('moon-g')::text, 'and now matches it, as a public game');

select * from finish();
rollback;
