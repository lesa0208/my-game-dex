-- ACP-2: the automated publication policy for every canonical platform (approved by the product
-- owner, 2026-12-02). Policy version acp-2 replaces acp-1; earlier decisions keep their version.
--
-- What this changes (docs/architecture/automated-publication-acp1.md, "ACP-2"):
--   1. Distribution formats: the physical and digital formats the other platforms' items state, by
--      their Wikidata labels (the same table as scripts/wikidata-entities.mjs), and a platform-specific
--      format now names the platforms it is made for as a list: the Nintendo optical disc is the
--      GameCube's and the Wii's (it named no platform, so it was never evidence anywhere).
--   2. Platforms: every other canonical platform, with its Wikidata item, physical media and retail
--      era (PLATFORM_ERAS, PLATFORM_MEDIA), and three settings:
--        source_aliases           regional Wikidata items read as this platform: the Family Computer
--                                 (Q491640) is the NES. An alias never establishes a physical release.
--        explicit_evidence_rule   'applicable_statement' (acp-1's rule) or, on platforms with
--                                 substantial digital distribution, 'platform_qualified_or_unambiguous'.
--        inference_excluded_media physical media whose statement rules inference out (the NES: a
--                                 floppy disk, the Famicom Disk System's medium).
--   3. The NES: inferred physical existence (dated_market_release) enabled, by the product owner's
--      decision, never for an item that states the Famicom Disk System anywhere (as a platform or
--      as a statement's platform) or a floppy disk format that may apply to it.
--   4. The policy (private.auto_publication_assess), acp-2. Every acp-1 rule holds, and:
--       - a statement about the platform may name it or one of its aliases;
--       - an unqualified physical statement of a format made for several platforms (the Nintendo
--         optical disc, the Nintendo Game Card) counts only when the item states just one of them;
--         otherwise it is ambiguous, never evidence for each;
--       - on a 'platform_qualified_or_unambiguous' platform, a generic physical format counts only
--         when stated for this platform, or when the item states no other platform and no digital
--         format that may apply. An unqualified statement on a multi-platform item is ambiguous;
--       - a game whose first or platform release date is still in the future is held;
--       - inference also stops at an excluded medium, and at an excluded platform named in any
--         statement's qualifiers.
--      Reasons added: physical_evidence_ambiguous, release_date_in_future,
--      "inferred_evidence_excluded: excluded platform stated" (was "... broadcast platform stated")
--      and "inferred_evidence_excluded: excluded medium stated".
-- Unchanged: publication (auto_publish_import_run), who can run it, the decisions table, the
-- editorial workflow, collectors' data. Neither evidence category creates a physical release.
-- Rollback: supabase/rollbacks/20270104100000_acp2_multi_platform.rollback.sql.

-- 1. Distribution formats.
insert into private.catalog_distribution_formats (format_qid, label, class, media) values
  ('Q1199815', 'Nintendo Game Card', 'physical', 'cartridge'),
  ('Q55217730', 'Nintendo DS Game Card', 'physical', 'cartridge'),
  ('Q55217733', 'Nintendo 3DS Game Card', 'physical', 'cartridge'),
  ('Q55218324', 'Nintendo Switch game card', 'physical', 'cartridge'),
  ('Q134572178', 'Nintendo Switch 2 game card', 'physical', 'cartridge'),
  ('Q16382971', 'PlayStation Vita card', 'physical', 'cartridge'),
  ('Q55219687', 'Nintendo Game Boy Advance Game Pak', 'physical', 'cartridge'),
  ('Q17042647', 'Nintendo Entertainment System Game Pak', 'physical', 'cartridge'),
  ('Q74029044', 'Sega Game Gear cartridge', 'physical', 'cartridge'),
  ('Q841117', 'Sega Card', 'physical', 'cartridge'),
  ('Q22017277', 'video game cartridge', 'physical', 'cartridge'),
  ('Q105612376', 'disk card', 'physical', 'floppy_disk'),
  ('Q55215820', 'Nintendo Wii U Disc', 'physical', 'optical_disc'),
  ('Q19953724', 'Ultra HD Blu-ray', 'physical', 'optical_disc'),
  ('Q114630183', 'Xbox 360 game media', 'physical', 'optical_disc'),
  ('Q114630268', 'Xbox game media', 'physical', 'optical_disc'),
  ('Q7189615', 'physical media', 'physical', 'unspecified'),
  ('Q2014637', 'WiiWare', 'non_physical', 'digital'),
  ('Q170073', 'Xbox Network', 'non_physical', 'digital'),
  ('Q1102629', 'cloud gaming', 'non_physical', 'digital'),
  ('Q337535', 'Steam', 'non_physical', 'digital'),
  ('Q744171', 'OnLive', 'non_physical', 'digital'),
  ('Q17009126', 'digital distribution of video games', 'non_physical', 'digital'),
  ('Q1224889', 'digital edition', 'non_physical', 'digital');

-- A platform-specific format names its platforms as a list.
alter table private.catalog_distribution_formats drop constraint catalog_distribution_formats_specific_to_check;
alter table private.catalog_distribution_formats
  alter column specific_to type text[] using case when specific_to is null then null else array[specific_to] end;
alter table private.catalog_distribution_formats add constraint catalog_distribution_formats_specific_to_check
  check (specific_to is null or (cardinality(specific_to) between 1 and 8
         and pg_catalog.array_to_string(specific_to, ',') ~ '^[a-z0-9]+(-[a-z0-9]+)*(,[a-z0-9]+(-[a-z0-9]+)*)*$'));

update private.catalog_distribution_formats f set specific_to = v.slugs
from (values
  -- GameCube and Wii discs alike: a shared format, evidence for one of them only when the item
  -- states just one, or the statement names the platform.
  ('Q2270470', array['gamecube', 'wii']),
  ('Q1199815', array['nintendo-ds', 'nintendo-3ds', 'nintendo-switch', 'nintendo-switch-2']),
  ('Q55217730', array['nintendo-ds']),
  ('Q55217733', array['nintendo-3ds']),
  ('Q55218324', array['nintendo-switch']),
  ('Q134572178', array['nintendo-switch-2']),
  ('Q16382971', array['playstation-vita']),
  ('Q55219687', array['game-boy-advance']),
  ('Q17042647', array['nes']),
  ('Q74029044', array['game-gear']),
  ('Q841117', array['master-system', 'sg-1000']),
  ('Q105612376', array['famicom-disk-system']),
  ('Q55215820', array['wii-u']),
  ('Q114630183', array['xbox-360']),
  ('Q114630268', array['xbox'])
) as v (qid, slugs)
where f.format_qid = v.qid;

-- 2. The platforms.
alter table private.auto_publication_platforms
  add column source_aliases text[] not null default '{}'
    check (pg_catalog.array_to_string(source_aliases, ',') ~ '^(Q[0-9]+(,Q[0-9]+)*)?$'),
  add column explicit_evidence_rule text not null default 'applicable_statement'
    check (explicit_evidence_rule in ('applicable_statement', 'platform_qualified_or_unambiguous')),
  add column inference_excluded_media text[] not null default '{}',
  add constraint auto_publication_platforms_inference_media_check check (inferred_dated_release or cardinality(inference_excluded_media) = 0),
  -- Inference never where even explicit statements need qualifying.
  add constraint auto_publication_platforms_inference_rule_check check (not (inferred_dated_release and explicit_evidence_rule = 'platform_qualified_or_unambiguous'));

insert into private.auto_publication_platforms (platform_id, wikidata_qid, media, retail_start, retail_end)
select p.id, v.qid, v.media, v.retail_start, v.retail_end
from (values
  ('master-system', 'Q209868', array['cartridge', 'rom_unspecified'], date '1985-10-20', date '1998-12-31'),
  ('game-gear', 'Q751719', array['cartridge', 'rom_unspecified'], date '1990-10-06', date '1997-12-31'),
  ('sg-1000', 'Q1136956', array['cartridge', 'rom_unspecified'], date '1983-07-15', date '1987-12-31'),
  ('sega-32x', 'Q1063978', array['cartridge', 'rom_unspecified'], date '1994-11-21', date '1996-12-31'),
  ('pc-engine', 'Q1057377', array['cartridge', 'rom_unspecified'], date '1987-10-30', date '1999-12-31'),
  ('supergrafx', 'Q202375', array['cartridge', 'rom_unspecified'], date '1989-12-08', date '1991-12-31'),
  ('atari-2600', 'Q206261', array['cartridge', 'rom_unspecified'], date '1977-09-11', date '1992-12-31'),
  ('atari-5200', 'Q743222', array['cartridge', 'rom_unspecified'], date '1982-11-01', date '1986-12-31'),
  ('atari-7800', 'Q753600', array['cartridge', 'rom_unspecified'], date '1986-05-01', date '1992-12-31'),
  ('atari-lynx', 'Q753657', array['cartridge', 'rom_unspecified'], date '1989-09-01', date '1996-12-31'),
  ('atari-jaguar', 'Q650601', array['cartridge', 'rom_unspecified'], date '1993-11-23', date '1998-12-31'),
  ('neo-geo-aes', 'Q64428080', array['cartridge', 'rom_unspecified'], date '1990-07-01', date '2004-12-31'),
  ('neo-geo-mvs', 'Q3338058', array['cartridge', 'rom_unspecified'], date '1990-01-31', date '2004-12-31'),
  ('neo-geo-pocket', 'Q939881', array['cartridge', 'rom_unspecified'], date '1998-10-28', date '2000-12-31'),
  ('neo-geo-pocket-color', 'Q1977455', array['cartridge', 'rom_unspecified'], date '1999-03-16', date '2001-12-31'),
  ('colecovision', 'Q1046862', array['cartridge', 'rom_unspecified'], date '1982-08-01', date '1986-12-31'),
  ('intellivision', 'Q1061441', array['cartridge', 'rom_unspecified'], date '1979-01-01', date '1991-12-31'),
  ('channel-f', 'Q1053294', array['cartridge', 'rom_unspecified'], date '1976-11-01', date '1983-12-31'),
  ('odyssey-2', 'Q576932', array['cartridge', 'rom_unspecified'], date '1978-12-01', date '1984-12-31'),
  ('vectrex', 'Q767631', array['cartridge', 'rom_unspecified'], date '1982-11-01', date '1984-12-31'),
  ('virtual-boy', 'Q164651', array['cartridge', 'rom_unspecified'], date '1995-07-21', date '1996-12-31'),
  ('wonderswan', 'Q1065792', array['cartridge', 'rom_unspecified'], date '1999-03-04', date '2003-12-31'),
  ('wonderswan-color', 'Q1048035', array['cartridge', 'rom_unspecified'], date '2000-12-09', date '2003-12-31'),
  ('sega-saturn', 'Q200912', array['optical_disc'], date '1994-11-22', date '2000-12-31'),
  ('dreamcast', 'Q184198', array['optical_disc'], date '1998-11-27', date '2007-12-31'),
  ('gamecube', 'Q182172', array['optical_disc'], date '2001-09-14', date '2007-12-31'),
  ('3do', 'Q229429', array['optical_disc'], date '1993-10-04', date '1996-12-31'),
  ('cd-i', 'Q1023103', array['optical_disc'], date '1991-12-03', date '1998-12-31'),
  ('mega-cd', 'Q1047516', array['optical_disc'], date '1991-12-12', date '1997-12-31'),
  ('pc-engine-cd', 'Q10854461', array['optical_disc'], date '1988-12-04', date '1999-12-31'),
  ('pc-fx', 'Q1136902', array['optical_disc'], date '1994-12-23', date '1998-12-31'),
  ('neo-geo-cd', 'Q2703883', array['optical_disc'], date '1994-09-09', date '1999-12-31'),
  ('atari-jaguar-cd', 'Q2739670', array['optical_disc'], date '1995-09-21', date '1998-12-31'),
  ('nintendo-64dd', 'Q253044', array['magnetic_disk'], date '1999-12-01', date '2001-12-31'),
  ('xbox', 'Q132020', array['optical_disc'], date '2001-11-15', date '2008-12-31'),
  ('nintendo-ds', 'Q170323', array['cartridge', 'rom_unspecified'], date '2004-11-21', date '2014-12-31'),
  ('nintendo-3ds', 'Q203597', array['cartridge', 'rom_unspecified'], date '2011-02-26', date '2023-12-31'),
  ('playstation-portable', 'Q170325', array['optical_disc'], date '2004-12-12', date '2014-12-31'),
  ('playstation-vita', 'Q188808', array['cartridge', 'rom_unspecified'], date '2011-12-17', date '2019-12-31'),
  ('wii', 'Q8079', array['optical_disc'], date '2006-11-19', date '2017-12-31'),
  ('wii-u', 'Q56942', array['optical_disc'], date '2012-11-18', date '2019-12-31'),
  ('nintendo-switch', 'Q19610114', array['cartridge', 'rom_unspecified'], date '2017-03-03', date '2099-12-31'),
  ('nintendo-switch-2', 'Q122761124', array['cartridge', 'rom_unspecified'], date '2025-06-05', date '2099-12-31'),
  ('playstation-3', 'Q10683', array['optical_disc'], date '2006-11-11', date '2017-12-31'),
  ('playstation-4', 'Q5014725', array['optical_disc'], date '2013-11-15', date '2099-12-31'),
  ('playstation-5', 'Q63184502', array['optical_disc'], date '2020-11-12', date '2099-12-31'),
  ('xbox-360', 'Q48263', array['optical_disc'], date '2005-11-22', date '2016-12-31'),
  ('xbox-one', 'Q13361286', array['optical_disc'], date '2013-11-22', date '2099-12-31'),
  ('xbox-series', 'Q98973368', array['optical_disc'], date '2020-11-10', date '2099-12-31')
) as v (slug, qid, media, retail_start, retail_end)
join public.platforms p on p.slug = v.slug;

-- Substantial digital distribution (a full-game download store during the platform's life): an
-- explicit statement must name the platform, or be unambiguous. Applied by distribution, not era:
-- the original Xbox, the GameCube and the PlayStation 2 sold their games on discs alone.
update private.auto_publication_platforms ap set explicit_evidence_rule = 'platform_qualified_or_unambiguous'
from public.platforms p
where p.id = ap.platform_id
  and p.slug in ('nintendo-ds', 'nintendo-3ds', 'playstation-portable', 'playstation-vita', 'wii', 'wii-u', 'nintendo-switch',
                 'nintendo-switch-2', 'playstation-3', 'playstation-4', 'playstation-5', 'xbox-360', 'xbox-one', 'xbox-series');

-- 3. The NES: the Family Computer is its regional name, and inference is enabled with its safeguards.
update private.auto_publication_platforms ap set
  source_aliases = array['Q491640'],
  inferred_dated_release = true,
  inference_excluded_platforms = array['Q135321'],
  inference_excluded_media = array['floppy_disk']
from public.platforms p
where p.id = ap.platform_id and p.slug = 'nes';

-- 4. The policy, acp-2.
create or replace function private.auto_publication_check_policy(p_policy text, p_evidence text[])
returns void
language plpgsql
immutable
set search_path to ''
as $$
begin
  if p_policy is distinct from 'acp-2' then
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
  v_single jsonb;
  v_any_digital boolean;
  v_ambiguous boolean;
  v_unclassified boolean;
  v_other_media text[];
  v_qualified boolean;
  v_only_this boolean;
  v_stated text;
  v_n integer;
  v_qids text[];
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
  -- The platform's own item and its regional aliases: what a statement about this platform may name.
  v_qids := array[v_platform.wikidata_qid] || v_platform.source_aliases;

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
    v_single := null;
    v_any_digital := false;
    v_ambiguous := false;
    v_unclassified := false;
    v_other_media := '{}';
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
      if not coalesce(s -> 'platforms' ?| v_qids, false) then
        v_reasons := v_reasons || 'source_platform_missing'::text;
      end if;
      -- The item states no platform but this one (its own item or an alias).
      v_only_this := pg_catalog.jsonb_typeof(s -> 'platforms') = 'array'
        and not exists (select 1 from pg_catalog.jsonb_array_elements_text(s -> 'platforms') pl where pl <> all (v_qids));
      if s ->> 'label_language' is distinct from 'en' then
        v_reasons := v_reasons || 'title_not_english_label'::text;
      end if;
      if coalesce(r.payload ->> 'first_release_precision', '') not in ('day', 'month') then
        v_reasons := v_reasons || 'release_date_imprecise'::text;
      end if;
      if coalesce(r.payload ->> 'first_release_date', '') > current_date::text
         or coalesce(s #>> '{platform_first_release,value}', '') > current_date::text then
        v_reasons := v_reasons || 'release_date_in_future'::text;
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
        v_qualified := pg_catalog.jsonb_array_length(coalesce(d -> 'platforms', '[]')) > 0;
        v_applies := not v_qualified or coalesce(d -> 'platforms' ?| v_qids, false);
        if not v_applies then
          continue;
        end if;
        if f.class = 'non_physical' then
          v_any_digital := true;
          continue;
        end if;
        -- A physical medium this platform doesn't use: about another version, never evidence here.
        if f.media <> 'unspecified' and not (f.media = any (v_platform.media)) then
          v_other_media := v_other_media || f.media;
          continue;
        end if;
        -- A format made for other platforms (their Game Pak or disc) never counts here.
        if f.specific_to is not null and not (v_slug = any (f.specific_to)) then
          continue;
        end if;
        v_stated := null;
        if v_qualified then
          v_stated := 'this platform';
        elsif f.specific_to is not null then
          -- Unqualified, a format made for some platforms: unambiguous only when the item states one of them.
          select pg_catalog.count(distinct ap.platform_id)::integer into v_n
          from private.auto_publication_platforms ap
          join public.platforms p on p.id = ap.platform_id
          where p.slug = any (f.specific_to) and coalesce(s -> 'platforms' ?| (array[ap.wikidata_qid] || ap.source_aliases), false);
          if v_n = 1 then
            v_stated := 'no platform in particular (a format made for this platform alone among the item''s platforms)';
          else
            v_ambiguous := true;
          end if;
        elsif v_platform.explicit_evidence_rule = 'applicable_statement' then
          v_stated := 'no platform in particular';
        elsif v_only_this then
          -- Unambiguous only without a digital format that may apply (checked after every statement).
          if v_single is null then
            v_single := pg_catalog.jsonb_build_object('format', f.format_qid, 'format_label', f.label, 'medium', f.media,
              'stated_for', 'no platform in particular (the only platform the item states)');
          end if;
        else
          v_ambiguous := true;
        end if;
        if v_stated is not null and v_any_physical is null then
          v_any_physical := pg_catalog.jsonb_build_object('format', f.format_qid, 'format_label', f.label, 'medium', f.media, 'stated_for', v_stated);
        end if;
      end loop;
      if v_any_physical is null and v_single is not null and not v_any_digital then
        v_any_physical := v_single;
      end if;
      if v_unclassified then
        v_reasons := v_reasons || 'distribution_format_unclassified'::text;
      end if;
      select pg_catalog.jsonb_build_object('date', x ->> 'value', 'precision', x ->> 'precision', 'places', x -> 'places') into v_dated
      from pg_catalog.jsonb_array_elements(coalesce(s -> 'release_dates', '[]')) x
      where coalesce(x -> 'platforms' ?| v_qids, false)
        and pg_catalog.jsonb_array_length(coalesce(x -> 'places', '[]')) > 0
        and x ->> 'precision' in ('day', 'month')
        and (x ->> 'value') between v_platform.retail_start::text and v_platform.retail_end::text
      order by x ->> 'value'
      limit 1;
      select pg_catalog.jsonb_build_object('date', x ->> 'value', 'precision', x ->> 'precision', 'places', x -> 'places') into v_dated_clean
      from pg_catalog.jsonb_array_elements(coalesce(s -> 'release_dates', '[]')) x
      where coalesce(x -> 'platforms' ?| v_qids, false)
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
    elsif v_ambiguous then
      v_reasons := v_reasons || 'physical_evidence_ambiguous'::text;
    elsif v_dated is not null then
      -- Inferred existence: only where enabled, and never across a known non-retail distribution.
      if not v_platform.inferred_dated_release then
        v_reasons := v_reasons || 'inferred_evidence_not_permitted_on_platform'::text;
      elsif exists (select 1 from pg_catalog.jsonb_array_elements_text(coalesce(s -> 'platforms', '[]')) pl where pl = any (v_platform.inference_excluded_platforms))
         or exists (select 1 from pg_catalog.jsonb_array_elements(coalesce(s -> 'distribution', '[]')) x, pg_catalog.jsonb_array_elements_text(coalesce(x -> 'platforms', '[]')) pl
                    where pl = any (v_platform.inference_excluded_platforms))
         or exists (select 1 from pg_catalog.jsonb_array_elements(coalesce(s -> 'release_dates', '[]')) x, pg_catalog.jsonb_array_elements_text(coalesce(x -> 'platforms', '[]')) pl
                    where pl = any (v_platform.inference_excluded_platforms)) then
        v_reasons := v_reasons || 'inferred_evidence_excluded: excluded platform stated'::text;
      elsif v_other_media && v_platform.inference_excluded_media then
        v_reasons := v_reasons || 'inferred_evidence_excluded: excluded medium stated'::text;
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
