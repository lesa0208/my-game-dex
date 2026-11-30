"use server";

import { getCurrentViewer } from "@/features/account/queries";
import { getProviderMetadata, igdbImageUrl } from "@/features/catalog/provider-metadata";
import { getReleasePicker } from "@/features/catalog/queries";
import { getSubmissionOptions } from "@/features/submissions/queries";
import { getGameWishPlatforms } from "@/features/wishlist/queries";

import { CURRENCIES } from "./currencies";
import { latestAcquisitionDate, mediumLabel } from "./details";
import { getMyDefaultCurrency, getMyGameOwnership } from "./queries";

/**
 * M17a: what the quick add on an Explore result needs when its dialog opens. Only reads:
 * the public catalog (the game's platforms and its verified releases, cached) and the
 * signed-in collector's own copies of the game and default currency. Adding itself goes
 * through the existing addClaim and addCopy actions, unchanged, so the same validation,
 * definer functions and RLS apply.
 */

export type QuickAddRelease = {
  id: string;
  platform: string;
  region: { code: string; label: string };
  /** "Platinum · SLUS-00594 · Sony Computer Entertainment": what tells releases apart. */
  label: string;
  mediumLabel: string;
  /** The edition as the catalog names it, or null for a standard release. */
  edition: { kind: string | null; name: string | null } | null;
  components: { kind: string; label: string; quantity: number }[];
  /** 4B-1c: whether it can take an exact copy now (the database decides at add time). */
  exactCopy: boolean;
};

export type QuickAddOptions =
  | { status: "signed_out" | "needs_handle" | "inactive" | "unavailable" }
  | {
      status: "ready";
      game: { id: string; slug: string; title: string };
      platforms: { id: string; slug: string; name: string; shortName: string }[];
      /**
       * UX-3: the game's cover where the provider's media are cleared (the same gate as the game
       * page), with the provider's platforms: shown only on a platform it fits (coverFitsPlatform).
       */
      cover: { url: string; platformIds: number[] } | null;
      /**
       * Every region, for the collector's own record of a copy when the catalog has no release
       * on its platform (collapsed, never chosen for them): the M12a unidentified copy's region.
       */
      regions: { code: string; label: string }[];
      releases: QuickAddRelease[];
      /** The collector's counted copies of the game, when known. */
      copies: number | null;
      defaultCurrency: string | null;
      currencies: { code: string; name: string }[];
      maxDate: string;
    };

export async function loadQuickAdd(gameSlug: string): Promise<QuickAddOptions> {
  if (typeof gameSlug !== "string" || !/^[a-z0-9][a-z0-9-]{0,199}$/.test(gameSlug)) return { status: "unavailable" };
  const viewer = await getCurrentViewer().catch(() => null);
  if (!viewer) return { status: "signed_out" };
  if (!viewer.handle) return { status: "needs_handle" };
  if (!viewer.isActive) return { status: "inactive" };

  const [picker, options] = await Promise.all([getReleasePicker(gameSlug, null, null, null), getSubmissionOptions()]);
  if (!picker.ok || !picker.data || !options) return { status: "unavailable" };
  const game = picker.data.game;
  const [pairings, ownership, currency, metadata] = await Promise.all([
    getGameWishPlatforms(game.id),
    getMyGameOwnership(game.id),
    getMyDefaultCurrency(),
    getProviderMetadata([game.id]).catch(() => null),
  ]);
  const provider = metadata?.get(game.id) ?? null;
  if (!pairings) return { status: "unavailable" };

  return {
    status: "ready",
    game: { id: game.id, slug: game.slug, title: game.title },
    // The game's published platforms only (UX-3): a copy on another platform is added step by step.
    platforms: pairings,
    regions: options.regions.filter((r) => r.code !== "unknown"),
    cover: provider?.cover ? { url: igdbImageUrl(provider.cover, "cover_big"), platformIds: [...provider.platformIds] } : null,
    releases: picker.data.releases.map((r) => ({
      id: r.id,
      platform: r.platform.slug,
      region: r.region,
      label:
        [r.edition?.name, r.variantName, r.localTitle, r.identifiers.productCode, r.publisherName, r.format?.name].filter((v): v is string => Boolean(v)).join(" · ") ||
        `${r.platform.shortName} · ${r.region.label}`,
      mediumLabel: mediumLabel(r.format?.category),
      edition:
        r.edition && (r.edition.name || r.edition.kind)
          ? { kind: r.edition.kind, name: r.edition.name }
          : null,
      components: r.components
        .filter((c): c is typeof c & { label: string } => c.label !== null)
        .map((c) => ({ kind: c.kind, label: c.label, quantity: c.quantity })),
      exactCopy: r.exactCopy,
    })),
    copies: ownership ? ownership.copies : null,
    defaultCurrency: currency,
    currencies: CURRENCIES,
    maxDate: latestAcquisitionDate(),
  };
}
