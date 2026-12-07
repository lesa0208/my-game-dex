# Decorative headers V4

V4 gives My Game Dex the look of a collector's room. The headers become part of the room, standing on the top wooden board instead of sitting above a grid as web headings. V4 builds on the approved V1 system cards, the V2 open shelves and cabinet, and the V3 physical media, without changing any of them.

| Step | Scope | Status |
| --- | --- | --- |
| V4.1 | First prototype: three header concepts (3D lettering, illuminated sign, collector display) | reviewed; replaced by V4.1b |
| V4.1b | Collector room headers: the room's own objects around the title | reviewed; replaced by V4.1c |
| V4.1c | The headers recomposed after the original SNES reference: fewer objects, a dominant console, a wall neon sign | local, awaiting review |

## Earlier rounds

### V4.1

V4.1 compared three concepts on the same six headers:

- **A:** freestanding metal lettering.
- **B:** a dark-glass sign with a neon outline.
- **C:** the title between console illustrations and blank shells.

The review kept the component's architecture and dropped the concepts:

- **Metal lettering:** clean white type reads better.
- **Two consoles beside My Systems:** these repeat what the cards below already show.
- **Blank shells as decoration:** these look like missing games.
- **Neon outline on a UI card:** this reads as a button. A sign should look like a physical object.

### V4.1b

V4.1b brought seven generated room objects and placed several of them around each title. The review found that it read as a set of separate decorative images rather than a real room:

- The left side of the platform hero was crowded, and its console was too small.
- The centred title did not follow the reference.
- The acrylic sign, with its clear face, base and the picture showing through it, read as glass and a stand, not as a sign.
- The wall looked flat.
- Small pots, box stacks and comics were filling empty space.

## V4.1c: the headers recomposed

V4.1c is a prototype at `/design/headers`. Like `/design/shelves` and `/design/cabinet`, it is shown only where sample data is enabled, and no app page uses it yet.

The prototype shows:

- **My Systems:** above the existing system cards, in the Systems display's own `heading` slot.
- **Platform collection hero:**
  - Super Nintendo, above the existing game cabinet;
  - PlayStation, Nintendo 64, Game Boy and PlayStation 5;
  - ColecoVision, which has no console illustration;
  - Odyssey², which has neither an illustration nor a logo;
  - any of the 59 platforms, chosen from a list.
- **My Collection, Explore and Wishlist.** Explore keeps the page's own search form under its title.

The numbers are sample data. They come from the shelf preview's mock systems and games, or, for a platform outside that mock data, from fixed samples with no maker or year. Nothing is read from the catalog or from collector records. Each header shows only numbers the page already has:

| Header | Numbers |
| --- | --- |
| My Systems, My Collection | Systems, games and copies |
| Platform hero | Copies, games and "complete or sealed", with the maker and first year |
| Wishlist | Its number of games |

### The platform collection hero

The original SNES reference sets the direction. The hero has three zones with no visible borders between them:

- **Left: the console.**
  - The platform's approved console illustration is the dominant object, about a third larger than in V4.1b (166 units tall instead of 124), with its own proportions.
  - The desk lamp stands behind the console, mirrored so its shade hangs over the console. Only its arm and shade show, and its warm cone falls on the console from above.
  - The comics stand at the console's left, smaller, clear of the console and its controller.
  - The trailing planter hangs on the wall at the far left. Its top is cut by the wall's top, and its vines fall down the wall and over the board's edge.
- **Middle: the platform.**
  - The full name, in clean white type, aligned to the start as in the reference.
  - "My Collection" as secondary text, with the maker and first year after it, past a thin rule.
  - The existing numbers: larger, each with its icon, with quiet vertical rules between them.
- **Right: a wall neon sign.**
  - A dark, nearly opaque backing board.
  - A thin neon tube along its edge, with a bright, nearly white core and a violet glow inside and out.
  - The approved logo in the middle, unchanged.
  - It hangs on the wall above the board, a little turned, so its thickness shows on the near side. Its shadow falls on the wall, and violet light falls on the wall around it and on the board below.
  - It has no base, legs or support.
  - The framed pixel art hangs beside it, clear of it.

No platform has its own component. `platformDecor()` reads the console illustration from `consoleFor` and the logo from `SYSTEM_LOGOS`. Where a part is missing, the hero adapts:

- **No console illustration** (10 platforms, ColecoVision and Odyssey² among them): the lamp turns back and lights the comics.
- **No logo:** the sign carries the platform's name.

### The other headers

Each header uses only the objects that belong to it, and leaves room between them. Not every empty stretch of the board is filled.

| Header | At the title's start | At its end |
| --- | --- | --- |
| My Systems | The trailing planter at the wall's left end, then a small controller icon beside the title | The framed picture and the lit pixel star, with room between them |
| Platform hero | The planter, the comics, the lamp and the console | The framed picture and the neon sign |
| My Collection | (nothing) | The framed picture, lit by the desk lamp beside it |
| Explore | (the search form under the title) | The framed picture and the planter at the wall's right end (mirrored) |
| Wishlist | The lit pixel star | The planter at the wall's right end (mirrored) |

The box stack and the small plant are in no composition now. The comics appear only on the platform hero, next to the console.

### The room's objects

Seven objects were generated for the room in V4.1b. `scripts/prepare-decor-art.mjs` prepares them into `src/assets/decor` and leaves the original PNGs unchanged. V4.1c uses the same files; no asset was added or regenerated.

The script fixes three defects of the sources:

- The objects themselves were 98–99% opaque, so the wall showed through them.
- Matting residue sat at alpha 1–63: the box stack's backdrop glow, scattered specks, and patches between the plant's leaves.
- The antialiased edge carried the original backdrop's colour.

It re-ramps the alpha, removes leftover specks, recolours each edge pixel from its opaque neighbours, and crops and fits each image, without stretching, as WebP with lossless alpha. No shadow or light is baked into the images.

| Asset | Object | Size (px) | Mount |
| --- | --- | --- | --- |
| `decor-plant-trailing.webp` | Pothos in a wall planter, vines trailing to its left | 416 × 680 | hangs on the wall |
| `decor-desk-lamp.webp` | Retro metal desk lamp, lit bulb; the shade faces left | 366 × 560 | stands |
| `decor-comics-standing.webp` | Six upright retro comics, an original space hero on the front | 353 × 420 | stands |
| `decor-wall-frame.webp` | Wooden frame, original pixel-art landscape with an astronaut | 349 × 460 | on the wall |
| `decor-pixel-lamp.webp` | Amber pixel star lamp on a black base | 335 × 360 | stands |
| `decor-plant-small.webp` | Succulent in a dark pot (unused since V4.1c) | 267 × 320 | stands |
| `decor-box-stack.webp` | Three stacked retro boxes, original synthwave art (unused since V4.1c) | 600 × 344 | stands |

### How a scene is described

`DecorativeHeader` (`src/components/decor/decorative-header.tsx`) draws every header. A scene is data: which objects stand at the title's start and end, and for each object:

- its height, in units that are 1 px when the header is 1200 px wide;
- how far it moves in front of or behind the object before it;
- its depth;
- for a wall object, its height above the board;
- whether it stands at the board's very end;
- whether it is mirrored;
- the header width from which it is shown.

### Layers

Each part is its own element and rule, in the "V4.1c collector room" section of `globals.css`:

| Layer | Element | Notes |
| --- | --- | --- |
| Wall | `.decor-wall` | The plaster's fine grain and broad relief, and the ceiling's shade at the wall's top. It is not a light. |
| Lamp | `.decor-lamp-glow`, `-bulb`, `-cone`, `-pool` | Warm light on the wall around the shade, the bulb, the cone on what stands under the shade (screen blend), and a warm pool on the board |
| Star | `.decor-star-glow`, `-pool` | A golden glow on the wall, and a pool on the board |
| Neon sign | `.decor-neon-ambient`, `-pool`, `-body`, `-side`, `-face`, `-tube` | Violet light on the wall and the board; the turned body, its thickness, the dark backing board and the tube |
| Title | `.decor-title-block` | A real heading (h1 on a page, h3 in the prototype), the subtitle with the quiet facts, the numbers as a description list, and the page's own controls |
| Objects | `.decor-piece` | `-stand` on the board, `-hang` (a wall planter at the board's end), `-wall` (a frame, or the sign, above the board) |
| Depth | `.decor-occlusion`, `.decor-contact`, `.decor-reflect` | Shade on the wall behind an object, its contact shadow (a core and a soft penumbra, under its measured foot), and its faint mirror image on the board's top |
| The board | `WoodBoard` | The existing board, unchanged |

The V4.1b warm wash across the whole top of the header is gone. The light now comes only from the lamp, the star and the sign.

### Responsive

Sizes follow the header's own width (container query units), not the viewport, so the header fits any column. On narrower headers the objects go one by one, in this order of priority:

1. The title and the page's controls.
2. The numbers.
3. The console.
4. The neon sign.
5. The other objects.

| Header width | What goes |
| --- | --- |
| Below 1080 px | The planter and the framed picture on the platform hero; the picture on Explore |
| Below 900 px | The comics (first on the platform hero); the planters elsewhere |
| Below 760 px | The framed picture on My Systems and My Collection |
| Below 640 px | The lamp |
| Below 560 px | The neon sign |
| Below 460 px | The pixel star |

The platform's console always stays. Below 640 px, each number and its label sit on one line ("34 Copies"), wrapped onto rows without the rules, and the maker and year are hidden.

Measured header heights:

- **Desktop** (1440 and 1280 px): 160–209 px.
- **Tablet** (1024 and 768 px): 102–156 px.
- **Mobile** (390 and 320 px): mostly 102–146 px. The longest platform name is 188 px at 320 px, and Explore keeps its full search form (250–269 px).

No width scrolls sideways (checked at 1440, 1280, 1024, 768, 390 and 320 px). Text and controls never meet an object, and the planter's vines on the Systems display fall beside the cards, not over them.

### Accessibility

- Each header has exactly one heading, and its text is the page's or the platform's name.
- The numbers are a description list: each label is its `dt`, each number its `dd`.
- Every object, light and sign is `aria-hidden` or `alt=""`. The sign's logo repeats the heading.
- There is no animation or transition.
- In forced colours, the wall layer, the objects and the lights are removed, and the text stays.

### What stays unchanged

V4.1c changes only the V4 prototype's own files: the component, its asset table, its section of `globals.css`, the prototype page and this document. Since `main`, the stylesheet has only gained lines. No existing component uses the new classes. The following are all unchanged:

- the V1 system cards, the console illustrations and the logos;
- the V2 shelves, cabinet, wood textures and lighting;
- the V3 media and their proportions;
- game titles, counters, hover and focus behaviour, and the ownership star;
- the artwork rules and D15;
- navigation and business logic;
- the database, the catalog, authentication and collector data.

There is no new library, no WebGL and no animation.

### Intellectual property

The references include third-party characters and items: a plumber figure, a turtle figure, question-mark blocks and a framed character portrait. None of these is reproduced. The generated objects are generic and original:

- The comics show an original retro space hero.
- The framed picture shows an original pixel-art astronaut.
- The star is a plain pixel star.

None of them carries a brand or a game's character. The only logos are the platforms' own approved logos, on their own hero's sign. Features that appear only in the reference (favourites, tabs, a user level) are not added.

### Open decisions for V4.2

- Whether the compositions are approved as they are, and which pages get a header first.
- Whether a page's header replaces its current heading block. The view and sort controls of the Systems page could stand in the board's middle, where the room is quiet now.
- How the platform hero meets the existing featured display on a system's shelf page: above it, or instead of its heading.
