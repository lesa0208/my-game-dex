-- M18b Phase 4B-1b: human-reviewed physical evidence for an exact release, and what linking a
-- copy requires of it. Who may record, accept, reject and withdraw evidence; that evidence
-- qualifies only for its own release and its current revision; what withdrawal, rejection and a
-- release edit do to future links; and that none of it changes a copy, a release's status or
-- any record from before it. Races between a withdrawal and a link are in
-- scripts/db-copy-linking-checks.mjs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(58);

create function pg_temp.claims(p_user uuid, p_session uuid default null) returns jsonb language plpgsql as $mfa$
begin
  if exists (select 1 from auth.users where id = p_user) and p_session is null then
    insert into auth.sessions (id, user_id, aal, factor_id, created_at, updated_at) values (p_user, p_user, 'aal2', p_user, now(), now()) on conflict (id) do nothing;
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
      select p_user, p_user, 'test session factor', 'totp', 'verified', now(), now()
      where not exists (select 1 from auth.mfa_factors where id = p_user);
    insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
      values (gen_random_uuid(), p_user, 'totp', now(), now()) on conflict do nothing;
  end if;
  return jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2', 'session_id', coalesce(p_session, p_user));
end $mfa$;
create function pg_temp.u(s text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000000' || s)::uuid $$;
grant execute on function pg_temp.u(text) to authenticated, anon;
create temp table ids (name text primary key, id uuid not null);
grant all on ids to authenticated, anon;
create function pg_temp.id(p text) returns uuid language sql stable as $$ select id from ids where name = p $$;
grant execute on function pg_temp.id(text) to authenticated, anon;
create function pg_temp.new_id(p text) returns uuid language sql as $$
  insert into ids values (p, private.uuid_v7()) on conflict (name) do update set id = excluded.id returning id
$$;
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
create function pg_temp.as_ended(p_actor text, p_sql text) returns text language sql as $$ select pg_temp.run(pg_temp.claims(pg_temp.u(p_actor), gen_random_uuid()), p_sql) $$;
create function pg_temp.rev(p_release text) returns bigint language sql stable as $$ select revision from public.releases where id = pg_temp.id(p_release) $$;
create function pg_temp.status(p_evidence text) returns text language sql stable as $$ select status from private.release_physical_evidence where id = pg_temp.id(p_evidence) $$;
create function pg_temp.current(p_release text) returns boolean language sql stable as $$
  select private.release_evidence_current(r) from public.releases r where r.id = pg_temp.id(p_release)
$$;

-- Evidence functions as a user. record: a fresh named id from the result.
create function pg_temp.record(p_actor text, p_name text, p_release text, p_kind text default 'item_photos',
  p_note text default 'Photos of the cartridge label, its back and the box spine', p_supplied text default null, p_revision bigint default null) returns text language plpgsql as $$
declare r text;
begin
  r := pg_temp.as_user(p_actor, format('select public.record_release_evidence(%L, %s, %L, %L, %L, %L, %L)::text',
    pg_temp.id(p_release), coalesce(p_revision, pg_temp.rev(p_release)), p_kind, p_note, 'archive/' || p_name, pg_temp.u(p_supplied), 'Evidence tests'));
  if r ~ '^[0-9a-f-]{36}$' then
    insert into ids values (p_name, r::uuid) on conflict (name) do update set id = excluded.id;
  end if;
  return r;
end $$;
create function pg_temp.accept(p_actor text, p_evidence text, p_release text, p_revision bigint default null) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.accept_release_evidence(%L, %s, %L)::text',
    pg_temp.id(p_evidence), coalesce(p_revision, pg_temp.rev(p_release)), 'Evidence tests'))
$$;
create function pg_temp.reject(p_actor text, p_evidence text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.reject_release_evidence(%L, %L)::text', pg_temp.id(p_evidence), 'Evidence tests'))
$$;
create function pg_temp.withdraw(p_actor text, p_evidence text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.withdraw_release_evidence(%L, %L)::text', pg_temp.id(p_evidence), 'Evidence tests'))
$$;
-- A collector's claim and its link to a release, with what they reviewed.
create function pg_temp.claim(p_actor text, p_item text, p_game text) returns text language plpgsql as $$
begin
  perform pg_temp.new_id(p_item);
  return pg_temp.as_user(p_actor, format('select public.add_unidentified_copy(%L, %L, %L)::text', pg_temp.id(p_item), pg_temp.id(p_game),
    (select id from public.platforms where slug = 'snes')));
end $$;
create function pg_temp.link(p_actor text, p_item text, p_release text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.link_my_copy_to_release(%L, %L, %s, %L)::text', pg_temp.id(p_item), pg_temp.id(p_release),
    pg_temp.rev(p_release), (select private.copy_identity(c) from public.collection_items c where c.id = pg_temp.id(p_item))))
$$;
create function pg_temp.on_release(p_item text) returns text language sql stable as $$
  select coalesce((select name from ids where id = c.release_id), 'claim') from public.collection_items c where c.id = pg_temp.id(p_item)
$$;

-- c1: a collector. e5: verifies and publishes the fixture releases. e6, e7: catalog editors. a8:
-- an administrator who is also a catalog editor. e9: an editor whose TOTP check is an hour old.
-- fe: the fixtures' editor, who creates every release.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['c1', 'e5', 'e6', 'e7', 'a8', 'e9', 'fe']) as s;
update public.profiles set handle = 'ev_' || right(id::text, 2), handle_changed_at = now()
where id in (select pg_temp.u(s) from unnest(array['c1', 'e5', 'e6', 'e7', 'a8', 'e9', 'fe']) s);
insert into public.staff_roles (user_id, role) values
  (pg_temp.u('e5'), 'catalog_editor'), (pg_temp.u('e6'), 'catalog_editor'), (pg_temp.u('e7'), 'catalog_editor'),
  (pg_temp.u('a8'), 'catalog_editor'), (pg_temp.u('a8'), 'admin'), (pg_temp.u('e9'), 'catalog_editor'), (pg_temp.u('fe'), 'catalog_editor');
select pg_temp.claims(pg_temp.u(s)) is not null from unnest(array['c1', 'e5', 'e6', 'e7', 'a8', 'e9', 'fe']) s;
update auth.mfa_amr_claims set created_at = now() - interval '1 hour', updated_at = now() - interval '1 hour' where session_id = pg_temp.u('e9');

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
create function pg_temp.game_of(p_name text, p_title text) returns void language plpgsql as $$
begin
  perform pg_temp.fx_on();
  insert into ids select p_name, public.create_game(p_title, 'game', null, null, null, 'unknown', 'Evidence tests');
  perform pg_temp.fx_off();
  perform public.verify_game(pg_temp.id(p_name), 'Evidence tests', (select revision from public.games where id = pg_temp.id(p_name)));
end $$;
-- 4B-1c: publication needs accepted evidence. The fixtures' releases are published with clearly
-- synthetic evidence from two dedicated test identities, which is then withdrawn, so every test
-- below starts from a published release without qualifying evidence.
create function pg_temp.fixture_evidence(p_release uuid, p_status text) returns void language plpgsql as $q$
declare v_role text := current_setting('role', true);
begin
  perform set_config('role', 'none', true);
  if not exists (select 1 from auth.users where id = '00000000-0000-4000-8000-0000000e71d2') then
    insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
    values ('00000000-0000-4000-8000-0000000e71d1', 'authenticated', 'authenticated', 'synthetic-evidence-recorder@example.test', now(), '00000000-0000-0000-0000-000000000000'),
           ('00000000-0000-4000-8000-0000000e71d2', 'authenticated', 'authenticated', 'synthetic-evidence-acceptor@example.test', now(), '00000000-0000-0000-0000-000000000000');
  end if;
  if p_status = 'accepted' then
    insert into private.release_physical_evidence (release_id, recorded_revision, kind, note, recorded_by, status, attested_revision, accepted_by, accepted_at, decided_by, decided_at)
    select r.id, r.revision, 'item_photos', 'Synthetic fixture evidence, scratch only, never real evidence', '00000000-0000-4000-8000-0000000e71d1', 'accepted', r.revision,
      '00000000-0000-4000-8000-0000000e71d2', now(), '00000000-0000-4000-8000-0000000e71d2', now()
    from public.releases r where r.id = p_release;
  else
    update private.release_physical_evidence set status = 'withdrawn', decided_at = now() where release_id = p_release and status = 'accepted';
  end if;
  perform set_config('role', coalesce(nullif(v_role, ''), 'none'), true);
end $q$;
grant execute on function pg_temp.fixture_evidence(uuid, text) to authenticated;
create function pg_temp.release(p_name text, p_game text, p_region text, p_edition text, p_publish boolean default true) returns void language plpgsql as $$
declare r uuid;
begin
  perform pg_temp.fx_on();
  r := public.create_release(pg_temp.id(p_game), (select id from public.platforms where slug = 'snes'),
    case when p_region = 'pal' then 'snes-cartridge-jp-pal' else 'snes-game-pak-na' end, p_region,
    jsonb_build_object('edition_name', p_edition, 'edition_kind', 'standard', 'media_count', 1, 'packaging_code', 'cardboard-box', 'product_code', 'EVD-' || upper(p_name)), 'Evidence tests');
  perform pg_temp.fx_off();
  if p_publish then
    perform public.verify_release(r, 'Evidence tests', (select revision from public.releases where id = r));
    perform pg_temp.fixture_evidence(r, 'accepted');
    perform public.publish_release(r, 'Evidence tests', (select revision from public.releases where id = r));
    perform pg_temp.fixture_evidence(r, 'withdrawn');
  end if;
  insert into ids values (p_name, r);
end $$;
grant execute on function pg_temp.release(text, text, text, text, boolean), pg_temp.game_of(text, text) to authenticated;

-- g "Evd Harbor Lights": r1 (NTSC-U/C) and r2 (PAL), published; sub, a submission under review
-- (submitted by e7); gone, published then excluded. u "Evd Unknown Origin": ru, whose
-- provenance is then removed.
select set_config('request.jwt.claims', pg_temp.claims(pg_temp.u('e5'))::text, true);
select set_config('role', 'authenticated', true);
select pg_temp.game_of('g', 'Evd Harbor Lights');
select pg_temp.release('r1', 'g', 'ntsc-uc', 'Standard');
select pg_temp.release('r2', 'g', 'pal', 'Standard');
select pg_temp.release('sub', 'g', 'ntsc-uc', 'Limited', false);
select pg_temp.release('gone', 'g', 'ntsc-uc', 'Bundle');
select pg_temp.game_of('u', 'Evd Unknown Origin');
select pg_temp.release('ru', 'u', 'ntsc-uc', 'Standard');
select set_config('role', 'none', true);
update public.releases set submitted_by = pg_temp.u('e7'), status = 'under_review' where id = pg_temp.id('sub');
update public.releases set status = 'excluded' where id = pg_temp.id('gone');
-- Provenance is permanent (M10c); only a replica-mode session removes it, as a lost record would be.
set local session_replication_role = replica;
delete from private.catalog_record_origins where release_id = pg_temp.id('ru');
set local session_replication_role = origin;
select pg_temp.claim('c1', 'k1', 'g') like '{%' as claimed;
select pg_temp.claim('c1', 'k2', 'g') like '{%' as claimed;
select pg_temp.claim('c1', 'k3', 'g') like '{%' as claimed;
select pg_temp.claim('c1', 'k4', 'g') like '{%' as claimed;

-- ---------------------------------------------------------------------------
-- 1. The table and functions
-- ---------------------------------------------------------------------------
select has_table('private', 'release_physical_evidence', 'release physical evidence has its own table');
select ok((select relrowsecurity from pg_class where oid = 'private.release_physical_evidence'::regclass), 'with row level security');
select ok(not has_table_privilege('authenticated', 'private.release_physical_evidence', 'select')
          and not has_table_privilege('anon', 'private.release_physical_evidence', 'select')
          and not has_table_privilege('catalog_importer', 'private.release_physical_evidence', 'select'), 'no client or importer reads or writes it directly');
select ok(has_function_privilege('authenticated', 'public.record_release_evidence(uuid, bigint, text, text, text, uuid, text)', 'execute')
          and has_function_privilege('authenticated', 'public.accept_release_evidence(uuid, bigint, text)', 'execute')
          and has_function_privilege('authenticated', 'public.reject_release_evidence(uuid, text)', 'execute')
          and has_function_privilege('authenticated', 'public.withdraw_release_evidence(uuid, text)', 'execute'), 'signed-in sessions call the four evidence functions (each checks the staff role)');
select ok(not has_function_privilege('anon', 'public.record_release_evidence(uuid, bigint, text, text, text, uuid, text)', 'execute')
          and not has_function_privilege('anon', 'public.accept_release_evidence(uuid, bigint, text)', 'execute')
          and not has_function_privilege('catalog_importer', 'public.accept_release_evidence(uuid, bigint, text)', 'execute')
          and not has_function_privilege('catalog_importer', 'public.record_release_evidence(uuid, bigint, text, text, text, uuid, text)', 'execute'),
          'visitors and the importer can''t: no automated path records or accepts evidence');
select ok(not has_function_privilege('authenticated', 'private.release_evidence_current(public.releases)', 'execute')
          and not has_function_privilege('authenticated', 'private.release_identity_problem(public.releases)', 'execute')
          and not has_function_privilege('authenticated', 'private.evidence_independence_problem(uuid, public.releases, private.release_physical_evidence)', 'execute'),
          'nobody calls the evidence helpers directly');
select is((select count(*)::integer from private.release_physical_evidence where recorded_at < now()), 0,
          'no evidence exists from before this test: nothing was backfilled, no existing release is treated as evidence-backed');

-- ---------------------------------------------------------------------------
-- 2. Recording
-- ---------------------------------------------------------------------------
select is(pg_temp.record('c1', 'x-c1', 'r1'), 'error: not permitted', 'a collector can''t record evidence');
select is(pg_temp.as_ended('e6', format('select public.record_release_evidence(%L, %s, ''item_photos'', ''Photos of the cartridge label and the box'', null, null, ''x'')::text',
          pg_temp.id('r1'), pg_temp.rev('r1'))), 'error: not permitted', 'nor an editor with an ended session');
select is(pg_temp.record('e9', 'x-es', 'r1'), 'error: reauthentication required', 'nor one without a recent TOTP check');
select is(pg_temp.record('e6', 'x-short', 'r1', 'item_photos', 'Looks right'), 'error: invalid evidence', 'a note that doesn''t describe the evidence is refused');
select is(pg_temp.record('e6', 'x-kind', 'r1', 'a hunch'), 'error: invalid evidence', 'and so is an unknown kind of evidence');
select is(pg_temp.record('e6', 'x-stale', 'r1', p_revision => pg_temp.rev('r1') - 1), 'error: record changed', 'evidence is recorded for the release as it is now');
select is(pg_temp.record('e6', 'x-gone', 'gone'), 'error: record unavailable', 'not for an excluded release');
select ok(pg_temp.record('e6', 'ev1', 'r1') ~ '^[0-9a-f-]{36}$', 'an editor records evidence for a release');
select is((select status || ' ' || (recorded_revision = pg_temp.rev('r1'))::text || ' ' || (recorded_by = pg_temp.u('e6'))::text
           from private.release_physical_evidence where id = pg_temp.id('ev1')), 'pending true true', 'pending, for the current revision, recorded by that editor');
select is(pg_temp.current('r1'), false, 'pending evidence doesn''t qualify');
select is(pg_temp.link('c1', 'k1', 'r1'), 'error: release unavailable', 'so the release can''t receive a linked copy yet');

-- ---------------------------------------------------------------------------
-- 3. Accepting: never one's own
-- ---------------------------------------------------------------------------
select is(pg_temp.accept('e6', 'ev1', 'r1'), 'error: own evidence', 'nobody accepts evidence they recorded');
select is(pg_temp.accept('fe', 'ev1', 'r1'), 'error: own record', 'nor evidence for a release they created');
select is(pg_temp.accept('c1', 'ev1', 'r1'), 'error: not permitted', 'a collector can''t accept evidence');
select is(pg_temp.accept('e9', 'ev1', 'r1'), 'error: reauthentication required', 'nor an editor without a recent TOTP check');
select is(pg_temp.accept('e5', 'ev1', 'r1', pg_temp.rev('r1') - 1), 'error: record changed', 'acceptance attests the release as it is now');
select ok(pg_temp.record('e7', 'ev-sup', 'r2', p_supplied => 'e6') ~ '^[0-9a-f-]{36}$', 'evidence a member supplied is recorded with them as its supplier');
select is(pg_temp.accept('e6', 'ev-sup', 'r2'), 'error: own evidence', 'and its supplier can''t accept it');
select ok(pg_temp.record('e6', 'ev-sub', 'sub') ~ '^[0-9a-f-]{36}$', 'evidence can be recorded for a submission under review');
select is(pg_temp.accept('e7', 'ev-sub', 'sub'), 'error: own submission', 'but its submitter can''t accept it');
select ok(pg_temp.record('e6', 'ev-u', 'ru') ~ '^[0-9a-f-]{36}$', 'evidence for a release of unknown provenance is recorded');
select is(pg_temp.accept('e7', 'ev-u', 'ru'), 'error: provenance unknown', 'only an administrator accepts it');
select is(pg_temp.accept('a8', 'ev-u', 'ru'), 'true', 'and one does');
select is(pg_temp.accept('e5', 'ev1', 'r1'), 'true', 'another editor accepts the evidence');
select is((select status || ' ' || (attested_revision = pg_temp.rev('r1'))::text || ' ' || (accepted_by = pg_temp.u('e5'))::text
           from private.release_physical_evidence where id = pg_temp.id('ev1')), 'accepted true true', 'accepted, attesting the current revision');
select is(pg_temp.accept('e7', 'ev1', 'r1'), 'false', 'accepting it again for the same revision changes nothing');
select is(pg_temp.current('r1'), true, 'it now qualifies');

-- ---------------------------------------------------------------------------
-- 4. What qualifies for linking
-- ---------------------------------------------------------------------------
select ok(pg_temp.link('c1', 'k1', 'r1') like '{"changed": true%', 'a copy links to the release with accepted evidence');
select is(pg_temp.current('r2'), false, 'evidence accepted for one release doesn''t qualify another');
select is(pg_temp.link('c1', 'k2', 'r2'), 'error: release unavailable', 'so the other release still can''t receive a link');
select is(pg_temp.accept('e5', 'ev-sub', 'sub'), 'true', 'evidence for the submission under review is accepted by someone else');
select is(pg_temp.link('c1', 'k2', 'sub'), 'error: release unavailable', 'and the submission still can''t receive a link: it isn''t published, evidence or not');

-- ---------------------------------------------------------------------------
-- 5. A release edit: evidence attests a revision
-- ---------------------------------------------------------------------------
update public.releases set product_code = 'EVD-R1-CORRECTED' where id = pg_temp.id('r1');
select is(pg_temp.current('r1'), false, 'once the release changes, its evidence no longer qualifies');
select is(pg_temp.link('c1', 'k2', 'r1'), 'error: release unavailable', 'and no new link is made');
select is(pg_temp.on_release('k1'), 'r1', 'the copy linked before the change stays linked');
select is(pg_temp.accept('e7', 'ev1', 'r1'), 'true', 'another editor attests the evidence for the new revision');
select is(pg_temp.current('r1'), true, 'and it qualifies again');
select ok(pg_temp.link('c1', 'k2', 'r1') like '{"changed": true%', 'links resume');

-- ---------------------------------------------------------------------------
-- 6. Rejection and withdrawal
-- ---------------------------------------------------------------------------
select ok(pg_temp.record('e7', 'ev2', 'r2') ~ '^[0-9a-f-]{36}$', 'more evidence is recorded for the PAL release');
select is(pg_temp.reject('e7', 'ev2'), 'error: own evidence', 'its recorder can''t reject it either');
select is(pg_temp.reject('e6', 'ev2'), 'true', 'another editor rejects it');
select is(pg_temp.accept('e5', 'ev2', 'r2'), 'error: evidence unavailable', 'rejected evidence can''t be accepted');
select is(pg_temp.current('r2'), false, 'and doesn''t qualify');
create temp table before_withdrawal as select
  (select count(*) from private.collection_item_identity_events where item_id in (pg_temp.id('k1'), pg_temp.id('k2'))) as events,
  (select status::text from public.releases where id = pg_temp.id('r1')) as release_status;
select is(pg_temp.withdraw('e6', 'ev1'), 'true', 'an editor withdraws accepted evidence found unreliable');
select is(pg_temp.current('r1'), false, 'it no longer qualifies');
select is(pg_temp.link('c1', 'k3', 'r1'), 'error: release unavailable', 'so no new copy is linked to the release');
select is(pg_temp.on_release('k1') || ' ' || pg_temp.on_release('k2'), 'r1 r1', 'copies already linked stay linked: collector data is never rewritten');
select is((select count(*) from private.collection_item_identity_events where item_id in (pg_temp.id('k1'), pg_temp.id('k2'))), (select events from before_withdrawal),
          'with nothing added to their history');
select is((select status::text from public.releases where id = pg_temp.id('r1')), (select release_status from before_withdrawal), 'and the release keeps its status');
select is(pg_temp.accept('e5', 'ev1', 'r1') || ' ' || pg_temp.withdraw('e5', 'ev1'), 'error: evidence unavailable error: evidence unavailable',
          'withdrawn evidence can''t be accepted or withdrawn again');
select is((select array_agg(distinct a.action::text order by a.action::text) from private.audit_events a
           where a.action::text like 'catalog_evidence_%' and a.metadata ->> 'id' in (pg_temp.id('r1')::text, pg_temp.id('r2')::text)),
          array['catalog_evidence_accepted', 'catalog_evidence_recorded', 'catalog_evidence_rejected', 'catalog_evidence_withdrawn'],
          'every recording and decision is audited');

select * from finish();
rollback;
