# System cards: the shared glossy acrylic card (V1.1–V1.5)

Every system tile (Explore's Browse by System, Home's My Systems, `/collection/systems` and the seed preview) is drawn by one component, `GlossySystemTile` (`src/components/shelf/glossy-system-tile.tsx`), through `SystemTile`. The product owner approved the SNES card in V1.1b and its extension to every system in V1.2.

## What is shared and what is configured

The material is identical on every card: the 5:3 shape, the acrylic rim and its reflections, the gloss, the floor, the counter pill, hover and keyboard focus, and reduced motion. Each part is a separate element with its own CSS rule (`src/app/globals.css`, "The glossy acrylic system card"): background, stripes, console with its contact shadow (or the fallback controller), logo, frame, gloss and counter. The wooden shelf is outside the card.

What differs per system is configuration only:

| What | Where |
| --- | --- |
| Panel gradient, ambient light, stripe colours, hover edge and glow | `THEMES` in `src/components/shelf/glossy-themes.ts`, passed to the CSS as custom properties: hand-tuned for the first ten, and from two Tailwind colour scales (`paletteTheme(main, accent)`) since V1.3 |
| Console placement (largest width and height as fractions of the card, distance from the right and bottom) | `CONSOLE_PLACEMENT` in the same file; the image always keeps its own aspect ratio |
| The system's logo | `SYSTEM_LOGOS` in `src/components/shelf/system-logos.ts`, by platform slug (V1.4); its size and an optional light outline in `src/components/shelf/logo-sizing.ts` (V1.5) |
| A system without console art | `accentTheme()` from its tile accent (`systemAccent` in `src/features/shelf/collection.ts`), and the muted controller |
| A system without a logo | `GenericWordmark` in `src/components/shelf/system-wordmarks.tsx`: the maker over the short name in the tile accent |

## System logos (V1.4)

Every card shows the system's real logo, chosen by the product owner, from the original files on Wikimedia Commons (no logo is generated or redrawn). `scripts/prepare-system-logos.mjs` writes them to `src/assets/collection/logos/<slug>.svg` (or `.webp` for raster originals) from the downloaded originals, kept outside Git, and records each file's source and license in [system-logos-sources.md](system-logos-sources.md). The cards are dark, so logos that are black or dark grey use their reversed version: those colours become white, every coloured part keeps its colour, and no shape changes. Each logo's alt text is what it reads (`words`), so a card's accessible name starts with what is shown, then the count, then the short and full names where the logo doesn't already say them (WCAG 2.5.3).

Two systems have no freely licensed logo (Odyssey², PC Engine CD-ROM²) and keep the text wordmark. To add or replace a logo: put the original in the source folder and `picks.json`, add the slug to `LOGOS` in the script (`reverse` for a dark logo), run it, and add the slug and `words` to `SYSTEM_LOGOS`.

## Visual balancing (V1.5)

Logos share one size rule (`logoWidth` in `logo-sizing.ts`: about the same area whatever the shape, at `LOGO_SCALE` 0.9). Where a logo still reads lighter than the rest, `LOGO_ADJUST` gives that platform its own factor (3DO 1.7; SNES, NES, Switch, PS3 1.1; PS2 1.12; PSP 1.15; Neo Geo Pocket Color 1.25, so its "COLOR" line reads and its wordmark is at least as large as Neo Geo Pocket's). Logos whose colours sit close to the dark card (Nintendo 64, Game Boy, Game Boy Color, 32X, Xbox One) get a faint light outline (`LOGO_LIFT`, `.glossy-logo-lift`) instead of being recoloured. The logo script trims a margin wider than 2% from a logo's drawn pixels, and PS3 uses the 2009 logo.

Consoles that read small (low, wide hardware fills its width long before its height) are larger in their own placement, `grow(base, k, lift)` in `glossy-themes.ts`: Saturn, PS3, PS4, PS5, PSP, Vita, Wii, Switch, Master System, Game Gear, 32X, SG-1000, Dreamcast, Atari 2600, 7800, Jaguar and Lynx. On a narrow card the counter takes a larger share of the width (below), so a console that grows past it is raised (`lift`) to stand above the counter on its own shadow. Each value was chosen by the console's opaque pixels so that it stays clear of the logo and of a "999 games" counter at 288, 340 and 400 px card widths. The art files are unchanged.

### The counter on narrow cards

The counter fits itself beside the card's console, in CSS (`globals.css`, "7. Counter"), with no script:

- **Size.** On a card 380 px wide or wider the pill is exactly the V1.2 pill. On a narrower card its type, icon, padding, height and inset step down in proportion: type to 11 px at least, inset from 4.5% to 2.5%. The pill keeps about the same share of a phone card as of a desktop one.
- **Room.** `COUNTER_ROOM` in `glossy-themes.ts` gives, per console, how far right the counter may reach: one value on one line, one wrapped to two. Each is the console's leftmost opaque pixel in the band that counter covers (from 75% and from 67.5% of the card's height), measured with `~/.my-game-dex/ux/v16-room.mjs` (`MGD_BANDS`). Re-measure when art or a placement changes. A console lifted off the floor (32X, Jaguar, Saturn, SG-1000, 7800, PS3) leaves the one-line band open.
- **Count width.** `counter-fit.ts` estimates the count's width in em from the font's measured advances (3% margin, errs wide) and passes it to the CSS as `--count-line` (whole) and `--count-part` (widest part).
- **Choice.**
  - The whole count stays on one line when it fits the one-line room. Otherwise its parts ("1,308 games", "1,500 copies") wrap, games over copies, within the two-line room.
  - The decorative icon is drawn only when the count fits with it.
  - Each choice is a `clamp()` that flips at zero.

Counts are never shortened or hidden. On a wrapped line the " · " separator is clipped visually, and screen readers still read the whole count. Counts that fit look as before.

Checked with `~/.my-game-dex/ux/v16-counter-matrix.mjs`: all 59 cards at viewports 320, 390, 768, 1280 and 1440 px, on Explore, My Systems and /collection/systems, with 1 game · 1 copy, 99 · 120, 999 · 1,200, 1,308 games, 1,308 · 1,500 and 10,000 · 12,000. For each card it checks:

- the count reads in full;
- the text stays inside the pill;
- the pill stays inside the card;
- type is at least 11 px;
- no logo or opaque console pixel lies under the pill.

## Console art (V1.3)

49 of the 59 platforms have an illustration: the ten approved in V1.1–V1.2, 38 added in V1.3 (14 cleaned originals, 9 reconstructed by the product owner where the originals cut hardware off, 15 newly drawn) and PlayStation 3 at the close of V1. Its V1.3a original cut the DualShock's grip, so it waited for the owner's restored illustration (`restored/playstation-3.png`). That illustration went through the same pipeline (`prepare-console-art.mjs --only=playstation-3`): one piece, nothing touching the image's edge, no halo or shadow outside the hardware. The PS3 card keeps the violet it had as a fallback and its 2009 logo. The console is placed like the 32X and Jaguar: larger (`grow(HOME, 1.25, 0.16)`) and raised above the counter, because its controller stands to the left of the console, where the counter is. The ten deferred platforms keep the fallback card: Switch 2, WonderSwan, WonderSwan Color, CD-i, Intellivision, Jaguar CD, ColecoVision, Odyssey², Channel F and Vectrex. Switch Lite and Xbox Series S are alternative illustrations in the assets, not used: Switch and Series X are the primary ones.

## Adding console art for another system

New console illustrations come from the product owner; none are generated in the app.

1. Add the image to the owner's reference set and to `ORIGINALS` or `COMPLETED` in `scripts/prepare-console-art.mjs` (by the hardware it shows, not its file name; with a higher alpha threshold if a glow or shadow is baked around it), and run that script: it writes `src/assets/collection/consoles/<name>.webp` (720 px, cropped, same padding as the others) and a PNG master.
2. Add the kind to `ConsoleKind` (`src/features/shelf/browse.ts`), the image to `CONSOLES` in `src/components/shelf/console-art.tsx`, and the platform slug to `CONSOLES` in `src/features/shelf/copies.ts`.
3. Give the kind a theme and a placement in `glossy-themes.ts`. TypeScript requires both once the kind exists.
4. Add the slug to the systems with art in `scripts/app-explore-checks.mjs` (`WITH_ART`).

Console art is also used as small icons in other components (search suggestions, game cards, the quick add, statistics); a new kind appears there too.

## Status at the close of V1 (2026-12-03)

The V1 branch holds V1.3 (console art), V1.4 (logos), V1.5 (visual balancing and the responsive counter) and the PS3 illustration. The product owner approved it on 2026-12-03 for merge and demo integration. Coverage at the close:

- **Console art.** 49 of 59 platforms; the ten deferred platforms keep the fallback card.
- **Logos.** 57 of 59, each with its source and license in [system-logos-sources.md](system-logos-sources.md). Odyssey² and PC Engine CD-ROM² keep the text wordmark.
- **Data and permissions.** The branch changes only components, styles, assets, scripts and docs. It has no migration and no change to the catalog, collector data, authentication or permissions.

Checks at the close (review preview on the scratch stack):

| Check | Result |
| --- | --- |
| Typecheck, lint, production build | pass |
| `shelf:test` | 22/22 |
| Card checks: every card glossy, art, logo, no overlap, focus, reduced motion, axe WCAG 2.2 AA; 5 widths | 85/85 |
| Counter matrix: 59 cards × 6 counts × 5 widths × 3 pages | 5,310 checks, 0 failed |
| Signed-out Explore (`app:explore-checks`) | 39/39 |
| `app:shelf-checks` | 95/95 |

The counter matrix's narrowest type is 11 px. Every card's art, theme, placement and logo matches its platform. The ten V1.1 consoles are unchanged since their approval.

## Deferred polish (not blockers)

Recorded at the V1.2 approval (2026-12-02), still open:

- Slightly larger Saturn and Game Boy Advance illustrations.
- Final refinements to the acrylic material.
- Spacing between the cards and the shelf.
- Ambient lighting and reflections.

Added at the close of V1:

- Illustrations for the ten deferred platforms (Switch 2, WonderSwan, WonderSwan Color, CD-i, Intellivision, Jaguar CD, ColecoVision, Odyssey², Channel F, Vectrex).
- Freely licensed logos for Odyssey² and PC Engine CD-ROM², if they become available.
- The "PLAYSTATION 3" lettering on the PS3 illustration's lid is slightly distorted. The product owner accepted it at the V1 approval; it is optional polish for a future revision of that illustration.
- On cards narrower than 380 px the counter is drawn proportionally smaller than on desktop (desktop Explore at 1280 px: 282–322 px cards).
- Switch Lite, Xbox Series S and the five V1.3 alternatives (Nomad, TurboGrafx-16, DSi, 2DS, GBA SP) are prepared but unused.

The wooden shelves are redesigned separately (V2).
