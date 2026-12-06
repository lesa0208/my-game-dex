// V3.1 to V3.4: prepares shells from the owner's photographic references (kept outside Git, in
// design-references/v3/<batch>): the DVD-style keep cases (batch "dvd-cases", V3.1), the
// regional variants (batch "regional-variants", V3.2), the Blu-ray cases (batch
// "blu-ray-cases", V3.3) and the CD jewel cases (batch "cd-cases", V3.4). Each reference is a front-view PNG on a transparent
// background; the shells are already photographic, so nothing is redrawn or recoloured:
//
// - the object is found as the rows and columns that are mostly solid (alpha >= 250, or the
//   reference's own `solid` threshold where its whole body is a little translucent, which is
//   then also where its body is made opaque), and
//   everything outside it (stray glow, coloured fringes left by the background removal) is
//   cleared;
// - inside it, faint haze (alpha < 24) is cleared, the near-opaque body (alpha >= 240) is made
//   fully opaque, and each soft edge pixel takes the colour of its nearest solid neighbour, so
//   no green, blue or magenta fringe survives on the antialiased rim;
// - the case is cropped to its own box, framed with the shared transparent padding (3% of the
//   larger side, as derive-collection-art.mjs), fitted into 600 px and written as WebP with
//   the same settings. Aspect ratio is kept; the cases are never stretched to one size.
//
// The artwork area (`cover`, in reference pixels) is measured by hand on zoomed corner crops and
// written to manifest.json as percentages of the final image, with the image size. For a case it
// runs from the hinge line and the top of the clear sleeve to the sleeve's inner right and bottom
// edges: the whole printed insert, including any band printed on it (Xbox 360, Wii, Wii U,
// GameCube, the Saturn's "SEGA SATURN" band), so a full cover scan covers that band instead of
// sitting under it. For a cartridge it is the whole label, including its printed header.
//
// V3.4: `erase` rectangles (reference pixels) are filled with the surrounding print's own colour
// before anything else: a title-specific mark printed on an otherwise standard template (the
// publisher's logo on the North American Dreamcast band), which a blank shell must not show.
//
//   node scripts/prepare-photo-shells.mjs <batch> <path to design-references/v3/<batch>> [model,model]
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

const [batch, source] = process.argv.slice(2);
if (!source || !["dvd-cases", "regional-variants", "blu-ray-cases", "cd-cases"].includes(batch)) {
  console.error("Usage: node scripts/prepare-photo-shells.mjs <dvd-cases | regional-variants | blu-ray-cases | cd-cases> <path to design-references/v3/<batch>> [model,model]");
  process.exit(1);
}

const OUT = join(import.meta.dirname, "..", "src", "assets", "collection");
/** Transparent padding around every object, as a share of its larger side (as derive-collection-art.mjs). */
const PAD = 0.03;
/** The longer side of every shell image. */
const FIT = 600;

/** [left, top, right, bottom] of the artwork area, in reference pixels, by batch. */
const BATCHES = {
  "dvd-cases": [
    { file: "Glossy Black Game Case.png", name: "ps2-black", cover: [63, 90, 983, 1400] },
    { file: "Glossy Blue Game Case on Transparent Background.png", name: "ps2-blue", cover: [211, 59, 1030, 1195] },
    { file: "Neon Green Empty Xbox Case.png", name: "xbox", cover: [56, 116, 982, 1406] },
    { file: "Translucent Lime-Green Xbox Game Case Template.png", name: "xbox-360", cover: [50, 50, 999, 1433] },
    { file: "Dark GameCube Case Front View.png", name: "gamecube", cover: [41, 64, 1005, 1416] },
    { file: "Photorealistic Wii Case Template.png", name: "wii", cover: [41, 61, 1000, 1412] },
    { file: "Blue Wii U-Style Game Case Template.png", name: "wii-u", cover: [41, 61, 1004, 1419] },
  ],
  // V3.2. Not prepared, after review (physical-media-v3.md): the first Famicom and Japanese GameCube references, and
  // the Super Famicom one (the PAL shell is the same moulding). V3.2b: their replacements.
  "regional-variants": [
    { file: "Japanese Mega Drive Cartridge Render.png", name: "mega-drive-jp", cover: [163, 419, 957, 904] },
    { file: "Sega Saturn Longbox Case Mockup.png", name: "saturn-na", cover: [120, 47, 977, 1480] },
    // The moulded recess (162–1398 × 265–775) is wider than a real Famicom label (about 89.9 × 43.7 mm, 2.06:1), so the
    // artwork area is a real label's proportions at the recess's full height, centred in it.
    { file: "famicom-front.png", name: "famicom", cover: [256, 265, 1305, 775] },
    // The whole blank outer sleeve; the clear case shows above and below it.
    { file: "gamecube-jp-fron.png", name: "gamecube-jp", cover: [78, 130, 984, 1398] },
  ],
  // V3.3: the Blu-ray cases. Each cover area runs from the hinge line and the top of the printed header band to
  // the sleeve's inner right and bottom edges (the PS3's clear case shows its moulded top section above it).
  "blu-ray-cases": [
    { file: "Empty PS3 Blu-ray Game Case.png", name: "ps3", cover: [35, 192, 1044, 1355] },
    { file: "Blank PS4 Game Case Mockup.png", name: "ps4", cover: [30, 63, 1082, 1355] },
    { file: "Photorealistic PS5 Game Case Template.png", name: "ps5", cover: [30, 65, 1077, 1349] },
    { file: "Xbox One Case Template.png", name: "xbox-one", cover: [30, 62, 1085, 1354] },
    { file: "Xbox Series X Game Case Cover.png", name: "xbox-series", cover: [30, 60, 1083, 1348] },
  ],
  // V3.4: the CD jewel cases. Each cover area is the front insert's window, from the hinge line to the lid's inner
  // edges. The generic case is the clear jewel case with no insert (its black tray shows through); the Dreamcast
  // templates show each region's standard printed insert, whose whole area is the cover. Not prepared, after review
  // (physical-media-v3.md): the Mega-CD, PC Engine CD, PC-FX, Neo Geo CD, 3DO, CD-i, Jaguar CD and PlayStation
  // multi-disc references, whose inserts carry invented platform covers; those platforms use the generic case.
  "cd-cases": [
    { file: "Transparent Jewel Case Cover.png", name: "jewel-case", cover: [147, 122, 1184, 1126] },
    // The Dreamcast templates' bodies are a little translucent (alpha 240–249, the Japanese one's down to 229) edge to edge.
    { file: "Dreamcast Jewel Case Template.png", name: "dreamcast-jp", cover: [147, 35, 1306, 1123], solid: 228 },
    { file: "Dreamcast PAL Jewel Case Mockup.png", name: "dreamcast-pal", cover: [125, 28, 911, 793], solid: 240 },
    // The file's name says PAL and NTSC-U; its print (the white curved band, "Sega Dreamcast" on the spine) is North
    // America's. The SEGA logo at the foot of the band is the publisher's, printed only on Sega's own releases.
    { file: "Dreamcast PAL and NTSC-U Case Templates.png", name: "dreamcast-na", cover: [112, 21, 911, 796], solid: 240, erase: [[126, 726, 242, 765]] },
  ],
};
/** Optional: only these models of the batch (comma-separated), so approved images aren't rewritten. */
const only = process.argv[4]?.split(",") ?? null;
const CASES = BATCHES[batch].filter((spec) => !only || only.includes(spec.name));

/** The object's box: rows and columns where at least 30% of the span is solid. */
function solidBox(data, W, H, threshold = 250) {
  const solid = (x, y) => data[(y * W + x) * 4 + 3] >= threshold;
  const rows = [];
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0; x < W; x++) if (solid(x, y)) n++;
    if (n > W * 0.3) rows.push(y);
  }
  const cols = [];
  for (let x = 0; x < W; x++) {
    let n = 0;
    for (let y = 0; y < H; y++) if (solid(x, y)) n++;
    if (n > H * 0.3) cols.push(x);
  }
  // One pixel of antialiased rim on every side.
  return { left: Math.max(0, cols[0] - 1), top: Math.max(0, rows[0] - 1), right: Math.min(W - 1, cols.at(-1) + 1), bottom: Math.min(H - 1, rows.at(-1) + 1) };
}

/** Fills each rectangle with the mean colour of a ring of pixels 3 px outside it (the print around the mark). */
function erase(data, W, rects = []) {
  for (const [l, t, r, b] of rects) {
    const sum = [0, 0, 0];
    let n = 0;
    for (let x = l - 3; x <= r + 3; x++) {
      for (const y of [t - 3, b + 3]) {
        const i = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) sum[c] += data[i + c];
        n++;
      }
    }
    for (let y = t - 3; y <= b + 3; y++) {
      for (const x of [l - 3, r + 3]) {
        const i = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) sum[c] += data[i + c];
        n++;
      }
    }
    for (let y = t; y <= b; y++) {
      for (let x = l; x <= r; x++) {
        const i = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) data[i + c] = Math.round(sum[c] / n);
      }
    }
  }
}

/** Clears everything outside the box and the faint haze, and takes the rim's colour from the solid body. */
function clean(data, W, H, box, opaque = 240) {
  const inBox = (x, y) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  let cleared = 0;
  let recoloured = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const a = data[i + 3];
      if (!inBox(x, y) || a < 24) {
        if (a > 0) cleared++;
        data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      } else if (a >= opaque) data[i + 3] = 255;
    }
  }
  const source = Buffer.from(data);
  for (let y = box.top; y <= box.bottom; y++) {
    for (let x = box.left; x <= box.right; x++) {
      const i = (y * W + x) * 4;
      const a = source[i + 3];
      if (a === 0 || a === 255) continue;
      let best = null;
      for (let r = 1; r <= 3 && !best; r++) {
        let bestD = Infinity;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (!inBox(nx, ny)) continue;
            const j = (ny * W + nx) * 4;
            if (source[j + 3] !== 255) continue;
            const d = dx * dx + dy * dy;
            if (d < bestD) {
              bestD = d;
              best = j;
            }
          }
        }
      }
      if (best !== null) {
        data[i] = source[best];
        data[i + 1] = source[best + 1];
        data[i + 2] = source[best + 2];
        recoloured++;
      }
    }
  }
  return { cleared, recoloured };
}

const manifestPath = join(OUT, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const round = (n) => Math.round(n * 100) / 100;

for (const spec of CASES) {
  const { data, info } = await sharp(readFileSync(join(source, spec.file))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  erase(data, W, spec.erase);
  const box = solidBox(data, W, H, spec.solid);
  const { cleared, recoloured } = clean(data, W, H, box, Math.min(240, spec.solid ?? 240));
  const bw = box.right - box.left + 1;
  const bh = box.bottom - box.top + 1;
  const pad = Math.round(Math.max(bw, bh) * PAD);
  const framed = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: box.left, top: box.top, width: bw, height: bh })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const target = join(OUT, "media", `${spec.name}.webp`);
  await sharp(framed)
    .resize({ width: FIT, height: FIT, fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
    .sharpen({ sigma: 0.8, m1: 0.6, m2: 1.4 })
    .webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toFile(target);
  const { width, height } = await sharp(target).metadata();
  const fw = bw + 2 * pad;
  const fh = bh + 2 * pad;
  const [l, t, r, b] = spec.cover;
  const label = {
    left: round(((l - box.left + pad) / fw) * 100),
    top: round(((t - box.top + pad) / fh) * 100),
    width: round(((r - l) / fw) * 100),
    height: round(((b - t) / fh) * 100),
  };
  manifest.media[spec.name] = { width, height, label };
  const bottomPad = round((pad / fw) * 100);
  console.log(
    `media/${spec.name}.webp\t${width}x${height}\t${Math.round(statSync(target).size / 1024)} KB\tobject ${bw}x${bh} (aspect ${(bw / bh).toFixed(4)})\tbottom pad ${bottomPad}% of width\tcover ${JSON.stringify(label)} (aspect ${((r - l) / (b - t)).toFixed(4)})\tcleared ${cleared} px, rim recoloured ${recoloured} px`,
  );
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
