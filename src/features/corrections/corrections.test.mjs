// Run with: npm run corrections:test. The catalog corrections forms' rules (CI-2 to CI-4) and the
// database's errors as fixed messages. The database tests (71_catalog_integrity) check the rules again.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { EVIDENCE_MAX, REASON_MAX, correctionErrorMessage, gameExclusionBlocker, readGameExclusion, readReason } from "./form.ts";

const reader = (values) => (name) => values[name] ?? "";

test("a reason is required, tidied and bounded", () => {
  assert.deepEqual(readReason(reader({ reason: "  Wrong   platform " })), { value: "Wrong platform" });
  assert.ok("error" in readReason(reader({ reason: "   " })));
  assert.ok("error" in readReason(reader({ reason: "x".repeat(REASON_MAX + 1) })));
});

test("a game exclusion needs a reason, the evidence and the acknowledgement", () => {
  const ok = { reason: "An adaptation catalogued as the original", evidence: "Wikipedia: released as a separate game", acknowledge: "yes" };
  assert.deepEqual(readGameExclusion(reader(ok)), { value: { reason: ok.reason, evidence: ok.evidence, acknowledge: true } });
  assert.ok("error" in readGameExclusion(reader({ ...ok, evidence: " " })), "no evidence");
  assert.ok("error" in readGameExclusion(reader({ ...ok, evidence: "x".repeat(EVIDENCE_MAX + 1) })), "evidence too long");
  assert.ok("error" in readGameExclusion(reader({ ...ok, acknowledge: "" })), "not acknowledged");
  assert.ok("error" in readGameExclusion(reader({ ...ok, reason: "" })), "no reason");
});

test("every refusal the correction functions raise has its own message; nothing else leaks", () => {
  const sql = readFileSync(new URL("../../../supabase/migrations/20270102100100_ci_catalog_integrity.sql", import.meta.url), "utf8")
    + readFileSync(new URL("../../../supabase/migrations/20261210100100_m12c_b1_m1_identity_publication.sql", import.meta.url), "utf8").split("create function private.pairing_withdrawal_plan")[1];
  const raised = [...new Set([...sql.matchAll(/raise exception '([a-z ]+)' using errcode = '(?:P0001|22023)'/g)].map((m) => m[1]))];
  const generic = correctionErrorMessage("something unexpected");
  for (const message of raised) assert.notEqual(correctionErrorMessage(message), generic, message);
  assert.equal(correctionErrorMessage("duplicate key value violates unique constraint"), generic);
  assert.match(correctionErrorMessage("last platform"), /exclude the whole game/);
  assert.match(correctionErrorMessage("reauthentication required"), /authenticator/);
});

test("each blocker of a game exclusion reads in words, and collector records are named as never changed", () => {
  assert.match(gameExclusionBlocker({ kind: "copies", count: 2 }), /never changed/);
  assert.match(gameExclusionBlocker({ kind: "release", status: "published" }), /published/);
  for (const kind of ["release", "copies", "merged_game", "submission", "compilation"]) assert.notEqual(gameExclusionBlocker({ kind }), gameExclusionBlocker({ kind: "other" }));
});
