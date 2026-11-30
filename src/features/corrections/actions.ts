"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { stepUpHref } from "@/features/admin/form";
import { createSupabaseServerClient } from "@/features/auth/server";
import { CATALOG_TAG } from "@/features/catalog/queries";
import { UUID } from "@/features/collection/uuid";

import { correctionErrorMessage, readGameExclusion, readReason } from "./form";

/**
 * Catalog corrections (CI-2 to CI-4). Each action checks the session itself; the database checks
 * the caller's role, who created or withdrew the record, a recent TOTP verification, the game's
 * revision or the preview's token, and every rule again. Messages are fixed: nothing from the
 * database reaches the page. A stale verification sends the staff member to verify again.
 */

export type CorrectionState = { status: "idle" | "error" | "stepup"; message: string | null; href?: string };

const UNAVAILABLE: CorrectionState = { status: "error", message: "The catalog isn't available right now. Try again later." };

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
const whole = (text: string) => (/^\d{1,18}$/.test(text) ? Number(text) : null);
const gamePath = (id: string) => `/admin/catalog/games/${id}`;

async function signedIn() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getClaims();
  return auth?.claims?.sub ? supabase : null;
}

function failed(error: { message: string } | null, back: string): CorrectionState | null {
  if (!error) return null;
  if (error.message === "reauthentication required") return { status: "stepup", message: correctionErrorMessage(error.message), href: stepUpHref(back) };
  return { status: "error", message: correctionErrorMessage(error.message) };
}

function done(path: string, notice: string): never {
  // The public catalog changes: a pairing or a game leaves it or comes back.
  updateTag(CATALOG_TAG);
  refresh();
  redirect(`${path}?notice=${notice}`);
}

/** Withdraws one platform pairing of a game, at the game revision the editor read. */
export async function withdrawPairing(_state: CorrectionState, formData: FormData): Promise<CorrectionState> {
  const game = field(formData, "game_id");
  const platform = field(formData, "platform_id");
  const revision = whole(field(formData, "revision"));
  if (!UUID.test(game) || !UUID.test(platform) || revision === null) return { status: "error", message: correctionErrorMessage("record changed") };
  const reason = readReason((name) => field(formData, name));
  if ("error" in reason) return { status: "error", message: reason.error };
  const supabase = await signedIn();
  if (!supabase) return UNAVAILABLE;
  const { error } = await supabase.rpc("withdraw_game_platform", { p_game: game, p_platform: platform, p_reason: reason.value, p_expected_game_revision: revision });
  const problem = failed(error, `${gamePath(game)}/withdraw/${platform}`);
  if (problem) return problem;
  done(gamePath(game), "pairing_withdrawn");
}

/** Restores a withdrawn pairing to review (a different editor than the one who withdrew it). */
export async function restorePairing(_state: CorrectionState, formData: FormData): Promise<CorrectionState> {
  const game = field(formData, "game_id");
  const withdrawal = field(formData, "withdrawal_id");
  const revision = whole(field(formData, "revision"));
  if (!UUID.test(game) || !UUID.test(withdrawal) || revision === null) return { status: "error", message: correctionErrorMessage("record changed") };
  const reason = readReason((name) => field(formData, name));
  if ("error" in reason) return { status: "error", message: reason.error };
  const supabase = await signedIn();
  if (!supabase) return UNAVAILABLE;
  const { error } = await supabase.rpc("restore_game_platform", { p_withdrawal: withdrawal, p_reason: reason.value, p_expected_game_revision: revision });
  const problem = failed(error, gamePath(game));
  if (problem) return problem;
  done(gamePath(game), "pairing_restored");
}

/** Excludes a whole game, with the token of the preview the administrator read. */
export async function excludeGame(_state: CorrectionState, formData: FormData): Promise<CorrectionState> {
  const game = field(formData, "game_id");
  const token = field(formData, "token");
  if (!UUID.test(game) || !/^[0-9a-f]{32}$/.test(token)) return { status: "error", message: correctionErrorMessage("preview stale") };
  const input = readGameExclusion((name) => field(formData, name));
  if ("error" in input) return { status: "error", message: input.error };
  const supabase = await signedIn();
  if (!supabase) return UNAVAILABLE;
  const { error } = await supabase.rpc("exclude_game", {
    p_game: game,
    p_token: token,
    p_reason: input.value.reason,
    p_evidence: input.value.evidence,
    p_acknowledge: input.value.acknowledge,
  });
  const problem = failed(error, `${gamePath(game)}/exclude`);
  if (problem) return problem;
  done(gamePath(game), "game_excluded");
}

/** Restores a game exclusion, at the version the administrator read (another administrator). */
export async function restoreGameExclusion(_state: CorrectionState, formData: FormData): Promise<CorrectionState> {
  const game = field(formData, "game_id");
  const exclusion = field(formData, "exclusion_id");
  const version = whole(field(formData, "version"));
  if (!UUID.test(game) || !UUID.test(exclusion) || version === null) return { status: "error", message: correctionErrorMessage("request conflict") };
  const reason = readReason((name) => field(formData, name));
  if ("error" in reason) return { status: "error", message: reason.error };
  const supabase = await signedIn();
  if (!supabase) return UNAVAILABLE;
  const { error } = await supabase.rpc("restore_game_exclusion", { p_exclusion: exclusion, p_expected_version: version, p_reason: reason.value });
  const problem = failed(error, gamePath(game));
  if (problem) return problem;
  done(gamePath(game), "game_restored");
}

async function plain(action: (state: CorrectionState, formData: FormData) => Promise<CorrectionState>, formData: FormData) {
  await action({ status: "idle", message: null }, formData);
}
export async function withdrawPairingFromForm(formData: FormData) { await plain(withdrawPairing, formData); }
export async function restorePairingFromForm(formData: FormData) { await plain(restorePairing, formData); }
export async function excludeGameFromForm(formData: FormData) { await plain(excludeGame, formData); }
export async function restoreGameExclusionFromForm(formData: FormData) { await plain(restoreGameExclusion, formData); }
