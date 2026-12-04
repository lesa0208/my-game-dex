# Shelves V2: the open shelf environment

V2 replaces the flat CSS shelf strips and the enclosed cabinet with realistic wooden shelves, warm local lighting and depth. The approved V1 system cards ([system-cards-v1.md](system-cards-v1.md)) stand on these shelves unchanged.

The product owner approved two visual targets (kept outside Git with the other design references):

- **Systems display**: open floating boards on a dark wall, a warm light under the board above each card, and cards resting on the wood.
- **Physical collection**: a wooden cabinet with denser rows for cartridges and boxes. It also sets the direction for the future System Collection Hero.

## Roadmap

| Step | Scope | Status |
| --- | --- | --- |
| V2.1 | Wooden shelf material and lighting prototype | V2.1c lighting and spacing, awaiting final visual approval |
| V2.2 | Systems display shelf integration | not started |
| V2.3 | Physical game collection cabinet | not started |
| V2.4 | Wishlist shelf integration | not started |
| V2.5 | Responsive and visual refinement | not started |
| V2.6 | Final review, regression checks and integration | not started |

## V2.1 prototype

The prototype lives at `/design/shelves`. It shows six sample cards (NES, SNES, Nintendo 64; Game Boy, Game Boy Advance, Mega Drive) on the proposed open shelves, and the same cards in the current cabinet below them. The wood and wall use the product owner's supplied textures (V2.1b). `?view=proposed` and `?view=current` show one shelf only.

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

### Textures (V2.1b)

The wood and wall textures are the product owner's custom-generated originals. They are kept outside Git, unchanged; the repository holds only the prepared WebP files in `src/assets/shelf/`. `scripts/prepare-shelf-textures.mjs <source-dir>` prepares them:

| File | Size | From the original |
| --- | --- | --- |
| `wood-top.webp` | 2048 × 256 | The full width of `wood-top.png` (2172 × 724). A band through its middle, cropped to 8:1; knots kept. |
| `wood-front.webp` | 2048 × 128 | The even middle of `wood-front.png` (2172 × 724), cropped to 16:1. The bevel highlight and dark edge baked into the original's top and bottom are left out, because the arris is drawn by the CSS, the same along the whole board. |
| `wall.webp` | 1024 × 1024 | All of `wall.png` (1254 × 1254), scaled. Higher quality (92), so the dark plaster doesn't break into blocks. |

All three are cropped, never stretched: the aspect ratio is kept within 0.4%. Each is made to repeat without a seam by crossfading its end into its start over a wide band (12% of the width for the wood; 6%, in both directions, for the wall). Measured on the results, the step across the seam is now close to the step between neighbouring pixels inside the texture, and no seam is visible in a doubled tile.

On the board, the top texture is drawn foreshortened, as perspective: its width at half scale, its height squeezed into the visible depth. The front texture is drawn at half scale, keeping its proportions.

Decorative assets (plants, lamps, framed pixel art, collectibles, illuminated signs) belong to the hero milestone, not V2.1.

### Refinements (V2.1b)

After the product owner's review:

- **Boards.** About 17% thinner: top surface 9–15 px, front edge 12–20 px.
- **Spacing.** The space between the board above and the card is about 12% smaller (21–35 px).
- **Lighting.** Warmer golden amber. The fixtures are a little larger, with a tight bloom.
- **Light sources.** The downlight and wall wash are narrower and fall off sooner, so the wall between two lights stays dark. They are screen-blended, so the wall's texture shows where the light falls.
- **Light on the cards.** More light reaches the top of each card.
- **Light on the wood.** A stronger, localised pool of light lies on the wood in front of each card, and the fixture's reflection catches the top of the edge.
- **Contact shadow.** A crisp dark line where the card stands, inside a wider soft shadow.

### Polish (V2.1c)

After the product owner's second review, which accepted the textures, the architecture, the fixtures and the contact shadows:

- **Depth.** The board's visible top is about 30% deeper (12–20 px); the front edge is unchanged. A brighter arris with a short shade under it separates the top from the edge. The cards still stand on the top.
- **Wood light.** The top is held a little darker between the lights, and each card has a brighter, more local golden pool in front of it, so the board is no longer evenly lit. The edge reflection under each card is a little stronger.
- **Composition.** Desktop gaps between cards about 15% narrower (bay padding 10–15 px). The space from the fixture to the card below about 10% shorter (19–31 px). The phone layout is unchanged apart from these scaled values.
- **Hover reflection.** A hovered or focused card reflects its own glow on the wood directly beneath it: the top in front of it and the top of the edge, never the rest of the board. The colour is the card's theme glow (purple for SNES), passed to the bay as `--bay-glow` (the `glow` prop of `OpenShelfBay`). It fades in over 300 ms, or at once with reduced motion. The card's own hover is unchanged.

### Lighting and spacing (V2.1c, second pass)

After the product owner's review of a54d545. Percentages are measured against that commit; the wood and wall textures and the front edge's thickness are unchanged.

- **Wood light.** The board is held clearly darker between the lights (top and edge). Under each card the light now brings out the wood itself:
  - `-pool` (colour dodge) lifts the grain in golden orange where the light falls;
  - `-sheen` (screen) is the soft light over it;
  - the same light reaches the upper part of the front edge.

  The lit areas end before the next bay, so the board is no longer evenly lit. The contact shadows are unchanged.
- **Light.** Golden orange rather than pale yellow, a little richer, and slightly more intense in the downlight and wall wash. The bloom stays tight, and the spill on the cards keeps its strength, so the cards don't wash out. The hovered card's own reflection on the wood is unchanged.
- **Spacing.** At 1440 px:
  - the horizontal gap between cards is 36 → 30 px (−17%);
  - the vertical space from one board to the next card is 70 → 62 px (−11%), taken from the space above each card (`--bay-top` 14–22 px).

  At 390 px the vertical space is 42 → 38 px (−10%). The column breakpoints are unchanged.
- **Top shelf.** The top shelf and its lights stay. `OpenSystemsShelf` takes an optional `heading` that stands on the top board's surface (`.open-shelf-heading`), where the future decorative heading will go. Nothing is placed there yet.

### Checks (V2.1)

The checks ran against the production build of the prototype, served with sample data on and no database.

| Check | Result |
| --- | --- |
| Typecheck, lint, production build | pass |
| `shelf:test` | 22/22 |
| Prototype checks at 320, 390, 768, 1280 and 1440 px, with and without reduced motion | 333/333 |

The prototype checks cover:

- each card resting on its board's top;
- one board per row, spanning the wall;
- a light and footing per card;
- cards 5:3, and the same markup as on the current shelf;
- light layers taking no pointer events and hidden from assistive technology;
- keyboard order through the six cards with the focus ring;
- the top of each card still clickable;
- no horizontal scroll;
- the hover reflection: only under the hovered or focused card, in its own glow, without motion when reduced;
- axe WCAG 2.2 AA.

## Future: System Collection Hero

This is a separate milestone and is not built in V2. It follows the physical collection reference. The hero is assembled from independent, reusable layers and assets, never from one flattened background image:

- the existing console illustration;
- the platform's logo or an illuminated sign;
- the system name and real collection statistics;
- platform-specific ambient light;
- a wooden surface (the V2 board);
- optional decorative objects: plants, lamps, framed pixel art and collectibles.
