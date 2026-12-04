import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { isSeedDataEnabled } from "@/config/features";
import { CabinetView } from "@/components/shelf/game-cabinet";
import { COMPLETENESS, type MediaKind, type Region, sampleItem, type ShelfItem } from "@/features/shelf/browse";
import { getPreviewShelf } from "@/features/shelf/queries";
import { cn } from "@/lib/utils";

import { VariantACabinet } from "./variant-a";

/** Blocking, so a build without sample data answers with the not-found page before anything is sent. */
export const instant = false;

export const metadata: Metadata = {
  title: "Cabinet prototype (V2.3c)",
  robots: { index: false, follow: false },
};

/**
 * V2.3c: the physical game cabinet prototype, each sample collection in three presentations on the
 * same cabinet, lights, shells and data: V2.3b (stands), Variant A (the physical collection, its
 * information on hover and focus) and Variant B (a compact title over each shell). Sample data only
 * (getPreviewShelf: the seed shelf, never catalog or collector records) and a few fixed sample
 * items; served only where sample data is enabled (development, or ENABLE_SEED_DATA on a preview build).
 */
const href = (slug: string) => `/design/cabinet#${slug}`;
const items = (system: string, media: MediaKind) => (getPreviewShelf(system)?.games ?? []).map((game) => sampleItem(game, media, href(game.slug)));
const complete = (value: "cib" | "boxed" | "loose") => ({ ...COMPLETENESS.find((c) => c.value === value)! });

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
  const ps2 = ps2Titles.map((title, i) => unrecorded(ps1[i % ps1.length], `ps2-${i}`, title, { details: "PS2 · DVD case (no model yet)" }));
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
    {
      slug: "ps2",
      title: "DVD-format fallback (PlayStation 2)",
      note: "No DVD case model yet (a V3 asset): the existing neutral placeholder, with nothing recorded",
      items: ps2,
      frame: null,
      label: "PS2",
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

const SHOWS = [
  { key: "all", label: "Compare all three" },
  { key: "v23b", label: "V2.3b" },
  { key: "a", label: "Variant A" },
  { key: "b", label: "Variant B" },
] as const;
type Show = (typeof SHOWS)[number]["key"];

const PRESENTATIONS = [
  { key: "v23b", heading: "V2.3b: stands" },
  { key: "a", heading: "Variant A: pure physical collection" },
  { key: "b", heading: "Variant B: minimal title overlay" },
] as const;

export default async function CabinetPrototypePage({ searchParams }: { searchParams: Promise<{ show?: string; only?: string; titles?: string }> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const { show: requested, only, titles } = await searchParams;
  const show: Show = SHOWS.some((v) => v.key === requested) ? (requested as Show) : "all";
  const shown = collections().filter((c) => !only || c.slug === only);
  const query = (key: Show) => {
    const params = new URLSearchParams();
    if (key !== "all") params.set("show", key);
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
          <strong className="font-medium text-foreground">V2.3c visual prototype.</strong> Sample games in three presentations on the same cabinet. Not your
          collection and not catalog data. Labels stay blank: no sample game has an approved label. Hover or focus a game for its information; on a touch
          screen, a tap opens the game, and Variant A&apos;s &ldquo;Show titles&rdquo; shows every title.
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
          {PRESENTATIONS.filter((p) => show === "all" || show === p.key).map((p) => (
            <div key={p.key} className="mt-5" data-variant={p.key}>
              {show === "all" ? <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{p.heading}</h3> : null}
              {p.key === "v23b" ? (
                <CabinetView items={c.items} frame={c.frame} systemLabel={c.label} owned={c.owned} />
              ) : p.key === "a" ? (
                <VariantACabinet items={c.items} frame={c.frame} systemLabel={c.label} owned={c.owned} titlesFirst={titles === "1"} />
              ) : (
                <CabinetView items={c.items} frame={c.frame} systemLabel={c.label} owned={c.owned} presentation="physical" titles />
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
