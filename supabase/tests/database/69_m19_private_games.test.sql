-- M19 Phase 1: private games. A collector's own game record and its copies: owner-only,
-- never in the catalog, its search or anyone else's reads; added, edited and removed only
-- through the owner's functions; existing catalog copies untouched. (Races and the REST API
-- are in scripts/db-private-games-checks.mjs.)
begin;
create extension if not exists pgtap with schema extensions;
select plan(85);

create function pg_temp.claims(p_user uuid, p_session uuid default null) returns jsonb language plpgsql as $mfa$
begin
  if exists (select 1 from auth.users where id = p_user) then
    insert into auth.sessions (id, user_id, aal, created_at, updated_at) values (p_user, p_user, 'aal1', now(), now()) on conflict (id) do nothing;
  end if;
  return jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1', 'session_id', coalesce(p_session, p_user));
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
create function pg_temp.run(p_claims jsonb, p_role text, p_sql text) returns text language plpgsql as $t$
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
create function pg_temp.as_user(p_actor text, p_sql text) returns text language sql as $$ select pg_temp.run(pg_temp.claims(pg_temp.u(p_actor)), 'authenticated', p_sql) $$;
create function pg_temp.as_ended(p_actor text, p_sql text) returns text language sql as $$ select pg_temp.run(pg_temp.claims(pg_temp.u(p_actor), gen_random_uuid()), 'authenticated', p_sql) $$;
create function pg_temp.as_anon(p_sql text) returns text language sql as $$ select pg_temp.run(null, 'anon', p_sql) $$;
create function pg_temp.j(r text) returns jsonb language sql immutable as $$
  select case when r like '{%' or r like '[%' then r::jsonb else jsonb_build_object('error', r) end
$$;
create function pg_temp.snes() returns uuid language sql stable as $$ select id from public.platforms where slug = 'snes' $$;
create function pg_temp.n64() returns uuid language sql stable as $$ select id from public.platforms where slug = 'nintendo-64' $$;
grant execute on function pg_temp.snes() to authenticated, anon;
grant execute on function pg_temp.n64() to authenticated, anon;
-- add_private_game as a user, with a fresh named copy id.
create function pg_temp.add(p_actor text, p_item text, p_title text, p_platform uuid, p_claim text default '{}', p_details text default '{}') returns jsonb language plpgsql as $$
begin
  perform pg_temp.new_id(p_item);
  return pg_temp.j(pg_temp.as_user(p_actor, format('select public.add_private_game(%L, %L, %L, %L, %L)::text', pg_temp.id(p_item), p_title, p_platform, p_claim, p_details)));
end $$;
create function pg_temp.again(p_actor text, p_item text, p_title text, p_platform uuid, p_claim text default '{}') returns jsonb language sql as $$
  select pg_temp.j(pg_temp.as_user(p_actor, format('select public.add_private_game(%L, %L, %L, %L)::text', pg_temp.id(p_item), p_title, p_platform, p_claim)))
$$;
create function pg_temp.add_copy(p_actor text, p_item text, p_game uuid, p_claim text default '{}', p_details text default '{}') returns jsonb language plpgsql as $$
begin
  perform pg_temp.new_id(p_item);
  return pg_temp.j(pg_temp.as_user(p_actor, format('select public.add_private_game_copy(%L, %L, %L, %L)::text', pg_temp.id(p_item), p_game, p_claim, p_details)));
end $$;
create function pg_temp.game_of(p_item text) returns uuid language sql stable as $$ select private_game_id from public.collection_items where id = pg_temp.id(p_item) $$;
create function pg_temp.row_text(p_item text) returns text language sql stable as $$
  select concat_ws('/', coalesce(c.release_id::text, '-'), coalesce(c.claimed_game_id::text, '-'), coalesce((select slug from public.platforms where id = c.claimed_platform_id), '-'),
    coalesce(c.claimed_region_code, '-'), coalesce(c.claimed_edition_kind::text, '-'), coalesce(c.claimed_edition_name, '-'), c.visibility::text)
  from public.collection_items c where c.id = pg_temp.id(p_item)
$$;
create function pg_temp.mine(p_actor text, p_args text default '') returns jsonb language sql as $$
  select pg_temp.j(pg_temp.as_user(p_actor, format('select public.get_my_collection(%s)::text', p_args)))
$$;
create function pg_temp.item(p_actor text, p_item text) returns jsonb language sql as $$
  select pg_temp.j(pg_temp.as_user(p_actor, format('select public.get_my_collection_item(%L)::text', pg_temp.id(p_item))))
$$;

-- c1 and c2 collect; c3 is deleted at the end; c4 is suspended.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000'
from unnest(array['c1', 'c2', 'c3', 'c4']) as s;
update public.profiles set handle = 'pg_' || right(id::text, 2), handle_changed_at = now()
where id in (select pg_temp.u(s) from unnest(array['c1', 'c2', 'c3', 'c4']) s);

-- A published catalog game with one release, and c1's copies of it: one of the release, one
-- unidentified. Inserted directly; this transaction never commits.
with x as (
  insert into public.games (slug, title, sort_title, kind, status, verified_at)
  values ('pg-starfall-catalog', 'Starfall Catalog', 'Starfall Catalog', 'game', 'published', now()) returning id)
insert into ids select 'g', id from x;
insert into public.game_platforms (game_id, platform_id, status) values (pg_temp.id('g'), pg_temp.snes(), 'published');
with x as (
  insert into public.releases (game_id, platform_id, media_format_code, region_code, edition_name, edition_kind, media_count, packaging_code, product_code, status, verified_at)
  values (pg_temp.id('g'), pg_temp.snes(), 'snes-game-pak-na', 'ntsc-uc', 'Standard', 'standard', 1, 'cardboard-box', 'PG-SFC', 'published', now()) returning id)
insert into ids select 'r', id from x;
insert into public.collection_items (id, owner_id, release_id, completeness) values (pg_temp.new_id('rel-copy'), pg_temp.u('c1'), pg_temp.id('r'), 'complete');
select ok(pg_temp.as_user('c1', format('select public.add_unidentified_copy(%L, %L, %L, ''pal'')::text', pg_temp.new_id('claim-copy'), pg_temp.id('g'), pg_temp.snes())) like '{"created": true%',
          'c1 has an unidentified copy of a catalog game');
create temp table before_rows as select id, to_jsonb(c) - 'updated_at' as row from public.collection_items c where id in (pg_temp.id('rel-copy'), pg_temp.id('claim-copy'));

-- ---------------------------------------------------------------------------
-- 1. Schema and access
-- ---------------------------------------------------------------------------
select has_table('public', 'private_games', 'private_games exists');
select ok((select relrowsecurity from pg_class where oid = 'public.private_games'::regclass), 'with row level security');
select is((select array_agg(p order by p) from unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) p
           where has_table_privilege('authenticated', 'public.private_games', p)), array['select'], 'signed-in clients may only read it (their own rows)');
select ok(not has_table_privilege('anon', 'public.private_games', 'select') and not has_table_privilege('service_role', 'public.private_games', 'select'),
          'signed-out clients and the secret key can''t read it');
select ok(has_column_privilege('authenticated', 'public.collection_items', 'private_game_id', 'select')
          and not has_column_privilege('authenticated', 'public.collection_items', 'private_game_id', 'insert')
          and not has_column_privilege('authenticated', 'public.collection_items', 'private_game_id', 'update'),
          'clients read a copy''s private game, but never set or change it');
select is((select confupdtype::text || confdeltype::text from pg_constraint where conname = 'collection_items_private_game_fkey'), 'cc',
          'a copy''s private game is the same owner''s on the same platform, kept in step');

-- ---------------------------------------------------------------------------
-- 2. Adding a private game
-- ---------------------------------------------------------------------------
create temp table first_add as select pg_temp.add('c1', 'p1', '  Joe   &  Mac 2 ', pg_temp.snes(), '{"region_code": "pal", "edition_kind": "standard"}',
  '{"completeness": "complete", "notes": "Bought at a fair", "purchase_price": "25", "currency": "EUR"}') as r;
select is((select r ->> 'created' from first_add), 'true', 'a collector adds a private game with its first copy');
insert into ids select 'pg1', (r ->> 'private_game_id')::uuid from first_add;
select is((select title from public.private_games where id = pg_temp.id('pg1')), 'Joe & Mac 2', 'its title is stored tidied');
select is((select owner_id from public.private_games where id = pg_temp.id('pg1')), pg_temp.u('c1'), 'it is theirs');
select is(pg_temp.row_text('p1'), '-/-/snes/pal/standard/-/private', 'the copy names no release and no catalog game, only the platform and what they know, and is private');
select is(pg_temp.game_of('p1'), pg_temp.id('pg1'), 'and its private game');
select is((select completeness::text || ' ' || pv.notes || ' ' || pv.purchase_price::text || ' ' || pv.currency from public.collection_items c
           join public.collection_item_private pv on pv.item_id = c.id where c.id = pg_temp.id('p1')), 'complete Bought at a fair 25.0000 EUR',
          'the copy''s details are kept as for any copy');
select is((select count(*)::integer from public.games where title ilike '%Joe%Mac%'), 0, 'no catalog game was created');
select is((select count(*)::integer from public.catalog_change_requests), 0, 'no submission or review task was created');
select is(pg_temp.again('c1', 'p1', 'Joe & Mac 2', pg_temp.snes(), '{"region_code": "pal", "edition_kind": "standard"}') ->> 'created', 'false', 'repeating the request adds nothing');
select is((select count(*)::integer from public.collection_items where private_game_id = pg_temp.id('pg1')), 1, 'still one copy');
select is(pg_temp.again('c1', 'p1', 'Another Title', pg_temp.snes()) ->> 'error', 'error: request conflict', 'the same copy id for something else is refused');
select is(pg_temp.add('c1', 'p-dup', 'JOE & MAC 2', pg_temp.snes()), jsonb_build_object('item_id', null, 'private_game_id', pg_temp.id('pg1'), 'created', false, 'existing', true),
          'adding the same title on the same platform, in any letter case, returns the existing game and adds nothing');
select is((select count(*)::integer from public.private_games where owner_id = pg_temp.u('c1')), 1, 'so c1 still has one private game');
select is(pg_temp.add('c1', 'p-n64', 'Joe & Mac 2', pg_temp.n64()) ->> 'created', 'true', 'the same title on another platform is another private game');
select is(pg_temp.add('c2', 'p-c2', 'Joe & Mac 2', pg_temp.snes()) ->> 'created', 'true', 'and another collector has their own');
select is(pg_temp.add('c1', 'p-bad1', '   ', pg_temp.snes()) ->> 'error', 'error: invalid title', 'a title is required');
select is(pg_temp.add('c1', 'p-bad2', repeat('x', 201), pg_temp.snes()) ->> 'error', 'error: invalid title', 'of at most 200 characters');
select is(pg_temp.add('c1', 'p-bad3', E'Bad\u0007Title', pg_temp.snes()) ->> 'error', 'error: invalid title', 'with no control characters');
select is(pg_temp.add('c1', 'p-bad4', 'No Platform', gen_random_uuid()) ->> 'error', 'error: platform unavailable', 'a platform is required');
select is(pg_temp.add('c1', 'p-bad5', 'Bad Region', pg_temp.snes(), '{"region_code": "unknown"}') ->> 'error', 'error: invalid region', 'a region is one of the catalog''s');
select is(pg_temp.add('c1', 'p-bad6', 'Bad Details', pg_temp.snes(), '{}', '{"completeness": "mint"}') ->> 'error', 'error: invalid details', 'invalid details are refused');
select is((select count(*)::integer from public.private_games where title in ('Bad Details', 'Bad Region', 'No Platform')), 0,
          'and nothing of a refused add is kept: the game and its copy are one transaction');
select is(pg_temp.j(pg_temp.as_ended('c1', format('select public.add_private_game(%L, ''Ended'', %L)::text', private.uuid_v7(), pg_temp.snes()))) ->> 'error', 'error: not permitted',
          'an ended session can''t add one');
update public.profiles set account_status = 'suspended' where id = pg_temp.u('c4');
select is(pg_temp.add('c4', 'p-c4', 'Suspended', pg_temp.snes()) ->> 'error', 'error: account not active', 'nor a suspended account');
select is(pg_temp.as_user('c1', format('insert into public.collection_items (id, owner_id, private_game_id, claimed_platform_id) values (%L, %L, %L, %L) returning 1',
          private.uuid_v7(), pg_temp.u('c1'), pg_temp.id('pg1'), pg_temp.snes())), 'error: permission denied for table collection_items',
          'a client can''t insert a private game''s copy directly');

-- ---------------------------------------------------------------------------
-- 3. Several copies
-- ---------------------------------------------------------------------------
select is(pg_temp.add_copy('c1', 'p2', pg_temp.id('pg1'), '{"region_code": "ntsc-uc"}', '{"completeness": "loose"}') ->> 'created', 'true', 'the owner adds another copy of it');
select is(pg_temp.row_text('p2'), '-/-/snes/ntsc-uc/-/-/private', 'with its own region, on the game''s platform');
select is(pg_temp.j(pg_temp.as_user('c1', format('select public.add_private_game_copy(%L, %L, ''{"region_code": "ntsc-uc"}'')::text', pg_temp.id('p2'), pg_temp.id('pg1')))) ->> 'created', 'false',
          'repeating that adds nothing');
select is(pg_temp.add_copy('c2', 'p-steal', pg_temp.id('pg1')) ->> 'error', 'error: private game unavailable', 'nobody else can add a copy to it');

-- ---------------------------------------------------------------------------
-- 4. The owner's reads
-- ---------------------------------------------------------------------------
create temp table entry as select e from jsonb_array_elements(pg_temp.mine('c1') -> 'items') e where (e ->> 'id')::uuid = pg_temp.id('p1');
select is((select e ->> 'status' || ' ' || (e ->> 'identity') || ' ' || coalesce(e ->> 'game', 'no game') || ' ' || coalesce(e ->> 'release', 'no release') from entry),
          'private private no game no release', 'My Collection lists the copy as private, with no game and no release');
select is((select (e -> 'private_game' ->> 'title') || ' ' || (e -> 'private_game' ->> 'copies') || ' ' || (e -> 'claim' -> 'platform' ->> 'slug') || ' ' || (e -> 'claim' ->> 'catalog_pairing') from entry),
          'Joe & Mac 2 2 snes false', 'with its title, its number of copies and its platform, never a catalog pairing');
select is((select count(*)::integer from jsonb_array_elements(pg_temp.mine('c1', '''mac 2''') -> 'items') e where e -> 'private_game' is not null and e -> 'private_game' <> 'null'), 3,
          'searching My Collection finds private games by title');
select is((select count(*)::integer from jsonb_array_elements(pg_temp.mine('c1', 'p_status => ''private''') -> 'items')), 3, 'they have their own status filter');
select is((select count(*)::integer from jsonb_array_elements(pg_temp.mine('c1', 'p_platform => ''snes''') -> 'items') e where e ->> 'status' = 'private'), 2,
          'and are on their platform''s shelf');
select is(pg_temp.item('c1', 'p1') -> 'private_game' ->> 'title', 'Joe & Mac 2', 'the copy page reads its private game');
select is(pg_temp.j(pg_temp.as_user('c1', 'select public.get_my_collection_summary()::text')) - 'platforms' - 'limit',
          '{"total": 5, "owned": 1, "pending": 0, "not_approved": 0, "invalid": 0, "unidentified": 1, "private": 3}'::jsonb,
          'the summary counts private copies on their own; "owned" stays confirmed releases');

-- ---------------------------------------------------------------------------
-- 5. Nobody else sees them
-- ---------------------------------------------------------------------------
select is((select count(*)::integer from jsonb_array_elements(pg_temp.mine('c2') -> 'items') e where (e ->> 'id')::uuid in (pg_temp.id('p1'), pg_temp.id('p2'))), 0,
          'another collector''s collection never lists them');
select is(pg_temp.as_user('c2', format('select coalesce(public.get_my_collection_item(%L)::text, ''none'')', pg_temp.id('p1'))), 'none', 'nor reads the copy');
select is(pg_temp.as_user('c2', format('select count(*) from public.private_games where id = %L', pg_temp.id('pg1'))), '0', 'nor the private game');
select is(pg_temp.as_user('c2', format('select count(*) from public.collection_items where private_game_id = %L', pg_temp.id('pg1'))), '0', 'nor its copies');
select is(pg_temp.as_user('c2', 'select count(*) from public.private_games'), '1', 'their own reads show only their own');
select is(pg_temp.as_anon('select count(*) from public.private_games'), 'error: permission denied for table private_games', 'signed out, nothing is readable');
select is(pg_temp.as_ended('c1', 'select count(*) from public.private_games'), '0', 'nor with an ended session');
select is(pg_temp.as_anon('select (public.search_catalog(''Joe & Mac'', null, 20, null))::text not ilike ''%joe%'''), 'true', 'catalog search never finds a private game');
select is(pg_temp.as_user('c1', 'select (public.search_catalog(''Joe & Mac'', null, 20, null))::text not ilike ''%joe%'''), 'true', 'not even for its owner');

-- ---------------------------------------------------------------------------
-- 6. Editing
-- ---------------------------------------------------------------------------
select is(pg_temp.as_user('c1', format('select public.update_collection_item(%L, ''{"completeness": "incomplete", "overall_condition": "good"}'')::text', pg_temp.id('p1'))), 'true',
          'the owner edits the copy''s details as for any copy');
select is(pg_temp.j(pg_temp.as_user('c1', format('select public.set_my_private_copy_claim(%L, ''{"region_code": "ntsc-j", "edition_name": "Limited  Box"}'')::text', pg_temp.id('p1')))) ->> 'changed', 'true',
          'and its region and edition');
select is(pg_temp.row_text('p1'), '-/-/snes/ntsc-j/-/Limited Box/private', 'stored tidied');
select is((select source || ' ' || (current ->> 'region_code') || ' ' || (current ? 'private_game_id')::text from private.collection_item_identity_events where item_id = pg_temp.id('p1') order by changed_at desc limit 1),
          'owner ntsc-j true', 'recorded in the copy''s history as the owner''s change');
select is(pg_temp.j(pg_temp.as_user('c1', format('select public.update_private_game(%L, ''joe & mac 2'', %L, 2)::text', pg_temp.id('pg1'), pg_temp.n64()))) ->> 'error',
          'error: private game exists', 'a title and platform the owner already has is refused');
select is(pg_temp.j(pg_temp.as_user('c1', format('select public.update_private_game(%L, ''Joe & Mac 2: Lost in the Tropics'', %L, null)::text', pg_temp.id('pg1'), pg_temp.snes()))) ->> 'changed', 'true',
          'the owner renames the game, with no confirmation needed');
select is(pg_temp.item('c1', 'p2') -> 'private_game' ->> 'title', 'Joe & Mac 2: Lost in the Tropics', 'every copy shows the new title');
delete from public.collection_items where id = pg_temp.id('p-n64');
select is(pg_temp.j(pg_temp.as_user('c1', format('select public.update_private_game(%L, ''Joe & Mac 2: Lost in the Tropics'', %L, null)::text', pg_temp.id('pg1'), pg_temp.n64()))) ->> 'error',
          'error: confirm platform change', 'a platform change without the owner''s confirmation is refused');
select is(pg_temp.j(pg_temp.as_user('c1', format('select public.update_private_game(%L, ''Joe & Mac 2: Lost in the Tropics'', %L, 1)::text', pg_temp.id('pg1'), pg_temp.n64()))) ->> 'error',
          'error: confirm platform change', 'and so is one confirming another number of copies than the game has');
select is((select string_agg(distinct (select slug from public.platforms where id = claimed_platform_id), ',') from public.collection_items where private_game_id = pg_temp.id('pg1')), 'snes',
          'neither moves a copy');
select is((select count(*)::integer from private.collection_item_identity_events where item_id in (pg_temp.id('p1'), pg_temp.id('p2')) and current ->> 'platform_id' = pg_temp.n64()::text), 0,
          'nor writes history');
select is(pg_temp.j(pg_temp.as_user('c1', format('select public.update_private_game(%L, ''Joe & Mac 2: Lost in the Tropics'', %L, 2)::text', pg_temp.id('pg1'), pg_temp.n64()))) ->> 'changed', 'true',
          'confirming its 2 copies, the owner moves it to another platform');
select is((select string_agg(distinct (select slug from public.platforms where id = claimed_platform_id), ',') from public.collection_items where private_game_id = pg_temp.id('pg1')), 'nintendo-64',
          'its copies move with it');
select is((select count(*)::integer from private.collection_item_identity_events where item_id in (pg_temp.id('p1'), pg_temp.id('p2')) and source = 'owner' and current ->> 'platform_id' = pg_temp.n64()::text), 2,
          'each with the owner''s change in its history');
select is(pg_temp.j(pg_temp.as_user('c2', format('select public.update_private_game(%L, ''Taken'', %L, 2)::text', pg_temp.id('pg1'), pg_temp.snes()))) ->> 'error', 'error: private game unavailable',
          'nobody else can edit it');
select is(pg_temp.j(pg_temp.as_user('c2', format('select public.set_my_private_copy_claim(%L, ''{"region_code": "pal"}'')::text', pg_temp.id('p1')))) ->> 'error', 'error: item unavailable',
          'nor change a copy''s region or edition');
select throws_ok(format('insert into public.collection_items (id, owner_id, private_game_id, claimed_platform_id) values (%L, %L, %L, %L)',
                 private.uuid_v7(), pg_temp.u('c2'), pg_temp.id('pg1'), pg_temp.n64()), '23503', null,
                 'even below the functions, a copy can''t name another collector''s private game');
select throws_ok(format('update public.collection_items set visibility = ''public'' where id = %L', pg_temp.id('p1')), '23514', null,
                 'and a private game''s copy can''t be made public');
select is(pg_temp.as_user('c1', format('update public.collection_items set private_game_id = %L where id = %L returning 1', pg_temp.id('pg1'), pg_temp.id('claim-copy'))),
          'error: permission denied for table collection_items', 'a client can''t move a copy into or out of a private game');

-- ---------------------------------------------------------------------------
-- 7. A private copy stays one until Phase 3's matching
-- ---------------------------------------------------------------------------
select throws_ok(format('update public.collection_items set release_id = %L, claimed_platform_id = null, claimed_region_code = null, claimed_edition_kind = null, claimed_edition_name = null where id = %L',
                 pg_temp.id('r'), pg_temp.id('p2')), 'P0001', 'private game copy', 'no move or link puts a private copy on a release');
select throws_ok(format('update public.collection_items set claimed_game_id = %L where id = %L', pg_temp.id('g'), pg_temp.id('p2')), 'P0001', 'private game copy',
                 'nor on a catalog game');

-- ---------------------------------------------------------------------------
-- 8. Removing
-- ---------------------------------------------------------------------------
select is(pg_temp.as_user('c1', format('select public.remove_collection_item(%L)::text', pg_temp.id('p2'))), 'true', 'the owner removes one copy');
select ok(exists (select 1 from public.private_games where id = pg_temp.id('pg1')), 'the game stays while it has copies');
select is(pg_temp.as_user('c1', format('select public.remove_collection_item(%L)::text', pg_temp.id('p1'))), 'true', 'removing its last copy');
select ok(not exists (select 1 from public.private_games where id = pg_temp.id('pg1')), 'removes the game');
create temp table c2_game as select pg_temp.game_of('p-c2') as id;
select is(pg_temp.add_copy('c2', 'p-c2b', (select id from c2_game)) ->> 'created', 'true', 'c2 has two copies of theirs');
select is(pg_temp.as_user('c1', format('select public.remove_private_game(%L)::text', (select id from c2_game))), 'error: private game unavailable', 'nobody else can remove it');
update public.profiles set account_status = 'suspended' where id = pg_temp.u('c2');
select is(pg_temp.as_user('c2', format('select public.remove_private_game(%L)::text', (select id from c2_game))), '2', 'its owner removes it with every copy, even while suspended');
select is((select count(*)::integer from public.collection_items where private_game_id = (select id from c2_game)) + (select count(*)::integer from public.private_games where id = (select id from c2_game)), 0,
          'nothing of it is left');

-- ---------------------------------------------------------------------------
-- 9. Existing copies and account deletion
-- ---------------------------------------------------------------------------
select is((select count(*)::integer from before_rows b join public.collection_items c on c.id = b.id where to_jsonb(c) - 'updated_at' = b.row), 2,
          'c1''s catalog copies (a release''s and an unidentified one) are exactly as they were');
select is(pg_temp.j(pg_temp.as_user('c1', format('select public.get_my_game_ownership(%L)::text', pg_temp.id('g')))) ->> 'copies', '2', 'and their game''s ownership counts only them');
select is(pg_temp.add('c3', 'p-c3', 'Leaving Soon', pg_temp.snes()) ->> 'created', 'true', 'c3 has a private game');
delete from auth.users where id = pg_temp.u('c3');
select is((select count(*)::integer from public.private_games where owner_id = pg_temp.u('c3')) + (select count(*)::integer from public.collection_items where owner_id = pg_temp.u('c3')), 0,
          'deleting an account deletes its private games and their copies');

select * from finish();
rollback;
