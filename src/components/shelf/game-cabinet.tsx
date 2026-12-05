"use client";

import { Lock, Star } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { MediaKind, ShelfItem } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

import { GameMedia } from "./game-media";
import { shelfShape } from "./media-shells";
import { SHELF_TEXTURES, ShelfFixture, ShelfFooting, WoodBoard } from "./open-shelf";

/**
 * V2.3: the physical game cabinet. The V2 open shelf's materials and lights
 * (open-shelf.tsx, globals.css "V2 open shelves"), built into one piece of furniture: a top beam,
 * two posts, a dark recessed interior, a board under each row and a plinth. Each game stands
 * on a compact graphite display stand on its board, in its own shell (GameMedia, unchanged:
 * approved labels only, else blank), with a light over it and its contact shadow on the wood.
 *
 * It takes the same items as ShelfView and lays them out in the same columns (3, 4, 5, 6 and 8).
 * V2.3g: the collection's Shelf view (ShelfBrowser: every system shelf, and the sample-data shelf
 * preview) draws its copies here, in the approved presentation (APPROVED_CABINET, cabinet-presets.ts). V2.4: so does
 * the wishlist's shelf (WISHLIST_CABINET).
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
 * V2.3c: what a copy's information panel says under its title, only what is recorded: its region,
 * completeness and condition, short on screen ("PAL", then "Loose · Good") and in full words for screen
 * readers (or the caller's own detail line, on a wishlist-style shelf); which copy it is, when the
 * shelf has several of the same game.
 */
function copyFacts(item: ShelfItem, copy: { n: number; of: number } | null) {
  const detail = item.detail ? [item.detail] : null;
  const state = [item.completeness?.short, item.condition?.label].filter((x): x is string => !!x).join(" · ");
  const shown = detail ?? [item.region, state].filter((x): x is string => !!x);
  const spoken = item.detail
    ? [item.detailLabel ?? item.detail]
    : [item.region, item.completeness?.label, item.condition ? `${item.condition.label} condition` : null].filter((x): x is string => !!x);
  return { facts: shown, spoken, copy: copy ? `Copy ${copy.n} of ${copy.of}` : null };
}

/**
 * V2.3c: the contextual information panel of a game on the physical presentation: dark graphite,
 * anchored to the bottom of the shell and growing upward with its content (the full title, then
 * the recorded facts, one line each). It never takes space in the layout. Its reach
 * (`.cabinet-info-area`) is the shell's own height and the bay's space above it, up to the board of
 * the row above, so it never covers another game. The title comes first: within that reach it gets
 * every line it needs, and a fact line that no longer fits is left out (never cut in half). Only a
 * title too long for the whole reach is cut short. The link's text, read by screen readers, and the
 * game's page always have everything.
 *
 * Shown on hover (devices that hover) and keyboard focus. `titles` keeps a compact form showing:
 * its title on one line, the facts folded away until hover or focus expand it (Variant B, and
 * Variant A's "Show titles"). Decorative: the link's own text says all of it.
 */
/** The expanded panel's vertical padding and border, in px (globals.css .cabinet-info: 3px, 4px, two 1px borders). */
const EXPANDED_FRAME = 9;
/** V2.3d's title-only panel: 3px above and below its title, two 1px borders (globals.css .cabinet-title-only). */
const TITLE_ONLY_FRAME = 8;

function CabinetInfo({
  title,
  facts,
  copy,
  privateGame,
  frame = EXPANDED_FRAME,
}: {
  title: string;
  facts: string[];
  copy: string | null;
  privateGame: boolean;
  frame?: number;
}) {
  const areaRef = useRef<HTMLSpanElement>(null);
  const lines = [...facts.map((text) => ({ key: text, text })), ...(copy ? [{ key: "copy", text: copy }] : []), ...(privateGame ? [{ key: "private", text: "Private game" }] : [])];
  const [fit, setFit] = useState({ title: 8, meta: lines.length });

  useLayoutEffect(() => {
    const area = areaRef.current;
    const info = area?.firstElementChild as HTMLElement | null;
    const titleEl = info?.querySelector<HTMLElement>("[data-info-title]");
    const metaEl = info?.querySelector<HTMLElement>("[data-info-meta]");
    if (!area || !info || !titleEl || !metaEl) return;
    const count = metaEl.dataset.lines ? Number(metaEl.dataset.lines) : 0;
    const measure = () => {
      const lh = parseFloat(getComputedStyle(titleEl).lineHeight);
      const mlh = parseFloat(getComputedStyle(metaEl).lineHeight);
      // The expanded panel's padding and border (globals.css .cabinet-info), whatever form shows now.
      const room = area.clientHeight - frame - (count ? 1 : 0);
      // The title's own lines, unclamped, at the panel's text width: a hidden copy measured once.
      const probe = titleEl.cloneNode(true) as HTMLElement;
      probe.style.cssText = `position:absolute;visibility:hidden;display:block;-webkit-line-clamp:none;width:${titleEl.clientWidth}px`;
      info.appendChild(probe);
      const natural = Math.max(1, Math.round(probe.offsetHeight / lh));
      probe.remove();
      const t = Math.max(1, Math.min(natural, Math.floor((room + 0.5) / lh)));
      const m = Math.max(0, Math.min(count, Math.floor((room - t * lh + 0.5) / mlh)));
      setFit((old) => (old.title === t && old.meta === m ? old : { title: t, meta: m }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [title, lines.length, frame]);

  return (
    <span ref={areaRef} aria-hidden="true" className="cabinet-info-area">
      <span className="cabinet-info" data-cabinet-info="">
        <span className="cabinet-info-title" data-info-title="" style={{ "--title-lines": fit.title } as CSSProperties}>
          {title}
        </span>
        <span className="cabinet-info-meta" data-info-meta="" data-lines={lines.length || undefined}>
          {lines.slice(0, fit.meta).map((line) => (
            <span key={line.key} className="cabinet-info-line">
              {line.key === "private" ? <Lock className="mr-1 inline size-2.5 -translate-y-px" /> : null}
              {line.text}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

/**
 * How a cabinet presents its games.
 * - "stand" (V2.3b): each shell on a graphite stand with its title.
 * - "physical" (V2.3c): only the shells, resting on the wood; the information panel on hover and
 *   focus. With `titles`, each shell also keeps a compact title over its lower edge (Variant B, or
 *   Variant A's "Show titles"). Row heights depend only on the shells.
 *
 * `details` (V2.3d): false shows only each game's identity on the shelf. The compact title stays
 * (with `titles`), and hover and focus show the full title and nothing else: no region,
 * completeness, condition, copy or private-game line. A shelf of physical games should look like a
 * real collection on a shelf, not a table of metadata; a copy's details belong on the game's page.
 */
export type CabinetPresentation = "stand" | "physical";

// The app's presets (APPROVED_CABINET, and V2.4's WISHLIST_CABINET) are in cabinet-presets.ts.

/**
 * The items in the cabinet. `frame` is the shell the shelf is framed for (mixed regional shells
 * share one box and baseline); null for a shelf of mixed systems, where each item stands at its
 * real size relative to the others. Each item is one link.
 *
 * `owned` (V2.3b): keys of the items the signed-in collector is confirmed to own, marked with the
 * ownership indicator (a small amber star on the shell's corner, never in the title). For a shelf
 * of other games (a future Explore or Wishlist shelf); undefined on the collector's own collection,
 * where every item is theirs and the indicator would say nothing. Favourites are not drawn: the
 * star means ownership only. `ownedLabel` is what the link says for it ("in your collection").
 *
 * V2.4: a wanted item (the wishlist's) always says in words what it wants, after its title
 * (`detailLabel`), since several wishes for one game want different things; none of it is drawn.
 */
export function CabinetView({
  items,
  frame,
  systemLabel,
  owned,
  ownedLabel = "in your collection",
  presentation = "stand",
  titles = false,
  details = true,
}: {
  items: readonly ShelfItem[];
  frame: MediaKind | null;
  systemLabel: string;
  owned?: ReadonlySet<string>;
  ownedLabel?: string;
  presentation?: CabinetPresentation;
  titles?: boolean;
  details?: boolean;
}) {
  const copies = useMemo(() => {
    const total = new Map<string, number>();
    for (const item of items) total.set(item.title, (total.get(item.title) ?? 0) + 1);
    const seen = new Map<string, number>();
    const byKey = new Map<string, { n: number; of: number }>();
    for (const item of items) {
      const of = total.get(item.title)!;
      if (of < 2) continue;
      const n = (seen.get(item.title) ?? 0) + 1;
      seen.set(item.title, n);
      byKey.set(item.key, { n, of });
    }
    return byKey;
  }, [items]);
  const widest = frame ? 1 : Math.max(...items.map((item) => shelfShape(item.media?.kind ?? null)).map((s) => s.height * s.aspect));
  const share = (item: ShelfItem) => {
    const s = shelfShape(item.media?.kind ?? null);
    return (s.height * s.aspect) / widest;
  };
  const widthOf = (item: ShelfItem) => (frame ? undefined : `${share(item) * 100}%`);
  const ownPad = (item: ShelfItem) => SHELL_BOTTOM_PAD[item.media?.kind ?? ""] ?? DEFAULT_SHELL_PAD;
  /** The shell's transparent bottom margin as a percentage of its bay's width (it is narrower on a mixed shelf). */
  const shellPad = (item: ShelfItem, framed: MediaKind | null) => (framed ? ownPad(item) : ownPad(item) * share(item)).toFixed(3);
  const physical = presentation === "physical";

  const media = (item: ShelfItem, isOwned: boolean) => (
    <>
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
    </>
  );

  return (
    <GameCabinet className={cn(physical && "cabinet-physical", physical && titles && "cabinet-titles", physical && !details && "cabinet-title-only")}>
      <ul
        className="cabinet-grid"
        data-presentation={physical ? (titles ? "physical-titles" : "physical") : "stand"}
        data-details={physical ? (details ? "facts" : "title-only") : undefined}
      >
        {items.map((item) => {
          const isOwned = owned?.has(item.key) ?? false;
          const copy = copies.get(item.key) ?? null;
          if (physical) {
            const { facts, spoken: spokenFacts, copy: copyLine } = copyFacts(item, copy);
            // What the link says, for screen readers: what the shelf shows. With details, the full
            // title and everything recorded, in full words; title-only, the full title (and the
            // ownership the star shows). V2.3g: a copy whose title stands more than once on the
            // shelf is also told apart in words, by which copy it is and what is recorded about
            // it ("copy 2 of 3: PAL, Loose cartridge"), though none of that is drawn. V2.4: a wish
            // always says what it wants ("Super Metroid: SNES, PAL, any edition, any completeness"),
            // and which wish it is when its title stands more than once.
            const ownership = isOwned ? ` (${ownedLabel})` : "";
            const spoken = !details
              ? item.wanted
                ? `${item.title}${ownership}${copy ? `, wish ${copy.n} of ${copy.of}` : ""}${item.detailLabel ? `: ${item.detailLabel}` : ""}`
                : `${item.title}${ownership}${copy ? `, copy ${copy.n} of ${copy.of}${spokenFacts.length ? `: ${spokenFacts.join(", ")}` : ""}` : ""}`
              : [
              `${item.title}${ownership}${item.privateGame ? " (private game, only you can see it)" : ""}`,
              ...spokenFacts,
              ...(copyLine ? [copyLine] : []),
            ].join(", ");
            return (
              <li key={item.key} className="cabinet-bay">
                <ShelfFixture />
                <WoodBoard className="cabinet-board" />
                <ShelfFooting />
                <Link href={item.href} data-shelf-item="" className="cabinet-item group" style={widthOf(item) ? { width: widthOf(item) } : undefined}>
                  <span
                    className={cn("cabinet-object", item.media && "cabinet-media-shell")}
                    style={{ "--shell-pad": item.media ? ownPad(item).toFixed(3) : "0" } as CSSProperties}
                  >
                    {media(item, isOwned)}
                    {details ? (
                      <CabinetInfo title={item.title} facts={facts} copy={copyLine} privateGame={item.privateGame ?? false} />
                    ) : (
                      <CabinetInfo title={item.title} facts={[]} copy={null} privateGame={false} frame={TITLE_ONLY_FRAME} />
                    )}
                  </span>
                  <span className="sr-only">{spoken}</span>
                </Link>
              </li>
            );
          }
          const detail = item.detail || (copy ? copyDetail(item) : undefined);
          return (
            <li key={item.key} className="cabinet-bay">
              <ShelfFixture />
              <WoodBoard className="cabinet-board" />
              <ShelfFooting />
              <Link href={item.href} data-shelf-item="" className="cabinet-item group">
                <span
                  className={cn("cabinet-media", item.media && "cabinet-media-shell")}
                  style={item.media ? ({ "--shell-pad": shellPad(item, frame) } as CSSProperties) : undefined}
                >
                  <span className="relative mx-auto block w-full" style={widthOf(item) ? { width: widthOf(item) } : undefined}>
                    {media(item, isOwned)}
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
