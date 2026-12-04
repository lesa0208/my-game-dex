import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { isSeedDataEnabled } from "@/config/features";
import { CabinetView } from "@/components/shelf/game-cabinet";
import { ShelfView } from "@/components/shelf/shelf-browser";
import { type MediaKind, sampleItem, type ShelfItem } from "@/features/shelf/browse";
import { getPreviewShelf } from "@/features/shelf/queries";
import { cn } from "@/lib/utils";

/** Blocking, so a build without sample data answers with the not-found page before anything is sent. */
export const instant = false;

export const metadata: Metadata = {
  title: "Cabinet prototype (V2.3)",
  robots: { index: false, follow: false },
};

/**
 * V2.3: the physical game cabinet prototype beside the current shelf, on the sample collection
 * (getPreviewShelf: the seed shelf, never catalog or collector records) and a few fixed sample items. Only
 * where sample data is enabled (development, or ENABLE_SEED_DATA on a preview build).
 */
const href = (slug: string) => `/design/cabinet#${slug}`;
const items = (system: string, media: MediaKind) => (getPreviewShelf(system)?.games ?? []).map((game) => sampleItem(game, media, href(game.slug)));

/** A sample item whose physical format isn't recorded: the existing neutral placeholder (no shell is guessed). */
function unrecorded(base: ShelfItem, key: string, title: string, details: string, extra: Partial<ShelfItem> = {}): ShelfItem {
  return { ...base, key, href: href(key), title, labelSeed: key, media: null, details, format: null, ...extra };
}

function collections() {
  const snes = items("snes", "snes-cart");
  // One game twice (another region): its copies get the detail line, as on a real shelf.
  const snesDense = [...snes, { ...snes[3], key: `${snes[3].key}-pal`, region: "PAL", media: { kind: "snes-cart" as const, region: "PAL" as const } }];
  const md = items("mega-drive", "md-cart");
  const ps1 = items("playstation", "ps1-case");
  const ps2Titles = ["Shadow of the Colossus", "Ico", "Ōkami", "Katamari Damacy", "Jak and Daxter: The Precursor Legacy", "Ratchet & Clank"];
  const ps2 = ps2Titles.map((title, i) => unrecorded(ps1[i % ps1.length], `ps2-${i}`, title, "PS2 · DVD case (no model yet)"));
  const mixed = [
    ...md.slice(0, 3),
    unrecorded(md[0], "md-unrecorded", "Format not recorded", "Mega Drive · format not recorded"),
    { ...md[3], key: "md-private", href: href("md-private"), title: "My homebrew cartridge", privateGame: true },
    unrecorded(md[1], "md-unrecorded-2", "A game whose shell the record doesn't decide", "Mega Drive · format not recorded"),
  ];
  return [
    { slug: "snes", title: "A dense SNES collection", note: `${snesDense.length} cartridges: four full rows on a desktop and one more`, items: snesDense, frame: "snes-cart" as MediaKind | null, label: "SNES" },
    { slug: "game-boy", title: "A smaller Game Boy collection", note: "6 cartridges", items: items("game-boy", "gb-cart"), frame: "gb-cart" as MediaKind | null, label: "Game Boy" },
    { slug: "playstation", title: "PlayStation jewel cases", note: "5 cases", items: ps1, frame: "ps1-case" as MediaKind | null, label: "PlayStation" },
    {
      slug: "ps2",
      title: "DVD-style cases (PlayStation 2)",
      note: "There is no DVD case model yet (a V3 asset), so these stand as the existing neutral placeholder",
      items: ps2,
      frame: null,
      label: "PS2",
    },
    { slug: "n64", title: "A partially filled shelf (Nintendo 64)", note: "6 cartridges: a partial row at most widths", items: items("n64", "n64-cart"), frame: "n64-cart" as MediaKind | null, label: "N64" },
    {
      slug: "fallback",
      title: "Fallback models and a private game (Mega Drive)",
      note: "Two copies whose format isn't recorded, and a private game with its blank label and lock",
      items: mixed,
      frame: "md-cart" as MediaKind | null,
      label: "Mega Drive",
    },
  ];
}

const VIEWS = [
  { key: "both", label: "Compare" },
  { key: "proposed", label: "Proposed" },
  { key: "current", label: "Current" },
] as const;
type View = (typeof VIEWS)[number]["key"];

export default async function CabinetPrototypePage({ searchParams }: { searchParams: Promise<{ view?: string; only?: string }> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const { view: requested, only } = await searchParams;
  const view: View = VIEWS.some((v) => v.key === requested) ? (requested as View) : "both";
  const shown = collections().filter((c) => !only || c.slug === only);

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-4 md:px-6 md:py-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Cabinet prototype</h1>
      <p className="mt-3 flex items-start gap-2.5 rounded-lg border border-highlight/25 bg-highlight/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
        <FlaskConical aria-hidden="true" className="mt-px size-4 shrink-0 text-highlight" />
        <span>
          <strong className="font-medium text-foreground">V2.3 visual prototype.</strong> Sample games on the proposed cabinet and on the current shelf. Not your
          collection and not catalog data. Labels stay blank: no sample game has an approved label.
        </span>
      </p>
      <nav aria-label="Prototype view" className="mt-4">
        <ul className="flex gap-2">
          {VIEWS.map((v) => (
            <li key={v.key}>
              <Link
                href={v.key === "both" ? "/design/cabinet" : `/design/cabinet?view=${v.key}`}
                aria-current={v.key === view ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring",
                  v.key === view ? "border-primary/50 bg-primary/15 text-foreground" : "border-white/10 text-muted-foreground hover:text-foreground",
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
          {view !== "current" ? (
            <div className="mt-4" data-shelf="proposed">
              {view === "both" ? <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Proposed: cabinet</h3> : null}
              <CabinetView items={c.items} frame={c.frame} systemLabel={c.label} favorites />
            </div>
          ) : null}
          {view !== "proposed" ? (
            <div className="mt-6" data-shelf="current">
              {view === "both" ? <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Current: shelf</h3> : null}
              <ShelfView items={c.items} frame={c.frame} systemLabel={c.label} favorites />
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}
