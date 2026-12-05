import type { ComponentProps, CSSProperties, ReactNode } from "react";

import wall from "@/assets/shelf/wall.webp";
import woodFront from "@/assets/shelf/wood-front.webp";
import woodPost from "@/assets/shelf/wood-post.webp";
import woodTop from "@/assets/shelf/wood-top.webp";
import { cn } from "@/lib/utils";

/**
 * V2.1: the open shelf environment (prototype). Materials and lighting are separate layers,
 * each its own element and CSS rule (globals.css, "V2 open shelves"), so that the Systems
 * shelves, cartridge and box shelves, the wishlist and the hero can share them:
 *
 *   material  WoodBoard     a floating board: top surface, bevel, front edge, its cast shadow
 *                           and the light it bounces onto the wall
 *             OpenShelfWall the dark wall behind, with its texture
 *   lighting  ShelfFixture  the warm light under the board above a bay, its downlight on the
 *                           wall and the bay's ambient wash; .shelf-spill, the downlight on the
 *                           card's top; ShelfFooting: the light pooled on the board in front
 *                           of the item, its reflection on the edge, the item's contact shadow
 *
 * Layout (how many items a bay holds, columns per width) belongs to each shelf, not here.
 * The textures (the product owner's, prepared by scripts/prepare-shelf-textures.mjs) are custom
 * properties, set in one place.
 */
/** The shared textures, as the custom properties every V2 shelf reads (the cabinet too). */
export const SHELF_TEXTURES = {
  "--wood-top": `url(${woodTop.src})`,
  "--wood-front": `url(${woodFront.src})`,
  "--shelf-wall": `url(${wall.src})`,
  "--wood-post": `url(${woodPost.src})`,
} as CSSProperties;

/** The wall: dark textured plaster, lit only by the shelves' own lights. */
export function OpenShelfWall({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("open-shelf-wall", className)} style={SHELF_TEXTURES}>
      {children}
    </div>
  );
}

/** A floating wooden board seen from just above: its top, the lit arris, the front edge and its ends. */
export function WoodBoard({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <div aria-hidden="true" className={cn("wood-board", className)} style={style}>
      <div className="wood-board-bounce" />
      <div className="wood-board-shadow" />
      <div className="wood-board-top" />
      <div className="wood-board-front" />
    </div>
  );
}

/** The light fixture under the board above a bay, its downlight, and the warm wash it puts on the wall. */
export function ShelfFixture() {
  return (
    <div aria-hidden="true" className="shelf-fixture">
      <div className="shelf-fixture-wash" />
      <div className="shelf-fixture-cone" />
      <div className="shelf-fixture-bar" />
    </div>
  );
}

/**
 * Where an item meets the board: the pool of light in front of it (-pool brings the grain up in
 * golden orange, -sheen is the soft light over it), its reflection on the edge,
 * its contact shadow, and the hovered item's own glow reflected on the wood (in its bay's
 * `--bay-glow`).
 */
export function ShelfFooting() {
  return (
    <div aria-hidden="true" className="shelf-footing">
      <div className="shelf-footing-pool" />
      <div className="shelf-footing-sheen" />
      <div className="shelf-footing-edge" />
      <div className="shelf-footing-glow" />
      <div className="shelf-footing-contact" />
    </div>
  );
}

/**
 * The open Systems shelf: system cards in bays, one, two or three to a board (the grid's
 * columns, as on the current shelf). Each row's first bay draws the row's board, so a board
 * always spans its whole row, with no seam, whatever the width.
 *
 * The top board, under which the first row's lights hang, is also where the future decorative
 * heading stands (`heading`: objects resting on its top surface, as cards rest on theirs). It
 * is empty until that milestone.
 */
export function OpenSystemsShelf({
  children,
  className,
  heading,
  list,
}: {
  children: ReactNode;
  className?: string;
  heading?: ReactNode;
  /** Props for the list itself (data attributes, labels). */
  list?: ComponentProps<"ul">;
}) {
  return (
    <OpenShelfWall className={className}>
      {heading ? <div className="open-shelf-heading">{heading}</div> : null}
      <WoodBoard className="open-shelf-ceiling" />
      <ul {...list} className={cn("open-shelf-grid", list?.className)}>
        {children}
      </ul>
    </OpenShelfWall>
  );
}

/**
 * One bay of the open Systems shelf: its light, the card standing on the board, and the board.
 * `glow` is the card's hover glow as an "r g b" triplet (its theme's `glow`), reflected on the
 * wood under the card while it is hovered or focused.
 */
export function OpenShelfBay({ children, glow, className }: { children: ReactNode; glow?: string; className?: string }) {
  return (
    <li className={cn("open-shelf-bay", className)} style={glow ? ({ "--bay-glow": glow } as CSSProperties) : undefined}>
      <ShelfFixture />
      <WoodBoard className="open-shelf-board" />
      <ShelfFooting />
      <div className="open-shelf-item">{children}</div>
      <div aria-hidden="true" className="shelf-spill" />
    </li>
  );
}
