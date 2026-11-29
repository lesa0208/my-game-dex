-- M18b Phase 4B-1: linking an existing unidentified copy to its exact, published release.
--
-- Design: docs/architecture/copy-release-linking-m18b.md (approved by the product owner,
-- 2026-11-27, with decision 1: an explicitly recorded region or edition that differs from the
-- release blocks the link; missing ones don't).
--
-- Identifying a copy's exact release is narrower than Move (set_my_copy_identity /
-- relink_my_copy), which also changes a copy's game, accepts a release the owner submitted
-- that isn't published yet, and replaces the owner's recorded region and edition without
-- comparing them. Those functions are unchanged here. This adds:
--
-- 1. private.release_link_problem(release): whether a release may receive a linked copy:
--    published (verified, not merged or excluded), its game and its game-platform pairing
--    published. The one place that rule lives, read by both functions below.
-- 2. private.copy_link_conflicts(copy, release): the owner's explicitly recorded region and
--    edition that the release contradicts. Missing values are never a conflict.
-- 3. public.get_my_linkable_copies(release): for the signed-in owner, the release as a
--    linkable record and their own active, unidentified copies of its game on its platform,
--    each compared with it by the database. Nothing private beyond what the owner needs to
--    tell their copies apart (no price, no note text).
-- 4. public.link_my_copy_to_release(copy, release, expected release revision, expected copy
--    identity): the link itself. Every condition is checked again after the rows are locked,
--    against the revision and identity the owner reviewed. It changes only the copy's
--    identity columns, through the same audited path as the owner's other identity changes
--    (history source 'owner'), never creates a copy, and returns the same answer when a
--    request that already succeeded is repeated.
--
-- Lock order, as every catalog path takes them: the caller's profile, the game, the release,
-- the pairing, then the copy. Games before releases before copies is the order exclusions,
-- merges, withdrawals and publication take them; each of those takes the game FOR UPDATE
-- first, so the FOR SHARE here serializes the link with them.
--
-- Rollback: supabase/rollbacks/20261224100000_m18b_copy_release_linking.rollback.sql.

-- ---------------------------------------------------------------------------
-- 1. Which releases may receive a linked copy
-- ---------------------------------------------------------------------------
-- Null when the release may receive a linked copy; otherwise why not, for the functions
-- below (which report every reason as 'release unavailable', so a release the caller can't
-- see reads the same as one that doesn't exist).
--
-- Published is the catalog's public, two-person-reviewed state: verified by a catalog editor
-- other than its creator against its current revision, with a recent TOTP check, complete
-- (edition, media count, region or a confirmed unknown region), then published (M10c). A
-- release's publication doesn't yet require release-level source evidence; if the product
-- owner adds such a gate, it belongs here, and both functions follow it.
create function private.release_link_problem(p_release public.releases)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_release.id is null then 'missing'
    when p_release.status <> 'published' or p_release.merged_into_id is not null then 'not published'
    -- Published implies verified (releases_published_verified); said again so this rule
    -- never rests on that constraint alone. Not verified_by: it's cleared when the verifying
    -- editor's account is deleted, and the release stays verified.
    when p_release.verified_at is null then 'not verified'
    when not exists (select 1 from public.games g where g.id = p_release.game_id and g.status = 'published' and g.merged_into_id is null) then 'game not published'
    when not exists (select 1 from public.game_platforms gp where gp.game_id = p_release.game_id and gp.platform_id = p_release.platform_id and gp.status = 'published') then 'pairing not published'
  end
$$;

-- ---------------------------------------------------------------------------
-- 2. What the owner recorded that the release contradicts
-- ---------------------------------------------------------------------------
-- 'region' when the copy names a region and the release's differs (a release whose region is
-- confirmed unknown contradicts any region the owner named: linking would lose it). 'edition'
-- when the copy names an edition kind or an edition name and the release's differs; names are
-- compared as private.tidy_edition_name stores them, ignoring case only. A value the owner
-- didn't record is never a conflict.
create function private.copy_link_conflicts(p_item public.collection_items, p_release public.releases)
returns text[]
language sql
immutable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when p_item.claimed_region_code is not null and p_item.claimed_region_code is distinct from p_release.region_code then 'region' end,
    case when (p_item.claimed_edition_kind is not null and p_item.claimed_edition_kind is distinct from p_release.edition_kind)
           or (p_item.claimed_edition_name is not null
               and pg_catalog.lower(p_item.claimed_edition_name) is distinct from pg_catalog.lower(private.tidy_edition_name(p_release.edition_name)))
         then 'edition' end
  ], null)
$$;

-- How one recorded value compares with the release: 'same', 'not_recorded' or 'conflict'.
create function private.copy_link_comparison(p_item public.collection_items, p_release public.releases)
returns jsonb
language sql
immutable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'region', case when p_item.claimed_region_code is null then 'not_recorded'
                   when 'region' = any (private.copy_link_conflicts(p_item, p_release)) then 'conflict' else 'same' end,
    'edition', case when p_item.claimed_edition_kind is null and p_item.claimed_edition_name is null then 'not_recorded'
                    when 'edition' = any (private.copy_link_conflicts(p_item, p_release)) then 'conflict' else 'same' end)
$$;

revoke all on function private.release_link_problem(public.releases) from public, anon, authenticated, service_role;
revoke all on function private.copy_link_conflicts(public.collection_items, public.releases) from public, anon, authenticated, service_role;
revoke all on function private.copy_link_comparison(public.collection_items, public.releases) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. The owner's copies that could be this release
-- ---------------------------------------------------------------------------
-- Returns {account_active, release: {id, revision, game_id, platform_id, region_code,
-- edition_kind, edition_name, variant_name, product_code}, linked_copies, copies: [{id,
-- added_at, expected_copy, claim: {region_code, edition_kind, edition_name}, details:
-- {completeness, overall_condition, acquired_on, has_notes}, comparison: {region, edition},
-- conflicts, linkable}]}, copies oldest first. expected_copy is what
-- link_my_copy_to_release takes back, so a copy changed meanwhile is noticed.
--
-- Errors: 42501 'not permitted' (no live session), P0001 'release unavailable'.
create function public.get_my_linkable_copies(p_release uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_release public.releases;
begin
  if v_me is null or not private.session_is_live() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  select * into v_release from public.releases r where r.id = p_release;
  if not found or private.release_link_problem(v_release) is not null then
    raise exception 'release unavailable' using errcode = 'P0001';
  end if;
  return pg_catalog.jsonb_build_object(
    'account_active', private.is_active_user(),
    'release', pg_catalog.jsonb_build_object('id', v_release.id, 'revision', v_release.revision, 'game_id', v_release.game_id,
      'platform_id', v_release.platform_id, 'region_code', v_release.region_code, 'edition_kind', v_release.edition_kind,
      'edition_name', v_release.edition_name, 'variant_name', v_release.variant_name, 'product_code', v_release.product_code),
    'linked_copies', (select pg_catalog.count(*) from public.collection_items c
                      where c.owner_id = v_me and c.release_id = v_release.id and c.record_status = 'active'),
    'copies', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', c.id,
          'added_at', c.created_at,
          'expected_copy', private.copy_identity(c),
          'claim', pg_catalog.jsonb_build_object('region_code', c.claimed_region_code, 'edition_kind', c.claimed_edition_kind, 'edition_name', c.claimed_edition_name),
          'details', pg_catalog.jsonb_build_object('completeness', c.completeness, 'overall_condition', c.overall_condition,
            'acquired_on', p.acquired_on, 'has_notes', coalesce(pg_catalog.btrim(p.notes), '') <> ''),
          'comparison', private.copy_link_comparison(c, v_release),
          'conflicts', pg_catalog.to_jsonb(private.copy_link_conflicts(c, v_release)),
          'linkable', pg_catalog.cardinality(private.copy_link_conflicts(c, v_release)) = 0)
        order by c.created_at, c.id)
      from public.collection_items c
      left join public.collection_item_private p on p.item_id = c.id and p.owner_id = c.owner_id
      where c.owner_id = v_me and c.release_id is null and c.record_status = 'active'
        and c.claimed_game_id = v_release.game_id and c.claimed_platform_id = v_release.platform_id), '[]'::jsonb));
end;
$$;

revoke all on function public.get_my_linkable_copies(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_my_linkable_copies(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Linking a copy to its release
-- ---------------------------------------------------------------------------
-- The signed-in owner says which of their unidentified copies is this release, having
-- reviewed the release at p_expected_release_revision and the copy as p_expected_copy (its
-- identity as get_my_linkable_copies returned it).
--
-- Returns {changed, item_id, release_id, previous}: previous is the identity the copy had
-- (null when nothing changed). A repeat of a request that already succeeded (the copy is on
-- this release) returns changed false.
--
-- Errors: 42501 'not permitted'; 22023 'invalid request'; P0001 'account not active',
-- 'item unavailable' (not the caller's copy, or gone), 'copy preserved' (kept after its
-- catalog record was removed; it changes on its own page), 'copy identified' (already on
-- another release: that's Move), 'copy changed' (its identity isn't what was reviewed),
-- 'release unavailable', 'other game', 'other platform', 'release changed' (edited since it
-- was reviewed), 'identity conflict' (DETAIL: the conflicting fields, comma-separated).
create function public.link_my_copy_to_release(p_item uuid, p_release uuid, p_expected_release_revision bigint, p_expected_copy jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_game uuid;
  v_release public.releases;
  v_item public.collection_items;
  v_previous jsonb;
  v_conflicts text[];
begin
  if v_me is null or not private.session_is_live() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_item is null or p_release is null or p_expected_release_revision is null
     or p_expected_copy is null or pg_catalog.jsonb_typeof(p_expected_copy) <> 'object' then
    raise exception 'invalid request' using errcode = '22023';
  end if;
  if not private.is_active_user() then
    raise exception 'account not active' using errcode = 'P0001';
  end if;

  -- Locks, in the catalog's order: profile, game, release, pairing, copy. Every check below
  -- reads the locked rows.
  perform 1 from public.profiles p where p.id = v_me for key share;
  select r.game_id into v_game from public.releases r where r.id = p_release;
  if v_game is not null then
    perform 1 from public.games g where g.id = v_game for share;
  end if;
  select * into v_release from public.releases r where r.id = p_release for share;
  if found then
    perform 1 from public.game_platforms gp where gp.game_id = v_release.game_id and gp.platform_id = v_release.platform_id for share;
  end if;
  select * into v_item from public.collection_items c where c.id = p_item and c.owner_id = v_me for update;
  if not found then
    raise exception 'item unavailable' using errcode = 'P0001';
  end if;

  -- A repeat of a request that already succeeded.
  if v_item.release_id is not null and v_item.release_id = p_release then
    return pg_catalog.jsonb_build_object('changed', false, 'item_id', v_item.id, 'release_id', p_release, 'previous', null);
  end if;
  if v_item.record_status <> 'active' then
    raise exception 'copy preserved' using errcode = 'P0001';
  end if;
  if v_item.release_id is not null then
    raise exception 'copy identified' using errcode = 'P0001';
  end if;
  if private.copy_identity(v_item) is distinct from p_expected_copy then
    raise exception 'copy changed' using errcode = 'P0001';
  end if;

  -- The release: one the caller can't link reads the same as one that doesn't exist; then
  -- the same game and platform as the copy; then the revision the owner reviewed.
  if v_release.id is null or private.release_link_problem(v_release) is not null then
    raise exception 'release unavailable' using errcode = 'P0001';
  end if;
  if v_release.game_id is distinct from v_item.claimed_game_id then
    raise exception 'other game' using errcode = 'P0001';
  end if;
  if v_release.platform_id is distinct from v_item.claimed_platform_id then
    raise exception 'other platform' using errcode = 'P0001';
  end if;
  if v_release.revision <> p_expected_release_revision then
    raise exception 'release changed' using errcode = 'P0001';
  end if;

  -- Decision 1: what the owner recorded and the release contradicts blocks the link.
  v_conflicts := private.copy_link_conflicts(v_item, v_release);
  if pg_catalog.cardinality(v_conflicts) > 0 then
    raise exception 'identity conflict' using errcode = 'P0001', detail = pg_catalog.array_to_string(v_conflicts, ',');
  end if;

  -- Only the identity columns change, through the owner's audited path: the history trigger
  -- records it as the owner's (as set_my_copy_identity does), with the claim it replaced.
  v_previous := private.copy_identity(v_item);
  perform pg_catalog.set_config('mgd.copy_identity_change', v_item.id::text, true);
  update public.collection_items c set
    release_id = v_release.id,
    claimed_game_id = null,
    claimed_platform_id = null,
    claimed_region_code = null,
    claimed_edition_kind = null,
    claimed_edition_name = null
  where c.id = v_item.id;
  perform pg_catalog.set_config('mgd.copy_identity_change', '', true);

  return pg_catalog.jsonb_build_object('changed', true, 'item_id', v_item.id, 'release_id', v_release.id, 'previous', v_previous);
end;
$$;

revoke all on function public.link_my_copy_to_release(uuid, uuid, bigint, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.link_my_copy_to_release(uuid, uuid, bigint, jsonb) to authenticated;
