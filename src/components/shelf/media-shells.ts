import type { StaticImageData } from "next/image";

import manifest from "@/assets/collection/manifest.json";
import gameBoy from "@/assets/collection/media/game-boy.webp";
import gamecube from "@/assets/collection/media/gamecube.webp";
import gba from "@/assets/collection/media/gba.webp";
import hucard from "@/assets/collection/media/hucard.webp";
import megaDrive from "@/assets/collection/media/mega-drive.webp";
import n64 from "@/assets/collection/media/n64.webp";
import nes from "@/assets/collection/media/nes.webp";
import playstation from "@/assets/collection/media/playstation.webp";
import ps2Black from "@/assets/collection/media/ps2-black.webp";
import ps2Blue from "@/assets/collection/media/ps2-blue.webp";
import saturn from "@/assets/collection/media/saturn.webp";
import snesNtscU from "@/assets/collection/media/snes-ntsc-u.webp";
import snesPal from "@/assets/collection/media/snes-pal.webp";
import wii from "@/assets/collection/media/wii.webp";
import wiiU from "@/assets/collection/media/wii-u.webp";
import xbox from "@/assets/collection/media/xbox.webp";
import xbox360 from "@/assets/collection/media/xbox-360.webp";
import type { CaseVariant, DrawnMedia, MediaKind, Region } from "@/features/shelf/browse";

// The physical media models: every shell a game can be drawn in, and every kind of media
// with the shells that draw it, in one place (V3.1). Which kind a copy is drawn as is decided
// elsewhere, from the catalog's own record (physicalMedia in src/features/shelf/copies.ts);
// this file only says what each kind looks like and how big it is.
//
// The images: cartridges derived from the owner's references and disc cases drawn as exact
// front-view geometry (scripts/derive-collection-art.mjs), the PC Engine HuCard drawn as exact
// geometry (scripts/lib/hucard-shell.mjs), and the DVD-style keep cases prepared from the
// owner's photographic references (scripts/prepare-keep-cases.mjs). The scripts write each
// image's size and its artwork area (a cartridge's label recess, a case's front cover) to
// manifest.json as percentages of the image. A release's approved artwork is a separate layer
// over that area (game-media.tsx).
//
// Adding a model: its image and manifest entry (one of the scripts above), a SHELLS entry, and
// (for a new kind) the kind in MediaKind (browse.ts), a KINDS entry here, and the platform's
// rule in physicalMedia and shelfFrame (copies.ts). See docs/architecture/physical-media-v3.md.

/** One shell image, by its manifest key. */
type ShellKey = keyof typeof manifest.media;

/** What the physical object is: drawn loose (a cartridge or card), or as its case. */
export type MediaObject = "cartridge" | "card" | "jewel-case" | "keep-case";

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
  // V3.1 keep cases: 3% of the image's height under the case (prepare-keep-cases.mjs prints it).
  "ps2-black": { image: ps2Black, radius: INSERT_RADIUS, bottomPad: 3.9, blank: "insert" },
  "ps2-blue": { image: ps2Blue, radius: INSERT_RADIUS, bottomPad: 3.83, blank: "insert" },
  xbox: { image: xbox, radius: INSERT_RADIUS, bottomPad: 3.9, blank: "insert" },
  "xbox-360": { image: xbox360, radius: INSERT_RADIUS, bottomPad: 3.92, blank: "insert" },
  gamecube: { image: gamecube, radius: INSERT_RADIUS, bottomPad: 3.93, blank: "insert" },
  wii: { image: wii, radius: INSERT_RADIUS, bottomPad: 3.93, blank: "insert" },
  "wii-u": { image: wiiU, radius: INSERT_RADIUS, bottomPad: 3.92, blank: "insert" },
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
  "ps1-case": { object: "jewel-case", shells: { standard: "playstation" }, size: { width: 142, height: 125 }, shelfHeight: 0.91, representative: false },
  // The North American cartridge is angular; PAL and Japanese copies share the rounded shell (the Japanese one is approximated by the PAL reference).
  "snes-cart": { object: "cartridge", shells: { standard: "snes-pal", regions: { "NTSC-U": "snes-ntsc-u" } }, size: null, shelfHeight: 0.75, representative: false },
  hucard: { object: "card", shells: { standard: "hucard" }, size: null, shelfHeight: 0.75, representative: false },
  "n64-cart": { object: "cartridge", shells: { standard: "n64" }, size: null, shelfHeight: 0.71, representative: false },
  "md-cart": { object: "cartridge", shells: { standard: "mega-drive" }, size: null, shelfHeight: 0.68, representative: false },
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
    isCase: object === "jewel-case" || object === "keep-case",
    blank: spec.blank,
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
 * Width over height of a box that holds every shell of this kind at full width, so mixed
 * regional shells (and a case's variants) stand on one baseline and their captions line up.
 */
export function frameAspect(kind: MediaKind) {
  return Math.min(...shellKeys(kind).map((key) => manifest.media[key].width / manifest.media[key].height));
}
