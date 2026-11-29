-- Rollback of 20261226100000_m18b_identity_safety: puts back publish_release, guard_submitted_record,
-- get_release_picker and the two copy triggers as they were before it (verbatim below), lets clients
-- call set_my_copy_identity and relink_my_copy again, and removes move_my_copy, set_my_copy_claim, get_my_move_target and
-- the two helpers. No copy, release or evidence row is changed. Run it in one transaction (psql -1);
-- then remove the migration's row from supabase_migrations.schema_migrations to apply it again.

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
  update public.releases r set status = 'published', submitted_by = null where r.id = p_release;

  perform private.record_catalog_audit(v_me, 'catalog_record_published', 'release', p_release, v_reason,
    pg_catalog.jsonb_build_object('game_id', v_release.game_id, 'platform_id', v_release.platform_id, 'revision', v_release.revision) || private.provenance_note('release', p_release));
  return true;
end;
$function$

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
$function$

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
$function$

CREATE OR REPLACE FUNCTION private.check_new_copy_release()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform 1 from public.profiles p where p.id = new.owner_id for key share;
  if new.release_id is not null then
    perform private.lock_usable_release(new.release_id, new.owner_id);
  else
    perform private.lock_claimable_game(new.claimed_game_id, new.claimed_platform_id);
  end if;
  return new;
end;
$function$

CREATE OR REPLACE FUNCTION private.check_moved_copy_release()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.release_id is not null then
    perform private.lock_usable_release(new.release_id, new.owner_id);
  else
    perform private.lock_claimable_game(new.claimed_game_id, new.claimed_platform_id);
  end if;
  return new;
end;
$function$

grant execute on function public.set_my_copy_identity(uuid, jsonb) to authenticated;
grant execute on function public.relink_my_copy(uuid, uuid) to authenticated;
drop function if exists public.move_my_copy(uuid, uuid, jsonb, bigint, boolean);
drop function if exists public.set_my_copy_claim(uuid, jsonb, jsonb);
drop function if exists public.get_my_move_target(uuid, uuid);
drop function if exists private.lock_assignable_release(uuid);
drop function if exists private.client_session();
