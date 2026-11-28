import type { ImageKind } from "@/features/media/game-images";

import type { MediaKind, Region } from "./browse";

// The featured lineup at the top of a system's shelf: a fixed display of iconic physical games
// for that platform. Decorative: the games are the same for everyone and say nothing about what
// the collector owns. The one thing taken from the collection is which regional shell the
// display uses (the region most of the collector's copies on the platform are from), so a PAL
// collector sees PAL cartridges; collectors with the same dominant region see the same lineup.
//
// Each game stands in its platform's real physical format for that region. It is drawn from an
// approved, licensed photograph of that game's media for that exact region and kind (the image
// registry, src/assets/game-images/registry.json, added only with scripts/game-image-add.mjs)
// when one exists; otherwise as the neutral shell with its label recess left blank. Never a
// generated label, an IGDB cover or another region's artwork. docs/architecture/featured-shelf-hero.md
// lists the photographs and permissions still needed.

/** One featured game, as one regional release of it. */
export type FeaturedTitle = {
  /** The title as that region's release prints it. */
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
  /** The regional shell the lineup is shown in. */
  shell: Region;
  /**
   * The games from left to right, seven; the middle one is the display's focal point. On
   * smaller screens the outermost leave first: five on a tablet, three on a phone.
   */
  titles: readonly FeaturedTitle[];
};

/** The catalog region code each regional shell stands for. */
export const SHELL_REGION_CODE: Readonly<Record<Region, string>> = { "NTSC-U": "ntsc-uc", PAL: "pal", "NTSC-J": "ntsc-j" };

type LineupConfig = {
  platform: string;
  imageKind: ImageKind;
  kind: MediaKind;
  /** The shell shown when the collector has no dominant region. */
  fallback: Region;
  /** For each regional shell: the games, as that region's releases, left to right. */
  byShell: Readonly<Record<Region, readonly { title: string; game: string }[]>>;
};

/**
 * The visual pilot. The same games in each region, with the title that region's cartridge
 * prints. Chrono Trigger had no PAL release, so the PAL display has Secret of Mana in its place
 * rather than a cartridge that never existed. The default is North American. (Japanese
 * cartridges are drawn in the rounded Super Famicom shell, which PAL cartridges share.)
 */
const SNES: LineupConfig = {
  platform: "snes",
  imageKind: "cartridge",
  kind: "snes-cart",
  fallback: "NTSC-U",
  byShell: {
    "NTSC-U": [
      { title: "Chrono Trigger", game: "chrono-trigger" },
      { title: "Donkey Kong Country", game: "donkey-kong-country" },
      { title: "The Legend of Zelda: A Link to the Past", game: "the-legend-of-zelda-a-link-to-the-past" },
      { title: "Super Metroid", game: "super-metroid" },
      { title: "Super Mario World", game: "super-mario-world" },
      { title: "Street Fighter II: The World Warrior", game: "street-fighter-ii-the-world-warrior" },
      { title: "Star Fox", game: "star-fox" },
    ],
    PAL: [
      { title: "Secret of Mana", game: "secret-of-mana" },
      { title: "Donkey Kong Country", game: "donkey-kong-country" },
      { title: "The Legend of Zelda: A Link to the Past", game: "the-legend-of-zelda-a-link-to-the-past" },
      { title: "Super Metroid", game: "super-metroid" },
      { title: "Super Mario World", game: "super-mario-world" },
      { title: "Street Fighter II", game: "street-fighter-ii-the-world-warrior" },
      { title: "Starwing", game: "star-fox" },
    ],
    "NTSC-J": [
      { title: "Chrono Trigger", game: "chrono-trigger" },
      { title: "Super Donkey Kong", game: "donkey-kong-country" },
      { title: "Zelda no Densetsu: Kamigami no Triforce", game: "the-legend-of-zelda-a-link-to-the-past" },
      { title: "Super Metroid", game: "super-metroid" },
      { title: "Super Mario World", game: "super-mario-world" },
      { title: "Street Fighter II", game: "street-fighter-ii-the-world-warrior" },
      { title: "Star Fox", game: "star-fox" },
    ],
  },
};

/** Platforms with a lineup. The others keep the system header until theirs is reviewed. */
const LINEUPS: Readonly<Record<string, LineupConfig>> = { snes: SNES };

const SHELLS = Object.keys(SHELL_REGION_CODE) as Region[];

/**
 * The collector's dominant region among the regional shells: the one strictly more of their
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

function lineupIn(config: LineupConfig, shell: Region): FeaturedLineup {
  return {
    platform: config.platform,
    imageKind: config.imageKind,
    shell,
    titles: config.byShell[shell].map((t) => ({ ...t, region: SHELL_REGION_CODE[shell], media: { kind: config.kind, region: shell } })),
  };
}

/**
 * The platform's featured lineup, in the collector's dominant region's shell (or the platform's
 * default without one), or null when the platform has none yet.
 */
export function featuredLineup(platform: string, regionCounts: Readonly<Record<string, number>> = {}): FeaturedLineup | null {
  if (!Object.hasOwn(LINEUPS, platform)) return null;
  const config = LINEUPS[platform]!;
  return lineupIn(config, dominantShellRegion(regionCounts) ?? config.fallback);
}

/** Every lineup in every regional shell, for the checks and the asset manifest. */
export function allFeaturedLineups(): readonly FeaturedLineup[] {
  return Object.values(LINEUPS).flatMap((config) => SHELLS.map((shell) => lineupIn(config, shell)));
}
