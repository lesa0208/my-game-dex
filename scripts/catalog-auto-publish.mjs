/**
 * ACP-1: the automated catalog publication pipeline's operator command. The policy itself lives in
 * the database (migration 20270103100100, private.auto_publication_assess and
 * private.auto_publish_import_run; policy acp-2 since migration 20270104100000, which covers every
 * canonical platform), which decides from the run's own stored records; this command
 * only prepares staging holds, asks for the assessment, and calls publication in chunks.
 *
 *   node scripts/catalog-auto-publish.mjs holds --dir <snapshot dir> --platform snes --catalog <catalog export> --out <notes.json>
 *        [--known-errors <file>]
 *        Pure: the dry run (wikidata-entities.mjs dryRun) against the catalog export, and an
 *        editorial-notes file holding every duplicate candidate (a same-platform title match, a
 *        title collision within the batch, a shared IGDB or MobyGames id) and every known source
 *        error for the platform (scripts/catalog-known-source-errors.json by default), for
 *        catalog-import.mjs import --entities --notes: held records are staged, never applied.
 *   MGD_STACK=scratch node scripts/catalog-auto-publish.mjs evaluate --run <id> [--evidence explicit_physical_format,dated_market_release] [--out <file.json>]
 *        Read only: the policy applied to the run; counts by evidence category and reason.
 *   MGD_STACK=scratch node scripts/catalog-auto-publish.mjs publish --run <id> --evidence explicit_physical_format[,dated_market_release] [--chunk 200]
 *        Publishes the eligible records, a chunk per transaction, until none remains. Idempotent
 *        and resumable: run it again after an interruption, and only what's left is published.
 *   MGD_STACK=scratch node scripts/catalog-auto-publish.mjs report --run <id>
 *
 * Stacks: scratch, or the demo with --real-demo (an approved import only). Never the pilot, B1,
 * rehearsal, development or the test stack. Connects as the database owner through the stack's
 * own database container (an operator step, like provider clearance); no key is read or printed.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { outsideRepo } from "./catalog-import.mjs";
import { WIKIDATA_PLATFORMS } from "./catalog-import-sources.mjs";
import { dryRun, EDITORIAL_NOTES, parseWikidataEntities } from "./wikidata-entities.mjs";

export const POLICY = "acp-2";
export const KNOWN_ERRORS_FILE = join(dirname(fileURLToPath(import.meta.url)), "catalog-known-source-errors.json");
export const EVIDENCE_CATEGORIES = ["explicit_physical_format", "dated_market_release"];

const fail = (message) => {
  console.error(message);
  process.exit(2);
};

/** The evidence categories named on the command line, checked. */
export function parseEvidence(value) {
  if (typeof value !== "string" || !value.trim()) throw new Error("--evidence names one or more of: " + EVIDENCE_CATEGORIES.join(", "));
  const list = [...new Set(value.split(",").map((s) => s.trim()).filter(Boolean))];
  const unknown = list.filter((c) => !EVIDENCE_CATEGORIES.includes(c));
  if (unknown.length || !list.length) throw new Error(`Unknown evidence category: ${unknown.join(", ") || "(none)"}`);
  return list;
}

/** Whether this command may write to the stack: scratch, or the demo when asked explicitly. */
export function stackAllowed(stackName, projectId, { realDemo = false } = {}) {
  if (stackName === "scratch" && projectId === "my-game-dex-scratch") return true;
  if (stackName === "demo" && projectId === "my-game-dex-demo" && realDemo) return true;
  return false;
}

/** The duplicate candidates of a dry run, and the platform's known source errors, as an editorial-notes file that holds them at staging. */
export function autoPublicationHolds(report, { knownErrors = null, platform = null } = {}) {
  const records = {};
  for (const it of report.items ?? []) {
    const why = [];
    if (it.outcome === "duplicate" || (it.flags ?? []).includes("catalog_title_match_same_platform")) {
      why.push(`a catalog game on this platform has the same title (${(it.catalog ?? []).map((c) => c.title).join(" | ") || "unnamed"})`);
    }
    if ((it.flags ?? []).includes("title_collision_in_batch")) why.push("another record in this batch has the same title");
    if ((it.flags ?? []).includes("external_id_shared_in_batch")) why.push("another record in this batch has the same IGDB or MobyGames id");
    if (why.length && it.outcome !== "held") records[it.id] = { category: "automated duplicate check", hold: true, reason: `Possible duplicate: ${why.join("; ")}.` };
  }
  // Known source errors: data, held whatever else the record carries (a known error wins).
  const inReport = new Set((report.items ?? []).filter((it) => it.outcome !== "held").map((it) => it.id));
  if (knownErrors) {
    if (knownErrors.format !== "mgd-known-source-errors" || knownErrors.version !== 1) throw new Error("Not a version 1 known-source-errors file.");
    for (const e of knownErrors.records ?? []) {
      if (e.platform !== platform || e.provider !== "wikidata" || !inReport.has(e.external_id)) continue;
      if (!String(e.reason ?? "").trim()) throw new Error(`${e.external_id}: a known source error needs a reason.`);
      records[e.external_id] = { category: "known source error", hold: true, reason: e.reason.trim() };
    }
  }
  return { ...EDITORIAL_NOTES, generated_by: "catalog-auto-publish.mjs holds", records };
}

const REASON_GROUPS = [
  ["known_source_error", (r) => r === "held_at_staging: known source error"],
  ["possible_duplicate", (r) => r === "duplicate_candidate_same_platform" || r === "external_id_shared" || r === "held_at_staging: automated duplicate check" || r === "held_at_staging"],
  // Not a retail physical release on this platform: digital, broadcast, download service, a port or
  // compilation appearance without explicit evidence, a prohibited type (ROM hack, prototype,
  // cancelled, mod, compilation), or a date outside the platform's era.
  ["distribution_exception", (r) => r.startsWith("inferred_evidence_excluded") || r === "physical_evidence_conflicting" || r === "flag: distribution_non_physical" || r === "release_date_in_future"
    || r === "critical: physical_eligibility_unsupported" || r === "flag: other_instance_of" || r === "source_other_type" || r === "source_not_video_game"
    || r === "critical: wrong_identity_or_type" || r === "platform_date_outside_era" || r.startsWith("flag: platform_date")],
  ["identity_conflict", (r) => ["wikidata_link_conflict", "external_ids_multiple", "game_unavailable", "flag: external_ids_multiple",
    "critical: distinct_games_merged", "critical: conflicting_identifiers", "critical: conflicting_duplicate_identities"].includes(r)],
  // An unqualified physical statement that may be about another of the item's platforms (acp-2).
  ["ambiguous_physical_evidence", (r) => r === "physical_evidence_ambiguous"],
  ["missing_physical_evidence", (r) => r === "physical_evidence_missing" || r === "inferred_evidence_not_permitted_on_platform"],
  ["imprecise_date_or_title", (r) => ["release_date_imprecise", "title_not_english_label", "flag: no_release_date", "flag: year_precision_only", "flag: mul_label_only"].includes(r)],
  ["awaiting_dated_market_release_decision", (r) => r === "evidence_category_not_enabled: dated_market_release"],
];

/** Each held record's first matching group, in the order above; anything else is "other". */
export function groupOf(reasons) {
  for (const [name, test] of REASON_GROUPS) if (reasons.some(test)) return name;
  return "other";
}

/** Counts for the report: eligibility, evidence categories, hold groups and every reason. */
export function summarize(rows) {
  const count = (pred) => rows.filter(pred).length;
  const reasons = {};
  for (const r of rows) for (const x of r.reasons) reasons[x] = (reasons[x] ?? 0) + 1;
  const groups = {};
  for (const r of rows.filter((x) => !x.eligible && x.pairing_status !== "published")) groups[groupOf(r.reasons)] = (groups[groupOf(r.reasons)] ?? 0) + 1;
  return {
    records: rows.length,
    already_published: count((r) => r.pairing_status === "published"),
    eligible: {
      explicit_physical_format: count((r) => r.eligible && r.pairing_status !== "published" && r.evidence_category === "explicit_physical_format"),
      dated_market_release_inferred: count((r) => r.eligible && r.pairing_status !== "published" && r.evidence_category === "dated_market_release"),
      new_games: count((r) => r.eligible && r.pairing_status !== "published" && r.game_status !== "published"),
      new_pairings_existing_games: count((r) => r.eligible && r.pairing_status !== "published" && r.game_status === "published"),
    },
    // The evidence each record carries, whatever else holds it.
    evidence_of_all_records: {
      explicit_physical_format: count((r) => r.evidence_category === "explicit_physical_format"),
      dated_market_release: count((r) => r.evidence_category === "dated_market_release" || (r.reasons ?? []).includes("evidence_category_not_enabled: dated_market_release")),
      conflicting: count((r) => r.reasons.includes("physical_evidence_conflicting")),
      missing: count((r) => r.reasons.includes("physical_evidence_missing")),
    },
    held_by_group: groups,
    reasons: Object.fromEntries(Object.entries(reasons).sort((a, b) => b[1] - a[1])),
  };
}

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) o[a.slice(2)] = true;
      else o[a.slice(2)] = argv[++i];
    } else o._.push(a);
  }
  return o;
}

async function stackDb(o) {
  const stack = await import("./lib/stack.mjs");
  if (!stackAllowed(stack.stackName, stack.projectId, { realDemo: o["real-demo"] === true })) {
    fail(`Refusing: ${stack.stackName ?? "no stack"} (${stack.projectId}). Automated publication runs on scratch, or on the demo with --real-demo for an approved import.`);
  }
  stack.stackStatus({ label: "automated publication" });
  const psql = (sql) =>
    execFileSync("docker", ["exec", "-i", stack.dbContainer, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"], {
      input: sql,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, MSYS_NO_PATHCONV: "1" },
    }).trim();
  return { psql, stack };
}

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const uuid = (s) => {
  if (!/^[0-9a-f-]{36}$/i.test(String(s ?? ""))) fail("--run must be an import run id.");
  return s;
};
const arrayLit = (list) => `array[${list.map(lit).join(", ")}]::text[]`;

function cmdHolds(o) {
  for (const k of ["dir", "platform", "catalog", "out"]) if (!o[k] || o[k] === true) fail(`--${k} is required.`);
  if (!outsideRepo(o.out)) fail("The notes file stays outside the repository, with the snapshot.");
  const qid = WIKIDATA_PLATFORMS[o.platform];
  if (!qid) fail(`No Wikidata item for ${o.platform}.`);
  const selection = JSON.parse(readFileSync(join(o.dir, `selection-${o.platform}.json`), "utf8"));
  const ids = new Set(selection.ids);
  const entries = parseWikidataEntities(readFileSync(join(o.dir, "entities.json"), "utf8"), qid).filter((e) => ids.has(e.external_id));
  const catalog = JSON.parse(readFileSync(o.catalog, "utf8"));
  const knownErrors = JSON.parse(readFileSync(o["known-errors"] && o["known-errors"] !== true ? o["known-errors"] : KNOWN_ERRORS_FILE, "utf8"));
  const notes = autoPublicationHolds(dryRun({ selection, platformQid: qid, entries, catalog }), { knownErrors, platform: o.platform });
  mkdirSync(dirname(o.out), { recursive: true });
  writeFileSync(o.out, `${JSON.stringify(notes, null, 2)}\n`);
  const byCategory = {};
  for (const n of Object.values(notes.records)) byCategory[n.category] = (byCategory[n.category] ?? 0) + 1;
  console.log(JSON.stringify({ out: o.out, held: Object.keys(notes.records).length, by_category: byCategory }));
}

async function cmdEvaluate(o) {
  const { psql } = await stackDb(o);
  const evidence = parseEvidence(o.evidence ?? "explicit_physical_format");
  // Rolled back, never committed: the assessment writes nothing. (Not read only: the rights check
  // takes a share lock on the provider, as approval does.)
  const text = psql(`begin;
select coalesce(json_agg(a), '[]') from private.auto_publication_assess(${lit(uuid(o.run))}::uuid, ${lit(POLICY)}, ${arrayLit(evidence)}) a;
rollback;`);
  const rows = JSON.parse(text.includes("[") ? text.slice(text.indexOf("[")) : "[]");
  const summary = { policy: POLICY, evidence, run: o.run, ...summarize(rows) };
  if (o.out && o.out !== true) {
    if (!outsideRepo(o.out)) fail("Keep evaluations outside the repository.");
    writeFileSync(o.out, `${JSON.stringify({ summary, rows }, null, 2)}\n`);
  }
  console.log(JSON.stringify(summary, null, 2));
}

async function cmdPublish(o) {
  const { psql } = await stackDb(o);
  const evidence = parseEvidence(o.evidence);
  const chunk = o.chunk ? Number(o.chunk) : 200;
  if (!Number.isInteger(chunk) || chunk < 1 || chunk > 1000) fail("--chunk is 1 to 1000.");
  const total = { published_pairings: 0, published_games: 0, refused: 0 };
  for (let round = 1; ; round++) {
    const out = psql(`select private.auto_publish_import_run(${lit(uuid(o.run))}::uuid, ${lit(POLICY)}, ${arrayLit(evidence)}, ${chunk});`);
    const r = JSON.parse(out.split("\n").filter((l) => l.startsWith("{")).pop());
    for (const k of Object.keys(total)) total[k] += r[k];
    console.log(`round ${round}: published ${r.published_pairings} pairings (${r.published_games} new games), ${r.refused} refused, ${r.held} held, ${r.already_published} already published, ${r.remaining} remaining`);
    if (r.remaining === 0) {
      console.log(JSON.stringify({ policy: POLICY, evidence, run: o.run, ...total, held: r.held, already_published: r.already_published + r.published_pairings }, null, 2));
      return;
    }
  }
}

async function cmdReport(o) {
  const { psql } = await stackDb(o);
  const text = psql(`begin transaction read only;
select json_build_object(
  'decisions', (select coalesce(json_object_agg(k, n), '{}') from (select decision || coalesce(' / ' || evidence_category, '') as k, count(*) n from private.auto_publication_decisions where import_run_id = ${lit(uuid(o.run))}::uuid group by 1) x),
  'published_games', (select count(*) from private.auto_publication_decisions where import_run_id = ${lit(o.run)}::uuid and published_game),
  'audit_events', (select count(*) from private.audit_events where action = 'catalog_record_auto_published' and metadata ->> 'import_run_id' = ${lit(o.run)}
                     or (action = 'catalog_record_auto_published' and metadata #>> '{basis,import_run_id}' = ${lit(o.run)})),
  'held_reasons', (select coalesce(json_object_agg(r, n), '{}') from (select r, count(*) n from private.auto_publication_decisions, unnest(reasons) r where import_run_id = ${lit(o.run)}::uuid group by 1 order by 2 desc) x));
rollback;`);
  console.log(JSON.stringify(JSON.parse(text.split("\n").find((l) => l.startsWith("{"))), null, 2));
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const o = args(rest);
  const commands = { holds: cmdHolds, evaluate: cmdEvaluate, publish: cmdPublish, report: cmdReport };
  if (!commands[command]) fail("Usage: node scripts/catalog-auto-publish.mjs holds|evaluate|publish|report [options]. See the header of this file.");
  await commands[command](o);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => fail(error.message));
}
