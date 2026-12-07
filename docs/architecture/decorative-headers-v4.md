# Decorative headers V4

V4 gives My Game Dex the look of a collector's room. The headers become part of the room, standing on the top wooden board instead of sitting above a grid as web headings. V4 builds on the approved V1 system cards, the V2 open shelves and cabinet, and the V3 physical media, without changing any of them.

| Step | Scope | Status |
| --- | --- | --- |
| V4.1 | First prototype: three header concepts (3D lettering, illuminated sign, collector display) | reviewed; replaced by V4.1b |
| V4.1b | Collector room headers: the room's own objects, My Systems, the platform collection hero, My Collection, Explore, Wishlist | local, awaiting review |

## V4.1: first prototype

V4.1 compared three concepts on the same six headers:

- **A:** freestanding metal lettering.
- **B:** a dark-glass sign with a neon outline.
- **C:** the title between console illustrations and blank shells.

The review kept the component's architecture and dropped the concepts:

- **Metal lettering:** clean white type reads better.
- **Two consoles beside My Systems:** these repeat what the cards below already show.
- **Blank shells as decoration:** these look like missing games.
- **Neon outline:** this reads as a UI button. A sign should look like a physical object.

## V4.1b: collector room headers

V4.1b is a prototype at `/design/headers`. Like `/design/shelves` and `/design/cabinet`, it is shown only where sample data is enabled, and no app page uses it yet.

The prototype shows:

- **My Systems:** above the existing system cards, in the Systems display's own `heading` slot.
- **Platform collection hero:**
  - Super Nintendo, above the existing game cabinet;
  - PlayStation, Nintendo 64, Game Boy and PlayStation 5;
  - ColecoVision, which has no console illustration;
  - Odyssey², which has neither an illustration nor a logo;
  - any of the 59 platforms, chosen from a list.
- **My Collection, Explore and Wishlist:** each with its own arrangement. Explore keeps the page's own search form under its title.

The numbers are sample data. They come from the shelf preview's mock systems and games, or, for a platform outside that mock data, from fixed samples with no maker or year. Nothing is read from the catalog or from collector records. Each header shows only numbers the page already has:

| Header | Numbers |
| --- | --- |
| My Systems, My Collection | Systems, games and copies |
| Platform hero | Copies, games and "complete or sealed", with the maker and first year |
| Wishlist | Its number of games |

### The room's objects

Seven objects were generated for the room. Each was identified by inspecting it, since the source file names differ: for example, the comics came as "books" and the star as a "pixel lamp".

`scripts/prepare-decor-art.mjs` prepares them into `src/assets/decor` and leaves the original PNGs unchanged. The sources have a real alpha channel, with three defects:

- The objects themselves were 98–99% opaque, so the wall showed through them.
- Matting residue sat at alpha 1–63. This includes the violet and orange glow the box stack was rendered in, scattered specks, and patches between the plant's leaves.
- The antialiased edge carried the original backdrop's colour, which showed as a red or yellow fringe on the dark wall.

The script fixes these in four steps:

1. It re-ramps the alpha. Below a per-image floor it becomes 0, so the residue goes. Above 245 it becomes 255, and the edge in between stays soft.
2. It removes any leftover specks.
3. It recolours each edge pixel from the opaque pixels next to it. The objects' own orange and violet rim lights, the plant's thin leaves and stems, and the lamp's bulb are untouched.
4. It crops each image to its object and fits it to twice its largest size in a header, without stretching, as WebP with lossless alpha.

No shadow or light is baked into the images. All of it is CSS.

| Asset | Object | Size (px) |
| --- | --- | --- |
| `decor-plant-trailing.webp` | Pothos in a dark pot, vines trailing to its left | 416 × 680 |
| `decor-desk-lamp.webp` | Retro metal desk lamp, lit bulb; the shade faces left | 366 × 560 |
| `decor-comics-standing.webp` | Six upright retro comics, an original space hero on the front | 353 × 420 |
| `decor-plant-small.webp` | Succulent in a dark pot | 267 × 320 |
| `decor-wall-frame.webp` | Wooden frame, original pixel-art landscape with an astronaut | 349 × 460 |
| `decor-pixel-lamp.webp` | Amber pixel star lamp on a black base | 335 × 360 |
| `decor-box-stack.webp` | Three stacked retro boxes with original synthwave art | 600 × 344 |

### The compositions

`DecorativeHeader` (`src/components/decor/decorative-header.tsx`) draws every header. A scene is data: which objects stand at the title's start and end, and for each object:

- its height, in units that are 1 px when the header is 1200 px wide;
- how far it moves in front of or behind the object before it;
- its depth;
- for a frame, its height on the wall;
- the header width from which it is shown.

The same seven objects make a different arrangement on each page:

| Header | At the title's start | At its end |
| --- | --- | --- |
| My Systems | The trailing plant at the board's left end, then a small controller icon beside the title | The framed picture, the lit star in front of it, the box stack, the small plant |
| Platform hero | The trailing plant, the comics, the platform's console, and the desk lamp lighting both | The framed picture behind the acrylic sign, then the small plant (centred title) |
| My Collection | The comics, the box stack, and the lamp lighting them | The framed picture and the small plant |
| Explore | (the search form) | The framed picture, the comics, the lamp, and the trailing plant at the board's right end |
| Wishlist | The lit star and the small plant | The comics and the box stack |

These choices follow from the objects themselves:

- The lamp's shade faces left, so whatever it lights stands at its left.
- My Systems has no console, because the cards below show every console.
- The platform hero shows no blank shells.

### The platform collection hero

A platform hero takes only the platform slug. `platformDecor()` reads the rest from tables that already exist:

- the console illustration, from `consoleFor`;
- the logo, from `SYSTEM_LOGOS`;
- the light colour, from `THEMES`, or else `accentTheme`.

No platform has its own component. Where a part is missing, the hero adapts:

- **No console illustration** (10 platforms, Odyssey² among them): the room stays, and the lamp lights the comics.
- **No logo:** the sign carries the platform's name.

The sign is a slab of clear acrylic:

- It stands in a dark base whose light strip lights the slab from below, in the platform's colour.
- It is turned slightly towards the title, so its lit edge shows its thickness.
- The approved logo sits on it unchanged.
- The wall and the framed picture show through it.
- It has a glare across its face, light behind it on the wall, a pool of light and a reflection on the board.

### Layers

Each part is its own element and rule, in the "V4.1b collector room" section of `globals.css`:

| Layer | Element | Notes |
| --- | --- | --- |
| Warm light | `.decor-wash` | The light from above on the wall. It is wider than the header and clipped by the wall. |
| Lamp | `.decor-lamp-bulb`, `-cone`, `-pool` | The bulb, its cone falling down and left over what stands under the shade (screen blend), and a warm pool on the board |
| Star | `.decor-star-glow`, `-pool` | A golden glow on the wall (and on the frame behind it), and a pool on the board |
| Sign | `.decor-sign-backlight`, `-pool`, `-slab`, `-edge`, `-panel`, `-glare`, `-base` | The light behind it is the platform's colour with a faint violet; violet alone where the platform has no colour |
| Title | `.decor-title-block` | A real heading (h1 on a page, h3 in the prototype), its subtitle, the `Stat` numbers as a list, one quiet line of facts, and the page's own controls |
| Objects | `.decor-piece` | `-stand` on the board, `-drape` (its pot on the board, its vines in front of the board's edge, casting their shadow on it), `-wall` (a frame above the board, with its shadow on the wall) |
| Depth | `.decor-occlusion`, `.decor-contact`, `.decor-reflect` | Shade on the wall behind an object, its contact shadow (a core and a soft penumbra, under its measured foot), and its faint mirror image on the board's top |
| The board | `WoodBoard` | The existing board, unchanged |

No single generated image of a whole scene is used.

### Responsive

Sizes follow the header's own width (container query units), not the viewport, so the header fits any column. Objects are hidden from the narrowest headers first:

- the trailing plant and the framed picture from 900–1080 px;
- the comics and the small plant from 640–900 px;
- the platform's sign from 560 px.

The platform's console always stays.

- **Desktop** (1440 and 1280 px): the full room. Headers are 155–202 px tall.
- **Tablet** (1024 and 768 px): the main objects. Headers are 102–157 px tall.
- **Narrower than 640 px:** the title and its numbers come first. Text aligns to the start, the numbers sit on one line each ("34 Copies"), and the maker and year are hidden.
- **Mobile** (390 and 320 px): most headers are 102–132 px tall. The longest platform name is 198 px at 320 px, and Explore keeps its full search form.
- No width scrolls sideways (checked at 1440, 1280, 1024, 768, 390 and 320 px).
- The vines on the Systems display fall beside the cards, not over them.

### Accessibility

- Each header has exactly one heading, and its text is the page's or the platform's name.
- The numbers are a description list.
- Every object, light and sign is `aria-hidden` or `alt=""`. The sign's logo repeats the heading.
- There is no animation or transition.
- In forced colours, the objects and lights are removed and the text stays.

### What stays unchanged

V4.1b adds new files and appends new CSS rules. It changes no existing line, and no existing component uses the new classes. The following are all unchanged:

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
- The boxes show abstract synthwave art.
- The star is a plain pixel star.

None of them carries a brand or a game's character. The only logos are the platforms' own approved logos, on their own hero.

### Open decisions for V4.2

- Whether the compositions are approved as they are, and which pages get a header first.
- Whether a page's header replaces its current heading block. The view and sort controls of the Systems page could stand in the board's middle, where the room is quiet now.
- How the platform hero meets the existing featured display on a system's shelf page: above it, or instead of its heading.
