import type { LucideIcon } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { DECOR_ASSETS, type DecorAsset, LAMP_BULB } from "@/components/decor/decor-assets";
import { ConsoleArt, consoleAspect } from "@/components/shelf/console-art";
import { OpenShelfWall, WoodBoard } from "@/components/shelf/open-shelf";
import { SYSTEM_LOGOS } from "@/components/shelf/system-logos";
import type { ConsoleKind } from "@/features/shelf/browse";
import { consoleFor } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

/**
 * V4.1c prototype: the collector room header. The title, its numbers and a few room objects stand
 * on the top board of the V2 open shelf, in front of the wall. Every part is its own layer
 * (globals.css, "V4.1c collector room"), so it can be placed, resized, hidden on narrow screens or
 * replaced alone:
 *
 *   wall     .decor-wall          the wall's plaster relief, a little stronger behind the header
 *   light    .decor-lamp-*        the desk lamp: its glow on the wall, its bulb, its cone on what
 *                                 stands under the shade, and its warm pool on the board
 *            .decor-star-*        the pixel star's golden glow on the wall and the board
 *            .decor-neon-*        the neon sign's violet light on the wall and the board
 *   text     .decor-title-block   a real heading (h1 on a page), its subtitle and its numbers
 *   objects  .decor-piece         a room object (decor-assets.ts), the platform's approved console
 *                                 illustration, or the platform's wall neon sign with its logo
 *   depth    .decor-occlusion     the shade where an object stands close to the wall
 *            .decor-contact       its shadow on the wood
 *            .decor-reflect       its faint reflection on the board's top
 *   shelf    WoodBoard            the existing board (open-shelf.tsx), unchanged
 *
 * One component for every page and all 59 platforms. A scene is data: which objects stand at the
 * title's start and end, how tall (in units of 1 px at a 1200 px wide header), how far one moves
 * in front of or behind the one before, and from which header width it is shown. A platform
 * hero reads its console and logo from the existing tables; nothing is per platform.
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
  /** On the wall: units between its bottom edge and the board. */
  lift?: number;
  /** At the board's very end: it hangs into the wall's margin, clear of what is below. */
  edge?: boolean;
  /** Mirrored: the desk lamp's shade then faces right, a planter's vines fall to the right. */
  flip?: boolean;
};

type SceneSpec = { start: Piece[]; end: Piece[] };

/**
 * The compositions. Fewer objects than V4.1b, with room left between them: a page uses only the
 * objects that belong to it, and not every empty stretch of the board is filled.
 */
const SCENES: Record<DecorScene, SceneSpec> = {
  // The cards below already show every console: a planter at the wall's left end, and the framed
  // picture with the lit star at the right.
  systems: {
    start: [{ what: "plant-trailing", h: 276, from: 900, z: 5, edge: true }],
    end: [
      { what: "wall-frame", h: 150, lift: 30, from: 760, z: 1 },
      { what: "pixel-star", h: 104, pull: -44, from: 460, z: 3 },
    ],
  },
  // The framed picture, lit by the desk lamp beside it.
  collection: {
    start: [],
    end: [
      { what: "wall-frame", h: 146, lift: 34, from: 760, z: 1 },
      { what: "desk-lamp", h: 176, pull: -10, from: 640, z: 2 },
    ],
  },
  // The search form keeps the room; one picture and the planter at the wall's right end.
  explore: {
    start: [],
    end: [
      { what: "wall-frame", h: 140, lift: 44, from: 1080, z: 1 },
      { what: "plant-trailing", h: 276, pull: -40, from: 900, z: 5, edge: true, flip: true },
    ],
  },
  // The lit star stands for the games still wished for.
  wishlist: {
    start: [{ what: "pixel-star", h: 112, from: 460, z: 2 }],
    end: [{ what: "plant-trailing", h: 276, from: 900, z: 5, edge: true, flip: true }],
  },
  // The original SNES reference: the platform's console under the lamp, the comics beside it, the
  // planter at the wall's end; the title at the left of the middle; a neon sign on the wall.
  // The lamp stands behind the comics and the console, its shade (mirrored) over the console.
  platform: {
    start: [
      { what: "plant-trailing", h: 276, from: 1080, z: 5, edge: true },
      { what: "comics", h: 84, pull: 40, from: 900, z: 3 },
      { what: "desk-lamp", h: 204, pull: 72, from: 640, z: 1, flip: true },
      { what: "console", h: 166, pull: 62, z: 4 },
    ],
    end: [
      { what: "wall-frame", h: 92, lift: 66, from: 1080, z: 1 },
      { what: "sign", h: 106, lift: 38, pull: -24, from: 560, z: 3 },
    ],
  },
};

/** What a platform hero draws: its logo and console, from the existing tables. */
export function platformDecor(platform: string) {
  const logo = Object.hasOwn(SYSTEM_LOGOS, platform) ? SYSTEM_LOGOS[platform]! : null;
  const console = consoleFor(platform);
  return { logo, console };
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
  /** Other existing facts, quiet, after the subtitle (the platform hero: its maker and first year). */
  meta?: string;
  /** A small icon beside the title (My Systems: a controller). */
  icon?: LucideIcon;
  /** The platform, for a platform hero: its console and sign. */
  platform?: string;
  /** The page's own controls under the title (Explore: the search form). */
  children?: ReactNode;
  id?: string;
};

export function DecorativeHeader({ scene, as: Tag = "h2", title, subtitle, stats, meta, icon: Icon, platform, children, id }: DecorHeaderProps) {
  const spec = SCENES[scene];
  const decor = platform ? platformDecor(platform) : null;
  // A platform without a console illustration keeps the room, its lamp turned back to light the
  // comics; one without a logo signs its name.
  const noConsole = Boolean(platform) && !decor?.console;
  const arrange = (pieces: Piece[]) =>
    pieces.filter((p) => p.what !== "console" || !noConsole).map((p) => (noConsole && p.what === "desk-lamp" ? { ...p, flip: false } : p));

  return (
    <div className="decor-header" data-scene={scene} data-platform={platform}>
      <div aria-hidden="true" className="decor-wall" />
      <div className="decor-stage">
        <DecorSide pieces={arrange(spec.start)} side="start" console={decor?.console ?? null} logo={decor?.logo ?? null} signText={title} />
        <div className="decor-title-block">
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
              {subtitle || meta ? (
                <p className="decor-subtitle">
                  {subtitle ? <span>{subtitle}</span> : null}
                  {meta ? <span className="decor-meta">{meta}</span> : null}
                </p>
              ) : null}
            </div>
          </div>
          {stats?.length ? (
            <dl className="decor-stats">
              {stats.map(({ icon: StatIcon, value, label }) => (
                <div key={label} className="decor-stat">
                  <dt className="decor-stat-label">{label}</dt>
                  <dd className="decor-stat-value">
                    <StatIcon aria-hidden="true" className="decor-stat-icon" />
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {children ? <div className="decor-controls">{children}</div> : null}
        </div>
        <DecorSide pieces={arrange(spec.end)} side="end" console={decor?.console ?? null} logo={decor?.logo ?? null} signText={title} />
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
    ...(piece.lift ? { "--lift": u(piece.lift) } : {}),
  };
  const place = { "data-from": piece.from, "data-pull-from": after?.from };

  if (piece.what === "sign") {
    return (
      <div className="decor-piece decor-piece-sign" {...place} style={base as CSSProperties}>
        <NeonSign logo={logo} text={signText} />
      </div>
    );
  }

  if (piece.what === "console") {
    if (!console) return null;
    const aspect = consoleAspect(console);
    // The dominant object: a wide console keeps a width it can share the board with, and a
    // handheld stands a little lower than a home console.
    const h = aspect < 1 ? piece.h * 0.86 : Math.min(piece.h, 300 / aspect);
    const style = { ...base, "--h": u(h), "--w": u(h * aspect), "--foot-l": 0.06, "--foot-r": 0.06 };
    return (
      <div className="decor-piece decor-piece-stand" data-console="" {...place} style={style as CSSProperties}>
        <span className="decor-occlusion" />
        <span className="decor-contact" />
        <ConsoleArt kind={console} sizes="330px" className="decor-art" />
        <span className="decor-reflect">
          <span className="decor-reflect-image">
            <ConsoleArt kind={console} sizes="330px" className="decor-art" />
          </span>
        </span>
      </div>
    );
  }

  const asset = DECOR_ASSETS[piece.what];
  const aspect = asset.src.width / asset.src.height;
  const [footL, footR] = piece.flip ? [asset.foot[1], asset.foot[0]] : asset.foot;
  const style = {
    ...base,
    "--w": u(piece.h * aspect),
    "--foot-l": footL,
    "--foot-r": footR,
    ...(asset.below ? { "--below": asset.below } : {}),
    ...(asset.light === "lamp" ? { "--bulb-x": piece.flip ? 1 - LAMP_BULB.x : LAMP_BULB.x, "--bulb-y": LAMP_BULB.y } : {}),
  };
  const art = (
    <span className={cn("decor-art", piece.flip && "decor-art-flip")}>
      <Image src={asset.src} alt="" sizes={`${Math.round(piece.h * aspect * 2)}px`} draggable={false} className="decor-art-image" />
    </span>
  );

  return (
    <div
      className={cn("decor-piece", `decor-piece-${asset.mount}`, piece.edge && "decor-piece-edge")}
      data-asset={piece.what}
      data-flip={piece.flip ? "" : undefined}
      {...place}
      style={style as CSSProperties}
    >
      {asset.light === "star" ? (
        <>
          <span className="decor-star-glow" />
          <span className="decor-star-pool" />
        </>
      ) : null}
      {asset.light === "lamp" ? (
        <>
          <span className="decor-lamp-glow" />
          <span className="decor-lamp-pool" />
        </>
      ) : null}
      {asset.mount === "stand" ? <span className="decor-occlusion" /> : null}
      {asset.mount === "stand" ? <span className="decor-contact" /> : null}
      {art}
      {asset.mount === "stand" ? (
        <span className="decor-reflect">
          <span className="decor-reflect-image">{art}</span>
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
 * The platform's sign: a neon sign hung on the wall. A dark, nearly opaque backing board carries
 * a thin neon tube along its edge (a bright core in a violet glow) and the approved logo, as it
 * is, in its middle (or the name, for a platform without one). It hangs a little turned, with its
 * thickness and its shadow on the wall; nothing holds it from the board.
 */
function NeonSign({ logo, text }: { logo: Logo; text: string }) {
  return (
    <div className="decor-neon">
      <span className="decor-neon-ambient" />
      <span className="decor-neon-pool" />
      <span className="decor-neon-body">
        <span className="decor-neon-side" />
        <span className="decor-neon-face">
          {logo ? (
            <Image src={logo.src} alt="" sizes="300px" draggable={false} className="decor-neon-logo" />
          ) : (
            <span className="decor-neon-text">{text}</span>
          )}
          <span className="decor-neon-tube" />
        </span>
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
