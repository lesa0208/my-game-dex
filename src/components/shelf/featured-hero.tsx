import type { LucideIcon } from "lucide-react";
import Image from "next/image";

import type { GameImage } from "@/features/media/game-images";
import type { FeaturedLineup } from "@/features/shelf/featured";
import { cn } from "@/lib/utils";

import { GameMedia } from "./game-media";
import { frameAspect } from "./media-shells";
import { ShelfBoard, Stat } from "./shelf-parts";

// The display, by each item's distance from the middle: the middle item is the largest and in
// front; each step out is smaller, tucked a little behind its inner neighbour (a negative margin
// on the side facing the middle), dimmer and further back. Three items on a phone, five from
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
};

const SLOTS: readonly Slot[] = [
  { width: "flex w-[40%] sm:w-[28%] lg:w-[22%]", left: "", right: "", z: "z-40", tone: "drop-shadow-[0_0_28px_rgb(167_139_250/0.55)]" },
  { width: "flex w-[32%] sm:w-[22%] lg:w-[17%]", left: "-mr-[6%] sm:-mr-[5.5%] lg:-mr-[4.5%]", right: "-ml-[6%] sm:-ml-[5.5%] lg:-ml-[4.5%]", z: "z-30", tone: "brightness-[0.8]" },
  { width: "hidden sm:flex sm:w-[18%] lg:w-[14%]", left: "sm:-mr-[5%] lg:-mr-[4%]", right: "sm:-ml-[5%] lg:-ml-[4%]", z: "z-20", tone: "brightness-[0.62]" },
  { width: "hidden lg:flex lg:w-[12%]", left: "lg:-mr-[3.5%]", right: "lg:-ml-[3.5%]", z: "z-10", tone: "brightness-[0.46]" },
];

/** Each item's shadow falls outward, onto the item it stands in front of. */
const CAST = { left: "drop-shadow-[-10px_4px_12px_rgb(0_0_0/0.6)]", right: "drop-shadow-[10px_4px_12px_rgb(0_0_0/0.6)]" } as const;

/** The board's height (ShelfBoard: its 8px top and 14px front). */
const BOARD = "h-[22px]";

const SIZES = "(min-width: 1024px) 290px, (min-width: 640px) 28vw, 40vw";

/** The neutral placeholder's proportions without a shell (GameMedia's own). */
const PLACEHOLDER_ASPECT = 1.3;
/** The SNES cartridge, the display's reference proportions. */
const REFERENCE_ASPECT = frameAspect("snes-cart");

/**
 * How much of the stage's width the display takes: all of it for wide items (cartridges seen
 * from the front, disc cases), less for tall ones (NES and Game Boy cartridges, Saturn cases),
 * so every platform's items stand at a similar height, a little taller for the tall ones.
 */
function stageWidth(aspect: number) {
  return `${Math.round(Math.min(1, (aspect / REFERENCE_ASPECT) * 1.3) * 1000) / 10}%`;
}

/**
 * The top of a system's shelf: seven of the platform's physical items overlapping on a lit
 * wooden shelf around a larger centre item, then the collector's own numbers. The display is
 * decorative and hidden from assistive technology: it names no games and is not the collector's
 * collection. Only `stats`, and the regional form of the items (`lineup.shell`), come from it.
 *
 * Each item is its slot's approved photo (`images`: licensed, of exactly that game, region and
 * kind) or else the platform's plain shell with its label blank (the neutral placeholder where
 * there is no accurate shell), in the same place and size, so approved artwork drops in
 * without changing the layout. Never a generated label or someone else's artwork.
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
  const middle = Math.floor(lineup.slots.length / 2);
  const credits = [...new Set(images.map((image) => image?.attribution).filter((credit): credit is string => Boolean(credit)))];
  const frame = lineup.media?.kind ?? null;

  return (
    <header
      data-featured-hero
      data-featured-shell={lineup.shell}
      data-featured-platform={lineup.platform}
      className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#0f0c15]"
    >
      {/* Light: a violet glow behind the centre item, warm light rising from the shelf, a vignette. */}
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

      <div className="relative px-5 pt-5 sm:px-8 sm:pt-7">
        {eyebrow ? <p className="text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">{eyebrow}</p> : null}
        <h1 className="mt-1 text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl">{name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">My Collection</p>
      </div>

      {/* The display: decorative, so hidden from assistive technology. */}
      <div aria-hidden="true" data-featured-display className="relative mt-2 pt-10 sm:pt-14">
        {/* The stage: the shelves' back wall fading in from the header, a strip light along its
            top, a spotlight falling on the centre item and a violet pool under it. */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 shelf-wall [mask-image:linear-gradient(180deg,transparent,black_50%)]" />
          <div className="absolute inset-x-[6%] top-0 h-px bg-amber-100/50 shadow-[0_0_10px_2px_rgb(255_190_120/0.3)]" />
          <div className="absolute inset-0 bg-[radial-gradient(24%_100%_at_50%_0%,rgb(196_181_253/0.22),transparent_78%)]" />
          <div className="absolute bottom-0 left-1/2 h-28 w-[34%] -translate-x-1/2 translate-y-1/2 rounded-[50%] bg-violet-500/35 blur-2xl" />
        </div>
        {/* The board spans the whole header; the items stand on it. */}
        <div className="absolute inset-x-0 bottom-0">
          <div className="pointer-events-none absolute -top-0.5 left-1/2 h-[3px] w-[22%] -translate-x-1/2 rounded-full bg-violet-300/80 blur-[2px]" />
          <ShelfBoard />
        </div>
        <ul className="relative mx-auto flex items-end justify-center px-[2%]" style={{ width: stageWidth(frame ? frameAspect(frame) : PLACEHOLDER_ASPECT) }}>
          {lineup.slots.map((slot, i) => {
            const distance = Math.min(Math.abs(i - middle), SLOTS.length - 1);
            const place = SLOTS[distance]!;
            const side = i < middle ? "left" : i > middle ? "right" : null;
            const image = images[i] ?? null;
            return (
              <li
                key={i}
                data-featured-slot={i}
                data-featured-game={slot.game ?? undefined}
                data-featured-depth={distance}
                className={cn("relative flex-col items-center", place.width, side === "left" ? place.left : side === "right" ? place.right : "", place.z)}
              >
                <div className={cn("relative w-full", place.tone, side && CAST[side])}>
                  {image ? (
                    <Image
                      src={`/${image.file}`}
                      width={image.width}
                      height={image.height}
                      alt=""
                      sizes={SIZES}
                      data-featured-photo={image.id}
                      className="block h-auto w-full media-shadow"
                    />
                  ) : (
                    <GameMedia media={lineup.media} frame={frame} seed={`${lineup.platform}:${i}`} title="" systemLabel="" blank sizes={SIZES} priority={side === null} />
                  )}
                </div>
                <div className={BOARD} />
              </li>
            );
          })}
        </ul>
      </div>
      {credits.length ? <p className="relative px-5 pt-2 text-right text-[11px] text-muted-foreground sm:px-8">Photos: {credits.join(" · ")}</p> : null}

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
