// V1.3a: prepares the additional console illustrations from the owner's reference set
// (design-references/consoles, kept outside Git), the same way scripts/derive-collection-art.mjs
// prepares the ten approved consoles, plus one step those didn't need: removing fragments of
// neighbouring artwork.
//
// Each reference is an SVG wrapping one 1024 × 1024 PNG on a transparent background (no clip
// paths, masks, vectors or transforms), so the embedded PNG is the complete original. Steps,
// with derive-collection-art.mjs's parameters:
//   1. the embedded PNG, unmodified;
//   2. fragments removed: every separate piece (connected alpha > 24) smaller than 20% of the
//      largest is cleared; the object's own parts (a controller, a cable) are far larger;
//   3. faint specks dropped and the art's own soft edges kept (hardenAlpha 24 → 40);
//   4. cropped to the object with 3% padding on every side (the master, at source resolution);
//   5. fitted inside 720 × 720 without enlarging, lightly sharpened, transparent WebP q90.
// Nothing is recoloured, regenerated or reshaped, and the aspect ratio is the object's own.
//
//   node scripts/prepare-console-art.mjs <path to design-references> <masters folder>
//
// Writes src/assets/collection/consoles/<name>.webp and <masters>/<name>.png. Refuses to write
// over any of the ten approved consoles.
//
// INCOMPLETE lists the references whose hardware the original artwork itself cuts off (found by
// inspecting each at full resolution): cleanup can't make them complete, so no asset is written
// for them until a completed reference replaces the file in design-references/consoles.
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

const [source, masters] = process.argv.slice(2);
if (!source || !masters) {
  console.error("Usage: node scripts/prepare-console-art.mjs <path to design-references> <masters folder>");
  process.exit(1);
}

const OUT = join(import.meta.dirname, "..", "src", "assets", "collection", "consoles");
const SIZE = 1024;
const PAD = 0.03;
/** The approved consoles (derive-collection-art.mjs): never written here. */
const APPROVED = ["snes", "nes", "n64", "game-boy", "mega-drive", "playstation", "saturn", "game-boy-color", "game-boy-advance", "playstation-2"];

/** Hardware cut off in the original artwork (V1.3a review): skipped until completed. */
const INCOMPLETE = {
  "playstation-5": "stand and DualSense cut at the bottom and right",
  "sega-32x": "controller's left grip and the 32X cap's top cut",
  gamecube: "both controller grips cut at the bottom",
  xbox: "controller cut at the bottom and right",
  "atari-2600": "joystick base cut at the bottom",
  "atari-5200": "both keypad controllers cut at the bottom",
  "atari-7800": "joypad cut at the bottom and left",
  "atari-jaguar": "controller grips cut at the bottom",
  "nintendo-3ds": "lower body's bottom-left corner cut at the left; upper lid cut at the right",
  "playstation-3": "DualShock's right grip tip cut at the bottom",
};

/** Reference file → asset name. */
const CONSOLES = [
  ["PlayStation_3", "playstation-3"],
  ["PlayStation_4", "playstation-4"],
  ["PlayStation_5", "playstation-5"],
  ["PSP", "psp"],
  ["PS_Vita", "ps-vita"],
  ["Nintendo_DS", "nintendo-ds"],
  ["Nintendo_3DS", "nintendo-3ds"],
  ["Nintendo_GameCube", "gamecube"],
  ["Nintendo_Wii", "wii"],
  ["Nintendo_Wii_U", "wii-u"],
  ["Nintendo_Switch", "switch"],
  ["Nintendo_Switch_Lite", "switch-lite"],
  ["Sega_Master_System", "master-system"],
  ["Sega_32X", "sega-32x"],
  ["Sega_Dreamcast", "dreamcast"],
  ["Sega_Game_Gear", "game-gear"],
  ["Atari_2600", "atari-2600"],
  ["Atari_5200", "atari-5200"],
  ["Atari_7800", "atari-7800"],
  ["Atari_Jaguar", "atari-jaguar"],
  ["Atari_Lynx", "atari-lynx"],
  ["Xbox_Original", "xbox"],
  ["Xbox_360", "xbox-360"],
  ["Xbox_One", "xbox-one"],
  ["Xbox_Series_S", "xbox-series-s"],
  ["Xbox_Series_X", "xbox-series-x"],
];

function readReference(file) {
  const svg = readFileSync(join(source, "consoles", `${file}.svg`), "utf8");
  const images = svg.match(/<image\b/g) ?? [];
  if (images.length !== 1 || /<(clipPath|mask|path)\b|transform="/.test(svg)) throw new Error(`${file}.svg is not one plain embedded image`);
  const match = /href="data:image\/png;base64,([^"]+)"/.exec(svg);
  if (!match) throw new Error(`${file}.svg has no embedded PNG`);
  return Buffer.from(match[1], "base64");
}

async function rgba(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== SIZE || info.height !== SIZE) throw new Error("expected a 1024 × 1024 reference");
  return data;
}

const raw = (data) => sharp(data, { raw: { width: SIZE, height: SIZE, channels: 4 } });

/** Clears every separate piece smaller than `share` of the largest. Returns what was cleared. */
function removeFragments(data, share) {
  const label = new Int32Array(SIZE * SIZE).fill(-1);
  const pieces = [];
  for (let s = 0; s < SIZE * SIZE; s++) {
    if (data[s * 4 + 3] <= 24 || label[s] >= 0) continue;
    const id = pieces.length;
    const pixels = [s];
    label[s] = id;
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      const x = p % SIZE, y = (p - x) / SIZE;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
          const q = ny * SIZE + nx;
          if (data[q * 4 + 3] > 24 && label[q] < 0) {
            label[q] = id;
            pixels.push(q);
          }
        }
    }
    pieces.push(pixels);
  }
  const largest = Math.max(...pieces.map((p) => p.length));
  const cleared = [];
  for (const pixels of pieces) {
    if (pixels.length >= share * largest) continue;
    for (const p of pixels) data[p * 4 + 3] = 0;
    // The fragment's faint halo (alpha 1..24) next to it goes too.
    for (const p of pixels) {
      const x = p % SIZE, y = (p - x) / SIZE;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
          const q = ny * SIZE + nx;
          if (data[q * 4 + 3] <= 24) data[q * 4 + 3] = 0;
        }
    }
    cleared.push(pixels.length);
  }
  return cleared;
}

/** Hard silhouette: faint specks go, the edge keeps its antialias (as derive-collection-art.mjs). */
function hardenAlpha(data, low, high) {
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    data[i] = a <= low ? 0 : a >= high ? 255 : Math.round(((a - low) / (high - low)) * 255);
  }
}

function bbox(data, threshold) {
  let x0 = SIZE, y0 = SIZE, x1 = -1, y1 = -1;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      if (data[(y * SIZE + x) * 4 + 3] > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

async function frame(data, box) {
  const pad = Math.round(Math.max(box.width, box.height) * PAD);
  const cropped = await raw(data).extract(box).png().toBuffer();
  return sharp(cropped).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}

async function write(buffer, target, fit) {
  await sharp(buffer)
    .resize({ width: fit, height: fit, fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
    .sharpen({ sigma: fit > 600 ? 0.6 : 0.8, m1: 0.6, m2: 1.4 })
    .webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toFile(target);
  const { width, height } = await sharp(target).metadata();
  return { width, height, kb: Math.round(statSync(target).size / 1024) };
}

mkdirSync(masters, { recursive: true });
for (const [file, name] of CONSOLES) {
  if (APPROVED.includes(name)) throw new Error(`Refusing: ${name} is an approved console`);
  if (INCOMPLETE[name]) {
    console.log(`consoles/${name}.webp\tSKIPPED, incomplete: ${INCOMPLETE[name]}`);
    continue;
  }
  const target = join(OUT, `${name}.webp`);
  const data = await rgba(readReference(file));
  const cleared = removeFragments(data, 0.2);
  hardenAlpha(data, 24, 40);
  const box = bbox(data, 24);
  const framed = await frame(data, box);
  await sharp(framed).png({ compressionLevel: 9 }).toFile(join(masters, `${name}.png`));
  const master = await sharp(framed).metadata();
  const out = await write(framed, target, 720);
  const note = cleared.length ? `\tfragments removed: ${cleared.map((n) => `${n} px`).join(", ")}` : "";
  console.log(`consoles/${name}.webp\t${out.width}x${out.height}\t${out.kb} KB\tmaster ${master.width}x${master.height}${note}${existsSync(target) ? "" : "\tMISSING"}`);
}
