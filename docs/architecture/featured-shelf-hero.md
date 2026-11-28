# Featured shelf hero (M19 visual pilot)

**Status:** SNES visual pilot, built 2026-11-28 and awaiting the product owner's visual review. No other platform has a lineup yet. Not pushed.

A system's shelf page (`/collection/systems/[platform]`) opens with a fixed row of about seven iconic physical games for that platform, standing on a lit wooden shelf. The collector's own numbers sit beneath it. The row replaces the console illustration of the old system header on platforms that have a lineup. Platforms without one keep the old header until their lineup is reviewed.

## Rules

- **Decorative and the same for everyone.** The lineup is fixed in code (`src/features/shelf/featured.ts`). It never depends on what the collector owns, and it reads nothing from their collection. The app checks compare an empty collection's lineup with a full one's, byte for byte.
- **Only the numbers are the collector's.** Copies, games and the complete-or-sealed share come from the shelf's own query, as before. They never count the featured games.
- **No private information.** Private games, titles, notes and every other copy detail stay on the shelves below. The lineup has no private marker and no collector titles.
- **Real formats.** Each game stands in its platform's physical format, from the region of the release it represents. The SNES pilot uses the North American (NTSC-U/C) cartridge shell, because all seven games are their North American releases (Chrono Trigger had no PAL release).
- **Authentic artwork or none.** A game is drawn from an approved, licensed photograph of that game's media, of exactly that region and kind, when the image registry has one (`featuredImageFor`). Otherwise it is the neutral shell with its label recess left blank, and its title is shown as text beneath. The hero never shows a generated label, an IGDB cover, another region's artwork, an image "for every region", or the reference mockup's artwork.
- **Real interface.** The title, captions, statistics and controls are application elements. Nothing is a flattened screenshot.

## How it is built

| Part | File |
| --- | --- |
| The lineups (platform, item kind, titles, catalog slugs, region codes, shells) | `src/features/shelf/featured.ts` |
| The approved-photo lookup (exact game, platform, region and kind; approved entries only) | `featuredImageFor` in `src/features/media/game-images.ts`, `approvedFeaturedImageFor` in `registry.ts` |
| The hero (lighting, board, responsive lineup, statistics) | `src/components/shelf/featured-hero.tsx` |
| The page (lineup when the platform has one, else `SystemHeader`) | `src/app/(app)/collection/systems/[platform]/page.tsx` |

**Responsive layout:** seven games from 1024 px, five from 640 px and three below that. The outermost games leave first, so nothing shrinks below a readable size. The middle game is about 20% wider than its neighbours and lit violet from behind.

**Adding a platform:** add a `FeaturedLineup` to `LINEUPS`, using a shell that exists in `media-shells.ts`. Then review it visually. The component has no platform-specific code.

## Assets in use

| Asset | What it is | Source | Platform and region | Permission |
| --- | --- | --- | --- | --- |
| `src/assets/collection/media/snes-ntsc-u.webp` | The neutral North American SNES cartridge shell. Its label recess is left blank. | Derived by `scripts/derive-collection-art.mjs` from the owner's reference set (`design-references/`, kept outside Git) | SNES, NTSC-U/C | The owner's own reference art, already approved for the shelves in M16. It is an illustration, not a photograph. |
| Wood, light and glow | CSS only (`wood-top`, `wood-front`, gradients) | Written for the app | All | No third-party content |

**No game artwork is used.** The approved-image registry (`src/assets/game-images/registry.json`) is empty, and D15, the cover-art decision, still needs legal review. The reference image supplied with the brief is used only for layout and atmosphere, and none of its artwork is in the app.

## Assets still needed for the SNES pilot

For each game, one of the following:
- a photograph of the North American cartridge, front view with the label visible;
- or a scan of that release's label, laid over the shell's recess.

Each photograph or scan needs its own rights basis, recorded with `npm run media:add`, which requires source, licence, licence detail and approver. A photograph of a label still reproduces the publisher's label artwork. So even an owner's own photograph needs the D15 legal answer before it can be shown.

| Game | Catalog slug | Release | Item needed | Label artwork rights (publisher of the release) | Status |
| --- | --- | --- | --- | --- | --- |
| Chrono Trigger | `chrono-trigger` | SNES, NTSC-U/C | Cartridge photo or label scan | Square | Missing; no permission |
| Donkey Kong Country | `donkey-kong-country` | SNES, NTSC-U/C | Cartridge photo or label scan | Nintendo | Missing; no permission |
| The Legend of Zelda: A Link to the Past | `the-legend-of-zelda-a-link-to-the-past` | SNES, NTSC-U/C | Cartridge photo or label scan | Nintendo | Missing; no permission |
| Super Metroid | `super-metroid` | SNES, NTSC-U/C | Cartridge photo or label scan | Nintendo | Missing; no permission |
| Super Mario World | `super-mario-world` | SNES, NTSC-U/C | Cartridge photo or label scan | Nintendo | Missing; no permission |
| Street Fighter II: The World Warrior | `street-fighter-ii-the-world-warrior` (proposed: not yet in the catalog) | SNES, NTSC-U/C | Cartridge photo or label scan | Capcom | Missing; no permission; the game needs adding to the catalog |
| Star Fox | `star-fox` | SNES, NTSC-U/C | Cartridge photo or label scan | Nintendo | Missing; no permission |

The slugs were checked against the demo catalog's 703 real games on 2026-11-28, with a read-only query. The photograph itself also needs its own rights basis: the owner's photograph, a licensed one, or written permission from the photographer.

## Platforms after the pilot

The following platforms already have shells, so each needs only a reviewed lineup and its artwork:
- NES (`nes-cart`);
- Nintendo 64 (`n64-cart`);
- Game Boy (`gb-cart`);
- Game Boy Advance (`gba-cart`);
- Mega Drive and Genesis (`md-cart`);
- PlayStation (`ps1-case`);
- Saturn (`saturn-case`).

The following platforms need a correct shell first, made from accurate references:
- the Famicom (its own shell; Famicom-region copies are placeholders today);
- PlayStation 2 (DVD keep case);
- Switch (its case);
- GameCube;
- every other platform without a frame in `src/features/shelf/copies.ts`.

The regional shells also need confirming per lineup: Mega Drive versus Genesis, and NES versus Famicom.
