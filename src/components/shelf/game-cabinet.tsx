"use client";

import Link from "next/link";
import { useMemo } from "react";

import type { MediaKind, ShelfItem } from "@/features/shelf/browse";

import { GameMedia } from "./game-media";
import { shelfShape } from "./media-shells";
import { SHELF_TEXTURES, ShelfFixture, ShelfFooting, WoodBoard } from "./open-shelf";
import { ShelfCaption } from "./shelf-caption";

/**
 * V2.3 (prototype): the physical game cabinet. The V2 open shelf's materials and lights
 * (open-shelf.tsx, globals.css "V2 open shelves"), built into one piece of furniture: a top beam,
 * two posts, a dark recessed interior, a board under each row and a plinth. Each game stands
 * on its board in its own shell (GameMedia, unchanged: approved labels only, else blank), with
 * its title on a dark plate beneath it, a light over it, and its contact shadow on the wood.
 *
 * It takes the same items as ShelfView and lays them out in the same columns (3, 4, 5, 6 and 8),
 * so it can replace the collection's shelf view once approved. The wishlist keeps ShelfView.
 */
export function GameCabinet({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={["game-cabinet", className].filter(Boolean).join(" ")} style={SHELF_TEXTURES}>
      <div aria-hidden="true" className="cabinet-beam" />
      <div aria-hidden="true" className="cabinet-post" />
      <div className="cabinet-interior">{children}</div>
      <div aria-hidden="true" className="cabinet-post cabinet-post-right" />
      <div aria-hidden="true" className="cabinet-plinth" />
    </div>
  );
}

const NOT_RECORDED = "Not recorded";

/** What tells a copy apart from other copies of the same game: its region and completeness (as ShelfView). */
function copyDetail(item: ShelfItem) {
  return [item.region, item.completeness?.short].filter(Boolean).join(" · ") || NOT_RECORDED;
}

/**
 * The items in the cabinet. `frame` is the shell the shelf is framed for (mixed regional shells
 * share one box and baseline); null for a shelf of mixed systems, where each item stands at its
 * real size relative to the others. Each item is one link (its shell and its title plate), as in
 * ShelfView, with the same caption, favourite, private and detail markers.
 */
export function CabinetView({
  items,
  frame,
  systemLabel,
  favorites,
}: {
  items: readonly ShelfItem[];
  frame: MediaKind | null;
  systemLabel: string;
  favorites: boolean;
}) {
  const repeated = useMemo(() => {
    const seen = new Map<string, number>();
    for (const item of items) seen.set(item.title, (seen.get(item.title) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([title]) => title));
  }, [items]);
  const withDetail = items.some((item) => item.detail !== undefined) || repeated.size > 0;
  const widest = frame ? 1 : Math.max(...items.map((item) => shelfShape(item.media?.kind ?? null)).map((s) => s.height * s.aspect));
  const widthOf = (item: ShelfItem) => {
    if (frame) return undefined;
    const s = shelfShape(item.media?.kind ?? null);
    return `${((s.height * s.aspect) / widest) * 100}%`;
  };
  return (
    <GameCabinet>
      <ul className="cabinet-grid">
        {items.map((item) => (
          <li key={item.key} className="cabinet-bay">
            <ShelfFixture />
            <WoodBoard className="cabinet-board" />
            <ShelfFooting />
            <Link href={item.href} data-shelf-item="" className="cabinet-item group">
              <span className="relative mx-auto block w-full" style={widthOf(item) ? { width: widthOf(item) } : undefined}>
                <GameMedia
                  media={item.media}
                  frame={frame}
                  seed={item.labelSeed}
                  title={item.title}
                  systemLabel={item.systemLabel ?? systemLabel}
                  sizes="(min-width: 1280px) 130px, (min-width: 768px) 16vw, 31vw"
                  interactive
                  blank={item.privateGame || item.blank}
                  label={item.label}
                />
                <span aria-hidden="true" className="cabinet-media-light" />
              </span>
              <span className="cabinet-plaque">
                <ShelfCaption
                  title={item.title}
                  favorite={favorites && item.favorite}
                  privateGame={item.privateGame}
                  wanted={item.wanted}
                  detail={withDetail ? (item.detail ?? (repeated.has(item.title) ? copyDetail(item) : "")) : undefined}
                  detailLabel={item.detailLabel}
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </GameCabinet>
  );
}
