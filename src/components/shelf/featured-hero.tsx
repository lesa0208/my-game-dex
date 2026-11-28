import type { LucideIcon } from "lucide-react";
import Image from "next/image";

import type { GameImage } from "@/features/media/game-images";
import type { Region } from "@/features/shelf/browse";
import type { FeaturedTitle } from "@/features/shelf/featured";
import { cn } from "@/lib/utils";

import { GameMedia } from "./game-media";
import { ShelfBoard, Stat } from "./shelf-parts";

/** A featured game with the approved photo of its media, when there is one. */
export type FeaturedItem = FeaturedTitle & { image: GameImage | null };

// The display, by each game's distance from the middle: the middle game is the largest and in
// front; each step out is smaller, tucked a little behind its inner neighbour (a negative margin
// on the side facing the middle), dimmer and further back. Three games on a phone, five from
// `sm`, seven from `lg`: the outermost leave first. Literal classes, for Tailwind.
type Slot = {
  /** Width, and whether it shows, at each breakpoint. */
  width: string;
  /** How far it tucks behind its inner neighbour, when it is left of the middle, or right of it. */
  left: string;
  right: string;
  /** Its place in the stack. */
  z: string;
  /** How far back it sits in the light: the centre glows, the others dim with distance. */
  tone: string;
  /** The caption keeps to the part of the game not covered by its neighbour. */
  captionLeft: string;
  captionRight: string;
};

const SLOTS: readonly Slot[] = [
  {
    width: "flex w-[40%] sm:w-[28%] lg:w-[22%]",
    left: "",
    right: "",
    z: "z-40",
    tone: "drop-shadow-[0_0_28px_rgb(167_139_250/0.55)]",
    captionLeft: "",
    captionRight: "",
  },
  {
    width: "flex w-[32%] sm:w-[22%] lg:w-[17%]",
    left: "-mr-[6%] sm:-mr-[5.5%] lg:-mr-[4.5%]",
    right: "-ml-[6%] sm:-ml-[5.5%] lg:-ml-[4.5%]",
    z: "z-30",
    tone: "brightness-[0.8]",
    captionLeft: "pr-[24%] sm:pr-[29%] lg:pr-[30%]",
    captionRight: "pl-[24%] sm:pl-[29%] lg:pl-[30%]",
  },
  {
    width: "hidden sm:flex sm:w-[18%] lg:w-[14%]",
    left: "sm:-mr-[5%] lg:-mr-[4%]",
    right: "sm:-ml-[5%] lg:-ml-[4%]",
    z: "z-20",
    tone: "brightness-[0.62]",
    captionLeft: "sm:pr-[32%]",
    captionRight: "sm:pl-[32%]",
  },
  {
    width: "hidden lg:flex lg:w-[12%]",
    left: "lg:-mr-[3.5%]",
    right: "lg:-ml-[3.5%]",
    z: "z-10",
    tone: "brightness-[0.46]",
    captionLeft: "lg:pr-[33%]",
    captionRight: "lg:pl-[33%]",
  },
];

/** Each game's shadow falls outward, onto the game it stands in front of. */
const CAST = { left: "drop-shadow-[-10px_4px_12px_rgb(0_0_0/0.6)]", right: "drop-shadow-[10px_4px_12px_rgb(0_0_0/0.6)]" } as const;

/** The caption's height under the shelf board, which every game shares so their bases line up. */
const CAPTION = "h-11";
/** The board's height (ShelfBoard: its 8px top and 14px front). */
const BOARD = "h-[22px]";

const SIZES = "(min-width: 1024px) 290px, (min-width: 640px) 28vw, 40vw";

/**
 * The top of a system's shelf, as a featured display: about seven iconic games for the platform
 * in their real physical format, overlapping on a lit wooden shelf around a larger centre game,
 * then the collector's own numbers. The games are fixed and the same for everyone: not the
 * collector's collection. Only `stats`, and the regional `shell` the games are shown in (their
 * dominant region's), come from it.
 *
 * Each game is its approved photo (`image`: licensed, of exactly that region and kind) or else
 * the neutral shell with its label recess blank, in the same place and size, so approved label
 * art drops in without changing the layout; its title is text beneath. Never a generated label
 * or someone else's artwork. Text, numbers and controls are real elements.
 */
export function FeaturedShelfHero({
  name,
  shortName,
  maker,
  released,
  shell,
  items,
  stats,
}: {
  name: string;
  shortName: string;
  maker: string | null;
  released: number | null;
  shell: Region;
  items: readonly FeaturedItem[];
  stats: { icon: LucideIcon; value: string; label: string }[];
}) {
  const eyebrow = [maker, released].filter(Boolean).join(" · ");
  const middle = Math.floor(items.length / 2);
  const credits = [...new Set(items.map((item) => item.image?.attribution).filter((credit): credit is string => Boolean(credit)))];

  return (
    <header data-featured-hero data-featured-shell={shell} className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#0f0c15]">
      {/* Light: a violet glow behind the centre game, warm light rising from the shelf, a vignette. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: [
            "radial-gradient(34% 58% at 50% 60%, rgb(139 92 246 / 0.38), transparent 72%)",
            "radial-gradient(70% 36% at 50% 86%, rgb(255 168 92 / 0.14), transparent 72%)",
            "radial-gradient(120% 95% at 50% 42%, transparent 50%, rgb(0 0 0 / 0.65))",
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

      <div className="relative mt-2 pt-10 sm:pt-14">
        {/* The stage: the shelves' back wall fading in from the header, a strip light along its
            top, a spotlight falling on the centre game and a violet pool under it. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bottom-11">
          <div className="absolute inset-0 shelf-wall [mask-image:linear-gradient(180deg,transparent,black_50%)]" />
          <div className="absolute inset-x-[6%] top-0 h-px bg-amber-100/50 shadow-[0_0_10px_2px_rgb(255_190_120/0.3)]" />
          <div className="absolute inset-0 bg-[radial-gradient(24%_100%_at_50%_0%,rgb(196_181_253/0.22),transparent_78%)]" />
          <div className="absolute bottom-0 left-1/2 h-28 w-[34%] -translate-x-1/2 translate-y-1/2 rounded-[50%] bg-violet-500/35 blur-2xl" />
        </div>
        {/* The board spans the whole header; the games stand on it, their titles beneath.
            bottom-11 matches CAPTION, so the board sits exactly under every game's base. */}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-11">
          <div className="pointer-events-none absolute -top-0.5 left-1/2 h-[3px] w-[22%] -translate-x-1/2 rounded-full bg-violet-300/80 blur-[2px]" />
          <ShelfBoard />
        </div>
        <ul aria-labelledby="featured-lineup-label" className="relative flex items-end justify-center px-[2%]">
          {items.map((item, i) => {
            const distance = Math.min(Math.abs(i - middle), SLOTS.length - 1);
            const slot = SLOTS[distance]!;
            const side = i < middle ? "left" : i > middle ? "right" : null;
            const centre = side === null;
            return (
              <li
                key={item.game}
                data-featured-game={item.game}
                data-featured-depth={distance}
                className={cn("relative flex-col items-center", slot.width, side === "left" ? slot.left : side === "right" ? slot.right : "", slot.z)}
              >
                <div className={cn("relative w-full", slot.tone, side && CAST[side])}>
                  {item.image ? (
                    <Image
                      src={`/${item.image.file}`}
                      width={item.image.width}
                      height={item.image.height}
                      alt=""
                      sizes={SIZES}
                      data-featured-photo={item.image.id}
                      className="block h-auto w-full media-shadow"
                    />
                  ) : (
                    <GameMedia media={item.media} frame={item.media.kind} seed={item.game} title={item.title} systemLabel={shortName} blank sizes={SIZES} priority={centre} />
                  )}
                </div>
                <div aria-hidden="true" className={BOARD} />
                <p
                  className={cn(
                    "flex w-full items-start justify-center px-1.5 pt-2 text-center leading-tight",
                    CAPTION,
                    side === "left" ? slot.captionLeft : side === "right" ? slot.captionRight : "",
                    centre ? "text-xs font-medium text-foreground sm:text-sm" : "text-[11px] text-muted-foreground",
                  )}
                >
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
