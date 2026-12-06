import type { ImageKind } from "@/features/media/game-images";

import type { DrawnMedia, MediaKind, Region } from "./browse";

// The featured display at the top of every system's shelf: seven of the platform's physical
// items (cartridges or cases) overlapping on a lit wooden shelf. Purely decorative: it is not
// the collector's collection, names no games and is the same for everyone, except for one
// thing: which regional form the items take, the region most of the collector's copies on the
// platform are from, where the platform's media really differ by region.
//
// The items are drawn exactly as the shelves draw a copy of that platform and region
// (physicalMedia in copies.ts, passed in), so no regional difference is invented: where the
// shelves have no accurate shell for the platform or region (a Famicom cartridge, a North
// American Saturn case, a DS card), the display is the same neutral placeholder they use.
//
// Each slot can name the game it will show once approved artwork exists (the image registry,
// src/assets/game-images/registry.json, added only with scripts/game-image-add.mjs): then that
// release's licensed photo takes the slot at the same size. Until then every slot is the plain
// shell with its label blank. Never a generated label, an IGDB cover or another region's art.
// docs/architecture/featured-shelf-hero.md lists what is still needed.

/** How the shelves decide a copy's shell: physicalMedia in copies.ts. */
export type MediaFor = (platform: string, format: string | null, region: string | null) => DrawnMedia | null;

/** One item in the display. */
export type FeaturedSlot = {
  /** The game whose approved artwork this slot will show (its catalog slug), or null: always the plain shell. */
  game: string | null;
};

export type FeaturedLineup = {
  /** The platform's catalog slug. */
  platform: string;
  /** The regional form shown: the collector's dominant region, or the platform's default. */
  shell: Region;
  /** Its catalog region code ("pal"): an approved photo must be of this region. */
  region: string;
  /** The shell every item is drawn in, or null for the neutral placeholder (no accurate shell). */
  media: DrawnMedia | null;
  /** What an approved photo must show: the cartridge itself, or the case. */
  imageKind: ImageKind;
  /** Seven slots, left to right; the middle one is the display's focal point. */
  slots: readonly FeaturedSlot[];
};

/** The catalog region code each regional form stands for. */
export const SHELL_REGION_CODE: Readonly<Record<Region, string>> = { "NTSC-U": "ntsc-uc", PAL: "pal", "NTSC-J": "ntsc-j" };
const SHELLS = Object.keys(SHELL_REGION_CODE) as Region[];

/** Every display has seven items: five on a tablet, three on a phone. */
export const FEATURED_COUNT = 7;

/**
 * The region shown when the collector has no dominant one: North American, except where the
 * shelves only have the shell of another region (the Saturn's is the Japanese and PAL case; V3.4:
 * the Mega-CD's, the Japanese jewel case).
 */
const DEFAULT_SHELL: Readonly<Record<string, Region>> = { "sega-saturn": "NTSC-J", "mega-cd": "NTSC-J" };

/**
 * The format the display shows where a platform's shelves need one recorded to decide the
 * shell: the PC Engine's own medium is the HuCard (its CD releases are a separate platform), and
 * so is the SuperGrafx's (V3.2).
 */
const DISPLAY_FORMAT: Readonly<Record<string, string>> = { "pc-engine": "hucard", supergrafx: "hucard" };

/**
 * The games the SNES display will show once their artwork is approved, as each region's
 * releases. Chrono Trigger had no PAL release, so the PAL display has Secret of Mana in its
 * place rather than a cartridge that never existed. Other platforms' slots name no game yet:
 * they need a reviewed list before any artwork can be added.
 */
const GAMES: Readonly<Record<string, Readonly<Partial<Record<Region, readonly string[]>>>>> = {
  snes: {
    "NTSC-U": ["chrono-trigger", "donkey-kong-country", "the-legend-of-zelda-a-link-to-the-past", "super-metroid", "super-mario-world", "street-fighter-ii-the-world-warrior", "star-fox"],
    PAL: ["secret-of-mana", "donkey-kong-country", "the-legend-of-zelda-a-link-to-the-past", "super-metroid", "super-mario-world", "street-fighter-ii-the-world-warrior", "star-fox"],
    "NTSC-J": ["chrono-trigger", "donkey-kong-country", "the-legend-of-zelda-a-link-to-the-past", "super-metroid", "super-mario-world", "street-fighter-ii-the-world-warrior", "star-fox"],
  },
};

/** Disc games are drawn as their case: every case kind's id ends in "-case" (MediaKind). */
const isCase = (kind: MediaKind) => kind.endsWith("-case");

/**
 * The collector's dominant region among the regional forms: the one strictly more of their
 * copies on the platform are from than any other. `counts` is copies by catalog region code
 * (a copy's release region, or what an unidentified or private copy claims); any other code
 * (unknown, or none recorded) doesn't count. Null on a tie for the most, or with none counted.
 */
export function dominantShellRegion(counts: Readonly<Record<string, number>>): Region | null {
  let best: Region | null = null;
  let bestCount = 0;
  let tied = false;
  for (const shell of SHELLS) {
    const code = SHELL_REGION_CODE[shell];
    const n = Object.hasOwn(counts, code) ? counts[code]! : 0;
    if (n > bestCount) [best, bestCount, tied] = [shell, n, false];
    else if (n > 0 && n === bestCount) tied = true;
  }
  return tied ? null : best;
}

/** The platform's featured display, in the collector's dominant region's form (or the platform's default). */
export function featuredLineup(platform: string, regionCounts: Readonly<Record<string, number>>, mediaFor: MediaFor): FeaturedLineup {
  const shell = dominantShellRegion(regionCounts) ?? (Object.hasOwn(DEFAULT_SHELL, platform) ? DEFAULT_SHELL[platform]! : "NTSC-U");
  const region = SHELL_REGION_CODE[shell];
  // The shell the shelves give a copy of this platform and region (in the platform's own format, where it must be named).
  const media = mediaFor(platform, Object.hasOwn(DISPLAY_FORMAT, platform) ? DISPLAY_FORMAT[platform]! : null, region);
  const games = (Object.hasOwn(GAMES, platform) ? GAMES[platform]![shell] : undefined) ?? [];
  return {
    platform,
    shell,
    region,
    media,
    imageKind: media && isCase(media.kind) ? "case" : "cartridge",
    // No artwork can be matched to a placeholder: its slots name no game.
    slots: Array.from({ length: FEATURED_COUNT }, (_, i) => ({ game: media ? (games[i] ?? null) : null })),
  };
}
