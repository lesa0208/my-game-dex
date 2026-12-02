-- ACP-2 (20270104100000): the policy for every canonical platform. The Family Computer as the
-- NES's alias, NES inference with its Famicom Disk System safeguards, the Nintendo optical disc as
-- a shared GameCube and Wii format, strict explicit evidence on platforms with substantial digital
-- distribution, and future releases held. One rolled-back transaction, fictional records, the
-- import functions called as 72 calls them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

create function pg_temp.try(p_sql text) returns text language plpgsql as $t$
declare r text;
begin
  execute p_sql into r;
  return coalesce(r, '');
exception when others then
  return 'error: ' || sqlerrm;
end $t$;

grant catalog_importer to postgres;
select private.record_provider_clearance('wikidata', true, 'https://www.wikidata.org/wiki/Wikidata:Licensing', repeat('1', 64), 'CC0 data, terms reviewed');

create temp table runs (tag text primary key, id uuid);
create function pg_temp.run(p text) returns uuid language sql stable as $$ select id from runs where tag = p $$;
create function pg_temp.game(p_qid text) returns uuid language sql stable as $$
  select game_id from private.external_references where provider_code = 'wikidata' and entity_type = 'game' and external_id = p_qid $$;
create function pg_temp.sha(p text) returns text language sql immutable as $$ select md5(p) || md5(p) $$;
-- One staged entry: a title, its platforms and statements (overridable), and a clean risk assessment.
create function pg_temp.entry(p_qid text, p_title text, p_tag text, p_source jsonb, p_first text default '1994-03-04') returns jsonb language sql stable as $f$
  select jsonb_build_object('entity_type', 'game', 'external_id', p_qid,
    'payload', jsonb_build_object('title', p_title, 'titles', jsonb_build_array(p_title), 'first_release_date', p_first, 'first_release_precision', 'day',
      'source', jsonb_build_object('instance_of', '["Q7889"]'::jsonb, 'platforms', '[]'::jsonb, 'label_language', 'en', 'revision', 1,
        'release_dates', '[]'::jsonb, 'distribution', '[]'::jsonb, 'distribution_formats', '[]'::jsonb,
        'external_ids', '{"igdb": [], "mobygames": [], "mobygames_former": []}'::jsonb) || p_source,
      'risk_assessment', jsonb_build_object('contract', 'mgd-risk-assessment', 'version', 1, 'assessor', 'acp-test', 'assessor_version', '1',
        'source', jsonb_build_object('provider', 'wikidata', 'external_id', p_qid, 'revision', 1, 'snapshot_sha256', pg_temp.sha(p_tag)),
        'flags', '[]'::jsonb, 'critical', '[]'::jsonb)))
$f$;
create function pg_temp.import(p_tag text, p_platform text, p_entries jsonb) returns void language plpgsql as $f$
declare
  v_sha text := pg_temp.sha(p_tag);
  v_run uuid;
  v_lease uuid := gen_random_uuid();
  r record;
begin
  perform set_config('role', 'catalog_importer', true);
  v_run := catalog_import.start_run('wikidata', p_platform, p_tag || '.json', v_sha, now(), repeat('1', 64), 'ACP-2 test', v_lease);
  perform catalog_import.stage_records(v_run, v_lease, p_entries, null);
  for r in select * from catalog_import.pending_records(v_run, v_lease, -1, 500) loop
    perform catalog_import.apply_record(v_run, v_lease, r.provider_record_id, null);
  end loop;
  perform catalog_import.finish_run(v_run, v_lease, 'completed');
  perform set_config('role', 'none', true);
  insert into runs values (p_tag, v_run);
end $f$;
create function pg_temp.reasons(p_run text, p_qid text) returns text language sql stable as $$
  select array_to_string(reasons, ',') from private.auto_publication_assess(pg_temp.run(p_run), 'acp-2', array['explicit_physical_format', 'dated_market_release']) where external_id = p_qid $$;
create function pg_temp.verdict(p_run text, p_qid text) returns text language sql stable as $$
  select case when eligible then 'eligible:' || evidence_category || ':' || (evidence ->> 'physical_existence') else 'held:' || array_to_string(reasons, ',') end
  from private.auto_publication_assess(pg_temp.run(p_run), 'acp-2', array['explicit_physical_format', 'dated_market_release']) where external_id = p_qid $$;

-- 1. The configuration.
select is((select count(*)::int from private.auto_publication_platforms), (select count(*)::int from public.platforms), 'every canonical platform is configured');
select is((select string_agg(p.slug, ',' order by p.slug) from private.auto_publication_platforms ap join public.platforms p on p.id = ap.platform_id where ap.inferred_dated_release), 'nes,snes', 'inference is enabled on the NES and the SNES only');
select is((select count(*)::int from private.auto_publication_platforms where explicit_evidence_rule = 'platform_qualified_or_unambiguous'), 14, 'fourteen platforms with substantial digital distribution need qualified or unambiguous statements');
select is((select string_agg(p.slug || '=' || array_to_string(ap.source_aliases, '|'), ',') from private.auto_publication_platforms ap join public.platforms p on p.id = ap.platform_id where cardinality(ap.source_aliases) > 0), 'nes=Q491640', 'the Family Computer is the NES''s only alias');
select is((select array_to_string(inference_excluded_platforms, ',') || '/' || array_to_string(inference_excluded_media, ',') from private.auto_publication_platforms ap join public.platforms p on p.id = ap.platform_id where p.slug = 'nes'), 'Q135321/floppy_disk', 'NES inference stops at the Famicom Disk System and at a floppy disk');
select is((select array_to_string(specific_to, ',') from private.catalog_distribution_formats where format_qid = 'Q2270470'), 'gamecube,wii', 'the Nintendo optical disc is the GameCube''s and the Wii''s');
select is(pg_temp.try($$update private.auto_publication_platforms ap set inferred_dated_release = true from public.platforms p where p.id = ap.platform_id and p.slug = 'playstation-4' returning 'updated'$$),
  'error: new row for relation "auto_publication_platforms" violates check constraint "auto_publication_platforms_inference_rule_check"', 'inference can''t be enabled where even explicit statements need qualifying');
select is((select count(*)::int from private.auto_publication_platforms ap join public.platforms p on p.id = ap.platform_id where p.slug = 'famicom-disk-system' and ap.wikidata_qid = 'Q135321' and not ap.inferred_dated_release), 1, 'the Famicom Disk System stays its own platform, explicit evidence only');

-- 2. The NES: the Family Computer alias and inference with its safeguards.
select pg_temp.import('nes', 'nes', jsonb_build_array(
  pg_temp.entry('Q9920001', 'Acp Famicom Dated', 'nes', '{"platforms": ["Q491640"], "release_dates": [{"value": "1986-04-01", "precision": "day", "places": ["Q17"], "platforms": ["Q491640"]}]}'),
  pg_temp.entry('Q9920002', 'Acp Famicom Cartridge', 'nes', '{"platforms": ["Q172742", "Q491640"], "distribution": [{"format": "Q633454", "platforms": ["Q491640"], "distributors": []}]}'),
  pg_temp.entry('Q9920003', 'Acp Disk Platform', 'nes', '{"platforms": ["Q172742", "Q135321"], "release_dates": [{"value": "1987-04-01", "precision": "day", "places": ["Q17"], "platforms": ["Q172742"]}]}'),
  pg_temp.entry('Q9920004', 'Acp Disk Qualifier', 'nes', '{"platforms": ["Q172742"], "release_dates": [{"value": "1987-05-01", "precision": "day", "places": ["Q17"], "platforms": ["Q172742"]}, {"value": "1986-08-01", "precision": "day", "places": ["Q17"], "platforms": ["Q135321"]}]}'),
  pg_temp.entry('Q9920005', 'Acp Disk Medium', 'nes', '{"platforms": ["Q172742"], "release_dates": [{"value": "1987-06-01", "precision": "day", "places": ["Q17"], "platforms": ["Q172742"]}], "distribution": [{"format": "Q5293", "platforms": [], "distributors": []}]}'),
  pg_temp.entry('Q9920006', 'Acp Older Arcade', 'nes', '{"platforms": ["Q172742"], "release_dates": [{"value": "1985-06-01", "precision": "day", "places": ["Q30"], "platforms": ["Q172742"]}]}', '1981-07-01'),
  pg_temp.entry('Q9920007', 'Acp Famicom Unplaced', 'nes', '{"platforms": ["Q491640"], "release_dates": [{"value": "1986-04-01", "precision": "day", "places": [], "platforms": ["Q491640"]}]}'),
  pg_temp.entry('Q9920008', 'Acp Famicom Digital', 'nes', '{"platforms": ["Q491640"], "release_dates": [{"value": "1986-04-01", "precision": "day", "places": ["Q17"], "platforms": ["Q491640"]}], "distribution": [{"format": "Q821067", "platforms": [], "distributors": []}]}'),
  pg_temp.entry('Q9920009', 'Acp Disk Card On The Nes', 'nes', '{"platforms": ["Q172742", "Q135321"], "distribution": [{"format": "Q105612376", "platforms": [], "distributors": []}]}')
));
select is(pg_temp.verdict('nes', 'Q9920001'), 'eligible:dated_market_release:inferred', 'a Family Computer item with a placed, Family Computer-qualified date is inferred on the NES');
select is(pg_temp.verdict('nes', 'Q9920002'), 'eligible:explicit_physical_format:explicit', 'a cartridge stated for the Family Computer is explicit evidence on the NES');
select is((select evidence ->> 'stated_for' from private.auto_publication_assess(pg_temp.run('nes'), 'acp-2', array['explicit_physical_format']) where external_id = 'Q9920002'), 'this platform', 'stated for this platform');
select is(pg_temp.reasons('nes', 'Q9920003'), 'inferred_evidence_excluded: excluded platform stated', 'no inference for an item that also states the Famicom Disk System');
select is(pg_temp.reasons('nes', 'Q9920004'), 'inferred_evidence_excluded: excluded platform stated', 'nor for one with a Famicom Disk System-qualified date');
select is(pg_temp.reasons('nes', 'Q9920005'), 'inferred_evidence_excluded: excluded medium stated', 'nor for one stating a floppy disk that may apply to it');
select is(pg_temp.reasons('nes', 'Q9920006'), 'inferred_evidence_excluded: first released before the platform', 'a game first released before the NES needs explicit evidence');
select is(pg_temp.reasons('nes', 'Q9920007'), 'physical_evidence_missing', 'an unplaced date is not a market release');
select is(pg_temp.reasons('nes', 'Q9920008'), 'physical_evidence_conflicting', 'a digital format that may apply is conflicting evidence');
select is(pg_temp.reasons('nes', 'Q9920009'), 'physical_evidence_missing', 'a Famicom Disk System disk card is no evidence for the NES cartridge platform');

-- Publication: recorded as inferred, never as a stated format, and no physical release is created.
create temp table releases_before as select count(*)::int as n from public.releases;
create temp table nes_result as select private.auto_publish_import_run(pg_temp.run('nes'), 'acp-2', array['explicit_physical_format', 'dated_market_release'], 100) as r;
select is((select (r ->> 'published_pairings')::int || '/' || (r ->> 'held')::int from nes_result), '2/7', 'the two eligible NES records are published, the seven others held');
select is((select verification_basis ->> 'physical_existence' || '/' || (verification_basis ->> 'policy') from public.game_platforms where game_id = pg_temp.game('Q9920001')), 'inferred/acp-2', 'the Family Computer record''s basis says inferred, under acp-2');
select is((select status::text from public.game_platforms gp join public.platforms p on p.id = gp.platform_id where gp.game_id = pg_temp.game('Q9920001') and p.slug = 'nes'), 'published', 'on the NES, not a platform of its own');
select is((select count(*)::int from public.releases), (select n from releases_before), 'no physical release is created');
select is((select count(*)::int from private.auto_publication_decisions where import_run_id = pg_temp.run('nes') and decision = 'held' and cardinality(reasons) > 0), 7, 'every held record keeps its machine-readable reasons');

-- 3. The GameCube and the Wii: the Nintendo optical disc, a shared format.
select pg_temp.import('gamecube', 'gamecube', jsonb_build_array(
  pg_temp.entry('Q9920101', 'Acp Cube Qualified', 'gamecube', '{"platforms": ["Q182172", "Q8079"], "distribution": [{"format": "Q2270470", "platforms": ["Q182172"], "distributors": []}]}', '2003-03-04'),
  pg_temp.entry('Q9920102', 'Acp Cube Alone', 'gamecube', '{"platforms": ["Q182172"], "distribution": [{"format": "Q2270470", "platforms": [], "distributors": []}]}', '2003-03-04'),
  pg_temp.entry('Q9920103', 'Acp Cube And Wii', 'gamecube', '{"platforms": ["Q182172", "Q8079"], "distribution": [{"format": "Q2270470", "platforms": [], "distributors": []}]}', '2003-03-04'),
  pg_temp.entry('Q9920104', 'Acp Wii Statement', 'gamecube', '{"platforms": ["Q182172", "Q8079"], "distribution": [{"format": "Q2270470", "platforms": ["Q8079"], "distributors": []}]}', '2003-03-04'),
  pg_temp.entry('Q9920105', 'Acp Cube And Disc Consoles', 'gamecube', '{"platforms": ["Q182172", "Q10680", "Q132020"], "distribution": [{"format": "Q2270470", "platforms": [], "distributors": []}]}', '2003-03-04')
));
select is(pg_temp.verdict('gamecube', 'Q9920101'), 'eligible:explicit_physical_format:explicit', 'a GameCube-qualified Nintendo optical disc is evidence on the GameCube');
select is(pg_temp.verdict('gamecube', 'Q9920102'), 'eligible:explicit_physical_format:explicit', 'an unqualified one on a GameCube-only item is too');
select is(pg_temp.reasons('gamecube', 'Q9920103'), 'physical_evidence_ambiguous', 'an unqualified one on a GameCube and Wii item is ambiguous, evidence for neither');
select is(pg_temp.reasons('gamecube', 'Q9920104'), 'physical_evidence_missing', 'a Wii-qualified one is no evidence for the GameCube');
select is(pg_temp.verdict('gamecube', 'Q9920105'), 'eligible:explicit_physical_format:explicit', 'consoles that can''t use the format don''t make it ambiguous');
select pg_temp.import('wii', 'wii', jsonb_build_array(
  pg_temp.entry('Q9920111', 'Acp Wii Qualified', 'wii', '{"platforms": ["Q182172", "Q8079"], "distribution": [{"format": "Q2270470", "platforms": ["Q8079"], "distributors": []}]}', '2008-03-04'),
  pg_temp.entry('Q9920112', 'Acp Wii And Cube', 'wii', '{"platforms": ["Q182172", "Q8079"], "distribution": [{"format": "Q2270470", "platforms": [], "distributors": []}]}', '2008-03-04'),
  pg_temp.entry('Q9920113', 'Acp Wii Disc And Download', 'wii', '{"platforms": ["Q8079", "Q5014725"], "distribution": [{"format": "Q2270470", "platforms": [], "distributors": []}, {"format": "Q54820071", "platforms": [], "distributors": []}]}', '2008-03-04')
));
select is(pg_temp.verdict('wii', 'Q9920111'), 'eligible:explicit_physical_format:explicit', 'a Wii-qualified Nintendo optical disc is evidence on the Wii');
select is(pg_temp.reasons('wii', 'Q9920112'), 'physical_evidence_ambiguous', 'an unqualified one on a GameCube and Wii item is ambiguous on the Wii too');
select is(pg_temp.verdict('wii', 'Q9920113'), 'eligible:explicit_physical_format:explicit', 'a format only the Wii among the item''s platforms uses counts, whatever digital release it also has');

-- 4. Strict evidence on a platform with substantial digital distribution (the PlayStation 4).
select pg_temp.import('ps4', 'playstation-4', jsonb_build_array(
  pg_temp.entry('Q9920201', 'Acp Ps4 Only', 'ps4', '{"platforms": ["Q5014725"], "distribution": [{"format": "Q47770", "platforms": [], "distributors": []}]}', '2016-03-04'),
  pg_temp.entry('Q9920202', 'Acp Ps4 And Xbox', 'ps4', '{"platforms": ["Q5014725", "Q13361286"], "distribution": [{"format": "Q47770", "platforms": [], "distributors": []}]}', '2016-03-04'),
  pg_temp.entry('Q9920203', 'Acp Ps4 Qualified', 'ps4', '{"platforms": ["Q5014725", "Q13361286"], "distribution": [{"format": "Q47770", "platforms": ["Q5014725"], "distributors": []}, {"format": "Q54820071", "platforms": [], "distributors": []}]}', '2016-03-04'),
  pg_temp.entry('Q9920204', 'Acp Ps4 Disc And Download', 'ps4', '{"platforms": ["Q5014725"], "distribution": [{"format": "Q47770", "platforms": [], "distributors": []}, {"format": "Q54820071", "platforms": [], "distributors": []}]}', '2016-03-04'),
  pg_temp.entry('Q9920205', 'Acp Ps4 Future', 'ps4', '{"platforms": ["Q5014725"], "distribution": [{"format": "Q47770", "platforms": ["Q5014725"], "distributors": []}]}', '2099-03-04'),
  pg_temp.entry('Q9920206', 'Acp Ps4 Dated', 'ps4', '{"platforms": ["Q5014725"], "release_dates": [{"value": "2016-03-04", "precision": "day", "places": ["Q30"], "platforms": ["Q5014725"]}]}', '2016-03-04')
));
select is(pg_temp.verdict('ps4', 'Q9920201'), 'eligible:explicit_physical_format:explicit', 'an unqualified disc on a PlayStation 4-only item with nothing digital is unambiguous');
select is((select evidence ->> 'stated_for' from private.auto_publication_assess(pg_temp.run('ps4'), 'acp-2', array['explicit_physical_format']) where external_id = 'Q9920201'), 'no platform in particular (the only platform the item states)', 'and says why');
select is(pg_temp.reasons('ps4', 'Q9920202'), 'physical_evidence_ambiguous', 'an unqualified disc on a multi-platform item proves nothing for each platform');
select is(pg_temp.verdict('ps4', 'Q9920203'), 'eligible:explicit_physical_format:explicit', 'a disc stated for the PlayStation 4 counts, though the game is also sold as a download');
select is(pg_temp.reasons('ps4', 'Q9920204'), 'physical_evidence_conflicting', 'an unqualified disc beside a digital format that may apply is not unambiguous');
select is(pg_temp.reasons('ps4', 'Q9920205'), 'release_date_in_future', 'a game not released yet is held');
select is(pg_temp.reasons('ps4', 'Q9920206'), 'inferred_evidence_not_permitted_on_platform', 'no inference there');

-- 5. A platform keeping acp-1's rule (the Mega Drive): an unqualified cartridge still counts.
select pg_temp.import('md', 'mega-drive', jsonb_build_array(
  pg_temp.entry('Q9920301', 'Acp Mega Drive Cartridge', 'md', '{"platforms": ["Q10676", "Q183259"], "distribution": [{"format": "Q633454", "platforms": [], "distributors": []}]}', '1992-03-04')
));
select is(pg_temp.verdict('md', 'Q9920301'), 'eligible:explicit_physical_format:explicit', 'an unqualified cartridge on a multi-platform cartridge item is explicit evidence, as under acp-1');

select * from finish();
rollback;
