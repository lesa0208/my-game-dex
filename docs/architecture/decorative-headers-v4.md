# Decorative headers V4

V4 gives My Game Dex the look of a collector's room. The headers become part of the room, standing on the top wooden board instead of sitting above a grid as web headings. V4 builds on the approved V1 system cards, the V2 open shelves and cabinet, and the V3 physical media, without changing any of them.

| Step | Scope | Status |
| --- | --- | --- |
| V4.1 | First prototype: three header concepts (3D lettering, illuminated sign, collector display) | reviewed; replaced |
| V4.1b | Collector room headers: the room's own objects around the title | reviewed; replaced |
| V4.1c | Recomposed after the original SNES reference: a dominant console, a lamp, a wall neon sign | reviewed; replaced |
| V4.1d | Simplified: the console, the framed picture, the pixel star and a realistic neon sign in three variants | approved (9df8850) |
| V4.2 | The approved My Systems header on `/collection/systems` | approved (446380c) |
| V4.3 | The approved platform hero on Explore's platform pages (`/explore?platform=`); My Collection's platform pages unchanged | approved (cd28a0d) |
| V4.3b | The approved Wishlist header on `/collection/wishlist` | approved (78bdc71) |
| V4.3c | Explore layout cleanup: the system chips removed, a compact search panel, tighter spacing | approved (ba15cd2) |
| V4.4a | Featured shelf audit: the current top of My Collection's system pages, eight systems, three widths | reviewed (material only) |
| V4.4b | Featured shelf prototypes A, B and C on `/design/featured` (sample-data builds only) | reviewed; A chosen (0f86eb3) |
| V4.4c | Concept A on every system page of My Collection, with a faint violet light behind the centre item; the prototypes removed | approved (5803d21) |
| V4.5 | The V4.1d general headers on My Collection's overview (`/home`) and Explore's landing (`/explore`) | approved (45c15d7) |
| V4.6 | Final validation and integration: the regression made deterministic, the unused decor assets removed; no visual change | approved (d069cfe) |

**V4 is released and complete** (2026-12-10). It was merged in PR #63 (merge commit 067a9e8) and deployed to the local demo from that commit. See [V4 release](#v4-release).

## Earlier rounds

- **V4.1** compared metal lettering, a dark-glass sign and a display of consoles and blank shells. The review kept the component's architecture and dropped all three concepts.
- **V4.1b** placed seven generated room objects around each title. It read as separate decorative images: the left side was crowded, the console small, the title centred, and the acrylic sign read as glass on a stand.
- **V4.1c** recomposed the scene after the SNES reference: a larger console under a desk lamp, a planter, comics, and a wall neon sign. The review found the console and controller floating, the planter hanging in the air, and the sign reading as an HTML panel with a border radius and box shadows.

## V4.1d: simplified header and realistic neon sign

V4.1d is a prototype at `/design/headers`. Like `/design/shelves` and `/design/cabinet`, it is shown only where sample data is enabled. Since V4.2, the My Systems page uses its My Systems header (below).

The prototype shows:

- **Neon sign variants A, B and C:** on the Super Nintendo, PlayStation and Game Boy heroes.
- **Super Nintendo:** above the existing game cabinet, with sign B.
- **Other platforms:**
  - Nintendo 64 and PlayStation 5;
  - ColecoVision, which has no console illustration;
  - Odyssey², which has neither an illustration nor a logo;
  - any of the 59 platforms, chosen from a list.
- **My Systems:** above the existing system cards.
- **My Collection, Explore and Wishlist.**

The numbers are sample data, from the shelf preview's mock systems and games or fixed samples. Nothing is read from the catalog or from collector records.

### What each header shows

The desk lamp, both plants, the comics and the box stack were kept as assets but used in no header. V4.6 removed them. No object replaces them.

| Header | At the title's start | At its end |
| --- | --- | --- |
| Platform hero | The platform's console illustration | The framed pixel art on the wall, the lit pixel star on the board, the platform's neon sign on the wall |
| My Systems | (the title, with its small controller icon) | The framed pixel art and the lit pixel star, with room between them |
| My Collection | (the title) | The framed pixel art |
| Explore | (the title and the search form) | The framed pixel art, where there is room |
| Wishlist | The lit pixel star | (nothing) |

On the platform hero:

- **The title block** keeps the existing facts, aligned to the start: the full name, "My Collection", the maker and first year, and the copies, games and "complete or sealed".
- **The framed picture and the sign** never overlap; this is checked.
- **The star** stands on the board between them.

### Standing the console on the board

Each console illustration lies on a transparent canvas, so the visible object is smaller than the image. `scripts/measure-console-footing.mjs` reads each approved illustration's alpha and writes `src/components/decor/console-footing.ts`. The images are only read. For each console it records:

- **Bottom padding:** the transparent share of the image's height below the object. It ranges from 2.8% to 6.3%. V4.1b and V4.1c lowered every console by a fixed 2.6%, so the PSP, the PS Vita and the PlayStation 3, among others, floated by up to 3.7% of their height.
- **Bottom contour:** the silhouette's bottom edge, sampled in 40 columns, as a height above the lowest point.

The header uses the two values as follows:

- It lowers each console by its own padding, so the lowest visible edge meets the board.
- It draws the contact shadow along the measured bottom contour, not around the whole image. The shadow has a dark core and a soft penumbra, and appears only under the parts that reach down to the board, such as the controller's front and the console's front corner. Nothing is drawn under edges that recede towards the wall, and there is no drop shadow around the image.

### A limit of the existing illustrations: perspective

The approved illustrations were drawn for the system cards: in a high three-quarter view, often with the controller in front of the console. On the cards the object floats in its own glossy frame, so this is right. On a shelf it shows a mismatch:

- In the image, the console's own bottom edge is often well above the controller's front edge. For example, the Super Nintendo's left side is 30% of the image's height above the controller, and the PlayStation's is 43%.
- The board's top surface, foreshortened, is about 15–20 px deep. The controller therefore stands on the board, but the back of the console's body ends against the wall above it.

The measurement shows how much of each silhouette's width ends within 10% of the image's height of its lowest edge:

| How much stands on the board | Consoles |
| --- | --- |
| 80–100% | Upright handhelds and slim consoles: Game Boy, Game Boy Color, DS, 3DS, PSP, Vita, Game Gear, Lynx, Switch, Neo Geo Pocket, PlayStation 2, Wii, Xbox 360, Xbox Series X, Famicom Disk System |
| 50–79% | Mega Drive, Atari 7800, SuperGrafx, NES, Super Nintendo, Saturn, PC Engine and its CD, 3DO, SG-1000, Neo Geo AES, CD and MVS, PlayStation 5, Game Boy Advance, Wii U, PC-FX |
| Under 50% | Dreamcast, Xbox, Nintendo 64, Atari 2600 and 5200, Xbox One, 32X, Jaguar, GameCube, Virtual Boy, PlayStation, PlayStation 3 and 4, 64DD, Master System, Mega-CD |

The closeups show this. No new illustration was generated. Two ways to remove the gap, for a decision:

1. **A deeper top surface under the header.** The board's existing top texture would continue about 56 units back under the header's objects, so the console's body has a surface to stand on. A screenshot-only experiment shows it working on the Super Nintendo. It changes how the V2 board looks under a header, so it needs approval.
2. **Header-specific console renders.** These would have a lower camera (about 10–15° above the shelf) and the controller beside the console rather than in front of it, so the whole bottom edge lies on one line. This means 49 new renders.

### The neon sign

The sign follows the owner's neon reference:

- a slightly slanted shape with rounded corners;
- one thin tube with a nearly white core;
- intense violet light right around the tube, and softer violet light on the wall;
- a dark violet board inside, with a hint of depth and a shadow on the wall.

`src/components/decor/neon-sign.tsx` draws it in SVG layers that share one drawing box. The blurred layers are blurred as a whole:

| Layer | What it is |
| --- | --- |
| `.decor-neon-ambient`, `-pool` | The soft violet light on the wall around the sign, and on the board below it |
| `.decor-neon-shadow` | Its shadow on the wall, below and a little behind it |
| `.decor-neon-depth` | Its edge, a few millimetres off the wall |
| `.decor-neon-board` | The dark violet board inside the tube |
| `.decor-neon-wallglow`, `-glow` | The tube's wide soft spread, then its intense glow |
| `.decor-neon-tube` | The tube: lilac glass around a nearly white core |
| `.decor-neon-content` | The approved logo, or the platform's name |

There is no frame, base, glass glare or frosting, and no `border-radius` box. The shape is one SVG path.

The three variants all follow the same reference:

- **A:** the tube on its dark board, with the most restrained light and a gentle slant.
- **B:** the reference's slant and a stronger violet light on the wall and the board. This is the default.
- **C:** as B, plus the tube's light falling on the logo: a lilac sheen shaped by the logo itself (a CSS mask with screen blending) and a glow around it, so the logo reads as part of the sign. This is a render-time effect; the logo file is unchanged.

All 59 platforms use the same sign; only the logo, or the platform's name, changes.

**What CSS and SVG cannot do with the existing logos.** In the reference, the logo itself glows: the wordmark is lit in lavender and white, as tubes or backlit acrylic. The existing logos are flat, full-colour artwork; some have their own black boxes (Mega Drive) or dark lettering (Nintendo 64, Game Boy). Variant C lights them as far as an effect can without recolouring the brand. Making the logo itself a tube would need a universal neon asset for each logo, rather than per-platform sign images: a single-colour line version (an SVG or a white alpha mask) of each approved logo. The sign would draw it as a tube with the same layers. This is a proposal only; no such asset was generated.

### Layers

Each part is its own element and rule, in the "V4.1d collector room" section of `globals.css`:

| Layer | Element | Notes |
| --- | --- | --- |
| Wall | `.decor-wall` | The plaster's fine grain and broad relief, and the ceiling's shade at the wall's top |
| Star | `.decor-star-glow`, `-pool` | A warm golden glow on the wall, and a pool on the board |
| Neon sign | `.decor-neon-*` | As above |
| Title | `.decor-title-block` | A real heading, the subtitle with the quiet facts, the numbers as a description list, and the page's own controls |
| Objects | `.decor-piece` | `-stand` on the board, or `-wall` (the frame, or the sign) above it |
| Depth | `.decor-footing`, `.decor-occlusion`, `.decor-contact`, `.decor-reflect` | The console's contact shadow along its contour, the shade on the wall behind an object, the star's contact shadow, and the faint reflection on the board |
| The board | `WoodBoard` | The existing board, unchanged |

The lamp's and planters' rules stay in the stylesheet for later compositions. No header uses them. There is no animation, pulsing or flicker.

### Responsive

Sizes follow the header's own width (container query units). On narrower headers the objects go one by one, in this order of priority:

1. The title and the page's controls.
2. The numbers.
3. The console.
4. The neon sign.
5. The framed picture and the star.

| Header width | What goes |
| --- | --- |
| Below 1080 px | The framed picture on Explore |
| Below 900 px | The framed picture and the star on the platform hero |
| Below 760 px | The framed picture on My Systems |
| Below 640 px | The framed picture on My Collection |
| Below 560 px | The neon sign |
| Below 460 px | The pixel star |

The platform's console always stays, standing on the board at every width. Below 640 px, each number and its label sit on one line ("34 Copies"), and the maker and year are hidden. No width scrolls sideways, and text never meets an object (checked at 1440, 1280, 1024, 768, 390 and 320 px).

### Accessibility

- Each header has exactly one heading, and its text is the page's or the platform's name.
- The numbers are a description list.
- Every object, light and sign is `aria-hidden` or `alt=""`. The sign's logo repeats the heading.
- There is no animation or transition.
- In forced colours, the wall layer, the objects and the lights are removed, and the text stays.

### What stays unchanged

V4.1d changes only the V4 prototype's own files: the component, the neon sign, the measured footing table and its script, the stylesheet section, the prototype page and this document. Since `main`, the stylesheet has only gained lines. The following are all unchanged:

- the V1 system cards, the console illustrations and the logos;
- the V2 shelves, cabinet, wood textures and lighting;
- the V3 media;
- counters, hover and the ownership star;
- the artwork rules and D15;
- navigation and logic;
- the database, the catalog, authentication and collector data.

### Intellectual property

The references include third-party characters and items: a plumber figure, a turtle figure, question-mark blocks and a framed character portrait. None of these is reproduced. The framed picture shows an original pixel-art astronaut, and the star is a plain pixel star. The only logos are the platforms' own approved logos, on their own hero's sign.

### Product decisions (V4.1d approval)

The product owner approved V4.1d as 9df8850. There is no further iteration of the prototype and no new asset generation.

- **The neon sign:** variant B is the only production variant, and `B` is the component's default. A and C stay on the prototype page only, as a record of the experiments.
- **Kept as approved:**
  - the platforms' approved logos, in their original colours and proportions;
  - the existing console illustrations;
  - the simplified composition, with the framed pixel art and the lit pixel star;
  - the dark wall, the local light and the wooden shelf;
  - the white type and the existing numbers;
  - the V4.1d responsive behaviour.
- **Not coming back:** the planters, lamps, comics, books and boxes stay unused, and there is no acrylic sign. No new logos, neon signs or console illustrations are generated.
- **Deferred to V6:** the console perspective (the floating bodies), the legibility of dark logos on the sign, and the overall fine-tuning. They are listed in the [V6 backlog](#v6-backlog-from-v4) and block nothing in V4.

## V4.2: the My Systems page

V4.2 puts the approved My Systems header on the real `/collection/systems` page. It replaces the page's old title block: a dark rounded panel with a gradient, the controller icon, the h1 and the numbers. It is not added above that block.

The header goes into the open shelf's own `heading` slot (`SystemsShelf`, from V2.2), the same place the prototype shows it. It therefore stands on the shelf's existing top board, in front of the existing wall. There is one wall, one top board and one heading, and nothing is drawn twice.

| Part | On the page |
| --- | --- |
| Heading | A real `h1`, "My Systems", with the small controller icon. The systems section is labelled by it, so the section's old hidden `h2` is gone. |
| Description | The existing "Your game systems collection", then the existing counts ("4 systems · 12 copies") as the quiet facts |
| Numbers | Systems, Games and Copies, read from the collector's own data as before (Games only where the statistics read succeeds) |
| Objects | The framed pixel art on the wall and the lit pixel star on the board, at the end; nothing else |
| Below it | The existing system cards on their boards, their counters, hover, focus and ownership stars, and the "Browse every system in Explore" link, unchanged |

The rest of the page is as follows:

- **The collection views** (Overview, Systems, All Games) stay above the shelf. The page has no other view, sort or filter controls. None were added, so the header has no controls row.
- **The notice about copies without a shelf** (releases that left the catalog) is now above the shelf, under the collection views. It is not inside the header, so it never makes the header taller.
- **The empty and unavailable states** are unchanged. An empty collection gets no shelf, no wall and no board (the V2.2 rule), only the existing empty state with its action.

The component, its stylesheet section and the assets are the V4.1d ones. Nothing is copied per page.

### Responsive

The header follows the V4.1d thresholds for its own width, which on the page is the window less the page's padding:

- **From 1024 px:** the framed picture and the star both show.
- **At 768 px:** only the star shows, because the header is narrower than the frame's 760 px threshold.
- **At 390 and 320 px:** only the title, the description and the numbers show.

The decorations never make the header taller. The checks measure this by hiding them.

The first V4.2 checks found that the framed picture, with its lift above the board, was taller than the My Systems title block: 9 px at 1440 px and 4 px at 1280 px. The prototype had the same gap. The shared stylesheet now lets anything hung on the wall (the framed picture and the neon sign) count for nothing in the header's height. Each object keeps its size and its height above the board, and may reach into the header's top padding, on the wall. Nothing else in the composition changed. This applies on every page and in the prototype, without page-specific CSS.

### Checks

The V4.2 review checks (kept with the review material, outside the repository) run on the scratch review preview. They cover the four disposable V2.2 collectors (empty; one system; four systems over two rows; all 50 systems) at 1440, 1280, 1024, 768, 390 and 320 px:

- **Structure:**
  - The old block is gone, and there is one header, one wall, one top board and one `h1`.
  - The section's label is the heading, and the description and the numbers come from the collector's data.
  - Only the framed picture and the star appear, at the expected widths.
- **Layout:**
  - Nothing overlaps or is clipped, and there is no horizontal scroll.
  - The decorations don't change the header's height.
- **Keyboard and accessibility:**
  - Nothing in the header is focusable. Tab goes from the collection views straight to the first card, with its focus ring.
  - axe (WCAG 2.2 AA) runs on the whole page.
- **Motion and forced colours:** nothing moves with reduced motion. With forced colours, the decorations go and the heading and numbers stay.
- **Empty collection:** the empty state, with no header, shelf or board.

The V2.2 open-shelf checks and the V1–V3 regression run unchanged.

## V4.3: the platform hero on Explore

**Scope correction.** The V4.2 document planned V4.3 for My Collection's platform pages. The product owner corrected the scope: the platform hero belongs on **Explore's platform pages** (`/explore?platform=<slug>`). The My Collection platform pages (`/collection/systems/[platform]`) do not get the decorative header. That earlier plan was only a paragraph in this document; no code for it was ever written, so nothing had to be removed.

### Explore: a platform's page

When Explore is filtered to a platform of the catalog, with or without a search term, the approved V4.1d platform hero comes first. It uses the same component, with `scene="platform"`, standing on its own board through `DecorHeaderShelf`:

| Part | On the page |
| --- | --- |
| Start | The platform's existing console illustration, standing on the board with its measured footing |
| Title | The `h1`: the platform's full name from the catalog |
| Facts | "In the catalog", then the maker and first year from the catalog's platform record (`getPlatformMakers`, `getPlatformYears`, as Game Details uses them) |
| Number | The platform's published games in the catalog |
| End | The framed pixel art, the lit pixel star and neon sign B with the platform's approved logo |

There is no "My Collection" and no number from the viewer's own collection. Explore is the catalog, the same for a visitor and a collector.

The rest of the page is as follows:

- **The search** stays as it was, in its own panel directly under the hero: the search field with its suggestions, the platform menu (set to this platform) and the button. It is not inside the hero, because the shelf's wall clips what overflows it, and the suggestions must open over the page. The panel's title moves to the hero's `h1`, and a hidden "Search the catalog" `h2` names it.
- **Unchanged:**
  - the system chips;
  - the A-to-Z results with their heading, cards and paging;
  - the "missing game" links;
  - the empty state of a platform with no published games.
- **The landing** (`/explore`), a search across all systems and an unknown platform slug keep Explore's existing title block. (Since V4.5 the landing has the V4.1d Explore header; see below.)

Every platform of the catalog, all 59, uses the same component:

- A platform without a console illustration keeps the rest.
- A platform without a logo signs its name in the neon sign.
- The responsive behaviour is V4.1d's:
  - the console always stays;
  - the sign shows from a 560 px header;
  - the framed picture and the star show from 900 px.

### My Collection: a platform's page, unchanged

The collection platform pages keep everything as approved:

- the featured lineup, with the physical media standing one behind another;
- the shelves and cabinets, the numbers and the navigation.

The checks compare their screenshots before and after V4.3. The top shelf's visual refresh is a separate phase after V4.3.

### Checks

The V4.3 review checks run on the scratch review preview, signed in as the disposable collector with all 50 systems:

- **The seven review platforms at six widths:** NES, SNES, Mega Drive, PlayStation, Game Boy, Nintendo 64 and PlayStation 5, at 1440, 1280, 1024, 768, 390 and 320 px. Each check covers:
  - the hero and its single `h1`;
  - no collection text or numbers;
  - only the approved objects, each at its width;
  - no overlap or clipping, and frame and sign apart;
  - no growth from the decorations;
  - the search under the hero, the chips and the results;
  - no scroll and no animation.
- **All 59 platforms at 1440 and 390 px:** the same structure. The console and logo images load, or the name is signed.
- **Keyboard:** Tab goes from the hero straight to the search field. The search suggestions open over the page, not cut by the wall.
- **Accessibility:** axe (WCAG 2.2 AA), reduced motion and forced colours.
- **Explore without a platform:** the landing, a search and an unknown slug keep their title block.
- **My Collection's platform pages:** Mega Drive, SNES and NES at 1440, 1024 and 390 px have no decorative header and are pixel-identical to before.

## V4.3b: the Wishlist page

The Wishlist (`/collection/wishlist`) gets the approved V4.1d Wishlist composition through the same component, with `scene="wishlist"`, standing on its own board through `DecorHeaderShelf`. It replaces the old title block, so the title appears once:

| Part | On the page |
| --- | --- |
| Start | The lit pixel star, the only object |
| Title | The `h1` "Wishlist" |
| Subtitle | "My Collection", still the link to the collection's overview (UX-5) |
| Number | The real number of wishes: the whole wishlist's, as the results count it ("N wishes in all"), not the current search's or filters' |
| Controls | The old title block's "Find games" button |

Some details of the build:

- **The number streams in.** It is read with the collector's session through the existing `get_my_wishlist`, under its own `Suspense`, so the title stays part of the page's shell. To allow that, `DecorStat.value` and `subtitle` take any React node, not only text. V4.2 and V4.3 render exactly as before.
- **The label is "Wishes", not the prototype's sample "Wishlist games".** The number counts wishes, and one game can be wished more than once (any version and one exact release, for example), so "games" would not always be true.
- **The responsive behaviour is V4.1d's,** as on My Systems: the star shows from a 460 px header; narrower, the title and its number stand alone.
- **Unchanged under the header:**
  - the count line and the Shelf/List switch;
  - the search, filters and sort;
  - the shelf with its physical media and owned marks, and the list;
  - paging, the notices and the empty states.

### Checks

The V4.3b review checks run on the scratch review preview, signed in as the disposable V2.4 wishlist collectors (empty, one, partial, rows, large and mixed):

- **At six widths** (1440, 1280, 1024, 768, 390 and 320 px) for mixed, one and empty, and at 1440 and 390 px for the rest. Each check covers:
  - one `h1` and no second title;
  - the real count;
  - the two links;
  - the star only, and only from 460 px;
  - no overlap, clipping, growth, scroll or animation;
  - the kept controls and the shelf.
- **Pixel comparison:** everything under the header is pixel-identical to before, in the Shelf view, the List view, a filtered view and a search with no match.
  - The header's height is fractional, so for the comparison only, the gap under it is rounded up to a whole pixel. This keeps the content on the same device pixels as before.
- **The count:** with a filter or a search the header keeps the whole wishlist's count.
- **Keyboard:** Tab goes from the title to My Collection, Find games, then the Shelf/List switch, each with a visible focus ring.
- **Accessibility:** axe (WCAG 2.2 AA), reduced motion and forced colours.

## V4.3c: Explore layout cleanup

Explore's controls took too much height, more so under the V4.3 platform hero. The cleanup removes a redundant control and tightens the rest. The hero, the game cards, the catalog, the search logic and the URL parameters are unchanged.

- **The row of system chips is removed** from the results pages (a search, a platform's page). It repeated the platform list in the search panel, which stays as it was: "All systems" first, then every system with games and its count, applied as soon as one is chosen.
- **Browsing every system stays.** The general Explore keeps Browse by System, with every system's tile. A search with no results keeps its "Or browse a system" links.
- **A compact search panel** (`CatalogSearchForm` with `compact`; the prototype keeps the old layout):
  - every control is 44 px tall, a full touch target, with the field's suggestions and the private-game offer as before;
  - from 768 px the field, the platform list and Search share one row;
  - narrower, the field has its own row, and the list and Search share the next;
  - the panel's padding and the space under its title are smaller.
- **Tighter spacing:** from the hero to the panel 12 px (was 16), from the panel to the results 16 px (was 16 + the chips + 20), and from the panel to Browse by System 24 px (was 32).

The results start much higher. At 1440 px, on a platform's page they start 256 px higher and on a search 256 px higher; at 390 px, 140 px and 140 px higher.

### Checks

The V4.3c checks cover the general Explore, a search and three platform pages, at 1440, 1024, 768, 390 and 320 px, compared with before:

- no chips;
- the platform list kept, with All systems, every count and the page's platform;
- the field and Search kept, each 44 px or taller;
- one row from 768 px, two rows below;
- a shorter panel and higher results;
- the same results, and Browse by System's tiles;
- the same `h1`, and the V4.3 hero pixel-identical;
- no scroll.

At 1440 and 390 px they also cover:

- the suggestions open over the page;
- Tab goes from the field to the list, then Search, with a visible focus ring;
- choosing a system applies it at once and keeps the search, and All systems goes back;
- axe (WCAG 2.2 AA).

`app:explore-checks` now expects the list, not a chip, to show the current system.

### The suggestions and the chosen system

Checked at the V4.3c approval; the behaviour is unchanged. With a system chosen, the suggestions still list games of every platform. This is inherited, not a recorded product decision:

- The suggestions were built in M17a for the header search, which had no system, and Explore reused the same `SearchAutocomplete`.
- `GET /api/catalog/suggest` takes only `q`, and `suggestCatalog` calls `search_catalog` with `p_platforms: null`. The component is not given the chosen system.
- The full results do respect it: Enter without a suggestion submits the form with `platform`, and the results page filters by it. A suggestion opens that game's page directly.

Limiting the suggestions to the chosen system would need the system passed to the endpoint (its cache key would include it). It is a product decision for V6, listed below.


## V4.4: the featured shelf on My Collection's system pages

The block at the top of `/collection/systems/<slug>`: the system's title, the featured shelf (seven of the platform's shells overlapping around a larger middle one) and the collector's numbers. The Explore hero (V4.3) is never used here, and the overlapping display, its selection (`featuredLineup`), D15, the V3 shells and the cabinet below stay as they are.

### V4.4a: audit

Eight systems (NES, SNES, Mega Drive, Game Boy, PlayStation, PlayStation 2, Nintendo DS, Switch) at 1440, 768 and 390 px, with a disposable collector holding 30 physical copies on each (scratch only). The block was 424–484 px tall at 1440, 382–424 at 768 and 343–406 at 390, and the cabinet began 660–730 px down at every width, below a phone's first screen. Its height changed from system to system, the title block repeated the breadcrumb, an empty band of wall sat above the items, and dark cases and black cartridges barely separated from the dark wall.

### V4.4b: three prototypes

`/design/featured?platform=<slug>&concept=<a|b|c|current>` shows the real system page (the signed-in collector's shelf, its controls and cabinet) with only the featured block swapped, for SNES, Mega Drive, PlayStation, Game Boy and Switch. It is served only where sample data is enabled, like the other `/design` pages; no page of the app uses `featured-concepts.tsx` or the `.fp-*` CSS.

- **A, Classic Showcase:** the title and the three numbers in one compact row, the centred display below, on the V2 wall with the V4 plaster and the V2 board.
- **B, Collector Display:** from 768 px the title and numbers at the left and the display at the right, on one board; five larger items on desktop. On phones it stacks like A.
- **C, Premium Cabinet:** the title and numbers above a wooden display case in the V2 cabinet's textures, lit by a warm strip under its top beam.

All three drop the glowing rule and the "My Collection" line, size the stage by height (so every system's block is about as tall), keep 7, 5 or 3 items where they fit, and light the items with a backlight, a fine warm rim and a contact shadow so dark shells stay visible. The V3 shells keep their proportions, and the numbers are the page's own.

| Width | Current | A | B | C |
| --- | --- | --- | --- | --- |
| 1440 | 424–484 | 290–337 (−29 to −32%) | 282–314 (−28 to −42%) | 293–335 (−30 to −31%) |
| 768 | 382–424 | 210–258 (−37 to −45%) | 243–297 (−24 to −43%) | 216–261 (−36 to −43%) |
| 390 | 343–380 | 228–262 (−30 to −34%) | 238–272 (−27 to −31%) | 235–266 (−29 to −31%) |

The items keep 88–98% of their current size: the height comes out of the frame. On a tablet the five items are limited by the width, as today, so the cut is larger there.

### V4.4c: concept A in production

The product owner approved V4.4c (5803d21) visually on 2026-12-10.

The product owner chose A, Classic Showcase; B and C were not taken. `FeaturedShelfHero` (`featured-hero.tsx`) now draws A on every system page, with its CSS in `globals.css` under "V4.4c featured shelf" (`.featured-*`). The prototype page, `featured-concepts.tsx` and the `.fp-*` CSS are gone, so B and C exist nowhere in the app. There is one component for all 59 platforms: the items are the V3 shells through `GameMedia`, with the existing artwork rules (an approved photo of exactly that game, region and kind, or the blank shell; D15).

**What it shows.** The platform's full name as the `h1`, with its maker and year above it; Copies, Games and Complete or sealed from the page's own data; then the display. The "My Collection" line and the glowing rule are gone.

**The display.**

- 7, 5 or 3 items, the outermost leaving first, and always the centre item the largest. The stage is sized by height, so every platform's block is about as tall: the centre item is at most `--hmax` tall, less where the row would not fit.
- Each item keeps its V3 shell's proportions. The neighbours tuck behind the centre item, symmetric by depth.
- A warm rim light and a contact shadow keep dark cartridges and cases legible. The V2 board and the V4 plaster wall are reused.
- Behind the centre item there is a faint violet light (`.featured-row::before`): a small radial glow, much weaker than the old header's, with no gradient across the block and no glowing line. The warm wash is unchanged.
- In forced-colors mode the lights, the glow and the pool are dropped.

| Stage width (container) | Items, most shells | Items, wide shells (wider than 1.25:1, such as the SNES and Mega Drive cartridges) |
| --- | --- | --- |
| Under 430 px | 3 | 3 |
| 430–639 px | 5 | 3 (5 from 520) |
| From 640 px | 7 | 5 (7 from 900) |

| Viewport | `--hmax` (centre item's height) |
| --- | --- |
| Under 360 px | 96 px (95 before V4.4c, so a 320 px phone's items are not larger) |
| 360–639 | 112 |
| 640–1023 | 146 |
| 1024–1279 | 160 |
| From 1280 | 184 |

At 1024 px the stage is about 685 px wide beside the navigation, so most platforms keep 7 items. SNES and Mega Drive show 5 there, where they showed 7 before, because their wide shells would otherwise shrink below the other platforms'. A tablet at 820 px keeps 5 for them, as before.

**Heights.** These are the block's height in px, measured on all 59 platforms with a disposable collector.

| Width | Before | After | Change |
| --- | --- | --- | --- |
| 1440 | 424–484 | 290–337 | −29 to −32% |
| 1280 | 403–455 | 266–333 | −26 to −34% |
| 1024 | 370–408 | 240–310 | −24 to −39% |
| 768 | 382–424 | 210–286 | −32 to −45% |
| 390 | 343–406 | 228–262 | −30 to −36% |
| 320 | 327–383 | 225–283 | −26 to −31% |

At 1440 the cabinet now starts 438–485 px down, where it started 572–632.

**Two implementation notes.**

- *The row is a client component* (`featured-row.tsx`). Drawn as server components, the seven items' markup made the page's RSC row exceed React's 3200-byte limit, so React deferred most of the items. They then streamed in after the whole cabinet. As a client component its payload is just the lineup, and the server renders all seven in place. `app:shelf-checks` checks that the lineup arrives whole. `GameMedia` was already in the client bundle.
- *The image sizes are unchanged* (`SIZES`). The cabinet draws the same plain shells, and the browser reuses a shell it already holds. When the display asked for smaller sizes, the cabinet's shells were redrawn from a different file, so they were not pixel-identical.

**The cabinet is unchanged.** The cabinet was compared before and after, with the featured block hidden from the first paint so that it starts at the same offset. It was identical on 332 of 354 pages. The other 22 differ only by Chrome's own raster noise, which two runs of the same build also show.

## V4.5: My Collection's overview and Explore's landing

The approved V4.1d general headers, through the shared `DecorativeHeader` on its board (`DecorHeaderShelf`), on two pages:

- **My Collection's overview** (`/home`, a collection with at least one copy). The `collection` scene replaces the violet title panel. It keeps the page's own title ("Your Collection", the only `h1`), its subtitle, and Systems, Games and Copies from the collector's data. A game count that can't be read is still said to a screen reader. The collection search and "Add a Game" are the header's controls. From a 900 px header they stand beside the numbers (`.decor-header[data-scene="collection"]` in `globals.css`); narrower, they go under the numbers. The framed picture is at the right, from a 640 px header. Overview, Systems and All Games stay above the header, and everything below it is unchanged.
- **Explore's landing** (`/explore` with no search and no platform). The `explore` scene carries the page's `h1`, "Explore", and its subtitle. The search panel stays below the header, as on a platform page, so its suggestions open over the page and are never clipped. The panel is compact, with its own hidden heading, "Search the catalog". In V4.1d the search form was inside the header. Now the header holds only the title, so the scene's picture is smaller (104 units, 24 above the board) and is shown from a 640 px header, as on My Collection's.

Unchanged:

- An active search keeps its compact panel with its own `h1` and no hero.
- A platform page keeps its V4.3 hero.
- An unknown platform slug keeps the compact panel.
- An empty collection keeps Home's first-collection invitation (its own `h1`, "Your collection starts here"). It is not the overview: it has no numbers, no views and no dashboard.

The header gets no console, neon sign, star or featured games, and no new asset.

The product owner approved V4.5 (45c15d7), together with the empty collection's first-collection invitation, which stays unchanged.

**Heights.** These are measured in px with disposable collectors (empty, 3 copies, 120 copies on 10 systems). For Home, the header (before: the violet panel) and where My Systems starts. For Explore, from the header's top to the end of the search panel, and where Browse by System starts.

| Width | Home header | Home content at | Explore header and panel | Explore content at |
| --- | --- | --- | --- | --- |
| 1440 | 173 → 250 | 347 → 424 | 160 → 279 | 272 → 391 |
| 1280 | 173 → 223 | 347 → 397 | 160 → 259 | 272 → 371 |
| 1024 | 173 → 237 | 347 → 411 | 160 → 228 | 272 → 340 |
| 768 | 229 → 199 | 403 → 373 | 160 → 213 | 272 → 325 |
| 390 | 261 → 241 | 419 → 399 | 216 → 251 | 312 → 347 |
| 320 | 281 → 266 | 439 → 424 | 216 → 270 | 312 → 366 |

On phones Home's header is shorter than before, because the numbers take one compact line. On Explore the header adds the wall and the board above the separate search panel.

**Checks** (material outside the repository): there is one `h1` per page, with the same numbers as before. The decorative objects are only the frame, shown only on a header of 640 px or wider. The controls, views and Browse by System are kept, with no system chips. There is no sideways scrolling and axe reports no violations. The suggestions are open, on top of the page and not clipped. The search field is reached with Tab and shows a focus ring. Nothing decorative takes focus, nothing moves with reduced motion, and forced colours drop the decoration. Search results, the platform page and the empty Home keep the same layout. Search results are pixel-identical. The platform hero's console and frame, and the empty Home's example consoles, vary from run to run in their image resolution, in this build as before.

## V6 backlog from V4

These items were accepted at the V4.1d approval and deferred to V6. None blocks V4. They are also in the [consolidated V6 backlog](physical-media-v3.md#v6-backlog-consolidated-from-v3).

**Console perspective**

- On some illustrations the controller touches the wood, but the console's body seems to float.
- The illustrations were drawn from a higher angle, mainly for the Systems cards.
- Keep the measured transparent padding and the perspective analysis of all 49 illustrations: `scripts/measure-console-footing.mjs`, `console-footing.ts` and the table above.
- Keep the deeper-top-surface experiment as a possible solution.
- In V6, decide between a deeper board, stronger contact shadows, or separate rendered illustrations for the problem platforms only.

**Neon logos**

- Check the legibility of dark blue and other dark logos on the violet board, especially the Game Boy and the Nintendo 64.
- If needed, light the logos better with non-destructive effects only.
- Keep each platform's identity.

**Overall composition**

- The final console proportions.
- The spacing between the decorations.
- The contact and ambient shadows.
- The neon light's intensity.
- The reflections on the wood.
- How the header, the controls and the shelves read together.
- The proportions on phones.

**Wishlist header (added at the V4.3b approval)**

The product owner approved V4.3b (78bdc71) and kept the "Wishes" label. These are deferred to V6; the Wishlist stays as approved until then.

- Move the decorative star to the right side of the header.
- Place the "Find games" button better.
- Make the header more compact, on desktop and on phones.
- Remove the repeated total: the header's "Wishes" number and the count line under it ("N wishes in all") say the same. Keep the privacy note ("Private: only you can see your wishlist").

**Explore (added at the V4.3c approval)**

The product owner approved V4.3 (cd28a0d) and V4.3c (ba15cd2). Deferred to V6:

- At 1024 px, the Wishlist buttons on Explore's game cards are partly cut off.
- In the suggestions, a game without cover artwork shows an empty thumbnail area.
- Decide whether the suggestions follow the chosen system (today they list every platform's games; see [The suggestions and the chosen system](#the-suggestions-and-the-chosen-system)).

**Featured shelf (added at the V4.4c approval)**

- Check the Featured shelf's decorative fallback for collectors with no games, or with fewer games than the display's 7, 5 or 3 items. Today the display always shows the platform's featured lineup, whatever the collection holds. If that is intended, it stays unchanged until then.

**General headers (added at the V4.5 approval)**

- The Explore landing's header has too much unused vertical space on desktop.
- Review the size, position and visual balance of the framed picture in the general headers.
- Make My Collection's header lower on desktop, and tune its spacing.
- Review how consistently the decorative headers, the functional controls and the shelf sections are spaced.

## V4.6 follow-up from the V4.4c regression

These were resolved in V4.6 (see [V4.6](#v46-final-validation-and-integration)). The final V4.6 regression must be fully green, with no unexplained exceptions. Assertions are not weakened or skipped.

- The V4.3c Explore regression (`v43c-explore`) fails 34 checks in the full regression. Its `before/` facts were taken in another data state (53 platform options, against 51). Make the fixture state the same every time.
- The V4.3b Wishlist visual regression (`v43b-wishlist`, "mixed list 390") compares an "Added <date>" line that changes with the day the collectors are created. Make it deterministic.
- The V4.5 regression showed the same date item at 1440 as well ("mixed list 1440").
- V4.5 adds the decorative header to the Explore landing on purpose. Two older assertions describe the landing without it: V4.3's "/explore: no platform hero, the Explore h1 as before" and V4.3c's "landing: the results start higher" at 1440, 1024 and 768. Update them to assert V4.5's landing: one "Explore" h1 in the header, and the search panel and Browse by System below it. Do not drop them.

## V4.6: final validation and integration

All V4 milestones are approved: V4.1d, V4.2, V4.3, V4.3b, V4.3c, V4.4c and V4.5. Their design is frozen. V4.6 adds no visual change and no feature.

**The known regression failures, fixed at their cause.** The suites live outside the repository, beside the review material. No assertion was removed or loosened.

- **V4.3c, the platform list (51 against 53).** The platform list is cached for hours (`listCatalogPlatforms`, `"use cache"`). The regression started the preview, then installed the catalog fixture, which adds two systems. The pages kept the list from before the fixture. The `before/` facts were taken with a preview started after the fixture, which is also why the SNES and PlayStation hero counts differed at 390 and 320. Two changes fix this:
  - The regression restarts the preview after the fixture, so every page shows the database's catalog.
  - The suite now reads the catalog at the start of the run (`list_catalog_platforms()`, the systems with published games) and checks that the list matches it exactly, name and count. A stale cache now fails with its cause. Nothing is hard-coded.
- **V4.3b, "Added <date>".** The wishlist collectors were dated on the day of the run, and the baselines show "Added December 8, 2026". The collectors now date their wishes from a controlled reference day, 2026-12-08 at noon UTC. The app formats dates in UTC. The wishes keep their order and spacing, and the step fails if a wish is dated any other day. The suite also checks that every wish in the list shows that date, formatted as the app formats it (`Intl`, UTC). So the real formatting is still covered.
- **The landing assertions (V4.3, V4.3c).** These now assert the approved V4.5 landing:
  - the `explore` header with no platform, holding the page's only `h1`;
  - the compact search panel below the header and outside it, within 24 px;
  - the suggestions open on the landing, on top of the page from top to bottom.

  The landing compares like with like: the "before" landing had no header and its panel held the `h1`. So the space from the search block to Browse by System must be shorter than before, instead of the page's top. A search must have no header and one `h1`. A platform page must keep its hero, with the `h1` in it.

**Integration review** (V4 against main):

- Removed: the five decor images no header uses (the trailing and small plants, the desk lamp, the comics and the box stack), their entries, the desk lamp's light and the wall-planter mount. That is about 260 KB and 130 lines. `scripts/prepare-decor-art.mjs` now makes only the frame and the pixel star.
- Unchanged and checked:
  - no migration and no SQL;
  - no new data access, server action or environment variable;
  - one client component (`FeaturedRow`, V4.4c, for streaming);
- Fixed: the design prototypes (`/design/headers` from V4.1, and `/design/shelves` and `/design/cabinet` from V2) answered 200 without sample data. Their `notFound()` runs after the app layout has started streaming, so the server could only send the not-found page with status 200, and the page's title ("Collector room headers prototype") was in its payload. Nothing else of the prototype was sent. The proxy now answers a plain 404 for `/design` and `/design/...` before anything renders (no-store, noindex). The pages keep their own check, and the regression checks all three addresses.
- Found, not changed (outside V4): the proxy's M16 rewrite of a closed `/sign-up` to `/_not-found` answers 500 on a server bound to an address other than localhost, as the scratch preview (127.0.0.7) is. This Next version fetches that rewrite over HTTP from localhost. The real demo has self-registration open, so it never takes this path. It is a [mandatory pre-hosting check](#mandatory-pre-hosting-readiness-check).

**Final regression** (a freshly restored scratch copy, one uninterrupted run with no suite rerun by hand): every step passed.

- Static checks: typecheck, lint, build, the source and bundle secret scans, and the unit tests (shelf 31, media 14, wishlist 9, secrets 14).
- No migration or SQL file against main. The three prototype addresses answer 404.
- App suites, including a11y 1233, which covers keyboard, reduced motion and forced colors.
- Systems shelves 3498, V4.2 412, V4.3 1478, V4.3b 426, V4.3c 386, V4.5 192, collection integration 975 and wishlist integration 793.
- All V3 media suites, and the fixture-only suites on an empty copy.

Final screenshots were taken at 1440, 1024, 768, 390 and 320 px, with exactly one `h1` and no horizontal overflow on every page and width. The demo, the pilot and the dev database are unchanged: same baselines and footprints, and the demo fingerprint is identical.

## V4 release

V4 was released on 2026-12-10, after the product owner's release authorization.

- **Pull request:** #63 "V4: decorative headers (V4.1–V4.6)". It was merged with a regular merge commit, so the 14 milestone commits are kept.
- **Merge commit:** `067a9e83ac3c2200219506e13aa1c2db77c307e1`. Its parents are main 5e20f34 (V3.7) and V4.6 d069cfe, and its tree is identical to the approved V4.6.
- **Deployed build:** the local demo preview, built from that merge commit (`.next-demo`; the bundle secret scan found nothing).
- **CI on the pull request:** typecheck, lint, build and secret scans passed, and so did the database job (fresh migrations, pgTAP and the database suites).

**Backups before the deployment.** These are the data rollback point. The release changes no data, so neither was needed.
- A logical dump, `integration-20261210T134927Z` (107 migrations). All eight checksums verified, and its fingerprint matches the demo's.
- A cold snapshot of the stopped demo volume, `mgd_demo_db_snapshot_v4_20261210T134956Z`. PostgreSQL shut down cleanly, and the digest matches the volume (4,968 entries: contents, owners, modes and times).

**Rollback.** The app-only rollback is to check out 5e20f34, rebuild the demo preview and check the fingerprint. If data had changed, the cold snapshot would be restored. On GitHub, the merge would be reverted with a PR (`git revert -m 1 067a9e8`).

**Smoke tests on the deployed demo** (throwaway accounts, all removed afterwards):
- `app:demo-catalog-checks` 47/0, `app:sign-up-journey-checks` 41/0 and `app:explore-checks` 65/0.
- `app:home-checks` 85/3. The three failures were the overview's numbers. The suite still looked for the pre-V4.5 statistics list (`dl[aria-label="Collection overview"]`), which V4.5 moved into the approved header. With only that selector updated, the suite passed 88/0 on the deployed demo, with the header's numbers matching the database (7 systems, 8 games, 9 copies). The suite is updated in this change. It runs only on the demo, so the scratch regression couldn't catch it.
- A V4 smoke test, 87/0. It covers ten pages at 1440, 1024, 768, 390 and 320 px:
  - My Collection's overview and the empty onboarding, My Systems, the SNES and PlayStation system pages, All Games, Explore's landing, the SNES page and a search, and the Wishlist;
  - each page and width compared with the approved V4.6 final screenshots (the `h1`, the decorative header's scene and platform, the Featured shelf), with one `h1` and no sideways overflow;
  - the Home header's numbers checked against the database;
  - Shelf/List on the system pages and the Wishlist;
  - the compact search with no system chips, and the suggestions open over the page;
  - sign-in through the app;
  - `/design`, `/design/headers`, `/design/shelves` and `/design/cabinet`: 404.

**Data integrity.**
- No migrations. The demo is still at 107 migrations, the pilot at 86 and dev at 83.
- The demo's fingerprint after the deployment and the smoke tests is identical to the one taken before. The tests' auth log rows (63) and flow states (8) were removed after the run, and so were their test mails.
- The baselines and footprints of the demo, the pilot and the dev database are unchanged.
- The catalog is unchanged, and the pilot and dev were not touched.

### Mandatory pre-hosting readiness check

Before the app is hosted anywhere, check that a closed `/sign-up` answers a real 404, and never a 500, on the hosting setup.

Self-registration is closed outside the demo. The proxy rewrites that page to `/_not-found` (M16). This Next version fetches a rewrite over HTTP from localhost, so on a server bound to another address the rewrite fails with 500. The scratch preview at 127.0.0.7 shows this.

The local demo has self-registration open and never takes this path. V4 did not change it, and fixing it is outside the V4 release.
