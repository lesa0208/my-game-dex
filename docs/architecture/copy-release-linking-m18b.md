# Copy-to-release linking (M18b Phase 4B-1)

**Status:** database layer built on scratch only (migration `20261224100000_m18b_copy_release_linking`). There is no interface or Undo yet. The product owner approved the direction on 2026-11-27, with the decisions below.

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
