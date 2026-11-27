-- M18b Phase 4B-1d: the staff reads behind the editorial evidence interface
-- (get_release_evidence, list_releases_needing_evidence). Who may read them, what they say a
-- caller may do (the same rules the writes apply), the current-revision marker, and which
-- published releases the worklist lists and why.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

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
create function pg_temp.run(p_claims jsonb, p_sql text, p_role text default 'authenticated') returns text language plpgsql as $t$
declare r text;
begin
  perform set_config('request.jwt.claims', coalesce(p_claims::text, ''), true);
  perform set_config('role', p_role, true);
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
create function pg_temp.evidence_of(p_actor text, p_release text) returns jsonb language sql as $$
  select case when r like '{%' then r::jsonb else jsonb_build_object('error', r) end
  from (select pg_temp.as_user(p_actor, format('select public.get_release_evidence(%L)::text', pg_temp.id(p_release))) r) x
$$;
create function pg_temp.item(p_read jsonb, p_evidence text) returns jsonb language sql stable as $$
  select i from jsonb_array_elements(p_read -> 'items') i where (i ->> 'id')::uuid = pg_temp.id(p_evidence)
$$;
create function pg_temp.worklist(p_actor text, p_limit integer default 100) returns jsonb language sql as $$
  select case when r like '{%' then r::jsonb else jsonb_build_object('error', r) end
  from (select pg_temp.as_user(p_actor, format('select public.list_releases_needing_evidence(null, %s)::text', p_limit)) r) x
$$;
create function pg_temp.state_of(p_list jsonb, p_release text) returns text language sql stable as $$
  select coalesce((select i ->> 'state' from jsonb_array_elements(p_list -> 'items') i where (i ->> 'id')::uuid = pg_temp.id(p_release)), 'not listed')
$$;
create function pg_temp.record(p_actor text, p_name text, p_release text) returns text language plpgsql as $$
declare r text;
begin
  r := pg_temp.as_user(p_actor, format('select public.record_release_evidence(%L, %s, ''item_photos'', ''Photos of the cartridge label and the box spine'', ''archive/%s'', null, ''Read tests'')::text',
    pg_temp.id(p_release), pg_temp.rev(p_release), p_name));
  if r ~ '^[0-9a-f-]{36}$' then insert into ids values (p_name, r::uuid); end if;
  return r;
end $$;
create function pg_temp.accept(p_actor text, p_evidence text, p_release text) returns text language sql as $$
  select pg_temp.as_user(p_actor, format('select public.accept_release_evidence(%L, %s, ''Read tests'')::text', pg_temp.id(p_evidence), pg_temp.rev(p_release)))
$$;

-- c1: a collector. e5 verifies and publishes; e6, e7 record and accept; fe creates the records.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['c1', 'e5', 'e6', 'e7', 'fe']) as s;
update public.profiles set handle = 'rd_' || right(id::text, 2), handle_changed_at = now()
where id in (select pg_temp.u(s) from unnest(array['c1', 'e5', 'e6', 'e7', 'fe']) s);
insert into public.staff_roles (user_id, role) select pg_temp.u(s), 'catalog_editor' from unnest(array['e5', 'e6', 'e7', 'fe']) s;
select pg_temp.claims(pg_temp.u(s)) is not null from unnest(array['c1', 'e5', 'e6', 'e7', 'fe']) s;

-- g with ra (to be published on evidence), rn, rw and rp (published, then their evidence
-- removed, withdrawn, or replaced by pending evidence), and ru (never published).
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u('fe'), 'role', 'authenticated', 'aal', 'aal2', 'session_id', pg_temp.u('fe'))::text, true);
select set_config('role', 'authenticated', true);
insert into ids select 'g', public.create_game('Rd Harbor Lights', 'game', null, null, null, 'unknown', 'Read tests');
insert into ids select r, public.create_release(pg_temp.id('g'), (select id from public.platforms where slug = 'snes'), 'snes-game-pak-na', 'ntsc-uc',
  jsonb_build_object('edition_name', 'Standard ' || r, 'edition_kind', 'standard', 'media_count', 1, 'packaging_code', 'cardboard-box', 'product_code', 'RD-' || upper(r)), 'Read tests')
from unnest(array['ra', 'rn', 'rw', 'rp', 'ru']) r;
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u('e5'), 'role', 'authenticated', 'aal', 'aal2', 'session_id', pg_temp.u('e5'))::text, true);
select public.verify_game(pg_temp.id('g'), 'Read tests', (select revision from public.games where id = pg_temp.id('g')));
select public.verify_release(pg_temp.id(r), 'Read tests', pg_temp.rev(r)) from unnest(array['ra', 'rn', 'rw', 'rp', 'ru']) r;
select set_config('role', 'none', true);

-- ---------------------------------------------------------------------------
-- 1. Who may read
-- ---------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.get_release_evidence(uuid)', 'execute')
          and not has_function_privilege('anon', 'public.list_releases_needing_evidence(uuid, integer)', 'execute'), 'visitors can call neither read');
select is(pg_temp.evidence_of('c1', 'ra') ->> 'error', 'error: not permitted', 'a collector can''t read a release''s evidence');
select is(pg_temp.worklist('c1') ->> 'error', 'error: not permitted', 'nor the worklist');

-- ---------------------------------------------------------------------------
-- 2. A release's evidence, and what each editor may do
-- ---------------------------------------------------------------------------
select ok(pg_temp.record('e6', 'ev1', 'ra') ~ '^[0-9a-f-]{36}$', 'an editor records evidence');
select is(pg_temp.evidence_of('e5', 'ra') -> 'release' ->> 'revision', pg_temp.rev('ra')::text, 'the read gives the release''s revision');
select is(pg_temp.item(pg_temp.evidence_of('e5', 'ra'), 'ev1') - array['id', 'recorded_at', 'accepted_at', 'decided_at'],
          jsonb_build_object('kind', 'item_photos', 'note', 'Photos of the cartridge label and the box spine', 'source_reference', 'archive/ev1', 'supplied_by', null,
            'recorded_by', 'rd_e6', 'recorded_by_me', false, 'recorded_revision', pg_temp.rev('ra'), 'status', 'pending', 'attested_revision', null, 'current', false,
            'accepted_by', null, 'decided_by', null, 'decision_reason', null, 'accept_problem', null, 'can_reject', true, 'can_withdraw', true),
          'each piece with its private reference, who recorded it by handle, its state, and what this editor may do');
select is(pg_temp.item(pg_temp.evidence_of('e6', 'ra'), 'ev1') ->> 'accept_problem', 'own evidence', 'its recorder reads that they can''t accept it');
select is(pg_temp.item(pg_temp.evidence_of('e6', 'ra'), 'ev1') ->> 'can_reject', 'false', 'nor reject it');
select is(pg_temp.item(pg_temp.evidence_of('fe', 'ra'), 'ev1') ->> 'accept_problem', 'own record', 'the release''s creator reads why they can''t accept it');
select is(pg_temp.evidence_of('e5', 'ra') ->> 'qualifies', 'false', 'pending evidence doesn''t qualify the release');
select is(pg_temp.accept('e7', 'ev1', 'ra'), 'true', 'another editor accepts it');
select is(pg_temp.item(pg_temp.evidence_of('e5', 'ra'), 'ev1') ->> 'current', 'true', 'it attests the current revision');
select is(pg_temp.item(pg_temp.evidence_of('e5', 'ra'), 'ev1') ->> 'accepted_by', 'rd_e7', 'accepted by that editor');
select is(pg_temp.item(pg_temp.evidence_of('e5', 'ra'), 'ev1') ->> 'accept_problem', 'already current', 'and needs no acceptance now');
select is(pg_temp.evidence_of('e5', 'ra') ->> 'qualifies', 'true', 'the release qualifies');
select is(pg_temp.evidence_of('e5', 'ra') ->> 'publishable_by_me', 'true', 'and another editor may publish it on it');
select is(pg_temp.evidence_of('e7', 'ra') ->> 'publishable_by_me', 'false', 'but not the editor who accepted all of it');
select is(pg_temp.as_user('e5', format('select public.publish_release(%L, ''Read tests'', %s)::text', pg_temp.id('ra'), pg_temp.rev('ra'))), 'true', 'which the publication gate agrees with');
update public.releases set local_title = 'Rd Harbor (corrected)' where id = pg_temp.id('ra');
select is(pg_temp.item(pg_temp.evidence_of('e5', 'ra'), 'ev1') ->> 'current', 'false', 'after an edit, the evidence no longer attests the release');
select is(pg_temp.item(pg_temp.evidence_of('e5', 'ra'), 'ev1') ->> 'accept_problem', null, 'and another editor may attest it again');
select is(pg_temp.as_user('e5', format('select public.get_release_evidence(%L)::text', gen_random_uuid())), '', 'a release that doesn''t exist reads as nothing');

-- ---------------------------------------------------------------------------
-- 3. The worklist
-- ---------------------------------------------------------------------------
-- rn, rw, rp: published on synthetic evidence, which is then removed, withdrawn or replaced by
-- pending evidence (as maintenance; the writes themselves are tested in 66 and 67).
create function pg_temp.publish_on_synthetic(p text) returns void language plpgsql as $$
begin
  insert into private.release_physical_evidence (release_id, recorded_revision, kind, note, recorded_by, status, attested_revision, accepted_by, accepted_at, decided_by, decided_at)
  select r.id, r.revision, 'item_photos', 'Synthetic read-test evidence, never real', pg_temp.u('e6'), 'accepted', r.revision, pg_temp.u('e7'), now(), pg_temp.u('e7'), now()
  from public.releases r where r.id = pg_temp.id(p);
  perform pg_temp.as_user('e5', format('select public.publish_release(%L, ''Read tests'', %s)::text', pg_temp.id(p), pg_temp.rev(p)));
end $$;
select pg_temp.publish_on_synthetic(r) from unnest(array['rn', 'rw', 'rp']) r;
select is((select count(*)::integer from public.releases where id in (pg_temp.id('rn'), pg_temp.id('rw'), pg_temp.id('rp')) and status = 'published'), 3, 'three more releases are published');
delete from private.release_physical_evidence where release_id = pg_temp.id('rn');
update private.release_physical_evidence set status = 'withdrawn' where release_id = pg_temp.id('rw');
delete from private.release_physical_evidence where release_id = pg_temp.id('rp');
select ok(pg_temp.record('e6', 'evp', 'rp') ~ '^[0-9a-f-]{36}$', 'new evidence is recorded for one of them');
create temp table wl as select pg_temp.worklist('e5') as w;
select is((select pg_temp.state_of(w, 'ra') from wl), 'stale', 'the worklist lists a published release whose evidence is stale');
select is((select pg_temp.state_of(w, 'rw') from wl), 'withdrawn', 'one whose evidence was withdrawn');
select is((select pg_temp.state_of(w, 'rn') from wl), 'none', 'one with none');
select is((select pg_temp.state_of(w, 'rp') from wl), 'pending', 'and one with evidence awaiting acceptance');
select is((select pg_temp.state_of(w, 'ru') from wl), 'not listed', 'but no unpublished release');
select is(pg_temp.accept('e7', 'ev1', 'ra'), 'true', 'once the stale evidence is attested again');
select is(pg_temp.state_of(pg_temp.worklist('e5'), 'ra'), 'not listed', 'the release leaves the worklist');
select ok((select (pg_temp.worklist('e5', 1) ->> 'next_after') is not null), 'the worklist pages');

select * from finish();
rollback;
