import type { ComponentProps, ReactNode } from "react";

import type { ConsoleKind } from "@/features/shelf/browse";

import { accentTheme, THEMES } from "./glossy-themes";
import { OpenShelfBay, OpenSystemsShelf } from "./open-shelf";

/**
 * V2.2: the Systems display, shared by every full-size system shelf (Home's My Systems,
 * /collection/systems, Explore's Browse by System and the Systems preview). The open shelf
 * environment (open-shelf.tsx) with one bay per system card: one, two or three cards to a board,
 * and a light only over a card, never over an empty place in a partial row.
 *
 * `SystemsShelf` passes its other props (data attributes, labels) to the list, so each page keeps
 * its own hooks; each `SystemBay` holds one `SystemTile`.
 */
export function SystemsShelf({ children, className, heading, ...list }: ComponentProps<"ul"> & { heading?: ReactNode }) {
  return (
    <OpenSystemsShelf className={className} heading={heading} list={list}>
      {children}
    </OpenSystemsShelf>
  );
}

/** One system card's bay. `console` and `accent` are the card's own, for its glow on the wood. */
export function SystemBay({
  console: consoleKind,
  accent,
  className,
  children,
}: {
  console: ConsoleKind | null;
  accent: [string, string];
  className?: string;
  children: ReactNode;
}) {
  const glow = (consoleKind ? THEMES[consoleKind] : accentTheme(accent)).glow;
  return (
    <OpenShelfBay glow={glow} className={className}>
      {children}
    </OpenShelfBay>
  );
}
