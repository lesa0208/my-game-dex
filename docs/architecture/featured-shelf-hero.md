# Featured shelf hero

**Status:** the SNES display was approved on 2026-11-28. It was extended to every system's shelf on 2026-11-29, with no visible titles, and the PC Engine got its HuCard model the same day. Both await the product owner's visual review. Not pushed.

Every system's shelf page (`/collection/systems/[platform]`) opens with a decorative display of seven of the platform's physical items (cartridges or cases) on a lit wooden shelf:
- the centre item is largest and in front;
- each neighbour is tucked partly behind the one nearer the centre;
- the outer items are smaller and dimmer.

The collector's own numbers sit beneath it. The display replaced the console illustration of the old system header, which only the sample preview (`/collection/preview/[platform]`) still uses.

## Rules

- **Decorative, and the same for everyone.** The display is not the collector's collection and names no games. It is the same for every collector, except for one thing: which regional form the items take (below). Collectors with the same dominant region see exactly the same display. The app checks compare displays across collectors byte for byte.
- **No visible titles.** No game name, caption or label text appears under or on a featured item. Normal titles and metadata stay on the shelves and in the list below.
- **Hidden from assistive technology.** The display is `aria-hidden`, with no text, list role or image alternative. Screen readers get the heading and the collector's statistics.
- **Only the numbers are the collector's.** Copies, games and the complete-or-sealed share come from the shelf's own query, as before. They never count the featured items. The checks compare each platform's numbers with its copies.
- **No private information.** Private games, titles, notes and every other copy detail stay on the shelves below.
- **The regional form follows the collector's dominant region** (`dominantShellRegion`). Their copies on the platform, as loaded for the shelf, are counted by region:
  - an exact-release copy counts by its release's region;
  - an unidentified or private copy counts by the region it claims;
  - copies of unknown region, or "not sure", don't count;
  - regions other than PAL, NTSC-U/C and NTSC-J don't count.

  The region with strictly the most copies wins. A tie for the most, or nothing counted, gives the platform's default: North American, except the Saturn, which uses Japanese.
- **Drawn exactly as the shelves draw a copy.** The items' shell is what `physicalMedia` (`src/features/shelf/copies.ts`) gives a copy of that platform and region, so no regional difference is invented. Where the shelves have no accurate shell for the platform or region, the display uses the same neutral placeholder they do. That covers a Famicom cartridge, a Japanese Mega Drive cartridge, a North American Saturn case, and any platform without a shell.
- **Authentic artwork or none.** A slot can name the game whose approved artwork it will show: a licensed photograph of that release's media, of exactly that region and kind, from the image registry (`featuredImageFor`). The photo takes the slot at the same size, so artwork drops in without changing the layout. Until then every item is the plain shell with its label recess blank. The display never shows a generated label, an IGDB cover, another region's artwork, or the reference mockup's artwork.

## How it is built

| Part | File |
| --- | --- |
| The display's data, the dominant-region rule, platform defaults and the SNES slots' games | `src/features/shelf/featured.ts` (`featuredLineup`, `dominantShellRegion`) |
| The region counts (same copies as the statistics) | `regions` in `getMyShelf`, `src/features/shelf/collection.ts` |
| Which shell a platform and region get | `physicalMedia` in `src/features/shelf/copies.ts`, passed to `featuredLineup` by the page |
| The approved-photo lookup (exact game, platform, region and kind; approved entries only) | `featuredImageFor` in `src/features/media/game-images.ts`, `approvedFeaturedImageFor` in `registry.ts` |
| The hero (lighting, board, overlapping display, statistics) | `src/components/shelf/featured-hero.tsx` (`FeaturedShelfHero`) |
| The page | `src/app/(app)/collection/systems/[platform]/page.tsx` |

**Composition:** each item's width, overlap, stacking order and brightness come from its distance from the centre (`SLOTS`).
- **From 1024 px:**
  - widths are 22%, 17%, 14% and 12% of the stage;
  - each item is tucked 4.5%, 4% and 3.5% behind its inner neighbour;
  - brightness is 100%, 80%, 62% and 46%;
  - each casts its shadow outward onto the item behind it.
- **Smaller screens:** five items from 640 px and three below that; the outermost leave first.
- **Proportions:** the stage narrows for tall items (NES and Game Boy cartridges, Saturn cases), so every platform's items stand at a similar height. The proportions of each shell are its own.

**A platform's slots name games** only once a reviewed list exists. Only the SNES has one. Other platforms' slots are plain shells until their lists are reviewed, along with the artwork for them.

## Platforms

| Platform | Display | Regional form |
| --- | --- | --- |
| SNES | SNES cartridges | North American angular shell (NTSC-U/C). PAL and Japanese collections get the rounded shell PAL and Super Famicom cartridges share. |
| NES | NES Game Pak | North American and PAL. A Famicom-majority collection gets the neutral placeholder: there is no Famicom cartridge model. |
| Nintendo 64 | N64 cartridge | One shell in every region |
| Game Boy | Game Boy Game Pak | One shell in every region |
| Game Boy Advance | GBA Game Pak | One shell in every region |
| Mega Drive / Genesis | Genesis and PAL cartridge | A Japanese-majority collection gets the neutral placeholder: the Japanese cartridge differs. |
| PlayStation | Jewel case | One case in every region |
| Sega Saturn | Japanese and PAL jewel case (the default) | A North American-majority collection gets the neutral placeholder: its case was taller. |
| PC Engine | HuCard (added 2026-11-29), its own medium: the display names the format, since copies need it recorded | One card in every region (the North American TurboChip is the same card) |
| Every other platform | Neutral placeholder | — |

The following platforms need an accurate physical-media model, made from accurate references, before their display can show their real media:
- Game Boy Color: its black and clear cartridges;
- Nintendo DS and 3DS: game cards and cases;
- PlayStation 2: the DVD keep case;
- GameCube, Wii and Switch: their cases;
- the Famicom;
- the Japanese Mega Drive cartridge;
- the North American Saturn case;
- every other platform without a frame in `src/features/shelf/copies.ts`.

## Assets in use

All are existing shelf assets. None were created for the display.

| Asset | What it is | Source | Permission |
| --- | --- | --- | --- |
| `src/assets/collection/media/*.webp` (snes-ntsc-u, snes-pal, nes, n64, game-boy, gba, mega-drive, playstation, saturn) | Neutral shells and cases, with their label recesses left blank | Derived by `scripts/derive-collection-art.mjs` from the owner's reference set (`design-references/`, kept outside Git) | The owner's own reference art, approved for the shelves in M16. These are illustrations, not photographs. |
| `src/assets/collection/media/hucard.webp` | The neutral PC Engine HuCard: light grey card, dark contact window with gold fingers, blank label area, bottom grip | Drawn as exact geometry by `scripts/lib/hucard-shell.mjs` (`node scripts/draw-hucard-shell.mjs`), proportions measured from the owner's photograph of a real HuCard (kept outside Git; none of its artwork is used) | No third-party content |
| The neutral placeholder | A plain rounded slab, drawn in CSS by `GameMedia` | Written for the app | No third-party content |
| Wood, light and glow | CSS only (`wood-top`, `wood-front`, gradients) | Written for the app | No third-party content |

**No game artwork is used.** The approved-image registry (`src/assets/game-images/registry.json`) is empty, and D15, the cover-art decision, still needs legal review. The reference image supplied with the brief was used only for layout and atmosphere.

## Artwork still needed (SNES slots)

Each SNES slot needs its own artwork for each region, in one of these forms:
- a photograph of that region's cartridge, front view with the label visible;
- or a scan of that release's label, laid over the shell's recess.

Each photograph or scan needs its own rights basis, recorded with `npm run media:add`, which requires source, licence, licence detail and approver. A photograph of a label still reproduces the publisher's label artwork, so even an owner's own photograph needs the D15 legal answer before it can be shown. The photograph itself also needs a rights basis: the owner's own, a licensed one, or written permission from the photographer.

The status is the same for every region: missing, with no permission.

| Slot | Catalog slug | NTSC-U/C | PAL | NTSC-J | Label artwork rights |
| --- | --- | --- | --- | --- | --- |
| 1 | `chrono-trigger` (PAL: `secret-of-mana`, slug still to be checked against the catalog) | Chrono Trigger | Secret of Mana (Chrono Trigger had no PAL release) | Chrono Trigger | Square |
| 2 | `donkey-kong-country` | Donkey Kong Country | Donkey Kong Country | Super Donkey Kong | Nintendo |
| 3 | `the-legend-of-zelda-a-link-to-the-past` | A Link to the Past | A Link to the Past | Kamigami no Triforce | Nintendo |
| 4 (centre) | `super-metroid` | Super Metroid | Super Metroid | Super Metroid | Nintendo |
| 5 | `super-mario-world` | Super Mario World | Super Mario World | Super Mario World | Nintendo |
| 6 | `street-fighter-ii-the-world-warrior` (not yet in the catalog) | Street Fighter II | Street Fighter II | Street Fighter II | Capcom |
| 7 | `star-fox` | Star Fox | Starwing | Star Fox | Nintendo |

The slugs were checked against the demo catalog's 703 real games on 2026-11-28, with a read-only query.

## Release labels on the shelves (pilot, 2026-11-29)

A copy's cartridge can carry its release's own label, printed in the shell's label recess as a separate layer over the shell. The pilot covers the SNES cartridge only.

- **What is drawn:** a `label` entry in the image registry, which is a flat, front-on scan of one release's label, cropped to its printed edges. It is added with `npm run media:add -- --kind=label --release=<uuid> --region=<code> …` and needs a release and a region.
- **Which copy gets it:** `labelImageFor` in `src/features/media/game-images.ts`. The copy must name exactly that release: the same game, platform and region. An unidentified or private copy never gets one, and neither does another release, edition or variant of the same game. A PAL label never goes on a North American shell.
- **How it fits:** the scan must match the recess's proportions within 6% (`labelFitsRecess`). For the North American shell that is 2.14:1, for example 643 × 300. A scan that doesn't fit is refused, never stretched.
  - It fills the recess with `object-fit: cover`, clipped to the recess's corners.
  - It gets a faint sheen and a shadowed edge (`ApprovedLabel` in `game-media.tsx`). The shell's geometry, plastic and highlight are unchanged.
- **Without one:** the SNES cartridge's label area is blank: no generated title or art (since 2026-11-29; UX-7 made this the rule on every shell, and the `generatedLabel` flag is gone). The title stays as text under it. A copy whose shell isn't decided, such as an SNES copy of unknown region, is still the neutral placeholder, as on every platform.
- **First real candidate:** Super Metroid NTSC-U/C. On 2026-11-29, read-only checks found no Super Metroid release of any status, and no release evidence, on any stack. The demo has the game and its SNES association only. The SNES pilot and B1 have the game under review, with no release.
- **Where it shows:** a scan is never shown as a photograph on Game Details, Physical Releases or the featured display; those lookups skip `label` entries. The featured display is unchanged.
- **Today:** the registry has no label, so production shows none. The shelf checks prove the layer on the scratch stack only, with a TEST LABEL fixture. The fixture is drawn by `scripts/app-shelf-checks.mjs` and read by `registry.ts` only with `MGD_STACK=scratch` and `MGD_LABEL_FIXTURES`. It is never served from `/public`.
- **Before the first real label:** one approved label scan with a rights basis is needed. D15 needs its legal answer, because a scan reproduces the publisher's label art.

## The HuCard on the shelves

A PC Engine copy is drawn as the HuCard only when its release's media format is recorded as `hucard`. An unidentified copy, with no format, keeps the neutral placeholder. CD releases belong to the separate PC Engine CD-ROM² platform (`cd-rom`) and are never drawn as HuCards.

The HuCard's label area is always left blank until the release's approved artwork exists. Since UX-7 that is true of every shell: a recess shows the approved label or stays blank, and no placeholder label is generated anywhere (`game-media.tsx`). Game Details and Home's recently added shelf use the same shells, so a HuCard release shows the HuCard there too. The SuperGrafx also uses HuCards but keeps the placeholder until its own display is reviewed.
