-- M7b-2c (D3, D14): a merged release is public only if it was published when merged.
-- Written before any merge function exists, so the merges here are made directly, as
-- merge_release will leave them: the submission first, then the release, its submitter
-- cleared. Every read path a collector or visitor has is checked: the release, its
-- pieces, markets and hardware, the picker, search, counts, adding and moving copies,
-- the submission reads, the redirect, and the errors they give.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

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
  perform set_config('role', 'none', true);
  return 'error: ' || sqlerrm;
end $t$;
create function pg_temp.commit_check() returns text language plpgsql as $t$
begin
  set constraints all immediate;
  set constraints all deferred;
  return 'ok';
exception when others then
  return 'error: ' || sqlerrm;
end $t$;
-- How many rows of a release's table a caller sees, by release name.
create function pg_temp.seen(p_actor text, p_table text, p_release text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select count(*)::text from public.%I where %I = %L', p_table,
    case when p_table = 'releases' then 'id' else 'release_id' end, pg_temp.id(p_release)))
$$;
create function pg_temp.resolve(p_actor text, p_release uuid) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select coalesce(public.resolve_merged_release(%L)::text, ''null'')', p_release))
$$;

-- c1: a collector. c3: a submitter. e5: a catalog editor.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['c1', 'c3', 'e5']) as s;
update public.profiles set handle = 'mp_' || right(id::text, 2), handle_changed_at = now()
where id in (select pg_temp.u(s) from unnest(array['c1', 'c3', 'e5']) s);
insert into public.staff_roles (user_id, role) values (pg_temp.u('e5'), 'catalog_editor');

-- M10c (D2): nobody verifies, publishes, excludes or merges a record they created, so
-- the fixtures' records are created by a second catalog editor, fe.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
values (pg_temp.u('fe'), 'authenticated', 'authenticated', 'fe@example.test', now(), '00000000-0000-0000-0000-000000000000');
update public.profiles set handle = 'mp_fx', handle_changed_at = now() where id = pg_temp.u('fe');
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

-- Catalog, made by e5: g "Mrg Quiet Valley" with pub, dup and old (published, SNES).
create function pg_temp.release(p_name text, p_game text, p_region text, p_code text) returns void language plpgsql as $$
declare r uuid;
begin
  perform pg_temp.fx_on();
  r := public.create_release(pg_temp.id(p_game), (select id from public.platforms where slug = 'snes'), 'rom-cartridge', p_region,
    format('{"edition_name": "Standard %s", "edition_kind": "standard", "media_count": 1, "product_code": "%s"}', p_name, p_code)::jsonb, 'Merge tests');
  perform pg_temp.fx_off();
  perform public.set_release_components(r, '[{"kind": "insert", "label": "Manual"}]'::jsonb, 'Merge tests');
  perform public.verify_release(r, 'Merge tests', (select revision from public.releases where id = r));
  perform pg_temp.publish_with_evidence(r, 'Merge tests', (select revision from public.releases where id = r));
  insert into ids values (p_name, r);
end $$;
grant execute on function pg_temp.release(text, text, text, text) to authenticated;
select set_config('request.jwt.claims', pg_temp.claims(pg_temp.u('e5'))::text, true);
select set_config('role', 'authenticated', true);
select pg_temp.fx_on();
insert into ids select 'g', public.create_game('Mrg Quiet Valley', 'game', null, null, null, 'unknown', 'Merge tests');
select pg_temp.fx_off();
select public.verify_game(pg_temp.id('g'), 'Merge tests', (select revision from public.games where id = pg_temp.id('g')));
select pg_temp.release('pub', 'g', 'ntsc-uc', 'MRG-PUB');
select pg_temp.release('dup', 'g', 'pal', 'MRG-DUP');
select pg_temp.release('old', 'g', 'ntsc-j', 'MRG-OLD');
select set_config('role', 'none', true);
select is(pg_temp.commit_check(), 'ok', 'the fixture satisfies the publication rules');

-- c3 submits sub on g, with a piece, a market and a hardware requirement of its own,
-- and adds a copy; e5 starts the review.
insert into ids select 'sub', (pg_temp.as_user('c3', format(
  'select public.submit_release(%L, ''snes'', ''rom-cartridge'', ''pal'', ''{"product_code": "MRG-SECRET", "local_title": "Mrg Hidden Name"}'', ''[{"kind": "insert", "label": "Secret manual"}]'', null, true)::text',
  pg_temp.id('g')))::jsonb ->> 'release_id')::uuid;
insert into public.release_markets (release_id, market_code) values (pg_temp.id('sub'), (select code from public.markets order by code limit 1));
insert into public.release_hardware_requirements (release_id, requirement_code, level)
  values (pg_temp.id('sub'), (select code from public.hardware_requirements order by code limit 1), 'required');
insert into ids values ('cs', private.uuid_v7()), ('c1pub', private.uuid_v7());
-- 4B-1c (A, B): no copy is added onto the submitter's own pending release any more; one made
-- before is kept, inserted here as it exists.
insert into public.collection_items (id, owner_id, release_id) values (pg_temp.id('cs'), pg_temp.u('c3'), pg_temp.id('sub'));
select pg_temp.as_user('c1', format('select public.add_collection_item(%L, %L, ''{}'')::text', pg_temp.id('c1pub'), pg_temp.id('pub')));
insert into ids select 'req', id from public.catalog_change_requests where release_id = pg_temp.id('sub');
select pg_temp.as_user('e5', format('select public.start_submission_review(%L, %L, ''Checking'')::text', pg_temp.id('req'),
  (select version from public.catalog_change_requests where id = pg_temp.id('req'))));
select is(pg_temp.seen('c3', 'releases', 'sub'), '1', 'before the merge, the submitter sees their submission');
select is(pg_temp.seen(null, 'releases', 'sub'), '0', 'and a visitor doesn''t');
create temp table counts_before as select public.list_catalog_platforms()::text as v;
grant select on counts_before to anon, authenticated;

-- ---------------------------------------------------------------------------
-- The constraint
-- ---------------------------------------------------------------------------
select throws_ok(format($q$update public.releases set merged_publicly = true where id = %L$q$, pg_temp.id('old')), '23514', null,
  'only a merged release can be marked as merged publicly');

-- ---------------------------------------------------------------------------
-- An unpublished submission merged into pub, as merge_release will leave it
-- ---------------------------------------------------------------------------
update public.catalog_change_requests set status = 'merged', merged_into_release_id = pg_temp.id('pub'),
  reviewed_by = pg_temp.u('e5'), reviewed_at = now() where id = pg_temp.id('req');
update public.collection_items set release_id = pg_temp.id('pub') where id = pg_temp.id('cs');
update public.releases set status = 'merged', merged_into_id = pg_temp.id('pub'), submitted_by = null where id = pg_temp.id('sub');
select is(pg_temp.commit_check(), 'ok', 'merging an unpublished submission keeps the publication rules');

select is(pg_temp.seen(null, 'releases', 'sub'), '0', 'a visitor can''t read a submission merged while unpublished');
select is(pg_temp.seen('c1', 'releases', 'sub'), '0', 'nor can a collector');
select is(pg_temp.seen('c3', 'releases', 'sub'), '0', 'nor its submitter, who follows it through their submission');
select is(pg_temp.seen('e5', 'releases', 'sub'), '1', 'catalog editors still can');
select is(pg_temp.seen(null, 'release_components', 'sub') || pg_temp.seen('c1', 'release_components', 'sub') || pg_temp.seen('c3', 'release_components', 'sub'),
  '000', 'its pieces are hidden from visitors, collectors and the submitter');
select is(pg_temp.seen(null, 'release_markets', 'sub') || pg_temp.seen('c1', 'release_markets', 'sub'), '00', 'and its markets');
select is(pg_temp.seen(null, 'release_hardware_requirements', 'sub') || pg_temp.seen('c1', 'release_hardware_requirements', 'sub'), '00', 'and its hardware requirements');
select is(pg_temp.seen('e5', 'release_components', 'sub'), '1', 'editors still see its pieces');
select is(pg_temp.as_user('c1', format('select count(*)::text from public.releases where merged_into_id = %L', pg_temp.id('pub'))), '0',
  'no one finds it by what it was merged into');

select is(pg_temp.resolve(null, pg_temp.id('sub')), 'null', 'its address doesn''t redirect');
select is(pg_temp.resolve('c3', pg_temp.id('sub')), 'null', 'not even for its submitter');
select is(pg_temp.resolve(null, pg_temp.id('sub')), pg_temp.resolve(null, private.uuid_v7()), 'exactly as for an id that doesn''t exist');
select is(pg_temp.as_user(null, format('select public.get_release_picker(''mrg-quiet-valley'', null, null, %L) -> ''selection'' ->> ''release_id''', pg_temp.id('sub'))),
  '', 'the game page doesn''t select it');
select ok(pg_temp.as_user(null, format('select public.get_release_picker(%L, null, null, null)::text', pg_temp.id('g'))) not like '%' || pg_temp.id('sub') || '%',
  'or list it');
select is(pg_temp.as_user(null, 'select jsonb_array_length(public.search_catalog(''MRG-SECRET'', null, 20, null) -> ''items'')::text'), '0',
  'search doesn''t find it by its product code');
select is(pg_temp.as_user(null, 'select jsonb_array_length(public.search_catalog(''Mrg Hidden Name'', null, 20, null) -> ''items'')::text'), '0',
  'or by its local title');
select is(pg_temp.as_user(null, 'select public.list_catalog_platforms()::text'), (select v from counts_before), 'and the catalog counts don''t change');

select is(pg_temp.as_user('c1', format('select public.add_collection_item(%L, %L, ''{}'')::text', private.uuid_v7(), pg_temp.id('sub'))),
  pg_temp.as_user('c1', format('select public.add_collection_item(%L, %L, ''{}'')::text', private.uuid_v7(), private.uuid_v7())),
  'adding a copy to it fails as for an id that doesn''t exist');
select is(pg_temp.as_user('c3', format('select public.add_collection_item(%L, %L, ''{}'')::text', private.uuid_v7(), pg_temp.id('sub'))),
  'error: release unavailable', 'even for its submitter');
select is(pg_temp.as_user('c1', format('select pg_temp.legacy_relink(%L, %L)::text', pg_temp.id('c1pub'), pg_temp.id('sub'))),
  pg_temp.as_user('c1', format('select pg_temp.legacy_relink(%L, %L)::text', pg_temp.id('c1pub'), private.uuid_v7())),
  'and so does moving a copy to it');
select is(pg_temp.as_user('c1', format('select coalesce(public.my_submission_for_release(%L)::text, ''null'')', pg_temp.id('sub'))), 'null',
  'a collector reads no submission for it');
select is(pg_temp.as_user('c1', format('select coalesce(public.get_my_release_copies(%L)::text, ''null'')', pg_temp.id('sub'))),
  pg_temp.as_user('c1', format('select coalesce(public.get_my_release_copies(%L)::text, ''null'')', private.uuid_v7())), 'nor any copies');
select is(pg_temp.as_user('c3', format('select public.get_my_submission(%L) ->> ''status''', pg_temp.id('req'))), 'merged',
  'its submitter reads their submission as merged');
select is(pg_temp.as_user('c3', format('select public.get_my_collection_item(%L) -> ''release'' ->> ''id''', pg_temp.id('cs'))), pg_temp.id('pub')::text,
  'and their copy on the release it was merged into');

-- ---------------------------------------------------------------------------
-- A published release merged into pub
-- ---------------------------------------------------------------------------
update public.releases set status = 'merged', merged_into_id = pg_temp.id('pub'), merged_publicly = true where id = pg_temp.id('dup');
select is(pg_temp.commit_check(), 'ok', 'merging a published duplicate keeps the publication rules');
select is(pg_temp.seen(null, 'releases', 'dup'), '1', 'a release that was published stays readable when merged');
select is(pg_temp.seen(null, 'release_components', 'dup'), '1', 'with its pieces');
select is(pg_temp.resolve(null, pg_temp.id('dup')), format('{"game_slug": "mrg-quiet-valley", "release_id": "%s"}', pg_temp.id('pub')),
  'and its address redirects to the release it was merged into');
select is(pg_temp.resolve(null, pg_temp.id('pub')), 'null', 'a published release doesn''t redirect');

-- A merged release is followed only through public steps, and only to a public release.
savepoint chain;
update public.releases set status = 'merged', merged_into_id = pg_temp.id('dup'), merged_publicly = true where id = pg_temp.id('old');
select is(pg_temp.resolve(null, pg_temp.id('old'))::jsonb ->> 'release_id', pg_temp.id('pub')::text, 'a merged release is followed through public steps');
rollback to savepoint chain;
update public.releases set status = 'merged', merged_into_id = pg_temp.id('sub'), merged_publicly = true where id = pg_temp.id('old');
select is(pg_temp.resolve(null, pg_temp.id('old')), 'null', 'but never through one merged while unpublished');
rollback to savepoint chain;

select ok(not has_column_privilege('anon', 'public.releases', 'merged_publicly', 'select')
          and not has_column_privilege('authenticated', 'public.releases', 'merged_publicly', 'select'),
          'clients aren''t granted the flag itself');
select ok((select prosecdef and proconfig = array['search_path=""'] from pg_proc where oid = 'public.resolve_merged_release(uuid)'::regprocedure)
          and not has_function_privilege('service_role', 'public.resolve_merged_release(uuid)', 'execute'),
          'resolve_merged_release runs as its owner with an empty search path, for visitors and signed-in users');

select * from finish();
rollback;
