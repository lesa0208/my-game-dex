import { Copy, FlaskConical, Gamepad2, Info, PackageCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { FeaturedConceptHero, type FeaturedConcept } from "@/components/shelf/featured-concepts";
import { FeaturedShelfHero } from "@/components/shelf/featured-hero";
import { ShelfBrowser } from "@/components/shelf/shelf-browser";
import { Breadcrumbs } from "@/components/shelf/shelf-parts";
import { EmptyShelf } from "@/components/shelf/system-header";
import { isSeedDataEnabled } from "@/config/features";
import { requireViewerWithHandle } from "@/features/account/queries";
import { approvedFeaturedImageFor } from "@/features/media/registry";
import type { ShelfItem, ShelfSort } from "@/features/shelf/browse";
import { getMyShelf, SHELF_LIMIT } from "@/features/shelf/collection";
import { physicalMedia } from "@/features/shelf/copies";
import { featuredLineup } from "@/features/shelf/featured";
import { cn } from "@/lib/utils";

/** Blocking, so a build without sample data answers a real 404 before anything is sent. */
export const instant = false;

export const metadata: Metadata = {
  title: "Featured shelf prototypes (V4.4b)",
  robots: { index: false, follow: false },
};

/**
 * V4.4b: three prototypes of the featured shelf at the top of a system's page, in the context of
 * that page: the signed-in collector's own shelf (read exactly as /collection/systems/<slug> reads
 * it: the real numbers, the real regional form, the shelf controls and the cabinet below,
 * unchanged), with only the featured block swapped. `concept=current` shows today's block for the
 * comparison. Served only where sample data is enabled (development, or ENABLE_SEED_DATA on a
 * preview build): elsewhere a 404. No page of the app uses these components.
 */

const PLATFORMS = ["snes", "mega-drive", "playstation", "game-boy", "nintendo-switch"] as const;
const CONCEPTS = [
  { key: "a", label: "A · Classic Showcase" },
  { key: "b", label: "B · Collector Display" },
  { key: "c", label: "C · Premium Cabinet" },
  { key: "current", label: "Current (V4.4a)" },
] as const;
type Shown = (typeof CONCEPTS)[number]["key"];

/** As the real page: copies have no release year, and no favourites yet. */
const COPY_SORTS: readonly ShelfSort[] = ["title", "added", "acquired", "condition"];
const COPY_NOUN = { one: "copy", many: "copies" };

function forShelfBrowser(item: ShelfItem): ShelfItem {
  const shown = { ...item };
  delete shown.platformName;
  delete shown.edition;
  return shown;
}

export default async function FeaturedPrototypesPage({ searchParams }: { searchParams: Promise<{ platform?: string; concept?: string }> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const params = await searchParams;
  const platform = PLATFORMS.find((p) => p === params.platform) ?? "snes";
  const concept: Shown = CONCEPTS.find((c) => c.key === params.concept)?.key ?? "a";
  await requireViewerWithHandle("/design/featured");

  const result = await getMyShelf(platform);
  if (result === null || !result.ok) notFound();
  const { system, items, truncated, stats, regions } = result.data;
  const completeShare = stats.copies ? Math.round((stats.complete / stats.copies) * 100) : 0;
  const headerStats = [
    { icon: Copy, value: `${stats.copies.toLocaleString("en")}${truncated ? "+" : ""}`, label: "Copies" },
    { icon: Gamepad2, value: stats.games.toLocaleString("en"), label: "Games" },
    { icon: PackageCheck, value: `${completeShare}%`, label: "Complete or sealed" },
  ];
  const lineup = featuredLineup(system.slug, regions, physicalMedia);
  const images = lineup.slots.map((slot) =>
    slot.game ? approvedFeaturedImageFor({ game: slot.game, platform: lineup.platform, region: lineup.region, kind: lineup.imageKind }) : null,
  );
  const href = (p: string, c: Shown) => `/design/featured?platform=${p}&concept=${c}`;

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-4 md:px-6 md:py-6">
      <Breadcrumbs
        items={[
          { label: "My Collection", href: "/home" },
          { label: "Systems", href: "/collection/systems" },
          { label: system.shortName },
        ]}
      />
      {concept === "current" ? (
        <FeaturedShelfHero name={system.name} maker={system.maker} released={system.released} lineup={lineup} images={images} stats={headerStats} />
      ) : (
        <FeaturedConceptHero concept={concept as FeaturedConcept} name={system.name} maker={system.maker} released={system.released} lineup={lineup} images={images} stats={headerStats} />
      )}

      {truncated ? (
        <p className="mt-4 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            This shelf shows your first {SHELF_LIMIT.toLocaleString("en")} {system.shortName} copies by title.
          </span>
        </p>
      ) : null}

      <div className="mt-6">
        {items.length === 0 ? (
          <EmptyShelf name={system.name} shortName={system.shortName} allHref="/collection/systems" />
        ) : (
          <ShelfBrowser items={items.map(forShelfBrowser)} systemLabel={system.shortName} frame={system.frame} sorts={COPY_SORTS} favorites={false} noun={COPY_NOUN} />
        )}
      </div>

      {/* The prototype's switcher: fixed, so it takes no room in the page it shows. */}
      <nav aria-label="Prototype" data-proto-nav className="fixed right-3 bottom-20 z-50 w-56 rounded-xl border border-white/15 bg-black/85 p-3 text-xs shadow-xl backdrop-blur md:bottom-3">
        <p className="mb-2 flex items-center gap-1.5 font-semibold">
          <FlaskConical aria-hidden="true" className="size-3.5" /> V4.4b prototype
        </p>
        <ul className="grid gap-1">
          {CONCEPTS.map((c) => (
            <li key={c.key}>
              <Link href={href(platform, c.key)} aria-current={c.key === concept ? "page" : undefined} className={cn("block rounded px-1.5 py-1 hover:bg-white/10", c.key === concept && "bg-white/15 font-semibold")}>
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
        <ul className="mt-2 flex flex-wrap gap-1 border-t border-white/10 pt-2">
          {PLATFORMS.map((p) => (
            <li key={p}>
              <Link href={href(p, concept)} aria-current={p === platform ? "page" : undefined} className={cn("block rounded px-1.5 py-0.5 hover:bg-white/10", p === platform && "bg-white/15 font-semibold")}>
                {p}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
