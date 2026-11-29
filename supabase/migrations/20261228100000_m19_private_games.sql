-- M19 Phase 1 Private games: a collector's own record of a game the public catalog doesn't
-- have, with physical copies of it in their collection.
--
-- Design: docs/architecture/private-games-discovery-m19.md (approved 2026-11-28, Phase 1).
--
-- - A private game is the owner's: a title and a physical platform, nothing else. It is
--   never a catalog record. It creates no game, pairing, release or submission, and no
--   admin task. No catalog read, search, Explore, game page or profile reads it.
-- - Its copies are ordinary copies (collection_items) of a third kind: no release and no
--   claimed game, but the private game. They reuse the claim columns for what the owner
--   knows about the copy: region and edition, each optional. Their platform is the private
--   game's, kept equal by a composite foreign key that also keeps them the same owner's.
--   They are always private (visibility).
-- - Owner-only. The owner reads their private games through a live session (RLS, as their
--   copies). Every write goes through the functions below: no INSERT, UPDATE or DELETE
--   grant, and clients can't set or change a copy's private game.
-- - A private game exists only while it has copies: removing its last copy removes it. Its
--   title and platform are editable; a platform change moves every copy with it.
-- - One private game per owner, platform and title (compared case-insensitively). Adding
--   the same again returns the existing one, so the owner can add another copy of it.
-- - Adding is idempotent by the copy's client-chosen UUIDv7, as every copy add is (M6).
--   Creating the game and its first copy is one transaction.
-- - A private copy can't be moved to a release or a catalog game in this phase: matching to
--   a public identity, with the owner's confirmation, is Phase 3.
-- - Not audited: a personal record, not a catalog decision (as copies and the wishlist).
--
-- Rollback: supabase/rollbacks/20261228100000_m19_private_games.rollback.sql (refuses while
-- any private game exists, unless told to discard them).

-- ---------------------------------------------------------------------------
-- 1. The table
-- ---------------------------------------------------------------------------

create table public.private_games (
  id uuid primary key default private.uuid_v7(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  -- Stored tidied (private.tidy_edition_name): NFC, single ASCII spaces, trimmed.
  title text not null,
  platform_id uuid not null references public.platforms (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint private_games_title check (
    pg_catalog.char_length(title) between 1 and 200
    and title = pg_catalog.btrim(title)
    and pg_catalog.strpos(title, '  ') = 0
    and title !~ '[[:cntrl:]]'
    and title is nfc normalized),
  -- The copies' composite foreign key: same game, same owner, same platform.
  constraint private_games_copy_key unique (id, owner_id, platform_id)
);

-- One per owner, platform and title, whatever the letter case.
create unique index private_games_title_key on public.private_games (owner_id, platform_id, pg_catalog.lower(title));
create index private_games_platform_idx on public.private_games (platform_id);

create trigger set_updated_at before update on public.private_games
  for each row execute function private.set_updated_at();

alter table public.private_games enable row level security;

create policy private_games_read_own on public.private_games
  for select to authenticated
  using (owner_id = (select auth.uid()) and (select private.session_is_live()));

-- The SELECT grant serves the owner's own reads (statistics, the export, the copy page).
revoke all on public.private_games from public, anon, authenticated, service_role;
grant select on public.private_games to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Copies of a private game
-- ---------------------------------------------------------------------------

alter table public.collection_items add column private_game_id uuid;

alter table public.collection_items
  -- The owner's own private game, on the copy's platform. A platform change of the game
  -- moves its copies. Clients never delete a private game: remove_private_game and the
  -- account's deletion remove it with its copies.
  add constraint collection_items_private_game_fkey foreign key (private_game_id, owner_id, claimed_platform_id)
    references public.private_games (id, owner_id, platform_id) on update cascade on delete cascade,
  add constraint collection_items_private_game_private check (private_game_id is null or visibility = 'private'),
  drop constraint collection_items_identity,
  add constraint collection_items_identity check (
    (release_id is not null and claimed_game_id is null and claimed_platform_id is null and claimed_region_code is null
     and claimed_edition_kind is null and claimed_edition_name is null and private_game_id is null)
    or (release_id is null and claimed_game_id is not null and claimed_platform_id is not null and private_game_id is null)
    or (release_id is null and claimed_game_id is null and private_game_id is not null and claimed_platform_id is not null));

create index collection_items_private_game_idx on public.collection_items (private_game_id) where private_game_id is not null;

-- Clients read the column (their own rows, RLS); they never write it.
grant select (private_game_id) on public.collection_items to authenticated;

-- The owner's own edits of a private copy (update_collection_item runs as the caller):
-- the update policy accepts a copy of their private game as it accepts a claim.
drop policy collection_items_update_own on public.collection_items;
create policy collection_items_update_own on public.collection_items
  for update to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_user()))
  with check (
    owner_id = (select auth.uid())
    and ((release_id is not null and private.can_use_release(release_id))
         or (release_id is null and claimed_game_id is not null and private.can_claim(claimed_game_id, claimed_platform_id))
         or (release_id is null and claimed_game_id is null and private_game_id is not null)));

-- ---------------------------------------------------------------------------
-- 3. Identity, triggers and history
-- ---------------------------------------------------------------------------

-- A copy's identity as a record: its release, its claim, or its private game.
create or replace function private.copy_identity(p_item public.collection_items)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_item.release_id is not null then pg_catalog.jsonb_build_object('release_id', p_item.release_id)
    when p_item.private_game_id is not null then pg_catalog.jsonb_build_object('private_game_id', p_item.private_game_id,
      'platform_id', p_item.claimed_platform_id, 'region_code', p_item.claimed_region_code,
      'edition_kind', p_item.claimed_edition_kind, 'edition_name', p_item.claimed_edition_name)
    else pg_catalog.jsonb_build_object('game_id', p_item.claimed_game_id, 'platform_id', p_item.claimed_platform_id,
      'region_code', p_item.claimed_region_code, 'edition_kind', p_item.claimed_edition_kind, 'edition_name', p_item.claimed_edition_name)
  end
$$;

-- A new copy: a private game's copy involves nothing in the catalog (its foreign key checks
-- the game is the owner's).
create or replace function private.check_new_copy_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.profiles p where p.id = new.owner_id for key share;
  if new.release_id is not null then
    -- 4B-1c (A): from a client session, only a release that can take an exact copy now.
    if private.client_session() then
      perform private.lock_assignable_release(new.release_id);
    else
      perform private.lock_usable_release(new.release_id, new.owner_id);
    end if;
  elsif new.private_game_id is null then
    perform private.lock_claimable_game(new.claimed_game_id, new.claimed_platform_id);
  end if;
  return new;
end;
$$;

-- A copy whose identity changes. M19: a private game's copy keeps its private game until
-- Phase 3's matching, so no release, move, claim or link may take it (each would otherwise
-- end in the identity check's error); its region, edition and platform may change.
create or replace function private.check_moved_copy_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.private_game_id is not null and new.private_game_id is not distinct from old.private_game_id
     and (new.release_id is not null or new.claimed_game_id is not null) then
    raise exception 'private game copy' using errcode = 'P0001';
  end if;
  if new.release_id is not null then
    -- 4B-1c (A): an owner's link or move, or a catalog merge, from a client session.
    if private.client_session() then
      perform private.lock_assignable_release(new.release_id);
    else
      perform private.lock_usable_release(new.release_id, new.owner_id);
    end if;
  elsif new.private_game_id is null then
    perform private.lock_claimable_game(new.claimed_game_id, new.claimed_platform_id);
  end if;
  return new;
end;
$$;

-- The history row. A private game's platform change (update_private_game) marks its game for
-- the transaction, so the copies it moves are the owner's change too.
create or replace function private.record_copy_identity_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.collection_item_identity_events (item_id, owner_id, source, previous, current)
  values (new.id, new.owner_id,
    case
      when pg_catalog.current_setting('mgd.copy_identity_change', true) = new.id::text then 'owner'
      when new.private_game_id is not null and pg_catalog.current_setting('mgd.private_game_change', true) = new.private_game_id::text then 'owner'
      when coalesce(pg_catalog.current_setting('role', true), 'none') in ('authenticated', 'anon') then 'catalog'
      else 'maintenance'
    end,
    private.copy_identity(old), private.copy_identity(new));
  return null;
end;
$$;

-- The identity triggers also watch the private game.
drop trigger check_copy_release_move on public.collection_items;
create trigger check_copy_release_move
  before update of release_id, claimed_game_id, claimed_platform_id, claimed_region_code, claimed_edition_kind, claimed_edition_name, private_game_id
  on public.collection_items
  for each row when (
    (new.release_id, new.claimed_game_id, new.claimed_platform_id, new.claimed_region_code, new.claimed_edition_kind, new.claimed_edition_name, new.private_game_id)
    is distinct from
    (old.release_id, old.claimed_game_id, old.claimed_platform_id, old.claimed_region_code, old.claimed_edition_kind, old.claimed_edition_name, old.private_game_id))
  execute function private.check_moved_copy_release();

drop trigger record_copy_identity_change on public.collection_items;
create trigger record_copy_identity_change
  after update of release_id, claimed_game_id, claimed_platform_id, claimed_region_code, claimed_edition_kind, claimed_edition_name, private_game_id
  on public.collection_items
  for each row when (
    (new.release_id, new.claimed_game_id, new.claimed_platform_id, new.claimed_region_code, new.claimed_edition_kind, new.claimed_edition_name, new.private_game_id)
    is distinct from
    (old.release_id, old.claimed_game_id, old.claimed_platform_id, old.claimed_region_code, old.claimed_edition_kind, old.claimed_edition_name, old.private_game_id))
  execute function private.record_copy_identity_change();

-- Removing a private game's last copy removes the game. The game's row is locked first, so
-- two removals of its last two copies, or a removal and an added copy, are serialized: the
-- second sees the first's result.
create function private.remove_empty_private_game()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.private_games g where g.id = old.private_game_id for update;
  if found and not exists (select 1 from public.collection_items c where c.private_game_id = old.private_game_id) then
    delete from public.private_games g where g.id = old.private_game_id;
  end if;
  return null;
end;
$$;

create trigger remove_empty_private_game
  after delete on public.collection_items
  for each row when (old.private_game_id is not null)
  execute function private.remove_empty_private_game();

revoke all on function private.remove_empty_private_game() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Helpers
-- ---------------------------------------------------------------------------

-- What the owner knows about one copy: {"region_code"?, "edition_kind"?, "edition_name"?},
-- each optional (null or absent: not sure). Validated as set_my_copy_claim validates a claim.
create function private.parse_private_copy_claim(p_claim jsonb, out region_code text, out edition_kind public.edition_kind, out edition_name text)
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_claim is null then
    p_claim := '{}';
  end if;
  if pg_catalog.jsonb_typeof(p_claim) <> 'object'
     or exists (select 1 from pg_catalog.jsonb_object_keys(p_claim) k where k <> all (array['region_code', 'edition_kind', 'edition_name']))
     or coalesce(pg_catalog.jsonb_typeof(p_claim -> 'region_code'), 'null') not in ('string', 'null')
     or coalesce(pg_catalog.jsonb_typeof(p_claim -> 'edition_kind'), 'null') not in ('string', 'null')
     or coalesce(pg_catalog.jsonb_typeof(p_claim -> 'edition_name'), 'null') not in ('string', 'null') then
    raise exception 'invalid identity' using errcode = '22023';
  end if;
  region_code := nullif(pg_catalog.btrim(p_claim ->> 'region_code'), '');
  if region_code is not null and (region_code = 'unknown' or not exists (select 1 from public.region_codes r where r.code = region_code)) then
    raise exception 'invalid region' using errcode = '22023';
  end if;
  begin
    edition_kind := nullif(pg_catalog.btrim(p_claim ->> 'edition_kind'), '')::public.edition_kind;
  exception when others then
    raise exception 'invalid edition' using errcode = '22023';
  end;
  edition_name := private.tidy_edition_name(p_claim ->> 'edition_name');
  if pg_catalog.char_length(edition_name) > 80 or edition_name ~ '[[:cntrl:]]' then
    raise exception 'invalid edition' using errcode = '22023';
  end if;
end;
$$;

-- A private game's title as stored: tidied, 1 to 200 characters, no control characters.
create function private.private_game_title(p text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := private.tidy_edition_name(p);
begin
  if v is null or pg_catalog.char_length(v) > 200 or v ~ '[[:cntrl:]]' then
    raise exception 'invalid title' using errcode = '22023';
  end if;
  return v;
end;
$$;

revoke all on function private.parse_private_copy_claim(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.private_game_title(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. The owner's functions
-- ---------------------------------------------------------------------------
-- Each checks the caller itself: signed in with a live session; adding and editing need an
-- active account, removing doesn't (as for copies). Optional copy details, p_details, are
-- update_collection_item's, applied in the same transaction.

-- Adds a private game and its first copy, in one transaction. p_claim: what the owner knows
-- about the copy (region and edition, optional).
--
-- Returns {item_id, private_game_id, created, existing}:
-- - created true: the game and the copy were added;
-- - created false, existing false: a repeat of a request that already succeeded;
-- - existing true (item_id null): the owner already has this game on this platform; nothing
--   was added, so they can add another copy of it (add_private_game_copy) or open it.
-- Errors: 42501 'not permitted'; 22023 'invalid item id', 'invalid title', 'invalid identity',
-- 'invalid region', 'invalid edition', 'invalid details'; P0001 'account not active',
-- 'platform unavailable', 'request conflict', 'collection limit reached'.
create function public.add_private_game(p_item_id uuid, p_title text, p_platform uuid, p_claim jsonb default '{}', p_details jsonb default '{}')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_title text;
  v_claim record;
  v_game uuid;
  v_item public.collection_items;
  v_existing uuid;
  v_rows integer;
begin
  if v_me is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_item_id is null then
    raise exception 'invalid item id' using errcode = '22023';
  end if;
  v_title := private.private_game_title(p_title);
  v_claim := private.parse_private_copy_claim(p_claim);
  if p_platform is null or not exists (select 1 from public.platforms pl where pl.id = p_platform) then
    raise exception 'platform unavailable' using errcode = 'P0001';
  end if;

  -- A repeat of a request that already succeeded: the same copy of the same game.
  select * into v_item from public.collection_items c where c.id = p_item_id;
  if found then
    if v_item.owner_id = v_me and v_item.private_game_id is not null
       and exists (select 1 from public.private_games g where g.id = v_item.private_game_id
                   and g.platform_id = p_platform and pg_catalog.lower(g.title) = pg_catalog.lower(v_title))
       and (v_item.claimed_region_code, v_item.claimed_edition_kind, v_item.claimed_edition_name)
           is not distinct from (v_claim.region_code, v_claim.edition_kind, v_claim.edition_name) then
      return pg_catalog.jsonb_build_object('item_id', p_item_id, 'private_game_id', v_item.private_game_id, 'created', false, 'existing', false);
    end if;
    raise exception 'request conflict' using errcode = 'P0001';
  end if;

  if not (select private.is_active_user()) then
    raise exception 'account not active' using errcode = 'P0001';
  end if;
  perform 1 from public.profiles p where p.id = v_me for key share;

  insert into public.private_games (owner_id, title, platform_id) values (v_me, v_title, p_platform)
  on conflict do nothing
  returning id into v_game;
  if v_game is null then
    -- The same request committed meanwhile, or the owner already has this game.
    select * into v_item from public.collection_items c where c.id = p_item_id;
    if found then
      if v_item.owner_id = v_me and v_item.private_game_id is not null then
        return pg_catalog.jsonb_build_object('item_id', p_item_id, 'private_game_id', v_item.private_game_id, 'created', false, 'existing', false);
      end if;
      raise exception 'request conflict' using errcode = 'P0001';
    end if;
    select g.id into v_existing from public.private_games g
    where g.owner_id = v_me and g.platform_id = p_platform and pg_catalog.lower(g.title) = pg_catalog.lower(v_title);
    if found then
      return pg_catalog.jsonb_build_object('item_id', null, 'private_game_id', v_existing, 'created', false, 'existing', true);
    end if;
    raise exception 'request conflict' using errcode = 'P0001';
  end if;

  insert into public.collection_items (id, owner_id, private_game_id, claimed_platform_id, claimed_region_code, claimed_edition_kind, claimed_edition_name)
  values (p_item_id, v_me, v_game, p_platform, v_claim.region_code, v_claim.edition_kind, v_claim.edition_name)
  on conflict (id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    -- The id is already another copy's (an id reused, not a repeat: that was found above).
    raise exception 'request conflict' using errcode = 'P0001';
  end if;

  if p_details is not null and p_details <> '{}'::jsonb then
    perform public.update_collection_item(p_item_id, p_details);
  end if;
  return pg_catalog.jsonb_build_object('item_id', p_item_id, 'private_game_id', v_game, 'created', true, 'existing', false);
end;
$$;

-- Adds another copy of one of the owner's private games. Returns {item_id, created}; a repeat
-- of a request that already succeeded returns created false.
-- Errors: as add_private_game, and P0001 'private game unavailable' (not one of theirs).
create function public.add_private_game_copy(p_item_id uuid, p_private_game uuid, p_claim jsonb default '{}', p_details jsonb default '{}')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_claim record;
  v_game public.private_games;
  v_item public.collection_items;
  v_rows integer;
begin
  if v_me is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_item_id is null then
    raise exception 'invalid item id' using errcode = '22023';
  end if;
  v_claim := private.parse_private_copy_claim(p_claim);

  select * into v_item from public.collection_items c where c.id = p_item_id;
  if found then
    if v_item.owner_id = v_me and v_item.private_game_id = p_private_game
       and (v_item.claimed_region_code, v_item.claimed_edition_kind, v_item.claimed_edition_name)
           is not distinct from (v_claim.region_code, v_claim.edition_kind, v_claim.edition_name) then
      return pg_catalog.jsonb_build_object('item_id', p_item_id, 'created', false);
    end if;
    raise exception 'request conflict' using errcode = 'P0001';
  end if;

  if not (select private.is_active_user()) then
    raise exception 'account not active' using errcode = 'P0001';
  end if;
  perform 1 from public.profiles p where p.id = v_me for key share;
  -- KEY SHARE: conflicts with the removal of its last copy (remove_empty_private_game).
  select * into v_game from public.private_games g where g.id = p_private_game and g.owner_id = v_me for key share;
  if not found then
    raise exception 'private game unavailable' using errcode = 'P0001';
  end if;

  insert into public.collection_items (id, owner_id, private_game_id, claimed_platform_id, claimed_region_code, claimed_edition_kind, claimed_edition_name)
  values (p_item_id, v_me, v_game.id, v_game.platform_id, v_claim.region_code, v_claim.edition_kind, v_claim.edition_name)
  on conflict (id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    select * into v_item from public.collection_items c where c.id = p_item_id;
    if found and v_item.owner_id = v_me and v_item.private_game_id = p_private_game
       and (v_item.claimed_region_code, v_item.claimed_edition_kind, v_item.claimed_edition_name)
           is not distinct from (v_claim.region_code, v_claim.edition_kind, v_claim.edition_name) then
      return pg_catalog.jsonb_build_object('item_id', p_item_id, 'created', false);
    end if;
    raise exception 'request conflict' using errcode = 'P0001';
  end if;

  if p_details is not null and p_details <> '{}'::jsonb then
    perform public.update_collection_item(p_item_id, p_details);
  end if;
  return pg_catalog.jsonb_build_object('item_id', p_item_id, 'created', true);
end;
$$;

-- Changes a private game's title or platform. A platform change moves every copy with it,
-- recorded in each copy's history, and needs the owner's explicit confirmation of how many
-- copies move: p_confirm_copies must equal the game's copies, counted under its row lock (an
-- added copy takes FOR KEY SHARE on the game, so the count can't change before the move).
-- A rename alone needs no confirmation. Returns {changed, private_game_id}.
-- Errors: 42501 'not permitted'; 22023 'invalid title'; P0001 'account not active',
-- 'private game unavailable', 'platform unavailable', 'confirm platform change' (no
-- confirmation, or one for another number of copies), 'private game exists' (the owner
-- already has a game with that title on that platform).
create function public.update_private_game(p_private_game uuid, p_title text, p_platform uuid, p_confirm_copies integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_title text;
  v_game public.private_games;
begin
  if v_me is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  v_title := private.private_game_title(p_title);
  if not (select private.is_active_user()) then
    raise exception 'account not active' using errcode = 'P0001';
  end if;
  select * into v_game from public.private_games g where g.id = p_private_game and g.owner_id = v_me for update;
  if not found then
    raise exception 'private game unavailable' using errcode = 'P0001';
  end if;
  if p_platform is null or not exists (select 1 from public.platforms pl where pl.id = p_platform) then
    raise exception 'platform unavailable' using errcode = 'P0001';
  end if;
  if (v_game.title, v_game.platform_id) = (v_title, p_platform) then
    return pg_catalog.jsonb_build_object('changed', false, 'private_game_id', v_game.id);
  end if;
  if p_platform <> v_game.platform_id
     and p_confirm_copies is distinct from (select pg_catalog.count(*)::integer from public.collection_items c where c.private_game_id = v_game.id) then
    raise exception 'confirm platform change' using errcode = 'P0001';
  end if;

  perform pg_catalog.set_config('mgd.private_game_change', v_game.id::text, true);
  begin
    update public.private_games g set title = v_title, platform_id = p_platform where g.id = v_game.id;
  exception when unique_violation then
    raise exception 'private game exists' using errcode = 'P0001';
  end;
  perform pg_catalog.set_config('mgd.private_game_change', '', true);
  return pg_catalog.jsonb_build_object('changed', true, 'private_game_id', v_game.id);
end;
$$;

-- Sets what the owner knows about one copy of a private game: its region and edition, each
-- optional. Recorded in the copy's history. Returns {changed, item_id}.
-- Errors: 42501 'not permitted'; 22023 'invalid identity', 'invalid region', 'invalid
-- edition'; P0001 'account not active', 'item unavailable' (not a private copy of theirs).
create function public.set_my_private_copy_claim(p_item uuid, p_claim jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_claim record;
  v_item public.collection_items;
begin
  if v_me is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  v_claim := private.parse_private_copy_claim(p_claim);
  if not (select private.is_active_user()) then
    raise exception 'account not active' using errcode = 'P0001';
  end if;
  select * into v_item from public.collection_items c where c.id = p_item and c.owner_id = v_me and c.private_game_id is not null for update;
  if not found then
    raise exception 'item unavailable' using errcode = 'P0001';
  end if;
  if (v_item.claimed_region_code, v_item.claimed_edition_kind, v_item.claimed_edition_name)
     is not distinct from (v_claim.region_code, v_claim.edition_kind, v_claim.edition_name) then
    return pg_catalog.jsonb_build_object('changed', false, 'item_id', v_item.id);
  end if;
  perform pg_catalog.set_config('mgd.copy_identity_change', v_item.id::text, true);
  update public.collection_items c set
    claimed_region_code = v_claim.region_code, claimed_edition_kind = v_claim.edition_kind, claimed_edition_name = v_claim.edition_name
  where c.id = v_item.id;
  perform pg_catalog.set_config('mgd.copy_identity_change', '', true);
  return pg_catalog.jsonb_build_object('changed', true, 'item_id', v_item.id);
end;
$$;

-- Removes one of the owner's private games and every copy of it, with everything recorded
-- for them. Returns the number of copies removed.
-- Errors: 42501 'not permitted'; P0001 'private game unavailable'.
create function public.remove_private_game(p_private_game uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_rows integer;
begin
  if v_me is null or not (select private.session_is_live()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  perform 1 from public.private_games g where g.id = p_private_game and g.owner_id = v_me for update;
  if not found then
    raise exception 'private game unavailable' using errcode = 'P0001';
  end if;
  select count(*) into v_rows from public.collection_items c where c.private_game_id = p_private_game and c.owner_id = v_me;
  -- Its copies go with it (the copies' foreign key), with everything recorded for them.
  delete from public.private_games g where g.id = p_private_game and g.owner_id = v_me;
  return v_rows;
end;
$$;

revoke all on function public.add_private_game(uuid, text, uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.add_private_game_copy(uuid, uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.update_private_game(uuid, text, uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.set_my_private_copy_claim(uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.remove_private_game(uuid) from public, anon, authenticated, service_role;
grant execute on function public.add_private_game(uuid, text, uuid, jsonb, jsonb) to authenticated;
grant execute on function public.add_private_game_copy(uuid, uuid, jsonb, jsonb) to authenticated;
grant execute on function public.update_private_game(uuid, text, uuid, integer) to authenticated;
grant execute on function public.set_my_private_copy_claim(uuid, jsonb) to authenticated;
grant execute on function public.remove_private_game(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. The owner's reads
-- ---------------------------------------------------------------------------
-- get_my_collection, get_my_collection_item and get_my_collection_summary, as before, with a
-- private game's copies: status 'private', identity 'private', no game and no release, the
-- private game {id, title, copies}, and its platform, region and edition in "claim" (as an
-- unidentified copy's, catalog_pairing false). Title search and sort include the private
-- game's title. The summary counts them apart ('private'); 'owned' stays confirmed
-- releases only. They run as the caller, so the private game is read under its owner-only
-- policy.

CREATE OR REPLACE FUNCTION public.get_my_collection(p_query text DEFAULT NULL::text, p_platform text DEFAULT NULL::text, p_completeness text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_sort text DEFAULT 'added'::text, p_limit integer DEFAULT 50, p_cursor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_sort text := coalesce(p_sort, 'added');
  v_query text;
  v_hash text;
  v_cursor jsonb;
  c_k1 text;
  c_k2 text;
  c_id uuid;
  v_keys text;
  v_order text;
  v_after text;
  v_ids uuid[];
  v_last_k1 text;
  v_last_k2 text;
  v_more boolean;
  v_items jsonb;
  v_next text;
begin
  if v_me is null then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if v_sort <> all (array['added', 'title', 'platform', 'acquired'])
     or p_completeness <> all (array['loose', 'incomplete', 'complete', 'sealed', 'not_recorded'])
     or p_status <> all (array['owned', 'pending', 'not_approved', 'invalid', 'unidentified', 'private']) then
    raise exception 'invalid filter' using errcode = '22023';
  end if;
  if pg_catalog.char_length(p_query) > 100 then
    raise exception 'query too long' using errcode = '22023';
  end if;
  v_query := nullif(pg_catalog.regexp_replace(normalize(pg_catalog.lower(pg_catalog.btrim(coalesce(p_query, ''))), NFKD), '[̀-ͯ]', '', 'g'), '');
  v_hash := pg_catalog.md5(pg_catalog.jsonb_build_array(v_query, p_platform, p_completeness, p_status, v_sort)::text);

  if p_cursor is not null then
    begin
      v_cursor := pg_catalog.convert_from(pg_catalog.decode(pg_catalog.translate(p_cursor, '-_', '+/') ||
        pg_catalog.repeat('=', (4 - pg_catalog.length(p_cursor) % 4) % 4), 'base64'), 'UTF8')::jsonb;
      if pg_catalog.jsonb_typeof(v_cursor) <> 'array' or pg_catalog.jsonb_array_length(v_cursor) <> 4 or v_cursor ->> 0 is distinct from v_hash then
        raise exception using errcode = '22023';
      end if;
      c_k1 := v_cursor ->> 1;
      c_k2 := v_cursor ->> 2;
      c_id := (v_cursor ->> 3)::uuid;
      if c_id is null or c_k1 is null or (v_sort = 'platform' and c_k2 is null) then
        raise exception using errcode = '22023';
      end if;
      -- The keys must have the sort's types.
      case v_sort
        when 'added' then perform c_k1::timestamptz;
        when 'acquired' then perform c_k1::date;
        else null;
      end case;
    exception when others then
      raise exception 'invalid cursor' using errcode = '22023';
    end;
  end if;

  -- The sort's keys ($k1, $k2), order and position after the cursor.
  case v_sort
    when 'added' then
      v_keys := 'c.created_at::text, null::text';
      v_order := 'c.created_at desc, c.id desc';
      v_after := '(c.created_at, c.id) < ($6::timestamptz, $8)';
    when 'title' then
      v_keys := 'pg_catalog.lower(coalesce(g.sort_title, g.title, pg.title, '''')), null::text';
      v_order := 'pg_catalog.lower(coalesce(g.sort_title, g.title, pg.title, '''')), c.id';
      v_after := '(pg_catalog.lower(coalesce(g.sort_title, g.title, pg.title, '''')), c.id) > ($6, $8)';
    when 'platform' then
      v_keys := 'pg_catalog.lower(coalesce(pl.name, '''')), pg_catalog.lower(coalesce(g.sort_title, g.title, pg.title, ''''))';
      v_order := 'pg_catalog.lower(coalesce(pl.name, '''')), pg_catalog.lower(coalesce(g.sort_title, g.title, pg.title, '''')), c.id';
      v_after := '(pg_catalog.lower(coalesce(pl.name, '''')), pg_catalog.lower(coalesce(g.sort_title, g.title, pg.title, '''')), c.id) > ($6, $7, $8)';
    else
      v_keys := 'coalesce(pv.acquired_on, date ''0001-01-01'')::text, null::text';
      v_order := 'coalesce(pv.acquired_on, date ''0001-01-01'') desc, c.id desc';
      v_after := '(coalesce(pv.acquired_on, date ''0001-01-01''), c.id) < ($6::date, $8)';
  end case;

  -- $1 owner, $2 platform, $3 completeness, $4 status, $5 folded query, $6 to $8 the
  -- cursor, $9 the page size. Unused joins are removed by the planner.
  execute pg_catalog.format($q$
    select array_agg(x.id order by x.n) filter (where x.n <= $9),
           max(x.k1) filter (where x.n = $9), max(x.k2) filter (where x.n = $9),
           coalesce(bool_or(x.n > $9), false)
    from (
      select p.id, p.k1, p.k2, p.n
      from (
        select c.id, %1$s, row_number() over (order by %2$s)
        from public.collection_items c
        left join public.releases r on r.id = c.release_id
        left join public.games g on g.id = coalesce(r.game_id, c.claimed_game_id)
        left join public.private_games pg on pg.id = c.private_game_id
        left join public.platforms pl on pl.id = coalesce(r.platform_id, c.claimed_platform_id)
        left join public.collection_item_private pv on pv.item_id = c.id
        where c.owner_id = $1
          and ($2 is null or pl.slug = $2)
          and ($3 is null or ($3 = 'not_recorded' and c.completeness is null) or c.completeness::text = $3)
          and ($4 is null or $4 = case
                when c.record_status = 'invalid_preserved' then 'invalid'
                when c.private_game_id is not null then 'private'
                when c.release_id is null then 'unidentified'
                when r.status = 'published' then 'owned'
                when r.status = 'rejected' then 'not_approved'
                when r.status is null then 'invalid'
                else 'pending'
              end)
          and ($5 is null
               or pg_catalog.strpos(pg_catalog.regexp_replace(normalize(pg_catalog.lower(coalesce(g.title, '')), NFKD), '[̀-ͯ]', '', 'g'), $5) > 0
               or pg_catalog.strpos(pg_catalog.regexp_replace(normalize(pg_catalog.lower(coalesce(r.local_title, '')), NFKD), '[̀-ͯ]', '', 'g'), $5) > 0
               or pg_catalog.strpos(pg_catalog.regexp_replace(normalize(pg_catalog.lower(coalesce(pg.title, '')), NFKD), '[̀-ͯ]', '', 'g'), $5) > 0)
          and ($8 is null or %3$s)
        order by %2$s
        limit $9 + 1
      ) p(id, k1, k2, n)
    ) x
  $q$, v_keys, v_order, v_after)
  into v_ids, v_last_k1, v_last_k2, v_more
  using v_me, p_platform, p_completeness, p_status, v_query, c_k1, c_k2, c_id, v_limit;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', c.id,
      'status', case
        when c.record_status = 'invalid_preserved' then 'invalid'
        when c.private_game_id is not null then 'private'
        when c.release_id is null then 'unidentified'
        when r.status = 'published' then 'owned'
        when r.status = 'rejected' then 'not_approved'
        when r.status is null then 'invalid'
        else 'pending'
      end,
      'added_at', c.created_at,
      'updated_at', c.updated_at,
      'completeness', c.completeness,
      'conditions', pg_catalog.jsonb_build_object('overall', c.overall_condition, 'box', c.box_condition, 'media', c.media_condition, 'manual', c.manual_condition),
      'copies_of_release', case when c.release_id is null then 0 else (select count(*) from public.collection_items x where x.owner_id = v_me and x.release_id = c.release_id) end,
      'game', case when g.id is null then null else pg_catalog.jsonb_build_object('id', g.id, 'slug', g.slug, 'title', g.title) end,
      'release', case when r.id is null then null else pg_catalog.jsonb_build_object(
        'id', r.id,
        'platform', pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name),
        'region', pg_catalog.jsonb_build_object('code', r.region_code, 'label', rc.label),
        'edition_name', r.edition_name, 'variant_name', r.variant_name, 'local_title', r.local_title,
        'format', pg_catalog.jsonb_build_object('code', r.media_format_code, 'name', mf.name),
        'media_count', r.media_count) end,
      'acquired_on', pv.acquired_on,
      'price', case when pv.purchase_price is null then null else pg_catalog.jsonb_build_object('amount', pv.purchase_price::text, 'currency', pv.currency) end,
      'storage_location', pv.storage_location,
      'identity', case when c.release_id is not null then 'release' when c.private_game_id is not null then 'private' else 'claim' end,
      'claim', case when c.release_id is null then pg_catalog.jsonb_build_object(
        'platform', pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name),
        'region', case when c.claimed_region_code is null then null else pg_catalog.jsonb_build_object('code', c.claimed_region_code, 'label', rc.label) end,
        'edition_kind', c.claimed_edition_kind, 'edition_name', c.claimed_edition_name,
        -- Whether the catalog lists this platform for the game: a claim on one it
        -- doesn't is the owner's own, not a verified pairing.
        'catalog_pairing', exists (select 1 from public.game_platforms gp
          where gp.game_id = c.claimed_game_id and gp.platform_id = c.claimed_platform_id and gp.status = 'published')) end,
      'private_game', case when pg.id is null then null else pg_catalog.jsonb_build_object('id', pg.id, 'title', pg.title,
        'copies', (select count(*) from public.collection_items x where x.owner_id = v_me and x.private_game_id = pg.id)) end,
      'has_notes', pv.notes is not null
    ) order by pg_catalog.array_position(v_ids, c.id)), '[]'::jsonb)
  into v_items
  from public.collection_items c
  left join public.releases r on r.id = c.release_id
  left join public.games g on g.id = coalesce(r.game_id, c.claimed_game_id)
  left join public.private_games pg on pg.id = c.private_game_id
  left join public.platforms pl on pl.id = coalesce(r.platform_id, c.claimed_platform_id)
  left join public.region_codes rc on rc.code = coalesce(r.region_code, c.claimed_region_code)
  left join public.media_formats mf on mf.code = r.media_format_code
  left join public.collection_item_private pv on pv.item_id = c.id
  where c.owner_id = v_me and c.id = any (coalesce(v_ids, '{}'));

  if v_more then
    v_next := pg_catalog.rtrim(pg_catalog.translate(pg_catalog.encode(pg_catalog.convert_to(
      pg_catalog.jsonb_build_array(v_hash, v_last_k1, v_last_k2, v_ids[v_limit])::text, 'UTF8'), 'base64'), E'+/\n', '-_'), '=');
  end if;
  return pg_catalog.jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_collection_item(p_item uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select pg_catalog.jsonb_build_object(
    'id', c.id,
    'status', case
      when c.record_status = 'invalid_preserved' then 'invalid'
      when c.private_game_id is not null then 'private'
      when c.release_id is null then 'unidentified'
      when r.status = 'published' then 'owned'
      when r.status = 'rejected' then 'not_approved'
      when r.status is null then 'invalid'
      else 'pending'
    end,
    'added_at', c.created_at,
    'updated_at', c.updated_at,
    'completeness', c.completeness,
    'conditions', pg_catalog.jsonb_build_object('overall', c.overall_condition, 'box', c.box_condition, 'media', c.media_condition, 'manual', c.manual_condition),
    'copies_of_release', case when c.release_id is null then 0 else (select count(*) from public.collection_items x where x.owner_id = c.owner_id and x.release_id = c.release_id) end,
    'game', case when g.id is null then null else pg_catalog.jsonb_build_object('id', g.id, 'slug', g.slug, 'title', g.title) end,
    'release', case when r.id is null then null else pg_catalog.jsonb_build_object(
      'id', r.id,
      'platform', pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name),
      'region', pg_catalog.jsonb_build_object('code', r.region_code, 'label', rc.label),
      'edition_name', r.edition_name, 'variant_name', r.variant_name, 'local_title', r.local_title,
      'format', pg_catalog.jsonb_build_object('code', r.media_format_code, 'name', mf.name),
      'media_count', r.media_count, 'packaging', r.packaging, 'packaging_code', r.packaging_code,
      'identifiers', pg_catalog.jsonb_build_object('product_code', r.product_code, 'barcode', r.barcode)) end,
    'acquired_on', pv.acquired_on,
    'price', case when pv.purchase_price is null then null else pg_catalog.jsonb_build_object('amount', pv.purchase_price::text, 'currency', pv.currency) end,
    'storage_location', pv.storage_location,
    'notes', pv.notes,
    'identity', case when c.release_id is not null then 'release' when c.private_game_id is not null then 'private' else 'claim' end,
    'claim', case when c.release_id is null then pg_catalog.jsonb_build_object(
      'platform', pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name),
      'region', case when c.claimed_region_code is null then null else pg_catalog.jsonb_build_object('code', c.claimed_region_code, 'label', rc.label) end,
      'edition_kind', c.claimed_edition_kind, 'edition_name', c.claimed_edition_name,
      -- Whether the catalog lists this platform for the game: a claim on one it
      -- doesn't is the owner's own, not a verified pairing.
      'catalog_pairing', exists (select 1 from public.game_platforms gp
        where gp.game_id = c.claimed_game_id and gp.platform_id = c.claimed_platform_id and gp.status = 'published')) end,
    'private_game', case when pg.id is null then null else pg_catalog.jsonb_build_object('id', pg.id, 'title', pg.title,
      'copies', (select count(*) from public.collection_items x where x.owner_id = c.owner_id and x.private_game_id = pg.id)) end,
    'components', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'kind', x.kind, 'label', x.label, 'quantity', x.quantity, 'listed', x.listed, 'recorded', x.recorded, 'condition', x.condition
      ) order by x.listed desc, x.kind, x.label)
      from (
        select coalesce(l.kind, m.kind) as kind, coalesce(l.label, m.label) as label, l.quantity,
               l.kind is not null as listed, m.kind is not null as recorded, m.condition
        from (select k.kind, k.label, k.quantity from public.release_components k where k.release_id = c.release_id) l
        full join (select k.kind, k.label, k.condition from public.collection_item_components k where k.item_id = c.id) m
          on m.kind = l.kind and m.label = l.label
      ) x
    ), '[]'::jsonb)
  )
  from public.collection_items c
  left join public.releases r on r.id = c.release_id
  left join public.games g on g.id = coalesce(r.game_id, c.claimed_game_id)
  left join public.private_games pg on pg.id = c.private_game_id
  left join public.platforms pl on pl.id = coalesce(r.platform_id, c.claimed_platform_id)
  left join public.region_codes rc on rc.code = coalesce(r.region_code, c.claimed_region_code)
  left join public.media_formats mf on mf.code = r.media_format_code
  left join public.collection_item_private pv on pv.item_id = c.id
  where c.id = p_item and c.owner_id = (select auth.uid())
$function$;

CREATE OR REPLACE FUNCTION public.get_my_collection_summary()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with mine as (
    select
      case
        when c.record_status = 'invalid_preserved' then 'invalid'
        when c.private_game_id is not null then 'private'
        when c.release_id is null then 'unidentified'
        when r.status = 'published' then 'owned'
        when r.status = 'rejected' then 'not_approved'
        when r.status is null then 'invalid'
        else 'pending'
      end as status,
      coalesce(r.platform_id, c.claimed_platform_id) as platform_id
    from public.collection_items c
    left join public.releases r on r.id = c.release_id
    where c.owner_id = (select auth.uid())
  )
  select pg_catalog.jsonb_build_object(
    'total', (select count(*) from mine),
    'owned', (select count(*) from mine where status = 'owned'),
    'pending', (select count(*) from mine where status = 'pending'),
    'not_approved', (select count(*) from mine where status = 'not_approved'),
    'invalid', (select count(*) from mine where status = 'invalid'),
    -- M12a: unidentified copies on their own. 'owned' stays confirmed releases only.
    'unidentified', (select count(*) from mine where status = 'unidentified'),
    -- M19: copies of the owner's private games, on their own too.
    'private', (select count(*) from mine where status = 'private'),
    'limit', 100000,
    'platforms', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name, 'count', x.n)
             order by pl.name)
      from (select m.platform_id, count(*) as n from mine m where m.platform_id is not null group by m.platform_id) x
      join public.platforms pl on pl.id = x.platform_id
    ), '[]'::jsonb)
  )
$function$;
