/**
 * M19 Phase 1 private games, in a real browser with JavaScript (headless Edge or Chrome
 * through playwright-core): a search that finds nothing offers "Add a Private Game"; the
 * form adds the game and its first copy; the copy is on its platform's shelf as a plain
 * shell with a blank label and a private marker, in the list, on Home and in the
 * statistics; its page edits the game, the copy's region and edition and its details, adds
 * another copy and removes the game. Nobody else, signed in or out, sees any of it, and
 * nothing reaches the catalog. Pages are audited with axe-core (WCAG 2.x A and AA; critical
 * or serious findings fail) at a phone width and a desktop width, with no sideways scrolling.
 *
 *   npm run build && MGD_TEST_STACK=scratch node scripts/test-stack.mjs run app:private-games-checks
 *
 * With MGD_SCREENSHOT_DIR set (outside the repository), it saves screenshots there.
 * The scratch or test stack only. Installs the catalog fixture, makes throwaway collectors,
 * and removes all of it at the end. Prints check names, never keys, tokens or cookies.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { chromium } from "playwright-core";

import { appErrorLines, Browser, check, createUser, deleteUsers, forms, formWith, isRedirect, psql, results, section, signInAs, startApp, stopApp, streamedRedirectTo } from "./app-harness.mjs";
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
const TITLE = "Zqx Lantern Moon 2";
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
/** A screenshot of the whole page, taken with the window as tall as the page (a stitched one repeats the sticky header). */
async function shot(page, name) {
  if (!shots) return;
  const viewport = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: viewport.width, height: Math.min(Math.max(height, viewport.height), 6000) });
  await page.screenshot({ path: join(shots, `${name}.png`) });
  await page.setViewportSize(viewport);
}
/** A screenshot of what the window shows from the top of the page: the header as a collector first sees it. */
async function shotHero(page, name) {
  if (!shots) return;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(shots, `${name}.png`) });
}

const privateGames = (userId) => psql(`select count(*) from public.private_games where owner_id = '${userId}';`);
const privateCopies = (userId) => psql(`select count(*) from public.collection_items where owner_id = '${userId}' and private_game_id is not null;`);
const startingFootprint = footprint(psql, LEFTOVER_TABLES);

try {
  installFixture();
  const origin = await startApp(3297);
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

  const alex = await collector("pga");
  const sam = await collector("pgb");
  const desk = await signedInPage(origin, alex, DESKTOP);

  section("A search that finds nothing offers a private game");
  await desk.goto(`${origin}/explore?q=${encodeURIComponent(TITLE)}&platform=snes`, { waitUntil: "networkidle" });
  const offer = desk.locator("main").getByRole("link", { name: "Add a Private Game" }).first();
  check("Explore offers Add a Private Game", await eventually(async () => (await offer.count()) >= 1), (await mainText(desk)).slice(-300));
  check("and still offers suggesting it for the catalog", (await desk.locator("main").getByRole("link", { name: "Suggest it for the catalog" }).count()) >= 1);
  await offer.click();
  await desk.waitForURL((u) => u.pathname === "/collection/private/new");
  await desk.waitForLoadState("networkidle");
  check("the form starts with what was searched for", (await desk.locator('main input[name="title"]').inputValue()) === TITLE);
  check("and the platform it was searched on", (await desk.locator('main select[name="platform_id"] option:checked').innerText()) === "Super Nintendo Entertainment System");
  check("it says who can see it", (await mainText(desk)).includes("Only you can see this game"));
  await audit(desk, "add a private game");
  await shot(desk, "1-add-private-game-desktop");

  // UX-7 (product owner): the header has no search; Explore's search offers it, with the same suggestions.
  section("Explore's search offers it too");
  await desk.goto(`${origin}/explore`, { waitUntil: "networkidle" });
  const headerSearch = desk.locator('main form[role="search"] input[role="combobox"]:visible').first();
  await headerSearch.click();
  await desk.keyboard.type("Starfall", { delay: 40 });
  const headerOffer = desk.locator("[data-private-game-offer]:visible");
  check("with catalog suggestions, the list ends with Add as a Private Game",
    await eventually(async () => (await headerOffer.count()) === 1) &&
      (await desk.locator("[role=listbox]:visible [role=option]").last().getAttribute("data-private-game-offer")) !== null &&
      (await desk.locator("[role=listbox]:visible [role=option][data-suggestion]").count()) >= 1);
  await headerSearch.fill("");
  await desk.keyboard.type(TITLE, { delay: 40 });
  check("with none, it is the only option, naming the title", await eventually(async () => (await desk.locator("[role=listbox]:visible [role=option]").count()) === 1 && (await headerOffer.innerText()).includes(`Add “${TITLE}” as a Private Game`)));
  await shot(desk, "0-explore-search-offer-desktop");
  await desk.keyboard.press("ArrowDown");
  check("the arrow keys reach it", (await headerOffer.getAttribute("aria-selected")) === "true");
  await desk.keyboard.press("Enter");
  await desk.waitForURL((u) => u.pathname === "/collection/private/new");
  await desk.waitForLoadState("networkidle");
  check("Enter opens the existing form with the title carried over", (await desk.locator('main input[name="title"]').inputValue()) === TITLE);
  await desk.goto(`${origin}/collection/private/new?title=${encodeURIComponent(TITLE)}&platform=snes`, { waitUntil: "networkidle" });

  section("Adding it");
  await desk.selectOption('main select[name="region"]', "pal");
  await desk.locator("main summary").filter({ hasText: "Additional details" }).click();
  await desk.selectOption("main #completeness", "complete");
  await desk.fill("main #notes", "Found at a retro fair");
  await desk.fill("main #purchase_price", "30");
  await desk.selectOption("main #currency", "EUR");
  await shot(desk, "2-add-private-game-filled-desktop");
  await desk.locator("main").getByRole("button", { name: "Add a Private Game" }).click();
  check("adding opens the new copy's page", await eventually(async () => /^\/collection\/[0-9a-f-]{36}$/.test(new URL(desk.url()).pathname)), desk.url());
  await desk.waitForLoadState("networkidle");
  const firstCopy = new URL(desk.url()).pathname.split("/").pop();
  check("which says it was added as a private game", await eventually(async () => (await mainText(desk)).includes("Added to your collection as a private game. Only you can see it.")));
  check("the database has the game and one copy, private, with its details",
    privateGames(alex.id) === "1" &&
      psql(`select c.visibility || ' ' || c.claimed_region_code || ' ' || c.completeness || ' ' || pv.notes || ' ' || pv.purchase_price::text || ' ' || pv.currency from public.collection_items c join public.collection_item_private pv on pv.item_id = c.id where c.id = '${firstCopy}';`) ===
        "private pal complete Found at a retro fair 30.0000 EUR");
  check("nothing reached the catalog: no game, no submission, no review task",
    psql("select count(*) from public.games;") === gamesBefore && psql("select count(*) from public.catalog_change_requests;") === requestsBefore);
  const copyText = await mainText(desk);
  check("the copy page shows the private game and its details", copyText.includes(TITLE) && copyText.includes("Private game · only you can see it") && copyText.includes("Your private game") && copyText.includes("Complete"));
  check("it offers no catalog release or game page", !copyText.includes("See this game in the catalog") && !copyText.includes("Move to another release"));
  await audit(desk, "a private game's copy");
  await shot(desk, "5-private-copy-page-desktop");

  section("On the shelf");
  await desk.goto(`${origin}/collection/systems/snes`, { waitUntil: "networkidle" });
  const item = desk.locator(`main a[href^="/collection/${firstCopy}"]`).first();
  check("the copy is on its platform's shelf", (await item.count()) === 1);
  const media = item.locator("[data-media]");
  check("drawn as the platform's PAL cartridge shell", (await media.getAttribute("data-media")) === "snes-cart:PAL");
  check("with a blank label: no title, no generated art, no words on it", (await media.getAttribute("data-label")) === "blank" && (await media.innerText()).trim() === "");
  check("its title is ordinary text under it", (await item.innerText()).includes(TITLE));
  // V2.3g: the shelf (the physical game cabinet) shows each copy's identity only, by the product
  // owner's decision: no "Private game" text or marker is drawn on it. The List view marks it
  // Private (below), and its own page says so.
  check("and nothing on the shelf says private", (await item.locator("[data-private-marker]").count()) === 0 && !/private/i.test(await item.innerText()));
  await audit(desk, "the shelf");
  await shot(desk, "3-shelf-desktop");
  {
    // The featured display above the shelf (featured-hero.tsx): fixed, decorative, never the collection.
    const hero = desk.locator("main [data-featured-hero]");
    const display = hero.locator("[data-featured-display]");
    const visibleGames = () => hero.locator("[data-featured-slot]:visible").count();
    check("the shelf opens with the featured display", (await hero.count()) === 1 && (await hero.locator("[data-featured-slot]").count()) === 7);
    check("which shows no titles or other text, and is hidden from assistive technology", (await display.getAttribute("aria-hidden")) === "true" && (await display.innerText()).trim() === "" && (await hero.getByRole("list").count()) === 0);
    check("none of the collector's games is in it, and nothing private", !(await hero.innerText()).includes(TITLE) && (await hero.locator("[data-private-marker]").count()) === 0);
    check("its labels are blank, with no photo", (await hero.locator('[data-label="blank"]').count()) === 7 && (await hero.locator("[data-featured-photo]").count()) === 0);
    check("its numbers are the collector's: 1 copy, 1 game", /1\s*Copies/.test(await hero.innerText()) && /1\s*Games/.test(await hero.innerText()));
    check("in PAL cartridges: the private copy's claimed region is the collector's dominant one", (await hero.getAttribute("data-featured-shell")) === "PAL" && (await hero.locator('[data-media="snes-cart:PAL"]').count()) === 7);
    for (const [width, height, games, name] of [[1440, 900, 7, "desktop"], [820, 1180, 5, "tablet"], [390, 844, 3, "phone"]]) {
      await desk.setViewportSize({ width, height });
      await desk.waitForTimeout(300);
      check(`at ${width} pixels it shows ${games} games, none cut off, with no sideways scrolling`,
        (await visibleGames()) === games &&
          (await desk.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)) &&
          (await hero.evaluate((h) => { const box = h.getBoundingClientRect(); return [...h.querySelectorAll("[data-featured-slot]")].filter((li) => li.getClientRects().length).every((li) => { const r = li.getBoundingClientRect(); return r.left >= box.left - 1 && r.right <= box.right + 1; }); })),
        String(await visibleGames()));
      // The display: each item tucked behind its inner neighbour, the centre largest and in front.
      const layout = await hero.evaluate((h) => {
        const games = [...h.querySelectorAll("[data-featured-slot]")].filter((li) => li.getClientRects().length);
        const boxes = games.map((li) => li.querySelector("[data-media], [data-featured-photo]").getBoundingClientRect());
        const centre = games.findIndex((li) => li.dataset.featuredDepth === "0");
        const overlaps = boxes.slice(1).map((b, i) => Math.round(boxes[i].right - b.left));
        // At the middle of each overlap, the game nearer the centre is the one on top.
        const front = boxes.slice(1).every((b, i) => {
          const x = (boxes[i].right + b.left) / 2;
          const y = Math.max(boxes[i].top, b.top) + Math.min(boxes[i].height, b.height) / 2;
          const inner = i + 1 <= centre ? games[i + 1] : games[i];
          return inner.contains(document.elementFromPoint(x, y));
        });
        const widest = boxes.every((b, i) => i === centre || b.width < boxes[centre].width);
        return { centre, overlaps, front, widest, count: games.length, centreGame: games[centre]?.dataset.featuredGame };
      });
      check(`at ${width} pixels the games overlap, each tucked behind its inner neighbour`, layout.overlaps.length > 0 && layout.overlaps.every((o) => o >= 8) && layout.front, JSON.stringify(layout));
      check(`at ${width} pixels Super Metroid's slot is the centre, and the largest`, layout.centre === Math.floor(layout.count / 2) && layout.centreGame === "super-metroid" && layout.widest);
      await audit(desk, `the featured lineup, ${name}`);
      await shotHero(desk, `hero-${name}-${width}`);
    }
    await desk.setViewportSize(DESKTOP);
    await desk.waitForTimeout(300);
  }
  await desk.locator('main [role="group"][aria-label="View"] button').filter({ hasText: "List" }).click();
  const listItem = desk.locator("main li").filter({ hasText: TITLE }).first();
  check("the list view marks it Private too", await eventually(async () => (await listItem.locator("[data-private-marker]").innerText()).includes("Private")));
  await shot(desk, "3b-shelf-list-desktop");

  section("Elsewhere in the owner's collection");
  await desk.goto(`${origin}/collection?status=private`, { waitUntil: "networkidle" });
  check("My Collection lists it under its own filter", (await mainText(desk)).includes(TITLE) && (await mainText(desk)).includes("Private game"));
  await desk.goto(`${origin}/home`, { waitUntil: "networkidle" });
  const recent = desk.locator(`main [data-recent-game="${TITLE}"] [data-media]`).first();
  check("Home's recently added draws it with a blank label", (await recent.count()) === 1 && (await recent.getAttribute("data-label")) === "blank");
  await desk.goto(`${origin}/collection/statistics`, { waitUntil: "networkidle" });
  const stats = await mainText(desk);
  check("statistics count it as the owner's copy and game", stats.includes("Includes 1 copy of your private games"));

  section("Editing");
  await desk.goto(`${origin}/collection/${firstCopy}`, { waitUntil: "networkidle" });
  await desk.locator("main summary").filter({ hasText: "Edit the game's title or platform" }).click();
  await desk.locator("main summary").filter({ hasText: "Change this copy's region or edition" }).click();
  await desk.locator("main summary").filter({ hasText: "Edit this copy" }).click();
  await audit(desk, "a private copy's editable details");
  await shot(desk, "6-private-copy-editing-desktop");
  await desk.locator("#private-game input[name=title]").fill(`${TITLE}: Director's Cut`);
  await desk.locator("#private-game").getByRole("button", { name: "Save" }).click();
  check("renaming the game says so", await eventually(async () => (await mainText(desk)).includes("Saved. Every copy of this game shows the change.")));
  check("and the new title shows", (await desk.locator("main h1").innerText()).includes("Director's Cut"));
  await desk.locator("main summary").filter({ hasText: "Change this copy's region or edition" }).click();
  await desk.locator('#identity input[name="edition_name"]').fill("Big Box");
  await desk.locator("#identity").getByRole("button", { name: "Save" }).click();
  check("the copy's edition is saved and kept in its history", await eventually(async () => (await mainText(desk)).includes("Big Box")) && (await mainText(desk)).includes("What this copy was"));

  section("Several copies, and no duplicates");
  await desk.goto(`${origin}/collection/private/new`, { waitUntil: "networkidle" });
  await desk.locator('main input[name="title"]').fill(`${TITLE.toUpperCase()}: DIRECTOR'S CUT`);
  await desk.selectOption('main select[name="platform_id"]', { label: "Super Nintendo Entertainment System" });
  await desk.locator("main").getByRole("button", { name: "Add a Private Game" }).click();
  const exists = desk.locator("main [data-private-game-exists]");
  check("the same title on the same platform again adds nothing and says so", await eventually(async () => (await exists.count()) === 1) && privateGames(alex.id) === "1" && privateCopies(alex.id) === "1");
  await audit(desk, "already have it");
  await shot(desk, "4-already-have-it-desktop");
  await exists.getByRole("button", { name: "Add another copy of it" }).click();
  check("it offers another copy instead, which opens", await eventually(async () => (await mainText(desk)).includes("Another copy of this private game was added")));
  check("one game, two copies", privateGames(alex.id) === "1" && privateCopies(alex.id) === "2");
  await desk.locator('main form:has(button:text("Add another copy of this game")) button').click();
  check("a third copy from a copy's page opens to fill in", await eventually(async () => (await mainText(desk)).includes("Fill in what you know about it")) && privateCopies(alex.id) === "3");
  check("its page lists the game's copies", await eventually(async () => (await mainText(desk)).includes("Copy 3") && (await mainText(desk)).includes("(this copy)")), (await mainText(desk)).slice(0, 600));
  await desk.goto(`${origin}/collection/systems/snes`, { waitUntil: "networkidle" });
  check("each copy is its own item on the shelf", (await desk.locator('main [data-label="blank"]:not([data-featured-hero] [data-label])').count()) === 3);

  section("Moving it to another platform needs a confirmation");
  const n64Id = psql("select id from public.platforms where slug = 'nintendo-64';");
  const snesId = psql("select id from public.platforms where slug = 'snes';");
  const platformsOf = () => psql(`select string_agg(distinct p.slug, ',') from public.collection_items c join public.platforms p on p.id = c.claimed_platform_id where c.owner_id = '${alex.id}' and c.private_game_id is not null;`);
  {
    // A request that posts the platform alone (as a form sent without JavaScript would): the
    // database refuses it, and the action returns why. The confirmation panel itself is the
    // browser's (checked below); this checks the server never moves copies without it.
    const page = await alex.http.get(`/collection/${firstCopy}`);
    const gameForm = forms(page.html).find((x) => x.names.includes("platform_id") && "private_game_id" in x.hidden);
    const refused = await alex.http.submit(`/collection/${firstCopy}`, gameForm, { title: `${TITLE}: Director's Cut`, platform_id: n64Id });
    check("a move without confirmation is refused, and nothing moves", platformsOf() === "snes", platformsOf());
    check("and the response says the move needs confirming", refused.html.includes("Check the number of copies below and confirm the move"), `${refused.response.status}`);
    const stale = await alex.http.submit(`/collection/${firstCopy}`, gameForm, { title: `${TITLE}: Director's Cut`, platform_id: n64Id, confirm_copies: "2" });
    check("a confirmation for another number of copies is refused too", platformsOf() === "snes" && stale.html.includes("Check the number of copies below"));
  }
  await desk.goto(`${origin}/collection/${firstCopy}`, { waitUntil: "networkidle" });
  await desk.locator("main summary").filter({ hasText: "Edit the game's title or platform" }).click();
  check("only a rename: no confirmation is asked for", (await desk.locator("#private-game [data-platform-move]").count()) === 0);
  await desk.selectOption('#private-game select[name="platform_id"]', { label: "Nintendo 64" });
  const move = desk.locator("#private-game [data-platform-move]");
  check("choosing another platform says how many copies move, and where", await eventually(async () => (await move.count()) === 1) && (await move.innerText()).includes("moves all 3 of your copies of it to the Nintendo 64 shelf"));
  check("and that their details and history are kept", (await move.innerText()).includes("condition, completeness, region, edition, purchase details and notes"));
  await audit(desk, "a platform move to confirm");
  await shot(desk, "10-platform-move-confirm-desktop");
  await desk.locator("#private-game").getByRole("button", { name: "Save and move" }).click();
  await desk.waitForTimeout(500);
  check("unticked, the browser keeps it from being sent", platformsOf() === "snes" && (await desk.locator("#private-game input[name=confirm_copies]").evaluate((el) => !el.validity.valid)));
  await move.getByLabel("Move all 3 copies to Nintendo 64").check();
  await desk.locator("#private-game").getByRole("button", { name: "Save and move" }).click();
  check("confirmed, every copy moves", await eventually(async () => platformsOf() === "nintendo-64"), platformsOf());
  check("keeping its details", psql(`select pv.notes || ' ' || c.completeness || ' ' || c.claimed_region_code from public.collection_items c join public.collection_item_private pv on pv.item_id = c.id where c.id = '${firstCopy}';`) === "Found at a retro fair complete pal");
  check("with the move in each copy's history",
    psql(`select count(*) from private.collection_item_identity_events e join public.collection_items c on c.id = e.item_id where c.owner_id = '${alex.id}' and e.source = 'owner' and e.current ->> 'platform_id' = '${n64Id}';`) === "3");
  // Back to the SNES for the checks that follow, confirming again.
  await desk.goto(`${origin}/collection/${firstCopy}`, { waitUntil: "networkidle" });
  await desk.locator("main summary").filter({ hasText: "Edit the game's title or platform" }).click();
  await desk.selectOption('#private-game select[name="platform_id"]', { value: snesId });
  await desk.locator("#private-game").getByLabel("Move all 3 copies to Super Nintendo Entertainment System").check();
  await desk.locator("#private-game").getByRole("button", { name: "Save and move" }).click();
  check("and back again", await eventually(async () => platformsOf() === "snes"), platformsOf());

  section("Nobody else sees it");
  const other = await sam.http.get(`/collection/${firstCopy}`);
  // The page streams, so a copy that isn't theirs is the not-found page inside a 200 or a 404.
  check("another collector's request for the copy is not found", (other.response.status === 404 || other.html.includes("NEXT_HTTP_ERROR_FALLBACK;404")) && !other.html.includes("Lantern Moon"), `${other.response.status}`);
  check("their collection doesn't list it", !(await sam.http.get("/collection?q=Lantern")).html.includes("Lantern Moon"));
  check("their search doesn't find it", !(await sam.http.get(`/explore?q=${encodeURIComponent(TITLE)}`)).html.includes("Director"));
  const signedOut = new Browser();
  const anon = await signedOut.get(`/collection/${firstCopy}`);
  check("signed out, the copy page asks to sign in", (isRedirect(anon.response) || streamedRedirectTo(anon.html, "/sign-in")) && !anon.html.includes("Lantern Moon"));
  check("signed out, the search doesn't find it", !(await signedOut.get(`/explore?q=${encodeURIComponent(TITLE)}`)).html.includes("Director"));
  const anonAdd = await signedOut.get("/collection/private/new");
  check("signed out, Add a Private Game asks to sign in", isRedirect(anonAdd.response) || streamedRedirectTo(anonAdd.html, "/sign-in"));
  check("the owner's own search of the catalog doesn't list it either", !(await alex.http.get(`/explore?q=${encodeURIComponent(TITLE)}`)).html.includes("Director"));

  section("On a phone");
  const phone = await signedInPage(origin, alex, PHONE);
  await phone.goto(`${origin}/collection/private/new?title=${encodeURIComponent("Phone Added Game")}`, { waitUntil: "networkidle" });
  await audit(phone, "add a private game");
  await shot(phone, "7-add-private-game-phone");
  await phone.selectOption('main select[name="platform_id"]', { label: "Nintendo 64" });
  await phone.locator("main").getByRole("button", { name: "Add a Private Game" }).click();
  check("a phone adds one too", await eventually(async () => (await mainText(phone)).includes("Added to your collection as a private game")));
  await audit(phone, "a private game's copy");
  await shot(phone, "8-private-copy-phone");
  await phone.goto(`${origin}/collection/systems/nintendo-64`, { waitUntil: "networkidle" });
  check("on the phone's shelf as the plain N64 cartridge", (await phone.locator('main [data-label="blank"]').first().getAttribute("data-media")) === "n64-cart:NTSC-U");
  await audit(phone, "the shelf");
  await shot(phone, "9-shelf-phone");
  await phone.context().close();

  section("Removing");
  await desk.goto(`${origin}/collection/${firstCopy}`, { waitUntil: "networkidle" });
  await desk.locator("main summary").filter({ hasText: "Remove this game and all 3 copies" }).click();
  await desk.locator('main input[name="confirm"]').check();
  await desk.locator("main").getByRole("button", { name: "Remove the game" }).click();
  check("removing the game says so", await eventually(async () => (await mainText(desk)).includes("The private game and its copies were removed")));
  check("the game and its three copies are gone; the other game stays", privateGames(alex.id) === "1" && privateCopies(alex.id) === "1");
  await desk.context().close();
} catch (error) {
  check("the checks ran to the end", false, error.message.split("\n")[0]);
} finally {
  await browser?.close();
  stopApp();
  const deleted = await deleteUsers();
  psql("delete from private.handle_holds where kind = 'released' and (handle like 'pga\\_%' or handle like 'pgb\\_%');");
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
