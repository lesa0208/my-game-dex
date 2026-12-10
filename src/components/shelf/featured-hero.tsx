import type { LucideIcon } from "lucide-react";

import type { GameImage } from "@/features/media/game-images";
import type { FeaturedLineup } from "@/features/shelf/featured";

import { FeaturedRow } from "./featured-row";
import { SHELF_TEXTURES, WoodBoard } from "./open-shelf";

// V4.4c: the featured shelf at the top of a system's page (V4.4b concept A, Classic Showcase). A
// compact title row with the collector's numbers, then the platform's items standing on the V2
// board in front of the V4 wall. The CSS is in globals.css under "V4.4c featured shelf" (.featured-*).

/**
 * The top of a system's shelf: the platform's name, maker and year, the collector's own numbers,
 * then seven of the platform's physical items overlapping on the V2 board around a larger centre
 * item. The stage is sized by height, so every platform's block is about as tall: the middle item
 * is at most --hmax tall, and less where the row would not fit the stage's width; the row shows 7,
 * 5 or 3 items as the stage allows, the outermost leaving first. Each item keeps its V3 shell's
 * proportions, with a warm rim light and a contact shadow so dark cartridges and cases stay legible,
 * and a faint violet light behind the centre item.
 *
 * The display is decorative and hidden from assistive technology: it names no games and is not the
 * collector's collection. Only `stats`, and the regional form of the items (`lineup.shell`), come
 * from it. Each item is its slot's approved photo (`images`: licensed, of exactly that game, region
 * and kind) or else the platform's plain shell with its label blank (the neutral placeholder where
 * there is no accurate shell), in the same place and size, so approved artwork drops in without
 * changing the layout. Never a generated label or someone else's artwork.
 */
export function FeaturedShelfHero({
  name,
  maker,
  released,
  lineup,
  images,
  stats,
}: {
  name: string;
  maker: string | null;
  released: number | null;
  lineup: FeaturedLineup;
  /** Each slot's approved photo, or null. */
  images: readonly (GameImage | null)[];
  stats: { icon: LucideIcon; value: string; label: string }[];
}) {
  const eyebrow = [maker, released].filter(Boolean).join(" · ");
  const credits = [...new Set(images.map((image) => image?.attribution).filter((credit): credit is string => Boolean(credit)))];

  return (
    <header
      data-featured-hero
      data-featured-shell={lineup.shell}
      data-featured-platform={lineup.platform}
      className="open-shelf-wall featured-shelf"
      style={SHELF_TEXTURES}
    >
      <div className="decor-wall" />
      <div className="featured-layout">
        <div className="featured-title">
          {eyebrow ? <p className="featured-eyebrow">{eyebrow}</p> : null}
          <h1 className="featured-name">{name}</h1>
        </div>

        <dl className="featured-stats">
          {stats.map((stat) => (
            <div key={stat.label} className="featured-stat">
              <dt className="sr-only">{stat.label}</dt>
              <dd>
                <stat.icon aria-hidden="true" className="featured-stat-icon" />
                <span className="featured-stat-value">{stat.value}</span>
                <span className="featured-stat-label">{stat.label}</span>
              </dd>
            </div>
          ))}
        </dl>

        {/* The display: decorative, so hidden from assistive technology. */}
        <div aria-hidden="true" data-featured-display className="featured-stage">
          <div className="featured-light" />
          <FeaturedRow lineup={lineup} images={images} />
          <div className="featured-board">
            <div className="featured-pool" />
            <WoodBoard />
          </div>
        </div>
      </div>
      {credits.length ? <p className="featured-credits">Photos: {credits.join(" · ")}</p> : null}
    </header>
  );
}
