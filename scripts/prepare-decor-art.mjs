// V4.1b: prepares the decorative room objects (src/assets/decor) from the owner's generated
// PNGs (kept outside Git, in design-references/decorations). Their file names don't matter:
// each source is listed below by the object it shows, identified by inspection.
//
// The sources have a real alpha channel, with three defects (measured per image):
//   - the object itself is 98-99% opaque (alpha 250-254), so the wall shows through it;
//   - matting residue at alpha 1-63 around the object: the glow the box stack was rendered in,
//     coloured specks, and patches between the plant's leaves, all with the original backdrop's
//     colour (orange, red, violet);
//   - a one or two pixel antialiased edge (alpha 64-244) carrying that backdrop's colour, seen as
//     a red or yellow fringe on a dark wall.
// Steps:
//   1. the PNG, unmodified (never written to);
//   2. alpha re-ramped: below `floor` (per image) it becomes 0, from 245 up it becomes 255, and
//      in between it is stretched linearly, so the edge stays soft and the residue is gone;
//   3. specks removed: every separate piece (8-connected, alpha > 0) smaller than 0.15% of the
//      largest is cleared; a plant's leaves are joined to it by stems and far larger;
//   4. the edge decontaminated: a partly transparent pixel takes the mean colour of the fully
//      opaque pixels within 3 px, so it carries the object's colour, not the backdrop's. The
//      object's own pixels (its orange and violet rim lights) are not touched;
//   5. cropped to the object with 2% padding (the master, at source resolution);
//   6. fitted inside the asset's box (twice its largest size in a header) without enlarging,
//      transparent WebP q88 with lossless alpha.
// Nothing is recoloured, regenerated, reshaped or stretched, and no shadow or light is baked in:
// those are CSS layers (globals.css, "V4.1b collector room").
//
//   node scripts/prepare-decor-art.mjs <decorations folder> <masters folder>
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

const [source, masters] = process.argv.slice(2);
if (!source || !masters) {
  console.error("Usage: node scripts/prepare-decor-art.mjs <decorations folder> <masters folder>");
  process.exit(1);
}

const OUT = join(import.meta.dirname, "..", "src", "assets", "decor");

/** Each asset: its source (by what it shows), the residue floor, and its box (width × height). */
const ASSETS = [
  { name: "decor-plant-trailing", file: "decor-plant-trailing.png", floor: 64, box: [520, 680] },
  { name: "decor-desk-lamp", file: "decor-desk-lamp.png", floor: 48, box: [520, 560] },
  // Six upright comic books, the front one showing an original retro space hero.
  { name: "decor-comics-standing", file: "decor-books-standing.png", floor: 48, box: [440, 420] },
  { name: "decor-plant-small", file: "decor-plant-small.png", floor: 64, box: [320, 320] },
  { name: "decor-wall-frame", file: "decor-wall-frame.png", floor: 48, box: [400, 460] },
  // The pixel star lamp: an amber acrylic star on a black base.
  { name: "decor-pixel-lamp", file: "decor-pixel-lamp.png", floor: 56, box: [380, 360] },
  // Three stacked retro game boxes with original synthwave artwork; rendered in a violet and
  // orange glow, so its floor is the highest.
  { name: "decor-box-stack", file: "decor-box-stack..png", floor: 96, box: [600, 400] },
];

const HI = 245;
const PAD = 0.02;

async function prepare({ name, file, floor, box }) {
  const path = join(source, file);
  if (!existsSync(path)) throw new Error(`${file}: missing`);
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const n = w * h;
  const px = Buffer.from(data);

  // 2. Alpha re-ramped.
  for (let i = 0; i < n; i++) {
    const a = px[i * 4 + 3];
    px[i * 4 + 3] = a < floor ? 0 : a >= HI ? 255 : Math.round(((a - floor) / (HI - floor)) * 255);
  }

  // 3. Specks removed (8-connected pieces of alpha > 0).
  const label = new Int32Array(n).fill(-1);
  const sizes = [];
  const stack = new Int32Array(n);
  for (let start = 0; start < n; start++) {
    if (label[start] !== -1 || px[start * 4 + 3] === 0) continue;
    const id = sizes.length;
    let size = 0;
    let top = 0;
    stack[top++] = start;
    label[start] = id;
    while (top) {
      const i = stack[--top];
      size++;
      const x = i % w;
      const y = (i - x) / w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (label[j] === -1 && px[j * 4 + 3] > 0) {
            label[j] = id;
            stack[top++] = j;
          }
        }
      }
    }
    sizes.push(size);
  }
  const largest = Math.max(...sizes);
  const keep = sizes.map((s) => s >= largest * 0.0015);
  let cleared = 0;
  for (let i = 0; i < n; i++) {
    if (label[i] !== -1 && !keep[label[i]]) {
      px[i * 4 + 3] = 0;
      cleared++;
    }
  }

  // 4. Edge decontaminated from the opaque pixels nearby.
  const R = 3;
  const src = Buffer.from(px);
  let fixed = 0;
  for (let i = 0; i < n; i++) {
    const a = src[i * 4 + 3];
    if (a === 0 || a === 255) continue;
    const x = i % w;
    const y = (i - x) / w;
    let r = 0, g = 0, b = 0, c = 0;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = (ny * w + nx) * 4;
        if (src[j + 3] !== 255) continue;
        r += src[j]; g += src[j + 1]; b += src[j + 2]; c++;
      }
    }
    if (c) {
      px[i * 4] = Math.round(r / c);
      px[i * 4 + 1] = Math.round(g / c);
      px[i * 4 + 2] = Math.round(b / c);
      fixed++;
    }
  }
  // Fully transparent pixels carry no colour (nothing for a resize to bleed).
  for (let i = 0; i < n; i++) if (px[i * 4 + 3] === 0) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 0;

  // 5. Cropped to the object, with padding.
  let minx = w, miny = h, maxx = -1, maxy = -1;
  for (let i = 0; i < n; i++) {
    if (px[i * 4 + 3] === 0) continue;
    const x = i % w;
    const y = (i - x) / w;
    if (x < minx) minx = x;
    if (x > maxx) maxx = x;
    if (y < miny) miny = y;
    if (y > maxy) maxy = y;
  }
  const pw = Math.round((maxx - minx + 1) * PAD);
  const ph = Math.round((maxy - miny + 1) * PAD);
  const left = Math.max(0, minx - pw);
  const top = Math.max(0, miny - ph);
  const cw = Math.min(w, maxx + pw + 1) - left;
  const ch = Math.min(h, maxy + ph + 1) - top;
  const master = sharp(px, { raw: { width: w, height: h, channels: 4 } }).extract({ left, top, width: cw, height: ch });
  await master.clone().png().toFile(join(masters, `${name}.png`));

  // 6. The asset.
  const out = join(OUT, `${name}.webp`);
  const result = await master
    .clone()
    .resize({ width: box[0], height: box[1], fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toFile(out);
  console.log(
    `${name}: ${w}×${h} → crop ${cw}×${ch} → ${result.width}×${result.height} (${(result.size / 1024).toFixed(0)} KB); ` +
      `floor ${floor}, ${cleared} speck px cleared from ${sizes.length - keep.filter(Boolean).length} pieces, ${fixed} edge px decontaminated`,
  );
}

mkdirSync(OUT, { recursive: true });
mkdirSync(masters, { recursive: true });
for (const asset of ASSETS) await prepare(asset);
