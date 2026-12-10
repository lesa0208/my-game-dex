import type { LucideIcon } from "lucide-react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { CONSOLE_FOOTING } from "@/components/decor/console-footing";
import { DECOR_ASSETS, type DecorAsset, LAMP_BULB } from "@/components/decor/decor-assets";
import { NEON_H, NEON_W, NeonSign, type NeonVariant } from "@/components/decor/neon-sign";
import { ConsoleArt, consoleAspect } from "@/components/shelf/console-art";
import { OpenShelfWall, WoodBoard } from "@/components/shelf/open-shelf";
import { SYSTEM_LOGOS } from "@/components/shelf/system-logos";
import type { ConsoleKind } from "@/features/shelf/browse";
import { consoleFor } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

/**
 * V4.1d (approved; on My Systems since V4.2): the collector room header, simplified. The title and its numbers stand on the
 * top board of the V2 open shelf with very few objects: on a platform's hero, its console at the
 * left and, at the right, the framed picture, the lit pixel star and the platform's neon sign.
 * Every part is its own layer (globals.css, "V4.1d collector room"):
 *
 *   wall     .decor-wall          the wall's plaster relief, a little stronger behind the header
 *   light    .decor-star-*        the pixel star's warm glow on the wall and the board
 *            .decor-neon-*        the neon sign's violet light on the wall and the board
 *   text     .decor-title-block   a real heading (h1 on a page), its subtitle and its numbers
 *   objects  .decor-piece         a room object (decor-assets.ts), the platform's approved console
 *                                 illustration, or the platform's neon sign (neon-sign.tsx)
 *   depth    .decor-footing       a console's contact shadow, along its measured bottom edge
 *            .decor-occlusion     the shade where an object stands close to the wall
 *            .decor-contact       an object's shadow on the wood
 *            .decor-reflect       its faint reflection on the board's top
 *   shelf    WoodBoard            the existing board (open-shelf.tsx), unchanged
 *
 * One component for every page and all 59 platforms. A scene is data: which objects stand at the
 * title's start and end, how tall (in units of 1 px at a 1200 px wide header), how far one moves
 * in front of or behind the one before, and from which header width it is shown. A platform
 * hero reads its console and logo from the existing tables; nothing is per platform.
 */
export type DecorScene = "systems" | "collection" | "explore" | "wishlist" | "platform";

/** A number and its label; the value may stream in (the Wishlist: the real count, under Suspense). */
export type DecorStat = { icon: LucideIcon; value: ReactNode; label: string };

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
  /** Mirrored. */
  flip?: boolean;
};

type SceneSpec = { start: Piece[]; end: Piece[] };

/**
 * The compositions: only the objects that belong to a page, with room left between them. The
 * lamp, the planters, the comics and the box stack are kept as assets but used in no header.
 */
const SCENES: Record<DecorScene, SceneSpec> = {
  // The cards below already show every console: the framed picture and the lit star.
  systems: {
    start: [],
    end: [
      { what: "wall-frame", h: 150, lift: 34, from: 760, z: 1 },
      { what: "pixel-star", h: 100, pull: -40, from: 460, z: 3 },
    ],
  },
  collection: {
    start: [],
    end: [{ what: "wall-frame", h: 146, lift: 38, from: 640, z: 1 }],
  },
  // V4.5: the search panel is below the header (its suggestions must not be clipped), so the header
  // holds only the title: a smaller picture, shown from the same width as My Collection's.
  explore: {
    start: [],
    end: [{ what: "wall-frame", h: 104, lift: 24, from: 640, z: 1 }],
  },
  // The lit star stands for the games still wished for.
  wishlist: {
    start: [{ what: "pixel-star", h: 108, from: 460, z: 2 }],
    end: [],
  },
  // The platform's console on the board; the framed picture and the platform's neon sign on the
  // wall, with the lit star on the board between them.
  platform: {
    start: [{ what: "console", h: 166, z: 4 }],
    end: [
      { what: "wall-frame", h: 96, lift: 66, from: 900, z: 1 },
      { what: "pixel-star", h: 68, pull: -18, from: 900, z: 3 },
      { what: "sign", h: 112, lift: 40, pull: -22, from: 560, z: 2 },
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
  /** One short line under the title (Explore's platform hero: "In the catalog"; the Wishlist: a link to My Collection). */
  subtitle?: ReactNode;
  /** The page's existing numbers, shown as they are. */
  stats?: readonly DecorStat[];
  /** Other existing facts, quiet, after the subtitle (the platform hero: its maker and first year). */
  meta?: string;
  /** A small icon beside the title (My Systems: a controller). */
  icon?: LucideIcon;
  /** The platform, for a platform hero: its console and sign. */
  platform?: string;
  /** The neon sign's variant: B in production (approved V4.1d); the prototype also shows A and C. */
  sign?: NeonVariant;
  /** The page's own controls under the title (Explore: the search form). */
  children?: ReactNode;
  id?: string;
};

type Context = { console: ConsoleKind | null; logo: Sign; signText: string; variant: NeonVariant };

export function DecorativeHeader({ scene, as: Tag = "h2", title, subtitle, stats, meta, icon: Icon, platform, sign = "b", children, id }: DecorHeaderProps) {
  const spec = SCENES[scene];
  const decor = platform ? platformDecor(platform) : null;
  // A platform without a console illustration keeps the rest; one without a logo signs its name.
  const arrange = (pieces: Piece[]) => pieces.filter((p) => p.what !== "console" || Boolean(decor?.console));
  const context: Context = { console: decor?.console ?? null, logo: decor?.logo ?? null, signText: title, variant: sign };

  return (
    <div className="decor-header" data-scene={scene} data-platform={platform}>
      <div aria-hidden="true" className="decor-wall" />
      <div className="decor-stage">
        <DecorSide pieces={arrange(spec.start)} side="start" context={context} />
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
        <DecorSide pieces={arrange(spec.end)} side="end" context={context} />
      </div>
    </div>
  );
}

type Sign = (typeof SYSTEM_LOGOS)[string] | null;

/** One side's objects, decorative only: the title and numbers carry everything they show. */
function DecorSide({ pieces, side, context }: { pieces: Piece[]; side: "start" | "end"; context: Context }) {
  if (pieces.length === 0) return null;
  // The side is shown from the width its first object is; an overlap applies only from the
  // width the object it overlaps is shown, so a hidden object never pulls its neighbour inward.
  const from = pieces.some((p) => !p.from) ? undefined : Math.min(...pieces.map((p) => p.from!));
  return (
    <div aria-hidden="true" className="decor-side" data-side={side} data-from={from}>
      {pieces.map((piece, i) => (
        <DecorPiece key={`${piece.what}-${i}`} piece={piece} after={pieces[i - 1]} context={context} />
      ))}
    </div>
  );
}

/** Units, as a CSS length. */
const u = (n: number) => `calc(${n} * var(--u))`;

/**
 * A console's contact shadow along its measured bottom edge (console-footing.ts): a dark core
 * and a soft penumbra under every part that reaches down to the board (the controller's and the
 * console's front edges), and none under the edges that recede towards the wall.
 */
function ConsoleFooting({ kind }: { kind: ConsoleKind }) {
  const { contour } = CONSOLE_FOOTING[kind];
  const n = contour.length;
  // Polygons over the contiguous runs of the bottom edge lower than `reach` (a share of the height).
  const band = (reach: number, above: number, below: number) =>
    contour
      .reduce<{ x: number; y: number }[][]>((runs, up, i) => {
        if (up === null || up > reach) return [...runs, []];
        runs[runs.length - 1]!.push({ x: ((i + 0.5) / n) * 100, y: 100 - up * 100 });
        return runs;
      }, [[]])
      .filter((run) => run.length > 0)
      .map((run) => {
        const ends = [{ ...run[0]!, x: run[0]!.x - 50 / n }, ...run, { ...run[run.length - 1]!, x: run[run.length - 1]!.x + 50 / n }];
        const top = ends.map((p) => `${p.x.toFixed(2)},${(p.y - above).toFixed(2)}`);
        const bottom = [...ends].reverse().map((p) => `${p.x.toFixed(2)},${(p.y + below).toFixed(2)}`);
        return [...top, ...bottom].join(" ");
      });
  return (
    <>
      <svg className="decor-footing decor-footing-soft" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {band(0.16, 7, 5).map((points) => (
          <polygon key={points} points={points} />
        ))}
      </svg>
      <svg className="decor-footing decor-footing-core" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {band(0.1, 2.5, 1.6).map((points) => (
          <polygon key={points} points={points} />
        ))}
      </svg>
    </>
  );
}

function DecorPiece({ piece, after, context }: { piece: Piece; after?: Piece; context: Context }) {
  const base: Record<string, string | number> = {
    "--z": piece.z ?? 2,
    "--h": u(piece.h),
    "--pull": u(after ? (piece.pull ?? 0) : 0),
    ...(piece.lift ? { "--lift": u(piece.lift) } : {}),
  };
  const place = { "data-from": piece.from, "data-pull-from": after?.from };

  if (piece.what === "sign") {
    const style = { ...base, "--w": u((piece.h * NEON_W) / NEON_H) };
    return (
      <div className="decor-piece decor-piece-sign" data-sign={context.variant} {...place} style={style as CSSProperties}>
        <NeonSign logo={context.logo} text={context.signText} variant={context.variant} />
      </div>
    );
  }

  if (piece.what === "console") {
    const kind = context.console;
    if (!kind) return null;
    const aspect = consoleAspect(kind);
    // The dominant object: a wide console keeps a width it can share the board with, and a
    // handheld stands a little lower than a home console.
    const h = aspect < 1 ? piece.h * 0.86 : Math.min(piece.h, 300 / aspect);
    // Lowered by its own measured transparent padding, so its lowest edge meets the board.
    const style = { ...base, "--h": u(h), "--w": u(h * aspect), "--pad": CONSOLE_FOOTING[kind].pad };
    return (
      <div className="decor-piece decor-piece-stand" data-console="" {...place} style={style as CSSProperties}>
        <span className="decor-occlusion" />
        <ConsoleFooting kind={kind} />
        <ConsoleArt kind={kind} sizes="330px" className="decor-art" />
        <span className="decor-reflect">
          <span className="decor-reflect-image">
            <ConsoleArt kind={kind} sizes="330px" className="decor-art" />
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
