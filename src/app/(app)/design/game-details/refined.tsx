import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { GameMedia } from "@/components/shelf/game-media";
import { SHELF_TEXTURES, WoodBoard } from "@/components/shelf/open-shelf";
import { coverSize, igdbImageUrl } from "@/features/catalog/provider-images";

import type { PrototypeGame, ShowcaseModel } from "./data";
import { modelAspect, modelLineFor } from "./parts";

// V5.2b (prototype only, sample-data-gated design route): the Collector Showcase refinements of
// concept A. A1 keeps the board under the physical display; A2 runs one board across the whole
// hero, the My Copy panel standing on it. M1 and M2 are the two phone layouts. The V2 board, the
// V2/V4 wall and the V3 shells through their existing components; nothing here is used by the
// production page, and the V5.2 concepts are left as they were, for comparison.

export type Shelf = "a1" | "a2";
export type Mobile = "m1" | "m2";

const external = <span className="sr-only"> (opens in a new tab)</span>;

/** The wall the refined hero stands in: the V2 wall texture, the V4 plaster, a warm and a faint violet light. */
export function RefinedHero({ shelf, mobile, children }: { shelf: Shelf; mobile: Mobile; children: ReactNode }) {
  return (
    <article aria-labelledby="game-title" className="open-shelf-wall gdx-hero gdr-hero" data-concept={shelf} data-shelf={shelf} data-mobile={mobile} style={SHELF_TEXTURES} data-hero="">
      <div aria-hidden="true" className="decor-wall" />
      <div aria-hidden="true" className="gdx-hero-glow gdr-glow" />
      {children}
    </article>
  );
}

/**
 * The physical display. The game-level artwork (IGDB, where it fits the platform) leans at the back
 * of the board as a print of its own; the model stands in front of it and to its right, covering
 * only the print's lower corner, so the artwork's subject stays visible. The model is the selected
 * edition in its own shell with its approved label, else that shell blank, else the platform's
 * representative shell blank, else the neutral placeholder (showcaseModel): the IGDB artwork is
 * never inside it. The display's height follows what stands on it: without artwork it is the
 * model's own height, not the height of a vertical cover.
 */
export function RefinedShowcase({ game, model, captionId }: { game: PrototypeGame; model: ShowcaseModel; captionId: string }) {
  const aspect = modelAspect(model);
  const shape = aspect < 0.9 ? "tall" : aspect > 1.15 ? "wide" : "square";
  const cover = game.cover;
  const title = game.picker.game.title;
  const artAspect = cover ? (cover.width ?? 264) / (cover.height ?? 374) : 0.72;
  return (
    <figure
      className="gdr-stage"
      aria-describedby={captionId}
      data-showcase-basis={model.basis}
      data-art={cover ? "igdb" : "none"}
      data-model-shape={shape}
      style={{ "--aspect": aspect, "--art-aspect": artAspect.toFixed(4) } as CSSProperties}
    >
      <div className="gdr-display">
        <div aria-hidden="true" className="gdr-light" />
        {cover ? (
          <div className="gdr-art" data-game-artwork="igdb">
            <span aria-hidden="true" className="gdr-art-contact" />
            <Image
              src={igdbImageUrl(cover, coverSize(cover))}
              unoptimized
              alt={`Game artwork for ${title} (general game artwork, not a specific edition)`}
              width={cover.width ?? 264}
              height={cover.height ?? 374}
              priority
              className="gdr-art-image"
            />
          </div>
        ) : null}
        <div className="gdr-model" data-model={model.media ? `${model.media.kind}:${model.media.region}` : "placeholder"} data-label={model.label ? "approved" : "blank"}>
          <span aria-hidden="true" className="gdr-contact" />
          <div className="gdr-item">
            <GameMedia media={model.media} label={model.label} seed={game.picker.game.id} title="" systemLabel="" sizes="(min-width: 768px) 260px, 140px" priority />
          </div>
        </div>
      </div>
    </figure>
  );
}

/** The board the display stands on: under the display (A1) or across the hero (A2), with the warm light pooled where the items stand. */
export function RefinedShelf() {
  return (
    <div aria-hidden="true" className="gdr-shelf">
      <div className="gdr-pool" data-pool="stage" />
      <div className="gdr-pool" data-pool="copy" />
      <WoodBoard />
    </div>
  );
}

/** The display's caption, under the board: what the model is, and the artwork's source, small and quiet. */
export function RefinedCaption({ game, model, id }: { game: PrototypeGame; model: ShowcaseModel; id: string }) {
  const platform = game.platform;
  return (
    <p id={id} className="gdr-caption" data-artwork-caption="">
      <span className="sr-only">{game.picker.game.title}: </span>
      <span className="gdr-caption-line" data-caption="model">
        {modelLineFor(game, model)}
      </span>
      {game.cover ? (
        <span className="gdr-caption-line" data-caption="artwork">
          <span aria-hidden="true" className="gdr-caption-sep">
            {" "}
            ·{" "}
          </span>
          Artwork:{" "}
          <a href={game.provider?.url ?? "https://www.igdb.com"} rel="noopener noreferrer" target="_blank">
            IGDB.com
            {external}
          </a>
          , not this edition
        </span>
      ) : game.providerKnown && platform ? (
        <span className="gdr-caption-line" data-caption="artwork">
          <span aria-hidden="true" className="gdr-caption-sep">
            {" "}
            ·{" "}
          </span>
          No authorized artwork for {platform.shortName}
        </span>
      ) : null}
    </p>
  );
}
