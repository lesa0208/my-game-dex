import type { ConsoleKind } from "@/features/shelf/browse";

/**
 * V1.2: each system's identity on the shared glossy card. The material (acrylic rim,
 * reflections, counter) is the same for every card; only these values differ. Colours are
 * either hex or "r g b" triplets (for use as rgb(var(--x) / alpha) in globals.css).
 */
export type GlossyTheme = {
  /** Background panel: top left, middle, bottom right. */
  bg: [string, string, string];
  /** Light behind the console, the glow in the top right, the wash low on the left. */
  ambient: string;
  top: string;
  wash: string;
  /** The two diagonal bands, each from its base to its lit colour. */
  stripes: [string, string, string, string];
  /** Hover and focus: the lit edge (light, mid, deep, darkest) and the glow around it. */
  edge: [string, string, string, string];
  glow: string;
  glowWarm: string;
};

/**
 * Where a console stands on the card, as fractions of the card. The box keeps the image's
 * own aspect ratio: it is as wide as `maxWidth` allows unless that would make it taller
 * than `maxHeight`.
 */
export type ConsolePlacement = { maxWidth: number; maxHeight: number; right: number; bottom: number };

/** Every glossy card is 5:3 (width over height). */
export const GLOSSY_ASPECT = 5 / 3;

const HOME: ConsolePlacement = { maxWidth: 0.56, maxHeight: 0.85, right: 0.03, bottom: 0.05 };
const HANDHELD: ConsolePlacement = { maxWidth: 0.42, maxHeight: 0.8, right: 0.07, bottom: 0.05 };
/** V1.3: landscape handhelds (as the Game Boy Advance), tall consoles, and a tall console beside its controller. */
const WIDE_HANDHELD: ConsolePlacement = { maxWidth: 0.54, maxHeight: 0.6, right: 0.04, bottom: 0.1 };
const TOWER: ConsolePlacement = { maxWidth: 0.44, maxHeight: 0.84, right: 0.07, bottom: 0.05 };
const TOWER_PAIR: ConsolePlacement = { maxWidth: 0.5, maxHeight: 0.84, right: 0.05, bottom: 0.05 };

/**
 * V1.5: the same placement, larger by `k` (and raised by `lift` of the card's height), for an
 * illustration that reads smaller than the rest: a low, wide console fills its width long
 * before its height, leaving empty card above it. Measured by each image's opaque pixels; the
 * console still stays clear of the logo and the counter (v13-card-checks).
 */
const grow = (p: ConsolePlacement, k: number, lift = 0): ConsolePlacement => ({
  maxWidth: +(p.maxWidth * k).toFixed(3),
  maxHeight: +(p.maxHeight * k).toFixed(3),
  right: p.right,
  bottom: +(p.bottom + lift).toFixed(3),
});

export const CONSOLE_PLACEMENT: Record<ConsoleKind, ConsolePlacement> = {
  snes: HOME,
  nes: HOME,
  n64: HOME,
  playstation: HOME,
  megadrive: HOME,
  ps2: { maxWidth: 0.5, maxHeight: 0.82, right: 0.05, bottom: 0.05 },
  saturn: grow({ maxWidth: 0.54, maxHeight: 0.6, right: 0.025, bottom: 0.08 }, 1.12, 0.155),
  gameboy: HANDHELD,
  gbc: HANDHELD,
  gba: { maxWidth: 0.54, maxHeight: 0.6, right: 0.04, bottom: 0.1 },
  ps3: grow(HOME, 1.25, 0.16), // V1 final: above the counter, as 32X and Jaguar
  ps4: grow(HOME, 1.08, 0.075),
  ps5: grow(TOWER_PAIR, 1.08),
  psp: grow(WIDE_HANDHELD, 1.08, 0.07),
  vita: grow(WIDE_HANDHELD, 1.08, 0.06),
  ds: HANDHELD,
  n3ds: HANDHELD,
  wii: grow(TOWER, 1.08),
  wiiu: HOME,
  switch: grow(WIDE_HANDHELD, 1.06, 0.075),
  gamecube: HOME,
  virtualboy: TOWER,
  fds: HOME,
  n64dd: HOME,
  mastersystem: grow(HOME, 1.08),
  gamegear: grow(WIDE_HANDHELD, 1.07, 0.04),
  sega32x: grow(HOME, 1.12, 0.195),
  megacd: HOME,
  sg1000: grow(HOME, 1.08, 0.185),
  dreamcast: grow(HOME, 1.1, 0.15),
  atari2600: grow(HOME, 1.06, 0.085),
  atari5200: HOME,
  atari7800: grow(HOME, 1.06, 0.175),
  jaguar: grow(HOME, 1.12, 0.19),
  lynx: grow(WIDE_HANDHELD, 1.07, 0.055),
  xbox: HOME,
  xbox360: TOWER,
  xboxone: HOME,
  xboxseries: TOWER,
  pcengine: HOME,
  pcenginecd: HOME,
  supergrafx: HOME,
  pcfx: HOME,
  neogeoaes: HOME,
  neogeomvs: HOME,
  neogeocd: HOME,
  ngp: WIDE_HANDHELD,
  ngpc: WIDE_HANDHELD,
  threedo: HOME,
};

const triplet = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

/** V1.3: Tailwind colour scales (100, 300, 400, 500, 600, 700, 800, 900) the newer themes are built from. */
const SCALES = {
  amber: ["#fef3c7", "#fcd34d", "#fbbf24", "#f59e0b", "#d97706", "#b45309", "#92400e", "#78350f"],
  blue: ["#dbeafe", "#93c5fd", "#60a5fa", "#3b82f6", "#2563eb", "#1d4ed8", "#1e40af", "#1e3a8a"],
  cyan: ["#cffafe", "#67e8f9", "#22d3ee", "#06b6d4", "#0891b2", "#0e7490", "#155e75", "#164e63"],
  emerald: ["#d1fae5", "#6ee7b7", "#34d399", "#10b981", "#059669", "#047857", "#065f46", "#064e3b"],
  fuchsia: ["#fae8ff", "#f0abfc", "#e879f9", "#d946ef", "#c026d3", "#a21caf", "#86198f", "#701a75"],
  green: ["#dcfce7", "#86efac", "#4ade80", "#22c55e", "#16a34a", "#15803d", "#166534", "#14532d"],
  indigo: ["#e0e7ff", "#a5b4fc", "#818cf8", "#6366f1", "#4f46e5", "#4338ca", "#3730a3", "#312e81"],
  orange: ["#ffedd5", "#fdba74", "#fb923c", "#f97316", "#ea580c", "#c2410c", "#9a3412", "#7c2d12"],
  pink: ["#fce7f3", "#f9a8d4", "#f472b6", "#ec4899", "#db2777", "#be185d", "#9d174d", "#831843"],
  purple: ["#f3e8ff", "#d8b4fe", "#c084fc", "#a855f7", "#9333ea", "#7e22ce", "#6b21a8", "#581c87"],
  red: ["#fee2e2", "#fca5a5", "#f87171", "#ef4444", "#dc2626", "#b91c1c", "#991b1b", "#7f1d1d"],
  rose: ["#ffe4e6", "#fda4af", "#fb7185", "#f43f5e", "#e11d48", "#be123c", "#9f1239", "#881337"],
  sky: ["#e0f2fe", "#7dd3fc", "#38bdf8", "#0ea5e9", "#0284c7", "#0369a1", "#075985", "#0c4a6e"],
  slate: ["#f1f5f9", "#cbd5e1", "#94a3b8", "#64748b", "#475569", "#334155", "#1e293b", "#0f172a"],
  violet: ["#ede9fe", "#c4b5fd", "#a78bfa", "#8b5cf6", "#7c3aed", "#6d28d9", "#5b21b6", "#4c1d95"],
  yellow: ["#fef9c3", "#fde047", "#facc15", "#eab308", "#ca8a04", "#a16207", "#854d0e", "#713f12"],
} as const satisfies Record<string, readonly string[]>;

type Scale = keyof typeof SCALES;

const mix = (a: string, b: string, t: number) => {
  const [x, y] = [a, b].map((h) => parseInt(h.slice(1), 16));
  const channel = (shift: number) => Math.round(((x >> shift) & 255) * (1 - t) + ((y >> shift) & 255) * t);
  return `#${[16, 8, 0].map((s) => channel(s).toString(16).padStart(2, "0")).join("")}`;
};

/**
 * V1.3: a system's theme from its two colours (main, accent), laid out as the hand-tuned
 * themes above: a dark panel tinted by the main colour, the main colour's light and band,
 * the accent in the second band and the warm glow.
 */
function paletteTheme(main: Scale, accent: Scale): GlossyTheme {
  const [m100, , m400, m500, , m700, m800, m900] = SCALES[main];
  const [, a300, a400, , a600, a700] = SCALES[accent];
  return {
    bg: [mix("#221f28", m900, 0.1), mix("#1b1922", m900, 0.08), mix("#1b1a26", m900, 0.35)],
    ambient: triplet(m500),
    top: triplet(m800),
    wash: triplet(a700),
    stripes: [triplet(m700), triplet(m400), triplet(a600), triplet(a300)],
    edge: [m100, m400, m500, m800],
    glow: triplet(m400),
    glowWarm: triplet(a400),
  };
}

export const THEMES: Record<ConsoleKind, GlossyTheme> = {
  // SNES (approved V1.1b): purple and magenta.
  snes: {
    bg: ["#221e2a", "#1e1929", "#2a1b42"],
    ambient: "139 92 246",
    top: "91 33 182",
    wash: "109 40 217",
    stripes: ["124 58 237", "167 139 250", "139 92 246", "192 132 252"],
    edge: ["#ede9fe", "#a78bfa", "#8b5cf6", "#6d28d9"],
    glow: "167 139 250",
    glowWarm: "192 38 211",
  },
  // NES: deep red.
  nes: {
    bg: ["#251d1f", "#201819", "#301519"],
    ambient: "220 38 38",
    top: "153 27 27",
    wash: "127 29 29",
    stripes: ["153 27 27", "220 38 38", "185 28 28", "239 68 68"],
    edge: ["#fee2e2", "#f87171", "#dc2626", "#991b1b"],
    glow: "248 113 113",
    glowWarm: "244 63 94",
  },
  // Nintendo 64: green, with a blue band.
  n64: {
    bg: ["#1d2321", "#181e1d", "#13291f"],
    ambient: "34 197 94",
    top: "29 78 216",
    wash: "21 128 61",
    stripes: ["21 128 61", "74 222 128", "29 78 216", "96 165 250"],
    edge: ["#dcfce7", "#4ade80", "#16a34a", "#166534"],
    glow: "74 222 128",
    glowWarm: "56 189 248",
  },
  // Game Boy: purple and pink.
  gameboy: {
    bg: ["#221d29", "#1e1926", "#2c1838"],
    ambient: "168 85 247",
    top: "126 34 206",
    wash: "190 24 93",
    stripes: ["126 34 206", "192 132 252", "190 24 93", "244 114 182"],
    edge: ["#fce7f3", "#e879f9", "#a855f7", "#7e22ce"],
    glow: "232 121 249",
    glowWarm: "236 72 153",
  },
  // Game Boy Color: violet.
  gbc: {
    bg: ["#211c2b", "#1c1828", "#261a40"],
    ambient: "124 58 237",
    top: "109 40 217",
    wash: "91 33 182",
    stripes: ["109 40 217", "167 139 250", "124 58 237", "196 181 253"],
    edge: ["#ede9fe", "#a78bfa", "#7c3aed", "#5b21b6"],
    glow: "167 139 250",
    glowWarm: "217 70 239",
  },
  // Game Boy Advance: indigo and blue.
  gba: {
    bg: ["#1e1e2c", "#191a28", "#1a1f44"],
    ambient: "79 70 229",
    top: "67 56 202",
    wash: "37 99 235",
    stripes: ["67 56 202", "129 140 248", "37 99 235", "147 197 253"],
    edge: ["#e0e7ff", "#818cf8", "#4f46e5", "#3730a3"],
    glow: "129 140 248",
    glowWarm: "96 165 250",
  },
  // Mega Drive: deep blue.
  megadrive: {
    bg: ["#1c1f29", "#171b26", "#132042"],
    ambient: "37 99 235",
    top: "30 64 175",
    wash: "29 78 216",
    stripes: ["30 64 175", "96 165 250", "29 78 216", "147 197 253"],
    edge: ["#dbeafe", "#60a5fa", "#2563eb", "#1e40af"],
    glow: "96 165 250",
    glowWarm: "129 140 248",
  },
  // PlayStation: blue.
  playstation: {
    bg: ["#1c1f28", "#171b25", "#152741"],
    ambient: "59 130 246",
    top: "29 78 216",
    wash: "14 116 144",
    stripes: ["29 78 216", "96 165 250", "2 132 199", "125 211 252"],
    edge: ["#e0f2fe", "#7dd3fc", "#0ea5e9", "#0369a1"],
    glow: "125 211 252",
    glowWarm: "129 140 248",
  },
  // PlayStation 2: electric blue.
  ps2: {
    bg: ["#181c26", "#131824", "#0f2347"],
    ambient: "37 99 235",
    top: "29 78 216",
    wash: "30 64 175",
    stripes: ["29 78 216", "59 130 246", "37 99 235", "56 189 248"],
    edge: ["#dbeafe", "#3b82f6", "#1d4ed8", "#1e3a8a"],
    glow: "59 130 246",
    glowWarm: "56 189 248",
  },
  // Sega Saturn: cool blue and silver.
  saturn: {
    bg: ["#1e2027", "#1a1c23", "#1c2434"],
    ambient: "100 116 139",
    top: "51 65 85",
    wash: "30 64 175",
    stripes: ["71 85 105", "148 163 184", "100 116 139", "203 213 225"],
    edge: ["#f1f5f9", "#cbd5e1", "#64748b", "#334155"],
    glow: "203 213 225",
    glowWarm: "147 197 253",
  },
  // V1 final: PlayStation 3 keeps the violet it had as a fallback card (systemAccent's default).
  ps3: accentTheme(["#8b5cf6", "#c4b5fd"]),
  // V1.3: each system in its own colours (main, accent).
  ps4: paletteTheme("blue", "sky"), // PlayStation 4
  ps5: paletteTheme("sky", "blue"), // PlayStation 5
  psp: paletteTheme("indigo", "blue"), // PSP
  vita: paletteTheme("blue", "cyan"), // PS Vita
  ds: paletteTheme("rose", "pink"), // Nintendo DS
  n3ds: paletteTheme("red", "rose"), // Nintendo 3DS
  wii: paletteTheme("sky", "slate"), // Wii
  wiiu: paletteTheme("cyan", "sky"), // Wii U
  switch: paletteTheme("red", "cyan"), // Nintendo Switch
  gamecube: paletteTheme("violet", "indigo"), // GameCube
  virtualboy: paletteTheme("red", "rose"), // Virtual Boy
  fds: paletteTheme("red", "amber"), // Famicom Disk System
  n64dd: paletteTheme("emerald", "blue"), // Nintendo 64DD
  mastersystem: paletteTheme("red", "slate"), // Master System
  gamegear: paletteTheme("blue", "indigo"), // Game Gear
  sega32x: paletteTheme("red", "orange"), // 32X
  megacd: paletteTheme("blue", "indigo"), // Mega-CD
  sg1000: paletteTheme("red", "sky"), // SG-1000
  dreamcast: paletteTheme("orange", "slate"), // Dreamcast
  atari2600: paletteTheme("orange", "amber"), // Atari 2600
  atari5200: paletteTheme("slate", "violet"), // Atari 5200
  atari7800: paletteTheme("orange", "fuchsia"), // Atari 7800
  jaguar: paletteTheme("red", "rose"), // Atari Jaguar
  lynx: paletteTheme("amber", "orange"), // Atari Lynx
  xbox: paletteTheme("green", "emerald"), // Xbox
  xbox360: paletteTheme("green", "slate"), // Xbox 360
  xboxone: paletteTheme("green", "emerald"), // Xbox One
  xboxseries: paletteTheme("green", "emerald"), // Xbox Series X
  pcengine: paletteTheme("orange", "red"), // PC Engine
  pcenginecd: paletteTheme("orange", "amber"), // PC Engine CD-ROM²
  supergrafx: paletteTheme("blue", "orange"), // SuperGrafx
  pcfx: paletteTheme("purple", "fuchsia"), // PC-FX
  neogeoaes: paletteTheme("amber", "yellow"), // Neo Geo AES
  neogeomvs: paletteTheme("red", "orange"), // Neo Geo MVS
  neogeocd: paletteTheme("yellow", "blue"), // Neo Geo CD
  ngp: paletteTheme("slate", "indigo"), // Neo Geo Pocket
  ngpc: paletteTheme("indigo", "rose"), // Neo Geo Pocket Color
  threedo: paletteTheme("amber", "red"), // 3DO
};

/** A system without console art: the same card in its tile accent (systemAccent). */
export function accentTheme([accent, accentLight]: [string, string]): GlossyTheme {
  const a = triplet(accent);
  const l = triplet(accentLight);
  return {
    bg: ["#211e28", "#1c1925", "#231b33"],
    ambient: a,
    top: a,
    wash: a,
    stripes: [a, l, a, l],
    edge: ["#f5f3ff", accentLight, accent, accent],
    glow: l,
    glowWarm: a,
  };
}

/**
 * V1.5: how far right the counter may reach on each card, in cqw (percent of the card's width),
 * before it would meet the console: [on one line, wrapped to two]. Each is the console's
 * leftmost opaque pixel in the band that counter covers (one line: from 75% of the card's
 * height down; two lines: from 67.5%), at card widths 260 to 440, less a 0.5% gap; globals.css
 * ("7. Counter") takes off the counter's own inset and picks between them. A console lifted off
 * the floor leaves the one-line band open (99.5). Measured from the art with
 * ~/.my-game-dex/ux/v16-room.mjs (MGD_BANDS); re-measure when a console's art or placement changes.
 */
export const COUNTER_ROOM: Record<ConsoleKind, [line: number, wrapped: number]> = {
  snes: [52.8, 52.8],
  nes: [51.5, 51.5],
  n64: [64.8, 64.8],
  gameboy: [55.4, 55.4],
  gbc: [55.9, 55.9],
  gba: [43.4, 43.1],
  megadrive: [42.2, 42.2],
  playstation: [52.1, 52.1],
  ps2: [49.8, 49.8],
  saturn: [99.5, 38.7],
  ps3: [99.5, 28.9],
  ps4: [50.1, 38],
  ps5: [42.1, 42.1],
  psp: [42.1, 39.7],
  vita: [42.4, 39.6],
  ds: [51.5, 51.5],
  n3ds: [51.6, 51.6],
  wii: [46.3, 46.3],
  wiiu: [42.3, 42.3],
  switch: [42.2, 40.1],
  gamecube: [49.8, 42.3],
  virtualboy: [49.8, 49.8],
  fds: [42.3, 42.3],
  n64dd: [42.2, 42.2],
  mastersystem: [46.8, 38.1],
  gamegear: [41.6, 39.6],
  sega32x: [99.5, 36.1],
  megacd: [42.3, 42.3],
  sg1000: [99.5, 39],
  dreamcast: [53.5, 37.1],
  atari2600: [43.2, 38.9],
  atari5200: [43.3, 42.2],
  atari7800: [99.5, 39.7],
  jaguar: [99.5, 36.1],
  lynx: [41.5, 39.8],
  xbox: [65, 42.4],
  xbox360: [49.9, 49.9],
  xboxone: [54.9, 54.9],
  xboxseries: [55.1, 55.1],
  pcengine: [42.4, 42.2],
  pcenginecd: [56.4, 42.3],
  supergrafx: [43.8, 42.3],
  pcfx: [42.2, 42.2],
  neogeoaes: [42.2, 42.2],
  neogeomvs: [42.3, 42.3],
  neogeocd: [42.2, 42.2],
  ngp: [43.7, 43.2],
  ngpc: [44.4, 44],
  threedo: [42.2, 42.2],
};

/** A card without console art keeps the muted controller on the right: the counter may use half the card. */
const FALLBACK_COUNTER_ROOM: [number, number] = [56, 56];

/** The theme, the console's box and the counter's room, as the CSS variables globals.css reads. */
export function glossyStyle(theme: GlossyTheme, kind: ConsoleKind | null, imageAspect: number | null): React.CSSProperties {
  const vars: Record<string, string> = {
    "--bg-1": theme.bg[0],
    "--bg-2": theme.bg[1],
    "--bg-3": theme.bg[2],
    "--ambient": theme.ambient,
    "--top": theme.top,
    "--wash": theme.wash,
    "--stripe-1": theme.stripes[0],
    "--stripe-1-lit": theme.stripes[1],
    "--stripe-2": theme.stripes[2],
    "--stripe-2-lit": theme.stripes[3],
    "--edge-1": theme.edge[0],
    "--edge-2": theme.edge[1],
    "--edge-3": theme.edge[2],
    "--edge-4": theme.edge[3],
    "--glow": theme.glow,
    "--glow-warm": theme.glowWarm,
  };
  if (kind && imageAspect) {
    const p = CONSOLE_PLACEMENT[kind];
    const width = Math.min(p.maxWidth, (p.maxHeight * imageAspect) / GLOSSY_ASPECT);
    vars["--console-w"] = `${(width * 100).toFixed(1)}%`;
    vars["--console-r"] = `${(p.right * 100).toFixed(1)}%`;
    vars["--console-b"] = `${(p.bottom * 100).toFixed(1)}%`;
  }
  const [line, wrapped] = kind ? COUNTER_ROOM[kind] : FALLBACK_COUNTER_ROOM;
  vars["--counter-room-line"] = String(line);
  vars["--counter-room-wrap"] = String(wrapped);
  return vars as React.CSSProperties;
}
