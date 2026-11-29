# Copy-to-release linking (M18b Phase 4B-1, 4B-1b and 4B-1c)

**Status:** database layer built on scratch only. It consists of these migrations:
- `20261224100000_m18b_copy_release_linking` (4B-1);
- `20261225100000_m18b_release_evidence_types` and `20261225100100_m18b_release_evidence` (4B-1b);
- `20261226100000_m18b_identity_safety` (4B-1c).

There is no interface or Undo yet. The product owner approved the direction on 2026-11-27, with the decisions below. [Phase 4B-1b](#phase-4b-1b-evidence-and-legacy-linking-safety) adds evidence-backed eligibility and closes legacy gaps L1 and L3. It ends with the decisions that remain open.

**Scope:** a collector who owns a physical copy whose exact release isn't identified says which published release it is. Only the copy's identity changes. The copy itself is never replaced or duplicated.

## Decisions (product owner, 2026-11-27)

1. **Conflicts block.** If the collector explicitly recorded a region or edition that differs from the release, the link is refused. No checkbox replaces a recorded value. A wrong record is corrected first through the audited identity edit on the copy's page (`set_my_copy_identity`, claim to claim), and the copy can then be linked.
2. **A missing value isn't a conflict.** The collector reviews the release and confirms the match explicitly. Nothing is ever identified automatically from game, platform or region alone.
3. **Identifying is not moving.** Identifying the exact release of a game copy is a different operation from Move, which can change a copy's game. Move keeps its own semantics. Gaps in the legacy functions are documented below and left unchanged until the product owner approves a change.

## The functions

| Function | Who | What |
| --- | --- | --- |
| `get_my_linkable_copies(release)` | signed-in, live session | The release as a linkable record (including its revision), and the caller's own active, unidentified copies of its game on its platform. The database compares each copy with the release. |
| `link_my_copy_to_release(copy, release, expected release revision, expected copy identity)` | signed-in, active account, live session | Links one of the caller's copies after checking every rule again on locked rows. |
| `private.release_link_problem(release)` | internal | The single eligibility rule, used by both functions. |
| `private.copy_link_conflicts(copy, release)` and `private.copy_link_comparison(copy, release)` | internal | The single conflict rule, used by both functions. |

Clients can't call the helpers. A client never decides whether a release is eligible or whether a conflict exists: the read reports the database's answer, and the link works it out again.

### What the read returns

- **The release:** id, revision, game, platform, region, edition kind and name, variant, and product code.
- **`linked_copies`:** how many of the caller's active copies are already on this release.
- **For each copy:**
  - `expected_copy`, the identity the link takes back;
  - what the owner recorded: region, edition kind and edition name;
  - completeness, overall condition, acquisition date, and whether the copy has notes;
  - a comparison for region and for edition: `same`, `not_recorded` or `conflict`;
  - the list of conflicts, and whether the copy can be linked.
- **Never returned:** the price, the note text or the storage location.

### What the link checks, in order (after locking)

1. A live session; a well-formed request; an active account (`is_active_user`).
2. **Locks**, taken in the catalog's order:
   - the caller's profile (`FOR KEY SHARE`);
   - the game, the release and the game-platform pairing (`FOR SHARE`);
   - the copy (`FOR UPDATE`).

   Exclusion, merge, withdrawal and publication all lock the game `FOR UPDATE` first, so each of them and a link run strictly one after the other.
3. **The copy:**
   - it must be the caller's (otherwise `item unavailable`);
   - a repeat of a request that already succeeded returns `changed: false`;
   - it must be active (otherwise `copy preserved`) and unidentified (otherwise `copy identified`; changing a linked copy is Move);
   - its identity must still be what was reviewed (otherwise `copy changed`).
4. **The release:**
   - it must be eligible; otherwise `release unavailable`, the same answer as for a release that doesn't exist;
   - it must be for the same game (otherwise `other game`) and the same platform (otherwise `other platform`);
   - its revision must still be the one reviewed (otherwise `release changed`).
5. **Conflicts:** `identity conflict`, with `DETAIL` naming `region`, `edition` or both.
6. **The update:**
   - only the identity columns change: `release_id` is set and the claim columns are cleared, as the identity constraint requires;
   - the history trigger records it as the owner's change, with the claim it replaced;
   - the result returns that claim as `previous`.

### Eligible releases

A release can receive a linked copy when it is published and not merged, it is verified, and its game and its game-platform pairing are published. This excludes:
- releases that are unverified, under review or rejected, including the caller's own submission;
- excluded and merged releases;
- releases whose pairing was withdrawn;
- releases whose game was excluded.

`verified_by` isn't required. It is cleared when the verifying editor's account is deleted, and the release stays verified.

**Evidence:** publishing a release means two-person review (M10c):
- a catalog editor who isn't the creator verifies the exact current revision, with a TOTP check in the last 10 minutes;
- the edition, media count and region (or a confirmed unknown region) must be recorded;
- the release is then published.

It does **not** require release-level source evidence: `private.release_evidence` is optional. M14a's evidence gate covers game-platform pairings, not releases. If the product owner wants evidence-backed eligibility for linking, or for publishing releases at all, it belongs in `private.release_link_problem` or in `publish_release`. Both functions follow that one rule. See the open questions.

## Conflicts and unknown values

| Owner recorded | Release says | Result |
| --- | --- | --- |
| no region | any region, including confirmed unknown | not a conflict |
| a region | the same region | same |
| a region | another region | **conflict (blocked)** |
| a region | region confirmed unknown | **conflict (blocked)**: linking would erase what the owner recorded |
| no edition kind or name | any edition | not a conflict |
| edition kind | the same kind | same |
| edition kind | another kind | **conflict (blocked)** |
| edition name | the same name, ignoring case (tidied as stored) | same |
| edition name | another name (for example "Player's Choice" against "Standard") | **conflict (blocked)** |

Claims never record a variant, product code or format, so those can't conflict. The interface shows them so the owner can check them against the label or box before confirming.

## What a link keeps

The link changes only the copy's identity columns. These stay exactly as they were:
- its id, owner, completeness and conditions, visibility, record status, and when it was added;
- its private details: acquisition date, price, currency, notes and storage location;
- its piece records. An unidentified copy has none, because pieces are listed per release.

No copy is created.

The claim the link replaces is kept in the copy's private identity history, as the owner's change (`get_my_copy_history`).

## Security review of the legacy linking and Move functions

The functions reviewed are `set_my_copy_identity` (M12a), its wrapper `relink_my_copy` (M7b-2a), the `collection_items` policies and grants, and `update_collection_item`.

**Sound, and unchanged:**
- Clients have no `UPDATE` grant on any identity column. Only `set_my_copy_identity`, catalog merges and maintenance change a copy's identity, and every change is recorded in the owner-only history.
- The copy must be the caller's, the account active and the session live. The platform never changes.
- Move keeps all details and piece records. M7b2a removed the M6 trigger that deleted unlisted pieces.
- `update_collection_item` can't change identity.

**Gaps.** None of them lets one collector touch another's data. All of them weaken what Phase 4B promises for identifying a copy:

| # | Gap | Today's behaviour | Who is affected | Impact of closing it |
| --- | --- | --- | --- | --- |
| L1 | A claim can be identified as an unpublished release | `set_my_copy_identity` and `relink_my_copy` accept the caller's own submission while it is unverified, under review or rejected (`lock_usable_release`). The copy page's picker only offers published releases, but a direct call is accepted. | Submitters linking copies of their own submissions | Refusing it for claim to release would stop submitters identifying their copy as their pending release, which M7b-2a allowed on purpose. Adding a copy of one's own pending release (`add_collection_item`) has the same rule. |
| L2 | Identifying can change the game | A claim on game A can be identified as game B's release on the same platform. The copy page labels this "Link to a release in the catalog". | Anyone using the copy page form or calling the RPC | Requiring the same game for claim to release would make the copy page's "search for another game" step change meaning: changing the game would become a separate, explicit Move. |
| L3 | Recorded region or edition silently replaced | Claim to release clears the claim columns, as the constraint requires. The old values survive only in history, and the confirm step doesn't point out conflicts. | Anyone using the copy page form | Applying decision 1 would refuse conflicting identifications there too. Collectors would have to correct the claim first: two steps instead of one. |
| L4 | No check against a stale view | The "request conflict" check only covers changes during the save itself. A release edited, or a copy changed in another tab, between viewing and confirming goes through. | Copy page form | Adding expected revision and identity would change both RPCs' signatures (a new overload, keeping the old ones until the interface moves). |

**Recommendation (needs approval before any change):**
- Move the copy page's "Link to a release in the catalog" (claim to release) onto `link_my_copy_to_release`, in Phase 4B-2.
- Keep `set_my_copy_identity` for claim corrections, for "leave unidentified", and for an explicit **Move** of a linked copy, including to another game.
- Then decide whether `set_my_copy_identity` should refuse claim to release outright (closing L1 to L4 for direct calls), or keep it as the deliberate Move path with a stricter confirm step. Until that decision, a direct RPC call can still identify a claim with Move's rules, as it could before 4B-1. 4B-1 adds no new bypass: the new function is stricter in every respect.

Two pgTAP assertions record today's Move behaviour (another game's release; the caller's own submission under review), so any later change is deliberate and visible.

## Proposed Undo (not built)

`undo_my_copy_link(copy, link event)`. The link would return the id of its history entry.

**It would refuse unless:**
- the copy is the caller's, the account active and the session live;
- the copy is still on the release that entry set, and is active;
- that entry is still the copy's **latest** identity change (no later move, correction, merge or maintenance change);
- the claim being restored is still valid: its game is published and the platform exists. It is checked by the same `can_claim` rule and locked like any claim;
- no piece record was added after the link. Pieces belong to releases, and a claim can't hold them; such pieces would have to be removed explicitly first.

**What it would do:**
- restore exactly the `previous` claim from that entry, through the owner's audited path. A new history entry is written, and nothing is deleted from history;
- change only identity, so details edited after the link (condition, notes, price) are never overwritten;
- answer a repeated undo with `changed: false`.

**Errors:** `undo unavailable` (a later change exists, or the copy moved), `game unavailable`, `pieces recorded`.

A time limit isn't needed for safety: the "latest entry" rule already guarantees nothing newer is overwritten. The interface may still offer Undo only right after linking.

## Tests

- **`supabase/tests/database/65_m18b_copy_release_linking.test.sql`** (94 assertions), covering:
  - grants, and both functions running as their owner with an empty search path;
  - the read: visitors, sessions, every ineligible release state, which copies are listed, the comparison values, and that private text never appears;
  - who may link: sessions, a visitor, a suspended account, another collector, a catalog editor, a missing copy, invalid requests;
  - every ineligible release, including the caller's own submission under review; another game; another platform; a preserved copy; an already identified copy;
  - conflicts, with nothing changed and no history written;
  - stale release revisions, a stale copy, and an owner correction after review;
  - a successful link: details, private row and pieces byte-for-byte unchanged, no new copy, one owner history entry;
  - repeats;
  - a verifier whose account was deleted;
  - rollback: a forced failure writing history leaves neither change behind;
  - Move's current behaviour.
- **`scripts/db-copy-linking-checks.mjs`** (45 checks; `npm run db:copy-linking-checks`, part of `db:test`) races real sessions:
  - two links of one copy to different releases;
  - the same request retried at once;
  - exclusion, in both orders;
  - a release edit, in both orders;
  - a merge;
  - taking the release, pairing and game out of the catalog;
  - the owner's correction in another tab;
  - removal of the copy;
  - each time: no deadlock and no duplicate.

  It refuses every stack but scratch and test.
- **Scratch only.** Synthetic accounts and titles, removed at the end of each run.

## Phase 4B-1b: evidence and legacy linking safety

The product owner decided on 2026-11-27:
1. Linking requires trustworthy, accepted evidence for the exact release.
2. Legacy gaps L1 to L4 are to be closed, keeping legitimate workflows. Where closing a gap changes an existing collector workflow incompatibly, the decision goes back to the product owner first.

### What existed

- **`private.release_evidence`** (M5) is import provenance. It records which provider record supplied each field, as machine-fetched data. It has no human review, no revision, and no accepted or withdrawn state. M14c-1 says it plainly: "a Wikidata listing is not evidence of a physical release".
- **The pairing gate (M14a and M14c-1)** is human-reviewed evidence for game-platform pairings only: a verification basis with an evidence note, and whoever confirms it never publishes it. Releases have no equivalent.
- **Release publication (M10c)** requires:
  - verification by an editor other than the creator, with a TOTP check in the last 10 minutes;
  - verification tied to the exact revision;
  - a complete record.

  It doesn't require evidence.

### The evidence model (migration `20261225100100`)

**`private.release_physical_evidence`.** Each row is evidence that a release exists physically exactly as recorded.
- **Kind:** item photos, an inspection of the item, a reference catalogue, publisher material, or a retail listing.
- **Note:** what it shows and which facts it confirms, checked by `private.evidence_note_ok`.
- **Reference:** a private source reference, never shown publicly.
- **Who:** the supplying member (for example a submitter who sent photos) and the recording editor.
- **Revisions:** the release revision it was recorded against, and, once accepted, the revision it attests.
- **Status:** `pending`, then `accepted`, `rejected` or `withdrawn`.
- **Access:** no client role or the importer can read or write the table; only the functions below can.

| Function | Who | Rules |
| --- | --- | --- |
| `record_release_evidence(release, expected revision, kind, note, reference, supplied_by, reason)` | catalog editor, TOTP in the last 10 minutes, reason given | For an unverified, under-review or published release, as it is now. The evidence starts as pending. |
| `accept_release_evidence(evidence, expected release revision, reason)` | another catalog editor, TOTP in the last 10 minutes | Attests the release's current revision. Can be repeated after the release changes, to attest the new revision. It is never allowed for whoever recorded or supplied the evidence, created the release, or submitted it. Unknown provenance needs an administrator. |
| `reject_release_evidence(evidence, reason)` | any catalog editor except the recorder | Pending evidence only. |
| `withdraw_release_evidence(evidence, reason)` | any catalog editor | Pending or accepted evidence. It only takes trust away. |

**Every function:**
- locks the release before its evidence, so withdrawing evidence and linking a copy run one after the other;
- writes an audit row (`catalog_evidence_recorded`, `_accepted`, `_rejected`, `_withdrawn`);
- is reachable only by signed-in staff sessions. The importer and maintenance sessions can't call them, so no automated path records or accepts evidence.

The product owner's rule that no agent acts as an editor stays a process rule. The database can't tell a person from software using a person's session.

**When evidence qualifies:** it must be accepted, and it must attest the release's current revision (`private.release_evidence_current`). As a result:
- **An edit to the release** (a new revision) leaves its evidence unqualified until an editor attests the new revision.
- **Withdrawn or rejected evidence** never qualifies.
- **Evidence for one release** never qualifies another.

**Consequences of withdrawal, rejection or a stale revision.** Only future links are refused. Copies already linked stay linked and their history is untouched: collector data is never rewritten. The release keeps its status. Removing a release from the catalog is still an exclusion, an editorial act of its own.

**No backfill.** No existing release is treated as evidence-backed. Evidence never authorizes displaying an image; that stays with the approved-image registry and its licensing.

**Eligibility.** `private.release_link_problem` = `private.release_identity_problem` (published, verified, not merged, game and pairing published) plus qualifying evidence. `get_my_linkable_copies` and `link_my_copy_to_release` use it.

### Every route to an identified copy (audit)

| Route | Called from | Before 4B-1b | Now |
| --- | --- | --- | --- |
| `link_my_copy_to_release` | not yet (4B-2) | published releases | **requires accepted evidence** for the current revision |
| `set_my_copy_identity`, release target | the copy page, through `relink_my_copy` (`moveCopy` in `src/features/collection/actions.ts`) | published, or the owner's own pending submission; any game on the platform; replaced the recorded claim; no check against a stale view | **L1 closed:** published only (catalog identity rule). **L3 closed:** a recorded region or edition the release contradicts is refused (`identity conflict`). Another game: still allowed (L2). No stale-view check (L4). No evidence required (decision A). |
| `set_my_copy_identity`, claim target | the copy page's "Change the region or edition" (`changeIdentity` in `src/features/collection/claim-actions.ts`) | claim corrections, leave unidentified | unchanged (no stale-view check: L4) |
| `relink_my_copy` | the copy page's Move form | wrapper of the above | follows it |
| `add_collection_item` | Add to collection, fast add (`addCopy`), and the submitter's copy (`src/features/submissions/actions.ts:125`) | published, or the submitter's own pending release | unchanged (decisions A and B) |
| direct `insert` into `collection_items` | none in the app; open to any client through the API | the same rule, by policy (`private.can_use_release`) | unchanged (decision A) |
| `add_unidentified_copy` | adding without a release | a claim, no release | unchanged |
| merges, exclusion and restore | catalog staff | move or preserve copies as catalog changes (history source `catalog`) | unchanged: editorial acts, not collector linking |

The app copes with every refusal now possible on the copy page: `relinkErrorMessage` explains `identity conflict` and points to "Change the region or edition". The picker already offered only published releases, so closing L1 changes nothing on screen.

### Decisions for the product owner

These close the remaining routes and need incompatible changes to existing workflows.

**A. Evidence for adding and moving.** Should a copy become identified as a release only when that release has accepted evidence, whatever the route (Add to collection, fast add, direct insert, Move)?
- **Recommended:** yes. Otherwise a collector reaches the same result by adding a new copy instead of linking.
- **Impact:**
  - "Add to collection" and fast add can only identify evidence-backed releases. For other releases they add an unidentified copy, which needs a 4B-2 interface change on the Physical Releases cards and in fast add.
  - Moving a linked copy is limited to evidence-backed releases.
  - Copies already on releases without evidence are kept unchanged.
  - **Real data:** none affected; the pilot and the demo have no published release.
  - **Test data:** scratch fixtures and many suites add copies of fixture releases; they would need synthetic accepted evidence.

**B. The submitter's copy.** Today submitting a release also adds the submitter's copy onto their own pending release (`add_collection_item`, shown as pending).
- **The risk:** if editors correct the release during review (region, edition), the copy silently follows the corrected record, which may no longer describe the physical copy. When the release is published, the copy becomes an identified copy that its owner never confirmed against the verified record.
- **Recommended:** add an unidentified copy with the submitted region and edition instead. Once the release is published with accepted evidence, the submitter links it through `link_my_copy_to_release`, seeing any conflict.
- **Impact:** the submission flow's "Add my copy" changes meaning, and existing copies on pending releases are kept as they are.

**C. Evidence before publication.**
- **The change:** `publish_release` and `approve_submission` would refuse a release without accepted evidence for its current revision. As with pairings (M14a), the editor who accepted the evidence wouldn't also publish.
- **Needed first:** an editorial interface for recording and deciding evidence. Without it, editors can't publish any release from the app.
- **Impact:**
  - the pilot's editorial path (for example Joe & Mac 3) would need evidence, which it needs anyway;
  - 21 pgTAP files, about 13 scripts and 4 fixtures publish releases and would need synthetic evidence;
  - releases already published are kept and stay without evidence (no backfill).

**D. L2 and L4 on the legacy function.** Replace release targets in `set_my_copy_identity` and `relink_my_copy` with two functions:
- `link_my_copy_to_release` for identifying a copy within its own game;
- an explicit `move_my_copy(copy, release, expected copy, expected release revision, confirm another game)` for a deliberate Move, to another game or to another release of a linked copy, evidence-backed per decision A.

`set_my_copy_identity` would keep claim corrections and "leave unidentified", with an expected identity (L4). The old release targets would be refused.
- **Impact:**
  - the copy page's Move and identity forms send what the owner reviewed (hidden values, no visual change);
  - a move to another game gets one explicit confirmation ("This moves your copy to another game");
  - a stale form is refused with "This copy changed. Reload."

**Order:** A, B and D can follow in one migration together with the 4B-2 interface. C needs the editorial evidence interface first.

## Phase 4B-1c: evidence and identity safety, finalized

The product owner approved decisions A to D on 2026-11-27. Migration `20261226100000_m18b_identity_safety` is on scratch only, with a rollback.

### Publication (C)

- **The checks:** `publish_release` refuses a release without accepted evidence for its current revision (`evidence required`). It also refuses one whose qualifying evidence was all accepted by the publisher (`independent evidence required`), as M14a keeps confirming and publishing apart. `approve_submission` publishes through it, so approvals are gated the same way.
- **Order:** the checks come after every existing check, so earlier errors (not verified, game not verified, own record, MFA) keep their order. Independent human approval, MFA, revision-bound verification and the audit are unchanged.
- **The guard:** the status guard (`guard_submitted_record`) refuses any other client-session publication of a release without qualifying evidence.
- **Revision carry-over:** publishing changes only the release's status and submitter, which counts as a new revision. The qualifying evidence is carried to that revision in the same transaction, and the publication's audit row lists it. Any later edit to the release invalidates the evidence until an editor attests it again.
- **What doesn't count as evidence:** `published`, `verified_at`, imported provider records and game-platform evidence never count.
- **Consequence: new publication is blocked in the app.** Until the editorial evidence interface below exists, editors can't publish a release from the app, because nothing in it records or accepts evidence. This is by design. Real stacks aren't affected yet: the pilot and the demo aren't migrated and have no release pending publication with evidence.

### Exact-release assignment (A)

A copy becomes identified as a release from a client session only when the release can take an exact copy now (`private.release_link_problem`: published, verified, not merged, game and pairing published, accepted evidence for its current revision). The copy triggers enforce it for every insert and every identity change from a client session, so no route bypasses it:

| Route | Called from | Safeguard |
| --- | --- | --- |
| `add_collection_item` | Add to collection, fast add, collector fast add, the Explore quick add | trigger (A): refused with `release unavailable`; the app says so and offers adding without a release as a separate choice |
| direct `insert` into `collection_items` | none in the app; open to clients through the API | the same trigger |
| `link_my_copy_to_release` | copy page (identify within the game), 4B-2 | its own checks and the trigger |
| `move_my_copy` | copy page (Move) | its own checks (expected copy and revision, a confirmed change of game, no conflicting claim, never another platform) and the trigger |
| `set_my_copy_claim` | copy page ("Change the region or edition", "Not sure it's this release?") | expected copy; game and platform kept; claim only (no release) |
| `set_my_copy_identity`, `relink_my_copy` | nothing (were the copy page) | execute revoked from clients |
| `merge_release` (editors) | catalog merges | the trigger: copies move onto a target only while its evidence qualifies (editors attest it first) |
| exclusion and restoration | catalog | no copy changes release (preservation only) |
| maintenance sessions | operators, migrations, tests | earlier rule (published, or the owner's own submission); not a client path |

Existing copies are never rewritten: copies on releases without qualifying evidence keep them.

### Collector submissions (B)

- **Release submissions for a published game:** the submitter's copy is added unidentified (`add_unidentified_copy`), with the submitted platform, region and edition, never on the pending release. Once the release is published with accepted evidence, the submitter identifies it through the safe link.
- **New-game submissions:** the game isn't published, and a claim needs a published game, so no copy is recorded. The submission page says the copy can be added once the game is in the catalog.
- **Existing records:** copies made on pending submissions before 4B-1c are kept as they are, and the tests read such records.

### Move and corrections (D)

- **Identifying** an unidentified copy within its game: `link_my_copy_to_release`.
- **A deliberate Move:** `move_my_copy`.
  - It moves a linked copy to another release of its game, or a copy to a release of another game. The latter needs the owner's explicit confirmation (`confirm other game`; the copy page shows a required checkbox).
  - A claim moving within its own game is refused as `identify instead`.
  - It never crosses platforms, and never replaces a conflicting recorded region or edition.
  - A preserved copy may still move, and becomes active again.
- **Corrections:** `set_my_copy_claim` corrects a claim, or leaves a linked copy unidentified, within its game and platform.
- **Stale requests:** all three take the copy as the owner saw it (`expected_copy`); link and move also take the release revision. The database compares both with the locked rows, so a form field is never trusted on its own.
- **What the page asks the database:** `get_my_move_target(copy, release)` tells the copy page what a Move would do (identify or move, another game, conflicts, the revision to send back).
- **What the public picker says:** `get_release_picker` says of each release whether it can take an exact copy now (`exact_copy`). It never gives the revision or anything about evidence, which public reads don't name.

### When accepted evidence becomes invalid

- **Status is derived, not stored.** No new release status is added. Evidence is current, stale (accepted for an older revision) or withdrawn.
- **Collectors:** they see only whether a release can take an exact copy now. Cards say "Not yet confirmed for exact-copy tracking". Add, link and move are refused, and existing copies and their history stay intact.
- **Release status:** withdrawal doesn't unpublish anything.

**Proposed editorial mechanism:**
- **A worklist:** "Published releases without current evidence" (stale or withdrawn), on the existing catalog review queue.
- **Outcomes:** an editor either attests the evidence again or records new evidence (another editor accepts it), or excludes the release through the existing exclusion, which preserves copies.
- **No automatic action:** nothing is deleted or unpublished automatically.

### Minimal editorial evidence interface (proposal, not built)

1. **Read:** `get_release_evidence(release)` for catalog editors with a verified session. It returns each piece's kind, note, private reference, supplier, recorder, status, the revision it attests against the current one, and the actions the caller may take.
2. **A "Physical evidence" panel** on the existing editor release record page and the submission review page:
   - **The list:** stale evidence is marked.
   - **"Record evidence":** kind, a note of at least 20 characters, a private reference, and optionally the supplying member by handle.
   - **Per row:** "Accept for revision N" (not shown to the recorder, supplier, creator or submitter, and asks for a recent TOTP check), "Reject" and "Withdraw".
3. **Publish and Approve buttons:** disabled until qualifying independent evidence exists, saying why.
4. **The worklist filter** described above.

No uploads in the first version. References point to privately held material. A private evidence store would come later and stay separate from the public image registry and its licensing.

### Remaining before Phase 4B-2

1. **The editorial evidence interface,** without which no release can be published from the app (see above).
2. **New-game submissions:** keeping the submitter's copy before the game is published needs either claims on one's own pending game (a change to what claims may point at) or a later reminder. This is a product decision.
3. **The Explore quick add dialog** explains the refusal, but doesn't yet mark releases that can't take an exact copy before they're chosen. That is 4B-2 polish.
4. **Not run:**
   - the mutation runners;
   - suites that need the demo or pilot stacks;
   - `security-mutations.mjs`, which still names the revoked functions in its mutation list.
