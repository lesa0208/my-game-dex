import { Compass, Copy, Disc3, Gamepad2, Info, Layers, Library, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CollectionViews } from "@/components/collection/collection-views";
import { type DecorStat, DecorativeHeader } from "@/components/decor/decorative-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ShelfSkeleton } from "@/components/shelf/shelf-parts";
import { SystemTile } from "@/components/shelf/system-tile";
import { SystemBay, SystemsShelf } from "@/components/shelf/systems-shelf";
import { Button } from "@/components/ui/button";
import { requireViewerWithHandle } from "@/features/account/queries";
import { gamesBySystem, ownedCount } from "@/features/home/queries";
import { getMySystems } from "@/features/shelf/collection";
import { getMyCollectionStatistics } from "@/features/statistics/queries";

export const metadata: Metadata = {
  title: "Systems",
};

const copies = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "copy" : "copies"}`;

/** The signed-in collector's systems: one tile per platform they have copies on, with their games and copies there. */
async function SystemsView() {
  await requireViewerWithHandle("/collection/systems");
  const result = await getMySystems();
  // UX-4: their games per system, from the statistics read of their own copies (null: copies only).
  const statistics = result.ok && result.data.total > 0 ? await getMyCollectionStatistics() : null;
  const games = statistics ? gamesBySystem(statistics) : null;
  const totalGames = statistics?.ok ? statistics.data.games : null;
  if (!result.ok) {
    return (
      <div className="mt-6">
        <EmptyState icon={PlugZap} title="Your systems aren't available">
          They can&apos;t be loaded right now. Try again later.
        </EmptyState>
      </div>
    );
  }

  const { systems, total } = result.data;
  if (total === 0) {
    return (
      <div className="mt-6">
        <EmptyState
          icon={Library}
          title="Your collection is empty"
          action={
            <Button asChild size="lg">
              <Link href="/explore">Find a game to add</Link>
            </Button>
          }
        >
          Find a game in Explore, choose the release you own and add it. Each system you collect for gets its own shelf here.
        </EmptyState>
      </div>
    );
  }

  // Copies whose platform the collector can't read (a release kept privately after it
  // left the catalog) have no shelf; the list still shows them.
  const shelved = systems.reduce((sum, s) => sum + s.copies, 0);
  const unshelved = total - shelved;

  const stats: DecorStat[] = [
    { icon: Layers, value: systems.length.toLocaleString("en"), label: "Systems" },
    ...(totalGames === null ? [] : [{ icon: Disc3, value: totalGames.toLocaleString("en"), label: "Games" }]),
    { icon: Copy, value: total.toLocaleString("en"), label: "Copies" },
  ];

  // V4.2: the approved V4.1d My Systems header replaces the page's title block. It stands on the
  // open shelf's top board, in the shelf's own heading slot, so there is one wall and one board.
  return (
    <>
      {unshelved > 0 ? (
        <p className="mt-4 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            {unshelved === 1 ? "1 copy has" : `${unshelved.toLocaleString("en")} copies have`} no system shelf, because {unshelved === 1 ? "its release" : "their releases"} left the catalog.{" "}
            <Link href="/collection?status=invalid" className="font-medium text-primary-text underline underline-offset-4">
              See {unshelved === 1 ? "it" : "them"} in the list
            </Link>
          </span>
        </p>
      ) : null}

      <section aria-labelledby="systems-shelf" className="mt-4">
        <SystemsShelf
          heading={
            <DecorativeHeader
              scene="systems"
              as="h1"
              id="systems-shelf"
              icon={Gamepad2}
              title="My Systems"
              subtitle="Your game systems collection"
              meta={`${systems.length} ${systems.length === 1 ? "system" : "systems"} · ${copies(total)}`}
              stats={stats}
            />
          }
        >
          {systems.map((system) => (
            <SystemBay key={system.slug} console={system.console} accent={system.accent}>
              <SystemTile
                    href={`/collection/systems/${system.slug}`}
                    platform={system.slug}
                    shortName={system.shortName}
                    maker={system.maker}
                    console={system.console}
                    accent={system.accent}
                    count={ownedCount(system.copies, games?.[system.slug])}
                fullName={system.name}
              />
            </SystemBay>
          ))}
        </SystemsShelf>
        <p className="mt-3 text-sm text-muted-foreground">
          Collecting for another system?{" "}
          <Link href="/explore" className="inline-flex items-center gap-1 font-medium text-primary-text underline underline-offset-4">
            <Compass aria-hidden="true" className="size-4" />
            Browse every system in Explore
          </Link>
        </p>
      </section>
    </>
  );
}

export default function SystemsPage() {
  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-4 md:px-6 md:py-6">
      <CollectionViews current="systems" />
      <Suspense fallback={<ShelfSkeleton />}>
        <SystemsView />
      </Suspense>
    </div>
  );
}
