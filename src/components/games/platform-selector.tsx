import Link from "next/link";

import { ConsoleArt } from "@/components/shelf/console-art";
import { consoleFor } from "@/features/shelf/copies";

import { type MenuPlatform, PlatformMenu } from "./platform-menu";

type Platform = { slug: string; name: string; shortName: string };

/** Up to this many characters a platform's name takes at most two lines beside the model at 320px. */
const LONG_NAME = 20;

/** The page's address on a platform: the game page's own parameter, no release (UX-2). */
export function platformHref(slug: string, platform: string) {
  return `/games/${slug}?platform=${encodeURIComponent(platform)}`;
}

/**
 * V5.3: the compact platform selector. The selected platform always shows, with its console art;
 * a few others beside it as chips; with more than two platforms, one disclosure ("All N") lists
 * every platform, so a game on fifteen systems keeps a one-line selector. On a phone only the
 * selected chip and the disclosure stay (with two platforms, both chips). Links, so each platform
 * is an address (?platform=<slug>) and the back button works.
 */
export function PlatformSelector({
  slug,
  title,
  platforms,
  current,
  editions,
  max = 3,
}: {
  slug: string;
  title: string;
  platforms: readonly Platform[];
  current: Platform | null;
  /** The number of published editions on each platform. */
  editions: (platform: string) => number;
  max?: number;
}) {
  if (platforms.length <= 1) {
    const kind = current ? consoleFor(current.slug) : null;
    return current ? (
      <p className="gs-platform-single" data-platform-label="">
        {kind ? <ConsoleArt kind={kind} sizes="48px" className="gs-platform-icon" /> : null}
        {/* On the narrowest phones a long name ("Super Nintendo Entertainment System") would take three lines
            beside the model: the catalog's short name shows there (as on the chips), the full name still read. */}
        {current.name.length <= LONG_NAME ? (
          current.name
        ) : (
          <>
            <span data-platform-full="">{current.name}</span>
            <span aria-hidden="true" data-platform-short="" title={current.name}>
              {current.shortName}
            </span>
          </>
        )}
      </p>
    ) : null;
  }
  let shown = platforms.slice(0, max);
  if (current && !shown.some((p) => p.slug === current.slug)) shown = [...shown.slice(0, max - 1), current];
  const menu: MenuPlatform[] = platforms.map((p) => ({ slug: p.slug, name: p.name, href: platformHref(slug, p.slug), editions: editions(p.slug), current: p.slug === current?.slug }));
  let rank = 1;
  return (
    <nav aria-label="Game platform" className="gs-platforms" data-platform-count={platforms.length}>
      <ul className="gs-platform-chips">
        {shown.map((p) => {
          const active = p.slug === current?.slug;
          const kind = consoleFor(p.slug);
          const r = active ? 0 : rank++;
          return (
            <li key={p.slug} data-rank={r} className="gs-platform-chip-item">
              <Link href={platformHref(slug, p.slug)} scroll={false} aria-current={active ? "true" : undefined} title={p.name} className="gs-platform-chip" data-active={active ? "" : undefined}>
                {kind ? <ConsoleArt kind={kind} sizes="40px" className="gs-platform-icon" /> : null}
                <span aria-hidden="true" data-platform-short="">{p.shortName}</span>
                <span className="sr-only">{p.name}</span>
              </Link>
            </li>
          );
        })}
        {platforms.length > 2 ? (
          <li className="gs-platform-chip-item" data-rank="menu">
            <PlatformMenu platforms={menu} title={title} />
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
