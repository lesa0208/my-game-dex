# ACP-1: automated catalog publication

**Status, 2026-12-01:** implemented on branch `acp-1-auto-publication` and rehearsed on the scratch stack, on a copy of the demo. Not applied to the real demo, the pilot or any hosted database.

My Game Dex is automation-first. A reliable record from a cleared source is published by an explicit, machine-checked policy, without a person reviewing it. Uncertain records stay staged and unpublished, each with machine-readable reasons. The editorial workflow (batch review, `verify_game_platform`, `publish_game_identity`) is unchanged and remains the path for exceptions.

## The pipeline

1. **Fetch.** Wikidata (CC0, cleared), complete per platform: `catalog-demo.mjs`'s query and `catalog-b1.mjs`'s rate-limited entity fetch.
2. **Hold duplicate candidates.** `node scripts/catalog-auto-publish.mjs holds` runs the dry run against the target catalog's export and writes an editorial-notes file. It holds every record that has a same-platform title match, a title collision within the batch, or a shared IGDB or MobyGames id.
3. **Stage.** `catalog-import.mjs import --entities --notes <holds>`, as `catalog_importer`. Held records are staged with their reason and never applied, so they create no game and no pairing.
4. **Assess.** `catalog-auto-publish.mjs evaluate --run <id>` is read only. It applies the policy in the database and gives counts by evidence category and reason.
5. **Publish.** `catalog-auto-publish.mjs publish --run <id> --evidence …` calls `private.auto_publish_import_run` in chunks (one transaction each) until nothing remains.

The policy is enforced by the database (migration `20270103100100`), from the run's own stored records. Only the database owner can call it: an operator step, like provider clearance. It takes a run, never a game id.

## The policy, `acp-1`

A record is published only when every rule holds. Each failing rule is a reason (in brackets).

| Rule | Reasons when it fails |
|---|---|
| The run is completed, from Wikidata, for a covered platform, and its provider is still cleared against the run's terms | the whole run is refused |
| The record was applied (matched or promoted) and wasn't held or ignored at staging | `not_applied`, `held_at_staging`, `ignored_at_staging` |
| Its risk assessment is valid and bound to the run's snapshot | `risk_assessment: …` |
| It is fully clean: every flag is informational only, and there is no critical signal | `flag: …`, `critical: …` |
| Read again from the stored source: a video game and nothing else, stating the platform, with an English label, dated to the month or day, at most one IGDB and one MobyGames id, its platform date within the retail era, and no unclassified distribution format | `source_not_video_game`, `source_other_type`, `source_platform_missing`, `title_not_english_label`, `release_date_imprecise`, `external_ids_multiple`, `platform_date_outside_era`, `distribution_format_unclassified` |
| The game is active, linked to exactly this Wikidata item, created by an import (if not yet published), and has no open change request | `game_unavailable`, `wikidata_link_conflict`, `game_origin_not_import`, `change_request_open` |
| The pairing exists and is neither excluded nor rejected | `pairing_missing`, `pairing_unavailable` |
| No other active game on the platform shares its title key, compact key or main-title key, and no other game shares its IGDB or MobyGames id. A different Wikidata id never makes two such games distinct | `duplicate_candidate_same_platform`, `external_id_shared` |
| Physical existence: one enabled evidence category (below) | `physical_evidence_missing`, `physical_evidence_conflicting`, `evidence_category_not_enabled: …` |

Missing optional facts (description, developer, publisher, genre, cover, label art, editions) never block publication, and nothing is invented to fill them. "Fully clean" keeps every exception flag a hold. A legitimate compilation, a game typed as something more than a video game, or a later digital reissue stays held for a person. Nothing about game classification changed.

## Physical evidence

A platform statement (P400) alone is never evidence.

| Category | What it is | Status |
|---|---|---|
| `explicit_physical_format` | A physical distribution format (P437) of the platform's medium (for the SNES: a Game Pak, a ROM cartridge, read-only memory), or "physical distribution", stated for this platform or for no platform in particular. A format made for another platform (its own Game Pak or disc) never counts | Evidence |
| `dated_market_release` | No physical format stated, but a publication date (P577) qualified with this platform **and** a place of publication (P291), to the month or day, within the platform's retail era, and no digital format that may apply to the platform | **Needs the product owner's decision**: enabled only with `--evidence …,dated_market_release` |
| Conflicting | A digital format that may apply to the platform, and no physical one | Held |
| Missing | Neither of the above | Held |

Why the second category is a decision. Before 2001, a dated release of a cartridge-platform game in a named market was a retail release. But the date is a release *event*, not a statement of the medium. Satellaview broadcasts and Nintendo Power downloads are the known SNES exceptions, and either could carry such a date if Wikidata files it under the SNES.

## What publication writes

- **The game.** If it isn't published yet: `verified_at`, a slug, status `published`. `verified_by` stays empty: no person verified it, and none is invented.
- **The pairing.**
  - `verified_at`, the game's revision, status `published`, `verified_by` empty.
  - A verification basis with `physical_eligibility: confirmed` (what the publication invariant requires), `confirmed_by: automated_policy`, `policy: acp-1`, the evidence category and the evidence itself, the Wikidata item, the snapshot hash, the run and the source record.
  - Its note begins "Confirmed by automated publication policy acp-1, not by a person".
- **The audit.** Each publication is recorded as `catalog_record_auto_published`, with no actor.
- **Decisions.** Every decision, published or held, is a row in `private.auto_publication_decisions` with the policy version, the run, the source record, the category, the evidence and the reasons.

Before a record counts, the publication invariant (`check_publication_of`) is checked for it. A refused record is held with the refusal as its reason, and the others go on.

## Safety

- **Repeatable.** A published pairing is never published again, and a repeated call changes nothing. Enabling a further evidence category publishes only its own records.
- **Resumable.** Each chunk is one transaction, and an advisory lock keeps one publisher per run. After an interruption, run it again.
- **No new powers.** No client role, `service_role` or `catalog_importer` can execute the functions or read the tables. Collector-facing authorization is unchanged.
- **Withdrawal and exclusion** apply to these records as to any other. Their rules hold: a published game's last platform isn't withdrawn, and collectors' copies are never changed.
- **Rollback:** `supabase/rollbacks/20270103100100_acp1_auto_publication.rollback.sql`. It refuses while the policy has published anything.

## Tests

- `supabase/tests/database/72_acp1_auto_publication.test.sql` (44 checks). It covers every evidence category and hold, a forged clean assessment, duplicates across Wikidata ids, idempotency, a refused record among good ones, privileges, and withdrawal with a collector's copy.
- `npm run auto-publish:test` (6 checks): the holds file, the summary, the stack guard, and the seed tables kept equal to `scripts/wikidata-entities.mjs`.
