import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { isSeedDataEnabled } from "@/config/features";
import { accentTheme, THEMES } from "@/components/shelf/glossy-themes";
import { OpenShelfBay, OpenSystemsShelf } from "@/components/shelf/open-shelf";
import { Cabinet, ShelfBoard, ShelfFillers, ShelfLight } from "@/components/shelf/shelf-parts";
import { SystemTile } from "@/components/shelf/system-tile";
import { systemAccent } from "@/features/shelf/collection";
import { consoleFor } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

/** Blocking, so a build without sample data answers a real 404 before anything is sent. */
export const instant = false;

export const metadata: Metadata = {
  title: "Shelf prototype (V2.1)",
  robots: { index: false, follow: false },
};

/**
 * V2.1: the open-shelf prototype beside the current cabinet, on six fixed sample cards. Fixture
 * data only (no catalog or collector records are read), and only where sample data is enabled
 * (development, or ENABLE_SEED_DATA on a preview build): elsewhere a 404.
 */
const SAMPLE = [
  { slug: "nes", shortName: "NES", maker: "Nintendo", name: "Nintendo Entertainment System", games: 142 },
  { slug: "snes", shortName: "SNES", maker: "Nintendo", name: "Super Nintendo Entertainment System", games: 42 },
  { slug: "nintendo-64", shortName: "N64", maker: "Nintendo", name: "Nintendo 64", games: 28 },
  { slug: "game-boy", shortName: "GB", maker: "Nintendo", name: "Game Boy", games: 118 },
  { slug: "game-boy-advance", shortName: "GBA", maker: "Nintendo", name: "Game Boy Advance", games: 37 },
  { slug: "mega-drive", shortName: "Mega Drive", maker: "Sega", name: "Mega Drive", games: 96 },
] as const;

const VIEWS = [
  { key: "both", label: "Compare" },
  { key: "proposed", label: "Proposed" },
  { key: "current", label: "Current" },
] as const;
type View = (typeof VIEWS)[number]["key"];

function Tile({ system }: { system: (typeof SAMPLE)[number] }) {
  return (
    <SystemTile
      href={`/explore?platform=${system.slug}`}
      platform={system.slug}
      shortName={system.shortName}
      maker={system.maker}
      console={consoleFor(system.slug)}
      accent={systemAccent(system.slug)}
      count={`${system.games} games`}
      fullName={system.name}
    />
  );
}

/** The current shelf, exactly as /collection/systems draws it. */
function CurrentShelf() {
  return (
    <Cabinet>
      <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
        {SAMPLE.map((system) => (
          <li key={system.slug} className="relative flex flex-col">
            <ShelfLight />
            <div className="relative px-3 pt-7 pb-3 sm:px-4">
              <Tile system={system} />
            </div>
            <ShelfBoard />
          </li>
        ))}
        <ShelfFillers count={SAMPLE.length} columns={{ base: 1, sm: 2, xl: 3 }} />
      </ul>
    </Cabinet>
  );
}

/** The card's own hover glow (its theme's), for its reflection on the wood. */
function glowOf(slug: string) {
  const kind = consoleFor(slug);
  return (kind ? THEMES[kind] : accentTheme(systemAccent(slug))).glow;
}

function ProposedShelf() {
  return (
    <OpenSystemsShelf>
      {SAMPLE.map((system) => (
        <OpenShelfBay key={system.slug} glow={glowOf(system.slug)}>
          <Tile system={system} />
        </OpenShelfBay>
      ))}
    </OpenSystemsShelf>
  );
}

export default async function ShelfPrototypePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const requested = (await searchParams).view;
  const view: View = VIEWS.some((v) => v.key === requested) ? (requested as View) : "both";

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-4 md:px-6 md:py-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Shelf prototype</h1>
      <p className="mt-3 flex items-start gap-2.5 rounded-lg border border-highlight/25 bg-highlight/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
        <FlaskConical aria-hidden="true" className="mt-px size-4 shrink-0 text-highlight" />
        <span>
          <strong className="font-medium text-foreground">V2.1 visual prototype.</strong> Six sample system cards with fixed counts, on the proposed open shelves
          and on the current cabinet. Not your collection and not catalog data.
        </span>
      </p>
      <nav aria-label="Prototype view" className="mt-4">
        <ul className="flex gap-2">
          {VIEWS.map((v) => (
            <li key={v.key}>
              <Link
                href={v.key === "both" ? "/design/shelves" : `/design/shelves?view=${v.key}`}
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

      {view !== "current" ? (
        <section aria-labelledby="proposed-shelf" className="mt-6" data-shelf="proposed">
          <h2 id="proposed-shelf" className="mb-3 text-sm font-medium text-muted-foreground">
            Proposed: open shelves
          </h2>
          <ProposedShelf />
        </section>
      ) : null}

      {view !== "proposed" ? (
        <section aria-labelledby="current-shelf" className="mt-10" data-shelf="current">
          <h2 id="current-shelf" className="mb-3 text-sm font-medium text-muted-foreground">
            Current: cabinet
          </h2>
          <CurrentShelf />
        </section>
      ) : null}
    </div>
  );
}

