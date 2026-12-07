import Image, { type StaticImageData } from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { ConsoleArt, consoleAspect } from "@/components/shelf/console-art";
import { GameMedia } from "@/components/shelf/game-media";
import { accentTheme, THEMES } from "@/components/shelf/glossy-themes";
import { shelfShape } from "@/components/shelf/media-shells";
import { OpenShelfWall, WoodBoard } from "@/components/shelf/open-shelf";
import { SYSTEM_LOGOS } from "@/components/shelf/system-logos";
import type { ConsoleKind, MediaKind } from "@/features/shelf/browse";
import { systemAccent } from "@/features/shelf/collection";
import { consoleFor, shelfFrame } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

/**
 * V4.1 prototype: decorative headers, objects standing on the top board of the V2 open shelf.
 * Every part is its own layer (globals.css, "V4 decorative headers"), so it can be placed,
 * resized, hidden on narrow screens or replaced on its own:
 *
 *   light    .decor-wash        the warm light from above on the wall
 *            .decor-backlight   the coloured light behind the title (the platform's glow, else violet)
 *   title    .decor-title       a real heading (h1 or h2): its text, or the platform's logo with the
 *                               name as text; drawn as freestanding letters (concept A), inside an
 *                               illuminated sign (B), or between objects (C)
 *   objects  .decor-object      the approved console illustration, the platform's blank shells (D15)
 *   contact  .decor-contact     each object's shadow on the wood
 *            .decor-reflect     its faint reflection on the board's top, clipped to the board
 *   shelf    WoodBoard          the existing board (open-shelf.tsx), unchanged
 *
 * One component for every page and all 59 platforms: a platform header reads the platform's
 * logo, console and representative shell from the existing tables; nothing is per platform.
 */
export type DecorConcept = "lettering" | "sign" | "display";

export type DecorObject =
  | { kind: "console"; console: ConsoleKind }
  /** Blank shells of the platform's representative model (never a label: D15). */
  | { kind: "media"; media: readonly MediaKind[] };

export type DecorHeaderProps = {
  concept: DecorConcept;
  /** The heading level: h1 on a page, h2 in this prototype. */
  as?: "h1" | "h2" | "h3";
  /** The heading's text, always: the accessible name even where the logo is drawn. */
  title: string;
  /** One short line: the page's or the shelf's summary. */
  subtitle?: string;
  /** A platform header: its logo, console and shell come from the existing tables. */
  platform?: string;
  /** Concept C's objects at the title's sides (a platform header derives its own). */
  start?: readonly DecorObject[];
  end?: readonly DecorObject[];
  id?: string;
};

const VIOLET = "167 139 250";

/** What a platform header draws: its logo, console, representative shell and light colour. */
export function platformDecor(platform: string) {
  const logo = Object.hasOwn(SYSTEM_LOGOS, platform) ? SYSTEM_LOGOS[platform]! : null;
  const console = consoleFor(platform);
  const shell = shelfFrame(platform);
  const glow = console ? THEMES[console].glow : accentTheme(systemAccent(platform)).glow;
  return { logo, console, shell, glow };
}

export function DecorativeHeader({ concept, as = "h2", title, subtitle, platform, start, end, id }: DecorHeaderProps) {
  const decor = platform ? platformDecor(platform) : null;
  const logo = decor?.logo ?? null;
  const glow = decor?.glow ?? VIOLET;
  // Concept C: a platform header stands its console at the start and its blank shells at the end.
  const startObjects = start ?? (decor?.console ? [{ kind: "console", console: decor.console } as const] : []);
  const endObjects = end ?? (decor?.shell ? [{ kind: "media", media: [decor.shell, decor.shell] } as const] : []);
  const display = concept === "display";

  return (
    <div className="decor-header" data-concept={concept} data-platform={platform} style={{ "--decor-glow": glow } as CSSProperties}>
      <div aria-hidden="true" className="decor-wash" />
      <div className="decor-stage">
        {display ? <DecorObjects objects={startObjects} side="start" /> : null}
        <div className="decor-title-block">
          <div aria-hidden="true" className="decor-backlight" />
          {concept === "sign" ? (
            <DecorSign as={as} id={id} title={title} subtitle={subtitle} logo={logo} />
          ) : (
            <>
              {subtitle ? <p className="decor-subtitle">{subtitle}</p> : null}
              <DecorTitle as={as} id={id} title={title} logo={logo} />
            </>
          )}
        </div>
        {display ? <DecorObjects objects={endObjects} side="end" /> : null}
      </div>
    </div>
  );
}

/** Concepts A and C: freestanding letters (or the logo as a cut-out) on the board. */
function DecorTitle({ as: Tag, id, title, logo }: { as: "h1" | "h2" | "h3"; id?: string; title: string; logo: { src: StaticImageData; words: string } | null }) {
  if (logo) {
    return (
      <Tag id={id} className="decor-title decor-title-logo">
        <span className="sr-only">{title}</span>
        <span aria-hidden="true" className="decor-cutout">
          <Image src={logo.src} alt="" className="decor-cutout-face" sizes="360px" />
        </span>
        <Reflection>
          <Image src={logo.src} alt="" className="decor-cutout-face" sizes="360px" />
        </Reflection>
        <span aria-hidden="true" className="decor-contact" />
      </Tag>
    );
  }
  return (
    <Tag id={id} className="decor-title decor-title-letters">
      <span aria-hidden="true" className="decor-letters-halo">
        {title}
      </span>
      <span aria-hidden="true" className="decor-letters-depth">
        {title}
      </span>
      <span className="decor-letters-face">{title}</span>
      <Reflection>
        <span className="decor-letters-face">{title}</span>
      </Reflection>
      <span aria-hidden="true" className="decor-contact" />
    </Tag>
  );
}

/** Concept B: an illuminated collector's sign standing on the board: dark glass, a neon outline, lit letters. */
function DecorSign({
  as: Tag,
  id,
  title,
  subtitle,
  logo,
}: {
  as: "h1" | "h2" | "h3";
  id?: string;
  title: string;
  subtitle?: string;
  logo: { src: StaticImageData; words: string } | null;
}) {
  return (
    <div className="decor-sign-wrap">
      <div aria-hidden="true" className="decor-sign-spill" />
      <div className="decor-sign">
        <span aria-hidden="true" className="decor-sign-tube" />
        <span aria-hidden="true" className="decor-sign-glass" />
        <Tag id={id} className={cn("decor-sign-title", logo && "decor-sign-title-logo")}>
          {logo ? (
            <>
              <span className="sr-only">{title}</span>
              <Image src={logo.src} alt="" aria-hidden="true" className="decor-sign-logo" sizes="320px" />
            </>
          ) : (
            title
          )}
        </Tag>
        {subtitle ? <p className="decor-sign-subtitle">{subtitle}</p> : null}
      </div>
      <span aria-hidden="true" className="decor-sign-feet" />
      <span aria-hidden="true" className="decor-sign-pool" />
      <span aria-hidden="true" className="decor-contact" />
    </div>
  );
}

/** The faint mirror image on the board's top, clipped to it. */
function Reflection({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="decor-reflect">
      <span className="decor-reflect-image">{children}</span>
    </span>
  );
}

/** Concept C's objects: each stands on the board at its real relative size, with its shadow and reflection. */
function DecorObjects({ objects, side }: { objects: readonly DecorObject[]; side: "start" | "end" }) {
  if (objects.length === 0) return null;
  return (
    <div aria-hidden="true" className="decor-objects" data-side={side}>
      {objects.map((object, i) =>
        object.kind === "console" ? (
          <div key={i} className="decor-object decor-object-console" style={{ "--object-aspect": consoleAspect(object.console) } as CSSProperties}>
            <ConsoleArt kind={object.console} sizes="240px" className="decor-object-art" />
            <span className="decor-reflect">
              <span className="decor-reflect-image">
                <ConsoleArt kind={object.console} sizes="240px" className="decor-object-art" />
              </span>
            </span>
            <span className="decor-contact" />
          </div>
        ) : (
          <div key={i} className="decor-object decor-object-media">
            {object.media.map((kind, j) => {
              const shape = shelfShape(kind);
              return (
                <div key={j} className="decor-shell" style={{ "--shell-w": shape.height * shape.aspect } as CSSProperties}>
                  <GameMedia media={{ kind, region: "NTSC-U" }} seed={`decor-${kind}-${j}`} title="" systemLabel="" blank sizes="90px" />
                </div>
              );
            })}
            <span className="decor-contact" />
          </div>
        ),
      )}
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
