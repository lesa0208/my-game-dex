// The PC Engine HuCard (and North American TurboChip, the same card) as exact front-view
// geometry: no reference image is embedded and no label artwork is drawn. A thin 54 × 85 mm
// card, upright with its edge connector at the top: light grey plastic, the dark contact
// window with its gold fingers, the label area on the lower half (left blank here; a game's
// approved label is a separate layer laid over it) and the moulded grip at the bottom edge.
// Proportions were measured from a photograph of a real HuCard (the owner's reference, kept
// outside Git), as fractions of the card.
//
// Used by scripts/draw-hucard-shell.mjs (just this shell) and scripts/derive-collection-art.mjs
// (every shell), so regenerating the art keeps it.
import { statSync } from "node:fs";

import sharp from "sharp";

/** The card's real proportions: 54 mm wide, 85 mm tall. */
const CARD_ASPECT = 54 / 85;
/** The label area, as fractions of the card: inset 3.5% from the sides, from 40.9% to 91.1% of its height. */
const LABEL = { x: 0.035, y: 0.409, w: 0.93, h: 0.502 };

/** The card drawn at `W` pixels wide, as SVG, with where its label area is. */
export function hucardSvg(W = 762) {
  const H = Math.round(W / CARD_ASPECT);
  const r = Math.round(W * 0.026);
  const t = Math.round(W * 0.008); // the card's thickness, seen as its lower and right edge
  const cw = W - t;
  const ch = H - t;
  // The contact window: nearly the card's width, its top 38% (rounded where it meets the label).
  const win = { x: Math.round(cw * 0.02), y: Math.round(ch * 0.014), w: Math.round(cw * 0.96), h: Math.round(ch * 0.367) };
  // The gold fingers along the window's top edge.
  const fingers = 38;
  const fx = Math.round(cw * 0.053);
  const fw = cw * 0.894;
  const pitch = fw / fingers;
  const fy = win.y + Math.round(ch * 0.004);
  const fh = Math.round(ch * 0.04);
  const gold = Array.from({ length: fingers }, (_, i) => {
    const x = fx + i * pitch + pitch * 0.2;
    const long = i === Math.floor(fingers / 2) ? Math.round(ch * 0.008) : 0;
    return `<rect x="${x.toFixed(1)}" y="${fy}" width="${(pitch * 0.6).toFixed(1)}" height="${fh + long}" rx="1" fill="url(#gold)"/>`;
  }).join("");
  const label = { x: Math.round(cw * LABEL.x), y: Math.round(ch * LABEL.y), w: Math.round(cw * LABEL.w), h: Math.round(ch * LABEL.h) };
  // The grip: a shallow trapezoid at the bottom centre, with fine ridges.
  const gw = cw * 0.286;
  const gx = (cw - gw) / 2;
  const gy = ch * 0.933;
  const gh = ch * 0.052;
  const inset = gw * 0.12;
  const ridges = Array.from({ length: 4 }, (_, i) => {
    const y = gy + gh * (0.3 + i * 0.18);
    return `<line x1="${(gx + inset * 1.2).toFixed(1)}" y1="${y.toFixed(1)}" x2="${(gx + gw - inset * 1.2).toFixed(1)}" y2="${y.toFixed(1)}" stroke="#a9a59d" stroke-width="2"/><line x1="${(gx + inset * 1.2).toFixed(1)}" y1="${(y + 2).toFixed(1)}" x2="${(gx + gw - inset * 1.2).toFixed(1)}" y2="${(y + 2).toFixed(1)}" stroke="#f4f2ee" stroke-width="1.2"/>`;
  }).join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="body" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f1efea"/><stop offset="0.55" stop-color="#e2dfd8"/><stop offset="1" stop-color="#cfcbc3"/>
    </linearGradient>
    <linearGradient id="window" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#2a292d"/><stop offset="0.6" stop-color="#1c1b1f"/><stop offset="1" stop-color="#151417"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f3d27a"/><stop offset="0.5" stop-color="#d4a53f"/><stop offset="1" stop-color="#a87b25"/>
    </linearGradient>
    <linearGradient id="label" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#dcd9d2"/><stop offset="1" stop-color="#d2cec6"/>
    </linearGradient>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise"/>
      <feColorMatrix type="saturate" values="0" in="noise" result="mono"/>
      <feComponentTransfer in="mono" result="faint"><feFuncA type="linear" slope="0.06"/></feComponentTransfer>
      <feComposite in="faint" in2="SourceAlpha" operator="in"/>
    </filter>
    <clipPath id="card"><rect x="0" y="0" width="${cw}" height="${ch}" rx="${r}"/></clipPath>
  </defs>
  <!-- The card's thickness: its lower and right edge. -->
  <rect x="${t}" y="${t}" width="${cw}" height="${ch}" rx="${r}" fill="#8f8b84"/>
  <!-- The body. -->
  <rect x="0" y="0" width="${cw}" height="${ch}" rx="${r}" fill="url(#body)" stroke="#b5b1a9" stroke-width="2"/>
  <rect x="0" y="0" width="${cw}" height="${ch}" rx="${r}" filter="url(#grain)" fill="#000"/>
  <g clip-path="url(#card)">
    <!-- The contact window, a little sunk: dark shadow above, light edge below. -->
    <rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}" rx="${Math.round(r * 1.1)}" fill="url(#window)" stroke="#0e0d10" stroke-width="2"/>
    <line x1="${win.x + r}" y1="${win.y + win.h + 2}" x2="${win.x + win.w - r}" y2="${win.y + win.h + 2}" stroke="#ffffff" stroke-opacity="0.55" stroke-width="2"/>
    ${gold}
    <!-- The label area, flat and unprinted. -->
    <rect x="${label.x}" y="${label.y}" width="${label.w}" height="${label.h}" rx="3" fill="url(#label)" stroke="#bdb9b1" stroke-width="1.5"/>
    <!-- The grip. -->
    <path d="M ${gx.toFixed(1)} ${(gy + gh).toFixed(1)} L ${(gx + inset).toFixed(1)} ${gy.toFixed(1)} L ${(gx + gw - inset).toFixed(1)} ${gy.toFixed(1)} L ${(gx + gw).toFixed(1)} ${(gy + gh).toFixed(1)} Z" fill="#dedbd4" stroke="#b9b5ad" stroke-width="1.5"/>
    ${ridges}
  </g>
  <rect x="1.5" y="1.5" width="${cw - 3}" height="${ch - 3}" rx="${r - 1}" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="1.5"/>
</svg>`;
  return { svg, W, H, label };
}

/**
 * Writes the HuCard shell to `target` (a .webp, fitted to 600 pixels like the other shells,
 * framed with the same padding) and returns its manifest entry: its size and its label area
 * as percentages of the image.
 */
export async function drawHucard(target, pad = 0.03) {
  const { svg, W, H, label } = hucardSvg(1200);
  const p = Math.round(Math.max(W, H) * pad);
  const framed = await sharp(Buffer.from(svg))
    .extend({ top: p, bottom: p, left: p, right: p, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  await sharp(framed)
    .resize({ width: 600, height: 600, fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
    .sharpen({ sigma: 0.6, m1: 0.6, m2: 1.4 })
    .webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toFile(target);
  const { width, height } = await sharp(target).metadata();
  const fullW = W + 2 * p;
  const fullH = H + 2 * p;
  const pct = (v, total) => Math.round((v / total) * 10000) / 100;
  const entry = { width, height, label: { left: pct(label.x + p, fullW), top: pct(label.y + p, fullH), width: pct(label.w, fullW), height: pct(label.h, fullH) } };
  console.log(`media/hucard.webp\t${width}x${height}\t${Math.round(statSync(target).size / 1024)} KB\tfront-view HuCard, drawn`);
  return entry;
}
