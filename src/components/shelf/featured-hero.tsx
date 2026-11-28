import type { LucideIcon } from "lucide-react";
import Image from "next/image";

import type { GameImage } from "@/features/media/game-images";
import type { FeaturedTitle } from "@/features/shelf/featured";
import { cn } from "@/lib/utils";

import { GameMedia } from "./game-media";
import { ShelfBoard, Stat } from "./shelf-parts";

/** A featured game with the approved photo of its media, when there is one. */
export type FeaturedItem = FeaturedTitle & { image: GameImage | null };

// Each game's width by its distance from the middle: the middle one larger, the outer ones a
// little smaller, for depth. Three games on a phone, five from `sm`, seven from `lg`; the
// outermost leave first, so nothing shrinks to an unreadable size. Literal classes, for Tailwind.
const SLOT = [
  "flex w-[34.8%] sm:w-[21.9%] lg:w-[15.9%]",
  "flex w-[28.6%] sm:w-[18%] lg:w-[13.1%]",
  "hidden sm:flex sm:w-[17%] lg:w-[12.4%]",
  "hidden lg:flex lg:w-[11.6%]",
] as const;

/** The caption's height under the shelf board, which every game shares so their bases line up. */
const CAPTION = "h-11";
/** The board's height (ShelfBoard: its 8px top and 14px front). */
const BOARD = "h-[22px]";

/**
 * The top of a system's shelf, as a featured lineup: about seven iconic games for the
 * platform in their real physical format on a lit wooden shelf, then the collector's own
 * numbers. The lineup is fixed, the same for everyone, and decorative: it is not the
 * collector's collection and reads nothing from it. Only `stats` are theirs.
 *
 * Each game is its approved photo (`image`: licensed, of exactly that region and kind) or else
 * the neutral shell with its label recess blank, and its title in text beneath. Never a
 * generated label or someone else's artwork. Text, numbers and controls are real elements;
 * nothing is a flattened picture of the interface.
 */
export function FeaturedShelfHero({
  name,
  shortName,
  maker,
  released,
  items,
  stats,
}: {
  name: string;
  shortName: string;
  maker: string | null;
  released: number | null;
  items: readonly FeaturedItem[];
  stats: { icon: LucideIcon; value: string; label: string }[];
}) {
  const eyebrow = [maker, released].filter(Boolean).join(" · ");
  const middle = Math.floor(items.length / 2);
  const credits = [...new Set(items.map((item) => item.image?.attribution).filter((credit): credit is string => Boolean(credit)))];

  return (
    <header data-featured-hero className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#110e17]">
      {/* Light: a violet glow behind the middle game, warm light rising from the shelf, a soft vignette. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: [
            "radial-gradient(42% 62% at 50% 58%, rgb(139 92 246 / 0.30), transparent 72%)",
            "radial-gradient(70% 38% at 50% 84%, rgb(255 168 92 / 0.13), transparent 72%)",
            "radial-gradient(120% 90% at 50% 40%, transparent 55%, rgb(0 0 0 / 0.55))",
          ].join(", "),
        }}
      />

      <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-1 px-5 pt-5 sm:px-8 sm:pt-7">
        <div className="min-w-0">
          {eyebrow ? <p className="text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">{eyebrow}</p> : null}
          <h1 className="mt-1 text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl">{name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">My Collection</p>
        </div>
        <p id="featured-lineup-label" className="text-xs text-muted-foreground">
          Featured {shortName} classics
        </p>
      </div>

      <div className="relative mt-3 pt-8 sm:mt-4 sm:pt-10">
        {/* The stage: the shelves' back wall fading in from the header, a strip light along
            its top, a soft spotlight from above and a violet pool under the middle game. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bottom-11">
          <div className="absolute inset-0 shelf-wall [mask-image:linear-gradient(180deg,transparent,black_45%)]" />
          <div className="absolute inset-x-[6%] top-0 h-px bg-amber-100/50 shadow-[0_0_10px_2px_rgb(255_190_120/0.3)]" />
          <div className="absolute inset-0 bg-[radial-gradient(32%_100%_at_50%_0%,rgb(196_181_253/0.16),transparent_75%)]" />
          <div className="absolute bottom-0 left-1/2 h-24 w-[38%] -translate-x-1/2 translate-y-1/2 rounded-[50%] bg-violet-500/30 blur-2xl" />
        </div>
        {/* The board spans the whole header; the games stand on it, their titles beneath.
            bottom-11 matches CAPTION, so the board sits exactly under every game's base. */}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-11">
          <div className="pointer-events-none absolute -top-0.5 left-1/2 h-[3px] w-[24%] -translate-x-1/2 rounded-full bg-violet-300/80 blur-[2px]" />
          <ShelfBoard />
        </div>
        <ul aria-labelledby="featured-lineup-label" className="relative flex items-end justify-center gap-[2%] px-[2%] sm:gap-[1%]">
          {items.map((item, i) => {
            const distance = Math.min(Math.abs(i - middle), SLOT.length - 1);
            const centre = i === middle;
            return (
              <li key={item.game} data-featured-game={item.game} className={cn("flex-col items-center", SLOT[distance])}>
                <div className={cn("relative w-full", centre && "drop-shadow-[0_0_22px_rgb(167_139_250/0.5)]")}>
                  {item.image ? (
                    <Image
                      src={`/${item.image.file}`}
                      width={item.image.width}
                      height={item.image.height}
                      alt=""
                      sizes="(min-width: 1024px) 200px, (min-width: 640px) 22vw, 36vw"
                      data-featured-photo={item.image.id}
                      className="block h-auto w-full media-shadow"
                    />
                  ) : (
                    <GameMedia media={item.media} frame={item.media.kind} seed={item.game} title={item.title} systemLabel={shortName} blank sizes="(min-width: 1024px) 200px, (min-width: 640px) 22vw, 36vw" priority={centre} />
                  )}
                </div>
                <div aria-hidden="true" className={BOARD} />
                <p className={cn("flex w-full items-start justify-center px-0.5 pt-2 text-center text-[11px] leading-tight sm:text-xs", CAPTION, centre ? "font-medium text-foreground" : "text-muted-foreground")}>
                  <span className="line-clamp-2">{item.title}</span>
                </p>
              </li>
            );
          })}
        </ul>
        {credits.length ? <p className="relative px-5 pb-1 text-right text-[11px] text-muted-foreground sm:px-8">Photos: {credits.join(" · ")}</p> : null}
      </div>

      <dl className="relative grid grid-cols-3 gap-x-4 border-t border-white/10 bg-black/30 px-5 py-4 sm:flex sm:gap-0 sm:divide-x sm:divide-white/10 sm:px-8">
        {stats.map((stat) => (
          <div key={stat.label} className="min-w-0 sm:px-8 sm:first:pl-0">
            <dt className="sr-only">{stat.label}</dt>
            <dd>
              <Stat icon={stat.icon} value={stat.value} label={stat.label} />
            </dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
