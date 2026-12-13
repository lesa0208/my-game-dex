import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { CREDIT_SOURCE_DOT } from "@/components/games/credit-source";
import { platformHref } from "@/components/games/platform-selector";
import { ScreenshotPreview } from "@/components/games/screenshot-preview";
import { ConsoleArt } from "@/components/shelf/console-art";
import { CREDIT_FIELDS, type CreditField, type GameCredits, type WikidataFacts } from "@/features/catalog/credits";
import { aliasKindLabel, editionCountLabel, formatCatalogDate, gameKindLabel, languageName, regionLabel } from "@/features/catalog/format";
import type { ProviderMetadata } from "@/features/catalog/provider-metadata";
import type { GalleryItem } from "@/features/media/gallery";
import type { ReleasePicker } from "@/features/catalog/types";
import { consoleFor, type gameOverview } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

import "./game-overview.css";

type Overview = ReturnType<typeof gameOverview>;
/** `long`: on the narrowest phones the value takes the card's width, under its label (game-overview.css). */
type Row = { label: string; value: ReactNode; long?: boolean };

// Game Details 2.0, Phase 2: Overview, the game's information in one place, now that the page has
// no sidebar. The full description; the game's platforms in the catalog, each with its verified
// releases; then the details, side by side and never mixed: what the My Game Dex catalog records,
// and what IGDB says about the game. IGDB's facts are game-level: they verify no physical release.
// Catalog data completion: where IGDB has no developers, publishers or genres (or no record at
// all), the names Wikidata's stored record gives for that field, in their own panel, credited.
// Only what is recorded is shown; an empty field is left out, never filled in.
//
// V5.6b: the approved V5.2 A2 layout (game-overview.css). From 1280px a main column (About the Game,
// a screenshot preview from the Gallery) beside a secondary one (Game Details, Available Platforms);
// below that one column, in that reading order. Game Details is one card in which each source keeps
// its own group and heading, never mixed. Available Platforms links each system to the page on it,
// marks the one shown and says nothing about ownership; with many systems it takes the page's width.
// The hero keeps the summary (the year, two developers, one publisher, three genres); the full,
// credited record is here.

/**
 * A list kept short: up to three names inline; beyond that the first two and a native disclosure
 * ("Show all 4"), keyboard- and screen-reader-operable, working without JavaScript.
 */
function ListValue({ items, noun }: { items: string[]; noun: string }) {
  if (items.length <= 3) return <>{items.join(", ")}</>;
  return (
    <div className="[&:has(details[open])>p]:hidden">
      <p>{items.slice(0, 2).join(", ")}</p>
      <details className="group">
        <summary className="mt-0.5 inline-flex min-h-6 cursor-pointer list-none items-center gap-1 rounded text-[13px] font-medium text-primary-text outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">
            Show all {items.length}
            <span className="sr-only"> {noun}</span>
          </span>
          <span className="hidden group-open:inline">
            Show fewer<span className="sr-only"> {noun}</span>
          </span>
          <ChevronDown aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <ul className="flex flex-col gap-0.5 group-open:mb-1">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/** One source's details, a group of the Game Details card: a heading naming the source, its rows, its note. */
function SourceGroup({ id, title, marker, rows, empty, footer, data }: { id: string; title: string; marker: ReactNode; rows: Row[]; empty: string; footer?: ReactNode; data: Record<string, string> }) {
  return (
    <section aria-labelledby={id} className="gov-group" {...data}>
      <h3 id={id} className="gov-group-title">
        {marker}
        {title}
      </h3>
      {rows.length ? (
        <dl className="gov-rows">
          {rows.map((row) => (
            <div key={row.label} className="gov-row" data-long={row.long ? "" : undefined}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      )}
      {footer ? <div className="gov-note">{footer}</div> : null}
    </section>
  );
}

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many;
}

const CREDIT_LABELS: Record<CreditField, [string, string]> = { developers: ["Developer", "Developers"], publishers: ["Publisher", "Publishers"], genres: ["Genre", "Genres"] };

export function OverviewTab({
  game,
  overview,
  summary,
  provider = null,
  wikidata = null,
  credits = null,
  platform = null,
  screenshots = null,
}: {
  game: ReleasePicker["game"];
  overview: Overview;
  summary: string | null;
  provider?: ProviderMetadata | null;
  wikidata?: WikidataFacts | null;
  credits?: GameCredits | null;
  /** V5.6b: the platform the page shows, marked in Available Platforms. */
  platform?: string | null;
  /** V5.6b: the Gallery's screenshots (its own items), where it shows their first frames from; offset is their place in the Gallery. */
  screenshots?: { items: GalleryItem[]; offset: number; total: number } | null;
}) {
  const verifiedOn = (slug: string) => overview.groups.find((g) => g.platform.slug === slug)?.releases.length ?? 0;
  const anyVerified = overview.platforms.some((p) => verifiedOn(p.slug) > 0);
  const fromIgdb = !summary && provider?.summary ? provider.summary : null;
  const described = Boolean(summary || fromIgdb);
  const aliases = game.aliases.map((alias) => ({
    key: `${alias.title}-${alias.languageCode}-${alias.regionCode}`,
    text: (
      <>
        {alias.title}
        <span className="text-muted-foreground">
          {" "}
          · {aliasKindLabel(alias.kind)}
          {alias.languageCode ? `, ${languageName(alias.languageCode)}` : ""}
        </span>
      </>
    ),
  }));

  const catalogRows: Row[] = [
    game.firstRelease ? { label: "First released", value: formatCatalogDate(game.firstRelease) } : null,
    game.kind !== "game" ? { label: "Type", value: gameKindLabel(game.kind) ?? game.kind } : null,
    overview.regions.length ? { label: plural(overview.regions.length, "Region", "Regions"), value: overview.regions.map((r) => regionLabel(r)).join(", ") } : null,
    aliases.length
      ? {
          label: "Other titles",
          long: true,
          // Three shown; the rest a disclosure away (Super Mario World has ten).
          value: (
            <>
              <ul aria-label="Other titles" className="flex flex-col gap-0.5">
                {aliases.slice(0, aliases.length > 4 ? 3 : 4).map((a) => (
                  <li key={a.key}>{a.text}</li>
                ))}
              </ul>
              {aliases.length > 4 ? (
                <details className="group">
                  <summary className="mt-0.5 inline-flex min-h-6 cursor-pointer list-none items-center gap-1 rounded text-[13px] font-medium text-primary-text outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">Show {aliases.length - 3} more</span>
                    <span className="hidden group-open:inline">Show fewer</span>
                    <span className="sr-only"> other titles</span>
                    <ChevronDown aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                  </summary>
                  <ul aria-label="More other titles" className="flex flex-col gap-0.5">
                    {aliases.slice(3).map((a) => (
                      <li key={a.key}>{a.text}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          ),
        }
      : null,
  ].filter((row) => row !== null);

  // IGDB's own first-release date only where it differs from the catalog's: the catalog's is said
  // above, once; a different date is IGDB's and shown as such.
  const igdbDate = provider?.firstReleaseDate && !(game.firstRelease && provider.firstReleaseDate.startsWith(game.firstRelease.value)) ? provider.firstReleaseDate : null;
  const igdbRows: Row[] = provider
    ? [
        provider.developers.length ? { label: plural(provider.developers.length, "Developer", "Developers"), value: <ListValue items={provider.developers} noun="developers" /> } : null,
        provider.publishers.length ? { label: plural(provider.publishers.length, "Publisher", "Publishers"), value: <ListValue items={provider.publishers} noun="publishers" /> } : null,
        provider.genres.length ? { label: plural(provider.genres.length, "Genre", "Genres"), value: <ListValue items={provider.genres} noun="genres" /> } : null,
        provider.themes.length ? { label: plural(provider.themes.length, "Theme", "Themes"), value: <ListValue items={provider.themes} noun="themes" /> } : null,
        provider.platforms.length ? { label: "Platforms listed", value: <ListValue items={provider.platforms} noun="platforms" /> } : null,
        igdbDate ? { label: "First release", value: formatCatalogDate({ value: igdbDate, precision: "day" }) } : null,
      ].filter((row) => row !== null)
    : [];

  // Wikidata's names, only for the fields IGDB has nothing for.
  const wikidataRows: Row[] = wikidata
    ? CREDIT_FIELDS.flatMap((field) => {
        const credit = credits?.[field];
        if (credit?.source !== "wikidata") return [];
        const [one, many] = CREDIT_LABELS[field];
        return [{ label: plural(credit.items.length, one, many), value: <ListValue items={credit.items} noun={field} /> }];
      })
    : [];
  const showWikidata = Boolean(wikidata && wikidataRows.length);

  // V5.6b: the description's own paragraphs, where it has them; its line breaks kept (pre-line).
  const description = summary ?? fromIgdb;
  const paragraphs = description ? description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : [];
  const shots = screenshots?.items ?? [];
  const hasMain = described || shots.length > 0;
  // Many systems: Available Platforms takes the page's width, in columns, below the rest; none hidden.
  const wide = overview.platforms.length > 6;

  const platformsCard = (
    <section aria-labelledby="game-platforms" className="gov-card" data-game-platforms="" data-summary={described ? undefined : "none"} data-wide={wide ? "" : undefined}>
      <h2 id="game-platforms" className="gov-title">
        {overview.platforms.length === 1 ? "Available Platform" : "Available Platforms"}
      </h2>
      {overview.platforms.length ? (
        <ul className="gov-platforms">
          {overview.platforms.map((p) => {
            const kind = consoleFor(p.slug);
            const verified = verifiedOn(p.slug);
            // One platform: nothing to choose, so a plain row, not a link to this same page.
            const choice = overview.platforms.length > 1;
            const current = choice && p.slug === platform;
            const inner = (
              <>
                <span aria-hidden="true" className="gov-platform-art">
                  {kind ? <ConsoleArt kind={kind} sizes="48px" className="size-full" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="gov-platform-name">{p.name}</span>
                  {anyVerified || current ? (
                    <span className="gov-platform-meta">
                      {anyVerified ? (verified ? editionCountLabel(verified) : "No editions yet") : null}
                      {current ? <span className="gov-platform-shown">Selected</span> : null}
                    </span>
                  ) : null}
                </span>
              </>
            );
            return (
              <li key={p.slug} className="min-w-0">
                {/* The page on that platform (V5.3's rule: a platform, no release), as the hero's selector. */}
                {choice ? (
                  <Link href={platformHref(game.slug, p.slug)} scroll={false} aria-current={current ? "true" : undefined} className="gov-platform" data-platform={p.slug}>
                    {inner}
                  </Link>
                ) : (
                  <div className="gov-platform" data-platform={p.slug}>
                    {inner}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Not recorded</p>
      )}
      {/* UX-2: the Editions tab exists only when there are editions, and so does the way to it.
          With none, nothing is said: adding a copy never needs one. */}
      {anyVerified ? (
        <p className="mt-3">
          <a href="#releases" className="gov-link">
            See editions
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </a>
        </p>
      ) : null}
    </section>
  );

  return (
    <div className="flex flex-col gap-[18px]" data-overview="">
      <div className="gov" data-main={hasMain ? "" : undefined}>
        {hasMain ? (
          <div className="gov-main">
            {/* UX-2: About the Game only when there's a description; never one made up. */}
            {described ? (
              <section aria-labelledby="about-game" className="gov-card" data-summary={summary ? "yes" : "igdb"}>
                <h2 id="about-game" className="gov-title">
                  About the Game
                </h2>
                <div className="gov-about-text">
                  {paragraphs.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
                {summary ? null : (
                  <p className="gov-source">
                    Description from{" "}
                    <a href={provider?.url ?? "https://www.igdb.com"} className="underline underline-offset-2 hover:text-foreground" rel="noopener noreferrer" target="_blank">
                      IGDB.com
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    .
                  </p>
                )}
              </section>
            ) : null}
            {shots.length && screenshots ? <ScreenshotPreview items={shots} offset={screenshots.offset} total={screenshots.total} igdbUrl={provider?.url ?? null} /> : null}
          </div>
        ) : null}

        <div className="gov-side">
          <section aria-labelledby="game-information" className="gov-card" data-game-information="">
            <h2 id="game-information" className="gov-title">
              Game Details
            </h2>
            <SourceGroup
              id="catalog-facts"
              title="My Game Dex catalog"
              marker={<span aria-hidden="true" className="size-1.5 rounded-full bg-[rgb(242_185_122)]" />}
              rows={catalogRows}
              empty="No further catalog details recorded."
              data={{ "data-catalog-facts": game.slug }}
            />
            {provider ? (
              <SourceGroup
                id="igdb-facts"
                title="From IGDB"
                marker={<span aria-hidden="true" className={cn("size-1.5 rounded-full", CREDIT_SOURCE_DOT.igdb)} />}
                rows={igdbRows}
                empty="No further details recorded."
                data={{ "data-provider-facts": provider.provider }}
                footer={
                  <>
                    <p>About the game as a whole: these details don&apos;t verify any physical release, region or edition.</p>
                    <p data-igdb-credit="">
                      Game data from{" "}
                      <a href={provider.url ?? "https://www.igdb.com"} className="inline-flex items-center gap-0.5 font-medium text-primary-text underline-offset-2 hover:underline" rel="noopener noreferrer" target="_blank">
                        IGDB.com
                        <ArrowUpRight aria-hidden="true" className="size-3" />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </p>
                  </>
                }
              />
            ) : null}
            {showWikidata && wikidata ? (
              <SourceGroup
                id="wikidata-facts"
                title="From Wikidata"
                marker={<span aria-hidden="true" className={cn("size-1.5 rounded-full", CREDIT_SOURCE_DOT.wikidata)} />}
                rows={wikidataRows}
                empty="No further details recorded."
                data={{ "data-wikidata-facts": wikidata.wikidataId }}
                footer={
                  <>
                    <p>About the game as a whole: these details don&apos;t verify any physical release, region or edition.</p>
                    <p data-wikidata-credit="">
                      Game data from{" "}
                      <a href={wikidata.url} className="inline-flex items-center gap-0.5 font-medium text-primary-text underline-offset-2 hover:underline" rel="noopener noreferrer" target="_blank">
                        Wikidata
                        <ArrowUpRight aria-hidden="true" className="size-3" />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>{" "}
                      (CC0)
                    </p>
                  </>
                }
              />
            ) : null}
          </section>
          {wide ? null : platformsCard}
        </div>
      </div>
      {wide ? platformsCard : null}
    </div>
  );
}
