/**
 * V1.4: a logo's width on the card, in container units, so every logo covers about the same
 * area whatever its shape: a wide wordmark and a stacked emblem carry the same weight, within
 * the logo box (44 × 17 cqw). The product owner's V1.3 review took every logo 10% smaller.
 *
 * V1.5: a few logos still read lighter or heavier than the rest at the same area (thin strokes,
 * a small emblem over tiny letters, a second line of text), so each platform can carry its own
 * optical factor on top of the shared scale. Shapes are never changed, only the size.
 */
export const LOGO_SCALE = 0.9;

/** Per-platform optical factors (1 = the shared size). */
export const LOGO_ADJUST: Record<string, number> = {
  "3do": 1.7, // a tall emblem over small letters
  snes: 1.1,
  nes: 1.1,
  "nintendo-switch": 1.1,
  "playstation-2": 1.12,
  "playstation-portable": 1.15, // hairline letters
  "playstation-3": 1.1, // the 2009 logo, sized with its PS2 and PSP family
  "neo-geo-pocket-color": 1.25, // the Neo Geo Pocket wordmark at least as large, with "COLOR" readable under it
};

/**
 * Logos whose colours sit too close to the card's dark background (dark blue, dark red, grey):
 * a faint light outline (globals.css, .glossy-logo-lift) keeps them legible without recolouring them.
 */
export const LOGO_LIFT = new Set(["nintendo-64", "game-boy", "game-boy-color", "sega-32x", "xbox-one"]);

/** The widest a logo may be, in cqw: inside the logo box's 50% of the card, clear of the console. */
const MAX_WIDTH = 46;

export function logoWidth(platform: string, { width, height }: { width: number; height: number }) {
  const ratio = width / height;
  const base = Math.min(44, Math.sqrt(360 * ratio), 17 * ratio);
  return Math.min(MAX_WIDTH, LOGO_SCALE * (LOGO_ADJUST[platform] ?? 1) * base).toFixed(2);
}
