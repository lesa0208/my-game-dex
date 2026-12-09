import type { LucideIcon } from "lucide-react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

import type { GameImage } from "@/features/media/game-images";
import type { FeaturedLineup } from "@/features/shelf/featured";
import { cn } from "@/lib/utils";

import { GameMedia } from "./game-media";
import { frameAspect, PLACEHOLDER_ASPECT } from "./media-shells";
import { SHELF_TEXTURES, WoodBoard } from "./open-shelf";

// V4.4b PROTOTYPE (only /design/featured uses it, on sample-data builds): three compositions of
// the featured shelf at the top of a system's page, around the approved V4.4a content. The same
// lineup (featuredLineup: seven slots, the regional form, approved photos or the plain shell), the
// same overlapping, centred arrangement (7, 5 or 3 items, the outermost leaving first), the V3
// shells at their own proportions, and the page's real Copies, Games and Complete or sealed.
//
// What changes is the frame: no glowing rule under the title, a compact title and stats, and a
// stage sized by height (so every platform's block is about as tall), with a backlight, a rim light
// and contact shadows that keep dark cartridges and cases legible on the dark wall. The CSS is in
// globals.css under "V4.4b featured shelf prototypes" (.fp-*).

export type FeaturedConcept = "a" | "b" | "c";

type Props = {
  concept: FeaturedConcept;
  name: string;
  maker: string | null;
  released: number | null;
  lineup: FeaturedLineup;
  images: readonly (GameImage | null)[];
  stats: { icon: LucideIcon; value: string; label: string }[];
};

/** Shells wider than this (the SNES and Mega Drive cartridges) need more room per item. */
const WIDE_ASPECT = 1.25;

const SIZES = "(min-width: 1024px) 260px, 34vw";

/** The overlapping items, centred, by height: the middle one in front, each step out smaller and further back. */
function Lineup({ lineup, images, roomy = false }: { lineup: FeaturedLineup; images: readonly (GameImage | null)[]; roomy?: boolean }) {
  const middle = Math.floor(lineup.slots.length / 2);
  const frame = lineup.media?.kind ?? null;
  const aspect = frame ? frameAspect(frame) : PLACEHOLDER_ASPECT;
  return (
    <ul className="fp-row" data-wide={roomy || aspect > WIDE_ASPECT ? "" : undefined} style={{ "--aspect": aspect } as CSSProperties}>
      {lineup.slots.map((slot, i) => {
        const depth = Math.min(Math.abs(i - middle), 3);
        const side = i < middle ? "left" : i > middle ? "right" : "middle";
        const image = images[i] ?? null;
        return (
          <li key={i} className="fp-slot" data-depth={depth} data-side={side} data-featured-slot={i} data-featured-game={slot.game ?? undefined} data-featured-depth={depth}>
            <span className="fp-contact" />
            <div className="fp-item">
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

/** The stage: the light behind and above the items, the items, and the V2 board they stand on. */
function Stage({
  lineup,
  images,
  board = true,
  roomy = false,
  children,
}: {
  lineup: FeaturedLineup;
  images: readonly (GameImage | null)[];
  board?: boolean;
  /** Fewer, larger items for the stage's width (B's stage, beside the title). */
  roomy?: boolean;
  children?: ReactNode;
}) {
  return (
    <div aria-hidden="true" data-featured-display className="fp-stage">
      <div className="fp-light" />
      {children}
      <Lineup lineup={lineup} images={images} roomy={roomy} />
      {board ? <Board /> : null}
    </div>
  );
}

/** The V2 board, with the light pooled on it in front of the items. */
function Board({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("fp-board", className)}>
      <div className="fp-pool" />
      <WoodBoard />
    </div>
  );
}

function Title({ name, maker, released }: Pick<Props, "name" | "maker" | "released">) {
  const eyebrow = [maker, released].filter(Boolean).join(" · ");
  return (
    <div className="fp-title">
      {eyebrow ? <p className="fp-eyebrow">{eyebrow}</p> : null}
      <h1 className="fp-name">{name}</h1>
    </div>
  );
}

function Stats({ stats }: Pick<Props, "stats">) {
  return (
    <dl className="fp-stats">
      {stats.map((stat) => (
        <div key={stat.label} className="fp-stat">
          <dt className="sr-only">{stat.label}</dt>
          <dd>
            <stat.icon aria-hidden="true" className="fp-stat-icon" />
            <span className="fp-stat-value">{stat.value}</span>
            <span className="fp-stat-label">{stat.label}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function FeaturedConceptHero({ concept, name, maker, released, lineup, images, stats }: Props) {
  const credits = [...new Set(images.map((image) => image?.attribution).filter((credit): credit is string => Boolean(credit)))];
  const photoCredits = credits.length ? <p className="fp-credits">Photos: {credits.join(" · ")}</p> : null;
  const common = { "data-featured-hero": "", "data-featured-shell": lineup.shell, "data-featured-platform": lineup.platform, "data-concept": concept };

  if (concept === "c") {
    // C, Premium Cabinet: the title and numbers above a wooden display case, its items lit from
    // its top beam.
    return (
      <header {...common} className="fp fp-c">
        <div className="fp-head">
          <Title name={name} maker={maker} released={released} />
          <Stats stats={stats} />
        </div>
        <div className="fp-vitrine" style={SHELF_TEXTURES}>
          <div className="fp-vitrine-beam">
            <div className="fp-vitrine-light" />
          </div>
          <div className="fp-vitrine-body">
            <Stage lineup={lineup} images={images}>
              <div className="fp-vitrine-cone" />
            </Stage>
            <div className="fp-vitrine-glass" />
          </div>
          <div className="fp-vitrine-base" />
        </div>
        {photoCredits}
      </header>
    );
  }

  // A, Classic Showcase: a compact title row with its numbers over the centred display.
  // B, Collector Display: the title and numbers at the left, the display at the right, all on one
  // board. Grid areas (globals.css) place the parts for each width.
  return (
    <header {...common} className={cn("open-shelf-wall fp", concept === "a" ? "fp-a" : "fp-b")} style={SHELF_TEXTURES}>
      <div className="decor-wall" />
      <div className="fp-layout">
        <Title name={name} maker={maker} released={released} />
        <Stats stats={stats} />
        <Stage lineup={lineup} images={images} board={concept === "a"} roomy={concept === "b"} />
        {concept === "b" ? <Board className="fp-board-full" /> : null}
      </div>
      {photoCredits}
    </header>
  );
}
