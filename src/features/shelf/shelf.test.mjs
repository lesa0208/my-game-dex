// Run with: npm run shelf:test. The collection shelf's pure rules: sorting, filtering and
// statistics, the preview's sample items, how a real copy becomes a shelf item, which
// physical shell it is drawn in, and the featured lineup's regional shell.
import assert from "node:assert/strict";
import { test } from "node:test";

import { claimLine, completenessLabel, conditionLabel, copyStatusLabel, releaseLine } from "../collection/details.ts";
import {
  activeFilterCount,
  browseShelf,
  DEFAULT_FILTERS,
  filterOptions,
  labelArt,
  NOT_RECORDED,
  sampleItem,
  shelfStats,
  titleKey,
} from "./browse.ts";
import { consoleFor, copyItem, copyPlatform, gameOverview, physicalMedia, releaseMedia, shelfFrame } from "./copies.ts";
import { dominantShellRegion, FEATURED_COUNT, featuredLineup } from "./featured.ts";

// ---------------------------------------------------------------------------
// Browsing, on the preview's sample games
// ---------------------------------------------------------------------------

const game = (title, extra = {}) => ({
  slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  title,
  year: 1994,
  genre: "RPG",
  publisher: "Studio",
  region: "NTSC-U",
  completeness: "loose",
  condition: "good",
  copies: 1,
  favorite: false,
  acquired: "2023-01-01",
  ...extra,
});

const games = [
  game("The Legend of Zelda", { year: 1991, completeness: "cib", condition: "very_good", favorite: true, acquired: "2021-05-08" }),
  game("Earthbound", { year: 1995, completeness: "cib", condition: "mint", acquired: "2024-09-02", copies: 2 }),
  game("Ãctraiser", { year: 1990, region: "PAL", acquired: "2023-02-11" }),
  game("Mega Man X", { year: 1993, completeness: "boxed", condition: "fair", region: "NTSC-J", acquired: "2022-08-27" }),
];
const items = games.map((g) => sampleItem(g, "snes-cart", `/collection/preview/snes/${g.slug}`));

test("titles shelve without a leading 'The', case or accents", () => {
  assert.equal(titleKey("The Legend of Zelda"), "legend of zelda");
  assert.equal(titleKey("Ãctraiser"), "actraiser");
  assert.deepEqual(
    browseShelf(items, "title", DEFAULT_FILTERS).map((g) => g.title),
    ["Ãctraiser", "Earthbound", "The Legend of Zelda", "Mega Man X"],
  );
});

test("each sort orders as described, with title as the tie-break", () => {
  assert.deepEqual(browseShelf(items, "year", DEFAULT_FILTERS).map((g) => g.year), [1990, 1991, 1993, 1995]);
  assert.equal(browseShelf(items, "acquired", DEFAULT_FILTERS)[0].title, "Earthbound");
  assert.deepEqual(
    browseShelf(items, "condition", DEFAULT_FILTERS).map((g) => g.condition.label),
    ["Mint", "Very good", "Good", "Fair"],
  );
});

test("filters combine, and browsing never changes the input", () => {
  const before = items.map((g) => g.title);
  assert.deepEqual(browseShelf(items, "title", { ...DEFAULT_FILTERS, completeness: "cib" }).map((g) => g.title), ["Earthbound", "The Legend of Zelda"]);
  assert.deepEqual(browseShelf(items, "title", { ...DEFAULT_FILTERS, completeness: "cib", favoritesOnly: true }).map((g) => g.title), ["The Legend of Zelda"]);
  assert.deepEqual(browseShelf(items, "title", { ...DEFAULT_FILTERS, region: "NTSC-J" }).map((g) => g.title), ["Mega Man X"]);
  assert.deepEqual(browseShelf(items, "title", { ...DEFAULT_FILTERS, query: "  ZELDA " }).map((g) => g.title), ["The Legend of Zelda"]);
  assert.deepEqual(browseShelf(items, "title", { ...DEFAULT_FILTERS, query: "nothing" }), []);
  assert.deepEqual(items.map((g) => g.title), before);
});

test("the active filter count ignores an empty search", () => {
  assert.equal(activeFilterCount(DEFAULT_FILTERS), 0);
  assert.equal(activeFilterCount({ ...DEFAULT_FILTERS, query: "   " }), 0);
  assert.equal(activeFilterCount({ query: "x", completeness: "cib", region: "PAL", favoritesOnly: true }), 4);
});

test("sample statistics count games, copies, favorites and the complete-in-box share", () => {
  assert.deepEqual(shelfStats(games), { games: 4, copies: 5, favorites: 1, completeShare: 50 });
  assert.deepEqual(shelfStats([]), { games: 0, copies: 0, favorites: 0, completeShare: 0 });
});

test("label art is stable for a seed and varies between seeds", () => {
  assert.deepEqual(labelArt("chrono-trigger"), labelArt("chrono-trigger"));
  const motifs = new Set(games.map((g) => labelArt(g.slug).motif));
  const hues = new Set(["a", "b", "c", "d", "e", "f"].map((s) => labelArt(s).from));
  assert.ok(motifs.size >= 2);
  assert.ok(hues.size >= 4);
});

// ---------------------------------------------------------------------------
// Physical shells for real copies
// ---------------------------------------------------------------------------

test("a SNES copy's shell follows its recorded format, then its region", () => {
  assert.deepEqual(physicalMedia("snes", "snes-game-pak-na", "ntsc-uc"), { kind: "snes-cart", region: "NTSC-U" });
  assert.deepEqual(physicalMedia("snes", "snes-cartridge-jp-pal", "pal"), { kind: "snes-cart", region: "PAL" });
  assert.deepEqual(physicalMedia("snes", "snes-cartridge-jp-pal", "ntsc-j"), { kind: "snes-cart", region: "NTSC-J" });
  // The generic cartridge: the platform and region decide the shape (M1 reference seed).
  assert.deepEqual(physicalMedia("snes", "rom-cartridge", "pal"), { kind: "snes-cart", region: "PAL" });
  assert.deepEqual(physicalMedia("snes", null, "ntsc-uc"), { kind: "snes-cart", region: "NTSC-U" });
  // No region, or one the art doesn't cover: not guessed.
  assert.equal(physicalMedia("snes", "rom-cartridge", null), null);
  assert.equal(physicalMedia("snes", null, "ntsc-k"), null);
});

test("shells the art doesn't show are never substituted", () => {
  assert.equal(physicalMedia("nes", "famicom-cartridge", "ntsc-j"), null, "a Famicom cartridge isn't an NES Game Pak");
  assert.equal(physicalMedia("nes", "rom-cartridge", "ntsc-j"), null);
  assert.deepEqual(physicalMedia("nes", "nes-game-pak", "pal"), { kind: "nes-cart", region: "NTSC-U" });
  assert.equal(physicalMedia("mega-drive", "rom-cartridge", "ntsc-j"), null, "Japanese Mega Drive shells differ");
  assert.deepEqual(physicalMedia("mega-drive", "rom-cartridge", "pal"), { kind: "md-cart", region: "NTSC-U" });
  assert.equal(physicalMedia("sega-saturn", "cd-rom", "ntsc-uc"), null, "North American Saturn cases differ");
  assert.deepEqual(physicalMedia("sega-saturn", "cd-rom", "ntsc-j")?.kind, "saturn-case");
  assert.equal(physicalMedia("sega-saturn", "cd-rom", null), null);
  assert.equal(physicalMedia("famicom-disk-system", "famicom-disk-card", "ntsc-j"), null);
  assert.equal(physicalMedia("gamecube", "gamecube-game-disc", "pal"), null);
});

test("one-shell platforms draw their shell in every region", () => {
  assert.equal(physicalMedia("nintendo-64", "rom-cartridge", null)?.kind, "n64-cart");
  assert.equal(physicalMedia("game-boy", "game-boy-game-pak", "ntsc-j")?.kind, "gb-cart");
  assert.equal(physicalMedia("playstation", "cd-rom", "ntsc-j")?.kind, "ps1-case");
  assert.equal(physicalMedia("playstation", null, null)?.kind, "ps1-case");
  assert.equal(physicalMedia("game-boy-color", "game-boy-game-pak", "pal"), null, "Game Boy Color shells differ");
});

test("consoles and shelf frames exist only for platforms with art", () => {
  assert.equal(consoleFor("sega-saturn"), "saturn");
  assert.equal(consoleFor("nintendo-64"), "n64");
  assert.equal(consoleFor("game-boy-advance"), "gba");
  assert.equal(consoleFor("game-boy-color"), "gbc");
  assert.equal(consoleFor("playstation-2"), "ps2");
  // V1.3: 38 more systems have art; V1 final: PlayStation 3 too. The deferred ten keep the fallback.
  assert.equal(consoleFor("gamecube"), "gamecube");
  assert.equal(consoleFor("neo-geo-pocket-color"), "ngpc");
  assert.equal(consoleFor("3do"), "threedo");
  assert.equal(consoleFor("playstation-3"), "ps3");
  assert.equal(consoleFor("vectrex"), null);
  assert.equal(shelfFrame("playstation"), "ps1-case");
  assert.equal(shelfFrame("game-boy-advance"), "gba-cart");
  assert.deepEqual(physicalMedia("game-boy-advance", null, "pal"), { kind: "gba-cart", region: "NTSC-U" });
  assert.deepEqual(physicalMedia("game-boy-advance", "gba-game-pak", null), { kind: "gba-cart", region: "NTSC-U" });
  assert.equal(physicalMedia("game-boy-advance", "nintendo-ds-game-card", null), null);
  assert.equal(shelfFrame("xbox"), null);
});

// ---------------------------------------------------------------------------
// Real copies as shelf items
// ---------------------------------------------------------------------------

const LABELS = { completeness: completenessLabel, condition: conditionLabel, status: copyStatusLabel, releaseLine, claimLine };
const conditions = (overall = null) => ({ overall, box: null, media: null, manual: null });

function release(id, { platform = "snes", region = "pal", regionLabel = "PAL", format = "snes-cartridge-jp-pal", edition = null } = {}) {
  return {
    id,
    platform: { slug: platform, name: platform.toUpperCase(), short_name: platform.toUpperCase() },
    region: { code: region, label: regionLabel },
    edition_name: edition,
    variant_name: null,
    local_title: null,
    format: { code: format, name: format },
    media_count: 1,
  };
}

function entry(id, extra = {}) {
  return {
    id,
    status: "owned",
    added_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
    completeness: null,
    conditions: conditions(),
    copies_of_release: 1,
    game: { id: `g-${id}`, slug: `game-${id}`, title: `Game ${id}` },
    release: release(`r-${id}`),
    identity: "release",
    claim: null,
    acquired_on: null,
    price: null,
    storage_location: null,
    has_notes: false,
    ...extra,
  };
}

test("a copy of a release keeps its region, edition, completeness and condition", () => {
  const item = copyItem(entry("a", { completeness: "complete", conditions: conditions("very_good"), release: release("r1", { edition: "Platinum" }) }), {
    labels: LABELS,
    copyNumber: { number: 2, total: 3 },
  });
  assert.equal(item.href, "/collection/a");
  assert.equal(item.region, "PAL");
  assert.deepEqual(item.media, { kind: "snes-cart", region: "PAL" });
  assert.deepEqual(item.completeness, { value: "complete", label: "Complete in box", short: "CIB" });
  assert.deepEqual(item.condition, { label: "Very good", rank: 2 });
  assert.equal(item.details, "SNES · PAL · Platinum · Copy 2 of 3");
  assert.equal(item.note, null);
  assert.equal(item.favorite, false);
});

test("nothing missing is filled in", () => {
  const item = copyItem(entry("b", { release: release("r2", { region: "unknown", regionLabel: "UNKNOWN", format: "rom-cartridge" }) }), { labels: LABELS });
  assert.equal(item.region, null, "an unknown region is not recorded");
  assert.equal(item.media, null, "and so the shell isn't decided");
  assert.equal(item.completeness, null);
  assert.equal(item.condition, null);
  assert.equal(item.acquired, null);
  assert.equal(item.year, null);
});

test("an unidentified copy is placed by its claim and says it isn't linked to a release", () => {
  const claim = {
    platform: { slug: "playstation", name: "PlayStation", short_name: "PS1" },
    region: null,
    edition_kind: null,
    edition_name: "Platinum",
    catalog_pairing: true,
  };
  const copy = entry("c", { status: "unidentified", identity: "claim", release: null, claim, copies_of_release: 0 });
  assert.equal(copyPlatform(copy).slug, "playstation");
  const item = copyItem(copy, { labels: LABELS });
  assert.equal(item.media?.kind, "ps1-case");
  assert.equal(item.region, null);
  assert.equal(item.details, "PS1 · Region not sure · Platinum");
  assert.equal(item.note, "Exact release not identified");
});

test("a preserved copy uses the title its owner recorded, and never invents one", () => {
  const preserved = entry("d", { status: "invalid", game: null, release: null });
  assert.equal(copyItem(preserved, { labels: LABELS, preservedTitle: "Kept Game" }).title, "Kept Game");
  assert.equal(copyItem(preserved, { labels: LABELS }).title, "Title not available");
  assert.equal(copyItem(preserved, { labels: LABELS }).note, "No longer in the catalog");
});

test("copies of the same game share their placeholder label", () => {
  const one = copyItem(entry("e", { game: { id: "same", slug: "s", title: "Same" } }), { labels: LABELS });
  const two = copyItem(entry("f", { game: { id: "same", slug: "s", title: "Same" } }), { labels: LABELS });
  assert.equal(one.labelSeed, two.labelSeed);
  assert.notEqual(one.key, two.key);
});

test("filters offer only what the shelf has, with 'Not recorded' for gaps, and match it", () => {
  const shelf = [
    copyItem(entry("g", { completeness: "sealed" }), { labels: LABELS }),
    copyItem(entry("h", { completeness: "loose", release: release("r3", { region: "ntsc-uc", regionLabel: "NTSC-U/C", format: "snes-game-pak-na" }) }), { labels: LABELS }),
    copyItem(entry("i", { release: release("r4", { region: "unknown", regionLabel: "UNKNOWN" }) }), { labels: LABELS }),
  ];
  const options = filterOptions(shelf);
  assert.deepEqual(options.completeness.map((o) => o.label), ["Sealed", "Loose", "Not recorded"]);
  assert.deepEqual(options.regions.map((o) => o.label), ["NTSC-U/C", "PAL", "Not recorded"]);
  assert.deepEqual(browseShelf(shelf, "title", { ...DEFAULT_FILTERS, completeness: NOT_RECORDED }).map((i) => i.key), ["i"]);
  assert.deepEqual(browseShelf(shelf, "title", { ...DEFAULT_FILTERS, region: NOT_RECORDED }).map((i) => i.key), ["i"]);
});

test("sorting real copies puts unknown values last", () => {
  const shelf = [
    copyItem(entry("j", { acquired_on: null, added_at: "2026-11-03T00:00:00Z" }), { labels: LABELS }),
    copyItem(entry("k", { acquired_on: "2020-01-01", added_at: "2026-11-01T00:00:00Z", conditions: conditions("fair") }), { labels: LABELS }),
    copyItem(entry("l", { acquired_on: "2024-05-05", added_at: "2026-11-02T00:00:00Z", conditions: conditions("mint") }), { labels: LABELS }),
  ];
  assert.deepEqual(browseShelf(shelf, "acquired", DEFAULT_FILTERS).map((i) => i.key), ["l", "k", "j"]);
  assert.deepEqual(browseShelf(shelf, "added", DEFAULT_FILTERS).map((i) => i.key), ["j", "l", "k"]);
  assert.deepEqual(browseShelf(shelf, "condition", DEFAULT_FILTERS).map((i) => i.key), ["l", "k", "j"]);
});

// ---------------------------------------------------------------------------
// A game's catalog releases, for its page
// ---------------------------------------------------------------------------

function pickerRelease(id, platform, region, format, edition = null) {
  return {
    id,
    platform: { slug: platform, name: platform.toUpperCase(), shortName: platform.toUpperCase() },
    region: { code: region, label: region.toUpperCase() },
    markets: [],
    edition,
    variantName: null,
    localTitle: null,
    publisherName: null,
    format: format ? { code: format, name: format, category: "cartridge" } : null,
    mediaCount: null,
    mediaPlayability: null,
    packaging: null,
    packagingCode: "unknown",
    identifiers: { productCode: null, barcode: null },
    languages: null,
    ratingLabels: null,
    releaseDate: null,
    components: [],
    requirements: [],
  };
}

const platformCount = (slug, releaseCount) => ({ slug, name: slug.toUpperCase(), shortName: slug.toUpperCase(), releaseCount });

test("a game's releases are grouped by platform, each kept on its own", () => {
  const overview = gameOverview({
    platforms: [platformCount("playstation", 2), platformCount("snes", 3)],
    regions: [{ code: "pal", label: "PAL", releaseCount: 3 }, { code: "ntsc-uc", label: "NTSC-U/C", releaseCount: 2 }, { code: "unknown", label: "UNKNOWN", releaseCount: 0 }],
    releases: [
      pickerRelease("p1", "playstation", "pal", "cd-rom"),
      pickerRelease("p2", "playstation", "pal", "cd-rom", { name: "Platinum", kind: "reprint" }),
      pickerRelease("s1", "snes", "unknown", "rom-cartridge"),
      pickerRelease("s2", "snes", "ntsc-uc", "snes-game-pak-na"),
      pickerRelease("s3", "snes", "pal", "snes-cartridge-jp-pal"),
    ],
  });
  assert.deepEqual(overview.groups.map((g) => [g.platform.slug, g.releases.map((r) => r.id)]), [["playstation", ["p1", "p2"]], ["snes", ["s1", "s2", "s3"]]]);
  assert.equal(overview.releaseCount, 5);
  assert.deepEqual(overview.regions.map((r) => r.code), ["pal", "ntsc-uc"], "an unknown region isn't listed as a region");
  assert.equal(overview.hero.release.id, "p1");
  assert.equal(overview.hero.media.kind, "ps1-case");
});

test("the hero is the first release whose shell is decided, or none", () => {
  const undecided = gameOverview({ platforms: [platformCount("snes", 1)], regions: [], releases: [pickerRelease("s1", "snes", "unknown", "rom-cartridge")] });
  assert.equal(undecided.hero, null);
  const later = gameOverview({
    platforms: [platformCount("nintendo-ds", 1), platformCount("snes", 1)],
    regions: [],
    releases: [pickerRelease("d1", "nintendo-ds", "ntsc-j", "nintendo-ds-game-card"), pickerRelease("s1", "snes", "pal", "rom-cartridge")],
  });
  assert.equal(later.hero.release.id, "s1");
  // A HuCard release is decided: the PC Engine's HuCard shell.
  assert.deepEqual(releaseMedia(pickerRelease("h1", "pc-engine", "ntsc-j", "hucard")), { kind: "hucard", region: "NTSC-J" });
  assert.deepEqual(releaseMedia(pickerRelease("x", "playstation", "unknown", "cd-rom")), { kind: "ps1-case", region: "NTSC-U" });
});

test("a game with no published release has an empty overview, not an error", () => {
  const none = gameOverview({ platforms: [], regions: [], releases: [] });
  assert.deepEqual(none.groups, []);
  assert.deepEqual(none.platforms, []);
  assert.equal(none.releaseCount, 0);
  assert.equal(none.hero, null);
});

test("M14a: a game confirmed on a platform with no verified release keeps its platform, and nothing else", () => {
  const identity = gameOverview({ platforms: [platformCount("snes", 0)], regions: [], releases: [] });
  assert.deepEqual(identity.platforms.map((p) => [p.slug, p.releaseCount]), [["snes", 0]], "the platform is listed");
  assert.deepEqual(identity.groups, [], "but no release group");
  assert.deepEqual(identity.regions, [], "no region is implied");
  assert.equal(identity.hero, null, "and no shell or format is drawn");
  // With releases on one platform and only a confirmed identity on another, both platforms count.
  const mixed = gameOverview({ platforms: [platformCount("playstation", 1), platformCount("snes", 0)], regions: [], releases: [pickerRelease("p1", "playstation", "pal", "cd-rom")] });
  assert.deepEqual(mixed.platforms.map((p) => p.slug), ["playstation", "snes"]);
  assert.deepEqual(mixed.groups.map((g) => g.platform.slug), ["playstation"]);
});

test("the featured lineup's shell is the collector's dominant region, else the platform's default", () => {
  assert.equal(dominantShellRegion({}), null);
  assert.equal(dominantShellRegion({ pal: 3, "ntsc-uc": 1, "ntsc-j": 1 }), "PAL");
  assert.equal(dominantShellRegion({ pal: 1, "ntsc-uc": 2 }), "NTSC-U");
  assert.equal(dominantShellRegion({ "ntsc-j": 2, pal: 1 }), "NTSC-J");
  // A plurality is enough: the most copies, strictly.
  assert.equal(dominantShellRegion({ pal: 4, "ntsc-uc": 3, "ntsc-j": 3 }), "PAL");
  // A tie for the most is no dominant region, even with a third region behind.
  assert.equal(dominantShellRegion({ pal: 2, "ntsc-uc": 2, "ntsc-j": 1 }), null);
  assert.equal(dominantShellRegion({ pal: 1, "ntsc-j": 1 }), null);
  // Other codes (unknown, or regions without their own shell) never count.
  assert.equal(dominantShellRegion({ unknown: 9, pal: 1 }), "PAL");
  assert.equal(dominantShellRegion({ unknown: 9 }), null);
  assert.equal(dominantShellRegion({ "ntsc-k": 5, "ntsc-uc": 1 }), "NTSC-U");
  assert.equal(dominantShellRegion({ pal: 0, "ntsc-uc": 0 }), null);
  // Inherited keys are not counts.
  assert.equal(dominantShellRegion(Object.create({ pal: 5 })), null);

  const lineup = (platform, counts = {}) => featuredLineup(platform, counts, physicalMedia);
  const fallback = lineup("snes");
  assert.equal(fallback.shell, "NTSC-U");
  assert.deepEqual(fallback.media, { kind: "snes-cart", region: "NTSC-U" });
  assert.deepEqual(lineup("snes", { pal: 1, "ntsc-uc": 1 }), fallback);
  const pal = lineup("snes", { pal: 2, "ntsc-uc": 1 });
  assert.ok(pal.shell === "PAL" && pal.region === "pal" && pal.media.kind === "snes-cart" && pal.media.region === "PAL");
  // Chrono Trigger had no PAL release: never a PAL cartridge's artwork.
  assert.ok(!pal.slots.some((slot) => slot.game === "chrono-trigger"));
  const jp = lineup("snes", { "ntsc-j": 1 });
  assert.ok(jp.shell === "NTSC-J" && jp.media.region === "NTSC-J");
  // Every display has seven items; the SNES ones name their games, Super Metroid in the centre.
  for (const snes of [fallback, pal, jp]) {
    assert.equal(snes.slots.length, FEATURED_COUNT);
    assert.equal(snes.slots[3].game, "super-metroid");
    assert.equal(new Set(snes.slots.map((slot) => slot.game)).size, 7);
    assert.equal(snes.imageKind, "cartridge");
  }

  // Every platform: drawn exactly as the shelves draw a copy of it, in that region.
  const drawn = (platform, counts) => lineup(platform, counts).media;
  assert.deepEqual(drawn("nes", {}), { kind: "nes-cart", region: "NTSC-U" });
  assert.deepEqual(drawn("nes", { pal: 2 }), { kind: "nes-cart", region: "NTSC-U" });
  // A mostly Famicom collection: no accurate Famicom cartridge, so the neutral placeholder, never the NES Game Pak.
  assert.equal(drawn("nes", { "ntsc-j": 3, pal: 1 }), null);
  assert.deepEqual(drawn("mega-drive", { pal: 1 }), { kind: "md-cart", region: "NTSC-U" });
  assert.equal(drawn("mega-drive", { "ntsc-j": 1 }), null);
  assert.deepEqual(drawn("nintendo-64", { "ntsc-j": 4 }), { kind: "n64-cart", region: "NTSC-U" });
  assert.deepEqual(drawn("game-boy", {}), { kind: "gb-cart", region: "NTSC-U" });
  assert.deepEqual(drawn("game-boy-advance", {}), { kind: "gba-cart", region: "NTSC-U" });
  assert.deepEqual(drawn("playstation", { pal: 2 }), { kind: "ps1-case", region: "NTSC-U" });
  assert.equal(lineup("playstation").imageKind, "case");
  // The Saturn's only case is the Japanese and PAL one: its default, and a North American collection's placeholder.
  assert.ok(lineup("sega-saturn").shell === "NTSC-J" && drawn("sega-saturn", {}).kind === "saturn-case");
  assert.equal(drawn("sega-saturn", { "ntsc-uc": 2 }), null);
  // The PC Engine's display is its own medium, the HuCard, in every region (TurboChips are the same card).
  for (const counts of [{}, { "ntsc-uc": 3 }, { "ntsc-j": 1 }]) assert.deepEqual(drawn("pc-engine", counts), { kind: "hucard", region: "NTSC-J" });
  assert.equal(lineup("pc-engine").imageKind, "cartridge");
  // Its copies are HuCards only when recorded as one: no format, or CD, is never guessed a HuCard.
  assert.equal(physicalMedia("pc-engine", null, "ntsc-j"), null);
  assert.equal(physicalMedia("pc-engine", "cd-rom", "ntsc-j"), null);
  assert.equal(physicalMedia("pc-engine-cd", "cd-rom", "ntsc-j"), null);
  assert.equal(physicalMedia("supergrafx", "hucard", "ntsc-j"), null);
  assert.equal(shelfFrame("pc-engine"), "hucard");
  // Platforms without a shell: the neutral placeholder, and no game named in any slot.
  for (const platform of ["game-boy-color", "nintendo-ds", "playstation-2", "pc-engine-cd", "__proto__"]) {
    const other = lineup(platform, { pal: 1 });
    assert.equal(other.media, null);
    assert.equal(other.slots.length, FEATURED_COUNT);
    assert.ok(other.slots.every((slot) => slot.game === null));
  }
  // A placeholder SNES display (none today) would name no games either: nothing for artwork to match.
  assert.ok(featuredLineup("snes", {}, () => null).slots.every((slot) => slot.game === null));
});
