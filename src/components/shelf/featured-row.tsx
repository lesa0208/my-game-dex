"use client";

import Image from "next/image";
import type { CSSProperties } from "react";

import type { GameImage } from "@/features/media/game-images";
import type { FeaturedLineup } from "@/features/shelf/featured";

import { GameMedia } from "./game-media";
import { frameAspect, PLACEHOLDER_ASPECT } from "./media-shells";

// V4.4c: the featured shelf's row of items (featured-hero.tsx). A client component only so that it
// reaches the page in one piece: rendered on the server as part of the page's RSC payload, the
// seven items' markup outgrew React's row size, so most of them were streamed after the whole
// cabinet below. As a client component its payload is just these props, and the server renders all
// seven items in place. GameMedia is already in the client bundle (the cabinet draws it).

/** Shells wider than this (the SNES and Mega Drive cartridges, for example) need more room per item. */
const WIDE_ASPECT = 1.25;

/**
 * The image sizes the display asks for: the same as before V4.4c (a little above the items' new
 * size). The cabinet below draws the same plain shells, and the browser reuses an image it already
 * holds, so asking for the same sizes keeps the cabinet exactly as it was.
 */
const SIZES = "(min-width: 1024px) 290px, (min-width: 640px) 28vw, 40vw";

/** The seven items around the larger centre item, each its approved photo or its blank shell. */
export function FeaturedRow({ lineup, images }: { lineup: FeaturedLineup; images: readonly (GameImage | null)[] }) {
  const middle = Math.floor(lineup.slots.length / 2);
  const frame = lineup.media?.kind ?? null;
  const aspect = frame ? frameAspect(frame) : PLACEHOLDER_ASPECT;

  return (
    <ul className="featured-row" data-wide={aspect > WIDE_ASPECT ? "" : undefined} style={{ "--aspect": aspect } as CSSProperties}>
      {lineup.slots.map((slot, i) => {
        const depth = Math.min(Math.abs(i - middle), 3);
        const side = i < middle ? "left" : i > middle ? "right" : "middle";
        const image = images[i] ?? null;
        return (
          <li key={i} data-featured-slot={i} data-featured-game={slot.game ?? undefined} data-featured-depth={depth} data-side={side} className="featured-slot">
            <span className="featured-contact" />
            <div className="featured-item">
              {image ? (
                <Image src={`/${image.file}`} width={image.width} height={image.height} alt="" sizes={SIZES} data-featured-photo={image.id} className="block h-auto w-full" />
              ) : (
                <GameMedia media={lineup.media} frame={frame} seed={`${lineup.platform}:${i}`} title="" systemLabel="" blank sizes={SIZES} priority={side === "middle"} />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
