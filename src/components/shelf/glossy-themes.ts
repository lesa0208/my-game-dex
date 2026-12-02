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

export const CONSOLE_PLACEMENT: Record<ConsoleKind, ConsolePlacement> = {
  snes: HOME,
  nes: HOME,
  n64: HOME,
  playstation: HOME,
  megadrive: HOME,
  ps2: { maxWidth: 0.5, maxHeight: 0.82, right: 0.05, bottom: 0.05 },
  saturn: { maxWidth: 0.54, maxHeight: 0.6, right: 0.025, bottom: 0.08 },
  gameboy: HANDHELD,
  gbc: HANDHELD,
  gba: { maxWidth: 0.54, maxHeight: 0.6, right: 0.04, bottom: 0.1 },
};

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
};

const triplet = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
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

/** The theme and the console's box, as the CSS variables globals.css reads. */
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
  return vars as React.CSSProperties;
}
