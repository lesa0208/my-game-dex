import { Building2, CalendarDays, Code2, Eye, Library, Pencil, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { editionText } from "@/components/catalog/release-picker";
import { CREDIT_SOURCE_NAME } from "@/components/games/credit-source";
import { ConsoleArt } from "@/components/shelf/console-art";
import { GameMedia } from "@/components/shelf/game-media";
import { frameAspect, mediaObject, PLACEHOLDER_ASPECT } from "@/components/shelf/media-shells";
import { SHELF_TEXTURES, WoodBoard } from "@/components/shelf/open-shelf";
import { Button } from "@/components/ui/button";
import { getCurrentViewer } from "@/features/account/queries";
import { editionKey, fastAddHref } from "@/features/collection/fast-add";
import { getMyGameOwnership } from "@/features/collection/queries";
import { aliasKindLabel, formatCatalogDate, gameKindLabel, languageName, regionLabel } from "@/features/catalog/format";
import { releaseFormatText } from "@/features/catalog/release-details";
import { coverSize, igdbImageUrl } from "@/features/catalog/provider-images";
import type { PickerRelease } from "@/features/catalog/types";
import type { ShelfItem } from "@/features/shelf/browse";
import { getMyCopiesOfGame } from "@/features/shelf/collection";
import { consoleFor, releaseMedia } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

import { type PrototypeGame, releaseLabel, type ShowcaseModel } from "./data";
import { type MenuPlatform, PlatformMenu } from "./platform-menu";

// V5.2 (prototype only, sample-data-gated design route): the Game Details showcase concepts' parts.
// Real scratch data through the production read functions; the V2 board, the V4 wall and the V3
// shells through their existing components. Nothing here is used by the production page.

export type Concept = "a" | "b" | "c";
export type HrefFor = (change: { platform?: string | null; release?: string | null }) => string;

const external = <span className="sr-only"> (opens in a new tab)</span>;

// ---------------------------------------------------------------------------
// Platform selector
// ---------------------------------------------------------------------------

/**
 * A compact platform selector: the selected platform and a few others as chips with their console
 * art, the rest (and all of them again) in one menu. The chip set always includes the selected
 * platform; on a phone only the selected chip and one more stay, the menu holding every platform.
 * The links keep the production semantics: ?platform=<slug>, no release.
 */
export function PlatformSelector({ game, max, hrefFor }: { game: PrototypeGame; max: number; hrefFor: HrefFor }) {
  const { platforms } = game.overview;
  const current = game.platform;
  const title = game.picker.game.title;
  if (platforms.length <= 1) {
    const kind = current ? consoleFor(current.slug) : null;
    return current ? (
      <p className="gdx-platform-single" data-platform-label="">
        {kind ? <ConsoleArt kind={kind} sizes="48px" className="gdx-platform-icon" /> : null}
        {current.name}
      </p>
    ) : null;
  }
  let shown = platforms.slice(0, max);
  if (current && !shown.some((p) => p.slug === current.slug)) shown = [...shown.slice(0, max - 1), current];
  const editions = (slug: string) => game.overview.groups.find((g) => g.platform.slug === slug)?.releases.length ?? 0;
  const menu: MenuPlatform[] = platforms.map((p) => ({ slug: p.slug, name: p.name, href: hrefFor({ platform: p.slug, release: null }), editions: editions(p.slug), current: p.slug === current?.slug }));
  // The selected chip first on a phone (order), the catalog's order elsewhere.
  let rank = 1;
  return (
    <nav aria-label="Game platform" className="gdx-platforms" data-platform-count={platforms.length}>
      <ul className="gdx-platform-chips">
        {shown.map((p) => {
          const active = p.slug === current?.slug;
          const kind = consoleFor(p.slug);
          const r = active ? 0 : rank++;
          return (
            <li key={p.slug} data-rank={r} className="gdx-platform-chip-item">
              <Link href={hrefFor({ platform: p.slug, release: null })} scroll={false} aria-current={active ? "true" : undefined} title={p.name} className="gdx-platform-chip" data-active={active ? "" : undefined}>
                {kind ? <ConsoleArt kind={kind} sizes="40px" className="gdx-platform-icon" /> : null}
                <span aria-hidden="true">{p.shortName}</span>
                <span className="sr-only">{p.name}</span>
              </Link>
            </li>
          );
        })}
        {platforms.length > 2 ? (
          <li className="gdx-platform-chip-item" data-rank="menu">
            <PlatformMenu platforms={menu} title={title} />
          </li>
        ) : null}
      </ul>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// The showcase: wall, light, board, game artwork and the physical model
// ---------------------------------------------------------------------------

export function modelAspect(model: ShowcaseModel) {
  return model.media ? frameAspect(model.media.kind) : PLACEHOLDER_ASPECT;
}

function nounFor(model: ShowcaseModel) {
  if (!model.media) return "item";
  const object = mediaObject(model.media.kind);
  return object === "card" ? "card" : object.endsWith("case") ? "case" : "cartridge";
}

function releaseShortName(release: PickerRelease) {
  const edition = editionText(release.edition);
  return [release.platform.shortName, regionLabel(release.region), edition && edition !== "Standard" ? edition : null].filter(Boolean).join(" · ");
}

/** The model's caption: what is drawn, and on what basis (shared with the V5.2b refinements). */
export function modelLineFor(game: PrototypeGame, model: ShowcaseModel) {
  const platform = game.platform;
  return model.basis === "edition"
    ? `${releaseShortName(model.release!)} edition · approved label`
    : model.basis === "edition-blank"
      ? `${releaseShortName(model.release!)} edition · no approved label yet`
      : model.basis === "representative" && platform
        ? `Representative ${platform.shortName} ${nounFor(model)} · blank label`
        : model.release
          ? `${releaseShortName(model.release)} edition · no shell drawn yet`
          : `No ${platform?.shortName ?? ""} shell drawn yet`;
}

/**
 * The showcase. The model is the selected edition in its own shell with its approved label, or
 * that shell blank, or the platform's representative shell blank, or the existing neutral
 * placeholder (showcaseModel). Game-level IGDB artwork, where it fits the platform, stands apart
 * from the model, behind it on the wall, with its own credit: it is never inside the shell.
 */
export function Showcase({ game, model, concept }: { game: PrototypeGame; model: ShowcaseModel; concept: Concept }) {
  const aspect = modelAspect(model);
  const shape = aspect < 0.9 ? "tall" : aspect > 1.15 ? "wide" : "square";
  const platform = game.platform;
  const cover = game.cover;
  const title = game.picker.game.title;
  const sizes = concept === "c" ? "(min-width: 768px) 200px, 120px" : "(min-width: 768px) 320px, 160px";
  const modelLine = modelLineFor(game, model);
  return (
    <figure className="gdx-stage" data-concept={concept} data-showcase-basis={model.basis} data-art={cover ? "igdb" : "none"} data-model-shape={shape} style={{ "--aspect": aspect } as CSSProperties}>
      <div className="gdx-display">
        <div aria-hidden="true" className="gdx-light" />
        {cover ? (
          <div className="gdx-art" data-game-artwork="igdb">
            <Image
              src={igdbImageUrl(cover, coverSize(cover))}
              unoptimized
              alt={`Game artwork for ${title} (general game artwork, not a specific edition)`}
              width={cover.width ?? 264}
              height={cover.height ?? 374}
              priority
              className="gdx-art-image"
            />
          </div>
        ) : null}
        <div className="gdx-model" data-model={model.media ? `${model.media.kind}:${model.media.region}` : "placeholder"}>
          <span aria-hidden="true" className="gdx-contact" />
          <div className="gdx-item">
            <GameMedia media={model.media} label={model.label} seed={game.picker.game.id} title="" systemLabel="" sizes={sizes} priority />
          </div>
        </div>
        <div aria-hidden="true" className="gdx-board">
          <div className="gdx-pool" />
          <WoodBoard />
        </div>
      </div>
      <figcaption className="gdx-caption" data-artwork-caption="">
        <span className="sr-only">{title}: </span>
        <span className="gdx-caption-line" data-caption="model">
          {modelLine}
        </span>
        {cover ? (
          <span className="gdx-caption-line" data-caption="artwork">
            Game artwork ·{" "}
            <a href={game.provider?.url ?? "https://www.igdb.com"} rel="noopener noreferrer" target="_blank">
              IGDB.com
              {external}
            </a>{" "}
            · not this edition
          </span>
        ) : game.providerKnown && platform ? (
          <span className="gdx-caption-line" data-caption="artwork">
            No authorized game artwork for {platform.shortName}.
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Identity: title, facts, genres
// ---------------------------------------------------------------------------

/** The game's facts for the hero, each said once on the page: the first-release year, developers, publisher. */
function heroFacts(game: PrototypeGame) {
  const { credits } = game;
  const year = game.picker.game.firstRelease?.value.slice(0, 4) ?? null;
  const developers = credits.developers?.items.slice(0, 2).join(", ") || null;
  // The catalog's own publisher where every release agrees; else IGDB's or Wikidata's first.
  const publisher = game.publisher ?? credits.publishers?.items[0] ?? null;
  return [
    year ? { key: "released", icon: CalendarDays, label: "First release", value: year } : null,
    developers ? { key: "developer", icon: Code2, label: credits.developers!.items.length > 1 ? "Developers" : "Developer", value: developers } : null,
    publisher ? { key: "publisher", icon: Building2, label: "Publisher", value: publisher } : null,
  ].filter((f) => f !== null);
}

export function GameHeading({ game, selector }: { game: PrototypeGame; selector: ReactNode }) {
  const kind = game.picker.game.kind !== "game" ? (gameKindLabel(game.picker.game.kind) ?? game.picker.game.kind) : null;
  return (
    <div className="gdx-heading">
      {selector}
      <h1 id="game-title" className="gdx-title">
        {game.picker.game.title}
      </h1>
      {kind ? <p className="gdx-kind">{kind}</p> : null}
    </div>
  );
}

export function GameFacts({ game }: { game: PrototypeGame }) {
  const facts = heroFacts(game);
  const sources = [...new Set([game.credits.developers?.source, game.credits.publishers?.source].filter(Boolean))] as ("igdb" | "wikidata")[];
  if (!facts.length) return null;
  return (
    <div className="gdx-facts-wrap">
      <dl className="gdx-facts" data-hero-facts="">
        {facts.map((f) => (
          <div key={f.key} className="gdx-fact" data-fact={f.key}>
            <dt className="gdx-fact-label">{f.label}</dt>
            <dd className="gdx-fact-value">
              <f.icon aria-hidden="true" className="gdx-fact-icon" />
              <span>{f.value}</span>
            </dd>
          </div>
        ))}
      </dl>
      {sources.length ? <p className="gdx-source">{game.publisher ? `Developer from ${sources.map((x) => CREDIT_SOURCE_NAME[x]).join(", ")} · publisher from the catalog` : `Credits from ${sources.map((x) => CREDIT_SOURCE_NAME[x]).join(", ")}`}</p> : null}
    </div>
  );
}

export function GameGenres({ game }: { game: PrototypeGame }) {
  const genres = game.credits.genres?.items.slice(0, 3) ?? [];
  if (!genres.length) return null;
  return (
    <ul aria-label="Genres" className="gdx-genres">
      {genres.map((g) => (
        <li key={g}>{g}</li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Ownership: My Copy / My Copies (owners only; nothing reserved otherwise)
// ---------------------------------------------------------------------------

function copyRows(item: ShelfItem, short: string | null) {
  return [
    short ? { key: "platform", label: "Platform", value: short } : null,
    item.region ? { key: "region", label: "Region", value: item.region } : null,
    item.edition ? { key: "edition", label: "Edition", value: item.edition } : null,
    item.completeness ? { key: "completeness", label: "Completeness", value: item.completeness.label } : null,
    item.condition ? { key: "condition", label: "Condition", value: item.condition.label } : null,
  ].filter((r) => r !== null);
}

/**
 * The collector's copies, in three forms: "panel" (concept A, the right column), "strip" (concept
 * B, under the showcase) and "summary" (concept C). The representative copy is the first copy on
 * the selected platform, else the first copy: drawn in its own shell with its release's approved
 * label (the V3 rule, copyLabel), else blank. Only what the collector recorded; the copy's
 * completeness is said in words, never implied by the model. Edit and View go to the copy's page.
 */
export async function OwnershipPanel({ game, variant }: { game: PrototypeGame; variant: "panel" | "strip" | "summary" }) {
  const viewer = await getCurrentViewer().catch(() => null);
  if (!viewer?.handle) return null;
  const { id, title } = game.picker.game;
  const [ownership, copies] = await Promise.all([getMyGameOwnership(id), getMyCopiesOfGame(id, title)]);
  const items = copies?.items ?? [];
  if (!ownership || ownership.copies === 0 || !items.length) return null;
  const short = (item: ShelfItem) => game.overview.platforms.find((p) => p.name === item.platformName)?.shortName ?? item.platformName ?? null;
  const first = items.find((i) => i.platformName === game.platform?.name) ?? items[0];
  const rest = items.filter((i) => i !== first);
  const rows = copyRows(first, short(first));
  const count = ownership.copies;
  const name = first.details || first.title;
  const restShown = variant === "summary" ? 0 : variant === "strip" ? 4 : 3;
  return (
    <section aria-labelledby="gdx-my-copy" className="gdx-own" data-variant={variant} data-my-copy-panel="owned" data-copies={count}>
      <div className="gdx-own-inner">
      <div className="gdx-own-head">
        <h2 id="gdx-my-copy" className="gdx-own-title">
          {count === 1 ? "My Copy" : "My Copies"}
        </h2>
        <span className="gdx-own-count">{count === 1 ? "1 copy" : `${count.toLocaleString("en")} copies`}</span>
      </div>
      <div className="gdx-own-main" data-my-copy="">
        <div className="gdx-own-media" data-label={first.label ? "approved" : "blank"}>
          <GameMedia media={first.media} blank={first.privateGame} label={first.label} seed={first.labelSeed} title={first.title} systemLabel={short(first) ?? ""} sizes="(min-width: 768px) 180px, 96px" />
        </div>
        <div className="gdx-own-body">
          <dl className="gdx-own-rows">
            {rows.map((r) => (
              <div key={r.key} className="gdx-own-row" data-row={r.key}>
                <dt>{r.label}</dt>
                <dd>{r.value}</dd>
              </div>
            ))}
            {!first.condition && !first.completeness ? (
              <div className="gdx-own-row" data-row="condition">
                <dt>Condition</dt>
                <dd className="text-muted-foreground">Not recorded</dd>
              </div>
            ) : null}
          </dl>
          {first.note ? <p className="gdx-own-note">{first.note}</p> : null}
          <div className="gdx-own-actions">
            <Button asChild size="sm" className="h-9 gap-1.5">
              <Link href={`${first.href}?edit=1#edit`} aria-label={`Edit, ${name}`}>
                <Pencil aria-hidden="true" className="size-3.5" />
                Edit
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link href={first.href} aria-label={`View copy, ${name}`}>
                <Eye aria-hidden="true" className="size-3.5" />
                View
              </Link>
            </Button>
          </div>
        </div>
      </div>
      {rest.length ? (
        <div className="gdx-own-rest">
          {restShown ? (
            <ul aria-label="Your other copies" className="gdx-own-list">
              {rest.slice(0, restShown).map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className="gdx-own-other">
                    <span className="gdx-own-thumb">
                      <GameMedia media={item.media} blank={item.privateGame} label={item.label} seed={item.labelSeed} title={item.title} systemLabel="" sizes="36px" />
                    </span>
                    <span className="gdx-own-other-text">{[short(item), item.region, item.edition].filter(Boolean).join(" · ") || item.details || item.title}</span>
                    <span className="gdx-own-other-meta">{item.completeness?.short ?? ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="gdx-own-more" aria-hidden="true">
              {rest.slice(0, 4).map((item) => (
                <span key={item.key} className="gdx-own-thumb">
                  <GameMedia media={item.media} blank={item.privateGame} label={item.label} seed={item.labelSeed} title={item.title} systemLabel="" sizes="28px" />
                </span>
              ))}
            </p>
          )}
          {restShown ? (
            // V5.2b phones: the other copies as a row of small models (hidden elsewhere and in V5.2).
            <p className="gdx-own-more" data-phone-thumbs="" aria-hidden="true">
              {rest.slice(0, 5).map((item) => (
                <span key={item.key} className="gdx-own-thumb">
                  <GameMedia media={item.media} blank={item.privateGame} label={item.label} seed={item.labelSeed} title={item.title} systemLabel="" sizes="28px" />
                </span>
              ))}
            </p>
          ) : null}
          <a href="#my-copies" className="gdx-own-all">
            {restShown ? (
              <span className="gdx-own-phone-more" data-phone-more="">
                {rest.length} more ·{" "}
              </span>
            ) : null}
            {rest.length > restShown ? `${restShown ? `+${rest.length - restShown} more · ` : `${rest.length} more · `}` : ""}Manage all copies
          </a>
        </div>
      ) : null}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Overview (prototype)
// ---------------------------------------------------------------------------

export function OverviewPrototype({ game, hrefFor }: { game: PrototypeGame; hrefFor: HrefFor }) {
  const { picker, credits, overview, description, gallery, provider } = game;
  const g = picker.game;
  const shownDevelopers = credits.developers?.items.length ?? 0;
  const publisherList = game.publisher ? [game.publisher] : (credits.publishers?.items ?? []);
  const rows = [
    g.firstRelease && g.firstRelease.precision !== "year" ? { key: "first", label: "First release", value: formatCatalogDate(g.firstRelease) } : null,
    // Said in the hero (the first two developers, one publisher); here in full only when the hero shortened them, or on a phone, whose hero leaves them out.
    credits.developers?.items.length ? { key: "developers", label: shownDevelopers > 1 ? "Developers" : "Developer", value: credits.developers.items.join(", "), phoneOnly: shownDevelopers <= 2 } : null,
    publisherList.length ? { key: "publishers", label: publisherList.length > 1 ? "Publishers" : "Publisher", value: publisherList.join(", "), phoneOnly: publisherList.length <= 1 } : null,
    credits.genres?.items.length ? { key: "genres", label: credits.genres.items.length > 1 ? "Genres" : "Genre", value: credits.genres.items.join(", "), phoneOnly: credits.genres.items.length <= 3 } : null,
    provider?.themes.length ? { key: "themes", label: "Themes", value: provider.themes.join(", ") } : null,
    overview.regions.length ? { key: "regions", label: "Released in", value: overview.regions.map((r) => r.label).join(", ") } : null,
    g.aliases.length ? { key: "aliases", label: "Other titles", value: g.aliases.slice(0, 3).map((a) => `${a.title} (${aliasKindLabel(a.kind)}${a.languageCode ? `, ${languageName(a.languageCode)}` : ""})`).join("; ") } : null,
  ].filter((r) => r !== null);
  const preview = gallery.slice(0, 4);
  const sources = [credits.developers?.source, credits.genres?.source, credits.publishers?.source].filter(Boolean) as ("igdb" | "wikidata")[];
  const hasMain = Boolean(description || preview.length);
  return (
    <div className="gdx-overview" data-main={hasMain ? "" : undefined}>
      {hasMain ? (
      <div className="gdx-overview-main">
        {description ? (
          <section aria-labelledby="gdx-about" className="gdx-panel">
            <h2 id="gdx-about" className="gdx-panel-title">
              About the Game
            </h2>
            <p className="gdx-about-text">{description.text}</p>
            {description.source === "igdb" ? (
              <p className="gdx-source">
                Description from{" "}
                <a href={description.url ?? "https://www.igdb.com"} rel="noopener noreferrer" target="_blank" className="underline underline-offset-2">
                  IGDB.com{external}
                </a>
              </p>
            ) : null}
          </section>
        ) : null}
        {preview.length ? (
          <section aria-labelledby="gdx-shots" className="gdx-panel">
            <div className="gdx-panel-head">
              <h2 id="gdx-shots" className="gdx-panel-title">
                Screenshots
              </h2>
              <a href="#gallery" className="gdx-link">
                See all {gallery.length} in Gallery
              </a>
            </div>
            <ul className="gdx-shots">
              {preview.map((item) => (
                <li key={item.id}>
                  <a href="#gallery" className="gdx-shot" aria-label={`${item.label}: open the Gallery`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- the authorized IGDB route, as the Gallery's own thumbnails */}
                    <img src={item.src} alt="" loading="lazy" />
                  </a>
                </li>
              ))}
            </ul>
            <p className="gdx-source">Game-level screenshots · IGDB.com · not tied to a platform release or edition</p>
          </section>
        ) : null}
      </div>
      ) : null}
      <div className="gdx-overview-side">
        {rows.length ? (
          <section aria-labelledby="gdx-details" className="gdx-panel">
            <h2 id="gdx-details" className="gdx-panel-title">
              Game Details
            </h2>
            <dl className="gdx-details">
              {rows.map((r) => (
                <div key={r.key} className="gdx-detail" data-detail={r.key} data-phone-only={"phoneOnly" in r && r.phoneOnly ? "" : undefined}>
                  <dt>{r.label}</dt>
                  <dd>{r.value}</dd>
                </div>
              ))}
            </dl>
            {sources.length ? <p className="gdx-source">Credits and genres: {[...new Set(sources)].map((s) => CREDIT_SOURCE_NAME[s]).join(", ")}. Dates and regions: the catalog.</p> : null}
          </section>
        ) : null}
        <section aria-labelledby="gdx-available" className="gdx-panel">
          <h2 id="gdx-available" className="gdx-panel-title">
            Available platforms
          </h2>
          <ul className="gdx-available">
            {overview.platforms.map((p) => {
              const kind = consoleFor(p.slug);
              const n = overview.groups.find((gr) => gr.platform.slug === p.slug)?.releases.length ?? 0;
              const active = p.slug === game.platformSlug;
              return (
                <li key={p.slug}>
                  <Link href={hrefFor({ platform: p.slug, release: null })} scroll={false} aria-current={active ? "true" : undefined} className="gdx-available-item">
                    <span className="gdx-available-art">{kind ? <ConsoleArt kind={kind} sizes="56px" className="size-full" /> : null}</span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{n ? `${n} ${n === 1 ? "edition" : "editions"}` : "No editions yet"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editions (prototype): a compact physical display, grouped by region
// ---------------------------------------------------------------------------

const REGION_ORDER = ["ntsc-uc", "pal", "ntsc-j", "ntsc-k", "ntsc-c", "unknown"];

export function EditionsPrototype({
  game,
  renderOwned,
  renderAction,
}: {
  game: PrototypeGame;
  renderOwned: (release: PickerRelease) => ReactNode;
  renderAction: (release: PickerRelease) => ReactNode;
}) {
  const releases = game.all.releases;
  const order = game.overview.platforms.map((p) => p.slug);
  const regions = [...new Map(releases.map((r) => [r.region.code, r.region])).values()].sort((a, b) => {
    const ia = REGION_ORDER.indexOf(a.code);
    const ib = REGION_ORDER.indexOf(b.code);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  // The selected platform's editions first in each region, then the catalog's platform order.
  const rank = (slug: string) => (slug === game.platformSlug ? -1 : order.indexOf(slug));
  return (
    <div className="gdx-editions" data-editions={releases.length}>
      <div className="gdx-editions-head">
        <h2 className="gdx-panel-title">Editions</h2>
        <nav aria-label="Editions by region" className="gdx-region-nav">
          <ul>
            {regions.map((r) => (
              <li key={r.code}>
                <a href={`#gdx-region-${r.code}`}>
                  {regionLabel(r)} <span className="text-muted-foreground tabular-nums">{releases.filter((x) => x.region.code === r.code).length}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {regions.map((region) => {
        const list = releases.filter((r) => r.region.code === region.code).sort((a, b) => rank(a.platform.slug) - rank(b.platform.slug));
        return (
          <section key={region.code} aria-labelledby={`gdx-region-${region.code}`} className="gdx-region">
            <h3 id={`gdx-region-${region.code}`} className="gdx-region-title">
              {regionLabel(region)}
            </h3>
            <ul className="gdx-edition-grid">
              {list.map((release) => (
                <li key={release.id}>
                  <EditionCard game={game} release={release} renderOwned={renderOwned} renderAction={renderAction} heading="h4" />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="gdx-source">Every edition is drawn in its own shell. A label is shown only where this exact edition has approved artwork; game artwork is never used here.</p>
    </div>
  );
}

/**
 * One edition: its own shell with its approved label (else blank), its facts, ownership and
 * actions. `platform` prints the platform line (V5.2 always; V5.2b only where no group heading
 * names it), `region` a region chip (V5.2b, where no region row names it).
 */
export function EditionCard({
  game,
  release,
  renderOwned,
  renderAction,
  heading,
  platform = true,
  region = false,
}: {
  game: PrototypeGame;
  release: PickerRelease;
  renderOwned: (release: PickerRelease) => ReactNode;
  renderAction: (release: PickerRelease) => ReactNode;
  heading: "h4" | "h5";
  platform?: boolean;
  region?: boolean;
}) {
  const slug = game.picker.game.slug;
  const media = releaseMedia(release);
  const label = releaseLabel(slug, release, media);
  const edition = editionText(release.edition) ?? "Standard edition";
  const facts = [releaseFormatText(release), release.releaseDate ? formatCatalogDate(release.releaseDate) : null, release.publisherName].filter(Boolean);
  const name = [release.platform.shortName, regionLabel(release.region), edition, release.variantName].filter(Boolean).join(", ");
  const kind = consoleFor(release.platform.slug);
  const add = `${fastAddHref(slug, { platform: release.platform.slug, region: release.region.code, edition: editionKey(release.edition), release: release.id })}`;
  const Heading = heading;
  return (
    <article aria-labelledby={`gdx-ed-${release.id}`} className="gdx-edition" data-release-card={release.id} data-current-platform={release.platform.slug === game.platformSlug ? "" : undefined} data-label={label ? "approved" : "blank"}>
      <div className="gdx-edition-media">
        <GameMedia media={media} label={label} seed={release.id} title="" systemLabel="" sizes="96px" />
      </div>
      <div className="gdx-edition-body">
        {platform || region ? (
          <p className="gdx-edition-platform">
            {platform && kind ? <ConsoleArt kind={kind} sizes="24px" className="h-3.5 w-5 shrink-0" /> : null}
            {platform ? release.platform.shortName : null}
            {region ? <span className="gdx-edition-region">{regionLabel(release.region)}</span> : null}
          </p>
        ) : null}
        <Heading id={`gdx-ed-${release.id}`} className="gdx-edition-name">
          {edition}
          {release.variantName ? <span className="gdx-edition-variant"> · {release.variantName}</span> : null}
          <span className="sr-only">
            , {platform ? null : `${release.platform.shortName}, `}
            {regionLabel(release.region)}
          </span>
        </Heading>
        {release.identifiers.productCode ? <p className="gdx-edition-code">{release.identifiers.productCode}</p> : null}
        {facts.length ? <p className="gdx-edition-facts">{facts.join(" · ")}</p> : null}
        {label ? <p className="gdx-edition-art">Approved label of this edition</p> : null}
        <div className="gdx-edition-owned empty:hidden">{renderOwned(release)}</div>
      </div>
      <div className="gdx-edition-actions">
        <div className="gdx-edition-want empty:hidden">{renderAction(release)}</div>
        <Link href={add} className="gdx-edition-add" data-exact={release.exactCopy ? "" : undefined}>
          <Plus aria-hidden="true" className="size-4" />
          {release.exactCopy ? "Add" : "Add your copy"}
          <span className="sr-only">, {release.exactCopy ? "a copy of this release" : "without this release as its exact release"}: {name}</span>
        </Link>
      </div>
      {!release.exactCopy ? <p className="gdx-edition-unconfirmed">Not yet confirmed for exact-copy tracking</p> : null}
    </article>
  );
}

/** The wall and light every concept's hero stands in: the V2 wall texture under the V4 plaster. */
export function ShowcaseWall({ concept, children, owned }: { concept: Concept; children: ReactNode; owned?: boolean }) {
  return (
    <article aria-labelledby="game-title" className={cn("open-shelf-wall gdx-hero")} data-concept={concept} data-owned={owned ? "" : undefined} style={SHELF_TEXTURES} data-hero="">
      <div aria-hidden="true" className="decor-wall" />
      <div aria-hidden="true" className="gdx-hero-glow" />
      {children}
    </article>
  );
}

export function OwnedIcon() {
  return <Library aria-hidden="true" className="size-4" />;
}
