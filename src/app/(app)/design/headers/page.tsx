import { Copy, Disc3, FlaskConical, Gamepad2, Heart, Layers, PackageCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { CatalogSearchForm } from "@/components/catalog/catalog-search-form";
import { DecorativeHeader, DecorHeaderShelf, type DecorStat } from "@/components/decor/decorative-header";
import type { NeonVariant } from "@/components/decor/neon-sign";
import { APPROVED_CABINET } from "@/components/shelf/cabinet-presets";
import { CabinetView } from "@/components/shelf/game-cabinet";
import { SYSTEM_LOGOS } from "@/components/shelf/system-logos";
import { SystemTile } from "@/components/shelf/system-tile";
import { SystemBay, SystemsShelf } from "@/components/shelf/systems-shelf";
import { isSeedDataEnabled } from "@/config/features";
import type { CatalogPlatform } from "@/features/catalog/types";
import { sampleItem } from "@/features/shelf/browse";
import { systemAccent } from "@/features/shelf/collection";
import { consoleFor } from "@/features/shelf/copies";
import { getPreviewShelf, getPreviewSystems } from "@/features/shelf/queries";
import { cn } from "@/lib/utils";

/** Blocking. Without sample data the proxy answers a real 404 first (V4.6); notFound() below is a second check. */
export const instant = false;

export const metadata: Metadata = {
  title: "Collector room headers prototype (V4.1d)",
  robots: { index: false, follow: false },
};

/**
 * V4.1d: the collector room headers. My Systems above the existing system cards, the platform
 * collection hero (above the existing cabinet for the SNES), and the My Collection, Explore and
 * Wishlist headers, each standing on the V2 open shelf's top board. Sample data only (the shelf
 * preview's mock systems and games, or fixed sample counts), served only where sample data is
 * enabled (development, or ENABLE_SEED_DATA on a preview build): elsewhere a 404. The design record
 * of the headers the app's pages use since V4.2–V4.5.
 */

/** The shelf preview's mock systems use short slugs; the catalog (logos, consoles) uses these. */
const CATALOG_SLUG: Record<string, string> = { n64: "nintendo-64", saturn: "sega-saturn" };

const count = (n: number) => n.toLocaleString("en");

/** The platform page's own numbers (copies, games, complete or sealed), from the mock shelf. */
function platformStats(copies: number, games: number, complete: number): DecorStat[] {
  return [
    { icon: Copy, value: count(copies), label: "Copies" },
    { icon: Gamepad2, value: count(games), label: "Games" },
    { icon: PackageCheck, value: `${complete}%`, label: "Complete or sealed" },
  ];
}

type PlatformExample = { key: string; slug: string; name: string; stats: DecorStat[]; meta?: string; note: string };

function platformExamples(): PlatformExample[] {
  const seeded = (seed: string, key: string, note: string): PlatformExample => {
    const shelf = getPreviewShelf(seed)!;
    const { system } = shelf;
    const { stats } = system;
    return {
      key,
      slug: CATALOG_SLUG[seed] ?? seed,
      name: system.name,
      stats: platformStats(stats.copies, stats.games, stats.completeShare),
      meta: `${system.maker} · ${system.released}`,
      note,
    };
  };
  return [
    seeded("snes", "snes", "Above the existing game cabinet, with sign B."),
    seeded("playstation", "playstation", "A disc console, its controller in front of it."),
    seeded("n64", "nintendo-64", "A wide console: it keeps its width beside the title."),
    seeded("game-boy", "game-boy", "A handheld, standing upright on the board."),
    {
      key: "playstation-5",
      slug: "playstation-5",
      name: "PlayStation 5",
      stats: platformStats(14, 12, 92),
      note: "Not in the shelf preview's mock data: fixed sample counts, and no maker or year.",
    },
    {
      key: "colecovision",
      slug: "colecovision",
      name: "ColecoVision",
      stats: platformStats(9, 9, 33),
      note: "No console illustration: the title starts at the board's left; the sign carries the logo.",
    },
    {
      key: "odyssey-2",
      slug: "odyssey-2",
      name: "Odyssey²",
      stats: platformStats(5, 5, 20),
      note: "Neither an illustration nor a logo: the sign carries the platform's name.",
    },
  ];
}

/** The neon sign's three variants, compared first on three platforms. */
const VARIANTS: { key: NeonVariant; name: string; note: string }[] = [
  { key: "a", name: "A", note: "A: the tube on its dark board, the most restrained light, a gentle slant." },
  { key: "b", name: "B", note: "B: the reference's slant and a stronger violet light on the wall and the board (the default)." },
  { key: "c", name: "C", note: "C: as B, and the tube's light falls on the logo (a render-time sheen; the logo file is unchanged)." },
];
const VARIANT_PLATFORMS = ["snes", "playstation", "game-boy"];

/** Every platform a hero can stand for: the 57 with a logo, and the two without. */
const PLATFORMS: { slug: string; name: string }[] = [
  ...Object.entries(SYSTEM_LOGOS).map(([slug, { words }]) => ({ slug, name: words })),
  { slug: "odyssey-2", name: "Odyssey²" },
  { slug: "pc-engine-cd", name: "PC Engine CD-ROM²" },
].sort((a, b) => a.name.localeCompare(b.name));

/** The search form's systems, from the mock shelf (its real list comes from the catalog). */
function samplePlatforms(): CatalogPlatform[] {
  return (getPreviewSystems() ?? []).map((s) => ({ slug: CATALOG_SLUG[s.slug] ?? s.slug, name: s.name, shortName: s.shortName, family: s.maker, gameCount: s.stats.games }));
}

function Section({ id, title, note, children, wide }: { id: string; title: string; note?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <section aria-labelledby={`example-${id}`} className={cn(wide ? "mt-14" : "mt-10")} data-example={id}>
      <h2 id={`example-${id}`} className="mb-3 text-sm font-medium text-muted-foreground">
        {title}
      </h2>
      {children}
      {note ? <p className="mt-1.5 text-xs text-muted-foreground">{note}</p> : null}
    </section>
  );
}

export default async function DecorativeHeadersPage({ searchParams }: { searchParams: Promise<{ platform?: string; only?: string }> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const params = await searchParams;
  const only = params.only;
  const show = (section: string) => !only || only === section;
  const chosen = PLATFORMS.find((p) => p.slug === params.platform) ?? PLATFORMS.find((p) => p.slug === "mega-drive")!;

  const systems = getPreviewSystems() ?? [];
  const totals = systems.reduce((sum, s) => ({ games: sum.games + s.stats.games, copies: sum.copies + s.stats.copies }), { games: 0, copies: 0 });
  const collectionStats: DecorStat[] = [
    { icon: Layers, value: count(systems.length), label: "Systems" },
    { icon: Disc3, value: count(totals.games), label: "Games" },
    { icon: Copy, value: count(totals.copies), label: "Copies" },
  ];
  const examples = platformExamples();
  const snes = examples[0]!;
  const cabinetItems = (getPreviewShelf("snes")?.games ?? []).map((game) => sampleItem(game, "snes-cart", `/design/headers#${game.slug}`));

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-4 md:px-6 md:py-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Collector room headers prototype</h1>
      <p className="mt-3 flex items-start gap-2.5 rounded-lg border border-highlight/25 bg-highlight/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
        <FlaskConical aria-hidden="true" className="mt-px size-4 shrink-0 text-highlight" />
        <span>
          <strong className="font-medium text-foreground">V4.1d visual prototype (approved).</strong> Headers standing on the existing top board, with the
          room&apos;s objects around them. The numbers come from the shelf preview&apos;s sample data or are fixed samples: not your collection and not catalog
          data. Sign B is the production sign; A and C stay here as a record. Since V4.2, My Systems uses its header.
        </span>
      </p>

      {show("systems") ? (
        <Section id="systems" title="My Systems, above the existing system cards" wide>
          <SystemsShelf
            aria-label="Sample systems"
            heading={
              <DecorativeHeader scene="systems" as="h3" icon={Gamepad2} title="My Systems" subtitle="Your game systems collection" stats={collectionStats} />
            }
          >
            {systems.slice(0, 6).map((system) => {
              const slug = CATALOG_SLUG[system.slug] ?? system.slug;
              return (
                <SystemBay key={slug} console={consoleFor(slug)} accent={systemAccent(slug)}>
                  <SystemTile
                    href={`/design/headers#${slug}`}
                    platform={slug}
                    shortName={system.shortName}
                    maker={system.maker}
                    console={consoleFor(slug)}
                    accent={systemAccent(slug)}
                    count={`${system.stats.games} games`}
                    fullName={system.name}
                  />
                </SystemBay>
              );
            })}
          </SystemsShelf>
        </Section>
      ) : null}

      {show("snes") ? (
        <Section id="snes" title={`Platform collection hero: ${snes.name}`} note={snes.note} wide>
          <DecorHeaderShelf>
            <DecorativeHeader scene="platform" as="h3" platform={snes.slug} title={snes.name} subtitle="My Collection" stats={snes.stats} meta={snes.meta} />
          </DecorHeaderShelf>
          <div className="mt-3">
            <CabinetView items={cabinetItems} frame="snes-cart" systemLabel="Super Nintendo" {...APPROVED_CABINET} />
          </div>
        </Section>
      ) : null}

      {VARIANT_PLATFORMS.flatMap((key) => {
        const example = examples.find((e) => e.key === key)!;
        return VARIANTS.map((variant) =>
          show(`${key}-${variant.key}`) ? (
            <Section key={`${key}-${variant.key}`} id={`${key}-${variant.key}`} title={`Neon sign ${variant.name}: ${example.name}`} note={variant.note}>
              <DecorHeaderShelf>
                <DecorativeHeader scene="platform" as="h3" platform={example.slug} title={example.name} subtitle="My Collection" stats={example.stats} meta={example.meta} sign={variant.key} />
              </DecorHeaderShelf>
            </Section>
          ) : null,
        );
      })}

      {examples.slice(1).map((example) =>
        show(example.key) ? (
          <Section key={example.key} id={example.key} title={`Platform collection hero: ${example.name}`} note={example.note}>
            <DecorHeaderShelf>
              <DecorativeHeader scene="platform" as="h3" platform={example.slug} title={example.name} subtitle="My Collection" stats={example.stats} meta={example.meta} />
            </DecorHeaderShelf>
          </Section>
        ) : null,
      )}

      {show("collection") ? (
        <Section id="collection" title="Page header: My Collection" note="One framed picture on the wall." wide>
          <DecorHeaderShelf>
            <DecorativeHeader scene="collection" as="h3" title="My Collection" subtitle="Every copy in your collection" stats={collectionStats} />
          </DecorHeaderShelf>
        </Section>
      ) : null}

      {show("explore") ? (
        <Section id="explore" title="Page header: Explore" note="The page's own search form stays under the title; one picture where there is room for it.">
          <DecorHeaderShelf>
            <DecorativeHeader scene="explore" as="h3" title="Explore" subtitle="Find a game for your collection, or browse a system.">
              <CatalogSearchForm query="" platform={null} platforms={samplePlatforms()} />
            </DecorativeHeader>
          </DecorHeaderShelf>
        </Section>
      ) : null}

      {show("wishlist") ? (
        <Section id="wishlist" title="Page header: Wishlist" note="The pixel star stands for the games still wished for.">
          <DecorHeaderShelf>
            <DecorativeHeader scene="wishlist" as="h3" title="Wishlist" subtitle="My Collection" stats={[{ icon: Heart, value: "23", label: "Wishlist games" }]} />
          </DecorHeaderShelf>
        </Section>
      ) : null}

      {show("any-platform") ? (
        <Section id="any-platform" title="Any platform: one component, the platform's own console and logo" wide>
          <form action="/design/headers" className="mb-4 flex flex-wrap items-end gap-2">
            {only ? <input type="hidden" name="only" value={only} /> : null}
            <label className="grid gap-1 text-xs text-muted-foreground">
              Platform
              <select
                name="platform"
                defaultValue={chosen.slug}
                className="h-9 rounded-lg border border-white/10 bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="inline-flex h-9 items-center rounded-lg border border-white/10 px-3 text-sm font-medium outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring"
            >
              Show
            </button>
          </form>
          <DecorHeaderShelf>
            <DecorativeHeader scene="platform" as="h3" platform={chosen.slug} title={chosen.name} subtitle="My Collection" stats={platformStats(10, 10, 50)} />
          </DecorHeaderShelf>
          <p className="mt-1.5 text-xs text-muted-foreground">Sample counts.</p>
        </Section>
      ) : null}
    </div>
  );
}
