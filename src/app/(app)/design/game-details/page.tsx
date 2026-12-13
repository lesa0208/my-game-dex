import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { GameCopies, GameCopiesSkeleton } from "@/components/collection/game-copies";
import { GameGallery } from "@/components/games/game-gallery";
import { HeroActions, HeroActionsSkeleton, MyCopiesVisitor } from "@/components/games/game-sections";
import { ReleaseOwned } from "@/components/games/release-ownership";
import { Breadcrumbs } from "@/components/shelf/shelf-parts";
import { GameWishlist, GameWishlistSkeleton, WantRelease } from "@/components/wishlist/game-wishlist";
import { isSeedDataEnabled } from "@/config/features";
import { fastAddHref } from "@/features/collection/fast-add";

import { loadGameForPrototype, type PrototypeGame, showcaseModel } from "./data";
import { EditionsRefined } from "./editions-refined";
import { type Concept, EditionsPrototype, GameFacts, GameGenres, GameHeading, type HrefFor, OverviewPrototype, OwnershipPanel, PlatformSelector, Showcase, ShowcaseWall } from "./parts";
import { type ProtoTab, ProtoTabs } from "./proto-tabs";
import { type Mobile, RefinedCaption, RefinedHero, RefinedShelf, RefinedShowcase, type Shelf } from "./refined";

import "./prototype.css";
import "./refined.css";

/** Blocking. Without sample data the proxy answers a real 404 first (V4.6); notFound() below is a second check. */
export const instant = false;

export const metadata: Metadata = {
  title: "Game Details showcase prototypes (V5.2b)",
  robots: { index: false, follow: false },
};

/**
 * V5.2: Game Details visual prototypes, served only where sample data is enabled (elsewhere a 404,
 * proxy first). Three showcase concepts (A Collector Showcase, B Premium Game Exhibition, C Compact
 * Collector) and an Editions display, on real catalog and collector data read through the
 * production functions with the viewer's own session. The production game page is unchanged; the
 * links here keep its parameters (?platform, ?release) on this route.
 *
 * V5.2b: concept A refined, in two shelf variants (A1, the board under the display; A2, one board
 * across the hero) and two phone layouts (?m=m1, the artwork and the model together; ?m=m2, more
 * compact, the model first), and the Editions display grouped by platform, then region. The V5.2
 * concepts stay as they were, for comparison.
 */

const EXAMPLES: { key: string; slug: string; platform?: string; release?: string; note: string }[] = [
  { key: "smw", slug: "super-mario-world", platform: "snes", note: "SNES · IGDB artwork · three owned copies and a wish" },
  { key: "sonic", slug: "sonic-the-hedgehog", platform: "mega-drive", note: "Mega Drive · one owned copy · many platforms" },
  { key: "castlevania", slug: "castlevania", platform: "nes", note: "NES · one owned copy" },
  { key: "neondrift", slug: "neon-drift-racing", platform: "playstation", note: "PlayStation · editions · owned Greatest Hits copy" },
  { key: "spaceinv", slug: "space-invaders", platform: "nintendo-64", note: "N64 · no artwork · seven platforms" },
  { key: "linerider", slug: "line-rider-2-unbound", platform: "nintendo-ds", note: "DS · not owned · IGDB artwork for another platform only" },
  { key: "fixture", slug: "fixture-cover-test-final-integration", platform: "snes", note: "Fixture · many platforms · 18 editions · owned copies" },
  { key: "fixture-label", slug: "fixture-cover-test-final-integration", platform: "snes", release: "01a2606b-53d0-7cd2-9dc6-8696d353c9f1", note: "Fixture · SNES PAL edition selected: approved TEST LABEL" },
  { key: "fixture-ps2-label", slug: "fixture-cover-test-final-integration", platform: "playstation-2", release: "01a2606b-53f4-778c-ad9a-48371a48882d", note: "Fixture · PS2 NTSC-U/C edition selected: approved TEST LABEL" },
];

type ConceptKey = Concept | Shelf | "editions" | "editions2";

const CONCEPTS: { key: ConceptKey; name: string; archived?: boolean }[] = [
  { key: "a", name: "A · V5.2 original" },
  { key: "a1", name: "A1 · display board" },
  { key: "a2", name: "A2 · continuous shelf" },
  { key: "editions", name: "Editions · V5.2 (by region)" },
  { key: "editions2", name: "Editions · V5.2b (platform, region)" },
  { key: "b", name: "B · Premium Game Exhibition", archived: true },
  { key: "c", name: "C · Compact Collector", archived: true },
];

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || null;
}

function designHref(slug: string, concept: string, platform: string | null, release: string | null, mobile: Mobile | null = null) {
  const q = new URLSearchParams({ game: slug, concept });
  if (platform) q.set("platform", platform);
  if (release) q.set("release", release);
  if (mobile && mobile !== "m1") q.set("m", mobile);
  return `/design/game-details?${q.toString()}`;
}

function Index() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-8 md:px-6">
      <h1 className="font-heading text-3xl font-bold">Game Details showcase prototypes (V5.2b)</h1>
      <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">
        Sample-data-gated prototypes on real scratch data. Each example opens in every variant with the same data; the current production page is linked for comparison. On a phone, A1 and A2 show layout M1; the M2 links show the other phone layout. B and C (V5.2) are kept for reference only.
      </p>
      <ul className="mt-6 flex flex-col gap-3">
        {EXAMPLES.map((e) => (
          <li key={e.key} className="rounded-xl border border-white/10 bg-card p-4">
            <p className="font-medium">{e.note}</p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <Link className="text-primary-text underline underline-offset-4" href={`/games/${e.slug}?${new URLSearchParams({ ...(e.platform ? { platform: e.platform } : {}), ...(e.release ? { release: e.release } : {}) }).toString()}`}>
                Current
              </Link>
              {CONCEPTS.filter((c) => !c.archived).map((c) => (
                <Link key={c.key} className="text-primary-text underline underline-offset-4" href={designHref(e.slug, c.key, e.platform ?? null, e.release ?? null)}>
                  {c.name}
                </Link>
              ))}
              <Link className="text-primary-text underline underline-offset-4" href={designHref(e.slug, "a1", e.platform ?? null, e.release ?? null, "m2")}>
                A1 · phone M2
              </Link>
              <Link className="text-primary-text underline underline-offset-4" href={designHref(e.slug, "a2", e.platform ?? null, e.release ?? null, "m2")}>
                A2 · phone M2
              </Link>
            </p>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>V5.2 reference:</span>
              {CONCEPTS.filter((c) => c.archived).map((c) => (
                <Link key={c.key} className="underline underline-offset-4" href={designHref(e.slug, c.key, e.platform ?? null, e.release ?? null)}>
                  {c.name}
                </Link>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function tabsFor(game: PrototypeGame, concept: Concept | Shelf, hrefFor: HrefFor, returnPath: string): ProtoTab[] {
  const g = game.picker.game;
  const counts = concept !== "c";
  const Editions = concept === "a1" || concept === "a2" ? EditionsRefined : EditionsPrototype;
  return [
    { id: "overview", label: "Overview", content: <OverviewPrototype game={game} hrefFor={hrefFor} /> },
    ...(game.overview.releaseCount
      ? [
          {
            id: "releases" as const,
            label: "Editions",
            count: counts ? game.overview.releaseCount : null,
            content: (
              <Editions
                game={game}
                renderOwned={(release) => (
                  <Suspense fallback={null}>
                    <ReleaseOwned gameId={g.id} releaseId={release.id} />
                  </Suspense>
                )}
                renderAction={(release) => (
                  <Suspense fallback={null}>
                    <WantRelease gameId={g.id} release={release} title={g.title} />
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
        <div className="gdx-copies-tab">
          <Suspense fallback={<GameCopiesSkeleton />}>
            <GameCopies gameId={g.id} title={g.title} />
          </Suspense>
          <Suspense fallback={null}>
            <MyCopiesVisitor returnPath={returnPath} />
          </Suspense>
          <div id="game-wishlist-wrap">
            <Suspense fallback={<GameWishlistSkeleton />}>
              <GameWishlist gameId={g.id} title={g.title} releases={game.all.releases} returnPath={returnPath} />
            </Suspense>
          </div>
        </div>
      ),
    },
    ...(game.gallery.length
      ? [{ id: "gallery" as const, label: "Gallery", count: counts ? game.gallery.length : null, content: <GameGallery title={g.title} items={game.gallery} igdbUrl={game.provider?.url ?? null} /> }]
      : []),
  ];
}

function ConceptView({ game, concept, hrefFor, returnPath }: { game: PrototypeGame; concept: Concept; hrefFor: HrefFor; returnPath: string }) {
  const g = game.picker.game;
  const model = showcaseModel(game);
  const actions = (
    <Suspense fallback={<HeroActionsSkeleton />}>
      <HeroActions game={{ id: g.id, slug: g.slug, title: g.title }} platform={game.platform} release={null} stepByStep={{ href: fastAddHref(g.slug, { platform: game.platformSlug }), label: "Add step by step" }} returnPath={returnPath} autoOpen={null} />
    </Suspense>
  );
  const selector = <PlatformSelector game={game} max={concept === "b" ? 4 : 3} hrefFor={hrefFor} />;
  const own = (variant: "panel" | "strip" | "summary") => (
    <div className="gdx-area-copy empty:hidden">
      <Suspense fallback={null}>
        <OwnershipPanel game={game} variant={variant} />
      </Suspense>
    </div>
  );
  return (
    <>
      <Breadcrumbs items={[{ label: "Explore", href: "/explore" }, { label: g.title }]} />
      <ShowcaseWall concept={concept}>
        <div className="gdx-grid" data-concept={concept}>
          <div className="gdx-area-stage">
            <Showcase game={game} model={model} concept={concept} />
          </div>
          <div className="gdx-area-head">
            <GameHeading game={game} selector={selector} />
          </div>
          <div className="gdx-area-act">
            <div className="gdx-actions">{actions}</div>
            <GameFacts game={game} />
            <GameGenres game={game} />
            {concept === "c" ? (
              <nav aria-label="Jump to" className="gdx-jump">
                {game.overview.releaseCount ? (
                  <a href="#releases">
                    Editions <span className="tabular-nums">{game.overview.releaseCount}</span>
                  </a>
                ) : null}
                <a href="#my-copies">My Copies</a>
                {game.gallery.length ? <a href="#gallery">Gallery</a> : null}
              </nav>
            ) : null}
          </div>
          {concept === "b" ? null : own(concept === "a" ? "panel" : "summary")}
        </div>
        {concept === "b" ? own("strip") : null}
      </ShowcaseWall>
      <div className="gdx-tabs-wrap">
        <ProtoTabs tabs={tabsFor(game, concept, hrefFor, returnPath)} />
      </div>
    </>
  );
}

/**
 * V5.2b: concept A refined. Three columns from a wide hero (the display, the identity and actions,
 * My Copy where the viewer owns a copy, no column reserved otherwise); A1 puts the board under the
 * display, A2 runs it across the hero with the panel standing on it. Phones: M1 or M2.
 */
function RefinedView({ game, shelf, mobile, hrefFor, returnPath }: { game: PrototypeGame; shelf: Shelf; mobile: Mobile; hrefFor: HrefFor; returnPath: string }) {
  const g = game.picker.game;
  const model = showcaseModel(game);
  return (
    <>
      <Breadcrumbs items={[{ label: "Explore", href: "/explore" }, { label: g.title }]} />
      <RefinedHero shelf={shelf} mobile={mobile}>
        <div className="gdr-grid" data-shelf={shelf} data-mobile={mobile} data-art={game.cover ? "igdb" : "none"}>
          <div className="gdr-area-stage">
            <RefinedShowcase game={game} model={model} captionId="gdr-caption" />
          </div>
          <RefinedShelf />
          <RefinedCaption game={game} model={model} id="gdr-caption" />
          <div className="gdx-area-head gdr-area-head">
            <GameHeading game={game} selector={<PlatformSelector game={game} max={3} hrefFor={hrefFor} />} />
          </div>
          <div className="gdx-area-act gdr-area-act">
            <div className="gdx-actions">
              <Suspense fallback={<HeroActionsSkeleton />}>
                <HeroActions game={{ id: g.id, slug: g.slug, title: g.title }} platform={game.platform} release={null} stepByStep={{ href: fastAddHref(g.slug, { platform: game.platformSlug }), label: "Add step by step" }} returnPath={returnPath} autoOpen={null} />
              </Suspense>
            </div>
            <GameFacts game={game} />
            <GameGenres game={game} />
          </div>
          <div className="gdx-area-copy gdr-area-copy empty:hidden">
            <Suspense fallback={null}>
              <OwnershipPanel game={game} variant="panel" />
            </Suspense>
          </div>
        </div>
      </RefinedHero>
      <div className="gdx-tabs-wrap">
        <ProtoTabs tabs={tabsFor(game, shelf, hrefFor, returnPath)} />
      </div>
    </>
  );
}

function EditionsView({ game, hrefFor, refined }: { game: PrototypeGame; hrefFor: HrefFor; refined: boolean }) {
  const Editions = refined ? EditionsRefined : EditionsPrototype;
  const g = game.picker.game;
  return (
    <>
      <Breadcrumbs items={[{ label: "Explore", href: "/explore" }, { label: g.title }]} />
      <div className="gdx-editions-page">
        <GameHeading game={game} selector={<PlatformSelector game={game} max={4} hrefFor={hrefFor} />} />
        {game.overview.releaseCount ? (
          <Editions
            game={game}
            renderOwned={(release) => (
              <Suspense fallback={null}>
                <ReleaseOwned gameId={g.id} releaseId={release.id} />
              </Suspense>
            )}
            renderAction={(release) => (
              <Suspense fallback={null}>
                <WantRelease gameId={g.id} release={release} title={g.title} />
              </Suspense>
            )}
          />
        ) : (
          <p className="text-sm text-muted-foreground">This game has no published editions.</p>
        )}
      </div>
    </>
  );
}

export default async function GameDetailsPrototypePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const query = await searchParams;
  const slug = first(query.game);
  if (!slug) return <Index />;
  const requestedConcept = first(query.concept);
  const concept = CONCEPTS.some((c) => c.key === requestedConcept) ? (requestedConcept as ConceptKey) : "a1";
  const mobile: Mobile = first(query.m) === "m2" ? "m2" : "m1";
  const requested = { platform: first(query.platform), release: first(query.release) };
  const game = await loadGameForPrototype(slug, requested);
  if (!game) notFound();
  const hrefFor: HrefFor = (change) => designHref(game.picker.game.slug, concept, change.platform === undefined ? requested.platform : change.platform, change.release === undefined ? requested.release : change.release, mobile);
  const returnPath = designHref(game.picker.game.slug, concept, requested.platform, requested.release, mobile);

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-4 md:px-6 md:py-6" data-prototype={concept}>
      {concept === "editions" || concept === "editions2" ? (
        <EditionsView game={game} hrefFor={hrefFor} refined={concept === "editions2"} />
      ) : concept === "a1" || concept === "a2" ? (
        <RefinedView game={game} shelf={concept} mobile={mobile} hrefFor={hrefFor} returnPath={returnPath} />
      ) : (
        <ConceptView game={game} concept={concept} hrefFor={hrefFor} returnPath={returnPath} />
      )}
      <nav aria-label="Prototype" className="gdx-proto-nav">
        <span>V5.2b prototype</span>
        <Link href={`/games/${game.picker.game.slug}${requested.platform ? `?platform=${encodeURIComponent(requested.platform)}` : ""}`}>Current page</Link>
        {CONCEPTS.filter((c) => !c.archived).map((c) => (
          <Link key={c.key} href={designHref(game.picker.game.slug, c.key, requested.platform, requested.release, mobile)} aria-current={c.key === concept ? "page" : undefined}>
            {c.name}
          </Link>
        ))}
        {concept === "a1" || concept === "a2" ? (
          <Link href={designHref(game.picker.game.slug, concept, requested.platform, requested.release, mobile === "m1" ? "m2" : "m1")}>{mobile === "m1" ? "Phone layout M2" : "Phone layout M1"}</Link>
        ) : null}
        <Link href="/design/game-details">All examples</Link>
      </nav>
    </div>
  );
}
