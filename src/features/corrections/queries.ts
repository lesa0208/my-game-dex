import "server-only";

import { createSupabaseServerClient } from "@/features/auth/server";
import { UUID } from "@/features/collection/uuid";

/**
 * Catalog corrections (CI-4), read with the staff member's own session through functions that
 * check the caller themselves: catalog editors for a game's corrections and a pairing
 * withdrawal preview, administrators for a game exclusion preview. Never cached.
 */

type PlatformRef = { id: string; slug: string; name: string };

export type GameCorrections = {
  game: { id: string; title: string; slug: string | null; status: string; revision: number };
  pairings: { platform: PlatformRef; status: string; verified: boolean }[];
  withdrawals: {
    id: string;
    platform: PlatformRef;
    withdrawn_at: string;
    reason: string;
    previous_status: string;
    by_you: boolean;
    restored_at: string | null;
    restore_reason: string | null;
    pairing_status: string | null;
  }[];
  exclusions: {
    id: string;
    excluded_at: string;
    reason: string;
    evidence: string;
    previous_status: string;
    pairings: number;
    wishlist_entries: number;
    private_matches: number;
    by_you: boolean;
    version: number;
    restored_at: string | null;
    restore_reason: string | null;
  }[];
};

export type PairingWithdrawalPreview = {
  game_id: string;
  platform_id: string;
  status: string;
  verified: boolean;
  game_status: string;
  game_revision: number;
  blocking: { kind: "release" | "submission"; id: string | null; status?: string }[];
  last_platform: boolean;
  claimed_copies: number;
  can_withdraw: boolean;
};

export type GameExclusionPreview = {
  game_id: string;
  title: string;
  slug: string | null;
  status: string;
  revision: number;
  pairings: { platform_id: string; slug: string; name: string; previous_status: string }[];
  blocking: { kind: string; id: string | null; count?: number; status?: string }[];
  wishlist_entries: number;
  private_matches: number;
  provider_links: number;
  own_record: boolean;
  can_exclude: boolean;
  token: string;
};

export type Outcome<T> = { ok: true; data: T } | { ok: false; reason: "refused"; message: string } | { ok: false; reason: "unavailable" };

async function call<T>(fn: string, args: Record<string, unknown>): Promise<Outcome<T>> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, reason: "unavailable" };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return error.code === "P0001" || error.code === "42501" ? { ok: false, reason: "refused", message: error.message } : { ok: false, reason: "unavailable" };
  if (typeof data !== "object" || data === null) return { ok: false, reason: "unavailable" };
  return { ok: true, data: data as T };
}

export async function getGameCorrections(gameId: string): Promise<Outcome<GameCorrections>> {
  if (!UUID.test(gameId)) return { ok: false, reason: "refused", message: "record unavailable" };
  return call<GameCorrections>("get_game_corrections", { p_game: gameId });
}

export async function getPairingWithdrawalPreview(gameId: string, platformId: string): Promise<Outcome<PairingWithdrawalPreview>> {
  if (!UUID.test(gameId) || !UUID.test(platformId)) return { ok: false, reason: "refused", message: "record unavailable" };
  return call<PairingWithdrawalPreview>("get_pairing_withdrawal_preview", { p_game: gameId, p_platform: platformId });
}

export async function getGameExclusionPreview(gameId: string): Promise<Outcome<GameExclusionPreview>> {
  if (!UUID.test(gameId)) return { ok: false, reason: "refused", message: "game unavailable" };
  return call<GameExclusionPreview>("get_game_exclusion_preview", { p_game: gameId });
}
