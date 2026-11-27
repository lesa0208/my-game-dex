"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { stepUpHref } from "@/features/admin/form";
import { createSupabaseServerClient } from "@/features/auth/server";
import { CATALOG_TAG } from "@/features/catalog/queries";
import { UUID } from "@/features/collection/uuid";
import type { EditState } from "@/features/editing/actions";
import { readReason } from "@/features/review/form";

import { EVIDENCE_KINDS, evidenceErrorMessage } from "./form";

/**
 * M18b 4B-1d: recording and deciding a release's physical evidence, from the release record and
 * the submission review. Each action checks the session; the database checks everything else
 * (the editor's role, a recent TOTP verification, that nobody accepts their own evidence or
 * evidence for a record they created or submitted, and the release revision the page was read
 * at). A stale verification goes to step-up and nothing is replayed.
 *
 * After every decision the public catalog's cache is expired, so the app stops offering a
 * release for exact copies as soon as its evidence stops qualifying (and starts once it does).
 * The database refuses an ineligible release whatever a cached page still shows.
 */

const UNAVAILABLE: EditState = { status: "error", message: "The catalog isn't available right now. Try again later." };

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
const whole = (text: string) => (/^\d{1,18}$/.test(text) ? Number(text) : null);

/** Where to come back to: a catalog staff page only, never anywhere else. */
function backPath(formData: FormData): string {
  const back = field(formData, "back");
  return /^\/admin\/catalog\/(releases\/)?[0-9a-f-]{36}$/.test(back) ? back : "/admin/catalog/evidence";
}

async function signedIn() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getClaims();
  return auth?.claims?.sub ? supabase : null;
}

function failed(error: { message: string } | null, back: string): EditState | null {
  if (!error) return null;
  if (error.message === "reauthentication required") return { status: "stepup", message: evidenceErrorMessage(error.message), href: stepUpHref(back) };
  return { status: "error", message: evidenceErrorMessage(error.message) };
}

function done(back: string, notice: string): never {
  updateTag(CATALOG_TAG);
  refresh();
  redirect(`${back}?notice=${notice}#evidence`);
}

/** Records evidence for the release at the revision the editor read. Pending until another editor accepts it. */
export async function recordEvidence(_state: EditState, formData: FormData): Promise<EditState> {
  const back = backPath(formData);
  const releaseId = field(formData, "release_id");
  const revision = whole(field(formData, "revision"));
  const kind = field(formData, "kind");
  const note = field(formData, "note").replace(/\s+/g, " ").trim();
  const reference = field(formData, "source_reference").trim();
  const reason = readReason((name) => field(formData, name));
  if ("error" in reason) return { status: "error", message: reason.error };
  if (!UUID.test(releaseId) || revision === null) return { status: "error", message: evidenceErrorMessage("record unavailable") };
  if (!EVIDENCE_KINDS.some((k) => k.value === kind) || note.length < 20 || note.length > 500 || reference.length > 500) {
    return { status: "error", message: evidenceErrorMessage("invalid evidence") };
  }
  const supabase = await signedIn();
  if (!supabase) return UNAVAILABLE;
  const { error } = await supabase.rpc("record_release_evidence", {
    p_release: releaseId,
    p_expected_revision: revision,
    p_kind: kind,
    p_note: note,
    p_source_reference: reference || null,
    p_supplied_by: null,
    p_reason: reason.value,
  });
  const problem = failed(error, back);
  if (problem) return problem;
  done(back, "evidence_recorded");
}

/** Accepts evidence for the release's revision the editor read (or attests it again after an edit). */
export async function acceptEvidence(_state: EditState, formData: FormData): Promise<EditState> {
  const back = backPath(formData);
  const evidenceId = field(formData, "evidence_id");
  const revision = whole(field(formData, "revision"));
  const reason = readReason((name) => field(formData, name));
  if ("error" in reason) return { status: "error", message: reason.error };
  if (!UUID.test(evidenceId) || revision === null) return { status: "error", message: evidenceErrorMessage("evidence unavailable") };
  const supabase = await signedIn();
  if (!supabase) return UNAVAILABLE;
  const { error } = await supabase.rpc("accept_release_evidence", { p_evidence: evidenceId, p_expected_release_revision: revision, p_reason: reason.value });
  const problem = failed(error, back);
  if (problem) return problem;
  done(back, "evidence_accepted");
}

async function decide(formData: FormData, rpc: "reject_release_evidence" | "withdraw_release_evidence", notice: string): Promise<EditState> {
  const back = backPath(formData);
  const evidenceId = field(formData, "evidence_id");
  const reason = readReason((name) => field(formData, name));
  if ("error" in reason) return { status: "error", message: reason.error };
  if (!UUID.test(evidenceId)) return { status: "error", message: evidenceErrorMessage("evidence unavailable") };
  const supabase = await signedIn();
  if (!supabase) return UNAVAILABLE;
  const { error } = await supabase.rpc(rpc, { p_evidence: evidenceId, p_reason: reason.value });
  const problem = failed(error, back);
  if (problem) return problem;
  done(back, notice);
}

export async function rejectEvidence(_state: EditState, formData: FormData): Promise<EditState> {
  return decide(formData, "reject_release_evidence", "evidence_rejected");
}

export async function withdrawEvidence(_state: EditState, formData: FormData): Promise<EditState> {
  return decide(formData, "withdraw_release_evidence", "evidence_withdrawn");
}

// Without JavaScript: a stale verification goes straight to step-up, coming back to the page.
type Action = (state: EditState, formData: FormData) => Promise<EditState>;
async function plain(action: Action, formData: FormData): Promise<void> {
  const state = await action({ status: "idle", message: null }, formData);
  if (state.status === "stepup" && state.href) redirect(state.href);
}
export async function recordEvidenceFromForm(formData: FormData) { await plain(recordEvidence, formData); }
export async function acceptEvidenceFromForm(formData: FormData) { await plain(acceptEvidence, formData); }
export async function rejectEvidenceFromForm(formData: FormData) { await plain(rejectEvidence, formData); }
export async function withdrawEvidenceFromForm(formData: FormData) { await plain(withdrawEvidence, formData); }
