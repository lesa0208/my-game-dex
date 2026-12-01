import { ChartColumn, CircleCheck, Link2, FlaskConical, GitMerge, Heart, Library, Lock, Plus, PlugZap, SearchX, TimerReset, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CollectionFilters, CollectionFiltersSkeleton } from "@/components/collection/collection-filters";
import { CollectionList, CollectionListSkeleton } from "@/components/collection/collection-list";
import { CollectionSummaryView } from "@/components/collection/collection-summary";
import { CollectionViews } from "@/components/collection/collection-views";
import { HomeContainer } from "@/components/home/home-parts";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewerWithHandle } from "@/features/account/queries";
import { completenessLabel } from "@/features/collection/details";
import {
  collectionHref,
  type CollectionNotice,
  type CollectionParams,
  DEFAULT_PARAMS,
  readCollectionParams,
  readNotice,
  STATUSES,
} from "@/features/collection/list-params";
import { getCopyNumbers, getMyCollection, getMyCollectionSummary } from "@/features/collection/queries";
import type { CollectionSummary } from "@/features/collection/types";
import { getMyPreservedTitles } from "@/features/exclusion/queries";
import { isShelfPreviewEnabled } from "@/features/shelf/queries";
import { getMyRecentMergedCopies } from "@/features/merge/queries";
import { checkMyPrivateGameMatches, getMyPrivateGameSuggestions, type PrivateGameSuggestion } from "@/features/collection/private-games";

export const metadata: Metadata = {
  title: "My Collection",
};

const SORT_DESCRIPTIONS: Record<CollectionParams["sort"], string> = {
  added: "most recently added first",
  title: "by title",
  platform: "by platform, then title",
  acquired: "most recently acquired first, then copies without a date",
};

function describe(params: CollectionParams, summary: CollectionSummary) {
  const platform = summary.platforms.find((p) => p.slug === params.platform)?.name ?? params.platform;
  const filters = [
    params.query ? `matching “${params.query}”` : null,
    platform ? `on ${platform}` : null,
    params.completeness ? (params.completeness === "not_recorded" ? "with completeness not recorded" : `that are ${completenessLabel(params.completeness).toLowerCase()}`) : null,
    params.status ? `${STATUSES.find((s) => s.value === params.status)?.label.toLowerCase()}` : null,
  ].filter(Boolean);
  return `Copies${filters.length ? ` ${filters.join(", ")}` : ""}, ${SORT_DESCRIPTIONS[params.sort]}`;
}

function Unavailable() {
  return (
    <EmptyState icon={PlugZap} title="Your collection isn't available">
      It can&apos;t be loaded right now. Try again later.
    </EmptyState>
  );
}

async function CollectionResults({ params, summary }: { params: CollectionParams; summary: CollectionSummary }) {
  const page = await getMyCollection(params);
  if (!page.ok) {
    if (page.reason === "unavailable") return <Unavailable />;
    return (
      <EmptyState
        icon={TimerReset}
        title="This page has moved on"
        action={
          <Button asChild variant="secondary" size="lg">
            <Link href={collectionHref({ ...params, cursor: null })}>Go to the first page</Link>
          </Button>
        }
      >
        This page belongs to a different search or sort. Start again from the first page.
      </EmptyState>
    );
  }

  const { items, next_cursor: nextCursor } = page.data;
  if (items.length === 0) {
    return params.cursor ? (
      <EmptyState
        icon={Library}
        title="No more copies"
        action={
          <Button asChild variant="secondary" size="lg">
            <Link href={collectionHref({ ...params, cursor: null })}>Go to the first page</Link>
          </Button>
        }
      >
        You&apos;ve reached the end of this list.
      </EmptyState>
    ) : (
      <EmptyState
        icon={SearchX}
        title="No copies match"
        action={
          <Button asChild variant="secondary" size="lg">
            <Link href={collectionHref({ ...params, query: "", platform: null, completeness: null, status: null })}>Clear search and filters</Link>
          </Button>
        }
      >
        Nothing in your collection matches this search and these filters.
      </EmptyState>
    );
  }

  const [numbers, preserved] = await Promise.all([
    getCopyNumbers(items),
    getMyPreservedTitles(items.filter((item) => item.status === "invalid" && !item.release).map((item) => item.id)),
  ]);
  return (
    <section aria-labelledby="collection-results">
      <h2 id="collection-results" className="mb-3 text-sm font-medium text-muted-foreground">
        {describe(params, summary)}
      </h2>
      <CollectionList items={items} numbers={numbers} preserved={preserved} params={params} />
      {params.cursor || nextCursor ? (
        <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-2">
          {params.cursor ? (
            <Button asChild variant="ghost" size="lg">
              <Link href={collectionHref({ ...params, cursor: null })}>First page</Link>
            </Button>
          ) : (
            <span />
          )}
          {nextCursor ? (
            <Button asChild variant="secondary" size="lg">
              <Link href={collectionHref({ ...params, cursor: nextCursor })}>Next page</Link>
            </Button>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}

const NOTICES: Record<CollectionNotice, string> = {
  removed: "The copy was removed from your collection.",
  already_removed: "That copy had already been removed.",
  private_removed: "The private game and its copies were removed from your collection.",
};

/**
 * M19 Phase 4: private games that may now be in the catalog, found by the monthly check. Each
 * opens its copy's page, where the owner confirms the link (Phase 3); nothing is linked here.
 */
function CatalogSuggestions({ suggestions }: { suggestions: PrivateGameSuggestion[] }) {
  const shown = suggestions.slice(0, 5);
  return (
    <section aria-labelledby="catalog-suggestions-heading" className="mb-4 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2.5 text-sm" data-catalog-suggestions="">
      <h2 id="catalog-suggestions-heading" className="flex items-center gap-2 font-medium">
        <Link2 aria-hidden="true" className="size-4 shrink-0" />
        {suggestions.length === 1 ? "A private game may now be in the catalog" : `${suggestions.length} private games may now be in the catalog`}
      </h2>
      <ul className="mt-2 flex flex-col gap-1.5">
        {shown.map((s) => (
          <li key={s.privateGameId} data-suggestion={s.privateGameId} data-kind={s.kind} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="min-w-0 break-words">
              <span className="font-medium">{s.title}</span>{" "}
              {s.kind === "wikidata"
                ? `· Match found: “${s.game!.title}”, the catalog game for its Wikidata item.`
                : s.game
                  ? `· Possible match by title only: “${s.game.title}”. Check it's your game.`
                  : "· Several catalog games share its title. Check whether one is yours."}
            </span>
            <Link href={`/collection/${s.itemId}#link-catalog`} className="text-primary-text underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring">
              Review and confirm<span className="sr-only">: {s.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      {suggestions.length > shown.length ? <p className="mt-2 text-muted-foreground">And {suggestions.length - shown.length} more in your private games.</p> : null}
      <p className="mt-2 text-muted-foreground">Nothing changes until you confirm. Your copies and everything you recorded stay as they are.</p>
    </section>
  );
}

function Notice({ notice }: { notice: CollectionNotice }) {
  return (
    <p role="status" className="mb-4 flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm font-medium">
      <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-primary-text" />
      {NOTICES[notice]}
    </p>
  );
}

async function CollectionView({ searchParams }: { searchParams: PageProps<"/collection">["searchParams"] }) {
  const search = await searchParams;
  const params = readCollectionParams(search);
  const notice = readNotice(search);
  await requireViewerWithHandle(collectionHref(params));

  // M19 Phase 4: the monthly check of the owner's private games runs on their visit, before
  // its suggestions are read (database only, bounded, idempotent; it never links anything).
  await checkMyPrivateGameMatches();
  const [summary, merged, suggestions] = await Promise.all([getMyCollectionSummary(), getMyRecentMergedCopies(), getMyPrivateGameSuggestions()]);
  if (!summary.ok) return <Unavailable />;

  if (summary.data.total === 0) {
    return (
      <>
        {notice ? <Notice notice={notice} /> : null}
        <EmptyState
          icon={Library}
          title="Your collection is empty"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild size="lg">
                <Link href="/explore">Find a game to add</Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/collection/private/new">
                  <Lock aria-hidden="true" />
                  Add a Private Game
                </Link>
              </Button>
            </div>
          }
        >
          Find a game in Explore, choose the release you own and add it. Each physical copy you add appears here. A game that isn&apos;t in the catalog can be added as a private game, which only you can see.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      {notice ? <Notice notice={notice} /> : null}
      {summary.data.invalid > 0 && params.status !== "invalid" ? (
        <p className="mb-4 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            {summary.data.invalid === 1 ? "1 copy is" : `${summary.data.invalid.toLocaleString("en")} copies are`} kept privately because {summary.data.invalid === 1 ? "its release" : "their releases"}{" "}
            left the catalog. Everything you recorded is kept.{" "}
            <Link href={collectionHref({ ...DEFAULT_PARAMS, sort: params.sort, status: "invalid" })} className="font-medium text-primary-text underline underline-offset-4">
              See {summary.data.invalid === 1 ? "it" : "them"}
            </Link>
          </span>
        </p>
      ) : null}
      {merged > 0 ? (
        <p className="mb-4 flex gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2.5 text-sm">
          <GitMerge aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            {merged === 1 ? "1 of your copies was" : `${merged.toLocaleString("en")} of your copies were`} moved to the catalog&apos;s main record for the same release, after a
            duplicate record was merged. Everything you recorded is kept.
          </span>
        </p>
      ) : null}
      {suggestions.length ? <CatalogSuggestions suggestions={suggestions} /> : null}
      <CollectionSummaryView summary={summary.data} params={params} />
      <CollectionFilters params={params} summary={summary.data} />
      <Suspense key={collectionHref(params)} fallback={<CollectionListSkeleton />}>
        <CollectionResults params={params} summary={summary.data} />
      </Suspense>
    </>
  );
}

/**
 * Every copy in the collection as a list (UX-4: the collection's "All Games" view, beside the
 * overview on Home and the Systems shelves), in the same column as those views so moving
 * between them keeps the view switcher in place.
 */
export default function CollectionPage({ searchParams }: PageProps<"/collection">) {
  return (
    <HomeContainer>
      <CollectionViews current="games" className="mb-4" />
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">All Games</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">Every copy in your collection</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {/* The shelf preview on sample data, only while seed data is enabled. */}
            {isShelfPreviewEnabled ? (
              <Button asChild variant="ghost" size="lg">
                <Link href="/collection/preview">
                  <FlaskConical aria-hidden="true" />
                  Shelf preview
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="outline" size="lg">
              <Link href="/collection/statistics">
                <ChartColumn aria-hidden="true" />
                Statistics
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/collection/wishlist">
                <Heart aria-hidden="true" />
                Wishlist
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/collection/private/new">
                <Lock aria-hidden="true" />
                Add a Private Game
              </Link>
            </Button>
            <Button asChild size="lg">
              <Link href="/explore">
                <Plus aria-hidden="true" />
                Add a Game
              </Link>
            </Button>
          </div>
        </div>
        <Suspense
          fallback={
            <div aria-hidden="true">
              <Skeleton className="mb-6 h-24 w-full" />
              <CollectionFiltersSkeleton />
              <CollectionListSkeleton />
            </div>
          }
        >
          <CollectionView searchParams={searchParams} />
        </Suspense>
      </div>
    </HomeContainer>
  );
}
