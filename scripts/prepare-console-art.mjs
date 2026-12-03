// V1.3: prepares the additional console illustrations from the owner's reference sets (kept
// outside Git), the same way scripts/derive-collection-art.mjs prepares the ten approved
// consoles, plus one step those didn't need: removing fragments of neighbouring artwork.
//
// Two sources:
//   - ORIGINALS (V1.3a): design-references/consoles/<file>.svg, each an SVG wrapping one
//     1024 × 1024 PNG on a transparent background (no clip paths, masks, vectors or
//     transforms), so the embedded PNG is the complete original;
//   - COMPLETED (V1.3): PNGs on a transparent background in the owner's completed folder: the
//     reconstructed illustrations whose originals cut hardware off, and the illustrations of
//     platforms that had none. Their file names don't matter: each is listed by the hardware
//     it shows, identified by inspection.
// Steps, with derive-collection-art.mjs's parameters unless noted:
//   1. the PNG, unmodified;
//   2. fragments removed: every separate piece (connected alpha > 24) smaller than 20% of the
//      largest is cleared; the object's own parts (a controller, a cable) are far larger;
//   3. faint specks dropped and the art's own soft edges kept (hardenAlpha 24 → 40). Where a
//      completed image has a soft glow or shadow baked around the hardware, a higher threshold
//      (`alpha`, per image) drops it and keeps the hardware's own edge; the art itself is
//      fully opaque (alpha 251-254 in these files, made 255 here);
//   4. cropped to the object with 3% padding on every side (the master, at source resolution);
//   5. fitted inside 720 × 720 without enlarging, lightly sharpened, transparent WebP q90.
// Nothing is recoloured, regenerated or reshaped, and the aspect ratio is the object's own.
//
//   node scripts/prepare-console-art.mjs <design-references> <completed folder> <masters folder> [--only=<name>,...]
//
// --only prepares just the named assets (V1 final: the PS3 illustration, without rewriting the
// approved files).
//
// Writes src/assets/collection/consoles/<name>.webp and <masters>/<name>.png. Alternatives
// (another model of a platform that already has its illustration) go to <masters>/alternatives
// only. Refuses to write over any of the ten approved consoles.
//
// INCOMPLETE lists the references whose hardware the artwork itself cuts off (found by
// inspecting each at full resolution): cleanup can't make them complete, so no asset is written
// for them until a completed illustration replaces them. PlayStation 3 was the last (its V1.3a
// original cut the DualShock's right grip); the owner's restored illustration in COMPLETED
// replaced it in V1.
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

const [source, completed, masters, ...flags] = process.argv.slice(2);
const only = flags.find((f) => f.startsWith("--only="))?.slice("--only=".length).split(",");
if (!source || !completed || !masters) {
  console.error("Usage: node scripts/prepare-console-art.mjs <design-references> <completed folder> <masters folder>");
  process.exit(1);
}

const OUT = join(import.meta.dirname, "..", "src", "assets", "collection", "consoles");
const PAD = 0.03;
/** The approved consoles (derive-collection-art.mjs): never written here. */
const APPROVED = ["snes", "nes", "n64", "game-boy", "mega-drive", "playstation", "saturn", "game-boy-color", "game-boy-advance", "playstation-2"];

/** Hardware cut off in the artwork and not yet completed: skipped. */
const INCOMPLETE = {
  "playstation-3": "DualShock's right grip tip cut at the bottom (replaced by the restored illustration in COMPLETED)",
};

/** V1.3a: reference file → asset name. */
const ORIGINALS = [
  ["PlayStation_3", "playstation-3"],
  ["PlayStation_4", "playstation-4"],
  ["PSP", "psp"],
  ["PS_Vita", "ps-vita"],
  ["Nintendo_DS", "nintendo-ds"],
  ["Nintendo_Wii", "wii"],
  ["Nintendo_Wii_U", "wii-u"],
  ["Nintendo_Switch", "switch"],
  ["Nintendo_Switch_Lite", "switch-lite"],
  ["Sega_Master_System", "master-system"],
  ["Sega_Dreamcast", "dreamcast"],
  ["Sega_Game_Gear", "game-gear"],
  ["Atari_Lynx", "atari-lynx"],
  ["Xbox_360", "xbox-360"],
  ["Xbox_One", "xbox-one"],
  ["Xbox_Series_S", "xbox-series-s"],
  ["Xbox_Series_X", "xbox-series-x"],
];

/**
 * V1.3: completed file (relative to the completed folder) → asset name, what it is, and the
 * alpha threshold where the default would keep a baked-in glow or shadow.
 */
const COMPLETED = [
  // Reconstructed: the V1.3a illustrations whose hardware was cut off, now complete.
  ["Neon Purple GameCube Setup.png", "gamecube", "reconstructed"],
  ["restored/Atari 2600 Console and Joystick Render-1.png", "atari-2600", "reconstructed"],
  ["restored/Atari 5200 Console and Controllers.png", "atari-5200", "reconstructed", { alpha: [96, 160] }],
  ["restored/Atari Jaguar Console and Controller Render.png", "atari-jaguar", "reconstructed"],
  ["restored/Glossy Magenta Handheld Console Render.png", "nintendo-3ds", "reconstructed"],
  ["restored/Glossy Sega Mega Drive 32X Console Set.png", "sega-32x", "reconstructed"],
  ["restored/Neon Atari 7800 Console and Controller.png", "atari-7800", "reconstructed", { alpha: [128, 200] }],
  ["restored/Original Xbox Console and Controller.png", "xbox", "reconstructed"],
  ["restored/PS5 and DualSense on Glowing Stand.png", "playstation-5", "reconstructed"],
  // V1 final: the PS3 and DualShock 3, complete (the V1.3a original cut the right grip).
  ["restored/playstation-3.png", "playstation-3", "reconstructed"],
  // Newly generated: platforms that had no illustration.
  ["restored/Glossy Famicom and Disk System Render.png", "famicom-disk-system", "new"],
  ["restored/Nintendo 64 and 64DD Console Set.png", "nintendo-64dd", "new"],
  ["restored/virtual_boy.png", "virtual-boy", "new"],
  ["restored/SEGA SG-1000 Retro Console and Controller.png", "sg-1000", "new"],
  ["restored/sega_mega_drive_and_mega_cd.png", "mega-cd", "new"],
  ["restored/Neon PC Engine Console and Controller.png", "pc-engine", "new"],
  ["restored/Retro PC Engine CD-ROM² Console Set.png", "pc-engine-cd", "new"],
  ["restored/NEC SuperGrafx Retro Console and Controller.png", "supergrafx", "new"],
  ["restored/NEC PC‑FX Neon Console and Controller.png", "pc-fx", "new"],
  ["restored/neo_geo_aes.png", "neo-geo-aes", "new"],
  ["restored/NEO GEO MVS Arcade Console.png", "neo-geo-mvs", "new", { alpha: [200, 250] }],
  ["restored/Glossy Neo Geo CD Console and Controller.png", "neo-geo-cd", "new"],
  ["restored/SNK Neo Geo Pocket 3D Render.png", "neo-geo-pocket", "new"],
  ["restored/neo_geo_pocket_color.png", "neo-geo-pocket-color", "new"],
  ["restored/panasonic_3do_console_and_controller.png", "3do", "new"],
  // Alternatives: other models of platforms that keep their primary illustration.
  ["restored/_sega_nomad.png", "sega-nomad", "alternative", { alpha: [96, 160] }],
  ["restored/turbografx_16.png", "turbografx-16", "alternative"],
  ["restored/dsi.png", "nintendo-dsi", "alternative"],
  ["restored/nintendo_2ds.png", "nintendo-2ds", "alternative"],
  ["restored/game_boy_advance_sp.png", "game-boy-advance-sp", "alternative"],
];

function readOriginal(file) {
  const svg = readFileSync(join(source, "consoles", `${file}.svg`), "utf8");
  const images = svg.match(/<image\b/g) ?? [];
  if (images.length !== 1 || /<(clipPath|mask|path)\b|transform="/.test(svg)) throw new Error(`${file}.svg is not one plain embedded image`);
  const match = /href="data:image\/png;base64,([^"]+)"/.exec(svg);
  if (!match) throw new Error(`${file}.svg has no embedded PNG`);
  return Buffer.from(match[1], "base64");
}

async function rgba(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const raw = ({ data, width, height }) => sharp(data, { raw: { width, height, channels: 4 } });

/** Clears every separate piece smaller than `share` of the largest. Returns what was cleared. */
function removeFragments({ data, width, height }, share) {
  const label = new Int32Array(width * height).fill(-1);
  const pieces = [];
  for (let s = 0; s < width * height; s++) {
    if (data[s * 4 + 3] <= 24 || label[s] >= 0) continue;
    const id = pieces.length;
    const pixels = [s];
    label[s] = id;
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      const x = p % width, y = (p - x) / width;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const q = ny * width + nx;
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
      const x = p % width, y = (p - x) / width;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const q = ny * width + nx;
          if (data[q * 4 + 3] <= 24) data[q * 4 + 3] = 0;
        }
    }
    cleared.push(pixels.length);
  }
  return cleared;
}

/** Hard silhouette: faint specks (and baked glows below `low`) go, the edge keeps its antialias. */
function hardenAlpha({ data }, low, high) {
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    data[i] = a <= low ? 0 : a >= high ? 255 : Math.round(((a - low) / (high - low)) * 255);
  }
}

function bbox({ data, width, height }, threshold) {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

async function frame(image, box) {
  const pad = Math.round(Math.max(box.width, box.height) * PAD);
  const cropped = await raw(image).extract(box).png().toBuffer();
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

async function prepare(input, name, { kind = "original", alpha = [24, 40] } = {}) {
  if (APPROVED.includes(name)) throw new Error(`Refusing: ${name} is an approved console`);
  const image = await rgba(input);
  const cleared = removeFragments(image, 0.2);
  hardenAlpha(image, ...alpha);
  const box = bbox(image, 24);
  const touches = box.left === 0 || box.top === 0 || box.left + box.width === image.width || box.top + box.height === image.height;
  if (touches) throw new Error(`${name}: the hardware reaches the edge of the image, so it may be cut off`);
  const framed = await frame(image, box);
  const alternative = kind === "alternative";
  const dir = alternative ? join(masters, "alternatives") : masters;
  mkdirSync(dir, { recursive: true });
  await sharp(framed).png({ compressionLevel: 9 }).toFile(join(dir, `${name}.png`));
  const master = await sharp(framed).metadata();
  const target = join(alternative ? dir : OUT, `${name}.webp`);
  const out = await write(framed, target, 720);
  const notes = [kind, alpha[0] !== 24 ? `alpha ${alpha.join("→")}` : "", cleared.length ? `fragments removed: ${cleared.map((n) => `${n} px`).join(", ")}` : ""].filter(Boolean).join("; ");
  console.log(`${name.padEnd(22)}\t${out.width}x${out.height}\t${out.kb} KB\tmaster ${master.width}x${master.height}\t${notes}${existsSync(target) ? "" : "\tMISSING"}`);
}

mkdirSync(masters, { recursive: true });
for (const [file, name] of ORIGINALS) {
  if (only && !only.includes(name)) continue;
  if (INCOMPLETE[name]) {
    console.log(`${name.padEnd(22)}\tSKIPPED, incomplete: ${INCOMPLETE[name]}`);
    continue;
  }
  await prepare(readOriginal(file), name);
}
for (const [file, name, kind, options] of COMPLETED) if (!only || only.includes(name)) await prepare(join(completed, file), name, { kind, ...options });
