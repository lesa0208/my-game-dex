import { Gamepad2, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import type { ConsoleKind } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

import { ConsoleArt, consoleAspect } from "./console-art";
import { counterEm } from "./counter-fit";
import { accentTheme, glossyStyle, THEMES } from "./glossy-themes";
import { LOGO_LIFT, logoWidth } from "./logo-sizing";
import { SYSTEM_LOGOS } from "./system-logos";
import { GenericWordmark } from "./system-wordmarks";

/**
 * V1.2: a system tile as a polished acrylic plaque, shared by every system. The material is
 * the same for all; each system's colours and console placement come from glossy-themes.ts,
 * its real logo from system-logos.ts (V1.4; a system without one keeps a text wordmark), and
 * a system without console art keeps the fallback controller, in its tile accent. Each visual layer is its own element (globals.css,
 * "the glossy acrylic system card"), so it can be tuned on its own.
 */
const EMPTY_LABEL = "Start this shelf";

export function GlossySystemTile({
  href,
  platform,
  shortName,
  maker,
  console: consoleKind,
  accent,
  count,
  fullName,
  empty,
}: {
  href: string;
  platform: string;
  shortName: string;
  maker: string | null;
  console: ConsoleKind | null;
  accent: [string, string];
  count: string;
  fullName: string;
  empty: boolean;
}) {
  const logo = SYSTEM_LOGOS[platform];
  const words = logo ? logo.words : [maker, shortName].filter(Boolean).join(" ");
  // The mark is read first; the short and full names follow unless the mark already says
  // them, so voice control finds the card by any of them.
  const also = [shortName, fullName].filter(
    (name, i, all) => !words.toLowerCase().includes(name.toLowerCase()) && all.findIndex((n) => n.toLowerCase() === name.toLowerCase()) === i,
  );
  const theme = consoleKind ? THEMES[consoleKind] : accentTheme(accent);
  const label = empty ? EMPTY_LABEL : count;
  const fit = counterEm(label);
  // V1.5: the count's width in em, for the counter's CSS to fit it beside the console.
  const counterStyle = { "--count-line": fit.line.toFixed(2), "--count-part": fit.part.toFixed(2) } as React.CSSProperties;
  return (
    <Link
      href={href}
      className={cn("glossy-tile", empty && "glossy-empty")}
      style={glossyStyle(theme, consoleKind, consoleKind ? consoleAspect(consoleKind) : null)}
      data-glossy-tile={consoleKind ?? "fallback"}
    >
      <span aria-hidden="true" className="glossy-edge-glow" />
      <span className="glossy-panel">
        <span aria-hidden="true" data-layer="background" className="glossy-layer glossy-background" />
        <span aria-hidden="true" data-layer="stripes" className="glossy-layer glossy-stripes" />
        <span aria-hidden="true" data-layer="floor" className="glossy-layer glossy-floor" />
        {consoleKind ? (
          <>
            <span aria-hidden="true" data-layer="console-shadow" className="glossy-console-shadow" />
            <ConsoleArt
              kind={consoleKind}
              sizes="(min-width: 1280px) 240px, (min-width: 640px) 28vw, 56vw"
              style={{ aspectRatio: consoleAspect(consoleKind) }}
              className="glossy-console"
            />
          </>
        ) : (
          <Gamepad2 aria-hidden="true" strokeWidth={1.25} data-layer="console" className="glossy-fallback-icon" />
        )}
        <span data-layer="logo" className="glossy-logo">
          {logo ? (
            <Image
              src={logo.src}
              alt={words}
              sizes="(min-width: 1280px) 180px, (min-width: 640px) 20vw, 42vw"
              className={cn("glossy-logo-image", LOGO_LIFT.has(platform) && "glossy-logo-lift")}
              style={{ width: `${logoWidth(platform, logo.src)}cqw` }}
            />
          ) : (
            <GenericWordmark maker={maker} shortName={shortName} accentLight={accent[1]} />
          )}
        </span>
        <span aria-hidden="true" data-layer="gloss" className="glossy-layer glossy-gloss" />
        {empty ? (
          <span data-layer="counter" className="glossy-counter glossy-counter-empty" style={counterStyle}>
            <Plus aria-hidden="true" className="glossy-counter-icon" />
            <span className="glossy-counter-text">
              <span className="glossy-counter-part">{EMPTY_LABEL}</span>
            </span>
          </span>
        ) : (
          <span data-layer="counter" className="glossy-counter" style={counterStyle}>
            <Gamepad2 aria-hidden="true" className="glossy-counter-icon" />
            {/* V1.5: "1,308 games · 1,500 copies" in parts, so a count too long for the card's
                room (COUNTER_ROOM) wraps to a second line instead of reaching the console. */}
            <span className="glossy-counter-text">
              {fit.parts.map((part, i) => (
                <span key={i} className="glossy-counter-part">
                  {i > 0 ? <span className="sr-only"> · </span> : null}
                  {part}
                </span>
              ))}
            </span>
          </span>
        )}
        {also.length ? <span className="sr-only">, {also.join(", ")}</span> : null}
      </span>
      <span aria-hidden="true" data-layer="frame" className="glossy-frame" />
    </Link>
  );
}
