import type { StaticImageData } from "next/image";

import manifest from "@/assets/collection/manifest.json";
import gameBoy from "@/assets/collection/media/game-boy.webp";
import gba from "@/assets/collection/media/gba.webp";
import hucard from "@/assets/collection/media/hucard.webp";
import megaDrive from "@/assets/collection/media/mega-drive.webp";
import n64 from "@/assets/collection/media/n64.webp";
import nes from "@/assets/collection/media/nes.webp";
import playstation from "@/assets/collection/media/playstation.webp";
import saturn from "@/assets/collection/media/saturn.webp";
import snesNtscU from "@/assets/collection/media/snes-ntsc-u.webp";
import snesPal from "@/assets/collection/media/snes-pal.webp";
import type { MediaKind, Region } from "@/features/shelf/browse";

// The physical shells, made by scripts/derive-collection-art.mjs: cartridges derived
// from the owner's references, disc cases drawn as exact front-view geometry around
// their references' printed spine bands, the PC Engine HuCard drawn as exact geometry. The script also writes each label recess (or
// case cover) to manifest.json as percentages of the image. A game's own artwork is a
// separate layer laid over that recess.

type ShellKey = keyof typeof manifest.media;

export type Shell = {
  image: StaticImageData;
  label: { left: number; top: number; width: number; height: number };
  /** The recess's corner rounding, in CSS. */
  radius: string;
  /** A disc case: the insert sits behind clear plastic, so it gets a stronger sheen. */
  isCase: boolean;
  /**
   * Whether a copy may be drawn with a generated placeholder label. The HuCard and the SNES
   * cartridge may not: their label area stays blank until the release's approved artwork exists.
   */
  generatedLabel: boolean;
  /** A blank label's tone: the dark recess of most shells, or the HuCard's light, unprinted label area. */
  blankTone: "dark" | "light";
};

const IMAGES: Record<ShellKey, StaticImageData> = {
  "snes-ntsc-u": snesNtscU,
  "snes-pal": snesPal,
  nes,
  n64,
  "game-boy": gameBoy,
  gba,
  hucard,
  "mega-drive": megaDrive,
  playstation,
  saturn,
};

const RADIUS: Record<ShellKey, string> = {
  "snes-ntsc-u": "2% / 3%",
  "snes-pal": "3% / 7%",
  nes: "2%",
  n64: "9% 9% 4% 4% / 6% 6% 3% 3%",
  "game-boy": "3%",
  gba: "3% / 5%",
  hucard: "0.6%",
  "mega-drive": "2%",
  playstation: "0.5%",
  saturn: "0.5%",
};

const CASE_KEYS: ReadonlySet<ShellKey> = new Set(["playstation", "saturn"]);

/**
 * Shells never drawn with a generated label: the HuCard, and (after the label pilot) the SNES
 * cartridge, whose label recess is blank unless the release's approved label is printed in it.
 */
const NO_GENERATED_LABEL: ReadonlySet<ShellKey> = new Set(["hucard", "snes-ntsc-u", "snes-pal"]);

function shell(key: ShellKey): Shell {
  const card = key === "hucard";
  return { image: IMAGES[key], label: manifest.media[key].label, radius: RADIUS[key], isCase: CASE_KEYS.has(key), generatedLabel: !NO_GENERATED_LABEL.has(key), blankTone: card ? "light" : "dark" };
}

const KEYS: Record<MediaKind, readonly ShellKey[]> = {
  "snes-cart": ["snes-ntsc-u", "snes-pal"],
  "nes-cart": ["nes"],
  "n64-cart": ["n64"],
  "gb-cart": ["game-boy"],
  "gba-cart": ["gba"],
  "md-cart": ["mega-drive"],
  hucard: ["hucard"],
  "ps1-case": ["playstation"],
  "saturn-case": ["saturn"],
};

/**
 * The shell a copy is drawn in. Regional shells differ only for the 16-bit Nintendo
 * cartridge: North America's is angular; PAL and Japanese copies share the rounded shell
 * (the Japanese one is approximated by the PAL reference).
 */
export function shellFor(kind: MediaKind, region: Region): Shell {
  if (kind === "snes-cart") return shell(region === "NTSC-U" ? "snes-ntsc-u" : "snes-pal");
  return shell(KEYS[kind][0]);
}

/** Width over height of a shell's label recess, in pixels: what a release label must fit. */
export function recessAspect(kind: MediaKind, region: Region) {
  const key = kind === "snes-cart" ? (region === "NTSC-U" ? "snes-ntsc-u" : "snes-pal") : KEYS[kind][0];
  const { width, height, label } = manifest.media[key];
  return (label.width * width) / (label.height * height);
}

/** Disc media in a jewel case, as opposed to a cartridge. */
export function isDiscCase(kind: MediaKind) {
  return kind === "ps1-case" || kind === "saturn-case";
}

/**
 * Each shell's height on a shelf of mixed systems, relative to the tallest (a Saturn case).
 * The real items' heights, square-root compressed, so a Game Boy cartridge still reads
 * clearly beside a disc case while each keeps its own proportions. (M16 Recently Added; UX-6
 * the wishlist's shelf.)
 */
const SHELF_HEIGHT: Record<MediaKind, number> = {
  "saturn-case": 1,
  "nes-cart": 0.94,
  "ps1-case": 0.91,
  "snes-cart": 0.75,
  hucard: 0.75,
  "n64-cart": 0.71,
  "md-cart": 0.68,
  "gb-cart": 0.66,
  "gba-cart": 0.48,
};
/** A neutral placeholder (the shell isn't decided by the record): a mid-height box. */
const PLACEHOLDER_SHAPE = { height: 0.72, aspect: 1.3 };

/** An item's relative height and its width over height on a shelf of mixed systems. */
export function shelfShape(kind: MediaKind | null) {
  if (!kind) return PLACEHOLDER_SHAPE;
  return { height: SHELF_HEIGHT[kind], aspect: frameAspect(kind) };
}

/**
 * Width over height of a box that holds every shell of this kind at full width, so mixed
 * regional shells stand on one baseline and their captions line up.
 */
export function frameAspect(kind: MediaKind) {
  return Math.min(...KEYS[kind].map((key) => manifest.media[key].width / manifest.media[key].height));
}
