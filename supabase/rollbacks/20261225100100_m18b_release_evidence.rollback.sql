-- Rollback of 20261225100100_m18b_release_evidence: puts back set_my_copy_identity and
-- private.release_link_problem as 20261202100000 (M12a) and 20261224100000 (4B-1) left them,
-- then removes the evidence functions, helpers and table.
--
-- Recorded evidence and its decisions are lost with the table (their audit rows stay). No copy
-- is changed. The four audit actions of 20261225100000 stay: enum values can't be dropped, and
-- unused ones are harmless. Run it in one transaction (psql -1); then remove the migration's row
-- from supabase_migrations.schema_migrations if the migration is to be applied again.

-- set_my_copy_identity as M12a defined it (20261202100000, section 7), verbatim.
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

  -- The identity asked for, checked for shape before anything is locked.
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

  -- Games, then releases, then the copy.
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

  -- The target first (as relink_my_copy always did), then its platform.
  if v_release is not null then
    select * into v_target_release from public.releases r where r.id = v_release;
    if not found or not (v_target_release.status = 'published'
                         or (v_target_release.submitted_by is not null and v_target_release.submitted_by = v_me
                             and v_target_release.status in ('unverified', 'under_review', 'rejected'))) then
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

  if (v_item.release_id, v_item.claimed_game_id, v_item.claimed_platform_id, v_item.claimed_region_code, v_item.claimed_edition_kind, v_item.claimed_edition_name)
     is not distinct from
     (v_release, v_game, case when v_release is null then v_platform end, v_region, v_kind, v_name) then
    return pg_catalog.jsonb_build_object('changed', false, 'identity', case when v_item.release_id is null then 'claim' else 'release' end,
      'release_id', v_item.release_id, 'record_status', v_item.record_status);
  end if;

  -- Marks this change as the owner's for the history trigger, for this copy only.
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

create or replace function private.release_link_problem(p_release public.releases)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_release.id is null then 'missing'
    when p_release.status <> 'published' or p_release.merged_into_id is not null then 'not published'
    when p_release.verified_at is null then 'not verified'
    when not exists (select 1 from public.games g where g.id = p_release.game_id and g.status = 'published' and g.merged_into_id is null) then 'game not published'
    when not exists (select 1 from public.game_platforms gp where gp.game_id = p_release.game_id and gp.platform_id = p_release.platform_id and gp.status = 'published') then 'pairing not published'
  end
$$;

drop function if exists public.withdraw_release_evidence(uuid, text);
drop function if exists public.reject_release_evidence(uuid, text);
drop function if exists public.accept_release_evidence(uuid, bigint, text);
drop function if exists public.record_release_evidence(uuid, bigint, text, text, text, uuid, text);
drop function if exists private.evidence_independence_problem(uuid, public.releases, private.release_physical_evidence);
drop function if exists private.release_identity_problem(public.releases);
drop function if exists private.release_evidence_current(public.releases);
drop table if exists private.release_physical_evidence;
