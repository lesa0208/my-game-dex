import "server-only";

import { createSupabaseServerClient } from "@/features/auth/server";

import { claimErrorMessage } from "./details";
import { UUID, UUID_V7 } from "./uuid";

/**
 * M19 Phase 1: the data layer for private games, a collector's own record of a game the
 * catalog doesn't have. The owner is always the verified session's user (auth.uid() in the
 * database); nothing here names one. The database checks and tidies everything again; these
 * checks only stop obviously malformed input before a round trip. Returns fixed messages,
 * never database text. Nothing here reads or writes the catalog, a submission or a review.
 */

/** What the owner knows about one copy: its region and edition, each optional (null: not sure). */
export type PrivateCopyClaim = { region_code: string | null; edition_kind: string | null; edition_name: string | null };

export type PrivateGameOutcome<T> = { ok: true; data: T } | { ok: false; reason: "signed_out" | "error"; message: string; renewId: boolean };

const REGION = /^[a-z0-9-]{1,32}$/;
const KIND = /^[a-z_]{1,32}$/;
/** The database allows 200 characters after tidying; this only bounds what is sent. */
export const MAX_TITLE_INPUT = 400;
const MAX_EDITION_INPUT = 200;

const failed = (message: unknown) => {
  const { text, renewId } = claimErrorMessage(message);
  return { ok: false as const, reason: "error" as const, message: text, renewId };
};
const signedOut = { ok: false as const, reason: "signed_out" as const, message: "Sign in to change your collection.", renewId: false };

function claimOk(claim: PrivateCopyClaim) {
  return (
    (!claim.region_code || REGION.test(claim.region_code)) &&
    (!claim.edition_kind || KIND.test(claim.edition_kind)) &&
    (!claim.edition_name || claim.edition_name.length <= MAX_EDITION_INPUT)
  );
}

async function client() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ? supabase : "signed_out";
}

export type AddedPrivateGame = { itemId: string | null; privateGameId: string; created: boolean; existing: boolean };

/**
 * Adds a private game with its first copy, in one transaction. A retry with the same copy id
 * returns the same copy. If the owner already has a private game with this title on this
 * platform (in any letter case), nothing is added and `existing` names it.
 */
export async function addPrivateGame(input: {
  itemId: string;
  title: string;
  platformId: string;
  claim: PrivateCopyClaim;
  details: Record<string, unknown>;
}): Promise<PrivateGameOutcome<AddedPrivateGame>> {
  if (!UUID_V7.test(input.itemId) || !UUID.test(input.platformId) || input.title.length > MAX_TITLE_INPUT || !claimOk(input.claim)) return failed(null);
  if (!input.title.trim()) return failed("invalid title");
  const supabase = await client();
  if (!supabase) return failed(null);
  if (supabase === "signed_out") return signedOut;
  const { data, error } = await supabase.rpc("add_private_game", {
    p_item_id: input.itemId,
    p_title: input.title,
    p_platform: input.platformId,
    p_claim: input.claim,
    p_details: input.details,
  });
  if (error) return failed(error.message);
  const result = data as { item_id?: unknown; private_game_id?: unknown; created?: unknown; existing?: unknown } | null;
  if (typeof result?.private_game_id !== "string") return failed(null);
  return {
    ok: true,
    data: { itemId: typeof result.item_id === "string" ? result.item_id : null, privateGameId: result.private_game_id, created: result.created === true, existing: result.existing === true },
  };
}

const WIKIDATA_ITEM = /^Q[1-9][0-9]{0,11}$/;

/**
 * M19 Phase 2: records the Wikidata item the owner chose for a private game they just added
 * from "Search other sources", for matching it to a catalog game later. Never replaces another
 * item (the database refuses that). True when it's recorded.
 */
export async function linkPrivateGameWikidata(privateGameId: string, wikidataId: string): Promise<boolean> {
  if (!UUID.test(privateGameId) || !WIKIDATA_ITEM.test(wikidataId)) return false;
  const supabase = await client();
  if (!supabase || supabase === "signed_out") return false;
  const { error } = await supabase.rpc("link_private_game_wikidata", { p_private_game: privateGameId, p_wikidata_id: wikidataId });
  return !error;
}

/** M19 Phase 2: the Wikidata item recorded for one of the owner's private games, or null. */
export async function getMyPrivateGameWikidata(privateGameId: string): Promise<string | null> {
  if (!UUID.test(privateGameId)) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("private_games").select("wikidata_id").eq("id", privateGameId).maybeSingle();
  const id = error ? null : (data as { wikidata_id: string | null } | null)?.wikidata_id;
  return id && WIKIDATA_ITEM.test(id) ? id : null;
}

/** M19 Phase 3: a published catalog game that carries a Wikidata item. */
export type CatalogWikidataMatch = { wikidataId: string; gameId: string; slug: string; title: string; onPlatform: boolean };

/**
 * M19 Phase 3: the published catalog games that carry these Wikidata items (the catalog's own
 * external references, read through catalog_games_for_wikidata), and whether each is published
 * on the platform. Never a title guess. Empty when none, or when it can't be read.
 */
export async function catalogGamesForWikidata(ids: string[], platformId: string | null): Promise<CatalogWikidataMatch[]> {
  const wanted = [...new Set(ids.filter((id) => WIKIDATA_ITEM.test(id)))].slice(0, 10);
  if (!wanted.length || (platformId !== null && !UUID.test(platformId))) return [];
  const supabase = await client();
  if (!supabase || supabase === "signed_out") return [];
  const { data, error } = await supabase.rpc("catalog_games_for_wikidata", { p_ids: wanted, p_platform: platformId });
  if (error || !Array.isArray(data)) return [];
  return (data as { wikidata_id: string; game_id: string; slug: string; title: string; on_platform: boolean }[])
    .filter((r) => WIKIDATA_ITEM.test(r.wikidata_id) && UUID.test(r.game_id) && typeof r.slug === "string" && typeof r.title === "string")
    .map((r) => ({ wikidataId: r.wikidata_id, gameId: r.game_id, slug: r.slug, title: r.title, onPlatform: r.on_platform === true }));
}

/**
 * M19 Phase 3: links one of the owner's private games to a published catalog game, after they
 * confirmed it and exactly how many copies move (`confirmCopies`). Each copy becomes an
 * unidentified copy of the catalog game, keeping everything recorded on it; the private game
 * is removed. All or nothing, in one database transaction.
 */
export async function linkPrivateGameToCatalog(privateGameId: string, gameId: string, confirmCopies: number): Promise<PrivateGameOutcome<{ itemIds: string[] }>> {
  if (!UUID.test(privateGameId) || !UUID.test(gameId) || !(Number.isInteger(confirmCopies) && confirmCopies >= 1 && confirmCopies <= 100_000)) return failed(null);
  const supabase = await client();
  if (!supabase) return failed(null);
  if (supabase === "signed_out") return signedOut;
  const { data, error } = await supabase.rpc("link_private_game_to_catalog", { p_private_game: privateGameId, p_game: gameId, p_confirm_copies: confirmCopies });
  if (error) return failed(error.message);
  const ids = (data as { item_ids?: unknown } | null)?.item_ids;
  return { ok: true, data: { itemIds: Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [] } };
}

/** M19 Phase 3: the catalog game one of the owner's copies names, or null (a release copy, a private copy, or not theirs). */
export async function getMyCopyClaimedGame(itemId: string): Promise<string | null> {
  if (!UUID.test(itemId)) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("collection_items").select("claimed_game_id, private_game_id").eq("id", itemId).maybeSingle();
  const row = error ? null : (data as { claimed_game_id: string | null; private_game_id: string | null } | null);
  return row && row.private_game_id === null ? row.claimed_game_id : null;
}

/**
 * M19 Phase 4: checks the owner's private games that are due (never checked, checked over 30
 * days ago, changed since, or holding a suggestion that went stale) for a catalog game they may
 * be, in the database only (check_my_private_game_matches). Bounded and idempotent; never links
 * or changes a copy. Soft: a failure leaves everything as it was.
 */
export async function checkMyPrivateGameMatches(): Promise<void> {
  const supabase = await client();
  if (!supabase || supabase === "signed_out") return;
  await supabase.rpc("check_my_private_game_matches", { p_limit: 25 });
}

/** M19 Phase 4: a stored suggestion for one of the owner's private games. */
export type PrivateGameSuggestion = {
  privateGameId: string;
  title: string;
  /** One of its copies, whose page has the confirmation (Phase 3). */
  itemId: string;
  /** "wikidata": the catalog game carries its Wikidata item. "title": its title only, uncertain. */
  kind: "wikidata" | "title";
  /** The catalog game, or null for a title several catalog games share. */
  game: { slug: string; title: string } | null;
};

/**
 * M19 Phase 4: the owner's private games with a suggested catalog game, exact matches first.
 * Only published games are named; a suggestion whose game isn't published any more is left out.
 */
export async function getMyPrivateGameSuggestions(): Promise<PrivateGameSuggestion[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("private_games")
    .select("id, title, catalog_match_kind, game:games!private_games_catalog_match_game_id_fkey(slug, title, status)")
    .not("catalog_match_kind", "is", null)
    .order("title")
    .limit(50);
  if (error || !Array.isArray(data)) return [];
  type Row = { id: string; title: string; catalog_match_kind: string; game: { slug: string; title: string; status: string } | null };
  const rows = (data as unknown as Row[]).filter(
    (r) => (r.catalog_match_kind === "wikidata" && r.game?.status === "published") || (r.catalog_match_kind === "title" && (r.game === null || r.game.status === "published")),
  );
  if (!rows.length) return [];
  const copies = await supabase.from("collection_items").select("id, private_game_id").in("private_game_id", rows.map((r) => r.id)).order("created_at").order("id");
  const first = new Map<string, string>();
  for (const c of (copies.data ?? []) as { id: string; private_game_id: string }[]) if (!first.has(c.private_game_id)) first.set(c.private_game_id, c.id);
  return rows
    .filter((r) => first.has(r.id))
    .map((r) => ({
      privateGameId: r.id,
      title: r.title,
      itemId: first.get(r.id)!,
      kind: r.catalog_match_kind as "wikidata" | "title",
      game: r.game ? { slug: r.game.slug, title: r.game.title } : null,
    }))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "wikidata" ? -1 : 1));
}

/** Adds another copy of one of the owner's private games. A retry returns the same copy. */
export async function addPrivateGameCopy(input: {
  itemId: string;
  privateGameId: string;
  claim: PrivateCopyClaim;
  details: Record<string, unknown>;
}): Promise<PrivateGameOutcome<{ itemId: string; created: boolean }>> {
  if (!UUID_V7.test(input.itemId) || !UUID.test(input.privateGameId) || !claimOk(input.claim)) return failed(null);
  const supabase = await client();
  if (!supabase) return failed(null);
  if (supabase === "signed_out") return signedOut;
  const { data, error } = await supabase.rpc("add_private_game_copy", {
    p_item_id: input.itemId,
    p_private_game: input.privateGameId,
    p_claim: input.claim,
    p_details: input.details,
  });
  if (error) return failed(error.message);
  return { ok: true, data: { itemId: input.itemId, created: (data as { created?: unknown } | null)?.created === true } };
}

/**
 * Changes a private game's title or platform; every copy follows. A platform change needs
 * `confirmCopies`, the number of copies the owner confirmed moving: the database refuses it
 * unless that is exactly how many the game has. A rename alone needs none (null).
 */
export async function updatePrivateGame(
  privateGameId: string,
  title: string,
  platformId: string,
  confirmCopies: number | null,
): Promise<PrivateGameOutcome<{ changed: boolean }>> {
  if (!UUID.test(privateGameId) || !UUID.test(platformId) || title.length > MAX_TITLE_INPUT) return failed(null);
  if (confirmCopies !== null && !(Number.isInteger(confirmCopies) && confirmCopies >= 1 && confirmCopies <= 100_000)) return failed(null);
  if (!title.trim()) return failed("invalid title");
  const supabase = await client();
  if (!supabase) return failed(null);
  if (supabase === "signed_out") return signedOut;
  const { data, error } = await supabase.rpc("update_private_game", { p_private_game: privateGameId, p_title: title, p_platform: platformId, p_confirm_copies: confirmCopies });
  if (error) return failed(error.message);
  return { ok: true, data: { changed: (data as { changed?: unknown } | null)?.changed === true } };
}

/** Sets one private copy's region and edition. Recorded in the copy's history. */
export async function setPrivateCopyClaim(itemId: string, claim: PrivateCopyClaim): Promise<PrivateGameOutcome<{ changed: boolean }>> {
  if (!UUID.test(itemId) || !claimOk(claim)) return failed(null);
  const supabase = await client();
  if (!supabase) return failed(null);
  if (supabase === "signed_out") return signedOut;
  const { data, error } = await supabase.rpc("set_my_private_copy_claim", { p_item: itemId, p_claim: claim });
  if (error) return failed(error.message);
  return { ok: true, data: { changed: (data as { changed?: unknown } | null)?.changed === true } };
}

/** Removes one of the owner's private games and every copy of it. Returns how many copies went. */
export async function removePrivateGame(privateGameId: string): Promise<PrivateGameOutcome<{ removed: number }>> {
  if (!UUID.test(privateGameId)) return failed("private game unavailable");
  const supabase = await client();
  if (!supabase) return failed(null);
  if (supabase === "signed_out") return signedOut;
  const { data, error } = await supabase.rpc("remove_private_game", { p_private_game: privateGameId });
  if (error) return failed(error.message);
  return { ok: true, data: { removed: typeof data === "number" ? data : 0 } };
}

export type PrivateGameCopy = { id: string; added_at: string; completeness: string | null; region_code: string | null; edition_name: string | null };

/**
 * The owner's copies of one of their private games, oldest first (up to 100), through the
 * copies' owner-only policy, for telling them apart on a copy's page. Null when unreadable.
 */
export async function getMyPrivateGameCopies(privateGameId: string): Promise<PrivateGameCopy[] | null> {
  if (!UUID.test(privateGameId)) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("collection_items")
    .select("id, created_at, completeness, claimed_region_code, claimed_edition_name")
    .eq("private_game_id", privateGameId)
    .order("created_at")
    .order("id")
    .limit(100);
  if (error || !Array.isArray(data)) return null;
  return (data as { id: string; created_at: string; completeness: string | null; claimed_region_code: string | null; claimed_edition_name: string | null }[]).map((row) => ({
    id: row.id,
    added_at: row.created_at,
    completeness: row.completeness,
    region_code: row.claimed_region_code,
    edition_name: row.claimed_edition_name,
  }));
}
