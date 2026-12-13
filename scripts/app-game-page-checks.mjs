/**
 * M17b Game Details: the hero (V5.3: the Collector Showcase, the game's IGDB artwork apart from the
 * edition's model, its label blank unless approved, never a made-up label), the platform choice, Add and Wishlist, the tabs, Other titles,
 * and the collector's own copies with View and Edit, on the running demo preview
 * (http://127.0.0.6:3006) in a real browser, with collectors who register through the sign-up page
 * and confirm from Mailpit: a visitor, a collector who adds the game from the hero, another
 * collector who sees none of it, a phone, and axe. Nothing invented: no ratings, rankings,
 * screenshots or community counts.
 *
 * Screenshots go to GAME_SCREENSHOTS (default ~/.my-game-dex/demo/m17b-screens).
 *
 *   MGD_STACK=demo node scripts/app-game-page-checks.mjs   (npm run app:game-page-checks)
 *
 * The demo stack and its running preview only. Its accounts are disposable ("gamepage-…@example.test")
 * and removed at the end with their copies and wishes; the demo catalog is checked to be exactly
 * as it was. Prints check names, never a password, token, link or cookie.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";

import { chromium } from "playwright-core";

import { footprint } from "./lib/footprint.mjs";
import { projectId, stackName, stackStatus } from "./lib/stack.mjs";

// UX-2: GAME_SIGNED_OUT_ONLY=1 runs the visitor and Gallery sections alone (no accounts, nothing
// written), which may also be on a restored copy of the demo in the scratch stack, served by a
// review build at DEMO_ORIGIN. Sign-up confirmation is set up for the demo stack only.
const SIGNED_OUT_ONLY = process.env.GAME_SIGNED_OUT_ONLY === "1";
const onCopy = SIGNED_OUT_ONLY && stackName === "scratch" && projectId === "my-game-dex-scratch" && Boolean(process.env.DEMO_ORIGIN);
if (!onCopy && (stackName !== "demo" || projectId !== "my-game-dex-demo")) {
  console.error("Refusing: run on the demo stack (MGD_STACK=demo), or signed out only on a copy (GAME_SIGNED_OUT_ONLY=1 MGD_STACK=scratch DEMO_ORIGIN=…).");
  process.exit(2);
}
const ORIGIN = process.env.DEMO_ORIGIN ?? "http://127.0.0.6:3006";
const DB_CONTAINER = onCopy ? "supabase_db_my-game-dex-scratch" : "supabase_db_my-game-dex-demo";
const status = stackStatus({ label: "the game page checks" });
const MAILPIT = status.MAILPIT_URL ?? status.INBUCKET_URL ?? "http://127.0.0.1:59324";
const API = status.API_URL;
const SERVICE = status.SECRET_KEY ?? status.SERVICE_ROLE_KEY;
const SHOTS = process.env.GAME_SCREENSHOTS ?? join(homedir(), ".my-game-dex", "demo", "m17b-screens");
mkdirSync(SHOTS, { recursive: true });
const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const { execFileSync } = await import("node:child_process");
const psql = (sql) => execFileSync("docker", ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"], { input: sql, encoding: "utf8" }).trim();

const results = { passed: 0, failed: 0 };
function check(name, ok, detail = "") {
  if (ok) results.passed += 1;
  else results.failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? ` (${detail})` : ""}`);
}
const section = (title) => console.log(`\n${title}`);
const TAG = randomBytes(4).toString("hex");
const email = (who) => `gamepage-${TAG}-${who}@example.test`;
const password = () => `Game page ${randomBytes(9).toString("base64url")} shelf`;
const CATALOG = ["public.games", "public.game_platforms", "public.releases", "public.game_aliases"];
const startingCatalog = footprint(psql, CATALOG);
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
let browser;

async function eventually(condition, ms = 15000) {
  const until = Date.now() + ms;
  for (;;) {
    if (await condition().catch(() => false)) return true;
    if (Date.now() > until) return false;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

async function confirmationLink(address, after) {
  const until = Date.now() + 20000;
  while (Date.now() < until) {
    const found = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json();
    const fresh = (found.messages ?? []).filter((m) => Date.parse(m.Created) > after).sort((a, b) => Date.parse(b.Created) - Date.parse(a.Created));
    if (fresh.length) {
      const message = await (await fetch(`${MAILPIT}/api/v1/message/${fresh[0].ID}`)).json();
      const href = /href="([^"]*\/auth\/confirm\?[^"]*)"/.exec(message.HTML ?? "")?.[1]?.replace(/&amp;/g, "&");
      if (href) return href;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("no confirmation email");
}

const mainText = async (page) => (await page.locator("main").innerText().catch(() => "")).replace(/\s+/g, " ");

/** Registers through the sign-up page, confirms from Mailpit, chooses a handle. */
async function register(page, address, pass, handle) {
  const at = Date.now() - 2000;
  await page.goto(`${ORIGIN}/sign-up`, { waitUntil: "networkidle" });
  await page.fill("#email", address);
  await page.fill("#password", pass);
  await page.fill("#confirm", pass);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/sign-up\?status=sent/);
  await page.goto(await confirmationLink(address, at), { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.waitForURL(/\/welcome/);
  await page.locator('main input[name="handle"]').fill(handle);
  await page.locator('main form:has(input[name="handle"]) button[type="submit"]').click();
  await page.waitForURL((u) => u.pathname === "/home");
}

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

async function shoot(page, name, { fullPage = false } = {}) {
  await settle(page);
  const style = fullPage ? await page.addStyleTag({ content: "body { position: relative } nav.fixed.bottom-0 { position: absolute !important }" }) : null;
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage });
  await style?.evaluate((node) => node.remove());
}

const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

async function axe(page, label) {
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: axeSource });
  const found = await page.evaluate(async () => {
    const run = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] });
    return run.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => `${v.id}: ${v.nodes.length}`);
  });
  check(`${label}: no critical or serious axe findings`, found.length === 0, found.join("; "));
}

const made = [];
const heroImage = (page) => page.locator("[data-game-image]").first().getAttribute("data-game-image");
const tabNames = (page) => page.getByRole("tab").evaluateAll((tabs) => tabs.map((t) => t.textContent.replace(/\s+/g, " ").trim()));
const shownPanel = (page) => page.getByRole("tabpanel").evaluateAll((panels) => panels.filter((p) => p.getClientRects().length > 0).map((p) => `panel-${p.dataset.panel}`));
try {
  for (const channel of process.env.A11Y_BROWSER ? [process.env.A11Y_BROWSER] : ["msedge", "chrome"]) {
    try {
      browser = await chromium.launch({ channel, headless: true });
      break;
    } catch {
      // Try the next one.
    }
  }
  if (!browser) throw new Error("Needs Microsoft Edge or Google Chrome installed.");

  section("1. A visitor");
  const guest = await (await browser.newContext({ viewport: DESKTOP, colorScheme: "dark" })).newPage();
  await guest.goto(`${ORIGIN}/games/super-mario-world`, { waitUntil: "networkidle" });
  const smw = await mainText(guest);
  check("the hero: title, its system, Add to Collection and Wishlist", (await guest.getByRole("heading", { level: 1, name: "Super Mario World" }).count()) === 1 && (await guest.locator("[data-action=add]").count()) === 1 && (await guest.locator("[data-action=wish]").count()) === 1);
  check("the page opens on the game's earliest system (SNES), the other a click away", (await guest.locator('nav[aria-label="Game platform"] a[aria-current] [data-platform-short]').innerText()) === "SNES" && (await guest.locator('nav[aria-label="Game platform"] a[aria-current]').getAttribute("title")) === "Super Nintendo Entertainment System" && (await guest.locator('nav[aria-label="Game platform"] a').count()) === 2);
  const layout = await guest.evaluate(() => {
    const box = (el) => el?.getBoundingClientRect();
    const art = box(document.querySelector("[data-game-image]"));
    const title = box(document.querySelector("#game-title"));
    return art && title ? { order: art.right < title.left, top: Math.abs(art.top - title.top) } : null;
  });
  check("at 1440 the artwork stands left of the game, side by side", Boolean(layout?.order) && layout.top < 200, JSON.stringify(layout));
  // V5.3 (A2): one board across the hero, the display standing on it.
  check("one shelf across the hero, the display standing on it", (await guest.locator("article[aria-labelledby=game-title] .wood-board").count()) === 1 && (await guest.evaluate(() => { const shelf = document.querySelector("[data-hero] .gs-shelf").getBoundingClientRect(); const hero = document.querySelector("[data-hero]").getBoundingClientRect(); return shelf.width > hero.width * 0.95; })));
  // M18a: Super Mario World is enriched from IGDB on the demo; Tetris (held for review) keeps the empty states, checked below.
  const caption = (await guest.locator("[data-artwork-caption]").textContent()).replace(/\s+/g, " ");
  check("IGDB's cover as game artwork apart from the model, credited as not this edition", (await heroImage(guest)) === "igdb-cover" && caption.includes("Artwork: IGDB.com") && caption.includes("not this edition") && caption.includes("Representative SNES cartridge · blank label") && (await guest.locator("[data-hero] [data-model] img[src^='/media/igdb/']").count()) === 0);
  check("the cover keeps its own proportions, from a size never upscaled", await guest.locator('[data-game-image="igdb-cover"] [data-game-artwork] img').evaluate((i) => { const r = i.getBoundingClientRect(); return i.complete && i.naturalWidth > 0 && Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight) < 0.01; }));
  check("the cover, authorized for the SNES, is shown once in the hero", (await guest.locator('[data-hero] img[src^="/media/igdb/"]').count()) === 1);
  check("the facts: the game's first release (any platform), then IGDB's developer and genres, marked as IGDB's", await guest.locator("[data-hero-meta]").evaluate((p) => p.textContent.includes("First release, any platform1990") && p.textContent.includes("(from IGDB)")));
  check("no description preview in the hero: the description is said once, in Overview", (await guest.locator("[data-hero-description]").count()) === 0 && !(await guest.locator("[data-hero]").innerText()).includes("Description from"));
  check("the hero's facts: no lone \"None yet\" with no verified release; the year in the meta line, the full date left to Overview", await guest.locator("[data-hero]").innerText().then((t) => !t.includes("None yet") && !t.includes("Verified releases") && !/\bEditions?\b/.test(t) && !/First released/.test(t)));
  check("each fact said once: the first release date appears once, in Overview's catalog details", smw.split("November 21, 1990").length === 2 && (await guest.locator("[data-catalog-facts]").innerText()).includes("November 21, 1990") && !smw.includes("Release Information"));
  // Game Details 2.0, Phase 2: no sidebar; the tabs take the page's width.
  check("no Game Details sidebar: the tabs span the content width", (await guest.locator("[data-game-facts]").count()) === 0 && (await guest.evaluate(() => { const tabs = document.querySelector("[data-game-tabs]").getBoundingClientRect(); const hero = document.querySelector("[data-hero]").getBoundingClientRect(); return Math.abs(tabs.width - hero.width) < 2; })));
  // UX-2: with no published edition, Overview's Platforms names the systems and says nothing about releases.
  check("Overview's Platforms: each system by its full name, and no release wording without editions", await (async () => { const t = await guest.locator("[data-game-platforms]").innerText(); return t.includes("Super Nintendo Entertainment System") && t.includes("Game Boy Advance") && !/release|edition/i.test(t) && (await guest.locator("[data-platforms-unverified]").count()) === 0; })());
  // V5.6b (the A2 Overview): one Game Details card, the catalog's group first, then IGDB's, never mixed.
  check("the catalog's details and IGDB's in one Game Details card, each under its own source heading", (await guest.locator("[data-catalog-facts] h3").innerText()).includes("My Game Dex catalog") && (await guest.locator("[data-provider-facts=igdb] h3").innerText()).includes("From IGDB") && (await guest.locator("[data-game-information] [data-catalog-facts] + [data-provider-facts=igdb]").count()) === 1);
  check("IGDB's facts say they're about the game, verifying no release, and link to IGDB.com", await guest.locator("[data-provider-facts=igdb]").innerText().then((t) => t.includes("don't verify any physical release") && t.includes("Game data from IGDB.com")) && (await guest.locator("[data-provider-facts=igdb] [data-igdb-credit] a").getAttribute("href")).startsWith("https://www.igdb.com/games/"));
  const pubs = guest.locator("[data-provider-facts=igdb] details").first();
  check("a long list (4 publishers) shows two, with an accessible Show all", (await guest.locator("[data-provider-facts=igdb]").innerText()).includes("Show all 4") && (await pubs.locator("summary").textContent()).includes("Show all 4 publishers"));
  await pubs.locator("summary").focus();
  await guest.keyboard.press("Enter");
  check("which the keyboard opens, to the full list", (await pubs.getAttribute("open")) !== null && (await pubs.locator("li").count()) === 4 && (await pubs.locator("summary").innerText()).includes("Show fewer"));
  await guest.keyboard.press("Enter");
  check("real tabs: Overview, My Copies, and Gallery for IGDB's screenshots; no Editions tab without editions (UX-2)", JSON.stringify((await tabNames(guest)).map((t) => t.replace(/\s*\(\d+\)$/, ""))) === JSON.stringify(["Overview", "My Copies", "Gallery"]));
  check("Overview shows; the other tabs' content doesn't", JSON.stringify(await shownPanel(guest)) === JSON.stringify(["panel-overview"]));
  check("Overview: About the Game with IGDB's full description, credited; Other titles among the catalog's details", smw.includes("About the Game") && smw.includes("Description from IGDB.com") && !smw.includes("No description yet.") && (await guest.locator('[data-catalog-facts] ul[aria-label="Other titles"] li').count()) >= 1);
  check("the other titles aren't between the title and the facts", !(await guest.locator("article[aria-labelledby=game-title]").innerText()).includes("Regional title"));
  check("no add steps or wishlist form on the page itself", (await guest.locator("#choose-release").count()) === 0 && (await guest.locator("#add-wish:visible").count()) === 0);
  const outsideIgdb = smw.replace((await guest.locator("[data-provider-facts]").innerText().catch(() => "")).replace(/\s+/g, " "), "");
  check("no invented ratings, rankings or community counts; genres only as IGDB's, under From IGDB", !/rating|ranked|#\d+ |community \(\d/i.test(smw) && !/genre/i.test(outsideIgdb) && /Genre/.test(await guest.locator("[data-provider-facts=igdb]").innerText()));
  const empty = await guest.context().newPage();
  await empty.goto(`${ORIGIN}/games/tetris`, { waitUntil: "networkidle" });
  const tetris = await mainText(empty);
  check("a game without IGDB data (Tetris, held): the plain cartridge shape, not a made-up label", (await heroImage(empty)) === "none" && !tetris.includes("Artwork not available") && !tetris.includes("Artwork: IGDB") && tetris.includes("Representative GB cartridge · blank label") && (await empty.locator("[data-neutral-shell]").count()) === 1);
  check("its label recess carries no words at all", (await empty.locator("[data-neutral-shell]").innerText()).trim() === "");
  check("and no artwork in its hero, with no description preview invented", (await empty.locator('[data-hero] img[src^="/media/igdb/"]').count()) === 0 && (await empty.locator("[data-hero-description]").count()) === 0);
  check("and its tabs: Overview, My Copies; no Gallery without images, no Editions without editions", JSON.stringify((await tabNames(empty)).map((t) => t.replace(/\s*\(\d+\)$/, ""))) === JSON.stringify(["Overview", "My Copies"]));
  // UX-2: no empty About the Game; the systems stand alone.
  check("no About the Game without a description, and nothing from IGDB", !tetris.includes("About the Game") && !tetris.includes("No description yet.") && (await empty.locator('[data-game-platforms][data-summary="none"]').count()) === 1 && !tetris.includes("IGDB") && (await empty.locator("[data-provider-facts]").count()) === 0);
  check("and only the catalog's details, said as the catalog's", (await empty.locator("[data-catalog-facts]").count()) === 1);
  await empty.close();
  check("a visitor sees no My Copy panel and no sign-up card in the hero, nothing of anyone's", (await guest.locator("[data-my-copy-panel]").count()) === 0 && !(await guest.locator("[data-hero]").innerText()).includes("Create Account") && !smw.includes("Owned:"));
  check("a two-column hero: no empty third column", await guest.evaluate(() => { const art = document.querySelector("[data-game-image]").getBoundingClientRect(); const hero = document.querySelector("[data-hero]").getBoundingClientRect(); const title = document.querySelector("#game-title").getBoundingClientRect(); return title.left > art.right && hero.right - title.right < hero.width * 0.4; }));
  check("no page-wide sideways scrolling at 1440", await noSideScroll(guest));
  await shoot(guest, "01-game-super-mario-world-desktop-1440");
  await shoot(guest, "02-game-super-mario-world-desktop-1440-full", { fullPage: true });
  await guest.locator("[data-game-tabs]").screenshot({ path: join(SHOTS, "04-overview-tab-desktop-1440.png") });
  await axe(guest, "game page, visitor, 1440");

  await guest.getByRole("tab", { name: /My Copies/ }).click();
  check("choosing a tab shows its content, and the address names it", JSON.stringify(await shownPanel(guest)) === JSON.stringify(["panel-my-copies"]) && new URL(guest.url()).hash === "#my-copies");
  await guest.getByRole("tab", { name: /My Copies/ }).focus();
  await guest.keyboard.press("ArrowLeft");
  check("the arrow keys move between the tabs", await eventually(async () => JSON.stringify(await shownPanel(guest)) === JSON.stringify(["panel-overview"]), 3000), JSON.stringify(await shownPanel(guest)));
  // UX-2: no Editions tab without editions; an old #releases link opens Overview, not an empty tab.
  await guest.goto(`${ORIGIN}/games/super-mario-world#releases`, { waitUntil: "networkidle" });
  check("an old #releases link, with no editions, opens Overview", await eventually(async () => JSON.stringify(await shownPanel(guest)) === JSON.stringify(["panel-overview"]), 5000) && (await guest.locator("[data-physical-releases]").count()) === 0);

  await guest.goto(`${ORIGIN}/games/space-invaders`, { waitUntil: "networkidle" });
  // V5.3: a few chips and one disclosure listing every platform (a native popover, nothing else hidden).
  const allPlatforms = guest.locator('nav[aria-label="Game platform"] [data-platform-menu]');
  await allPlatforms.click();
  check("a game on seven systems: seven to choose in All 7, opening on its earliest (NES)", (await allPlatforms.getAttribute("aria-expanded")) === "true" && (await guest.locator("[data-platform-list] a:visible").count()) === 7 && (await guest.locator('nav[aria-label="Game platform"] a[aria-current] [data-platform-short]').innerText()) === "NES");
  await shoot(guest, "07-game-multi-platform-space-invaders-desktop-1440");
  await guest.locator("[data-platform-list]").getByRole("link", { name: /^PlayStation(,|$)/ }).click();
  await guest.waitForURL(/platform=playstation/);
  check("choosing another system shows it, with that system's case shape", (await guest.locator('nav[aria-label="Game platform"] a[aria-current] [data-platform-short]').innerText()).includes("PS1") && (await mainText(guest)).includes("Representative PS1 case · blank label"));
  const old = await fetch(`${ORIGIN}/games/super-mario-world?platform=snes&region=pal`, { redirect: "manual" });
  check("an old step address goes to the step-by-step add", old.status === 308 && old.headers.get("location")?.endsWith("/games/super-mario-world/add?platform=snes&region=pal"), `${old.status} ${old.headers.get("location")}`);
  const phoneGuest = await (await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, colorScheme: "dark" })).newPage();
  await phoneGuest.goto(`${ORIGIN}/games/super-mario-world`, { waitUntil: "networkidle" });
  check("the phone page doesn't scroll sideways", await noSideScroll(phoneGuest));
  const phoneHero = await phoneGuest.evaluate(() => {
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    const title = box("#game-title");
    const add = box("main [data-action=add]");
    const wish = box("main [data-action=wish]");
    const art = box("[data-game-image]");
    return title && add && wish && art ? { addBottom: Math.round(add.bottom), wishBottom: Math.round(wish.bottom), artBeside: art.right <= title.left && art.left >= 0, view: innerHeight } : null;
  });
  // V5.3 (M2): the model beside the title, then Add to Collection and Wishlist, in the first screen.
  check("on a phone the model stands beside the title, and Add to Collection and Wishlist follow in the first screen", Boolean(phoneHero?.artBeside) && phoneHero.addBottom < phoneHero.view * 0.7 && phoneHero.wishBottom < phoneHero.view * 0.7, JSON.stringify(phoneHero));
  await shoot(phoneGuest, "06-game-super-mario-world-mobile-390", { fullPage: true });
  await shoot(phoneGuest, "06-game-super-mario-world-mobile-390-first-screen");
  await axe(phoneGuest, "game page, visitor, 390");
  await phoneGuest.context().close();
  await guest.context().close();

  if (!SIGNED_OUT_ONLY) {
  section("2. A collector who owns the game");
  const kim = email("kim");
  made.push(kim);
  const desk = await (await browser.newContext({ viewport: DESKTOP, colorScheme: "dark" })).newPage();
  await register(desk, kim, password(), `gp${TAG}`);
  const kimId = psql(`select id from auth.users where email = '${kim}';`);
  // Opened from Explore with the keyboard (a client-side navigation), as a collector would.
  await desk.goto(`${ORIGIN}/explore?q=super+mario+world&platform=snes`, { waitUntil: "networkidle" });
  await desk.locator('[data-game-card="Super Mario World"] h3 a').first().focus();
  await desk.keyboard.press("Enter");
  await desk.waitForURL(/\/games\/super-mario-world/);
  check("opened from Explore, the game's page renders for a signed-in collector", await eventually(async () => (await desk.locator("#game-title:visible").count()) === 1 && (await desk.locator("main [data-action=add]:visible").count()) >= 1, 15000), `${desk.url()} :: ${(await mainText(desk)).slice(0, 160)}`);
  await desk.goto(`${ORIGIN}/games/super-mario-world`, { waitUntil: "networkidle" });
  check("not owned yet: no My Copy panel, only the hero's Add to Collection and Wishlist", await eventually(async () => (await desk.locator("main [data-action=add]").count()) >= 1) && (await desk.locator("[data-my-copy-panel]").count()) === 0 && (await desk.locator("[data-hero] [data-action=add-copy]").count()) === 0);
  check("and no empty Editions section (UX-2): the hero's Add to Collection is the way to add", (await desk.locator("[data-physical-releases]").count()) === 0);
  await desk.locator("main [data-action=add]").click();
  const dialog = desk.getByRole("dialog");
  await eventually(async () => (await dialog.locator("[data-quick-add-game]").count()) > 0);
  // UX-3: the game's only system is chosen; the demo has no editions, so no region or edition is offered.
  check("the quick add opens on the game's system, with no invented region or edition", (await dialog.locator("[data-quick-add-game]").innerText()).includes("Super Nintendo") && (await dialog.locator("[data-quick-add-regions], [data-quick-add-region], [data-quick-add-editions]").count()) === 0 && (await dialog.getByRole("link", { name: "Step by step" }).count()) === 1);
  // The collector's own record, collapsed: the region as printed on their copy, and its edition.
  await dialog.locator("summary", { hasText: "Additional details" }).click();
  await dialog.locator("[data-own-region] select").selectOption({ label: "NTSC-U/C" });
  await dialog.locator('input[name="edition_name"]').fill("Player's Choice");
  await dialog.locator('select[name="completeness"]').selectOption("complete");
  await dialog.locator('select[name="overall_condition"]').selectOption("very_good");
  await shoot(desk, "08-quick-add-dialog-desktop-1440");
  await dialog.getByRole("button", { name: "Add to collection" }).click();
  check("added from the hero", await eventually(async () => (await dialog.locator("[data-quick-add-done]").count()) === 1));
  check("stored as recorded: SNES, NTSC-U/C, Player's Choice, no release", psql(`select p.slug || '|' || coalesce(c.claimed_region_code, '') || '|' || coalesce(c.claimed_edition_name, '') || '|' || (c.release_id is null) from public.collection_items c join public.platforms p on p.id = c.claimed_platform_id where c.owner_id = '${kimId}';`) === "snes|ntsc-uc|Player's Choice|true");
  await desk.keyboard.press("Escape");
  const panel = desk.locator('[data-my-copy-panel="owned"]');
  check("the hero says it's owned once, in Your copies", await eventually(async () => (await desk.locator("[data-owned]").textContent().catch(() => "")).includes("Owned: Yes") && (await panel.count()) === 1 && (await desk.locator("[data-owned]").count()) === 1));
  check("My Copy shows the copy: platform, region and edition as recorded", await eventually(async () => {
    const t = (await panel.innerText().catch(() => "")).replace(/\s+/g, " ");
    return /platform snes/i.test(t) && /region ntsc-u\/c/i.test(t) && /edition player's choice/i.test(t);
  }));
  check("its recorded completeness and condition, as badges", await eventually(async () => { const t = await panel.innerText().catch(() => ""); return t.includes("Complete in box") && t.includes("Very good") && !t.includes("not recorded"); }));
  check("a copy without a linked release says so in collector's words", await panel.innerText().then((t) => t.includes("Exact release not identified") && !t.includes("Not linked to a release")));
  // V5.3 (A2): the copy drawn in its own shell, its label blank (no release identified), never the game's cover.
  check("the copy as its own shell, label blank: not the cover, no title printed", (await panel.locator("[data-media][data-label=blank]").count()) === 1 && (await panel.locator('img[src^="/media/igdb/"]').count()) === 0 && !(await panel.innerText()).includes("Super Mario World"));
  check("nothing private in the panel: no price, purchase or notes", !/price|paid|purchase|notes?:/i.test(await panel.innerText()));
  check("compact: the panel is no taller than the hero's centre", await (async () => { const h = await panel.evaluate((el) => el.getBoundingClientRect().height); return h > 0 && h < 380; })());
  check("with Edit and View copy", (await panel.getByRole("link", { name: /^Edit, / }).count()) === 1 && (await panel.getByRole("link", { name: /^View copy, / }).count()) === 1);
  await panel.screenshot({ path: join(SHOTS, "03-my-copy-panel-owner.png") });
  await shoot(desk, "09-game-owned-desktop-1440");
  await shoot(desk, "09-game-owned-desktop-1440-full", { fullPage: true });
  await axe(desk, "game page, owner, 1440");
  const itemId = psql(`select id from public.collection_items where owner_id = '${kimId}';`);
  await panel.getByRole("link", { name: /^Edit, / }).click();
  await desk.waitForURL(new RegExp(`/collection/${itemId}\\?edit=1`));
  check("Edit opens the copy's edit form, open", (await desk.locator("details#edit").getAttribute("open")) !== null);
  await desk.goBack({ waitUntil: "networkidle" });
  await desk.getByRole("tab", { name: "My Copies" }).click();
  const tabCopy = desk.locator('[data-panel="my-copies"] [data-my-copy]').first();
  check("the My Copies tab lists it with View copy and Edit", await eventually(async () => (await tabCopy.count()) === 1) && (await tabCopy.getByRole("link", { name: /^Edit, / }).count()) === 1);
  check("and holds the wishlist's options", (await desk.locator('[data-panel="my-copies"] #game-wishlist').count()) === 1);
  await desk.getByRole("tab", { name: "Overview" }).click();
  await desk.locator("main [data-action=wish]").click();
  check("Wishlist from the hero", await eventually(async () => (await desk.locator("[data-wished]").count()) === 1));
  check("one wish, any version", psql(`select count(*) || '|' || coalesce(string_agg(coalesce(platform_id::text, 'any'), ','), '') from public.wishlist_items where owner_id = '${kimId}';`) === "1|any");
  await desk.getByRole("button", { name: /^More for / }).click();
  await desk.getByRole("menuitem", { name: /Wishlist options/ }).click();
  check("More → Wishlist options opens the My Copies tab at the wishlist", await eventually(async () => JSON.stringify(await shownPanel(desk)) === JSON.stringify(["panel-my-copies"]) && (await desk.locator("#game-wishlist").isVisible())));
  const phone = await (await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, colorScheme: "dark", storageState: await desk.context().storageState() })).newPage();
  await phone.goto(`${ORIGIN}/games/super-mario-world`, { waitUntil: "networkidle" });
  check("the owner's phone page doesn't scroll sideways", await noSideScroll(phone));
  check("on a phone, ownership is said once: in Your copies, with Edit and View copy", (await phone.locator("[data-owned]:visible").count()) === 1 && (await phone.locator('[data-my-copy-panel] a:visible', { hasText: "Edit" }).count()) === 1 && (await phone.locator('[data-my-copy-panel] a:visible', { hasText: "View copy" }).count()) === 1);
  await shoot(phone, "10-game-owned-mobile-390", { fullPage: true });
  await phone.context().close();

  section("3. Another collector");
  const lee = email("lee");
  made.push(lee);
  const other = await (await browser.newContext({ viewport: DESKTOP, colorScheme: "dark" })).newPage();
  await register(other, lee, password(), `gq${TAG}`);
  await other.goto(`${ORIGIN}/games/super-mario-world`, { waitUntil: "networkidle" });
  const theirs = await mainText(other);
  check("sees none of the first collector's copy or wish", !theirs.includes("Owned:") && !theirs.includes("Player's Choice") && (await other.locator("[data-wished]").count()) === 0);
  await other.context().close();
  await desk.context().close();
  }

  // Game Details 2.0, Phase 3: the Gallery, on Chrono Trigger's eight IGDB screenshots (16:9, 8:7
  // and 6:5 originals). Images whole, from the app's route only; an accessible viewer.
  section("4. The Gallery");
  const viewer = await (await browser.newContext({ viewport: DESKTOP, colorScheme: "dark" })).newPage();
  const igdbRequests = [];
  viewer.on("request", (r) => {
    if (/igdb\.com$|twitch\.tv$/.test(new URL(r.url()).hostname) && r.resourceType() !== "document") igdbRequests.push(r.url());
  });
  await viewer.goto(`${ORIGIN}/games/chrono-trigger`, { waitUntil: "networkidle" });
  await viewer.getByRole("tab", { name: /Gallery/ }).click();
  const thumbs = viewer.locator("[data-gallery-item] button");
  check("Chrono Trigger's Gallery: its eight IGDB screenshots, each a button", (await thumbs.count()) === 8 && (await viewer.getByRole("tab", { name: /Gallery/ }).innerText()).includes("8"));
  await eventually(() => viewer.$$eval("[data-gallery-item] img", (imgs) => imgs.every((i) => i.complete && i.naturalWidth > 0)));
  const frames = await viewer.$$eval("[data-gallery-item] img", (imgs) => imgs.map((i) => ({ src: i.getAttribute("src"), fit: getComputedStyle(i).objectFit, natural: i.naturalWidth / i.naturalHeight, recorded: Number(i.getAttribute("width")) / Number(i.getAttribute("height")) })));
  check("every thumbnail through the app's route, at a size that keeps proportions (never the cropped screenshot_big)", frames.every((f) => /^\/media\/igdb\/(720p|1080p)\/[a-z0-9]+\.jpg$/.test(f.src)), frames.map((f) => f.src).join(","));
  check("each whole and undistorted: shown contained, its proportions the original's (16:9, 8:7 and 6:5 alike)", frames.every((f) => f.fit === "contain" && Math.abs(f.natural - f.recorded) < 0.01) && new Set(frames.map((f) => f.recorded.toFixed(1))).size >= 3, JSON.stringify(frames.map((f) => [f.natural.toFixed(3), f.recorded.toFixed(3)])));
  check("frames of one shape, in a grid of four at 1440", await viewer.$$eval("[data-gallery-item] button", (bs) => { const r = bs.map((b) => b.getBoundingClientRect()); return new Set(r.map((x) => Math.round(x.width))).size === 1 && new Set(r.map((x) => Math.round(x.height))).size === 1 && new Set(r.map((x) => Math.round(x.top))).size === 2; }));
  check("no repeated visible \"Screenshot 1, 2, …\" under the thumbnails; each still named for assistive technology", !/Screenshot \d/.test(await viewer.locator("[data-gallery]").innerText()) && (await thumbs.nth(2).getAttribute("aria-label")) === "Screenshot 3, 3 of 8: open larger");
  check("IGDB credited beside the screenshots, game-level", /Game screenshots from IGDB\.com\s*\(opens in a new tab\)\s*, not tied to a platform or release/.test(await viewer.locator("[data-gallery] [data-igdb-credit]").innerText()));
  await thumbs.nth(0).focus();
  await viewer.keyboard.press("Enter");
  const viewerDialog = viewer.getByRole("dialog");
  const position = async () => ((await viewer.locator("[data-gallery-position]").textContent().catch(() => "")) ?? "").trim();
  const shown = () => viewer.locator("[data-gallery-image]").evaluate((i) => { const r = i.getBoundingClientRect(); return i.complete && i.naturalWidth > 0 ? { ratio: r.width / r.height, natural: i.naturalWidth / i.naturalHeight, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, alt: i.alt, src: i.getAttribute("src") } : null; });
  check("Enter on a thumbnail opens the viewer: a modal dialog named for the image, 1 of 8", await eventually(async () => (await viewerDialog.count()) === 1 && (await position()) === "1 of 8") && (await viewerDialog.getAttribute("aria-labelledby")) !== null && (await viewer.locator("[data-gallery-viewer] h2").innerText()) === "Screenshot 1");
  check("the image large, whole, in its own proportions, inside the screen, described", await eventually(async () => { const s = await shown(); return Boolean(s && Math.abs(s.ratio - s.natural) < 0.01 && s.inView && s.alt === "Screenshot 1 of 8 from Chrono Trigger"); }));
  check("shown from the route's own answer (a blob of what it just served), not a stored copy", (await shown())?.src?.startsWith("blob:") === true);
  check("focus moved into the viewer", await viewer.evaluate(() => Boolean(document.activeElement?.closest("[data-gallery-viewer]"))));
  check("its credit: IGDB.com, linked, and that it verifies no release", (await viewer.locator("[data-gallery-viewer]").innerText().then((t) => t.includes("Screenshot from IGDB.com") && t.includes("doesn't verify any physical release"))) && (await viewer.locator('[data-gallery-viewer] a[href^="https://www.igdb.com/games/"]').count()) === 1);
  await viewer.getByRole("button", { name: "Next image" }).click();
  check("Next: 2 of 8", await eventually(async () => (await position()) === "2 of 8"));
  await viewer.keyboard.press("ArrowRight");
  await viewer.keyboard.press("ArrowRight");
  check("the Right arrow: 4 of 8, the 8:7 original, still whole", await eventually(async () => { const s = await shown(); return (await position()) === "4 of 8" && Boolean(s && Math.abs(s.ratio - 8 / 7) < 0.01 && s.inView); }));
  await viewer.keyboard.press("ArrowLeft");
  check("the Left arrow: 3 of 8", await eventually(async () => (await position()) === "3 of 8"));
  for (let i = 0; i < 3; i++) await viewer.getByRole("button", { name: "Previous image" }).click();
  check("Previous from the first goes round to the last: 8 of 8", await eventually(async () => (await position()) === "8 of 8"));
  let trapped = true;
  for (let i = 0; i < 8; i++) {
    await viewer.keyboard.press("Tab");
    trapped &&= await viewer.evaluate(() => Boolean(document.activeElement?.closest("[data-gallery-viewer]")));
  }
  check("Tab stays inside the viewer while it's open", trapped);
  check("every control on the page behind is hidden from assistive technology", await viewer.evaluate(() => { const els = [...document.querySelectorAll("main a, main button, main [tabindex]")]; return els.length > 0 && els.every((e) => e.closest("[aria-hidden=true]")); }));
  await axe(viewer, "Gallery viewer open, 1440");
  await viewer.keyboard.press("Escape");
  check("Escape closes it, and focus returns to the thumbnail of the image last shown (8)", await eventually(async () => (await viewerDialog.count()) === 0 && (await viewer.evaluate(() => document.activeElement?.getAttribute("aria-label"))) === "Screenshot 8, 8 of 8: open larger"));
  await thumbs.nth(2).click();
  await eventually(async () => (await position()) === "3 of 8");
  await viewer.getByRole("button", { name: "Close" }).click();
  check("the Close button closes it too, focus back on its thumbnail", await eventually(async () => (await viewerDialog.count()) === 0 && (await viewer.evaluate(() => document.activeElement?.getAttribute("aria-label"))) === "Screenshot 3, 3 of 8: open larger"));
  await axe(viewer, "Gallery tab, 1440");
  check("the browser never asked IGDB for anything", igdbRequests.length === 0, igdbRequests.slice(0, 2).join(", "));
  await viewer.context().close();
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
    const small = await (await browser.newContext({ viewport: size, deviceScaleFactor: 2, colorScheme: "dark", hasTouch: true })).newPage();
    await small.goto(`${ORIGIN}/games/chrono-trigger`, { waitUntil: "networkidle" });
    await small.getByRole("tab", { name: /Gallery/ }).click();
    check(`${size.width}px: the Gallery in two columns, no sideways scrolling`, (await noSideScroll(small)) && (await small.$$eval("[data-gallery-item] button", (bs) => new Set(bs.slice(0, 2).map((b) => Math.round(b.getBoundingClientRect().top))).size === 1)));
    // The fixed phone nav never covers the last thumbnails: scrolled to the end, the last row sits above it.
    await small.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await small.waitForTimeout(300);
    const clearOfNav = await small.evaluate(() => {
      const nav = [...document.querySelectorAll("nav")].find((n) => getComputedStyle(n).position === "fixed" && n.getBoundingClientRect().bottom >= innerHeight - 1 && n.getClientRects().length);
      const last = [...document.querySelectorAll("[data-gallery-item] button")].slice(-2).map((b) => b.getBoundingClientRect());
      return Boolean(nav) && last.every((r) => r.bottom <= nav.getBoundingClientRect().top);
    });
    check(`${size.width}px: scrolled to the end, the fixed nav covers none of the last thumbnails`, clearOfNav);
    await small.locator("[data-gallery-item] button").nth(3).tap();
    const smallShown = await eventually(async () => small.locator("[data-gallery-image]").evaluate((i) => { const r = i.getBoundingClientRect(); return i.complete && i.naturalWidth > 0 && Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight) < 0.01 && r.left >= 0 && r.right <= innerWidth; }));
    const controls = await small.$$eval("[data-gallery-viewer] button", (bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    check(`${size.width}px: the viewer fits: the image whole, Close, Previous and Next in reach (44px), no sideways scrolling`, smallShown && controls.length === 3 && controls.every(Boolean) && (await noSideScroll(small)));
    const credit = small.locator("[data-gallery-viewer] p", { hasText: "IGDB.com" }).first();
    check(`${size.width}px: the viewer's credit is short: IGDB.com, linked, and not a verified release image`, (await credit.innerText().then((t) => t.includes("Game-level, not a verified release image.") && !t.includes("physical release, region or edition"))) && (await small.locator('[data-gallery-viewer] a[href^="https://www.igdb.com/games/"]:visible').count()) === 1);
    await small.getByRole("button", { name: "Next image" }).tap();
    check(`${size.width}px: tapping Next: 5 of 8`, await eventually(async () => (await small.locator("[data-gallery-position]").textContent()).trim() === "5 of 8"));
    await small.getByRole("button", { name: "Close" }).tap();
    check(`${size.width}px: Close returns to the Gallery`, await eventually(async () => (await small.getByRole("dialog").count()) === 0));
    await small.context().close();
  }
} catch (error) {
  check("the checks ran to the end", false, String(error.message).split("\n")[0]);
} finally {

  await browser?.close();
  const ids = psql(`select coalesce(string_agg(id::text, ','), '') from auth.users where email like 'gamepage-${TAG}-%@example.test';`).split(",").filter(Boolean);
  if (ids.length) {
    const list = ids.map((id) => `'${id}'`).join(",");
    psql(`delete from public.collection_items where owner_id in (${list});`);
    psql(`delete from public.wishlist_items where owner_id in (${list});`);
    for (const id of ids) await fetch(`${API}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
    psql(`delete from private.handle_holds where kind = 'released' and handle like '%${TAG}';`);
    psql(`begin; set local session_replication_role = replica; delete from private.audit_events where actor_id in (${list}) or target_profile_id in (${list}); commit;`);
  }
  check("the disposable accounts are removed", psql(`select count(*) from auth.users where email like 'gamepage-${TAG}-%';`) === "0");
  check("the demo catalog is exactly as it was", footprint(psql, CATALOG) === startingCatalog);
}
console.log(`\n${results.passed} passed, ${results.failed} failed (screenshots: ${SHOTS})`);
process.exit(results.failed === 0 ? 0 : 1);
