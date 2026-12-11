import { Building2, CalendarDays, Code2, type LucideIcon } from "lucide-react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { editionText } from "@/components/catalog/release-picker";
import { CREDIT_SOURCE_NAME } from "@/components/games/credit-source";
import { GameMedia } from "@/components/shelf/game-media";
import { frameAspect, mediaObject, PLACEHOLDER_ASPECT, recessAspect } from "@/components/shelf/media-shells";
import { SHELF_TEXTURES, WoodBoard } from "@/components/shelf/open-shelf";
import type { Credit, CreditSource } from "@/features/catalog/credits";
import { gameKindLabel, regionLabel } from "@/features/catalog/format";
import { coverSize, igdbImageUrl, type ProviderImage } from "@/features/catalog/provider-images";
import type { PickerRelease, ReleasePicker } from "@/features/catalog/types";
import { type GameImage, imageCaption, LICENSE_LABELS } from "@/features/media/game-images";
import { approvedLabelFor } from "@/features/media/registry";
import type { DrawnMedia, ShelfLabel } from "@/features/shelf/browse";
import { releaseMedia, shelfFrame } from "@/features/shelf/copies";

import "./game-showcase.css";

// V5.3: the Game Details hero, the approved V5.2b Collector Showcase (A2, the continuous shelf; M2 on
// a phone). The V2 wall and board, the V4 plaster and the V3 shells through their existing
// components; the styles in game-showcase.css (.gs-*), used by this page only.

type Platform = { slug: string; name: string; shortName: string };

const external = <span className="sr-only"> (opens in a new tab)</span>;

/**
 * What the showcase's model is, by the D15 rule:
 *   1. "edition": the selected edition in its own shell, with its approved label (the label pilot);
 *   2. "edition-blank": the selected edition in its own shell, the label left blank;
 *   3. "representative": no edition selected: the platform's representative shell, label blank;
 *   4. "placeholder": no shell for it: the neutral placeholder.
 * Game-level artwork (IGDB) is never part of the model: it stands apart, behind it, credited.
 * Nothing about the collector's copies: the showcase is the game's, not their collection's.
 */
export type ShowcaseModel = {
  basis: "edition" | "edition-blank" | "representative" | "placeholder";
  media: DrawnMedia | null;
  label: ShelfLabel | null;
  release: PickerRelease | null;
};

/**
 * D15: the approved label of exactly this release (its own platform and region, fitting the drawn
 * shell's recess), or null. Shared by the hero and the Editions cards; never another release's,
 * region's or platform's, and never game-level artwork.
 */
export function editionLabel(gameSlug: string, release: PickerRelease, media: DrawnMedia | null) {
  if (!media || release.region.code === "unknown") return null;
  return approvedLabelFor({ game: gameSlug, platform: release.platform.slug, region: release.region.code, release: release.id }, recessAspect(media.kind, media.region, media.variant));
}

export function showcaseModel(gameSlug: string, platform: string | null, release: PickerRelease | null): ShowcaseModel {
  if (release) {
    const media = releaseMedia(release);
    const label = editionLabel(gameSlug, release, media);
    return { basis: media ? (label ? "edition" : "edition-blank") : "placeholder", media, label, release };
  }
  const frame = platform ? shelfFrame(platform) : null;
  return { basis: frame ? "representative" : "placeholder", media: frame ? { kind: frame, region: "NTSC-U" } : null, label: null, release: null };
}

function nounFor(media: DrawnMedia | null) {
  if (!media) return "item";
  const object = mediaObject(media.kind);
  return object === "card" ? "card" : object.endsWith("case") ? "case" : "cartridge";
}

/** The model's line in the caption: what is drawn, and on what basis. */
function modelLine(model: ShowcaseModel, platform: Platform | null) {
  const release = model.release;
  const noun = nounFor(model.media);
  if (release) {
    const edition = editionText(release.edition);
    const name = [release.platform.shortName, regionLabel(release.region), edition && edition !== "Standard" ? edition : null].filter(Boolean).join(" · ");
    if (model.basis === "edition") return `${name} ${noun} · approved label of this edition`;
    if (model.basis === "edition-blank") return `${name} ${noun} · no approved label yet`;
    return `${name} edition · no shell drawn yet`;
  }
  if (model.basis === "representative" && platform) return `Representative ${platform.shortName} ${noun} · blank label`;
  return `No ${platform?.shortName ?? ""} shell drawn yet`.replace("  ", " ");
}

/** The wall the hero stands in: the V2 wall texture, the V4 plaster, a warm and a faint violet light. */
export function ShowcaseHero({ children }: { children: ReactNode }) {
  return (
    <article aria-labelledby="game-title" className="open-shelf-wall gs-hero" style={SHELF_TEXTURES} data-hero="">
      <div aria-hidden="true" className="decor-wall" />
      <div aria-hidden="true" className="gs-glow" data-hero-backdrop="wall" />
      {children}
    </article>
  );
}

/**
 * The physical display. The game-level artwork (IGDB, only where it fits the platform) leans at the
 * back of the board as a print of its own; the model stands in front of its lower corner. Without
 * artwork the display is only as tall as the model. An approved photo of the real item (the image
 * registry) stands in place of the drawn model, with its own source and terms.
 */
export function ShowcaseDisplay({
  title,
  seed,
  model,
  cover,
  photo,
  captionId,
}: {
  title: string;
  seed: string;
  model: ShowcaseModel;
  cover: ProviderImage | null;
  photo: GameImage | null;
  captionId: string;
}) {
  const aspect = photo ? photo.width / photo.height : model.media ? frameAspect(model.media.kind) : PLACEHOLDER_ASPECT;
  const shape = aspect < 0.9 ? "tall" : aspect > 1.15 ? "wide" : "square";
  const artAspect = cover ? (cover.width ?? 264) / (cover.height ?? 374) : 0.72;
  return (
    <figure
      className="gs-stage"
      aria-describedby={captionId}
      data-game-image={photo ? photo.id : cover ? "igdb-cover" : "none"}
      data-showcase-basis={photo ? "photo" : model.basis}
      data-art={cover ? "igdb" : "none"}
      data-model-shape={shape}
      style={{ "--aspect": aspect.toFixed(4), "--art-aspect": artAspect.toFixed(4) } as CSSProperties}
    >
      <div className="gs-display">
        <div aria-hidden="true" className="gs-light" />
        {cover ? (
          <div className="gs-art" data-game-artwork="igdb">
            <span aria-hidden="true" className="gs-art-contact" />
            <Image
              src={igdbImageUrl(cover, coverSize(cover))}
              unoptimized
              alt={`Game artwork for ${title} (general game artwork, not a specific edition)`}
              width={cover.width ?? 264}
              height={cover.height ?? 374}
              priority
              className="gs-art-image"
            />
          </div>
        ) : null}
        <div className="gs-model" data-model={photo ? "photo" : model.media ? `${model.media.kind}:${model.media.region}` : "placeholder"} data-label={model.label ? "approved" : "blank"}>
          <span aria-hidden="true" className="gs-contact" />
          {photo ? (
            <div className="gs-item">
              <Image src={`/${photo.file}`} alt={photo.alt} width={photo.width} height={photo.height} sizes="(min-width: 768px) 260px, 140px" priority className="block h-auto w-full" />
            </div>
          ) : (
            // The model as drawn: its shell, the recess blank (data-neutral-shell) unless the
            // edition's approved label is printed in it.
            <div className="gs-item" data-neutral-shell={model.label ? undefined : ""}>
              <GameMedia media={model.media} label={model.label} seed={seed} title="" systemLabel="" sizes="(min-width: 768px) 260px, 140px" priority />
            </div>
          )}
        </div>
      </div>
    </figure>
  );
}

/** The board across the hero, with the warm light pooled where the display and the copy stand. */
export function ShowcaseShelf() {
  return (
    <div aria-hidden="true" className="gs-shelf">
      <div className="gs-pool" data-pool="stage" />
      <div className="gs-pool" data-pool="copy" />
      <WoodBoard />
    </div>
  );
}

/** The display's caption, under the board: what the model is, and the artwork's source. */
export function ShowcaseCaption({
  id,
  title,
  model,
  platform,
  cover,
  coverUrl,
  providerKnown,
  photo,
  regionName,
}: {
  id: string;
  title: string;
  model: ShowcaseModel;
  platform: Platform | null;
  cover: ProviderImage | null;
  coverUrl: string | null;
  /** The game has IGDB artwork, but not for this platform. */
  providerKnown: boolean;
  photo: GameImage | null;
  regionName: string | null;
}) {
  const separator = (
    <span aria-hidden="true" className="gs-caption-sep">
      {" "}
      ·{" "}
    </span>
  );
  return (
    <p id={id} className="gs-caption" data-artwork-caption="">
      <span className="sr-only">{title}: </span>
      <span className="gs-caption-line" data-caption="model">
        {photo ? (
          <>
            {imageCaption(photo, regionName)} {photo.attribution ? `${photo.attribution}. ` : ""}
            {photo.source.url ? (
              <a href={photo.source.url} rel="noopener noreferrer" target="_blank">
                {photo.source.name}
                {external}
              </a>
            ) : (
              photo.source.name
            )}
            {" · "}
            {LICENSE_LABELS[photo.license]}: {photo.licenseDetail}
          </>
        ) : (
          modelLine(model, platform)
        )}
      </span>
      {cover ? (
        <span className="gs-caption-line" data-caption="artwork">
          {separator}
          Artwork:{" "}
          <a href={coverUrl ?? "https://www.igdb.com"} rel="noopener noreferrer" target="_blank">
            IGDB.com
            {external}
          </a>
          , not this edition
        </span>
      ) : providerKnown && platform ? (
        <span className="gs-caption-line" data-caption="artwork">
          {separator}
          No authorized artwork for {platform.shortName}
        </span>
      ) : photo ? null : (
        // M17b: a game with no approved photo and no provider artwork says so, rather than implying one.
        <span className="gs-caption-line" data-caption="artwork">
          {separator}
          No artwork for this game yet.
        </span>
      )}
    </p>
  );
}

/** The title, under the platform selector; a game that isn't a plain game says what it is. */
export function ShowcaseHeading({ game, selector }: { game: ReleasePicker["game"]; selector: ReactNode }) {
  const kind = game.kind !== "game" ? (gameKindLabel(game.kind) ?? game.kind) : null;
  return (
    <div className="gs-heading">
      {selector}
      <h1 id="game-title" className="gs-title">
        {game.title}
      </h1>
      {kind ? <p className="gs-kind">{kind}</p> : null}
    </div>
  );
}

/**
 * The game's facts, each said once on the page: the game's first release (the year, any platform:
 * the full date and the editions' own dates are in Overview and Editions), the developers and the
 * publisher, then up to three genres. Each credit marked with its source for a screen reader; the
 * sources named once, under them. Only what the catalog, IGDB or Wikidata record; on a phone they
 * are left to Overview.
 */
export function ShowcaseFacts({
  firstRelease,
  developers,
  publisher,
  genres,
}: {
  firstRelease: string | null;
  developers: Credit | null;
  /** The catalog's publisher where every release agrees, else IGDB's or Wikidata's first. */
  publisher: { name: string; source: CreditSource | null } | null;
  genres: Credit | null;
}) {
  const developerNames = developers?.items.slice(0, 2).join(", ") || null;
  const facts: { key: string; icon: LucideIcon; label: string; value: string; source: CreditSource | null }[] = [
    firstRelease ? { key: "first-release", icon: CalendarDays, label: "First release", value: firstRelease, source: null } : null,
    developerNames && developers ? { key: "developer", icon: Code2, label: developers.items.length > 1 ? "Developers" : "Developer", value: developerNames, source: developers.source } : null,
    publisher ? { key: "publisher", icon: Building2, label: "Publisher", value: publisher.name, source: publisher.source } : null,
  ].filter((f) => f !== null);
  const genreList = genres?.items.slice(0, 3) ?? [];
  const sources = [...new Set([developers && developerNames ? developers.source : null, publisher?.source ?? null, genreList.length && genres ? genres.source : null].filter((s) => s !== null))];
  if (!facts.length && !genreList.length) return null;
  return (
    <div className="gs-facts-wrap" data-hero-meta="">
      {facts.length ? (
        <dl className="gs-facts" data-hero-facts="">
          {facts.map((f) => (
            <div key={f.key} className="gs-fact" data-fact={f.key}>
              <dt className="gs-fact-label">
                {f.label}
                {f.key === "first-release" ? <span className="gs-fact-scope">, any platform</span> : null}
              </dt>
              <dd className="gs-fact-value">
                <f.icon aria-hidden="true" className="gs-fact-icon" />
                {f.value}
                {f.source ? <span className="sr-only"> (from {CREDIT_SOURCE_NAME[f.source]})</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {genreList.length && genres ? (
        <ul aria-label="Genres" className="gs-genres">
          {genreList.map((g) => (
            <li key={g}>
              {g}
              <span className="sr-only"> (from {CREDIT_SOURCE_NAME[genres.source]})</span>
            </li>
          ))}
        </ul>
      ) : null}
      {sources.length ? (
        <p aria-hidden="true" className="gs-source">
          Credits from {sources.map((s) => CREDIT_SOURCE_NAME[s]).join(", ")}
          {publisher && publisher.source === null ? " · publisher from the catalog" : ""}
        </p>
      ) : null}
    </div>
  );
}
