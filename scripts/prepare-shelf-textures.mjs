// V2.1: the interim shelf textures, generated (no photographs or downloads). They stand in until
// the product owner supplies the final wood and wall textures (docs/architecture/shelves-v2.md,
// "Assets"); each final file replaces its interim one at the same path, size and format.
//
//   node scripts/prepare-shelf-textures.mjs            writes src/assets/shelf/*.webp
//   node scripts/prepare-shelf-textures.mjs <dir>      also writes PNG previews to <dir>
//
// Every texture tiles horizontally (feTurbulence stitchTiles); the wall tiles both ways.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const OUT = "src/assets/shelf";
const preview = process.argv[2];

/** A colour ramp as feComponentTransfer tables: `stops` are [r, g, b] in 0–255, dark to light. */
function ramp(stops) {
  const ch = (i) => stops.map((s) => (s[i] / 255).toFixed(3)).join(" ");
  return `<feComponentTransfer><feFuncR type="table" tableValues="${ch(0)}"/><feFuncG type="table" tableValues="${ch(1)}"/><feFuncB type="table" tableValues="${ch(2)}"/></feComponentTransfer>`;
}

/** Contour lines of a smooth noise (a tree's growth rings, sawn through), as a table of `cycles` peaks. */
function rings(cycles) {
  const v = [];
  const steps = 10;
  for (let i = 0; i <= cycles * steps; i++) {
    // Each ring: light early wood rising slowly, then a narrow dark band of late wood.
    const t = (i % steps) / steps;
    v.push(1 - 0.8 * Math.exp(-(((t - 0.78) / 0.09) ** 2)) - 0.25 * t);
  }
  return v.map((x) => Math.max(0, x).toFixed(3)).join(" ");
}

const GREY = `<feColorMatrix type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1"/>`;

/**
 * Walnut: growth-ring contours of a long, slow noise (cathedrals on the flat top, straight lines
 * on the edge), fine fibres along the board, and a broad colour drift so no two boards match.
 */
function wood({ w, h, ringFreq, ringCycles, fibreFreq, seed, stops, ringWeight = 0.42 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="${ringFreq}" numOctaves="3" seed="${seed}" stitchTiles="stitch" result="ringNoise"/>
    <feColorMatrix in="ringNoise" type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1" result="ringGrey"/>
    <feComponentTransfer in="ringGrey" result="ringLines"><feFuncR type="table" tableValues="${rings(ringCycles)}"/><feFuncG type="table" tableValues="${rings(ringCycles)}"/><feFuncB type="table" tableValues="${rings(ringCycles)}"/></feComponentTransfer>
    <feTurbulence type="fractalNoise" baseFrequency="${fibreFreq}" numOctaves="4" seed="${seed + 11}" stitchTiles="stitch" result="fibreNoise"/>
    <feColorMatrix in="fibreNoise" type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1" result="fibres"/>
    <feTurbulence type="fractalNoise" baseFrequency="${(w > 1024 ? 0.0011 : 0.002).toFixed(4)} 0.02" numOctaves="2" seed="${seed + 23}" stitchTiles="stitch" result="driftNoise"/>
    <feColorMatrix in="driftNoise" type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1" result="drift"/>
    <feComposite in="ringLines" in2="fibres" operator="arithmetic" k1="0" k2="${ringWeight}" k3="${(0.78 - ringWeight).toFixed(2)}" k4="0" result="grain"/>
    <feComposite in="grain" in2="drift" operator="arithmetic" k1="0" k2="1" k3="0.42" k4="-0.12" result="value"/>
    ${ramp(stops)}
  </filter>
  <rect width="100%" height="100%" filter="url(#f)"/>
</svg>`;
}

// Warm walnut, from the dark late wood to the honey early wood (Reference 1).
const WALNUT = [
  [38, 21, 11],
  [62, 36, 19],
  [92, 56, 30],
  [122, 78, 43],
  [148, 98, 56],
  [170, 116, 68],
];

const TEXTURES = [
  {
    // The board's top: flat-sawn, wide grain with soft cathedrals; drawn foreshortened.
    name: "wood-top",
    svg: wood({ w: 2048, h: 256, ringFreq: "0.0016 0.018", ringCycles: 9, fibreFreq: "0.0018 0.22", seed: 4, stops: WALNUT }),
  },
  {
    // The board's front edge: quarter-sawn, tight straight grain.
    name: "wood-front",
    svg: wood({ w: 2048, h: 128, ringFreq: "0.0009 0.05", ringCycles: 7, fibreFreq: "0.0016 0.3", seed: 19, stops: WALNUT, ringWeight: 0.34 }),
  },
  {
    // The wall: dark plaster with a faint mottle, tiling both ways.
    name: "wall",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" stitchTiles="stitch" result="fine"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="8" stitchTiles="stitch" result="mottle"/>
    <feComposite in="fine" in2="mottle" operator="arithmetic" k1="0" k2="0.35" k3="0.65" k4="0"/>
    ${GREY}
    ${ramp([[16, 13, 20], [22, 18, 27], [28, 23, 33], [34, 28, 39]])}
  </filter>
  <rect width="100%" height="100%" filter="url(#f)"/>
</svg>`,
  },
];

mkdirSync(OUT, { recursive: true });
if (preview) mkdirSync(preview, { recursive: true });
for (const t of TEXTURES) {
  const png = await sharp(Buffer.from(t.svg)).png().toBuffer();
  const webp = await sharp(png).webp({ quality: 82, effort: 6 }).toBuffer();
  writeFileSync(join(OUT, `${t.name}.webp`), webp);
  if (preview) writeFileSync(join(preview, `${t.name}.png`), png);
  const meta = await sharp(webp).metadata();
  console.log(`${t.name}.webp ${meta.width}×${meta.height} ${(webp.length / 1024).toFixed(1)} KB`);
}
