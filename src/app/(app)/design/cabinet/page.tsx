import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { isSeedDataEnabled } from "@/config/features";
import { CabinetView } from "@/components/shelf/game-cabinet";
import { COMPLETENESS, type DrawnMedia, type MediaKind, type Region, sampleItem, type ShelfItem } from "@/features/shelf/browse";
import { getPreviewShelf } from "@/features/shelf/queries";
import { cn } from "@/lib/utils";

import { VariantACabinet } from "./variant-a";

/** Blocking, so a build without sample data answers with the not-found page before anything is sent. */
export const instant = false;

export const metadata: Metadata = {
  title: "Cabinet prototype (V2.3d)",
  robots: { index: false, follow: false },
};

/**
 * V2.3d: the physical game cabinet prototype. The candidate (shown by default) is Variant B
 * simplified: a compact title over each shell, and on hover and focus the full title only. Each
 * sample collection can also be shown in the earlier presentations, on the same cabinet, lights,
 * shells and data: V2.3b (stands), Variant A (no title until hover or focus) and Variant B (a compact
 * title, the copy's details on hover and focus). Sample data only
 * (getPreviewShelf: the seed shelf, never catalog or collector records) and a few fixed sample
 * items; served only where sample data is enabled (development, or ENABLE_SEED_DATA on a preview build).
 */
const href = (slug: string) => `/design/cabinet#${slug}`;
const items = (system: string, media: MediaKind) => (getPreviewShelf(system)?.games ?? []).map((game) => sampleItem(game, media, href(game.slug)));
const complete = (value: "cib" | "boxed" | "loose") => ({ ...COMPLETENESS.find((c) => c.value === value)! });

/** V3.1: a sample item in a keep case: a base item renamed, drawn in `media`. */
function keepCase(base: ShelfItem, key: string, title: string, media: DrawnMedia): ShelfItem {
  return { ...base, key, href: href(key), title, labelSeed: key, media, region: null };
}

/** A sample item whose physical format and facts aren't recorded: the existing neutral placeholder, nothing invented. */
function unrecorded(base: ShelfItem, key: string, title: string, extra: Partial<ShelfItem> = {}): ShelfItem {
  return { ...base, key, href: href(key), title, labelSeed: key, media: null, region: null, completeness: null, condition: null, format: null, ...extra };
}

/** A sample copy: a base item renamed, with its own region, completeness and shell region. */
function copyOf(base: ShelfItem, key: string, title: string, region: Region, value: "cib" | "boxed" | "loose", recordedRegion: string = region): ShelfItem {
  return {
    ...base,
    key,
    href: href(key),
    title,
    labelSeed: key,
    region: recordedRegion,
    completeness: complete(value),
    media: base.media ? { kind: base.media.kind, region } : null,
  };
}

type Collection = { slug: string; title: string; note: string; items: ShelfItem[]; frame: MediaKind | null; label: string; owned?: ReadonlySet<string> };

function collections(): Collection[] {
  const snes = items("snes", "snes-cart");
  const gb = items("game-boy", "gb-cart");
  const n64 = items("n64", "n64-cart");
  const md = items("mega-drive", "md-cart");
  const ps1 = items("playstation", "ps1-case");
  const nes = items("nes", "nes-cart");
  // One game twice (another region), as on a real shelf.
  const snesDense = [...snes, { ...snes[3], key: `${snes[3].key}-pal`, href: href(`${snes[3].key}-pal`), region: "PAL", media: { kind: "snes-cart" as const, region: "PAL" as const } }];
  const ps2Titles = ["Shadow of the Colossus", "Ico", "Ōkami", "Katamari Damacy", "Jak and Daxter: The Precursor Legacy", "Ratchet & Clank"];
  // V3.1: the PlayStation 2's keep case, the standard black one (a blue case only from verified packaging).
  const ps2 = ps2Titles.map((title, i) => keepCase(ps1[i % ps1.length], `ps2-${i}`, title, { kind: "ps2-case", region: "NTSC-U" }));
  // V3.1: every keep case model, the blue PlayStation 2 variant included.
  const cases = (
    [
      ["ps2-black", "PlayStation 2", { kind: "ps2-case", region: "NTSC-U" }],
      ["ps2-blue", "PlayStation 2 (blue case)", { kind: "ps2-case", region: "NTSC-U", variant: "blue" }],
      ["xbox", "Xbox", { kind: "xbox-case", region: "NTSC-U" }],
      ["xbox-360", "Xbox 360", { kind: "x360-case", region: "NTSC-U" }],
      ["gamecube", "GameCube", { kind: "gc-case", region: "NTSC-U" }],
      ["wii", "Wii", { kind: "wii-case", region: "NTSC-U" }],
      ["wii-u", "Wii U", { kind: "wiiu-case", region: "NTSC-U" }],
    ] as const
  ).map(([key, system, media]) => ({ ...keepCase(ps1[0], `case-${key}`, `${system.startsWith("Xbox") ? "An" : "A"} ${system} game`, media), systemLabel: system }));
  // V3.2: each platform's regional shells side by side (the Super Famicom uses the PAL shell: they are the same moulding).
  const regional = (
    [
      ["md", "Mega Drive (Genesis, PAL)", { kind: "md-cart", region: "NTSC-U" }],
      ["md-jp", "Mega Drive (Japan)", { kind: "md-jp-cart", region: "NTSC-J" }],
      ["saturn", "Saturn (Japan, PAL)", { kind: "saturn-case", region: "NTSC-J" }],
      ["saturn-na", "Saturn (North America)", { kind: "saturn-long-case", region: "NTSC-U" }],
      ["snes-pal", "SNES (PAL)", { kind: "snes-cart", region: "PAL" }],
      ["sfc", "Super Famicom", { kind: "snes-cart", region: "NTSC-J" }],
      ["snes-us", "SNES (North America)", { kind: "snes-cart", region: "NTSC-U" }],
      ["nes", "NES Game Pak", { kind: "nes-cart", region: "NTSC-U" }],
      ["famicom", "Famicom", { kind: "famicom-cart", region: "NTSC-J" }],
      ["gc", "GameCube (North America, PAL)", { kind: "gc-case", region: "NTSC-U" }],
      ["gc-jp", "GameCube (Japan)", { kind: "gc-jp-case", region: "NTSC-J" }],
      ["sgx", "SuperGrafx HuCard", { kind: "hucard", region: "NTSC-J" }],
    ] as const
  ).map(([key, system, media]) => ({ ...keepCase(md[0], `regional-${key}`, system, media), systemLabel: system }));
  // V3.3: the Blu-ray cases, then beside DVD, jewel and cartridge shells.
  const bluRay = (
    [
      ["ps3", "PlayStation 3", { kind: "ps3-case", region: "NTSC-U" }],
      ["ps4", "PlayStation 4", { kind: "ps4-case", region: "NTSC-U" }],
      ["ps5", "PlayStation 5", { kind: "ps5-case", region: "NTSC-U" }],
      ["xbox-one", "Xbox One", { kind: "xone-case", region: "NTSC-U" }],
      ["xbox-series", "Xbox Series X", { kind: "xseries-case", region: "NTSC-U" }],
    ] as const
  ).map(([key, system, media]) => ({ ...keepCase(ps1[0], `blu-ray-${key}`, `${system.startsWith("Xbox") ? "An" : "A"} ${system} game`, media), systemLabel: system }));
  // V3.4: the CD jewel cases: the Dreamcast's three regional inserts, then the generic case its platforms share.
  const cd = (
    [
      ["dc-jp", "Dreamcast (Japan)", { kind: "dc-case", region: "NTSC-J" }],
      ["dc-pal", "Dreamcast (PAL)", { kind: "dc-case", region: "PAL" }],
      ["dc-na", "Dreamcast (North America)", { kind: "dc-case", region: "NTSC-U" }],
      ["jewel", "Generic jewel case", { kind: "jewel-case", region: "NTSC-U" }],
      ["mega-cd", "Mega-CD", { kind: "jewel-case", region: "NTSC-U" }],
      ["pce-cd", "PC Engine CD-ROM²", { kind: "jewel-case", region: "NTSC-U" }],
      ["neo-geo-cd", "Neo Geo CD", { kind: "jewel-case", region: "NTSC-U" }],
      ["3do", "3DO", { kind: "jewel-case", region: "NTSC-U" }],
    ] as const
  ).map(([key, system, media]) => ({ ...keepCase(ps1[0], `cd-${key}`, system, media), systemLabel: system }));
  // V3.5: the six modern handhelds' retail cases (always the case, whatever the medium inside), then the retro handheld
  // cartridges, the clear Game Boy Color variant among them.
  const handheldCases = (
    [
      ["ds", "Nintendo DS", { kind: "ds-case", region: "NTSC-U" }],
      ["3ds", "Nintendo 3DS", { kind: "3ds-case", region: "NTSC-U" }],
      ["psp", "PSP", { kind: "psp-case", region: "NTSC-U" }],
      ["vita", "PS Vita", { kind: "vita-case", region: "NTSC-U" }],
      ["switch", "Nintendo Switch", { kind: "switch-case", region: "NTSC-U" }],
      ["switch-2", "Nintendo Switch 2", { kind: "switch2-case", region: "NTSC-U" }],
    ] as const
  ).map(([key, system, media]) => ({ ...keepCase(gb[0], `handheld-${key}`, system, media), systemLabel: system }));
  const handheldCarts = (
    [
      ["gbc", "Game Boy Color", { kind: "gbc-cart", region: "NTSC-U" }],
      ["gbc-clear", "Game Boy Color (clear)", { kind: "gbc-cart", region: "NTSC-U", variant: "clear" }],
      ["game-gear", "Game Gear", { kind: "gg-cart", region: "NTSC-U" }],
      ["lynx", "Atari Lynx", { kind: "lynx-cart", region: "NTSC-U" }],
      ["ngp", "Neo Geo Pocket", { kind: "ngp-cart", region: "NTSC-U" }],
      ["ngpc", "Neo Geo Pocket Color", { kind: "ngpc-cart", region: "NTSC-U" }],
      ["ws", "WonderSwan", { kind: "ws-cart", region: "NTSC-U" }],
      ["wsc", "WonderSwan Color", { kind: "wsc-cart", region: "NTSC-U" }],
    ] as const
  ).map(([key, system, media]) => ({ ...keepCase(gb[0], `handheld-${key}`, system, media), systemLabel: system }));
  // V3.6: the retro cartridges and the Famicom Disk System's disk card.
  const retro = (
    [
      ["sms", "Master System", { kind: "sms-cart", region: "NTSC-U" }],
      ["32x", "32X", { kind: "32x-cart", region: "NTSC-U" }],
      ["aes", "Neo Geo AES", { kind: "aes-cart", region: "NTSC-U" }],
      ["mvs", "Neo Geo MVS", { kind: "mvs-cart", region: "NTSC-U" }],
      ["vb", "Virtual Boy", { kind: "vb-cart", region: "NTSC-U" }],
      ["fds", "Famicom Disk System", { kind: "fds-disk", region: "NTSC-J" }],
      ["2600", "Atari 2600", { kind: "2600-cart", region: "NTSC-U" }],
      ["5200", "Atari 5200", { kind: "5200-cart", region: "NTSC-U" }],
      ["7800", "Atari 7800", { kind: "7800-cart", region: "NTSC-U" }],
      ["jaguar", "Atari Jaguar", { kind: "jaguar-cart", region: "NTSC-U" }],
    ] as const
  ).map(([key, system, media]) => ({ ...keepCase(gb[0], `retro-${key}`, system, media), systemLabel: system }));
  const mixed = [
    { ...snes[0], systemLabel: "SNES" },
    ...(nes[0] ? [{ ...nes[0], systemLabel: "NES" }] : []),
    { ...n64[0], systemLabel: "N64" },
    { ...gb[0], systemLabel: "Game Boy" },
    { ...md[0], systemLabel: "Mega Drive" },
    { ...ps1[0], systemLabel: "PlayStation" },
    { ...snes[5], systemLabel: "SNES" },
    unrecorded(md[1], "mixed-unrecorded", "A copy whose format isn't recorded", { systemLabel: "PS2" }),
  ];
  const copies = [
    copyOf(snes[0], "zelda-ntsc", "The Legend of Zelda: A Link to the Past", "NTSC-U", "cib", "NTSC-U/C"),
    copyOf(snes[1], "zelda-pal", "The Legend of Zelda: A Link to the Past", "PAL", "loose"),
    copyOf(snes[2], "zelda-pal-2", "The Legend of Zelda: A Link to the Past", "PAL", "boxed"),
    copyOf(snes[3], "metroid-ntsc", "Super Metroid", "NTSC-U", "cib"),
    copyOf(snes[4], "metroid-jp", "Super Metroid", "NTSC-J", "loose"),
    copyOf(snes[5], "f-zero", "F-Zero", "PAL", "cib"),
  ];
  const longTitles = [
    copyOf(snes[0], "tmnt", "Teenage Mutant Ninja Turtles IV: Turtles in Time", "NTSC-U", "cib"),
    copyOf(snes[1], "power-rangers", "Mighty Morphin Power Rangers: The Fighting Edition", "NTSC-U", "boxed"),
    copyOf(snes[2], "smrpg", "Super Mario RPG: Legend of the Seven Stars", "NTSC-U", "loose"),
    copyOf(snes[3], "maximum-carnage", "Spider-Man and Venom: Maximum Carnage", "PAL", "cib"),
    copyOf(snes[4], "tournament", "Teenage Mutant Ninja Turtles: Tournament Fighters", "PAL", "loose"),
    copyOf(snes[5], "star-fox", "Star Fox", "PAL", "cib"),
    copyOf(snes[6], "indiana", "Indiana Jones' Greatest Adventures", "NTSC-U", "boxed"),
    copyOf(snes[7], "jedi", "Super Star Wars: Return of the Jedi", "NTSC-U", "cib"),
    unrecorded(snes[8], "tmnt-unrecorded", "Teenage Mutant Ninja Turtles IV: Turtles in Time"),
  ];
  const privateGames = [
    ...md.slice(0, 2),
    { ...md[2], key: "md-private", href: href("md-private"), title: "My homebrew cartridge", privateGame: true },
    {
      ...md[3],
      key: "md-private-2",
      href: href("md-private-2"),
      title: "Untitled prototype from a 1993 trade show demo",
      privateGame: true,
      region: null,
      completeness: null,
      condition: null,
    },
    unrecorded(md[4] ?? md[0], "md-unrecorded", "A copy whose format isn't recorded"),
  ];
  return [
    { slug: "snes", title: "A dense SNES collection", note: `${snesDense.length} cartridges: four full rows on a desktop and a single item in the last`, items: snesDense, frame: "snes-cart", label: "SNES" },
    { slug: "game-boy", title: "Game Boy", note: `${gb.length} cartridges`, items: gb, frame: "gb-cart", label: "Game Boy" },
    { slug: "n64", title: "Nintendo 64, a partial row", note: `${n64.length} cartridges`, items: n64, frame: "n64-cart", label: "N64" },
    { slug: "mega-drive", title: "Mega Drive", note: `${md.length} cartridges`, items: md, frame: "md-cart", label: "Mega Drive" },
    { slug: "playstation", title: "PlayStation jewel cases", note: `${ps1.length} cases`, items: ps1, frame: "ps1-case", label: "PlayStation" },
    { slug: "ps2", title: "PlayStation 2 keep cases (V3.1)", note: `${ps2.length} cases, the platform's standard black case`, items: ps2, frame: "ps2-case", label: "PS2" },
    { slug: "regional", title: "Regional shells (V3.2)", note: "Each platform's regional shells side by side, at their real sizes relative to each other", items: regional, frame: null, label: "Mixed" },
    { slug: "blu-ray", title: "Blu-ray cases (V3.3)", note: "The PlayStation 3, 4 and 5, Xbox One and Xbox Series X cases, each in its own proportions", items: bluRay, frame: null, label: "Mixed" },
    {
      slug: "mixed-media",
      title: "Blu-ray cases beside DVD, jewel cases and cartridges (V3.3)",
      note: "Each shell at its real size relative to the others, on one baseline",
      items: [{ ...snes[0], systemLabel: "SNES" }, { ...ps1[0], systemLabel: "PlayStation" }, cases[0], bluRay[0], cases[5], bluRay[2], cases[3], bluRay[3], bluRay[4]],
      frame: null,
      label: "Mixed",
    },
    { slug: "cd-cases", title: "CD jewel cases (V3.4)", note: "The Dreamcast's regional inserts and the generic jewel case, blank: nothing printed but each region's standard template", items: cd, frame: null, label: "Mixed" },
    {
      slug: "cd-mixed",
      title: "CD jewel cases beside cartridges, DVD and Blu-ray cases (V3.4)",
      note: "Each shell at its real size relative to the others, on one baseline",
      items: [{ ...snes[0], systemLabel: "SNES" }, cd[0], { ...ps1[0], systemLabel: "PlayStation" }, cd[3], cases[0], cd[1], bluRay[2], { ...md[0], systemLabel: "Mega Drive" }, cd[2], { ...gb[0], systemLabel: "Game Boy" }],
      frame: null,
      label: "Mixed",
    },
    { slug: "handheld-cases", title: "Handheld retail cases (V3.5)", note: "The DS, 3DS, PSP, PS Vita, Switch and Switch 2 cases, each in its own proportions: always the case, never the card or UMD", items: handheldCases, frame: null, label: "Mixed" },
    { slug: "handheld-carts", title: "Retro handheld cartridges (V3.5)", note: "Game Boy Color (black, and the clear variant), Game Gear, Lynx, Neo Geo Pocket and Pocket Color, WonderSwan and WonderSwan Color", items: handheldCarts, frame: null, label: "Mixed" },
    {
      slug: "handheld-mixed",
      title: "Handheld cases and cartridges beside other media (V3.5)",
      note: "Each shell at its real size relative to the others, on one baseline",
      items: [{ ...gb[0], systemLabel: "Game Boy" }, handheldCarts[0], handheldCases[0], handheldCarts[2], { ...ps1[0], systemLabel: "PlayStation" }, handheldCases[2], handheldCarts[6], handheldCases[4], cases[0], handheldCarts[4], handheldCases[3], bluRay[1]],
      frame: null,
      label: "Mixed",
    },
    { slug: "retro-media", title: "Retro cartridges and the disk card (V3.6)", note: "Master System, 32X, Neo Geo AES and MVS, Virtual Boy, the Famicom Disk System's disk card, Atari 2600, 5200, 7800 and Jaguar", items: retro, frame: null, label: "Mixed" },
    {
      slug: "retro-mixed",
      title: "Retro cartridges beside other media (V3.6)",
      note: "Each shell at its real size relative to the others, on one baseline",
      items: [{ ...snes[0], systemLabel: "SNES" }, retro[0], retro[2], { ...md[0], systemLabel: "Mega Drive" }, retro[1], retro[5], { ...gb[0], systemLabel: "Game Boy" }, retro[6], retro[9], { ...ps1[0], systemLabel: "PlayStation" }, retro[3], retro[4], retro[7], handheldCarts[2], retro[8], { ...nes[0] ?? snes[1], systemLabel: nes[0] ? "NES" : "SNES" }],
      frame: null,
      label: "Mixed",
    },
    { slug: "keep-cases", title: "Every keep case model (V3.1)", note: "The six platforms' cases and the blue PlayStation 2 variant, each in its own proportions", items: cases, frame: null, label: "Mixed" },
    {
      slug: "mixed-cases",
      title: "Mixed cartridges, jewel cases and keep cases (V3.1)",
      note: "Each shell at its real size relative to the others, on one baseline",
      items: [...mixed.slice(0, 6), cases[0], cases[5], cases[3], mixed[7]],
      frame: null,
      label: "Mixed",
    },
    { slug: "mixed", title: "Mixed physical formats", note: "Each shell at its real size relative to the others, on one baseline", items: mixed, frame: null, label: "Mixed" },
    { slug: "copies", title: "Several copies of the same game", note: "Three copies of one game and two of another: identical shells, separate items", items: copies, frame: "snes-cart", label: "SNES" },
    { slug: "long-titles", title: "Very long titles", note: "Long titles change nothing in the shelf; the last copy has nothing recorded", items: longTitles, frame: "snes-cart", label: "SNES" },
    { slug: "private", title: "Private games (Mega Drive)", note: "Two private games with blank labels, and a copy whose format isn't recorded", items: privateGames, frame: "md-cart", label: "Mega Drive" },
    {
      slug: "ownership",
      title: "The ownership indicator (Game Boy)",
      note: "As a future Explore or Wishlist shelf would use it; never in My Collection. The amber star marks the three the collector owns",
      items: gb,
      frame: "gb-cart",
      label: "Game Boy",
      owned: new Set(gb.filter((_, i) => i % 2 === 0).map((item) => item.key)),
    },
  ];
}

// V2.3d: the candidate (Variant B, title-only) first and by default; the earlier presentations stay for comparison.
const SHOWS = [
  { key: "d", label: "V2.3d candidate" },
  { key: "compare", label: "Variant B → V2.3d" },
  { key: "all", label: "Compare all four" },
  { key: "v23b", label: "V2.3b" },
  { key: "a", label: "Variant A" },
  { key: "b", label: "Variant B" },
] as const;
type Show = (typeof SHOWS)[number]["key"];

const PRESENTATIONS = [
  { key: "d", heading: "V2.3d candidate: Variant B, title only" },
  { key: "b", heading: "Variant B (V2.3c): minimal title overlay with details" },
  { key: "v23b", heading: "V2.3b: stands" },
  { key: "a", heading: "Variant A (V2.3c): pure physical collection" },
] as const;

/** Which presentations a view shows: one, the candidate against Variant B, or all four. */
const showsPresentation = (show: Show, key: (typeof PRESENTATIONS)[number]["key"]) =>
  show === "all" || show === key || (show === "compare" && (key === "b" || key === "d"));

export default async function CabinetPrototypePage({ searchParams }: { searchParams: Promise<{ show?: string; only?: string; titles?: string }> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const { show: requested, only, titles } = await searchParams;
  const show: Show = SHOWS.some((v) => v.key === requested) ? (requested as Show) : "d";
  const shown = collections().filter((c) => !only || c.slug === only);
  const query = (key: Show) => {
    const params = new URLSearchParams();
    if (key !== "d") params.set("show", key);
    if (only) params.set("only", only);
    const s = params.toString();
    return s ? `/design/cabinet?${s}` : "/design/cabinet";
  };

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-4 md:px-6 md:py-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Cabinet prototype</h1>
      <p className="mt-3 flex items-start gap-2.5 rounded-lg border border-highlight/25 bg-highlight/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
        <FlaskConical aria-hidden="true" className="mt-px size-4 shrink-0 text-highlight" />
        <span>
          <strong className="font-medium text-foreground">V2.3d visual prototype.</strong> The candidate is Variant B simplified: each game shows its title on
          one line, and hover or focus shows its full title, nothing else. The earlier presentations stay for comparison. Sample games, not your
          collection and not catalog data. Labels stay blank: no sample game has an approved label. On a touch screen, a tap opens the game.
        </span>
      </p>
      <nav aria-label="Prototype presentation" className="mt-4">
        <ul className="flex flex-wrap gap-2">
          {SHOWS.map((v) => (
            <li key={v.key}>
              <Link
                href={query(v.key)}
                aria-current={v.key === show ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring",
                  v.key === show ? "border-primary/50 bg-primary/15 text-foreground" : "border-white/10 text-muted-foreground hover:text-foreground",
                )}
              >
                {v.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {shown.map((c) => (
        <section key={c.slug} id={c.slug} aria-labelledby={`${c.slug}-title`} className="mt-10" data-collection={c.slug}>
          <h2 id={`${c.slug}-title`} className="text-lg font-semibold">
            {c.title}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{c.note}</p>
          {PRESENTATIONS.filter((p) => showsPresentation(show, p.key)).map((p) => (
            <div key={p.key} className="mt-5" data-variant={p.key}>
              {show === "all" || show === "compare" ? <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{p.heading}</h3> : null}
              {p.key === "v23b" ? (
                <CabinetView items={c.items} frame={c.frame} systemLabel={c.label} owned={c.owned} />
              ) : p.key === "a" ? (
                <VariantACabinet items={c.items} frame={c.frame} systemLabel={c.label} owned={c.owned} titlesFirst={titles === "1"} />
              ) : p.key === "b" ? (
                <CabinetView items={c.items} frame={c.frame} systemLabel={c.label} owned={c.owned} presentation="physical" titles />
              ) : (
                <CabinetView items={c.items} frame={c.frame} systemLabel={c.label} owned={c.owned} presentation="physical" titles details={false} />
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
