-- Catalog Integrity (CI-2 to CI-4), proportionate: a fallback for exceptional catalog errors in an
-- automation-first catalog. Policy: docs/architecture/catalog-identity-policy.md.
--
-- CI-2. Excluding a whole game, and restoring it. For a game identity with no valid physical
--   pairing left (for example an adaptation catalogued under the original's identity), which
--   pairing withdrawal can't fix because a game's last platform can't be withdrawn.
--   - An administrator excludes; a different administrator restores (as release exclusions).
--   - Never deletion: the game and its pairings become `excluded`, with their previous statuses
--     and verifications kept, so a restoration puts back exactly what was there.
--   - Collector-owned records are never changed. The exclusion is refused while any active
--     copy or claim, any release that isn't excluded or merged, an open submission, a game
--     merged into it, or a compilation relation still depends on the game. Wishlist entries and
--     private-game matches aren't written: their reads already show an unpublished game as
--     unavailable or re-check the match. They are counted in the preview and acknowledged.
--   - Preview -> token -> confirm, as exclude_release: the token covers everything the preview
--     showed, so a change in between is refused ('preview stale').
--   - A reason and an evidence note are required, kept in a write-once history row and the audit
--     log. Recent MFA for a published game. The game's creator may not exclude it.
-- CI-3. remove_game_relation: relations become reversible (set_game_relation only upserts).
-- CI-4. get_game_corrections: what the admin game page needs to offer pairing withdrawal and
--   restoration (which had no UI) and game exclusion, with their history. The new actions, and
--   the pairing withdrawal actions, are added to the record history.

-- ---------------------------------------------------------------------------
-- 1. Game exclusion records
-- ---------------------------------------------------------------------------

create table private.catalog_game_exclusions (
  id uuid primary key default private.uuid_v7(),
  game_id uuid not null references public.games (id) on delete restrict,
  excluded_by uuid not null,
  excluded_at timestamptz not null,
  staff_reason text not null check (char_length(staff_reason) between 1 and 500),
  evidence text not null check (char_length(evidence) between 1 and 1000 and evidence = btrim(evidence)),
  previous_status public.catalog_status not null check (previous_status in ('unverified', 'under_review', 'published', 'rejected')),
  -- [{platform_id, previous_status}]: each pairing this excluded.
  pairings jsonb not null default '[]' check (jsonb_typeof(pairings) = 'array'),
  wishlist_entries integer not null check (wishlist_entries >= 0),
  private_matches integer not null check (private_matches >= 0),
  provider_links integer not null check (provider_links >= 0),
  version integer not null default 1 check (version > 0),
  restored_at timestamptz,
  restored_by uuid,
  restore_reason text check (char_length(restore_reason) between 1 and 500),
  constraint catalog_game_exclusions_restored check ((restored_at is null) = (restored_by is null) and (restored_at is null) = (restore_reason is null))
);
-- A game is excluded at most once at a time.
create unique index catalog_game_exclusions_active_key on private.catalog_game_exclusions (game_id) where restored_at is null;
create index catalog_game_exclusions_game_idx on private.catalog_game_exclusions (game_id, id desc);

alter table private.catalog_game_exclusions enable row level security;
revoke all on table private.catalog_game_exclusions from public, anon, authenticated, service_role;

-- Kept as recorded: never deleted; only one restoration (and its version) may change it.
create function private.guard_game_exclusion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'game exclusions are kept' using errcode = 'check_violation';
  end if;
  if (pg_catalog.to_jsonb(new) - array['restored_at', 'restored_by', 'restore_reason', 'version'])
       is distinct from (pg_catalog.to_jsonb(old) - array['restored_at', 'restored_by', 'restore_reason', 'version'])
     or old.restored_at is not null then
    raise exception 'a game exclusion is kept as recorded' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_game_exclusion before update or delete on private.catalog_game_exclusions
  for each row execute function private.guard_game_exclusion();

-- ---------------------------------------------------------------------------
-- 2. The plan: what excluding the game would do, or what blocks it
-- ---------------------------------------------------------------------------

create function private.game_exclusion_plan(p_game uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_game public.games;
  v_pairings jsonb;
  v_blocking jsonb;
  v_wish integer;
  v_private integer;
  v_links integer;
begin
  select * into v_game from public.games g where g.id = p_game;
  if not found or v_game.status not in ('unverified', 'under_review', 'published', 'rejected') then
    return null;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'platform_id', gp.platform_id, 'slug', p.slug, 'name', p.name, 'previous_status', gp.status) order by p.slug), '[]')
  into v_pairings
  from public.game_platforms gp join public.platforms p on p.id = gp.platform_id
  where gp.game_id = p_game and gp.status in ('unverified', 'under_review', 'published', 'rejected');

  -- What must be resolved first. Collector-owned records are never changed by a game exclusion.
  select coalesce(pg_catalog.jsonb_agg(b order by b ->> 'kind', b ->> 'id'), '[]') into v_blocking from (
    select pg_catalog.jsonb_build_object('kind', 'release', 'id', r.id, 'status', r.status) as b
    from public.releases r
    where r.game_id = p_game and r.status in ('unverified', 'under_review', 'published', 'rejected')
    union all
    select pg_catalog.jsonb_build_object('kind', 'copies', 'id', null, 'count', count(*))
    from public.collection_items c
    where c.record_status = 'active'
      and (c.claimed_game_id = p_game or c.release_id in (select r.id from public.releases r where r.game_id = p_game))
    having count(*) > 0
    union all
    select pg_catalog.jsonb_build_object('kind', 'merged_game', 'id', o.id)
    from public.games o where o.merged_into_id = p_game
    union all
    select pg_catalog.jsonb_build_object('kind', 'submission', 'id', s.id)
    from public.catalog_change_requests s
    where s.game_id = p_game and s.status in ('open', 'in_review', 'changes_requested')
    union all
    select pg_catalog.jsonb_build_object('kind', 'compilation', 'id', o.id)
    from public.game_relations gr
    join public.games o on o.id = case when gr.source_game_id = p_game then gr.target_game_id else gr.source_game_id end
    where gr.relation = 'contains' and p_game in (gr.source_game_id, gr.target_game_id) and o.status not in ('excluded', 'merged')
  ) x;

  -- Counted and acknowledged, not changed.
  select count(*)::integer into v_wish from public.wishlist_items w
  where w.game_id = p_game or w.release_id in (select r.id from public.releases r where r.game_id = p_game);
  select count(*)::integer into v_private from public.private_games pg where pg.catalog_match_game_id = p_game;
  select count(*)::integer into v_links from private.external_references x where x.game_id = p_game;

  return pg_catalog.jsonb_build_object(
    'game_id', p_game,
    'status', v_game.status,
    'revision', v_game.revision,
    'pairings', v_pairings,
    'blocking', v_blocking,
    'wishlist_entries', v_wish,
    'private_matches', v_private,
    'provider_links', v_links,
    'token', pg_catalog.md5(pg_catalog.jsonb_build_array(
      p_game, v_game.status, v_game.revision, v_pairings, v_blocking, v_wish, v_private, v_links)::text));
end;
$$;

-- The preview an administrator reads before excluding a game.
create function public.get_game_exclusion_preview(p_game uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_plan jsonb;
  v_game public.games;
begin
  v_me := private.require_active_staff('admin');
  v_plan := private.game_exclusion_plan(p_game);
  if v_plan is null then
    raise exception 'game unavailable' using errcode = 'P0001';
  end if;
  select * into v_game from public.games g where g.id = p_game;
  return v_plan || pg_catalog.jsonb_build_object(
    'title', v_game.title,
    'slug', v_game.slug,
    'own_record', private.created_by(v_me, '{}'::uuid[], array[p_game]),
    'can_exclude', pg_catalog.jsonb_array_length(v_plan -> 'blocking') = 0
                   and not private.created_by(v_me, '{}'::uuid[], array[p_game]));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Excluding a game
-- ---------------------------------------------------------------------------

create function public.exclude_game(p_game uuid, p_token text, p_reason text, p_evidence text, p_acknowledge boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_reason text;
  v_evidence text := nullif(pg_catalog.btrim(p_evidence), '');
  v_game public.games;
  v_plan jsonb;
  v_id uuid;
begin
  perform private.lock_catalog_edits();
  v_me := private.require_active_staff('admin');
  perform 1 from public.profiles p where p.id = v_me for key share;
  v_reason := private.require_reason(p_reason);
  if p_token is null or v_evidence is null or pg_catalog.char_length(v_evidence) > 1000 then
    raise exception 'invalid exclusion' using errcode = '22023';
  end if;

  -- Lock order (M7b-2b): the game, its releases, then its pairings. Holding the game FOR UPDATE
  -- also stops a claim being made on it meanwhile (lock_claimable_game takes it FOR SHARE).
  select * into v_game from public.games g where g.id = p_game for update;
  if not found then
    raise exception 'game unavailable' using errcode = 'P0001';
  end if;
  perform 1 from public.releases r where r.game_id = p_game order by r.id for share;
  perform 1 from public.game_platforms gp where gp.game_id = p_game order by gp.platform_id for update;

  v_plan := private.game_exclusion_plan(p_game);
  if v_plan is null then
    raise exception 'game unavailable' using errcode = 'P0001';
  end if;
  if v_plan ->> 'token' is distinct from p_token then
    raise exception 'preview stale' using errcode = 'P0001';
  end if;
  -- M10c (D-4): never a game the caller created.
  if private.created_by(v_me, '{}'::uuid[], array[p_game]) then
    raise exception 'own record' using errcode = 'P0001';
  end if;
  -- M10c (D-5): taking a published game out needs a recent TOTP verification.
  if v_game.status = 'published' then
    perform private.require_recent_mfa();
  end if;
  if pg_catalog.jsonb_array_length(v_plan -> 'blocking') > 0 then
    raise exception 'exclusion blocked' using errcode = 'P0001';
  end if;
  if not coalesce(p_acknowledge, false) then
    raise exception 'acknowledgement required' using errcode = 'P0001';
  end if;

  insert into private.catalog_game_exclusions (game_id, excluded_by, excluded_at, staff_reason, evidence, previous_status,
    pairings, wishlist_entries, private_matches, provider_links)
  values (p_game, v_me, pg_catalog.now(), v_reason, v_evidence, v_game.status,
    (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('platform_id', e -> 'platform_id', 'previous_status', e -> 'previous_status')), '[]')
     from pg_catalog.jsonb_array_elements(v_plan -> 'pairings') e),
    (v_plan ->> 'wishlist_entries')::integer, (v_plan ->> 'private_matches')::integer, (v_plan ->> 'provider_links')::integer)
  returning id into v_id;

  -- Statuses only: verifications, aliases, provider links and history stay as they are.
  update public.game_platforms gp set status = 'excluded'
  where gp.game_id = p_game and gp.status in ('unverified', 'under_review', 'published', 'rejected');
  update public.games g set status = 'excluded' where g.id = p_game;

  perform private.record_catalog_audit(v_me, 'catalog_game_excluded', 'game', p_game, v_reason,
    pg_catalog.jsonb_build_object('game_exclusion_id', v_id, 'previous_status', v_game.status,
      'pairings', pg_catalog.jsonb_array_length(v_plan -> 'pairings'),
      'wishlist_entries', (v_plan ->> 'wishlist_entries')::integer,
      'private_matches', (v_plan ->> 'private_matches')::integer));
  return pg_catalog.jsonb_build_object('exclusion_id', v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Restoring a game exclusion
-- ---------------------------------------------------------------------------

-- An active administrator other than the one who excluded it, who didn't create the game.
-- Puts back exactly the previous statuses, if nothing has changed since; the publication
-- rules are checked at commit as for any change.
create function public.restore_game_exclusion(p_exclusion uuid, p_expected_version integer, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_reason text;
  ex private.catalog_game_exclusions;
  v_game public.games;
begin
  perform private.lock_catalog_edits();
  v_me := private.require_active_staff('admin');
  perform 1 from public.profiles p where p.id = v_me for key share;
  v_reason := private.require_reason(p_reason);
  if p_expected_version is null then
    raise exception 'invalid restoration' using errcode = '22023';
  end if;

  select * into ex from private.catalog_game_exclusions e where e.id = p_exclusion for update;
  if not found or ex.restored_at is not null then
    raise exception 'exclusion unavailable' using errcode = 'P0001';
  end if;
  if ex.version <> p_expected_version then
    raise exception 'request conflict' using errcode = 'P0001';
  end if;
  if ex.excluded_by = v_me then
    raise exception 'own exclusion' using errcode = 'P0001';
  end if;
  if private.created_by(v_me, '{}'::uuid[], array[ex.game_id]) then
    raise exception 'own record' using errcode = 'P0001';
  end if;
  if ex.previous_status = 'published'
     or exists (select 1 from pg_catalog.jsonb_array_elements(ex.pairings) e where e ->> 'previous_status' = 'published') then
    perform private.require_recent_mfa();
  end if;

  select * into v_game from public.games g where g.id = ex.game_id for update;
  perform 1 from public.game_platforms gp where gp.game_id = ex.game_id order by gp.platform_id for update;
  -- Nothing changed since: the game and each pairing it excluded are still excluded.
  if v_game.status <> 'excluded'
     or exists (select 1 from pg_catalog.jsonb_array_elements(ex.pairings) e
                where not exists (select 1 from public.game_platforms gp
                                  where gp.game_id = ex.game_id and gp.platform_id = (e ->> 'platform_id')::uuid and gp.status = 'excluded')) then
    raise exception 'exclusion changed' using errcode = 'P0001';
  end if;

  update public.games g set status = ex.previous_status where g.id = ex.game_id;
  update public.game_platforms gp set status = (e ->> 'previous_status')::public.catalog_status
  from pg_catalog.jsonb_array_elements(ex.pairings) e
  where gp.game_id = ex.game_id and gp.platform_id = (e ->> 'platform_id')::uuid;
  update private.catalog_game_exclusions e set
    restored_at = pg_catalog.now(), restored_by = v_me, restore_reason = v_reason, version = e.version + 1
  where e.id = ex.id;

  perform private.record_catalog_audit(v_me, 'catalog_game_exclusion_restored', 'game', ex.game_id, v_reason,
    pg_catalog.jsonb_build_object('game_exclusion_id', ex.id, 'restored_status', ex.previous_status,
      'pairings', pg_catalog.jsonb_array_length(ex.pairings)));
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Removing a game relation (CI-3)
-- ---------------------------------------------------------------------------

-- The reverse of set_game_relation, with the same authority: a catalog editor, a reason, and a
-- recent TOTP verification when either game is published. The publication rules are checked
-- at commit, so a compilation's contents can't be removed while that would unlist a game.
create function public.remove_game_relation(p_source uuid, p_target uuid, p_relation public.game_relation_type, p_reason text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_reason text;
begin
  v_me := private.begin_catalog_edit();
  v_reason := private.require_reason(p_reason);
  if p_source is null or p_target is null or p_relation is null then
    raise exception 'invalid changes' using errcode = '22023';
  end if;
  if (select count(*) from public.games g where g.id in (p_source, p_target) and g.status not in ('merged', 'excluded')) <> 2 then
    raise exception 'record unavailable' using errcode = 'P0001';
  end if;
  perform 1 from public.games g where g.id in (p_source, p_target) order by g.id for update;
  if exists (select 1 from public.games g where g.id in (p_source, p_target) and g.status = 'published') then
    perform private.require_recent_mfa();
  end if;
  delete from public.game_relations gr
  where gr.source_game_id = p_source and gr.target_game_id = p_target and gr.relation = p_relation;
  if not found then
    return false;
  end if;
  -- The publication rules, with the relation gone: a published game it listed must still be listed.
  perform private.check_publication_of(p_source, null);
  perform private.check_publication_of(p_target, null);
  perform private.record_catalog_audit(v_me, 'catalog_relation_removed', 'game_relation', p_source, v_reason,
    pg_catalog.jsonb_build_object('target_id', p_target, 'relation', p_relation));
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. What the admin game page reads (CI-4)
-- ---------------------------------------------------------------------------

-- A game's pairings (with platform ids, for withdrawal), its pairing withdrawals and its game
-- exclusions, for catalog editors. Staff reasons are staff-only, as in the audit log.
create function public.get_game_corrections(p_game uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_game public.games;
begin
  v_me := private.require_active_staff('catalog_editor');
  select * into v_game from public.games g where g.id = p_game;
  if not found then
    raise exception 'record unavailable' using errcode = 'P0001';
  end if;
  return pg_catalog.jsonb_build_object(
    'game', pg_catalog.jsonb_build_object('id', v_game.id, 'title', v_game.title, 'slug', v_game.slug, 'status', v_game.status, 'revision', v_game.revision),
    'pairings', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'platform', pg_catalog.jsonb_build_object('id', p.id, 'slug', p.slug, 'name', p.name),
               'status', gp.status, 'verified', gp.verified_at is not null) order by p.slug), '[]')
      from public.game_platforms gp join public.platforms p on p.id = gp.platform_id
      where gp.game_id = p_game),
    'withdrawals', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', w.id,
               'platform', pg_catalog.jsonb_build_object('id', p.id, 'slug', p.slug, 'name', p.name),
               'withdrawn_at', w.withdrawn_at, 'reason', w.reason, 'previous_status', w.previous_status,
               'by_you', w.withdrawn_by is not distinct from v_me,
               'restored_at', w.restored_at, 'restore_reason', w.restore_reason,
               'pairing_status', gp.status) order by w.withdrawn_at desc), '[]')
      from private.catalog_pairing_withdrawals w
      join public.platforms p on p.id = w.platform_id
      left join public.game_platforms gp on gp.game_id = w.game_id and gp.platform_id = w.platform_id
      where w.game_id = p_game),
    'exclusions', (
      select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'id', e.id, 'excluded_at', e.excluded_at, 'reason', e.staff_reason, 'evidence', e.evidence,
               'previous_status', e.previous_status, 'pairings', pg_catalog.jsonb_array_length(e.pairings),
               'wishlist_entries', e.wishlist_entries, 'private_matches', e.private_matches,
               'by_you', e.excluded_by = v_me, 'version', e.version,
               'restored_at', e.restored_at, 'restore_reason', e.restore_reason) order by e.id desc), '[]')
      from private.catalog_game_exclusions e
      where e.game_id = p_game));
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Record history: the new actions, and the pairing withdrawal actions (which were missing)
-- ---------------------------------------------------------------------------

create or replace function private.history_actions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'catalog_record_created', 'catalog_record_updated', 'catalog_record_verified', 'catalog_record_published',
    'catalog_field_locked', 'catalog_field_unlocked', 'catalog_record_withdrawn', 'catalog_review_queued',
    'catalog_review_resolved', 'catalog_alias_added', 'catalog_alias_removed',
    'catalog_submission_created', 'catalog_submission_updated', 'catalog_submission_withdrawn',
    'catalog_submission_resubmitted', 'catalog_submission_review_started', 'catalog_submission_approved',
    'catalog_submission_changes_requested', 'catalog_submission_rejected',
    'catalog_release_excluded', 'catalog_exclusion_restored', 'catalog_release_merged',
    'catalog_source_confirmed', 'catalog_source_rejected',
    'catalog_pairing_withdrawn', 'catalog_pairing_restored',
    'catalog_game_excluded', 'catalog_game_exclusion_restored', 'catalog_relation_removed'
  ]
$$;

-- ---------------------------------------------------------------------------
-- 8. Grants
-- ---------------------------------------------------------------------------

revoke all on function private.guard_game_exclusion(), private.game_exclusion_plan(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.get_game_exclusion_preview(uuid), public.exclude_game(uuid, text, text, text, boolean),
  public.restore_game_exclusion(uuid, integer, text), public.remove_game_relation(uuid, uuid, public.game_relation_type, text),
  public.get_game_corrections(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.get_game_exclusion_preview(uuid), public.exclude_game(uuid, text, text, text, boolean),
  public.restore_game_exclusion(uuid, integer, text), public.remove_game_relation(uuid, uuid, public.game_relation_type, text),
  public.get_game_corrections(uuid)
  to authenticated;
