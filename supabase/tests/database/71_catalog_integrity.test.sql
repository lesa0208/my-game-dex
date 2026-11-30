-- Catalog Integrity (20270102100100): whole-game exclusion and restoration (CI-2), relation
-- removal (CI-3), the staff corrections read and the record history (CI-4). One rolled-back
-- transaction, with the staff session harness of 49_b1_identity_publication.test.sql.
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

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
grant execute on function pg_temp.as_user(text, text) to authenticated, anon;
-- A session whose second-factor verification is old.
create function pg_temp.as_stale_actor(p_actor text, p_sql text) returns text language plpgsql as $t$
declare r text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u(p_actor), 'role', 'authenticated', 'aal', 'aal2', 'session_id', pg_temp.u(p_actor))::text, true);
  perform set_config('role', 'authenticated', true);
  execute p_sql into r;
  perform set_config('role', 'none', true);
  return coalesce(r, '');
exception when others then
  perform set_config('role', 'none', true);
  return 'error: ' || sqlerrm;
end $t$;

-- a1, a2: administrators; e1 creates the games; e2 is the independent editor; c1 a collector.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['a1', 'a2', 'e1', 'e2', 'c1']) as s;
update public.profiles set handle = 'ci_' || right(id::text, 2), handle_changed_at = now()
where id in (select pg_temp.u(s) from unnest(array['a1', 'a2', 'e1', 'e2', 'c1']) as s);
insert into public.staff_roles (user_id, role) values
  (pg_temp.u('a1'), 'admin'), (pg_temp.u('a2'), 'admin'), (pg_temp.u('e1'), 'catalog_editor'), (pg_temp.u('e2'), 'catalog_editor');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated, anon;
create function pg_temp.id(p text) returns uuid language sql stable as $$ select id from ids where name = p $$;
grant execute on function pg_temp.id(text) to authenticated, anon;
insert into ids values ('gbc', (select id from public.platforms where slug = 'game-boy-color'));
create function pg_temp.rev(p text) returns bigint language sql stable as $$ select revision from public.games where id = pg_temp.id(p) $$;
create function pg_temp.basis() returns text language sql as $$
  select '{"source": "wikidata", "reference": "Q999071", "physical_eligibility": "confirmed", "note": "Cartridge and box photographed; label checked against the listing"}' $$;

-- A published identity: created by e1, verified by e2, published by a1. Its only pairing (GBC) is
-- the one an exclusion has to deal with, since the last platform can't be withdrawn.
insert into ids values ('g', pg_temp.as_user('e1', $$select public.create_game('Zqi Karate Adapted', 'game', null, null, '1985-11-01', 'year', 'CI test')::text$$)::uuid);
select is(pg_temp.as_user('e1', format($$select public.set_game_platform(%L, %L, 'CI test')::text$$, pg_temp.id('g'), pg_temp.id('gbc'))), 'true', 'the creator pairs it with the GBC');
select is(pg_temp.as_user('e2', format($q$select public.verify_game_platform(%L, %L, %L::jsonb, 'Checked', %s)::text$q$, pg_temp.id('g'), pg_temp.id('gbc'), pg_temp.basis(), pg_temp.rev('g'))),
  'true', 'e2 verifies the pairing');
select is(pg_temp.as_user('e2', format($q$select public.verify_game(%L, 'Checked', %s)::text$q$, pg_temp.id('g'), pg_temp.rev('g'))), 'true', 'e2 verifies the game');
select is(pg_temp.as_user('a1', format($q$select public.publish_game_identity(%L, array[%L]::uuid[], 'Identity reviewed', %s)::text$q$, pg_temp.id('g'), pg_temp.id('gbc'), pg_temp.rev('g'))),
  'true', 'a1 publishes the identity');
select is(pg_temp.as_user('e2', format($q$select (public.get_pairing_withdrawal_preview(%L, %L) ->> 'last_platform')$q$, pg_temp.id('g'), pg_temp.id('gbc'))), 'true',
  'its only pairing can''t be withdrawn: the last platform');

create function pg_temp.preview(p_actor text) returns jsonb language plpgsql as $$
declare r text;
begin
  r := pg_temp.as_user(p_actor, format($q$select public.get_game_exclusion_preview(%L)::text$q$, pg_temp.id('g')));
  return case when r like 'error:%' then jsonb_build_object('error', r) else r::jsonb end;
end $$;
create function pg_temp.exclude(p_actor text, p_token text, p_evidence text, p_ack boolean) returns text language sql as $$
  select pg_temp.as_user(p_actor, format($q$select public.exclude_game(%L, %L, 'An adaptation catalogued as the original', %L, %L)::text$q$,
    pg_temp.id('g'), p_token, p_evidence, p_ack)) $$;

-- 1. Who may preview and exclude.
select is(pg_temp.preview('e2') ->> 'error', 'error: not permitted', 'a catalog editor can''t preview a game exclusion: administrators only');
select is(pg_temp.preview(null) ->> 'error', 'error: permission denied for function get_game_exclusion_preview', 'nor can anon');
select ok((select p ->> 'can_exclude' = 'true' and p -> 'blocking' = '[]' and jsonb_array_length(p -> 'pairings') = 1
           and p -> 'pairings' -> 0 ->> 'previous_status' = 'published' and p ->> 'wishlist_entries' = '0' and p ->> 'own_record' = 'false'
           from (select pg_temp.preview('a1') as p) x),
  'the preview: excludable, one published pairing, no wishlist entries');

-- 2. Collector-owned records block it; they are never changed by it.
insert into ids values ('claim', private.uuid_v7());
insert into public.collection_items (id, owner_id, claimed_game_id, claimed_platform_id) values (pg_temp.id('claim'), pg_temp.u('c1'), pg_temp.id('g'), pg_temp.id('gbc'));
select ok((select p -> 'blocking' = jsonb_build_array(jsonb_build_object('kind', 'copies', 'id', null, 'count', 1)) and p ->> 'can_exclude' = 'false'
           from (select pg_temp.preview('a1') as p) x), 'an active claim blocks the exclusion, and the preview says so');
select is(pg_temp.exclude('a1', pg_temp.preview('a1') ->> 'token', 'Wikipedia: the GBC version is a separate game', true), 'error: exclusion blocked',
  'excluding is refused while a collector''s claim depends on the game');
delete from public.collection_items where id = pg_temp.id('claim');

savepoint rel;
insert into public.releases (id, game_id, platform_id, region_code, media_format_code, status)
values ('00000000-0000-4000-8000-0000000c1e01', pg_temp.id('g'), pg_temp.id('gbc'), 'pal', 'game-boy-game-pak', 'under_review');
select ok((select p -> 'blocking' -> 0 ->> 'kind' = 'release' from (select pg_temp.preview('a1') as p) x), 'a release that isn''t excluded blocks it too');
rollback to savepoint rel;

-- A wishlist entry is counted and acknowledged, never written.
insert into ids values ('wish', private.uuid_v7());
insert into public.wishlist_items (id, owner_id, game_id) values (pg_temp.id('wish'), pg_temp.u('c1'), pg_temp.id('g'));
create temp table wish_before as select md5(to_jsonb(w)::text) as h from public.wishlist_items w where w.id = pg_temp.id('wish');
select is(pg_temp.preview('a1') ->> 'wishlist_entries', '1', 'the preview counts the wishlist entry');

-- 3. What the exclusion checks.
select is(pg_temp.exclude('a1', 'stale', 'Evidence', true), 'error: preview stale', 'a stale preview is refused');
select is(pg_temp.exclude('a1', pg_temp.preview('a1') ->> 'token', ' ', true), 'error: invalid exclusion', 'an evidence note is required');
select is(pg_temp.exclude('a1', pg_temp.preview('a1') ->> 'token', 'Evidence', false), 'error: acknowledgement required', 'the effects must be acknowledged');
select is(pg_temp.exclude('e2', pg_temp.preview('a1') ->> 'token', 'Evidence', true), 'error: not permitted', 'a catalog editor can''t exclude a game');
update auth.mfa_amr_claims set created_at = now() - interval '1 hour', updated_at = now() - interval '1 hour' where session_id = pg_temp.u('a1');
select is(pg_temp.as_stale_actor('a1', format($q$select public.exclude_game(%L, %L, 'Reason', 'Evidence', true)::text$q$, pg_temp.id('g'), pg_temp.preview('a2') ->> 'token')),
  'error: reauthentication required', 'excluding a published game needs a recent verification');
update auth.mfa_amr_claims set created_at = now(), updated_at = now() where session_id = pg_temp.u('a1');

-- An administrator who created a game can't exclude it.
insert into ids values ('own', pg_temp.as_user('a2', $$select public.create_game('Zqi Own Draft', 'game', null, null, '1990-01-01', 'year', 'CI test')::text$$)::uuid);
select is(pg_temp.as_user('a2', format($q$select public.exclude_game(%L, %L, 'Reason', 'Evidence', true)::text$q$, pg_temp.id('own'),
  pg_temp.as_user('a1', format($qq$select public.get_game_exclusion_preview(%L) ->> 'token'$qq$, pg_temp.id('own'))))), 'error: own record',
  'the creator of a game can''t exclude it');

-- 4. The exclusion.
insert into ids values ('ex', ((pg_temp.exclude('a1', pg_temp.preview('a1') ->> 'token', 'Wikipedia: the GBC version is a separate game (IK 2000)', true))::jsonb ->> 'exclusion_id')::uuid);
select ok(pg_temp.id('ex') is not null, 'an administrator excludes the game');
select ok((select g.status = 'excluded' from public.games g where g.id = pg_temp.id('g')), 'the game is excluded, not deleted');
select ok((select gp.status = 'excluded' and gp.verified_at is not null and gp.verification_basis ->> 'physical_eligibility' = 'confirmed'
           from public.game_platforms gp where gp.game_id = pg_temp.id('g') and gp.platform_id = pg_temp.id('gbc')),
  'its pairing is excluded, its verification kept for a restoration');
select ok((select e.excluded_by = pg_temp.u('a1') and e.previous_status = 'published' and e.wishlist_entries = 1
           and e.pairings = jsonb_build_array(jsonb_build_object('platform_id', pg_temp.id('gbc'), 'previous_status', 'published'))
           and e.evidence like 'Wikipedia:%'
           from private.catalog_game_exclusions e where e.id = pg_temp.id('ex')),
  'the history records who, why, the evidence, and every previous status');
select is((select md5(to_jsonb(w)::text) from public.wishlist_items w where w.id = pg_temp.id('wish')), (select h from wish_before),
  'the collector''s wishlist entry is exactly as it was');
select ok((select actor_id = pg_temp.u('a1') and metadata ->> 'game_exclusion_id' = pg_temp.id('ex')::text
           from private.audit_events where action = 'catalog_game_excluded' and metadata ->> 'id' = pg_temp.id('g')::text),
  'the audit log records the exclusion against the game');
select ok(pg_temp.as_user(null, $$select public.search_catalog('Zqi Karate Adapted', null, 10, null)::text$$) not like '%Zqi Karate Adapted%',
  'search no longer lists it');
select is(pg_temp.exclude('a1', 'any', 'Evidence', true), 'error: game unavailable', 'an excluded game can''t be excluded again');
select throws_ok(format($$delete from private.catalog_game_exclusions where id = %L$$, pg_temp.id('ex')), '23514', 'game exclusions are kept',
  'the exclusion record can''t be deleted');
select throws_ok(format($$update private.catalog_game_exclusions set staff_reason = 'Edited' where id = %L$$, pg_temp.id('ex')), '23514',
  'a game exclusion is kept as recorded', 'nor changed');

-- 5. Restoring: a different administrator puts back exactly what was there.
create function pg_temp.restore(p_actor text, p_version integer) returns text language sql as $$
  select pg_temp.as_user(p_actor, format($q$select public.restore_game_exclusion(%L, %s, 'Excluded by mistake')::text$q$, pg_temp.id('ex'), p_version)) $$;
select is(pg_temp.restore('a1', 1), 'error: own exclusion', 'the administrator who excluded it can''t restore it');
select is(pg_temp.restore('e2', 1), 'error: not permitted', 'a catalog editor can''t restore it');
select is(pg_temp.restore('a2', 7), 'error: request conflict', 'a stale version is refused');
select is(pg_temp.restore('a2', 1), 'true', 'another administrator restores it');
select ok((select g.status = 'published' and gp.status = 'published' and gp.verified_at is not null
           from public.games g join public.game_platforms gp on gp.game_id = g.id where g.id = pg_temp.id('g')),
  'the game and its pairing are published again, as they were');
select ok((select e.restored_by = pg_temp.u('a2') and e.version = 2 and e.restore_reason = 'Excluded by mistake'
           from private.catalog_game_exclusions e where e.id = pg_temp.id('ex')), 'the record keeps the restoration');
select ok(exists (select 1 from private.audit_events where action = 'catalog_game_exclusion_restored' and metadata ->> 'id' = pg_temp.id('g')::text),
  'the audit log records the restoration');
select is(pg_temp.restore('a2', 2), 'error: exclusion unavailable', 'a restored exclusion can''t be restored again');
select ok(pg_temp.as_user(null, $$select public.search_catalog('Zqi Karate Adapted', null, 10, null)::text$$) like '%Zqi Karate Adapted%',
  'search lists it again');

-- 6. Removing a relation (CI-3).
insert into ids values ('remake', pg_temp.as_user('e1', $$select public.create_game('Zqi Karate Remake', 'game', null, null, '1999-01-01', 'year', 'CI test')::text$$)::uuid);
select is(pg_temp.as_user('e2', format($q$select public.set_game_relation(%L, %L, 'remake_of', null, null, 'Remake')::text$q$, pg_temp.id('remake'), pg_temp.id('g'))), 'true',
  'an editor relates the remake to the game');
select is(pg_temp.as_user(null, format($q$select public.remove_game_relation(%L, %L, 'remake_of', 'x')::text$q$, pg_temp.id('remake'), pg_temp.id('g'))),
  'error: permission denied for function remove_game_relation', 'anon can''t remove a relation');
select is(pg_temp.as_user('e2', format($q$select public.remove_game_relation(%L, %L, 'remake_of', ' ')::text$q$, pg_temp.id('remake'), pg_temp.id('g'))),
  'error: reason required', 'removing a relation needs a reason');
select is(pg_temp.as_user('e2', format($q$select public.remove_game_relation(%L, %L, 'remake_of', 'Not a remake')::text$q$, pg_temp.id('remake'), pg_temp.id('g'))), 'true',
  'an editor removes it');
select is((select count(*)::integer from public.game_relations where source_game_id = pg_temp.id('remake')), 0, 'the relation is gone');
select is(pg_temp.as_user('e2', format($q$select public.remove_game_relation(%L, %L, 'remake_of', 'Again')::text$q$, pg_temp.id('remake'), pg_temp.id('g'))), 'false',
  'removing it again changes nothing');
select ok(exists (select 1 from private.audit_events where action = 'catalog_relation_removed' and metadata ->> 'id' = pg_temp.id('remake')::text
                  and metadata ->> 'target_id' = pg_temp.id('g')::text), 'the audit log records the removal');

-- 7. The corrections read and the record history (CI-4).
select ok((select c -> 'pairings' -> 0 -> 'platform' ->> 'id' = pg_temp.id('gbc')::text and jsonb_array_length(c -> 'exclusions') = 1
           and c -> 'exclusions' -> 0 ->> 'restored_at' is not null and c -> 'withdrawals' = '[]'
           from (select pg_temp.as_user('e2', format($q$select public.get_game_corrections(%L)::text$q$, pg_temp.id('g')))::jsonb as c) x),
  'editors read the pairings with platform ids, and the exclusion history');
select is(pg_temp.as_user('c1', format($q$select public.get_game_corrections(%L)::text$q$, pg_temp.id('g'))), 'error: not permitted', 'collectors can''t');
select ok(private.history_actions() @> array['catalog_pairing_withdrawn', 'catalog_pairing_restored', 'catalog_game_excluded', 'catalog_game_exclusion_restored', 'catalog_relation_removed'],
  'the record history shows pairing withdrawals, game exclusions and relation removals');

select * from finish();
rollback;
