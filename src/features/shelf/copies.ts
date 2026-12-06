// One of the collector's copies (what get_my_collection returns, M6b and M12a) as an item
// on their shelf. Pure, with no "@/" imports, so `npm run shelf:test` can load it; the
// collection's own wording (src/features/collection/details.ts) is passed in.
//
// Nothing missing is filled in: a copy without a recorded region, completeness,
// condition or format shows that as not recorded, and is drawn as a neutral placeholder
// when its shell isn't decided (see physicalMedia below).

import type { PickerRelease, ReleasePicker } from "../catalog/types";
import type { CollectionEntry, CopyClaim, CopyRelease, CopyStatus } from "../collection/types";
import type { CaseVariant, ConsoleKind, DrawnMedia, MediaKind, ShelfItem } from "./browse";

// ---------------------------------------------------------------------------
// Consoles and shells
// ---------------------------------------------------------------------------
//
// A shell is chosen only when the catalog's own record decides it: the release's media
// format, or the platform with the recorded region where the catalog's generic
// `rom-cartridge` format says "the platform identifies the physical shape, which differs
// by system and region" (M1 reference seed). Anything else (a format with no artwork, a
// region whose shell differs from the art, or no region at all where it matters) gets
// the neutral placeholder: never a guessed shell.

/** The catalog's platform slugs (M1 reference seed) with console art. */
const CONSOLES: Record<string, ConsoleKind> = {
  snes: "snes",
  nes: "nes",
  "nintendo-64": "n64",
  "game-boy": "gameboy",
  "mega-drive": "megadrive",
  playstation: "playstation",
  "sega-saturn": "saturn",
  "game-boy-color": "gbc",
  "game-boy-advance": "gba",
  "playstation-2": "ps2",
  "playstation-3": "ps3",
  "playstation-4": "ps4",
  "playstation-5": "ps5",
  "playstation-portable": "psp",
  "playstation-vita": "vita",
  "nintendo-ds": "ds",
  "nintendo-3ds": "n3ds",
  wii: "wii",
  "wii-u": "wiiu",
  "nintendo-switch": "switch",
  gamecube: "gamecube",
  "virtual-boy": "virtualboy",
  "famicom-disk-system": "fds",
  "nintendo-64dd": "n64dd",
  "master-system": "mastersystem",
  "game-gear": "gamegear",
  "sega-32x": "sega32x",
  "mega-cd": "megacd",
  "sg-1000": "sg1000",
  dreamcast: "dreamcast",
  "atari-2600": "atari2600",
  "atari-5200": "atari5200",
  "atari-7800": "atari7800",
  "atari-jaguar": "jaguar",
  "atari-lynx": "lynx",
  xbox: "xbox",
  "xbox-360": "xbox360",
  "xbox-one": "xboxone",
  "xbox-series": "xboxseries",
  "pc-engine": "pcengine",
  "pc-engine-cd": "pcenginecd",
  supergrafx: "supergrafx",
  "pc-fx": "pcfx",
  "neo-geo-aes": "neogeoaes",
  "neo-geo-mvs": "neogeomvs",
  "neo-geo-cd": "neogeocd",
  "neo-geo-pocket": "ngp",
  "neo-geo-pocket-color": "ngpc",
  "3do": "threedo",
};

/** The console drawn for a platform, or null when there is no art for it. */
export function consoleFor(platform: string): ConsoleKind | null {
  return CONSOLES[platform] ?? null;
}

/** The shell a platform's shelf is framed for, so its items share a baseline. */
const FRAMES: Record<string, MediaKind> = {
  snes: "snes-cart",
  nes: "nes-cart",
  "nintendo-64": "n64-cart",
  "game-boy": "gb-cart",
  "game-boy-advance": "gba-cart",
  "mega-drive": "md-cart",
  "pc-engine": "hucard",
  supergrafx: "hucard",
  playstation: "ps1-case",
  "sega-saturn": "saturn-case",
  "playstation-2": "ps2-case",
  xbox: "xbox-case",
  "xbox-360": "x360-case",
  gamecube: "gc-case",
  wii: "wii-case",
  "wii-u": "wiiu-case",
  "playstation-3": "ps3-case",
  "playstation-4": "ps4-case",
  "playstation-5": "ps5-case",
  "xbox-one": "xone-case",
  "xbox-series": "xseries-case",
  // V3.4: the CD jewel cases.
  dreamcast: "dc-case",
  "mega-cd": "jewel-case",
  "pc-engine-cd": "jewel-case",
  "pc-fx": "jewel-case",
  "neo-geo-cd": "jewel-case",
  "3do": "jewel-case",
  "cd-i": "jewel-case",
  "atari-jaguar-cd": "jewel-case",
  // V3.5: the handheld retail cases and the retro handheld cartridges.
  "nintendo-ds": "ds-case",
  "nintendo-3ds": "3ds-case",
  "playstation-portable": "psp-case",
  "playstation-vita": "vita-case",
  "nintendo-switch": "switch-case",
  "nintendo-switch-2": "switch2-case",
  "game-boy-color": "gbc-cart",
  "game-gear": "gg-cart",
  "atari-lynx": "lynx-cart",
  "neo-geo-pocket": "ngp-cart",
  "neo-geo-pocket-color": "ngpc-cart",
  wonderswan: "ws-cart",
  "wonderswan-color": "wsc-cart",
  // V3.6: the retro cartridges and the Famicom Disk System's disk card.
  "master-system": "sms-cart",
  "sega-32x": "32x-cart",
  "virtual-boy": "vb-cart",
  "famicom-disk-system": "fds-disk",
  "atari-2600": "2600-cart",
  "atari-5200": "5200-cart",
  "atari-7800": "7800-cart",
  "atari-jaguar": "jaguar-cart",
  "neo-geo-aes": "aes-cart",
  "neo-geo-mvs": "mvs-cart",
};

export function shelfFrame(platform: string): MediaKind | null {
  return FRAMES[platform] ?? null;
}

/** Region codes (M1 region_codes) that decide a shell. */
const NORTH_AMERICA = "ntsc-uc";
const JAPAN = "ntsc-j";
const PAL = "pal";

type Drawn = DrawnMedia;

/**
 * V3.1: platforms whose games were sold in a DVD-style keep case. A copy is drawn in it when
 * its format is the platform's own disc (or not recorded: the platform has no other retail
 * packaging in these regions) and its region is one the case is right for (`regions` null:
 * every region, recorded or not). The case stands for the platform's standard packaging;
 * a release's own case colour is never inferred from its region.
 */
const KEEP_CASES: Readonly<Record<string, { kind: MediaKind; formats: readonly string[]; regions: readonly string[] | null; variants?: readonly CaseVariant[] }>> = {
  // DVD-ROM and the early CD-ROM releases alike. Black is the standard case; blue (some later PAL releases, among others) only from verified packaging.
  "playstation-2": { kind: "ps2-case", formats: ["dvd-rom", "cd-rom"], regions: null, variants: ["blue"] },
  xbox: { kind: "xbox-case", formats: ["dvd-rom"], regions: null },
  "xbox-360": { kind: "x360-case", formats: ["dvd-rom"], regions: null },
  // North American and PAL copies. Japanese GameCube games came in their own, smaller package (a clear case in a
  // paperboard sleeve, about 106 × 148 mm): V3.2b draws it as a kind of its own (JAPANESE_GAMECUBE below).
  gamecube: { kind: "gc-case", formats: ["gamecube-game-disc"], regions: [NORTH_AMERICA, PAL] },
  wii: { kind: "wii-case", formats: ["wii-optical-disc"], regions: null },
  "wii-u": { kind: "wiiu-case", formats: ["wii-u-optical-disc"], regions: null },
  // V3.3: the Blu-ray cases, in every region, for the platform's own disc (the catalog's platform_media_formats).
  "playstation-3": { kind: "ps3-case", formats: ["blu-ray-disc"], regions: null },
  "playstation-4": { kind: "ps4-case", formats: ["blu-ray-disc"], regions: null },
  "playstation-5": { kind: "ps5-case", formats: ["ultra-hd-blu-ray"], regions: null },
  "xbox-one": { kind: "xone-case", formats: ["blu-ray-disc"], regions: null },
  "xbox-series": { kind: "xseries-case", formats: ["ultra-hd-blu-ray"], regions: null },
};

/**
 * V3.4: platforms whose games came in a standard CD jewel case with no printed template of its
 * own, drawn in the generic jewel case: a copy of the platform's own disc (the catalog's
 * platform_media_formats), or of no recorded format, in the regions the case is right for
 * (`regions` null: every region, recorded or not). The case stands for the platform's
 * standard packaging, whatever the copy's completeness: never a claim that the copy has it.
 * A North American 3DO, CD-i or Jaguar CD jewel case often came inside a cardboard box; the case
 * itself is drawn. The Mega-CD's jewel case is the Japanese one; North American and PAL copies
 * came in a larger case with no model yet, so they (and copies of no known region) are drawn in the
 * generic jewel case as a representative visual model (approved fallback), not their regional
 * packaging. A release's own cover must still fit the jewel case's cover area, so a long-case scan
 * is refused, never cropped.
 */
const JEWEL_CASES: Readonly<Record<string, { format: string; regions: readonly string[] | null }>> = {
  "mega-cd": { format: "cd-rom", regions: null },
  "pc-engine-cd": { format: "cd-rom", regions: null },
  "pc-fx": { format: "cd-rom", regions: null },
  "neo-geo-cd": { format: "cd-rom", regions: null },
  "3do": { format: "cd-rom", regions: null },
  "cd-i": { format: "cd-i-disc", regions: null },
  "atari-jaguar-cd": { format: "jaguar-cd", regions: null },
};

/**
 * V3.5 (product decision): the handhelds whose copies are always drawn in the platform's retail case, never as the
 * bare card, cartridge or UMD inside it. The case is chosen whatever the copy records: its medium (the catalog's
 * platform_media_formats allows only the platform's own card or UMD), its completeness (loose, boxed or complete), its
 * condition, whether the collector owns the box, and its region (no regional case model exists yet; the DS's black
 * North American and Japanese case and the Switch's North American red banner are in the V6 backlog). It stands for the
 * platform's standard packaging and is never a claim that the copy has its case: the copy's completeness is unchanged.
 */
const HANDHELD_CASES: Readonly<Record<string, MediaKind>> = {
  "nintendo-ds": "ds-case",
  "nintendo-3ds": "3ds-case",
  "playstation-portable": "psp-case",
  "playstation-vita": "vita-case",
  "nintendo-switch": "switch-case",
  "nintendo-switch-2": "switch2-case",
};

/**
 * V3.5: the retro handhelds whose cartridge shell is the same in every region, by the catalog's generic
 * `rom-cartridge` format (M1 reference seed: their only physical format), or no recorded format.
 */
const HANDHELD_CARTRIDGES: Readonly<Record<string, MediaKind>> = {
  "game-gear": "gg-cart",
  "atari-lynx": "lynx-cart",
  "neo-geo-pocket": "ngp-cart",
  "neo-geo-pocket-color": "ngpc-cart",
  wonderswan: "ws-cart",
  "wonderswan-color": "wsc-cart",
};

/**
 * V3.6: the retro platforms whose cartridge shell is the same in every region, by the catalog's generic
 * `rom-cartridge` format (M1 reference seed: their only physical format) or the Neo Geo MVS's own (M5), or no recorded
 * format. Measured: the 32X's moulding is shared by every region, and the Virtual Boy's Japanese and North American
 * cartridges are identical.
 */
const RETRO_CARTRIDGES: Readonly<Record<string, { kind: MediaKind; format: string }>> = {
  "sega-32x": { kind: "32x-cart", format: "rom-cartridge" },
  "virtual-boy": { kind: "vb-cart", format: "rom-cartridge" },
  "atari-2600": { kind: "2600-cart", format: "rom-cartridge" },
  "atari-5200": { kind: "5200-cart", format: "rom-cartridge" },
  "atari-7800": { kind: "7800-cart", format: "rom-cartridge" },
  "atari-jaguar": { kind: "jaguar-cart", format: "rom-cartridge" },
  "neo-geo-aes": { kind: "aes-cart", format: "rom-cartridge" },
  "neo-geo-mvs": { kind: "mvs-cart", format: "neo-geo-mvs-cartridge" },
};

/** Platforms whose only physical format is the HuCard (M1 reference seed: platform_media_formats). */
const HUCARD_ONLY: ReadonlySet<string> = new Set(["pc-engine", "supergrafx"]);

/**
 * The shell a copy is drawn in, from its platform, its release's media format (null for
 * an unidentified copy or a release without one) and its region code (null: not known).
 * Null when the record doesn't decide it. `caseVariant` is a packaging variant known from the
 * release's verified packaging (the blue PlayStation 2 case, V3.5 the clear Game Boy Color
 * cartridge); nothing records one yet, so without it every shell is the platform's standard one.
 */
export function physicalMedia(platform: string, format: string | null, region: string | null, caseVariant: CaseVariant | null = null): Drawn | null {
  const generic = format === null || format === "rom-cartridge";
  // V3.5: always the retail case, whatever the format, completeness or region (HANDHELD_CASES).
  const handheldCase = Object.hasOwn(HANDHELD_CASES, platform) ? HANDHELD_CASES[platform]! : null;
  if (handheldCase) return { kind: handheldCase, region: "NTSC-U" };
  const handheldCartridge = Object.hasOwn(HANDHELD_CARTRIDGES, platform) ? HANDHELD_CARTRIDGES[platform]! : null;
  if (handheldCartridge) return generic ? { kind: handheldCartridge, region: "NTSC-U" } : null;
  const retroCartridge = Object.hasOwn(RETRO_CARTRIDGES, platform) ? RETRO_CARTRIDGES[platform]! : null;
  if (retroCartridge) return format === null || format === retroCartridge.format ? { kind: retroCartridge.kind, region: "NTSC-U" } : null;
  // V3.6: the Famicom Disk System's disk card (its only format), sold in Japan only.
  if (platform === "famicom-disk-system") return format === null || format === "famicom-disk-card" ? { kind: "fds-disk", region: "NTSC-J" } : null;
  // V3.2b: a Japanese GameCube copy (its own disc, or no recorded format) in the Japanese package.
  if (platform === "gamecube" && region === JAPAN && (format === null || format === "gamecube-game-disc")) return { kind: "gc-jp-case", region: "NTSC-J" };
  // V3.2b (approved): on a platform whose only physical format is the HuCard (the catalog's platform_media_formats
  // allows `hucard` alone on both), a copy without a recorded format is a HuCard too. Any other recorded format is
  // never overridden; CD releases are the separate PC Engine CD-ROM² platform.
  if (HUCARD_ONLY.has(platform)) return format === null || format === "hucard" ? { kind: "hucard", region: "NTSC-J" } : null;
  const keepCase = Object.hasOwn(KEEP_CASES, platform) ? KEEP_CASES[platform]! : null;
  if (keepCase) {
    if (format !== null && !keepCase.formats.includes(format)) return null;
    if (keepCase.regions && (region === null || !keepCase.regions.includes(region))) return null;
    const variant = caseVariant && keepCase.variants?.includes(caseVariant) ? caseVariant : null;
    return variant ? { kind: keepCase.kind, region: "NTSC-U", variant } : { kind: keepCase.kind, region: "NTSC-U" };
  }
  const jewelCase = Object.hasOwn(JEWEL_CASES, platform) ? JEWEL_CASES[platform]! : null;
  if (jewelCase) {
    if (format !== null && format !== jewelCase.format) return null;
    if (jewelCase.regions && (region === null || !jewelCase.regions.includes(region))) return null;
    return { kind: "jewel-case", region: "NTSC-U" };
  }
  switch (platform) {
    case "snes":
      // M11b-1b records the two shells as formats; the generic cartridge follows the region.
      if (format === "snes-game-pak-na") return { kind: "snes-cart", region: "NTSC-U" };
      if (format === "snes-cartridge-jp-pal") return { kind: "snes-cart", region: region === JAPAN ? "NTSC-J" : "PAL" };
      if (!generic) return null;
      if (region === NORTH_AMERICA) return { kind: "snes-cart", region: "NTSC-U" };
      if (region === PAL) return { kind: "snes-cart", region: "PAL" };
      if (region === JAPAN) return { kind: "snes-cart", region: "NTSC-J" };
      return null;
    case "nes":
      // The 72-pin NES Game Pak; V3.2b: the 60-pin Famicom cartridge, a different shell, for a copy
      // recorded as one or a Japanese generic cartridge. No recorded region: the placeholder.
      if (format === "nes-game-pak") return { kind: "nes-cart", region: "NTSC-U" };
      if (format === "famicom-cartridge") return { kind: "famicom-cart", region: "NTSC-J" };
      if (!generic) return null;
      if (region === NORTH_AMERICA || region === PAL) return { kind: "nes-cart", region: "NTSC-U" };
      if (region === JAPAN) return { kind: "famicom-cart", region: "NTSC-J" };
      return null;
    case "nintendo-64":
      // One cartridge shell in every region.
      return generic ? { kind: "n64-cart", region: "NTSC-U" } : null;
    case "master-system":
      // V3.6: the export cartridge, North American and PAL. The Japanese Mark III and Master System cartridge is a
      // different shell (the platform's note: not interchangeable) with no model yet, and a Sega Card is never drawn as a
      // cartridge. V3.6 (approved): a copy, release or wish of no known region is drawn in the standard export cartridge
      // as the platform's representative model, never a claim about its region or format; any other recorded region
      // (Japanese, Korean) keeps the placeholder.
      if (!generic) return null;
      return region === null || region === NORTH_AMERICA || region === PAL ? { kind: "sms-cart", region: "NTSC-U" } : null;
    case "game-boy":
      return format === null || format === "game-boy-game-pak" ? { kind: "gb-cart", region: "NTSC-U" } : null;
    case "game-boy-color":
      // V3.5: the Game Boy Game Pak shell. Black (the dual-mode cartridge's colour) is the standard; the clear Game Boy
      // Color-only cartridge only from verified packaging (`caseVariant`), never from the title or the region.
      if (format !== null && format !== "game-boy-game-pak") return null;
      return caseVariant === "clear" ? { kind: "gbc-cart", region: "NTSC-U", variant: "clear" } : { kind: "gbc-cart", region: "NTSC-U" };
    case "game-boy-advance":
      // One cartridge shell in every region.
      return format === null || format === "gba-game-pak" ? { kind: "gba-cart", region: "NTSC-U" } : null;
    case "mega-drive":
      // The Genesis and PAL shell; V3.2: the Japanese cartridge, a different and larger shell. A
      // copy of no recorded region stays the placeholder: the two shells differ.
      if (!generic) return null;
      if (region === NORTH_AMERICA || region === PAL) return { kind: "md-cart", region: "NTSC-U" };
      if (region === JAPAN) return { kind: "md-jp-cart", region: "NTSC-J" };
      return null;
    // The PC Engine and the SuperGrafx (HuCards; TurboChips in North America are the same card) are
    // decided above, by HUCARD_ONLY.
    case "playstation":
      return format === null || format === "cd-rom" ? { kind: "ps1-case", region: "NTSC-U" } : null;
    case "sega-saturn":
      // The Japanese and PAL jewel case; V3.2: North American copies came in a long case of their
      // own. A copy of no recorded region stays the placeholder: the cases differ.
      if (format !== null && format !== "cd-rom") return null;
      if (region === JAPAN || region === PAL) return { kind: "saturn-case", region: "NTSC-J" };
      if (region === NORTH_AMERICA) return { kind: "saturn-long-case", region: "NTSC-U" };
      return null;
    case "dreamcast":
      // V3.4: the same jewel case everywhere, with each region's standard printed insert; a copy of no known region
      // (or one with no template of its own) in the generic jewel case, since only the print differs.
      if (format !== null && format !== "gd-rom") return null;
      if (region === JAPAN) return { kind: "dc-case", region: "NTSC-J" };
      if (region === PAL) return { kind: "dc-case", region: "PAL" };
      if (region === NORTH_AMERICA) return { kind: "dc-case", region: "NTSC-U" };
      return { kind: "jewel-case", region: "NTSC-U" };
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// A game's catalog releases
// ---------------------------------------------------------------------------

/** The shell a catalog release is drawn in, by the same rules as a copy; null when not decided. */
export function releaseMedia(release: Pick<PickerRelease, "platform" | "format" | "region">) {
  return physicalMedia(release.platform.slug, release.format?.code ?? null, release.region.code === "unknown" ? null : release.region.code);
}

/**
 * A game's published releases for its page, from the release picker read with nothing
 * selected: grouped by platform (the catalog's platform order, each release kept on its
 * own, never merged), the regions it was released in, and the release the page's hero
 * is drawn from: the first one whose shell is decided, or none.
 */
export function gameOverview(picker: Pick<ReleasePicker, "platforms" | "regions" | "releases">) {
  const listed = new Set(picker.platforms.map((p) => p.slug));
  const groups = [
    ...picker.platforms.map((platform) => ({ platform, releases: picker.releases.filter((r) => r.platform.slug === platform.slug) })),
    // A release on a platform the summary didn't list still gets shown.
    ...[...new Set(picker.releases.filter((r) => !listed.has(r.platform.slug)).map((r) => r.platform.slug))].map((slug) => {
      const releases = picker.releases.filter((r) => r.platform.slug === slug);
      return { platform: { ...releases[0].platform, releaseCount: releases.length }, releases };
    }),
  ].filter((group) => group.releases.length > 0);
  const heroRelease = picker.releases.find((r) => releaseMedia(r) !== null) ?? null;
  return {
    groups,
    // M14a: every platform the catalog publishes the game on, with or without a verified
    // release on it (a game whose physical existence was confirmed before any release was
    // catalogued), then any platform only a release names.
    platforms: [...picker.platforms, ...groups.map((g) => g.platform).filter((p) => !listed.has(p.slug))],
    regions: picker.regions.filter((r) => r.code !== "unknown" && r.releaseCount > 0),
    releaseCount: picker.releases.length,
    hero: heroRelease ? { release: heroRelease, media: releaseMedia(heroRelease)! } : null,
  };
}

// ---------------------------------------------------------------------------
// Copies
// ---------------------------------------------------------------------------

export type CopyLabels = {
  completeness: (value: string | null) => string;
  condition: (value: string | null) => string;
  status: (status: CopyStatus) => string | null;
  releaseLine: (release: CopyRelease) => string;
  claimLine: (claim: CopyClaim) => string;
};

/** Short names for the filter chips, in the database's completeness values. */
const COMPLETENESS_SHORT: Record<string, string> = { loose: "Loose", incomplete: "Incomplete", complete: "CIB", sealed: "Sealed" };

/** Best first, as in the collection's condition scale. */
const CONDITION_ORDER = ["mint", "near_mint", "very_good", "good", "fair", "poor"];

/**
 * The region a copy records: its release's, or what an unidentified or private copy claims.
 * Null when it isn't known.
 */
export function regionOf(entry: CollectionEntry) {
  const region = entry.release?.region ?? entry.claim?.region ?? null;
  if (!region || region.code === "unknown") return null;
  return { code: region.code, label: region.label ?? region.code.toUpperCase() };
}

/**
 * UX-7: the original shell a copy is drawn in, wherever it is drawn (shelves, the list, its
 * page): its platform, its release's format and its recorded region decide it; null (the
 * neutral placeholder) when they don't.
 */
export function copyMedia(entry: Pick<CollectionEntry, "release" | "claim">) {
  const platform = entry.release?.platform ?? entry.claim?.platform ?? null;
  if (!platform) return null;
  const region = entry.release?.region ?? entry.claim?.region ?? null;
  return physicalMedia(platform.slug, entry.release?.format?.code ?? null, region && region.code !== "unknown" ? region.code : null);
}

/** The platform a copy is on: its release's, or what an unidentified copy claims. */
export function copyPlatform(entry: CollectionEntry) {
  return entry.release?.platform ?? entry.claim?.platform ?? null;
}

export function copyItem(
  entry: CollectionEntry,
  {
    labels,
    preservedTitle = null,
    copyNumber = null,
  }: { labels: CopyLabels; preservedTitle?: string | null; copyNumber?: { number: number; total: number } | null },
): ShelfItem {
  const platform = copyPlatform(entry);
  const region = regionOf(entry);
  const format = entry.release?.format ?? null;
  const overall = entry.conditions.overall;
  const rank = overall ? CONDITION_ORDER.indexOf(overall) : -1;
  const identity = entry.release ? labels.releaseLine(entry.release) : entry.claim ? labels.claimLine(entry.claim) : "";
  // M19: a private game's copy: the owner's own title, never a catalog record.
  const privateGame = entry.identity === "private" && entry.private_game !== null;
  return {
    key: entry.id,
    href: `/collection/${entry.id}`,
    // A preserved copy's game may no longer be readable; its owner's own record of the title is used then.
    title: entry.game?.title ?? (privateGame ? entry.private_game!.title : null) ?? preservedTitle ?? "Title not available",
    media: platform ? physicalMedia(platform.slug, format?.code ?? null, region?.code ?? null) : null,
    // The same game gets the same placeholder label on every copy.
    labelSeed: entry.game?.id ?? entry.id,
    favorite: false,
    region: region?.label ?? null,
    completeness: entry.completeness
      ? { value: entry.completeness, label: labels.completeness(entry.completeness), short: COMPLETENESS_SHORT[entry.completeness] ?? labels.completeness(entry.completeness) }
      : null,
    condition: rank >= 0 ? { label: labels.condition(overall), rank } : null,
    acquired: entry.acquired_on,
    added: entry.added_at,
    year: null,
    details: [identity, copyNumber ? `Copy ${copyNumber.number} of ${copyNumber.total}` : null].filter(Boolean).join(" · "),
    // A private copy is marked as private instead (privateGame).
    note: privateGame ? null : labels.status(entry.status),
    format: format?.name ?? null,
    platformName: platform?.name ?? null,
    edition: entry.release?.edition_name ?? entry.claim?.edition_name ?? null,
    privateGame,
  };
}
