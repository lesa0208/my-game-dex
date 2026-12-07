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
  // V3.2b: the Famicom cartridge is its own kind, never the NES Game Pak, and the Game Pak never the Famicom.
  assert.deepEqual(physicalMedia("nes", "famicom-cartridge", "ntsc-j"), { kind: "famicom-cart", region: "NTSC-J" }, "a Famicom cartridge isn't an NES Game Pak");
  assert.deepEqual(physicalMedia("nes", "rom-cartridge", "ntsc-j"), { kind: "famicom-cart", region: "NTSC-J" });
  assert.deepEqual(physicalMedia("nes", null, "ntsc-j"), { kind: "famicom-cart", region: "NTSC-J" });
  assert.deepEqual(physicalMedia("nes", "nes-game-pak", "ntsc-j"), { kind: "nes-cart", region: "NTSC-U" }, "a recorded format wins over the region");
  assert.equal(physicalMedia("nes", null, null), null, "an NES copy of no known region: the shells differ, so the placeholder");
  assert.equal(physicalMedia("nes", "famicom-disk-card", "ntsc-j"), null, "a disk card is never drawn as a cartridge");
  assert.deepEqual(physicalMedia("nes", "nes-game-pak", "pal"), { kind: "nes-cart", region: "NTSC-U" });
  // V3.2: the Japanese Mega Drive cartridge and the North American Saturn long case are their own kinds, never the other regions' shells.
  assert.deepEqual(physicalMedia("mega-drive", "rom-cartridge", "ntsc-j"), { kind: "md-jp-cart", region: "NTSC-J" }, "Japanese Mega Drive shells differ");
  assert.deepEqual(physicalMedia("mega-drive", "rom-cartridge", "pal"), { kind: "md-cart", region: "NTSC-U" });
  assert.equal(physicalMedia("mega-drive", null, null), null, "a Mega Drive copy of no known region: the shells differ, so the placeholder");
  assert.deepEqual(physicalMedia("sega-saturn", "cd-rom", "ntsc-uc"), { kind: "saturn-long-case", region: "NTSC-U" }, "North American Saturn cases differ");
  assert.deepEqual(physicalMedia("sega-saturn", "cd-rom", "ntsc-j")?.kind, "saturn-case");
  assert.equal(physicalMedia("sega-saturn", "cd-rom", null), null);
  assert.equal(physicalMedia("sega-saturn", "cartridge", "ntsc-uc"), null, "only a CD is drawn in a Saturn case");
  // V3.6: the disk card is its own kind, never a cartridge.
  assert.deepEqual(physicalMedia("famicom-disk-system", "famicom-disk-card", "ntsc-j"), { kind: "fds-disk", region: "NTSC-J" });
  // V3.2b: Japanese GameCube games came in a smaller package of their own, drawn as its own kind.
  assert.deepEqual(physicalMedia("gamecube", "gamecube-game-disc", "ntsc-j"), { kind: "gc-jp-case", region: "NTSC-J" }, "Japanese GameCube cases differ");
  assert.deepEqual(physicalMedia("gamecube", null, "ntsc-j"), { kind: "gc-jp-case", region: "NTSC-J" });
  assert.equal(physicalMedia("gamecube", "dvd-rom", "ntsc-j"), null, "another disc is never drawn in the GameCube package");
  assert.equal(physicalMedia("gamecube", null, null), null, "a GameCube copy of no known region isn't given a case");
  // V3.5: a PS Vita card is never drawn bare: the platform's copies are always in their retail case.
  assert.deepEqual(physicalMedia("playstation-vita", "playstation-vita-card", "pal"), { kind: "vita-case", region: "NTSC-U" });
  assert.equal(physicalMedia("sg-1000", "rom-cartridge", "ntsc-j"), null, "no SG-1000 model yet");
});

test("V3.3: Blu-ray cases for the PlayStation 3, 4 and 5, Xbox One and Xbox Series", () => {
  const ntsc = (kind) => ({ kind, region: "NTSC-U" });
  // The platform's own disc, or no recorded format, in every region; the retail case whatever the copy's completeness.
  for (const region of ["ntsc-uc", "pal", "ntsc-j", null]) {
    assert.deepEqual(physicalMedia("playstation-3", "blu-ray-disc", region), ntsc("ps3-case"));
    assert.deepEqual(physicalMedia("playstation-4", null, region), ntsc("ps4-case"));
    assert.deepEqual(physicalMedia("playstation-5", "ultra-hd-blu-ray", region), ntsc("ps5-case"));
    assert.deepEqual(physicalMedia("xbox-one", "blu-ray-disc", region), ntsc("xone-case"));
    assert.deepEqual(physicalMedia("xbox-series", null, region), ntsc("xseries-case"));
  }
  // Another disc is never drawn in the case.
  assert.equal(physicalMedia("playstation-5", "blu-ray-disc", "pal"), null, "the PS5's format is the Ultra HD Blu-ray");
  assert.equal(physicalMedia("playstation-3", "dvd-rom", "pal"), null);
  assert.equal(physicalMedia("xbox-series", "blu-ray-disc", "pal"), null);
  assert.equal(physicalMedia("playstation-4", "blu-ray-disc", "pal", "blue").variant, undefined, "no packaging variant is inferred");
  assert.deepEqual(
    ["playstation-3", "playstation-4", "playstation-5", "xbox-one", "xbox-series"].map(shelfFrame),
    ["ps3-case", "ps4-case", "ps5-case", "xone-case", "xseries-case"],
  );
});

test("V3.4: CD jewel cases: the Dreamcast's regional inserts and the generic case", () => {
  const generic = { kind: "jewel-case", region: "NTSC-U" };
  // The Dreamcast: its own disc (the GD-ROM), or no recorded format, in each region's printed insert.
  assert.deepEqual(physicalMedia("dreamcast", "gd-rom", "ntsc-j"), { kind: "dc-case", region: "NTSC-J" });
  assert.deepEqual(physicalMedia("dreamcast", null, "pal"), { kind: "dc-case", region: "PAL" });
  assert.deepEqual(physicalMedia("dreamcast", "gd-rom", "ntsc-uc"), { kind: "dc-case", region: "NTSC-U" });
  // No known region, or one with no template of its own: the same case, blank, never another region's print.
  assert.deepEqual(physicalMedia("dreamcast", "gd-rom", null), generic);
  assert.deepEqual(physicalMedia("dreamcast", null, "ntsc-k"), generic);
  assert.deepEqual(physicalMedia("dreamcast", null, "asia"), generic);
  assert.equal(physicalMedia("dreamcast", "cd-rom", "pal"), null, "only the platform's own disc is drawn in its case");
  // The platforms with a standard jewel case and no template of their own: their own disc, or none recorded, in every region.
  for (const [platform, format] of [
    ["pc-engine-cd", "cd-rom"],
    ["pc-fx", "cd-rom"],
    ["neo-geo-cd", "cd-rom"],
    ["3do", "cd-rom"],
    ["cd-i", "cd-i-disc"],
    ["atari-jaguar-cd", "jaguar-cd"],
  ]) {
    for (const region of ["ntsc-uc", "pal", "ntsc-j", null]) {
      assert.deepEqual(physicalMedia(platform, format, region), generic, `${platform} ${region}`);
      assert.deepEqual(physicalMedia(platform, null, region), generic);
    }
    assert.equal(physicalMedia(platform, "dvd-rom", "pal"), null, `${platform}: another disc is never drawn in its case`);
    assert.equal(shelfFrame(platform), "jewel-case");
  }
  assert.equal(physicalMedia("cd-i", "cd-rom", "pal"), null, "the CD-i's format is its own disc");
  assert.equal(physicalMedia("atari-jaguar-cd", "cd-rom", "pal"), null);
  // The Mega-CD: the Japanese jewel case; North American, PAL and region-unknown copies (a larger case with no model
  // yet) in the generic jewel case as a representative visual model (the approved fallback). Never another disc.
  for (const region of ["ntsc-j", "ntsc-uc", "pal", null]) {
    assert.deepEqual(physicalMedia("mega-cd", "cd-rom", region), generic, `mega-cd ${region}`);
    assert.deepEqual(physicalMedia("mega-cd", null, region), generic);
  }
  assert.equal(physicalMedia("mega-cd", "rom-cartridge", "ntsc-j"), null);
  // No packaging variant applies to a jewel case; the PlayStation's own model is unchanged (multi-disc copies too).
  assert.deepEqual(physicalMedia("dreamcast", "gd-rom", "pal", "blue"), { kind: "dc-case", region: "PAL" });
  assert.deepEqual(physicalMedia("3do", null, "pal", "blue"), generic);
  assert.deepEqual(physicalMedia("playstation", "cd-rom", "pal"), { kind: "ps1-case", region: "NTSC-U" });
  assert.deepEqual(["dreamcast", "mega-cd", "playstation", "sega-saturn"].map(shelfFrame), ["dc-case", "jewel-case", "ps1-case", "saturn-case"]);
});

test("V3.1: DVD-style keep cases for the PlayStation 2, Xbox, Xbox 360, GameCube, Wii and Wii U", () => {
  const ntsc = (kind) => ({ kind, region: "NTSC-U" });
  // The platform's own disc, or no recorded format, in every region.
  for (const region of ["ntsc-uc", "pal", "ntsc-j", null]) {
    assert.deepEqual(physicalMedia("playstation-2", "dvd-rom", region), ntsc("ps2-case"));
    assert.deepEqual(physicalMedia("playstation-2", "cd-rom", region), ntsc("ps2-case"), "early CD-ROM releases came in the same case");
    assert.deepEqual(physicalMedia("playstation-2", null, region), ntsc("ps2-case"));
    assert.deepEqual(physicalMedia("xbox", "dvd-rom", region), ntsc("xbox-case"));
    assert.deepEqual(physicalMedia("xbox-360", null, region), ntsc("x360-case"));
    assert.deepEqual(physicalMedia("wii", "wii-optical-disc", region), ntsc("wii-case"));
    assert.deepEqual(physicalMedia("wii-u", "wii-u-optical-disc", region), ntsc("wiiu-case"));
  }
  // The GameCube case is the North American and PAL one only.
  assert.deepEqual(physicalMedia("gamecube", "gamecube-game-disc", "ntsc-uc"), ntsc("gc-case"));
  assert.deepEqual(physicalMedia("gamecube", null, "pal"), ntsc("gc-case"));
  // Another platform's or another kind of disc is never drawn in the case.
  assert.equal(physicalMedia("wii", "gamecube-game-disc", "pal"), null);
  assert.equal(physicalMedia("wii-u", "wii-optical-disc", "pal"), null);
  assert.equal(physicalMedia("xbox", "cd-rom", "pal"), null);
  assert.equal(physicalMedia("playstation-2", "blu-ray-disc", "pal"), null);
  // A case colour is never inferred from the region: PAL is the standard black case. Blue only from verified packaging.
  assert.equal(physicalMedia("playstation-2", "dvd-rom", "pal").variant, undefined);
  assert.deepEqual(physicalMedia("playstation-2", "dvd-rom", "pal", "blue"), { kind: "ps2-case", region: "NTSC-U", variant: "blue" });
  assert.deepEqual(physicalMedia("xbox", "dvd-rom", "pal", "blue"), ntsc("xbox-case"), "a variant a platform's case doesn't have is ignored");
  assert.equal(physicalMedia("gamecube", "gamecube-game-disc", null, "blue"), null, "a variant never makes up for a missing case");
  assert.equal(physicalMedia("gamecube", "gamecube-game-disc", "ntsc-j", "blue").variant, undefined, "nor applies to a case that has none");
  // Each platform's shelf is framed for its case.
  assert.deepEqual(
    ["playstation-2", "xbox", "xbox-360", "gamecube", "wii", "wii-u"].map(shelfFrame),
    ["ps2-case", "xbox-case", "x360-case", "gc-case", "wii-case", "wiiu-case"],
  );
});

test("one-shell platforms draw their shell in every region", () => {
  assert.equal(physicalMedia("nintendo-64", "rom-cartridge", null)?.kind, "n64-cart");
  assert.equal(physicalMedia("game-boy", "game-boy-game-pak", "ntsc-j")?.kind, "gb-cart");
  assert.equal(physicalMedia("playstation", "cd-rom", "ntsc-j")?.kind, "ps1-case");
  assert.equal(physicalMedia("playstation", null, null)?.kind, "ps1-case");
  // V3.5: the Game Boy Color's black cartridge in every region (the clear one only from verified packaging).
  assert.deepEqual(physicalMedia("game-boy-color", "game-boy-game-pak", "pal"), { kind: "gbc-cart", region: "NTSC-U" });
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
  assert.equal(shelfFrame("nintendo-ds"), "ds-case");
  assert.equal(shelfFrame("virtual-boy"), "vb-cart");
  assert.equal(shelfFrame("sg-1000"), null);
});

test("V3.5: the six modern handhelds are always drawn in their retail case, never as the card, cartridge or UMD", () => {
  const cases = {
    "nintendo-ds": ["ds-case", "nintendo-ds-game-card"],
    "nintendo-3ds": ["3ds-case", "nintendo-3ds-game-card"],
    "playstation-portable": ["psp-case", "umd"],
    "playstation-vita": ["vita-case", "playstation-vita-card"],
    "nintendo-switch": ["switch-case", "nintendo-switch-game-card"],
    "nintendo-switch-2": ["switch2-case", "nintendo-switch-2-game-card"],
  };
  for (const [platform, [kind, medium]] of Object.entries(cases)) {
    const drawn = { kind, region: "NTSC-U" };
    // Whatever the medium inside (its own card or UMD, another format, none recorded), the region (known or not) and a
    // packaging variant (none applies): the same case. Completeness and condition never reach physicalMedia.
    for (const format of [medium, null, "rom-cartridge", "umd", "cd-rom"]) {
      for (const region of ["ntsc-uc", "pal", "ntsc-j", "ntsc-k", null]) {
        assert.deepEqual(physicalMedia(platform, format, region), drawn, `${platform} ${format} ${region}`);
      }
    }
    assert.deepEqual(physicalMedia(platform, medium, "pal", "clear"), drawn, `${platform}: no variant`);
    assert.deepEqual(physicalMedia(platform, medium, "pal", "blue"), drawn);
    assert.equal(shelfFrame(platform), kind);
    assert.ok(kind.endsWith("-case"), `${kind}: a case, so featured displays and approved photos treat it as one`);
  }
});

test("V3.5: the retro handhelds' cartridges; the Game Boy Color's black, the clear one only from verified packaging", () => {
  const carts = { "game-gear": "gg-cart", "atari-lynx": "lynx-cart", "neo-geo-pocket": "ngp-cart", "neo-geo-pocket-color": "ngpc-cart", wonderswan: "ws-cart", "wonderswan-color": "wsc-cart" };
  for (const [platform, kind] of Object.entries(carts)) {
    for (const region of ["ntsc-uc", "pal", "ntsc-j", null]) {
      assert.deepEqual(physicalMedia(platform, "rom-cartridge", region), { kind, region: "NTSC-U" }, `${platform} ${region}`);
      assert.deepEqual(physicalMedia(platform, null, region), { kind, region: "NTSC-U" });
    }
    assert.equal(physicalMedia(platform, "cd-rom", "pal"), null, `${platform}: another format is never drawn as its cartridge`);
    assert.equal(physicalMedia(platform, "rom-cartridge", "pal", "clear").variant, undefined, `${platform}: no variant`);
    assert.equal(shelfFrame(platform), kind);
  }
  // The Game Boy Color: the Game Boy Game Pak, black in every region and for every title; clear only when verified.
  for (const region of ["ntsc-uc", "pal", "ntsc-j", null]) {
    assert.deepEqual(physicalMedia("game-boy-color", "game-boy-game-pak", region), { kind: "gbc-cart", region: "NTSC-U" });
    assert.deepEqual(physicalMedia("game-boy-color", null, region), { kind: "gbc-cart", region: "NTSC-U" });
  }
  assert.deepEqual(physicalMedia("game-boy-color", "game-boy-game-pak", "pal", "clear"), { kind: "gbc-cart", region: "NTSC-U", variant: "clear" });
  assert.equal(physicalMedia("game-boy-color", "game-boy-game-pak", "pal", "blue").variant, undefined);
  assert.equal(physicalMedia("game-boy-color", "gba-game-pak", "pal"), null);
  assert.equal(shelfFrame("game-boy-color"), "gbc-cart");
  // The Game Boy and the Game Boy Advance keep their own cartridges.
  assert.deepEqual(physicalMedia("game-boy", "game-boy-game-pak", "pal"), { kind: "gb-cart", region: "NTSC-U" });
  assert.deepEqual(physicalMedia("game-boy", "game-boy-game-pak", "pal", "clear"), { kind: "gb-cart", region: "NTSC-U" });
  assert.deepEqual(physicalMedia("game-boy-advance", "gba-game-pak", "ntsc-j"), { kind: "gba-cart", region: "NTSC-U" });
});

test("V3.6: the retro cartridges and the Famicom Disk System's disk card", () => {
  // One shell in every region: the generic cartridge, or none recorded.
  const carts = { "sega-32x": "32x-cart", "virtual-boy": "vb-cart", "atari-2600": "2600-cart", "atari-5200": "5200-cart", "atari-7800": "7800-cart", "atari-jaguar": "jaguar-cart", "neo-geo-aes": "aes-cart" };
  for (const [platform, kind] of Object.entries(carts)) {
    for (const region of ["ntsc-uc", "pal", "ntsc-j", "ntsc-k", null]) {
      assert.deepEqual(physicalMedia(platform, "rom-cartridge", region), { kind, region: "NTSC-U" }, `${platform} ${region}`);
      assert.deepEqual(physicalMedia(platform, null, region), { kind, region: "NTSC-U" });
    }
    assert.equal(physicalMedia(platform, "cd-rom", "pal"), null, `${platform}: another format is never drawn as its cartridge`);
    assert.equal(physicalMedia(platform, "rom-cartridge", "pal", "clear").variant, undefined, `${platform}: no variant`);
    assert.equal(shelfFrame(platform), kind);
    assert.ok(!kind.endsWith("-case"), `${kind}: a loose object`);
  }
  assert.equal(physicalMedia("atari-jaguar", "jaguar-cd", "ntsc-uc"), null, "a Jaguar CD disc is never drawn as a Jaguar cartridge");
  assert.equal(physicalMedia("atari-jaguar-cd", "jaguar-cd", "ntsc-uc")?.kind, "jewel-case", "the Jaguar CD keeps its jewel case");
  // The Neo Geo AES and MVS cartridges are two different shells, each only for its own platform's format.
  for (const region of ["ntsc-uc", "pal", "ntsc-j", null]) {
    assert.deepEqual(physicalMedia("neo-geo-mvs", "neo-geo-mvs-cartridge", region), { kind: "mvs-cart", region: "NTSC-U" });
    assert.deepEqual(physicalMedia("neo-geo-mvs", null, region), { kind: "mvs-cart", region: "NTSC-U" });
  }
  assert.equal(physicalMedia("neo-geo-mvs", "rom-cartridge", "ntsc-j"), null, "only the MVS's own cartridge format");
  assert.equal(physicalMedia("neo-geo-aes", "neo-geo-mvs-cartridge", "ntsc-j"), null, "an MVS cartridge is never drawn as the AES's");
  assert.notEqual(shelfFrame("neo-geo-aes"), shelfFrame("neo-geo-mvs"));
  assert.equal(physicalMedia("neo-geo-cd", "cd-rom", "ntsc-j")?.kind, "jewel-case", "the Neo Geo CD keeps its jewel case");
  // The Famicom Disk System: the disk card in every region recorded, never a Famicom cartridge.
  for (const region of ["ntsc-j", "ntsc-uc", null]) {
    assert.deepEqual(physicalMedia("famicom-disk-system", "famicom-disk-card", region), { kind: "fds-disk", region: "NTSC-J" });
    assert.deepEqual(physicalMedia("famicom-disk-system", null, region), { kind: "fds-disk", region: "NTSC-J" });
  }
  assert.equal(physicalMedia("famicom-disk-system", "famicom-cartridge", "ntsc-j"), null, "a cartridge is never drawn as the disk card");
  assert.equal(physicalMedia("famicom-disk-system", "rom-cartridge", "ntsc-j"), null);
  assert.equal(physicalMedia("nes", "famicom-disk-card", "ntsc-j"), null, "nor the disk card as a cartridge");
  assert.equal(shelfFrame("famicom-disk-system"), "fds-disk");
  // The Master System: the export cartridge for North American and PAL copies, and (approved) as the representative
  // model for a copy of no known region; the Japanese Mark III cartridge and the Sega Card have no model.
  for (const format of ["rom-cartridge", null]) {
    for (const region of ["ntsc-uc", "pal", null]) assert.deepEqual(physicalMedia("master-system", format, region), { kind: "sms-cart", region: "NTSC-U" }, `master-system ${format} ${region}`);
    for (const region of ["ntsc-j", "ntsc-k"]) assert.equal(physicalMedia("master-system", format, region), null, `master-system ${format} ${region}`);
  }
  for (const region of ["ntsc-uc", "pal", "ntsc-j", null]) assert.equal(physicalMedia("master-system", "sega-card", region), null, "a Sega Card is never drawn as a cartridge");
  assert.equal(shelfFrame("master-system"), "sms-cart");
  // Still without a model: the neutral placeholder.
  for (const platform of ["sg-1000", "nintendo-64dd", "intellivision", "colecovision", "odyssey-2", "vectrex", "channel-f"]) {
    assert.equal(physicalMedia(platform, null, "ntsc-uc"), null, platform);
    assert.equal(shelfFrame(platform), null, platform);
  }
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
    platforms: [platformCount("sg-1000", 1), platformCount("snes", 1)],
    regions: [],
    releases: [pickerRelease("v1", "sg-1000", "ntsc-j", "rom-cartridge"), pickerRelease("s1", "snes", "pal", "rom-cartridge")],
  });
  assert.equal(later.hero.release.id, "s1");
  // V3.5: a DS release is decided (its retail case), whatever its region.
  assert.deepEqual(releaseMedia(pickerRelease("d1", "nintendo-ds", "unknown", "nintendo-ds-game-card")), { kind: "ds-case", region: "NTSC-U" });
  // V3.6: a Virtual Boy release is decided (its one cartridge), a Master System one only in an export region.
  assert.deepEqual(releaseMedia(pickerRelease("v2", "virtual-boy", "ntsc-j", "rom-cartridge")), { kind: "vb-cart", region: "NTSC-U" });
  assert.equal(releaseMedia(pickerRelease("m1", "master-system", "ntsc-j", "rom-cartridge")), null);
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
  // V3.2b: a mostly Famicom collection's display is the Famicom cartridge, never the NES Game Pak.
  assert.deepEqual(drawn("nes", { "ntsc-j": 3, pal: 1 }), { kind: "famicom-cart", region: "NTSC-J" });
  assert.deepEqual(drawn("mega-drive", { pal: 1 }), { kind: "md-cart", region: "NTSC-U" });
  // V3.2: a mostly Japanese Mega Drive collection's display is the Japanese cartridge.
  assert.deepEqual(drawn("mega-drive", { "ntsc-j": 1 }), { kind: "md-jp-cart", region: "NTSC-J" });
  assert.deepEqual(drawn("nintendo-64", { "ntsc-j": 4 }), { kind: "n64-cart", region: "NTSC-U" });
  assert.deepEqual(drawn("game-boy", {}), { kind: "gb-cart", region: "NTSC-U" });
  assert.deepEqual(drawn("game-boy-advance", {}), { kind: "gba-cart", region: "NTSC-U" });
  assert.deepEqual(drawn("playstation", { pal: 2 }), { kind: "ps1-case", region: "NTSC-U" });
  assert.equal(lineup("playstation").imageKind, "case");
  // The Saturn's default is still the Japanese and PAL case; V3.2: a North American collection's display is the long case.
  assert.ok(lineup("sega-saturn").shell === "NTSC-J" && drawn("sega-saturn", {}).kind === "saturn-case");
  assert.deepEqual(drawn("sega-saturn", { "ntsc-uc": 2 }), { kind: "saturn-long-case", region: "NTSC-U" });
  assert.equal(lineup("sega-saturn", { "ntsc-uc": 2 }).imageKind, "case");
  // The PC Engine's display is its own medium, the HuCard, in every region (TurboChips are the same card).
  for (const counts of [{}, { "ntsc-uc": 3 }, { "ntsc-j": 1 }]) assert.deepEqual(drawn("pc-engine", counts), { kind: "hucard", region: "NTSC-J" });
  assert.equal(lineup("pc-engine").imageKind, "cartridge");
  // V3.2b (approved rule): the HuCard is the only physical format of the PC Engine and the SuperGrafx, so a copy
  // without a recorded format is drawn as one too, in every region; a recorded incompatible format never is, and the
  // PC Engine CD-ROM² stays its own platform.
  for (const platform of ["pc-engine", "supergrafx"]) {
    for (const region of ["ntsc-j", "ntsc-uc", null]) {
      assert.deepEqual(physicalMedia(platform, "hucard", region), { kind: "hucard", region: "NTSC-J" });
      assert.deepEqual(physicalMedia(platform, null, region), { kind: "hucard", region: "NTSC-J" }, `${platform}: no recorded format is a HuCard`);
    }
    assert.equal(physicalMedia(platform, "cd-rom", "ntsc-j"), null, `${platform}: a recorded CD is never drawn as a HuCard`);
    assert.equal(physicalMedia(platform, "rom-cartridge", "ntsc-j"), null, `${platform}: nor another cartridge`);
  }
  // V3.4: the CD-ROM² platform's copies are drawn in the generic jewel case, never as a HuCard.
  assert.equal(physicalMedia("pc-engine-cd", "cd-rom", "ntsc-j")?.kind, "jewel-case");
  assert.equal(physicalMedia("pc-engine-cd", null, "ntsc-j")?.kind, "jewel-case", "the CD-ROM² platform is never given the HuCard");
  for (const counts of [{}, { "ntsc-j": 2 }]) assert.deepEqual(drawn("supergrafx", counts), { kind: "hucard", region: "NTSC-J" });
  assert.equal(shelfFrame("supergrafx"), "hucard");
  assert.equal(shelfFrame("pc-engine"), "hucard");
  // Platforms without a shell: the neutral placeholder, and no game named in any slot.
  // V3.1: the keep-case platforms' displays are their cases (a GameCube's only in the North American and PAL form).
  assert.deepEqual(drawn("playstation-2", { pal: 3 }), { kind: "ps2-case", region: "NTSC-U" });
  assert.equal(lineup("wii").imageKind, "case");
  assert.deepEqual(drawn("gamecube", {}), { kind: "gc-case", region: "NTSC-U" });
  // V3.2b: a mostly Japanese GameCube collection's display is the Japanese package.
  assert.deepEqual(drawn("gamecube", { "ntsc-j": 2 }), { kind: "gc-jp-case", region: "NTSC-J" });
  assert.equal(lineup("gamecube", { "ntsc-j": 2 }).imageKind, "case");
  // V3.3: the Blu-ray platforms' displays are their cases.
  assert.deepEqual(drawn("playstation-3", { pal: 1 }), { kind: "ps3-case", region: "NTSC-U" });
  assert.equal(lineup("xbox-series").imageKind, "case");
  // V3.4: the CD platforms' displays are their jewel cases, in every region (the Mega-CD's outside Japan the generic
  // case as its representative fallback).
  assert.deepEqual(drawn("dreamcast", {}), { kind: "dc-case", region: "NTSC-U" });
  assert.deepEqual(drawn("dreamcast", { pal: 2, "ntsc-j": 1 }), { kind: "dc-case", region: "PAL" });
  assert.deepEqual(drawn("dreamcast", { "ntsc-j": 1 }), { kind: "dc-case", region: "NTSC-J" });
  assert.equal(lineup("dreamcast").imageKind, "case");
  for (const counts of [{}, { pal: 2 }, { "ntsc-uc": 1 }, { "ntsc-j": 1 }]) assert.deepEqual(drawn("mega-cd", counts), { kind: "jewel-case", region: "NTSC-U" });
  for (const platform of ["pc-engine-cd", "pc-fx", "neo-geo-cd", "3do", "cd-i", "atari-jaguar-cd"]) assert.deepEqual(drawn(platform, { pal: 1 }), { kind: "jewel-case", region: "NTSC-U" });
  // V3.5: the handhelds' displays are their retail cases, and the retro handhelds' their cartridges, in every region.
  for (const counts of [{}, { pal: 2 }, { "ntsc-j": 1 }]) {
    assert.deepEqual(drawn("nintendo-ds", counts), { kind: "ds-case", region: "NTSC-U" });
    assert.deepEqual(drawn("playstation-portable", counts), { kind: "psp-case", region: "NTSC-U" });
    assert.deepEqual(drawn("nintendo-switch-2", counts), { kind: "switch2-case", region: "NTSC-U" });
    assert.deepEqual(drawn("game-boy-color", counts), { kind: "gbc-cart", region: "NTSC-U" });
    assert.deepEqual(drawn("wonderswan-color", counts), { kind: "wsc-cart", region: "NTSC-U" });
  }
  assert.equal(lineup("playstation-vita").imageKind, "case");
  assert.equal(lineup("game-gear").imageKind, "cartridge");
  // V3.6: the retro platforms' displays are their cartridges or the disk card; a mostly Japanese Master System collection
  // keeps the placeholder (the Mark III cartridge has no model).
  for (const counts of [{}, { pal: 2 }, { "ntsc-j": 1 }]) {
    assert.deepEqual(drawn("neo-geo-aes", counts), { kind: "aes-cart", region: "NTSC-U" });
    assert.deepEqual(drawn("neo-geo-mvs", counts), { kind: "mvs-cart", region: "NTSC-U" });
    assert.deepEqual(drawn("atari-jaguar", counts), { kind: "jaguar-cart", region: "NTSC-U" });
    assert.deepEqual(drawn("famicom-disk-system", counts), { kind: "fds-disk", region: "NTSC-J" });
  }
  assert.deepEqual(drawn("master-system", {}), { kind: "sms-cart", region: "NTSC-U" });
  assert.deepEqual(drawn("master-system", { pal: 3, "ntsc-j": 1 }), { kind: "sms-cart", region: "NTSC-U" });
  assert.equal(drawn("master-system", { "ntsc-j": 2 }), null);
  assert.ok(lineup("master-system", { "ntsc-j": 2 }).slots.every((slot) => slot.game === null));
  assert.equal(lineup("famicom-disk-system").imageKind, "cartridge", "the disk card is a loose object, not a case");
  for (const platform of ["sg-1000", "nintendo-64dd", "__proto__"]) {
    const other = lineup(platform, { pal: 1 });
    assert.equal(other.media, null);
    assert.equal(other.slots.length, FEATURED_COUNT);
    assert.ok(other.slots.every((slot) => slot.game === null));
  }
  // A placeholder SNES display (none today) would name no games either: nothing for artwork to match.
  assert.ok(featuredLineup("snes", {}, () => null).slots.every((slot) => slot.game === null));
});

// ---------------------------------------------------------------------------
// V3.1: the prepared keep case images and their manifest entries
// ---------------------------------------------------------------------------

test("V3.1: every keep case image matches its manifest entry, keeps its own proportions and has a cover inside it", async () => {
  const { readFileSync } = await import("node:fs");
  const { default: sharp } = await import("sharp");
  const root = new URL("../../assets/collection/", import.meta.url);
  const { media } = JSON.parse(readFileSync(new URL("manifest.json", root), "utf8"));
  const cases = ["ps2-black", "ps2-blue", "xbox", "xbox-360", "gamecube", "wii", "wii-u"];
  const aspects = new Set();
  for (const name of cases) {
    const file = readFileSync(new URL(`media/${name}.webp`, root));
    const meta = await sharp(file).metadata();
    const entry = media[name];
    assert.ok(entry, `${name}: in the manifest`);
    assert.deepEqual([meta.width, meta.height], [entry.width, entry.height], `${name}: the manifest's size is the image's`);
    assert.equal(meta.height, 600, `${name}: fitted to 600 px, as every shell`);
    assert.ok(meta.hasAlpha, `${name}: a real alpha channel`);
    const aspect = meta.width / meta.height;
    assert.ok(aspect > 0.69 && aspect < 0.75, `${name}: a keep case's proportions (${aspect.toFixed(3)})`);
    aspects.add(meta.width);
    const { left, top, width, height } = entry.label;
    assert.ok(left > 0 && top > 0 && left + width < 100 && top + height < 100, `${name}: the cover lies inside the case, with its plastic border around it`);
    assert.ok(width > 80 && height > 80, `${name}: the cover is the whole front insert`);
    // The transparent margin is the shared 3%: the corners are clear and the centre is solid.
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alpha = (x, y) => data[(y * info.width + x) * 4 + 3];
    assert.equal(alpha(0, 0) + alpha(info.width - 1, info.height - 1) + alpha(info.width >> 1, info.height - 2), 0, `${name}: transparent margins`);
    assert.equal(alpha(info.width >> 1, info.height >> 1), 255, `${name}: an opaque case`);
  }
  assert.ok(aspects.size > 1, "the cases were never stretched to one size");
});

test("V3.2 to V3.6: the regional variants', Blu-ray, jewel and handheld cases', handheld and retro cartridges' and the disk card's images match their manifest entries, with their artwork areas inside the shell", async () => {
  const { readFileSync } = await import("node:fs");
  const { default: sharp } = await import("sharp");
  const root = new URL("../../assets/collection/", import.meta.url);
  const { media } = JSON.parse(readFileSync(new URL("manifest.json", root), "utf8"));
  // [name, width over height range]: the cartridges are landscape, the cases portrait. V3.2b: the Famicom cartridge
  // near its real 108 × 69 mm, the Japanese GameCube package near its measured 106 × 148 mm.
  for (const [name, [min, max]] of [
    ["mega-drive-jp", [1.4, 1.55]],
    ["saturn-na", [0.64, 0.72]],
    ["famicom", [1.48, 1.6]],
    ["gamecube-jp", [0.66, 0.73]],
    // V3.3: Blu-ray cases near the real 135 × 171.5 mm (0.787).
    ["ps3", [0.76, 0.81]],
    ["ps4", [0.76, 0.81]],
    ["ps5", [0.76, 0.81]],
    ["xbox-one", [0.76, 0.81]],
    ["xbox-series", [0.76, 0.81]],
    // V3.4: jewel cases near the real 142 × 125 mm (1.136).
    ["jewel-case", [1.1, 1.18]],
    ["dreamcast-jp", [1.1, 1.18]],
    ["dreamcast-pal", [1.1, 1.18]],
    ["dreamcast-na", [1.1, 1.18]],
    // V3.5: handheld cases near their real sizes (DS and 3DS 122 × 135 mm, 0.904; PSP 99 × 168, 0.589; PS Vita
    // 105 × 135, 0.778; Switch and Switch 2 104 × 170, 0.612), and the retro handheld cartridges.
    ["nintendo-ds", [0.88, 0.93]],
    ["nintendo-3ds", [0.88, 0.93]],
    ["psp", [0.56, 0.62]],
    ["ps-vita", [0.75, 0.8]],
    ["switch", [0.59, 0.65]],
    ["switch-2", [0.59, 0.65]],
    ["gbc-black", [0.85, 0.92]],
    ["gbc-clear", [0.85, 0.92]],
    ["game-gear", [1.15, 1.25]],
    ["lynx", [1.03, 1.12]],
    ["neo-geo-pocket", [1.04, 1.15]],
    ["neo-geo-pocket-color", [1.04, 1.15]],
    ["wonderswan", [1.4, 1.48]],
    ["wonderswan-color", [1.4, 1.48]],
    // V3.6: the retro cartridges near their measured sizes (Master System 108 × 69 mm, 1.565; 32X 111 × 72, 1.542; Neo
    // Geo AES 190.5 × 146.05, 1.304; Virtual Boy 75.8 × 68.36, 1.109; Atari 2600 82 × 98, 0.837; 5200 112 × 104,
    // 1.077; 7800 81 × 87, 0.931; Jaguar 108 × 88.4, 1.222), less the shared transparent margin; the Neo Geo MVS
    // cartridge and the disk card at their references' proportions.
    ["master-system", [1.48, 1.56]],
    ["sega-32x", [1.46, 1.54]],
    ["neo-geo-aes", [1.25, 1.33]],
    ["neo-geo-mvs", [1.43, 1.51]],
    ["virtual-boy", [1.07, 1.14]],
    ["famicom-disk", [0.95, 1.03]],
    ["atari-2600", [0.81, 0.87]],
    ["atari-5200", [1.04, 1.11]],
    ["atari-7800", [0.9, 0.97]],
    ["atari-jaguar", [1.17, 1.25]],
  ]) {
    const file = readFileSync(new URL(`media/${name}.webp`, root));
    const meta = await sharp(file).metadata();
    const entry = media[name];
    assert.deepEqual([meta.width, meta.height], [entry.width, entry.height], `${name}: the manifest's size is the image's`);
    assert.equal(Math.max(meta.width, meta.height), 600, `${name}: fitted to 600 px`);
    const aspect = meta.width / meta.height;
    assert.ok(aspect > min && aspect < max, `${name}: its own proportions (${aspect.toFixed(3)})`);
    const { left, top, width, height } = entry.label;
    assert.ok(left > 0 && top > 0 && left + width < 100 && top + height < 100, `${name}: the artwork area lies inside the shell`);
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alpha = (x, y) => data[(y * info.width + x) * 4 + 3];
    assert.equal(alpha(0, 0) + alpha(info.width - 1, info.height - 1), 0, `${name}: transparent margins`);
    assert.equal(alpha(info.width >> 1, info.height >> 1), 255, `${name}: an opaque body`);
  }
  // The Super Famicom reference wasn't needed (the PAL shell is the same moulding): it left no image behind.
  assert.equal(media["super-famicom"], undefined, "super-famicom: not in the manifest");
  // The Famicom artwork area has a real label's proportions (about 89.9 × 43.7 mm), so a real label scan fits it.
  const fc = media.famicom;
  const fcAspect = (fc.label.width * fc.width) / (fc.label.height * fc.height);
  assert.ok(Math.abs(fcAspect / (89.9 / 43.7) - 1) < 0.02, `famicom: a real label's proportions (${fcAspect.toFixed(3)})`);
  // V3.6: the openings through the object stay fully transparent, with no background left in them: the Jaguar handle's,
  // and the disk card's hub hole and two corner holes (at their places in the prepared images, as shares of the image).
  for (const [name, holes] of [
    ["atari-jaguar", [[0.5, 0.207]]],
    ["famicom-disk", [[0.497, 0.443], [0.081, 0.147], [0.933, 0.147]]],
  ]) {
    const { data, info } = await sharp(readFileSync(new URL(`media/${name}.webp`, root))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [fx, fy] of holes) {
      const [x, y] = [Math.round(fx * info.width), Math.round(fy * info.height)];
      assert.equal(data[(y * info.width + x) * 4 + 3], 0, `${name}: the opening at ${x}, ${y} is transparent`);
    }
  }
});

test("V3.7: every platform's shelf frame is a shell its rule draws, and the 52 framed platforms are exactly the covered ones", () => {
  const FRAMED = "3do atari-2600 atari-5200 atari-7800 atari-jaguar atari-jaguar-cd atari-lynx cd-i dreamcast famicom-disk-system game-boy game-boy-advance game-boy-color game-gear gamecube master-system mega-cd mega-drive neo-geo-aes neo-geo-cd neo-geo-mvs neo-geo-pocket neo-geo-pocket-color nes nintendo-3ds nintendo-64 nintendo-ds nintendo-switch nintendo-switch-2 pc-engine pc-engine-cd pc-fx playstation playstation-2 playstation-3 playstation-4 playstation-5 playstation-portable playstation-vita sega-32x sega-saturn snes supergrafx virtual-boy wii wii-u wonderswan wonderswan-color xbox xbox-360 xbox-one xbox-series".split(" ");
  const UNCOVERED = ["sg-1000", "intellivision", "colecovision", "odyssey-2", "vectrex", "channel-f", "nintendo-64dd"];
  assert.equal(FRAMED.length + UNCOVERED.length, 59);
  for (const platform of FRAMED) {
    const frame = shelfFrame(platform);
    assert.ok(frame, `${platform} has a frame`);
    // The frame is the platform's standard shell: one its rule returns for some region (or none).
    const drawn = ["ntsc-uc", "pal", "ntsc-j", null].map((region) => physicalMedia(platform, null, region)?.kind ?? null);
    assert.ok(drawn.includes(frame), `${platform}: frame ${frame} is drawn by its rule (${drawn.join()})`);
  }
  for (const platform of [...UNCOVERED, "__proto__", "constructor", "toString"]) {
    assert.equal(shelfFrame(platform), null, `${platform} has no frame`);
    for (const region of ["ntsc-uc", "pal", "ntsc-j", null]) assert.equal(physicalMedia(platform, null, region), null, `${platform} ${region}`);
  }
});
