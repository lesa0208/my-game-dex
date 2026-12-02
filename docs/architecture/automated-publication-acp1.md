# ACP-1: automated catalog publication

**Status, 2026-12-01:** policy `acp-1` final, as approved by the product owner. Rehearsed in full on the scratch stack, on a copy of the demo. The first real import is the SNES. **Since 2026-12-02 the policy is `acp-2`**, which keeps every rule below and covers every platform: see [ACP-2](automated-publication-acp2.md).

My Game Dex is automation-first. A reliable record from a cleared source is published by an explicit, machine-checked policy, without a person reviewing it. Uncertain records stay staged and unpublished, each with machine-readable reasons. The editorial workflow (batch review, `verify_game_platform`, `publish_game_identity`) is unchanged and remains the path for exceptions.

## The pipeline

1. **Fetch.** The complete Wikidata list for the platform (CC0, cleared), with `catalog-demo.mjs`'s query and `catalog-b1.mjs`'s rate-limited entity fetch.
2. **Hold.** `node scripts/catalog-auto-publish.mjs holds` writes an editorial-notes file. It holds:
   - every **duplicate candidate** from the dry run against the target catalog: a same-platform title match, a title collision within the batch, or a shared IGDB or MobyGames id;
   - every **known source error** listed for the platform in `scripts/catalog-known-source-errors.json`. That file is data, not policy.
3. **Stage.** `catalog-import.mjs import --entities --notes <holds>`, as `catalog_importer`. Held records are staged with their reason and never applied, so they create no game and no pairing.
4. **Assess.** `catalog-auto-publish.mjs evaluate --run <id> --evidence …` gives counts by evidence category and reason. It runs in a rolled-back transaction.
5. **Publish.** `catalog-auto-publish.mjs publish --run <id> --evidence …` calls `private.auto_publish_import_run` in chunks (one transaction each) until nothing remains.

The policy is enforced by the database (migration `20270103100100`), from the run's own stored records. Only the database owner can call it: an operator step, like provider clearance. It takes a run, never a game id.

## The policy, `acp-1`

A record is published only when every rule holds. Each failing rule is a reason.

| Rule | Reasons when it fails |
|---|---|
| The run is completed, from Wikidata, for a covered platform, and its provider is still cleared against the run's terms | the whole run is refused |
| The record was applied (matched or promoted) and wasn't held or ignored at staging | `not_applied`, `held_at_staging: <category>`, `ignored_at_staging` |
| Its risk assessment is valid and bound to the run's snapshot | `risk_assessment: …` |
| It is fully clean: every flag is informational only, and there is no critical signal | `flag: …`, `critical: …` |
| Read again from the stored source: a video game and nothing else, stating the platform, with an English label, dated to the month or day, at most one IGDB and one MobyGames id, its platform date within the retail era, and no unclassified distribution format | `source_not_video_game`, `source_other_type`, `source_platform_missing`, `title_not_english_label`, `release_date_imprecise`, `external_ids_multiple`, `platform_date_outside_era`, `distribution_format_unclassified` |
| The game is active, linked to exactly this Wikidata item, created by an import (if not yet published), and has no open change request | `game_unavailable`, `wikidata_link_conflict`, `game_origin_not_import`, `change_request_open` |
| The pairing exists and is neither excluded nor rejected | `pairing_missing`, `pairing_unavailable` |
| No other active game on the platform shares its title key, compact key or main-title key, and no other game shares its IGDB or MobyGames id. A different Wikidata id never makes two such games distinct | `duplicate_candidate_same_platform`, `external_id_shared` |
| Physical existence on the platform (below) | `physical_evidence_missing`, `physical_evidence_conflicting`, `inferred_evidence_not_permitted_on_platform`, `inferred_evidence_excluded: …`, `evidence_category_not_enabled: …` |

Missing optional facts (description, developer, publisher, genre, cover, label art, editions) never block publication, and nothing is invented to fill them.

"Fully clean" keeps every exception flag a hold. So these always stay unpublished:
- digital-only games;
- prototypes, cancelled games, ROM hacks and mods;
- compilations and other items typed as more than a video game;
- games that may appear on the platform only through a compilation.

A legitimate physical compilation is left for a person. Game classification is unchanged.

## Physical evidence: two categories

A platform statement (P400) alone is never evidence. Nor is an unqualified or unplaced date.

| Category | What it is | Recorded as |
|---|---|---|
| `explicit_physical_format` | A physical distribution format (P437) of the platform's medium (for the SNES: ROM cartridge, the SNES Game Pak, read-only memory), or "physical distribution", stated for this platform or for no platform in particular. A format made for another platform (its own Game Pak or disc) never counts | `physical_existence: explicit` |
| `dated_market_release` | **Inferred**, and only on a platform where inference is enabled. Today that is the SNES, by the product owner's decision of 2026-12-01; no other platform has it by default. No physical format is stated, but a publication date (P577) is qualified with this platform **and** a place of publication (P291), to the month or day, within the platform's retail era, and no digital format may apply to the platform | `physical_existence: inferred`, and the note begins "Inferred by automated publication policy acp-1, not by a person, and not a stated format" |

Inference is ruled out, from the source's own statements and with a stated reason, when:
- the item states a **broadcast platform**: Satellaview (Q1193565);
- every qualifying date is in a **market and period served by a download service**: Japan from 1997-09-30, Nintendo Power. No item states Nintendo Power, so the period stands in for the statement;
- the game was **first released before the platform launched**. A port, remake or compilation appearance needs explicit evidence.

The platform settings (`inferred_dated_release`, `inference_excluded_platforms`, `inference_excluded_windows` in `private.auto_publication_platforms`) are per platform. A platform without inference can't have exclusions, which is enforced by a check.

Neither category creates a release, edition, region or product code. Physical editions remain a separate source problem.

**Conflicting** means a digital format that may apply, and no physical one. **Missing** means none of the above. Both are held.

## Known source errors

`scripts/catalog-known-source-errors.json` lists source records known to be wrong for a platform. The `holds` step holds them at staging (category "known source error"), so they are never applied there. Their other platforms are untouched.

The first entry is Wikidata Q971338, Batman: The Animated Series. It is the 1993 Game Boy game; the SNES game is The Adventures of Batman & Robin (1994). The publication algorithm has no record-specific rule.

## What publication writes

- **The game.** If it isn't published yet: `verified_at`, a slug, status `published`. `verified_by` stays empty: no person verified it, and none is invented.
- **The pairing.**
  - `verified_at`, the game's revision, status `published`, `verified_by` empty.
  - A verification basis with `physical_eligibility: confirmed` (what the publication invariant requires), `confirmed_by: automated_policy`, `policy: acp-1`, the evidence category, `physical_existence` (explicit or inferred), the evidence itself, the Wikidata item, the snapshot hash, the run and the source record.
- **The audit.** Each publication is recorded as `catalog_record_auto_published`, with no actor.
- **Decisions.** Every decision, published or held, is a row in `private.auto_publication_decisions`.

Before a record counts, the publication invariant is checked for it. A refused record is held with the refusal as its reason, and the others go on.

## Safety

- **Repeatable.** A published pairing is never published again, and a repeated call changes nothing.
- **Resumable.** Each chunk is one transaction, and an advisory lock keeps one publisher per run. An interrupted chunk rolls back whole; run the command again.
- **Duplicate prevention is not idempotency.** Duplicates are held twice: at staging from the dry run, and in the database across Wikidata ids. Neither merges or deletes anything.
- **No new powers.** No client role, `service_role` or `catalog_importer` can execute the functions or read the tables.
- **Withdrawal and exclusion** apply as to any record. A published game's last platform isn't withdrawn, and collectors' copies are never changed.
- **Backups.** The demo backup's restore into scratch (`scripts/demo-restore-scratch.mjs`) blocks connections, waits for sessions to end, refuses unsafe states and logs failures. `scripts/demo-restore-scratch-checks.mjs`: with a reconnecting session, the earlier tool failed 1 of 3 runs and this one passed 10 of 10.
- **Rollback:** `supabase/rollbacks/20270103100100_acp1_auto_publication.rollback.sql`. It refuses while the policy has published anything.

## SNES rehearsal (scratch, a copy of the demo, 2026-12-01)

- **Source:** 1,431 Wikidata items (fetched 2026-12-01).
- **Staging:**
  - 39 held: 38 duplicate candidates and 1 known source error;
  - 1,243 games created and 149 records matched to existing games.

| Result | Records |
|---|---|
| Already public on the SNES | 109 |
| Published, explicit format | 228 |
| Published, inferred dated market release | 387 |
| Of the 615: new games / new SNES pairings for existing games | 605 / 10 |
| Held: missing physical evidence | 341 |
| Held: identity conflict (several IGDB or MobyGames ids, conflicting identifiers) | 108 |
| Held: distribution exception (digital, prohibited type, inference excluded, out of era) | 102 |
| Held: possible duplicate | 100 |
| Held: imprecise date or non-English title | 55 |
| Held: known source error | 1 |

Before and after: published games 703 → 1,308, published pairings 910 → 1,525, published SNES pairings 109 → 724. Every pre-existing game, pairing, IGDB link and record, collector copy, wish and account was identical afterwards.

**Why 109, not 112, are already public.** The demo has 112 published games with a SNES pairing, but 3 of those pairings are under review: Super Mario Bros. 3, Columns and Dr. Mario reached the SNES only through compilations. So 109 SNES pairings are published.

## Tests

- `supabase/tests/database/72_acp1_auto_publication.test.sql` (51 checks). It covers:
  - both evidence categories, recorded as explicit or inferred, and each inference exclusion;
  - inference refused on another platform, and another platform's Game Pak refused as evidence;
  - every hold, a forged clean assessment, and duplicates across Wikidata ids;
  - idempotency, a refused record among good ones, privileges, and withdrawal with a collector's copy.
- `npm run auto-publish:test` (7 checks): the holds file and known source errors, the summary, the stack guard, and the seed tables kept equal to `scripts/wikidata-entities.mjs`.
