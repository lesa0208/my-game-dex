-- ACP-1 (20270103100100): the automated publication policy, as policy acp-2 (20270104100000) keeps
-- it: every acp-1 rule still holds. ACP-2's own rules are in 73. One rolled-back transaction; the
-- import functions are called as their owner, as 17_catalog_import and 63 do. Fictional records.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

create function pg_temp.u(s text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000000' || s)::uuid $$;
create function pg_temp.claims(p_user uuid) returns jsonb language plpgsql as $mfa$
begin
  insert into auth.sessions (id, user_id, aal, factor_id, created_at, updated_at) values (p_user, p_user, 'aal2', p_user, now(), now()) on conflict (id) do nothing;
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
    select p_user, p_user, 'test session factor', 'totp', 'verified', now(), now() where not exists (select 1 from auth.mfa_factors where id = p_user);
  insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at) values (gen_random_uuid(), p_user, 'totp', now(), now()) on conflict do nothing;
  return jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2', 'session_id', p_user);
end $mfa$;
create function pg_temp.as_user(p_actor text, p_sql text) returns text language plpgsql as $t$
declare r text;
begin
  if p_actor is null then
    perform set_config('request.jwt.claims', '{"role": "anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims', pg_temp.claims(pg_temp.u(p_actor))::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
  execute p_sql into r;
  perform set_config('role', 'none', true);
  return coalesce(r, '');
exception when others then
  perform set_config('role', 'none', true);
  return 'error: ' || sqlerrm;
end $t$;
grant execute on function pg_temp.as_user(text, text) to authenticated, anon;
create function pg_temp.try(p_sql text) returns text language plpgsql as $t$
declare r text;
begin
  execute p_sql into r;
  return coalesce(r, '');
exception when others then
  return 'error: ' || sqlerrm;
end $t$;

-- e1: a catalog editor; c1: a collector.
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
select pg_temp.u(s), 'authenticated', 'authenticated', s || '@example.test', now(), '00000000-0000-0000-0000-000000000000' from unnest(array['e1', 'c1']) s;
update public.profiles set handle = 'acp_' || right(id::text, 2), handle_changed_at = now() where id in (pg_temp.u('e1'), pg_temp.u('c1'));
insert into public.staff_roles (user_id, role) values (pg_temp.u('e1'), 'catalog_editor');

-- The import tool connects as catalog_importer; this rolled-back test becomes it the same way.
grant catalog_importer to postgres;
select private.record_provider_clearance('wikidata', true, 'https://www.wikidata.org/wiki/Wikidata:Licensing', repeat('1', 64), 'CC0 data, terms reviewed');

create temp table runs (tag text primary key, id uuid, sha text);
create function pg_temp.run(p text) returns uuid language sql stable as $$ select id from runs where tag = p $$;
create function pg_temp.game(p_qid text) returns uuid language sql stable as $$
  select game_id from private.external_references where provider_code = 'wikidata' and entity_type = 'game' and external_id = p_qid $$;
create function pg_temp.assessment(p_id text, p_snapshot text, p_flags jsonb) returns jsonb language sql stable as $f$
  select jsonb_build_object('contract', 'mgd-risk-assessment', 'version', 1, 'assessor', 'acp-test', 'assessor_version', '1',
    'source', jsonb_build_object('provider', 'wikidata', 'external_id', p_id, 'revision', 1, 'snapshot_sha256', p_snapshot),
    'flags', p_flags,
    'critical', coalesce((select jsonb_agg(distinct private.review_critical_signal(f)) from jsonb_array_elements_text(p_flags) f where private.review_critical_signal(f) is not null), '[]'))
$f$;
-- One staged entry: a title, a source (overridable) and its risk assessment.
create function pg_temp.entry(p_qid text, p_title text, p_sha text, p_source jsonb, p_flags jsonb default '[]', p_hold text default null) returns jsonb language sql stable as $f$
  select jsonb_build_object('entity_type', 'game', 'external_id', p_qid,
    'payload', jsonb_build_object('title', p_title, 'titles', jsonb_build_array(p_title), 'first_release_date', '1994-03-04', 'first_release_precision', 'day',
      'source', jsonb_build_object('instance_of', '["Q7889"]'::jsonb, 'platforms', '["Q183259"]'::jsonb, 'label_language', 'en', 'revision', 1,
        'release_dates', '[]'::jsonb, 'distribution', '[]'::jsonb, 'distribution_formats', '[]'::jsonb,
        'external_ids', '{"igdb": [], "mobygames": [], "mobygames_former": []}'::jsonb) || p_source,
      'risk_assessment', pg_temp.assessment(p_qid, p_sha, p_flags)))
  || case when p_hold is null then '{}'::jsonb else jsonb_build_object('review_reason', p_hold) end
$f$;
create function pg_temp.import(p_tag text, p_entries jsonb, p_finish boolean default true, p_platform text default 'snes') returns void language plpgsql as $f$
declare
  v_sha text := md5(p_tag) || md5(p_tag);
  v_run uuid;
  v_lease uuid := gen_random_uuid();
  r record;
begin
  -- As the import tool does: as catalog_importer, so the games it creates have the import origin.
  perform set_config('role', 'catalog_importer', true);
  v_run := catalog_import.start_run('wikidata', p_platform, p_tag || '.json', v_sha, now(), repeat('1', 64), 'ACP-1 test', v_lease);
  perform catalog_import.stage_records(v_run, v_lease, p_entries, null);
  for r in select * from catalog_import.pending_records(v_run, v_lease, -1, 500) loop
    perform catalog_import.apply_record(v_run, v_lease, r.provider_record_id, null);
  end loop;
  if p_finish then
    perform catalog_import.finish_run(v_run, v_lease, 'completed');
  end if;
  perform set_config('role', 'none', true);
  insert into runs values (p_tag, v_run, v_sha);
end $f$;
create function pg_temp.sha(p text) returns text language sql immutable as $$ select md5(p) || md5(p) $$;
create function pg_temp.reasons(p_run text, p_qid text, p_evidence text[] default array['explicit_physical_format']) returns text language sql stable as $$
  select array_to_string(reasons, ',') from private.auto_publication_assess(pg_temp.run(p_run), 'acp-2', p_evidence) where external_id = p_qid $$;
create function pg_temp.eligible(p_run text, p_qid text, p_evidence text[] default array['explicit_physical_format']) returns boolean language sql stable as $$
  select eligible from private.auto_publication_assess(pg_temp.run(p_run), 'acp-2', p_evidence) where external_id = p_qid $$;

-- An earlier run: a game already in the catalog on the SNES, under another Wikidata id.
select pg_temp.import('earlier', jsonb_build_array(pg_temp.entry('Q9910099', 'Acp Twin Title', pg_temp.sha('earlier'), '{}')));

-- The run the policy is applied to.
select pg_temp.import('main', jsonb_build_array(
  pg_temp.entry('Q9910001', 'Acp Explicit Cartridge', pg_temp.sha('main'), '{"distribution": [{"format": "Q17048824", "platforms": ["Q183259"], "distributors": []}]}'),
  pg_temp.entry('Q9910002', 'Acp Dated Market', pg_temp.sha('main'), '{"release_dates": [{"value": "1994-03-04", "precision": "day", "places": ["Q17"], "platforms": ["Q183259"]}]}'),
  pg_temp.entry('Q9910003', 'Acp Platform Only', pg_temp.sha('main'), '{"release_dates": [{"value": "1994-03-04", "precision": "day", "places": [], "platforms": []}]}'),
  pg_temp.entry('Q9910004', 'Acp Digital Only', pg_temp.sha('main'), '{"distribution": [{"format": "Q54820071", "platforms": [], "distributors": []}]}', '["distribution_non_physical"]'),
  pg_temp.entry('Q9910005', 'Acp Forged Clean', pg_temp.sha('main'), '{"instance_of": ["Q7889", "Q1755420"], "distribution": [{"format": "Q17048824", "platforms": [], "distributors": []}]}'),
  pg_temp.entry('Q9910006', 'Acp Twin Title', pg_temp.sha('main'), '{"distribution": [{"format": "Q17048824", "platforms": [], "distributors": []}]}'),
  pg_temp.entry('Q9910007', 'Acp Shared One', pg_temp.sha('main'), '{"distribution": [{"format": "Q633454", "platforms": [], "distributors": []}], "external_ids": {"igdb": ["acp-shared"], "mobygames": [], "mobygames_former": []}}'),
  pg_temp.entry('Q9910008', 'Acp Shared Two', pg_temp.sha('main'), '{"distribution": [{"format": "Q633454", "platforms": [], "distributors": []}], "external_ids": {"igdb": ["acp-shared"], "mobygames": [], "mobygames_former": []}}'),
  pg_temp.entry('Q9910009', 'Acp Held At Staging', pg_temp.sha('main'), '{"distribution": [{"format": "Q17048824", "platforms": [], "distributors": []}]}', '[]', 'Editorial hold (automated duplicate check): test'),
  pg_temp.entry('Q9910010', 'Acp Year Only', pg_temp.sha('main'), '{"distribution": [{"format": "Q17048824", "platforms": [], "distributors": []}]}', '["year_precision_only"]'),
  pg_temp.entry('Q9910011', 'Acp Unknown Format', pg_temp.sha('main'), '{"distribution": [{"format": "Q99999999", "platforms": [], "distributors": []}]}'),
  pg_temp.entry('Q9910012', 'Acp Other Game Pak', pg_temp.sha('main'), '{"distribution": [{"format": "Q55219460", "platforms": [], "distributors": []}]}'),
  pg_temp.entry('Q9910013', 'Acp Broadcast', pg_temp.sha('main'), '{"platforms": ["Q183259", "Q1193565"], "release_dates": [{"value": "1995-06-01", "precision": "day", "places": ["Q17"], "platforms": ["Q183259"]}]}'),
  pg_temp.entry('Q9910014', 'Acp Download Era', pg_temp.sha('main'), '{"release_dates": [{"value": "1998-04-01", "precision": "day", "places": ["Q17"], "platforms": ["Q183259"]}]}'),
  jsonb_set(pg_temp.entry('Q9910015', 'Acp Older Game', pg_temp.sha('main'), '{"release_dates": [{"value": "1993-02-01", "precision": "day", "places": ["Q49"], "platforms": ["Q183259"]}]}'), '{payload,first_release_date}', '"1988-05-01"')
));

-- 1. The assessment.
select is(pg_temp.eligible('main', 'Q9910001'), true, 'an explicit physical format for the platform is eligible');
select is(pg_temp.reasons('main', 'Q9910001'), '', 'with no reason against it');
select is((select evidence_category from private.auto_publication_assess(pg_temp.run('main'), 'acp-2', array['explicit_physical_format']) where external_id = 'Q9910001'), 'explicit_physical_format', 'its evidence category is recorded');
select is(pg_temp.reasons('main', 'Q9910002'), 'evidence_category_not_enabled: dated_market_release', 'a dated market release is held while its category is not enabled');
select is(pg_temp.eligible('main', 'Q9910002', array['explicit_physical_format', 'dated_market_release']), true, 'and eligible once it is');
select is(pg_temp.reasons('main', 'Q9910003', array['explicit_physical_format', 'dated_market_release']), 'physical_evidence_missing', 'a platform statement with an unplaced, unqualified date is not evidence');
select ok(pg_temp.reasons('main', 'Q9910004') like '%physical_evidence_conflicting%' and pg_temp.reasons('main', 'Q9910004') like '%flag: distribution_non_physical%', 'a digital-only record is conflicting evidence, with its flag');
select ok(pg_temp.reasons('main', 'Q9910005') like '%source_other_type%', 'a clean assessment doesn''t hide a source typed as something besides a video game');
select ok(pg_temp.reasons('main', 'Q9910006') like '%duplicate_candidate_same_platform%', 'a same-title game on the platform is a duplicate candidate, though its Wikidata id differs');
select ok(pg_temp.reasons('main', 'Q9910007') like '%external_id_shared%' and pg_temp.reasons('main', 'Q9910008') like '%external_id_shared%', 'two records sharing an IGDB id are both held');
select ok(pg_temp.reasons('main', 'Q9910009') like '%held_at_staging%' and pg_temp.reasons('main', 'Q9910009') like '%not_applied%', 'a record held at staging has no game and stays held');
select ok(pg_temp.reasons('main', 'Q9910010') like '%flag: year_precision_only%', 'an exception flag holds a record');
select ok(pg_temp.reasons('main', 'Q9910011') like '%distribution_format_unclassified%', 'an unclassified distribution format holds a record');
select is(pg_temp.reasons('main', 'Q9910012'), 'physical_evidence_missing', 'another platform''s own Game Pak is no evidence for the SNES, though both are cartridges');
select is(pg_temp.reasons('main', 'Q9910013', array['explicit_physical_format', 'dated_market_release']), 'inferred_evidence_excluded: excluded platform stated', 'no inference for an item that states a broadcast platform (Satellaview)');
select is(pg_temp.reasons('main', 'Q9910014', array['explicit_physical_format', 'dated_market_release']), 'inferred_evidence_excluded: download service period', 'no inference from a date only in a market and period with a download service (Nintendo Power)');
select is(pg_temp.reasons('main', 'Q9910015', array['explicit_physical_format', 'dated_market_release']), 'inferred_evidence_excluded: first released before the platform', 'no inference for a game first released before the platform');
select is(pg_temp.try($$select count(*) from private.auto_publication_assess(pg_temp.run('main'), 'acp-1', array['explicit_physical_format'])$$), 'error: policy unknown', 'a retired policy version (acp-1) is refused');
select is(pg_temp.try($$select count(*) from private.auto_publication_assess(pg_temp.run('main'), 'acp-2', array['platform_statement'])$$), 'error: invalid changes', 'an unknown evidence category is refused');

-- An unfinished run is refused.
select pg_temp.import('running', jsonb_build_array(pg_temp.entry('Q9910020', 'Acp Running', pg_temp.sha('running'), '{"distribution": [{"format": "Q17048824", "platforms": [], "distributors": []}]}')), false);
select is(pg_temp.try($$select count(*) from private.auto_publication_assess(pg_temp.run('running'), 'acp-2', array['explicit_physical_format'])$$), 'error: run not completed', 'a run that hasn''t completed is refused');

-- 2. Publication, explicit format only, one record per call.
create temp table result as select private.auto_publish_import_run(pg_temp.run('main'), 'acp-2', array['explicit_physical_format'], 1) as r;
select is((select (r ->> 'published_pairings')::int from result), 1, 'one pairing published');
select is((select (r ->> 'published_games')::int from result), 1, 'and its game');
select is((select status::text from public.games where id = pg_temp.game('Q9910001')), 'published', 'the explicit-format game is published');
select ok((select slug is not null and verified_at is not null and verified_by is null from public.games where id = pg_temp.game('Q9910001')), 'with a slug and a verification time, and no person as verifier');
select is((select status::text from public.game_platforms where game_id = pg_temp.game('Q9910001')), 'published', 'its SNES pairing is published');
select is((select verification_basis ->> 'confirmed_by' || '/' || (verification_basis ->> 'policy') || '/' || (verification_basis ->> 'evidence_category') from public.game_platforms where game_id = pg_temp.game('Q9910001')),
  'automated_policy/acp-2/explicit_physical_format', 'the basis says the automated policy confirmed it, and how');
select ok((select verification_basis ->> 'snapshot_sha256' = pg_temp.sha('main') and verification_basis ->> 'import_run_id' = pg_temp.run('main')::text and verified_by is null from public.game_platforms where game_id = pg_temp.game('Q9910001')), 'with the run and its snapshot, and no person as verifier');
select is((select count(*)::int from private.audit_events where action = 'catalog_record_auto_published' and actor_id is null and metadata ->> 'id' = pg_temp.game('Q9910001')::text), 2, 'the game and the pairing are audited as automated publications, with no actor');
select is((select count(*)::int from private.auto_publication_decisions where import_run_id = pg_temp.run('main') and decision = 'held'), 14, 'every other record is held with its reasons');
select is((select count(*)::int from private.auto_publication_decisions where decision = 'held' and cardinality(reasons) = 0), 0, 'no hold without a reason');

-- 3. Idempotent: again, nothing new.
create temp table result2 as select private.auto_publish_import_run(pg_temp.run('main'), 'acp-2', array['explicit_physical_format'], 100) as r;
select is((select (r ->> 'published_pairings')::int || '/' || (r ->> 'already_published')::int from result2), '0/1', 'a repeated call publishes nothing and finds the one already published');
select is((select count(*)::int from private.audit_events where action = 'catalog_record_auto_published'), 2, 'and audits nothing more');

-- 4. A newly enabled category publishes only its own records.
create temp table result3 as select private.auto_publish_import_run(pg_temp.run('main'), 'acp-2', array['explicit_physical_format', 'dated_market_release'], 100) as r;
select is((select (r ->> 'published_pairings')::int from result3), 1, 'enabling dated market releases publishes the one such record');
select is((select decision || '/' || evidence_category from private.auto_publication_decisions where external_id = 'Q9910002'), 'published/dated_market_release', 'recorded with its category');
select is((select verification_basis ->> 'physical_existence' from public.game_platforms where game_id = pg_temp.game('Q9910002')), 'inferred', 'the basis says physical existence was inferred');
select ok((select verification_basis ->> 'note' like 'Inferred by automated publication policy acp-2, not by a person, and not a stated format%' from public.game_platforms where game_id = pg_temp.game('Q9910002')), 'and its note says so');
select is((select verification_basis ->> 'physical_existence' from public.game_platforms where game_id = pg_temp.game('Q9910001')), 'explicit', 'an explicit format''s basis says explicit');
select is((select count(*)::int from public.games g where g.id in (pg_temp.game('Q9910003'), pg_temp.game('Q9910004'), pg_temp.game('Q9910005'), pg_temp.game('Q9910006'), pg_temp.game('Q9910007'), pg_temp.game('Q9910008'), pg_temp.game('Q9910010'), pg_temp.game('Q9910011'), pg_temp.game('Q9910012'), pg_temp.game('Q9910013'), pg_temp.game('Q9910014'), pg_temp.game('Q9910015')) and g.status = 'published'), 0, 'no held record is published');
select is((select status::text from public.games where id = pg_temp.game('Q9910099')), 'under_review', 'the earlier same-title game is untouched');

-- Another platform: the same dated release is no evidence there.
select pg_temp.import('mega-drive', jsonb_build_array(pg_temp.entry('Q9910040', 'Acp Mega Drive Dated', pg_temp.sha('mega-drive'), '{"platforms": ["Q10676"], "release_dates": [{"value": "1991-03-04", "precision": "day", "places": ["Q49"], "platforms": ["Q10676"]}]}')), true, 'mega-drive');
select is((select array_to_string(reasons, ',') from private.auto_publication_assess(pg_temp.run('mega-drive'), 'acp-2', array['explicit_physical_format', 'dated_market_release'])), 'inferred_evidence_not_permitted_on_platform', 'inferred evidence is refused on any platform where it isn''t enabled (the Mega Drive)');

-- 5. What clients see, and can't do.
select is(pg_temp.as_user(null, format($$select count(*) from public.games where id = %L$$, pg_temp.game('Q9910001'))), '1', 'a visitor sees the published game');
select is(pg_temp.as_user(null, format($$select count(*) from public.games where id = %L$$, pg_temp.game('Q9910006'))), '0', 'and not a held one');
select ok(not has_function_privilege('authenticated', 'private.auto_publish_import_run(uuid, text, text[], integer)', 'execute')
  and not has_function_privilege('anon', 'private.auto_publish_import_run(uuid, text, text[], integer)', 'execute')
  and not has_function_privilege('service_role', 'private.auto_publish_import_run(uuid, text, text[], integer)', 'execute')
  and not has_function_privilege('catalog_importer', 'private.auto_publish_import_run(uuid, text, text[], integer)', 'execute'), 'no client, service or importer role can publish');
select ok(not has_function_privilege('catalog_importer', 'private.auto_publication_assess(uuid, text, text[])', 'execute') and not has_function_privilege('authenticated', 'private.auto_publication_assess(uuid, text, text[])', 'execute'), 'nor run the assessment');
select ok(not has_table_privilege('authenticated', 'private.auto_publication_decisions', 'select') and not has_table_privilege('service_role', 'private.auto_publication_decisions', 'select') and not has_table_privilege('catalog_importer', 'private.auto_publication_decisions', 'insert'), 'nor read or write the decisions');
select ok(pg_temp.as_user('e1', format($$select private.auto_publish_import_run(%L, 'acp-2', array['explicit_physical_format'], 10)::text$$, pg_temp.run('main'))) like 'error: permission denied%', 'an editor can''t call it through the API');

-- 6. Collectors and withdrawal: an automatically published record is like any other.
create temp table copy_id as select private.uuid_v7() as id;
insert into public.collection_items (id, owner_id, claimed_game_id, claimed_platform_id) values ((select id from copy_id), pg_temp.u('c1'), pg_temp.game('Q9910001'), (select id from public.platforms where slug = 'snes'));
create temp table copy_before as select row(c.*)::text as c from public.collection_items c where c.id = (select id from copy_id);
select is(pg_temp.as_user('e1', format($$select public.withdraw_game_platform(%L, (select id from public.platforms where slug = 'snes'), 'Wrong platform', %s)::text$$,
  pg_temp.game('Q9910001'), (select revision from public.games where id = pg_temp.game('Q9910001')))), 'error: last platform', 'withdrawal applies its rules: the only platform of a published game isn''t withdrawn');
select is((select row(c.*)::text from public.collection_items c where c.id = (select id from copy_id)), (select c from copy_before), 'the collector''s copy is unchanged');

-- 7. A refused record is held, and the others still publish.
select pg_temp.import('refusal', jsonb_build_array(
  pg_temp.entry('Q9910030', 'Acp Refused', pg_temp.sha('refusal'), '{"distribution": [{"format": "Q17048824", "platforms": [], "distributors": []}]}'),
  pg_temp.entry('Q9910031', 'Acp After Refusal', pg_temp.sha('refusal'), '{"distribution": [{"format": "Q17048824", "platforms": [], "distributors": []}]}')));
-- The pairing changes between the assessment and the update (a concurrent editor's exclusion).
create function pg_temp.exclude_on_publish() returns trigger language plpgsql as $f$
begin
  if new.status = 'published' and new.game_id = pg_temp.game('Q9910030') then
    raise exception 'simulated refusal';
  end if;
  return new;
end $f$;
create trigger acp_test_refusal before update on public.game_platforms for each row execute function pg_temp.exclude_on_publish();
create temp table result4 as select private.auto_publish_import_run(pg_temp.run('refusal'), 'acp-2', array['explicit_physical_format'], 100) as r;
drop trigger acp_test_refusal on public.game_platforms;
select is((select (r ->> 'published_pairings')::int || '/' || (r ->> 'refused')::int from result4), '1/1', 'one record refused, the other published');
select is((select decision || ':' || array_to_string(reasons, ',') from private.auto_publication_decisions where external_id = 'Q9910030'), 'held:publication_refused: simulated refusal', 'the refused record is held with the refusal as its reason');
select is((select status::text from public.games where id = pg_temp.game('Q9910030')), 'under_review', 'and its game was rolled back, unpublished');

select * from finish();
rollback;
