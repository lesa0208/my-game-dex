import { Gamepad2, Plus } from "lucide-react";
import Link from "next/link";

import type { ConsoleKind } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

import { ConsoleArt, consoleAspect } from "./console-art";
import { SnesWordmark } from "./snes-wordmark";

/**
 * V1.1: the systems drawn as a glossy acrylic card while the design is reviewed (SNES only),
 * with their logo and the words it reads as.
 */
const GLOSSY: Partial<Record<ConsoleKind, { Logo: () => React.ReactNode; words: string }>> = {
  snes: { Logo: SnesWordmark, words: "Super Nintendo Entertainment System" },
};

export function isGlossy(kind: ConsoleKind | null): kind is ConsoleKind {
  return kind !== null && kind in GLOSSY;
}

/**
 * V1.1 prototype: a system tile as a polished acrylic plaque. The same link, count and
 * accessible name as SystemTile; only the drawing differs. Each visual layer is its own
 * element (see globals.css, “V1.1: the glossy acrylic system card”), so it can be tuned on its own.
 */
export function GlossySystemTile({
  href,
  shortName,
  console: consoleKind,
  count,
  fullName,
  empty,
}: {
  href: string;
  shortName: string;
  console: ConsoleKind;
  count: string;
  fullName: string;
  empty: boolean;
}) {
  const { Logo, words } = GLOSSY[consoleKind]!;
  // The wordmark is read first; the short name ("SNES") and, if it differs, the full name
  // follow, so voice control finds the card by any of them.
  const also = [shortName, fullName].filter(
    (name, i, all) => name.toLowerCase() !== words.toLowerCase() && all.findIndex((n) => n.toLowerCase() === name.toLowerCase()) === i,
  );
  return (
    <Link href={href} className={cn("glossy-tile", empty && "glossy-empty")} data-glossy-tile={consoleKind}>
      <span aria-hidden="true" className="glossy-edge-glow" />
      <span className="glossy-panel">
        <span aria-hidden="true" data-layer="background" className="glossy-layer glossy-background" />
        <span aria-hidden="true" data-layer="stripes" className="glossy-layer glossy-stripes" />
        <span aria-hidden="true" data-layer="floor" className="glossy-layer glossy-floor" />
        <span aria-hidden="true" data-layer="console-shadow" className="glossy-console-shadow" />
        <ConsoleArt
          kind={consoleKind}
          sizes="(min-width: 1280px) 240px, (min-width: 640px) 28vw, 56vw"
          style={{ aspectRatio: consoleAspect(consoleKind) }}
          className="glossy-console"
        />
        <span data-layer="logo" className="glossy-logo">
          <Logo />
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
