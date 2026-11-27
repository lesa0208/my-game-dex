/**
 * M18b 4B-1c: clearly synthetic accepted physical evidence for releases a check script made, on
 * the scratch or test stack only. Publication now needs accepted evidence for a release's current
 * revision, accepted by someone other than its publisher, and a copy can be added or identified
 * as a release only while that evidence qualifies. Check scripts that publish or collect their own
 * synthetic releases give them this evidence first, recorded and accepted by two dedicated test
 * identities that never publish anything. The gate itself is unchanged; its own cases are in
 * pgTAP 66 and 67.
 *
 * The SQL runs as a maintenance session (the scripts' psql), never through the API.
 */

export const SYNTHETIC_EVIDENCE_RECORDER = "00000000-0000-4000-8000-0000000e71d1";
export const SYNTHETIC_EVIDENCE_ACCEPTOR = "00000000-0000-4000-8000-0000000e71d2";

/**
 * SQL giving every release matched by `where` (a condition on `r`, a public.releases row) accepted
 * synthetic evidence for its current revision, unless it already has some. Makes the two
 * identities on first use, with the fields GoTrue reads (M11a-5).
 */
export function syntheticEvidenceSql(where) {
  return `insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id,
                        confirmation_token, recovery_token, email_change_token_new, email_change, created_at, updated_at)
values ('${SYNTHETIC_EVIDENCE_RECORDER}', 'authenticated', 'authenticated', 'synthetic-evidence-recorder@example.test', now(), '00000000-0000-0000-0000-000000000000', '', '', '', '', now(), now()),
       ('${SYNTHETIC_EVIDENCE_ACCEPTOR}', 'authenticated', 'authenticated', 'synthetic-evidence-acceptor@example.test', now(), '00000000-0000-0000-0000-000000000000', '', '', '', '', now(), now())
on conflict (id) do nothing;
insert into private.release_physical_evidence (release_id, recorded_revision, kind, note, recorded_by, status, attested_revision, accepted_by, accepted_at, decided_by, decided_at)
select r.id, r.revision, 'item_photos', 'Synthetic check-script evidence, scratch only, never real evidence', '${SYNTHETIC_EVIDENCE_RECORDER}', 'accepted', r.revision,
       '${SYNTHETIC_EVIDENCE_ACCEPTOR}', now(), '${SYNTHETIC_EVIDENCE_ACCEPTOR}', now()
from public.releases r
where (${where})
  and not exists (select 1 from private.release_physical_evidence e where e.release_id = r.id and e.status = 'accepted' and e.attested_revision = r.revision);`;
}

/** SQL removing all synthetic evidence and the two identities (run at the end, before or after the releases go). */
export const syntheticEvidenceCleanupSql = `delete from private.release_physical_evidence where recorded_by = '${SYNTHETIC_EVIDENCE_RECORDER}' or accepted_by = '${SYNTHETIC_EVIDENCE_ACCEPTOR}';
delete from auth.users where id in ('${SYNTHETIC_EVIDENCE_RECORDER}', '${SYNTHETIC_EVIDENCE_ACCEPTOR}');`;
