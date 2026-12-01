import "server-only";

import { getMyRecentGames, getMySystems, type MySystem, type RecentGame } from "@/features/shelf/collection";
import { getMyCollectionStatistics, type StatisticsOutcome } from "@/features/statistics/queries";

// Home (M16): the signed-in collector's own collection at a glance, read with their session
// through the existing owner-only functions (get_my_collection_summary, get_my_collection,
// and the statistics read of their own collection_items). Nothing here is cached across
// requests or users, and no global catalog total is ever used.

/** How many systems Home shows; the rest are one link away on the Systems page. */
export const HOME_SYSTEMS = 6;
/** On phones (below 640px) only the first few, so Recently Added is reached quickly. */
export const HOME_SYSTEMS_PHONE = 3;
/** How many recently added distinct games stand on Home's shelf. */
export const HOME_RECENT = 7;

export type HomeCollection = {
  /** Every system the collector has copies on, most copies first, ties by name. */
  systems: MySystem[];
  /** Copies in the collection (the summary's total). */
  copies: number;
  /** Distinct games among the copies; null when they couldn't be counted. */
  games: number | null;
  /** Distinct games, newest first; null when they couldn't be read (never shown as "nothing added"). */
  recent: RecentGame[] | null;
  /** UX-4: distinct games on each system, by platform slug; null when they couldn't be counted. */
  systemGames: Record<string, number> | null;
};

export type HomeOutcome = { ok: true; data: HomeCollection } | { ok: false };

export async function getHomeCollection(): Promise<HomeOutcome> {
  const systemsResult = await getMySystems();
  if (!systemsResult.ok) return { ok: false };
  const { systems, total } = systemsResult.data;
  // An empty collection needs neither the statistics nor the recent copies.
  if (total === 0) return { ok: true, data: { systems: [], copies: 0, games: 0, recent: [], systemGames: {} } };

  const [statistics, recent] = await Promise.all([getMyCollectionStatistics(), getMyRecentGames(HOME_RECENT)]);
  return {
    ok: true,
    data: {
      systems: rankSystems(systems),
      copies: total,
      games: statistics.ok ? statistics.data.games : null,
      recent,
      systemGames: gamesBySystem(statistics),
    },
  };
}

/**
 * UX-4: the collector's distinct games on each system (by platform slug), from the statistics
 * read of their own copies, grouped as the collection summary groups them (the release's
 * platform, else the copy's own); a game on two systems counts on each. Null when unavailable.
 */
export function gamesBySystem(statistics: StatisticsOutcome): Record<string, number> | null {
  if (!statistics.ok) return null;
  const bySlug: Record<string, number> = {};
  for (const system of statistics.data.systemsBreakdown) {
    const slug = statistics.lookups.platforms.get(system.platformId)?.slug;
    if (slug) bySlug[slug] = system.games;
  }
  return bySlug;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/**
 * A system tile's count: the collector's games there and their copies ("4 games · 6 copies"),
 * or the copies alone when the games couldn't be counted. Never a catalog total.
 */
export function ownedCount(copies: number, games: number | null | undefined): string {
  const copyText = plural(copies, "copy", "copies");
  return typeof games === "number" ? `${plural(games, "game", "games")} · ${copyText}` : copyText;
}

export function rankSystems(systems: readonly MySystem[]): MySystem[] {
  return [...systems].sort((a, b) => b.copies - a.copies || a.name.localeCompare(b.name, "en"));
}
