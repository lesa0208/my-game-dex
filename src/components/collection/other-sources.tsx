import { ExternalLink, Globe, Search } from "lucide-react";
import Link from "next/link";

import { selectClassName } from "@/components/collection/copy-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DISCOVERY_MIN_TITLE, type DiscoveryResult, discoveryText } from "@/features/enrichment/match";
import { catalogGamesForWikidata } from "@/features/collection/private-games";
import { discoverWikidataGames } from "@/features/enrichment/server";
import { cn } from "@/lib/utils";

// M19 Phase 2: "Search other sources" on Add a Private Game. A plain GET form (it works without
// JavaScript): the collector's title and platform are looked up in Wikidata, only when they ask,
// and the likely items are listed for them to choose from. Choosing one only fills in the form
// below; nothing is added, published or sent anywhere else until they add the game.

type Platform = { slug: string; name: string };

/** Where "Use this game" goes: the same page, with the item's title, the platform and its id. */
function chooseHref(result: DiscoveryResult, platform: string) {
  return `/collection/private/new?${new URLSearchParams({ title: result.title, platform, wikidata: result.id })}#add-private-game`;
}

/** Before the collector asks: one line offering the search, with what they've given so far. */
export function OtherSourcesOffer({ title, platform }: { title: string; platform: string }) {
  const query = new URLSearchParams({ search: "wikidata" });
  if (title) query.set("title", title);
  if (platform) query.set("platform", platform);
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl border bg-card/60 px-4 py-3 text-sm" data-other-sources-offer="">
      <Globe aria-hidden="true" className="size-4 text-muted-foreground" />
      <span className="text-muted-foreground">Not in the catalog?</span>
      <Link href={`/collection/private/new?${query}`} className="text-primary-text underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring">
        Search other sources
      </Link>
      <span className="text-muted-foreground">to fill in the form for you.</span>
    </p>
  );
}

export function OtherSourcesSearch({ title, platform, platforms, searched }: { title: string; platform: string; platforms: Platform[]; searched: boolean }) {
  return (
    <section aria-labelledby="other-sources-heading" className="rounded-xl border bg-card/60 p-4" data-other-sources="">
      <h2 id="other-sources-heading" className="flex items-center gap-2 text-base font-semibold">
        <Globe aria-hidden="true" className="size-4 text-muted-foreground" />
        Search other sources
      </h2>
      <p id="other-sources-hint" className="mt-1 text-sm text-muted-foreground">
        Not in the catalog? Look it up in Wikidata to fill in the form. Only the title and platform are sent, never your copy&apos;s details.
      </p>
      <form action="/collection/private/new" method="get" className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] sm:items-end">
        <input type="hidden" name="search" value="wikidata" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="other-sources-title" className="text-sm font-medium">
            Game title
          </label>
          <Input
            id="other-sources-title"
            name="title"
            required
            minLength={DISCOVERY_MIN_TITLE}
            maxLength={200}
            defaultValue={title}
            autoComplete="off"
            className="h-10"
            aria-describedby="other-sources-hint"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="other-sources-platform" className="text-sm font-medium">
            Platform
          </label>
          <select id="other-sources-platform" name="platform" required defaultValue={platform} className={selectClassName}>
            <option value="" disabled>
              Choose a platform
            </option>
            {platforms.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" size="lg" variant={searched ? "outline" : "default"} className="h-10">
          <Search aria-hidden="true" />
          Search Wikidata
        </Button>
      </form>
    </section>
  );
}

/** The results of a lookup the collector asked for. Rendered in its own Suspense boundary. */
export async function OtherSourcesResults({ title, platform, platformId, platformName }: { title: string; platform: string; platformId: string; platformName: string }) {
  const outcome = await discoverWikidataGames(title, platform);
  // M19 Phase 3: an item the catalog already has, published on this platform, is offered as that
  // catalog game instead of a new private game (the catalog's own Wikidata ids, never a title guess).
  const inCatalog = new Map((await catalogGamesForWikidata(outcome.results.map((r) => r.id), platformId)).filter((m) => m.onPlatform).map((m) => [m.wikidataId, m]));
  const text = discoveryText(outcome, title.trim(), platformName);
  return (
    <section aria-labelledby="other-sources-results" className="flex flex-col gap-3" data-discovery-status={outcome.status}>
      <h2 id="other-sources-results" className="text-base font-semibold">
        Results from Wikidata for “{title.trim()}” on {platformName}
      </h2>
      <p role="status" className="text-sm text-muted-foreground">
        {text}
      </p>
      {outcome.results.length ? (
        <ol aria-labelledby="other-sources-results" className="flex flex-col gap-2">
          {outcome.results.map((result) => {
            const catalog = inCatalog.get(result.id) ?? null;
            return (
            <li key={result.id} data-discovery-result={result.id} data-in-catalog={catalog?.slug} className={cn("rounded-xl border p-3", result.likely ? "border-primary/40 bg-primary/5" : "bg-card/40")}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-medium break-words">{result.title}</h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {[platformName, result.year, ...result.developers, ...result.publishers.filter((p) => !result.developers.includes(p))].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {result.likely ? <span className="font-medium text-foreground">Likely match. </span> : null}
                    {result.match}.{" "}
                    <a
                      href={result.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary-text underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
                    >
                      Wikidata {result.id}
                      <ExternalLink aria-hidden="true" className="size-3" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </p>
                  {catalog ? (
                    <p className="mt-1.5 text-sm">
                      <span className="font-medium">Already in the catalog</span> as “{catalog.title}”. Add your copy there instead of a private game.
                    </p>
                  ) : null}
                </div>
                {catalog ? (
                  <Button asChild size="lg" className="h-10 shrink-0">
                    <Link href={`/games/${catalog.slug}?${new URLSearchParams({ platform })}`} aria-label={`Open it in the catalog: ${catalog.title}`}>
                      Open it in the catalog
                    </Link>
                  </Button>
                ) : (
                  <Button asChild size="lg" variant={result.likely ? "default" : "outline"} className="h-10 shrink-0">
                    <Link href={chooseHref(result, platform)} aria-label={`Use this game: ${result.title}${result.year ? ` (${result.year})` : ""}`}>
                      Use this game
                    </Link>
                  </Button>
                )}
              </div>
            </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}

/** While Wikidata answers. */
export function OtherSourcesSearching() {
  return (
    <p role="status" className="rounded-xl border px-4 py-3 text-sm text-muted-foreground">
      Searching Wikidata…
    </p>
  );
}
