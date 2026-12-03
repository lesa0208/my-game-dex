# Shelves V2: the open shelf environment

V2 replaces the flat CSS shelf strips and the enclosed cabinet with realistic wooden shelves, warm local lighting and depth. The approved V1 system cards ([system-cards-v1.md](system-cards-v1.md)) stand on these shelves unchanged.

The product owner approved two visual targets (kept outside Git with the other design references):

- **Systems display**: open floating boards on a dark wall, a warm light under the board above each card, and cards resting on the wood.
- **Physical collection**: a wooden cabinet with denser rows for cartridges and boxes. It also sets the direction for the future System Collection Hero.

## Roadmap

| Step | Scope | Status |
| --- | --- | --- |
| V2.1 | Wooden shelf material and lighting prototype | prototype, awaiting visual approval |
| V2.2 | Systems display shelf integration | not started |
| V2.3 | Physical game collection cabinet | not started |
| V2.4 | Wishlist shelf integration | not started |
| V2.5 | Responsive and visual refinement | not started |
| V2.6 | Final review, regression checks and integration | not started |

## V2.1 prototype

The prototype lives at `/design/shelves`. It shows six sample cards (NES, SNES, Nintendo 64; Game Boy, Game Boy Advance, Mega Drive) on the proposed open shelves, and the same cards in the current cabinet below them. `?view=proposed` and `?view=current` show one shelf only.

- **Data.** The page uses fixed sample counts and reads no catalog or collector records. It is served only where sample data is enabled (development, or `ENABLE_SEED_DATA=true`). Everywhere else it shows the app's not-found page, with noindex.
- **App impact.** No existing page uses the open shelf yet. The current shelf components and their CSS are unchanged; the new rules are only added after them.

### Layers

Each layer is its own element with its own rule in `globals.css`, under "V2 open shelves". Components are in `src/components/shelf/open-shelf.tsx`.

| Kind | Element | What it draws |
| --- | --- | --- |
| Wall | `OpenShelfWall` (`.open-shelf-wall`) | Dark plaster texture (`--shelf-wall`) with a vignette. It sets the sizes as custom properties: `--board-top`, `--board-front`, `--overhang`, `--bay-x`, `--bay-top`, `--sink`. |
| Material | `WoodBoard` (`.wood-board`) | A floating board, made of four parts:<br>• `-top`: the surface seen from just above, foreshortened, shaded at the back and lit at the front (`--wood-top`);<br>• `-front`: the edge, with the lit arris along its top (`--wood-front`);<br>• `-shadow`: the board's shadow on the wall below;<br>• `-bounce`: warm light the lit wood throws back onto the wall. |
| Lighting | `ShelfFixture` (`.shelf-fixture`) | Under the board above a bay:<br>• `-bar`: the warm light and its housing;<br>• `-cone`: its downlight;<br>• `-wash`: ambient wall light. The wash reaches into the neighbouring bays, so adjacent lights meet. |
| Lighting | `.shelf-spill` | The downlight landing on the top of the card. It is a light layer over the card (screen blend, no pointer events, hidden from assistive technology); the card itself is drawn unchanged. |
| Lighting and shadow | `ShelfFooting` (`.shelf-footing`) | Where the card meets the board:<br>• `-pool`: light pooled on the wood in front of the card;<br>• `-edge`: that light caught on the edge;<br>• `-contact`: the contact shadow. The contact shadow softens while the card is hovered or focused, because the card rises 3 px (its V1 behaviour). |
| Layout | `OpenSystemsShelf`, `OpenShelfBay` | The Systems grid: one, two or three cards per board, at the same breakpoints as today. Each row's first bay draws that row's board, from wall edge to wall edge, so the boards have no seams at any width. |

The layout is the only part specific to the Systems shelf. Cartridge, box, wishlist and hero shelves can reuse the wall, boards and lights with their own bay layout and their own `--board-*` and `--bay-*` sizes. There is no per-platform implementation, and no WebGL, 3D engine, animation library or new dependency.

### Interim textures and the assets needed

The repository had no wood or wall textures. `scripts/prepare-shelf-textures.mjs` generates **interim** ones, which are clearly labelled stand-ins: growth-ring contours, fibres and colour drift for the wood, and a mottle for the wall. They are files in `src/assets/shelf/`, set as custom properties in one place. A final texture replaces its interim file at the same path, size and format.

Textures the product owner can supply:

| File | Size | Format | Use |
| --- | --- | --- | --- |
| `wood-top.webp` | 2048 × 256 px | WebP, about 80% quality, under 120 KB | The board's top. Walnut or dark oak, flat-sawn, seen straight from above, grain running horizontally. It must tile seamlessly left to right. Even, neutral lighting, with no baked shadows, highlights or vignette. |
| `wood-front.webp` | 2048 × 128 px | same | The board's front edge. The same wood, quarter-sawn (tight straight grain), tiling left to right, evenly lit. |
| `wall.webp` | 1024 × 1024 px | same | The wall. Very dark plaster or fine fabric (average around #1c1620), subtle, tiling in both directions, no visible repeat. |
| optional `wood-end.webp` | 256 × 256 px | same | End grain, if boards ever show their ends (not used at present). |

Decorative assets (plants, lamps, framed pixel art, collectibles, illuminated signs) belong to the hero milestone, not V2.1.

### Checks (V2.1)

The checks ran against the production build of the prototype, served with sample data on and no database.

| Check | Result |
| --- | --- |
| Typecheck, lint, production build | pass |
| `shelf:test` | 22/22 |
| Prototype checks at 320, 390, 768, 1280 and 1440 px, with and without reduced motion | 303/303 |

The prototype checks cover:

- each card resting on its board's top;
- one board per row, spanning the wall;
- a light and footing per card;
- cards 5:3, and the same markup as on the current shelf;
- light layers taking no pointer events and hidden from assistive technology;
- keyboard order through the six cards with the focus ring;
- the top of each card still clickable;
- no horizontal scroll;
- axe WCAG 2.2 AA.

## Future: System Collection Hero

This is a separate milestone and is not built in V2. It follows the physical collection reference. The hero is assembled from independent, reusable layers and assets, never from one flattened background image:

- the existing console illustration;
- the platform's logo or an illuminated sign;
- the system name and real collection statistics;
- platform-specific ambient light;
- a wooden surface (the V2 board);
- optional decorative objects: plants, lamps, framed pixel art and collectibles.
