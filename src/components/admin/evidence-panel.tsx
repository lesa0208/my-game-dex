import { EditForm, ReasonField } from "@/components/admin/edit-form";
import { AdminField, adminControl, adminSelect, adminTextarea } from "@/components/admin/form-controls";
import { RecordSection } from "@/components/admin/records";
import { StepUpNotice } from "@/components/admin/review-panel";
import { formatDay } from "@/features/collection/details";
import {
  acceptEvidence,
  acceptEvidenceFromForm,
  recordEvidence,
  recordEvidenceFromForm,
  rejectEvidence,
  rejectEvidenceFromForm,
  withdrawEvidence,
  withdrawEvidenceFromForm,
} from "@/features/evidence/actions";
import { acceptProblemText, EVIDENCE_KINDS, evidenceKindLabel } from "@/features/evidence/form";
import type { EvidenceItem, ReleaseEvidence } from "@/features/evidence/queries";

/**
 * M18b 4B-1d: a physical release's evidence, on its record and on a submission's review. Catalog
 * staff only (the page is, and the read checks it). The database decides every action; this
 * offers only what it would allow the viewer and says why not otherwise. Evidence is private:
 * its source reference is for staff and never shown publicly, and it grants no right to show
 * any image.
 */

function statusText(item: EvidenceItem, revision: number) {
  switch (item.status) {
    case "pending":
      return "Pending: not accepted yet";
    case "accepted":
      return item.current ? `Accepted for revision ${item.attested_revision}, the current one` : `Accepted for revision ${item.attested_revision}; the release is now at revision ${revision}`;
    case "rejected":
      return "Rejected";
    case "withdrawn":
      return "Withdrawn";
  }
}

function statusTone(item: EvidenceItem) {
  if (item.status === "accepted" && item.current) return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  if (item.status === "accepted" || item.status === "pending") return "border-amber-300/30 bg-amber-300/10 text-amber-100";
  return "border-white/15 bg-white/[0.04] text-muted-foreground";
}

export function EvidencePanel({
  releaseId,
  evidence,
  back,
  recentMfa,
}: {
  releaseId: string;
  evidence: ReleaseEvidence | null;
  /** The page to come back to after an action. */
  back: string;
  recentMfa: boolean;
}) {
  if (!evidence) {
    return (
      <RecordSection id="evidence" title="Physical evidence">
        <p className="text-sm text-muted-foreground">The evidence can&apos;t be loaded right now.</p>
      </RecordSection>
    );
  }
  const { release, qualifies, items } = evidence;
  const open = ["unverified", "under_review", "published"].includes(release.status);
  return (
    <RecordSection id="evidence" title="Physical evidence">
      <div className="flex flex-col gap-4" data-evidence-panel={qualifies ? "qualifies" : "blocked"}>
        <p className="text-sm" data-evidence-summary="">
          {qualifies
            ? `Accepted evidence attests this release as it is now (revision ${release.revision}).`
            : `No accepted evidence attests this release as it is now (revision ${release.revision}). Until another editor accepts evidence for it, it can't be published and can't take exact copies.`}
        </p>
        <p className="text-xs text-muted-foreground">
          Evidence that the physical release exists exactly as recorded: private to catalog staff. It never makes an image displayable.
        </p>
        {!recentMfa && open ? <StepUpNotice path={back}>Recording and deciding evidence need a recent verification.</StepUpNotice> : null}

        {items.length ? (
          <ul className="flex flex-col gap-3" aria-label="Evidence for this release">
            {items.map((item) => {
              const problem = acceptProblemText(item.accept_problem);
              return (
                <li key={item.id} className="flex flex-col gap-2 rounded-lg border p-3" data-evidence-item={item.id} data-evidence-status={item.status} data-evidence-current={item.current ? "true" : "false"}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">{evidenceKindLabel(item.kind)}</p>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusTone(item)}`}>{statusText(item, release.revision)}</span>
                  </div>
                  <p className="text-sm break-words">{item.note}</p>
                  <dl className="grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)]">
                    {item.source_reference ? (
                      <>
                        <dt>Source (private)</dt>
                        <dd className="break-all text-foreground">{item.source_reference}</dd>
                      </>
                    ) : null}
                    <dt>Recorded</dt>
                    <dd>
                      {formatDay(item.recorded_at)}, for revision {item.recorded_revision}
                      {item.recorded_by ? `, by @${item.recorded_by}` : ""}
                      {item.recorded_by_me ? " (you)" : ""}
                      {item.supplied_by ? `, supplied by @${item.supplied_by}` : ""}
                    </dd>
                    {item.accepted_at ? (
                      <>
                        <dt>Accepted</dt>
                        <dd>
                          {formatDay(item.accepted_at)}
                          {item.accepted_by ? `, by @${item.accepted_by}` : ""}
                        </dd>
                      </>
                    ) : null}
                    {item.decided_at && item.status !== "accepted" ? (
                      <>
                        <dt>{item.status === "pending" ? "Decided" : item.status === "rejected" ? "Rejected" : "Withdrawn"}</dt>
                        <dd>
                          {formatDay(item.decided_at)}
                          {item.decided_by ? `, by @${item.decided_by}` : ""}
                          {item.decision_reason ? `: ${item.decision_reason}` : ""}
                        </dd>
                      </>
                    ) : null}
                  </dl>
                  {open && recentMfa ? (
                    <div className="flex flex-col gap-2">
                      {item.accept_problem === null ? (
                        <EditForm id={`accept-${item.id}`} recordId={item.id} action={acceptEvidence} plain={acceptEvidenceFromForm} submit={item.status === "accepted" ? `Attest for revision ${release.revision}` : `Accept for revision ${release.revision}`} pending="Accepting…" variant="default">
                          <input type="hidden" name="evidence_id" value={item.id} />
                          <input type="hidden" name="revision" value={release.revision} />
                          <input type="hidden" name="back" value={back} />
                          <ReasonField id={`accept-${item.id}`} />
                        </EditForm>
                      ) : problem && item.status !== "rejected" && item.status !== "withdrawn" ? (
                        <p className="text-xs text-muted-foreground" data-evidence-accept-problem={item.accept_problem}>
                          {problem}
                        </p>
                      ) : null}
                      {item.can_reject ? (
                        <EditForm id={`reject-${item.id}`} recordId={item.id} action={rejectEvidence} plain={rejectEvidenceFromForm} submit="Reject this evidence" pending="Rejecting…">
                          <input type="hidden" name="evidence_id" value={item.id} />
                          <input type="hidden" name="back" value={back} />
                          <ReasonField id={`reject-${item.id}`} />
                        </EditForm>
                      ) : null}
                      {item.can_withdraw ? (
                        <EditForm id={`withdraw-${item.id}`} recordId={item.id} action={withdrawEvidence} plain={withdrawEvidenceFromForm} submit="Withdraw this evidence" pending="Withdrawing…" variant="destructive">
                          <input type="hidden" name="evidence_id" value={item.id} />
                          <input type="hidden" name="back" value={back} />
                          <ReasonField id={`withdraw-${item.id}`} />
                        </EditForm>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No evidence is recorded for this release.</p>
        )}

        {open && recentMfa ? (
          <div className="border-t pt-3">
            <EditForm id={`record-evidence-${releaseId}`} recordId={releaseId} action={recordEvidence} plain={recordEvidenceFromForm} submit="Record evidence" pending="Recording…">
              <input type="hidden" name="release_id" value={releaseId} />
              <input type="hidden" name="revision" value={release.revision} />
              <input type="hidden" name="back" value={back} />
              <AdminField id="evidence-kind" label="Kind of evidence">
                <select id="evidence-kind" name="kind" required defaultValue="" className={adminSelect}>
                  <option value="" disabled>
                    Choose…
                  </option>
                  {EVIDENCE_KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </AdminField>
              <AdminField id="evidence-note" label="What it shows" hint="Which of the release's facts it confirms: label, box, product code, region, edition. 20 to 500 characters.">
                <textarea id="evidence-note" name="note" required minLength={20} maxLength={500} aria-describedby="evidence-note-hint" className={adminTextarea} />
              </AdminField>
              <AdminField id="evidence-source" label="Source reference (private)" hint="Where it's kept: an archive id or address. Only catalog staff see it.">
                <input id="evidence-source" name="source_reference" maxLength={500} autoComplete="off" aria-describedby="evidence-source-hint" className={adminControl} />
              </AdminField>
              <ReasonField id={`record-evidence-${releaseId}`} />
            </EditForm>
          </div>
        ) : null}
      </div>
    </RecordSection>
  );
}
