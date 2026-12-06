/**
 * V2.5/V2.6: the shelves' layout and interaction on the real pages, in a real browser (headless
 * Edge or Chrome through playwright-core, which downloads none). The approved V1 system cards on
 * the V2.2 open shelves (/collection/systems), the V2.3 physical game cabinet (a system's shelf)
 * and the V2.4 wishlist cabinet (/collection/wishlist), at 320, 390, 768, 1024, 1280 and 1440 px.
 *
 * - Open shelves: one card per bay, one light per card centred over it (none over an empty place),
 *   one board per row spanning the wall, every card resting on its board, 5:3 cards, the counter's
 *   text whole and inside its pill and card, keyboard order with the focus ring, the reflection
 *   only under the focused card (no motion when reduced).
 * - Cabinets: the approved title-only presentation, every item its own link, one light per item,
 *   the columns, only titles drawn, shells at their own proportions and on one line per row, no
 *   sideways scroll; Show more and focus; the List view in the same order; copies and wishes of one
 *   game told apart in words; physical media by each wish's target; the ownership star exactly
 *   where a qualifying copy (by target and minimum completeness) is owned, never in My Collection;
 *   long-title hover and focus without shifting anything; a single tap opens an item, nothing stays
 *   expanded; no transitions with reduced motion; empty states; axe WCAG 2.2 AA.
 * - V3.1 keep cases (and V3.3 the Blu-ray cases): each keep-case platform's shelf in its case (the GameCube's Japanese and
 *   region-unknown copies the placeholder), marked as the platform's representative case with no
 *   colour inferred; Recently Added with the taller cases on one baseline, inside the shelf; axe.
 *   (A wish names a platform its game is published on, and publishing one needs a published
 *   release, which the fixture's games don't have on these platforms: the wishes' keep-case
 *   models are covered by shelf:test's physicalMedia rules.)
 * - V3.2 regional variants: Mega Drive, Saturn, NES and GameCube shelves holding both regions'
 *   shells, each copy in its own region's shell, the real-size order kept (the Japanese Mega Drive
 *   cartridge and the North American long case taller, the Famicom cartridge and the Japanese
 *   GameCube package smaller), on one line per row; PC Engine and SuperGrafx copies without a
 *   recorded format drawn as the HuCard; axe.
 * - V3.4 CD jewel cases: the Dreamcast's regional inserts, the Mega-CD and the generic case's platforms; axe.
 * - V3.5 handhelds: loose, incomplete, complete and sealed copies (every region, and none) of the DS, 3DS, PSP, PS Vita,
 *   Switch and Switch 2 all in the platform's one retail case, never a card or UMD, at one height; the retro handhelds'
 *   cartridges; completeness unchanged in the database; Recently Added on one baseline; axe.
 * - V3.6 retro media: the Master System, 32X, Neo Geo AES and MVS, Virtual Boy, Famicom Disk System and Atari 2600,
 *   5200, 7800 and Jaguar copies in their cartridge or disk card in every region (the Master System's export cartridge
 *   only for North American and PAL copies, its Japanese and region-unknown ones the placeholder); Recently Added at
 *   their relative real sizes on one baseline; axe.
 *
 * On fictional games (scripts/fixtures/catalog-search-fixture.sql), so it doesn't depend on any
 * catalog, and on a copy of the demo catalog too.
 *
 *   npm run build && MGD_TEST_STACK=scratch node scripts/test-stack.mjs run app:shelf-layout-checks
 *   (or, with the scratch stack running: MGD_STACK=scratch npm run app:shelf-layout-checks)
 *
 * The scratch or test stack only, never the development stack, the demo or the pilot. Installs the
 * fixture, makes throwaway collectors, and removes all of it at the end. Prints check names and
 * counts, never keys, tokens or cookies.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { chromium } from "playwright-core";

import { api, appErrorLines, Browser, check, createUser, deleteUsers, forms, psql, publishableKey, readSession, results, section, signInAs, startApp, stopApp } from "./app-harness.mjs";
import { installFixture, removeFixture } from "./catalog-fixture.mjs";
import { footprint } from "./lib/footprint.mjs";
import { stackName } from "./lib/stack.mjs";

if (stackName !== "scratch" && stackName !== "test") {
  console.error("Refusing: run on the scratch or test stack.");
  process.exit(2);
}

const PORT = 3297;
const WIDTHS = [320, 390, 768, 1024, 1280, 1440];
const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const LEFTOVER_TABLES = ["public.collection_items", "public.wishlist_items", "public.games", "public.releases"];
const sql = (value) => `'${String(value).replace(/'/g, "''")}'`;
const users = [];
let browser;
let origin;

function uuidv7() {
  const b = randomBytes(16);
  const ms = BigInt(Date.now());
  for (let i = 0; i < 6; i++) b[i] = Number((ms >> BigInt(8 * (5 - i))) & 0xffn);
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const x = b.toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

async function collector(prefix) {
  const user = await createUser({ prefix });
  users.push(user.id);
  const http = new Browser();
  await signInAs(http, user, "/home");
  const welcome = await http.get("/welcome");
  await http.submit("/welcome", forms(welcome.html).find((f) => f.names.includes("handle")), { handle: `${prefix}_${randomBytes(5).toString("hex")}` });
  return { ...user, http };
}

async function rpc(owner, name, body) {
  const { session } = readSession(owner.http);
  const response = await fetch(`${api}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: publishableKey, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => null);
  if (response.status !== 200) throw new Error(`${name}: ${response.status} ${JSON.stringify(json).slice(0, 160)}`);
  return json;
}

const one = (query) => psql(query).split("\n")[0] ?? "";
const gameId = (title) => one(`select id from public.games where title = ${sql(title)} and status = 'published' limit 1;`);
const platformId = (slug) => one(`select id from public.platforms where slug = ${sql(slug)};`);
const releaseId = (code) => one(`select id from public.releases where product_code = ${sql(code)} and status = 'published' limit 1;`);
const claim = (owner, title, slug, region, details = {}) =>
  rpc(owner, "add_unidentified_copy", { p_item_id: uuidv7(), p_game: gameId(title), p_platform: platformId(slug), p_region: region, p_edition_kind: null, p_edition_name: null, p_details: details });
const own = (owner, code, details = {}) => rpc(owner, "add_collection_item", { p_item_id: uuidv7(), p_release: releaseId(code), p_details: details });
async function wish(owner, target, details = {}) {
  const added = await rpc(owner, "add_wishlist_item", { p_item_id: uuidv7(), p_target: target, p_details: details });
  return added.item_id;
}

async function signIn(user, vw, { reduce = false, touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width: vw, height: 900 }, reducedMotion: reduce ? "reduce" : "no-preference", hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.goto(`${origin}/sign-in?next=/home`, { waitUntil: "networkidle" });
  await page.fill("#email", user.email);
  await page.fill("#password", user.password);
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  await page.waitForURL((u) => u.pathname === "/home", { timeout: 30000 });
  return page;
}
async function go(page, path) {
  await page.goto(`${origin}${path}`, { waitUntil: "networkidle" });
  await page.mouse.move(0, 0).catch(() => {});
  await page.waitForTimeout(250);
}
async function axe(page, scope = "main") {
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: axeSource });
  return page.evaluate(async (scope) => (await window.axe.run(document.querySelector(scope), { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] })).violations.map((v) => `${v.id}(${v.nodes.length})`), scope);
}
const columnsAt = (vw) => (vw >= 1280 ? 8 : vw >= 1024 ? 6 : vw >= 768 ? 5 : vw >= 640 ? 4 : 3);

// --- The open shelves: V1 system cards on the V2.2 wood ------------------------------------------

const SYSTEMS_GRID = 'section[aria-labelledby="systems-shelf"] ul';

async function openShelves(user, systems) {
  section("Open shelves (/collection/systems)");
  for (const vw of WIDTHS) {
    const page = await signIn(user, vw, { reduce: vw === 390 });
    await go(page, "/collection/systems");
    const m = await page.evaluate((sel) => {
      const ul = document.querySelector(sel);
      if (!ul) return null;
      const wall = ul.closest(".open-shelf-wall");
      const box = (e) => e.getBoundingClientRect();
      const shown = (e) => getComputedStyle(e).display !== "none" && e.getClientRects().length > 0;
      return {
        wall: wall ? (({ x, width }) => ({ x, width }))(box(wall)) : null,
        boardTop: wall ? parseFloat(getComputedStyle(wall.querySelector(".wood-board-top")).height) : 0,
        items: ul.children.length,
        bays: [...ul.children].filter(shown).map((b) => {
          const card = b.querySelector(".glossy-tile");
          const bar = b.querySelector(".shelf-fixture-bar");
          const counter = card.querySelector(".glossy-counter");
          const text = card.querySelector(".glossy-counter-text");
          const c = box(card), f = bar ? box(bar) : null, p = box(counter);
          return {
            cx: c.x + c.width / 2, top: c.top, bottom: c.bottom, w: c.width, h: c.height,
            fx: f ? f.x + f.width / 2 : null, fy: f ? f.top : null, fixtures: b.querySelectorAll(".shelf-fixture").length,
            pillInside: p.left >= c.left - 0.5 && p.right <= c.right + 0.5 && p.top >= c.top - 0.5 && p.bottom <= c.bottom + 0.5,
            textWhole: text.scrollWidth <= text.clientWidth + 1 && [...text.children].every((part) => { const r = box(part); return r.left >= p.left - 0.5 && r.right <= p.right + 0.5; }),
            fontPx: parseFloat(getComputedStyle(text).fontSize),
          };
        }),
        boards: [...ul.querySelectorAll(".open-shelf-board")].filter(shown).map((e) => (({ x, width, top }) => ({ x, width, top }))(box(e))),
        lights: ul.querySelectorAll(".shelf-fixture").length,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    }, SYSTEMS_GRID);
    if (!m) {
      check(`systems ${vw}: the open shelf is there`, false);
      await page.context().close();
      continue;
    }
    const cols = vw >= 1280 ? 3 : vw >= 640 ? 2 : 1;
    const n = m.bays.length;
    check(`systems ${vw}: ${systems} cards on the open shelf`, !!m.wall && n === systems, String(n));
    check(`systems ${vw}: one light per card, none for an empty place`, m.lights === m.items && m.bays.every((b) => b.fixtures === 1), `${m.lights}/${m.items}`);
    check(`systems ${vw}: one board per row, spanning the wall`, m.boards.length === Math.ceil(n / cols) && m.boards.every((b) => Math.abs(b.x - m.wall.x) < 1.5 && Math.abs(b.width - m.wall.width) < 1.5));
    check(`systems ${vw}: every card rests on its board, its light centred above it`, m.bays.every((b, i) => {
      const board = m.boards[Math.floor(i / cols)];
      const rest = b.bottom - board.top;
      return rest > 0.2 * m.boardTop && rest < 0.8 * m.boardTop && Math.abs(b.fx - b.cx) < 1 && b.fy < b.top;
    }));
    check(`systems ${vw}: cards are 5:3`, m.bays.every((b) => Math.abs(b.w / b.h - 5 / 3) < 0.01));
    check(`systems ${vw}: each counter reads in full, inside its pill and card, at 11 px or more`, m.bays.every((b) => b.pillInside && b.textWhole && b.fontPx >= 11), JSON.stringify(m.bays.map((b) => [b.pillInside, b.textWhole, b.fontPx])));
    check(`systems ${vw}: no sideways scroll`, m.overflow <= 0, String(m.overflow));
    // Keyboard, and the reflection under the focused card only.
    const links = page.locator(`${SYSTEMS_GRID} a.glossy-tile`);
    const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    await links.first().focus();
    await page.keyboard.press("Shift+Tab");
    const order = [];
    for (let k = 0; k < Math.min(hrefs.length, 4); k++) {
      await page.keyboard.press("Tab");
      order.push(await page.evaluate(() => [document.activeElement.getAttribute("href"), getComputedStyle(document.activeElement).outlineStyle]));
    }
    check(`systems ${vw}: Tab moves through the cards, with the focus ring`, order.every((o, k) => o[0] === hrefs[k] && o[1] === "solid"), JSON.stringify(order.slice(0, 2)));
    await links.first().focus();
    await page.waitForFunction((s) => getComputedStyle(document.querySelector(`${s} .shelf-footing-glow`)).opacity === "1", SYSTEMS_GRID, { timeout: 2000 }).catch(() => {});
    const glow = await page.evaluate((s) => [...document.querySelectorAll(`${s} .shelf-footing-glow`)].map((g) => [getComputedStyle(g).opacity, getComputedStyle(g).transitionDuration]), SYSTEMS_GRID);
    check(`systems ${vw}: the reflection only under the focused card`, glow[0][0] === "1" && glow.slice(1).every((g) => g[0] === "0"));
    if (vw === 390) check("systems 390 reduced motion: the reflection doesn't fade", glow[0][1] === "0s", glow[0][1]);
    if (vw === 390 || vw === 1440) {
      const v = await axe(page);
      check(`systems ${vw}: axe WCAG 2.2 AA`, v.length === 0, v.join());
    }
    await page.context().close();
  }
}

// --- The cabinets ---------------------------------------------------------------------------------

/** The cabinet's state on the page. */
const measure = (page) =>
  page.evaluate(() => {
    const items = [...document.querySelectorAll("main .cabinet-grid [data-shelf-item]")];
    const cab = document.querySelector("main .game-cabinet");
    const box = (e) => e.getBoundingClientRect();
    return {
      cabinet: !!cab,
      details: document.querySelector("main .cabinet-grid")?.dataset.details ?? null,
      cab: cab ? (({ left, right }) => ({ left, right }))(box(cab)) : null,
      n: items.length,
      hrefs: items.map((a) => a.getAttribute("href")),
      xs: items.map((a) => Math.round(box(a.closest("li")).left + scrollX)),
      tops: items.map((a) => Math.round(box(a.closest("li")).top + scrollY)),
      // Where each shell ends: its box, less the transparent margin under the object in its image
      // (--shell-pad, a percentage of the link's width, by which the cabinet lowers it).
      bottoms: items.map((a) => {
        const o = a.querySelector(".cabinet-object");
        const pad = parseFloat(getComputedStyle(o).getPropertyValue("--shell-pad")) || 0;
        return box(o).bottom + scrollY - (o.classList.contains("cabinet-media-shell") ? (pad / 100) * box(a).width : 0);
      }),
      ratios: items.map((a) => {
        const img = a.querySelector("[data-media] img");
        if (!img || !img.naturalWidth) return 0;
        const r = box(img);
        return Math.abs(r.width / r.height - img.naturalWidth / img.naturalHeight) / (img.naturalWidth / img.naturalHeight);
      }),
      visible: items.map((a) => (a.querySelector(".cabinet-info-title")?.textContent ?? "").trim()),
      drawn: items.map((a) => a.innerText.replace(a.querySelector(".sr-only")?.textContent ?? "", "").replace(/\s+/g, " ").trim()),
      spoken: items.map((a) => a.querySelector(".sr-only")?.textContent ?? ""),
      starred: items.map((a) => !!a.querySelector("[data-owned-marker]")),
      media: items.map((a) => a.querySelector("[data-media]")?.getAttribute("data-media")),
      labels: items.map((a) => a.querySelector("[data-media]")?.getAttribute("data-label")),
      fixtures: document.querySelectorAll("main .cabinet-grid .shelf-fixture").length,
      bays: document.querySelectorAll("main .cabinet-grid > li").length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
const FORBIDDEN = /\b(PAL|NTSC|Loose|Boxed|CIB|Sealed|Complete|Incomplete|Mint|Good|Fair|Copy \d|wish \d|Private|Any version|Any physical|any region|Exact|Priority|You own|Owned)\b/i;

function structure(m, label, vw, n, hrefPattern) {
  check(`${label} ${vw}: the cabinet, title only`, m.cabinet && m.details === "title-only", m.details);
  check(`${label} ${vw}: ${n} items, each its own link`, m.n === n && new Set(m.hrefs).size === n && m.hrefs.every((h) => hrefPattern.test(h)), String(m.n));
  check(`${label} ${vw}: one light per item, none over an empty place`, m.fixtures === m.n && m.bays === m.n, `${m.fixtures}/${m.bays}/${m.n}`);
  check(`${label} ${vw}: ${columnsAt(vw)} columns`, m.tops.filter((t) => t === m.tops[0]).length === Math.min(columnsAt(vw), m.n));
  check(`${label} ${vw}: only titles drawn`, m.drawn.every((t, i) => !FORBIDDEN.test(t) && t.replaceAll(m.visible[i], "").trim() === ""), m.drawn.find((t) => FORBIDDEN.test(t)));
  check(`${label} ${vw}: every recess blank (no approved artwork here, nothing generated)`, m.labels.every((l) => l === "blank"), m.labels.join());
  check(`${label} ${vw}: shells at their own proportions`, m.ratios.every((r) => r < 0.03));
  const rows = new Map();
  m.tops.forEach((t, i) => rows.set(t, [...(rows.get(t) ?? []), m.bottoms[i]]));
  check(`${label} ${vw}: the shells of a row stand on one line`, [...rows.values()].every((bs) => Math.max(...bs) - Math.min(...bs) <= 1.5));
  check(`${label} ${vw}: no sideways scroll, the cabinet in the viewport`, m.overflow <= 0 && m.cab.left >= 0 && m.cab.right <= vw, `${m.overflow}`);
}

/** Titles cut short at rest somewhere in the run (the hover check needs at least one). */
let truncatedSeen = 0;

async function hoverAndFocus(page, label, vw, title) {
  const index = (await measure(page)).visible.indexOf(title);
  const item = page.locator("main .cabinet-grid [data-shelf-item]").nth(index);
  const panel = item.locator(".cabinet-info");
  await item.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  const before = await measure(page);
  const restH = (await panel.boundingBox()).height;
  // Cut short at rest: the compact title holds fewer lines than the title needs.
  const cut = await item.locator(".cabinet-info-title").evaluate((t) => t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1);
  if (cut) truncatedSeen += 1;
  await item.hover();
  await page.waitForTimeout(450);
  const hoverH = (await panel.boundingBox()).height;
  const after = await measure(page);
  check(`${label} ${vw}: hover shows the whole title (expanding it where it was cut short)`, cut ? hoverH > restH + 4 : hoverH >= restH - 0.5, `${cut ? "cut" : "whole"} ${restH} -> ${hoverH}`);
  check(`${label} ${vw}: hover shifts nothing`, after.xs.join() === before.xs.join() && after.tops.join() === before.tops.join());
  check(`${label} ${vw}: the expanded overlay shows only the title`, !FORBIDDEN.test(await panel.innerText()));
  await page.mouse.move(0, 0);
  await page.waitForTimeout(450);
  await item.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await page.waitForTimeout(450);
  const focus = await page.evaluate(() => ({ item: document.activeElement?.hasAttribute("data-shelf-item"), visible: document.activeElement?.matches(":focus-visible"), h: document.activeElement?.querySelector(".cabinet-info")?.getBoundingClientRect().height }));
  check(`${label} ${vw}: keyboard focus is visible and shows the whole title`, focus.item && focus.visible && (cut ? focus.h > restH + 4 : focus.h >= restH - 0.5), JSON.stringify(focus));
}

async function collectionCabinet(user, total, snesCopies) {
  section("Collection cabinet (/collection/systems/snes)");
  const COPY = /^\/collection\/[0-9a-f-]{36}$/;
  for (const vw of WIDTHS) {
    const page = await signIn(user, vw);
    await go(page, "/collection/systems/snes");
    let m = await measure(page);
    structure(m, "collection", vw, Math.min(48, snesCopies), COPY);
    check(`collection ${vw}: no ownership star in My Collection`, m.starred.every((s) => !s));
    check(`collection ${vw}: the SNES shells follow each copy's region`, m.media.every((x) => /^snes-cart:(NTSC-U|PAL|NTSC-J)$/.test(x)), [...new Set(m.media)].join());
    await page.locator("[data-shelf-more]").click();
    await page.waitForTimeout(300);
    m = await measure(page);
    check(`collection ${vw}: Show more adds the rest, focus on the first new copy`, m.n === snesCopies && (await page.evaluate(() => [...document.querySelectorAll("main .cabinet-grid [data-shelf-item]")].indexOf(document.activeElement))) === 48);
    const shelfOrder = m.hrefs;
    await page.getByRole("button", { name: "List", exact: true }).click();
    const listOrder = await page.locator("main ul.divide-y [data-shelf-item]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    check(`collection ${vw}: the List view holds the same copies in the same order`, listOrder.join() === shelfOrder.join());
    await page.getByRole("button", { name: "Shelf", exact: true }).click();
    await page.fill('main input[type="search"]', "Starfall Odyssey II");
    await page.waitForTimeout(300);
    m = await measure(page);
    check(`collection ${vw}: copies of one game look alike, and are told apart in words`, m.n === 3 && m.visible.every((t) => t === "Starfall Odyssey II") && new Set(m.spoken).size === 3 && m.spoken.every((s, i) => s.startsWith(`Starfall Odyssey II, copy ${i + 1} of 3`)), m.spoken.join(" | "));
    await hoverAndFocus(page, "collection", vw, "Starfall Odyssey II");
    await page.fill('main input[type="search"]', "");
    await page.waitForTimeout(300);
    if (vw === 390 || vw === 1440) {
      const v = await axe(page);
      check(`collection ${vw}: axe WCAG 2.2 AA`, v.length === 0, v.join());
    }
    check(`collection ${vw}: no page errors`, page.errors.length === 0, page.errors.join(" | "));
    await page.context().close();
  }
  check("the collector's copies are all there", Number(psql(`select count(*) from public.collection_items where owner_id = ${sql(user.id)};`)) === total);
}

async function wishlistCabinet(user, expected) {
  section("Wishlist cabinet (/collection/wishlist)");
  const WISH = /^\/collection\/wishlist\/[0-9a-f-]{36}/;
  const idOf = (href) => /wishlist\/([0-9a-f-]{36})/.exec(href)?.[1];
  const byId = new Map(expected.map((w) => [w.id, w]));
  for (const vw of WIDTHS) {
    const page = await signIn(user, vw);
    await go(page, "/collection/wishlist");
    const m = await measure(page);
    structure(m, "wishlist", vw, expected.length, WISH);
    const keys = m.hrefs.map((h) => byId.get(idOf(h))?.key);
    check(`wishlist ${vw}: each wish drawn as its target (its shell, its regional shell, or the placeholder)`, keys.every((k, i) => m.media[i] === byId.get(idOf(m.hrefs[i])).media), keys.map((k, i) => (m.media[i] === byId.get(idOf(m.hrefs[i]))?.media ? "" : `${k}:${m.media[i]}`)).filter(Boolean).join(" "));
    check(`wishlist ${vw}: the star exactly where a copy meets the wish's target and minimum`, keys.every((k, i) => m.starred[i] === byId.get(idOf(m.hrefs[i])).owned), keys.filter((k, i) => m.starred[i] !== byId.get(idOf(m.hrefs[i]))?.owned).join());
    check(`wishlist ${vw}: the star's words for screen readers, only where it is drawn`, m.spoken.every((s, i) => s.includes("(you own a copy that meets this wish)") === m.starred[i]));
    const sf = m.spoken.filter((s, i) => m.visible[i] === "Starfall Odyssey");
    check(`wishlist ${vw}: wishes for one game are told apart in words`, sf.length === 5 && new Set(sf).size === 5 && sf.every((s) => /, wish \d of 5: /.test(s)), sf.join(" | "));
    const w = (kind) => m.media.findIndex((x) => x.startsWith(kind));
    const widths = await page.evaluate(() => [...document.querySelectorAll("main .cabinet-grid .cabinet-object")].map((o) => o.getBoundingClientRect().width));
    check(`wishlist ${vw}: each shell keeps its real size (a Game Boy cartridge narrower than an SNES one)`, widths[w("gb-cart")] < widths[w("snes-cart")] - 2);
    await page.getByRole("link", { name: "List", exact: true }).click();
    await page.locator("main article[aria-labelledby^='wish-']").first().waitFor();
    const list = await page.locator("main article[aria-labelledby^='wish-']").evaluateAll((as) => as.map((a) => a.getAttribute("aria-labelledby").slice(5)));
    check(`wishlist ${vw}: the List view holds the same wishes in the same order`, list.join() === m.hrefs.map(idOf).join());
    if (vw === 390 || vw === 1440) {
      await go(page, "/collection/wishlist");
      const v = await axe(page);
      check(`wishlist ${vw}: axe WCAG 2.2 AA`, v.length === 0, v.join());
    }
    check(`wishlist ${vw}: no page errors`, page.errors.length === 0, page.errors.join(" | "));
    await page.context().close();
  }
}

async function touchAndMotion(user) {
  section("Touch and reduced motion");
  for (const vw of [320, 390, 768]) {
    const page = await signIn(user, vw, { touch: true });
    await go(page, "/collection/systems/snes");
    const target = page.locator("main .cabinet-grid [data-shelf-item]").nth(4);
    const href = await target.getAttribute("href");
    const restH = (await target.locator(".cabinet-info").boundingBox()).height;
    await target.scrollIntoViewIfNeeded();
    await target.tap();
    await page.waitForURL((u) => u.pathname === href, { timeout: 15000 }).catch(() => {});
    check(`touch ${vw}: one tap opens that copy`, new URL(page.url()).pathname === href, page.url());
    await page.goBack({ waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const heights = await page.locator("main .cabinet-grid .cabinet-info").evaluateAll((es) => es.map((e) => e.getBoundingClientRect().height));
    check(`touch ${vw}: nothing left expanded`, heights.every((h) => h <= restH + 0.5));
    await page.context().close();
  }
  const page = await signIn(user, 1440, { reduce: true });
  await go(page, "/collection/systems/snes");
  const durations = await page.evaluate(() => [...document.querySelectorAll("main .cabinet-grid .cabinet-info, main .cabinet-grid .cabinet-item, main .cabinet-grid .shelf-footing *")].flatMap((e) => getComputedStyle(e).transitionDuration.split(",").map(parseFloat)));
  check("reduced motion: no transitions in the cabinet", durations.every((d) => d === 0));
  await page.context().close();
}

// --- V3.1: DVD-style keep cases --------------------------------------------------------------------

const KEEP_CASES = [
  ["playstation-2", "ps2-case"],
  ["xbox", "xbox-case"],
  ["xbox-360", "x360-case"],
  ["gamecube", "gc-case"],
  ["wii", "wii-case"],
  ["wii-u", "wiiu-case"],
  // V3.3: the Blu-ray cases.
  ["playstation-3", "ps3-case"],
  ["playstation-4", "ps4-case"],
  ["playstation-5", "ps5-case"],
  ["xbox-one", "xone-case"],
  ["xbox-series", "xseries-case"],
];
const KEEP_TITLES = ["ClayBoxer Turbo", "Quiet Meadow", "Starfall Odyssey", "Twin Harbor", "Neon Drift Racing", "Echoes of Tessaly", "The Crystal Warden"];

/** A collector with seven copies on each keep-case platform (two Japanese or region-unknown GameCube copies among them). */
async function keepCaseCollector() {
  const user = await collector("slk");
  for (const [slug] of KEEP_CASES) {
    for (const [i, title] of KEEP_TITLES.entries()) {
      const region = slug === "gamecube" ? ["ntsc-uc", "pal", "ntsc-uc", "pal", "ntsc-uc", "ntsc-j", null][i] : ["ntsc-uc", "pal", "ntsc-j", null, "pal", "ntsc-uc", "pal"][i];
      await claim(user, title, slug, region, i % 2 ? { completeness: "loose" } : {});
    }
  }
  return user;
}

async function keepCases(user) {
  section("V3.1 keep cases (the six platforms' shelves, Recently Added)");
  const COPY = /^\/collection\/[0-9a-f-]{36}$/;
  for (const vw of [320, 390, 1024, 1440]) {
    const page = await signIn(user, vw);
    for (const [slug, kind] of KEEP_CASES) {
      await go(page, `/collection/systems/${slug}`);
      const m = await measure(page);
      structure(m, slug, vw, KEEP_TITLES.length, COPY);
      // V3.2b: the GameCube's Japanese copy in the Japanese package; its region-unknown one stays the placeholder.
      const want = slug === "gamecube" ? { "gc-case:NTSC-U": 5, "gc-jp-case:NTSC-J": 1, placeholder: 1 } : { [`${kind}:NTSC-U`]: KEEP_TITLES.length };
      const got = m.media.reduce((c, x) => ({ ...c, [x]: (c[x] ?? 0) + 1 }), {});
      check(`${slug} ${vw}: its copies stand in its keep case${slug === "gamecube" ? ", a Japanese one in the Japanese package, a region-unknown one the placeholder" : ""}`, JSON.stringify(Object.entries(got).sort()) === JSON.stringify(Object.entries(want).sort()), m.media.join());
      const marks = await page.$$eval("main .cabinet-grid [data-media]", (els) => els.map((e) => [e.dataset.media, e.dataset.mediaBasis ?? "", e.dataset.mediaVariant ?? ""]));
      check(`${slug} ${vw}: each case marked as the platform's representative case, no colour variant inferred`, marks.every(([media, basis, variant]) => variant === "" && (media === "placeholder" ? basis === "" : basis === "representative")));
      if (vw === 390 || vw === 1440) {
        const violations = await axe(page);
        check(`${slug} ${vw}: axe finds no WCAG 2.2 AA violations`, violations.length === 0, violations.join(", "));
      }
    }
    // Recently Added: the keep cases are all one height, on one baseline with the others, inside the shelf.
    await go(page, "/home");
    const recent = await page.$$eval("[data-recent-shelf] li", (lis) =>
      lis.map((li) => {
        const m = li.querySelector("[data-media]");
        const r = (m.querySelector("img") ?? m).getBoundingClientRect();
        return { media: m.dataset.media, top: r.top, bottom: r.bottom, h: r.height, shelf: li.closest("ul").getBoundingClientRect().top };
      }),
    );
    const dvd = recent.filter((r) => /^(ps2|xbox|x360|gc|wii|wiiu)-case/.test(r.media));
    const bluRay = recent.filter((r) => /^(ps3|ps4|ps5|xone|xseries)-case/.test(r.media));
    const oneHeight = (rs) => rs.length === 0 || Math.max(...rs.map((r) => r.h)) - Math.min(...rs.map((r) => r.h)) < 1.5;
    check(`recently added ${vw}: keep cases on the shelf, each kind of case one height`, dvd.length + bluRay.length > 0 && oneHeight(dvd) && oneHeight(bluRay), `${dvd.length}/${bluRay.length}`);
    // V3.3: a Blu-ray case (171.5 mm) is shorter than a DVD case (190 mm).
    if (dvd.length && bluRay.length) check(`recently added ${vw}: a Blu-ray case stands shorter than a DVD case`, bluRay[0].h < dvd[0].h * 0.98, `${bluRay[0].h.toFixed(1)} vs ${dvd[0].h.toFixed(1)}`);
    check(`recently added ${vw}: one baseline, nothing rising out of the shelf`, Math.max(...recent.map((r) => r.bottom)) - Math.min(...recent.map((r) => r.bottom)) < 12 && recent.every((r) => r.top >= r.shelf - 1));
    await page.context().close();
  }
}

// --- V3.2: regional variants -------------------------------------------------------------------------

/** A collector with Genesis/PAL and Japanese Mega Drive cartridges, and Japanese and North American Saturn copies. */
async function regionalCollector() {
  const user = await collector("slr");
  const titles = ["ClayBoxer Turbo", "Quiet Meadow", "Starfall Odyssey", "Twin Harbor", "The Crystal Warden"];
  for (const [i, title] of titles.entries()) await claim(user, title, "mega-drive", ["ntsc-uc", "ntsc-j", "pal", "ntsc-j", "ntsc-j"][i]);
  for (const [i, title] of titles.slice(0, 4).entries()) await claim(user, title, "sega-saturn", ["ntsc-j", "ntsc-uc", "pal", "ntsc-uc"][i]);
  // V3.2b: NES Game Paks and Famicom cartridges, Western and Japanese GameCube packages, and PC Engine and SuperGrafx
  // copies without a recorded format (drawn as the HuCard, those platforms' only format).
  for (const [i, title] of titles.entries()) await claim(user, title, "nes", ["ntsc-uc", "ntsc-j", "pal", "ntsc-j", "ntsc-j"][i]);
  for (const [i, title] of titles.slice(0, 4).entries()) await claim(user, title, "gamecube", ["ntsc-uc", "ntsc-j", "pal", "ntsc-j"][i]);
  for (const [i, title] of titles.slice(0, 3).entries()) await claim(user, title, "pc-engine", ["ntsc-j", "ntsc-uc", null][i]);
  for (const title of titles.slice(0, 2)) await claim(user, title, "supergrafx", "ntsc-j");
  return user;
}

async function regional(user) {
  section("V3.2 regional variants (Mega Drive, Saturn, NES and Famicom, Western and Japanese GameCube, PC Engine and SuperGrafx HuCards)");
  const COPY = /^\/collection\/[0-9a-f-]{36}$/;
  const SHELVES = [
    ["mega-drive", 5, { "md-cart:NTSC-U": 2, "md-jp-cart:NTSC-J": 3 }, "md-jp-cart", "md-cart"],
    ["sega-saturn", 4, { "saturn-case:NTSC-J": 2, "saturn-long-case:NTSC-U": 2 }, "saturn-long-case", "saturn-case"],
    ["nes", 5, { "nes-cart:NTSC-U": 2, "famicom-cart:NTSC-J": 3 }, "nes-cart", "famicom-cart"],
    ["gamecube", 4, { "gc-case:NTSC-U": 2, "gc-jp-case:NTSC-J": 2 }, "gc-case", "gc-jp-case"],
    ["pc-engine", 3, { "hucard:NTSC-J": 3 }, null, null],
    ["supergrafx", 2, { "hucard:NTSC-J": 2 }, null, null],
  ];
  for (const vw of [320, 390, 1024, 1440]) {
    const page = await signIn(user, vw);
    for (const [slug, n, want, taller, shorter] of SHELVES) {
      await go(page, `/collection/systems/${slug}`);
      const m = await measure(page);
      structure(m, slug, vw, n, COPY);
      const counts = m.media.reduce((c, x) => ({ ...c, [x]: (c[x] ?? 0) + 1 }), {});
      check(`${slug} ${vw}: each copy in its own region's shell`, Object.entries(want).every(([k, v]) => counts[k] === v) && Object.keys(counts).length === Object.keys(want).length, m.media.join());
      // Two kinds on one platform's shelf: each at its real size relative to the other, as on a shelf of mixed systems.
      const heights = await page.$$eval("main .cabinet-grid [data-media]", (els) => els.map((e) => [e.dataset.media.split(":")[0], (e.querySelector("img") ?? e).getBoundingClientRect().height]));
      const h = (kind) => Math.min(...heights.filter(([k]) => k === kind).map(([, v]) => v));
      if (taller) check(`${slug} ${vw}: the ${taller} stands taller than the ${shorter}, as in life`, h(taller) > h(shorter) * 1.03, `${h(taller).toFixed(1)} vs ${h(shorter).toFixed(1)}`);
      if (vw === 390 || vw === 1440) {
        const violations = await axe(page);
        check(`${slug} ${vw}: axe finds no WCAG 2.2 AA violations`, violations.length === 0, violations.join(", "));
      }
    }
    await page.context().close();
  }
}

// --- V3.4: CD jewel cases ---------------------------------------------------------------------------

/** A collector with Dreamcast copies of every region, Mega-CD copies of three, and copies on the generic jewel case's platforms. */
async function cdCollector() {
  const user = await collector("slj");
  const titles = ["ClayBoxer Turbo", "Quiet Meadow", "Starfall Odyssey", "Twin Harbor", "The Crystal Warden"];
  for (const [i, title] of titles.entries()) await claim(user, title, "dreamcast", ["ntsc-j", "pal", "ntsc-uc", null, "pal"][i]);
  for (const [i, title] of titles.slice(0, 3).entries()) await claim(user, title, "mega-cd", ["ntsc-j", "ntsc-uc", null][i]);
  for (const slug of ["pc-engine-cd", "pc-fx", "neo-geo-cd", "3do", "cd-i", "atari-jaguar-cd"]) {
    for (const [i, title] of titles.slice(0, 2).entries()) await claim(user, title, slug, ["ntsc-uc", null][i], i % 2 ? { completeness: "loose" } : {});
  }
  return user;
}

async function cdCases(user) {
  section("V3.4 CD jewel cases (the Dreamcast's regional inserts, the Mega-CD, the generic case's platforms)");
  const COPY = /^\/collection\/[0-9a-f-]{36}$/;
  const generic = (n) => ({ "jewel-case:NTSC-U": n });
  const SHELVES = [
    // A region-unknown Dreamcast copy is the same case without a region's print.
    ["dreamcast", 5, { "dc-case:NTSC-J": 1, "dc-case:PAL": 2, "dc-case:NTSC-U": 1, "jewel-case:NTSC-U": 1 }],
    // The Mega-CD: the Japanese jewel case, and the generic case as the representative fallback for North American and
    // region-unknown copies.
    ["mega-cd", 3, { "jewel-case:NTSC-U": 3 }],
    ...["pc-engine-cd", "pc-fx", "neo-geo-cd", "3do", "cd-i", "atari-jaguar-cd"].map((slug) => [slug, 2, generic(2)]),
  ];
  for (const vw of [320, 390, 1024, 1440]) {
    const page = await signIn(user, vw);
    for (const [slug, n, want] of SHELVES) {
      await go(page, `/collection/systems/${slug}`);
      const m = await measure(page);
      structure(m, slug, vw, n, COPY);
      const counts = m.media.reduce((c, x) => ({ ...c, [x]: (c[x] ?? 0) + 1 }), {});
      check(`${slug} ${vw}: each copy in its case, whatever its completeness`, JSON.stringify(Object.entries(counts).sort()) === JSON.stringify(Object.entries(want).sort()), m.media.join());
      const marks = await page.$$eval("main .cabinet-grid [data-media]", (els) => els.map((e) => [e.dataset.media, e.dataset.mediaBasis ?? "", e.dataset.mediaVariant ?? ""]));
      check(`${slug} ${vw}: each case marked as the platform's representative case`, marks.every(([media, basis, variant]) => variant === "" && (media === "placeholder" ? basis === "" : basis === "representative")));
      // The jewel cases are one footprint: on a Dreamcast shelf the regional and generic cases stand at one height.
      const heights = await page.$$eval("main .cabinet-grid [data-media]", (els) => els.filter((e) => e.dataset.media !== "placeholder").map((e) => (e.querySelector("img") ?? e).getBoundingClientRect().height));
      check(`${slug} ${vw}: its jewel cases stand at one height`, heights.length > 0 && Math.max(...heights) - Math.min(...heights) < 2.5, heights.map((h) => h.toFixed(1)).join());
      if (vw === 390 || vw === 1440) {
        const violations = await axe(page);
        check(`${slug} ${vw}: axe finds no WCAG 2.2 AA violations`, violations.length === 0, violations.join(", "));
      }
    }
    await page.context().close();
  }
}

// --- V3.5: handheld cases and cartridges ---------------------------------------------------------------

const HANDHELD_CASES = [
  ["nintendo-ds", "ds-case"],
  ["nintendo-3ds", "3ds-case"],
  ["playstation-portable", "psp-case"],
  ["playstation-vita", "vita-case"],
  ["nintendo-switch", "switch-case"],
  ["nintendo-switch-2", "switch2-case"],
];
const HANDHELD_CARTS = [
  ["game-boy-color", "gbc-cart"],
  ["game-gear", "gg-cart"],
  ["atari-lynx", "lynx-cart"],
  ["neo-geo-pocket", "ngp-cart"],
  ["neo-geo-pocket-color", "ngpc-cart"],
  ["wonderswan", "ws-cart"],
  ["wonderswan-color", "wsc-cart"],
];
const HANDHELD_COPIES = [
  ["ClayBoxer Turbo", "ntsc-uc", "loose"],
  ["Quiet Meadow", "pal", "incomplete"],
  ["Starfall Odyssey", "ntsc-j", "complete"],
  ["Twin Harbor", null, "sealed"],
  ["The Crystal Warden", "pal", null],
];

/** A collector with two copies on each retro handheld, then five on each modern one: every completeness, region and none. */
async function handheldCollector() {
  const user = await collector("slh");
  for (const [slug] of HANDHELD_CARTS) {
    for (const [title, region, completeness] of HANDHELD_COPIES.slice(0, 2)) await claim(user, title, slug, region, completeness ? { completeness } : {});
  }
  for (const [slug] of HANDHELD_CASES) {
    for (const [title, region, completeness] of HANDHELD_COPIES) await claim(user, title, slug, region, completeness ? { completeness } : {});
  }
  return user;
}

async function handhelds(user) {
  section("V3.5 handhelds (the six retail cases for every copy, the retro handheld cartridges)");
  const COPY = /^\/collection\/[0-9a-f-]{36}$/;
  const completeness = () => psql(`select coalesce(completeness::text, '-'), count(*) from public.collection_items where owner_id = ${sql(user.id)} group by 1 order by 1;`);
  const before = completeness();
  for (const vw of [320, 390, 1024, 1440]) {
    const page = await signIn(user, vw);
    for (const [slug, kind, n] of [...HANDHELD_CASES.map(([s, k]) => [s, k, HANDHELD_COPIES.length]), ...HANDHELD_CARTS.map(([s, k]) => [s, k, 2])]) {
      await go(page, `/collection/systems/${slug}`);
      const m = await measure(page);
      structure(m, slug, vw, n, COPY);
      const isCase = kind.endsWith("-case");
      check(`${slug} ${vw}: ${isCase ? "every copy, loose, incomplete, complete or sealed, of any region, in the one retail case" : "every copy in its cartridge"}`, m.media.length === n && m.media.every((x) => x === `${kind}:NTSC-U`), m.media.join());
      const marks = await page.$$eval("main .cabinet-grid [data-media]", (els) => els.map((e) => [e.dataset.media, e.dataset.mediaBasis ?? "", e.dataset.mediaVariant ?? "", e.querySelector("img")?.getAttribute("src") ?? ""]));
      check(`${slug} ${vw}: no colour variant inferred${isCase ? ", each marked as the platform's representative case" : ""}`, marks.every(([, basis, variant]) => variant === "" && (isCase ? basis === "representative" : true)));
      // Never a bare card, cartridge or UMD for the six: no image of one exists in the app, and every item is the case's.
      if (isCase) check(`${slug} ${vw}: never a card, cartridge or UMD`, marks.every(([, , , src]) => !/(cartridge|card|umd)/i.test(src)), marks.map((x) => x[3]).join());
      const heights = await page.$$eval("main .cabinet-grid [data-media]", (els) => els.map((e) => (e.querySelector("img") ?? e).getBoundingClientRect().height));
      check(`${slug} ${vw}: one height`, heights.length === n && Math.max(...heights) - Math.min(...heights) < 1.5, heights.map((h) => h.toFixed(1)).join());
      if (vw === 390 || vw === 1440) {
        const violations = await axe(page);
        check(`${slug} ${vw}: axe finds no WCAG 2.2 AA violations`, violations.length === 0, violations.join(", "));
      }
    }
    // Recently Added: the newest copies, the handheld cases, on one baseline inside the shelf.
    await go(page, "/home");
    const recent = await page.$$eval("[data-recent-shelf] li", (lis) =>
      lis.map((li) => {
        const m = li.querySelector("[data-media]");
        const r = (m.querySelector("img") ?? m).getBoundingClientRect();
        return { media: m.dataset.media, top: r.top, bottom: r.bottom, shelf: li.closest("ul").getBoundingClientRect().top };
      }),
    );
    check(`recently added ${vw}: the handheld cases on the shelf`, recent.length > 0 && recent.every((r) => /^(ds|3ds|psp|vita|switch|switch2)-case:/.test(r.media)), recent.map((r) => r.media).join());
    check(`recently added ${vw}: one baseline, nothing rising out of the shelf`, Math.max(...recent.map((r) => r.bottom)) - Math.min(...recent.map((r) => r.bottom)) < 12 && recent.every((r) => r.top >= r.shelf - 1));
    await page.context().close();
  }
  check("the copies' completeness is unchanged by how they are drawn", completeness() === before, before.replace(/\n/g, " "));
}

// --- V3.6: retro cartridges and the Famicom Disk System's disk card ------------------------------------------

/** [platform, kind, its shelf height (media-shells.ts)]. */
const RETRO_MEDIA = [
  ["master-system", "sms-cart", 0.68],
  ["sega-32x", "32x-cart", 0.69],
  ["neo-geo-aes", "aes-cart", 0.98],
  ["neo-geo-mvs", "mvs-cart", 0.91],
  ["virtual-boy", "vb-cart", 0.67],
  ["famicom-disk-system", "fds-disk", 0.71],
  ["atari-2600", "2600-cart", 0.81],
  ["atari-5200", "5200-cart", 0.83],
  ["atari-7800", "7800-cart", 0.76],
  ["atari-jaguar", "jaguar-cart", 0.77],
];
const RETRO_COPIES = [
  ["ClayBoxer Turbo", "ntsc-uc", "loose"],
  ["Quiet Meadow", "pal", "complete"],
  ["Starfall Odyssey", "ntsc-j", null],
  ["Twin Harbor", null, "sealed"],
];
/** What a retro copy of this region is drawn as. */
const retroDrawn = (slug, kind, region) => {
  if (slug === "master-system") return region === "ntsc-uc" || region === "pal" ? `${kind}:NTSC-U` : "placeholder";
  return slug === "famicom-disk-system" ? `${kind}:NTSC-J` : `${kind}:NTSC-U`;
};

/** A collector with four copies on each retro platform (three regions and none), then one more on each, newest last. */
async function retroCollector() {
  const user = await collector("slv");
  for (const [slug] of RETRO_MEDIA) {
    for (const [title, region, completeness] of RETRO_COPIES) await claim(user, title, slug, region, completeness ? { completeness } : {});
  }
  for (const [slug] of RETRO_MEDIA) await claim(user, "The Crystal Warden", slug, slug === "famicom-disk-system" ? "ntsc-j" : "pal");
  return user;
}

async function retroMedia(user) {
  section("V3.6 retro media (the retro cartridges and the Famicom Disk System's disk card)");
  const COPY = /^\/collection\/[0-9a-f-]{36}$/;
  const completeness = () => psql(`select coalesce(completeness::text, '-'), count(*) from public.collection_items where owner_id = ${sql(user.id)} group by 1 order by 1;`);
  const before = completeness();
  for (const vw of [320, 390, 1024, 1440]) {
    const page = await signIn(user, vw);
    for (const [slug, kind] of RETRO_MEDIA) {
      await go(page, `/collection/systems/${slug}`);
      const m = await measure(page);
      const n = RETRO_COPIES.length + 1;
      structure(m, slug, vw, n, COPY);
      const want = [...RETRO_COPIES.map(([, region]) => retroDrawn(slug, kind, region)), retroDrawn(slug, kind, slug === "famicom-disk-system" ? "ntsc-j" : "pal")].sort();
      check(`${slug} ${vw}: ${slug === "master-system" ? "the North American and PAL copies in the export cartridge, the Japanese and region-unknown ones the placeholder" : "every copy, of any region, in its one shell"}`, JSON.stringify([...m.media].sort()) === JSON.stringify(want), m.media.join());
      const marks = await page.$$eval("main .cabinet-grid [data-media]", (els) => els.map((e) => [e.dataset.media, e.dataset.mediaVariant ?? ""]));
      check(`${slug} ${vw}: no colour variant inferred`, marks.every(([, variant]) => variant === ""));
      const heights = await page.$$eval("main .cabinet-grid [data-media]", (els) => els.filter((e) => e.dataset.media !== "placeholder").map((e) => (e.querySelector("img") ?? e).getBoundingClientRect().height));
      check(`${slug} ${vw}: one height`, heights.length > 0 && Math.max(...heights) - Math.min(...heights) < 1.5, heights.map((h) => h.toFixed(1)).join());
      if (vw === 390 || vw === 1440) {
        const violations = await axe(page);
        check(`${slug} ${vw}: axe finds no WCAG 2.2 AA violations`, violations.length === 0, violations.join(", "));
      }
    }
    // Recently Added: the newest copies, one on each retro platform, at their relative real sizes on one baseline.
    await go(page, "/home");
    const recent = await page.$$eval("[data-recent-shelf] li", (lis) =>
      lis.map((li) => {
        const m = li.querySelector("[data-media]");
        const r = (m.querySelector("img") ?? m).getBoundingClientRect();
        return { media: m.dataset.media, top: r.top, bottom: r.bottom, height: r.height, shelf: li.closest("ul").getBoundingClientRect().top };
      }),
    );
    const heightOf = new Map(RETRO_MEDIA.map(([, kind, h]) => [kind, h]));
    const scale = recent.map((r) => r.height / (heightOf.get(r.media.split(":")[0]) ?? NaN));
    check(`recently added ${vw}: the retro cartridges and the disk card on the shelf`, recent.length > 0 && recent.every((r) => heightOf.has(r.media.split(":")[0])), recent.map((r) => r.media).join());
    check(`recently added ${vw}: each at its real size relative to the others`, scale.every((s) => Math.abs(s / scale[0] - 1) < 0.04), scale.map((s) => s.toFixed(1)).join());
    check(`recently added ${vw}: one baseline, nothing rising out of the shelf`, Math.max(...recent.map((r) => r.bottom)) - Math.min(...recent.map((r) => r.bottom)) < 12 && recent.every((r) => r.top >= r.shelf - 1));
    await page.context().close();
  }
  check("the retro copies' completeness is unchanged by how they are drawn", completeness() === before, before.replace(/\n/g, " "));
}

async function empties(user) {
  section("Empty states");
  for (const vw of [390, 1440]) {
    const page = await signIn(user, vw);
    await go(page, "/collection/systems");
    check(`empty ${vw}: Systems keeps its empty state, no shelf`, (await page.locator("main").innerText()).includes("Your collection is empty") && (await page.locator(`main .game-cabinet, ${SYSTEMS_GRID}`).count()) === 0);
    await go(page, "/collection/wishlist");
    check(`empty ${vw}: the wishlist keeps its empty state, no cabinet`, (await page.locator("main").innerText()).includes("Your wishlist is empty") && (await page.locator("main .game-cabinet").count()) === 0);
    await page.context().close();
  }
}

const startingFootprint = footprint(psql, LEFTOVER_TABLES);

try {
  if (psql("select count(*) from auth.users where id = 'f1c5f1c5-0000-4000-8000-00000000c5c5';") !== "0") throw new Error("a catalog fixture is already installed: remove it first");
  installFixture();
  origin = await startApp(PORT);
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge", headless: true });

  // A collector with 60 SNES copies (Show more; three copies of one game; the three regional
  // shells) and copies on five more systems.
  const shelves = await collector("slc");
  const SNES = ["ClayBoxer Turbo", "Quiet Meadow", "Starfall Odyssey", "Twin Harbor"];
  const REGIONS = ["ntsc-uc", "pal", "ntsc-j"];
  for (let i = 0; i < 57; i++) await claim(shelves, SNES[i % SNES.length], "snes", REGIONS[i % 3], i % 2 ? { completeness: "loose" } : {});
  for (const region of REGIONS) await claim(shelves, "Starfall Odyssey II", "snes", region);
  await claim(shelves, "Pokétrail Rangers", "game-boy", "pal");
  await claim(shelves, "The Crystal Warden", "mega-drive", "ntsc-uc");
  await claim(shelves, "Echoes of Tessaly", "playstation", "pal");
  await claim(shelves, "Neon Drift Racing", "sega-saturn", "ntsc-j");
  await claim(shelves, "Lynx Lancer", "atari-lynx", "ntsc-uc");

  // A wishlist of every target type, ownership both ways.
  const wishes = await collector("slw");
  const W = [];
  const add = async (key, target, details, media, owned) => W.push({ key, id: await wish(wishes, target, details), media, owned });
  const sf = gameId("Starfall Odyssey");
  await claim(wishes, "Starfall Odyssey", "snes", "ntsc-uc", { completeness: "complete" });
  await own(wishes, "SNSP-ZSFP-EUR", { completeness: "complete" });
  await own(wishes, "SNS-ZSFE-USA", { completeness: "loose" });
  await claim(wishes, "Neon Drift Racing", "sega-saturn", "ntsc-j", { completeness: "complete" });
  await claim(wishes, "ClayBoxer Turbo", "snes", "pal", { completeness: "complete" });
  await add("sf-any", { game_id: sf }, { priority: 1 }, "placeholder", true);
  await add("sf-eu", { release_id: releaseId("SNSP-ZSFP-EUR") }, {}, "snes-cart:PAL", true);
  await add("sf-us-cib", { release_id: releaseId("SNS-ZSFE-USA") }, { completeness: "complete" }, "snes-cart:NTSC-U", false);
  await add("sf-jp", { release_id: releaseId("SHVC-ZSFJ-JPN") }, {}, "snes-cart:NTSC-J", false);
  await add("sf-pal-sealed", { game_id: sf, platform_id: platformId("snes"), region_code: "pal" }, { completeness: "sealed" }, "snes-cart:PAL", false);
  await add("qm-snes", { game_id: gameId("Quiet Meadow"), platform_id: platformId("snes") }, {}, "placeholder", false);
  await add("neon-ps1", { game_id: gameId("Neon Drift Racing"), platform_id: platformId("playstation") }, {}, "ps1-case:NTSC-U", false);
  await add("neon-saturn-jp", { game_id: gameId("Neon Drift Racing"), platform_id: platformId("sega-saturn"), region_code: "ntsc-j" }, {}, "saturn-case:NTSC-J", true);
  await add("tessaly-any", { game_id: gameId("Echoes of Tessaly") }, {}, "placeholder", false);
  await add("poke-gb", { game_id: gameId("Pokétrail Rangers"), platform_id: platformId("game-boy") }, {}, "gb-cart:NTSC-U", false);
  await add("warden-md-pal", { game_id: gameId("The Crystal Warden"), platform_id: platformId("mega-drive"), region_code: "pal" }, {}, "md-cart:NTSC-U", false);
  await add("warden-md-jp", { game_id: gameId("The Crystal Warden"), platform_id: platformId("mega-drive"), region_code: "ntsc-j" }, {}, "md-jp-cart:NTSC-J", false);
  await add("lynx", { game_id: gameId("Lynx Lancer"), platform_id: platformId("atari-lynx") }, {}, "lynx-cart:NTSC-U", false);
  await add("clay-us", { game_id: gameId("ClayBoxer Turbo"), platform_id: platformId("snes"), region_code: "ntsc-uc" }, {}, "snes-cart:NTSC-U", false);

  const empty = await collector("sle");

  await openShelves(shelves, 6);
  await collectionCabinet(shelves, 65, 60);
  await wishlistCabinet(wishes, W);
  await touchAndMotion(shelves);
  await empties(empty);
  await keepCases(await keepCaseCollector());
  await regional(await regionalCollector());
  await cdCases(await cdCollector());
  await handhelds(await handheldCollector());
  await retroMedia(await retroCollector());
  check("the longest title was cut short at rest at some width, so expanding it was checked", truncatedSeen > 0, String(truncatedSeen));
  check("nothing on any wish changed because of ownership", Number(psql(`select count(*) from public.wishlist_items where owner_id = ${sql(wishes.id)};`)) === W.length);
} catch (error) {
  check("the checks ran to the end", false, error.message.split("\n")[0]);
} finally {
  await browser?.close();
  stopApp();
  const ids = users.map((id) => sql(id)).join(",") || "null";
  psql(`delete from public.wishlist_items where owner_id in (${ids});`);
  psql(`delete from public.collection_items where owner_id in (${ids});`);
  const deleted = await deleteUsers();
  psql("delete from private.handle_holds where kind = 'released' and (handle like 'slc\\_%' or handle like 'slw\\_%' or handle like 'sle\\_%' or handle like 'slk\\_%' or handle like 'slr\\_%' or handle like 'slj\\_%' or handle like 'slh\\_%' or handle like 'slv\\_%');");
  if (deleted.length) {
    psql(`begin; set local session_replication_role = replica; delete from private.audit_events where actor_id in (${deleted.map(sql).join(",")}) or target_profile_id in (${deleted.map(sql).join(",")}); commit;`);
  }
  removeFixture();
  check("no copies, wishes or catalog data are left behind", footprint(psql, LEFTOVER_TABLES) === startingFootprint);
}

const errorLines = appErrorLines();
check("the app logged no errors", errorLines.length === 0, `${errorLines.length} lines`);
for (const line of errorLines.slice(0, 10)) console.log(`  ${line}`);
console.log(`\n${results.passed} passed, ${results.failed} failed`);
process.exit(results.failed === 0 ? 0 : 1);
