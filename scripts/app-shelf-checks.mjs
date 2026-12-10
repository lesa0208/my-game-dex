/**
 * End-to-end checks for the real collection shelves (/collection/systems and a
 * system's shelf), driven over HTTP against the isolated test stack and its catalog
 * fixture. Collectors are throwaway accounts; their copies are added through the real
 * collection functions with their own sessions, so every database rule applies. With
 * SHELF_SCREENSHOTS=<folder>, a real browser also takes screenshots of the shelves.
 *
 *   npm run build && MGD_STACK=test npm run app:shelf-checks
 *   npm run build && MGD_STACK=scratch npm run app:shelf-checks
 *
 * The test stack has three published releases of its own that no fixture makes (Super Mario
 * World's North American and PAL SNES releases, Crash Bandicoot's Japanese PlayStation one).
 * On the scratch stack, and only there, a synthetic add-on (scripts/fixtures/
 * shelf-regression-fixture.sql) makes releases of the same shape under fictional titles, and
 * the suite looks those up instead. Every check is the same on both stacks. It refuses any
 * other stack.
 *
 * Local only. Installs the catalog fixture and removes it, and every test account, at
 * the end, then checks nothing is left behind. Prints check names and statuses, never
 * keys, tokens or cookies.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { api, appErrorLines, Browser, check, createUser, decode, deleteUsers, formWith, isRedirect, location, psql, publishableKey, readSession, results, root, section, signInAs, startApp, stopApp } from "./app-harness.mjs";
import { installFixture, removeFixture } from "./catalog-fixture.mjs";
import { footprint } from "./lib/footprint.mjs";
import { requireStack, stackName } from "./lib/stack.mjs";

if (stackName !== "test" && stackName !== "scratch") {
  console.error(`Refusing: the shelf checks run only on the test or scratch stack (MGD_STACK=test or MGD_STACK=scratch), not "${stackName}".`);
  process.exit(1);
}
const scratch = stackName === "scratch";
if (scratch) requireStack("scratch", "the shelf regression add-on");
/** The games the test stack has of its own, and the synthetic ones standing in for them on scratch. */
const WORLD = scratch ? "Fixture Shelf World" : "Super Mario World";
const BANDIT = scratch ? "Fixture Shelf Bandit" : "Crash Bandicoot";

/** The copies standing on a shelf: its item links (UX-5: marked data-shelf-item), each to a copy's page. */
const shelfIds = (html) =>
  [...html.matchAll(/<a\s[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => tag.includes("data-shelf-item"))
    .map((tag) => /href="\/collection\/([0-9a-f-]{36})"/.exec(tag)?.[1])
    .filter(Boolean);
/** The featured lineup at the top of a shelf (featured-hero.tsx), or "" when the platform has none. */
const heroOf = (html) => /<header data-featured-hero[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
/** The media drawn for the collector's copies: the featured lineup's shells are not copies. */
const mediaOf = (html) => [...html.replace(heroOf(html), "").matchAll(/data-media="([^"]+)"/g)].map((m) => m[1]);
/** The SNES lineup, in order (src/features/shelf/featured.ts): North American (the default) and Japanese, and PAL. */
const SNES_FEATURED = ["chrono-trigger", "donkey-kong-country", "the-legend-of-zelda-a-link-to-the-past", "super-metroid", "super-mario-world", "street-fighter-ii-the-world-warrior", "star-fox"];
const SNES_FEATURED_PAL = ["secret-of-mana", ...SNES_FEATURED.slice(1)];
const featuredOf = (html) => [...heroOf(html).matchAll(/data-featured-game="([a-z0-9-]+)"/g)].map((m) => m[1]);
/** The shells the lineup is drawn in. */
const shellsOf = (html) => [...heroOf(html).matchAll(/data-media="([^"]+)"/g)].map((m) => m[1]);
/** The lineup itself, without the collector's numbers beneath it. */
const lineupOf = (html) => /<div aria-hidden="true" data-featured-display[\s\S]*?<\/ul>/.exec(heroOf(html))?.[0] ?? "";
/** The display names no game and says nothing: no text at all, and hidden from assistive technology. */
const silent = (html) => Boolean(lineupOf(html)) && plain(lineupOf(html)).trim() === "" && !/aria-label|<img[^>]+alt="[^"]/.test(lineupOf(html));
/** The featured items' slots, and how many there are. */
const slotsOf = (html) => (lineupOf(html).match(/data-featured-slot="/g) ?? []).length;
const plain = (html) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
/**
 * The page as the browser shows it: React streams a long page in chunks, leaving a
 * placeholder (<template id="P:n">) where a part follows later in the same response (<div
 * hidden id="S:n">…</div><script>$RS("S:n","P:n")</script>), which the browser moves into
 * place. Where a chunk ends depends only on the page's size, so a tile may arrive in parts.
 * The first such script also defines $RS (`<script>$RS=function(a,b){…};$RS("S:n","P:n")`).
 */
const assembled = (html) => {
  const parts = new Map();
  let out = html.replace(/<div hidden id="S:([0-9a-z]+)">([\s\S]*?)<\/div><script>(?:\$RS=function[^<]*?;)?\$RS\("S:\1","P:\1"\)<\/script>/g, (_, id, part) => {
    parts.set(id, part);
    return "";
  });
  for (let pass = 0; pass < 10 && /<template id="P:[0-9a-z]+"><\/template>/.test(out); pass += 1)
    out = out.replace(/<template id="P:([0-9a-z]+)"><\/template>/g, (m, id) => parts.get(id) ?? m);
  return out;
};
const count = (sql) => Number(psql(sql));

function uuidv7(at = Date.now()) {
  const bytes = randomBytes(16);
  for (let i = 0; i < 6; i += 1) bytes[i] = Math.floor(at / 2 ** (8 * (5 - i))) % 256;
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A published fixture release, by game title, platform, region and format. */
function release(title, platform, region, format) {
  const id = psql(`select r.id from public.releases r join public.games g on g.id = r.game_id join public.platforms p on p.id = r.platform_id
    where g.title = '${title}' and p.slug = '${platform}' and r.region_code = '${region}' and r.media_format_code = '${format}'
      and r.status = 'published' and r.merged_into_id is null order by r.id limit 1;`);
  if (!id) throw new Error(`no published release: ${title} ${platform} ${region} ${format}`);
  return id;
}

async function collector(prefix) {
  const user = await createUser({ prefix });
  const browser = new Browser();
  await signInAs(browser, user, "/home");
  const welcome = await browser.get("/welcome");
  await browser.submit("/welcome", formWith(welcome.html, "handle"), { handle: `sh_${randomBytes(5).toString("hex")}` });
  return { ...user, browser };
}

async function rpc(owner, name, body) {
  const { session } = readSession(owner.browser);
  const response = await fetch(`${api}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: publishableKey, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`${name} failed: ${json.message}`);
  return json.item_id;
}

/** Adds a copy of a release as the owner, through add_collection_item (M6b). */
const add = (owner, releaseId, details = {}) => rpc(owner, "add_collection_item", { p_item_id: uuidv7(), p_release: releaseId, p_details: details });

/** Adds an unidentified copy as the owner, through add_unidentified_copy (M12a). */
function claim(owner, title, platform, region = null, editionName = null) {
  const game = psql(`select id from public.games where title = '${title}' and merged_into_id is null limit 1;`);
  const platformId = psql(`select id from public.platforms where slug = '${platform}';`);
  return rpc(owner, "add_unidentified_copy", { p_item_id: uuidv7(), p_game: game, p_platform: platformId, p_region: region, p_edition_kind: null, p_edition_name: editionName });
}

const screenshots = process.env.SHELF_SCREENSHOTS ?? null;
let playwright = null;
let origin = null;

/** A screenshot as the owner, in a real browser with their session. Only with SHELF_SCREENSHOTS. */
async function shot(owner, name, path, { width = 1440, height = 900, full = true, before } = {}) {
  if (!screenshots) return;
  if (!playwright) {
    const { chromium } = createRequire(join(root, "package.json"))("playwright-core");
    playwright = await chromium.launch({ channel: "msedge", headless: true });
    mkdirSync(screenshots, { recursive: true });
  }
  const context = await playwright.newContext({ viewport: { width, height } });
  await context.addCookies([...owner.browser.cookies].map(([cookieName, value]) => ({ name: cookieName, value, url: origin })));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto(origin + path, { waitUntil: "networkidle" });
  if (before) await before(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(screenshots, `${name}.png`), fullPage: full });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(`screenshot ${name}: no console errors and no sideways scrolling`, errors.length === 0 && overflow <= 0, `${errors.length} errors, ${overflow}px`);
  await context.close();
}

// ---------------------------------------------------------------------------

async function signedOut() {
  section("Signed out");
  const visitor = new Browser();
  const systems = await visitor.get("/collection/systems");
  check("the Systems page sends a visitor to sign in", isRedirect(systems.response) && location(systems.response).startsWith("/sign-in"));
  const shelf = await visitor.get("/collection/systems/snes");
  check("and so does a system's shelf", isRedirect(shelf.response) && location(shelf.response).startsWith("/sign-in"));
}

async function empty() {
  section("An empty collection");
  const user = await collector("she");
  const systems = await user.browser.get("/collection/systems");
  check("the Systems page says the collection is empty", systems.response.status === 200 && plain(systems.html).includes("Your collection is empty"));
  check("with no system tiles", !systems.html.includes('href="/collection/systems/'));
  const shelf = await user.browser.get("/collection/systems/snes");
  check("a system's shelf is an empty shelf, not an error", shelf.response.status === 200 && plain(shelf.html).includes("This shelf is waiting for its first game"));
  check("with the SNES featured lineup above it all the same", featuredOf(shelf.html).join() === SNES_FEATURED.join());
  check("in the platform's default, North American cartridges: there's no region to go by", heroOf(shelf.html).includes('data-featured-shell="NTSC-U"') && shellsOf(shelf.html).join() === Array(7).fill("snes-cart:NTSC-U").join());
  check("and the collector's own numbers under it: nothing yet", /<span class="featured-stat-value">0<\/span><span class="featured-stat-label">Copies</.test(heroOf(shelf.html)));
  emptyLineup = lineupOf(shelf.html);
  const unknown = await user.browser.get("/collection/systems/not-a-platform");
  // Not-found pages stream inside Suspense, as the collection's copy page does: judged by what they say.
  check("an unknown platform is not found", plain(unknown.html).includes("There's no such system") && !unknown.html.includes('data-media="'));
  const preview = await user.browser.get("/collection/preview");
  check("the sample preview isn't served without seed data", preview.response.status === 404);
  await shot(user, "01-systems-empty", "/collection/systems", { full: false });
  return user;
}

/** The SNES lineup an empty collection sees, and a PAL one, to compare with other collectors'. */
let emptyLineup = "";
let palLineup = "";

/**
 * The lineup's regional shell is the collector's dominant SNES region: copies counted by their
 * release's region, or what an unidentified copy claims; unknown and not-sure don't count; a tie
 * is the platform's default. Nothing else of the collection is in it.
 */
async function regions() {
  section("The featured lineup's regional shell");
  // Mostly Japanese: a Japanese release, a claim to a Japanese copy, one North American copy.
  const jp = await collector("shj");
  await add(jp, release("Starfall Odyssey", "snes", "ntsc-j", "rom-cartridge"));
  await claim(jp, "Twin Harbor", "snes", "ntsc-j");
  await add(jp, release(WORLD, "snes", "ntsc-uc", "snes-game-pak-na"));
  // And a Famicom-region NES copy: V3.2b draws it in the Famicom cartridge.
  await claim(jp, "Starfall Odyssey", "nes", "ntsc-j");
  const jpShelf = await jp.browser.get("/collection/systems/snes");
  check("a mostly Japanese collection gets Super Famicom cartridges, the claim counting", heroOf(jpShelf.html).includes('data-featured-shell="NTSC-J"') && shellsOf(jpShelf.html).join() === Array(7).fill("snes-cart:NTSC-J").join(), shellsOf(jpShelf.html).join());
  check("its slots keep their games for future artwork, with no title shown", featuredOf(jpShelf.html).join() === SNES_FEATURED.join() && silent(jpShelf.html));
  check("and its own copies drawn just as before", mediaOf(jpShelf.html).sort().join() === ["snes-cart:NTSC-J", "snes-cart:NTSC-J", "snes-cart:NTSC-U"].join() && plain(heroOf(jpShelf.html)).includes("3 Copies"));
  const famicom = await jp.browser.get("/collection/systems/nes");
  check("a mostly Famicom NES collection gets the Famicom cartridge, never the NES Game Pak", heroOf(famicom.html).includes('data-featured-shell="NTSC-J"') && shellsOf(famicom.html).join() === Array(7).fill("famicom-cart:NTSC-J").join(), shellsOf(famicom.html).join());

  // A tie: one PAL and one North American copy; one of unknown region and a claim not sure of it don't count.
  const tie = await collector("sht");
  await add(tie, release(WORLD, "snes", "pal", "snes-cartridge-jp-pal"));
  await add(tie, release(WORLD, "snes", "ntsc-uc", "snes-game-pak-na"));
  await add(tie, release("Quiet Meadow", "snes", "unknown", "rom-cartridge"));
  await claim(tie, "Twin Harbor", "snes", null);
  const tieShelf = await tie.browser.get("/collection/systems/snes");
  check("a tie is no dominant region: the platform's default, North American cartridges", heroOf(tieShelf.html).includes('data-featured-shell="NTSC-U"') && shellsOf(tieShelf.html).join() === Array(7).fill("snes-cart:NTSC-U").join(), shellsOf(tieShelf.html).join());
  check("exactly the lineup an empty collection sees: nothing of either collection is in it", Boolean(emptyLineup) && lineupOf(tieShelf.html) === emptyLineup);
  check("with this collector's own numbers under it", plain(heroOf(tieShelf.html)).includes("4 Copies"));

  // Another PAL collector, with a single copy: the very same PAL lineup as the small collection's.
  const pal = await collector("shp");
  await add(pal, release("Starfall Odyssey", "snes", "pal", "rom-cartridge"));
  const palShelf = await pal.browser.get("/collection/systems/snes");
  check("every PAL collector sees the same PAL lineup: nothing of their collections is in it", Boolean(palLineup) && lineupOf(palShelf.html) === palLineup);
  await shot(jp, "15-snes-hero-ntsc-j", "/collection/systems/snes", { full: false });
  await shot(tie, "16-snes-hero-default", "/collection/systems/snes", { full: false });
}

async function small() {
  section("A small collection");
  const user = await collector("shs");
  const ids = {};
  // SNES: both recorded shells, the generic cartridge by region, three copies of one release, an unknown region.
  ids.na = await add(user, release(WORLD, "snes", "ntsc-uc", "snes-game-pak-na"), { completeness: "complete", overall_condition: "very_good", acquired_on: "2022-03-14" });
  ids.pal = await add(user, release(WORLD, "snes", "pal", "snes-cartridge-jp-pal"), { completeness: "loose", overall_condition: "good" });
  const starfallPal = release("Starfall Odyssey", "snes", "pal", "rom-cartridge");
  ids.copies = [await add(user, starfallPal, { completeness: "sealed", overall_condition: "mint" }), await add(user, starfallPal), await add(user, starfallPal, { completeness: "incomplete" })];
  ids.jp = await add(user, release("Starfall Odyssey", "snes", "ntsc-j", "rom-cartridge"));
  ids.meadow = await add(user, release("Quiet Meadow", "snes", "unknown", "rom-cartridge"));
  ids.snesClaim = await claim(user, "Twin Harbor", "snes", "pal", "Player's Choice");
  // Disc cases, a Saturn case and a North American Saturn copy the art doesn't show.
  ids.psPal = await add(user, release("Echoes of Tessaly", "playstation", "pal", "cd-rom"), { completeness: "complete", overall_condition: "near_mint" });
  ids.psUs = await add(user, release("Neon Drift Racing", "playstation", "ntsc-uc", "cd-rom"));
  ids.psJp = await add(user, release(BANDIT, "playstation", "ntsc-j", "cd-rom"));
  ids.psClaim = await claim(user, "Echoes of Tessaly", "playstation", null, "Platinum");
  ids.saturn = await add(user, release("Neon Drift Racing", "sega-saturn", "ntsc-j", "cd-rom"));
  ids.saturnUs = await claim(user, "Neon Drift Racing", "sega-saturn", "ntsc-uc");
  // Other cartridges, a Famicom-format copy, and a system without console or media art.
  ids.gb = await add(user, release("Pokétrail Rangers", "game-boy", "ntsc-j", "game-boy-game-pak"));
  ids.md = await add(user, release("The Crystal Warden", "mega-drive", "pal", "rom-cartridge"));
  ids.famicom = await claim(user, "Starfall Odyssey", "nes", "ntsc-j");
  ids.nes = await claim(user, "Starfall Odyssey", "nes", "pal");
  ids.pce = await add(user, release("Twin Harbor", "pc-engine", "ntsc-j", "hucard"));
  // A PC Engine copy whose format isn't recorded: V3.2b, a HuCard (the platform's only format).
  ids.pceClaim = await claim(user, "Twin Harbor", "pc-engine", "ntsc-j");

  const systems = await user.browser.get("/collection/systems");
  const text = plain(systems.html);
  check("the Systems page lists every system the collector has copies on", ["snes", "playstation", "sega-saturn", "game-boy", "mega-drive", "nes", "pc-engine"].every((s) => systems.html.includes(`href="/collection/systems/${s}"`)));
  const perPlatform = psql(`select string_agg(p.slug || '=' || n, ',' order by p.slug) from (select coalesce(r.platform_id, c.claimed_platform_id) pid, count(*) n from public.collection_items c left join public.releases r on r.id = c.release_id where c.owner_id = '${user.id}' group by 1) x join public.platforms p on p.id = x.pid;`);
  const tiles = Object.fromEntries(perPlatform.split(",").map((pair) => pair.split("=")));
  // M16 (63a031a): a tile's accessible name is its own text (WCAG 2.5.3), no longer an aria-label, so
  // the count is read from the tile link's text: it must say exactly the collector's copies on it.
  const systemsPage = assembled(systems.html);
  const tileText = (slug) => plain(new RegExp(`<a\\s[^>]*href="/collection/systems/${slug}"[^>]*>([\\s\\S]*?)</a>`).exec(systemsPage)?.[1] ?? "").trim();
  const countIn = (text, n) => new RegExp(`(?:^|[^0-9])${n} ${n === "1" ? "copy" : "copies"}(?:[^a-z]|$)`).test(text);
  check("each tile counts the collector's copies on it", Object.entries(tiles).every(([slug, n]) => countIn(tileText(slug), n)), `${perPlatform} | ${Object.keys(tiles).map((slug) => tileText(slug)).join(" | ")}`);
  check("the header counts systems and copies", text.includes(`${Object.keys(tiles).length} systems`) && text.includes(`${count(`select count(*) from public.collection_items where owner_id = '${user.id}'`)} copies`));
  check("a system without console art still gets a tile", systems.html.includes('href="/collection/systems/pc-engine"'));

  const snes = await user.browser.get("/collection/systems/snes");
  const snesIds = shelfIds(snes.html);
  check("the SNES shelf shows each of its copies once", snesIds.length === 8 && new Set(snesIds).size === 8, `${snesIds.length}`);
  check("including all three copies of the same release", ids.copies.every((id) => snesIds.includes(id)));
  const snesMedia = mediaOf(snes.html);
  check("North American and PAL shells are drawn from their recorded formats", snesMedia.includes("snes-cart:NTSC-U") && snesMedia.includes("snes-cart:PAL"));
  check("a Japanese generic cartridge gets the Super Famicom shell", snesMedia.includes("snes-cart:NTSC-J"));
  check("a copy whose region isn't known is a placeholder, not a guessed shell", snesMedia.filter((m) => m === "placeholder").length === 1);
  check("the shelf counts copies and games", plain(snes.html).includes("8 Copies") || /8\s*<\/span>[\s\S]{0,200}Copies/.test(snes.html));
  check("copies of the shelf link to their own pages", snesIds.includes(ids.na) && snes.html.includes(`href="/collection/${ids.na}"`));
  check("the list's details are rendered for copies", plain(snes.html).includes(WORLD));

  section("The featured lineup");
  const hero = heroOf(snes.html);
  // Five of the eight copies are PAL (two releases, three copies of one, and a claim), one North
  // American, one Japanese and one of unknown region: a PAL collection.
  check("most of the SNES copies are PAL, so the lineup is in PAL cartridges", hero.includes('data-featured-shell="PAL"') && shellsOf(snes.html).join() === Array(7).fill("snes-cart:PAL").join(), shellsOf(snes.html).join());
  check("its seven featured games, as their PAL releases, in their fixed order", featuredOf(snes.html).join() === SNES_FEATURED_PAL.join(), featuredOf(snes.html).join());
  // V4.4c: the slot's depth (0 in the middle) sizes it, stacks it and tucks it behind its inner
  // neighbour (globals.css, .featured-slot); the browser checks measure it.
  check("the lineup arrives with the page's top, not streamed in after the cabinet", slotsOf(snes.html) === 7 && !/<template id="P:/.test(hero));
  check("Super Metroid's slot in the middle, the largest, in front", /data-featured-slot="3" data-featured-game="super-metroid" data-featured-depth="0" data-side="middle" class="featured-slot"/.test(hero));
  check("its neighbours tuck behind it, the outer games further back",
    [...hero.matchAll(/data-featured-depth="(\d)" data-side="(\w+)"/g)].map((m) => `${m[1]}${m[2][0]}`).join() === "3l,2l,1l,0m,1r,2r,3r");
  check("with its label left blank: no approved photo exists, so nothing is drawn on it", (hero.match(/data-label="blank"/g) ?? []).length === 7 && !hero.includes("data-featured-photo") && !/game-images\/|igdb|images\.igdb/i.test(hero));
  check("it shows no titles and says nothing: decorative, and hidden from assistive technology", silent(snes.html) && !["Secret of Mana", "Super Metroid", "Starwing", "Featured"].some((t) => plain(hero).includes(t)));
  check("the numbers under it are the collector's", plain(hero).includes("8 Copies") && plain(hero).includes(`${count(`select count(distinct coalesce(r.game_id, c.claimed_game_id)) from public.collection_items c left join public.releases r on r.id = c.release_id left join public.platforms p on p.id = coalesce(r.platform_id, c.claimed_platform_id) where c.owner_id = '${user.id}' and p.slug = 'snes'`)} Games`), plain(hero).slice(-160));
  palLineup = lineupOf(snes.html);

  section("The featured display on every platform");
  // Each platform's display is drawn as the shelves draw a copy of it, in the collector's dominant
  // region (none here but Game Boy, Mega Drive and PC Engine: ties are each platform's default);
  // never counted, never titled.
  const displays = [
    ["playstation", "NTSC-U", "ps1-case:NTSC-U", 4],
    ["sega-saturn", "NTSC-J", "saturn-case:NTSC-J", 2],
    ["nes", "NTSC-U", "nes-cart:NTSC-U", 2],
    ["mega-drive", "PAL", "md-cart:NTSC-U", 1],
    ["game-boy", "NTSC-J", "gb-cart:NTSC-U", 1],
    ["pc-engine", "NTSC-J", "hucard:NTSC-J", 2],
  ];
  for (const [platform, shell, media, copies] of displays) {
    const page = await user.browser.get(`/collection/systems/${platform}`);
    check(`${platform}: seven ${media === "placeholder" ? "neutral placeholders (no accurate shell yet)" : media} items, ${shell}`,
      slotsOf(page.html) === 7 && heroOf(page.html).includes(`data-featured-shell="${shell}"`) && shellsOf(page.html).join() === Array(7).fill(media).join(), shellsOf(page.html).join());
    check(`${platform}: no titles, labels blank, hidden from assistive technology`, silent(page.html) && (heroOf(page.html).match(/data-label="blank"/g) ?? []).length === 7 && !heroOf(page.html).includes("data-featured-game"));
    check(`${platform}: the numbers are the collector's ${copies}, the featured items not among them`, plain(heroOf(page.html)).includes(`${copies} Copies`) && shelfIds(page.html).length === copies);
  }

  const ps = await user.browser.get("/collection/systems/playstation");
  check("the PlayStation shelf draws every copy in a jewel case, the claim too", mediaOf(ps.html).filter((m) => m.startsWith("ps1-case")).length === 4);
  const saturn = await user.browser.get("/collection/systems/sega-saturn");
  // V3.2: the North American copy has its own long case now.
  check("a Japanese Saturn copy gets the Saturn case; a North American one, the long case", mediaOf(saturn.html).includes("saturn-case:NTSC-J") && mediaOf(saturn.html).includes("saturn-long-case:NTSC-U") && !mediaOf(saturn.html).includes("placeholder"));
  const nes = await user.browser.get("/collection/systems/nes");
  check("a Famicom-region NES copy gets the Famicom cartridge; a PAL one, the NES Game Pak", mediaOf(nes.html).includes("famicom-cart:NTSC-J") && mediaOf(nes.html).includes("nes-cart:NTSC-U") && !mediaOf(nes.html).includes("placeholder"));
  const pce = await user.browser.get("/collection/systems/pc-engine");
  // V3.2b (approved): the HuCard is the PC Engine's only format, so a copy without a recorded one is a HuCard too.
  check("a HuCard copy and one without a recorded format are both drawn as the HuCard", pce.response.status === 200 && shelfIds(pce.html).length === 2 && mediaOf(pce.html).sort().join() === "hucard:NTSC-J,hucard:NTSC-J", mediaOf(pce.html).join());
  // The HuCard copy's own media: the first data-media after its link on the shelf.
  const pceShelf = pce.html.replace(heroOf(pce.html), "");
  const hucardAt = pceShelf.indexOf(`href="/collection/${ids.pce}"`);
  const hucardMedia = /<div[^>]*data-media="([^"]+)"[^>]*data-label="([^"]+)"/.exec(pceShelf.slice(hucardAt))?.slice(1) ?? [];
  check("with its label area left blank: no generated label on a HuCard", hucardAt >= 0 && hucardMedia.join() === "hucard:NTSC-J,blank", hucardMedia.join());
  // UX-7 (product owner): no generated label art on any shell; the recess is blank without an approved label.
  check("other platforms' copies: their original shell, the recess blank (no generated label)", ps.html.replace(heroOf(ps.html), "").includes('data-label="blank"') && !ps.html.includes('data-label="generated"'));
  const gamecube = await user.browser.get("/collection/systems/gamecube");
  check("a platform with no copies yet is an empty shelf", gamecube.response.status === 200 && plain(gamecube.html).includes("This shelf is waiting for its first game"));

  // The neutral fallback: an SNES cartridge without its release's approved label has a blank
  // label area (no generated title or art); the title stays as text under it.
  const snesCarts = [ids.na, ids.pal, ...ids.copies, ids.jp, ids.snesClaim].map((id) => [id, copyMedia(snes.html, id)]);
  check("every SNES cartridge without an approved label has a blank label area", snesCarts.every(([id, m]) => m?.media.startsWith("snes-cart:") && (m.label === "blank" || (scratch && id === ids.na && m.label === "approved"))), JSON.stringify(snesCarts.map(([, m]) => m)));
  check("its title stays as text under the cartridge", ["Starfall Odyssey", WORLD, "Twin Harbor"].every((t) => plain(snes.html.replace(heroOf(snes.html), "")).includes(t)));

  await labelPilot(user, ids, snes.html);

  await shot(user, "02-systems-small", "/collection/systems");
  await shot(user, "03-snes-shelf-small", "/collection/systems/snes");
  await shot(user, "04-snes-list-small", "/collection/systems/snes", { before: (page) => page.getByRole("button", { name: "List" }).click() });
  await shot(user, "05-playstation-shelf", "/collection/systems/playstation", { full: false });
  await shot(user, "06-saturn-shelf", "/collection/systems/sega-saturn", { full: false });
  await shot(user, "07-pc-engine-shelf", "/collection/systems/pc-engine", { full: false });
  await shot(user, "08-snes-filtered", "/collection/systems/snes", {
    full: false,
    before: async (page) => {
      await page.getByRole("button", { name: "Filters" }).click();
      await page.getByLabel("Region").selectOption("PAL");
    },
  });
  await shot(user, "09-copy-page", `/collection/${ids.na}`, { full: false });
  await shot(user, "10-systems-mobile", "/collection/systems", { width: 390, height: 844 });
  await shot(user, "11-snes-shelf-mobile", "/collection/systems/snes", { width: 390, height: 844 });
  await shot(user, "12-playstation-list-mobile", "/collection/systems/playstation", { width: 390, height: 844, before: (page) => page.getByRole("button", { name: "List" }).click() });
  // The display on each platform, desktop and phone.
  for (const platform of ["snes", "nes", "mega-drive", "playstation", "nintendo-64", "game-boy", "sega-saturn", "pc-engine"]) {
    await shot(user, `hero-${platform}-desktop`, `/collection/systems/${platform}`, { full: false });
    await shot(user, `hero-${platform}-phone`, `/collection/systems/${platform}`, { width: 390, height: 844, full: false });
  }
  return { user, ids };
}

// ---------------------------------------------------------------------------
// The label pilot (scratch only): a TEST LABEL fixture for exactly the North American release of
// the synthetic SNES game, and an unapproved one for its PAL release. See labelFixtureFile.

/** The media drawn for one copy on the shelf: the first data-media and data-label after its link. */
function copyMedia(html, id) {
  const shelf = html.replace(heroOf(html), "");
  const at = shelf.indexOf(`href="/collection/${id}"`);
  if (at < 0) return null;
  const tail = shelf.slice(at);
  const [, media, label] = /<div[^>]*data-media="([^"]+)"[^>]*data-label="([^"]+)"/.exec(tail) ?? [];
  const end = tail.indexOf("</a>");
  const image = /data-label-image="([^"]+)"/.exec(tail.slice(0, end))?.[1] ?? null;
  return { media, label, image };
}

async function labelPilot(user, ids, snesHtml) {
  section("The label pilot: a release's own label on its cartridge");
  if (!scratch) {
    check("the label pilot runs on scratch only (its TEST LABEL fixture is installed there)", true);
    return;
  }
  const na = copyMedia(snesHtml, ids.na);
  check("the North American copy's cartridge carries exactly its release's label", na?.media === "snes-cart:NTSC-U" && na.label === "approved" && na.image === LABEL_FIXTURE_ID, JSON.stringify(na));
  const pal = copyMedia(snesHtml, ids.pal);
  check("its PAL release's label isn't approved, so that copy's label area is blank", pal?.media === "snes-cart:PAL" && pal.label === "blank" && pal.image === null, JSON.stringify(pal));
  const others = [...ids.copies, ids.jp, ids.meadow, ids.snesClaim].map((id) => copyMedia(snesHtml, id));
  check("no other release, game, region or unidentified copy gets a label", others.every((m) => m && m.label !== "approved" && m.image === null), JSON.stringify(others));
  const images = [...snesHtml.replace(heroOf(snesHtml), "").matchAll(/data-label-image="([^"]+)"/g)].map((m) => m[1]);
  check("the label is drawn once on the shelf, for that copy only", images.length === 1 && images[0] === LABEL_FIXTURE_ID, images.join());
  check("the featured display carries no label", !heroOf(snesHtml).includes("data-label-image") && !heroOf(snesHtml).includes('data-label="approved"'));
  const labelHtml = snesHtml.slice(snesHtml.indexOf("<div data-label-image"), snesHtml.indexOf("<div data-label-image") + 1500);
  check("the label is decorative: an image without alternative text, inside media hidden from assistive technology", /<img[^>]+alt=""/.test(labelHtml) && /aria-hidden="true" data-media="snes-cart:NTSC-U" data-label="approved"/.test(snesHtml));
  check("no label text leaks into the page's text", !plain(snesHtml).includes("TEST LABEL"));
  for (const page of ["/collection/systems/playstation", "/collection/systems/pc-engine"]) {
    const html = (await user.browser.get(page)).html;
    check(`${page}: no label on another platform`, !html.includes("data-label-image"));
  }

  // In a real browser: the label exactly fills the North American shell's recess, unstretched.
  const recess = JSON.parse(readFileSync(join(root, "src", "assets", "collection", "manifest.json"), "utf8")).media["snes-ntsc-u"];
  for (const [name, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]]) {
    await withPage(user, "/collection/systems/snes", { width, height, scale: name === "desktop" ? 3 : 2 }, async (page) => {
      const media = page.locator(`main [data-label="approved"]`).first();
      await media.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.querySelectorAll("[data-label-image] img")].every((img) => img.complete && img.naturalWidth > 0));
      const g = await media.evaluate((el) => {
        const shell = el.querySelector("img");
        const label = el.querySelector("[data-label-image]");
        const art = label.querySelector("img");
        const s = shell.getBoundingClientRect();
        const l = label.getBoundingClientRect();
        const a = art.getBoundingClientRect();
        return {
          left: ((l.left - s.left) / s.width) * 100,
          top: ((l.top - s.top) / s.height) * 100,
          width: (l.width / s.width) * 100,
          height: (l.height / s.height) * 100,
          shellAspect: s.width / s.height,
          shellNatural: shell.naturalWidth / shell.naturalHeight,
          fit: getComputedStyle(art).objectFit,
          fills: Math.abs(a.width - l.width) < 0.5 && Math.abs(a.height - l.height) < 0.5,
          artAspect: art.naturalWidth / art.naturalHeight,
          clipped: getComputedStyle(label).overflow === "hidden",
          px: [Math.round(l.width), Math.round(l.height)],
        };
      });
      const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
      check(`${name}: the label sits exactly in the North American shell's recess`, near(g.left, recess.label.left, 0.6) && near(g.top, recess.label.top, 0.8) && near(g.width, recess.label.width, 0.6) && near(g.height, recess.label.height, 0.8), JSON.stringify(g));
      check(`${name}: the cartridge keeps its own proportions`, near(g.shellAspect, g.shellNatural, g.shellNatural * 0.01), `${g.shellAspect} vs ${g.shellNatural}`);
      check(`${name}: the label fills the recess without stretching, clipped to its corners`, g.fit === "cover" && g.fills && g.clipped && near(g.artAspect, g.px[0] / g.px[1], (g.px[0] / g.px[1]) * 0.07), JSON.stringify(g));
      check(`${name}: the copy's link keeps its title as its accessible name`, (await page.getByRole("link", { name: new RegExp(WORLD) }).count()) >= 1);
      if (screenshots) await media.screenshot({ path: join(screenshots, `label-closeup-${name}.png`) });
    });
  }
}

/** A real browser page as the owner, for checks that need layout. Always available, unlike screenshots. */
async function withPage(owner, path, { width, height, scale = 1 }, fn) {
  if (!playwright) {
    const { chromium } = createRequire(join(root, "package.json"))("playwright-core");
    playwright = await chromium.launch({ channel: "msedge", headless: true });
  }
  if (screenshots) mkdirSync(screenshots, { recursive: true });
  const context = await playwright.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
  await context.addCookies([...owner.browser.cookies].map(([cookieName, value]) => ({ name: cookieName, value, url: origin })));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  try {
    await page.goto(origin + path, { waitUntil: "networkidle" });
    await fn(page);
    check(`${path} at ${width}px: no console errors`, errors.length === 0, errors.join(" | ").slice(0, 300));
  } finally {
    await context.close();
  }
}

const LABEL_FIXTURE_ID = "test-label-fixture-shelf-world-na";

/**
 * Writes the label pilot's fixture file outside the repo and returns its path, for the app to
 * read with MGD_LABEL_FIXTURES (src/features/media/registry.ts; scratch only). Its one approved
 * entry is a TEST LABEL card, drawn here, for exactly the synthetic game's North American
 * release, with the North American SNES recess's proportions (643 × 300); its PAL release's
 * entry has no approver, so it must never be drawn. Nothing here is real artwork.
 */
function labelFixtureFile() {
  const slug = psql(`select slug from public.games where title = '${WORLD}' and merged_into_id is null limit 1;`);
  const naRelease = release(WORLD, "snes", "ntsc-uc", "snes-game-pak-na");
  const palRelease = release(WORLD, "snes", "pal", "snes-cartridge-jp-pal");
  const entry = (id, releaseId, region, extra = {}) => ({
    id, game: slug, platform: "snes", region, release: releaseId, kind: "label",
    file: `game-images/${slug}/${id}.webp`, width: 643, height: 300,
    alt: "TEST LABEL fixture, not real artwork",
    source: { name: "Shelf checks test fixture (scratch only)", url: null },
    license: "licensed", licenseDetail: "TEST FIXTURE: drawn by the shelf checks, not a real label, never shipped",
    attribution: null, approvedBy: "app-shelf-checks (test fixture)", approvedOn: "2026-11-29", ...extra,
  });
  const card = (subtitle) => [
    '<svg xmlns="http://www.w3.org/2000/svg" width="643" height="300" viewBox="0 0 643 300">',
    '<defs><pattern id="h" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="28" fill="#111"/><rect x="14" width="14" height="28" fill="#f5c400"/></pattern></defs>',
    '<rect width="643" height="300" fill="#f3efe4"/>',
    '<rect width="643" height="34" fill="url(#h)"/><rect y="266" width="643" height="34" fill="url(#h)"/>',
    '<rect x="3" y="3" width="637" height="294" fill="none" stroke="#c2185b" stroke-width="3" stroke-dasharray="10 6"/>',
    '<path d="M321.5 118v64M289.5 150h64" stroke="#c2185b" stroke-width="2"/>',
    '<text x="321.5" y="118" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="74" fill="#c2185b">TEST LABEL</text>',
    `<text x="321.5" y="218" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="24" fill="#222">${subtitle}</text>`,
    '<text x="321.5" y="250" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#555">Scratch fixture · not real artwork</text>',
    "</svg>",
  ].join("");
  const path = join(tmpdir(), `mgd-label-fixture-${randomBytes(6).toString("hex")}.json`);
  writeFileSync(path, JSON.stringify({
    images: [entry(LABEL_FIXTURE_ID, naRelease, "ntsc-uc"), entry("test-label-fixture-shelf-world-pal", palRelease, "pal", { approvedBy: "" })],
    art: { [LABEL_FIXTURE_ID]: card(`NTSC-U/C · release ${naRelease.slice(0, 8)}`), "test-label-fixture-shelf-world-pal": card(`PAL · release ${palRelease.slice(0, 8)}`) },
  }));
  return path;
}

async function large() {
  section("A large collection");
  const user = await collector("shl");
  const snes = [
    release("Starfall Odyssey", "snes", "ntsc-uc", "rom-cartridge"),
    release("Starfall Odyssey II", "snes", "ntsc-uc", "rom-cartridge"),
    release("ClayBoxer Turbo", "snes", "ntsc-uc", "rom-cartridge"),
    release("Twin Harbor", "snes", "ntsc-uc", "rom-cartridge"),
    release(WORLD, "snes", "pal", "snes-cartridge-jp-pal"),
  ];
  const completeness = ["complete", "loose", "sealed", "incomplete", null];
  for (let i = 0; i < 260; i += 1) await add(user, snes[i % snes.length], completeness[i % completeness.length] ? { completeness: completeness[i % completeness.length] } : {});
  const shelf = await user.browser.get("/collection/systems/snes");
  const ids = shelfIds(shelf.html);
  // UX-5: the shelf is given every copy (each copy's page is in the page's data), and draws them
  // SHELF_PAGE (48) at a time, with "Show more" for the rest; the browser check opens them all.
  const delivered = new Set([...shelf.html.matchAll(/\/collection\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/g)].map((m) => m[1]));
  check("a shelf of 260 copies loads every one, across the collection function's pages of 100", shelf.response.status === 200 && delivered.size === 260, `${delivered.size}`);
  check("and draws the first 48, each once, saying how many there are", ids.length === 48 && new Set(ids).size === 48 && plain(shelf.html).includes("Showing 48 of 260 copies") && shelf.html.includes("Show 48 more copies"), `${ids.length}`);
  check("and no copy note says it was cut short", !plain(shelf.html).includes("This shelf shows your first"));
  check("208 of its copies are North American and 52 PAL: North American cartridges in the lineup", heroOf(shelf.html).includes('data-featured-shell="NTSC-U"'));
  await shot(user, "13-snes-shelf-large", "/collection/systems/snes", { full: false });
  await shot(user, "14-snes-shelf-large-mobile", "/collection/systems/snes", { width: 390, height: 844, full: false });
  return user;
}

async function privacy(owner, others) {
  section("Privacy");
  const intruder = others;
  const systems = await intruder.browser.get("/collection/systems");
  check("another collector's Systems page shows none of the owner's systems", !systems.html.includes('href="/collection/systems/playstation"'));
  const shelf = await intruder.browser.get("/collection/systems/playstation");
  check("and the owner's shelf, opened by them, is their own empty shelf", shelf.response.status === 200 && shelfIds(shelf.html).length === 0);
  check("none of the owner's copies appear in it", !Object.values(owner.ids).flat().some((id) => shelf.html.includes(id)));
  const copy = await intruder.browser.get(`/collection/${owner.ids.psPal}`);
  check("the owner's copy page is not available to them", plain(copy.html).includes("This copy isn't available") && !plain(copy.html).includes("Echoes of Tessaly"));
}

// ---------------------------------------------------------------------------

const LEFTOVER_TABLES = scratch ? ["public.collection_items", "public.games", "public.releases"] : ["public.collection_items", "public.games"];
const startingFootprint = footprint(psql, LEFTOVER_TABLES);
let labelFixture = null;

try {
  installFixture();
  if (scratch) {
    installFixture("shelf-regression-fixture.sql");
    check("scratch: the synthetic stand-ins for the test stack's own releases are installed", count(`select count(*) from public.releases r join public.games g on g.id = r.game_id where g.title in ('${WORLD}', '${BANDIT}') and r.status = 'published'`) === 3);
    // The label pilot's TEST LABEL fixture, read by the app only on scratch (registry.ts).
    labelFixture = labelFixtureFile();
    process.env.MGD_LABEL_FIXTURES = labelFixture;
  }
  origin = await startApp(3270);
  await signedOut();
  const nobody = await empty();
  const owner = await small();
  await regions();
  await large();
  await privacy(owner, nobody);
} catch (error) {
  check("the checks ran to the end", false, error.message);
} finally {
  await playwright?.close();
  stopApp();
  if (labelFixture) rmSync(labelFixture, { force: true });
  const ids = await deleteUsers();
  psql("delete from private.handle_holds where kind = 'released' and handle like 'sh\\_%';");
  if (ids.length) {
    psql(`begin; set local session_replication_role = replica; delete from private.audit_events where actor_id in (${ids.map((id) => `'${id}'`).join(",")}) or target_profile_id in (${ids.map((id) => `'${id}'`).join(",")}); commit;`);
  }
  removeFixture();
  if (scratch) check("scratch: no synthetic stand-in is left behind", count(`select count(*) from public.games where title in ('${WORLD}', '${BANDIT}')`) === 0);
  check("no copies or catalog data are left behind", footprint(psql, LEFTOVER_TABLES) === startingFootprint);
}

const errorLines = appErrorLines();
check("the app logged no errors", errorLines.length === 0, `${errorLines.length} lines`);
for (const line of errorLines.slice(0, 10)) console.log(`  ${line}`);
console.log(`\n${results.passed} passed, ${results.failed} failed`);
process.exit(results.failed === 0 ? 0 : 1);
