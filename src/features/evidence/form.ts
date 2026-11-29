/**
 * M18b 4B-1d: the editorial evidence interface's fixed words. Nothing from the database reaches
 * the page as text: errors and refusals map to these.
 */

export const EVIDENCE_KINDS: { value: string; label: string }[] = [
  { value: "item_photos", label: "Photos of the item" },
  { value: "item_inspection", label: "The item, inspected in hand" },
  { value: "reference_catalogue", label: "A reference catalogue" },
  { value: "publisher_material", label: "Publisher material" },
  { value: "retail_listing", label: "A retail listing" },
];

export const evidenceKindLabel = (kind: string) => EVIDENCE_KINDS.find((k) => k.value === kind)?.label ?? kind;

/** Why the viewer can't accept a piece of evidence, from get_release_evidence's accept_problem. */
export function acceptProblemText(problem: string | null): string | null {
  switch (problem) {
    case null:
      return null;
    case "already current":
      return "Accepted for this revision.";
    case "own evidence":
      return "You recorded or supplied this evidence, so another editor accepts it.";
    case "own record":
      return "You created this release, so another editor accepts its evidence.";
    case "own submission":
      return "You submitted this release, so another editor accepts its evidence.";
    case "provenance unknown":
      return "Nobody knows who created this release, so only an administrator accepts its evidence.";
    default:
      return "This evidence can't be accepted now.";
  }
}

export function evidenceErrorMessage(message: unknown): string {
  switch (message) {
    case "reauthentication required":
      return "This needs a recent verification with your authenticator.";
    case "reason required":
      return "Say why, for the record.";
    case "invalid evidence":
      return "Describe what the evidence shows in at least 20 characters (at least 10 letters or digits), and choose its kind.";
    case "record changed":
      return "The release changed since this page was loaded. Reload it and check the evidence again.";
    case "record unavailable":
      return "This release can't take evidence now.";
    case "evidence unavailable":
      return "This evidence was already decided. Reload the page.";
    case "own evidence":
    case "own record":
    case "own submission":
    case "provenance unknown":
      return acceptProblemText(message) ?? "This can't be done by you.";
    case "not permitted":
      return "Only catalog editors can do this.";
    default:
      return "The evidence couldn't be saved. Try again.";
  }
}
