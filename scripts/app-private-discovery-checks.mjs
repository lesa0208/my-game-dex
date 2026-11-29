/**
 * M19 Phase 2 "Search other sources", in a real browser with JavaScript (headless Edge or Chrome
 * through playwright-core), against a local stand-in for Wikidata so every answer is known. The
 * stand-in serves a real, trimmed Wikidata record (Super Mario World, Q853143, CC0) under
 * fictional titles, as the enrichment checks do.
 *
 *   - Explore's empty search offers it; one likely result fills in Add a Private Game; the game is
 *     added with the item's id, and its copy page shows it. Nothing reaches the catalog.
 *   - Two possible results: the collector chooses, and can drop the choice again.
 *   - No result, an unsupported platform and an outage: each says so, and manual entry stays.
 *   - A game the collector already has keeps its record: nothing is added or relinked.
 *   - Only the title and platform go to Wikidata: never notes, prices or anything else of the
 *     copy, and nothing at all signed out.
 *   - Pages audited with axe-core (WCAG 2.x A and AA) at a desktop and a phone width.
 *
 *   npm run build && MGD_TEST_STACK=scratch node scripts/test-stack.mjs run app:private-discovery-checks
 *
 * With MGD_SCREENSHOT_DIR set (outside the repository), it saves screenshots there.
 * The scratch or test stack only. Installs the catalog fixture, makes throwaway collectors, and
 * removes all of it at the end. Prints check names, never keys, tokens or cookies.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";

import { chromium } from "playwright-core";

import { appErrorLines, Browser, check, createUser, deleteUsers, formWith, isRedirect, psql, results, section, signInAs, startApp, stopApp, streamedRedirectTo } from "./app-harness.mjs";
import { installFixture, removeFixture } from "./catalog-fixture.mjs";
import { footprint } from "./lib/footprint.mjs";
import { stackName } from "./lib/stack.mjs";

if (stackName !== "scratch" && stackName !== "test") {
  console.error("Refusing: run on the scratch or test stack.");
  process.exit(2);
}

const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const LEFTOVER_TABLES = ["public.collection_items", "public.private_games", "public.games", "public.releases", "public.collection_item_private", "public.catalog_change_requests"];
const DESKTOP = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };
const shots = process.env.MGD_SCREENSHOT_DIR ?? null;
if (shots) mkdirSync(shots, { recursive: true });
const NOTE = `Bought at a fair ${randomBytes(4).toString("hex")}`;

// ---------------------------------------------------------------------------
// The stand-in for Wikidata
// ---------------------------------------------------------------------------

const MARIO = JSON.parse(readFileSync(new URL("./fixtures/wikidata-b1/real-q853143-trimmed.json", import.meta.url), "utf8")).entities.Q853143;
const copyOf = (id, title) => ({ ...structuredClone(MARIO), id, lastrevid: 4242, labels: { en: { language: "en", value: title } }, aliases: {} });
const TITLES = { one: "Zqv Comet Harbor", twin: "Zqv Twin Comet", none: "Zqv Nothing Here", flaky: "Zqv Flaky Comet", plain: "Zqv Plain Harbor" };
const ENTITIES = {
  Q990000701: copyOf("Q990000701", TITLES.one),
  // Two items with the same title (a game and its remake): both likely, so the collector chooses.
  Q990000801: copyOf("Q990000801", TITLES.twin),
  Q990000802: copyOf("Q990000802", TITLES.twin),
  Q990000901: copyOf("Q990000901", TITLES.plain),
  // M19 Phase 3: an item the catalog already has (the fixture's Quiet Meadow carries it).
  Q990001101: copyOf("Q990001101", "Zqv Meadow Star"),
};
const SEARCH = { [TITLES.one]: ["Q990000701"], [TITLES.twin]: ["Q990000801", "Q990000802"], [TITLES.none]: [], [TITLES.plain]: ["Q990000901"], "Zqv Meadow Star": ["Q990001101"] };
/** Wikidata ids this suite gives catalog games (M19 Phase 3), removed at the end. */
const REFERENCES = ["Q990000701", "Q990001101", "Q990000801"];
const LABELS = { Q170420: "Nintendo EAD", Q8093: "Nintendo" };
const seen = []; // every request's query string

const wikidata = createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const p = url.searchParams;
  const action = p.get("action");
  seen.push(url.search);
  const send = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (url.pathname !== "/w/api.php") return send(404, {});
  if (action === "wbsearchentities") {
    if (p.get("search") === TITLES.flaky) return send(503, { error: "down" });
    return send(200, { search: (SEARCH[p.get("search")] ?? []).map((id) => ({ id })) });
  }
  if (action === "wbgetentities") {
    const ids = (p.get("ids") ?? "").split("|");
    if (p.get("props") === "labels") return send(200, { entities: Object.fromEntries(ids.filter((id) => LABELS[id]).map((id) => [id, { labels: { en: { value: LABELS[id] } } }])) });
    return send(200, { entities: Object.fromEntries(ids.filter((id) => ENTITIES[id]).map((id) => [id, ENTITIES[id]])) });
  }
  return send(400, { error: "unknown action" });
});
await new Promise((resolve) => wikidata.listen(0, "127.0.0.1", resolve));
process.env.MGD_WIKIDATA_API_URL = `http://127.0.0.1:${wikidata.address().port}/w/api.php`;
process.env.WIKIDATA_USER_AGENT = "MyGameDexChecks/1.0 (https://example.test/checks)";

// ---------------------------------------------------------------------------

let browser;

async function collector(prefix) {
  const user = await createUser({ prefix });
  const http = new Browser();
  await signInAs(http, user, "/home");
  const welcome = await http.get("/welcome");
  await http.submit("/welcome", formWith(welcome.html, "handle"), { handle: `${prefix}_${randomBytes(5).toString("hex")}` });
  return { ...user, http };
}

async function signedInPage(origin, user, viewport) {
  const context = await browser.newContext({ viewport, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto(`${origin}/sign-in?next=${encodeURIComponent("/home")}`, { waitUntil: "networkidle" });
  await page.fill("#email", user.email);
  await page.fill("#password", user.password);
  await page.click('main button[type="submit"]');
  await page.waitForURL((u) => u.pathname === "/home");
  return page;
}

async function eventually(condition, ms = 10000) {
  const until = Date.now() + ms;
  for (;;) {
    if (await condition().catch(() => false)) return true;
    if (Date.now() > until) return false;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
const mainText = async (page) => (await page.locator("main").innerText().catch(() => "")).replace(/\s+/g, " ");

async function audit(page, name) {
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: axeSource });
  const found = await page.evaluate(async () => {
    const run = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] });
    return run.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => `${v.impact} ${v.id} ${String(v.nodes[0]?.target ?? "")}`);
  });
  const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: window.innerWidth }));
  const size = page.viewportSize()?.width === PHONE.width ? "phone" : "desktop";
  check(`${size} ${name}: no critical or serious axe findings`, found.length === 0, found.join("; "));
  check(`${size} ${name}: no sideways scrolling`, overflow.scroll <= overflow.view, `${overflow.scroll} > ${overflow.view}`);
}
/** A screenshot of the whole page, taken with the window as tall as the page. */
async function shot(page, name) {
  if (!shots) return;
  const viewport = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: viewport.width, height: Math.min(Math.max(height, viewport.height), 6000) });
  await page.screenshot({ path: join(shots, `${name}.png`) });
  await page.setViewportSize(viewport);
}

/** Opens Add a Private Game with a lookup for this title and platform. */
const lookUp = (page, origin, title, platform = "snes") =>
  page.goto(`${origin}/collection/private/new?${new URLSearchParams({ title, platform, search: "wikidata" })}`, { waitUntil: "networkidle" });
const resultIds = (page) => page.locator("main [data-discovery-result]").evaluateAll((items) => items.map((i) => i.getAttribute("data-discovery-result")));
const statusOf = (page) => page.locator("main [data-discovery-status]").getAttribute("data-discovery-status");
const wikidataOf = (userId, title) => psql(`select coalesce(wikidata_id, 'none') from public.private_games where owner_id = '${userId}' and title = '${title}';`);
const startingFootprint = footprint(psql, LEFTOVER_TABLES);

try {
  installFixture();
  const origin = await startApp(3298);
  for (const channel of process.env.A11Y_BROWSER ? [process.env.A11Y_BROWSER] : ["msedge", "chrome"]) {
    try {
      browser = await chromium.launch({ channel, headless: true });
      break;
    } catch {
      // Try the next one.
    }
  }
  if (!browser) throw new Error("Needs Microsoft Edge or Google Chrome installed.");
  const requestsBefore = psql("select count(*) from public.catalog_change_requests;");
  const gamesBefore = psql("select count(*) from public.games;");
  const releasesBefore = psql("select count(*) from public.releases;");
  const alex = await collector("pda");
  const desk = await signedInPage(origin, alex, DESKTOP);

  section("Explore offers other sources when the catalog has nothing");
  await desk.goto(`${origin}/explore?q=${encodeURIComponent(TITLES.one)}&platform=snes`, { waitUntil: "networkidle" });
  const offer = desk.locator("main").getByRole("link", { name: "Search other sources" });
  check("Explore's empty search offers Search other sources", await eventually(async () => (await offer.count()) === 1), (await mainText(desk)).slice(-300));
  check("beside Add a Private Game", (await desk.locator("main").getByRole("link", { name: "Add a Private Game" }).count()) >= 1);
  check("and nothing was asked of Wikidata yet", seen.length === 0, seen.join(" | "));
  await offer.click();
  await desk.waitForURL((u) => u.pathname === "/collection/private/new" && u.searchParams.get("search") === "wikidata");

  section("One likely result");
  check("it searches at once and lists the result", await eventually(async () => (await statusOf(desk)) === "single_match"), await mainText(desk));
  check("one result: the Wikidata item", (await resultIds(desk)).join() === "Q990000701", (await resultIds(desk)).join());
  const one = desk.locator('main [data-discovery-result="Q990000701"]');
  const oneText = (await one.innerText()).replace(/\s+/g, " ");
  check("with its title, platform, year and makers", oneText.includes(TITLES.one) && oneText.includes("Super Nintendo") && /\b(19|20)\d\d\b/.test(oneText) && oneText.includes("Nintendo EAD"), oneText);
  check("marked a likely match, with its Wikidata id as a link that opens in a new tab", oneText.includes("Likely match") && (await one.locator('a[href="https://www.wikidata.org/wiki/Q990000701"][target="_blank"]').count()) === 1);
  check("it says what happens next, and the manual form is still there", (await mainText(desk)).includes("One possible match") && (await desk.locator("main").getByRole("button", { name: "Add a Private Game" }).count()) === 1);
  check("only the title and platform were sent to Wikidata", seen.every((q) => !/notes|price|storage|fair/i.test(q)) && seen.some((q) => q.includes("wbsearchentities") && new URLSearchParams(q).get("search") === TITLES.one));
  await audit(desk, "search results");
  await shot(desk, "1-results-desktop");

  section("Choosing it fills in the form");
  await one.getByRole("link", { name: /^Use this game/ }).click();
  await desk.waitForURL((u) => u.searchParams.get("wikidata") === "Q990000701");
  const form = desk.locator("main form#add-private-game");
  check("the title is filled in from the item", (await form.locator('input[name="title"]').inputValue()) === TITLES.one);
  check("and the platform", (await form.locator('select[name="platform_id"] option:checked').innerText()).includes("Super Nintendo"));
  check("the form says it came from Wikidata and keeps the item's id", (await form.locator('[data-wikidata-prefill="Q990000701"]').count()) === 1 && (await form.locator('input[name="wikidata_id"]').inputValue()) === "Q990000701");
  check("the search is put away while the choice stands", (await desk.locator("main [data-other-sources]").count()) === 0);
  await audit(desk, "filled-in form");
  await shot(desk, "2-prefilled-desktop");
  const before = seen.length;
  await form.locator('select[name="region"]').selectOption("pal");
  await form.locator("summary").filter({ hasText: "Condition, purchase and notes" }).click();
  await form.locator('textarea[name="notes"]').fill(NOTE);
  await form.getByRole("button", { name: "Add a Private Game" }).click();
  await desk.waitForURL((u) => /^\/collection\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 15000 });
  check("adding it opens the new copy", await eventually(async () => (await mainText(desk)).includes("Added to your collection as a private game")));
  check("the private game keeps the Wikidata item's id", wikidataOf(alex.id, TITLES.one) === "Q990000701");
  check("its page shows it", await eventually(async () => (await mainText(desk)).includes("Q990000701")));
  check("the copy keeps what was entered, as before", psql(`select p.notes from public.collection_item_private p join public.collection_items c on c.id = p.item_id join public.private_games g on g.id = c.private_game_id where g.owner_id = '${alex.id}' and g.title = '${TITLES.one}';`) === NOTE);
  check("adding sent nothing to Wikidata", seen.length === before, seen.slice(before).join(" | "));
  check("nothing reached the catalog: no game, release, request", psql("select count(*) from public.games;") === gamesBefore && psql("select count(*) from public.releases;") === releasesBefore && psql("select count(*) from public.catalog_change_requests;") === requestsBefore);
  await shot(desk, "3-copy-page-desktop");

  section("Two possible results");
  await lookUp(desk, origin, TITLES.twin);
  check("both are listed, for the collector to choose", (await statusOf(desk)) === "ambiguous" && (await resultIds(desk)).join() === "Q990000801,Q990000802", (await resultIds(desk)).join());
  check("it says there are several", (await mainText(desk)).includes("Several possible matches"));
  await shot(desk, "4-ambiguous-desktop");
  await desk.locator('main [data-discovery-result="Q990000802"]').getByRole("link", { name: /^Use this game/ }).click();
  await desk.waitForURL((u) => u.searchParams.get("wikidata") === "Q990000802");
  check("the chosen one fills in the form", (await desk.locator('main input[name="wikidata_id"]').inputValue()) === "Q990000802");
  await desk.locator("main").getByRole("link", { name: "Don't use Wikidata" }).click();
  await desk.waitForURL((u) => !u.searchParams.has("wikidata"));
  check("dropping the choice keeps the title and removes the item", (await desk.locator('main input[name="title"]').inputValue()) === TITLES.twin && (await desk.locator('main input[name="wikidata_id"]').count()) === 0);
  check("without a search asked for, the page only offers one, in a single line", (await desk.locator("main [data-other-sources-offer]").getByRole("link", { name: "Search other sources" }).count()) === 1 && (await desk.locator("main [data-other-sources]").count()) === 0);

  section("No result, an unsupported platform, an outage");
  await lookUp(desk, origin, TITLES.none);
  check("no result says so, with no list", (await statusOf(desk)) === "no_match" && (await resultIds(desk)).length === 0 && (await mainText(desk)).includes(`Wikidata has no Super Nintendo Entertainment System game called “${TITLES.none}”`));
  check("and the manual form stays, with the title", (await desk.locator('main input[name="title"]').first().inputValue()) === TITLES.none && (await desk.locator("main").getByRole("button", { name: "Add a Private Game" }).count()) === 1);
  await shot(desk, "5-no-result-desktop");
  const beforeN64 = seen.length;
  await lookUp(desk, origin, TITLES.one, "nintendo-64");
  check("a platform Wikidata matching doesn't cover yet says so", (await statusOf(desk)) === "unsupported_platform" && (await mainText(desk)).includes("can't search Nintendo 64 games yet"));
  check("and asks Wikidata nothing", seen.length === beforeN64);
  await lookUp(desk, origin, TITLES.flaky);
  check("an outage says so, and the form stays", (await statusOf(desk)) === "failed" && (await mainText(desk)).includes("Wikidata didn't answer") && (await desk.locator("main").getByRole("button", { name: "Add a Private Game" }).count()) === 1);

  section("A game the collector already has keeps its record");
  await desk.goto(`${origin}/collection/private/new?${new URLSearchParams({ title: TITLES.plain, platform: "snes" })}`, { waitUntil: "networkidle" });
  await desk.locator("main form#add-private-game").getByRole("button", { name: "Add a Private Game" }).click();
  await desk.waitForURL((u) => /^\/collection\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 15000 });
  check("added by hand, it has no Wikidata item", wikidataOf(alex.id, TITLES.plain) === "none");
  await lookUp(desk, origin, TITLES.plain);
  await desk.locator('main [data-discovery-result="Q990000901"]').getByRole("link", { name: /^Use this game/ }).click();
  await desk.waitForURL((u) => u.searchParams.get("wikidata") === "Q990000901");
  await desk.locator("main form#add-private-game").getByRole("button", { name: "Add a Private Game" }).click();
  check("adding it again says they already have it", await eventually(async () => (await desk.locator("main [data-private-game-exists]").count()) === 1));
  check("nothing is added and its record isn't relinked", wikidataOf(alex.id, TITLES.plain) === "none" && psql(`select count(*) from public.collection_items c join public.private_games g on g.id = c.private_game_id where g.owner_id = '${alex.id}' and g.title = '${TITLES.plain}';`) === "1");

  // -------------------------------------------------------------------------
  // M19 Phase 3: linking a private game to the catalog game it is.
  section("Phase 3: the catalog now has the game a private game names");
  const published = (title) => psql(`select id || ' ' || slug from public.games where title = '${title}' and status = 'published' and merged_into_id is null order by id limit 1;`).split(" ");
  const [starfall] = published("Starfall Odyssey");
  // As an import would: the catalog's Starfall Odyssey carries the Wikidata item alex chose for Zqv Comet Harbor.
  psql(`insert into private.external_references (provider_code, external_id, game_id) values ('wikidata', 'Q990000701', '${starfall}');`);
  const cometGame = psql(`select id from public.private_games where owner_id = '${alex.id}' and title = '${TITLES.one}';`);
  const firstComet = psql(`select id from public.collection_items where private_game_id = '${cometGame}' order by id limit 1;`);
  await desk.goto(`${origin}/collection/${firstComet}`, { waitUntil: "networkidle" });
  await desk.locator("main").getByRole("button", { name: "Add another copy of this game" }).click();
  await desk.waitForURL((u) => /^\/collection\/[0-9a-f-]{36}$/.test(u.pathname) && !u.pathname.endsWith(firstComet), { timeout: 15000 });
  const cometIds = psql(`select string_agg(quote_literal(id::text), ',' order by id) from public.collection_items where private_game_id = '${cometGame}';`);
  const cometRows = () => psql(`select string_agg((to_jsonb(c) - 'updated_at' - 'claimed_game_id' - 'private_game_id')::text, '|' order by id) from public.collection_items c where id in (${cometIds});`);
  const cometPrivate = () => psql(`select string_agg((to_jsonb(p) - 'updated_at')::text, '|' order by item_id) from public.collection_item_private p where item_id in (${cometIds});`);
  const alexCopies = () => psql(`select count(*) from public.collection_items where owner_id = '${alex.id}';`);
  const shelfCopies = async (page) => {
    await page.goto(`${origin}/collection/systems/snes`, { waitUntil: "networkidle" });
    return /(\d+)\s*Copies/.exec(await mainText(page))?.[1] ?? "?";
  };
  const linkBefore = { rows: cometRows(), private: cometPrivate(), copies: alexCopies(), shelf: await shelfCopies(desk) };
  check("before: the private game has two copies, one with the notes entered when it was added", cometIds.split(",").length === 2 && linkBefore.private.includes(NOTE), cometIds);

  await desk.goto(`${origin}/collection/${firstComet}`, { waitUntil: "networkidle" });
  const linkBox = desk.locator("main details#link-catalog");
  check("its page offers the match, already open", (await linkBox.getAttribute("data-catalog-match")) === "wikidata" && (await linkBox.evaluate((d) => d.open)));
  const wikidataChoice = linkBox.locator(`[data-catalog-candidate="${starfall}"]`);
  check("the catalog game carrying its Wikidata item is chosen for the collector to confirm", (await wikidataChoice.getAttribute("data-via")) === "wikidata" && (await wikidataChoice.locator('input[type="radio"]').isChecked()));
  const summary = (await linkBox.locator("[data-link-summary]").innerText()).replace(/\s+/g, " ");
  check("before confirming it shows the private game, its platform, the catalog game and the Wikidata id", [TITLES.one, "Super Nintendo Entertainment System", "Starfall Odyssey", "Q990000701"].every((t) => summary.includes(t)), summary);
  check("and what happens to the copies", summary.includes("Your 2 copies move to it") && summary.includes("stay exactly as they are") && summary.includes("only you can see them"), summary);
  check("linking needs the confirmation ticked", await linkBox.locator('input[name="confirm"]').evaluate((i) => i.required && !i.checked));
  await audit(desk, "match and confirmation");
  await shot(desk, "8-match-desktop");
  // The same page on a phone, left open: its form is sent again after the link.
  const stale = await signedInPage(origin, alex, PHONE);
  await stale.goto(`${origin}/collection/${firstComet}`, { waitUntil: "networkidle" });
  await audit(stale, "match and confirmation");
  await shot(stale, "9-match-phone");

  await linkBox.locator('input[name="confirm"]').check();
  await linkBox.getByRole("button", { name: "Link to the catalog game" }).click();
  await desk.waitForURL((u) => u.searchParams.get("notice") === "private_linked", { timeout: 15000 });
  check("confirming opens the same copy, now the catalog game's", desk.url().includes(`/collection/${firstComet}`) && (await eventually(async () => (await mainText(desk)).includes("Linked to the catalog game"))) && (await desk.locator("main h1").innerText()).includes("Starfall Odyssey"));
  await shot(desk, "10-linked-desktop");
  check("after: both copies are copies of the catalog game, with no release chosen", psql(`select string_agg(coalesce(claimed_game_id::text, 'none') || ':' || coalesce(release_id::text, 'none') || ':' || coalesce(private_game_id::text, 'none'), ',') from public.collection_items where id in (${cometIds});`) === `${starfall}:none:none,${starfall}:none:none`);
  check("after: region, edition, condition, completeness and every other copy detail are unchanged", cometRows() === linkBefore.rows);
  check("after: notes, purchase and storage are unchanged", cometPrivate() === linkBefore.private);
  const shelfAfter = await shelfCopies(desk);
  check("after: the collection has the same number of copies, on the shelf too", alexCopies() === linkBefore.copies && shelfAfter === linkBefore.shelf, `${linkBefore.shelf} -> ${shelfAfter}`);
  check("after: the private game is gone, and nothing reached the catalog's records", psql(`select count(*) from public.private_games where id = '${cometGame}';`) === "0" && psql("select count(*) from public.games;") === gamesBefore && psql("select count(*) from public.catalog_change_requests;") === requestsBefore);

  await stale.locator('main details#link-catalog input[name="confirm"]').check();
  await stale.locator("main details#link-catalog").getByRole("button", { name: "Link to the catalog game" }).click();
  await stale.waitForURL((u) => u.searchParams.get("notice") === "private_linked", { timeout: 15000 });
  check("confirming again from a page left open says it's linked, and adds nothing", alexCopies() === linkBefore.copies && cometRows() === linkBefore.rows);
  await stale.context().close();

  section("Phase 3: a match by title only is never chosen");
  const addByHand = async (title) => {
    await desk.goto(`${origin}/collection/private/new?${new URLSearchParams({ title, platform: "snes" })}`, { waitUntil: "networkidle" });
    await desk.locator("main form#add-private-game").getByRole("button", { name: "Add a Private Game" }).click();
    await desk.waitForURL((u) => /^\/collection\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 15000 });
  };
  await addByHand("Twin Harbor");
  const titleBox = desk.locator("main details#link-catalog");
  check("a private game without a Wikidata match isn't offered one up front", (await titleBox.getAttribute("data-catalog-match")) === "title" && !(await titleBox.evaluate((d) => d.open)));
  await titleBox.locator("summary").click();
  // The fixture has two games called Twin Harbor: one on the SNES, one on the PC Engine.
  const harbors = psql("select string_agg(g.id::text, ',' order by g.id) from public.games g where g.title = 'Twin Harbor' and g.status = 'published';").split(",");
  const snesHarbor = psql("select g.id from public.games g join public.releases r on r.game_id = g.id join public.platforms p on p.id = r.platform_id where g.title = 'Twin Harbor' and p.slug = 'snes' limit 1;");
  check("the catalog game with its title on its platform is listed, as found by title only", (await titleBox.locator(`[data-catalog-candidate="${snesHarbor}"][data-via="title"]`).count()) === 1 && (await titleBox.innerText()).includes("Found by its title only"));
  check("the game of the same title on another platform isn't", harbors.length === 2 && (await titleBox.locator(`[data-catalog-candidate="${harbors.find((id) => id !== snesHarbor)}"]`).count()) === 0);
  check("and neither is chosen for the collector", (await titleBox.locator('input[type="radio"]:checked').count()) === 0);
  await shot(desk, "11-title-only-desktop");
  check("looking changes nothing: it stays a private game", psql(`select count(*) from public.private_games where owner_id = '${alex.id}' and title = 'Twin Harbor';`) === "1");

  section("Phase 3: no match");
  await addByHand(TITLES.none);
  const noneBox = desk.locator("main details#link-catalog");
  check("with no catalog game for it, it says so and stays as it is", (await noneBox.getAttribute("data-catalog-match")) === "none" && (await noneBox.evaluate((d) => { d.open = true; return d.innerText; })).includes("No catalog game matches it yet"));

  section("Phase 3: Wikidata discovery offers a catalog game it already has");
  const [meadow, meadowSlug] = published("Quiet Meadow");
  psql(`insert into private.external_references (provider_code, external_id, game_id) values ('wikidata', 'Q990001101', '${meadow}');`);
  await lookUp(desk, origin, "Zqv Meadow Star");
  const meadowCard = desk.locator('main [data-discovery-result="Q990001101"]');
  check("the result says it's already in the catalog", (await meadowCard.getAttribute("data-in-catalog")) === meadowSlug && (await meadowCard.innerText()).includes("Already in the catalog"));
  check("and opens the catalog game instead of making a private one", (await meadowCard.getByRole("link", { name: /^Open it in the catalog/ }).getAttribute("href")) === `/games/${meadowSlug}?platform=snes` && (await meadowCard.getByRole("link", { name: /^Use this game/ }).count()) === 0);
  check("the manual form is still there", (await desk.locator("main").getByRole("button", { name: "Add a Private Game" }).count()) === 1);
  await audit(desk, "catalog game in the results");
  await shot(desk, "12-discovery-in-catalog-desktop");
  await desk.goto(`${origin}/collection/private/new?${new URLSearchParams({ title: "Zqv Meadow Star", platform: "snes", wikidata: "Q990001101" })}`, { waitUntil: "networkidle" });
  check("a chosen item the catalog has is offered there too", (await desk.locator(`main [data-in-catalog="${meadowSlug}"]`).count()) === 1);

  // -------------------------------------------------------------------------
  // M19 Phase 4: the monthly check, run on the owner's visit to My Collection.
  section("Phase 4: the monthly check finds a game the catalog gained");
  await desk.goto(`${origin}/collection/private/new?${new URLSearchParams({ title: TITLES.twin, platform: "snes", wikidata: "Q990000801" })}`, { waitUntil: "networkidle" });
  await desk.locator("main form#add-private-game").getByRole("button", { name: "Add a Private Game" }).click();
  await desk.waitForURL((u) => /^\/collection\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 15000 });
  const twinComet = psql(`select id from public.private_games where owner_id = '${alex.id}' and title = '${TITLES.twin}';`);
  const nothingGame = psql(`select id from public.private_games where owner_id = '${alex.id}' and title = '${TITLES.none}';`);
  const harborGame = psql(`select id from public.private_games where owner_id = '${alex.id}' and title = 'Twin Harbor';`);
  const alexData = () => psql(`select count(*) || '|' || string_agg((to_jsonb(c) - 'updated_at')::text, '|' order by id) from public.collection_items c where owner_id = '${alex.id}';`);
  const suggestionsOf = async () => desk.locator("main [data-suggestion]").evaluateAll((items) => items.map((i) => `${i.getAttribute("data-suggestion")}:${i.getAttribute("data-kind")}`));

  await desk.goto(`${origin}/collection`, { waitUntil: "networkidle" });
  check("the first visit checks the private games: Twin Harbor is a possible match by title only", (await suggestionsOf()).join() === `${harborGame}:title`, (await suggestionsOf()).join());
  check("it says so plainly, and that nothing changes until they confirm", (await mainText(desk)).includes("Possible match by title only") && (await mainText(desk)).includes("Nothing changes until you confirm"));
  const beforeMonth = alexData();

  // The catalog gains the game: an import gives Starfall Odyssey II the Wikidata item alex chose.
  const [starfall2] = published("Starfall Odyssey II");
  psql(`insert into private.external_references (provider_code, external_id, game_id) values ('wikidata', 'Q990000801', '${starfall2}');`);
  await desk.goto(`${origin}/collection`, { waitUntil: "networkidle" });
  check("within the month it isn't looked for again", !(await suggestionsOf()).some((s) => s.startsWith(twinComet)));
  // A month passes.
  psql(`update public.private_games set catalog_checked_at = now() - interval '31 days' where owner_id = '${alex.id}';`);
  await desk.goto(`${origin}/collection`, { waitUntil: "networkidle" });
  check("a month later the visit finds it: an exact match, listed first", (await suggestionsOf()).join() === `${twinComet}:wikidata,${harborGame}:title`, (await suggestionsOf()).join());
  check("named as the catalog game for its Wikidata item", (await desk.locator(`main [data-suggestion="${twinComet}"]`).innerText()).includes("Match found: “Starfall Odyssey II”"));
  check("a private game with no match isn't listed", !(await suggestionsOf()).some((s) => s.startsWith(nothingGame)));
  check("finding it changed no copy and linked nothing", alexData() === beforeMonth && psql(`select count(*) from public.private_games where id = '${twinComet}';`) === "1");
  await audit(desk, "catalog match suggestions");
  await shot(desk, "13-suggestions-desktop");
  const phoneP4 = await signedInPage(origin, alex, PHONE);
  await phoneP4.goto(`${origin}/collection`, { waitUntil: "networkidle" });
  await audit(phoneP4, "catalog match suggestions");
  await shot(phoneP4, "14-suggestions-phone");
  await phoneP4.context().close();

  section("Phase 4: the collector confirms through the Phase 3 flow");
  await desk.locator(`main [data-suggestion="${twinComet}"]`).getByRole("link", { name: /^Review and confirm/ }).click();
  await desk.waitForURL((u) => /^\/collection\/[0-9a-f-]{36}$/.test(u.pathname));
  const p4Box = desk.locator("main details#link-catalog");
  check("its page opens with the match chosen for them to confirm", (await p4Box.getAttribute("data-catalog-match")) === "wikidata" && (await p4Box.locator(`[data-catalog-candidate="${starfall2}"] input[type="radio"]`).isChecked()));
  await p4Box.locator('input[name="confirm"]').check();
  await p4Box.getByRole("button", { name: "Link to the catalog game" }).click();
  await desk.waitForURL((u) => u.searchParams.get("notice") === "private_linked", { timeout: 15000 });
  check("confirming links it", (await eventually(async () => (await desk.locator("main h1:visible").innerText()).includes("Starfall Odyssey II"))) && psql(`select count(*) from public.private_games where id = '${twinComet}';`) === "0", `${await desk.locator("main h1").allInnerTexts()} / ${desk.url()} / ${psql(`select count(*) from public.private_games where id = '${twinComet}';`)}`);
  await desk.goto(`${origin}/collection`, { waitUntil: "networkidle" });
  check("the suggestion is gone; the unconfirmed one stays, unchanged", (await suggestionsOf()).join() === `${harborGame}:title` && psql(`select count(*) from public.private_games where id = '${harborGame}';`) === "1");


  await desk.context().close();

  section("On a phone");
  const phone = await signedInPage(origin, alex, PHONE);
  await lookUp(phone, origin, TITLES.twin);
  check("the results are listed on a phone", (await resultIds(phone)).length === 2);
  await audit(phone, "search results");
  await shot(phone, "6-results-phone");
  await phone.locator('main [data-discovery-result="Q990000802"]').getByRole("link", { name: /^Use this game/ }).click();
  await phone.waitForURL((u) => u.searchParams.get("wikidata") === "Q990000802");
  await audit(phone, "filled-in form");
  await shot(phone, "7-prefilled-phone");
  await phone.context().close();

  section("Signed out");
  const beforeAnon = seen.length;
  const anon = await new Browser().get(`/collection/private/new?${new URLSearchParams({ title: TITLES.one, platform: "snes", search: "wikidata" })}`);
  check("signed out, the page asks to sign in", isRedirect(anon.response) || streamedRedirectTo(anon.html, "/sign-in"), `${anon.response.status}`);
  check("and nothing is asked of Wikidata", seen.length === beforeAnon);
} catch (error) {
  check("the checks ran to the end", false, error.message.split("\n")[0]);
} finally {
  await browser?.close();
  stopApp();
  wikidata.close();
  const deleted = await deleteUsers();
  psql("delete from private.handle_holds where kind = 'released' and handle like 'pda\\_%';");
  psql(`delete from private.external_references where provider_code = 'wikidata' and external_id in (${REFERENCES.map((q) => `'${q}'`).join(",")});`);
  if (deleted.length) {
    psql(`begin; set local session_replication_role = replica; delete from private.audit_events where actor_id in (${deleted.map((id) => `'${id}'`).join(",")}) or target_profile_id in (${deleted.map((id) => `'${id}'`).join(",")}); commit;`);
  }
  removeFixture();
  check("no private games, copies or catalog data are left behind", footprint(psql, LEFTOVER_TABLES) === startingFootprint);
}

const errorLines = appErrorLines();
check("the app logged no errors", errorLines.length === 0, `${errorLines.length} lines`);
for (const line of errorLines.slice(0, 10)) console.log(`  ${line}`);
console.log(`\n${results.passed} passed, ${results.failed} failed`);
process.exit(results.failed ? 1 : 0);
