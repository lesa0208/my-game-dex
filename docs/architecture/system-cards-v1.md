# System cards: the shared glossy acrylic card (V1.1–V1.3)

Every system tile (Explore's Browse by System, Home's My Systems, `/collection/systems` and the seed preview) is drawn by one component, `GlossySystemTile` (`src/components/shelf/glossy-system-tile.tsx`), through `SystemTile`. The product owner approved the SNES card in V1.1b and its extension to every system in V1.2.

## What is shared and what is configured

The material is identical on every card: the 5:3 shape, the acrylic rim and its reflections, the gloss, the floor, the counter pill, hover and keyboard focus, and reduced motion. Each part is a separate element with its own CSS rule (`src/app/globals.css`, "The glossy acrylic system card"): background, stripes, console with its contact shadow (or the fallback controller), logo, frame, gloss and counter. The wooden shelf is outside the card.

What differs per system is configuration only:

| What | Where |
| --- | --- |
| Panel gradient, ambient light, stripe colours, hover edge and glow | `THEMES` in `src/components/shelf/glossy-themes.ts`, passed to the CSS as custom properties: hand-tuned for the first ten, and from two Tailwind colour scales (`paletteTheme(main, accent)`) since V1.3 |
| Console placement (largest width and height as fractions of the card, distance from the right and bottom) | `CONSOLE_PLACEMENT` in the same file; the image always keeps its own aspect ratio |
| The system's name as a wordmark | One component per system in `src/components/shelf/system-wordmarks.tsx` for the first ten, styled under "Wordmarks" in `globals.css`; any other system shows `GenericWordmark` (its maker over its short name) |
| A system without console art | `accentTheme()` from its tile accent (`systemAccent` in `src/features/shelf/collection.ts`), the maker and short name, and the muted controller |

Wordmarks are temporary styled-text approximations in the app's own typeface, not official logos; no logo files exist in the project or were acquired. Each is real text, so a card's accessible name starts with what is shown, then the count, then the short and full names where the mark doesn't already say them (WCAG 2.5.3). An approved logo asset replaces one wordmark component (an image in the same box) without changing anything else on the card.

## Console art (V1.3)

48 of the 59 platforms have an illustration: the ten approved in V1.1–V1.2 and 38 added in V1.3 (14 cleaned originals, 9 reconstructed by the product owner where the originals cut hardware off, 15 newly drawn). PlayStation 3 (its original cuts the controller's grip; no completed one yet) and the ten deferred platforms (Switch 2, WonderSwan, WonderSwan Color, CD-i, Intellivision, Jaguar CD, ColecoVision, Odyssey², Channel F, Vectrex) keep the fallback card. Switch Lite and Xbox Series S are alternative illustrations in the assets, not used: Switch and Series X are the primary ones.

## Adding console art for another system

New console illustrations come from the product owner; none are generated in the app.

1. Add the image to the owner's reference set and to `ORIGINALS` or `COMPLETED` in `scripts/prepare-console-art.mjs` (by the hardware it shows, not its file name; with a higher alpha threshold if a glow or shadow is baked around it), and run that script: it writes `src/assets/collection/consoles/<name>.webp` (720 px, cropped, same padding as the others) and a PNG master.
2. Add the kind to `ConsoleKind` (`src/features/shelf/browse.ts`), the image to `CONSOLES` in `src/components/shelf/console-art.tsx`, and the platform slug to `CONSOLES` in `src/features/shelf/copies.ts`.
3. Give the kind a theme and a placement in `glossy-themes.ts`. TypeScript requires both once the kind exists; a styled wordmark is optional.
4. Add the slug to the systems with art in `scripts/app-explore-checks.mjs` (`WITH_ART`).

Console art is also used as small icons in other components (search suggestions, game cards, the quick add, statistics); a new kind appears there too.

## Deferred polish (not blockers)

Recorded at the V1.2 approval (2026-12-02), to be done later:

- Approved authentic console wordmarks, replacing the styled-text approximations.
- Slightly larger Saturn and Game Boy Advance illustrations.
- Final refinements to the acrylic material.
- Spacing between the cards and the shelf.
- Ambient lighting and reflections.

The wooden shelves are redesigned separately (V2).
