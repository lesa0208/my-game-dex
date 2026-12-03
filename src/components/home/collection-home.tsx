import { Compass, Copy, Disc3, Info, Layers, Plus } from "lucide-react";
import Link from "next/link";

import { CollectionSearch } from "@/components/collection/collection-search";
import { CollectionViews } from "@/components/collection/collection-views";
import { Cabinet, ShelfBoard, ShelfFillers, ShelfLight } from "@/components/shelf/shelf-parts";
import { SystemTile } from "@/components/shelf/system-tile";
import { Button } from "@/components/ui/button";
import { HOME_SYSTEMS, HOME_SYSTEMS_PHONE, type HomeCollection, ownedCount } from "@/features/home/queries";
import { cn } from "@/lib/utils";

import { GlowPanel, SectionHeading } from "./home-parts";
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
  const stats = [
    { label: "Systems", value: data.systems.length.toLocaleString("en"), icon: Layers },
    { label: "Games", value: data.games === null ? "—" : data.games.toLocaleString("en"), icon: Disc3, note: data.games === null ? "Couldn't be counted right now" : null },
    { label: "Copies", value: data.copies.toLocaleString("en"), icon: Copy },
  ];

  return (
    <>
      <CollectionViews current="overview" className="mb-4" />
      <GlowPanel>
        <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="shrink-0">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your Collection</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">Your games. Your systems. Your shelves.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row lg:w-full lg:max-w-xl">
            <CollectionSearch className="min-w-0 flex-1" />
            <Button asChild size="control" className="w-full sm:w-auto">
              <Link href="/explore">
                <Plus aria-hidden="true" data-icon="inline-start" />
                Add a Game
              </Link>
            </Button>
          </div>
        </div>
        <dl aria-label="Collection overview" className="grid grid-cols-3 border-t border-white/[0.07]">
          {stats.map((stat, i) => (
            // The label is read first; the number is shown above it, the icon beside both.
            <div
              key={stat.label}
              className={cn("relative flex flex-col-reverse justify-center px-4 py-3 leading-tight sm:min-h-[4.25rem] sm:pl-[4.25rem]", i > 0 && "border-l border-white/[0.07]")}
            >
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
              <dd className="text-xl font-semibold tabular-nums sm:text-2xl">
                <span aria-hidden="true" className="absolute top-1/2 left-5 hidden size-9 -translate-y-1/2 items-center justify-center rounded-lg bg-primary/12 sm:flex">
                  <stat.icon className="size-[18px] text-primary-text" />
                </span>
                {stat.value}
                {stat.note ? <span className="sr-only">: {stat.note}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      </GlowPanel>

      <section aria-labelledby="home-systems" className="mt-6">
        <SectionHeading
          id="home-systems"
          title="My Systems"
          link={{ href: "/collection/systems", label: allLabel }}
        />
        {shown.length ? (
          <Cabinet>
            <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((system, i) => (
                <li key={system.slug} className={cn("relative flex-col", i < HOME_SYSTEMS_PHONE ? "flex" : "hidden sm:flex")}>
                  <ShelfLight />
                  <div className="relative px-3 pt-7 pb-3 sm:px-4">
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
                  </div>
                  <ShelfBoard />
                </li>
              ))}
              <ShelfFillers count={shown.length} columns={{ base: 1, sm: 2, xl: 3 }} />
            </ul>
          </Cabinet>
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
