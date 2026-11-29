# Pending collection entries (M18b proposal, not built)

**Status:** superseded on 2026-11-28. The product owner replaced this proposal with private games ([private-games-discovery-m19.md](private-games-discovery-m19.md)); existing submission workflows are unchanged. Kept as the record of what was considered.

**The problem.** Since 4B-1c, a collector who submits a game the published catalog doesn't have can't record their copy:
- a copy on the pending release would follow an editor's corrections silently, and isn't evidence-backed;
- an unidentified copy (a claim) must name a *published* game (`private.can_claim`).

The collector still needs to track the physical game they own.

## What exists today

| Record | What it holds | Who sees it |
| --- | --- | --- |
| `public.catalog_change_requests` | The submission: `submitted_by`, `game_id`, `release_id`, `details` (the collector's original entry, as submitted), `status` (open, in review, changes requested, approved, rejected, withdrawn, merged), `version`, `merged_into_release_id` | the submitter and catalog staff |
| `private.submission_requests` | The form's request id, so a resent form makes no second submission | nobody directly |
| `public.games` and `public.releases` | the pending game and release the submission created, which editors may correct | catalog staff (and the submitter, through their submission) |
| `public.collection_items` with `collection_item_private` and `collection_item_components` | copies: on a release, or claims on a published game and platform; their private details | the owner |

Editors correct the *release* record during review. The submission's `details` keep what the collector entered, and corrections never write back to them.

## Requirements (product owner)

The collector sees their pending item. Their original information is preserved. It is marked unverified and private, and it is never counted as an evidence-backed release. Editorial corrections don't rewrite it. After publication, the collector explicitly confirms the move to a regular copy. No duplicates are made. Rejected, withdrawn and duplicate submissions have defined behaviour.

## Options

### A. Claims on one's own pending game

Relax `can_claim` so a collector may claim a game they submitted while it's pending.

- **For:** it reuses copies as they are, so the item appears in My Collection at once.
- **Against:**
  - a claim's game can still be corrected or merged by editors, so the claim follows those changes (a silent rewrite of what the item is);
  - claims become entangled with exclusion and merge preservation rules for unpublished games;
  - counts and shelves must learn a new "pending game" state everywhere a claim is read;
  - privacy rules for unpublished games (only the submitter and staff see them) leak into every collection read.
- **Risk:** high. It changes a core invariant (claims name published games) that M12a built exclusion and merge handling around.

### B. The pending entry lives on the submission (recommended)

The collector's copy, before the game is published, is part of their submission. It is not a collection row.

- **Data:**
  - **Stored:** the submission gains the collector's private copy details: a `collector_copy` block (completeness, condition, acquisition date, price, notes, storage location), validated as `update_collection_item` validates them.
  - **Never changed by editors:** the submission's `details` already hold the identity as entered (platform, region, edition, format).
  - **Reserved id:** the copy's future id is the submission's request id, as today.
- **Where it appears:**
  - **My Collection:** a "Pending" group, read from the collector's own submissions: "Submitted, not in the catalog yet", private.
  - **Shelves and statistics:** excluded. It is never a copy, so it's never counted as owned or evidence-backed.
- **After publication:**
  - The submission page and the pending entry offer **"Add it to my collection"**, which shows the published release beside what the collector entered: the same comparison as linking.
  - Confirming calls one new function, `convert_pending_entry(submission, expected_release_revision, choice)`. It creates exactly one copy, with the request id, so a repeat returns the same copy:
    - on the release, through the safe link rules (evidence-backed, same game and platform, recorded region and edition compared; a conflict asks the collector to choose);
    - or as a claim on the now-published game.
  - The copy carries the stored private details. The entry is then marked converted.
- **Other outcomes:**

  | Outcome | Behaviour |
  | --- | --- |
  | Rejected or withdrawn | The entry stays on the submission, labelled "Not added to the catalog". The collector can discard it, or convert it into a claim on another published game they choose (a deliberate Move-like step, confirmed). Nothing is deleted automatically. |
  | Duplicate (merged into an existing release) | The entry offers conversion against the release it was merged into, with the same comparison and confirmation. |
  | Approved, collector never confirms | It stays pending until they do. A notification on approval says it can be added. |

- **Risk:** low.
  - The collection invariants are untouched.
  - The reads are owner-only, through the existing submission functions.
  - Privacy follows the submission's (submitter and staff).

### C. A separate pending-entries table

A new private table of pending copies.

- **Against:** a second collection system, with its own privacy, counts and history. This is what the product owner asked to avoid.

## Recommendation: B

**Data model impact** (for approval):
- one column on `catalog_change_requests`, or a one-to-one private table keyed by the request, holding the collector's private copy details;
- two owner functions: `convert_pending_entry` and `discard_pending_entry`;
- one owner read: pending entries for My Collection;
- the existing submission functions write the details at submission time.

There are no changes to `collection_items`, claims, shelves or statistics, and no backfill. Copies made on pending releases before 4B-1c stay as they are.

**Tests to add:**
- the original entry is preserved through editor corrections;
- conversion makes exactly one copy, through the link rules, and repeats are idempotent;
- a conflict asks the collector to choose, never replacing silently;
- rejected, withdrawn and duplicate outcomes;
- privacy: no other collector sees an entry;
- counts exclude pending entries.
