import { Compass, Copy, Disc3, Info, Layers, Plus } from "lucide-react";
import Link from "next/link";

import { CollectionSearch } from "@/components/collection/collection-search";
import { CollectionViews } from "@/components/collection/collection-views";
import { type DecorStat, DecorativeHeader, DecorHeaderShelf } from "@/components/decor/decorative-header";
import { SystemBay, SystemsShelf } from "@/components/shelf/systems-shelf";
import { SystemTile } from "@/components/shelf/system-tile";
import { Button } from "@/components/ui/button";
import { HOME_SYSTEMS, HOME_SYSTEMS_PHONE, type HomeCollection, ownedCount } from "@/features/home/queries";

import { SectionHeading } from "./home-parts";
import { RecentlyAdded } from "./recently-added";

/**
 * Home for a collector with at least one copy: their own collection's overview (UX-4). Its
 * counts, a search of their copies and the way to add a game; then their systems, each opening
 * its shelf; then what they added last; and every view of the collection one link away.
 */
export function CollectionHome({ data }: { data: HomeCollection }) {
  const shown = data.systems.slice(0, HOME_SYSTEMS);
  // Phones show fewer systems, so the link names the total whenever some may be hidden.
  const allLabel = data.systems.length > HOME_SYSTEMS_PHONE ? `View All ${data.systems.length} Systems` : "View All Systems";
  // The whole collection as a list, named by what it holds.
  const allGames = data.games === null ? "View All Games" : `View All ${data.games.toLocaleString("en")} ${data.games === 1 ? "Game" : "Games"}`;
  const shelved = data.systems.reduce((sum, s) => sum + s.copies, 0);
  const unshelved = data.copies - shelved;
  const stats: DecorStat[] = [
    { label: "Systems", value: data.systems.length.toLocaleString("en"), icon: Layers },
    {
      label: "Games",
      value:
        data.games === null ? (
          <>
            —<span className="sr-only">: Couldn&apos;t be counted right now</span>
          </>
        ) : (
          data.games.toLocaleString("en")
        ),
      icon: Disc3,
    },
    { label: "Copies", value: data.copies.toLocaleString("en"), icon: Copy },
  ];

  return (
    <>
      <CollectionViews current="overview" className="mb-4" />
      {/* V4.5: the approved V4.1d My Collection header (the framed picture at the right) on its board, with
          the page's own title, numbers and controls. */}
      <DecorHeaderShelf>
        <DecorativeHeader scene="collection" as="h1" title="Your Collection" subtitle="Your games. Your systems. Your shelves." stats={stats}>
          <div className="flex max-w-xl flex-col gap-2 sm:flex-row">
            <CollectionSearch className="min-w-0 flex-1" />
            <Button asChild size="control" className="w-full sm:w-auto">
              <Link href="/explore">
                <Plus aria-hidden="true" data-icon="inline-start" />
                Add a Game
              </Link>
            </Button>
          </div>
        </DecorativeHeader>
      </DecorHeaderShelf>

      <section aria-labelledby="home-systems" className="mt-6">
        <SectionHeading
          id="home-systems"
          title="My Systems"
          link={{ href: "/collection/systems", label: allLabel }}
        />
        {shown.length ? (
          <SystemsShelf>
            {shown.map((system, i) => (
              <SystemBay key={system.slug} console={system.console} accent={system.accent} className={i < HOME_SYSTEMS_PHONE ? undefined : "hidden sm:block"}>
                <SystemTile
                      href={`/collection/systems/${system.slug}`}
                      platform={system.slug}
                      shortName={system.shortName}
                      maker={system.maker}
                      console={system.console}
                      accent={system.accent}
                      count={ownedCount(system.copies, data.systemGames?.[system.slug])}
                  fullName={system.name}
                />
              </SystemBay>
            ))}
          </SystemsShelf>
        ) : null}
        <p className="mt-3 text-sm text-muted-foreground">
          Collecting for another system?{" "}
          <Link href="/explore" className="inline-flex items-center gap-1 font-medium text-primary-text underline underline-offset-4">
            <Compass aria-hidden="true" className="size-4" />
            Browse every system in Explore
          </Link>
        </p>
        {unshelved > 0 ? (
          <p className="mt-3 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              {unshelved === 1 ? "1 copy has" : `${unshelved.toLocaleString("en")} copies have`} no system shelf, because {unshelved === 1 ? "its release" : "their releases"} left
              the catalog.{" "}
              <Link href="/collection?status=invalid" className="font-medium text-primary-text underline underline-offset-4">
                See {unshelved === 1 ? "it" : "them"} in the list
              </Link>
            </span>
          </p>
        ) : null}
      </section>

      <section aria-labelledby="home-recent" className="mt-8">
        <SectionHeading id="home-recent" title="Recently Added" link={{ href: "/collection", label: allGames }} />
        <RecentlyAdded recent={data.recent} />
      </section>
    </>
  );
}
