import "server-only";

import { gameCredits } from "@/features/catalog/credits";
import { getPlatformYears } from "@/features/catalog/discover";
import { coverFitsPlatform } from "@/features/catalog/provider-images";
import { getProviderMetadata } from "@/features/catalog/provider-metadata";
import { getGameSummary, getReleasePicker } from "@/features/catalog/queries";
import type { PickerRelease } from "@/features/catalog/types";
import { getWikidataFacts } from "@/features/catalog/wikidata-facts";
import { LICENSE_LABELS } from "@/features/media/game-images";
import { galleryItems } from "@/features/media/gallery";
import { approvedImagesOf, approvedLabelFor } from "@/features/media/registry";
import { recessAspect } from "@/components/shelf/media-shells";
import type { DrawnMedia } from "@/features/shelf/browse";
import { gameOverview, releaseMedia, shelfFrame } from "@/features/shelf/copies";
import { getSubmissionOptions } from "@/features/submissions/queries";

/**
 * V5.2 (prototype only): the same public data the production game page reads (src/app/(app)/games/[slug]/page.tsx),
 * computed the same way, for the design route's concepts. Read only; nothing here is used by the production page.
 * The production page's merged-release and merged-game redirects are left out: the prototype names games by slug.
 */
export async function loadGameForPrototype(slug: string, requested: { platform: string | null; release: string | null }) {
  const [outcome, options] = await Promise.all([getReleasePicker(slug, requested.platform, null, requested.release), getSubmissionOptions()]);
  if (!outcome.ok || !outcome.data) return null;
  const picker = outcome.data;
  const everything = requested.platform || requested.release ? await getReleasePicker(slug, null, null, null) : null;
  const all = everything?.ok && everything.data ? everything.data : picker;
  const overview = gameOverview(all);
  const [summary, years, metadata, wikidata] = await Promise.all([getGameSummary(picker.game.id), getPlatformYears(), getProviderMetadata([picker.game.id]), getWikidataFacts(picker.game.id)]);
  const provider = metadata.get(picker.game.id) ?? null;
  const credits = gameCredits(provider, wikidata);

  // The production rule for the page's platform (UX-2), unchanged.
  const byYear = [...overview.platforms].sort((a, b) => (years[a.slug] ?? 9999) - (years[b.slug] ?? 9999));
  const withArtwork = provider?.cover ? byYear.find((p) => coverFitsPlatform(provider.platformIds, p.slug)) : undefined;
  const earliest = (withArtwork ?? byYear[0])?.slug ?? null;
  const platformSlug = overview.platforms.some((p) => p.slug === picker.selection.platform) ? picker.selection.platform : earliest;
  const platform = overview.platforms.find((p) => p.slug === platformSlug) ?? null;
  const igdbFits = provider ? coverFitsPlatform(provider.platformIds, platformSlug) : false;
  const cover = igdbFits ? (provider?.cover ?? null) : null;
  const screenshots = igdbFits ? (provider?.screenshots ?? []) : [];
  const selectedRelease = picker.releases.find((r) => r.id === picker.selection.releaseId) ?? null;
  const publishers = new Set(all.releases.map((r) => r.publisherName));
  const publisher = publishers.size === 1 ? ([...publishers][0] ?? null) : null;
  const regionName = (code: string | null) => options?.regions.find((r) => r.code === code)?.label ?? null;
  const gallery = galleryItems({
    title: picker.game.title,
    photos: approvedImagesOf(picker.game.slug).filter((g) => g.platform === platformSlug),
    licenseLabels: LICENSE_LABELS,
    platformName: (s) => overview.platforms.find((p) => p.slug === s)?.shortName ?? null,
    regionName,
    screenshots,
    igdbUrl: provider?.url ?? null,
  });
  const description = summary ? { text: summary, source: "catalog" as const, url: null } : provider?.summary ? { text: provider.summary, source: "igdb" as const, url: provider.url } : null;

  return {
    picker,
    all,
    overview,
    summary,
    provider,
    wikidata,
    credits,
    platformSlug,
    platform,
    igdbFits,
    cover,
    providerKnown: Boolean(provider?.cover),
    selectedRelease,
    publisher,
    gallery,
    description,
    regionName,
  };
}

export type PrototypeGame = NonNullable<Awaited<ReturnType<typeof loadGameForPrototype>>>;

/** The release's own approved label (the V3 label rule: exact release, own region, fits the recess), or null. Never IGDB art. */
export function releaseLabel(gameSlug: string, release: PickerRelease, media: DrawnMedia | null) {
  if (!media || release.region.code === "unknown") return null;
  return approvedLabelFor({ game: gameSlug, platform: release.platform.slug, region: release.region.code, release: release.id }, recessAspect(media.kind, media.region, media.variant));
}

/**
 * What the showcase draws, by the V5.2 priority:
 *   1. "edition": an exact selected edition with its approved artwork, in its own shell;
 *   2. "edition-blank": an exact selected edition without approved artwork: its shell, label blank;
 *   3. "representative": no edition selected: the platform's representative shell, label blank;
 *   4. "placeholder": no shell for it: the existing neutral placeholder.
 * Game-level IGDB artwork is never part of the model: the concepts show it beside or behind, credited.
 */
export function showcaseModel(game: PrototypeGame) {
  const release = game.selectedRelease;
  if (release) {
    const media = releaseMedia(release);
    const label = releaseLabel(game.picker.game.slug, release, media);
    return { basis: media ? (label ? "edition" : "edition-blank") : "placeholder", media, label, release } as const;
  }
  const frame = game.platformSlug ? shelfFrame(game.platformSlug) : null;
  // The platform's representative model (the production hero's rule: its standard shell).
  const media: DrawnMedia | null = frame ? { kind: frame, region: "NTSC-U" } : null;
  return { basis: media ? "representative" : "placeholder", media, label: null, release: null } as const;
}

export type ShowcaseModel = ReturnType<typeof showcaseModel>;
