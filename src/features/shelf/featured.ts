import type { ImageKind } from "@/features/media/game-images";

import type { MediaKind, Region } from "./browse";

// The featured lineup at the top of a system's shelf: a fixed row of iconic physical games for
// that platform, the same for every collector. Decorative: it never depends on, or says
// anything about, what the collector owns, and it reads nothing from their collection.
//
// Each game stands in its platform's real physical format. A game is drawn from an approved,
// licensed photograph of that game's media for that exact region and kind (the image registry,
// src/assets/game-images/registry.json, added only with scripts/game-image-add.mjs) when one
// exists; otherwise as the neutral shell with its label recess left blank. Never a generated
// label, an IGDB cover or another region's artwork. docs/architecture/featured-shelf-hero.md
// lists the photographs and permissions still needed.

/** One featured game, as one regional release of it. */
export type FeaturedTitle = {
  /** The title as printed on that region's release. */
  title: string;
  /** The game's catalog slug: the image registry's key. */
  game: string;
  /** The release's catalog region code ("ntsc-uc"): only a photo of this region is shown. */
  region: string;
  /** The neutral shell drawn when there is no approved photo. */
  media: { kind: MediaKind; region: Region };
};

export type FeaturedLineup = {
  /** The platform's catalog slug. */
  platform: string;
  /** What an approved photo must show: the cartridge itself, or the case. */
  imageKind: ImageKind;
  /**
   * The games from left to right, about seven; the middle one stands a little larger. On
   * smaller screens the outermost leave first: five on a tablet, three on a phone.
   */
  titles: readonly FeaturedTitle[];
};

const SNES_NTSC_U = { kind: "snes-cart", region: "NTSC-U" } as const satisfies FeaturedTitle["media"];

/**
 * The visual pilot. All seven as their North American (NTSC-U/C) releases: Chrono Trigger had
 * no PAL release, so a European lineup couldn't include it, and these are the titles as the
 * North American cartridges print them.
 */
const SNES: FeaturedLineup = {
  platform: "snes",
  imageKind: "cartridge",
  titles: [
    { title: "Chrono Trigger", game: "chrono-trigger", region: "ntsc-uc", media: SNES_NTSC_U },
    { title: "Donkey Kong Country", game: "donkey-kong-country", region: "ntsc-uc", media: SNES_NTSC_U },
    { title: "The Legend of Zelda: A Link to the Past", game: "the-legend-of-zelda-a-link-to-the-past", region: "ntsc-uc", media: SNES_NTSC_U },
    { title: "Super Metroid", game: "super-metroid", region: "ntsc-uc", media: SNES_NTSC_U },
    { title: "Super Mario World", game: "super-mario-world", region: "ntsc-uc", media: SNES_NTSC_U },
    { title: "Street Fighter II: The World Warrior", game: "street-fighter-ii-the-world-warrior", region: "ntsc-uc", media: SNES_NTSC_U },
    { title: "Star Fox", game: "star-fox", region: "ntsc-uc", media: SNES_NTSC_U },
  ],
};

/** Platforms with a lineup. The others keep the system header until theirs is reviewed. */
const LINEUPS: Readonly<Record<string, FeaturedLineup>> = { snes: SNES };

/** The platform's featured lineup, or null when it has none yet. */
export function featuredLineup(platform: string): FeaturedLineup | null {
  return Object.hasOwn(LINEUPS, platform) ? LINEUPS[platform]! : null;
}

/** Every lineup, for the checks and the asset manifest. */
export function allFeaturedLineups(): readonly FeaturedLineup[] {
  return Object.values(LINEUPS);
}
