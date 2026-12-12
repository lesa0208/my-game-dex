import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { MyCopiesVisitor } from "@/components/games/game-sections";
import { Breadcrumbs } from "@/components/shelf/shelf-parts";
import { Skeleton } from "@/components/ui/skeleton";
import { isSeedDataEnabled } from "@/config/features";
import { fastAddHref } from "@/features/collection/fast-add";

import { loadGameForPrototype } from "../game-details/data";
import { type CopiesConcept, MyCopiesPrototype } from "./copies";

import "./my-copies.css";

/** Blocking. Without sample data the proxy answers a real 404 first (V4.6); notFound() below is a second check. */
export const instant = false;

export const metadata: Metadata = {
  title: "My Copies prototypes (V5.5)",
  robots: { index: false, follow: false },
};

/**
 * V5.5: the My Copies tab, two concepts (A Collector Cards, B Collector Shelf), served only where
 * sample data is enabled (elsewhere a 404, proxy first). Real catalog data and the viewer's own
 * copies, read through the production functions with their own session; a visitor sees the
 * production sign-in line, never anyone's copies. The production tab is unchanged.
 */

const EXAMPLES: { slug: string; platform?: string; note: string }[] = [
  { slug: "castlevania", platform: "nes", note: "One copy · NES cartridge · not identified" },
  { slug: "super-mario-world", platform: "snes", note: "Three copies, three regions · loose, complete, sealed · not identified" },
  { slug: "starfall-odyssey", platform: "snes", note: "Two copies of one exact edition (no approved artwork), another edition, one not identified" },
  { slug: "resident-evil-2", platform: "nintendo-64", note: "Two platforms · a cartridge and a disc case" },
  { slug: "line-rider-2-unbound", platform: "nintendo-ds", note: "A handheld retail case (DS)" },
  { slug: "fixture-cover-test-final-integration", platform: "snes", note: "Many copies · approved TEST LABELs (scratch) · HuCard, Sega Card (no model), discs, DS case" },
];

const CONCEPTS: { key: CopiesConcept; name: string }[] = [
  { key: "a", name: "A · Collector Cards" },
  { key: "b", name: "B · Collector Shelf" },
];

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || null;
}

function designHref(slug: string, concept: CopiesConcept, platform: string | null) {
  const q = new URLSearchParams({ game: slug, concept });
  if (platform) q.set("platform", platform);
  return `/design/my-copies?${q.toString()}`;
}

function currentHref(slug: string, platform: string | null) {
  return `/games/${slug}${platform ? `?platform=${encodeURIComponent(platform)}` : ""}#my-copies`;
}

function Index() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-8 md:px-6">
      <h1 className="font-heading text-3xl font-bold">My Copies prototypes (V5.5)</h1>
      <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">
        Sample-data-gated prototypes of the My Copies tab, on the signed-in viewer&apos;s own copies. Each example opens in both concepts with the same data; the production tab is linked for comparison. Signed out, every example shows the production sign-in line; a collector who owns nothing sees the empty state.
      </p>
      <ul className="mt-6 flex flex-col gap-3">
        {EXAMPLES.map((e) => (
          <li key={e.slug} className="rounded-xl border border-white/10 bg-card p-4">
            <p className="font-medium">{e.note}</p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <Link className="text-primary-text underline underline-offset-4" href={currentHref(e.slug, e.platform ?? null)}>
                Current
              </Link>
              {CONCEPTS.map((c) => (
                <Link key={c.key} className="text-primary-text underline underline-offset-4" href={designHref(e.slug, c.key, e.platform ?? null)}>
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

export default async function MyCopiesPrototypePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const query = await searchParams;
  const slug = first(query.game);
  if (!slug) return <Index />;
  const concept: CopiesConcept = first(query.concept) === "b" ? "b" : "a";
  const platform = first(query.platform);
  const game = await loadGameForPrototype(slug, { platform, release: null });
  if (!game) notFound();
  const g = game.picker.game;
  const returnPath = designHref(g.slug, concept, platform);
  const addHref = `${fastAddHref(g.slug, { platform: game.platformSlug ?? undefined })}#choose-release`;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-4 md:px-6 md:py-6" data-prototype={`my-copies-${concept}`}>
      <Breadcrumbs items={[{ label: "Explore", href: "/explore" }, { label: g.title, href: currentHref(g.slug, platform) }, { label: "My Copies" }]} />
      <h1 className="mt-3 font-heading text-2xl font-bold text-balance">{g.title}</h1>
      <p className="mt-1 text-xs text-muted-foreground">My Copies tab · {CONCEPTS.find((c) => c.key === concept)?.name} (V5.5 prototype)</p>
      <div className="mt-5 flex flex-col gap-4" data-mcp-root="">
        <Suspense fallback={<Skeleton aria-hidden="true" className="h-60 w-full rounded-2xl" />}>
          <MyCopiesPrototype gameId={g.id} title={g.title} concept={concept} platforms={game.overview.platforms} current={game.platformSlug} addHref={addHref} />
        </Suspense>
        <Suspense fallback={null}>
          <MyCopiesVisitor returnPath={returnPath} />
        </Suspense>
      </div>
      <nav aria-label="Prototype" className="mcp-proto-nav">
        <span>V5.5 prototype</span>
        <Link href={currentHref(g.slug, platform)}>Current tab</Link>
        {CONCEPTS.map((c) => (
          <Link key={c.key} href={designHref(g.slug, c.key, platform)} aria-current={c.key === concept ? "page" : undefined}>
            {c.name}
          </Link>
        ))}
        <Link href="/design/my-copies">All examples</Link>
      </nav>
    </div>
  );
}
