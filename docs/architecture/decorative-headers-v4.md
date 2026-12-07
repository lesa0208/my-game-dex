# Decorative headers V4

V4 gives My Game Dex the look of a collector's room. The headers become objects standing on the top wooden board instead of web headings above a grid. It builds on the approved V1 system cards, the V2 open shelves and cabinet, and the V3 physical media, without changing them.

| Step | Scope | Status |
| --- | --- | --- |
| V4.1 | Visual prototype: three header concepts on the existing top board, for page and platform headers | local, awaiting review |

## V4.1: visual prototype

V4.1 is a prototype at `/design/headers`, shown only where sample data is enabled, like `/design/shelves` and `/design/cabinet`. No app page uses it yet.

The prototype draws six headers: My Systems, My Collection, Explore, Wishlist, Super Nintendo and PlayStation. Each one appears in three concepts, all with the same content and the same board, so the concepts can be compared directly. It also shows each concept:

- above the existing system cards, in the Systems display's own `heading` slot;
- above the existing game cabinet;
- for any of the 59 platforms, chosen from a list.

Every text and count is sample data. Nothing is read from the catalog or from collector records.

### The three concepts

- **A: freestanding 3D lettering.** The title stands as satin metal letters on the board.
  - The depth shows their lit top faces, seen from just above.
  - A coloured light falls on the wall behind them, with a contact shadow and a faint reflection on the wood.
  - A platform header shows the approved logo as a cut-out instead, with the same depth, halo and reflection. The logo image itself is unchanged.
- **B: illuminated collector sign.** A compact sign of dark glass stands on two small feet.
  - It has a neon outline, a glass reflection and lit letters (or the logo).
  - Its light spills onto the wall and the wood.
  - It is only as wide as its content, so it never becomes a banner or a card.
- **C: collector display.** The title stands in the middle, with one or two objects at its sides.
  - The objects are approved console illustrations and the platform's blank shells. A shell is the representative model with no label (D15).
  - Each object stands on the board at its real relative size, with its own contact shadow and reflection.

### One component, separate layers

`DecorativeHeader` (`src/components/decor/decorative-header.tsx`) draws all three concepts. Its CSS is in the "V4.1 decorative headers" section of `globals.css`. Each part is its own element and rule, so it can be placed, resized, hidden or replaced on its own:

| Layer | Element | Notes |
| --- | --- | --- |
| Warm light | `.decor-wash` | The light from above on the wall. It is wider than the header and clipped by the wall, so it has no edge of its own. |
| Background light | `.decor-backlight`, `.decor-letters-halo`, `.decor-sign-spill` | In the platform's own glow colour (`THEMES`, the same colour as its system card's hover), else violet. |
| Title | `.decor-title` or `.decor-sign-title` | Always a real heading element (`as`: h1 on a page, h3 in the prototype). Its text is the accessible name; when a logo is drawn, the name stays as visually hidden text and the logo is `alt=""`. |
| Console illustration | `.decor-object-console` | The approved V1 illustration (`ConsoleArt`), unchanged. |
| Decorative objects | `.decor-object-media` | Blank shells drawn by `GameMedia`. New objects (see below) go here. |
| Contact shadows | `.decor-contact` | One under each object. |
| Reflections on the wood | `.decor-reflect`, `.decor-sign-pool` | A faint mirror image, clipped to the part of the board in front of the object. |
| The board | `WoodBoard` | The existing board (`open-shelf.tsx`), unchanged. On the Systems display the header uses the shelf's own top board; elsewhere it uses `DecorHeaderShelf`, a wall with one board. |

No single generated image of a whole scene is used.

### Every platform from one component

A platform header takes only the platform slug, and `platformDecor()` reads the rest from tables that already exist:

- the logo from `SYSTEM_LOGOS`;
- the console from `consoleFor`;
- the representative shell from `shelfFrame`;
- the light colour from `THEMES`, or `accentTheme`.

No platform has its own component. A platform without a logo shows its name in lettering. One without a console illustration has no console object, and one without a model has no shell. The "Any platform" section shows all 59.

### Responsive

Sizes follow the header's own width (container query units), not the viewport, so the header fits any column.

- **Desktop:** the header uses the full width. The title stays the main element, and the header is 112 to 163 px tall at 1440 px.
- **Narrower than 640 px:** concept C drops the objects at the title's end.
- **Narrower than 460 px:** concept C also drops the shells, and a platform's console stays, smaller.
- **Mobile:** headers are 56 to 86 px tall at 390 and 320 px.
- No width scrolls sideways (checked at 1440, 1280, 768, 390 and 320 px).

### Accessibility

- Each header has exactly one heading, and its accessible text is the page's or the platform's name.
- Every decorative layer is `aria-hidden` or `alt=""`.
- There is no animation or transition.
- In forced colours, the letters become plain text and the light layers are removed.
- axe (WCAG 2.0 to 2.2 A and AA) finds nothing on the prototype at 1440 or 390 px.

### What stays unchanged

V4.1 adds two new files and appends new CSS rules. It changes no existing line, and no existing component uses the new classes. The following are all unchanged:

- the V1 system cards, the console illustrations and the logos;
- the V2 shelves, cabinet, wood textures and lighting;
- the V3 media and their proportions;
- game titles, hover and focus behaviour, and the ownership star;
- the artwork rules and D15;
- navigation and business logic;
- the database, the catalog, authentication and collector data.

There is no new library, no WebGL and no animation.

### Intellectual property

The references include third-party characters and items (a plumber figure, a turtle figure, question-mark blocks, a framed character portrait). These are not reproduced, and they are not on the asset list. Decorations stay generic and unbranded.

### Assets needed for the reference's atmosphere

The three concepts can already be compared with existing CSS and approved images. The remaining gap to the references is the room's objects: the plant, the lamp and the books. CSS versions of these would look cheap, so they are not improvised.

These are the images to generate, in the style of the console illustrations in `src/assets/collection/consoles`:

- soft 3D render;
- warm key light from the upper front, with a faint violet rim light from behind;
- seen from slightly above, matching the board;
- no text, logos or brand marks, and no characters from games.

Each is a WebP with a transparent background and no baked floor or shadow, since the contact shadow and reflection are CSS layers. Each is delivered at twice its largest display size.

| File | Object | Viewing angle | Size (px) | Transparency | Position |
| --- | --- | --- | --- | --- | --- |
| `decor-plant-trailing.webp` | A trailing pothos in a small matte charcoal pot, leaves spilling over the pot's edge | Front, about 10° from above | 640 × 800 | Alpha, no shadow | The board's start or end, overhanging its front edge. Hidden below 640 px. |
| `decor-desk-lamp.webp` | A small retro desk lamp, dark metal shade, warm bulb visible under it. Its light on the wall and the board is CSS. | Three-quarter front, slightly from above | 600 × 720 | Alpha, no shadow, no light cone | The start, behind or beside the console (concept C). Hidden below 640 px. |
| `decor-book-stack.webp` | Five upright hardcover books or guides with plain, unprinted spines in muted red, teal, ochre and brown, one leaning | Front, slightly from above | 560 × 480 | Alpha, no shadow | The start, between the plant or lamp and the console. Hidden below 640 px. |
| `decor-plant-small.webp` | A small snake plant or succulent in a dark ceramic pot | Front, slightly from above | 400 × 520 | Alpha, no shadow | The end, after the title or the shells. Hidden below 640 px. |
| `decor-wall-frame.webp` (optional) | A small dark wooden frame with original, abstract pixel art (a landscape or a pattern, no game character), hung on the wall | Front, eye level | 520 × 600 | Alpha, no shadow | On the wall above the end of the board, behind the objects. Hidden below 768 px. |

Each image would be one more `DecorObject` kind (an image with an aspect ratio). It would be placed in the same `.decor-objects` row, with its own contact shadow and reflection. Nothing else in the component changes.

### Open decisions for V4.2

- Which concept, or which combination, becomes the direction (for example, B for page headers and C for platform headers).
- Whether the stats line stays above the title (A, C) or inside the sign (B), and how the real pages' numbers (games, copies, favourites) are shown.
- Which pages get a decorative header first, and whether a page's header replaces its current heading block or stands above it.
- Whether to generate the assets above, and which of them.
