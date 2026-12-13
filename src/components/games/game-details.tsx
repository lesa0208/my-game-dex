import { Disc3, Info } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { ConsoleArt } from "@/components/shelf/console-art";
import { Skeleton } from "@/components/ui/skeleton";
import { editionCountLabel, NO_VERIFIED_RELEASE, regionLabel } from "@/features/catalog/format";
import type { PickerRelease } from "@/features/catalog/types";
import { editionKey, fastAddHref } from "@/features/collection/fast-add";
import { approvedReleaseImageFor } from "@/features/media/registry";
import { consoleFor, type gameOverview, releaseMedia } from "@/features/shelf/copies";

import { EditionsFilter } from "./editions-filter";
import { editionLabel } from "./game-showcase";
import { type EditionContext, EditionCard } from "./release-card";

import "./game-editions.css";

// A game's page, as the catalog records it: each of its physical releases (the hero is
// in game-showcase.tsx). Public and cached: nothing here reads the session. Only what the
// catalog records is shown; a missing detail is left out, never filled in.

type Overview = ReturnType<typeof gameOverview>;
type Platform = Overview["groups"][number]["platform"];

/** Regions in a fixed order: North America, Europe, Japan, Korea, China, then unknown. */
const REGION_ORDER = ["ntsc-uc", "pal", "ntsc-j", "ntsc-k", "ntsc-c", "unknown"];
const regionRank = (code: string) => {
  const i = REGION_ORDER.indexOf(code);
  return i < 0 ? 99 : i;
};

/**
 * V5.4 Editions (the approved V5.2b design), Physical Releases 2.0 underneath: every published
 * release of the game, each its own card, never merged, grouped platform → region → edition.
 *
 * - The hero's platform first, then the catalog's platform order.
 * - A platform with two or more editions has its own section; so does the hero's platform, and
 *   any platform when fewer than two would share. Platforms with one edition each share one
 *   "Other platforms" section, each card naming its platform.
 * - Inside a platform, a region gets its own row only when two or more of its editions share it;
 *   the others stay in one grid, each card naming its region. A platform with one region names it
 *   once, in its heading.
 * - Everything is expanded, on every width. Filters (platform, region) only hide what doesn't
 *   match, and never touch the hero or the address.
 *
 * A card's add link opens the add steps with platform, region, edition and release chosen.
 */
export function PhysicalReleases({
  slug,
  overview,
  current,
  renderAction,
  renderOwned,
  renderPlatformNote,
  emptyAction,
}: {
  slug: string;
  overview: Overview;
  /** The hero's platform and edition: that platform's section comes first, that edition's card is marked. */
  current?: { platform: string | null; release: string | null };
  renderAction?: (release: PickerRelease) => ReactNode;
  /** The collector's copies of a release (streamed on its own; empty for a visitor). */
  renderOwned?: (release: PickerRelease) => ReactNode;
  /** Under a platform's heading: the collector's copies on it whose release isn't identified. */
  renderPlatformNote?: (platform: { slug: string; name: string; shortName: string }) => ReactNode;
  /** With no verified release: how the viewer can still add their copy (streamed on its own). */
  emptyAction?: ReactNode;
}) {
  const hero = current ?? { platform: null, release: null };
  const releases = overview.groups.flatMap((g) => g.releases);
  const images = new Map(releases.map((r) => [r.id, approvedReleaseImageFor({ game: slug, platform: r.platform.slug, release: r.id })] as const));
  const unpictured = [...images.values()].some((image) => image === null);

  const order = overview.groups.map((g) => g.platform.slug);
  const platformRank = (p: string) => (p === hero.platform ? -1 : order.indexOf(p));
  const byPlatform = [...overview.groups]
    .sort((a, b) => platformRank(a.platform.slug) - platformRank(b.platform.slug))
    .map(({ platform, releases: list }) => {
      const sorted = [...list].sort((a, b) => regionRank(a.region.code) - regionRank(b.region.code));
      const regions = [...new Map(sorted.map((r) => [r.region.code, r.region])).values()].map((region) => ({ region, list: sorted.filter((r) => r.region.code === region.code) }));
      return { platform, list: sorted, regions };
    });
  // A shared group only pays off from two single-edition platforms; the hero's platform always keeps its own.
  const singleCount = byPlatform.filter((p) => p.list.length === 1 && p.platform.slug !== hero.platform).length;
  const own = (p: (typeof byPlatform)[number]) => p.list.length > 1 || p.platform.slug === hero.platform || singleCount < 2;
  const groups = byPlatform.filter(own);
  const singles = byPlatform.filter((p) => !own(p));

  const regionOptions = [...new Map(releases.map((r) => [r.region.code, r.region])).values()].sort((a, b) => regionRank(a.code) - regionRank(b.code)).map((r) => ({ value: r.code, label: regionLabel(r) }));
  const platformOptions = byPlatform.map((p) => ({ value: p.platform.slug, label: p.platform.shortName }));
  const items = releases.map((r) => ({ id: r.id, platform: r.platform.slug, region: r.region.code }));

  const card = (release: PickerRelease, heading: "h4" | "h5", show: EditionContext) => {
    const media = releaseMedia(release);
    return (
      <li key={release.id} className="min-w-0" data-ed-item="" data-platform={release.platform.slug} data-region={release.region.code}>
        <EditionCard
          release={release}
          image={images.get(release.id) ?? null}
          label={images.get(release.id) ? null : editionLabel(slug, release, media)}
          addHref={`${fastAddHref(slug, { platform: release.platform.slug, region: release.region.code, edition: editionKey(release.edition), release: release.id })}#choose-release`}
          heading={heading}
          show={show}
          current={hero}
          owned={renderOwned?.(release)}
          action={renderAction?.(release)}
        />
      </li>
    );
  };
  const note = (platform: Platform) =>
    renderPlatformNote ? (
      <div key={`note-${platform.slug}`} className="ged-note empty:hidden" data-ed-note="" data-platform={platform.slug}>
        {renderPlatformNote(platform)}
      </div>
    ) : null;

  return (
    <section aria-labelledby="physical-releases" className="ged" data-physical-releases="" data-editions={releases.length}>
      <div className="ged-head">
        {/* UX-2: "Editions", a collector's word for the catalog's published physical releases. */}
        <h2 id="physical-releases" className="ged-title">
          Editions
        </h2>
        {/* Said once: when there's none, the paragraph below says so. */}
        {overview.releaseCount ? (
          <p className="ged-summary">
            {editionCountLabel(overview.releaseCount)} · {byPlatform.length} {byPlatform.length === 1 ? "platform" : "platforms"} · {regionOptions.length} {regionOptions.length === 1 ? "region" : "regions"}
          </p>
        ) : null}
      </div>
      {overview.groups.length === 0 ? (
        // Said briefly, once: no release is verified yet, and a copy can still be added.
        <div className="mt-4 flex flex-col items-start gap-4 rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 sm:flex-row sm:items-center sm:p-5" data-releases-empty="">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary-text">
            <Disc3 className="size-5" />
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium text-foreground">{NO_VERIFIED_RELEASE}</p>
            <p className="mt-0.5 text-muted-foreground">You can still add your copy. It&apos;s kept without a specific release.</p>
          </div>
          {emptyAction ? <div className="shrink-0 empty:hidden">{emptyAction}</div> : null}
        </div>
      ) : (
        <>
          {/* Said once for the whole tab, not on every card. */}
          {unpictured ? (
            // Optional: one short line, opened only by whoever wants to know, so it never pushes the cards down.
            <details className="group ged-media-note" data-releases-media-note="">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring sm:min-h-8 [&::-webkit-details-marker]:hidden">
                <Info aria-hidden="true" className="size-4 shrink-0" />
                Why some labels are blank
              </summary>
              <p className="mt-1 max-w-prose rounded-lg border border-white/[0.07] bg-black/15 px-3 py-2 leading-relaxed" data-releases-media-note-text="">
                Without an approved photo of the exact release, its cartridge or case is drawn plain: the right shape for its system and region, with a blank label. No title, artwork or cover image is added, so nothing is shown that the catalog hasn&apos;t recorded.
              </p>
            </details>
          ) : null}
          <EditionsFilter items={items} platforms={platformOptions} regions={regionOptions}>
            <div className="ged-sections">
              {groups.map(({ platform, list, regions }) => {
                const kind = consoleFor(platform.slug);
                const one = regions.length === 1;
                // Region rows only for regions with two or more editions; the rest share one grid, each card naming its region.
                const rows = one ? [] : regions.filter((r) => r.list.length > 1);
                const loose = regions.filter((r) => r.list.length === 1).map((r) => r.list[0]);
                return (
                  <section
                    key={platform.slug}
                    aria-labelledby={`releases-${platform.slug}`}
                    className="ged-platform"
                    data-release-group={platform.slug}
                    data-ed-group=""
                    data-rows={rows.length ? "" : undefined}
                    data-current-platform={platform.slug === hero.platform ? "" : undefined}
                    style={{ "--n": Math.min(list.length, 3) } as CSSProperties}
                  >
                    <h3 id={`releases-${platform.slug}`} className="ged-platform-title">
                      {kind ? <ConsoleArt kind={kind} sizes="40px" className="ged-platform-art" /> : null}
                      <span className="ged-platform-name">{platform.name}</span>
                      <span className="ged-platform-count">
                        {editionCountLabel(list.length)}
                        {one ? ` · ${regionLabel(regions[0].region)}` : ` · ${regions.length} regions`}
                      </span>
                    </h3>
                    {note(platform)}
                    {!rows.length ? (
                      <ul className="ged-grid">{list.map((r) => card(r, "h4", { platform: false, region: !one }))}</ul>
                    ) : (
                      <>
                        {rows.map(({ region, list: inRegion }) => (
                          <div key={region.code} className="ged-region" data-ed-group="" data-ed-region={region.code}>
                            <h4 className="ged-region-label">
                              {regionLabel(region)}
                              <span className="sr-only">, {platform.shortName}</span>
                              <span className="ged-region-count">
                                <span className="sr-only">, </span>
                                {editionCountLabel(inRegion.length)}
                              </span>
                            </h4>
                            <ul className="ged-grid">{inRegion.map((r) => card(r, "h5", { platform: false, region: false }))}</ul>
                          </div>
                        ))}
                        {loose.length ? (
                          <div className="ged-region" data-ed-group="" data-ed-region="other">
                            <h4 className="ged-region-label">
                              Other regions<span className="sr-only">, {platform.shortName}</span>
                            </h4>
                            <ul className="ged-grid">{loose.map((r) => card(r, "h5", { platform: false, region: true }))}</ul>
                          </div>
                        ) : null}
                      </>
                    )}
                  </section>
                );
              })}
              {singles.length ? (
                <section aria-labelledby="releases-other-platforms" className="ged-platform ged-singles" data-release-group="other" data-ed-group="">
                  <h3 id="releases-other-platforms" className="ged-platform-title">
                    <span className="ged-platform-name">{groups.length ? "Other platforms" : "Platforms"}</span>
                    <span className="ged-platform-count">one edition each</span>
                  </h3>
                  {singles.map(({ platform }) => note(platform))}
                  <ul className="ged-grid">{singles.map(({ list }) => card(list[0], "h4", { platform: true, region: true }))}</ul>
                </section>
              ) : null}
            </div>
          </EditionsFilter>
        </>
      )}
    </section>
  );
}

export function GameDetailsSkeleton() {
  return (
    // The page's shape without a sidebar: the hero, the tab row, then Overview's content.
    <div aria-hidden="true" className="flex flex-col gap-6">
      <Skeleton className="h-80 w-full rounded-3xl" />
      <Skeleton className="h-12 w-full max-w-md rounded-lg" />
      <Skeleton className="h-56 w-full rounded-2xl" />
    </div>
  );
}
