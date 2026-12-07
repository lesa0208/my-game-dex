# Physical media models: inventory for V3

**Status:** the V3 inventory; V3 is closed (V3.1–V3.7 completed). The final state at the close of V3 is the [final inventory (V3.7)](#final-inventory-v37) below; sections 1–6 are the planning baseline of 2026-12-05, superseded wherever they disagree with it.

**Baseline status:** read-only planning document, 2026-12-05.
**Source checked:** the repository at `187db43` (merge of PR #54), branch `v2-5-6-shelf-consolidation`. Every statement below was checked in that tree unless it is marked **uncertain**. Published pairings per platform come from a restored copy of the demo catalog (read-only query, 2026-12-05).

**Since then (V3.1, [physical-media-v3.md](physical-media-v3.md)):**

- The DVD-style keep cases are drawn for the PlayStation 2, Xbox, Xbox 360, GameCube (North America and PAL only), Wii and Wii U.
- The models are defined in one place (`SHELLS` and `KINDS` in `media-shells.ts`), and the bottom padding moved there from `game-cabinet.tsx`.
- The `LABEL_KINDS` inconsistency is resolved: the collection and the wishlist share one artwork rule for every drawn shell.

V3.1 is completed (approved at f6323fa). The seven DVD-style assets now in production:

| Asset | Kind | Platform | Regions drawn | Status |
| --- | --- | --- | --- | --- |
| `ps2-black.webp` | `ps2-case` (standard) | PlayStation 2 | all | integrated |
| `ps2-blue.webp` | `ps2-case`, variant `blue` | PlayStation 2 | only from verified packaging (none recorded yet) | integrated, not selected in production |
| `xbox.webp` | `xbox-case` | Xbox | all | integrated |
| `xbox-360.webp` | `x360-case` | Xbox 360 | all | integrated |
| `gamecube.webp` | `gc-case` | GameCube | North America, PAL | integrated; Japanese copies keep the placeholder |
| `wii.webp` | `wii-case` | Wii | all | integrated |
| `wii-u.webp` | `wiiu-case` | Wii U | all | integrated; real height unverified |

Open points carried forward:

- Japanese GameCube packaging (no model yet).
- The Wii U case's physical dimensions are unverified.
- PS2 packaging colour variants aren't recorded in the catalog.
- Early Japanese PS2 CD packaging isn't verified.
- The Xbox embossed text and how it meets artwork.
- No authentic artwork exists until D15 is resolved.

**V3.2 (regional variants, with the V3.2b corrections; approved and completed; [physical-media-v3.md](physical-media-v3.md)):**

| Asset or rule | Kind | Platform | Regions drawn | Status |
| --- | --- | --- | --- | --- |
| `mega-drive-jp.webp` | `md-jp-cart` | Mega Drive | Japan | integrated (approved); real size approximate |
| `saturn-na.webp` | `saturn-long-case` | Saturn | North America | integrated (approved); real size approximate |
| `famicom.webp` | `famicom-cart` | NES | Japan, or recorded as a Famicom cartridge | integrated (V3.2b); 108 × 69 mm; black as the representative colour; artwork area at real label proportions |
| `gamecube-jp.webp` | `gc-jp-case` | GameCube | Japan | integrated (V3.2b); about 148 × 106 mm measured; reference about 4% narrower |
| `hucard.webp` (reused) | `hucard` | PC Engine, SuperGrafx | recorded as HuCard, or no format recorded | integrated (approved rule) |
| `snes-pal.webp` (unchanged) | `snes-cart` | SNES | Japan (Super Famicom) | the same moulding as PAL (approved) |
| First Famicom and Japanese GameCube references | — | — | — | rejected; replaced by the V3.2b references above |

**Coverage after V3.2:** 16 of 59 platforms have a drawn model: 9 before V3, 6 added in V3.1, and the SuperGrafx. Every regional row of section 4.4 is now resolved for the NES, Mega Drive, Saturn, SNES and GameCube. The ones still open are a region the `Region` type can't express, the PlayStation double-depth case, big-box packaging, and the PC Engine CD-ROM² (a separate platform).

**V3.3 (Blu-ray cases, approved and completed; [physical-media-v3.md](physical-media-v3.md)):**

| Asset | Kind | Platform | Regions drawn | Status |
| --- | --- | --- | --- | --- |
| `ps3.webp` | `ps3-case` | PlayStation 3 | all | integrated; blank cover drawn dark (the header's network logo varies by title) |
| `ps4.webp` | `ps4-case` | PlayStation 4 | all | integrated; blank cover drawn dark (the header's "Only On PlayStation" is exclusives only) |
| `ps5.webp` | `ps5-case` | PlayStation 5 | all | integrated |
| `xbox-one.webp` | `xone-case` | Xbox One | all | integrated |
| `xbox-series.webp` | `xseries-case` | Xbox Series | all | integrated; header design representative (Series X) |

**Coverage after V3.3:** 21 of 59 platforms have a drawn model. Every Blu-ray platform in section 4.3 is resolved.

**V3.4 (CD jewel cases, approved and completed; [physical-media-v3.md](physical-media-v3.md)):**

| Asset | Kind | Platform | Regions drawn | Status |
| --- | --- | --- | --- | --- |
| `dreamcast-jp.webp` | `dc-case` | Dreamcast | Japan | integrated; the Japanese printed insert |
| `dreamcast-pal.webp` | `dc-case` | Dreamcast | PAL | integrated; the PAL printed insert |
| `dreamcast-na.webp` | `dc-case` | Dreamcast | North America | integrated; the publisher logo removed from the band |
| `jewel-case.webp` | `jewel-case` | Dreamcast (region not known or without a template), Mega-CD (all regions; outside Japan a representative fallback), PC Engine CD-ROM², PC-FX, Neo Geo CD, 3DO, CD-i, Atari Jaguar CD | all | integrated; a clear jewel case with no insert |

Not prepared: the supplied Mega-CD, PC Engine CD-ROM², PC-FX, Neo Geo CD, 3DO, CD-i, Jaguar CD and PlayStation multi-disc references, whose inserts carry invented covers. North American, PAL and region-unknown Mega-CD copies (historically a larger case) use the generic jewel case as a representative visual model.

**Coverage after V3.4:** 29 of 59 platforms have a drawn model. Every CD platform in section 4.3 is resolved; authentic Mega-CD regional cases are a V6 item.

**V3.5 (handheld media, approved and completed; [physical-media-v3.md](physical-media-v3.md)):**

| Asset | Kind | Platform | Regions drawn | Status |
| --- | --- | --- | --- | --- |
| `nintendo-ds.webp` | `ds-case` | Nintendo DS | all | integrated; every copy in the case; proportions corrected to 122 × 135 mm; the clear (European) case |
| `nintendo-3ds.webp` | `3ds-case` | Nintendo 3DS | all | integrated; every copy in the case; proportions corrected, band moved to the hinge edge |
| `psp.webp` | `psp-case` | PSP | all | integrated; every copy in the case (never the UMD) |
| `ps-vita.webp` | `vita-case` | PS Vita | all | integrated; every copy in the case |
| `switch.webp` | `switch-case` | Nintendo Switch | all | integrated; every copy in the case; the corner-logo cover |
| `switch-2.webp` | `switch2-case` | Nintendo Switch 2 | all | integrated; every copy in the case |
| `gbc-black.webp` | `gbc-cart` | Game Boy Color | all | integrated; the standard (black, dual-mode) cartridge |
| `gbc-clear.webp` | `gbc-cart` (`clear` variant) | Game Boy Color | all | integrated; only from verified packaging, which nothing records yet |
| `game-gear.webp` | `gg-cart` | Game Gear | all | integrated; height estimated |
| `lynx.webp` | `lynx-cart` | Atari Lynx | all | integrated; height estimated; the flat moulding stands for both |
| `neo-geo-pocket.webp` | `ngp-cart` | Neo Geo Pocket | all | integrated; height estimated |
| `neo-geo-pocket-color.webp` | `ngpc-cart` | Neo Geo Pocket Color | all | integrated; height estimated |
| `wonderswan.webp` | `ws-cart` | WonderSwan | all | integrated; height estimated |
| `wonderswan-color.webp` | `wsc-cart` | WonderSwan Color | all | integrated; proportions corrected to the WonderSwan's shell; the clear cartridge |

Not integrated (product decision): the DS, 3DS, Switch, Switch 2 and PS Vita card references and the PSP UMD reference, kept for later.

**Coverage after V3.5:** 42 of 59 platforms have a drawn model. Every handheld in section 4.3 is resolved except the Virtual Boy.

**V3.6 (retro media, awaiting review; [physical-media-v3.md](physical-media-v3.md)):**

| Asset | Kind | Platform | Regions drawn | Status |
| --- | --- | --- | --- | --- |
| `master-system.webp` | `sms-cart` | Master System | North American and PAL | integrated; the export cartridge (also the representative default for no known region); measured proportions; Japanese (Mark III) copies the placeholder |
| `sega-32x.webp` | `32x-cart` | 32X | all | integrated; measured proportions |
| `neo-geo-aes.webp` | `aes-cart` | Neo Geo AES | all | integrated; measured proportions |
| `neo-geo-mvs.webp` | `mvs-cart` | Neo Geo MVS | all | integrated; its own shell, not the AES's; proportions and height not confirmed |
| `virtual-boy.webp` | `vb-cart` | Virtual Boy | all | integrated; measured proportions |
| `famicom-disk.webp` | `fds-disk` | Famicom Disk System | all | integrated; the yellow disk card; proportions and height not confirmed |
| `atari-2600.webp` | `2600-cart` | Atari 2600 | all | integrated; measured proportions; representative of many publishers' shells |
| `atari-5200.webp` | `5200-cart` | Atari 5200 | all | integrated; measured proportions |
| `atari-7800.webp` | `7800-cart` | Atari 7800 | all | integrated; measured proportions |
| `atari-jaguar.webp` | `jaguar-cart` | Atari Jaguar | all | integrated; measured proportions; the handle's opening transparent |

Deferred on purpose (no references, not part of V3; their platforms keep the placeholder): the SG-1000 cartridge, the Sega Card, the Japanese Mark III and Master System cartridge, the Intellivision, ColecoVision, Odyssey² and Vectrex cartridges, the Channel F Videocart and the 64DD disk.

**Coverage after V3.6:** 52 of 59 platforms have a drawn model. Still the placeholder: the SG-1000, Nintendo 64DD, Intellivision, ColecoVision, Odyssey², Vectrex and Channel F; and, on covered platforms, Japanese Master System copies, Sega Cards, and the region or format cases the earlier milestones list.

The sections below still describe the tree before V3.1. Their "missing" lists for these platforms are superseded by the tables above.

---

## Final inventory (V3.7)

The state at the close of V3, derived from the code (`physicalMedia`, `shelfFrame`, `KINDS`/`SHELLS` and the manifest), not from the planning sections below, which are the V3 baseline of 2026-12-05 and are superseded wherever they disagree.

**Coverage:** 52 of 59 platforms have a drawn model (49 kinds, 54 shell images in `src/assets/collection/media/`). The other 7 always get the neutral placeholder. Accepted by the product owner; the missing models are V6 candidates, not V3 blockers.

How to read it:

- **Formats:** the catalog formats the platform allows (`platform_media_formats`). A copy with no recorded format is treated as the platform's own format, except where noted. A recorded format the rule doesn't name gets the fallback.
- **Default:** what a record of no known region draws, and the platform's frame (its standard shell).
- **Fallback:** the neutral placeholder on every surface (a plain format-shaped box on release cards).
- **Artwork area:** where an approved label or cover goes, and how it looks blank: a label recess (dark or light), the case's own empty cover insert, or a dark cover under the case's clear sleeve.

| Platform | Media kind | Asset | Regional variants | Formats | Default (no known region) | Fallback | Artwork area | Known limitations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Nintendo Entertainment System | `nes-cart`, `famicom-cart` | `nes`, `famicom` | NES Game Pak (North America, PAL); Famicom cartridge (Japan) | `nes-game-pak`, `famicom-cartridge`, `rom-cartridge` (needs a region) | placeholder; frame `nes-cart` | other regions | label, dark | Famicom colours |
| Super Nintendo Entertainment System | `snes-cart` | `snes-ntsc-u`, `snes-pal` | North American shell; PAL and Japanese shell | `snes-game-pak-na`, `snes-cartridge-jp-pal`, `rom-cartridge` (needs a region) | placeholder; frame `snes-cart` | other regions | label, dark | — |
| Nintendo 64 | `n64-cart` | `n64` | one shell | `rom-cartridge` | `n64-cart` | other formats | label, dark | — |
| GameCube | `gc-case`, `gc-jp-case` | `gamecube`, `gamecube-jp` | keep case (North America, PAL); Japanese package | `gamecube-game-disc` | placeholder; frame `gc-case` | other regions | cover insert | Japanese reference about 4% narrow |
| Wii | `wii-case` | `wii` | one case | `wii-optical-disc` | `wii-case` | other formats | cover insert | — |
| Wii U | `wiiu-case` | `wii-u` | one case | `wii-u-optical-disc` | `wiiu-case` | other formats | cover insert | height unconfirmed |
| Nintendo Switch | `switch-case` | `switch` | one case (always) | any | `switch-case` | — | cover insert | North American red banner (V6) |
| Nintendo Switch 2 | `switch2-case` | `switch-2` | one case (always) | any | `switch2-case` | — | cover insert | no console art |
| Game Boy | `gb-cart` | `game-boy` | one shell | `game-boy-game-pak` | `gb-cart` | other formats | label, dark | — |
| Game Boy Color | `gbc-cart` | `gbc-black`, `gbc-clear` | black standard; clear only from verified packaging (never selected yet) | `game-boy-game-pak` | `gbc-cart` (black) | other formats | label, dark | clear variant awaits data |
| Game Boy Advance | `gba-cart` | `gba` | one shell | `gba-game-pak` | `gba-cart` | other formats | label, dark | — |
| Nintendo DS | `ds-case` | `nintendo-ds` | one case (always) | any | `ds-case` | — | cover insert | black NA/JP, white, red cases; stretched reference (V6) |
| Nintendo 3DS | `3ds-case` | `nintendo-3ds` | one case (always) | any | `3ds-case` | — | cover insert | red cases; stretched reference (V6) |
| Virtual Boy | `vb-cart` | `virtual-boy` | one shell | `rom-cartridge` | `vb-cart` | other formats | label, dark | resampled reference |
| Famicom Disk System | `fds-disk` | `famicom-disk` | disk card (Japan) | `famicom-disk-card` | `fds-disk` | other formats | label, light | size estimated; blue card (V6) |
| Nintendo 64DD | — | — | — | `nintendo-64dd-disk` | placeholder | always | — | model deferred |
| PlayStation | `ps1-case` | `playstation` | one case | `cd-rom` | `ps1-case` | other formats | label, dark | — |
| PlayStation 2 | `ps2-case` | `ps2-black`, `ps2-blue` | black standard; blue only from verified packaging (never selected yet) | `dvd-rom`, `cd-rom` | `ps2-case` (black) | other formats | cover insert | early Japanese CD-ROM packaging |
| PlayStation 3 | `ps3-case` | `ps3` | one case | `blu-ray-disc` | `ps3-case` | other formats | cover under sleeve, dark | header era |
| PlayStation 4 | `ps4-case` | `ps4` | one case | `blu-ray-disc` | `ps4-case` | other formats | cover under sleeve, dark | — |
| PlayStation 5 | `ps5-case` | `ps5` | one case | `ultra-hd-blu-ray` | `ps5-case` | other formats | cover insert | — |
| PlayStation Portable | `psp-case` | `psp` | one case (always) | any | `psp-case` | — | cover insert | — |
| PlayStation Vita | `vita-case` | `ps-vita` | one case (always) | any | `vita-case` | — | cover insert | — |
| Xbox | `xbox-case` | `xbox` | one case | `dvd-rom` | `xbox-case` | other formats | cover insert | moulded XBOX band |
| Xbox 360 | `x360-case` | `xbox-360` | one case | `dvd-rom` | `x360-case` | other formats | cover insert | — |
| Xbox One | `xone-case` | `xbox-one` | one case | `blu-ray-disc` | `xone-case` | other formats | cover insert | — |
| Xbox Series X\|S | `xseries-case` | `xbox-series` | one case | `ultra-hd-blu-ray` | `xseries-case` | other formats | cover insert | Series X header only |
| SG-1000 | — | — | — | `rom-cartridge`, `sega-card` | placeholder | always | — | models deferred |
| Master System | `sms-cart` | `master-system` | export cartridge (North America, PAL) | `rom-cartridge` (`sega-card`: fallback) | `sms-cart` (representative) | Japanese (Mark III) and Korean copies, Sega Cards | label, dark | resampled reference |
| Mega Drive | `md-cart`, `md-jp-cart` | `mega-drive`, `mega-drive-jp` | Genesis and PAL; Japanese | `rom-cartridge` | placeholder; frame `md-cart` | other regions | label, dark | Japanese size estimated |
| Mega-CD | `jewel-case` | `jewel-case` | generic jewel case (Japanese case; NA and PAL representative) | `cd-rom` | `jewel-case` | other formats | cover insert | NA and PAL case (V6) |
| 32X | `32x-cart` | `sega-32x` | one shell | `rom-cartridge` | `32x-cart` | other formats | label, dark | resampled reference |
| Saturn | `saturn-case`, `saturn-long-case` | `saturn`, `saturn-na` | jewel case (Japan, PAL); long case (North America) | `cd-rom` | placeholder; frame `saturn-case` | other regions | label, dark (long case: cover insert) | long case size estimated |
| Dreamcast | `dc-case`, `jewel-case` | `dreamcast-na`, `dreamcast-jp`, `dreamcast-pal`, `jewel-case` | regional inserts (North America, Japan, PAL) | `gd-rom` | generic `jewel-case` (representative) | other formats | cover insert | PAL band inset |
| Game Gear | `gg-cart` | `game-gear` | one shell | `rom-cartridge` | `gg-cart` | other formats | label, dark | size estimated |
| Atari 2600 | `2600-cart` | `atari-2600` | one shell | `rom-cartridge` | `2600-cart` | other formats | label, dark | publishers' shells; resampled |
| Atari 5200 | `5200-cart` | `atari-5200` | one shell | `rom-cartridge` | `5200-cart` | other formats | label, dark | resampled reference |
| Atari 7800 | `7800-cart` | `atari-7800` | one shell | `rom-cartridge` | `7800-cart` | other formats | label, dark | resampled reference |
| Atari Lynx | `lynx-cart` | `lynx` | one shell | `rom-cartridge` | `lynx-cart` | other formats | label, dark | size estimated |
| Atari Jaguar | `jaguar-cart` | `atari-jaguar` | one shell | `rom-cartridge` | `jaguar-cart` | other formats | label, dark | resampled reference |
| Atari Jaguar CD | `jewel-case` | `jewel-case` | generic jewel case | `jaguar-cd` | `jewel-case` | other formats | cover insert | generic case |
| PC Engine | `hucard` | `hucard` | one card | `hucard` | `hucard` | other formats | label, light | — |
| PC Engine SuperGrafx | `hucard` | `hucard` | one card | `hucard` | `hucard` | other formats | label, light | — |
| PC Engine CD-ROM² | `jewel-case` | `jewel-case` | generic jewel case | `cd-rom` | `jewel-case` | other formats | cover insert | generic case |
| PC-FX | `jewel-case` | `jewel-case` | generic jewel case | `cd-rom` | `jewel-case` | other formats | cover insert | generic case |
| Neo Geo AES | `aes-cart` | `neo-geo-aes` | one shell | `rom-cartridge` (an MVS cartridge: fallback) | `aes-cart` | other formats | label, dark | label extent; resampled |
| Neo Geo MVS | `mvs-cart` | `neo-geo-mvs` | one shell | `neo-geo-mvs-cartridge` (`rom-cartridge`: fallback) | `mvs-cart` | other formats | label, light | size estimated |
| Neo Geo CD | `jewel-case` | `jewel-case` | generic jewel case | `cd-rom` | `jewel-case` | other formats | cover insert | generic case |
| Neo Geo Pocket | `ngp-cart` | `neo-geo-pocket` | one shell | `rom-cartridge` | `ngp-cart` | other formats | label, dark | size estimated |
| Neo Geo Pocket Color | `ngpc-cart` | `neo-geo-pocket-color` | one shell | `rom-cartridge` | `ngpc-cart` | other formats | label, dark | — |
| WonderSwan | `ws-cart` | `wonderswan` | one shell | `rom-cartridge` | `ws-cart` | other formats | label, dark | size estimated; no console art |
| WonderSwan Color | `wsc-cart` | `wonderswan-color` | one shell (clear) | `rom-cartridge` | `wsc-cart` | other formats | label, dark | colours; no console art |
| 3DO | `jewel-case` | `jewel-case` | generic jewel case | `cd-rom` | `jewel-case` | other formats | cover insert | generic case |
| CD-i | `jewel-case` | `jewel-case` | generic jewel case | `cd-i-disc` | `jewel-case` | other formats | cover insert | generic case |
| Intellivision | — | — | — | `rom-cartridge` | placeholder | always | — | model deferred |
| ColecoVision | — | — | — | `rom-cartridge` | placeholder | always | — | model deferred |
| Odyssey² | — | — | — | `rom-cartridge` | placeholder | always | — | model deferred |
| Vectrex | — | — | — | `rom-cartridge` | placeholder | always | — | model deferred |
| Channel F | — | — | — | `videocart` | placeholder | always | — | model deferred |

**Deferred models and variants (not V3 blockers):** the SG-1000 cartridge, the Sega Card, the Japanese Mark III and Master System cartridge, the Intellivision, ColecoVision, Odyssey² and Vectrex cartridges, the Channel F Videocart and the 64DD disk. See the consolidated V6 backlog in [physical-media-v3.md](physical-media-v3.md#v6-backlog-consolidated-from-v3).

---

## 1. How shells work today

### 1.1 Purpose

The app draws each copy, wish and catalog release as its physical object (a "shell": cartridge, card or disc case) on shelves, in the cabinet, in the collection list, on a copy's page, on Game Details release cards and hero, in Home's Recently Added, and in each system's featured display. V3 is meant to add the models that are still missing. This document lists what exists, what each platform falls back to, and what is missing.

### 1.2 How a shell is chosen

One pure function decides it: `physicalMedia(platform, format, region)` in `src/features/shelf/copies.ts` (lines 111-152).

- **Inputs:** the platform slug, the release's media format code (`null` for an unidentified copy, a claim, or a wish that doesn't name a release) and the region code (`null` when unknown or `unknown`).
- **Output:** `{ kind: MediaKind, region: Region }`, or `null`. `null` means the neutral placeholder.
- **Types** (`src/features/shelf/browse.ts`):
  - `MediaKind` (line 6): `"snes-cart" | "nes-cart" | "gb-cart" | "gba-cart" | "n64-cart" | "md-cart" | "hucard" | "ps1-case" | "saturn-case"`. Nine kinds.
  - `Region` (line 54): `"NTSC-U" | "PAL" | "NTSC-J"`. Only three values. The catalog's other region codes (`ntsc-k`, `ntsc-c`, `asia`, `latam`, `pal-m`, `pal-n`, `region-free`) have no `Region` value.
- **The rule** (file header, lines 17-22): a shell is drawn only when the record decides it, either through the release's media format or through the platform plus the recorded region, where the generic `rom-cartridge` format says the shape depends on system and region. Anything else is the placeholder, never a guessed shell.
- **Callers:** `copyMedia` and `copyItem` (copies), `releaseMedia` (Game Details release cards and hero), `wishMedia` in `src/components/wishlist/wish-parts.tsx` (wishes; format only for exact-release wishes), and `featuredLineup` in `src/features/shelf/featured.ts` (featured display; passes `hucard` for the PC Engine through `DISPLAY_FORMAT`).

Per platform (only nine platforms have any rule; `default: return null`):

| Platform | Rule in `physicalMedia` |
|---|---|
| `snes` | `snes-game-pak-na` → `snes-cart` NTSC-U. `snes-cartridge-jp-pal` → `snes-cart` NTSC-J if region is `ntsc-j`, else PAL. Generic (`null` or `rom-cartridge`): `ntsc-uc` → NTSC-U, `pal` → PAL, `ntsc-j` → NTSC-J, any other region or none → placeholder. |
| `nes` | `nes-game-pak` → `nes-cart`. Generic with `ntsc-uc` or `pal` → `nes-cart`. Everything else (including `famicom-cartridge`, and generic with `ntsc-j`) → placeholder. |
| `nintendo-64` | Generic → `n64-cart` in every region, with or without a region. |
| `game-boy` | `null` or `game-boy-game-pak` → `gb-cart`, any region. |
| `game-boy-advance` | `null` or `gba-game-pak` → `gba-cart`, any region. |
| `mega-drive` | Generic with `ntsc-uc` or `pal` → `md-cart`. Japanese, other regions, no region → placeholder. |
| `pc-engine` | Only format `hucard` → `hucard`. `null` format → placeholder. |
| `playstation` | `null` or `cd-rom` → `ps1-case`, any region. |
| `sega-saturn` | (`null` or `cd-rom`) with `ntsc-j` or `pal` → `saturn-case`. North America, other regions, no region → placeholder. |

The `region` value returned for single-shell kinds is a nominal tag (`NTSC-U` for N64, GB, GBA, NES, MD, PS1; `NTSC-J` for HuCard and Saturn). Only `snes-cart` uses it to pick an image.

### 1.3 The neutral placeholder

Drawn in CSS by `GameMedia` in `src/components/shelf/game-media.tsx` (lines 92-102) when `media` is `null`: a plain dark rounded slab with a blank dark recess (`BlankLabel`, 9% inset). Its aspect is the shelf frame's aspect (at least 0.75) on a single-platform shelf, else 1.3. On a mixed shelf, `shelfShape(null)` gives height 0.72, aspect 1.3 (`PLACEHOLDER_SHAPE` in `media-shells.ts`). It has no transparent bottom margin, so the cabinet doesn't lower it. `data-media="placeholder"`.

### 1.4 How labels work

- Each shell image has one label recess (or, for a disc case, the cover area beside the spine band), stored as percentages in `src/assets/collection/manifest.json` and drawn as a rectangle with the `RADIUS` corner rounding from `media-shells.ts`. There is no shaped image mask for the recess. The plastic highlight is masked by the shell image's own alpha.
- **Approved label only, else blank** (UX-7, header of `game-media.tsx`). `ApprovedLabel` prints the release's approved scan with `object-fit: cover`. Otherwise `BlankLabel` draws an empty recess: dark on every shell, light on the HuCard (`blankTone`). Nothing is ever generated. `data-label="approved" | "blank"`.
- The lookup is `approvedLabelFor` (`src/features/media/registry.ts`) → `labelImageFor` (`src/features/media/game-images.ts`). It needs the exact same game, platform, region and release. The scan must also match the recess's width-to-height ratio within 6% (`LABEL_FIT_TOLERANCE`, `labelFitsRecess`). A scan that doesn't fit isn't drawn. It is never stretched.
- Callers: the collection shelves (`src/features/shelf/collection.ts`, `releaseLabel`, **limited to `snes-cart` by `LABEL_KINDS`**) and the wishlist cabinet (`src/components/wishlist/wishlist-shelf.tsx`, any kind). Other surfaces (copy page, collection list, Game Details, Recently Added) don't pass a label. They always show a blank recess.
- Private-game copies (`blank`) and placeholders never get a label.
- Test-only fixtures (`test-label-*`, inline "TEST LABEL" SVG) are read only with `MGD_STACK=scratch` and `MGD_LABEL_FIXTURES` (`registry.ts`, lines 31-52).

### 1.5 Where files live

| What | Where |
|---|---|
| Shell images (10 webp) | `src/assets/collection/media/` |
| Image size and recess per image | `src/assets/collection/manifest.json` (`media` key only) |
| Image wiring, radius, case flag, shelf heights, recess aspect | `src/components/shelf/media-shells.ts` |
| Rendering | `src/components/shelf/game-media.tsx` |
| Cabinet bottom pad | `src/components/shelf/game-cabinet.tsx`, `SHELL_BOTTOM_PAD` (lines 45-51) |
| Shell choice, platform frames, console mapping | `src/features/shelf/copies.ts` |
| Featured display defaults | `src/features/shelf/featured.ts` (`DEFAULT_SHELL`, `DISPLAY_FORMAT`, `CASES`) |
| How the images are made | `scripts/derive-collection-art.mjs` (cartridges derived from the owner's `design-references/`, kept outside Git; the PS1 and Saturn cases drawn as front-view geometry reusing only each reference's spine band); `scripts/lib/hucard-shell.mjs` and `scripts/draw-hucard-shell.mjs` (HuCard drawn as exact geometry) |
| Approved artwork registry | `src/assets/game-images/registry.json` (empty), `src/features/media/game-images.ts`, `src/features/media/registry.ts`, added only through `npm run media:add` (`scripts/game-image-add.mjs`) |
| Console and logo art (not shells) | `src/assets/collection/consoles/` (51 files), `src/assets/collection/logos/` (57 files). Used by system cards and `consoleFor`. Not relevant to shells, except that 49 platforms have console art but only 9 have shells. |

---

## 2. Summary: every catalog platform

> **Superseded baseline (2026-12-05, `187db43`).** "PH always" here predates V3.1–V3.6: 52 of these platforms now have a model. The current state is the [final inventory (V3.7)](#final-inventory-v37).

**Platforms:** 59. Source: `supabase/migrations/20261105100100_m1_reference_seed.sql` (53 base platforms and 6 add-ons) plus `20261108100100_m5_neo_geo_mvs.sql` (1). The count and each platform's format links were confirmed with a read-only query on a freshly migrated local database.

**Formats per platform:** `platform_media_formats` (M1 seed, M5 MVS, `20261130100000_m11b1a_media_formats.sql`). On NES and SNES, `rom-cartridge` is still valid but closed for new publications (`accepts_new_publications = false`, `20261201100000_m11b1b_release_identity.sql`).

**Packaging:** releases also carry `packaging_code`, one of `unclassified`, `unknown`, `cardboard-box`, `jewel-case`, `double-depth-jewel-case`, `plastic-case`, `paper-sleeve` (M11b-1b). `physicalMedia` never reads it.

**Abbreviations:** PH = neutral placeholder. "Label area" = a recess is defined in `manifest.json` for the shell (always blank today, see section 4.5).

**"Missing" columns:** these give the physical objects the catalog's own formats, regions and platform notes imply. Exact appearance, dimensions and which regions differ must be confirmed from references before any modelling. Items that couldn't be confirmed from the repository are marked (?).

| Platform | Formats in catalog | Existing model (kind) | Variants and regions represented | Missing regional or packaging variants | Missing physical formats | Fallback today | Label area | Asset file(s) |
|---|---|---|---|---|---|---|---|---|
| `snes` | `snes-game-pak-na`, `snes-cartridge-jp-pal`, `rom-cartridge` (closed) | `snes-cart` | NTSC-U angular shell; PAL rounded shell; NTSC-J drawn with the PAL image ("approximated by the PAL reference", `media-shells.ts`) | A real Super Famicom shell image (refinement); other regions (`ntsc-k`, `asia`, `latam`, ...) on a generic format → PH | none (one format family, both shells drawn) | PH for generic + no region or another region | yes (both shells) | `snes-ntsc-u.webp`, `snes-pal.webp` |
| `nes` | `famicom-cartridge`, `nes-game-pak`, `rom-cartridge` (closed) | `nes-cart` | 72-pin NES Game Pak (NTSC and PAL share it) | **Famicom cartridge** (format recorded, not mapped) | Famicom cartridge | PH for `famicom-cartridge`, generic + `ntsc-j`, no region | yes | `nes.webp` |
| `famicom-disk-system` | `famicom-disk-card` | none | — | — | Famicom Disk Card | PH always | n/a | — |
| `nintendo-64` | `rom-cartridge` | `n64-cart` | one shell for all regions | none known (?) | none | — (always drawn) | yes | `n64.webp` |
| `nintendo-64dd` | `nintendo-64dd-disk` | none | — | — | 64DD disk | PH always | n/a | — |
| `gamecube` | `gamecube-game-disc` | none | — | — | GameCube case (keep-case style); disc | PH always | n/a | — |
| `wii` | `wii-optical-disc` | none | — | regional case colours or inserts (?) | Wii keep case | PH always | n/a | — |
| `wii-u` | `wii-u-optical-disc` | none | — | — | Wii U keep case | PH always | n/a | — |
| `nintendo-switch` | `nintendo-switch-game-card` | none | — | — | Switch case and/or game card (decision needed) | PH always | n/a | — |
| `nintendo-switch-2` | `nintendo-switch-2-game-card` | none | — | — | Switch 2 case and/or card | PH always | n/a | — |
| `game-boy` | `game-boy-game-pak` | `gb-cart` | one grey Game Pak shell, any region | coloured shells of particular releases (?) | none | — (always drawn, unless an impossible format is passed) | yes | `game-boy.webp` |
| `game-boy-color` | `game-boy-game-pak` (shared with GB) | none | — | — | GBC-only clear cartridge and dual-mode black cartridge (`featured-shelf-hero.md`) | PH always | n/a | — |
| `game-boy-advance` | `gba-game-pak` | `gba-cart` | one shell, any region | none known (?) | none | — | yes | `gba.webp` |
| `nintendo-ds` | `nintendo-ds-game-card` | none | — | — | DS card and case | PH always | n/a | — |
| `nintendo-3ds` | `nintendo-3ds-game-card` | none | — | — | 3DS card and case | PH always | n/a | — |
| `virtual-boy` | `rom-cartridge` | none | — | — | Virtual Boy cartridge | PH always | n/a | — |
| `playstation` | `cd-rom` | `ps1-case` | one standard jewel case, any region | double-depth jewel case for multi-disc releases (`double-depth-jewel-case` packaging exists, not read); regional insert differences (?) | none (the disc itself isn't drawn) | — | yes (cover area) | `playstation.webp` |
| `playstation-2` | `dvd-rom`, `cd-rom` | none | — | — | **DVD keep case** (`shelves-v2.md` names it for V3); packaging of PS2 CD-ROM releases (?) | PH always (sample PS2 shelves show placeholders, `shelves-v2.md`) | n/a | — |
| `playstation-3` | `blu-ray-disc` | none | — | — | Blu-ray keep case | PH always | n/a | — |
| `playstation-4` | `blu-ray-disc` | none | — | — | Blu-ray keep case | PH always | n/a | — |
| `playstation-5` | `ultra-hd-blu-ray` | none | — | — | PS5 keep case | PH always | n/a | — |
| `playstation-portable` | `umd` | none | — | — | UMD case; UMD disc | PH always | n/a | — |
| `playstation-vita` | `playstation-vita-card` | none | — | — | Vita case and/or card | PH always | n/a | — |
| `xbox` | `dvd-rom` | none | — | — | Xbox keep case | PH always | n/a | — |
| `xbox-360` | `dvd-rom` | none | — | — | Xbox 360 keep case | PH always | n/a | — |
| `xbox-one` | `blu-ray-disc` | none | — | — | Xbox One keep case | PH always | n/a | — |
| `xbox-series` | `ultra-hd-blu-ray` | none | — | — | Xbox Series keep case | PH always | n/a | — |
| `sg-1000` | `rom-cartridge`, `sega-card` | none | — | — | SG-1000 cartridge; Sega Card (My Card) | PH always | n/a | — |
| `master-system` | `rom-cartridge`, `sega-card` | none | — | Mark III / Japanese vs export cartridge (platform note: not interchangeable) | Master System cartridge; Sega Card | PH always | n/a | — |
| `mega-drive` | `rom-cartridge` | `md-cart` | Genesis and PAL shell (one image) | **Japanese Mega Drive cartridge** (platform note: different shell); other regions (`ntsc-k`, `pal-m`, ...) | none | PH for `ntsc-j`, other regions, no region | yes | `mega-drive.webp` |
| `mega-cd` | `cd-rom` | none | — | regional cases (?) | Mega-CD disc case | PH always | n/a | — |
| `sega-32x` | `rom-cartridge` | none | — | — | 32X cartridge | PH always | n/a | — |
| `sega-saturn` | `cd-rom` | `saturn-case` | Japanese and PAL jewel case (one image) | **North American Saturn case** (taller, per `copies.ts` comment) | none | PH for `ntsc-uc`, other regions, no region | yes (cover area) | `saturn.webp` |
| `dreamcast` | `gd-rom` | none | — | regional case differences (?) | Dreamcast case | PH always | n/a | — |
| `game-gear` | `rom-cartridge` | none | — | — | Game Gear cartridge | PH always | n/a | — |
| `atari-2600` | `rom-cartridge` | none | — | publisher-specific shells (?) | 2600 cartridge | PH always | n/a | — |
| `atari-5200` | `rom-cartridge` | none | — | — | 5200 cartridge | PH always | n/a | — |
| `atari-7800` | `rom-cartridge` | none | — | — | 7800 cartridge | PH always | n/a | — |
| `atari-lynx` | `rom-cartridge` | none | — | — | Lynx card | PH always | n/a | — |
| `atari-jaguar` | `rom-cartridge` | none | — | — | Jaguar cartridge | PH always | n/a | — |
| `atari-jaguar-cd` | `jaguar-cd` | none | — | — | Jaguar CD case | PH always | n/a | — |
| `pc-engine` | `hucard` | `hucard` | one card (TurboChip is "the same card", `copies.ts`) | none known (?) | none | PH when the format isn't recorded (every claim, platform-only wish) | yes (light blank tone) | `hucard.webp` |
| `pc-engine-cd` | `cd-rom` | none | — | NA TurboGrafx-CD vs Japanese CD-ROM² packaging (?) | CD case | PH always | n/a | — |
| `supergrafx` | `hucard` | none (the HuCard art exists but isn't mapped) | — | — | none new: HuCard shell could be reused | PH always ("keeps the placeholder until its own display is reviewed", `featured-shelf-hero.md`) | n/a | (`hucard.webp` reusable) |
| `pc-fx` | `cd-rom` | none | — | — | PC-FX case | PH always | n/a | — |
| `neo-geo-aes` | `rom-cartridge` | none | — | — | AES cartridge | PH always | n/a | — |
| `neo-geo-mvs` | `neo-geo-mvs-cartridge` | none | — | — | MVS cartridge (physically different from AES) | PH always | n/a | — |
| `neo-geo-cd` | `cd-rom` | none | — | — | Neo Geo CD case | PH always | n/a | — |
| `neo-geo-pocket` | `rom-cartridge` | none | — | — | NGP cartridge | PH always | n/a | — |
| `neo-geo-pocket-color` | `rom-cartridge` | none | — | — | NGPC cartridge | PH always | n/a | — |
| `wonderswan` | `rom-cartridge` | none | — | — | WonderSwan cartridge | PH always | n/a | — |
| `wonderswan-color` | `rom-cartridge` | none | — | — | WonderSwan Color cartridge | PH always | n/a | — |
| `3do` | `cd-rom` | none | — | — | 3DO case | PH always | n/a | — |
| `cd-i` | `cd-i-disc` | none | — | — | CD-i case | PH always | n/a | — |
| `intellivision` | `rom-cartridge` | none | — | — | Intellivision cartridge | PH always | n/a | — |
| `colecovision` | `rom-cartridge` | none | — | — | ColecoVision cartridge | PH always | n/a | — |
| `odyssey-2` | `rom-cartridge` | none | — | — | Odyssey² cartridge | PH always | n/a | — |
| `vectrex` | `rom-cartridge` | none | — | — | Vectrex cartridge | PH always | n/a | — |
| `channel-f` | `videocart` | none | — | — | Videocart | PH always | n/a | — |

**Totals:** 9 platforms have a shell (10 images, 9 kinds). 50 platforms always get the placeholder. Five platforms record more than one format: NES (3), SNES (3), PlayStation 2 (2), Master System (2), SG-1000 (2). Of those, only NES and SNES have rules per format, and `famicom-cartridge` is not mapped. No rule anywhere uses packaging.

---

## 3. Per-model detail

**Pixel dimensions:** read from the files with `sharp` metadata (read-only). They match `manifest.json`. All images are webp with alpha.

**Bottom pad:** the cabinet value, a percentage of image width (`SHELL_BOTTOM_PAD`, default 2.83). A count of fully transparent bottom rows (alpha ≤ 8) is within about 1 px of the code's values. The code's own measurements are documented in its comment.

**Recess:** pixels are derived from the manifest percentages. The recess aspect is what `recessAspect` returns, and what an approved label must match within 6%.

| Kind | Image(s) | Size (px) | Frame aspect (w/h) | Shelf height (`SHELF_HEIGHT`, Saturn = 1) | Bottom pad % | Recess (x, y, w, h px) | Recess aspect | Radius | Case? | Blank tone | Regional handling |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `snes-cart` (NTSC-U) | `snes-ntsc-u.webp` (44 KB) | 600 × 368 | 1.508 (min of both images) | 0.75 | 2.83 (default) | 130, 22, 325, 152 | 2.143 | `2% / 3%` | no | dark | NTSC-U only |
| `snes-cart` (PAL / NTSC-J) | `snes-pal.webp` (34 KB) | 600 × 398 | 1.508 | 0.75 | 2.83 (default) | 88, 57, 423, 142 | 2.990 | `3% / 7%` | no | dark | PAL and NTSC-J share it (NTSC-J is an approximation) |
| `nes-cart` | `nes.webp` (32 KB) | 565 × 600 | 0.942 | 0.94 | 3.01 | 232, 45, 247, 367 | 0.672 | `2%` | no | dark | NTSC-U/PAL Game Pak only |
| `n64-cart` | `n64.webp` (22 KB) | 600 × 426 | 1.408 | 0.71 | 3.00 | 167, 79, 268, 287 | 0.935 | `9% 9% 4% 4% / 6% 6% 3% 3%` | no | dark | one shell |
| `gb-cart` | `game-boy.webp` (27 KB) | 519 × 600 | 0.865 | 0.66 | 3.47 | 107, 206, 305, 276 | 1.106 | `3%` | no | dark | one shell |
| `gba-cart` | `gba.webp` (20 KB) | 600 × 380 | 1.579 | 0.48 | 2.83 (default) | 105, 117, 394, 196 | 2.014 | `3% / 5%` | no | dark | one shell |
| `md-cart` | `mega-drive.webp` (28 KB) | 600 × 370 | 1.622 | 0.68 | 2.83 (default) | 122, 30, 357, 280 | 1.274 | `2%` | no | dark | Genesis/PAL only |
| `hucard` | `hucard.webp` (8 KB) | 394 × 600 | 0.657 | 0.75 | 4.31 | 30, 247, 332, 282 | 1.175 | `0.6%` | no | **light** | one card |
| `ps1-case` | `playstation.webp` (8 KB) | 600 × 532 | 1.128 | 0.91 | 2.83 (default; measured ≈ 2.67) | 108, 31, 462, 471 (cover beside spine band) | 0.981 | `0.5%` | **yes** | dark | one case |
| `saturn-case` | `saturn.webp` (17 KB) | 566 × 600 | 0.943 | 1.00 | 2.83 (default) | 145, 30, 391, 541 (cover beside spine band) | 0.724 | `0.5%` | **yes** | dark | JP/PAL case only |

Notes:
- **Origin.** The cartridges are derived from the owner's reference SVGs by `scripts/derive-collection-art.mjs`. The two cases are drawn as front-view jewel-case geometry (`CASES`, `caseLayout`), with only the printed spine band of each reference reused. PS1 uses 142 × 125 mm (aspect 1.136). The Saturn keeps its reference's proportions (aspect 0.94). The HuCard is drawn by `scripts/lib/hucard-shell.mjs` from measurements of the owner's photograph. `featured-shelf-hero.md` describes all of them as "the owner's own reference art, approved for the shelves in M16", with the HuCard added on 2026-11-29.
- **Label mask.** None of the recesses is a shaped mask. Each is a rectangle with CSS `border-radius`. The highlight overlay is masked by the shell image (`maskImage: url(shell)`).
- **Labels.** Every model has a recess, but no approved label exists for any of them (section 4.5).

---

## 4. Classification

### 4.1 Existing approved models

All 10 images in `src/assets/collection/media/`: `snes-ntsc-u`, `snes-pal`, `nes`, `n64`, `game-boy`, `gba`, `mega-drive`, `playstation`, `saturn` (approved for the shelves in M16) and `hucard` (added 2026-11-29). Source: `docs/architecture/featured-shelf-hero.md`, "Assets in use". The V2 cabinet uses them unchanged (`shelves-v2.md`, V2.3g).

### 4.2 Existing models that need visual refinement later

- **Super Famicom (`snes-cart` NTSC-J).** Drawn with the PAL image. The comment on `shellFor` in `media-shells.ts` says "the Japanese one is approximated by the PAL reference". A dedicated Super Famicom image is a refinement candidate. How much the shells really differ (shape vs colour or detail) is **uncertain**.
- **Disc cases.** These are drawn, not derived: geometry plus a reused spine band. No doc asks for refinement, but they are stylised. They show the case only, with no disc and no regional insert design.
- **Mixed-shelf sizing** (`shelves-v2.md`, open points around lines 540-542): GB and GBA cartridges stand much smaller than PS cases, a row with a PS case is taller, and the placeholder reads as "a plain dark box next to detailed shells". These are presentation points, not model defects.
- **Doc drift (not a model issue).** `featured-shelf-hero.md` still mentions `generatedLabel` flags in `media-shells.ts` and says other platforms keep generated placeholder labels. That was superseded by UX-7: the code has no `generatedLabel`, and every recess is blank or approved.

### 4.3 Missing physical models (no shell at all)

Grouped by object type (catalog formats in brackets):

- **Keep cases, DVD style (`dvd-rom`, Nintendo discs):** PlayStation 2, Xbox, Xbox 360, GameCube, Wii, Wii U. `shelves-v2.md` lists "A DVD-style case shell (PlayStation 2, GameCube, Xbox, Wii), for V3's media models." Whether one base geometry fits all, with colour and size variants, needs references. GameCube and Wii U case sizes in particular are **uncertain**.
- **Keep cases, Blu-ray style (`blu-ray-disc`, `ultra-hd-blu-ray`):** PS3, PS4, PS5, Xbox One, Xbox Series.
- **CD jewel or other cases (`cd-rom`, `gd-rom`, `jaguar-cd`, `cd-i-disc`):** Mega-CD, PC Engine CD-ROM², PC-FX, Neo Geo CD, 3DO, Dreamcast, Atari Jaguar CD, CD-i. Some of these used standard jewel cases, others did not (for example, some regions used larger cases). Which packaging each used per region is **uncertain** and needs references. Note that `caseLayout` already draws a generic front-view jewel case.
- **Handheld cards and their cases:** Nintendo DS, 3DS, Switch, Switch 2 (game cards), PS Vita (card), PSP (UMD). The real cards are tiny, so a product decision is needed: draw the card or the retail case.
- **Retro cartridges:** Game Boy Color (clear and black shells), Virtual Boy, Master System, SG-1000, Game Gear, 32X, Atari 2600, 5200, 7800, Lynx, Jaguar, Neo Geo AES, Neo Geo MVS, Neo Geo Pocket, Neo Geo Pocket Color, WonderSwan, WonderSwan Color, Intellivision, ColecoVision, Odyssey², Vectrex, Channel F (Videocart).
- **Cards (non-HuCard):** Sega Card (SG-1000, Master System).
- **Magnetic disks:** Famicom Disk Card (FDS), 64DD disk.
- **SuperGrafx:** no new model needed (it uses HuCards). It only needs a rule and a review (`featured-shelf-hero.md`).

### 4.4 Missing regional or packaging variants of existing platforms

| Platform | Missing variant | Today |
|---|---|---|
| NES | Famicom cartridge (format `famicom-cartridge` exists in the catalog; `ntsc-j` generic) | PH |
| Mega Drive | Japanese cartridge (platform note in the seed) | PH |
| Saturn | North American case (taller) | PH |
| SNES | Dedicated Super Famicom image (refinement) | PAL image |
| SNES, Mega Drive, NES | Regions other than NTSC-U/C, PAL, NTSC-J (Korea, Asia, Latin America, PAL-M, PAL-N) on a generic format | PH (the `Region` type has no value for them) |
| PlayStation | Double-depth jewel case (multi-disc; packaging code exists) | standard case |
| All | Big-box or cardboard-box packaging (`cardboard-box` packaging code exists). Cartridges are drawn loose, never boxed | not modelled; packaging never read |
| PC Engine | A copy or claim without a recorded format | PH, by design: only `hucard` is recorded on `pc-engine`, but the code requires it to be stated |

### 4.5 Missing authentic artwork (label registry)

- `src/assets/game-images/registry.json`: **`"images": []`**. There are 0 approved images of any kind, including 0 labels, for every platform. Production shows no label anywhere. `public/game-images/` is empty.
- The label pilot is SNES-only in the collection shelves (`LABEL_KINDS = {"snes-cart"}` in `src/features/shelf/collection.ts`). The wishlist cabinet has no such restriction.
- **Blockers** (`featured-shelf-hero.md`, `architecture-decisions.md` D15 row):
  - D15 (cover and label art rights) is still unresolved and needs legal review. Even an owner's own photo of a label reproduces publisher art.
  - No real verified release exists for the first candidate (Super Metroid NTSC-U/C), as checked on 2026-11-29. The ACP pipelines create no releases (`automated-publication-acp1.md`, line 61).
  - PCP-1 found no cleared physical-edition source (`catalog-acquisition-m12c-b0.md`, around line 295).
- Featured SNES slots name 7 games per region (`featured.ts`, `GAMES`). All are "missing, with no permission".

---

## 5. Can the architecture take more variants without changes?

**Short answer:** it takes new kinds with small, mechanical edits in about seven places. It does not take new kinds through data alone. Regional image variants beyond the SNES, and any new region value or packaging, need code changes.

### 5.1 What a new single-image model needs

| # | Where | What | Enforced by the compiler? |
|---|---|---|---|
| 1 | `src/features/shelf/browse.ts` | Add the id to `MediaKind` | — |
| 2 | `src/assets/collection/media/<name>.webp` + `manifest.json` `media.<name>` | Image plus `width`, `height`, `label` recess. The manifest is written by `scripts/derive-collection-art.mjs`, or by a drawing script like the HuCard's. A new derivation spec or drawing script is needed, and references in `design-references/` (outside Git) | `ShellKey = keyof manifest.media` |
| 3 | `src/components/shelf/media-shells.ts` | Import; `IMAGES`, `RADIUS` (`Record<ShellKey>`); `KEYS` and `SHELF_HEIGHT` (`Record<MediaKind>`); `CASE_KEYS` if it's a case; `blankTone` is hard-coded to `key === "hucard"` | yes for `IMAGES`, `RADIUS`, `KEYS`, `SHELF_HEIGHT`; **no** for `CASE_KEYS` and `blankTone` |
| 4 | `src/features/shelf/featured.ts`, `CASES` | Hard-codes `ps1-case` and `saturn-case` (V2.5 removed an unused duplicate, `isDiscCase`, from `media-shells.ts`) | no |
| 5 | `src/components/shelf/game-cabinet.tsx`, `SHELL_BOTTOM_PAD` | Pad if it differs from 2.83 (keyed by string, `Partial`) | no |
| 6 | `src/features/shelf/copies.ts` | A `physicalMedia` case; `FRAMES` (`shelfFrame`) for the platform's shelf frame | no |
| 7 | `featured.ts` | `DEFAULT_SHELL` / `DISPLAY_FORMAT` if the platform's default region or format must be stated | no |
| 8 | Labels | Add the kind to `LABEL_KINDS` in `collection.ts` if the label pilot should cover it | no |
| 9 | Checks | `src/features/shelf/shelf.test.mjs` (`npm run shelf:test`), `src/features/media/game-images.test.mjs` (`npm run media:test`), and the `scripts/app-*-checks.mjs` that assert `data-media` (shelf, wishlist, home, game-details, my-collection, physical-releases and others) | — |

### 5.2 Limits found

1. **Regional image selection is special-cased.** `shellFor` and `recessAspect` both hard-code `snes-cart` → NTSC-U vs PAL image. A second regional kind (for example, Japanese Mega Drive as a region of `md-cart`) would need both functions generalised, or a separate kind id (`md-cart-jp`, `saturn-case-na`, `famicom-cart`). Separate kinds need no refactor. A generalised `KEYS[kind]` by region would be cleaner. `frameAspect` already takes the minimum over several keys.
2. **`Region` has three values.** `featured.ts` (`SHELL_REGION_CODE`, `dominantShellRegion`) is typed on it. Korean, Brazilian or Asian shells can't be expressed as a `Region` today.
3. **Packaging is never read.** `physicalMedia` has no packaging argument. Callers pass only the format code (`copyMedia`, `releaseMedia`, `wishMedia`). Double-depth cases, boxes and sleeves would need a signature change and the packaging code in the collection, release-picker and wishlist payloads. Whether those payloads already include `packaging_code` was **not verified**.
4. **Claims carry no format.** `copyMedia` reads `entry.release?.format` only. Unidentified copies and private-game claims can never use a format rule. The same applies to non-release wishes. Format-only rules (PC Engine HuCard, and any future format-only rule such as `famicom-cartridge`, `sega-card` or PS2 `cd-rom` vs `dvd-rom`) never fire for them. The ACP pipelines create no releases, so in practice most real copies are claims or link to no release. **Region-based generic rules matter more than format rules.**
5. **Recorded but unmapped formats.** On mapped platforms: `famicom-cartridge`. On unmapped platforms: every format, including the multi-format ones (`sega-card` and `rom-cartridge` on SMS and SG-1000; `dvd-rom` and `cd-rom` on PS2). `supergrafx` records `hucard` but has no rule.
6. **Shelf height scale.** `SHELF_HEIGHT` is "relative to the tallest (a Saturn case)", square-root compressed from real heights. A taller object (DVD or Blu-ray keep case, big box) would exceed 1, so the table needs re-normalising. That changes every mixed shelf's look and needs PO review. Real dimensions must be measured.
7. **Cartridge vs case concept.** Cartridges and cards are drawn loose. Disc games are drawn as their case. For card-based handhelds (DS, 3DS, Switch, Vita) and the PSP, V3 must choose one of the two concepts.
8. **Label recess is one rectangle.** Fine for flat labels. A case's cover area with a spine band works through the band offset. Shells whose label is not a rounded rectangle would need a shaped mask, which isn't implemented.
9. **The placeholder is already well handled.** It has its own shape and needs no pad, so new kinds don't affect it.

---

## 6. Recommended V3 order

**Coverage data.** Published game–platform pairings on a restored copy of the demo catalog (5,398 games; read-only `select platform, count(*) from game_platforms where status = 'published'`), 52 platforms with games. The shelf fallback affects collectors' copies, not catalog pairings, so this is a proxy for how often a missing model would show.

| Platform | Published pairings |
|---|---|
| `wii` | 855 |
| `nes` | 742 |
| `snes` | 729 |
| `playstation-2` | 729 |
| `playstation` | 597 |
| `xbox` | 268 |
| `mega-drive` | 260 |
| `playstation-portable` | 239 |
| `game-boy` | 213 |
| `game-boy-advance` | 207 |
| `nintendo-64` | 178 |
| `gamecube` | 167 |
| `nintendo-ds` | 158 |
| `game-boy-color` | 135 |
| `sega-saturn` | 134 |
| `dreamcast` | 122 |
| `nintendo-switch` | 91 |
| `playstation-3` | 82 |
| `master-system` | 49 |
| `xbox-360` | 48 |
| `game-gear` | 45 |
| `pc-engine` | 40 |
| `mega-cd` | 27 |
| `famicom-disk-system` | 27 |
| `nintendo-3ds` | 27 |
| `3do` | 26 |
| `atari-2600` | 20 |
| `playstation-4` | 13 |
| `playstation-5` | 12 |
| `wonderswan` | 12 |
| `neo-geo-pocket-color` | 11 |
| `nintendo-switch-2` | 9 |
| `sega-32x` | 9 |
| `atari-jaguar` | 9 |
| `cd-i` | 5 |
| `wii-u` | 5 |
| `virtual-boy` | 5 |
| `intellivision` | 3 |
| `neo-geo-pocket` | 3 |
| `playstation-vita` | 3 |
| `pc-engine-cd` | 2 |
| `atari-lynx` | 2 |
| `sg-1000` | 2 |
| `colecovision` | 1 |
| `wonderswan-color` | 1 |
| `pc-fx` | 1 |
| `xbox-one` | 1 |
| `neo-geo-cd` | 1 |
| `atari-5200` | 1 |
| `atari-jaguar-cd` | 1 |
| `neo-geo-aes` | 1 |
| `atari-7800` | 1 |

The platforms with a model cover NES 742, SNES 729, PlayStation 597, Mega Drive 260, Game Boy 213, GBA 207, N64 178, Saturn 134 and PC Engine 40. The largest platforms without one are Wii 855, PlayStation 2 729, Xbox 268, PSP 239, GameCube 167, DS 158 and Game Boy Color 135.

**Fallback severity.** Two cases:
- **Worst:** a platform whose every item is the placeholder.
- **Milder:** a platform with a model where only some regions fall back. For example, Famicom, Japanese Mega Drive and NA Saturn copies are placeholders on platforms that otherwise draw shells, so the same shelf mixes shells and slabs, and the featured display drops to placeholders for collectors whose majority region falls back.

Recommended order:

1. **Rule-only wins with existing art (no new image; PO decision needed).**
   - SuperGrafx → `hucard` (its only format is `hucard`).
   - Optionally, PC Engine with no recorded format → `hucard`: the platform's only catalog format is `hucard`, and CDs are a separate platform. This reverses a documented choice, so it needs PO approval.
   - Small effort. Affects few games (Japan-only SuperGrafx catalog is tiny), but removes placeholders at no art cost.

2. **DVD-style keep case (one base geometry, colour and size variants): PS2 first, then Xbox, Xbox 360, Wii, Wii U, GameCube.**
   - Already named as the V3 item in `shelves-v2.md`, and PS2 placeholders appear in every sample cabinet.
   - Covers the most catalog pairings per model: Wii 855 and PlayStation 2 729 are the two largest platforms without a model, then Xbox 268, GameCube 167, Xbox 360 48 and Wii U 5 (about 2,070 pairings in all). Wii and PS2 first.
   - The case geometry approach in `derive-collection-art.mjs` (`caseLayout`) shows how a drawn case can be made. Requires re-normalising `SHELF_HEIGHT` (5.2, point 6).

3. **Regional variants on platforms that already have shells: Famicom cartridge, Japanese Mega Drive cartridge, North American Saturn case.**
   - These fill the holes in otherwise complete platforms, including the featured display's majority-region fallback.
   - NES has 742 pairings, Mega Drive 260 and Saturn 134. How many of them are Japanese (Famicom, Japanese Mega Drive) or North American (Saturn) copies is not known from pairings alone.
   - Each needs a new kind id (simplest) or a generalised `shellFor`. Famicom also maps the already-recorded `famicom-cartridge` format.

4. **Generic CD jewel case reuse for retro disc platforms**: Mega-CD, PC Engine CD-ROM², Neo Geo CD, 3DO, PC-FX, Jaguar CD, CD-i, and possibly Dreamcast.
   - Together about 230 pairings: Dreamcast 122, Mega-CD 27, 3DO 26, CD-i 5, PC Engine CD 2, and one each for PC-FX, Neo Geo CD and Jaguar CD.
   - The PS1 case geometry exists. A neutral jewel case without a platform spine band, or with each platform's band from references, could cover several platforms quickly.
   - Which of these used non-standard or regional cases is **uncertain**. Platforms whose real packaging wasn't a jewel case in some region should keep the placeholder for that region, under the "never a guessed shell" rule.

5. **Blu-ray-style keep case**: PS3 82, PS4 13, PS5 12 and Xbox One 1. It uses the same approach as step 2.

6. **Game Boy Color cartridges** (clear and black). Game Boy Color has 135 pairings, all of them placeholders today. Reference work is needed for the two shells, and possibly a format or packaging rule (both share `game-boy-game-pak`).

7. **Card handhelds**: PSP UMD 239, DS 158, Switch 91, 3DS 27, Switch 2 9 and Vita 3. First a product decision (card vs case, see 5.2 point 7), then models. Their coverage is high, but they come after the keep cases because the concept is still open.

8. **Remaining retro cartridges, cards and disks**:
   - Master System and SG-1000 (cartridge plus Sega Card; both formats recorded)
   - Game Gear, 32X, Virtual Boy
   - Atari 2600, 5200, 7800, Lynx, Jaguar
   - Neo Geo AES, MVS, Pocket, Pocket Color
   - WonderSwan, WonderSwan Color
   - Intellivision, ColecoVision, Odyssey², Vectrex, Channel F
   - Famicom Disk Card, 64DD disk

   Together about 160 pairings (Master System 49 and Game Gear 45 the largest). Many models, each covering few games.

9. **Refinements and packaging**:
   - A dedicated Super Famicom image.
   - Double-depth PS1 case. This needs `physicalMedia` to read `packaging_code`, so it is a signature change.
   - Big boxes, if ever wanted.
   - Widen `LABEL_KINDS` beyond the SNES once any approved label exists. This collection versus wishlist inconsistency must be resolved during the physical media expansion.

**Independent of all of the above:** labels stay blank everywhere until D15 is resolved and a real verified release with a rights-cleared scan exists. V3 models cannot change that.
