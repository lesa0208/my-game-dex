-- M18b Phase 4B-1c: publication requires accepted, independent physical evidence; every exact-
-- release assignment from a signed-in session requires an evidence-backed release; the release
-- picker says which releases can take an exact copy, never their revision or evidence. (Move,
-- claim corrections and the closed legacy functions are in 65; evidence itself in 66; races in
-- scripts/db-copy-linking-checks.mjs.)
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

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
create function pg_temp.run(p_claims jsonb, p_sql text) returns text language plpgsql as $t$
declare r text;
begin
  perform set_config('request.jwt.claims', coalesce(p_claims::text, ''), true);
  perform set_config('role', 'authenticated', true);
  execute p_sql into r;
  perform set_config('role', 'none', true);
  return coalesce(r, '');
exception when others then
  perform set_config('role', 'none', true);
  return 'error: ' || sqlerrm;
end $t$;
create function pg_temp.as_user(p_actor text, p_sql text) returns text language sql as $$ select pg_temp.run(pg_temp.claims(pg_temp.u(p_actor)), p_sql) $$;
create function pg_temp.rev(p text) returns bigint language sql stable as $$ select revision from public.releases where id = pg_temp.id(p) $$;
grant execute on function pg_temp.rev(text) to authenticated;
create function pg_temp.publish(p_actor text, p text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.publish_release(%L, ''Gate tests'', %s)::text', pg_temp.id(p), pg_temp.rev(p)))
$$;
create function pg_temp.record(p_actor text, p_name text, p_release text) returns text language plpgsql as $$
declare r text;
begin
  r := pg_temp.as_user(p_actor, format('select public.record_release_evidence(%L, %s, ''item_photos'', ''Photos of the cartridge label and its box spine'', null, null, ''Gate tests'')::text',
    pg_temp.id(p_release), pg_temp.rev(p_release)));
  if r ~ '^[0-9a-f-]{36}$' then insert into ids values (p_name, r::uuid); end if;
  return r;
end $$;
create function pg_temp.accept(p_actor text, p_evidence text, p_release text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.accept_release_evidence(%L, %s, ''Gate tests'')::text', pg_temp.id(p_evidence), pg_temp.rev(p_release)))
$$;
create function pg_temp.withdraw(p_actor text, p_evidence text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.withdraw_release_evidence(%L, ''Gate tests'')::text', pg_temp.id(p_evidence)))
$$;
create function pg_temp.exact(p text) returns text language sql stable as $$
  select r ->> 'exact_copy' from jsonb_array_elements(public.get_release_picker((select slug from public.games where id = pg_temp.id('g'))) -> 'releases') r
  where (r ->> 'id')::uuid = pg_temp.id(p)
$$;

-- c1: a collector. e5 publishes; e6 and e7 record and accept evidence; fe creates the records.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['c1', 'e5', 'e6', 'e7', 'fe']) as s;
update public.profiles set handle = 'gt_' || right(id::text, 2), handle_changed_at = now()
where id in (select pg_temp.u(s) from unnest(array['c1', 'e5', 'e6', 'e7', 'fe']) s);
insert into public.staff_roles (user_id, role) select pg_temp.u(s), 'catalog_editor' from unnest(array['e5', 'e6', 'e7', 'fe']) s;
select pg_temp.claims(pg_temp.u(s)) is not null from unnest(array['c1', 'e5', 'e6', 'e7', 'fe']) s;

-- g "Gate Lantern Ridge" with ra (NTSC-U/C) and rb (PAL), created by fe and verified by e5.
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u('fe'), 'role', 'authenticated', 'aal', 'aal2', 'session_id', pg_temp.u('fe'))::text, true);
select set_config('role', 'authenticated', true);
insert into ids select 'g', public.create_game('Gate Lantern Ridge', 'game', null, null, null, 'unknown', 'Gate tests');
insert into ids select 'ra', public.create_release(pg_temp.id('g'), (select id from public.platforms where slug = 'snes'), 'snes-game-pak-na', 'ntsc-uc',
  '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1, "packaging_code": "cardboard-box", "product_code": "GTE-RA"}', 'Gate tests');
insert into ids select 'rb', public.create_release(pg_temp.id('g'), (select id from public.platforms where slug = 'snes'), 'snes-cartridge-jp-pal', 'pal',
  '{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1, "packaging_code": "cardboard-box", "product_code": "GTE-RB"}', 'Gate tests');
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u('e5'), 'role', 'authenticated', 'aal', 'aal2', 'session_id', pg_temp.u('e5'))::text, true);
select public.verify_game(pg_temp.id('g'), 'Gate tests', (select revision from public.games where id = pg_temp.id('g')));
select public.verify_release(pg_temp.id('ra'), 'Gate tests', pg_temp.rev('ra'));
select public.verify_release(pg_temp.id('rb'), 'Gate tests', pg_temp.rev('rb'));
select set_config('role', 'none', true);

-- ---------------------------------------------------------------------------
-- 1. Publication requires accepted, independent evidence
-- ---------------------------------------------------------------------------
select is(pg_temp.publish('e5', 'ra'), 'error: evidence required', 'a verified release without evidence can''t be published');
select ok(pg_temp.record('e6', 'ev-a', 'ra') ~ '^[0-9a-f-]{36}$', 'evidence is recorded');
select is(pg_temp.publish('e5', 'ra'), 'error: evidence required', 'pending evidence isn''t enough');
select is(pg_temp.accept('e5', 'ev-a', 'ra'), 'true', 'the would-be publisher accepts it');
select is(pg_temp.publish('e5', 'ra'), 'error: independent evidence required', 'but can''t then publish on evidence only they accepted');
select ok(pg_temp.record('e7', 'ev-b', 'ra') ~ '^[0-9a-f-]{36}$', 'more evidence is recorded');
select is(pg_temp.accept('e6', 'ev-b', 'ra'), 'true', 'and accepted by someone else');
select isnt((select status::text from public.releases where id = pg_temp.id('ra')), 'published', 'until now the release stayed unpublished');
select is(pg_temp.publish('e5', 'ra'), 'true', 'with independent accepted evidence, it is published');
select is((select count(*)::integer from private.release_physical_evidence e join public.releases r on r.id = e.release_id
           where e.release_id = pg_temp.id('ra') and e.status = 'accepted' and e.attested_revision = r.revision), 2,
          'its evidence attests the published revision: publication changed no fact about it');
select is((select jsonb_array_length(a.metadata -> 'evidence') from private.audit_events a
           where a.action = 'catalog_record_published' and a.metadata ->> 'entity' = 'release' and a.metadata ->> 'id' = pg_temp.id('ra')::text), 2,
          'and the publication''s audit row names that evidence');

-- Approving a submission publishes through the same gate.
create temp table sub as select (pg_temp.as_user('c1', format('select public.submit_release(%L, ''snes'', ''snes-cartridge-jp-pal'', ''ntsc-j'', ''{"product_code": "GTE-SUB"}'', ''[]'', null, true)::text',
  pg_temp.id('g')))::jsonb) as r;
insert into ids select 'sub', (r ->> 'submission_id')::uuid from sub;
insert into ids select 'sub-r', (r ->> 'release_id')::uuid from sub;
select ok(pg_temp.as_user('e5', format('select public.start_submission_review(%L, %s, ''Checking'')::text', pg_temp.id('sub'),
          (select version from public.catalog_change_requests where id = pg_temp.id('sub')))) ~ '^[0-9]+$', 'an editor reviews a collector''s submission');
select is(pg_temp.as_user('e5', format('select public.update_release(%L, ''{"edition_name": "Standard", "edition_kind": "standard", "media_count": 1, "packaging_code": "cardboard-box"}'', ''Completing'')::text',
          pg_temp.id('sub-r'))), 'true', 'and completes it');
create function pg_temp.approve(p_actor text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.approve_submission(%L, %s, %s, %s, ''Matches the photos'')::text', pg_temp.id('sub'),
    (select version from public.catalog_change_requests where id = pg_temp.id('sub')), pg_temp.rev('sub-r'), (select revision from public.games where id = pg_temp.id('g'))))
$$;
select is(pg_temp.approve('e5'), 'error: evidence required', 'approval without evidence publishes nothing');
select is((select status::text from public.releases where id = pg_temp.id('sub-r')), 'under_review', 'the submitted release stays under review');
select ok(pg_temp.record('e6', 'ev-s', 'sub-r') ~ '^[0-9a-f-]{36}$', 'evidence for it is recorded');
select is(pg_temp.accept('e7', 'ev-s', 'sub-r'), 'true', 'and accepted independently');
select ok(pg_temp.approve('e5') like '{%', 'then the approval goes ahead');
select is((select status::text from public.releases where id = pg_temp.id('sub-r')), 'published', 'publishing the release');

-- ---------------------------------------------------------------------------
-- 2. What the picker says
-- ---------------------------------------------------------------------------
select is(pg_temp.exact('ra'), 'true', 'the picker says the release can take an exact copy');
select ok((select bool_and(not (r ? 'revision')) from jsonb_array_elements(public.get_release_picker((select slug from public.games where id = pg_temp.id('g'))) -> 'releases') r),
          'never its revision');

-- ---------------------------------------------------------------------------
-- 3. Exact-release assignment from a signed-in session
-- ---------------------------------------------------------------------------
select ok(pg_temp.as_user('c1', format('select public.add_collection_item(%L, %L)::text', private.uuid_v7(), pg_temp.id('ra'))) like '{"created": true%',
          'a collector adds a copy of the evidence-backed release');
update public.releases set local_title = 'Gate Ridge (corrected)' where id = pg_temp.id('ra');
select is(pg_temp.exact('ra'), 'false', 'once the release changes, the picker no longer offers it as an exact copy');
select is(pg_temp.as_user('c1', format('select public.add_collection_item(%L, %L)::text', private.uuid_v7(), pg_temp.id('ra'))), 'error: release unavailable',
          'and no copy is added to it as an exact copy');
select alike(pg_temp.as_user('c1', format('insert into public.collection_items (id, owner_id, release_id) values (%L, %L, %L) returning id::text',
          private.uuid_v7(), pg_temp.u('c1'), pg_temp.id('ra'))), 'error: release unavailable%', 'nor by a direct insert');
select is((select count(*)::integer from public.collection_items where release_id = pg_temp.id('ra')), 1, 'the copy added before stays on it, unchanged');
select ok(pg_temp.as_user('c1', format('select public.add_unidentified_copy(%L, %L, %L, %L)::text', private.uuid_v7(), pg_temp.id('g'),
          (select id from public.platforms where slug = 'snes'), 'ntsc-uc')) like '{"created": true%', 'the collector can still add a copy of the game without a release, explicitly');
select is(pg_temp.accept('e7', 'ev-a', 'ra'), 'true', 'an editor attests the evidence for the new revision');
select is(pg_temp.exact('ra'), 'true', 'and the release can take exact copies again');
select is(pg_temp.withdraw('e6', 'ev-a') || pg_temp.withdraw('e6', 'ev-b'), 'truetrue', 'its evidence is withdrawn');
select is(pg_temp.exact('ra'), 'false', 'the picker stops presenting it as able to take an exact copy');
select is((select count(*)::integer from public.collection_items where release_id = pg_temp.id('ra')), 1, 'and the copy on it is still there');
-- Maintenance sessions (migrations, operators) keep the earlier rule: published is enough.
insert into public.collection_items (id, owner_id, release_id) values (private.uuid_v7(), pg_temp.u('c1'), pg_temp.id('ra'));
select is((select count(*)::integer from public.collection_items where release_id = pg_temp.id('ra')), 2, 'a maintenance session can still place a copy on a published release');

select * from finish();
rollback;
