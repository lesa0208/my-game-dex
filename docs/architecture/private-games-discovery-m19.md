# Private games and automated catalog discovery (M19)

**Written for:** the product owner, deciding the direction. **Status:** approved 2026-11-28 (decisions below). **Phase 1, private games, is built** on the local branch `m19-private-games` (see [Phase 1 as built](#phase-1-as-built)); Phases 2 to 6 are not started.

**It replaces** the pending collection entry proposal ([pending-collection-entries-m18b.md](pending-collection-entries-m18b.md)). That proposal tied the collector's copy to an editorial submission. Here a private game is the collector's own record, and no submission is needed.

## The idea in one paragraph

A collector can always add a game:
- **in the catalog:** as today;
- **not in the catalog, but Wikidata identifies it:** as a private game anchored to that Wikidata item;
- **found nowhere:** as a private game with a title and a platform.

Private games are copies like any other: owner-only, on the shelves, in the statistics, never public. Separately, and in the background, identities that Wikidata reliably names are queued once each for the public catalog. When a public identity appears, the collector is told and links their private game with one confirmation. **The collector never waits for the catalog, and the catalog never needs a collector's private data.**

## What the audit found

| Area | Today | What it means here |
| --- | --- | --- |
| Copies (`collection_items`) | Two kinds: on a release, or a claim (a published game + platform, with optional region and edition) | A private game is a third kind of claim: the platform and region columns are reused, and the game is replaced by the private game |
| Who can read copies | Only the owner: the one read policy is `collection_items_read_own`, and every read is a `get_my_*` function. `can_view_collection` exists, but nothing uses it | No other user can see any copy today. Private games inherit that |
| Shelves and statistics | Group by the release's or the claim's platform. Unidentified copies already show the neutral shell and a claim line | Small changes: a private game supplies the title and the platform |
| Wikidata | App-side client and matcher (`lookUpWikidataGame`, `titleMatch`, regional titles, `rankCandidates`), one request at a time, `maxlag`, timeouts, retry with back-off, the operator's User-Agent. Results are CC0 | Reused as is for live discovery and the monthly recheck |
| IGDB | Scripts only. The app never calls IGDB. Enriches **existing published** games and never creates identities. A written interim authorization exists, with the partnership to be formalized; its scope for discovery is the open point (see Decisions recorded, 2) | Not used for discovery or identity creation until that scope is confirmed. It keeps enriching identities once they're public |
| Catalog import | Wikidata records are staged as source claims (`provider_records`), with one game per external id (`external_references`). Batch review with validation and sampling (M12c-B1, M14c) | The public import path already exists, deduplicated by Wikidata id |
| Publishing an identity | An independent human verifies it; someone confirms physical existence on the platform with evidence (M14a); a third editor publishes. Decision D-4 requires explicit human approval. Physical releases are separate (4B evidence) | **Automatic publication would change approved rules.** It's offered below as a decision, not assumed |
| Submissions | The submitter's copy is a claim, or nothing for a new game (since 4B-1c). The gap the M18c proposal tried to close | Private games close it without touching submissions |

## 1. The collector flow

```
Search  ──► found in My Game Dex ──► add as today (exact release, or unidentified)
   │
   └─► not found ──► "Search other sources" (Wikidata, on request)
                        │
                        ├─ one reliable match ──► "Add Joe & Mac 2 (SNES, 1994, Data East)"
                        │                          → a private game anchored to that item
                        ├─ several ──► the collector picks one, or "None of these"
                        └─ none / "None of these" ──► "Add a Private Game"
                                                       → title + platform; the rest optional
```

- **Add a Private Game.** Title and platform are required. Region, edition, completeness, conditions, acquisition and notes are optional, as on every copy. It's added at once, labelled **Private, only you**, and editable afterwards. **It creates no admin task.**
- **"Search other sources" is explicit.** It says what is sent: "the title and platform are looked up in Wikidata". Nothing else is sent. A private game can opt out of rechecks ("Don't look this up").
- **When a public identity appears** (now, or after a recheck), the private game shows **"This may be in the catalog: Joe & Mac 2 (SNES)"**, with **Link it** or **Not this game**.
  - Linking turns each of its copies into an ordinary unidentified copy of the public game, on the same platform. Region, edition, conditions, purchase and notes are kept, and the change is recorded in the copy's history.
  - **No physical release is ever assigned.** Choosing an exact release later is the existing, deliberate step (link to release, 4B).
- **The game page stays as it is.** A private game has no Game Details page. Its copy page is the existing copy page.

## 2. Provider matching and public import

**Matching** reuses the M15 rules:
- **Reliable:** Wikidata states the platform (P400) and the title is exact or one of its regional titles (`exact`, `regional_title`), with a single candidate.
- **Pick one:** several candidates, or a main-title or partial match only.
- **No match:** anything else. Nothing is guessed.

**Import into the public catalog:**
1. **One candidate per Wikidata item, ever.** A reliable match queues the item's id (not the collector, title text, region or notes) in a private queue, unique by Wikidata id. If the id is already a catalog game (`external_references`), nothing is queued: the collector is offered that game. A demand count (how many private games point at it) helps prioritize. Staff see only that number, never who.
2. **The existing importer fetches the item from Wikidata** and stages it as a source claim (`stage_records`), as in M12c-B1. Duplicate detection runs as today: same id, same title on the platform, aliases.
3. **Then one of two modes**, which is your decision (see Decisions):
   - **Mode A, no rule change.** Clean candidates go to the existing identity review as one-click items (section 4). Conflicts and duplicates are flagged first.
   - **Mode B, automatic publication** of the game identity and its platform pairing only, never a release. Only when every check passes:
     - a single anchored Wikidata item of the video-game kind;
     - the platform stated;
     - a physical distribution format stated for it (P437, such as a ROM cartridge or an optical disc);
     - no title or id conflict in the catalog;
     - the source cleared.

     Published by a system import actor, with full provenance and audit, a random sample re-checked by an editor afterwards, and reversible through the existing exclusion. Collectors' copies are kept either way.

     **This changes three approved rules:**
     - the human approval in D-4;
     - the independent verifier and publisher (D2);
     - the M14a physical-existence evidence, which would be replaced by the source's statement.

**Never:** a release is never published because a provider knows the game. Region, edition, packaging and artwork stay release-level evidence (4B).

## 3. Database and RLS changes (minimal)

One owner-only table, one column on copies, a private discovery table, and a handful of functions. Nothing is added to games, releases, Explore or search.

| Change | Detail |
| --- | --- |
| `public.private_games` | `id` (UUIDv7), `owner_id`, `title` (1–200, trimmed), `platform_id`, `wikidata_id` (nullable: the item the collector chose or confirmed), `lookup_opt_out`, timestamps. RLS: the owner only, with no client insert or update except through functions. Deleted with the account |
| `collection_items.private_game_id` | A third identity kind: `release_id` null, `claimed_game_id` null, `private_game_id` set, and `claimed_platform_id` set to the private game's platform by trigger. That keeps the shelf and statistics grouping unchanged. Region and edition reuse the claim columns. A check forces `visibility = 'private'` for these copies |
| `private.private_game_discovery` | Per private game: status (`due`, `no_match`, `ambiguous`, `match_available`, `linked`, `dismissed`, `failed`), `next_check_at`, attempts, last result (candidate ids only), and the claim token. Written only by the server's secret key, as submission enrichment is. The owner reads a summary through a `get_my_*` function |
| `private.catalog_identity_candidates` | Unique by Wikidata id: status, demand count, staged import record. No owner ids |
| Functions | `add_private_game_copy` (idempotent by id, as `add_collection_item`); `update_private_game` (a title or platform change makes it due again); `remove_private_game`; `link_private_game(private_game, game, expected)` (converts its copies to claims, records history); `dismiss_private_game_match`; server-only `claim_due_discoveries` and `record_discovery` |
| Reads | `get_my_collection`, `get_my_collection_item`, `get_my_collection_summary` and the export return the private game's title for this kind. `can_claim` is not loosened. Explore, `search_catalog`, game pages and public profiles are unchanged, because they never read copies |

**Guards and tests:** the new definer functions, the table and the audit actions join the pgTAP inventories (01, 03, 10, 14), and the scratch-only workflow applies.

## 4. The simpler admin experience (Review → Approve / Reject → Next)

These are small changes to existing pages, with no new dashboard:
- **A "Next" queue for identity candidates:** the existing identity review page, showing the next item after a decision. Duplicates and validation warnings are on top. Candidates that automation flagged come first.
- **No written reason for ordinary decisions:** a predefined reason is recorded automatically (the submission review already accepts a chosen reason with no comment). A comment stays available. The audit metadata is written by the database as today.
- **Unchanged:**
  - **The second factor:** a recent check stays required, but one check covers a working session as now, never one per item.
  - **Independence:** never your own record.
  - **Physical-release evidence:** stays separate.
  - **Batch approvals above the policy size:** keep their confirmations.

## 5. The monthly discovery recheck

- **What it checks:** private games with no linked identity, not opted out, whose `next_check_at` has passed. That's 30 days after the last check, with a random spread of a few days so the work doesn't arrive at once.
- **What it sends:** the title and the platform only, through the existing Wikidata client and limits.
- **No repeat requests:** a recent lookup of the same normalized title and platform is reused, and each new answer is stored as a source claim, CC0 and attributed.
- **Outcomes:**
  - a reliable match queues the identity (section 2) and marks the private game `match_available` once the public game exists;
  - ambiguous stays pending, and is shown as "possible matches" only if the collector opens it;
  - failures retry with back-off (15 minutes, then hours), up to 5 attempts, then wait for the next month.
- **Telling the collector:** a notification when a match becomes available (the existing notifications table), and the label on the private game.

**Scheduling: simplest first, with no new infrastructure.**
1. **On visit (built first, works on any host).** As submission enrichment does today: when the owner opens their collection, due checks for their private games run in the server's `after()`, a few at a time. Claims make duplicate or overlapping runs harmless. Most collectors are covered with no scheduler at all.
2. **A monthly sweep for inactive collectors.** A server endpoint protected by a secret (never public) processes a bounded batch of due checks per call. Any scheduler can call it: a GitHub Actions scheduled workflow (the repository already has CI), Vercel Cron, or Supabase `pg_cron` with `pg_net` once hosting is chosen. It repeats until nothing is due, or until a time budget runs out.
3. **Failure handling.**
   - Every check's outcome and error class is recorded.
   - A failed run leaves the work due, so the next call picks it up.
   - A run report (counts only) goes to the operator log.
   - A provider outage pauses checks, it doesn't burn attempts.
   - Withdrawing the provider's clearance stops all lookups at once.

## 6. Privacy and duplicate prevention

- **Private games:**
  - only the owner reads them;
  - their copies are always private;
  - no public table holds them;
  - they're never in Explore, search, a game page, or another user's view;
  - no admin sees a collector's private game, only anonymous demand counts per Wikidata item.
- **Sent to providers:** title and platform only. Never region, edition, notes, prices, the account or anything about the collector.
- **One public identity per Wikidata item:** unique in the candidate queue and in `external_references`. Existing catalog games are always offered first.
- **One private game per owner, title and platform** (normalized). Adding the same again offers the existing one, and "add another copy" works as now.
- **Linking never merges or guesses:** the collector confirms, it uses the version they saw (an expected-state check, as Move does), and it converts copies to claims of the public game. It never assigns a release.

## 7. On the shelves

- **The shelf:** on the platform's shelf, among the other copies, with the **neutral physical shell** for its format (the blank cartridge, disc or case: never generic cover art posing as a release). The title is printed as text, with a small **Private** marker.
- **Behaviour:** tapping opens the copy page. There's no Game Details link.
- **Statistics:** it counts as **owned** (by platform and region), and never towards anything that means evidence-backed or exact release.
- **Unchanged:** the approved shelf visuals, release cards, Game Details hero and gallery. The private game uses the existing neutral-shell path.

## 8. Roadmap (each step is useful alone)

| Step | Delivers | Provider needed |
| --- | --- | --- |
| **1. Private games** | The table, the copy kind, "Add a Private Game" from search's no-results page and from Fast Add, shelves, statistics, export, edit and remove | None |
| **2. Search other sources** | On-request Wikidata lookup in search; adding a private game anchored to the chosen item; the candidate queue (unique by id) | Wikidata (already cleared) |
| **3. Linking** | "This may be in the catalog" and **Link it**: copies become claims of the public game | None |
| **4. Recheck** | On-visit due checks, then the secret-protected sweep endpoint, with one scheduler chosen at hosting time | Wikidata |
| **5. Public import, mode A** | Candidates staged through the existing importer into a one-click identity queue; optional predefined reasons | Wikidata |
| **6. Mode B** (only if approved) | Automatic publication of clean identities, with sampled audit | Wikidata |

The submission flow stays available but is no longer needed to track a copy. Steps 1 and 3 give collectors the full benefit before any automation exists.

## 9. What is reused

- **Copies:** claims (M12a), idempotent adds by UUIDv7 id, copy history (`record_copy_identity_change`), owner-only reads, the neutral shell, the shelf and statistics grouping, the export.
- **Wikidata:** `lookUpWikidataGame`, `titleMatch`, regional titles and ranking, the claim-token and back-off pattern of `submission_enrichments`, the User-Agent and loopback stand-in for tests.
- **Import:** `stage_records`, `provider_records`, `external_references` (one id per game), the duplicate checks, the identity batch review (M12c-B1, M14c), exclusion for reversal.
- **The rest:** notifications, MFA step-up, the audit trail, the predefined review reasons, the `move_my_copy` expected-state pattern for linking, and the scratch-only test workflow (pgTAP, API and app suites, mutation sets).

## Decisions recorded (2026-11-28)

1. **Public import: mode A.** Fast human approval for ordinary game identities. Designed so automation can follow, but D-4, D2 and M14a stay as they are.
2. **Provider discovery: Wikidata first.** IGDB discovery stays off until the relevant rights are confirmed. The written IGDB correspondence exists and is filed outside the repository (the clearance basis of M18a): an interim authorization (2026-11-26) to proceed commercially and non-commercially, including a public beta, with attribution to IGDB.com, with the partnership to be formalized later. The partnership terms it refers to allow storing and showing IGDB data within the product, but exclude redistributing it as-is, such as through the product's own API or data exports, and grant no third-party IP rights. **The open point for discovery:** the public catalog is readable through the Supabase REST API with the publishable key, so an identity created from IGDB data would be redistributed through an API. Matching a collector's title against IGDB (a lookup whose answer is shown only to that collector and not stored as catalog data) reads as within the authorization; creating catalog identities from it doesn't, without IGDB's confirmation. D-1 (Wikidata is the identity source) is unchanged.
3. **Monthly scheduler:** GitHub Actions is acceptable as a temporary option, with secure deployment and secret handling. Not built in Phase 1.
4. **Pending collection entries:** replaced by private games ([pending-collection-entries-m18b.md](pending-collection-entries-m18b.md) is superseded). Existing submission workflows are unchanged.
5. **Admin reasons:** no mandatory written explanation for routine eligible game approval; automatic auditing and existing security requirements stay.

## Phase 1 as built

Migration `20261228100000_m19_private_games.sql` (scratch only; rollback in `supabase/rollbacks/`). Schema: [database-schema.md](database-schema.md#private_games-m19-phase-1); access: [security-rls.md](security-rls.md#private-games-m19-phase-1).

- **Data:** `public.private_games` (owner, title, platform) and `collection_items.private_game_id`, a third kind of copy. The private game's platform is kept on its copies (`claimed_platform_id`) by a composite foreign key with the owner, so the shelves, summary and statistics group them unchanged. `wikidata_id` and the recheck state are left for Phases 2 and 4.
- **Functions:** `add_private_game`, `add_private_game_copy`, `update_private_game` (a platform change needs the owner's confirmation of exactly how many copies move), `set_my_private_copy_claim`, `remove_private_game`. Editing a copy's details and removing one copy use the existing `update_collection_item` and `remove_collection_item`.
- **Collector:** "Add a Private Game" (`/collection/private/new`) from Explore's empty search and the "Can't find your game?" line (beside "Suggest it for the catalog"), from the header search's suggestions (its last option, carrying the typed title; the only one when the catalog has no match), and from My Collection. Moving a private game to another platform shows how many copies move, and that their details and history are kept, and asks for a confirmation the database checks. Title and platform required; region, edition, condition, purchase and notes optional. It opens the new copy's page.
- **Shelves:** the platform's shell with a blank label (no title, no generated art), the title as ordinary text with a lock, and "Private" in the list view. My Collection has a "Private games" filter. Statistics count private copies as owned copies and games, never as catalog releases, and say so.
- **Not in Phase 1:** matching (Phase 3: a private copy can't be moved to a release or catalog game yet), provider lookups, rechecks, scheduling.

## Phase 2 as built (2026-11-29, awaiting review)

Migration `20261229100000_m19_private_game_wikidata.sql` (scratch only; rollback in `supabase/rollbacks/`).

- **Where:** "Search other sources" sits at the top of Add a Private Game (`/collection/private/new?search=wikidata&title=…&platform=…`). Explore's "Can't find your game?" line links to it, beside "Add a Private Game". The search is a plain GET form, so it works without JavaScript. The lookup runs only when the collector asks, and only for a title of two characters or more on a chosen platform.
- **Lookup:** the existing `lookUpWikidataGame` (title search, the importer's parser, `titleMatch`, `rankCandidates`), through the server's one-at-a-time queue (`discoverWikidataGames` in `src/features/enrichment/server.ts`). Developer and publisher names come from `wikidataLabels`. Nothing is stored except the chosen id. Only the title and the platform are sent.
- **Results:** at most five, likely ones first. Each shows its title, platform, year, developer and publisher, how its title matched, and its Wikidata id (linked). The pure rules are `discoveryResults` and `discoveryText` in `match.ts`.

  | Outcome | What the collector sees |
  | --- | --- |
  | One possible match | "Use it if it's your game" |
  | Several | "Choose your game" |
  | Only partial matches | "Choose one only if it's your game" |
  | No match | "Check the spelling" |
  | Platform not mapped | "Can't search … games yet" |
  | Outage or not configured | Says so |

  Every outcome keeps the manual form.
- **Choosing:** "Use this game" reloads the page with `?wikidata=<id>`. The item's title and the platform fill in the form, which says "Filled in from Wikidata (Q…)" and offers "Don't use Wikidata". Everything stays editable, as before.
- **Saving:** adding the game records the id with `link_private_game_wikidata`, an owner-only function.
  - It runs only for the private game this request created.
  - A game the collector already had keeps its record, so nothing is added or relinked.
  - It never replaces another id.
  - The copy page lists it as "Wikidata item".
- **Not in Phase 2:**
  - the candidate queue (section 2), so no admin task;
  - offering an existing catalog game with the same Wikidata id, which needs a collector-readable lookup of `external_references`;
  - platforms beyond the existing `WIKIDATA_PLATFORM_ITEMS` (SNES, NES, Famicom Disk System, PlayStation);
  - rechecks;
  - IGDB.

## Phase 3 as built (2026-11-29, awaiting review)

Migration `20261230100000_m19_private_game_catalog_link.sql` (scratch only; rollback in `supabase/rollbacks/`). It adds two functions and no table or policy change.

**Why a migration:** the catalog's Wikidata ids are staff-only, and no client function may give a private game's copies a catalog game.

- **Match:** `catalog_games_for_wikidata` returns the published games that carry the given Wikidata items, read from the catalog's own `external_references`. For each it says whether the game is published on the platform. It never names an unpublished game and needs a signed-in caller.
- **On the private game's copy page:** a "Link it to a catalog game" panel.
  - **Wikidata match:** a game published on the platform that carries the private game's Wikidata item. The panel opens as "Match found in the catalog" with that game chosen for the collector to confirm.
  - **Title results:** up to four games the existing catalog search finds by the title on that platform, marked "Found by its title only". None of them is ever chosen for the collector.
  - **No candidate:** "No catalog game matches it yet". The private game stays as it is.
- **Before confirming,** the panel shows the private game's title and platform, the catalog game, the Wikidata id, and what happens:
  - the copies move as copies whose exact release isn't identified;
  - their details and history stay;
  - they stay private;
  - the private game's own entry is removed.

  The collector ticks a confirmation, which sends the number of copies they were shown.
- **Link:** `link_private_game_to_catalog`, owner-only, runs in one transaction.
  - It checks that the game is published and that the confirmed count is exactly the number of copies.
  - It turns each copy into an unidentified copy of the catalog game. Only `claimed_game_id` and `private_game_id` change; the copy's id and every other column and private detail stay.
  - Each copy's history records the owner as the source. The emptied private game is then removed.
  - No release, edition or variant is chosen. A repeat finds no private game and changes nothing, and the app opens the linked copy as for the first request.
- **Discovery:** a Wikidata result that a catalog game on that platform already carries says "Already in the catalog as …". Its button is "Open it in the catalog" instead of "Use this game". A pre-filled form for such an item says the same. The manual form stays in both cases.
- **Not in Phase 3:** the candidate queue (Phase 5), rechecks (Phase 4), publication, new platform mappings, and choosing a release for the linked copies.

## Phase 4 as built (2026-11-29, awaiting review)

Migration `20261231100000_m19_private_game_match_check.sql` (scratch only; rollback in `supabase/rollbacks/`).

**Scheduling found:** none.
- No `pg_cron` or `pg_net` extension, no scheduled GitHub workflow (`ci.yml` runs on push and pull request only), no API route and no host cron.
- The only pattern for running due work is submission enrichment's on-visit request.

So this phase builds step 1 of section 5, "on visit", with no new infrastructure.
- **Why it's enough for now:** suggestions appear only on the owner's own pages, with no notification or email. So checking at most once a month when the owner opens My Collection gives the same result as a monthly sweep.
- **What would need a scheduler:** a sweep for collectors who don't visit matters only once something tells them (a notification or email). It would then need one of the schedulers in section 5, chosen at hosting time.

- **When:** My Collection runs `check_my_private_game_matches` on the server, then reads the suggestions in the same request. It checks up to 25 of the owner's private games that are due:
  - never checked;
  - checked more than 30 days ago;
  - holding a suggestion whose game is no longer published on the platform;
  - changed since the last check. A trigger clears the check when the title, platform or Wikidata item changes.

  Unchanged records aren't processed again within the month.
- **How it matches:** in the database only, using the catalog's own records. No provider is asked, so no collector data leaves the database and no provider limits apply.
  - **Exact (`wikidata`):** a published game on the platform that carries the private game's Wikidata item, from `external_references`.
  - **Title only (`title`):** otherwise, published games on the platform with exactly the same title (letter case ignored). The game is named only when exactly one has that title.
- **Storage:** three columns on `private_games` (`catalog_checked_at`, `catalog_match_game_id`, `catalog_match_kind`) hold one suggestion per private game. Each check replaces it, so repeated checks can't add another.
  - They are owner-only, through the existing RLS and select grant, and clients can't write them.
  - The check runs in one transaction and changes no copy, catalog record or notification. A failure leaves everything as it was.
- **What the collector sees:** a notice on My Collection, "A private game may now be in the catalog".
  - Exact matches come first: "Match found: '…', the catalog game for its Wikidata item".
  - Title-only matches say "Possible match by title only: '…'. Check it's your game", or "Several catalog games share its title".
  - Each entry has "Review and confirm", which opens the copy's Phase 3 panel. Nothing is linked from the notice.
  - Only published games are named; a stale suggestion is left out and checked again.
- **Not in Phase 4:** the candidate queue and public import (Phase 5), notifications or email, a sweep for collectors who don't visit, provider lookups for private games without a Wikidata item, and new platform mappings.

## Phase 5 as built (2026-11-29, awaiting review)

No migration. Phase 5 reuses the existing catalog submission (M7, M15) and its review instead of the candidate queue of section 2, so it adds no new admin queue.

**Already there:**
- **Request:** the submission form (`/submit`) pre-fills the title, platform and region, and shows the published games the title may be before anything is submitted.
- **Wikidata lookup and source:** the submission's automatic Wikidata lookup runs with the title and platform only. An editor's confirmation of the item (`decide_submission_enrichment`) stores the source with its provenance (provider record, import run, audit). It refuses an item that is already another game's source, and the submitter can never confirm it.
- **Review:** the existing review page (start, correct the record, approve, ask for changes, reject) offers listed reasons, so an ordinary approval needs no writing. A reason is still stored because the database requires one (`private.require_reason`).
- **Approval:** approving publishes the game, its platform pairing and its physical release, with MFA, audit and no self-review.
- **The release keeps its own rules:** a complete, classified record and accepted physical evidence, recorded by one editor and accepted by another.

**Added:**
- **Explicit route from a private game:** the copy page of a private game with no Wikidata match offers "Suggest it for the catalog". It opens `/submit` with the title, platform and region and `from=private`.
  - From there the form offers no second copy (`offerCopy={false}`): the private game holds it, and Phases 3 and 4 link it once the game is published.
  - Choosing a Wikidata result never creates a request by itself.
- **No second suggestion:** once suggested, the copy page shows "You suggested this game … See your suggestion" instead.
- **Cache fix:** an approval now expires the cached catalog reads (`updateTag(CATALOG_TAG)` in `decideSubmission`), as publishing an identity already did. Before this, Explore and the submission form's duplicate check could show the catalog as it was for a few minutes after an approval.

**Tested end to end** in `app:private-catalog-request-checks`:
1. The collector suggests the game from their private game.
2. The lookup finds its Wikidata item, and editor A confirms it.
3. Editor A completes the record and records the physical evidence; editor B accepts the evidence.
4. Editor A approves in the review form with a listed reason.
5. One published game exists. The collector's monthly check finds it, they confirm the link, and a repeat suggestion is offered the catalog game.

## Decisions for the product owner (as proposed)

1. **Public import mode:** A (one-click human approval, no rule change) or B (automatic publication of clean identities). B changes D-4, D2 and the M14a physical-existence evidence for identities only. **Recommendation:** build A first; decide B after measuring A's queue.
2. **IGDB in discovery:** keep it out until the written partnership terms arrive (recommended), or use it now for matching only.
3. **Scheduler for the monthly sweep:** on-visit checks now; GitHub Actions monthly (recommended until hosting is chosen), or the host's scheduler later.
4. **Replace the M18c pending-entry proposal** with private games, and make a new-game submitter's copy a private game.
5. **Optional reasons** (a predefined default) for ordinary identity decisions.
