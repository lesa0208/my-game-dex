import { Gamepad2, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import type { ConsoleKind } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

import { ConsoleArt, consoleAspect } from "./console-art";
import { accentTheme, glossyStyle, THEMES } from "./glossy-themes";
import { SYSTEM_LOGOS } from "./system-logos";
import { GenericWordmark } from "./system-wordmarks";

/**
 * V1.4: a logo's width on the card, in container units, so every logo covers about the same
 * area whatever its shape: a wide wordmark and a stacked emblem carry the same weight, within
 * the logo box (44 × 17 cqw), then 10% smaller (the product owner's V1.3 review).
 */
const LOGO_SCALE = 0.9;

function logoWidth({ width, height }: { width: number; height: number }) {
  const ratio = width / height;
  return (LOGO_SCALE * Math.min(44, Math.sqrt(360 * ratio), 17 * ratio)).toFixed(2);
}

/**
 * V1.2: a system tile as a polished acrylic plaque, shared by every system. The material is
 * the same for all; each system's colours and console placement come from glossy-themes.ts,
 * its real logo from system-logos.ts (V1.4; a system without one keeps a text wordmark), and
 * a system without console art keeps the fallback controller, in its tile accent. Each visual layer is its own element (globals.css,
 * "the glossy acrylic system card"), so it can be tuned on its own.
 */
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
              className="glossy-logo-image"
              style={{ width: `${logoWidth(logo.src)}cqw` }}
            />
          ) : (
            <GenericWordmark maker={maker} shortName={shortName} accentLight={accent[1]} />
          )}
        </span>
        <span aria-hidden="true" data-layer="gloss" className="glossy-layer glossy-gloss" />
        {empty ? (
          <span data-layer="counter" className="glossy-counter glossy-counter-empty">
            <Plus aria-hidden="true" className="glossy-counter-icon" />
            Start this shelf
          </span>
        ) : (
          <span data-layer="counter" className="glossy-counter">
            <Gamepad2 aria-hidden="true" className="glossy-counter-icon" />
            {count}
          </span>
        )}
        {also.length ? <span className="sr-only">, {also.join(", ")}</span> : null}
      </span>
      <span aria-hidden="true" data-layer="frame" className="glossy-frame" />
    </Link>
  );
}
