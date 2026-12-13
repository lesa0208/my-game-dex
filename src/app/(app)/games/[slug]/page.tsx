import { PlugZap } from "lucide-react";
import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import { gameHref } from "@/components/catalog/release-picker";
import { GameCopiesSkeleton } from "@/components/collection/game-copies";
import { GameCopyCards } from "@/components/collection/game-copy-cards";
import { GameDetailsSkeleton, PhysicalReleases } from "@/components/games/game-details";
import { GameGallery } from "@/components/games/game-gallery";
import { OverviewTab } from "@/components/games/game-overview";
import { PlatformUnidentified, ReleaseOwned } from "@/components/games/release-ownership";
import { HeroActions, HeroActionsSkeleton, MyCopiesVisitor, MyCopyPanel } from "@/components/games/game-sections";
import { ShowcaseCaption, ShowcaseDisplay, ShowcaseFacts, ShowcaseHeading, ShowcaseHero, ShowcaseShelf, showcaseModel } from "@/components/games/game-showcase";
import { type GameTab, GameTabs } from "@/components/games/game-tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { Breadcrumbs } from "@/components/shelf/shelf-parts";
import { PlatformSelector } from "@/components/games/platform-selector";
import { GameWishlist, GameWishlistSkeleton, WantRelease } from "@/components/wishlist/game-wishlist";
import { editionKey, fastAddHref } from "@/features/collection/fast-add";
import { gameCredits } from "@/features/catalog/credits";
import { getPlatformYears } from "@/features/catalog/discover";
import { coverFitsPlatform } from "@/features/catalog/provider-images";
import { getProviderMetadata } from "@/features/catalog/provider-metadata";
import { getGameSummary, getReleasePicker, resolveMergedRelease } from "@/features/catalog/queries";
import { getWikidataFacts } from "@/features/catalog/wikidata-facts";
import { LICENSE_LABELS } from "@/features/media/game-images";
import { galleryItems } from "@/features/media/gallery";
import { approvedImageFor, approvedImagesOf } from "@/features/media/registry";
import { gameOverview } from "@/features/shelf/copies";
import { getSubmissionOptions } from "@/features/submissions/queries";

/**
 * V5.3: the window's title names the game (it said "Game" on every game, V5.1). The picker read is
 * cached and shared with the page, so this costs no second catalog call; with Cache Components the
 * title streams with the page, which reads the same params.
 */
export async function generateMetadata({ params }: PageProps<"/games/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const outcome = await getReleasePicker(slug, null, null, null);
  if (!outcome.ok) return { title: "Game" };
  return { title: outcome.data ? outcome.data.game.title : "Game not found" };
}

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || null;
}

/**
 * M17b: a game's page as a collector's dashboard. V5.3: the hero is the approved Collector Showcase
 * (V5.2b A2): the physical display on one shelf across the hero, the game and the collector's
 * actions beside it, My Copy standing on the shelf (owners only). Below it, the game's content as
 * tabs, full width; the game's information in Overview (Phase 2). Adding goes through the quick add
 * (the hero); the step-by-step add has its own page (/games/<slug>/add), linked from the hero's
 * "More" menu, from each release and from an empty My Copies.
 */
async function GameContent({ params, searchParams }: PageProps<"/games/[slug]">) {
  const { slug } = await params;
  const query = await searchParams;
  const requested = { platform: first(query.platform), release: first(query.release) };

  const [outcome, options] = await Promise.all([getReleasePicker(slug, requested.platform, null, requested.release), getSubmissionOptions()]);
  if (!outcome.ok) {
    if (outcome.reason === "unavailable") {
      return (
        <EmptyState icon={PlugZap} title="The catalog isn't available">
          The game catalog isn&apos;t connected right now. Try again later.
        </EmptyState>
      );
    }
    throw new Error("The catalog refused the request.");
  }
  const picker = outcome.data;
  if (!picker) notFound();
  // A link to a release merged while published goes to the release it was merged into
  // (M7b-2c D14); any other unknown id gets the page as without it.
  if (requested.release && !picker.selection.releaseId) {
    const merged = await resolveMergedRelease(requested.release);
    if (merged) permanentRedirect(gameHref(merged.gameSlug, { platform: null, region: null, release: merged.releaseId }));
  }
  // A merged game, or a link by id, goes to the game's own address.
  if (picker.game.slug !== slug) redirect(gameHref(picker.game.slug, { platform: requested.platform, region: null, release: requested.release }));

  const everything = requested.platform || requested.release ? await getReleasePicker(slug, null, null, null) : null;
  const all = everything?.ok && everything.data ? everything.data : picker;
  const overview = gameOverview(all);
  const [summary, years, metadata, wikidata] = await Promise.all([getGameSummary(picker.game.id), getPlatformYears(), getProviderMetadata([picker.game.id]), getWikidataFacts(picker.game.id)]);
  // M18a: IGDB's metadata for the game, when it's linked: shown as IGDB's, never as the catalog's.
  const provider = metadata.get(picker.game.id) ?? null;
  // Developers, publishers and genres, field by field: IGDB's, else Wikidata's stored facts, named.
  const credits = gameCredits(provider, wikidata);

  // The system the page shows: the one asked for, else the game's earliest system by the
  // platform's own release year (its other systems are a click away). A release asked for
  // decides its region, for the artwork.
  // UX-2: with no system asked for, the earliest one where the game's IGDB cover may be shown
  // (coverFitsPlatform, unchanged), so a page opens on its artwork where it has some; else the
  // earliest. The cover is still never shown on a system IGDB doesn't list.
  const byYear = [...overview.platforms].sort((a, b) => (years[a.slug] ?? 9999) - (years[b.slug] ?? 9999));
  const withArtwork = provider?.cover ? byYear.find((p) => coverFitsPlatform(provider.platformIds, p.slug)) : undefined;
  const earliest = (withArtwork ?? byYear[0])?.slug ?? null;
  const platformSlug = overview.platforms.some((p) => p.slug === picker.selection.platform) ? picker.selection.platform : earliest;
  const platform = overview.platforms.find((p) => p.slug === platformSlug) ?? null;
  // M18a: IGDB's images (cover, screenshots) are the game's, not a platform's: shown only on a
  // platform IGDB lists for the game, never the SNES game's on the GBA page. Its text stays.
  const igdbFits = provider ? coverFitsPlatform(provider.platformIds, platformSlug) : false;
  const igdbImages = { cover: igdbFits ? (provider?.cover ?? null) : null, screenshots: igdbFits ? (provider?.screenshots ?? []) : [] };
  const heroCover = igdbImages.cover;
  const selectedRelease = picker.releases.find((r) => r.id === picker.selection.releaseId) ?? null;
  const releaseRegion = selectedRelease?.region.code ?? null;
  const regionName = options?.regions.find((r) => r.code === releaseRegion)?.label ?? null;
  const image = approvedImageFor({ game: picker.game.slug, platform: platformSlug, region: releaseRegion, release: picker.selection.releaseId });
  const publishers = new Set(all.releases.map((r) => r.publisherName));
  const catalogPublisher = publishers.size === 1 ? ([...publishers][0] ?? null) : null;
  // The hero's publisher: the catalog's own where every release agrees, else IGDB's or Wikidata's first.
  const publisher = catalogPublisher ? { name: catalogPublisher, source: null } : credits.publishers?.items[0] ? { name: credits.publishers.items[0], source: credits.publishers.source } : null;
  // D15: what the showcase draws (game-showcase.tsx); the IGDB cover stands apart from it.
  const model = showcaseModel(picker.game.slug, platformSlug, selectedRelease);
  const editionsOn = (p: string) => overview.groups.find((g) => g.platform.slug === p)?.releases.length ?? 0;
  // Game Details 2.0, Phase 3: the Gallery's items. The registry's approved photos of the page's
  // platform only (an image is never shown for another platform), then IGDB's screenshots where
  // they fit the platform (above); nothing else.
  const galleryList = galleryItems({
    title: picker.game.title,
    photos: approvedImagesOf(picker.game.slug).filter((g) => g.platform === platformSlug),
    licenseLabels: LICENSE_LABELS,
    platformName: (s) => overview.platforms.find((p) => p.slug === s)?.shortName ?? null,
    regionName: (c) => options?.regions.find((r) => r.code === c)?.label ?? null,
    screenshots: igdbImages.screenshots,
    igdbUrl: provider?.url ?? null,
  });
  const here = gameHref(picker.game.slug, { platform: requested.platform, region: null, release: requested.release });
  const intent = first(query.add) === picker.game.slug ? "add" : first(query.wish) === picker.game.slug ? "wish" : null;
  const game = { id: picker.game.id, slug: picker.game.slug, title: picker.game.title };
  // V5.6: the edition the page shows, when one is chosen on its platform: the hero's ownership and wish
  // state, and its step-by-step add, are about that edition then, never another one.
  const shownRelease = selectedRelease && selectedRelease.platform.slug === platformSlug ? selectedRelease : null;
  const stepByStep = shownRelease?.exactCopy
    ? { href: `${fastAddHref(picker.game.slug, { platform: platformSlug, region: shownRelease.region.code, edition: editionKey(shownRelease.edition), release: shownRelease.id })}#choose-release`, label: "Add this edition step by step" }
    : { href: fastAddHref(picker.game.slug, { platform: platformSlug }), label: "Add step by step" };

  const tabs: GameTab[] = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <OverviewTab
          game={picker.game}
          overview={overview}
          summary={summary}
          provider={provider}
          wikidata={wikidata}
          credits={credits}
          platform={platformSlug}
          // V5.6b: the Gallery's own screenshots (IGDB's, where they fit the platform), never a photo of a release.
          screenshots={{ items: galleryList.filter((i) => i.source === "igdb"), offset: galleryList.filter((i) => i.source !== "igdb").length, total: galleryList.length }}
        />
      ),
    },
    // UX-2: "Editions", only when the game has published physical editions. The tab keeps its id,
    // so links to #releases still open it.
    ...(overview.releaseCount
      ? [
    {
      id: "releases",
      label: "Editions",
      count: overview.releaseCount,
      content: (
        <PhysicalReleases
          slug={picker.game.slug}
          overview={overview}
          current={{ platform: platformSlug, release: picker.selection.releaseId }}
          renderOwned={(release) => (
            <Suspense fallback={null}>
              <ReleaseOwned gameId={picker.game.id} releaseId={release.id} />
            </Suspense>
          )}
          renderPlatformNote={(p) => (
            <Suspense fallback={null}>
              <PlatformUnidentified gameId={picker.game.id} platform={p.slug} platformName={p.shortName} />
            </Suspense>
          )}
          renderAction={(release) => (
            <Suspense fallback={null}>
              <WantRelease gameId={picker.game.id} release={release} title={picker.game.title} />
            </Suspense>
          )}
        />
      ),
    },
        ]
      : []),
    {
      id: "my-copies",
      label: "My Copies",
      content: (
        <div id="your-copies">
          {/* V5.5b: the copies as Collector Cards, the tab's full width; the wishlist below as it was. */}
          <Suspense fallback={<GameCopiesSkeleton />}>
            <GameCopyCards gameId={picker.game.id} title={picker.game.title} platforms={overview.platforms} current={platformSlug} addHref={`${fastAddHref(picker.game.slug, { platform: platformSlug })}#choose-release`} />
          </Suspense>
          <Suspense fallback={null}>
            <MyCopiesVisitor returnPath={here} />
          </Suspense>
          {/* M12 W2's wishlist panel: what the collector wants of this game, at any level. */}
          <div className="mt-6 max-w-2xl">
            <Suspense fallback={<GameWishlistSkeleton />}>
              <GameWishlist gameId={picker.game.id} title={picker.game.title} releases={all.releases} returnPath={here} shown={{ platform: platformSlug, release: shownRelease }} />
            </Suspense>
          </div>
        </div>
      ),
    },
    ...(galleryList.length
      ? [
          {
            id: "gallery",
            label: "Gallery",
            count: galleryList.length,
            content: <GameGallery title={picker.game.title} items={galleryList} igdbUrl={provider?.url ?? null} />,
          },
        ]
      : []),
  ];

  return (
    <>
      <Breadcrumbs items={[{ label: "Explore", href: "/explore" }, { label: picker.game.title }]} />

      {/* V5.3, the approved A2 hero. On a phone (M2) the model stands beside the title, then the
          board, the caption, the actions and My Copy. From 600px the display stands left of the
          title and actions; from 1060px My Copy is a third column standing on the board, only when
          there is a copy to show: no column is reserved otherwise. */}
      <ShowcaseHero>
        <div className="gs-grid" data-art={heroCover ? "igdb" : "none"}>
          <div className="gs-area-stage">
            <ShowcaseDisplay title={picker.game.title} seed={picker.game.id} model={model} cover={heroCover} photo={image} captionId="game-showcase-caption" />
          </div>
          <ShowcaseShelf />
          <ShowcaseCaption
            id="game-showcase-caption"
            title={picker.game.title}
            model={model}
            platform={platform}
            cover={heroCover}
            coverUrl={provider?.url ?? null}
            providerKnown={Boolean(provider?.cover)}
            photo={image}
            regionName={regionName}
          />
          <div className="gs-area-head">
            <ShowcaseHeading
              game={picker.game}
              selector={<PlatformSelector slug={picker.game.slug} title={picker.game.title} platforms={overview.platforms} current={platform} editions={editionsOn} />}
            />
          </div>
          <div className="gs-area-act">
            <div className="gs-actions">
              <Suspense fallback={<HeroActionsSkeleton />}>
                <HeroActions
                  game={game}
                  platform={platform ? { slug: platform.slug, shortName: platform.shortName } : null}
                  release={shownRelease ? { id: shownRelease.id, regionCode: shownRelease.region.code } : null}
                  stepByStep={stepByStep}
                  returnPath={here}
                  autoOpen={intent}
                />
              </Suspense>
            </div>
            <ShowcaseFacts firstRelease={picker.game.firstRelease?.value.slice(0, 4) ?? null} developers={credits.developers} publisher={publisher} genres={credits.genres} />
          </div>
          <div className="gs-area-copy empty:hidden">
            <Suspense fallback={null}>
              <MyCopyPanel game={game} platform={platformSlug} platforms={overview.platforms} />
            </Suspense>
          </div>
        </div>
      </ShowcaseHero>

      {/* Game Details 2.0, Phase 2: no sidebar; the tabs take the page's width, and the game's
          information lives in Overview, each source on its own. */}
      <div className="mt-6 md:mt-8">
        <GameTabs tabs={tabs} />
      </div>
    </>
  );
}

export default function GamePage(props: PageProps<"/games/[slug]">) {
  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-4 md:px-6 md:py-6">
      <Suspense fallback={<GameDetailsSkeleton />}>
        <GameContent {...props} />
      </Suspense>
    </div>
  );
}
