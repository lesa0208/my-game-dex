// V1.4: prepares the system logos on the glossy cards from the original logo files (Wikimedia
// Commons, downloaded with their license records into a folder kept outside Git).
//
//   node scripts/prepare-system-logos.mjs <logo source folder>
//
// The folder holds files/<key>.<svg|png> and picks.json (Commons title, page, license, SHA-1).
// For each platform slug in LOGOS below, the original is written to
// src/assets/collection/logos/<slug>.<svg|webp>:
//   - "original": the file as published, apart from removing what never renders (metadata
//     and a hidden tracing image), so its drawing, colours and proportions are untouched;
//   - "reverse": the logo's reversed version for the dark cards: every black or dark grey
//     fill, stroke and gradient stop becomes white, read from the browser's computed styles
//     so inherited and default (black) fills are found too. Coloured parts keep their colour,
//     and mask and clip-path contents are left alone. Shapes are never changed.
// Every logo is fitted to its drawing (the viewBox, or trimming a raster), so margins in the
// file don't make it look smaller than the others.
// Raster originals (and the US Saturn logo, an SVG wrapping only raster images) become WebP
// at a size that stays sharp on the card. Writes docs/architecture/system-logos-sources.md
// with every file's source and license. Refuses to write SVG with scripts, event handlers or
// external references.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { chromium } from "playwright-core";
import sharp from "sharp";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/prepare-system-logos.mjs <logo source folder>");
  process.exit(1);
}
const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "src", "assets", "collection", "logos");
const DOC = join(ROOT, "docs", "architecture", "system-logos-sources.md");
const RASTER_WIDTH = 720;

/** Platform slug → [source key, mode]. Chosen by the product owner (V1.4). */
const LOGOS = {
  snes: ["snes", "original"],
  nes: ["nes", "reverse"],
  "nintendo-64": ["n64", "original"],
  "game-boy": ["gameboy", "original"],
  "game-boy-color": ["gbc", "original"],
  "game-boy-advance": ["gba", "original"],
  "virtual-boy": ["virtualboy", "original"],
  "famicom-disk-system": ["fds", "reverse"],
  "nintendo-64dd": ["64dd", "reverse"],
  gamecube: ["gamecube", "reverse"],
  wii: ["wii", "original"],
  "wii-u": ["wiiu", "original"],
  "nintendo-switch": ["switch", "original"],
  "nintendo-switch-2": ["switch2", "original"],
  "nintendo-ds": ["ds", "reverse"],
  "nintendo-3ds": ["3ds", "reverse"],
  playstation: ["playstation", "reverse"],
  "playstation-2": ["ps2", "reverse"],
  "playstation-3": ["ps3--2009", "reverse"], // V1.5: the 2009 logo, in the PS2 and PSP family
  "playstation-4": ["ps4", "reverse"],
  "playstation-5": ["ps5", "reverse"],
  "playstation-portable": ["psp", "reverse"],
  "playstation-vita": ["vita", "reverse"],
  xbox: ["xbox", "original"],
  "xbox-360": ["xbox360", "original"],
  "xbox-one": ["xboxone", "original"],
  "xbox-series": ["xboxseries", "reverse"],
  "sg-1000": ["sg1000", "original"],
  "master-system": ["mastersystem", "original"],
  "mega-drive": ["megadrive", "original"],
  "mega-cd": ["megacd", "reverse"],
  "sega-32x": ["32x", "original"],
  "sega-saturn": ["saturn", "original"],
  dreamcast: ["dreamcast--pal", "reverse"],
  "game-gear": ["gamegear--eu", "original"],
  "atari-2600": ["atari2600", "original"],
  "atari-5200": ["atari5200", "original"],
  "atari-7800": ["atari7800", "original"],
  "atari-lynx": ["lynx", "original"],
  "atari-jaguar": ["jaguar", "original"],
  "atari-jaguar-cd": ["jaguarcd", "original"],
  "pc-engine": ["pcengine", "original"],
  supergrafx: ["supergrafx", "original"],
  "pc-fx": ["pcfx", "reverse"],
  "neo-geo-aes": ["neogeoaes", "reverse"],
  "neo-geo-mvs": ["neogeomvs", "original"],
  "neo-geo-cd": ["neogeocd", "reverse"],
  "neo-geo-pocket": ["ngp", "reverse"],
  "neo-geo-pocket-color": ["ngpc", "reverse"],
  wonderswan: ["wonderswan", "reverse"],
  "wonderswan-color": ["wonderswancolor", "reverse"],
  "3do": ["3do", "original"],
  "cd-i": ["cdi", "reverse"],
  intellivision: ["intellivision", "reverse"],
  colecovision: ["colecovision", "original"],
  "channel-f": ["channelf", "original"],
  vectrex: ["vectrex", "reverse"],
};
/** No freely licensed logo exists for these; the card keeps its text wordmark. */
const WITHOUT = {
  "odyssey-2": "the only logo file is on English Wikipedia under fair use",
  "pc-engine-cd": "no logo file found",
};

const picks = JSON.parse(readFileSync(join(source, "picks.json"), "utf8"));

/**
 * A colour is reversed when it is black or a dark grey (low saturation, lightness under 150 of
 * 255), or so dark that it is near-black whatever its hue (lightness under 64), like Neo Geo
 * Pocket Color's #290063. The same rule runs in the browser in reverseSvg.
 */
const darkNeutral = (r, g, b) => {
  const lightness = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
  return lightness < 64 || (Math.max(r, g, b) - Math.min(r, g, b) < 48 && lightness < 150);
};

const UNITS = { "": 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };

/**
 * Without a viewBox an SVG draws at its own size and can't be scaled; the viewBox it implies
 * (user units are CSS pixels) is added, which leaves the drawing exactly as it was.
 */
function ensureViewBox(svg) {
  const root = /<svg\b[^>]*>/.exec(svg)[0];
  if (/viewBox=/.test(root)) return svg;
  const size = (attr) => {
    const m = new RegExp(`\\s${attr}="([\\d.]+)\\s*(px|pt|pc|mm|cm|in)?"`).exec(root);
    return m ? Number(m[1]) * UNITS[m[2] ?? ""] : null;
  };
  const w = size("width"), h = size("height");
  if (!w || !h) throw new Error("no viewBox and no absolute width and height");
  return svg.replace(root, root.replace("<svg", `<svg viewBox="0 0 ${+w.toFixed(3)} ${+h.toFixed(3)}"`));
}

/** Writes out the DOCTYPE's entities (Illustrator puts styles there) before it is dropped. */
function expandEntities(svg) {
  const subset = /<!DOCTYPE[^[>]*\[([\s\S]*?)\]\s*>/i.exec(svg)?.[1] ?? "";
  for (const [, name, value] of subset.matchAll(/<!ENTITY\s+([\w.-]+)\s+"([^"]*)"\s*>/g)) svg = svg.replaceAll(`&${name};`, value);
  return svg;
}

/** Strips what never renders: metadata, editor namespaces' elements, hidden raster images. */
function tidy(svg) {
  return ensureViewBox(expandEntities(svg))
    .replace(/<\?xml[^>]*>\s*/, "")
    .replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\])?\s*>\s*/i, "")
    .replace(/<metadata[\s\S]*?<\/metadata>/g, "")
    .replace(/<sodipodi:namedview\b[^>]*?\/>/g, "")
    .replace(/<sodipodi:namedview\b[\s\S]*?<\/sodipodi:namedview>/g, "")
    .replace(/<image\b[^>]*display="none"[^>]*\/>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

function assertSafe(svg, name) {
  if (!/^\s*<svg\b/.test(svg) || /parsererror/.test(svg)) throw new Error(`${name}: not a well-formed SVG`);
  if (/<script\b|\son[a-z]+\s*=|javascript:|<foreignObject\b/i.test(svg)) throw new Error(`${name}: unsafe SVG content`);
  if (/(?:xlink:)?href\s*=\s*"(?!#|data:image\/)/i.test(svg)) throw new Error(`${name}: external reference`);
  if (!/viewBox=/.test(svg)) throw new Error(`${name}: no viewBox, so it would not scale`);
}

/**
 * In the browser: for a "reverse" logo, turns the dark neutrals white from computed styles; for
 * every logo, fits the viewBox to the drawing (its bounding box plus a little room for strokes)
 * so empty margins in the file don't shrink the logo on the card. The drawing is untouched.
 */
async function processSvg(page, file, reverse) {
  await page.goto(pathToFileURL(file).href);
  return page.evaluate((reverse) => {
    const dark = (c) => {
      const m = /^rgba?\((\d+), (\d+), (\d+)/.exec(c);
      if (!m) return false;
      const [r, g, b] = m.slice(1).map(Number);
      const lightness = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
      return lightness < 64 || (Math.max(r, g, b) - Math.min(r, g, b) < 48 && lightness < 150);
    };
    let changed = 0;
    const root = document.documentElement;
    for (const el of reverse ? root.querySelectorAll("*") : []) {
      if (el.closest("mask, clipPath")) continue;
      const cs = getComputedStyle(el);
      for (const prop of el.tagName === "stop" ? ["stop-color"] : ["fill", "stroke"]) {
        const value = cs.getPropertyValue(prop);
        if (dark(value)) {
          el.style.setProperty(prop, "#ffffff");
          changed++;
        }
      }
    }
    // Only what the original canvas shows counts: some files keep stray shapes outside it.
    const vb = root.viewBox.baseVal;
    const bb = root.getBBox();
    const x0 = Math.max(bb.x, vb.x), y0 = Math.max(bb.y, vb.y);
    const x1 = Math.min(bb.x + bb.width, vb.x + vb.width), y1 = Math.min(bb.y + bb.height, vb.y + vb.height);
    const pad = Math.max(x1 - x0, y1 - y0) * 0.02;
    let [x, y, w, h] = [Math.max(vb.x, x0 - pad), Math.max(vb.y, y0 - pad), 0, 0].map((n) => +n.toFixed(3));
    const [r, t] = [Math.min(vb.x + vb.width, x1 + pad), Math.min(vb.y + vb.height, y1 + pad)];
    w = +(r - x).toFixed(3);
    h = +(t - y).toFixed(3);
    root.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
    root.setAttribute("width", String(w));
    root.setAttribute("height", String(h));
    for (const attr of ["x", "y", "enable-background"]) root.removeAttribute(attr);
    return { svg: new XMLSerializer().serializeToString(root), changed };
  }, reverse);
}

/**
 * V1.5: the bounding box counts invisible geometry too (glyph boxes, transparent shapes), so a
 * logo can keep an empty band. Here the logo is drawn and its visible pixels measured; when a
 * side has more than 2% of empty margin, the viewBox is trimmed to the drawing plus 1.5%. A
 * logo already tight is returned unchanged. The drawing itself is untouched.
 */
async function trimToPixels(page, svg) {
  return page.evaluate(async (svg) => {
    const [x, y, w, h] = /viewBox="([^"]+)"/.exec(svg)[1].trim().split(/[\s,]+/).map(Number);
    const scale = 2000 / Math.max(w, h);
    const cw = Math.round(w * scale), ch = Math.round(h * scale);
    const img = new Image(cw, ch);
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
    await img.decode();
    // The page is the last SVG file, so the canvas is made in the HTML namespace.
    const canvas = Object.assign(document.createElementNS("http://www.w3.org/1999/xhtml", "canvas"), { width: cw, height: ch });
    const g = canvas.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, cw, ch);
    const data = g.getImageData(0, 0, cw, ch).data;
    let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
    for (let py = 0; py < ch; py++)
      for (let px = 0; px < cw; px++)
        if (data[(py * cw + px) * 4 + 3] > 8) {
          if (px < x0) x0 = px;
          if (px > x1) x1 = px;
          if (py < y0) y0 = py;
          if (py > y1) y1 = py;
        }
    if (x1 < 0) return { svg, trimmed: false };
    const margins = [x0 / cw, y0 / ch, (cw - 1 - x1) / cw, (ch - 1 - y1) / ch];
    if (Math.max(...margins) <= 0.02) return { svg, trimmed: false };
    const pad = Math.max(x1 - x0, y1 - y0) * 0.015;
    const nx = Math.max(0, x0 - pad), ny = Math.max(0, y0 - pad);
    const nr = Math.min(cw, x1 + 1 + pad), nb = Math.min(ch, y1 + 1 + pad);
    const box = [x + nx / scale, y + ny / scale, (nr - nx) / scale, (nb - ny) / scale].map((n) => +n.toFixed(3));
    const root = /<svg\b[^>]*>/.exec(svg)[0];
    const trimmed = root
      .replace(/viewBox="[^"]+"/, `viewBox="${box.join(" ")}"`)
      .replace(/(\s)width="[^"]*"/, `$1width="${box[2]}"`)
      .replace(/(\s)height="[^"]*"/, `$1height="${box[3]}"`);
    return { svg: svg.replace(root, trimmed), trimmed: true };
  }, svg);
}

async function reverseRaster(buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let changed = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] && darkNeutral(data[i], data[i + 1], data[i + 2])) {
      data[i] = data[i + 1] = data[i + 2] = 255;
      changed++;
    }
  }
  return { image: sharp(data, { raw: info }), changed };
}

async function toWebp(image, target) {
  // Trimmed to the drawing, like the SVGs.
  const trimmed = await image.png().toBuffer().then((b) => sharp(b).trim({ threshold: 1 }).png().toBuffer());
  await sharp(trimmed)
    .resize({ width: RASTER_WIDTH, withoutEnlargement: true, kernel: "lanczos3" })
    .webp({ quality: 92, alphaQuality: 100, effort: 6 })
    .toFile(target);
}

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) rmSync(join(OUT, f));
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage();
const rows = [];
for (const [slug, [key, mode]] of Object.entries(LOGOS)) {
  const pick = picks[key];
  if (!pick?.file) throw new Error(`${slug}: no downloaded file for ${key}`);
  const file = join(source, "files", pick.file);
  const svgSource = pick.file.endsWith(".svg") ? readFileSync(file, "utf8") : null;
  const raster = !svgSource || /<image\b(?![^>]*display="none")/.test(svgSource);
  let note = mode === "reverse" ? "reversed: black and dark grey made white" : "original";
  let out;
  if (raster) {
    out = `${slug}.webp`;
    let image = svgSource ? sharp(Buffer.from(svgSource), { density: 24, limitInputPixels: false }) : sharp(file);
    if (mode === "reverse") {
      const r = await reverseRaster(await image.png().toBuffer());
      image = r.image;
      note += ` (${r.changed} px)`;
    }
    await toWebp(image, join(OUT, out));
    note += svgSource ? "; raster-only SVG rendered to WebP" : "; WebP from the PNG";
  } else {
    out = `${slug}.svg`;
    let svg = tidy(svgSource);
    const tmp = join(OUT, `.${slug}.tmp.svg`);
    writeFileSync(tmp, svg);
    const r = await processSvg(page, tmp, mode === "reverse");
    rmSync(tmp);
    svg = r.svg;
    if (mode === "reverse") {
      if (!r.changed) throw new Error(`${slug}: nothing to reverse`);
      note += ` (${r.changed} paints)`;
    }
    const t = await trimToPixels(page, svg);
    svg = t.svg;
    if (t.trimmed) note += "; empty margin trimmed";
    assertSafe(svg, slug);
    writeFileSync(join(OUT, out), svg);
  }
  rows.push(`| \`${slug}\` | \`${out}\` | [${pick.title}](${pick.page}) | ${pick.license}${pick.restrictions ? `, ${pick.restrictions}` : ""} | ${note} |`);
  console.log(`${slug.padEnd(22)} ${out.padEnd(28)} ${note}`);
}
await browser.close();

writeFileSync(
  DOC,
  [
    "# System logos: sources",
    "",
    "The logos on the glossy system cards (`src/assets/collection/logos/`), written by `scripts/prepare-system-logos.mjs` from the original files on Wikimedia Commons. Each is the system's real logo as published there, unchanged apart from the note. The logos are trademarks of their owners, used only to identify each system; their use here implies no endorsement.",
    "",
    "| Platform | File | Source | License | Note |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
    "Without a logo (the card keeps its text wordmark):",
    "",
    ...Object.entries(WITHOUT).map(([slug, why]) => `- \`${slug}\`: ${why}.`),
    "",
  ].join("\n"),
);
console.log(`${rows.length} logos; ${Object.keys(WITHOUT).length} without`);
