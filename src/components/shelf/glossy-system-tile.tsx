import { Gamepad2, Plus } from "lucide-react";
import Link from "next/link";

import type { ConsoleKind } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

import { ConsoleArt, consoleAspect } from "./console-art";
import { accentTheme, glossyStyle, THEMES } from "./glossy-themes";
import { GenericWordmark, WORDMARKS } from "./system-wordmarks";

/**
 * V1.2: a system tile as a polished acrylic plaque, shared by every system. The material is
 * the same for all; each system's colours, wordmark and console placement come from
 * glossy-themes.ts and system-wordmarks.tsx, and a system without console art keeps the
 * fallback controller, in its tile accent. Each visual layer is its own element (globals.css,
 * "the glossy acrylic system card"), so it can be tuned on its own.
 */
export function GlossySystemTile({
  href,
  shortName,
  maker,
  console: consoleKind,
  accent,
  count,
  fullName,
  empty,
}: {
  href: string;
  shortName: string;
  maker: string | null;
  console: ConsoleKind | null;
  accent: [string, string];
  count: string;
  fullName: string;
  empty: boolean;
}) {
  const mark = consoleKind ? (WORDMARKS[consoleKind] ?? null) : null;
  const words = mark ? mark.words : [maker, shortName].filter(Boolean).join(" ");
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
          {mark ? <mark.Mark /> : <GenericWordmark maker={maker} shortName={shortName} accentLight={accent[1]} />}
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
