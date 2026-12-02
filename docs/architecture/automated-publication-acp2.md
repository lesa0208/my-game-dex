# ACP-2: automated publication on every platform

**Status, 2026-12-02:** policy `acp-2`, approved by the product owner. It replaces `acp-1` (migration `20270104100000`); decisions made under `acp-1` keep their version. The pipeline, the commands and who may run them are those of [ACP-1](automated-publication-acp1.md): no new importer, no new publication mechanism, no new editorial workflow.

## What changed

1. **Every canonical platform is configured** (`private.auto_publication_platforms`, 59 rows): its Wikidata item, physical media and retail era, kept equal to the importer's `WIKIDATA_PLATFORMS`, `PLATFORM_ERAS` and `PLATFORM_MEDIA` (`npm run auto-publish:test`). No platform was added to the catalog.
2. **Regional source aliases.** The Family Computer (Wikidata Q491640) is read as the NES: a statement about it (a platform, a date's or a format's platform) is a statement about the NES. The Famicom Disk System stays its own platform. An alias never establishes a physical release on its own; it only says which platform a statement is about.
3. **Strict explicit evidence where digital distribution is substantial.** On fourteen platforms with a full-game download store during their life (Nintendo DS, 3DS, Switch, Switch 2, Wii, Wii U, PlayStation Portable, Vita, 3, 4 and 5, Xbox 360, One and Series), a generic physical format counts only when it is **stated for that platform**, or when the item **states no other platform and no digital format** that may apply. An unqualified physical statement on a multi-platform item is `physical_evidence_ambiguous`. A format stated for the platform still counts when the game is also sold as a download. The rule follows distribution, not era: the original Xbox, the GameCube and the PlayStation 2 sold their games on discs alone and keep the `acp-1` rule.
4. **Shared formats.** A platform-specific format names its platforms as a list. The Nintendo optical disc is the GameCube's and the Wii's (under `acp-1` it named no catalog platform and was never evidence). Unqualified, a shared format counts only when the item states just one of its platforms; on an item stating the GameCube and the Wii it is ambiguous for both. A statement qualified with the Wii is never GameCube evidence. The same applies to the Nintendo Game Card (DS, 3DS, Switch, Switch 2) and the Sega Card (SG-1000, Master System).
5. **New formats**, classified by their Wikidata labels: the platforms' own game cards, Game Paks and discs, Ultra HD Blu-ray, "physical media", the FDS disk card, and digital services (WiiWare, Xbox Network, Steam, cloud gaming, OnLive and others). Consoles, units, companies, recordable discs (DVD-R DL), LaserDisc and Switch 2 game-key cards stay unclassified, so they keep their hold.
6. **NES inference** (`dated_market_release`, inferred physical existence), enabled with the SNES rule's safeguards: a platform-qualified date with a place of publication, to the month or day, within 1983-07-15 to 1995-12-31, no digital format that may apply, and not for a game first released before the NES. Never for an item that states the Famicom Disk System anywhere (as a platform, or as the platform of a date or a format statement), nor for one stating a floppy disk format that may apply to it. Publication is recorded as inferred, and creates no physical release.
7. **Future releases.** A record whose first or platform release date is after today is held (`release_date_in_future`). Platforms still on sale end their era in 2099; this rule keeps unreleased games out.

Inference stays disabled everywhere else. A database check refuses inference on a platform that needs qualified explicit statements.

## New hold reasons

| Reason | Group |
|---|---|
| `physical_evidence_ambiguous` | ambiguous physical evidence |
| `release_date_in_future` | distribution exception |
| `inferred_evidence_excluded: excluded platform stated` (was "broadcast platform stated") | distribution exception |
| `inferred_evidence_excluded: excluded medium stated` | distribution exception |

Every held record keeps its machine-readable reasons in `private.auto_publication_decisions`, keyed by its source record, so a later approved source or rule can reassess it automatically. Nothing is merged or removed.

## Platform configuration

| Platform | Slug | Wikidata (+ alias) | Media | Retail era | Explicit statements | Inference |
|---|---|---|---|---|---|---|
| 32X | `sega-32x` | Q1063978 | cartridge | 1994–1996 | applicable statement | no |
| 3DO | `3do` | Q229429 | optical disc | 1993–1996 | applicable statement | no |
| Atari 2600 | `atari-2600` | Q206261 | cartridge | 1977–1992 | applicable statement | no |
| Atari 5200 | `atari-5200` | Q743222 | cartridge | 1982–1986 | applicable statement | no |
| Atari 7800 | `atari-7800` | Q753600 | cartridge | 1986–1992 | applicable statement | no |
| Atari Jaguar | `atari-jaguar` | Q650601 | cartridge | 1993–1998 | applicable statement | no |
| Atari Jaguar CD | `atari-jaguar-cd` | Q2739670 | optical disc | 1995–1998 | applicable statement | no |
| Atari Lynx | `atari-lynx` | Q753657 | cartridge | 1989–1996 | applicable statement | no |
| CD-i | `cd-i` | Q1023103 | optical disc | 1991–1998 | applicable statement | no |
| Channel F | `channel-f` | Q1053294 | cartridge | 1976–1983 | applicable statement | no |
| ColecoVision | `colecovision` | Q1046862 | cartridge | 1982–1986 | applicable statement | no |
| Dreamcast | `dreamcast` | Q184198 | optical disc | 1998–2007 | applicable statement | no |
| Famicom Disk System | `famicom-disk-system` | Q135321 | floppy disk | 1986–1993 | applicable statement | no |
| Game Boy | `game-boy` | Q186437 | cartridge | 1989–2003 | applicable statement | no |
| Game Boy Advance | `game-boy-advance` | Q188642 | cartridge | 2001–2010 | applicable statement | no |
| Game Boy Color | `game-boy-color` | Q203992 | cartridge | 1998–2004 | applicable statement | no |
| Game Gear | `game-gear` | Q751719 | cartridge | 1990–1997 | applicable statement | no |
| GameCube | `gamecube` | Q182172 | optical disc | 2001–2007 | applicable statement | no |
| Intellivision | `intellivision` | Q1061441 | cartridge | 1979–1991 | applicable statement | no |
| Master System | `master-system` | Q209868 | cartridge | 1985–1998 | applicable statement | no |
| Mega Drive | `mega-drive` | Q10676 | cartridge | 1988–1998 | applicable statement | no |
| Mega-CD | `mega-cd` | Q1047516 | optical disc | 1991–1997 | applicable statement | no |
| Neo Geo AES | `neo-geo-aes` | Q64428080 | cartridge | 1990–2004 | applicable statement | no |
| Neo Geo CD | `neo-geo-cd` | Q2703883 | optical disc | 1994–1999 | applicable statement | no |
| Neo Geo MVS | `neo-geo-mvs` | Q3338058 | cartridge | 1990–2004 | applicable statement | no |
| Neo Geo Pocket | `neo-geo-pocket` | Q939881 | cartridge | 1998–2000 | applicable statement | no |
| Neo Geo Pocket Color | `neo-geo-pocket-color` | Q1977455 | cartridge | 1999–2001 | applicable statement | no |
| Nintendo 3DS | `nintendo-3ds` | Q203597 | cartridge | 2011–2023 | **qualified or unambiguous** | no |
| Nintendo 64 | `nintendo-64` | Q184839 | cartridge | 1996–2003 | applicable statement | no |
| Nintendo 64DD | `nintendo-64dd` | Q253044 | magnetic disk | 1999–2001 | applicable statement | no |
| Nintendo DS | `nintendo-ds` | Q170323 | cartridge | 2004–2014 | **qualified or unambiguous** | no |
| Nintendo Entertainment System | `nes` | Q172742 (+ Q491640) | cartridge | 1983–1995 | applicable statement | **yes** |
| Nintendo Switch | `nintendo-switch` | Q19610114 | cartridge | 2017–on sale | **qualified or unambiguous** | no |
| Nintendo Switch 2 | `nintendo-switch-2` | Q122761124 | cartridge | 2025–on sale | **qualified or unambiguous** | no |
| Odyssey² | `odyssey-2` | Q576932 | cartridge | 1978–1984 | applicable statement | no |
| PC Engine | `pc-engine` | Q1057377 | cartridge | 1987–1999 | applicable statement | no |
| PC Engine CD-ROM² | `pc-engine-cd` | Q10854461 | optical disc | 1988–1999 | applicable statement | no |
| PC Engine SuperGrafx | `supergrafx` | Q202375 | cartridge | 1989–1991 | applicable statement | no |
| PC-FX | `pc-fx` | Q1136902 | optical disc | 1994–1998 | applicable statement | no |
| PlayStation | `playstation` | Q10677 | optical disc | 1994–2006 | applicable statement | no |
| PlayStation 2 | `playstation-2` | Q10680 | optical disc | 2000–2014 | applicable statement | no |
| PlayStation 3 | `playstation-3` | Q10683 | optical disc | 2006–2017 | **qualified or unambiguous** | no |
| PlayStation 4 | `playstation-4` | Q5014725 | optical disc | 2013–on sale | **qualified or unambiguous** | no |
| PlayStation 5 | `playstation-5` | Q63184502 | optical disc | 2020–on sale | **qualified or unambiguous** | no |
| PlayStation Portable | `playstation-portable` | Q170325 | optical disc | 2004–2014 | **qualified or unambiguous** | no |
| PlayStation Vita | `playstation-vita` | Q188808 | cartridge | 2011–2019 | **qualified or unambiguous** | no |
| Saturn | `sega-saturn` | Q200912 | optical disc | 1994–2000 | applicable statement | no |
| SG-1000 | `sg-1000` | Q1136956 | cartridge | 1983–1987 | applicable statement | no |
| Super Nintendo Entertainment System | `snes` | Q183259 | cartridge | 1990–2000 | applicable statement | **yes** |
| Vectrex | `vectrex` | Q767631 | cartridge | 1982–1984 | applicable statement | no |
| Virtual Boy | `virtual-boy` | Q164651 | cartridge | 1995–1996 | applicable statement | no |
| Wii | `wii` | Q8079 | optical disc | 2006–2017 | **qualified or unambiguous** | no |
| Wii U | `wii-u` | Q56942 | optical disc | 2012–2019 | **qualified or unambiguous** | no |
| WonderSwan | `wonderswan` | Q1065792 | cartridge | 1999–2003 | applicable statement | no |
| WonderSwan Color | `wonderswan-color` | Q1048035 | cartridge | 2000–2003 | applicable statement | no |
| Xbox | `xbox` | Q132020 | optical disc | 2001–2008 | applicable statement | no |
| Xbox 360 | `xbox-360` | Q48263 | optical disc | 2005–2016 | **qualified or unambiguous** | no |
| Xbox One | `xbox-one` | Q13361286 | optical disc | 2013–on sale | **qualified or unambiguous** | no |
| Xbox Series X | `xbox-series` | S (+ f) | Q98973368 | opti–2020 | **qualified or unambiguous** | no |

## The repeatable process, per platform

1. Snapshot the platform's complete Wikidata listing and entities (and its alias's listing, for the NES).
2. `MGD_STACK=<stack> node scripts/catalog-b1.mjs export-catalog --out <catalog.json>`: the current catalog, so the holds see what earlier platforms published.
3. `node scripts/catalog-auto-publish.mjs holds --dir <snapshot> --platform <slug> --catalog <catalog.json> --out <holds.json>`.
4. Stage with `catalog-import.mjs import --entities --notes <holds.json>` as `catalog_importer`.
5. `catalog-auto-publish.mjs evaluate`, then `publish --evidence explicit_physical_format` (plus `dated_market_release` on the NES and the SNES only), then `report`.
6. Integrity and preservation checks, a verified backup, and on to the next platform.

Platforms are processed one after another, so a game listed on several platforms is matched by its Wikidata id and gains a pairing rather than a second identity.

## Rehearsal (scratch, a copy of the demo, 2026-12-02)

The demo backup was restored into scratch (identical to its fingerprint), the migration applied (only the two policy tables and the migration history changed), and the 58 platforms other than the SNES imported group by group with the existing pipeline. The database's own decisions:

| Group | Pairings published | Explicit | Inferred | New games | New pairings, existing games | Held records |
|---|---|---|---|---|---|---|
| 1 NES, Famicom Disk System | 661 | 313 | 348 | 635 | 26 | 653 |
| 2 Game Boy family | 270 | 270 | 0 | 241 | 29 | 1,571 |
| 3 Sega 8- and 16-bit | 254 | 254 | 0 | 150 | 104 | 1,206 |
| 4 Other retro cartridge | 174 | 174 | 0 | 148 | 26 | 1,624 |
| 5 Retro disc | 1,620 | 1,620 | 0 | 1,373 | 247 | 6,128 |
| 6 Modern and mixed | 1,811 | 1,811 | 0 | 1,543 | 268 | 35,429 |
| **Total** | **4,790** | **4,442** | **348** | **4,090** | **700** | **46,611** |

Published games 1,308 → 5,398, published pairings 1,525 → 6,315, systems with games 9 → 50. 441 new identities are published on several platforms, one identity each. Every check held after every group: no two published games share a Wikidata or IGDB id, no pairing on a platform its source doesn't state, inferred evidence only on the NES, no release created, no person as verifier or audit actor, the publication invariant intact, and collectors' data, published games and pairings, the SNES, IGDB links and `acp-1` decisions identical. A publication killed after its first chunk resumed with the exact remainder; publishing every run again published nothing; a re-import changed nothing. None of the 528 published NES games with an IGDB entry is a Famicom Disk System-only game there.

IGDB (the existing workflow): of the 4,090 new games, 3,195 matched, 766 need review and 129 have no IGDB entry; 645 matches were flagged. The 2,550 matched and unflagged were confirmed by a second dry run (the same IGDB id for every one) and attached, each with its stored cover, visible under the cover rule.

## Tests

- `supabase/tests/database/73_acp2_multi_platform.test.sql` (39 checks): the configuration, the Family Computer alias, NES inference and each Famicom Disk System safeguard, publication recorded as inferred with no release created, every Nintendo optical disc case (GameCube- and Wii-qualified, single- and multi-platform, other consoles), strict evidence (unambiguous, ambiguous, qualified beside a download, conflicting), future releases, and `acp-1`'s rule kept on the Mega Drive.
- `72_acp1_auto_publication.test.sql` runs every `acp-1` rule under `acp-2`; `acp-1` itself is now refused as a policy version.
- `npm run auto-publish:test`: both migrations' seed tables equal to the importer's, all 59 platforms configured, the Family Computer alias, and the new hold groups.
- `npm run igdb:test`: the IGDB platform map for every platform, the Family Computer cover on the NES and never a Famicom Disk System cover there.
