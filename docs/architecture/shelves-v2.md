# Shelves V2: the open shelf environment

V2 replaces the flat CSS shelf strips and the enclosed cabinet with realistic wooden shelves, warm local lighting and depth. The approved V1 system cards ([system-cards-v1.md](system-cards-v1.md)) stand on these shelves unchanged.

The product owner approved two visual targets (kept outside Git with the other design references):

- **Systems display**: open floating boards on a dark wall, a warm light under the board above each card, and cards resting on the wood.
- **Physical collection**: a wooden cabinet with denser rows for cartridges and boxes. It also sets the direction for the future System Collection Hero.

## Roadmap

| Step | Scope | Status |
| --- | --- | --- |
| V2.1 | Wooden shelf material and lighting prototype | approved (fbcea36) |
| V2.2 | Systems display shelf integration | approved (85c60aa), merged and on the demo |
| V2.3 | Physical game collection cabinet | prototype (V2.3b display stands), awaiting visual approval |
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

## V2.2: the Systems display in the app

Every full-size system shelf now uses the approved open shelves, through one shared component, `src/components/shelf/systems-shelf.tsx`:

| Page | Where | What it shows |
| --- | --- | --- |
| Home | My Systems (`section[aria-labelledby="home-systems"]`) | Up to six of the collector's systems, three on a phone; the rest one link away, as before. |
| `/collection/systems` | the systems shelf (`#systems-shelf`) | Every system the collector has a copy for. |
| Explore | Browse by System (`[data-explore-systems]`) | Every system with published games, most games first. |
| `/collection/preview` | Systems preview | The sample-data preview (development and preview builds only). |

- **Components.**
  - `SystemsShelf` is the open shelf (`OpenSystemsShelf`). It passes its other props to the list, so each page keeps its own data attributes and labels.
  - `SystemBay` holds one `SystemTile` and gives its bay the card's own glow, from its theme (`THEMES`, or `accentTheme` for a fallback card), for the hover reflection on the wood.
  - No page has its own shelf styles or layout.
- **Layout.** One, two or three cards to a board, at the same breakpoints as before. Each row's first bay draws the row's board, so a partial row still has a whole board.
- **Lights.** A light hangs only over a card. The cabinet's empty filler bays are gone, so no light shines on an empty place.
- **Phones.** At 320 px the wall's edge beside the bays (`--overhang`) narrows to 8 px, so the card keeps the width it had in the V1 cabinet (252 px) and the longest count ("10,000 games · 12,000 copies") still fits on every card. From about 360 px up nothing changes.
- **Unchanged.** Which systems a page shows, their order and their counts, and the rules for Home's phone view.
- **Empty collections.** These keep their own empty states, with no shelf: "Your collection is empty" on `/collection/systems`, and the first-collection invitation on Home.
- **Out of scope.** The first-collection invitation's illustration (a cabinet of consoles, not system cards) and the physical game, wishlist and system header shelves keep the V1 cabinet until their own milestones (V2.3 and later). `Cabinet`, `ShelfBoard`, `ShelfLight` and `ShelfFillers` stay for them.

### Checks (V2.2)

On a production build, on the scratch stack with a restored copy of the demo, with disposable collectors (none, 1, 4 and all 50 systems):

| Check | Result |
| --- | --- |
| Typecheck, lint, production build | pass |
| `shelf:test` | 22/22 |
| `app:shelf-checks` | 95/95 |
| `app:a11y-checks` | 1,233/1,233 |
| Signed-out `app:explore-checks` | 39/39 |
| System card checks (Explore, 5 widths) | 85/85 |
| Counter matrix (59 cards × 6 counts × 5 widths × 3 pages) | 5,310/0 |
| Open shelf on the real pages (Explore, My Systems, /collection/systems; 5 widths; lights, boards, resting, keyboard, reduced motion, axe) | 3,498/3,498 |
| Prototype checks | 333/333 |

## Accepted state (2026-12-04)

The product owner approved V2.1 at fbcea36 and V2.2 at 85c60aa. The accepted Systems display:

- **Materials.** The supplied walnut and wall textures, on floating boards: a 12–20 px top surface and a 12–20 px front edge, with a lit arris between them.
- **Light.** One warm golden-orange fixture over each card, never over an empty place. The light falls on the wall and on the top of the card, and is darker between the fixtures.
- **Wood.** A localised golden-orange pool on the wood in front of each card, the same light caught on the top of the edge, and the card's contact shadow.
- **Hover and focus.** The card's V1 hover, with its own theme glow reflected on the wood beneath it. Without motion when reduced.
- **Layout.** One, two or three cards to a board. Partial rows and single systems still have a whole board.
- **Where.** Home's My Systems, `/collection/systems`, Explore's Browse by System and the Systems preview, through `systems-shelf.tsx`.
- **Empty collections.** They keep their existing empty states.

## Deferred refinements (not V2.2 blockers)

- A decorative heading on the top shelf, and its composition with the page heading (the `heading` slot of `OpenSystemsShelf` is ready for it).
- Additional decorative objects and ambient details.
- Optional refinements for sparsely populated shelves (one or two cards on a long board).
- The empty collection illustration ("Your collection starts here") in the new environment; it still uses the V1 cabinet.

## V2.3 prototype: the physical game cabinet

The cabinet is a prototype at `/design/cabinet`. It shows eight sample collections on the proposed cabinet, each with the current shelf beneath it (`?view=proposed` and `?view=current` show one). Like `/design/shelves`, it is served only where sample data is enabled. The collection pages still use the current shelf; the cabinet replaces it there only after approval.

| Collection | Shows |
| --- | --- |
| SNES, 33 cartridges | A dense cabinet: four full rows on a desktop and one more. One game twice, so its copies get the detail line. |
| Game Boy, 6 | A smaller collection. |
| Long titles and several copies (SNES, 16) | Three copies of one game, told apart by region and completeness; two-line titles make only their own row taller. |
| PlayStation, 5 | Jewel cases. |
| PlayStation 2, 6 | DVD-style cases. There is no DVD case model yet, so they stand as the existing neutral placeholder. |
| Nintendo 64, 6 | A partial row at most widths. |
| Mega Drive, 6 | Two copies whose format isn't recorded (the neutral placeholder) and a private game (blank label, lock). |
| Ownership (Game Boy, 6) | The ownership indicator as a future Explore or Wishlist shelf would use it: three of the six marked as owned. |

### Construction

`GameCabinet` and `CabinetView` live in `src/components/shelf/game-cabinet.tsx`; the CSS is in `globals.css` under "V2.3 the physical game cabinet". The cabinet is one piece of furniture built from the approved V2 layers, with no second visual system:

- **Frame.**
  - A top beam and a plinth from the front-edge texture.
  - Two posts with upright grain: `wood-post.webp`, the front-edge texture turned 90° by `prepare-shelf-textures.mjs`, so the posts are the same wood.
  - A dark recessed interior: the wall texture, darker, shaded under the beam and beside each post where the boards meet it.
  - The cabinet's own floor shadow.
- **Boards.** The V2 `WoodBoard`, smaller (8–12 px top, 9–14 px edge). Each row's first bay draws the row's board from post to post, at 3, 4, 5, 6 and 8 columns (the current shelf's columns). The bottom board sits on the plinth.
- **Lights.** The V2 `ShelfFixture`, scaled for media: the fixture's and the cone's sizes are now custom properties (`--fixture-w`, `--fixture-h`, `--cone-w`, `--cone-h`), whose defaults are the Systems values, so the Systems shelves are unchanged.
  - One light hangs over each game, none over an empty place.
  - The light falls on the top of the shell (`.cabinet-media-light`) and pools on the wood in front of the plate (`ShelfFooting`), with the plate's contact shadow.
- **Items (V2.3b).** Each game is one link: its shell (`GameMedia`, unchanged) resting on a compact display stand (`CabinetStand`), and the stand resting on the board.
  - Approved labels only, else blank; no label is generated or borrowed.
  - **The stand** is a block of dark graphite, its top edge catching the fixture's warm light, the shell's shadow on its top and its own small shadow on the board. The title is centred on its front, at the shelf's text size.
  - **No gap.** Each shell image has a transparent margin under the object (17 px on a 600 px wide image). The shell is lowered by exactly that margin, per shell (`SHELL_BOTTOM_PAD`), so it stands on the stand. The neutral placeholder has no margin and is not lowered.
  - **Height.** A stand is one line tall. Each bay is a CSS subgrid of the cabinet grid's two rows per shelf, the shells' and the stands', so the stands of a row share the row's height: two lines only in a row where a title needs them. All shells of a row rest at the same height.
  - **Copies.** A copy that shares its title with another on the shelf shows its title on one line and its region and completeness under it. Other items reserve no detail line. A stand is never taller than two lines.
  - **Full title.** A title cut short shows in full over its stand on hover and keyboard focus. The link's text, which screen readers read, always has the full title and the copy's detail.
  - A private game keeps its lock before the title.
  - **Measured.** Stands are 20 px (one line) or 34–35 px (two lines) at 1440 px, against 57 px plates in V2.3 (two title lines plus the detail line on that shelf). The dense SNES cabinet is 19% shorter at 1440 px and 24% shorter at 390 px.
- **Ownership indicator (V2.3b).** The amber star means "you own this game", never "favourite".
  - `CabinetView` takes `owned`, the keys of the items the signed-in collector is confirmed to own. The indicator is a 16 px graphite disc with an amber star on the shell's top right corner, never in the title. Screen readers hear "(in your collection)" after the title.
  - **My Collection** passes no `owned`: every item there is the collector's, and the indicator would say nothing.
  - **Explore and Wishlist, later.** Pass `owned` only from confirmed ownership (the collector's own copies, signed in); never for signed-out visitors and never guessed. A wishlist item the collector already owns would show it. These pages are not changed in this milestone.
  - **Favourites** are not drawn in the cabinet. Their data, fields, filters and the list view are unchanged. If favourites are shown on a cabinet later, they need a different symbol from the star.
- **Density (V2.3b).** Less space above the shells (9–13 px bay top) and between bays (2–5 px), the stands above, and the same columns (3, 4, 5, 6 and 8).
- **Hover and focus.** A violet lit outline around the shell and stand, and the violet reflection on the wood beneath. Keyboard focus adds the ring outline. There is no movement, so no layout shift, and the outline's fade stops with reduced motion.
- **Same props.** `CabinetView` takes the same props as `ShelfView`, so the collection's Shelf view can switch to it after approval. The wishlist keeps `ShelfView` until V2.4. List view is unchanged.

### Checks (V2.3b prototype)

| Check | Result |
| --- | --- |
| Typecheck, lint, production build, secret scans | pass |
| `shelf:test` | 22/22 |
| Cabinet checks at 320, 390, 768, 1024, 1280 and 1440 px, with and without reduced motion | 5,893/5,893 |
| Systems prototype checks | 332/333 (see below) |
| Systems shelves against a build of V2.3 (9f93400), at 1440, 1280, 390 and 320 px | identical (16 screenshots; see below) |
| `app:shelf-checks` (scratch) | 95/95 |
| `app:a11y-checks` (scratch) | 1,233/1,233 |

The cabinet checks cover, for every collection and width:

- the frame parts;
- one light per item, centred over it, and none over an empty place;
- one board per row, from post to post;
- each stand standing on its board;
- names;
- keyboard order and the focus ring;
- the reflection only under the focused item;
- reduced motion;
- one target for the shell and its stand;
- (V2.3b) every stand of a row the row's height, at most two lines, one line unless the row needs two;
- (V2.3b) each shell resting on its stand with no gap (within 1.2 px), and each placeholder too;
- (V2.3b) no favourite star; the ownership indicator only where ownership is confirmed, with its text;
- (V2.3b) a copy line only on copies that share their title;
- no horizontal scroll;
- axe WCAG 2.2 AA.

A test fix belongs to this step: `assembled()` in `scripts/app-shelf-checks.mjs` puts the page's streamed parts back in place, but it missed the first part, whose script also defines `$RS`. A few bytes more on the page moved a chunk boundary into the Game Boy tile, and the check "each tile counts the collector's copies" read its tile without the count. The page itself was right (the browser runs that script). The check passes on this branch and on main with the fix.

The one failing Systems check is a timing one. At 320 px the reflection's 300 ms fade is checked after 400 ms, and it measured 0.98–0.998 instead of 1. A build of V2.3 (9f93400) fails it the same way on this machine today, while it passed there before. V2.3b changes no shared rule. Of the 16 Systems screenshots against that V2.3 build, 15 are identical. The last (`default-1440`, taken while the hover fades out) differs by 2 channels by 1 level, less than two runs of the same build differ from each other.

### Remaining differences from the reference

- **Labels.** The reference shows illustrated labels. The cabinet shows a label only where the exact release has an approved one (the label pilot); the sample games have none, so their labels are blank.
- **Stands.** The reference's stands are close in height. Here a row's stands take two lines only where a title in that row needs them. Long titles are cut short at two lines (or one, with a copy's detail) and shown in full on hover and focus. The reference's titles keep the "™" marks; ours are the catalog titles.
- **Posts.** The reference's posts and beam are heavier.
- **Page.** The reference has a decorative heading, its own pagination and a rug. These belong to the hero milestone and to existing behaviour ("Show more").

### Assets for future refinement

- A DVD-style case shell (PlayStation 2, GameCube, Xbox, Wii), for V3's media models.
- More approved release labels (the label pilot); without them, labels stay blank.
- Optionally, end-grain and corner textures for a heavier cabinet frame.

## Future: System Collection Hero

This is a separate milestone and is not built in V2. It follows the physical collection reference. The hero is assembled from independent, reusable layers and assets, never from one flattened background image:

- the existing console illustration;
- the platform's logo or an illuminated sign;
- the system name and real collection statistics;
- platform-specific ambient light;
- a wooden surface (the V2 board);
- optional decorative objects: plants, lamps, framed pixel art and collectibles.
