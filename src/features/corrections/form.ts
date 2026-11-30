/**
 * Catalog corrections (CI-2 to CI-4): withdrawing and restoring a game's platform pairing,
 * excluding and restoring a whole game. The rules for what staff enter, and the database's
 * fixed errors as messages. No server-only imports, so the unit tests and client forms can
 * use it. Administration is a fallback here: the catalog is filled and corrected by imports.
 */

export const REASON_MAX = 500;
export const EVIDENCE_MAX = 1000;

type Read = (name: string) => string;
type Result<T> = { value: T } | { error: string };

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

/** A staff reason, kept in the audit log. */
export function readReason(read: Read): Result<string> {
  const reason = tidy(read("reason"));
  if (!reason) return { error: "Give a reason for the record. Only staff see it." };
  if (reason.length > REASON_MAX) return { error: `The reason can be up to ${REASON_MAX} characters.` };
  return { value: reason };
}

export type GameExclusionInput = { reason: string; evidence: string; acknowledge: boolean };

/** What an administrator entered to exclude a game: a reason, the evidence, and the acknowledgement. */
export function readGameExclusion(read: Read): Result<GameExclusionInput> {
  const reason = readReason(read);
  if ("error" in reason) return reason;
  const evidence = read("evidence").trim();
  if (!evidence) return { error: "Name the evidence the decision rests on, such as a source and what it says." };
  if (evidence.length > EVIDENCE_MAX) return { error: `The evidence can be up to ${EVIDENCE_MAX} characters.` };
  if (read("acknowledge") !== "yes") return { error: "Confirm the effects listed above before excluding." };
  return { value: { reason: reason.value, evidence, acknowledge: true } };
}

/** The fixed errors from the correction functions, as messages for staff. */
export function correctionErrorMessage(message: unknown): string {
  switch (message) {
    case "not permitted":
      return "Only catalog editors can withdraw a platform, and only administrators can exclude or restore a game.";
    case "reauthentication required":
      return "Verify with your authenticator again, then try once more.";
    case "own record":
      return "You created this record, or withdrew this platform yourself, so another member of staff has to decide.";
    case "own exclusion":
      return "You excluded this game, so another administrator has to restore it.";
    case "record changed":
    case "request conflict":
      return "Something changed since you read this page. Reload it and try again.";
    case "preview stale":
      return "The game changed since you read this page. Review the effects again.";
    case "withdrawal blocked":
    case "exclusion blocked":
      return "Something listed above blocks this. Resolve it first.";
    case "last platform":
      return "This is the game's last platform, so it can't be withdrawn. If the game has no valid platform at all, an administrator can exclude the whole game.";
    case "acknowledgement required":
      return "Confirm the effects listed above before excluding.";
    case "record unavailable":
    case "game unavailable":
      return "This record isn't available: it may already have been excluded, merged or restored.";
    case "exclusion unavailable":
      return "This exclusion has already been restored, or doesn't exist.";
    case "exclusion changed":
      return "The game or one of its platforms has changed since it was excluded, so it can't be restored as it was.";
    case "reason required":
    case "invalid changes":
    case "invalid exclusion":
    case "invalid restoration":
      return "Check the reason and evidence, then try again.";
    default:
      return "It couldn't be saved. Try again.";
  }
}

/** A pairing's or game's status, for the corrections section. */
export function correctionStatusLabel(status: string): string {
  switch (status) {
    case "published":
      return "Published";
    case "unverified":
      return "Submitted";
    case "under_review":
      return "In review";
    case "rejected":
      return "Not approved";
    case "excluded":
      return "Excluded";
    case "merged":
      return "Merged";
    default:
      return status;
  }
}

/** The blockers of a game exclusion, in words. */
export function gameExclusionBlocker(b: { kind: string; count?: number | null; status?: string | null }): string {
  switch (b.kind) {
    case "release":
      return `A physical release${b.status ? ` (${correctionStatusLabel(b.status).toLowerCase()})` : ""} is still listed. Exclude or merge it first.`;
    case "copies":
      return `${b.count === 1 ? "A collector's copy or claim depends" : `${(b.count ?? 0).toLocaleString("en")} collectors' copies or claims depend`} on it. Collector records are never changed by a game exclusion.`;
    case "merged_game":
      return "Another game was merged into it.";
    case "submission":
      return "A submission about it is still open.";
    case "compilation":
      return "A compilation relation involves it. Remove or resolve the relation first.";
    default:
      return "Something else depends on it.";
  }
}
