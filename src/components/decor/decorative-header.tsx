import type { LucideIcon } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { DECOR_ASSETS, type DecorAsset, LAMP_BULB } from "@/components/decor/decor-assets";
import { ConsoleArt, consoleAspect } from "@/components/shelf/console-art";
import { accentTheme, THEMES } from "@/components/shelf/glossy-themes";
import { OpenShelfWall, WoodBoard } from "@/components/shelf/open-shelf";
import { Stat } from "@/components/shelf/shelf-parts";
import { SYSTEM_LOGOS } from "@/components/shelf/system-logos";
import type { ConsoleKind } from "@/features/shelf/browse";
import { systemAccent } from "@/features/shelf/collection";
import { consoleFor } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

/**
 * V4.1b prototype: the collector room header. The title, its numbers and a few room objects stand
 * on the top board of the V2 open shelf. Every part is its own layer (globals.css, "V4.1b
 * collector room"), so it can be placed, resized, hidden on narrow screens or replaced alone:
 *
 *   light    .decor-wash          the warm light from above on the wall
 *            .decor-lamp-*        the desk lamp's bulb, its cone on what stands under it, its pool
 *            .decor-star-*        the pixel star's golden glow on the wall and the board
 *            .decor-sign-*        the light behind the acrylic sign, on the wall and the board
 *   text     .decor-title-block   a real heading (h1 on a page), its subtitle and its numbers
 *   objects  .decor-piece         a room object (decor-assets.ts), the platform's approved console
 *                                 illustration, or the platform's acrylic sign with its logo
 *   depth    .decor-occlusion     the shade where an object stands close to the wall
 *            .decor-contact       its shadow on the wood
 *            .decor-reflect       its faint reflection on the board's top
 *   shelf    WoodBoard            the existing board (open-shelf.tsx), unchanged
 *
 * One component for every page and all 59 platforms. A scene is data: which objects stand at the
 * title's start and end, how tall (in units of 1 px at a 1200 px wide header), how far one moves
 * in front of or behind the one before, and from which header width it is shown. A platform
 * hero reads its console, logo and light colour from the existing tables; nothing is per platform.
 */
export type DecorScene = "systems" | "collection" | "explore" | "wishlist" | "platform";

export type DecorStat = { icon: LucideIcon; value: string; label: string };

/** Header widths (container px) from which an object is shown: the narrowest show only the title. */
type From = 460 | 560 | 640 | 760 | 900 | 1080;

type Piece = {
  what: DecorAsset | "console" | "sign";
  /** Height in units (1 unit is 1 px when the header is 1200 px wide). */
  h: number;
  from?: From;
  /** Units it moves over the object before it (an overlap; negative: a gap). */
  pull?: number;
  /** Depth among its side's objects: 1 at the back, 5 at the front. */
  z?: number;
  /** A wall object: units between its bottom edge and the board. */
  lift?: number;
  /** At the board's very end: it stands into the wall's margin, clear of what is below. */
  edge?: boolean;
};

type SceneSpec = { align: "start" | "center"; start: Piece[]; end: Piece[] };

/**
 * The compositions: the same objects in a different arrangement on each page. A desk lamp's
 * shade faces left, so whatever it lights stands at its left.
 */
const SCENES: Record<DecorScene, SceneSpec> = {
  // The cards below already show every console: the room around the title, with none.
  systems: {
    align: "start",
    start: [{ what: "plant-trailing", h: 164, from: 900, z: 4, edge: true }],
    end: [
      { what: "wall-frame", h: 164, lift: 22, from: 900, z: 1 },
      { what: "pixel-star", h: 118, pull: 46, from: 460, z: 3 },
      { what: "box-stack", h: 84, pull: 14, from: 640, z: 4 },
      { what: "plant-small", h: 88, pull: -4, from: 1080, z: 3 },
    ],
  },
  collection: {
    align: "start",
    start: [
      { what: "comics", h: 104, from: 900, z: 1 },
      { what: "box-stack", h: 70, pull: 26, from: 640, z: 3 },
      { what: "desk-lamp", h: 172, pull: 64, from: 760, z: 2 },
    ],
    end: [
      { what: "wall-frame", h: 140, lift: 30, from: 900, z: 1 },
      { what: "plant-small", h: 84, pull: 40, from: 640, z: 3 },
    ],
  },
  explore: {
    align: "start",
    start: [],
    end: [
      { what: "wall-frame", h: 136, lift: 40, from: 1080, z: 1 },
      { what: "comics", h: 104, pull: 26, from: 760, z: 2 },
      { what: "desk-lamp", h: 176, pull: 64, from: 760, z: 1 },
      { what: "plant-trailing", h: 170, pull: 4, from: 900, z: 4, edge: true },
    ],
  },
  wishlist: {
    align: "start",
    start: [
      { what: "pixel-star", h: 118, from: 460, z: 2 },
      { what: "plant-small", h: 70, pull: 18, from: 900, z: 3 },
    ],
    end: [
      { what: "comics", h: 100, from: 1080, z: 1 },
      { what: "box-stack", h: 74, pull: 26, from: 640, z: 3 },
    ],
  },
  // The platform's own console under the lamp, with the comics behind it; its sign at the end.
  platform: {
    align: "center",
    start: [
      { what: "plant-trailing", h: 186, from: 1080, z: 5, edge: true },
      { what: "comics", h: 108, pull: 18, from: 640, z: 1 },
      { what: "console", h: 124, pull: 52, z: 3 },
      { what: "desk-lamp", h: 206, pull: 70, from: 760, z: 2 },
    ],
    end: [
      { what: "wall-frame", h: 124, lift: 64, from: 1080, z: 1 },
      { what: "sign", h: 160, pull: 46, from: 560, z: 3 },
      { what: "plant-small", h: 76, pull: 26, from: 900, z: 4 },
    ],
  },
};

const VIOLET = "167 139 250";

/** What a platform hero draws: its logo, console and light colour, from the existing tables. */
export function platformDecor(platform: string) {
  const logo = Object.hasOwn(SYSTEM_LOGOS, platform) ? SYSTEM_LOGOS[platform]! : null;
  const console = consoleFor(platform);
  const glow = console ? THEMES[console].glow : accentTheme(systemAccent(platform)).glow;
  return { logo, console, glow };
}

export type DecorHeaderProps = {
  scene: DecorScene;
  /** The heading level: h1 on a page, h3 in the prototype. */
  as?: "h1" | "h2" | "h3";
  /** The heading's text: the page's name, or the platform's full name. */
  title: string;
  /** One short line under the title (the platform hero: "My Collection"). */
  subtitle?: string;
  /** The page's existing numbers, shown as they are. */
  stats?: readonly DecorStat[];
  /** Other existing facts, in one quiet line (the platform hero: its maker and first year). */
  meta?: string;
  /** A small icon beside the title (My Systems: a controller). */
  icon?: LucideIcon;
  /** The platform, for a platform hero: its console, sign and light. */
  platform?: string;
  /** The page's own controls under the title (Explore: the search form). */
  children?: ReactNode;
  id?: string;
};

export function DecorativeHeader({ scene, as: Tag = "h2", title, subtitle, stats, meta, icon: Icon, platform, children, id }: DecorHeaderProps) {
  const spec = SCENES[scene];
  const decor = platform ? platformDecor(platform) : null;
  const glow = decor?.glow ?? VIOLET;
  // A platform without a console illustration keeps the room; one without a logo signs its name.
  const usable = (piece: Piece) => piece.what !== "console" || Boolean(decor?.console);
  const centered = spec.align === "center";

  return (
    <div className="decor-header" data-scene={scene} data-platform={platform} style={{ "--decor-glow": glow } as CSSProperties}>
      <div aria-hidden="true" className="decor-wash" />
      <div className="decor-stage" data-align={spec.align}>
        <DecorSide pieces={spec.start.filter(usable)} side="start" console={decor?.console ?? null} logo={decor?.logo ?? null} signText={title} />
        <div className={cn("decor-title-block", centered && "decor-title-centered")}>
          <div className="decor-title-row">
            {Icon ? (
              <span aria-hidden="true" className="decor-title-icon">
                <Icon />
              </span>
            ) : null}
            <div className="min-w-0">
              <Tag id={id} className="decor-title">
                {title}
              </Tag>
              {subtitle ? <p className="decor-subtitle">{subtitle}</p> : null}
            </div>
          </div>
          {stats?.length ? (
            <dl className="decor-stats">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <dt className="sr-only">{stat.label}</dt>
                  <dd>
                    <Stat icon={stat.icon} value={stat.value} label={stat.label} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {meta ? <p className="decor-meta">{meta}</p> : null}
          {children ? <div className="decor-controls">{children}</div> : null}
        </div>
        <DecorSide pieces={spec.end.filter(usable)} side="end" console={decor?.console ?? null} logo={decor?.logo ?? null} signText={title} />
      </div>
    </div>
  );
}

type Logo = { src: StaticImageData; words: string } | null;

/** One side's objects, decorative only: the title and numbers carry everything they show. */
function DecorSide({ pieces, side, console, logo, signText }: { pieces: Piece[]; side: "start" | "end"; console: ConsoleKind | null; logo: Logo; signText: string }) {
  if (pieces.length === 0) return null;
  // The side is shown from the width its first object is; an overlap applies only from the
  // width the object it overlaps is shown, so a hidden object never pulls its neighbour inward.
  const from = pieces.some((p) => !p.from) ? undefined : Math.min(...pieces.map((p) => p.from!));
  return (
    <div aria-hidden="true" className="decor-side" data-side={side} data-from={from}>
      {pieces.map((piece, i) => (
        <DecorPiece key={`${piece.what}-${i}`} piece={piece} after={pieces[i - 1]} console={console} logo={logo} signText={signText} />
      ))}
    </div>
  );
}

/** Units, as a CSS length. */
const u = (n: number) => `calc(${n} * var(--u))`;

function DecorPiece({ piece, after, console, logo, signText }: { piece: Piece; after?: Piece; console: ConsoleKind | null; logo: Logo; signText: string }) {
  const base: Record<string, string | number> = {
    "--z": piece.z ?? 2,
    "--h": u(piece.h),
    "--pull": u(after ? (piece.pull ?? 0) : 0),
  };
  const place = { "data-from": piece.from, "data-pull-from": after?.from };

  if (piece.what === "sign") {
    return (
      <div className="decor-piece decor-piece-sign" {...place} style={base as CSSProperties}>
        <AcrylicSign logo={logo} text={signText} />
      </div>
    );
  }

  if (piece.what === "console") {
    if (!console) return null;
    const aspect = consoleAspect(console);
    // Wide consoles keep their footprint; a handheld stands a little lower than a home console.
    const h = aspect < 1 ? piece.h * 0.88 : Math.min(piece.h, 250 / aspect);
    const style = { ...base, "--h": u(h), "--w": u(h * aspect), "--foot-l": 0.06, "--foot-r": 0.06 };
    return (
      <div className="decor-piece decor-piece-stand" data-console="" {...place} style={style as CSSProperties}>
        <span className="decor-occlusion" />
        <span className="decor-contact" />
        <ConsoleArt kind={console} sizes="240px" className="decor-art" />
        <span className="decor-reflect">
          <span className="decor-reflect-image">
            <ConsoleArt kind={console} sizes="240px" className="decor-art" />
          </span>
        </span>
      </div>
    );
  }

  const asset = DECOR_ASSETS[piece.what];
  const aspect = asset.src.width / asset.src.height;
  const style = {
    ...base,
    "--w": u(piece.h * aspect),
    "--foot-l": asset.foot[0],
    "--foot-r": asset.foot[1],
    ...(asset.drape ? { "--drape": asset.drape } : {}),
    ...(piece.lift ? { "--lift": u(piece.lift) } : {}),
    ...(asset.light === "lamp" ? { "--bulb-x": LAMP_BULB.x, "--bulb-y": LAMP_BULB.y } : {}),
  };
  const image = <Image src={asset.src} alt="" sizes={`${Math.round(piece.h * aspect * 2)}px`} draggable={false} className="decor-art-image" />;

  return (
    <div className={cn("decor-piece", `decor-piece-${asset.mount}`, piece.edge && "decor-piece-edge")} data-asset={piece.what} {...place} style={style as CSSProperties}>
      {asset.light === "star" ? (
        <>
          <span className="decor-star-glow" />
          <span className="decor-star-pool" />
        </>
      ) : null}
      {asset.light === "lamp" ? <span className="decor-lamp-pool" /> : null}
      {asset.mount === "stand" ? <span className="decor-occlusion" /> : null}
      {asset.mount !== "wall" ? <span className="decor-contact" /> : null}
      <span className="decor-art">{image}</span>
      {asset.mount === "stand" ? (
        <span className="decor-reflect">
          <span className="decor-reflect-image">
            <span className="decor-art">{image}</span>
          </span>
        </span>
      ) : null}
      {asset.light === "lamp" ? (
        <>
          <span className="decor-lamp-cone" />
          <span className="decor-lamp-bulb" />
        </>
      ) : null}
    </div>
  );
}

/**
 * The platform's sign: a slab of clear acrylic standing in a dark base, lit from below by the
 * base's light in the platform's colour, with the approved logo printed on it (or the name, for a
 * platform without one). Its thickness is the lit edge drawn behind it.
 */
function AcrylicSign({ logo, text }: { logo: Logo; text: string }) {
  return (
    <div className="decor-sign">
      <span className="decor-sign-backlight" />
      <span className="decor-sign-pool" />
      <span className="decor-contact" />
      <span className="decor-sign-slab">
        <span className="decor-sign-edge" />
        <span className="decor-sign-panel">
          {logo ? (
            <Image src={logo.src} alt="" sizes="320px" draggable={false} className="decor-sign-logo" />
          ) : (
            <span className="decor-sign-text">{text}</span>
          )}
          <span className="decor-sign-glare" />
        </span>
      </span>
      <span className="decor-sign-base" />
      <span className="decor-reflect">
        <span className="decor-reflect-image decor-sign-reflection" />
      </span>
    </div>
  );
}

/**
 * The header standing on a shelf's top board, with the wall around it: for a page whose content
 * below isn't an open shelf (the cabinet, a list). On the Systems display the header goes into
 * the shelf's own `heading` slot instead (SystemsShelf), on the same board.
 */
export function DecorHeaderShelf({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <OpenShelfWall className={cn("decor-header-shelf", className)}>
      <div className="open-shelf-heading">{children}</div>
      <WoodBoard className="open-shelf-ceiling" />
    </OpenShelfWall>
  );
}
