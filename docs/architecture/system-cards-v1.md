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

Consoles that read small (low, wide hardware fills its width long before its height) are larger in their own placement, `grow(base, k, lift)` in `glossy-themes.ts`: Saturn, PS4, PS5, PSP, Vita, Wii, Switch, Master System, Game Gear, 32X, SG-1000, Dreamcast, Atari 2600, 7800, Jaguar and Lynx. The counter pill keeps its pixel size while the card scales, so on a 288 px card (a 320 px phone) it covers 41% of the card's width; a console that grows past it is raised (`lift`) to stand above the counter on its own shadow. Each value was chosen by the console's opaque pixels so that it stays clear of the logo and of a "999 games" counter at 288, 340 and 400 px card widths. The art files are unchanged.

## Console art (V1.3)

48 of the 59 platforms have an illustration: the ten approved in V1.1–V1.2 and 38 added in V1.3 (14 cleaned originals, 9 reconstructed by the product owner where the originals cut hardware off, 15 newly drawn). PlayStation 3 (its original cuts the controller's grip; no completed one yet) and the ten deferred platforms (Switch 2, WonderSwan, WonderSwan Color, CD-i, Intellivision, Jaguar CD, ColecoVision, Odyssey², Channel F, Vectrex) keep the fallback card. Switch Lite and Xbox Series S are alternative illustrations in the assets, not used: Switch and Series X are the primary ones.

## Adding console art for another system

New console illustrations come from the product owner; none are generated in the app.

1. Add the image to the owner's reference set and to `ORIGINALS` or `COMPLETED` in `scripts/prepare-console-art.mjs` (by the hardware it shows, not its file name; with a higher alpha threshold if a glow or shadow is baked around it), and run that script: it writes `src/assets/collection/consoles/<name>.webp` (720 px, cropped, same padding as the others) and a PNG master.
2. Add the kind to `ConsoleKind` (`src/features/shelf/browse.ts`), the image to `CONSOLES` in `src/components/shelf/console-art.tsx`, and the platform slug to `CONSOLES` in `src/features/shelf/copies.ts`.
3. Give the kind a theme and a placement in `glossy-themes.ts`. TypeScript requires both once the kind exists.
4. Add the slug to the systems with art in `scripts/app-explore-checks.mjs` (`WITH_ART`).

Console art is also used as small icons in other components (search suggestions, game cards, the quick add, statistics); a new kind appears there too.

## Deferred polish (not blockers)

Recorded at the V1.2 approval (2026-12-02), to be done later:

- Slightly larger Saturn and Game Boy Advance illustrations.
- Final refinements to the acrylic material.
- Spacing between the cards and the shelf.
- Ambient lighting and reflections.

The wooden shelves are redesigned separately (V2).
