import type { StaticImageData } from "next/image";

import manifest from "@/assets/collection/manifest.json";
import atari2600 from "@/assets/collection/media/atari-2600.webp";
import atari5200 from "@/assets/collection/media/atari-5200.webp";
import atari7800 from "@/assets/collection/media/atari-7800.webp";
import atariJaguar from "@/assets/collection/media/atari-jaguar.webp";
import dreamcastJp from "@/assets/collection/media/dreamcast-jp.webp";
import dreamcastNa from "@/assets/collection/media/dreamcast-na.webp";
import dreamcastPal from "@/assets/collection/media/dreamcast-pal.webp";
import famicomDisk from "@/assets/collection/media/famicom-disk.webp";
import famicom from "@/assets/collection/media/famicom.webp";
import gameBoy from "@/assets/collection/media/game-boy.webp";
import gameGear from "@/assets/collection/media/game-gear.webp";
import gamecube from "@/assets/collection/media/gamecube.webp";
import gamecubeJp from "@/assets/collection/media/gamecube-jp.webp";
import gba from "@/assets/collection/media/gba.webp";
import gbcBlack from "@/assets/collection/media/gbc-black.webp";
import gbcClear from "@/assets/collection/media/gbc-clear.webp";
import hucard from "@/assets/collection/media/hucard.webp";
import jewelCase from "@/assets/collection/media/jewel-case.webp";
import lynx from "@/assets/collection/media/lynx.webp";
import masterSystem from "@/assets/collection/media/master-system.webp";
import megaDrive from "@/assets/collection/media/mega-drive.webp";
import megaDriveJp from "@/assets/collection/media/mega-drive-jp.webp";
import n64 from "@/assets/collection/media/n64.webp";
import neoGeoAes from "@/assets/collection/media/neo-geo-aes.webp";
import neoGeoMvs from "@/assets/collection/media/neo-geo-mvs.webp";
import neoGeoPocket from "@/assets/collection/media/neo-geo-pocket.webp";
import neoGeoPocketColor from "@/assets/collection/media/neo-geo-pocket-color.webp";
import nes from "@/assets/collection/media/nes.webp";
import nintendo3ds from "@/assets/collection/media/nintendo-3ds.webp";
import nintendoDs from "@/assets/collection/media/nintendo-ds.webp";
import playstation from "@/assets/collection/media/playstation.webp";
import psVita from "@/assets/collection/media/ps-vita.webp";
import ps3 from "@/assets/collection/media/ps3.webp";
import ps4 from "@/assets/collection/media/ps4.webp";
import ps5 from "@/assets/collection/media/ps5.webp";
import ps2Black from "@/assets/collection/media/ps2-black.webp";
import ps2Blue from "@/assets/collection/media/ps2-blue.webp";
import psp from "@/assets/collection/media/psp.webp";
import saturn from "@/assets/collection/media/saturn.webp";
import saturnNa from "@/assets/collection/media/saturn-na.webp";
import sega32x from "@/assets/collection/media/sega-32x.webp";
import snesNtscU from "@/assets/collection/media/snes-ntsc-u.webp";
import snesPal from "@/assets/collection/media/snes-pal.webp";
import nintendoSwitch from "@/assets/collection/media/switch.webp";
import nintendoSwitch2 from "@/assets/collection/media/switch-2.webp";
import virtualBoy from "@/assets/collection/media/virtual-boy.webp";
import wii from "@/assets/collection/media/wii.webp";
import wiiU from "@/assets/collection/media/wii-u.webp";
import wonderswan from "@/assets/collection/media/wonderswan.webp";
import wonderswanColor from "@/assets/collection/media/wonderswan-color.webp";
import xbox from "@/assets/collection/media/xbox.webp";
import xbox360 from "@/assets/collection/media/xbox-360.webp";
import xboxOne from "@/assets/collection/media/xbox-one.webp";
import xboxSeries from "@/assets/collection/media/xbox-series.webp";
import type { CaseVariant, DrawnMedia, MediaKind, Region } from "@/features/shelf/browse";

// The physical media models: every shell a game can be drawn in, and every kind of media
// with the shells that draw it, in one place (V3.1). Which kind a copy is drawn as is decided
// elsewhere, from the catalog's own record (physicalMedia in src/features/shelf/copies.ts);
// this file only says what each kind looks like and how big it is.
//
// The images: cartridges derived from the owner's references and disc cases drawn as exact
// front-view geometry (scripts/derive-collection-art.mjs), the PC Engine HuCard drawn as exact
// geometry (scripts/lib/hucard-shell.mjs), and the DVD-style keep cases (V3.1), regional
// variants (V3.2), Blu-ray cases (V3.3), CD jewel cases (V3.4), handheld cases and cartridges (V3.5) and retro
// cartridges and the Famicom Disk System's disk card (V3.6) prepared
// from the owner's photographic references
// (scripts/prepare-photo-shells.mjs). The scripts write each
// image's size and its artwork area (a cartridge's label recess, a case's front cover) to
// manifest.json as percentages of the image. A release's approved artwork is a separate layer
// over that area (game-media.tsx).
//
// Adding a model: its image and manifest entry (one of the scripts above), a SHELLS entry, and
// (for a new kind) the kind in MediaKind (browse.ts), a KINDS entry here, and the platform's
// rule in physicalMedia and shelfFrame (copies.ts). See docs/architecture/physical-media-v3.md.

/** One shell image, by its manifest key. */
type ShellKey = keyof typeof manifest.media;

/**
 * What the physical object is: drawn loose (a cartridge or card), or as its case. V3.2b: a
 * "sleeved-case" is a clear plastic case in a paperboard outer sleeve (the Japanese GameCube's).
 */
export type MediaObject = "cartridge" | "card" | "jewel-case" | "keep-case" | "sleeved-case";

type ShellSpec = {
  image: StaticImageData;
  /** The artwork area's corner rounding, in CSS. */
  radius: string;
  /** The image's transparent margin under the object, as a percentage of the image's width: what the shelf board covers. */
  bottomPad: number;
  /**
   * How the artwork area looks with no approved artwork: the dark recess of most shells, the
   * HuCard's light unprinted label, or (the keep cases) the shell's own empty insert under its
   * clear sleeve, as photographed, with nothing drawn over it.
   */
  blank: "dark" | "light" | "insert";
  /**
   * The artwork sits under a clear plastic sleeve even though the blank shell is drawn with the dark
   * recess (V3.3: the PS3 and PS4 cases, whose printed headers vary by title). By default, a case whose
   * blank shows its own insert.
   */
  sleeve?: boolean;
};

/** The default bottom margin of the derived cartridges and drawn disc cases. */
const PAD = 2.83;
/** The keep cases' artwork-area rounding: the insert's nearly square corners. */
const INSERT_RADIUS = "0.6% / 0.4%";

const SHELLS: Record<ShellKey, ShellSpec> = {
  "snes-ntsc-u": { image: snesNtscU, radius: "2% / 3%", bottomPad: PAD, blank: "dark" },
  "snes-pal": { image: snesPal, radius: "3% / 7%", bottomPad: PAD, blank: "dark" },
  nes: { image: nes, radius: "2%", bottomPad: 3.01, blank: "dark" },
  n64: { image: n64, radius: "9% 9% 4% 4% / 6% 6% 3% 3%", bottomPad: 3.0, blank: "dark" },
  "game-boy": { image: gameBoy, radius: "3%", bottomPad: 3.47, blank: "dark" },
  gba: { image: gba, radius: "3% / 5%", bottomPad: PAD, blank: "dark" },
  hucard: { image: hucard, radius: "0.6%", bottomPad: 4.31, blank: "light" },
  "mega-drive": { image: megaDrive, radius: "2%", bottomPad: PAD, blank: "dark" },
  playstation: { image: playstation, radius: "0.5%", bottomPad: PAD, blank: "dark" },
  saturn: { image: saturn, radius: "0.5%", bottomPad: PAD, blank: "dark" },
  // V3.2 regional variants (prepare-photo-shells.mjs prints the pads). The Japanese Mega Drive's
  // artwork area is the whole label, its printed header and stripe included, drawn blank as every
  // cartridge label; the Saturn long case shows its own empty insert, with the "SEGA SATURN" band
  // printed on every North American cover.
  "mega-drive-jp": { image: megaDriveJp, radius: "2.5% / 4%", bottomPad: 2.8, blank: "dark" },
  "saturn-na": { image: saturnNa, radius: "0.5%", bottomPad: 4.16, blank: "insert" },
  // V3.2b: the Famicom cartridge's artwork area is a real label's proportions inside its wider moulded
  // recess, drawn blank as every cartridge label; the Japanese GameCube's is its whole blank outer
  // sleeve, shown as photographed.
  famicom: { image: famicom, radius: "1.6% / 3%", bottomPad: 2.82, blank: "dark" },
  "gamecube-jp": { image: gamecubeJp, radius: "0.4%", bottomPad: 4.03, blank: "insert" },
  // V3.1 keep cases: 3% of the image's height under the case (prepare-photo-shells.mjs prints it).
  "ps2-black": { image: ps2Black, radius: INSERT_RADIUS, bottomPad: 3.9, blank: "insert" },
  "ps2-blue": { image: ps2Blue, radius: INSERT_RADIUS, bottomPad: 3.83, blank: "insert" },
  xbox: { image: xbox, radius: INSERT_RADIUS, bottomPad: 3.9, blank: "insert" },
  "xbox-360": { image: xbox360, radius: INSERT_RADIUS, bottomPad: 3.92, blank: "insert" },
  gamecube: { image: gamecube, radius: INSERT_RADIUS, bottomPad: 3.93, blank: "insert" },
  wii: { image: wii, radius: INSERT_RADIUS, bottomPad: 3.93, blank: "insert" },
  "wii-u": { image: wiiU, radius: INSERT_RADIUS, bottomPad: 3.92, blank: "insert" },
  // V3.3 Blu-ray cases. The PS3 and PS4 inserts' printed headers vary by title (a PlayStation Network logo; an
  // "Only On PlayStation" banner, printed on exclusives only), so their blank shells cover the whole insert with the
  // dark recess rather than show a header that would be wrong for most games; the PS5 and Xbox headers are the same
  // on every cover and show as photographed. Every one keeps the clear sleeve's gloss over approved artwork.
  ps3: { image: ps3, radius: INSERT_RADIUS, bottomPad: 3.6, blank: "dark", sleeve: true },
  ps4: { image: ps4, radius: INSERT_RADIUS, bottomPad: 3.51, blank: "dark", sleeve: true },
  ps5: { image: ps5, radius: INSERT_RADIUS, bottomPad: 3.51, blank: "insert" },
  "xbox-one": { image: xboxOne, radius: INSERT_RADIUS, bottomPad: 3.51, blank: "insert" },
  "xbox-series": { image: xboxSeries, radius: INSERT_RADIUS, bottomPad: 3.51, blank: "insert" },
  // V3.4 CD jewel cases. The generic case is a clear jewel case with no insert: its blank shows the black tray through
  // the lid, as photographed, with nothing printed. The Dreamcast cases show each region's standard printed insert (the
  // Japanese orange corner, the PAL blue band, the North American white band; the publisher's logo removed from it).
  // Every one keeps the clear lid's gloss over approved artwork.
  "jewel-case": { image: jewelCase, radius: "0.4%", bottomPad: 2.81, blank: "insert" },
  "dreamcast-jp": { image: dreamcastJp, radius: "0.4%", bottomPad: 2.82, blank: "insert" },
  "dreamcast-pal": { image: dreamcastPal, radius: "0.4%", bottomPad: 2.83, blank: "insert" },
  "dreamcast-na": { image: dreamcastNa, radius: "0.4%", bottomPad: 2.84, blank: "insert" },
  // V3.5 handheld retail cases: each shows its own empty insert under the clear sleeve, with the band or header every
  // cover of the platform prints (the DS's and 3DS's white band, the PSP's black and the PS Vita's blue header, the
  // Switch's red logo, the Switch 2's red banner), as photographed. The DS and 3DS references were corrected to the
  // real case's proportions, and the 3DS band moved to the hinge edge (prepare-photo-shells.mjs).
  "nintendo-ds": { image: nintendoDs, radius: INSERT_RADIUS, bottomPad: 3.1, blank: "insert" },
  "nintendo-3ds": { image: nintendo3ds, radius: INSERT_RADIUS, bottomPad: 3.11, blank: "insert" },
  psp: { image: psp, radius: INSERT_RADIUS, bottomPad: 4.72, blank: "insert" },
  "ps-vita": { image: psVita, radius: INSERT_RADIUS, bottomPad: 3.58, blank: "insert" },
  switch: { image: nintendoSwitch, radius: INSERT_RADIUS, bottomPad: 4.33, blank: "insert" },
  "switch-2": { image: nintendoSwitch2, radius: INSERT_RADIUS, bottomPad: 4.41, blank: "insert" },
  // V3.5 retro handheld cartridges: each label recess drawn dark, as every cartridge's.
  "gbc-black": { image: gbcBlack, radius: "2.5% / 3%", bottomPad: 3.16, blank: "dark" },
  "gbc-clear": { image: gbcClear, radius: "2.5% / 3%", bottomPad: 3.23, blank: "dark" },
  "game-gear": { image: gameGear, radius: "5% / 8%", bottomPad: 2.84, blank: "dark" },
  lynx: { image: lynx, radius: "2% / 3.5%", bottomPad: 2.87, blank: "dark" },
  "neo-geo-pocket": { image: neoGeoPocket, radius: "3% / 5%", bottomPad: 2.85, blank: "dark" },
  "neo-geo-pocket-color": { image: neoGeoPocketColor, radius: "3% / 5%", bottomPad: 2.83, blank: "dark" },
  wonderswan: { image: wonderswan, radius: "2% / 4%", bottomPad: 2.85, blank: "dark" },
  "wonderswan-color": { image: wonderswanColor, radius: "2% / 4%", bottomPad: 2.8, blank: "dark" },
  // V3.6 retro cartridges: each label recess drawn dark, as every cartridge's. The Famicom Disk System's disk card shows
  // its own blank label panel and the Neo Geo MVS cartridge its blank top label strip, light as photographed, as the
  // HuCard's unprinted label.
  "master-system": { image: masterSystem, radius: "1.5% / 2.5%", bottomPad: 2.81, blank: "dark" },
  "sega-32x": { image: sega32x, radius: "2.5% / 4%", bottomPad: 2.82, blank: "dark" },
  "virtual-boy": { image: virtualBoy, radius: "2% / 2.5%", bottomPad: 2.81, blank: "dark" },
  "famicom-disk": { image: famicomDisk, radius: "4% / 9%", bottomPad: 2.86, blank: "light" },
  "atari-2600": { image: atari2600, radius: "1.5% / 1.5%", bottomPad: 3.33, blank: "dark" },
  "atari-5200": { image: atari5200, radius: "2.5% / 3%", bottomPad: 2.8, blank: "dark" },
  "atari-7800": { image: atari7800, radius: "1.5% / 1.5%", bottomPad: 3.05, blank: "dark" },
  "atari-jaguar": { image: atariJaguar, radius: "2% / 4%", bottomPad: 2.8, blank: "dark" },
  "neo-geo-aes": { image: neoGeoAes, radius: "1.5% / 2%", bottomPad: 2.81, blank: "dark" },
  "neo-geo-mvs": { image: neoGeoMvs, radius: "1% / 10%", bottomPad: 2.85, blank: "light" },
};

type KindSpec = {
  object: MediaObject;
  /** The kind's standard shell; `regions` and `variants` name the shells that differ. */
  shells: { standard: ShellKey; regions?: Partial<Record<Region, ShellKey>>; variants?: Partial<Record<CaseVariant, ShellKey>> };
  /** The front's real size in millimetres, where it was checked (physical-media-v3.md); null where it wasn't recorded. */
  size: { width: number; height: number } | null;
  /**
   * Its height on a shelf of mixed systems: the real heights, square-root compressed, so a Game
   * Boy cartridge still reads clearly beside a disc case while each keeps its own proportions
   * (M16 Recently Added; UX-6 the wishlist). Only the ratios matter. A Saturn case is 1; the
   * PlayStation's 125 mm jewel case is 0.91, so a 190 mm keep case is 0.91 × √(190 / 125) = 1.12.
   */
  shelfHeight: number;
  /**
   * The shell is the platform's standard retail case, not this release's verified packaging: a
   * release's own case can differ (another colour, a budget range, a special edition).
   */
  representative: boolean;
};

/** A 190 mm DVD-style keep case on a mixed shelf (see shelfHeight). */
const KEEP_CASE_HEIGHT = 1.12;
const KEEP_CASE_SIZE = { width: 135, height: 190 };
/** V3.3: a Blu-ray case, 135 × 171.5 mm (PS4, PS5 and Xbox cases share its footprint): 0.91 × √(171.5 / 125) = 1.07. */
const BLU_RAY_CASE_HEIGHT = 1.07;
const BLU_RAY_CASE_SIZE = { width: 135, height: 171.5 };
/** V3.4: a standard CD jewel case, 142 × 125 mm, the PlayStation's: 0.91 on a mixed shelf (see shelfHeight). */
const JEWEL_CASE_SIZE = { width: 142, height: 125 };
const JEWEL_CASE_HEIGHT = 0.91;
/** V3.5: the DS and 3DS cases, 122 × 135 mm: 0.91 × √(135 / 125) = 0.95. */
const DS_CASE_SIZE = { width: 122, height: 135 };
const DS_CASE_HEIGHT = 0.95;
/** V3.5: the Switch and Switch 2 cases, 104 × 170 mm: 0.91 × √(170 / 125) = 1.06. */
const SWITCH_CASE_SIZE = { width: 104, height: 170 };
const SWITCH_CASE_HEIGHT = 1.06;
const keepCase = (standard: ShellKey, variants?: KindSpec["shells"]["variants"]): KindSpec => ({
  object: "keep-case",
  shells: { standard, variants },
  size: KEEP_CASE_SIZE,
  shelfHeight: KEEP_CASE_HEIGHT,
  representative: true,
});

const KINDS: Record<MediaKind, KindSpec> = {
  "saturn-case": { object: "jewel-case", shells: { standard: "saturn" }, size: null, shelfHeight: 1, representative: false },
  "nes-cart": { object: "cartridge", shells: { standard: "nes" }, size: null, shelfHeight: 0.94, representative: false },
  // V3.2b: the Famicom cartridge, 108 × 69 mm: 0.91 × √(69 / 125) = 0.68. Black is its representative
  // colour; real cartridges came in many colours, which nothing records.
  "famicom-cart": { object: "cartridge", shells: { standard: "famicom" }, size: { width: 108, height: 69 }, shelfHeight: 0.68, representative: true },
  // V3.2b: the Japanese GameCube package, a clear case in a paperboard sleeve, measured at about
  // 106 × 148 mm (a single-disc package): 0.91 × √(148 / 125) = 0.99.
  "gc-jp-case": { object: "sleeved-case", shells: { standard: "gamecube-jp" }, size: { width: 106, height: 148 }, shelfHeight: 0.99, representative: true },
  "ps1-case": { object: "jewel-case", shells: { standard: "playstation" }, size: { width: 142, height: 125 }, shelfHeight: 0.91, representative: false },
  // The North American cartridge is angular; PAL and Super Famicom cartridges share one rounded shell
  // (the same moulding: only their printed labels differ), so the PAL reference draws both (V3.2).
  "snes-cart": { object: "cartridge", shells: { standard: "snes-pal", regions: { "NTSC-U": "snes-ntsc-u" } }, size: null, shelfHeight: 0.75, representative: false },
  hucard: { object: "card", shells: { standard: "hucard" }, size: null, shelfHeight: 0.75, representative: false },
  "n64-cart": { object: "cartridge", shells: { standard: "n64" }, size: null, shelfHeight: 0.71, representative: false },
  "md-cart": { object: "cartridge", shells: { standard: "mega-drive" }, size: null, shelfHeight: 0.68, representative: false },
  // V3.2: the Japanese Mega Drive cartridge, taller and thicker than the Genesis and PAL one. Its
  // real size isn't recorded; at the Genesis cartridge's width its reference is about 12% taller,
  // so 0.68 × √1.12 = 0.72 (physical-media-v3.md).
  "md-jp-cart": { object: "cartridge", shells: { standard: "mega-drive-jp" }, size: null, shelfHeight: 0.72, representative: false },
  // V3.2: the North American Saturn long case, which every North American release but a few
  // bundled copies came in. Its exact size isn't confirmed: at a jewel case's 142 mm width its
  // reference is about 213 mm tall, so 0.91 × √(213 / 125) = 1.19 (physical-media-v3.md).
  "saturn-long-case": { object: "jewel-case", shells: { standard: "saturn-na" }, size: null, shelfHeight: 1.19, representative: true },
  "gb-cart": { object: "cartridge", shells: { standard: "game-boy" }, size: null, shelfHeight: 0.66, representative: false },
  "gba-cart": { object: "cartridge", shells: { standard: "gba" }, size: null, shelfHeight: 0.48, representative: false },
  // V3.1: DVD-style keep cases. The PlayStation 2's standard case is black; it is drawn blue only when its packaging is known to be.
  "ps2-case": keepCase("ps2-black", { blue: "ps2-blue" }),
  "xbox-case": keepCase("xbox"),
  "x360-case": keepCase("xbox-360"),
  "gc-case": keepCase("gamecube"),
  "wii-case": keepCase("wii"),
  // The Wii U case's height isn't confirmed by a reliable source; its reference has a keep case's proportions (physical-media-v3.md).
  "wiiu-case": keepCase("wii-u"),
  // V3.3: Blu-ray cases (the PS3's clear, the PS4's and PS5's blue, the Xbox One's and Series' green), each the
  // platform's representative retail case.
  "ps3-case": { ...keepCase("ps3"), size: BLU_RAY_CASE_SIZE, shelfHeight: BLU_RAY_CASE_HEIGHT },
  "ps4-case": { ...keepCase("ps4"), size: BLU_RAY_CASE_SIZE, shelfHeight: BLU_RAY_CASE_HEIGHT },
  "ps5-case": { ...keepCase("ps5"), size: BLU_RAY_CASE_SIZE, shelfHeight: BLU_RAY_CASE_HEIGHT },
  "xone-case": { ...keepCase("xbox-one"), size: BLU_RAY_CASE_SIZE, shelfHeight: BLU_RAY_CASE_HEIGHT },
  "xseries-case": { ...keepCase("xbox-series"), size: BLU_RAY_CASE_SIZE, shelfHeight: BLU_RAY_CASE_HEIGHT },
  // V3.4: the generic jewel case, the representative case of every platform whose games came in a standard jewel case
  // (copies.ts names them), and the Dreamcast's, whose standard insert is printed differently in Japan, PAL regions and
  // North America. A Dreamcast copy of no known region is drawn in the generic case: the case is the same, only the
  // print differs. PAL Dreamcast cases are thicker; seen from the front, the footprint is the same.
  "jewel-case": { object: "jewel-case", shells: { standard: "jewel-case" }, size: JEWEL_CASE_SIZE, shelfHeight: JEWEL_CASE_HEIGHT, representative: true },
  "dc-case": {
    object: "jewel-case",
    shells: { standard: "dreamcast-na", regions: { "NTSC-J": "dreamcast-jp", PAL: "dreamcast-pal" } },
    size: JEWEL_CASE_SIZE,
    shelfHeight: JEWEL_CASE_HEIGHT,
    representative: true,
  },
  // V3.5: the six modern handhelds' retail cases. Each platform's copies are always drawn in its case, whatever the
  // medium inside (card, cartridge or UMD), the completeness and the region (copies.ts): the case stands for the
  // platform's standard packaging and never claims the copy has it. Their sizes are the Keep case article's.
  "ds-case": { object: "keep-case", shells: { standard: "nintendo-ds" }, size: DS_CASE_SIZE, shelfHeight: DS_CASE_HEIGHT, representative: true },
  "3ds-case": { object: "keep-case", shells: { standard: "nintendo-3ds" }, size: DS_CASE_SIZE, shelfHeight: DS_CASE_HEIGHT, representative: true },
  // 99 × 168 mm: 0.91 × √(168 / 125) = 1.05.
  "psp-case": { object: "keep-case", shells: { standard: "psp" }, size: { width: 99, height: 168 }, shelfHeight: 1.05, representative: true },
  // 105 × 135 mm: 0.91 × √(135 / 125) = 0.95.
  "vita-case": { object: "keep-case", shells: { standard: "ps-vita" }, size: { width: 105, height: 135 }, shelfHeight: 0.95, representative: true },
  "switch-case": { object: "keep-case", shells: { standard: "switch" }, size: SWITCH_CASE_SIZE, shelfHeight: SWITCH_CASE_HEIGHT, representative: true },
  "switch2-case": { object: "keep-case", shells: { standard: "switch-2" }, size: SWITCH_CASE_SIZE, shelfHeight: SWITCH_CASE_HEIGHT, representative: true },
  // V3.5: the retro handheld cartridges. The Game Boy Color's has the Game Boy's footprint (0.66). Black, the dual-mode
  // cartridge's colour, is its representative colour; the clear Game Boy Color-only cartridge is a variant drawn only
  // from verified packaging, never inferred from the title or the region. The others' real sizes aren't recorded:
  // their heights are estimated from their references beside the Game Boy cartridge (physical-media-v3.md).
  "gbc-cart": { object: "cartridge", shells: { standard: "gbc-black", variants: { clear: "gbc-clear" } }, size: null, shelfHeight: 0.66, representative: true },
  "gg-cart": { object: "cartridge", shells: { standard: "game-gear" }, size: null, shelfHeight: 0.6, representative: false },
  // Lynx cartridges came in two mouldings (the later one with a lip at the top); the reference's flat one stands for both.
  "lynx-cart": { object: "cartridge", shells: { standard: "lynx" }, size: null, shelfHeight: 0.57, representative: true },
  "ngp-cart": { object: "cartridge", shells: { standard: "neo-geo-pocket" }, size: null, shelfHeight: 0.5, representative: false },
  "ngpc-cart": { object: "cartridge", shells: { standard: "neo-geo-pocket-color" }, size: null, shelfHeight: 0.5, representative: false },
  "ws-cart": { object: "cartridge", shells: { standard: "wonderswan" }, size: null, shelfHeight: 0.53, representative: false },
  // WonderSwan Color cartridges came clear, black and in other colours; the clear one is the representative.
  "wsc-cart": { object: "cartridge", shells: { standard: "wonderswan-color" }, size: null, shelfHeight: 0.53, representative: true },
  // V3.6: the retro cartridges and the Famicom Disk System's disk card. The sizes are measured cartridges' (width ×
  // height, physical-media-v3.md), each 0.91 × √(height / 125). The Master System cartridge is the export (North
  // American and PAL) one: the Japanese Mark III cartridge differs and has no model yet.
  // 108 × 69 mm: 0.68.
  "sms-cart": { object: "cartridge", shells: { standard: "master-system" }, size: { width: 108, height: 69 }, shelfHeight: 0.68, representative: false },
  // 111 × 72 mm, one moulding in every region: 0.69.
  "32x-cart": { object: "cartridge", shells: { standard: "sega-32x" }, size: { width: 111, height: 72 }, shelfHeight: 0.69, representative: false },
  // 75.8 × 68.36 mm, the same in Japan and North America: 0.67.
  "vb-cart": { object: "cartridge", shells: { standard: "virtual-boy" }, size: { width: 75.8, height: 68.36 }, shelfHeight: 0.67, representative: false },
  // The disk card's size isn't reliably recorded (about 71 × 76 mm is often cited): 0.91 × √(76 / 125) = 0.71, an
  // estimate. Yellow is its representative colour; blue cards (with a shutter) were also sold, which nothing records.
  "fds-disk": { object: "card", shells: { standard: "famicom-disk" }, size: null, shelfHeight: 0.71, representative: true },
  // 82 × 98 mm: 0.81. The 2600's cartridges came in many publishers' shells; the plain one is the representative.
  "2600-cart": { object: "cartridge", shells: { standard: "atari-2600" }, size: { width: 82, height: 98 }, shelfHeight: 0.81, representative: true },
  // 112 × 104 mm: 0.83.
  "5200-cart": { object: "cartridge", shells: { standard: "atari-5200" }, size: { width: 112, height: 104 }, shelfHeight: 0.83, representative: false },
  // 81 × 87 mm: 0.76.
  "7800-cart": { object: "cartridge", shells: { standard: "atari-7800" }, size: { width: 81, height: 87 }, shelfHeight: 0.76, representative: false },
  // 108 × 88.4 mm, the handle included: 0.77.
  "jaguar-cart": { object: "cartridge", shells: { standard: "atari-jaguar" }, size: { width: 108, height: 88.4 }, shelfHeight: 0.77, representative: false },
  // The Neo Geo AES and MVS cartridges are two different shells. The AES's, 190.5 × 146.05 mm: 0.98.
  "aes-cart": { object: "cartridge", shells: { standard: "neo-geo-aes" }, size: { width: 190.5, height: 146.05 }, shelfHeight: 0.98, representative: false },
  // The MVS's size isn't reliably recorded: at the AES's width its reference is about 126 mm tall, so 0.91 × √(126 /
  // 125) = 0.91, an estimate.
  "mvs-cart": { object: "cartridge", shells: { standard: "neo-geo-mvs" }, size: null, shelfHeight: 0.91, representative: false },
};

export type Shell = {
  image: StaticImageData;
  /** The artwork area: the label recess, or a case's front cover, as percentages of the image. */
  label: { left: number; top: number; width: number; height: number };
  /** The artwork area's corner rounding, in CSS. */
  radius: string;
  /** A disc case: its artwork sits behind clear plastic, so it gets a stronger sheen. */
  isCase: boolean;
  /** How the artwork area looks without approved artwork (see ShellSpec). */
  blank: ShellSpec["blank"];
  /** The artwork sits under a clear plastic sleeve (a keep case's or a jewel case's insert), not on an outer paperboard sleeve. */
  sleeve: boolean;
  /** The transparent margin under the object, as a percentage of the image's width. */
  bottomPad: number;
};

/** The shell a kind is drawn in: a verified packaging variant, else its region's shell, else the standard one. */
function shellKey(kind: MediaKind, region: Region, variant?: CaseVariant): ShellKey {
  const { shells } = KINDS[kind];
  return (variant && shells.variants?.[variant]) || shells.regions?.[region] || shells.standard;
}

/** Every shell a kind can be drawn in. */
function shellKeys(kind: MediaKind): ShellKey[] {
  const { shells } = KINDS[kind];
  return [...new Set([shells.standard, ...Object.values(shells.regions ?? {}), ...Object.values(shells.variants ?? {})])];
}

/** The shell a copy is drawn in. */
export function shellFor(kind: MediaKind, region: Region, variant?: CaseVariant): Shell {
  const key = shellKey(kind, region, variant);
  const spec = SHELLS[key];
  const object = KINDS[kind].object;
  return {
    image: spec.image,
    label: manifest.media[key].label,
    radius: spec.radius,
    isCase: object === "jewel-case" || object === "keep-case" || object === "sleeved-case",
    blank: spec.blank,
    sleeve: spec.sleeve ?? (spec.blank === "insert" && object !== "sleeved-case"),
    bottomPad: spec.bottomPad,
  };
}

/** What the physical object is (a cartridge, a card, a jewel case or a keep case). */
export function mediaObject(kind: MediaKind): MediaObject {
  return KINDS[kind].object;
}

/** Whether the shell stands for the platform's standard packaging rather than this release's verified case. */
export function isRepresentative(kind: MediaKind) {
  return KINDS[kind].representative;
}

/** The kind's real front size in millimetres, or null where it wasn't recorded. */
export function physicalSize(kind: MediaKind) {
  return KINDS[kind].size;
}

/** The transparent margin under a drawn item's shell, as a percentage of its image's width. */
export function bottomPadFor(media: Pick<DrawnMedia, "kind" | "region" | "variant">) {
  return SHELLS[shellKey(media.kind, media.region, media.variant)].bottomPad;
}

/**
 * Width over height of a shell's artwork area, in pixels: what a release's approved artwork must
 * fit (a cartridge's label, a case's front cover). The same rule for every model, on every
 * surface (V3.1: the collection and the wishlist alike).
 */
export function recessAspect(kind: MediaKind, region: Region, variant?: CaseVariant) {
  const { width, height, label } = manifest.media[shellKey(kind, region, variant)];
  return (label.width * width) / (label.height * height);
}

/** A neutral placeholder (the shell isn't decided by the record): a mid-height box. */
const PLACEHOLDER_SHAPE = { height: 0.72, aspect: 1.3 };

/** An item's relative height and its width over height on a shelf of mixed systems. */
export function shelfShape(kind: MediaKind | null) {
  if (!kind) return PLACEHOLDER_SHAPE;
  return { height: KINDS[kind].shelfHeight, aspect: frameAspect(kind) };
}

/**
 * The frame a platform's shelf draws its items in (V3.2). The platform's frame (`frame`, from
 * shelfFrame) when every drawn item is of its kind, so those shelves are unchanged; the one other
 * kind when all of them are of that kind (a shelf of Japanese Mega Drive cartridges); and none
 * when they come in two kinds (Genesis and Japanese cartridges, or the Saturn's two cases), so each
 * stands at its real size relative to the others, as on a shelf of mixed systems. A shelf with no
 * frame (the wishlist's) keeps none.
 */
export function frameFor(frame: MediaKind | null, items: readonly { media: Pick<DrawnMedia, "kind"> | null }[]): MediaKind | null {
  if (!frame) return null;
  const kinds = new Set(items.flatMap((item) => (item.media ? [item.media.kind] : [])));
  if (kinds.size === 0) return frame;
  return kinds.size === 1 ? [...kinds][0]! : null;
}

/**
 * Width over height of a box that holds every shell of this kind at full width, so mixed
 * regional shells (and a case's variants) stand on one baseline and their captions line up.
 */
export function frameAspect(kind: MediaKind) {
  return Math.min(...shellKeys(kind).map((key) => manifest.media[key].width / manifest.media[key].height));
}
