-- M18b Phase 4B-1b: human-reviewed physical evidence for an exact release, required for linking
-- a copy to it; and the legacy identity function closed against pending releases (L1) and
-- silent overwrites of what the owner recorded (L3).
--
-- Design: docs/architecture/copy-release-linking-m18b.md (product owner decisions of
-- 2026-11-27: linking requires trustworthy, accepted evidence for the exact release; L1-L4 are
-- to be closed while legitimate workflows are kept).
--
-- 1. private.release_physical_evidence: evidence that a physical release exists exactly as
--    recorded (photos of the item, an inspection, a reference catalogue, publisher material, a
--    retail listing), described by an evidence note (private.evidence_note_ok, as for pairings,
--    M14c-1). Recorded by a catalog editor, for the release revision it describes. It qualifies
--    only once *accepted* by a different catalog editor, with a recent TOTP check, against the
--    release's current revision. Nobody accepts evidence they recorded or supplied, or for a
--    release they created or submitted. Only signed-in staff sessions reach these functions:
--    the importer and maintenance sessions can't call them, so no automated path accepts
--    evidence.
-- 2. Evidence qualifies while it's accepted and attests the release's current revision. A
--    later edit of the release (any revision change) leaves it unqualified until an editor
--    attests the new revision; a withdrawal ends it. Neither changes the release's status or
--    any copy: copies already linked stay linked (they are the collector's data), and only
--    future links are refused.
-- 3. private.release_link_problem now also requires qualifying evidence, so
--    get_my_linkable_copies and link_my_copy_to_release refuse a release without it. The
--    publication, verification and identity rules a release needs (published, verified, not
--    merged, game and pairing published) move to private.release_identity_problem, which the
--    legacy identity function now uses too.
-- 4. public.set_my_copy_identity (same signature, grants and result; relink_my_copy wraps it):
--    a release it moves or identifies a copy onto must now be published (L1: never the owner's
--    own submission while it's unverified, under review or rejected), and identifying an
--    unidentified copy is refused when the owner's recorded region or edition contradicts the
--    release (L3, "identity conflict", as link_my_copy_to_release). Claim corrections, leaving
--    a copy unidentified and moving a linked copy to another published release are unchanged.
--
-- Not changed here (each is a decision for the product owner; see the design document):
-- publish_release and approve_submission (publication doesn't yet require evidence),
-- add_collection_item and the copy insert policy (adding a copy of a published release, or of
-- the submitter's own pending one), Move onto a release without evidence, a change of game by
-- the legacy function (L2), and stale-view checks on it (L4).
--
-- No evidence is backfilled: no existing release is treated as evidence-backed. No copy is
-- changed. Physical evidence never authorizes displaying an image (that stays with the
-- approved-image registry and its licensing).
--
-- Rollback: supabase/rollbacks/20261225100100_m18b_release_evidence.rollback.sql.

-- ---------------------------------------------------------------------------
-- 1. The evidence
-- ---------------------------------------------------------------------------
create table private.release_physical_evidence (
  id uuid primary key default private.uuid_v7(),
  release_id uuid not null references public.releases (id) on delete cascade,
  -- The release revision the evidence was recorded against.
  recorded_revision bigint not null,
  kind text not null check (kind in ('item_photos', 'item_inspection', 'reference_catalogue', 'publisher_material', 'retail_listing')),
  -- What the evidence shows and which of the release's facts it confirms.
  note text not null check (private.evidence_note_ok(note)),
  -- Where it is kept (an archive id or address), never shown publicly.
  source_reference text check (source_reference is null or (pg_catalog.char_length(source_reference) between 1 and 500
    and source_reference = pg_catalog.btrim(source_reference) and source_reference !~ '[[:cntrl:]]')),
  -- The member who supplied it (a submitter's photos, say), if not the recording editor.
  supplied_by uuid references public.profiles (id) on delete set null,
  recorded_by uuid references public.profiles (id) on delete set null,
  recorded_at timestamptz not null default pg_catalog.clock_timestamp(),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'withdrawn')),
  -- The release revision the acceptance attests; evidence qualifies only while it's current.
  attested_revision bigint,
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_reason text,
  -- Each status with exactly the fields it has: withdrawn evidence keeps what it attested, if
  -- it was ever accepted.
  constraint release_physical_evidence_status check (case status
    when 'pending' then attested_revision is null and accepted_at is null and decided_at is null
    when 'accepted' then attested_revision is not null and accepted_at is not null and decided_at is not null
    when 'rejected' then attested_revision is null and accepted_at is null and decided_at is not null
    when 'withdrawn' then decided_at is not null and (attested_revision is null) = (accepted_at is null)
  end)
);

create index release_physical_evidence_release_idx on private.release_physical_evidence (release_id, status);
alter table private.release_physical_evidence enable row level security;
revoke all on private.release_physical_evidence from public, anon, authenticated, service_role, catalog_importer;

-- Whether a release has qualifying evidence: accepted, attesting its current revision.
create function private.release_evidence_current(p_release public.releases)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.release_physical_evidence e
                 where e.release_id = p_release.id and e.status = 'accepted' and e.attested_revision = p_release.revision)
$$;

revoke all on function private.release_evidence_current(public.releases) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Which releases a copy may be identified as
-- ---------------------------------------------------------------------------
-- The catalog's own rule: published, verified, not merged, its game and pairing published.
-- Used by the legacy identity function (moving or identifying a copy).
create function private.release_identity_problem(p_release public.releases)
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

-- Linking (4B): the catalog's rule and qualifying physical evidence.
create or replace function private.release_link_problem(p_release public.releases)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.release_identity_problem(p_release),
    case when not private.release_evidence_current(p_release) then 'no accepted evidence' end)
$$;

revoke all on function private.release_identity_problem(public.releases) from public, anon, authenticated, service_role;
revoke all on function private.release_link_problem(public.releases) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Recording and deciding evidence (catalog editors)
-- ---------------------------------------------------------------------------
-- Whether p_me may accept evidence for p_release: not its creator, not its submitter, and an
-- administrator only when its provenance is unknown (as M10c's no-self-review guard).
create function private.evidence_independence_problem(p_me uuid, p_release public.releases, p_evidence private.release_physical_evidence)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_evidence.recorded_by is not distinct from p_me or p_evidence.supplied_by is not distinct from p_me then 'own evidence'
    when (select o.creator_id from private.catalog_record_origins o where o.release_id = p_release.id) is not distinct from p_me then 'own record'
    when p_release.submitted_by is not distinct from p_me
      or exists (select 1 from public.catalog_change_requests s where s.release_id = p_release.id and s.submitted_by = p_me) then 'own submission'
    when coalesce((select o.origin from private.catalog_record_origins o where o.release_id = p_release.id), 'unknown') = 'unknown'
      and not private.has_staff_role('admin') then 'provenance unknown'
  end
$$;

revoke all on function private.evidence_independence_problem(uuid, public.releases, private.release_physical_evidence) from public, anon, authenticated, service_role;

-- Records evidence for a release as it is now (p_expected_revision). Pending until another
-- editor accepts it. p_supplied_by: the member who supplied it, if not the caller.
-- Errors: 42501 'not permitted'; 22023 'invalid changes' / 'invalid evidence'; P0001
-- 'reauthentication required', 'reason required', 'record unavailable', 'record changed'.
create function public.record_release_evidence(p_release uuid, p_expected_revision bigint, p_kind text, p_note text,
  p_source_reference text, p_supplied_by uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_reason text;
  v_release public.releases;
  v_id uuid;
begin
  v_me := private.begin_catalog_edit();
  perform private.require_recent_mfa();
  v_reason := private.require_reason(p_reason);
  if p_expected_revision is null then
    raise exception 'invalid changes' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('item_photos', 'item_inspection', 'reference_catalogue', 'publisher_material', 'retail_listing')
     or not coalesce(private.evidence_note_ok(p_note), false)
     or (p_source_reference is not null and (pg_catalog.char_length(pg_catalog.btrim(p_source_reference)) not between 1 and 500 or p_source_reference ~ '[[:cntrl:]]'))
     or (p_supplied_by is not null and not exists (select 1 from public.profiles p where p.id = p_supplied_by)) then
    raise exception 'invalid evidence' using errcode = '22023';
  end if;
  select * into v_release from public.releases r where r.id = p_release for update;
  if not found or v_release.status not in ('unverified', 'under_review', 'published') then
    raise exception 'record unavailable' using errcode = 'P0001';
  end if;
  if v_release.revision <> p_expected_revision then
    raise exception 'record changed' using errcode = 'P0001';
  end if;
  insert into private.release_physical_evidence (release_id, recorded_revision, kind, note, source_reference, supplied_by, recorded_by)
  values (p_release, v_release.revision, p_kind, pg_catalog.btrim(pg_catalog.regexp_replace(p_note, '\s+', ' ', 'g')),
          nullif(pg_catalog.btrim(p_source_reference), ''), p_supplied_by, v_me)
  returning id into v_id;
  perform private.record_catalog_audit(v_me, 'catalog_evidence_recorded', 'release', p_release, v_reason,
    pg_catalog.jsonb_build_object('evidence_id', v_id, 'kind', p_kind, 'revision', v_release.revision, 'supplied_by', p_supplied_by));
  return v_id;
end;
$$;

-- Accepts evidence as qualifying for the release's current revision (p_expected_release_revision),
-- or attests accepted evidence again after the release changed. Returns false when it already
-- attests that revision.
-- Errors: as record_release_evidence, and 'evidence unavailable' (rejected, withdrawn or
-- missing), 'own evidence', 'own record', 'own submission', 'provenance unknown'.
create function public.accept_release_evidence(p_evidence uuid, p_expected_release_revision bigint, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_reason text;
  v_release_id uuid;
  v_release public.releases;
  v_evidence private.release_physical_evidence;
  v_problem text;
begin
  v_me := private.begin_catalog_edit();
  perform private.require_recent_mfa();
  v_reason := private.require_reason(p_reason);
  if p_expected_release_revision is null then
    raise exception 'invalid changes' using errcode = '22023';
  end if;
  -- The release before its evidence, as links take them.
  select e.release_id into v_release_id from private.release_physical_evidence e where e.id = p_evidence;
  select * into v_release from public.releases r where r.id = v_release_id for update;
  select * into v_evidence from private.release_physical_evidence e where e.id = p_evidence for update;
  if v_evidence.id is null or v_evidence.status not in ('pending', 'accepted') then
    raise exception 'evidence unavailable' using errcode = 'P0001';
  end if;
  if v_release.id is null or v_release.status not in ('unverified', 'under_review', 'published') then
    raise exception 'record unavailable' using errcode = 'P0001';
  end if;
  if v_release.revision <> p_expected_release_revision then
    raise exception 'record changed' using errcode = 'P0001';
  end if;
  v_problem := private.evidence_independence_problem(v_me, v_release, v_evidence);
  if v_problem is not null then
    raise exception '%', v_problem using errcode = 'P0001';
  end if;
  if v_evidence.status = 'accepted' and v_evidence.attested_revision = v_release.revision then
    return false;
  end if;
  update private.release_physical_evidence e set status = 'accepted', attested_revision = v_release.revision,
    accepted_by = v_me, accepted_at = pg_catalog.clock_timestamp(), decided_by = v_me, decided_at = pg_catalog.clock_timestamp(),
    decision_reason = v_reason
  where e.id = p_evidence;
  perform private.record_catalog_audit(v_me, 'catalog_evidence_accepted', 'release', v_release.id, v_reason,
    pg_catalog.jsonb_build_object('evidence_id', p_evidence, 'revision', v_release.revision, 'previous_revision', v_evidence.attested_revision));
  return true;
end;
$$;

-- Rejects pending evidence. Any catalog editor but its recorder.
create function public.reject_release_evidence(p_evidence uuid, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_reason text;
  v_release_id uuid;
  v_evidence private.release_physical_evidence;
begin
  v_me := private.begin_catalog_edit();
  perform private.require_recent_mfa();
  v_reason := private.require_reason(p_reason);
  select e.release_id into v_release_id from private.release_physical_evidence e where e.id = p_evidence;
  perform 1 from public.releases r where r.id = v_release_id for update;
  select * into v_evidence from private.release_physical_evidence e where e.id = p_evidence for update;
  if v_evidence.id is null or v_evidence.status <> 'pending' then
    raise exception 'evidence unavailable' using errcode = 'P0001';
  end if;
  if v_evidence.recorded_by is not distinct from v_me then
    raise exception 'own evidence' using errcode = 'P0001';
  end if;
  update private.release_physical_evidence e set status = 'rejected', decided_by = v_me, decided_at = pg_catalog.clock_timestamp(), decision_reason = v_reason
  where e.id = p_evidence;
  perform private.record_catalog_audit(v_me, 'catalog_evidence_rejected', 'release', v_evidence.release_id, v_reason,
    pg_catalog.jsonb_build_object('evidence_id', p_evidence));
  return true;
end;
$$;

-- Withdraws evidence (pending or accepted) found wrong or unreliable. Any catalog editor: it
-- only takes trust away. The release keeps its status and every copy stays as it is; the
-- release can't receive new links unless other evidence still qualifies.
create function public.withdraw_release_evidence(p_evidence uuid, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_reason text;
  v_release_id uuid;
  v_evidence private.release_physical_evidence;
begin
  v_me := private.begin_catalog_edit();
  perform private.require_recent_mfa();
  v_reason := private.require_reason(p_reason);
  -- The release FOR UPDATE: a link holds it FOR SHARE, so a withdrawal and a link are serialized.
  select e.release_id into v_release_id from private.release_physical_evidence e where e.id = p_evidence;
  perform 1 from public.releases r where r.id = v_release_id for update;
  select * into v_evidence from private.release_physical_evidence e where e.id = p_evidence for update;
  if v_evidence.id is null or v_evidence.status not in ('pending', 'accepted') then
    raise exception 'evidence unavailable' using errcode = 'P0001';
  end if;
  update private.release_physical_evidence e set status = 'withdrawn', decided_by = v_me, decided_at = pg_catalog.clock_timestamp(), decision_reason = v_reason
  where e.id = p_evidence;
  perform private.record_catalog_audit(v_me, 'catalog_evidence_withdrawn', 'release', v_evidence.release_id, v_reason,
    pg_catalog.jsonb_build_object('evidence_id', p_evidence, 'was', v_evidence.status, 'attested_revision', v_evidence.attested_revision));
  return true;
end;
$$;

revoke all on function public.record_release_evidence(uuid, bigint, text, text, text, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.accept_release_evidence(uuid, bigint, text) from public, anon, authenticated, service_role;
revoke all on function public.reject_release_evidence(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.withdraw_release_evidence(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.record_release_evidence(uuid, bigint, text, text, text, uuid, text) to authenticated;
grant execute on function public.accept_release_evidence(uuid, bigint, text) to authenticated;
grant execute on function public.reject_release_evidence(uuid, text) to authenticated;
grant execute on function public.withdraw_release_evidence(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The legacy identity function: L1 and L3
-- ---------------------------------------------------------------------------
-- As M12a, with two changes marked below: a target release must meet the catalog's identity
-- rule (L1), and identifying an unidentified copy refuses a recorded region or edition the
-- release contradicts (L3). Errors add 'identity conflict' (DETAIL: the fields).
create or replace function public.set_my_copy_identity(p_item uuid, p_identity jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_seen public.collection_items;
  v_item public.collection_items;
  v_target_release public.releases;
  v_source_platform uuid;
  v_release uuid;
  v_game uuid;
  v_platform uuid;
  v_region text;
  v_kind public.edition_kind;
  v_name text;
  v_conflicts text[];
begin
  if v_me is null then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if not private.is_active_user() then
    raise exception 'account not active' using errcode = 'P0001';
  end if;
  if p_identity is null or pg_catalog.jsonb_typeof(p_identity) <> 'object' then
    raise exception 'invalid identity' using errcode = '22023';
  end if;

  begin
    if p_identity ? 'release_id' then
      if exists (select 1 from pg_catalog.jsonb_object_keys(p_identity) k where k <> 'release_id') then
        raise exception using errcode = '22023';
      end if;
      v_release := (p_identity ->> 'release_id')::uuid;
      if v_release is null then
        raise exception using errcode = '22023';
      end if;
    else
      if exists (select 1 from pg_catalog.jsonb_object_keys(p_identity) k
                 where k <> all (array['game_id', 'platform_id', 'region_code', 'edition_kind', 'edition_name'])) then
        raise exception using errcode = '22023';
      end if;
      v_game := (p_identity ->> 'game_id')::uuid;
      v_platform := (p_identity ->> 'platform_id')::uuid;
      if v_game is null or v_platform is null
         or pg_catalog.jsonb_typeof(p_identity -> 'region_code') not in ('string', 'null')
         or pg_catalog.jsonb_typeof(p_identity -> 'edition_kind') not in ('string', 'null')
         or pg_catalog.jsonb_typeof(p_identity -> 'edition_name') not in ('string', 'null') then
        raise exception using errcode = '22023';
      end if;
    end if;
  exception when others then
    raise exception 'invalid identity' using errcode = '22023';
  end;
  if v_release is null then
    v_region := nullif(pg_catalog.btrim(p_identity ->> 'region_code'), '');
    if v_region is not null and (v_region = 'unknown' or not exists (select 1 from public.region_codes r where r.code = v_region)) then
      raise exception 'invalid region' using errcode = '22023';
    end if;
    begin
      v_kind := nullif(pg_catalog.btrim(p_identity ->> 'edition_kind'), '')::public.edition_kind;
    exception when others then
      raise exception 'invalid edition' using errcode = '22023';
    end;
    v_name := private.tidy_edition_name(p_identity ->> 'edition_name');
    if pg_catalog.char_length(v_name) > 80 or v_name ~ '[[:cntrl:]]' then
      raise exception 'invalid edition' using errcode = '22023';
    end if;
  end if;

  perform 1 from public.profiles p where p.id = v_me for key share;
  select * into v_seen from public.collection_items c where c.id = p_item and c.owner_id = v_me;
  if not found then
    raise exception 'item unavailable' using errcode = 'P0001';
  end if;

  if v_release is null then
    perform 1 from public.games g where g.id = v_game for share;
  end if;
  perform 1 from public.releases r where r.id in (v_seen.release_id, v_release) order by r.id for share;
  select * into v_item from public.collection_items c where c.id = p_item and c.owner_id = v_me for update;
  if not found then
    raise exception 'item unavailable' using errcode = 'P0001';
  end if;
  if private.copy_identity(v_item) is distinct from private.copy_identity(v_seen) then
    raise exception 'request conflict' using errcode = 'P0001';
  end if;

  if v_release is not null then
    select * into v_target_release from public.releases r where r.id = v_release;
    -- 4B-1b (L1): only a release that meets the catalog's identity rule: published, verified,
    -- not merged, its game and pairing published. Never a pending submission, the owner's own
    -- included (it keeps the copy it was submitted with; see add_collection_item).
    if not found or private.release_identity_problem(v_target_release) is not null then
      raise exception 'release unavailable' using errcode = 'P0001';
    end if;
    v_platform := v_target_release.platform_id;
  elsif not private.can_claim(v_game, v_platform) then
    raise exception 'game unavailable' using errcode = 'P0001';
  end if;
  if v_item.release_id is not null then
    select r.platform_id into v_source_platform from public.releases r where r.id = v_item.release_id;
  else
    v_source_platform := v_item.claimed_platform_id;
  end if;
  if v_platform is distinct from v_source_platform then
    raise exception 'other platform' using errcode = 'P0001';
  end if;

  -- 4B-1b (L3): identifying an unidentified copy never replaces a region or edition its owner
  -- recorded with one the release contradicts. The owner corrects the claim first (a claim to
  -- claim change, here), then identifies it.
  if v_release is not null and v_item.release_id is null then
    v_conflicts := private.copy_link_conflicts(v_item, v_target_release);
    if pg_catalog.cardinality(v_conflicts) > 0 then
      raise exception 'identity conflict' using errcode = 'P0001', detail = pg_catalog.array_to_string(v_conflicts, ',');
    end if;
  end if;

  if (v_item.release_id, v_item.claimed_game_id, v_item.claimed_platform_id, v_item.claimed_region_code, v_item.claimed_edition_kind, v_item.claimed_edition_name)
     is not distinct from
     (v_release, v_game, case when v_release is null then v_platform end, v_region, v_kind, v_name) then
    return pg_catalog.jsonb_build_object('changed', false, 'identity', case when v_item.release_id is null then 'claim' else 'release' end,
      'release_id', v_item.release_id, 'record_status', v_item.record_status);
  end if;

  perform pg_catalog.set_config('mgd.copy_identity_change', v_item.id::text, true);
  update public.collection_items c set
    release_id = v_release,
    claimed_game_id = v_game,
    claimed_platform_id = case when v_release is null then v_platform end,
    claimed_region_code = v_region,
    claimed_edition_kind = v_kind,
    claimed_edition_name = v_name
  where c.id = v_item.id
  returning * into v_item;
  perform pg_catalog.set_config('mgd.copy_identity_change', '', true);

  return pg_catalog.jsonb_build_object('changed', true, 'identity', case when v_item.release_id is null then 'claim' else 'release' end,
    'release_id', v_item.release_id, 'record_status', v_item.record_status);
end;
$$;
