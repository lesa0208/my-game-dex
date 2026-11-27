-- M18b Phase 4B-1c: every exact-release assignment requires an evidence-backed release, release
-- publication requires accepted evidence, and identifying, moving and correcting a copy are
-- separate operations that check what the owner reviewed.
--
-- Design: docs/architecture/copy-release-linking-m18b.md (product owner decisions A-D of
-- 2026-11-27).
--
-- A. Exact-release assignment. A copy becomes identified as a release, from a signed-in
--    session, only when the release passes private.release_link_problem: published, verified,
--    not merged, its game and pairing published, with accepted physical evidence for its current
--    revision. The copy triggers check it for every insert and every identity change made from a
--    client session: add_collection_item, a direct insert, link_my_copy_to_release,
--    move_my_copy, and a catalog merge moving copies onto its target. Maintenance sessions keep
--    the earlier rule (published, or the owner's own submission). Nothing changes an existing
--    copy: copies already on a release keep it, whatever its evidence.
-- B. Collector submissions: adding a copy onto one's own pending release is refused by A; the
--    app adds the submitter's copy unidentified instead (when the game is published).
-- C. Publication. publish_release (and approve_submission, which calls it) refuses a release
--    without accepted evidence for its current revision ("evidence required"), and one whose
--    every qualifying piece of evidence the publisher accepted themselves ("independent evidence
--    required"). The checks come after every existing one, so the earlier errors keep their
--    order. Publishing changes only the release's status and submitter, which counts as a new
--    revision: the evidence that qualified is carried to it, in the same transaction, and
--    audited with the publication. The status guard (guard_submitted_record) also refuses any
--    other client-session publication without qualifying evidence.
-- D. Identity operations, each checking the copy as the owner reviewed it (p_expected_copy,
--    private.copy_identity) against the locked row:
--    - link_my_copy_to_release (4B-1): identify an unidentified copy within its game;
--    - move_my_copy: move a linked copy to another release, or a copy of either kind to a
--      release of another game, which needs p_confirm_other_game. A claim's recorded region and
--      edition still block a contradicting release. Never another platform;
--    - set_my_copy_claim: correct an unidentified copy's region and edition, or leave a linked
--      copy unidentified, within its game and platform.
--    set_my_copy_identity and relink_my_copy (no expected state) are no longer callable by
--    clients (execute revoked). They stay defined for the rollback.
-- E. get_release_picker says of each release whether it can take an exact copy now
--    ("exact_copy"; never its revision or evidence, which public reads don't name), so forms say
--    plainly when a release can't be added as an exact copy. get_my_move_target gives the owner,
--    for one of their copies and a release, what a Move would do, with the release's revision to
--    send back.
--
-- Rollback: supabase/rollbacks/20261226100000_m18b_identity_safety.rollback.sql.

-- ---------------------------------------------------------------------------
-- A. Assignment from client sessions
-- ---------------------------------------------------------------------------
-- Whether the current session is a signed-in client (PostgREST), as M10c's guards decide it.
create function private.client_session()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(pg_catalog.current_setting('role', true), 'none') in ('authenticated', 'anon')
$$;

-- Locks a release FOR SHARE and raises 'release unavailable' unless a copy may be assigned to
-- it from a client session.
create function private.lock_assignable_release(p_release uuid)
returns public.releases
language plpgsql
security definer
set search_path = ''
as $$
declare
  rel public.releases;
begin
  select * into rel from public.releases r where r.id = p_release for share;
  if not found or private.release_link_problem(rel) is not null then
    raise exception 'release unavailable' using errcode = 'P0001';
  end if;
  return rel;
end;
$$;

revoke all on function private.client_session() from public, anon, authenticated, service_role;
revoke all on function private.lock_assignable_release(uuid) from public, anon, authenticated, service_role;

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
  else
    perform private.lock_claimable_game(new.claimed_game_id, new.claimed_platform_id);
  end if;
  return new;
end;
$$;

create or replace function private.check_moved_copy_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.release_id is not null then
    -- 4B-1c (A): an owner's link or move, or a catalog merge, from a client session.
    if private.client_session() then
      perform private.lock_assignable_release(new.release_id);
    else
      perform private.lock_usable_release(new.release_id, new.owner_id);
    end if;
  else
    perform private.lock_claimable_game(new.claimed_game_id, new.claimed_platform_id);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- D. Moving a copy (explicit), correcting a claim, and closing the legacy functions
-- ---------------------------------------------------------------------------
-- Moves the owner's copy to another release: a linked copy to another release of its game, or
-- any copy to a release of another game (p_confirm_other_game must be true). A claim moving to
-- a release of its own game is identification: link_my_copy_to_release. A preserved copy may
-- move (it becomes active again, as before).
--
-- Returns {changed, item_id, release_id, previous}. A repeat once the copy is on the release
-- returns changed false.
-- Errors: 42501 'not permitted'; 22023 'invalid request'; P0001 'account not active',
-- 'item unavailable', 'copy changed', 'release unavailable', 'other platform', 'identify
-- instead', 'confirm other game', 'release changed', 'identity conflict' (DETAIL: fields).
create function public.move_my_copy(p_item uuid, p_release uuid, p_expected_copy jsonb, p_expected_release_revision bigint,
  p_confirm_other_game boolean default false)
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
  v_source_game uuid;
  v_source_platform uuid;
  v_previous jsonb;
  v_conflicts text[];
begin
  if v_me is null then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_item is null or p_release is null or p_expected_release_revision is null
     or p_expected_copy is null or pg_catalog.jsonb_typeof(p_expected_copy) <> 'object' then
    raise exception 'invalid request' using errcode = '22023';
  end if;
  if not private.is_active_user() then
    raise exception 'account not active' using errcode = 'P0001';
  end if;

  -- Profile, game, the releases involved (by id), pairing, then the copy.
  perform 1 from public.profiles p where p.id = v_me for key share;
  select r.game_id into v_game from public.releases r where r.id = p_release;
  if v_game is not null then
    perform 1 from public.games g where g.id = v_game for share;
  end if;
  perform 1 from public.releases r
  where r.id in (p_release, (select c.release_id from public.collection_items c where c.id = p_item and c.owner_id = v_me))
  order by r.id for share;
  select * into v_release from public.releases r where r.id = p_release;
  if found then
    perform 1 from public.game_platforms gp where gp.game_id = v_release.game_id and gp.platform_id = v_release.platform_id for share;
  end if;
  select * into v_item from public.collection_items c where c.id = p_item and c.owner_id = v_me for update;
  if not found then
    raise exception 'item unavailable' using errcode = 'P0001';
  end if;

  if v_item.release_id is not null and v_item.release_id = p_release then
    return pg_catalog.jsonb_build_object('changed', false, 'item_id', v_item.id, 'release_id', p_release, 'previous', null);
  end if;
  if private.copy_identity(v_item) is distinct from p_expected_copy then
    raise exception 'copy changed' using errcode = 'P0001';
  end if;
  if v_release.id is null or private.release_link_problem(v_release) is not null then
    raise exception 'release unavailable' using errcode = 'P0001';
  end if;

  if v_item.release_id is not null then
    select r.game_id, r.platform_id into v_source_game, v_source_platform from public.releases r where r.id = v_item.release_id;
  else
    v_source_game := v_item.claimed_game_id;
    v_source_platform := v_item.claimed_platform_id;
  end if;
  if v_release.platform_id is distinct from v_source_platform then
    raise exception 'other platform' using errcode = 'P0001';
  end if;
  if v_item.release_id is null and v_release.game_id = v_source_game then
    raise exception 'identify instead' using errcode = 'P0001';
  end if;
  if v_release.game_id is distinct from v_source_game and not coalesce(p_confirm_other_game, false) then
    raise exception 'confirm other game' using errcode = 'P0001';
  end if;
  if v_release.revision <> p_expected_release_revision then
    raise exception 'release changed' using errcode = 'P0001';
  end if;
  if v_item.release_id is null then
    v_conflicts := private.copy_link_conflicts(v_item, v_release);
    if pg_catalog.cardinality(v_conflicts) > 0 then
      raise exception 'identity conflict' using errcode = 'P0001', detail = pg_catalog.array_to_string(v_conflicts, ',');
    end if;
  end if;

  v_previous := private.copy_identity(v_item);
  perform pg_catalog.set_config('mgd.copy_identity_change', v_item.id::text, true);
  update public.collection_items c set
    release_id = v_release.id, claimed_game_id = null, claimed_platform_id = null,
    claimed_region_code = null, claimed_edition_kind = null, claimed_edition_name = null
  where c.id = v_item.id;
  perform pg_catalog.set_config('mgd.copy_identity_change', '', true);
  return pg_catalog.jsonb_build_object('changed', true, 'item_id', v_item.id, 'release_id', v_release.id, 'previous', v_previous);
end;
$$;

-- Sets the owner's copy to an unidentified claim within its game and platform: corrects an
-- unidentified copy's region and edition, or leaves a linked copy unidentified. p_claim:
-- {"game_id", "platform_id", "region_code"?, "edition_kind"?, "edition_name"?}.
--
-- Returns {changed, item_id, identity: 'claim', previous}.
-- Errors: 42501 'not permitted'; 22023 'invalid request' / 'invalid identity' / 'invalid
-- region' / 'invalid edition'; P0001 'account not active', 'item unavailable', 'copy changed',
-- 'game unavailable', 'other game', 'other platform'.
create function public.set_my_copy_claim(p_item uuid, p_claim jsonb, p_expected_copy jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_item public.collection_items;
  v_game uuid;
  v_platform uuid;
  v_region text;
  v_kind public.edition_kind;
  v_name text;
  v_source_game uuid;
  v_source_platform uuid;
  v_previous jsonb;
begin
  if v_me is null then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_item is null or p_expected_copy is null or pg_catalog.jsonb_typeof(p_expected_copy) <> 'object' then
    raise exception 'invalid request' using errcode = '22023';
  end if;
  if not private.is_active_user() then
    raise exception 'account not active' using errcode = 'P0001';
  end if;
  begin
    if p_claim is null or pg_catalog.jsonb_typeof(p_claim) <> 'object'
       or exists (select 1 from pg_catalog.jsonb_object_keys(p_claim) k
                  where k <> all (array['game_id', 'platform_id', 'region_code', 'edition_kind', 'edition_name'])) then
      raise exception using errcode = '22023';
    end if;
    v_game := (p_claim ->> 'game_id')::uuid;
    v_platform := (p_claim ->> 'platform_id')::uuid;
    if v_game is null or v_platform is null
       or pg_catalog.jsonb_typeof(p_claim -> 'region_code') not in ('string', 'null')
       or pg_catalog.jsonb_typeof(p_claim -> 'edition_kind') not in ('string', 'null')
       or pg_catalog.jsonb_typeof(p_claim -> 'edition_name') not in ('string', 'null') then
      raise exception using errcode = '22023';
    end if;
  exception when others then
    raise exception 'invalid identity' using errcode = '22023';
  end;
  v_region := nullif(pg_catalog.btrim(p_claim ->> 'region_code'), '');
  if v_region is not null and (v_region = 'unknown' or not exists (select 1 from public.region_codes r where r.code = v_region)) then
    raise exception 'invalid region' using errcode = '22023';
  end if;
  begin
    v_kind := nullif(pg_catalog.btrim(p_claim ->> 'edition_kind'), '')::public.edition_kind;
  exception when others then
    raise exception 'invalid edition' using errcode = '22023';
  end;
  v_name := private.tidy_edition_name(p_claim ->> 'edition_name');
  if pg_catalog.char_length(v_name) > 80 or v_name ~ '[[:cntrl:]]' then
    raise exception 'invalid edition' using errcode = '22023';
  end if;

  -- Profile, the claimed game, the copy's release, then the copy.
  perform 1 from public.profiles p where p.id = v_me for key share;
  perform 1 from public.games g where g.id = v_game for share;
  perform 1 from public.releases r where r.id = (select c.release_id from public.collection_items c where c.id = p_item and c.owner_id = v_me) for share;
  select * into v_item from public.collection_items c where c.id = p_item and c.owner_id = v_me for update;
  if not found then
    raise exception 'item unavailable' using errcode = 'P0001';
  end if;
  if private.copy_identity(v_item) is distinct from p_expected_copy then
    raise exception 'copy changed' using errcode = 'P0001';
  end if;
  if not private.can_claim(v_game, v_platform) then
    raise exception 'game unavailable' using errcode = 'P0001';
  end if;
  if v_item.release_id is not null then
    select r.game_id, r.platform_id into v_source_game, v_source_platform from public.releases r where r.id = v_item.release_id;
  else
    v_source_game := v_item.claimed_game_id;
    v_source_platform := v_item.claimed_platform_id;
  end if;
  if v_platform is distinct from v_source_platform then
    raise exception 'other platform' using errcode = 'P0001';
  end if;
  if v_game is distinct from v_source_game then
    raise exception 'other game' using errcode = 'P0001';
  end if;

  if v_item.release_id is null and (v_item.claimed_region_code, v_item.claimed_edition_kind, v_item.claimed_edition_name)
     is not distinct from (v_region, v_kind, v_name) then
    return pg_catalog.jsonb_build_object('changed', false, 'item_id', v_item.id, 'identity', 'claim', 'previous', null);
  end if;

  v_previous := private.copy_identity(v_item);
  perform pg_catalog.set_config('mgd.copy_identity_change', v_item.id::text, true);
  update public.collection_items c set
    release_id = null, claimed_game_id = v_game, claimed_platform_id = v_platform,
    claimed_region_code = v_region, claimed_edition_kind = v_kind, claimed_edition_name = v_name
  where c.id = v_item.id;
  perform pg_catalog.set_config('mgd.copy_identity_change', '', true);
  return pg_catalog.jsonb_build_object('changed', true, 'item_id', v_item.id, 'identity', 'claim', 'previous', v_previous);
end;
$$;

-- What moving the owner's copy to a release would do, for the Move confirmation: the release's
-- revision (to send back), whether it changes the game, whether it's identification instead,
-- the claim's conflicts, and the copy's expected identity. Owner only, live session.
-- Errors: 42501 'not permitted'; P0001 'item unavailable', 'release unavailable'.
create function public.get_my_move_target(p_item uuid, p_release uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_item public.collection_items;
  v_release public.releases;
  v_source_game uuid;
  v_source_platform uuid;
begin
  if v_me is null or not private.session_is_live() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  select * into v_item from public.collection_items c where c.id = p_item and c.owner_id = v_me;
  if not found then
    raise exception 'item unavailable' using errcode = 'P0001';
  end if;
  select * into v_release from public.releases r where r.id = p_release;
  if not found or private.release_link_problem(v_release) is not null then
    raise exception 'release unavailable' using errcode = 'P0001';
  end if;
  if v_item.release_id is not null then
    select r.game_id, r.platform_id into v_source_game, v_source_platform from public.releases r where r.id = v_item.release_id;
  else
    v_source_game := v_item.claimed_game_id;
    v_source_platform := v_item.claimed_platform_id;
  end if;
  return pg_catalog.jsonb_build_object(
    'release_id', v_release.id,
    'revision', v_release.revision,
    'expected_copy', private.copy_identity(v_item),
    'current', v_item.release_id is not distinct from v_release.id,
    'other_platform', v_release.platform_id is distinct from v_source_platform,
    'other_game', v_release.game_id is distinct from v_source_game,
    'identify', v_item.release_id is null and v_release.game_id = v_source_game,
    'conflicts', pg_catalog.to_jsonb(case when v_item.release_id is null then private.copy_link_conflicts(v_item, v_release) else array[]::text[] end));
end;
$$;

revoke all on function public.get_my_move_target(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_my_move_target(uuid, uuid) to authenticated;
revoke all on function public.move_my_copy(uuid, uuid, jsonb, bigint, boolean) from public, anon, authenticated, service_role;
revoke all on function public.set_my_copy_claim(uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.move_my_copy(uuid, uuid, jsonb, bigint, boolean) to authenticated;
grant execute on function public.set_my_copy_claim(uuid, jsonb, jsonb) to authenticated;

-- The legacy identity functions take no expected state and can change a game without saying
-- so (L2, L4): no longer callable by clients. move_my_copy, link_my_copy_to_release and
-- set_my_copy_claim replace them.
revoke execute on function public.set_my_copy_identity(uuid, jsonb) from authenticated;
revoke execute on function public.relink_my_copy(uuid, uuid) from authenticated;

-- ---------------------------------------------------------------------------
-- C. Evidence before publication (publish_release and its status guard, as they were, with
--    the changes marked 4B-1c)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.publish_release(p_release uuid, p_reason text, p_expected_revision bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid;
  v_reason text;
  v_game_id uuid;
  v_game public.games;
  v_release public.releases;
  v_pairing public.catalog_status;
  v_slug text;
begin
  v_me := private.begin_catalog_edit();
  -- M10c (D3): a TOTP verification in the last 10 minutes.
  perform private.require_recent_mfa();
  v_reason := private.require_reason(p_reason);
  if p_expected_revision is null then
    raise exception 'invalid changes' using errcode = '22023';
  end if;

  select r.game_id into v_game_id from public.releases r where r.id = p_release;
  if not found then
    raise exception 'record unavailable' using errcode = 'P0001';
  end if;
  select * into v_game from public.games g where g.id = v_game_id for update;
  select * into v_release from public.releases r where r.id = p_release for update;
  if v_release.status = 'published' then
    return false;
  end if;
  if v_release.status not in ('unverified', 'under_review') then
    raise exception 'record unavailable' using errcode = 'P0001';
  end if;
  if v_release.revision <> p_expected_revision then
    raise exception 'record changed' using errcode = 'P0001';
  end if;
  if v_release.verified_at is null then
    raise exception 'release not verified' using errcode = 'P0001';
  end if;

  select gp.status into v_pairing from public.game_platforms gp
  where gp.game_id = v_release.game_id and gp.platform_id = v_release.platform_id for update;
  if v_pairing not in ('unverified', 'under_review', 'published') then
    raise exception 'record unavailable' using errcode = 'P0001';
  end if;

  if v_game.status <> 'published' then
    if v_game.status not in ('unverified', 'under_review') then
      raise exception 'record unavailable' using errcode = 'P0001';
    end if;
    if v_game.verified_at is null then
      raise exception 'game not verified' using errcode = 'P0001';
    end if;
    v_slug := coalesce(v_game.slug, private.assign_game_slug(v_game.title));
    update public.games g set status = 'published', slug = v_slug, submitted_by = null where g.id = v_game.id;
    perform private.record_catalog_audit(v_me, 'catalog_record_published', 'game', v_game.id, v_reason,
      pg_catalog.jsonb_build_object('slug', v_slug, 'with_release_id', p_release) || private.provenance_note('game', v_game.id));
  end if;

  if v_pairing <> 'published' then
    update public.game_platforms gp set status = 'published', submitted_by = null
    where gp.game_id = v_release.game_id and gp.platform_id = v_release.platform_id;
  end if;
  -- 4B-1c (C): accepted physical evidence for this revision, and at least one piece the
  -- publisher didn't accept themselves (as M14a keeps confirming and publishing apart).
  if not exists (select 1 from private.release_physical_evidence e
                 where e.release_id = p_release and e.status = 'accepted' and e.attested_revision = v_release.revision) then
    raise exception 'evidence required' using errcode = 'P0001';
  end if;
  if not exists (select 1 from private.release_physical_evidence e
                 where e.release_id = p_release and e.status = 'accepted' and e.attested_revision = v_release.revision
                   and e.accepted_by is distinct from v_me) then
    raise exception 'independent evidence required' using errcode = 'P0001';
  end if;
  update public.releases r set status = 'published', submitted_by = null where r.id = p_release;
  -- 4B-1c (C): publication changes only the status and submitter, which makes a new revision;
  -- the evidence that qualified carries to it.
  update private.release_physical_evidence e set attested_revision = (select r.revision from public.releases r where r.id = p_release)
  where e.release_id = p_release and e.status = 'accepted' and e.attested_revision = v_release.revision;

  perform private.record_catalog_audit(v_me, 'catalog_record_published', 'release', p_release, v_reason,
    pg_catalog.jsonb_build_object('game_id', v_release.game_id, 'platform_id', v_release.platform_id, 'revision', v_release.revision,
      'evidence', (select pg_catalog.jsonb_agg(e.id order by e.id) from private.release_physical_evidence e
                   where e.release_id = p_release and e.status = 'accepted' and e.attested_revision = (select r.revision from public.releases r where r.id = p_release))) || private.provenance_note('release', p_release));
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION private.guard_submitted_record()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_client boolean := coalesce(pg_catalog.current_setting('role', true), 'none') in ('authenticated', 'anon');
  v_release boolean := tg_table_name = 'releases';
  v_kind text := case when tg_table_name = 'releases' then 'release' else 'game' end;
  v_req public.catalog_change_requests;
  v_verifying boolean := new.verified_at is not null and new.verified_at is distinct from old.verified_at;
  v_publishing boolean := old.status <> 'published' and new.status = 'published';
  v_origin private.catalog_record_origins;
  v_unknown boolean;
begin
  if v_release then
    select * into v_req from public.catalog_change_requests s
    where s.release_id = new.id and s.status in ('open', 'in_review', 'changes_requested');
  else
    select * into v_req from public.catalog_change_requests s
    where s.game_id = new.id and s.created_game and s.status in ('open', 'in_review', 'changes_requested')
    order by s.id desc
    limit 1;
  end if;

  if v_verifying or v_publishing then
    if v_req.id is not null then
      raise exception 'review required' using errcode = 'P0001';
    end if;
    if v_me is not null and (old.submitted_by = v_me or exists (
         select 1 from public.catalog_change_requests s
         where s.submitted_by = v_me
           and case when v_release then s.release_id = new.id else s.game_id = new.id and s.created_game end)) then
      raise exception 'own submission' using errcode = 'P0001';
    end if;

    if v_client then
      if not private.mfa_recent(interval '10 minutes') then
        raise exception 'reauthentication required' using errcode = 'P0001';
      end if;
      v_origin := private.record_origin(v_kind, new.id);
      v_unknown := coalesce(v_origin.origin, 'unknown') = 'unknown';
      if v_me is not null and v_origin.creator_id = v_me then
        raise exception 'own record' using errcode = 'P0001';
      end if;
      if v_unknown and not private.has_staff_role('admin') then
        raise exception 'provenance unknown' using errcode = 'P0001';
      end if;
      if v_publishing and old.status in ('unverified', 'under_review') then
        if old.verified_by is null or old.verified_by is not distinct from v_origin.creator_id then
          raise exception 'verification required' using errcode = 'P0001';
        end if;
        if v_unknown and old.verified_by = v_me then
          raise exception 'independent review required' using errcode = 'P0001';
        end if;
        if not private.verification_current(v_kind, new.id, old.revision, old.verified_at) then
          raise exception 'verification stale' using errcode = 'P0001';
        end if;
        -- 4B-1c (C): a release is published only with accepted evidence for its revision.
        if v_release and not exists (select 1 from private.release_physical_evidence e
                                     where e.release_id = new.id and e.status = 'accepted' and e.attested_revision = old.revision) then
          raise exception 'evidence required' using errcode = 'P0001';
        end if;
      end if;
    end if;
  end if;

  if v_req.id is null or v_me is null or not v_client then
    return new;
  end if;
  if v_req.submitted_by = v_me then
    if v_req.status not in ('open', 'changes_requested') then
      raise exception 'submission locked' using errcode = 'P0001';
    end if;
    -- M15: nested, so a game row (which has no such field) is never asked for it.
    if v_release then
      if new.region_unknown_confirmed and not old.region_unknown_confirmed then
        raise exception 'not permitted' using errcode = '42501';
      end if;
    end if;
  elsif v_req.status <> 'in_review' then
    raise exception 'submission not in review' using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- E. The release picker (as it was, with each release's revision and exact_copy)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_release_picker(p_game text, p_platform text DEFAULT NULL::text, p_region text DEFAULT NULL::text, p_release uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_game public.games;
  v_depth integer := 0;
  v_platform uuid;
  v_region text;
  v_selected uuid;
  v_platforms jsonb;
  v_regions jsonb;
  v_releases jsonb;
begin
  if p_game is null or pg_catalog.char_length(p_game) > 120 then
    return null;
  end if;
  if p_game ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into v_game from public.games g where g.id = p_game::uuid;
  else
    select * into v_game from public.games g where g.slug = p_game;
  end if;
  if not found then
    return null;
  end if;
  while v_game.status = 'merged' loop
    v_depth := v_depth + 1;
    if v_game.slug is null or v_depth > 10 then
      return null;
    end if;
    select * into v_game from public.games g where g.id = v_game.merged_into_id;
    if not found then
      return null;
    end if;
  end loop;
  if v_game.status <> 'published' then
    return null;
  end if;


  select r.id, r.platform_id, r.region_code into v_selected, v_platform, v_region
  from private.catalog_public_releases(v_game.id) r where r.id = p_release;
  if v_selected is null then
    select p.id into v_platform from public.platforms p
    where p.slug = p_platform and (exists (select 1 from private.catalog_public_releases(v_game.id) r where r.platform_id = p.id)
      -- B1-M1: a published, verified pairing with no published release yet.
      or exists (select 1 from public.game_platforms gp where gp.game_id = v_game.id and gp.platform_id = p.id
                 and gp.status = 'published' and gp.verified_at is not null));
    if v_platform is null then
      select min(r.platform_id::text)::uuid into v_platform from private.catalog_public_releases(v_game.id) r
      having count(distinct r.platform_id) = 1;
    end if;
    select rc.code into v_region from public.region_codes rc
    where rc.code = p_region and exists (select 1 from private.catalog_public_releases(v_game.id) r
                                          where r.region_code = rc.code and (v_platform is null or r.platform_id = v_platform));
  end if;

  v_platforms := private.catalog_game_platforms_json(v_game.id);
  if v_platforms = '[]' then
    return null;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('code', rc.code, 'label', rc.label, 'release_count', x.n)
           order by rc.position), '[]')
  into v_regions
  from (select r.region_code, count(*)::integer as n from private.catalog_public_releases(v_game.id) r
        where v_platform is null or r.platform_id = v_platform group by r.region_code) x
  join public.region_codes rc on rc.code = x.region_code;

  select coalesce(pg_catalog.jsonb_agg(private.catalog_release_json(r)
             || pg_catalog.jsonb_build_object('exact_copy', private.release_link_problem(r) is null)
           order by p.name, p.slug, rc.position, r.release_date nulls last, r.edition_kind nulls first,
                    r.edition_name nulls first, r.variant_name nulls first, r.id), '[]')
  into v_releases
  from private.catalog_public_releases(v_game.id) r
  join public.platforms p on p.id = r.platform_id
  join public.region_codes rc on rc.code = r.region_code
  where (v_platform is null or r.platform_id = v_platform) and (v_region is null or r.region_code = v_region);

  return pg_catalog.jsonb_build_object(
    'game', private.catalog_game_json(v_game) || pg_catalog.jsonb_build_object('aliases',
      (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'title', a.title, 'kind', a.kind, 'language_code', a.language_code, 'region_code', a.region_code)
        order by a.kind, a.title, a.id), '[]')
       from public.game_aliases a where a.game_id = v_game.id)),
    'platforms', v_platforms,
    'regions', v_regions,
    'selection', pg_catalog.jsonb_build_object(
      'platform', (select p.slug from public.platforms p where p.id = v_platform),
      'region', v_region,
      'release_id', v_selected),
    'releases', v_releases);
end;
$function$;
