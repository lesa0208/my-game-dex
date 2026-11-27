-- M18b Phase 4B-1: linking an existing unidentified copy to its exact, published release
-- (get_my_linkable_copies, link_my_copy_to_release). One session: who may link, which copies
-- and releases, conflicts, stale requests, repeats, what's kept, and that a failure leaves
-- nothing behind. Races between sessions are in scripts/db-copy-linking-checks.mjs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(125);

-- Staff sessions are live aal2 sessions with a verified TOTP factor, as in 46.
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

-- Runs a statement as a signed-in user (or with an ended session, or as anon), returning its
-- result or the error as text, with its DETAIL in brackets when it has one.
create function pg_temp.run(p_claims jsonb, p_sql text, p_role text default 'authenticated') returns text language plpgsql as $t$
declare r text; v_detail text;
begin
  perform set_config('request.jwt.claims', coalesce(p_claims::text, ''), true);
  perform set_config('role', p_role, true);
  execute p_sql into r;
  perform set_config('role', 'none', true);
  return coalesce(r, '');
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  perform set_config('role', 'none', true);
  return 'error: ' || sqlerrm || case when coalesce(v_detail, '') <> '' then ' [' || v_detail || ']' else '' end;
end $t$;
create function pg_temp.as_user(p_actor text, p_sql text) returns text language sql as $$ select pg_temp.run(pg_temp.claims(pg_temp.u(p_actor)), p_sql) $$;
create function pg_temp.as_ended(p_actor text, p_sql text) returns text language sql as $$ select pg_temp.run(pg_temp.claims(pg_temp.u(p_actor), gen_random_uuid()), p_sql) $$;
create function pg_temp.j(r text) returns jsonb language sql immutable as $$
  select case when r like '{%' or r like '[%' then r::jsonb else jsonb_build_object('error', r) end
$$;

create function pg_temp.claim(p_actor text, p_item text, p_game text, p_platform text, p_region text default null,
                              p_kind text default null, p_name text default null, p_details text default '{}') returns text language plpgsql as $$
begin
  perform pg_temp.new_id(p_item);
  return pg_temp.as_user(p_actor, format('select public.add_unidentified_copy(%L, %L, %L, %L, %L, %L, %L)::text', pg_temp.id(p_item), pg_temp.id(p_game),
    (select id from public.platforms where slug = p_platform), p_region, p_kind, p_name, p_details));
end $$;
create function pg_temp.add(p_actor text, p_item text, p_release text, p_details text default '{}') returns text language plpgsql as $$
begin
  perform pg_temp.new_id(p_item);
  return pg_temp.as_user(p_actor, format('select public.add_collection_item(%L, %L, %L)::text', pg_temp.id(p_item), pg_temp.id(p_release), p_details));
end $$;
-- The copy's identity as the read returns it (what the owner reviewed).
create function pg_temp.seen(p_item text) returns jsonb language sql stable as $$
  select private.copy_identity(c) from public.collection_items c where c.id = pg_temp.id(p_item)
$$;
create function pg_temp.rev(p_release text) returns bigint language sql stable as $$ select revision from public.releases where id = pg_temp.id(p_release) $$;
-- link_my_copy_to_release as a user: by default with what the owner reviewed.
create function pg_temp.link(p_actor text, p_item text, p_release text, p_revision bigint default null, p_expected jsonb default null) returns jsonb language sql as $$
  select pg_temp.j(pg_temp.as_user(p_actor, format('select public.link_my_copy_to_release(%L, %L, %s, %L)::text',
    pg_temp.id(p_item), pg_temp.id(p_release), coalesce(p_revision, pg_temp.rev(p_release), 0), coalesce(p_expected, pg_temp.seen(p_item), '{}'::jsonb))))
$$;
create function pg_temp.err(r jsonb) returns text language sql immutable as $$ select r ->> 'error' $$;
create function pg_temp.linkable(p_actor text, p_release text) returns jsonb language sql as $$
  select pg_temp.j(pg_temp.as_user(p_actor, format('select public.get_my_linkable_copies(%L)::text', pg_temp.id(p_release))))
$$;
create function pg_temp.copy_in(p_read jsonb, p_item text) returns jsonb language sql stable as $$
  select c from jsonb_array_elements(p_read -> 'copies') c where (c ->> 'id')::uuid = pg_temp.id(p_item)
$$;
create function pg_temp.claim_of(p_item text) returns text language sql stable as $$
  select concat_ws('/', coalesce((select name from ids where id = c.release_id), '-'), coalesce((select slug from public.platforms where id = c.claimed_platform_id), '-'),
    coalesce(c.claimed_region_code, '-'), coalesce(c.claimed_edition_kind::text, '-'), coalesce(c.claimed_edition_name, '-'))
  from public.collection_items c where c.id = pg_temp.id(p_item)
$$;
create function pg_temp.events(p_item text) returns integer language sql stable as $$
  select count(*)::integer from private.collection_item_identity_events where item_id = pg_temp.id(p_item)
$$;
-- Everything about a copy except its identity and its updated_at: the columns a link must keep.
create function pg_temp.kept(p_item text) returns jsonb language sql stable as $$
  select (to_jsonb(c) - array['release_id', 'claimed_game_id', 'claimed_platform_id', 'claimed_region_code', 'claimed_edition_kind', 'claimed_edition_name', 'updated_at'])
    || jsonb_build_object('private', (select to_jsonb(p) from public.collection_item_private p where p.item_id = c.id),
                          'pieces', (select count(*) from public.collection_item_components k where k.item_id = c.id))
  from public.collection_items c where c.id = pg_temp.id(p_item)
$$;

-- c1, c2: collectors. c3: a collector whose account is suspended. e5: a catalog editor (not
-- an owner of anything). fe: the fixtures' editor (nobody verifies a record they created).
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['c1', 'c2', 'c3', 'e5', 'e6', 'fe']) as s;
update public.profiles set handle = 'lk_' || right(id::text, 2), handle_changed_at = now()
where id in (select pg_temp.u(s) from unnest(array['c1', 'c2', 'c3', 'e5', 'e6', 'fe']) s);
insert into public.staff_roles (user_id, role) values (pg_temp.u('e5'), 'catalog_editor'), (pg_temp.u('e6'), 'catalog_editor'), (pg_temp.u('fe'), 'catalog_editor');
select pg_temp.claims(pg_temp.u('e6')) is not null as second_editor_ready;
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
create function pg_temp.game_of(p_name text, p_title text) returns void language plpgsql as $$
begin
  perform pg_temp.fx_on();
  insert into ids select p_name, public.create_game(p_title, 'game', null, null, null, 'unknown', 'Linking tests');
  perform pg_temp.fx_off();
  perform public.verify_game(pg_temp.id(p_name), 'Linking tests', (select revision from public.games where id = pg_temp.id(p_name)));
end $$;
-- 4B-1b: synthetic physical evidence, recorded by e5 and accepted by e6 through the real
-- functions (nobody accepts evidence they recorded). Scratch test data, never real evidence.
create function pg_temp.evidence(p_release uuid) returns void language plpgsql as $$
declare v uuid; v_claims text := current_setting('request.jwt.claims', true);
begin
  v := public.record_release_evidence(p_release, (select revision from public.releases where id = p_release), 'item_photos',
    'Synthetic test evidence: photos of the cartridge label and box', null, null, 'Linking tests');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u('e6'), 'role', 'authenticated', 'aal', 'aal2', 'session_id', pg_temp.u('e6'))::text, true);
  perform public.accept_release_evidence(v, (select revision from public.releases where id = p_release), 'Linking tests');
  perform set_config('request.jwt.claims', v_claims, true);
end $$;
grant execute on function pg_temp.evidence(uuid) to authenticated;
-- A release, verified and published by e5 unless p_publish is false. 4B-1c: publication needs
-- accepted evidence first; with p_evidence false, that evidence is then withdrawn, leaving a
-- published release without qualifying evidence (as a withdrawal leaves it).
create function pg_temp.release(p_name text, p_game text, p_platform text, p_format text, p_region text, p_edition text, p_kind text,
                                p_publish boolean default true, p_extra jsonb default '{}', p_evidence boolean default true) returns void language plpgsql as $$
declare r uuid;
begin
  perform pg_temp.fx_on();
  r := public.create_release(pg_temp.id(p_game), (select id from public.platforms where slug = p_platform), p_format, p_region,
    jsonb_build_object('edition_name', p_edition, 'edition_kind', p_kind, 'media_count', 1, 'packaging_code', 'cardboard-box', 'product_code', 'LNK-' || upper(p_name)) || p_extra,
    'Linking tests');
  perform pg_temp.fx_off();
  if p_publish then
    perform public.verify_release(r, 'Linking tests', (select revision from public.releases where id = r));
    perform pg_temp.evidence(r);
    perform public.publish_release(r, 'Linking tests', (select revision from public.releases where id = r));
    if not p_evidence then
      perform set_config('role', 'none', true);
      update private.release_physical_evidence set status = 'withdrawn', decided_at = now() where release_id = r;
      perform set_config('role', 'authenticated', true);
    end if;
  end if;
  insert into ids values (p_name, r);
end $$;
grant execute on function pg_temp.release(text, text, text, text, text, text, text, boolean, jsonb, boolean), pg_temp.game_of(text, text) to authenticated;

-- g "Lnk Lantern Coast" on SNES: us (Standard), us-gh (Greatest Hits reprint), eu (PAL), unk
-- (region confirmed unknown), and on NES nes-us. Not linkable: pend (never verified), rej
-- (rejected), exc (excluded), mrg (merged into us). h "Lnk Other Harbor": hr. w "Lnk
-- Withdrawn Way": wr, its pairing then withdrawn. x "Lnk Gone Game": xr, its game then excluded.
select set_config('request.jwt.claims', pg_temp.claims(pg_temp.u('e5'))::text, true);
select set_config('role', 'authenticated', true);
select pg_temp.game_of('g', 'Lnk Lantern Coast');
select pg_temp.release('us', 'g', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Standard', 'standard');
select pg_temp.release('us-gh', 'g', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Greatest Hits', 'reprint');
select pg_temp.release('eu', 'g', 'snes', 'snes-cartridge-jp-pal', 'pal', 'Standard', 'standard');
select pg_temp.release('unk', 'g', 'snes', 'snes-cartridge-jp-pal', 'unknown', 'Standard', 'standard', true, '{"region_unknown_confirmed": true}');
select pg_temp.release('nes-us', 'g', 'nes', 'nes-game-pak', 'ntsc-uc', 'Standard', 'standard');
select pg_temp.release('pend', 'g', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Limited', 'limited', false);
select pg_temp.release('rej', 'g', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Promo', 'promotional', false);
select pg_temp.release('exc', 'g', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Bundle', 'bundle');
select pg_temp.release('mrg', 'g', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Standard', 'standard');
-- noev: published the usual way, with no accepted physical evidence.
select pg_temp.release('noev', 'g', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Not for Resale', 'promotional', true, '{}', false);
select pg_temp.game_of('h', 'Lnk Other Harbor');
select pg_temp.release('hr', 'h', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Standard', 'standard');
select pg_temp.game_of('w', 'Lnk Withdrawn Way');
select pg_temp.release('wr', 'w', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Standard', 'standard');
select pg_temp.game_of('x', 'Lnk Gone Game');
select pg_temp.release('xr', 'x', 'snes', 'snes-game-pak-na', 'ntsc-uc', 'Standard', 'standard');
select set_config('role', 'none', true);
-- What exclusion, merging, rejection and withdrawal leave behind, set directly (their own
-- functions are tested in 27, 30, 49 and 56).
update public.releases set status = 'rejected' where id = pg_temp.id('rej');
update public.releases set status = 'excluded' where id = pg_temp.id('exc');
update public.releases set status = 'merged', merged_into_id = pg_temp.id('us'), merged_publicly = true where id = pg_temp.id('mrg');
update public.game_platforms set status = 'excluded' where game_id = pg_temp.id('w');
update public.games set status = 'excluded' where id = pg_temp.id('x');

-- c1's copies. Claims on g/SNES: none (nothing recorded, with private details), pal, reprint
-- (Greatest Hits), case ("standard", NTSC-U/C), kindonly (standard), nameonly (Player's
-- Choice), both (PAL reprint), unkpal (PAL, for the unknown-region release), roll (for the
-- rollback). Elsewhere: nes (g on NES), other (h on SNES), pres (preserved). linked: a copy
-- of us. c2: k2 (g/SNES). c3: k3 (g/SNES), then suspended.
select pg_temp.claim('c1', 'k-none', 'g', 'snes', null, null, null,
  '{"completeness": "complete", "overall_condition": "very_good", "box_condition": "good", "acquired_on": "2020-05-01", "purchase_price": "42.50", "currency": "EUR", "notes": "LNK-PRIVATE-NOTE", "storage_location": "Shelf 2"}') like '{%' as claimed;
select pg_temp.claim('c1', 'k-pal', 'g', 'snes', 'pal') like '{%' as claimed;
select pg_temp.claim('c1', 'k-reprint', 'g', 'snes', null, 'reprint', 'Greatest Hits') like '{%' as claimed;
select pg_temp.claim('c1', 'k-case', 'g', 'snes', 'ntsc-uc', 'standard', 'standard') like '{%' as claimed;
select pg_temp.claim('c1', 'k-kindonly', 'g', 'snes', null, 'standard') like '{%' as claimed;
select pg_temp.claim('c1', 'k-nameonly', 'g', 'snes', null, null, 'Player''s Choice') like '{%' as claimed;
select pg_temp.claim('c1', 'k-both', 'g', 'snes', 'pal', 'reprint') like '{%' as claimed;
select pg_temp.claim('c1', 'k-unkpal', 'g', 'snes', 'pal') like '{%' as claimed;
select pg_temp.claim('c1', 'k-roll', 'g', 'snes') like '{%' as claimed;
select pg_temp.claim('c1', 'k-nes', 'g', 'nes') like '{%' as claimed;
select pg_temp.claim('c1', 'k-other', 'h', 'snes') like '{%' as claimed;
select pg_temp.claim('c1', 'k-pres', 'g', 'snes') like '{%' as claimed;
select pg_temp.add('c1', 'k-linked', 'us') like '{%' as added;
select pg_temp.claim('c2', 'k2', 'g', 'snes') like '{%' as claimed;
select pg_temp.claim('c3', 'k3', 'g', 'snes') like '{%' as claimed;
update public.collection_items set record_status = 'invalid_preserved', invalidated_at = now() where id = pg_temp.id('k-pres');
update public.profiles set account_status = 'suspended' where id = pg_temp.u('c3');

-- ---------------------------------------------------------------------------
-- 1. The functions and who may call them
-- ---------------------------------------------------------------------------
select has_function('public', 'link_my_copy_to_release', array['uuid', 'uuid', 'bigint', 'jsonb'], 'the link function exists');
select has_function('public', 'get_my_linkable_copies', array['uuid'], 'and the owner''s read');
select ok(not has_function_privilege('anon', 'public.link_my_copy_to_release(uuid, uuid, bigint, jsonb)', 'execute')
          and not has_function_privilege('anon', 'public.get_my_linkable_copies(uuid)', 'execute'), 'a visitor can call neither');
select ok(has_function_privilege('authenticated', 'public.link_my_copy_to_release(uuid, uuid, bigint, jsonb)', 'execute')
          and has_function_privilege('authenticated', 'public.get_my_linkable_copies(uuid)', 'execute'), 'a signed-in user can call both');
select ok(not has_function_privilege('authenticated', 'private.release_link_problem(public.releases)', 'execute')
          and not has_function_privilege('authenticated', 'private.copy_link_conflicts(public.collection_items, public.releases)', 'execute')
          and not has_function_privilege('authenticated', 'private.copy_link_comparison(public.collection_items, public.releases)', 'execute'),
          'nobody calls the eligibility and conflict helpers directly: the server decides');
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('link_my_copy_to_release', 'get_my_linkable_copies')
             and p.prosecdef and p.proconfig @> array['search_path=""']), 2, 'both run as their owner with an empty search path');
select is((select string_agg(privilege_type || ':' || column_name, ',' order by column_name) from information_schema.column_privileges
           where table_schema = 'public' and table_name = 'collection_items' and grantee = 'authenticated' and privilege_type = 'UPDATE'),
          'UPDATE:box_condition,UPDATE:completeness,UPDATE:manual_condition,UPDATE:media_condition,UPDATE:overall_condition',
          'clients still can''t update a copy''s identity directly');

-- ---------------------------------------------------------------------------
-- 2. The owner's read
-- ---------------------------------------------------------------------------
select is(pg_temp.err(pg_temp.j(pg_temp.run(null, format('select public.get_my_linkable_copies(%L)::text', pg_temp.id('us')))))
          , 'error: not permitted', 'without a session, the read is refused');
select is(pg_temp.err(pg_temp.j(pg_temp.as_ended('c1', format('select public.get_my_linkable_copies(%L)::text', pg_temp.id('us')))))
          , 'error: not permitted', 'with an ended session too');
select alike(pg_temp.err(pg_temp.j(pg_temp.run(null, format('select public.get_my_linkable_copies(%L)::text', pg_temp.id('us')), 'anon'))),
          'error: permission denied%', 'and a visitor can''t run it');
select is(pg_temp.err(pg_temp.linkable('c1', 'noev')), 'error: release unavailable', 'read: a published release without accepted physical evidence is unavailable');
select is(pg_temp.err(pg_temp.linkable('c1', 'pend')), 'error: release unavailable', 'read: a release never verified is unavailable');
select is(pg_temp.err(pg_temp.linkable('c1', 'rej')), 'error: release unavailable', 'read: a rejected release is unavailable');
select is(pg_temp.err(pg_temp.linkable('c1', 'exc')), 'error: release unavailable', 'read: an excluded release is unavailable');
select is(pg_temp.err(pg_temp.linkable('c1', 'mrg')), 'error: release unavailable', 'read: a merged release is unavailable');
select is(pg_temp.err(pg_temp.linkable('c1', 'wr')), 'error: release unavailable', 'read: a release whose pairing was withdrawn is unavailable');
select is(pg_temp.err(pg_temp.linkable('c1', 'xr')), 'error: release unavailable', 'read: a release whose game was excluded is unavailable');
select is(pg_temp.err(pg_temp.j(pg_temp.as_user('c1', format('select public.get_my_linkable_copies(%L)::text', gen_random_uuid())))),
          'error: release unavailable', 'read: a release that doesn''t exist reads the same');

create temp table r1 as select pg_temp.linkable('c1', 'us') as r;
select is((select array_agg(name order by name) from ids where id in (select (c ->> 'id')::uuid from r1, jsonb_array_elements(r -> 'copies') c)),
          array['k-both', 'k-case', 'k-kindonly', 'k-nameonly', 'k-none', 'k-pal', 'k-reprint', 'k-roll', 'k-unkpal'],
          'only the owner''s own active, unidentified copies of the release''s game on its platform: not other games, platforms, people, preserved or linked copies');
select is((select (r -> 'release' ->> 'revision')::bigint from r1), pg_temp.rev('us'), 'it gives the release''s revision, to send back');
select is((select (r ->> 'linked_copies')::integer from r1), 1, 'and how many of the owner''s copies are already on it');
select is((select r ->> 'account_active' from r1), 'true', 'and that the account may link');
select is((select pg_temp.copy_in(r, 'k-none') -> 'expected_copy' from r1), pg_temp.seen('k-none'), 'each copy''s expected identity is what the link takes back');
select is((select pg_temp.copy_in(r, 'k-none') -> 'comparison' from r1), '{"region": "not_recorded", "edition": "not_recorded"}'::jsonb,
          'nothing recorded: not a conflict');
select is((select pg_temp.copy_in(r, 'k-none') ->> 'linkable' from r1), 'true', 'so it may be linked');
select is((select pg_temp.copy_in(r, 'k-pal') -> 'comparison' from r1), '{"region": "conflict", "edition": "not_recorded"}'::jsonb, 'a different recorded region is a conflict');
select is((select pg_temp.copy_in(r, 'k-pal') ->> 'linkable' from r1), 'false', 'which may not be linked');
select is((select pg_temp.copy_in(r, 'k-case') -> 'comparison' from r1), '{"region": "same", "edition": "same"}'::jsonb, 'the same region and edition, whatever the name''s case, are the same');
select is((select pg_temp.copy_in(r, 'k-reprint') -> 'conflicts' from r1), '["edition"]'::jsonb, 'a different recorded edition is a conflict');
select is((select pg_temp.copy_in(r, 'k-both') -> 'conflicts' from r1), '["region", "edition"]'::jsonb, 'both are reported');
select is((select pg_temp.copy_in(r, 'k-none') -> 'details' from r1),
          '{"completeness": "complete", "overall_condition": "very_good", "acquired_on": "2020-05-01", "has_notes": true}'::jsonb,
          'the details that tell copies apart: completeness, condition, when acquired, whether it has notes');
select ok((select r::text not like '%LNK-PRIVATE-NOTE%' and r::text not like '%42.5%' and r::text not like '%Shelf 2%' from r1),
          'never the note''s text, the price or where it''s kept');
select is((select jsonb_array_length(pg_temp.linkable('c2', 'us') -> 'copies')), 1, 'another collector sees only their own copy');
select is((select pg_temp.linkable('c3', 'us') ->> 'account_active'), 'false', 'a suspended collector reads that they can''t link');

-- ---------------------------------------------------------------------------
-- 3. Who may link
-- ---------------------------------------------------------------------------
select is(pg_temp.err(pg_temp.j(pg_temp.run(null, format('select public.link_my_copy_to_release(%L, %L, %s, %L)::text',
            pg_temp.id('k-none'), pg_temp.id('us'), pg_temp.rev('us'), pg_temp.seen('k-none'))))), 'error: not permitted', 'without a session, a link is refused');
select is(pg_temp.err(pg_temp.j(pg_temp.as_ended('c1', format('select public.link_my_copy_to_release(%L, %L, %s, %L)::text',
            pg_temp.id('k-none'), pg_temp.id('us'), pg_temp.rev('us'), pg_temp.seen('k-none'))))), 'error: not permitted', 'with an ended session too');
select alike(pg_temp.err(pg_temp.j(pg_temp.run(null, format('select public.link_my_copy_to_release(%L, %L, %s, %L)::text',
            pg_temp.id('k-none'), pg_temp.id('us'), pg_temp.rev('us'), pg_temp.seen('k-none')), 'anon'))), 'error: permission denied%', 'and a visitor can''t run it');
select is(pg_temp.err(pg_temp.link('c3', 'k3', 'us')), 'error: account not active', 'a suspended collector can''t link their own copy');
select is(pg_temp.err(pg_temp.link('c1', 'k2', 'us')), 'error: item unavailable', 'nobody links another collector''s copy');
select is(pg_temp.err(pg_temp.link('e5', 'k-none', 'us')), 'error: item unavailable', 'not even a catalog editor');
select is(pg_temp.err(pg_temp.j(pg_temp.as_user('c1', format('select public.link_my_copy_to_release(%L, %L, %s, %L)::text',
            gen_random_uuid(), pg_temp.id('us'), pg_temp.rev('us'), pg_temp.seen('k-none'))))), 'error: item unavailable', 'a copy that doesn''t exist reads the same');
select is(pg_temp.err(pg_temp.j(pg_temp.as_user('c1', format('select public.link_my_copy_to_release(%L, null, 1, %L)::text', pg_temp.id('k-none'), pg_temp.seen('k-none'))))),
          'error: invalid request', 'a request without a release is invalid');
select is(pg_temp.err(pg_temp.j(pg_temp.as_user('c1', format('select public.link_my_copy_to_release(%L, %L, %s, ''[]'')::text', pg_temp.id('k-none'), pg_temp.id('us'), pg_temp.rev('us'))))),
          'error: invalid request', 'and so is one whose expected copy isn''t an object');
select is(pg_temp.err(pg_temp.j(pg_temp.as_user('c1', format('select public.link_my_copy_to_release(%L, %L, null, %L)::text', pg_temp.id('k-none'), pg_temp.id('us'), pg_temp.seen('k-none'))))),
          'error: invalid request', 'or without the revision reviewed');

-- ---------------------------------------------------------------------------
-- 4. Which releases
-- ---------------------------------------------------------------------------
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'noev')), 'error: release unavailable', 'never a published release without accepted physical evidence');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'pend')), 'error: release unavailable', 'never a release that isn''t verified and published');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'rej')), 'error: release unavailable', 'nor a rejected one');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'exc')), 'error: release unavailable', 'nor an excluded one');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'mrg')), 'error: release unavailable', 'nor a merged one');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'wr')), 'error: release unavailable', 'nor one whose pairing was withdrawn');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'xr')), 'error: release unavailable', 'nor one whose game was excluded');
select is(pg_temp.err(pg_temp.j(pg_temp.as_user('c1', format('select public.link_my_copy_to_release(%L, %L, 1, %L)::text', pg_temp.id('k-none'), gen_random_uuid(), pg_temp.seen('k-none'))))),
          'error: release unavailable', 'nor one that doesn''t exist');
-- A release the collector submitted, still unpublished: Move accepts it (M7b-2a), linking never.
update public.releases set submitted_by = pg_temp.u('c1'), status = 'under_review' where id = pg_temp.id('pend');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'pend')), 'error: release unavailable', 'nor the collector''s own submission under review');
select is(pg_temp.err(pg_temp.link('c1', 'k-other', 'us')), 'error: other game', 'only a release of the copy''s own game');
select is(pg_temp.err(pg_temp.link('c1', 'k-nes', 'us')), 'error: other platform', 'on the copy''s own platform');
select is(pg_temp.err(pg_temp.link('c1', 'k-pres', 'us')), 'error: copy preserved', 'a preserved copy changes on its own page, not here');
select is(pg_temp.err(pg_temp.link('c1', 'k-linked', 'eu')), 'error: copy identified', 'a copy already on a release isn''t linked again: that''s Move');
select is(pg_temp.claim_of('k-none'), '-/snes/-/-/-', 'none of these changed the copy');
select is(pg_temp.events('k-none'), 0, 'or wrote its history');

-- ---------------------------------------------------------------------------
-- 5. Conflicts (decision 1): blocked, never replaced
-- ---------------------------------------------------------------------------
select is(pg_temp.err(pg_temp.link('c1', 'k-pal', 'us')), 'error: identity conflict [region]', 'a different recorded region blocks the link');
select is(pg_temp.err(pg_temp.link('c1', 'k-reprint', 'us')), 'error: identity conflict [edition]', 'a different recorded edition kind and name block it');
select is(pg_temp.err(pg_temp.link('c1', 'k-nameonly', 'us')), 'error: identity conflict [edition]', 'a different recorded edition name alone blocks it');
select is(pg_temp.err(pg_temp.link('c1', 'k-both', 'us')), 'error: identity conflict [region,edition]', 'both are named');
select is(pg_temp.err(pg_temp.link('c1', 'k-unkpal', 'unk')), 'error: identity conflict [region]', 'a release whose region is unknown doesn''t erase a region the owner recorded');
select is(pg_temp.claim_of('k-pal') || ' ' || pg_temp.claim_of('k-reprint') || ' ' || pg_temp.claim_of('k-both'),
          '-/snes/pal/-/- -/snes/-/reprint/Greatest Hits -/snes/pal/reprint/-', 'the conflicting claims are left exactly as recorded');
select is(pg_temp.events('k-pal') + pg_temp.events('k-reprint') + pg_temp.events('k-nameonly') + pg_temp.events('k-both') + pg_temp.events('k-unkpal'), 0,
          'with nothing in their history');

-- ---------------------------------------------------------------------------
-- 6. Stale requests
-- ---------------------------------------------------------------------------
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'us', pg_temp.rev('us') - 1)), 'error: release changed', 'a release edited since it was reviewed is refused');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'us', null, '{"game_id": null}'::jsonb)), 'error: copy changed', 'a copy that isn''t what was reviewed is refused');
-- The owner corrects a claim on its page (the audited identity edit) after reviewing it.
create temp table seen_before as select pg_temp.seen('k-kindonly') as s;
-- 4B-1c: set_my_copy_claim, with the copy as reviewed (default: as it is now).
create function pg_temp.claim_set(p_actor text, p_item text, p_claim jsonb, p_expected jsonb default null) returns jsonb language sql as $$
  select pg_temp.j(pg_temp.as_user(p_actor, format('select public.set_my_copy_claim(%L, %L, %L)::text', pg_temp.id(p_item), p_claim, coalesce(p_expected, pg_temp.seen(p_item)))))
$$;
create function pg_temp.snes_claim(p_game text, p_region text default null, p_kind text default null, p_name text default null) returns jsonb language sql stable as $$
  select jsonb_build_object('game_id', pg_temp.id(p_game), 'platform_id', (select id from public.platforms where slug = 'snes'),
    'region_code', p_region, 'edition_kind', p_kind, 'edition_name', p_name)
$$;
select is(pg_temp.claim_set('c1', 'k-kindonly', pg_temp.snes_claim('g', 'ntsc-uc', 'standard')) ->> 'changed', 'true', 'the owner corrects a claim through the identity edit');
select is(pg_temp.err(pg_temp.link('c1', 'k-kindonly', 'us', null, (select s from seen_before))), 'error: copy changed', 'a link reviewed before the correction is refused');
select is(pg_temp.claim_of('k-none'), '-/snes/-/-/-', 'stale requests changed nothing');

-- ---------------------------------------------------------------------------
-- 7. A link, and what it keeps
-- ---------------------------------------------------------------------------
create temp table before_link as select pg_temp.kept('k-none') as kept, pg_temp.seen('k-none') as identity,
  (select count(*) from public.collection_items where owner_id = pg_temp.u('c1')) as copies;
create temp table l1 as select pg_temp.link('c1', 'k-none', 'us') as r;
select is((select r ->> 'changed' from l1), 'true', 'the owner links a copy with nothing recorded to the release they reviewed');
select is((select r -> 'previous' from l1), (select identity from before_link), 'the result says what the copy was');
select is(pg_temp.claim_of('k-none'), 'us/-/-/-/-', 'the copy is now that release, its claim cleared (the constraint allows only one)');
select is(pg_temp.kept('k-none'), (select kept from before_link),
          'its id, owner, completeness, conditions, visibility, status, when added, private details and pieces are exactly as they were');
select is((select count(*) from public.collection_items where owner_id = pg_temp.u('c1')), (select copies from before_link), 'no copy was added');
select is(pg_temp.events('k-none'), 1, 'one history entry');
select is((select jsonb_build_object('source', source, 'previous', previous, 'current', current) from private.collection_item_identity_events where item_id = pg_temp.id('k-none')),
          jsonb_build_object('source', 'owner', 'previous', (select identity from before_link), 'current', jsonb_build_object('release_id', pg_temp.id('us'))),
          'recorded as the owner''s change, with the claim it replaced');
select is((pg_temp.j(pg_temp.as_user('c1', format('select public.get_my_copy_history(%L)::text', pg_temp.id('k-none')))) -> 0 ->> 'source'), 'owner',
          'and the owner reads it in the copy''s history');

-- Repeats
select is(pg_temp.link('c1', 'k-none', 'us', null, (select identity from before_link)), jsonb_build_object('changed', false, 'item_id', pg_temp.id('k-none'), 'release_id', pg_temp.id('us'), 'previous', null),
          'the same request again returns unchanged, not an error');
select is(pg_temp.link('c1', 'k-none', 'us', pg_temp.rev('us') - 1, '{}'::jsonb) ->> 'changed', 'false', 'whatever it carries: the copy is already that release');
select is(pg_temp.events('k-none'), 1, 'and repeats write no history');
select is((select count(*) from public.collection_items where owner_id = pg_temp.u('c1')), (select copies from before_link), 'or copies');
select is(pg_temp.err(pg_temp.link('c1', 'k-none', 'eu')), 'error: copy identified', 'once linked, another release is Move''s job');

-- More links: matching values and missing ones.
select is(pg_temp.link('c1', 'k-case', 'us') ->> 'changed', 'true', 'a copy recorded as NTSC-U/C "standard" links to the Standard NTSC-U/C release');
select is(pg_temp.link('c1', 'k-kindonly', 'us') ->> 'changed', 'true', 'the corrected copy links with its new identity');
select is(pg_temp.link('c1', 'k-reprint', 'us-gh') ->> 'changed', 'true', 'a Greatest Hits copy links to the Greatest Hits release (region not recorded)');
-- Deleting the verifying editor's account clears verified_by; the release stays verified.
update public.releases set verified_by = null where id = pg_temp.id('eu');
select is(pg_temp.link('c1', 'k-pal', 'eu') ->> 'changed', 'true', 'a PAL copy links to the PAL release, even after its verifier''s account is gone');
select is((pg_temp.linkable('c1', 'us') ->> 'linked_copies')::integer, 4, 'four of the owner''s copies are now on the North American release');
select is((select count(*)::integer from public.collection_items where owner_id = pg_temp.u('c1')), 13, 'and the owner still has thirteen copies');

-- ---------------------------------------------------------------------------
-- 8. A failure leaves nothing behind
-- ---------------------------------------------------------------------------
create function pg_temp.fail_history() returns trigger language plpgsql as $$ begin raise exception 'history unavailable'; end $$;
create trigger lnk_fail_history before insert on private.collection_item_identity_events for each row execute function pg_temp.fail_history();
select is(pg_temp.err(pg_temp.link('c1', 'k-roll', 'us')), 'error: history unavailable', 'when the history can''t be written, the link fails');
drop trigger lnk_fail_history on private.collection_item_identity_events;
select is(pg_temp.claim_of('k-roll'), '-/snes/-/-/-', 'and the copy is unchanged: the identity and its history are one change');
select is(pg_temp.events('k-roll'), 0, 'with no history entry');
select is(pg_temp.link('c1', 'k-roll', 'us') ->> 'changed', 'true', 'the same request then succeeds');

-- ---------------------------------------------------------------------------
-- 9. Moving and correcting (4B-1c): explicit operations; the legacy functions are closed
-- ---------------------------------------------------------------------------
-- move_my_copy as a user: with what they reviewed (default: as it is now) and, optionally, the
-- confirmation that the game changes.
create function pg_temp.move(p_actor text, p_item text, p_release text, p_confirm boolean default false, p_revision bigint default null, p_expected jsonb default null) returns jsonb language sql as $$
  select pg_temp.j(pg_temp.as_user(p_actor, format('select public.move_my_copy(%L, %L, %L, %s, %L)::text', pg_temp.id(p_item), pg_temp.id(p_release),
    coalesce(p_expected, pg_temp.seen(p_item)), coalesce(p_revision, pg_temp.rev(p_release)), p_confirm)))
$$;
create function pg_temp.target(p_actor text, p_item text, p_release text) returns jsonb language sql as $$
  select pg_temp.j(pg_temp.as_user(p_actor, format('select public.get_my_move_target(%L, %L)::text', pg_temp.id(p_item), pg_temp.id(p_release))))
$$;
select alike(pg_temp.err(pg_temp.j(pg_temp.as_user('c1', format('select public.set_my_copy_identity(%L, %L)::text', pg_temp.id('k-other'),
          jsonb_build_object('release_id', pg_temp.id('us')))))), 'error: permission denied%', 'set_my_copy_identity is no longer callable (L2, L4)');
select alike(pg_temp.err(pg_temp.j(pg_temp.as_user('c1', format('select public.relink_my_copy(%L, %L)::text', pg_temp.id('k-unkpal'), pg_temp.id('us'))))),
          'error: permission denied%', 'nor relink_my_copy');
select is(pg_temp.claim_of('k-other'), '-/snes/-/-/-', 'and neither changed anything');

select is(pg_temp.target('c1', 'k-other', 'us') - 'expected_copy', jsonb_build_object('release_id', pg_temp.id('us'), 'revision', pg_temp.rev('us'), 'current', false,
          'other_platform', false, 'other_game', true, 'identify', false, 'conflicts', '[]'::jsonb), 'the owner reads what a move would do: another game, its revision');
select is(pg_temp.target('c1', 'k-other', 'us') -> 'expected_copy', pg_temp.seen('k-other'), 'and the copy as it is, to send back');
select is(pg_temp.err(pg_temp.target('c2', 'k-other', 'us')), 'error: item unavailable', 'nobody reads it for another collector''s copy');
select is(pg_temp.err(pg_temp.target('c1', 'k-other', 'noev')), 'error: release unavailable', 'nor for a release without accepted evidence');
select is(pg_temp.err(pg_temp.move('c1', 'k-other', 'us')), 'error: confirm other game', 'moving a copy to another game''s release needs the owner''s confirmation (L2)');
select is(pg_temp.claim_of('k-other'), '-/snes/-/-/-', 'so nothing moved');
select is(pg_temp.err(pg_temp.move('c1', 'k-other', 'us', true, p_expected => pg_temp.snes_claim('h', 'pal'))), 'error: copy changed', 'a move reviewed against another copy state is refused (L4)');
select is(pg_temp.err(pg_temp.move('c1', 'k-other', 'us', true, pg_temp.rev('us') - 1)), 'error: release changed', 'and so is one against an older release (L4)');
select is(pg_temp.err(pg_temp.move('c2', 'k-other', 'us', true)), 'error: item unavailable', 'nobody moves another collector''s copy');
select is(pg_temp.err(pg_temp.move('c1', 'k-other', 'noev', true)), 'error: release unavailable', 'nor onto a release without accepted evidence (A)');
select is(pg_temp.err(pg_temp.move('c1', 'k-other', 'pend', true)), 'error: release unavailable', 'nor onto a pending one (L1)');
create temp table before_move as select pg_temp.kept('k-other') as kept, pg_temp.seen('k-other') as identity, pg_temp.events('k-other') as events;
select is(pg_temp.move('c1', 'k-other', 'us', true) ->> 'changed', 'true', 'confirmed, the copy moves to the other game''s release');
select is(pg_temp.claim_of('k-other') || ' ' || (pg_temp.kept('k-other') = (select kept from before_move))::text, 'us/-/-/-/- true', 'keeping everything else about it');
select is((select current from private.collection_item_identity_events where item_id = pg_temp.id('k-other') order by changed_at desc limit 1),
          jsonb_build_object('release_id', pg_temp.id('us')), 'with the move in its history');
select is((select previous from private.collection_item_identity_events where item_id = pg_temp.id('k-other') order by changed_at desc limit 1),
          (select identity from before_move), 'and what it was');
select is(pg_temp.move('c1', 'k-other', 'us', true, p_expected => '{}'::jsonb) ->> 'changed', 'false', 'a repeat returns unchanged');
select is(pg_temp.err(pg_temp.move('c1', 'k-unkpal', 'us', true)), 'error: identify instead', 'a claim moving to a release of its own game is identification, not a move');
select is(pg_temp.err(pg_temp.move('c1', 'k-unkpal', 'hr', true)), 'error: identity conflict [region]', 'a move never replaces a recorded region the release contradicts (L3)');
select is(pg_temp.err(pg_temp.move('c1', 'k-nes', 'us', true)), 'error: other platform', 'nor crosses platforms');
select is(pg_temp.move('c1', 'k-linked', 'eu') ->> 'changed', 'true', 'a linked copy moves to another release of its game without a game confirmation');

-- Claim corrections and leaving a copy unidentified.
select is(pg_temp.err(pg_temp.claim_set('c1', 'k-unkpal', pg_temp.snes_claim('g'), pg_temp.snes_claim('g', 'ntsc-j'))), 'error: copy changed', 'a correction reviewed against another state is refused (L4)');
select is(pg_temp.err(pg_temp.claim_set('c1', 'k-unkpal', pg_temp.snes_claim('h'))), 'error: other game', 'a correction keeps the game: changing it is a move');
select is(pg_temp.err(pg_temp.claim_set('c2', 'k-unkpal', pg_temp.snes_claim('g'))), 'error: item unavailable', 'nobody corrects another collector''s copy');
select is(pg_temp.claim_set('c1', 'k-unkpal', pg_temp.snes_claim('g')) ->> 'changed', 'true', 'the owner corrects their recorded region to "not sure"');
select is(pg_temp.claim_of('k-unkpal'), '-/snes/-/-/-', 'which is what it now says');
select is(pg_temp.claim_set('c1', 'k-unkpal', pg_temp.snes_claim('g')) ->> 'changed', 'false', 'the same correction again changes nothing');
select is(pg_temp.claim_set('c1', 'k-case', pg_temp.snes_claim('g', 'ntsc-uc', 'standard', 'Standard')) ->> 'identity', 'claim', 'a linked copy can be left unidentified, with what the owner knows');
select is(pg_temp.claim_of('k-case'), '-/snes/ntsc-uc/standard/Standard', 'keeping its game and platform');

select * from finish();
rollback;
