import { ArrowLeft, Lock, PlugZap, UserRoundX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AddPrivateGameForm } from "@/components/collection/add-private-game-form";
import { OtherSourcesOffer, OtherSourcesResults, OtherSourcesSearch, OtherSourcesSearching } from "@/components/collection/other-sources";
import { PageLayout } from "@/components/layout/page-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewerWithHandle } from "@/features/account/queries";
import { CURRENCIES } from "@/features/collection/currencies";
import { latestAcquisitionDate } from "@/features/collection/details";
import { catalogGamesForWikidata } from "@/features/collection/private-games";
import { getMyDefaultCurrency } from "@/features/collection/queries";
import { DISCOVERY_MIN_TITLE, WIKIDATA_ID } from "@/features/enrichment/match";
import { uuidv7 } from "@/features/collection/uuid";
import { getSubmissionOptions } from "@/features/submissions/queries";

export const metadata: Metadata = {
  title: "Add a Private Game",
};

const PLATFORM_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * M19 Phase 1: "Add a Private Game". Offered where the catalog has no match (Explore's empty
 * search, My Collection). ?title= and ?platform= (a platform's slug) start the form with what
 * was searched for.
 *
 * M19 Phase 2: "Search other sources" above the form. ?search=wikidata looks the title and
 * platform up in Wikidata (only then, and only those two) and lists the likely items;
 * ?wikidata=<id> is the one the collector chose: its title fills in the form, and its id is
 * recorded with the game when it's added.
 */
async function AddPrivateGame({ searchParams }: { searchParams: PageProps<"/collection/private/new">["searchParams"] }) {
  const search = await searchParams;
  const title = first(search.title).slice(0, 200);
  const platformSlug = first(search.platform);
  const wikidataId = WIKIDATA_ID.test(first(search.wikidata)) ? first(search.wikidata) : null;
  const lookUp = first(search.search) === "wikidata" && !wikidataId;
  const query = new URLSearchParams();
  if (title) query.set("title", title);
  if (PLATFORM_SLUG.test(platformSlug)) query.set("platform", platformSlug);
  const formQuery = new URLSearchParams(query);
  if (lookUp) query.set("search", "wikidata");
  if (wikidataId) query.set("wikidata", wikidataId);
  const viewer = await requireViewerWithHandle(`/collection/private/new${query.size ? `?${query}` : ""}`);

  if (!viewer.isActive) {
    return (
      <p className="flex gap-2 rounded-lg border px-4 py-3 text-sm text-muted-foreground">
        <UserRoundX aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Your account can&apos;t add games right now.
      </p>
    );
  }
  const [options, currency] = await Promise.all([getSubmissionOptions(), getMyDefaultCurrency()]);
  if (!options) {
    return (
      <EmptyState icon={PlugZap} title="This isn't available right now">
        The list of platforms can&apos;t be loaded. Try again later.
      </EmptyState>
    );
  }
  const chosen = options.platforms.find((p) => p.slug === platformSlug) ?? null;
  const platform = chosen?.id ?? "";
  const canLookUp = lookUp && chosen !== null && title.trim().length >= DISCOVERY_MIN_TITLE;
  // M19 Phase 3: the chosen item is already a catalog game on this platform: offer it first.
  const inCatalog = wikidataId && chosen ? ((await catalogGamesForWikidata([wikidataId], chosen.id)).find((m) => m.onPlatform) ?? null) : null;
  return (
    <>
      {wikidataId ? null : lookUp ? (
        <OtherSourcesSearch title={title} platform={chosen?.slug ?? ""} platforms={options.platforms.map((p) => ({ slug: p.slug, name: p.name }))} searched={canLookUp} />
      ) : (
        <OtherSourcesOffer title={title} platform={chosen?.slug ?? ""} />
      )}
      {canLookUp ? (
        // Keyed by what was asked, so a new search shows "Searching…" again.
        <Suspense key={`${title}|${chosen.slug}`} fallback={<OtherSourcesSearching />}>
          <OtherSourcesResults title={title} platform={chosen.slug} platformId={chosen.id} platformName={chosen.name} />
        </Suspense>
      ) : null}
      {inCatalog && chosen ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm" data-in-catalog={inCatalog.slug}>
          <span>
            <span className="font-medium">“{inCatalog.title}” is already in the catalog.</span> Add your copy there instead of a private game.
          </span>
          <Link
            href={`/games/${inCatalog.slug}?${new URLSearchParams({ platform: chosen.slug })}`}
            className="inline-flex min-h-10 items-center text-primary-text underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            Open it in the catalog
          </Link>
        </p>
      ) : null}
      <section aria-labelledby="add-yourself-heading" className="flex flex-col gap-3">
        <h2 id="add-yourself-heading" className="text-base font-semibold">
          {wikidataId ? "Check and add your game" : "Add it yourself"}
        </h2>
        <AddPrivateGameForm
          // A new choice starts a new form, filled in with it.
          key={`${title}|${platform}|${wikidataId ?? ""}`}
          initialItemId={uuidv7()}
          initialTitle={title}
          initialPlatform={platform}
          platforms={options.platforms.map((p) => ({ id: p.id, name: p.name }))}
          regions={options.regions.filter((r) => r.code !== "unknown")}
          defaultCurrency={currency}
          currencies={CURRENCIES}
          maxDate={latestAcquisitionDate()}
          wikidata={wikidataId ? { id: wikidataId, clearHref: `/collection/private/new${formQuery.size ? `?${formQuery}` : ""}` } : null}
        />
      </section>
    </>
  );
}

export default function AddPrivateGamePage({ searchParams }: PageProps<"/collection/private/new">) {
  return (
    <PageLayout>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 md:p-0">
        <p>
          <Link
            href="/collection"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm text-primary-text underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to your collection
          </Link>
        </p>
        <header>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Lock aria-hidden="true" className="size-5 text-muted-foreground" />
            Add a Private Game
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            For a game you own that isn&apos;t in the catalog. It&apos;s yours alone: on your shelves and in your statistics, and never shown to anyone else.
          </p>
        </header>
        <Suspense fallback={<Skeleton aria-hidden="true" className="h-96 w-full" />}>
          <AddPrivateGame searchParams={searchParams} />
        </Suspense>
      </div>
    </PageLayout>
  );
}
