/**
 * V1.5: how wide a count is, in em of the counter's font (Geist 500, tabular figures), so the
 * counter's CSS can tell whether the count fits beside the console before it is drawn:
 * globals.css ("7. Counter") compares these widths with the card's room (COUNTER_ROOM in
 * glossy-themes.ts) to keep a count on one line, wrap it, and show or drop the decorative icon.
 * Advance widths measured in the browser (~/.my-game-dex/ux/v16-chars.mjs); a character not
 * listed counts as the widest letter, and every width carries a 3% margin, so an estimate errs
 * wide, never narrow.
 */
const ADVANCE: Record<string, number> = {
  ",": 0.213,
  " ": 0.243,
  "·": 0.243,
  a: 0.564,
  b: 0.599,
  c: 0.554,
  d: 0.599,
  e: 0.567,
  f: 0.339,
  g: 0.598,
  h: 0.586,
  i: 0.24,
  j: 0.27,
  k: 0.564,
  l: 0.273,
  m: 0.869,
  n: 0.575,
  o: 0.579,
  p: 0.599,
  q: 0.599,
  r: 0.362,
  s: 0.528,
  t: 0.352,
  u: 0.586,
  v: 0.56,
  w: 0.829,
  x: 0.569,
  y: 0.553,
  z: 0.536,
  S: 0.654,
};
const DIGIT = 0.612;
const WIDEST = 0.87;
const MARGIN = 1.03;

/** The space before each part after the first: the " · " drawn by .glossy-counter-part. */
const SEPARATOR = 0.85;

function textEm(text: string) {
  let em = 0;
  for (const ch of text) em += /\d/.test(ch) ? DIGIT : (ADVANCE[ch] ?? WIDEST);
  return em * MARGIN;
}

/** The count's parts ("1,308 games · 1,500 copies" → two), the whole on one line and the widest part, in em. */
export function counterEm(count: string) {
  const parts = count.split(" · ");
  const widths = parts.map(textEm);
  return {
    parts,
    line: widths.reduce((sum, w) => sum + w, 0) + SEPARATOR * (parts.length - 1),
    part: Math.max(...widths),
  };
}
