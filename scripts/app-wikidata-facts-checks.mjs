/**
 * Catalog data completion: the Wikidata developers, publishers and genres already stored for a
 * published game, on Game Details. Scratch stack only, with a local stand-in for Wikidata
 * (synthetic data; no network):
 *   1. A game with only Wikidata facts shows them by name, in their own panel and the hero,
 *      credited to Wikidata with a link to the item; an id without a name is left out; no raw id
 *      is shown anywhere.
 *   2. IGDB first, field by field: an IGDB game missing its publishers shows Wikidata's
 *      publisher only; IGDB's developer and genre stay, Wikidata's never mixed in.
 *   3. Missing values: ids Wikidata has no name for, and a failed lookup, show nothing (no
 *      panel, no ids, no error); a game's facts never appear on another game's page.
 *   4. Bounded and cached: one label request per game for repeated visits, naming
 *      only that game's ids (at most 50), with the operator's User-Agent.
 *   5. The read is the app server's only: the publishable key (signed out) can't call it.
 *   6. Phone width: the panel is shown and the page doesn't scroll sideways.
 *
 *   npm run build && MGD_STACK=scratch node scripts/app-wikidata-facts-checks.mjs
 */
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { chromium } from "playwright-core";

import { api, appErrorLines, check, psql, publishableKey, results, section, startApp, stopApp } from "./app-harness.mjs";
import { installFixture, removeFixture } from "./catalog-fixture.mjs";

if (process.env.MGD_STACK !== "scratch") {
  console.error("Refusing: the Wikidata facts checks run on the scratch stack only (MGD_STACK=scratch).");
  process.exit(2);
}
const sql = (s) => psql(s);
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

// ---- the stand-in -------------------------------------------------------------------
const LABELS = { Q9101: "Starfall Studio", Q9102: "Comet Publishing", Q9103: "platform game", Q9201: "Wrong Developer", Q9202: "Meadow Press", Q9203: "puzzle video game" };
const FAILING = "Q9401"; // any request naming it fails
const seen = [];
const wikidata = createServer((req, res) => {
  const p = new URL(req.url, "http://127.0.0.1").searchParams;
  const ids = (p.get("ids") ?? "").split("|").filter(Boolean);
  seen.push({ action: p.get("action"), props: p.get("props"), ids, agent: req.headers["user-agent"] });
  res.writeHead(ids.includes(FAILING) ? 503 : 200, { "content-type": "application/json" });
  if (ids.includes(FAILING)) return res.end(JSON.stringify({ error: "down" }));
  res.end(JSON.stringify({ entities: Object.fromEntries(ids.map((id) => [id, LABELS[id] ? { labels: { en: { value: LABELS[id] } } } : { missing: "" }])) }));
});
await new Promise((resolve) => wikidata.listen(0, "127.0.0.1", resolve));
process.env.MGD_WIKIDATA_API_URL = `http://127.0.0.1:${wikidata.address().port}/w/api.php`;
process.env.WIKIDATA_USER_AGENT = "MyGameDexChecks/1.0 (https://example.test/checks)";
const requestsFor = (id) => seen.filter((s) => s.ids.includes(id)).length;

// The fixture's games and what Wikidata's record says about each.
const FACTS = {
  "starfall-odyssey": { item: "Q9100", developers: ["Q9101"], publishers: ["Q9102"], genres: ["Q9103", "Q9104"] }, // Q9104 has no name
  "quiet-meadow": { item: "Q9200", developers: ["Q9201"], publishers: ["Q9202"], genres: ["Q9203"] }, // IGDB has developer and genre, no publisher
  "neon-drift-racing": { item: "Q9300", developers: ["Q9301"], publishers: ["Q9302"], genres: ["Q9303"] }, // no names at all
  "the-crystal-warden": { item: "Q9400", developers: [FAILING], publishers: [], genres: [] }, // the lookup fails
};
let run = null;
let providersBefore = null; // the two providers' clearance as found, put back afterwards
let browser = null;
try {
  section("Setup: the catalog fixture, with Wikidata records and one IGDB record");
  installFixture();
  const id = Object.fromEntries(Object.keys(FACTS).map((slug) => [slug, sql(`select id from public.games where slug = ${lit(slug)} and status = 'published';`)]));
  check("the four fixture games are published", Object.values(id).every(Boolean), JSON.stringify(id));
  providersBefore = sql("select jsonb_agg(to_jsonb(p)) from private.external_providers p where code in ('wikidata', 'igdb');");
  run = sql(`insert into private.import_runs (provider_code, platform_id, source_name, source_sha256, source_fetched_at, status, reason, finished_at)
    select 'wikidata', p.id, 'wikidata-facts-checks.json', encode(sha256(convert_to('wdf-${randomBytes(4).toString("hex")}', 'UTF8')), 'hex'), now(), 'completed', 'Wikidata facts checks', now()
    from public.platforms p where p.slug = 'snes' returning id;`);
  for (const [slug, f] of Object.entries(FACTS)) {
    sql(`insert into private.provider_records (provider_code, entity_type, external_id, payload, payload_sha256, import_run_id, status, matched_game_id)
      values ('wikidata', 'game', ${lit(f.item)}, ${lit(JSON.stringify({ title: slug, source: { developers: f.developers, publishers: f.publishers, genres: f.genres } }))}::jsonb,
        encode(sha256(convert_to(${lit(`wdf-${slug}-${run}`)}, 'UTF8')), 'hex'), ${lit(run)}, 'promoted', ${lit(id[slug])});
      insert into private.external_references (provider_code, external_id, game_id) values ('wikidata', ${lit(f.item)}, ${lit(id[slug])});`);
  }
  // IGDB's record for Quiet Meadow: a developer and a genre, no publisher.
  sql(`select private.record_provider_clearance(code, true, 'https://example.test/terms', repeat('4', 64), 'Wikidata facts checks: synthetic basis') from private.external_providers where code in ('wikidata', 'igdb');
    insert into private.provider_records (provider_code, entity_type, external_id, payload, payload_sha256, import_run_id, status, matched_game_id)
      values ('igdb', 'game', '990001', ${lit(JSON.stringify({ id: "990001", name: "Quiet Meadow", url: "https://www.igdb.com/games/quiet-meadow", summary: "A synthetic IGDB summary.", developers: ["Meadow Works"], publishers: [], genres: ["Adventure"] }))}::jsonb,
        encode(sha256(convert_to('wdf-igdb-${run}', 'UTF8')), 'hex'), ${lit(run)}, 'matched', ${lit(id["quiet-meadow"])});
    insert into private.external_references (provider_code, external_id, game_id) values ('igdb', '990001', ${lit(id["quiet-meadow"])});`);

  section("The read is the app server's only");
  const anon = await fetch(`${api}/rest/v1/rpc/get_game_wikidata_facts`, { method: "POST", headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_games: [id["starfall-odyssey"]] }) });
  check("signed out, the publishable key can't call get_game_wikidata_facts", anon.status === 401 || anon.status === 403 || anon.status === 404, `HTTP ${anon.status}`);

  const origin = await startApp(3311);
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const open = async (slug, viewport = { width: 1280, height: 1600 }) => {
    const page = await browser.newPage({ viewport });
    const res = await page.goto(`${origin}/games/${slug}`, { waitUntil: "networkidle" });
    const text = (sel) => page.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ")).catch(() => null);
    const info = {
      status: res.status(),
      main: await text("main"),
      hero: await text("[data-hero-meta]"),
      igdb: await text("[data-provider-facts]"),
      wikidata: await text("[data-wikidata-facts]"),
      credit: await page.locator("[data-wikidata-credit] a").first().getAttribute("href").catch(() => null),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    };
    await page.close();
    return info;
  };
  const rawId = (text) => /\bQ9\d{3}\b/.test(text ?? "");

  section("Wikidata only: names, credited, never ids");
  const star = await open("starfall-odyssey");
  check("Starfall Odyssey's page loads", star.status === 200, `HTTP ${star.status}`);
  check("its Wikidata panel names the developer, publisher and genre", ["Starfall Studio", "Comet Publishing", "Platform game"].every((n) => star.wikidata?.includes(n)), star.wikidata);
  check("a genre Wikidata has no name for is left out", star.wikidata?.includes("Genre Platform game") && !star.wikidata.includes("Genres"), star.wikidata);
  check("credited to Wikidata, linking to the game's item", star.credit === "https://www.wikidata.org/wiki/Q9100", star.credit);
  check("the hero shows the developer and genre, marked as Wikidata's", star.hero?.includes("Starfall Studio (from Wikidata)") && star.hero.includes("Platform game (from Wikidata)"), star.hero);
  check("no IGDB panel for a game IGDB doesn't cover", star.igdb === null);
  check("no raw Wikidata id anywhere on the page", !rawId(star.main));

  section("IGDB first, field by field");
  const meadow = await open("quiet-meadow");
  check("IGDB's developer and genre stay in IGDB's panel", meadow.igdb?.includes("Meadow Works") && meadow.igdb.includes("Adventure"), meadow.igdb);
  check("Wikidata fills only the publisher IGDB lacks", meadow.wikidata?.includes("Meadow Press") && !meadow.wikidata.includes("Developer") && !meadow.wikidata.includes("Genre"), meadow.wikidata);
  check("Wikidata's developer and genre are never shown over IGDB's", !meadow.main?.includes("Wrong Developer") && !meadow.main?.includes("Puzzle video game"));
  check("the hero's developer is IGDB's", meadow.hero?.includes("Meadow Works (from IGDB)"), meadow.hero);

  section("Missing values and isolation");
  const neon = await open("neon-drift-racing");
  check("ids without names: no Wikidata panel, no ids", neon.status === 200 && neon.wikidata === null && !rawId(neon.main), neon.wikidata);
  const warden = await open("the-crystal-warden");
  check("a failed lookup: the page loads, with no Wikidata panel and no ids", warden.status === 200 && warden.wikidata === null && !rawId(warden.main), warden.wikidata);
  check("one game's names never appear on another's page", !neon.main?.includes("Starfall Studio") && !warden.main?.includes("Comet Publishing") && !star.main?.includes("Meadow Press"));

  section("Bounded and cached");
  for (let i = 0; i < 3; i += 1) await open("starfall-odyssey");
  check("Starfall Odyssey's names: one request for four visits", requestsFor("Q9101") === 1, `${requestsFor("Q9101")} requests`);
  check("each request names only that game's ids, sorted, at most 50", seen.every((s) => s.action === "wbgetentities" && s.props === "labels" && s.ids.length <= 50 && s.ids.join() === [...s.ids].sort().join()), JSON.stringify(seen.map((s) => s.ids)));
  check("every request carries the operator's User-Agent", seen.every((s) => s.agent === process.env.WIKIDATA_USER_AGENT));

  section("Phone width");
  const phone = await open("starfall-odyssey", { width: 390, height: 2400 });
  check("the Wikidata panel is shown on a phone", phone.wikidata?.includes("Starfall Studio"), phone.wikidata);
  check("the page doesn't scroll sideways", !phone.overflow);

  const appErrors = appErrorLines();
  check("the app logged no errors", appErrors.length === 0, appErrors.slice(0, 3).join(" | "));
} catch (error) {
  check("the checks ran to the end", false, String(error.message).split("\n")[0]);
} finally {
  await browser?.close();
  await stopApp();
  wikidata.close();
  try {
    sql(`begin;
delete from private.external_references where (provider_code = 'wikidata' and external_id in ('Q9100', 'Q9200', 'Q9300', 'Q9400')) or (provider_code = 'igdb' and external_id = '990001');
delete from private.provider_records where import_run_id = ${run ? lit(run) : "null"};
delete from private.import_runs where id = ${run ? lit(run) : "null"};
${providersBefore ? `update private.external_providers p set (commercial_use_cleared, terms_url, terms_sha256, terms_reviewed_at, cleared_note) = (b.commercial_use_cleared, b.terms_url, b.terms_sha256, b.terms_reviewed_at, b.cleared_note)
  from jsonb_populate_recordset(null::private.external_providers, ${lit(providersBefore)}::jsonb) b where b.code = p.code;` : ""}
commit;`);
    removeFixture();
  } catch (error) {
    check("the scratch stack was put back", false, String(error.message).split("\n")[0]);
  }
}
console.log(`\napp-wikidata-facts-checks: ${results.passed} passed, ${results.failed} failed`);
process.exit(results.failed === 0 ? 0 : 1);
