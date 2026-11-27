-- M7b-2a: copies keep their piece records when their release changes, the late release
-- check, and owners moving their own copies. Concurrent status changes are tested in
-- scripts/db-relink-checks.mjs, where two sessions really overlap.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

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
create function pg_temp.new_id(p text) returns void language sql as $$ insert into ids values (p, private.uuid_v7()) $$;
create function pg_temp.add(p_actor text, p_item text, p_release text, p_details text default '{}') returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.add_collection_item(%L, %L, %L)::text', pg_temp.id(p_item), pg_temp.id(p_release), p_details))
$$;
create function pg_temp.relink(p_actor text, p_item text, p_release text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select pg_temp.legacy_relink(%L, %L)::text', pg_temp.id(p_item), pg_temp.id(p_release)))
$$;
-- Everything stored about a copy except which release it's on and when it changed.
create function pg_temp.copy_state(p_item text) returns text language sql stable as $$
  select concat_ws(' | ',
    (select (to_jsonb(c) - array['release_id', 'updated_at', 'record_status', 'invalidated_at'])::text from public.collection_items c where c.id = pg_temp.id(p_item)),
    (select to_jsonb(p)::text from public.collection_item_private p where p.item_id = pg_temp.id(p_item)),
    (select string_agg(to_jsonb(x)::text, ',' order by x.kind, x.label) from public.collection_item_components x where x.item_id = pg_temp.id(p_item)))
$$;
create function pg_temp.on_release(p_item text) returns uuid language sql stable as $$ select release_id from public.collection_items where id = pg_temp.id(p_item) $$;

-- c1: owner. c2: another collector. c3: suspended later. e5: catalog editor.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['c1', 'c2', 'c3', 'e5']) as s;
update public.profiles set handle = 'rl_' || right(id::text, 2), handle_changed_at = now() where id in (select pg_temp.u(s) from unnest(array['c1', 'c2', 'c3', 'e5']) s);
insert into public.staff_roles (user_id, role) values (pg_temp.u('e5'), 'catalog_editor');

-- M10c (D2): nobody verifies, publishes, excludes or merges a record they created, so
-- the fixtures' records are created by a second catalog editor, fe.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
values (pg_temp.u('fe'), 'authenticated', 'authenticated', 'fe@example.test', now(), '00000000-0000-0000-0000-000000000000');
update public.profiles set handle = 'rl_fx', handle_changed_at = now() where id = pg_temp.u('fe');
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

-- A published game with releases on SNES (two published, one excluded later, one an
-- editor's draft) and on NES.
create function pg_temp.release(p_name text, p_platform text, p_region text, p_pieces text, p_publish boolean default true) returns void language plpgsql as $$
declare r uuid;
begin
  perform pg_temp.fx_on();
  r := public.create_release(pg_temp.id('g'), (select id from public.platforms where slug = p_platform), 'rom-cartridge', p_region,
    format('{"edition_name": "Standard %s", "edition_kind": "standard", "media_count": 1}', p_name)::jsonb, 'Relink tests');
  perform pg_temp.fx_off();
  perform public.set_release_components(r, p_pieces::jsonb, 'Relink tests');
  if p_publish then
    perform public.verify_release(r, 'Relink tests', (select revision from public.releases where id = r));
    perform pg_temp.publish_with_evidence(r, 'Relink tests', (select revision from public.releases where id = r));
  end if;
  insert into ids values (p_name, r);
end $$;
grant execute on function pg_temp.release(text, text, text, text, boolean) to authenticated;
select set_config('request.jwt.claims', pg_temp.claims(pg_temp.u('e5'))::text, true);
select set_config('role', 'authenticated', true);
select pg_temp.fx_on();
insert into ids select 'g', public.create_game('Rlk Copper Coast', 'game', null, null, null, 'unknown', 'Relink tests');
select pg_temp.fx_off();
select public.verify_game(pg_temp.id('g'), 'Relink tests', (select revision from public.games where id = pg_temp.id('g')));
select pg_temp.release('us', 'snes', 'ntsc-uc', '[{"kind": "insert", "label": "Manual"}, {"kind": "artwork", "label": "Poster"}]');
select pg_temp.release('eu', 'snes', 'pal', '[{"kind": "insert", "label": "Manual"}, {"kind": "map", "label": "World map"}]');
select pg_temp.release('jp', 'snes', 'ntsc-j', '[]');
select pg_temp.release('nes', 'nes', 'ntsc-uc', '[]');
select pg_temp.release('draft', 'snes', 'unknown', '[]', false);
select set_config('role', 'none', true);
-- Pending submissions by c1 and by c2.
insert into ids select 'mine', (pg_temp.as_user('c1', format('select public.submit_release(%L, ''snes'', ''rom-cartridge'', ''pal'', ''{"product_code": "RLK-C1"}'', ''[]'', null, true)::text', pg_temp.id('g')))::jsonb ->> 'release_id')::uuid;
insert into ids select 'theirs', (pg_temp.as_user('c2', format('select public.submit_release(%L, ''snes'', ''rom-cartridge'', ''pal'', ''{"product_code": "RLK-C2"}'', ''[]'', null, true)::text', pg_temp.id('g')))::jsonb ->> 'release_id')::uuid;

-- c1's copy, with everything recorded.
select pg_temp.new_id('a');
select pg_temp.add('c1', 'a', 'us', '{"completeness": "complete", "box_condition": "good", "media_condition": "very_good", "acquired_on": "2020-05-01", "purchase_price": "49.99", "currency": "EUR", "notes": "From a fair", "storage_location": "Shelf A", "components": [{"kind": "insert", "label": "Manual", "condition": "good"}, {"kind": "artwork", "label": "Poster", "condition": "fair"}]}');
create temp table before_a as select pg_temp.copy_state('a') as state, (select updated_at from public.collection_items where id = pg_temp.id('a')) as updated_at;

-- ---------------------------------------------------------------------------
-- Who can relink
-- ---------------------------------------------------------------------------
select ok(pg_temp.relink(null, 'a', 'eu') like 'error: permission denied%', 'a visitor can''t');
select is(pg_temp.relink('c2', 'a', 'eu'), 'error: item unavailable', 'another collector can''t move someone''s copy');
select is(pg_temp.on_release('a'), pg_temp.id('us'), 'which stays where it was');
select ok(not has_column_privilege('authenticated', 'public.collection_items', 'release_id', 'update'), 'clients still can''t change a copy''s release');
select ok(pg_temp.as_user('c1', format('update public.collection_items set release_id = %L where id = %L returning id::text', pg_temp.id('eu'), pg_temp.id('a'))) like 'error: permission denied%',
          'not even the owner, directly');
select ok(pg_temp.as_user('c1', format('update public.collection_items set record_status = ''active'', owner_id = %L where id = %L returning id::text', pg_temp.u('c2'), pg_temp.id('a'))) like 'error: permission denied%',
          'or any other column the function sets');
select ok((select prosecdef from pg_proc where oid = 'public.relink_my_copy(uuid, uuid)'::regprocedure)
          and (select proconfig from pg_proc where oid = 'public.relink_my_copy(uuid, uuid)'::regprocedure) = array['search_path=""'], 'relinking runs as its owner with an empty search path');
select ok(not has_function_privilege('anon', 'public.relink_my_copy(uuid, uuid)', 'execute') and not has_function_privilege('service_role', 'public.relink_my_copy(uuid, uuid)', 'execute'),
          'only signed-in users may call it');

-- ---------------------------------------------------------------------------
-- Which releases it can move to
-- ---------------------------------------------------------------------------
select is(pg_temp.relink('c1', 'a', 'nes'), 'error: other platform', 'not to another platform');
select is(pg_temp.relink('c1', 'a', 'theirs'), 'error: release unavailable', 'not to someone else''s pending submission');
select is(pg_temp.as_user('c1', format('select pg_temp.legacy_relink(%L, %L)::text', pg_temp.id('a'), private.uuid_v7())), 'error: release unavailable',
          'which reads exactly like a release that doesn''t exist');
select is(pg_temp.relink('c1', 'a', 'draft'), 'error: release unavailable', 'nor to an editor''s unpublished release');
update public.releases set status = 'excluded' where id = pg_temp.id('jp');
select is(pg_temp.relink('c1', 'a', 'jp'), 'error: release unavailable', 'nor to an excluded release');
select is(pg_temp.copy_state('a'), (select state from before_a), 'a refused move changes nothing');

-- ---------------------------------------------------------------------------
-- Moving keeps everything
-- ---------------------------------------------------------------------------
select is(pg_temp.relink('c1', 'a', 'eu')::jsonb, jsonb_build_object('moved', true, 'release_id', pg_temp.id('eu'), 'record_status', 'active'), 'the owner moves their copy to another release of the platform');
select is(pg_temp.on_release('a'), pg_temp.id('eu'), 'it''s on the new release');
select is(pg_temp.copy_state('a'), (select state from before_a), 'its id, conditions, private details and every piece record are unchanged');
select is((select string_agg(label || '=' || condition, ',' order by label) from public.collection_item_components where item_id = pg_temp.id('a')), 'Manual=good,Poster=fair',
          'including the poster, which the new release doesn''t list');
select ok((select updated_at from public.collection_items where id = pg_temp.id('a')) >= (select updated_at from before_a), 'its change time moves on');
select is(pg_temp.as_user('c1', format('select public.get_my_collection_item(%L)::text', pg_temp.id('a')))::jsonb ->> 'status', 'owned', 'and it still counts as owned');
create temp table after_move as select updated_at from public.collection_items where id = pg_temp.id('a');
select is(pg_temp.relink('c1', 'a', 'eu')::jsonb ->> 'moved', 'false', 'moving it to the release it''s on changes nothing');
select is((select updated_at from public.collection_items where id = pg_temp.id('a')), (select updated_at from after_move), 'not even its change time');
select is(pg_temp.as_user('c1', format('select public.update_collection_item(%L, %L)::text', pg_temp.id('a'), '{"remove_components": [{"kind": "artwork", "label": "Poster"}]}')), 'true',
          'only the owner removes the record of an unlisted piece');
select is(pg_temp.as_user('c1', format('select public.update_collection_item(%L, %L)::text', pg_temp.id('a'), '{"components": [{"kind": "map", "label": "World map"}, {"kind": "insert", "label": "Manual", "condition": "good"}]}')), 'true',
          'and can record a piece the new release lists');
select is(pg_temp.as_user('c1', format('select public.update_collection_item(%L, %L)::text', pg_temp.id('a'), '{"components": [{"kind": "artwork", "label": "Sticker"}]}')), 'error: component unavailable',
          'but still not one it doesn''t');
-- 4B-1b (L1): a copy no longer moves onto a release that isn't published, the owner's own
-- pending submission included.
select is(pg_temp.relink('c1', 'a', 'mine'), 'error: release unavailable', 'a copy can''t move to the owner''s own pending submission (4B-1b, L1)');
select is(pg_temp.as_user('c1', format('select public.get_my_collection_item(%L)::text', pg_temp.id('a')))::jsonb ->> 'status', 'owned', 'it stays on its published release');

-- A copy of a submission that wasn't approved.
select pg_temp.new_id('b');
-- 4B-1c (A, B): no copy is added onto the owner's own submission any more; one made before is
-- kept, inserted here as it exists.
insert into public.collection_items (id, owner_id, release_id) values (pg_temp.id('b'), pg_temp.u('c1'), pg_temp.id('mine'));
insert into public.collection_item_private (item_id, owner_id, notes) values (pg_temp.id('b'), pg_temp.u('c1'), 'Mine');
update public.releases set status = 'rejected' where id = pg_temp.id('mine');
select is(pg_temp.relink('c1', 'b', 'us')::jsonb ->> 'moved', 'true', 'a not-approved copy moves to a published release');
select is((select notes from public.collection_item_private where item_id = pg_temp.id('b')), 'Mine', 'with its details');

-- Preserved copies.
select pg_temp.new_id('p');
select pg_temp.add('c1', 'p', 'us', '{"notes": "Preserved", "components": [{"kind": "artwork", "label": "Poster"}]}');
-- As an exclusion will do it: the copy is on the release, then the release is excluded.
update public.releases set status = 'published' where id = pg_temp.id('jp');
update public.collection_items set release_id = pg_temp.id('jp') where id = pg_temp.id('p');
update public.releases set status = 'excluded' where id = pg_temp.id('jp');
update public.collection_items set record_status = 'invalid_preserved', invalidated_at = now() where id = pg_temp.id('p');
select is(pg_temp.relink('c1', 'p', 'draft'), 'error: release unavailable', 'a preserved copy can''t move to a release it can''t use');
select is((select record_status::text from public.collection_items where id = pg_temp.id('p')), 'invalid_preserved', 'and stays preserved');
select is(pg_temp.relink('c1', 'p', 'eu')::jsonb, jsonb_build_object('moved', true, 'release_id', pg_temp.id('eu'), 'record_status', 'active'), 'moving it to a usable release recovers it');
select is((select row(record_status, invalidated_at is null)::text from public.collection_items where id = pg_temp.id('p')), '(active,t)', 'it''s active again');
select is((select notes from public.collection_item_private where item_id = pg_temp.id('p')) || '/' || (select string_agg(label, ',') from public.collection_item_components where item_id = pg_temp.id('p')),
          'Preserved/Poster', 'with its details and piece records');

-- A suspended owner.
select pg_temp.new_id('s');
select pg_temp.add('c3', 's', 'us');
update public.profiles set account_status = 'suspended' where id = pg_temp.u('c3');
select is(pg_temp.relink('c3', 's', 'eu'), 'error: account not active', 'a suspended owner can''t move copies');

-- ---------------------------------------------------------------------------
-- The late check: whatever the caller, a copy is only ever on a release its owner may use
-- ---------------------------------------------------------------------------
select ok((select bool_and(prosecdef) from pg_proc where oid in ('private.check_new_copy_release()'::regprocedure, 'private.check_moved_copy_release()'::regprocedure,
          'private.lock_usable_release(uuid, uuid)'::regprocedure)) and not has_function_privilege('authenticated', 'private.lock_usable_release(uuid, uuid)', 'execute'),
          'the release checks run as their owner, and clients can''t call them');
select is((select count(*)::int from pg_trigger where tgname in ('check_copy_release', 'check_copy_release_move') and tgenabled = 'O'), 2, 'on adding and on moving a copy');
select is((select count(*)::int from pg_trigger where tgname = 'drop_unlisted_components'), 0, 'and nothing drops piece records any more');
select pg_temp.new_id('x');
select throws_ok(format('insert into public.collection_items (id, owner_id, release_id) values (%L, %L, %L)', pg_temp.id('x'), pg_temp.u('c1'), pg_temp.id('theirs')),
                 'P0001', 'release unavailable', 'a copy can''t be put on someone else''s pending release, even bypassing the policies');
select throws_ok(format('update public.collection_items set release_id = %L where id = %L', pg_temp.id('jp'), pg_temp.id('b')),
                 'P0001', 'release unavailable', 'or moved to an excluded one');
select throws_ok(format('update public.collection_items set release_id = %L where id = %L', pg_temp.id('draft'), pg_temp.id('b')),
                 'P0001', 'release unavailable', 'or to an editor''s unpublished release, which has no submitter to compare');
update public.releases set status = 'merged', merged_into_id = pg_temp.id('us') where id = pg_temp.id('draft');
select throws_ok(format('update public.collection_items set release_id = %L where id = %L', pg_temp.id('draft'), pg_temp.id('b')),
                 'P0001', 'release unavailable', 'or a merged one');
select lives_ok(format('update public.collection_items set release_id = %L where id = %L', pg_temp.id('eu'), pg_temp.id('b')),
                'moving copies to a published release, as a merge will, passes');

select * from finish();
rollback;
