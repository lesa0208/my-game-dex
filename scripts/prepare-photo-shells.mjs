// V3.1 to V3.6: prepares shells from the owner's photographic references (kept outside Git, in
// design-references/v3/<batch>): the DVD-style keep cases (batch "dvd-cases", V3.1), the
// regional variants (batch "regional-variants", V3.2), the Blu-ray cases (batch
// "blu-ray-cases", V3.3), the CD jewel cases (batch "cd-cases", V3.4) and the handheld cases and
// cartridges (batch "handheld", V3.5) and the retro cartridges and the Famicom Disk System's disk card (batch
// "retro-media", V3.6). Each reference is a front-view PNG on a transparent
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
// V3.5: two corrections for references drawn at the wrong proportions or with a band on the wrong
// side, applied (in this order) after `erase` and before the object is found. Nothing is redrawn:
// existing pixels are only moved or repeated.
//
// - `move` ([[from, to], at], reference columns): the printed band in columns from..to is moved so it
//   starts at column `at`, and the columns between shift right to close the gap (the 3DS insert's
//   white band, drawn at the opening edge, goes back to the hinge edge, where every 3DS cover prints it).
// - `stretch` ({ rows, aspect }): the reference's rows in `rows` (bands of plain insert and plain frame,
//   chosen to avoid the logo and the case's moulded details) are resampled evenly so the object's
//   width over height becomes `aspect`, its real case's. The logo's rows are left as they are, so it
//   keeps its own proportions. `cover` stays in the reference's own pixels and is mapped through it.
//
// V3.6: where a reference is drawn wider or narrower than its real cartridge's measured size, `stretch` takes all
// of the object's rows, so the whole cartridge is resampled evenly to the measured proportions. `span` (default 0.3)
// is the share of a row or column that must be solid for it to belong to the object: lower for the Jaguar's handle,
// whose ends stand above the body alone.
//
//   node scripts/prepare-photo-shells.mjs <batch> <path to design-references/v3/<batch>> [model,model]
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

const [batch, source] = process.argv.slice(2);
if (!source || !["dvd-cases", "regional-variants", "blu-ray-cases", "cd-cases", "handheld", "retro-media"].includes(batch)) {
  console.error("Usage: node scripts/prepare-photo-shells.mjs <dvd-cases | regional-variants | blu-ray-cases | cd-cases | handheld | retro-media> <path to design-references/v3/<batch>> [model,model]");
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
  // V3.5: the handheld retail cases and the retro handheld cartridges. Each case's cover area is its whole insert,
  // the printed band or header included; each cartridge's is its label recess. Not prepared (product decision,
  // physical-media-v3.md): the DS, 3DS, Switch, Switch 2 and PS Vita cards and the PSP's UMD, since those platforms
  // are always drawn in their retail case.
  handheld: [
    // The DS and 3DS references are drawn landscape (1.14 and 1.11); the real case is 122 × 135 mm (0.904), so their
    // plain rows above and below the logo are stretched to it.
    { file: "cases/nds-case.png", name: "nintendo-ds", cover: [90, 92, 1241, 1109], stretch: { rows: [[100, 299], [846, 1100]], aspect: 122 / 135 } },
    // The 3DS reference prints its white band at the opening edge; every 3DS cover has it at the hinge edge.
    { file: "cases/3ds-case.png", name: "nintendo-3ds", cover: [49, 81, 1232, 1125], move: [[1104, 1232], 49], stretch: { rows: [[100, 269], [856, 1100]], aspect: 122 / 135 } },
    { file: "cases/psp-case.png", name: "psp", cover: [66, 110, 875, 1527] },
    { file: "cases/ps-vita-case.png", name: "ps-vita", cover: [70, 101, 1013, 1329] },
    { file: "cases/switch-case.png", name: "switch", cover: [70, 97, 917, 1437] },
    { file: "cases/switch-2-case.png", name: "switch-2", cover: [50, 104, 912, 1493] },
    { file: "cartridges/gbc-black.png", name: "gbc-black", cover: [212, 391, 1018, 1065] },
    { file: "cartridges/gbc-transparent.png", name: "gbc-clear", cover: [193, 423, 983, 1132] },
    { file: "cartridges/game-gear-cartridge.png", name: "game-gear", cover: [155, 256, 1218, 863] },
    { file: "cartridges/atari-lynx-cartridge.png", name: "lynx", cover: [118, 377, 1190, 1001] },
    { file: "cartridges/neo-geo-pocket-cartridge.png", name: "neo-geo-pocket", cover: [193, 304, 1115, 872] },
    { file: "cartridges/neo-geo-pocket-color-cartridge.png", name: "neo-geo-pocket-color", cover: [163, 320, 1140, 858] },
    { file: "cartridges/wonderswan-cartridge.png", name: "wonderswan", cover: [164, 284, 1377, 789] },
    // WonderSwan Color games use the WonderSwan's cartridge shell, but this reference is drawn wider (1.72 against
    // the WonderSwan reference's 1.44), so the plain rows of its label recess are stretched to the WonderSwan's.
    { file: "cartridges/wonderswan-color-cartridge.png", name: "wonderswan-color", cover: [252, 290, 1575, 645], stretch: { rows: [[300, 635]], aspect: 1356 / 943 } },
  ],
  // V3.6: the retro cartridges and the Famicom Disk System's disk card. Each cover area is the label recess (the
  // Neo Geo MVS's top label strip, the disk card's label panel). Measured sizes (width × height, mm; physical-media-v3.md):
  // the references drawn at other proportions are resampled evenly to them. The Neo Geo MVS and the disk card have no
  // reliable measurement, so they keep their reference's proportions.
  "retro-media": [
    // 82 × 98 mm.
    { file: "atari-2600-front.png", name: "atari-2600", cover: [178, 172, 1012, 1126], stretch: { rows: [[68, 1265]], aspect: 82 / 98 } },
    // 112 × 104 mm.
    { file: "atari-5200-front.png", name: "atari-5200", cover: [205, 136, 1194, 846], stretch: { rows: [[45, 1088]], aspect: 112 / 104 } },
    // 81 × 87 mm.
    { file: "atari-7800-front.png", name: "atari-7800", cover: [152, 203, 1049, 1198], stretch: { rows: [[30, 1288]], aspect: 81 / 87 } },
    // 108 × 88.4 mm, the handle included; the opening in the handle is transparent.
    { file: "atari-jaguar-front.png", name: "atari-jaguar", cover: [172, 338, 1358, 780], span: 0.08, stretch: { rows: [[10, 1012]], aspect: 108 / 88.4 } },
    { file: "famicom-disk-system-front.png", name: "famicom-disk", cover: [218, 704, 1082, 970] },
    // 190.5 × 146.05 mm.
    { file: "neo-geo-aes-front.png", name: "neo-geo-aes", cover: [446, 50, 1094, 456], stretch: { rows: [[30, 998]], aspect: 190.5 / 146.05 } },
    { file: "neo-geo-mvs-front.png", name: "neo-geo-mvs", cover: [148, 103, 1390, 214] },
    // 111 × 72 mm.
    { file: "sega-32x-front.png", name: "sega-32x", cover: [396, 136, 1388, 598], stretch: { rows: [[19, 868]], aspect: 111 / 72 } },
    // 108 × 69 mm.
    { file: "sega-master-system-front.png", name: "master-system", cover: [155, 120, 1385, 644], stretch: { rows: [[53, 978]], aspect: 108 / 69 } },
    // 75.8 × 68.36 mm.
    { file: "virtual-boy-front.png", name: "virtual-boy", cover: [248, 122, 1151, 722], stretch: { rows: [[33, 1091]], aspect: 75.8 / 68.36 } },
  ],
};
/** Optional: only these models of the batch (comma-separated), so approved images aren't rewritten. */
const only = process.argv[4]?.split(",") ?? null;
const CASES = BATCHES[batch].filter((spec) => !only || only.includes(spec.name));

/** The object's box: rows and columns where at least `span` (30%) of the span is solid. */
function solidBox(data, W, H, threshold = 250, span = 0.3) {
  const solid = (x, y) => data[(y * W + x) * 4 + 3] >= threshold;
  const rows = [];
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0; x < W; x++) if (solid(x, y)) n++;
    if (n > W * span) rows.push(y);
  }
  const cols = [];
  for (let x = 0; x < W; x++) {
    let n = 0;
    for (let y = 0; y < H; y++) if (solid(x, y)) n++;
    if (n > H * span) cols.push(x);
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

/** Moves the columns from..to so they start at `at` (at < from), shifting the columns between right. */
function move(data, W, H, spec) {
  if (!spec) return;
  const [[from, to], at] = spec;
  const width = to - from + 1;
  const source = Buffer.from(data);
  for (let y = 0; y < H; y++) {
    for (let x = at; x <= to; x++) {
      const sx = x < at + width ? from + (x - at) : x - width;
      source.copy(data, (y * W + x) * 4, (y * W + sx) * 4, (y * W + sx) * 4 + 4);
    }
  }
}

/**
 * Resamples the row bands evenly so the object (its box before) reaches the aspect; returns the new
 * pixels, their height, and a function mapping a reference row to its new row.
 */
function stretch(data, W, H, spec, box) {
  if (!spec) return { data, H, row: (y) => y };
  const bw = box.right - box.left + 1;
  const bh = box.bottom - box.top + 1;
  const extra = Math.round(bw / spec.aspect) - bh;
  const total = spec.rows.reduce((n, [a, b]) => n + (b - a + 1), 0);
  const factor = (total + extra) / total;
  const sources = [];
  let y = 0;
  for (const [a, b] of spec.rows) {
    for (; y < a; y++) sources.push(y);
    const n = Math.round((b - a + 1) * factor);
    for (let k = 0; k < n; k++) sources.push(a + ((k + 0.5) / n) * (b - a + 1) - 0.5);
    y = b + 1;
  }
  for (; y < H; y++) sources.push(y);
  const out = Buffer.alloc(W * sources.length * 4);
  sources.forEach((sy, ny) => {
    const y0 = Math.max(0, Math.floor(sy));
    const y1 = Math.min(H - 1, y0 + 1);
    const t = sy - y0;
    for (let i = 0; i < W * 4; i++) out[ny * W * 4 + i] = Math.round(data[y0 * W * 4 + i] * (1 - t) + data[y1 * W * 4 + i] * t);
  });
  const row = (ry) => sources.findIndex((sy) => sy >= ry);
  return { data: out, H: sources.length, row };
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
  const raw = await sharp(readFileSync(join(source, spec.file))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = raw.info.width;
  erase(raw.data, W, spec.erase);
  move(raw.data, W, raw.info.height, spec.move);
  const { data, H, row } = stretch(raw.data, W, raw.info.height, spec.stretch, solidBox(raw.data, W, raw.info.height, spec.solid, spec.span));
  const box = solidBox(data, W, H, spec.solid, spec.span);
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
  const [l, r] = [spec.cover[0], spec.cover[2]];
  const [t, b] = [row(spec.cover[1]), row(spec.cover[3])];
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
