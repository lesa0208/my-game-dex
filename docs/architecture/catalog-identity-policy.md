# Catalog identity policy (CI-1)

My Game Dex is an **automation-first** physical collection manager. The catalog is filled, normalized, de-duplicated and enriched by imports from trusted sources. Collectors add what they own at once; a game missing from the catalog becomes a private entry, reconciled with the catalog when reliable data arrives. **This policy is what the importers, matchers and private-game reconciliation follow.** Staff administration is the fallback for the exceptions automation can't resolve.

## Principles

1. **The internal catalog decides identity.** Providers (Wikidata, IGDB, others) supply evidence and metadata. A provider's grouping, type ("port", "remaster") or identifier is never decisive alone.
2. **Physical only.** A game is paired with a platform only when a physical product for that platform carries it as a standalone, playable game.
3. **Same game, not same title.** Two products are one game when they are the same design: structure, content, mechanics. A shared title is never enough; a regional title never prevents it.
4. **Uncertain stays pending.** An automatic decision needs every check to agree. Otherwise the record (or a collector's private entry) stays private, pending or held for review. Nothing is guessed to raise coverage.
5. **Collector records are never collateral.** No identity decision deletes or silently changes a collector's copy, claim, wishlist entry or private game.

## Identity rules

| Case | Same identity as the original? | Notes and examples |
|---|---|---|
| Port or conversion | Yes | The same design on other hardware, by any studio, with typical conversion changes (Final Fight on SNES; Doom on SNES, PlayStation, GBA) |
| Port to a hardware add-on | Yes, paired with the add-on | Mega-CD, 32X, Famicom Disk System are platforms of their own when they have their own physical library (Final Fight CD → Mega-CD; Virtua Fighter → 32X) |
| Re-release | Yes | The same version republished, possibly emulated (Classic NES Series, Famicom Mini on GBA) |
| Regional title or edition | Yes | Editions are releases, not games (Winning Eleven 2010 = PES 2010) |
| Enhanced version | Yes, unless it amounts to a new design | Added levels or modes on the same core (Prince of Persia on SNES; Ms. Pac-Man on Mega Drive/SNES) |
| Remaster | Decided per case | One identity when content and structure are the same and it is sold as that game; separate (`remaster_of`) when evidence treats it as its own title |
| Remake | No: separate, `remake_of` | A rebuilt design under the same title (Centipede 1998, Q*bert 1999, Paperboy on N64) |
| Adaptation | No: separate | A different design on the same property (Q*bert for Game Boy; International Karate 2000) |
| Sequel | No: separate | Even when sold as "the version" for a platform (Killer Instinct Gold is Killer Instinct 2's N64 port) |
| Shared title, different game | No: separate | Common with licensed games (Arkanoid: Doh It Again on SNES) |
| Compilation | Its own identity, `contains` its games | Its contents get no pairing of their own from it |
| Bonus content | No pairing, no game-level `contains` | Recorded on the specific edition, when edition contents exist (Mortal Kombat on the PS2 Deception Premium Pack) |

## Pairing rules

- A pairing needs evidence of a standalone physical release of **this identity** on that platform. Region-only releases count.
- Compilation and bonus appearances never create a pairing.
- An e-Reader card alone doesn't create a GBA pairing; a standalone cartridge (Classic NES Series, Famicom Mini) does.
- A game keeps at least one valid pairing. A game with none leaves the catalog by **exclusion** (restorable), never by deletion.

## Evidence

| Grade | Examples | Enough for |
|---|---|---|
| Primary | The physical product; publisher material | Anything |
| Strong secondary | Text about the specific version in a reliable reference; a separate reference item for the version | Identity and pairing decisions, automatic or staff |
| Supporting | Unqualified platform statements; provider relations and types | Confirming, never deciding alone |
| Insufficient | Title similarity; absence of evidence | Nothing |

## Providers

- A provider record attaches to an internal identity only when it represents that identity: automatically (anchored, every check agreeing) or through a reviewed mapping with its basis recorded.
- When a provider keeps one entry per platform version of a multi-platform game, no single entry represents the whole game. The game stays held until platform-level enrichment exists.
- Provider images keep their own rules: a game-level cover is never physical-release art.

## The fallback: staff corrections

For errors automation can't fix (migration `20270102100100_ci_catalog_integrity.sql`; admin game record → Catalog corrections):

| Correction | Who | Reversible |
|---|---|---|
| Withdraw a wrong platform pairing | Catalog editor (recent MFA, reason) | Yes: another editor restores it to review |
| Exclude a whole game with no valid pairing | Administrator (recent MFA, reason, evidence, acknowledged preview) | Yes: another administrator restores it exactly |
| Remove a game relation | Catalog editor (reason) | Yes: set it again |
| Release exclusion and merge (existing) | As before | Exclusion yes; merge no |

A game exclusion is refused while any collector copy or claim, release, open submission, merged game or compilation relation depends on the game. Wishlist entries and private-game matches are counted and acknowledged, never written. Game merge, split and release moves are not built: no current case needs them.
