import "server-only";

import { createSupabaseServerClient } from "@/features/auth/server";
import { UUID } from "@/features/collection/uuid";

/**
 * M18b 4B-1d: a physical release's evidence and the evidence worklist, for catalog editors,
 * read with their own session through get_release_evidence and list_releases_needing_evidence,
 * which check the caller themselves. Never cached: editors see the evidence as it is now.
 */

export type EvidenceItem = {
  id: string;
  kind: string;
  note: string;
  source_reference: string | null;
  supplied_by: string | null;
  recorded_by: string | null;
  recorded_by_me: boolean;
  recorded_at: string;
  recorded_revision: number;
  status: "pending" | "accepted" | "rejected" | "withdrawn";
  attested_revision: number | null;
  current: boolean;
  accepted_by: string | null;
  accepted_at: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  /** Null: the caller may accept (or attest again). Otherwise why not. */
  accept_problem: string | null;
  can_reject: boolean;
  can_withdraw: boolean;
};

export type ReleaseEvidence = {
  release: { id: string; status: string; revision: number };
  qualifies: boolean;
  publishable_by_me: boolean;
  items: EvidenceItem[];
};

export type EvidenceWorkItem = {
  id: string;
  game: { id: string; title: string } | null;
  platform: string | null;
  region: string;
  edition_name: string | null;
  variant_name: string | null;
  product_code: string | null;
  revision: number;
  state: "stale" | "withdrawn" | "pending" | "none";
  copies: number;
};

/** A release's evidence, or null when it can't be read (or the release doesn't exist). */
export async function getReleaseEvidence(releaseId: string): Promise<ReleaseEvidence | null> {
  if (!UUID.test(releaseId)) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("get_release_evidence", { p_release: releaseId });
  if (error || typeof data !== "object" || data === null) return null;
  return data as ReleaseEvidence;
}

/** One page of published releases without accepted evidence for their current revision. */
export async function listReleasesNeedingEvidence(after: string | null): Promise<{ items: EvidenceWorkItem[]; next_after: string | null } | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("list_releases_needing_evidence", { p_after: after && UUID.test(after) ? after : null, p_limit: 50 });
  if (error || typeof data !== "object" || data === null) return null;
  return data as { items: EvidenceWorkItem[]; next_after: string | null };
}
