import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { isSeedDataEnabled } from "@/config/features";
import { DecorativeHeader, type DecorConcept, DecorHeaderShelf, type DecorObject } from "@/components/decor/decorative-header";
import { APPROVED_CABINET } from "@/components/shelf/cabinet-presets";
import { CabinetView } from "@/components/shelf/game-cabinet";
import { SYSTEM_LOGOS } from "@/components/shelf/system-logos";
import { SystemTile } from "@/components/shelf/system-tile";
import { SystemBay, SystemsShelf } from "@/components/shelf/systems-shelf";
import { sampleItem } from "@/features/shelf/browse";
import { systemAccent } from "@/features/shelf/collection";
import { consoleFor } from "@/features/shelf/copies";
import { getPreviewShelf } from "@/features/shelf/queries";
import { cn } from "@/lib/utils";

/** Blocking, so a build without sample data answers a real 404 before anything is sent. */
export const instant = false;

export const metadata: Metadata = {
  title: "Decorative headers prototype (V4.1)",
  robots: { index: false, follow: false },
};

/**
 * V4.1: three decorative header concepts on the V2 open shelf's top board, for the same six
 * headers, above the system cards and above the game cabinet. Fixed sample text and counts only
 * (no catalog or collector records), served only where sample data is enabled (development, or
 * ENABLE_SEED_DATA on a preview build): elsewhere a 404. Not used by any page of the app yet.
 */
const CONCEPTS: { key: "a" | "b" | "c"; concept: DecorConcept; label: string; note: string }[] = [
  { key: "a", concept: "lettering", label: "A · Freestanding 3D lettering", note: "Satin metal letters with depth, a violet light behind them, their shadow and reflection on the wood." },
  { key: "b", concept: "sign", label: "B · Illuminated collector sign", note: "A compact dark glass sign with a neon outline and lit letters, standing on the board." },
  { key: "c", concept: "display", label: "C · Collector display", note: "The title in the middle, with one or two approved objects standing at its sides." },
];

type Example = { key: string; title: string; subtitle: string; platform?: string; start?: DecorObject[]; end?: DecorObject[] };

const EXAMPLES: Example[] = [
  {
    key: "systems",
    title: "My Systems",
    subtitle: "9 systems · 617 physical games",
    start: [{ kind: "console", console: "n64" }],
    end: [{ kind: "console", console: "megadrive" }],
  },
  {
    key: "collection",
    title: "My Collection",
    subtitle: "617 copies on 9 shelves",
    start: [{ kind: "media", media: ["snes-cart", "n64-cart", "gb-cart"] }],
    end: [{ kind: "media", media: ["ps2-case", "ps1-case"] }],
  },
  {
    key: "explore",
    title: "Explore",
    subtitle: "5,398 games across 59 systems",
    start: [{ kind: "console", console: "gameboy" }],
    end: [{ kind: "console", console: "ps2" }],
  },
  {
    key: "wishlist",
    title: "Wishlist",
    subtitle: "23 wishes",
    start: [{ kind: "media", media: ["gba-cart", "md-cart"] }],
    end: [{ kind: "media", media: ["ds-case"] }],
  },
  { key: "snes", title: "Super Nintendo Entertainment System", subtitle: "My Collection · 42 games", platform: "snes" },
  { key: "playstation", title: "PlayStation", subtitle: "My Collection · 74 games", platform: "playstation" },
];

/** Every platform the headers can stand for: the 57 with a logo, and the two without (the fallback). */
const PLATFORMS: { slug: string; name: string }[] = [
  ...Object.entries(SYSTEM_LOGOS).map(([slug, { words }]) => ({ slug, name: words })),
  { slug: "odyssey-2", name: "Odyssey²" },
  { slug: "pc-engine-cd", name: "PC Engine CD-ROM²" },
].sort((a, b) => a.name.localeCompare(b.name));

const SYSTEMS = [
  { slug: "nes", shortName: "NES", maker: "Nintendo", name: "Nintendo Entertainment System", games: 142 },
  { slug: "snes", shortName: "SNES", maker: "Nintendo", name: "Super Nintendo Entertainment System", games: 42 },
  { slug: "nintendo-64", shortName: "N64", maker: "Nintendo", name: "Nintendo 64", games: 28 },
  { slug: "game-boy", shortName: "GB", maker: "Nintendo", name: "Game Boy", games: 118 },
  { slug: "game-boy-advance", shortName: "GBA", maker: "Nintendo", name: "Game Boy Advance", games: 37 },
  { slug: "mega-drive", shortName: "Mega Drive", maker: "Sega", name: "Mega Drive", games: 96 },
] as const;

function SystemsContext({ concept }: { concept: DecorConcept }) {
  const systems = EXAMPLES[0]!;
  return (
    <SystemsShelf
      aria-label="Sample systems"
      heading={<DecorativeHeader concept={concept} as="h3" title={systems.title} subtitle={systems.subtitle} start={systems.start} end={systems.end} />}
    >
      {SYSTEMS.map((system) => (
        <SystemBay key={system.slug} console={consoleFor(system.slug)} accent={systemAccent(system.slug)}>
          <SystemTile
            href={`/design/headers#${system.slug}`}
            platform={system.slug}
            shortName={system.shortName}
            maker={system.maker}
            console={consoleFor(system.slug)}
            accent={systemAccent(system.slug)}
            count={`${system.games} games`}
            fullName={system.name}
          />
        </SystemBay>
      ))}
    </SystemsShelf>
  );
}

function CabinetContext({ concept }: { concept: DecorConcept }) {
  const snes = EXAMPLES.find((e) => e.key === "snes")!;
  const items = (getPreviewShelf("snes")?.games ?? []).map((game) => sampleItem(game, "snes-cart", `/design/headers#${game.slug}`));
  return (
    <div>
      <DecorHeaderShelf>
        <DecorativeHeader concept={concept} as="h3" title={snes.title} subtitle={snes.subtitle} platform="snes" />
      </DecorHeaderShelf>
      <div className="mt-3">
        <CabinetView items={items} frame="snes-cart" systemLabel="Super Nintendo" {...APPROVED_CABINET} />
      </div>
    </div>
  );
}

export default async function DecorativeHeadersPage({ searchParams }: { searchParams: Promise<{ concept?: string; platform?: string; only?: string }> }) {
  await connection();
  if (!isSeedDataEnabled) notFound();
  const params = await searchParams;
  const shown = CONCEPTS.filter((c) => !params.concept || params.concept === "all" || c.key === params.concept);
  const concepts = shown.length ? shown : CONCEPTS;
  const platform = PLATFORMS.find((p) => p.slug === params.platform) ?? PLATFORMS.find((p) => p.slug === "mega-drive")!;
  const only = params.only;
  const show = (section: string) => !only || only === section;
  const query = (concept: string) => {
    const q = new URLSearchParams();
    if (concept !== "all") q.set("concept", concept);
    if (params.platform) q.set("platform", params.platform);
    if (only) q.set("only", only);
    const s = q.toString();
    return s ? `/design/headers?${s}` : "/design/headers";
  };
  const current = concepts.length === CONCEPTS.length ? "all" : concepts[0]!.key;

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-4 md:px-6 md:py-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Decorative headers prototype</h1>
      <p className="mt-3 flex items-start gap-2.5 rounded-lg border border-highlight/25 bg-highlight/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
        <FlaskConical aria-hidden="true" className="mt-px size-4 shrink-0 text-highlight" />
        <span>
          <strong className="font-medium text-foreground">V4.1 visual prototype.</strong> Three concepts for the same headers, standing on the existing top
          board. Sample text and counts, not your collection and not catalog data. No page of the app uses them yet.
        </span>
      </p>
      <nav aria-label="Concept" className="mt-4">
        <ul className="flex flex-wrap gap-2">
          {[{ key: "all", label: "Compare all" }, ...CONCEPTS.map((c) => ({ key: c.key, label: c.label }))].map((c) => (
            <li key={c.key}>
              <Link
                href={query(c.key)}
                aria-current={c.key === current ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring",
                  c.key === current ? "border-primary/50 bg-primary/15 text-foreground" : "border-white/10 text-muted-foreground hover:text-foreground",
                )}
              >
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {EXAMPLES.filter((e) => show(e.key)).map((example) => (
        <section key={example.key} aria-labelledby={`example-${example.key}`} className="mt-10" data-example={example.key}>
          <h2 id={`example-${example.key}`} className="mb-3 text-sm font-medium text-muted-foreground">
            {example.platform ? `Platform header: ${example.title}` : `Page header: ${example.title}`}
          </h2>
          <div className="grid gap-5">
            {concepts.map((c) => (
              <figure key={c.key} data-concept-key={c.key}>
                <DecorHeaderShelf>
                  <DecorativeHeader
                    concept={c.concept}
                    as="h3"
                    title={example.title}
                    subtitle={example.subtitle}
                    platform={example.platform}
                    start={example.start}
                    end={example.end}
                  />
                </DecorHeaderShelf>
                <figcaption className="mt-1.5 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground/85">{c.label}.</span> {c.note}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}

      {show("systems-context") ? (
        <section aria-labelledby="systems-context" className="mt-14" data-context="systems">
          <h2 id="systems-context" className="mb-3 text-sm font-medium text-muted-foreground">
            In place: above the system cards (the Systems display&apos;s own top board)
          </h2>
          <div className="grid gap-8">
            {concepts.map((c) => (
              <figure key={c.key} data-concept-key={c.key}>
                <SystemsContext concept={c.concept} />
                <figcaption className="mt-1.5 text-xs text-muted-foreground">{c.label}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      {show("cabinet-context") ? (
        <section aria-labelledby="cabinet-context" className="mt-14" data-context="cabinet">
          <h2 id="cabinet-context" className="mb-3 text-sm font-medium text-muted-foreground">
            In place: above the game cabinet (a platform header on its own top board)
          </h2>
          <div className="grid gap-8">
            {concepts.map((c) => (
              <figure key={c.key} data-concept-key={c.key}>
                <CabinetContext concept={c.concept} />
                <figcaption className="mt-1.5 text-xs text-muted-foreground">{c.label}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      {show("any-platform") ? (
        <section aria-labelledby="any-platform" className="mt-14" data-context="any-platform">
          <h2 id="any-platform" className="mb-3 text-sm font-medium text-muted-foreground">
            Any platform: one component, the platform&apos;s own logo, console and shell
          </h2>
          <form action="/design/headers" className="mb-4 flex flex-wrap items-end gap-2">
            {current !== "all" ? <input type="hidden" name="concept" value={current} /> : null}
            {only ? <input type="hidden" name="only" value={only} /> : null}
            <label className="grid gap-1 text-xs text-muted-foreground">
              Platform
              <select
                name="platform"
                defaultValue={platform.slug}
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
          <div className="grid gap-5">
            {concepts.map((c) => (
              <figure key={c.key} data-concept-key={c.key}>
                <DecorHeaderShelf>
                  <DecorativeHeader concept={c.concept} as="h3" title={platform.name} subtitle="My Collection · sample count" platform={platform.slug} />
                </DecorHeaderShelf>
                <figcaption className="mt-1.5 text-xs text-muted-foreground">{c.label}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
