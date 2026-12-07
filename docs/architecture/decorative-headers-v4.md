# Decorative headers V4

V4 gives My Game Dex the look of a collector's room. The headers become part of the room, standing on the top wooden board instead of sitting above a grid as web headings. V4 builds on the approved V1 system cards, the V2 open shelves and cabinet, and the V3 physical media, without changing any of them.

| Step | Scope | Status |
| --- | --- | --- |
| V4.1 | First prototype: three header concepts (3D lettering, illuminated sign, collector display) | reviewed; replaced |
| V4.1b | Collector room headers: the room's own objects around the title | reviewed; replaced |
| V4.1c | Recomposed after the original SNES reference: a dominant console, a lamp, a wall neon sign | reviewed; replaced |
| V4.1d | Simplified: the console, the framed picture, the pixel star and a realistic neon sign in three variants | local, awaiting review |

## Earlier rounds

- **V4.1** compared metal lettering, a dark-glass sign and a display of consoles and blank shells. The review kept the component's architecture and dropped all three concepts.
- **V4.1b** placed seven generated room objects around each title. It read as separate decorative images: the left side was crowded, the console small, the title centred, and the acrylic sign read as glass on a stand.
- **V4.1c** recomposed the scene after the SNES reference: a larger console under a desk lamp, a planter, comics, and a wall neon sign. The review found the console and controller floating, the planter hanging in the air, and the sign reading as an HTML panel with a border radius and box shadows.

## V4.1d: simplified header and realistic neon sign

V4.1d is a prototype at `/design/headers`. Like `/design/shelves` and `/design/cabinet`, it is shown only where sample data is enabled, and no app page uses it yet.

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

The desk lamp, both plants, the comics and the box stack are kept in `src/assets/decor` and in the asset table, but no header uses them. No object replaces them.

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

### Open decisions

- Which sign variant: A, B or C.
- How to stand the consoles: a deeper top surface under the header, or header-specific console renders.
- Whether to make a line version of each logo for a true neon logo.
- Then extending the approved hero to all platforms. V4.2 waits for this approval.
