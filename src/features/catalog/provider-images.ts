/** M18a: an IGDB image as the catalog keeps it: its id (which builds its address) and its size. */
export type ProviderImage = { imageId: string; width: number | null; height: number | null };

/** IGDB's image sizes the app uses: the only sizes its image route serves. */
export const IGDB_IMAGE_SIZES = ["cover_big", "cover_big_2x", "screenshot_big", "720p", "1080p"] as const;
export type IgdbImageSize = (typeof IGDB_IMAGE_SIZES)[number];

/**
 * The largest IGDB size of a cover that isn't upscaled from its original. IGDB's 720p and 1080p
 * fit the image to that height and do upscale a smaller original (a 710 × 947 cover comes back
 * 810 × 1080 at 1080p), so a size is used only when the original is at least that tall.
 */
export function coverSize(image: ProviderImage): IgdbImageSize {
  const height = image.height ?? 0;
  const width = image.width ?? 0;
  if (height >= 1080) return "1080p";
  if (height >= 720) return "720p";
  if (width >= 528) return "cover_big_2x";
  return "cover_big";
}

/**
 * Our platform slugs to IGDB platform ids: the same map as scripts/lib/igdb-match.mjs
 * (scripts/igdb.test.mjs checks they agree), checked against IGDB by `node scripts/igdb.mjs platforms`.
 */
export const IGDB_PLATFORM_IDS: Readonly<Record<string, number>> = {
  nes: 18,
  snes: 19,
  "mega-drive": 29,
  "game-boy": 33,
  "game-boy-color": 22,
  "game-boy-advance": 24,
  "nintendo-64": 4,
  playstation: 7,
  "playstation-2": 8,
  "sega-saturn": 32,
};

/**
 * IGDB's regional platforms that are the same console as one of ours, approved for the cover rule:
 * the Super Famicom (58) is our SNES (product owner, 2026-12-01). Taken from the matcher's
 * REGIONAL_PLATFORM_IDS (scripts/igdb.test.mjs checks every entry here is one there), but only
 * where approved for display: the Family Computer (99) is not yet.
 */
export const IGDB_REGIONAL_COVER_PLATFORM_IDS: Readonly<Record<string, readonly number[]>> = {
  snes: [58],
};

/**
 * Whether IGDB's game-level cover may stand for the game on this platform: only when IGDB lists
 * the game on it, or on an approved regional name for the same console. Never the SNES cover on
 * the GBA page: where IGDB doesn't list the platform, the page keeps its honest fallback. Even
 * then the cover is general game artwork, not verified for a platform, region or edition (a Super
 * Famicom cover is not a PAL or North American box), and is captioned so.
 */
export function coverFitsPlatform(platformIds: readonly number[], platformSlug: string | null) {
  if (!platformSlug) return false;
  const id = IGDB_PLATFORM_IDS[platformSlug];
  if (id === undefined) return false;
  return [id, ...(IGDB_REGIONAL_COVER_PLATFORM_IDS[platformSlug] ?? [])].some((p) => platformIds.includes(p));
}

/**
 * An IGDB image's address in the app: its own route, which serves it only while it is authorized
 * (src/app/media/igdb/[size]/[image]/route.ts). Render it with `unoptimized`: the image optimizer
 * would keep a copy on disk, and is not allowed to fetch IGDB at all (next.config.ts).
 */
export function igdbImageUrl(image: ProviderImage, size: IgdbImageSize) {
  return `/media/igdb/${size}/${image.imageId}.jpg`;
}
