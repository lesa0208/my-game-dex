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
| V2.3 | Physical game collection cabinet | approved (V2.3f bd914c3, V2.3g d700dcc), completed |
| V2.4 | Wishlist shelf integration | approved (d1acadc), completed |
| V2.5 + V2.6 | Combined: shelf architecture consolidation, outdated tests, durable checks and V2 closure (visual refinement moved to V6) | approved (476db1e), completed |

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

## V2.3c: two physical presentations for review

The product owner accepted the cabinet's structure, wood and lighting, but not the V2.3b stands. V2.3c reconsiders how each game and its information are shown, and offers two variants for the product owner to choose from. The prototype at `/design/cabinet` shows every sample collection three times, on the same cabinet, lights, shells and data: V2.3b, Variant A and Variant B. `?show=v23b`, `?show=a` or `?show=b` shows one; `?only=<collection>` shows one collection.

Collections: a dense SNES shelf (33, a single item in its last row), Game Boy, Nintendo 64 (a partial row), Mega Drive, PlayStation jewel cases, the DVD-format fallback (PS2, the neutral placeholder), mixed physical formats, several copies of one game, very long titles, private games, and the ownership indicator.

### The variants

`CabinetView` takes `presentation`: `"stand"` (V2.3b) or `"physical"` (V2.3c), and, for `"physical"`, `titles`. The two variants differ only in `titles`.

- **Variant A, the pure physical collection** (`titles` off). Only the shells, standing on the wood. No title, region, completeness or condition shows until a game is hovered or focused.
- **Variant B, the minimal title overlay** (`titles` on). Each shell also carries its title on one line, on a light translucent strip over its lower edge. Hover or focus expands that same strip into the information panel, so no text is drawn twice.

In both:

- **Resting on the wood.** There is no stand. Each shell is lowered by its image's transparent bottom margin (`SHELL_BOTTOM_PAD`), so its visible bottom sits on the board's surface, where the footing's contact shadow is. The checks hold this to within 1.2 px.
- **Rows sized by the shells.** A bay is only the fixture's space and the shell, so a row's height doesn't depend on any text. SNES rows are the same height with short titles, very long titles and repeated copies, and A's rows are exactly B's. The only row that differs is one holding the neutral placeholder, which is taller than an SNES cartridge.
- **The information panel** (`CabinetInfo`):
  - **Look.** Dark graphite, a fine border, 3 px corners and compact padding.
  - **Position.** It is anchored to the shell's visible bottom and grows upward with its content. It takes no space in the layout, so it never shifts a neighbour or a row.
  - **Reach.** It can grow over the shell and the bay's space above it, up to the board of the row above, so it never covers another game.
  - **Content.** The full title comes first. The recorded facts follow, short on screen: the region, then completeness and condition ("Loose · Good"), then "Copy 2 of 3" when the shelf has several of the same game, and "Private game" with its lock. Only what is recorded is shown, with no empty labels.
  - **Fitting.** The title gets every line it needs within the reach. A fact line that no longer fits is left out whole, never cut in half. Only a title too long for the whole reach is cut short, and the link's text and the game's page always have it in full.
- **Screen readers.** The link's text is the full title, "(in your collection)" or "(private game, only you can see it)" where they apply, and every recorded fact in full words, for example "PAL, Loose cartridge, Good condition, Copy 2 of 3". The panel itself is decorative and adds no tab stop.
- **Hover and focus.**
  - **Hover** (on devices that hover) shows the panel, a violet outline traced around the shell's own silhouette, and the violet reflection on the wood under it.
  - **Keyboard focus** shows the panel and a clear 1.5 px violet line traced around the shell, in place of a ring around the bay's box.
  - The outline is drawn on the shell's image, or the placeholder's block, whose alpha is exactly the object. On the whole media it would follow its soft shadows into a haze.
  - With reduced motion, nothing fades.
- **Ownership indicator.** It is unchanged from V2.3b: shown only for confirmed ownership, and never in My Collection.

### Touch

A tap opens the game, at once and on the first tap; nothing is added to the link. Panels appear only on devices that hover (`@media (hover: hover)`) and on keyboard focus, so a tap never leaves a panel showing after scrolling or after going back. Long press is not used.

- **Variant A** has a proposed **Show titles** switch (`aria-pressed`). It is the viewer's choice to keep every compact title showing, as in Variant B, with the facts still only on the game's page. On a phone, where nothing hovers, it is how titles are seen at a glance. After approval, it would sit with the collection's Shelf and List switch.
- **Variant B** shows the compact titles by default. A game's full title and facts are on its page.

The product owner approves the final interaction before integration.

### Measured row heights (Variant A = Variant B, against V2.3b)

| Width | SNES row | SNES cabinet, 33 games | Game Boy row | PlayStation row |
| --- | --- | --- | --- | --- |
| 1440 | 115 px (V2.3b: 135–149) | 623 px (775) | 179 (210) | 145 (177) |
| 1280 | 101 (133–134) | 544 (712) | 155 (186) | 126 (158) |
| 768 | 99 (118–133) | 722 (929) | 158 (174–189) | 126 (158) |
| 390 | 91 (110–124) | 1,032 (1,308) | 144 (174) | 115 (133–147) |
| 320 | 76 (95–109) | 869 (1,200) | 118 (147) | 95 (127) |

Bay padding is unchanged from V2.3b: 9–13 px above each shell for its light, and 2–5 px at each side. The shells are lowered by their transparent margins, and the titles' and facts' space is gone.

### Checks (V2.3c)

| Check | Result |
| --- | --- |
| Typecheck, lint, production build, secret scans (900 source, 106 bundle files) | pass |
| `shelf:test` | 22/22 |
| Cabinet checks (V2.3c), 320, 390, 768, 1024, 1280 and 1440 px, with and without reduced motion, and touch at 320, 390 and 768 | 16,740/16,740 |
| Systems prototype checks (bounded wait, below), five runs | 333/333 each |
| `app:shelf-checks` (scratch) | 95/95 |
| `app:a11y-checks` (scratch) | 1,233/1,233 |

The cabinet checks cover:

- **Structure.** The frame, one light per game, one board per row, post to post.
- **Resting.** Each shell resting on the wood.
- **Row heights.** A row's bays share one height, A's are B's, and SNES rows are equal across short, long and repeated titles and shorter than V2.3b's.
- **Default state.** In A, no text; in B, one line and no facts.
- **Hover.** Every game of the copies, long-title, private, mixed, DVD and ownership shelves, and the first three of the others, each:
  - the panel shows;
  - no layout shift;
  - anchored to the shell's bottom;
  - within its own reach;
  - as tall as its content;
  - the full title unless it fills the reach;
  - a fact left out only when it doesn't fit;
  - the traced outline;
  - no other panel expanded;
  - the reflection only under it;
  - no fade with reduced motion.
- **Link text.** A copy's facts and copy number spoken in full; nothing invented for a copy with nothing recorded.
- **Keyboard.** Tab order, the traced focus line and the panel on focus, no shift.
- **Touch.** A tap opens the game; no panel is left showing; "Show titles" shows every title and changes no row.
- **Ownership and favourites.** The ownership indicator only where confirmed; no favourite star.
- **Accessibility.** No horizontal scroll; axe WCAG 2.2 AA on the page and on a shown panel's contrast.

**The Systems timing check.** The Systems prototype check "hover reflection only under the focused card" waited a fixed 400 ms for a 300 ms fade, and on a loaded machine it sometimes read 0.98. It now waits, for at most 2 s, until the reflection reaches its final state (opacity 1), then checks the same requirement. It still fails if the reflection never gets there. The same change is in the V2.2 real-page checks. Both scripts are review scripts outside the repository. The cabinet checks wait the same way for the panel and the focus line.

**Systems shelves.** The CSS diff only adds cabinet rules. Against a build of V2.3b, 12 of 16 Systems screenshots are identical. The other four are the fixture close-ups and the hover fade, which also differ between two runs of the same build (up to 12,053 channels, by 1–3 levels).

### Remaining differences from the reference

- **Labels.** The reference's labels are illustrated. Here labels are blank unless the exact release has an approved one, and Variant A then shows plain shells. Its look depends most on label coverage (V3).
- **Titles.** The reference shows a title under every game, on a plate. Variant A shows none until hover or focus; Variant B shows one line over the shell, cut short where long. Neither reserves space for text.
- **Frame and page.** The reference's posts and beam are heavier, and its heading, pagination and rug belong to later milestones.

## V2.3d: the candidate, Variant B with the title only

The product owner chose Variant B as the direction and set Variant A aside: without good label coverage, a shelf of plain shells with no titles reads as blind, while B says at once which game is which. But B's panel still said too much and looked too heavy. V2.3d is Variant B simplified.

**The decision.** On the shelf view of physical games, the goal is an interface that looks like a real collection on a shelf. So the shelf shows only each game's identity, its title. A copy's details are not shown on the shelf itself. Region, completeness, condition and which copy it is stay available deeper in the interface (the game's page), without weighing down the shelf view.

- **Region is not needed here.** It is often already visible from the physical format: the cartridge or the box.
- **Completeness, condition and copy lines add clutter.** "Loose", "Boxed", "Good", "Complete" and "Copy 2 of 3" turn the shelf into a table of metadata.

### What changed

`CabinetView` takes `details` (default true, so V2.3b and Variants A and B are unchanged). The candidate is `presentation="physical" titles details={false}`.

- **At rest.** Each game keeps Variant B's compact title, on one line over the shell's lower edge, cut short with an ellipsis when long. Its strip is quieter than B's: a fainter border, smaller corners and padding. The shell stays the main element.
- **Hover and focus.** The same strip grows upward into the full title, and nothing else. There is no region, completeness, condition, copy or private-game line, and no badge. It grows only as far as the title needs, within the same reach as before: over the shell and the bay's space above it, never over another game or the board above. It takes no space in the layout. From 390 px up, every sample title shows whole on hover and focus. At 320 px, seven still reach the panel's limit and are cut short: the longest titles, and titles on the small Game Boy cartridges. Variant B cut the same seven there; it also left out fact lines on 26 games at 320 px and 5 to 6 at 390 to 1280 px, which the candidate no longer has.
- **Screen readers.** The link says what the shelf shows: the full title, and "(in your collection)" where the ownership star shows. A copy's details are on the game's page.
- **Unchanged.** The cabinet, wood, lights, shells, columns and density. The shells rest on the wood, and the rows are exactly Variant B's height. The violet outline and reflection, the focus line, reduced motion, the ownership star (never in My Collection) and touch: a tap opens the game at once, with no long press.

The prototype shows the candidate by default. `?show=compare` puts Variant B (before) and the candidate (after) together; `?show=all` shows all four; `?show=v23b`, `?show=a` and `?show=b` show the earlier presentations alone.

### Checks (V2.3d)

| Check | Result |
| --- | --- |
| Typecheck, lint, production build, secret scans (900 source, 106 bundle files) | pass |
| `shelf:test` | 22/22 |
| Cabinet checks (V2.3c's, now over the candidate too), 320, 390, 768, 1024, 1280 and 1440 px, with and without reduced motion, and touch at 320, 390 and 768 | 26,303/26,303 |
| Systems prototype checks, three runs | 333/333 each |
| `app:shelf-checks` (scratch) | 95/95 |
| `app:a11y-checks` (scratch) | 1,233/1,233 |

For the candidate, the checks add:

- **No metadata rendered.** No fact, copy or private line in any item, and no region, completeness, condition or copy words in its text.
- **Title-only link text.** Each link says the title, plus ownership where confirmed. A repeated copy says only its title.
- **Title-only panel.** On hover and focus, the panel holds the full title and nothing else, and is exactly as tall as the title.
- **Rows.** Each bay is as tall as Variant B's, and the compact strip is no taller than B's.
- **Touch.** After a tap and going back, every title is compact and none is expanded.

They also run every V2.3c check on the candidate: resting on the wood, default state, the panel's bounds and anchoring, no layout shift, no horizontal scroll, keyboard focus, reduced motion, and axe, including the contrast of a shown panel.

### Remaining differences

- **Labels.** Labels stay blank until the exact release has an approved one (V3).
- **Compact titles.** Long titles are cut short in the compact strip by design. The full title shows on hover, on focus and on the game's page.
- **Touch.** On touch screens, where nothing hovers, the full title of a long game is on its page.
- **320 px.** The longest titles still reach the panel's limit on the narrowest phones; the panel does not grow over other games to fit them.

## V2.3e: the cabinet's frame

The product owner accepted the V2.3d presentation. The cabinet's outer construction still read as a rounded UI container with wooden borders: thin posts, a beam and a plinth as separate rectangles, shelves ending flat against the posts. V2.3e refines only the frame (`globals.css`, "V2.3 the physical game cabinet"). It reuses the existing wood textures; no new texture was needed.

- **Posts.** The posts are now solid boards running from the top beam to the floor.
  - **Thickness.** The front face is wider: 23 px at 1440 px (was 18, +28%), 20.5 at 1280 and 12.3 at 768. On phones it is 11 px (was 10).
  - **Grain and arrises.** The grain stays upright. The outer arris is lit, and a warm inner arris catches the cabinet's lights. The face falls gently into shade toward the interior.
  - **Inner sides.** Each post's inner side is visible inside the cabinet as a narrow, foreshortened strip of the same wood (`--post-depth`), lit at the front and shaded toward the wall. The boards and the games stand in front of it, as they would in a real cabinet, so it takes no room from them.
- **Joints.**
  - The boards run between the posts' inner sides. Each board has a contact shadow at both ends where it meets a post.
  - The posts cast their shade on the wall beside them.
  - The beam rests on the posts and shades their tops.
- **Base.**
  - The plinth is a kick board recessed between the posts. It is in the bottom board's shadow at the top, shaded by the posts at its ends, and darkest at the floor.
  - The posts' feet darken where they meet the floor, and the cabinet keeps its two floor shadows.
- **Corners.** The outer corners are square: 2 px at the top, 1 px at the bottom, down from 6 and 3.
- **The interior keeps exactly its size.** The cabinet grows outward by the posts' added thickness (`--post-before`): 5 px a side at 1440 px and 1 px on a phone, within the page's padding.
  - **Unchanged sizes.** The interior's width and every shell's box are identical to V2.3d at 1440, 1280, 1024, 768, 390 and 320 px, as are the rows, title strips, columns and lights.
  - **Unchanged pixels.** Close-ups of a game at rest are identical to V2.3d inside the game's own box. The first game in a row, focused, differs by at most 18 levels at its left edge, where the post's shade on the wall now reaches a little further. Hover close-ups differ only in the outline and reflection, which are caught mid-fade and vary as much between two runs of the same build.
- **Unchanged.** Everything inside: the title strips, title-only hover and focus, the shells and their placement, columns, density, lights, reflections, the violet outline, the ownership indicator and touch. The open Systems shelves share no changed rule.

### Checks (V2.3e)

| Check | Result |
| --- | --- |
| Typecheck, lint, production build, secret scans (900 source, 106 bundle files) | pass |
| `shelf:test` | 22/22 |
| Cabinet checks (V2.3d's), 320, 390, 768, 1024, 1280 and 1440 px, with and without reduced motion, and touch at 320, 390 and 768 | 26,303/26,303 |
| Interior geometry against a V2.3d build, at the same six widths: interior width, every shell's box, rows, title strips, columns, lights, no horizontal scroll | identical |
| Systems prototype checks, three runs | 333/333 each |
| `app:shelf-checks` (scratch) | 95/95 |
| `app:a11y-checks` (scratch) | 1,233/1,233 |

**A check made stable.** The touch check of Variant A's "Show titles" waited a fixed 200 ms after the tap. The titles' visibility follows a 150 ms delay by design (V2.3c), and the check failed at 320 px on this build and on a V2.3d build alike. It passed with a longer wait on both. It now waits, for at most 2 s, until every title is visible, then checks the same requirement. The script is a review script outside the repository.

## V2.3f: the right post

In V2.3e the right side did not read like the left. The right post was drawn on its own, from another slice of the wood texture, and it came out about a quarter darker than the left (mean luminance 38–40 against 48–53, at every width). Its inner side was as light as the left's, so beside a darker post it stood out as a separate board or an open channel, and the cabinet looked deeper on the right.

The right post is now the left post mirrored (`transform: scaleX(-1)` on the same background): the same slice of grain, the same lit outer arris and warm inner arris, and the same shade under the beam and at the floor. The two posts now measure the same (48.3 and 48.3 at 1440 px; 52.6 and 52.6 at 320 px). Its inner side, the boards' contact shadows at the joint and the plinth's end shade were already mirror images of the left's, so with the post matching, they read as the left's do.

Nothing else changed. The interior's width, every shell's box, the rows, title strips, columns, lights, posts' widths, beam and plinth are identical to V2.3e at 1440, 1280, 1024, 768, 390 and 320 px, on all 11 sample collections, with no horizontal scroll.

### Checks (V2.3f)

| Check | Result |
| --- | --- |
| Typecheck, lint, production build, secret scans (900 source, 106 bundle files) | pass |
| `shelf:test` | 22/22 |
| Cabinet checks, 320, 390, 768, 1024, 1280 and 1440 px, with and without reduced motion, and touch at 320, 390 and 768 | 26,303/26,303 |
| Interior geometry against V2.3e, the same six widths, 11 collections | identical |
| Systems prototype checks, three runs | 333/333 each |
| `app:shelf-checks` (scratch) | 95/95 |
| `app:a11y-checks` (scratch) | 1,233/1,233 |

No check needed changing.

## V2.3g: the cabinet in the app

The product owner approved V2.3f (bd914c3); the cabinet's design is final for this milestone. V2.3g puts it in the app unchanged: no rule of its frame, lights, shells, titles or proportions changed.

### Where

| Page | Before | Now |
| --- | --- | --- |
| A system's shelf, `/collection/systems/<platform>` (the collector's own copies) | `ShelfView` in `ShelfBrowser` | the cabinet |
| The shelf preview, `/collection/preview/<platform>` (sample data, development and preview builds only) | `ShelfView` in `ShelfBrowser` | the cabinet |
| All Games, `/collection` | the list | unchanged: it has no shelf view |
| Home's Recently Added | one sideways-scrolling row of distinct games | unchanged (Home; not a collection shelf) |
| The wishlist | `ShelfView` | unchanged until V2.4 (now the cabinet: see V2.4) |
| First-collection illustration, empty system shelf, game details | V1 parts | unchanged |

- **One component.** `ShelfBrowser`'s Shelf view renders `CabinetView` with `APPROVED_CABINET` (`presentation="physical"`, `titles`, `details={false}`), exported from `game-cabinet.tsx`. There is no per-page or per-platform cabinet and no new CSS. The other presentations stay only for the prototype's comparisons.
- **Behaviour kept.** Search, sorts, filters, the Shelf/List switch, "Show more" (48 at a time, focus on the first new copy), the counts, the empty states, regional shell selection, approved labels only, and the neutral placeholder where the shell isn't decided all work as before; they live in `ShelfBrowser` and the shelf data, which the cabinet doesn't change. Each copy is its own link to its own page; copies of the same game are never merged.
- **What the shelf shows.** Each copy's shell and its title: compact at rest, the full title alone on hover (devices that hover) and keyboard focus. No region, completeness, condition, copy number, purchase, private-game or favourite text, and no ownership star (every copy in My Collection is the collector's). The List view and the copy's page keep all of it; the List view still marks private copies.
- **Copies of the same game, for screen readers.** A copy whose title stands more than once on the shelf is told apart in its link's words, though none of it is drawn: "Super Metroid, copy 2 of 3: PAL, Loose cartridge, Good condition". Every other link says only its title. This refines V2.3d's rule (the link says what the shelf shows) so that identical-looking copies stay distinguishable.
- **Favourites.** The sample preview keeps its favourites filter and the List view's stars; the cabinet draws no favourite.
- **Payload.** The system page no longer sends the game page's facts (the platform's full name, the edition) to the shelf's browser. The rest stays: the region, completeness, condition and dates drive the search, sorts and filters and show in the List view, which the browser switches to without a new request.
- **Layout.** The system page has the prototype's column (1320 px, 16 px gutters, 24 from 768 px), so the columns and shell sizes are the approved ones at every width. The cabinet's outward frame (5 px a side at 1440 px, 1 px on a phone) stays within the page's gutters: no clipping and no sideways scroll at 320–1440 px.

### Checks (V2.3g)

On a production build, on the scratch stack with a fresh copy of the demo (restored, identical fingerprint, 106 tables), with disposable collectors: empty, 1, 11 (a partial last row), 24 (full rows), 130 SNES copies (Show more; NTSC-U, PAL and NTSC-J shells; three copies of one game and two of another; the eight longest SNES titles; two private games; three copies with no region, the neutral placeholder), and a mixed collection on SNES, NES (with Famicom placeholders), Game Boy, Game Boy Advance, Nintendo 64 (with a private game), Mega Drive, PlayStation (two copies of one game) and PlayStation 2 (no DVD case model, placeholders).

| Check | Result |
| --- | --- |
| Typecheck, lint, production build | pass |
| Secret scans (900 source, 106 bundle files) | clean |
| `shelf:test` | 22/22 |
| Cabinet integration checks on the real pages (6 widths; every scenario above; Show more and focus; Shelf/List order; sorting; filters; copies; long-title hover and keyboard focus without shift; touch at 320, 390 and 768; reduced motion; empty states; All Games and the wishlist unaffected; axe WCAG 2.2 AA) | 975/975 |
| Cabinet prototype checks (V2.3d's, with the copies rule above), 6 widths, with and without reduced motion, touch | 26,303/26,303 |
| Systems prototype checks, three runs | 333/333 each |
| `app:shelf-checks`, `app:a11y-checks`, `app:collection-checks`, `app:my-collection-checks`, `app:private-games-checks`, `app:private-discovery-checks`, `app:collector-fast-add-checks`, `app:game-details-checks` (scratch) | 95, 1,233, 46, 120, 96, 88, 67, 37: all pass |

**A changed check.** `app:private-games-checks` required a private marker and "private game, only you can see it" on the shelf. The product owner's V2.3g brief removes private-game text from the shelf, so it now requires that nothing on the shelf says private; its List-view check (the copy marked Private) is unchanged.

**Existing failures, not from V2.3g.** On the scratch copy of the demo, `app:statistics-checks` fails 5 checks that read the Systems tiles' screen-reader text in its pre-V1 form, and `app:wishlist-checks` fails 1 search check (79–85 ms, but not 30 results on this data). Both fail identically on a build of bd914c3 and on a build of `main` (17a81db, before V2.3), and neither page changed. The statistics checks look for the M16 tile markup (`…</span><span class="sr-only">, <name></span>`), which the V1 system cards replaced. The wishlist check requires exactly one page of 30 results for a search, and on the demo catalog the search doesn't return that. `app:home-checks`, `app:explore-checks`, `app:sign-up-journey-checks` and `app:demo-catalog-checks` run only against the real demo, which this step doesn't touch, so they weren't run.

## Accepted state (V2.3, 2026-12-05)

The product owner approved V2.3g at d700dcc and closed V2.3 without further visual refinement. The accepted physical game cabinet:

- **One component.** `CabinetView` in `game-cabinet.tsx`, with the approved preset `APPROVED_CABINET` (physical media, titles, no details), rendered by `ShelfBrowser`'s Shelf view.
- **Where.** Every system collection page (`/collection/systems/<platform>`) and the sample shelf preview. The V1 system cards, the V2.2 open shelves, the wishlist (V2.4), the List view, All Games and Home are unchanged.
- **What it shows.** Each copy's physical media and its title, nothing else: no region, completeness, condition, copy number, purchase, private-game text, favourite or ownership star. Screen readers can tell repeated copies of one game apart.
- **Behaviour.** Search, sorting, filters, the Shelf and List switch and Show more are unchanged, and every copy is its own link.

## V6: Global Visual Polish (deferred)

These refinements were noted during V2.3 and none of them blocks it. They move to V6, which reviews the whole application together once the major visual components exist. None is implemented yet, and none is a reason to reopen V2.3.

- The cabinet's alignment with the surrounding page content, including the frame's outward extension (5 px a side on desktop, 1 px on phones).
- The cabinet's final proportions and the details of its wood construction.
- Lighting, reflections and contact shadows.
- The title overlay's typography, spacing and transparency.
- Mobile visual refinements.
- Partially occupied shelves.
- The empty collection presentation.
- Consistency between the system cards, open shelves, physical game cabinets, the wishlist, headers and the rest of the application.

The V2.2 deferred refinements above are also candidates for V6.

Noted during V2.4 (the wishlist cabinet), accepted by the product owner as V6 items:

- The relative visual sizes of Game Boy and Game Boy Advance cartridges in mixed-platform cabinets. They are their real relative size, so they stand much smaller than SNES cartridges and PlayStation cases.
- A row that holds a PlayStation case is taller than a row of cartridges, so a mixed wishlist's rows differ in height.
- The neutral physical model placeholder's presentation: a plain dark box next to detailed shells.
- Long titles cut short on narrow screens. At three columns on a phone, small shells' titles are cut sooner.
- The vertical space the wishlist's search and filters take on mobile.
- The wishlist's heading and decorative presentation.
- Telling several wishes for the same game apart visually. Today they differ only in their shell and in the link's words.
- Global typography, spacing, cabinet alignment, lighting and visual consistency.

Noted during V3.1 (the DVD-style keep cases), accepted by the product owner as V6 items:

- Recently Added's proportions. A keep case (1.12 stages tall) rises into the shelf's upper padding, so the other items keep their approved size (option B, approved). Whether the stage or the padding should change once taller media are common is a V6 question.
- The title overlay over tall cases. On a keep case the compact title strip sits over the lower part of the cover; its size and placement over full-cover artwork may need refining.
- A row with a keep case is about 23% taller than a row with a PlayStation case, so mixed rows differ more in height (current mixed-shelf sizing approved and kept).

Noted during V3.2 (regional variants), proposed as V6 items:

- At small sizes, blank black cartridges (the Japanese Mega Drive's, V3.2b the Famicom's) read close to the neutral placeholder.
- A platform shelf holding both regions' shells (Genesis and Japanese Mega Drive, the Saturn's two cases, V3.2b NES and Famicom, Western and Japanese GameCube) leaves the frame for the mixed sizing, so its rows differ slightly in height from a one-region shelf.
- The Japanese GameCube package's blank sleeve is a flat dark grey, close to the Western GameCube case's tone, so on a mixed GameCube shelf the two tell apart mostly by size.
- The Saturn long case (1.19 stages) rises a little higher than a keep case into Recently Added's upper padding.

Noted during V3.3 (Blu-ray cases), proposed as V6 items:

- The PS3 and PS4 cases' blank covers are drawn as the dark recess (their printed headers vary by title), so blank they read plainer than the PS5 and Xbox cases, which show their headers.
- The Xbox Series case's header shows the Series X design only; cross-generation and Series X|S headers aren't distinguished.

Noted during V3.4 (CD jewel cases), proposed as V6 items:

- The generic jewel case's clear frame is lighter than the PlayStation's drawn case, so the two jewel cases read slightly differently side by side on a mixed shelf.
- The PAL Dreamcast insert's blue band sits inset with a black margin, as in the reference; real PAL covers run the band closer to the edges.
- Authentic Mega-CD regional cases: North American and PAL Mega-CD games came in a larger plastic case; until it has a model, those copies (and region-unknown ones) use the generic jewel case as a representative fallback.

Noted during V3.5 (handheld media), proposed as V6 items:

- Regional handheld cases: the black North American and Japanese DS case (the model is the clear European one), and the North American Switch cover's red banner (the model has the small corner logo). Also the white DSi-only and red Mario DS and 3DS cases, which only verified packaging could decide.
- The DS and 3DS references were corrected from landscape to the real 122 × 135 mm by stretching plain rows; a reference photographed at the real proportions would replace them, with the clips at their true size.
- Confirmed sizes for the Game Gear, Lynx, Neo Geo Pocket and WonderSwan cartridges, whose shelf heights are estimates.

Noted during V3.6 (retro media), proposed as V6 items:

- References photographed at the real proportions for the seven retro cartridges resampled to their measured sizes (the Master System, 32X, Neo Geo AES, Virtual Boy, Atari 2600, 5200, 7800 and Jaguar's, at most 14%).
- Confirmed sizes for the Neo Geo MVS cartridge and the Famicom Disk System's disk card, whose proportions are their references' and whose shelf heights are estimates.
- Variant shells only verified packaging could decide: the blue disk card with a shutter, and publishers' own 2600, Master System and other cartridges.
- The deferred retro models (the SG-1000 cartridge, the Sega Card, the Japanese Mark III cartridge, the Intellivision, ColecoVision, Odyssey² and Vectrex cartridges, the Channel F Videocart and the 64DD disk), if references are ever supplied.

Original artwork and missing physical models stay in their own planned milestones (artwork work, V3).

V3.7 (V3 closed) gathered every V3 item above, with the phases' known limitations, into one list: the [consolidated V6 backlog](physical-media-v3.md#v6-backlog-consolidated-from-v3).

## V2.4: the wishlist in the cabinet

The wishlist's Shelf view is the approved cabinet, through the same component and presentation as the collection. Nothing in the cabinet's design changed.

### Where and how

| Place | Before | Now |
| --- | --- | --- |
| `/collection/wishlist` (Shelf, the default view) | `ShelfView` (UX-6) | `CabinetView` with `WISHLIST_CABINET` |
| `/collection/wishlist?view=list`, each wish's page, the game page | unchanged | unchanged |

- **One implementation.** `WISHLIST_CABINET` (`cabinet-presets.ts`) is `APPROVED_CABINET` on a shelf of mixed systems: `frame: null`, so each shell stands at its real size relative to the others, with its own system on its label, plus the ownership words. The presets live outside the client module so a server component can spread them (a value imported from a `"use client"` module is a client reference). `ShelfView`, unused after this, was removed.
- **Media, by the wish's target (UX-6's rule, unchanged).**
  - An exact edition is drawn in its own shell, with its approved label where one exists.
  - A platform and region is drawn in that platform's shell for the region, if the region decides the shell.
  - A platform alone, any version, or a region with no model (Korea, Famicom, Japanese Mega Drive) is the neutral placeholder.
  - A PlayStation 2 wish is also the placeholder, since there is no DVD case model.
  - Every recess is blank unless the exact release has an approved label.
- **Title only.** No target, minimum, priority, edition, heart or ownership words are drawn. The List view and each wish's page keep all of them. Hover and focus show the full title alone.
- **Screen readers.** Each wish's link says its title and then what it wants, in words ("Super Metroid: SNES, PAL, any edition, complete in box or better"). Repeated titles also say "wish 2 of 4". An owned wish adds "(you own a copy that meets this wish)".
- **Management.** Each wish is one link to its own page (edit, upgrade, remove, the game). There are no hover-only controls. Search, filters, sorting, the Shelf/List links and the pages of 30 are unchanged.

### Platform-only wishes: model or placeholder

A wish that names only a platform is drawn by `physicalMedia(platform, null, null)`, the same rule as a collector's copy with no region recorded. It uses the platform's model whenever that one model is unambiguous, and the neutral placeholder only where the shell depends on the region. Evaluated on the merged code:

| Platform | Platform-only wish | Why |
| --- | --- | --- |
| Nintendo 64, Game Boy, Game Boy Advance | its cartridge | one shell in every region |
| PlayStation | its jewel case | one case model for every region |
| SNES | placeholder | the North American cartridge differs from the PAL and Japanese one |
| NES | placeholder | the NES Game Pak differs from the Famicom cartridge |
| Mega Drive | placeholder | the Genesis and PAL shell differs from the Japanese one |
| Saturn | placeholder | only the Japanese and PAL case is drawn; the North American case differs |
| PC Engine | placeholder | a HuCard or a CD is decided by the recorded format |
| PlayStation 2 and platforms with no model | placeholder | no model yet (V3) |

So the placeholder is intentional where choosing a model would mean choosing a region the wish doesn't name. The integration checks confirm both cases: the Game Boy platform wish is drawn as the Game Boy cartridge, and the SNES and Mega Drive platform wishes are drawn as placeholders. Broader model work stays in V3.

### The ownership star

The star means confirmed ownership, never a favourite. It is drawn when `owned.meeting_completeness > 0`, the count `private.wishlist_json` already returns, so no new logic or relationship is involved:

| Wish | Counts |
| --- | --- |
| Any version | the collector's copies of any release of the game, and unidentified copies of it |
| Platform | the same, on that platform |
| Platform and region | the same, on that platform from that region |
| Exact edition | copies of that release |

Preserved copies don't count. With a minimum completeness, only copies at or above it count, and a copy with none recorded doesn't. Without a qualifying copy there is no star. A wish is never removed or changed because of ownership.

### The wishlist search check

`app:wishlist-checks` "a search over all of them, sorted by title" failed on copies of the demo. The check makes a 3,000-wish list from the first 3,000 (game, platform, region) combinations by title, and searches it for Echoes of Tessaly, a fixture game, expecting a full page of 30. On the fixture catalog the game sorts early. On the demo catalog thousands of titles sort before it, so none of its combinations were among the 3,000 and the search found nothing.

The combinations now put the fixture game first (`order by g.id <> <Tessaly>, g.sort_title, …`), so the list holds its combinations whatever the catalog. The assertion is unchanged (30 results in under 2 seconds), and a new check requires that all 30 are that game's wishes. Search itself wasn't changed.

### Checks (V2.4)

The checks ran on a production build, on the scratch stack with a fresh copy of the demo (restored, identical fingerprint, 106 tables). The catalog search fixture was added for its exact SNES releases, because the demo has none. Disposable collectors covered:

- an empty wishlist;
- one wish;
- 11 wishes (a partial row);
- 24 wishes (full rows);
- 75 wishes (three pages);
- a mixed wishlist of 30. It covers every target type and nine kinds of media: SNES cartridges in three regions, NES, Game Boy, Game Boy Advance, Nintendo 64, Mega Drive, PlayStation cases, and placeholders for any version, platform-only, Korea, Famicom and PlayStation 2. It has four wishes for one game, the three longest SNES titles, and five owned wishes. It also has wishes that are not owned because the copy is below the minimum, or is from another region, another platform or another edition.

| Check | Result |
| --- | --- |
| Typecheck, lint, production build | pass |
| Secret scans (901 source, 106 bundle files) | clean |
| `shelf:test`, `wishlist:test`, `secrets:test` | 22/22, 9/9, 14/14 |
| `app:wishlist-checks` (scratch, demo copy) | 200/200 |
| Wishlist cabinet integration checks | 793/793 |
| Collection cabinet integration checks (V2.3g's, with its wishlist check updated) | 975/975 |
| Cabinet prototype checks | 26,303/26,303 |
| Systems prototype checks | 333/333 |
| `app:shelf-checks`, `app:a11y-checks`, `app:collection-checks`, `app:my-collection-checks`, `app:private-games-checks`, `app:private-discovery-checks`, `app:collector-fast-add-checks`, `app:game-details-checks` | 95, 1,233, 46, 120, 96, 88, 67, 37: all pass |

What the wishlist cabinet integration checks cover:

- six widths;
- every scenario above;
- media by target, and the real relative sizes;
- shells on one line per row, never stretched;
- one light per wish;
- ownership both ways, the star's position and its words;
- duplicate titles told apart;
- the Shelf and List views, sorting, filters, search and pages;
- long-title hover and keyboard focus without shift;
- touch at 320, 390 and 768 px;
- reduced motion;
- empty states;
- removing a wish from its page;
- axe WCAG 2.2 AA.

**Changed checks.** In `app:wishlist-checks`, UX-6's shelf checks required the heart, the short target lines ("SNES · PAL · CIB+") and that nothing say owned. The V2.4 brief replaces all three. The checks now require:

- the cabinet, title only;
- no drawn text but each title;
- the star on exactly the wishes with a qualifying copy, with its words;
- each wish's target and minimum in its link's words;
- repeated titles told apart.

**Existing failures, not from V2.4.**
- `app:statistics-checks` fails its 5 old Systems tile checks (see V2.3g).
- The V2.2 Systems shelf checks expect 50 Explore cards. With the fixture installed, Explore shows 52 systems, because the fixture's games add platforms. Explore's code is unchanged.
- `app:demo-catalog-checks` and `app:sign-up-journey-checks` (V1 card text) run only against the real demo, which this step doesn't touch.

## V2.5 + V2.6: the shelf architecture, consolidated

This milestone closes V2. It was a technical consolidation, not a visual iteration: every approved presentation (V1 cards, V2.2 open shelves, V2.3 cabinet, V2.4 wishlist cabinet) is unchanged and frozen until V6.

### Components and where they're used

| Presentation | Component | Pages |
| --- | --- | --- |
| V1 glossy system card | `GlossySystemTile` (`glossy-system-tile.tsx`; themes `glossy-themes.ts`, art `console-art.tsx`, logos `system-logos.ts` and `logo-sizing.ts`, counter `counter-fit.ts`) | inside every Systems display below |
| V2.2 open wooden shelves | `OpenSystemsShelf` (`systems-shelf.tsx`) on `OpenShelfWall`, `WoodBoard`, `ShelfFixture` and `ShelfFooting` (`open-shelf.tsx`) | Home's My Systems, `/collection/systems`, Explore's Browse by System, the Systems preview |
| V2.3 physical game cabinet | `CabinetView` (`game-cabinet.tsx`) with `APPROVED_CABINET` (`cabinet-presets.ts`), rendered by `ShelfBrowser` (`shelf-browser.tsx`: search, sort, filters, Shelf/List, Show more) | each system's collection page `/collection/systems/<platform>`; the sample shelf preview |
| V2.4 wishlist cabinet | the same `CabinetView` with `WISHLIST_CABINET`, through the adapter `wishlist-shelf.tsx` (wish → shelf item, ownership, words for screen readers) | `/collection/wishlist` (Shelf view) |
| Shells | `GameMedia` (`game-media.tsx`), geometry `media-shells.ts`, choice `physicalMedia` (`features/shelf/copies.ts`) | every shelf, list, copy page, Game Details, Recently Added, featured displays |
| Shared materials | `SHELF_TEXTURES` (`open-shelf.tsx`: wood top, wood front, wall, posts) and the "V2 open shelves" and cabinet sections of `globals.css` | open shelves and cabinets |

The cabinet and the open shelves share the textures, the fixture, footing and board components and the light CSS. They stay separate components because they lay out different things (a few large cards versus dense rows of shells). Forcing them into one abstraction would add options without removing code. My Collection and the wishlist are the same `CabinetView`. The wishlist's differences are configuration (`WISHLIST_CABINET`: no frame, so mixed systems keep their real sizes, plus the ownership words) and an adapter. There is no per-platform component anywhere; platforms differ only through data (the shell, the frame, the theme).

The V1 cabinet parts in `shelf-parts.tsx` (`Cabinet`, `ShelfBoard`, `ShelfLight`, `ShelfFillers`) are still used: Home's Recently Added and example shelf, the empty collection, the system header and the design pages. So are `Breadcrumbs`, `Stat` and `ShelfSkeleton`. They are not legacy.

### Physical media: one selection path

Every surface chooses a shell through `physicalMedia(platform, format, region)`:

- copies use it through `copyMedia` and `copyItem`;
- releases through `releaseMedia`;
- wishes through `wishMedia`;
- featured displays through `mediaFor`.

A shell is drawn only when the record decides it. Otherwise the neutral placeholder is drawn, never a guessed region or format. The V2.4 section explains platform-only wishes. The full model inventory, with the gaps and the recommended V3 order, is in [physical-media-inventory-v3.md](physical-media-inventory-v3.md).

### Ownership

The star means confirmed ownership, only on the wishlist. A wish has one when `owned.meeting_completeness > 0` (see V2.4). My Collection never shows it. Favourites are never drawn on a shelf.

### Responsive layout

- **Open shelves:** 1 card per board below 640 px, 2 from 640 px, 3 from 1,280 px.
- **Cabinets:** 3 columns below 640 px, 4 from 640, 5 from 768, 6 from 1,024 and 8 from 1,280.
- **Paging:** a system shelf shows 48 copies, then Show more adds 48. The wishlist pages 30 wishes on the server.

### Legacy removed

| Removed | Why |
| --- | --- |
| `src/components/shelf/shelf-caption.tsx` (`ShelfCaption`) | the caption under the UX-5 shelf. Its only user, `ShelfView`, was removed in V2.4 |
| `isDiscCase` (`media-shells.ts`) | its only user was `ShelfView` |
| two comments naming `ShelfView` (`game-cabinet.tsx`) | stale |

What was checked before removal:

- Every export of the shelf, wishlist and home components, and of `features/shelf`.
- Every CSS class in `globals.css`. All but one are referenced; the exception is a URL fragment, not a class.
- Every image in `src/assets`. The only unreferenced images are the alternative console illustrations (`switch-lite`, `xbox-series-s`), which are kept, as are all shell images, approved illustrations, logos and the design pages.

`featured-shelf-hero.md` no longer describes the `generatedLabel` flags removed in UX-7.

### Outdated tests, resolved

| Suite | Cause | Correction |
| --- | --- | --- |
| `app:statistics-checks` (5) | The Systems tile check looked for M16's markup: a `<p>` name and `copies</span><span class="sr-only">, name`. | It now reads the V1 card's accessible name: the logo's alt text, the counter, and the sr-only short and full names. It requires the same copy count (an exact number, not a substring of a larger one) and the system's full name. 92/92. |
| `app:demo-catalog-checks` (1), `app:sign-up-journey-checks` (1) | They read the page's visible text for system names. V1 cards show the name as a logo image, so the name is in its alt text, not in `innerText`. | Each named system must be a card linking to its shelf whose accessible name contains the name (`getByRole("link", { name })`). The new expressions were verified on a demo copy for all six systems the suites name. Both suites run only against the real demo, so their full runs wait for the next authorized demo integration. |
| `app:collector-fast-add-checks` (intermittent) | The axe target-size check after a PageDown caught the page mid-scroll. At scroll offsets of 32 and 80 px on a phone, the breadcrumb link sits partly under the sticky header and its buttons, and axe reports its size. At rest, at the top and where the PageDown lands, and on long game titles that wrap at 320 and 390 px, there is no violation in 30 loads. So this is not a genuine accessibility defect of the page. | The audit now waits until the scroll position stops changing. The rules and severities are unchanged. |
| `app:wishlist-checks` | V2.4's catalog-independent large-wishlist search | unchanged. It passes on a demo copy and on a fixture-only database. |

### Durable regression checks

`scripts/app-shelf-layout-checks.mjs` (`npm run app:shelf-layout-checks`) brings the stable core of the V1–V2.4 review scripts, which lived outside the repository, into the existing app-suite infrastructure. It uses the same harness: the production build, a throwaway collector, the fictional catalog fixture and complete cleanup. It runs on the scratch or test stack, with any catalog.

- **Open shelves:**
  - cards, lights, boards and resting;
  - 5:3 cards;
  - each counter whole, inside its pill and card, at 11 px or more;
  - Tab order with the focus ring;
  - the reflection, and reduced motion;
  - axe.
- **Collection cabinet (60 SNES copies):**
  - the title-only presentation, links, lights, columns and drawn text;
  - shells at their own proportions, standing on one line per row;
  - Show more and focus, and the List view in the same order;
  - copies told apart in words;
  - hover and focus without shifting anything, and no star;
  - axe.
- **Wishlist cabinet (14 wishes of every target type):**
  - media by target and real relative sizes;
  - the star exactly where ownership is confirmed by target and minimum, with its words;
  - wishes for one game told apart, and List view parity;
  - axe.
- **Touch, reduced motion and empty states.**

It runs at six widths, with 287 checks, in about 2 minutes. It isn't added to the required CI, which runs no browser suites.

**Before merging anything that touches shelves, cards, cabinets, `GameMedia` or `physicalMedia`, run:**

```
npm run typecheck && npm run lint && npm run shelf:test && npm run wishlist:test
npm run build
MGD_TEST_STACK=scratch node scripts/test-stack.mjs run app:shelf-layout-checks
MGD_TEST_STACK=scratch node scripts/test-stack.mjs run app:shelf-checks
MGD_TEST_STACK=scratch node scripts/test-stack.mjs run app:wishlist-checks
MGD_TEST_STACK=scratch node scripts/test-stack.mjs run app:a11y-checks
```

With the scratch stack already running, `MGD_STACK=scratch npm run app:<suite>` does the same. When the change touches the demo's pages, also run the demo-only suites at integration: `app:home-checks`, `app:explore-checks`, `app:demo-catalog-checks` and `app:sign-up-journey-checks`.

The full matrices stay as local review tools. They are too slow or too tied to review data for the repository:

- the counter matrix, 59 cards × 6 counts × 5 widths × 3 pages (5,310 checks);
- the cabinet prototype checks (26,303, on `/design/cabinet` with sample data on);
- the per-milestone screenshot scripts.

### Preview routes

| Route | With sample data off (production) |
| --- | --- |
| `/collection/preview`, `/collection/preview/<platform>`, and per game | HTTP 404. The sample data is decided when the page is built. |
| `/design/shelves`, `/design/cabinet` | The not-found page with HTTP 200 and `<meta name="robots" content="noindex">`. No prototype content, sample games or shelves are sent. |

The 200 is the framework's documented behaviour, not a defect. These pages call `connection()` so that `ENABLE_SEED_DATA` is read when the page is served, which the prototype preview needs. The static shell is already streaming when `notFound()` runs, and once streaming has begun the status can't change (Next.js `not-found.md`, `streaming.md`). Next.js adds `noindex` instead. Returning 404 would mean deciding sample data at build time, which would drop the runtime preview. That trade-off isn't worth it for internal pages with nothing to leak.

### Performance (measured)

Measured on a production build on scratch with a copy of the demo catalog, in headless Edge, each scenario after a warm-up. The phone runs are at 390 px with the CPU slowed 4×.

| Scenario | Desktop load | Phone load | Notes |
| --- | --- | --- | --- |
| Empty collection | 130 ms | 122 ms | empty state |
| One copy / 11 copies | 120 / 124 ms | 248 / 200 ms | |
| 120 SNES copies | 190 ms | 325 ms | 48 drawn, 1,772 DOM nodes |
| 600 SNES copies | 300 ms | 411 ms | 48 drawn. Show more 364 ms (phone 710), sort 265 ms (548), search 287 ms (431) |
| 400 copies on 8 systems: Systems / All Games | 129 / 154 ms | 265 / 278 ms | |
| Wishlist of 3,000 | 146 ms | 251 ms | a page of 30; next page 446 ms (818) |
| Mixed wishlist of 30 | 75 ms | 328 ms | 7 different shells |

- **Images.** Every shell image on a shelf is lazy-loaded. A system shelf requests one image per distinct shell, not per copy: 2 for 48 SNES copies, 7 for the mixed wishlist. After the first visit they come from the browser cache (0 bytes), and Show more requests no new images.
- **Hover.** Hovering over 12 shells in turn costs 18 layouts (7 ms) and 69 style recalculations (21 ms) in all.
- **Scrolling.** On the phone with the CPU slowed 4×, scripted scrolling through the 600-copy shelf had a median frame of 42 ms (p95 91 ms). This is a coarse measure: it jumps 120 px a frame. No blocking problem was found.
- **Payload.** A system page sends every copy's fields for the browser's search, sort and filters. That is 69 KB transferred (649 KB decoded) for 600 copies, and it grows linearly. It is fine at today's sizes. A collection of several thousand copies on one system would warrant server-side paging, a separate decision.

No virtualization, new dependency or architectural change was needed.

### Remaining limitations

- No approved label artwork exists (the registry is empty: D15). Every recess is blank.
- The collection shelves offer labels only on SNES cartridges (`LABEL_KINDS`), while the wishlist offers them on any shell. This makes no difference while the registry is empty. It is recorded for whoever adds the first non-SNES label, and the eligibility rules are unchanged. (Resolved in V3.1: both share one rule for every drawn shell, see [physical-media-v3.md](physical-media-v3.md).)
- The demo-only suites (`home`, `explore`, `demo-catalog`, `sign-up-journey`) run only against the real demo, at an authorized demo integration.
- Screenshots: on some repeat captures, light glow and image raster differ by a few pixels (GPU blending). The V2.5/V2.6 before and after sheets were identical in layout, and the differing pixels are noise or hover state.

### V2 closed

V2.1 to V2.6 are approved and merged, and the V2 milestone is complete. The documented performance limits are accepted for now. The visual backlog is in the V6 section above, and the physical media work is in the V3 inventory.

## Future: System Collection Hero

This is a separate milestone and is not built in V2. It follows the physical collection reference. The hero is assembled from independent, reusable layers and assets, never from one flattened background image:

- the existing console illustration;
- the platform's logo or an illuminated sign;
- the system name and real collection statistics;
- platform-specific ambient light;
- a wooden surface (the V2 board);
- optional decorative objects: plants, lamps, framed pixel art and collectibles.
