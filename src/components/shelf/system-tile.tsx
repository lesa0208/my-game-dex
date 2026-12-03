import type { ConsoleKind } from "@/features/shelf/browse";

import { GlossySystemTile } from "./glossy-system-tile";

/**
 * A system's display case on the Systems shelf: its name, console and count, drawn as the
 * shared glossy acrylic card (V1.2). `console` is null for a system without console art; a
 * muted controller stands in for it. `empty` invites the collector to start the shelf.
 */
export function SystemTile({
  href,
  platform,
  shortName,
  maker,
  console: consoleKind,
  accent,
  count,
  fullName,
  empty = false,
}: {
  href: string;
  /** The platform slug, which picks the system's logo. */
  platform: string;
  shortName: string;
  maker: string | null;
  console: ConsoleKind | null;
  accent: [string, string];
  /** What the badge says: "32 games", "5 copies". */
  count: string;
  /**
   * The system's full name ("Game Boy" for "GB"), read after the visible text. The link's
   * accessible name is its visible text plus this, so it always contains what is shown (WCAG
   * 2.5.3, label in name): someone saying "GB" to voice control finds it.
   */
  fullName: string;
  empty?: boolean;
}) {
  return (
    <GlossySystemTile
      href={href}
      platform={platform}
      shortName={shortName}
      maker={maker}
      console={consoleKind}
      accent={accent}
      count={count}
      fullName={fullName}
      empty={empty}
    />
  );
}
