import "server-only";

import { cacheLife } from "next/cache";

import { wikidataLabelsOrNull } from "@/features/enrichment/wikidata";

import { factItemIds, parseWikidataFactRows, resolveWikidataFacts, type WikidataFacts } from "./credits";

/**
 * Catalog data completion: the Wikidata developers, publishers and genres already stored for a
 * published game (its import's source record), with names, for Game Details. Read through
 * public.get_game_wikidata_facts with the server's secret key (service_role only, migration
 * 20270101100000), like IGDB's metadata; the ids become names through the existing Wikidata label
 * lookup (wikidata.ts: WIKIDATA_USER_AGENT, one request for up to 50 ids, a short timeout).
 *
 * Bounded: the names of one game's ids (at most 28) are one request, cached for a week, so a
 * game's page asks Wikidata at most once a week whoever opens it; a failed lookup is cached for
 * minutes only, and shows no Wikidata names meanwhile (never the ids). Without a configured
 * user agent nothing is asked and nothing is shown.
 */

/** The names of these ids (sorted, as factItemIds gives them): cached a week, a failure minutes. */
async function cachedLabels(ids: string[]): Promise<Record<string, string> | null> {
  "use cache";
  const labels = await wikidataLabelsOrNull(ids);
  if (labels) cacheLife("weeks");
  else cacheLife("minutes");
  return labels;
}

/** Wikidata's facts for this published game, with names; null when there are none to show. */
export async function getWikidataFacts(gameId: string): Promise<WikidataFacts | null> {
  const url = process.env.SUPABASE_URL;
  // The server's secret key: read here, on the server, and sent only to the database.
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(gameId)) return null;
  const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/get_game_wikidata_facts`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_games: [gameId] }),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!response?.ok) return null;
  const facts = parseWikidataFactRows(await response.json().catch(() => null)).find((f) => f.gameId === gameId);
  if (!facts) return null;
  const ids = factItemIds(facts);
  if (!ids.length) return null;
  const labels = await cachedLabels(ids);
  if (!labels) return null;
  const resolved = resolveWikidataFacts(facts, labels);
  return resolved.developers.length || resolved.publishers.length || resolved.genres.length ? resolved : null;
}
