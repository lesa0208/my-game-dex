// Run with: npm run auto-publish:test. ACP-1 and ACP-2: the automated publication command's pure
// parts, and the migrations' seed tables kept equal to the parser's own (scripts/wikidata-entities.mjs).
// The policy itself is tested in supabase/tests/database/72_acp1_auto_publication.test.sql and 73.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { autoPublicationHolds, groupOf, KNOWN_ERRORS_FILE, parseEvidence, stackAllowed, summarize } from "./catalog-auto-publish.mjs";
import { WIKIDATA_PLATFORM_ALIASES, WIKIDATA_PLATFORMS } from "./catalog-import-sources.mjs";
import { DISTRIBUTION_FORMAT_TABLE, distributionFlags, EDITORIAL_NOTES, entityToEntry, PLATFORM_ERAS, PLATFORM_MEDIA, PLATFORM_SOURCE_ALIASES, stagingEntries } from "./wikidata-entities.mjs";

// The seed rows of both migrations: ACP-1's ten platforms and formats, and ACP-2's additions.
const migration = ["20270103100100_acp1_auto_publication.sql", "20270104100000_acp2_multi_platform.sql"]
  .map((f) => readFileSync(join(import.meta.dirname, "..", "supabase", "migrations", f), "utf8"))
  .join("\n");

test("the database's distribution formats are exactly the parser's", () => {
  const rows = [...migration.matchAll(/\('(Q\d+)', '((?:[^']|'')*)', '(physical|non_physical)', '([a-z_]+)'\)/g)].map(([, q, label, cls, media]) => [q, { label: label.replace(/''/g, "'"), class: cls, media }]);
  assert.deepEqual(Object.fromEntries(rows), Object.fromEntries(Object.entries(DISTRIBUTION_FORMAT_TABLE).map(([q, f]) => [q, { label: f.label, class: f.class, media: f.media }])));
});

test("the database's platforms, eras and media are exactly the parser's", () => {
  const rows = [...migration.matchAll(/\('([a-z0-9-]+)', '(Q\d+)', array\[([^\]]+)\], date '([\d-]+)', date '([\d-]+)'\)/g)].map(([, slug, q, media, start, end]) => [
    q,
    { slug, media: media.split(",").map((m) => m.trim().replace(/'/g, "")), start, end },
  ]);
  const expected = Object.fromEntries(Object.entries(PLATFORM_ERAS).map(([q, e]) => [q, { slug: e.slug, media: PLATFORM_MEDIA[q], start: e.launch, end: e.lateAfter }]));
  assert.deepEqual(Object.fromEntries(rows), expected);
});

test("evidence categories: only the two the policy knows, never a bare platform statement", () => {
  assert.deepEqual(parseEvidence("explicit_physical_format"), ["explicit_physical_format"]);
  assert.deepEqual(parseEvidence("explicit_physical_format, dated_market_release,explicit_physical_format"), ["explicit_physical_format", "dated_market_release"]);
  assert.throws(() => parseEvidence("platform_statement"));
  assert.throws(() => parseEvidence(""));
  assert.throws(() => parseEvidence(true));
});

test("stacks: scratch, or the demo only when asked; never the pilot or any other", () => {
  assert.equal(stackAllowed("scratch", "my-game-dex-scratch"), true);
  assert.equal(stackAllowed("demo", "my-game-dex-demo"), false);
  assert.equal(stackAllowed("demo", "my-game-dex-demo", { realDemo: true }), true);
  for (const [name, project] of [["pilot", "my-game-dex-pilot"], ["b1", "my-game-dex-b1"], ["test", "my-game-dex-test"], ["rehearsal", "my-game-dex-rehearsal"], [undefined, "my-game-dex"], ["scratch", "my-game-dex-demo"]]) {
    assert.equal(stackAllowed(name, project, { realDemo: true }), false, `${name} ${project}`);
  }
});

test("holds: every duplicate candidate is held at staging, with a reason; nothing else", () => {
  const report = {
    items: [
      { id: "Q1", outcome: "create", flags: [] },
      { id: "Q2", outcome: "duplicate", flags: ["catalog_title_match_same_platform"], catalog: [{ title: "Same Name" }] },
      { id: "Q3", outcome: "create", flags: ["title_collision_in_batch"] },
      { id: "Q4", outcome: "create", flags: ["external_id_shared_in_batch"] },
      { id: "Q5", outcome: "create", flags: ["catalog_title_match_other_platform"] },
      { id: "Q6", outcome: "held", flags: ["title_collision_in_batch"] },
    ],
  };
  const notes = autoPublicationHolds(report);
  assert.equal(notes.format, EDITORIAL_NOTES.format);
  assert.deepEqual(Object.keys(notes.records).sort(), ["Q2", "Q3", "Q4"]);
  assert.match(notes.records.Q2.reason, /same title \(Same Name\)/);
  for (const n of Object.values(notes.records)) assert.equal(n.hold, true);
  // The importer accepts the file and stages those records held, never applied.
  const entry = (id) => ({ entity_type: "game", external_id: id, payload: { title: id, source: { revision: 1 } }, flags: [] });
  const staged = stagingEntries({ entries: ["Q1", "Q2", "Q3", "Q4", "Q5"].map(entry), ids: ["Q1", "Q2", "Q3", "Q4", "Q5"], snapshotSha256: "a".repeat(64), notes });
  assert.deepEqual(staged.filter((e) => e.review_reason).map((e) => e.external_id), ["Q2", "Q3", "Q4"]);
  assert.match(staged.find((e) => e.external_id === "Q2").review_reason, /^Editorial hold \(automated duplicate check\): Possible duplicate/);
});

test("known source errors: held for their platform only, with their reason; a known error wins over a duplicate hold", () => {
  const known = JSON.parse(readFileSync(KNOWN_ERRORS_FILE, "utf8"));
  const batman = known.records.find((e) => e.external_id === "Q971338");
  assert.equal(batman.platform, "snes");
  const report = { items: [{ id: "Q971338", outcome: "create", flags: ["title_collision_in_batch"] }, { id: "Q1", outcome: "create", flags: [] }] };
  const snes = autoPublicationHolds(report, { knownErrors: known, platform: "snes" });
  assert.deepEqual(snes.records.Q971338, { category: "known source error", hold: true, reason: batman.reason });
  assert.equal(snes.records.Q1, undefined);
  assert.equal(autoPublicationHolds(report, { knownErrors: known, platform: "game-boy" }).records.Q971338.category, "automated duplicate check", "the Game Boy is untouched");
  const entry = (id) => ({ entity_type: "game", external_id: id, payload: { title: id, source: { revision: 1 } }, flags: [] });
  const staged = stagingEntries({ entries: [entry("Q971338"), entry("Q1")], ids: ["Q971338", "Q1"], snapshotSha256: "a".repeat(64), notes: snes });
  assert.ok(staged[1].review_reason.length <= 200 && staged.find((e) => e.external_id === "Q971338").review_reason.startsWith("Editorial hold (known source error): Wrong platform"));
  assert.throws(() => autoPublicationHolds(report, { knownErrors: { format: "x", version: 1 }, platform: "snes" }));
});

test("summary: groups and counts, with already-public pairings apart", () => {
  const rows = [
    { eligible: true, evidence_category: "explicit_physical_format", pairing_status: "under_review", game_status: "under_review", reasons: [] },
    { eligible: true, evidence_category: "dated_market_release", pairing_status: "under_review", game_status: "published", reasons: [] },
    { eligible: false, evidence_category: null, pairing_status: "under_review", game_status: "under_review", reasons: ["physical_evidence_missing"] },
    { eligible: false, evidence_category: null, pairing_status: "under_review", game_status: "under_review", reasons: ["duplicate_candidate_same_platform", "physical_evidence_missing"] },
    { eligible: false, evidence_category: null, pairing_status: "under_review", game_status: "under_review", reasons: ["flag: distribution_non_physical", "physical_evidence_conflicting"] },
    { eligible: false, evidence_category: "explicit_physical_format", pairing_status: "published", game_status: "published", reasons: ["flag: many_platforms"] },
  ];
  const s = summarize(rows);
  assert.deepEqual(s.eligible, { explicit_physical_format: 1, dated_market_release_inferred: 1, new_games: 1, new_pairings_existing_games: 1 });
  assert.equal(s.already_published, 1);
  assert.deepEqual(s.held_by_group, { missing_physical_evidence: 1, possible_duplicate: 1, distribution_exception: 1 });
  assert.equal(groupOf(["flag: other_instance_of"]), "distribution_exception");
  assert.equal(groupOf(["inferred_evidence_excluded: download service period"]), "distribution_exception");
  assert.equal(groupOf(["held_at_staging: known source error", "not_applied"]), "known_source_error");
  assert.equal(groupOf(["critical: conflicting_identifiers"]), "identity_conflict");
  assert.equal(groupOf(["inferred_evidence_not_permitted_on_platform"]), "missing_physical_evidence");
  assert.equal(groupOf(["release_date_imprecise"]), "imprecise_date_or_title");
  assert.equal(groupOf(["evidence_category_not_enabled: dated_market_release"]), "awaiting_dated_market_release_decision");
  assert.equal(groupOf(["change_request_open"]), "other");
});

test("ACP-2: every canonical platform has a Wikidata item, an era and media; the Family Computer is the NES's alias only", () => {
  assert.equal(Object.keys(WIKIDATA_PLATFORMS).length, 59);
  for (const [slug, qid] of Object.entries(WIKIDATA_PLATFORMS)) {
    assert.equal(PLATFORM_ERAS[qid]?.slug, slug, slug);
    assert.ok(PLATFORM_MEDIA[qid]?.length, slug);
  }
  assert.equal(new Set(Object.values(WIKIDATA_PLATFORMS)).size, 59, "one item per platform");
  assert.deepEqual(WIKIDATA_PLATFORM_ALIASES, { nes: ["Q491640"] });
  assert.deepEqual(PLATFORM_SOURCE_ALIASES, { [WIKIDATA_PLATFORMS.nes]: ["Q491640"] });
  assert.ok(!Object.values(WIKIDATA_PLATFORMS).includes("Q491640"), "not a platform of its own");
  assert.notEqual(WIKIDATA_PLATFORMS["famicom-disk-system"], "Q491640");
});

test("ACP-2: a statement about the Family Computer is about the NES, and never about another platform", () => {
  const time = (t) => ({ time: `+${t}T00:00:00Z`, precision: 11 });
  const qualified = (q) => ({ P400: [{ datavalue: { value: { id: q } } }], P291: [{ datavalue: { value: { id: "Q17" } } }] });
  const entity = {
    id: "Q9990001",
    lastrevid: 1,
    labels: { en: { value: "Acp Famicom Only" } },
    claims: {
      P31: [{ mainsnak: { datavalue: { value: { id: "Q7889" } } } }],
      P400: [{ mainsnak: { datavalue: { value: { id: "Q491640" } } } }],
      P577: [{ mainsnak: { datavalue: { value: time("1986-04-01") } }, qualifiers: qualified("Q491640") }],
      P437: [{ mainsnak: { datavalue: { value: { id: "Q633454" } } }, qualifiers: { P400: [{ datavalue: { value: { id: "Q491640" } } }] } }],
    },
  };
  const nes = entityToEntry(entity, WIKIDATA_PLATFORMS.nes);
  assert.equal(nes.ignore_reason, undefined, "a Family Computer item is on the NES");
  assert.deepEqual(nes.payload.source.platform_first_release, { value: "1986-04-01", precision: "day" }, "its Family Computer date is the NES date");
  assert.deepEqual(nes.payload.source.platforms, ["Q491640"], "the source keeps what it states");
  assert.deepEqual(distributionFlags(nes.payload.source.distribution, WIKIDATA_PLATFORMS.nes), [], "its Family Computer cartridge statement is about the NES");
  assert.equal(entityToEntry(entity, WIKIDATA_PLATFORMS["famicom-disk-system"]).ignore_reason, "not on this platform", "never the Famicom Disk System");
  assert.equal(entityToEntry(entity, WIKIDATA_PLATFORMS.snes).ignore_reason, "not on this platform");
  assert.deepEqual(distributionFlags(nes.payload.source.distribution, WIKIDATA_PLATFORMS["game-boy"]), [], "a statement for another platform is ignored there");
});

test("ACP-2: new hold groups", () => {
  assert.equal(groupOf(["physical_evidence_ambiguous"]), "ambiguous_physical_evidence");
  assert.equal(groupOf(["release_date_in_future"]), "distribution_exception");
  assert.equal(groupOf(["inferred_evidence_excluded: excluded medium stated"]), "distribution_exception");
  assert.equal(groupOf(["inferred_evidence_excluded: excluded platform stated"]), "distribution_exception");
});
