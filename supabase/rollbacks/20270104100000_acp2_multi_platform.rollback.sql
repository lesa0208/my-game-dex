-- Rollback of 20270104100000_acp2_multi_platform.sql (forward). Restores policy acp-1: its two
-- functions exactly as 20270103100100 created them, the ten platforms it covered, and the format
-- table as it was. It refuses while any record was published under acp-2: those decisions are the
-- record of why the records are public (withdraw or exclude them with the existing tools first,
-- or keep this migration). Held acp-2 decisions stay, as the history of what was assessed.
do $$
begin
  if exists (select 1 from private.auto_publication_decisions where policy_version = 'acp-2' and decision = 'published') then
    raise exception 'records were published by policy acp-2; keep this migration';
  end if;
end $$;

-- The platforms acp-1 didn't cover, and the NES as acp-1 left it.
delete from private.auto_publication_platforms ap using public.platforms p
where p.id = ap.platform_id and p.slug not in ('snes', 'nes', 'famicom-disk-system', 'playstation', 'mega-drive', 'nintendo-64',
  'game-boy', 'game-boy-color', 'game-boy-advance', 'playstation-2');
update private.auto_publication_platforms ap set source_aliases = '{}', inference_excluded_media = '{}', inferred_dated_release = false,
  inference_excluded_platforms = '{}', inference_excluded_windows = '[]'
from public.platforms p where p.id = ap.platform_id and p.slug = 'nes';
alter table private.auto_publication_platforms
  drop constraint auto_publication_platforms_inference_rule_check,
  drop constraint auto_publication_platforms_inference_media_check,
  drop column inference_excluded_media,
  drop column explicit_evidence_rule,
  drop column source_aliases;

-- The formats: acp-1's single-platform column, and the Nintendo optical disc's old value.
alter table private.catalog_distribution_formats drop constraint catalog_distribution_formats_specific_to_check;
delete from private.catalog_distribution_formats where format_qid in ('Q1199815', 'Q55217730', 'Q55217733', 'Q55218324', 'Q134572178',
  'Q16382971', 'Q55219687', 'Q17042647', 'Q74029044', 'Q841117', 'Q22017277', 'Q105612376', 'Q55215820', 'Q19953724', 'Q114630183',
  'Q114630268', 'Q7189615', 'Q2014637', 'Q170073', 'Q1102629', 'Q337535', 'Q744171', 'Q17009126', 'Q1224889');
alter table private.catalog_distribution_formats
  alter column specific_to type text using case when format_qid = 'Q2270470' then 'nintendo-optical-disc' else specific_to[1] end;
alter table private.catalog_distribution_formats add constraint catalog_distribution_formats_specific_to_check
  check (specific_to ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- Policy acp-1's functions, as 20270103100100 created them.
create or replace function private.auto_publication_check_policy(p_policy text, p_evidence text[])
returns void
language plpgsql
immutable
set search_path to ''
as $$
begin
  if p_policy is distinct from 'acp-1' then
    raise exception 'policy unknown' using errcode = '22023';
  end if;
  if p_evidence is null or pg_catalog.cardinality(p_evidence) = 0
     or exists (select 1 from pg_catalog.unnest(p_evidence) e where e is null or e not in ('explicit_physical_format', 'dated_market_release')) then
    raise exception 'invalid changes' using errcode = '22023';
  end if;
end;
$$;

create or replace function private.auto_publication_assess(p_run uuid, p_policy text, p_evidence text[])
returns table (
  provider_record_id uuid,
  external_id text,
  game_id uuid,
  platform_id uuid,
  game_status text,
  pairing_status text,
  eligible boolean,
  evidence_category text,
  evidence jsonb,
  reasons text[]
)
language plpgsql
stable
set search_path to ''
as $$
declare
  v_run private.import_runs;
  v_platform private.auto_publication_platforms;
  r private.provider_records;
  v_game public.games;
  v_pair public.game_platforms;
  s jsonb;
  d jsonb;
  f private.catalog_distribution_formats;
  v_reasons text[];
  v_flag text;
  v_problem text;
  v_any_physical jsonb;
  v_any_digital boolean;
  v_unclassified boolean;
  v_dated jsonb;
  v_dated_clean jsonb;
  v_links text[];
  v_keys text[];
  v_compacts text[];
  v_main text;
  v_ids text[];
  v_id text;
  v_title_map jsonb;
  v_compact_map jsonb;
  v_main_map jsonb;
  v_external_map jsonb;
  v_category text;
  v_evidence jsonb;
  v_applies boolean;
  v_slug text;
begin
  perform private.auto_publication_check_policy(p_policy, p_evidence);
  select * into v_run from private.import_runs ir where ir.id = p_run;
  if not found then
    raise exception 'run unavailable' using errcode = 'P0001';
  end if;
  if v_run.status <> 'completed' then
    raise exception 'run not completed' using errcode = 'P0001';
  end if;
  if v_run.provider_code <> 'wikidata' then
    raise exception 'provider not supported' using errcode = 'P0001';
  end if;
  select * into v_platform from private.auto_publication_platforms ap where ap.platform_id = v_run.platform_id;
  if not found then
    raise exception 'platform not supported' using errcode = 'P0001';
  end if;
  perform private.require_publication_rights(v_run.provider_code, v_run.terms_sha256);
  select p.slug into v_slug from public.platforms p where p.id = v_run.platform_id;

  -- The platform's active games by key, built once: title key, compact key and main-title key.
  select coalesce(pg_catalog.jsonb_object_agg(k, ids), '{}') into v_title_map from (
    select tk.title_key as k, pg_catalog.jsonb_agg(distinct tk.game_id) as ids
    from private.game_title_keys tk
    join public.games h on h.id = tk.game_id and h.status not in ('merged', 'excluded', 'rejected')
    join public.game_platforms hp on hp.game_id = h.id and hp.platform_id = v_run.platform_id and hp.status not in ('excluded', 'rejected')
    where not private.import_private_game(h)
    group by tk.title_key) x;
  select coalesce(pg_catalog.jsonb_object_agg(k, ids), '{}') into v_compact_map from (
    select tk.compact_key as k, pg_catalog.jsonb_agg(distinct tk.game_id) as ids
    from private.game_title_keys tk
    join public.games h on h.id = tk.game_id and h.status not in ('merged', 'excluded', 'rejected')
    join public.game_platforms hp on hp.game_id = h.id and hp.platform_id = v_run.platform_id and hp.status not in ('excluded', 'rejected')
    where tk.compact_key is not null and tk.compact_key <> '' and not private.import_private_game(h)
    group by tk.compact_key) x;
  select coalesce(pg_catalog.jsonb_object_agg(k, ids), '{}') into v_main_map from (
    select private.import_main_title_key(h.title) as k, pg_catalog.jsonb_agg(distinct h.id) as ids
    from public.games h
    join public.game_platforms hp on hp.game_id = h.id and hp.platform_id = v_run.platform_id and hp.status not in ('excluded', 'rejected')
    where h.status not in ('merged', 'excluded', 'rejected') and private.import_main_title_key(h.title) is not null and not private.import_private_game(h)
    group by 1) x;
  -- Every active game's IGDB and MobyGames ids, from Wikidata's records and IGDB's own.
  select coalesce(pg_catalog.jsonb_object_agg(k, ids), '{}') into v_external_map from (
    select k, pg_catalog.jsonb_agg(distinct g) as ids from (
      select 'igdb:' || i as k, pr.matched_game_id as g
      from private.provider_records pr, pg_catalog.jsonb_array_elements_text(coalesce(pr.payload #> '{source,external_ids,igdb}', '[]')) i
      where pr.provider_code = 'wikidata' and pr.matched_game_id is not null
      union
      select 'mobygames:' || m, pr.matched_game_id
      from private.provider_records pr, pg_catalog.jsonb_array_elements_text(coalesce(pr.payload #> '{source,external_ids,mobygames}', '[]')) m
      where pr.provider_code = 'wikidata' and pr.matched_game_id is not null
      union
      select 'igdb:' || (pr.payload ->> 'slug'), pr.matched_game_id
      from private.provider_records pr
      where pr.provider_code = 'igdb' and pr.matched_game_id is not null and pr.payload ->> 'slug' is not null
    ) e
    join public.games h on h.id = e.g and h.status not in ('merged', 'excluded', 'rejected')
    group by k) x;

  for r in
    select pr.* from private.import_run_records rr
    join private.provider_records pr on pr.id = rr.provider_record_id
    where rr.import_run_id = p_run and pr.entity_type = 'game'
    order by rr.position
  loop
    v_reasons := '{}';
    v_category := null;
    v_evidence := null;
    v_game := null;
    v_pair := null;
    s := r.payload -> 'source';

    -- The record.
    if r.status = 'ignored' then
      v_reasons := v_reasons || 'ignored_at_staging'::text;
    end if;
    if r.review_reason is not null then
      v_reasons := v_reasons || ('held_at_staging' || coalesce(': ' || pg_catalog.substring(r.review_reason, '^Editorial hold \(([^)]+)\)'), ''));
    end if;
    if r.status not in ('promoted', 'matched') or r.matched_game_id is null then
      v_reasons := v_reasons || 'not_applied'::text;
    end if;
    foreach v_problem in array private.review_risk_problems(r) loop
      v_reasons := v_reasons || ('risk_assessment: ' || v_problem);
    end loop;
    if pg_catalog.jsonb_typeof(r.payload #> '{risk_assessment,flags}') = 'array' then
      for v_flag in select pg_catalog.jsonb_array_elements_text(r.payload #> '{risk_assessment,flags}') loop
        if private.review_flag_kind(v_flag) is distinct from 'info' then
          v_reasons := v_reasons || ('flag: ' || v_flag);
        end if;
      end loop;
    end if;
    if pg_catalog.jsonb_typeof(r.payload #> '{risk_assessment,critical}') = 'array' then
      for v_flag in select pg_catalog.jsonb_array_elements_text(r.payload #> '{risk_assessment,critical}') loop
        v_reasons := v_reasons || ('critical: ' || v_flag);
      end loop;
    end if;

    -- Re-derived from the stored source, whatever the assessment says.
    v_any_physical := null;
    v_any_digital := false;
    v_unclassified := false;
    v_dated := null;
    v_dated_clean := null;
    if pg_catalog.jsonb_typeof(s) is distinct from 'object' then
      v_reasons := v_reasons || 'source_missing'::text;
    else
      if not coalesce(s -> 'instance_of' ? 'Q7889', false) then
        v_reasons := v_reasons || 'source_not_video_game'::text;
      elsif pg_catalog.jsonb_array_length(s -> 'instance_of') > 1 then
        v_reasons := v_reasons || 'source_other_type'::text;
      end if;
      if not coalesce(s -> 'platforms' ? v_platform.wikidata_qid, false) then
        v_reasons := v_reasons || 'source_platform_missing'::text;
      end if;
      if s ->> 'label_language' is distinct from 'en' then
        v_reasons := v_reasons || 'title_not_english_label'::text;
      end if;
      if coalesce(r.payload ->> 'first_release_precision', '') not in ('day', 'month') then
        v_reasons := v_reasons || 'release_date_imprecise'::text;
      end if;
      if pg_catalog.jsonb_array_length(coalesce(s #> '{external_ids,igdb}', '[]')) > 1
         or pg_catalog.jsonb_array_length(coalesce(s #> '{external_ids,mobygames}', '[]')) > 1 then
        v_reasons := v_reasons || 'external_ids_multiple'::text;
      end if;
      if s #>> '{platform_first_release,value}' is not null
         and ((s #>> '{platform_first_release,value}') < v_platform.retail_start::text or (s #>> '{platform_first_release,value}') > v_platform.retail_end::text) then
        v_reasons := v_reasons || 'platform_date_outside_era'::text;
      end if;
      for d in select * from pg_catalog.jsonb_array_elements(coalesce(s -> 'distribution', '[]')) loop
        select * into f from private.catalog_distribution_formats cf where cf.format_qid = d ->> 'format';
        if not found then
          v_unclassified := true;
          continue;
        end if;
        v_applies := pg_catalog.jsonb_array_length(coalesce(d -> 'platforms', '[]')) = 0 or coalesce(d -> 'platforms' ? v_platform.wikidata_qid, false);
        if v_applies and f.class = 'physical' and (f.media = any (v_platform.media) or f.media = 'unspecified')
           and (f.specific_to is null or f.specific_to = v_slug) and v_any_physical is null then
          v_any_physical := pg_catalog.jsonb_build_object('format', f.format_qid, 'format_label', f.label, 'medium', f.media,
            'stated_for', case when pg_catalog.jsonb_array_length(coalesce(d -> 'platforms', '[]')) = 0 then 'no platform in particular' else 'this platform' end);
        end if;
        if v_applies and f.class = 'non_physical' then
          v_any_digital := true;
        end if;
      end loop;
      if v_unclassified then
        v_reasons := v_reasons || 'distribution_format_unclassified'::text;
      end if;
      select pg_catalog.jsonb_build_object('date', x ->> 'value', 'precision', x ->> 'precision', 'places', x -> 'places') into v_dated
      from pg_catalog.jsonb_array_elements(coalesce(s -> 'release_dates', '[]')) x
      where coalesce(x -> 'platforms' ? v_platform.wikidata_qid, false)
        and pg_catalog.jsonb_array_length(coalesce(x -> 'places', '[]')) > 0
        and x ->> 'precision' in ('day', 'month')
        and (x ->> 'value') between v_platform.retail_start::text and v_platform.retail_end::text
      order by x ->> 'value'
      limit 1;
      select pg_catalog.jsonb_build_object('date', x ->> 'value', 'precision', x ->> 'precision', 'places', x -> 'places') into v_dated_clean
      from pg_catalog.jsonb_array_elements(coalesce(s -> 'release_dates', '[]')) x
      where coalesce(x -> 'platforms' ? v_platform.wikidata_qid, false)
        and pg_catalog.jsonb_array_length(coalesce(x -> 'places', '[]')) > 0
        and x ->> 'precision' in ('day', 'month')
        and (x ->> 'value') between v_platform.retail_start::text and v_platform.retail_end::text
        and exists (
          select 1 from pg_catalog.jsonb_array_elements_text(x -> 'places') pl
          where not exists (select 1 from pg_catalog.jsonb_array_elements(v_platform.inference_excluded_windows) w
                            where w ->> 'place' = pl and (x ->> 'value') >= (w ->> 'from')))
      order by x ->> 'value'
      limit 1;
    end if;

    -- The identity and the pairing.
    if r.matched_game_id is not null then
      select * into v_game from public.games g where g.id = r.matched_game_id;
      select * into v_pair from public.game_platforms gp where gp.game_id = r.matched_game_id and gp.platform_id = v_run.platform_id;
      if v_game.id is null or v_game.status in ('merged', 'excluded', 'rejected') or private.import_private_game(v_game) then
        v_reasons := v_reasons || 'game_unavailable'::text;
      else
        select coalesce(pg_catalog.array_agg(x.external_id order by x.external_id), '{}') into v_links
        from private.external_references x where x.game_id = v_game.id and x.provider_code = 'wikidata';
        if v_links is distinct from array[r.external_id] then
          v_reasons := v_reasons || 'wikidata_link_conflict'::text;
        end if;
        if v_game.status <> 'published' and not exists (select 1 from private.catalog_record_origins o where o.game_id = v_game.id and o.origin = 'import') then
          v_reasons := v_reasons || 'game_origin_not_import'::text;
        end if;
        if exists (select 1 from public.catalog_change_requests c where c.game_id = v_game.id and c.status in ('open', 'in_review', 'changes_requested')) then
          v_reasons := v_reasons || 'change_request_open'::text;
        end if;

        -- Duplicates: another active game on the platform with a shared key, whatever its Wikidata id.
        select coalesce(pg_catalog.array_agg(distinct tk.title_key), '{}'), coalesce(pg_catalog.array_agg(distinct tk.compact_key) filter (where tk.compact_key <> ''), '{}')
          into v_keys, v_compacts
        from private.game_title_keys tk where tk.game_id = v_game.id;
        v_main := private.import_main_title_key(v_game.title);
        if exists (select 1 from pg_catalog.unnest(v_keys) k, pg_catalog.jsonb_array_elements_text(coalesce(v_title_map -> k, '[]')) h where h <> v_game.id::text)
           or exists (select 1 from pg_catalog.unnest(v_compacts) k, pg_catalog.jsonb_array_elements_text(coalesce(v_compact_map -> k, '[]')) h where h <> v_game.id::text)
           or exists (select 1 from pg_catalog.unnest(v_keys) k, pg_catalog.jsonb_array_elements_text(coalesce(v_main_map -> k, '[]')) h where h <> v_game.id::text)
           or (v_main is not null and exists (select 1 from pg_catalog.jsonb_array_elements_text(coalesce(v_title_map -> v_main, '[]')) h where h <> v_game.id::text)) then
          v_reasons := v_reasons || 'duplicate_candidate_same_platform'::text;
        end if;
        v_ids := array(
          select 'igdb:' || i from pg_catalog.jsonb_array_elements_text(coalesce(s #> '{external_ids,igdb}', '[]')) i
          union select 'mobygames:' || m from pg_catalog.jsonb_array_elements_text(coalesce(s #> '{external_ids,mobygames}', '[]')) m);
        foreach v_id in array v_ids loop
          if exists (select 1 from pg_catalog.jsonb_array_elements_text(coalesce(v_external_map -> v_id, '[]')) h where h <> v_game.id::text) then
            v_reasons := v_reasons || 'external_id_shared'::text;
            exit;
          end if;
        end loop;
      end if;
      if v_pair.game_id is null then
        v_reasons := v_reasons || 'pairing_missing'::text;
      elsif v_pair.status in ('excluded', 'rejected') then
        v_reasons := v_reasons || 'pairing_unavailable'::text;
      end if;
    end if;

    -- Physical existence on this platform.
    if v_any_physical is not null then
      v_category := 'explicit_physical_format';
      v_evidence := v_any_physical;
    elsif v_any_digital then
      v_reasons := v_reasons || 'physical_evidence_conflicting'::text;
    elsif v_dated is not null then
      -- Inferred existence: only where enabled, and never across a known non-retail distribution.
      if not v_platform.inferred_dated_release then
        v_reasons := v_reasons || 'inferred_evidence_not_permitted_on_platform'::text;
      elsif exists (select 1 from pg_catalog.jsonb_array_elements_text(coalesce(s -> 'platforms', '[]')) pl where pl = any (v_platform.inference_excluded_platforms)) then
        v_reasons := v_reasons || 'inferred_evidence_excluded: broadcast platform stated'::text;
      elsif coalesce(r.payload ->> 'first_release_date', '') < v_platform.retail_start::text then
        v_reasons := v_reasons || 'inferred_evidence_excluded: first released before the platform'::text;
      elsif v_dated_clean is null then
        v_reasons := v_reasons || 'inferred_evidence_excluded: download service period'::text;
      else
        v_category := 'dated_market_release';
        v_evidence := v_dated_clean;
      end if;
    else
      v_reasons := v_reasons || 'physical_evidence_missing'::text;
    end if;
    if v_category is not null and not (v_category = any (p_evidence)) then
      v_reasons := v_reasons || ('evidence_category_not_enabled: ' || v_category);
    end if;

    provider_record_id := r.id;
    external_id := r.external_id;
    game_id := r.matched_game_id;
    platform_id := v_run.platform_id;
    game_status := v_game.status::text;
    pairing_status := v_pair.status::text;
    reasons := array(select distinct x from pg_catalog.unnest(v_reasons) x order by x);
    eligible := pg_catalog.cardinality(v_reasons) = 0 and v_category is not null;
    evidence_category := v_category;
    evidence := case when v_evidence is null then null
      else v_evidence || pg_catalog.jsonb_build_object('category', v_category,
        'physical_existence', case v_category when 'explicit_physical_format' then 'explicit' else 'inferred' end) end;
    return next;
  end loop;
end;
$$;

revoke all on function private.auto_publication_check_policy(text, text[]) from public, anon, authenticated, service_role, catalog_importer;
revoke all on function private.auto_publication_assess(uuid, text, text[]) from public, anon, authenticated, service_role, catalog_importer;
