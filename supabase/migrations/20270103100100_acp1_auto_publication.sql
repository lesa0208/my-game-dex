-- ACP-1: automated catalog publication policy (approved by the product owner, 2026-12-01).
--
-- My Game Dex is automation-first: a reliable record from a cleared source is published by an
-- explicit, machine-checked policy, without a person reviewing it. Uncertain records stay staged
-- and unpublished, each with machine-readable reasons, for the existing editorial workflow (batch
-- review, verify_game_platform, publish_game_identity), which is unchanged and still available.
--
-- What this adds:
--   1. private.catalog_distribution_formats: the Wikidata distribution formats (P437) classified
--      once, physical or not, with their medium: the same table as scripts/wikidata-entities.mjs
--      DISTRIBUTION_FORMAT_TABLE (scripts/catalog-auto-publish.test.mjs keeps the two equal).
--   2. private.auto_publication_platforms: each platform the policy can publish for, its Wikidata
--      item, its physical media and its retail era (PLATFORM_ERAS, PLATFORM_MEDIA).
--   3. private.auto_publication_decisions: every decision, published or held, with the policy
--      version, the run, the source record, the evidence category and basis, or the reasons.
--   4. private.auto_publication_assess(run, policy, evidence categories): read-only, the policy
--      applied to every source record of a completed import run.
--   5. private.auto_publish_import_run(run, policy, evidence categories, limit): publishes up to
--      `limit` eligible records per call (each call is one transaction; a refused record is held
--      with its reason and never stops the others), records every decision, and is idempotent:
--      a published pairing is never published again, and a repeated call changes nothing.
--
-- The policy, acp-1 (docs/architecture/automated-publication-acp1.md). A record is eligible only
-- when every rule holds; each rule that fails is a reason:
--   - the run: completed, from Wikidata, for a platform the policy covers, and its provider still
--     cleared for publication against the run's terms (require_publication_rights);
--   - the record: applied (promoted or matched to a game), not held or ignored at staging, its risk
--     assessment valid and bound to the run's snapshot (review_risk_problems), every flag
--     informational only (review_flag_kind) and no critical signal: the fully clean policy;
--   - re-derived from the stored source, whatever the assessment says: a video game and nothing
--     else, stating this platform, an English label, a release date to the month or day, at most
--     one IGDB and one MobyGames id, the platform date inside the platform's retail era, and no
--     unclassified distribution format;
--   - the identity: the game active (not merged, excluded, rejected or private), linked to exactly
--     this one Wikidata item, created by an import if it isn't published yet, and no open change
--     request;
--   - the pairing: present and neither excluded nor rejected;
--   - duplicates: no other active game on the platform shares a title key, compact key or main-title
--     key with it, and no other game shares its IGDB or MobyGames id. Different Wikidata ids never
--     make two such games distinct;
--   - physical existence, one of the enabled evidence categories:
--       explicit_physical_format  a physical distribution format (P437) of this platform's media,
--                                 or "physical distribution", stated for this platform or for no
--                                 platform in particular; a format made for another platform (its
--                                 Game Pak or disc) never counts;
--       dated_market_release      INFERRED physical existence, only on a platform where it is enabled
--                                 (the SNES, by the product owner's decision of 2026-12-01; no other
--                                 platform by default): no physical format stated, but a publication
--                                 date (P577) qualified with this platform AND a place of publication
--                                 (P291), to the month or day, inside the platform's retail era, and
--                                 no digital format stated that may apply to this platform. Never
--                                 when the item states a broadcast platform (Satellaview), when every
--                                 such date is in a market and period served by a download service
--                                 (Japan from 1997-09-30, Nintendo Power), or when the game was first
--                                 released before the platform launched (a port, remake or
--                                 compilation appearance needs explicit evidence).
--     A platform statement (P400) alone is never evidence; nor is an unqualified or unplaced date. A
--     digital format that may apply, with no physical one, is conflicting evidence. The pairing's
--     basis says which: physical_existence "explicit" or "inferred". Neither creates a release.
--
-- Publication: the game (if not yet published) gets verified_at, a slug and status published; the
-- pairing gets verified_at, the game's revision, a verification basis and status published. The
-- basis says plainly that the automated policy confirmed it (confirmed_by "automated_policy",
-- policy "acp-1"), with the evidence category, the source item, the snapshot, the run and the
-- source record. verified_by stays empty: no person verified it, and none is invented. Every
-- publication is audited as catalog_record_auto_published with no actor. The publication
-- invariant (check_publication_of) is checked for each record before it counts.
--
-- Who can run it: the database owner only (an operator step, like provider clearance). No client
-- role, service_role or catalog_importer can execute these functions or read these tables. The
-- functions take a run, never a game: what is published comes from the run's own records.
--
-- Unchanged: the editorial functions, batch review, the identity and evidence rules for people,
-- collectors' data, withdrawal (withdraw_game_platform) and exclusion, which apply to an
-- automatically published record as to any other.
-- Rollback: supabase/rollbacks/20270103100100_acp1_auto_publication.rollback.sql.

-- 1. Distribution formats, classified once.
create table private.catalog_distribution_formats (
  format_qid text primary key check (format_qid ~ '^Q[0-9]+$'),
  label text not null,
  class text not null check (class in ('physical', 'non_physical')),
  media text not null check (media in ('cartridge', 'rom_unspecified', 'optical_disc', 'floppy_disk', 'tape', 'unspecified', 'digital')),
  -- A format made for one platform (a platform's own Game Pak or disc), by platform slug: evidence only for
  -- that platform, never for another that shares its medium. Null for a generic format.
  specific_to text check (specific_to ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
alter table private.catalog_distribution_formats enable row level security;
revoke all on table private.catalog_distribution_formats from public, anon, authenticated, service_role, catalog_importer;

insert into private.catalog_distribution_formats (format_qid, label, class, media) values
  ('Q5293', 'floppy disk', 'physical', 'floppy_disk'),
  ('Q7982', 'CD-ROM', 'physical', 'optical_disc'),
  ('Q34467', 'compact disc', 'physical', 'optical_disc'),
  ('Q47770', 'Blu-ray Disc', 'physical', 'optical_disc'),
  ('Q149757', 'compact cassette', 'physical', 'tape'),
  ('Q160710', 'read-only memory', 'physical', 'rom_unspecified'),
  ('Q234870', 'optical disc', 'physical', 'optical_disc'),
  ('Q269415', 'digital distribution', 'non_physical', 'digital'),
  ('Q633454', 'ROM cartridge', 'physical', 'cartridge'),
  ('Q849572', 'GD-ROM', 'physical', 'optical_disc'),
  ('Q17048824', 'Super Nintendo Entertainment System Game Pak', 'physical', 'cartridge'),
  ('Q5294', 'DVD', 'physical', 'optical_disc'),
  ('Q270309', 'Universal Media Disc', 'physical', 'optical_disc'),
  ('Q1071532', 'MiniDVD', 'physical', 'optical_disc'),
  ('Q1190785', 'HuCard', 'physical', 'cartridge'),
  ('Q1942227', '(no English label) type of game cartridge', 'physical', 'cartridge'),
  ('Q2144513', 'DVD-ROM', 'physical', 'optical_disc'),
  ('Q2270470', 'Nintendo optical disc', 'physical', 'optical_disc'),
  ('Q14827909', 'Nintendo 64 Game Pak', 'physical', 'cartridge'),
  ('Q37753524', '3½-inch floppy disk', 'physical', 'floppy_disk'),
  ('Q55194959', '5¼-inch floppy disk', 'physical', 'floppy_disk'),
  ('Q55215790', 'Nintendo GameCube Disc', 'physical', 'optical_disc'),
  ('Q55215818', 'Nintendo Wii Disc', 'physical', 'optical_disc'),
  ('Q55219460', 'Nintendo Game Boy Game Pak', 'physical', 'cartridge'),
  ('Q55219685', 'Nintendo Game Boy Color Game Pak', 'physical', 'cartridge'),
  ('Q108039701', 'physical distribution', 'physical', 'unspecified'),
  ('Q719629', 'PlayStation Network', 'non_physical', 'digital'),
  ('Q821067', 'Virtual Console', 'non_physical', 'digital'),
  ('Q1066707', 'downloadable content', 'non_physical', 'digital'),
  ('Q7126717', 'download', 'non_physical', 'digital'),
  ('Q25450609', 'digital game', 'non_physical', 'digital'),
  ('Q30943865', 'Nintendo Switch Online', 'non_physical', 'digital'),
  ('Q54820071', 'digital download', 'non_physical', 'digital');

update private.catalog_distribution_formats f set specific_to = v.slug
from (values
  ('Q17048824', 'snes'),
  ('Q14827909', 'nintendo-64'),
  ('Q55219460', 'game-boy'),
  ('Q55219685', 'game-boy-color'),
  ('Q1190785', 'pc-engine'),
  ('Q849572', 'dreamcast'),
  ('Q270309', 'playstation-portable'),
  ('Q55215790', 'gamecube'),
  ('Q55215818', 'wii'),
  -- GameCube and Wii discs alike: never evidence for any other platform.
  ('Q2270470', 'nintendo-optical-disc')
) as v (qid, slug)
where f.format_qid = v.qid;

-- 2. The platforms the policy covers.
create table private.auto_publication_platforms (
  platform_id uuid primary key references public.platforms (id) on delete restrict,
  wikidata_qid text not null unique check (wikidata_qid ~ '^Q[0-9]+$'),
  media text[] not null check (cardinality(media) > 0),
  retail_start date not null,
  retail_end date not null,
  -- Inferred physical existence (dated_market_release) only where enabled: the SNES, by the product
  -- owner's decision (2026-12-01). Every other platform needs explicit evidence until decided.
  inferred_dated_release boolean not null default false,
  -- Platforms whose statement on an item rules inference out (a broadcast service: Satellaview).
  inference_excluded_platforms text[] not null default '{}',
  -- Markets and periods served by a download or flash service, where a dated release alone doesn't
  -- show a retail cartridge: [{"place": "Q17", "from": "1997-09-30", "service": "Nintendo Power"}].
  inference_excluded_windows jsonb not null default '[]' check (pg_catalog.jsonb_typeof(inference_excluded_windows) = 'array'),
  check (retail_start < retail_end),
  check (inferred_dated_release or (cardinality(inference_excluded_platforms) = 0 and inference_excluded_windows = '[]'::jsonb))
);
alter table private.auto_publication_platforms enable row level security;
revoke all on table private.auto_publication_platforms from public, anon, authenticated, service_role, catalog_importer;

insert into private.auto_publication_platforms (platform_id, wikidata_qid, media, retail_start, retail_end)
select p.id, v.qid, v.media, v.retail_start, v.retail_end
from (values
  ('snes', 'Q183259', array['cartridge', 'rom_unspecified'], date '1990-11-21', date '2000-12-31'),
  ('nes', 'Q172742', array['cartridge', 'rom_unspecified'], date '1983-07-15', date '1995-12-31'),
  ('famicom-disk-system', 'Q135321', array['floppy_disk'], date '1986-02-21', date '1993-12-31'),
  ('playstation', 'Q10677', array['optical_disc'], date '1994-12-03', date '2006-12-31'),
  ('mega-drive', 'Q10676', array['cartridge', 'rom_unspecified'], date '1988-10-29', date '1998-12-31'),
  ('nintendo-64', 'Q184839', array['cartridge', 'rom_unspecified'], date '1996-06-23', date '2003-12-31'),
  ('game-boy', 'Q186437', array['cartridge', 'rom_unspecified'], date '1989-04-21', date '2003-12-31'),
  ('game-boy-color', 'Q203992', array['cartridge', 'rom_unspecified'], date '1998-10-21', date '2004-12-31'),
  ('game-boy-advance', 'Q188642', array['cartridge', 'rom_unspecified'], date '2001-03-21', date '2010-12-31'),
  ('playstation-2', 'Q10680', array['optical_disc'], date '2000-03-04', date '2014-12-31')
) as v (slug, qid, media, retail_start, retail_end)
join public.platforms p on p.slug = v.slug;

-- The SNES: inference enabled, with its known non-retail distribution: Satellaview (Q1193565)
-- broadcasts, and Nintendo Power flash-cartridge downloads in Japan from 1997-09-30.
update private.auto_publication_platforms ap set
  inferred_dated_release = true,
  inference_excluded_platforms = array['Q1193565'],
  inference_excluded_windows = '[{"place": "Q17", "from": "1997-09-30", "service": "Nintendo Power"}]'
from public.platforms p
where p.id = ap.platform_id and p.slug = 'snes';

-- 3. Every decision the policy makes.
create table private.auto_publication_decisions (
  id uuid primary key default gen_random_uuid(),
  policy_version text not null,
  import_run_id uuid not null references private.import_runs (id) on delete restrict,
  provider_record_id uuid not null references private.provider_records (id) on delete restrict,
  external_id text not null,
  game_id uuid references public.games (id) on delete restrict,
  platform_id uuid not null references public.platforms (id) on delete restrict,
  decision text not null check (decision in ('published', 'held')),
  evidence_category text check (evidence_category in ('explicit_physical_format', 'dated_market_release')),
  evidence jsonb,
  reasons text[] not null default '{}',
  published_game boolean not null default false,
  decided_at timestamptz not null default pg_catalog.now(),
  unique (provider_record_id, platform_id, policy_version),
  constraint auto_publication_decision_complete check (
    (decision = 'published' and evidence_category is not null and evidence is not null and game_id is not null and cardinality(reasons) = 0)
    or (decision = 'held' and cardinality(reasons) > 0 and not published_game)
  )
);
create index auto_publication_decisions_run_idx on private.auto_publication_decisions (import_run_id, decision);
create index auto_publication_decisions_game_idx on private.auto_publication_decisions (game_id) where game_id is not null;
alter table private.auto_publication_decisions enable row level security;
revoke all on table private.auto_publication_decisions from public, anon, authenticated, service_role, catalog_importer;

-- 4. The policy, applied to a run. Read only.
create function private.auto_publication_check_policy(p_policy text, p_evidence text[])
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

create function private.auto_publication_assess(p_run uuid, p_policy text, p_evidence text[])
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

-- 5. Publication by the policy.
create function private.auto_publish_import_run(p_run uuid, p_policy text, p_evidence text[], p_limit integer default 200)
returns jsonb
language plpgsql
set search_path to ''
as $$
declare
  a record;
  v_run private.import_runs;
  v_game public.games;
  v_slug text;
  v_revision bigint;
  v_published_game boolean;
  v_note text;
  v_basis jsonb;
  v_reason text;
  v_done integer := 0;
  v_games integer := 0;
  v_held integer := 0;
  v_already integer := 0;
  v_remaining integer := 0;
  v_refused integer := 0;
begin
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'invalid changes' using errcode = '22023';
  end if;
  perform private.auto_publication_check_policy(p_policy, p_evidence);
  -- One publisher per run at a time; a second waits, then finds the work done.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('auto-publish:' || p_run::text, 0));
  select * into v_run from private.import_runs ir where ir.id = p_run;
  v_reason := 'Automated publication policy ' || p_policy || ' (no person reviewed this record)';

  for a in select * from private.auto_publication_assess(p_run, p_policy, p_evidence) loop
    -- Already public (by a person, the demo or an earlier publication): nothing to decide.
    if a.pairing_status = 'published' then
      v_already := v_already + 1;
      continue;
    end if;
    if not a.eligible then
      insert into private.auto_publication_decisions (policy_version, import_run_id, provider_record_id, external_id, game_id, platform_id, decision, evidence_category, evidence, reasons)
      values (p_policy, p_run, a.provider_record_id, a.external_id, a.game_id, a.platform_id, 'held', a.evidence_category, a.evidence, a.reasons)
      on conflict (provider_record_id, platform_id, policy_version) do update
        set import_run_id = excluded.import_run_id, game_id = excluded.game_id, evidence_category = excluded.evidence_category,
            evidence = excluded.evidence, reasons = excluded.reasons, decided_at = pg_catalog.now()
        where private.auto_publication_decisions.decision = 'held';
      v_held := v_held + 1;
      continue;
    end if;
    if v_done >= p_limit then
      v_remaining := v_remaining + 1;
      continue;
    end if;

    begin
      v_published_game := false;
      select * into v_game from public.games g where g.id = a.game_id for update;
      if v_game.status in ('unverified', 'under_review') then
        v_slug := coalesce(v_game.slug, private.assign_game_slug(v_game.title));
        update public.games g set verified_at = pg_catalog.clock_timestamp(), status = 'published', slug = v_slug, submitted_by = null
        where g.id = a.game_id
        returning g.revision into v_revision;
        v_published_game := true;
      elsif v_game.status = 'published' then
        v_revision := v_game.revision;
      else
        raise exception 'record unavailable' using errcode = 'P0001';
      end if;

      v_note := pg_catalog.left(case a.evidence_category
        when 'explicit_physical_format' then
          'Confirmed by automated publication policy ' || p_policy || ', not by a person: Wikidata ' || a.external_id
          || ' states the physical distribution format ' || (a.evidence ->> 'format_label') || ' (' || (a.evidence ->> 'format') || ') for '
          || (a.evidence ->> 'stated_for') || '.'
        else
          'Inferred by automated publication policy ' || p_policy || ', not by a person, and not a stated format: Wikidata ' || a.external_id
          || ' states a release on this platform dated ' || (a.evidence ->> 'date') || ' (' || (a.evidence ->> 'precision') || ') in '
          || (select pg_catalog.string_agg(p, ', ') from pg_catalog.jsonb_array_elements_text(a.evidence -> 'places') p)
          || ', within its retail era, and no digital format.'
        end, 500);
      v_basis := pg_catalog.jsonb_build_object(
        'source', 'wikidata', 'reference', a.external_id, 'physical_eligibility', 'confirmed', 'note', v_note,
        'confirmed_by', 'automated_policy', 'policy', p_policy, 'evidence_category', a.evidence_category,
        'physical_existence', a.evidence ->> 'physical_existence', 'evidence', a.evidence,
        'snapshot_sha256', v_run.source_sha256, 'import_run_id', p_run, 'provider_record_id', a.provider_record_id);

      update public.game_platforms gp set
        verified_at = pg_catalog.clock_timestamp(), verified_by = null, verified_game_revision = v_revision,
        verification_basis = v_basis, status = 'published', submitted_by = null
      where gp.game_id = a.game_id and gp.platform_id = a.platform_id and gp.status in ('unverified', 'under_review');
      if not found then
        raise exception 'record changed' using errcode = 'P0001';
      end if;
      -- The publication invariant, for this record, before it counts.
      set constraints public.check_catalog_publication immediate;
      set constraints public.check_catalog_publication deferred;

      if v_published_game then
        perform private.record_catalog_audit(null, 'catalog_record_auto_published', 'game', a.game_id, v_reason,
          pg_catalog.jsonb_build_object('policy', p_policy, 'slug', v_slug, 'revision', v_revision, 'import_run_id', p_run,
            'provider_record_id', a.provider_record_id, 'reference', a.external_id, 'evidence_category', a.evidence_category)
          || private.provenance_note('game', a.game_id));
      end if;
      perform private.record_catalog_audit(null, 'catalog_record_auto_published', 'game_platform', a.game_id, v_reason,
        pg_catalog.jsonb_build_object('platform_id', a.platform_id, 'policy', p_policy, 'game_revision', v_revision, 'basis', v_basis));

      insert into private.auto_publication_decisions (policy_version, import_run_id, provider_record_id, external_id, game_id, platform_id, decision, evidence_category, evidence, reasons, published_game)
      values (p_policy, p_run, a.provider_record_id, a.external_id, a.game_id, a.platform_id, 'published', a.evidence_category, a.evidence, '{}', v_published_game)
      on conflict (provider_record_id, platform_id, policy_version) do update
        set import_run_id = excluded.import_run_id, game_id = excluded.game_id, decision = 'published', evidence_category = excluded.evidence_category,
            evidence = excluded.evidence, reasons = '{}', published_game = excluded.published_game, decided_at = pg_catalog.now()
        where private.auto_publication_decisions.decision = 'held';
      v_done := v_done + 1;
      if v_published_game then
        v_games := v_games + 1;
      end if;
    exception when others then
      set constraints public.check_catalog_publication deferred;
      insert into private.auto_publication_decisions (policy_version, import_run_id, provider_record_id, external_id, game_id, platform_id, decision, evidence_category, evidence, reasons)
      values (p_policy, p_run, a.provider_record_id, a.external_id, a.game_id, a.platform_id, 'held', a.evidence_category, a.evidence,
              array['publication_refused: ' || pg_catalog.left(sqlerrm, 160)])
      on conflict (provider_record_id, platform_id, policy_version) do update
        set reasons = excluded.reasons, decided_at = pg_catalog.now()
        where private.auto_publication_decisions.decision = 'held';
      v_refused := v_refused + 1;
    end;
  end loop;

  return pg_catalog.jsonb_build_object(
    'policy', p_policy, 'evidence', p_evidence, 'run', p_run,
    'published_pairings', v_done, 'published_games', v_games, 'already_published', v_already,
    'held', v_held, 'refused', v_refused, 'remaining', v_remaining);
end;
$$;

revoke all on function private.auto_publication_check_policy(text, text[]) from public, anon, authenticated, service_role, catalog_importer;
revoke all on function private.auto_publication_assess(uuid, text, text[]) from public, anon, authenticated, service_role, catalog_importer;
revoke all on function private.auto_publish_import_run(uuid, text, text[], integer) from public, anon, authenticated, service_role, catalog_importer;
