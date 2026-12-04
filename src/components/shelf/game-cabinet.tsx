"use client";

import { Lock, Star } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

import type { MediaKind, ShelfItem } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

import { GameMedia } from "./game-media";
import { shelfShape } from "./media-shells";
import { SHELF_TEXTURES, ShelfFixture, ShelfFooting, WoodBoard } from "./open-shelf";

/**
 * V2.3 (prototype): the physical game cabinet. The V2 open shelf's materials and lights
 * (open-shelf.tsx, globals.css "V2 open shelves"), built into one piece of furniture: a top beam,
 * two posts, a dark recessed interior, a board under each row and a plinth. Each game stands
 * on a compact graphite display stand on its board, in its own shell (GameMedia, unchanged:
 * approved labels only, else blank), with a light over it and its contact shadow on the wood.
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

/**
 * The transparent margin under each shell's object in its image, as a percentage of the image's
 * width (measured on src/assets/collection/media: 17px under a 600px-wide SNES cartridge, 18 under
 * the 519px Game Boy cartridge, 17 under the 394px HuCard, ...).
 */
const SHELL_BOTTOM_PAD: Partial<Record<string, number>> = {
  "gb-cart": 3.47,
  hucard: 4.31,
  "n64-cart": 3.0,
  "nes-cart": 3.01,
};
const DEFAULT_SHELL_PAD = 2.83;

/** What tells a copy apart from other copies of the same game: its region and completeness (as ShelfView). */
function copyDetail(item: ShelfItem) {
  return [item.region, item.completeness?.short].filter(Boolean).join(" · ") || NOT_RECORDED;
}

/**
 * V2.3b: the display stand under a game: a compact graphite block the shell rests on, with the
 * title centred on its front. One line tall, two for a title that needs them; every stand in a
 * row takes the row's height (the cabinet grid's subgrid), so a row of short titles stays one
 * line. A copy that needs telling apart from others of the same game (`detail`) shows its title
 * on one line and its region and completeness under it, so a stand is never more than two lines.
 * A title cut short shows in full on hover and keyboard focus of its link; the link's text, read
 * by screen readers, always has the full title and detail.
 */
function CabinetStand({
  title,
  privateGame,
  owned,
  detail,
  detailLabel,
}: {
  title: string;
  privateGame: boolean;
  owned: boolean;
  detail?: string;
  detailLabel?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setCut(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [title, detail]);

  const lock = privateGame ? <Lock aria-hidden="true" data-private-marker="" className="mr-1 inline size-3 shrink-0 -translate-y-px text-stone-400" /> : null;

  return (
    <span className="cabinet-stand">
      <span ref={ref} data-shelf-caption="" className={cn("cabinet-stand-title", detail ? "line-clamp-1" : "line-clamp-2")}>
        {lock}
        {title}
        {owned ? <span className="sr-only"> (in your collection)</span> : null}
        {privateGame ? <span className="sr-only"> (private game, only you can see it)</span> : null}
        {detail ? <span className="sr-only">, {detailLabel ?? detail}</span> : null}
      </span>
      {detail ? (
        <span aria-hidden="true" className="cabinet-stand-detail" data-shelf-detail="">
          {detail}
        </span>
      ) : null}
      {cut ? (
        // The full title, over the stand's; decorative, as the text above is complete.
        <span aria-hidden="true" className="cabinet-stand-full">
          {lock}
          {title}
          {detail ? <span className="block text-[0.68rem] font-normal text-stone-400 sm:text-[0.7rem]">{detail}</span> : null}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The items in the cabinet. `frame` is the shell the shelf is framed for (mixed regional shells
 * share one box and baseline); null for a shelf of mixed systems, where each item stands at its
 * real size relative to the others. Each item is one link: its shell and its stand.
 *
 * `owned` (V2.3b): keys of the items the signed-in collector is confirmed to own, marked with the
 * ownership indicator (a small amber star on the shell's corner, never in the title). For a shelf
 * of other games (a future Explore or Wishlist shelf); undefined on the collector's own collection,
 * where every item is theirs and the indicator would say nothing. Favourites are not drawn: the
 * star means ownership only.
 */
export function CabinetView({
  items,
  frame,
  systemLabel,
  owned,
}: {
  items: readonly ShelfItem[];
  frame: MediaKind | null;
  systemLabel: string;
  owned?: ReadonlySet<string>;
}) {
  const repeated = useMemo(() => {
    const seen = new Map<string, number>();
    for (const item of items) seen.set(item.title, (seen.get(item.title) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([title]) => title));
  }, [items]);
  const widest = frame ? 1 : Math.max(...items.map((item) => shelfShape(item.media?.kind ?? null)).map((s) => s.height * s.aspect));
  const share = (item: ShelfItem) => {
    const s = shelfShape(item.media?.kind ?? null);
    return (s.height * s.aspect) / widest;
  };
  const widthOf = (item: ShelfItem) => (frame ? undefined : `${share(item) * 100}%`);
  /** The shell's transparent bottom margin as a percentage of its bay's width (it is narrower on a mixed shelf). */
  const shellPad = (item: ShelfItem, framed: MediaKind | null) => {
    const own = SHELL_BOTTOM_PAD[item.media?.kind ?? ""] ?? DEFAULT_SHELL_PAD;
    return (framed ? own : own * share(item)).toFixed(3);
  };
  return (
    <GameCabinet>
      <ul className="cabinet-grid">
        {items.map((item) => {
          const detail = item.detail || (repeated.has(item.title) ? copyDetail(item) : undefined);
          const isOwned = owned?.has(item.key) ?? false;
          return (
            <li key={item.key} className="cabinet-bay">
              <ShelfFixture />
              <WoodBoard className="cabinet-board" />
              <ShelfFooting />
              <Link href={item.href} data-shelf-item="" className="cabinet-item group">
                <span
                  className={cn("cabinet-media", item.media && "cabinet-media-shell")}
                  style={item.media ? ({ "--shell-pad": shellPad(item, frame) } as React.CSSProperties) : undefined}
                >
                  <span className="relative mx-auto block w-full" style={widthOf(item) ? { width: widthOf(item) } : undefined}>
                    <GameMedia
                      media={item.media}
                      frame={frame}
                      seed={item.labelSeed}
                      title={item.title}
                      systemLabel={item.systemLabel ?? systemLabel}
                      sizes="(min-width: 1280px) 150px, (min-width: 768px) 17vw, 32vw"
                      interactive
                      blank={item.privateGame || item.blank}
                      label={item.label}
                    />
                    <span aria-hidden="true" className="cabinet-media-light" />
                    {isOwned ? (
                      <span aria-hidden="true" data-owned-marker="" className="cabinet-owned">
                        <Star className="size-2.5 fill-amber-300 text-amber-300" strokeWidth={2.5} />
                      </span>
                    ) : null}
                  </span>
                </span>
                <CabinetStand
                  title={item.title}
                  privateGame={item.privateGame ?? false}
                  owned={isOwned}
                  detail={detail}
                  detailLabel={item.detailLabel}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </GameCabinet>
  );
}
