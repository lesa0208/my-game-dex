# Physical media V3

V3 adds physical media models to the shelves, one batch at a time. It starts from the inventory in [physical-media-inventory-v3.md](physical-media-inventory-v3.md). This document records what each batch added and how the models are defined.

| Batch | Scope | Status |
| --- | --- | --- |
| V3.1 | DVD-style keep cases (PlayStation 2, Xbox, Xbox 360, GameCube, Wii, Wii U) and the shared model definitions | approved (f6323fa), completed |

Product decisions (V3.1 approval): Recently Added uses option B (keep cases rise into the upper padding; existing models keep their size); the Xbox case keeps its embossed "XBOX" text, to be reevaluated once authentic approved artwork exists; the current mixed-shelf sizing and title overlays are kept. Visual refinements are in the V6 backlog (`shelves-v2.md`).

## V3.1: DVD-style keep cases

### Source assets

The owner supplied seven front-view references in `design-references/v3/dvd-cases/`, outside Git. The files have descriptive names, not the brief's names. Each was inspected and mapped by its content:

| Reference file | Model | What identifies it |
| --- | --- | --- |
| `Glossy Black Game Case.png` | `ps2-black` | Black keep case, no header |
| `Glossy Blue Game Case on Transparent Background.png` | `ps2-blue` | Navy blue keep case, no header |
| `Neon Green Empty Xbox Case.png` | `xbox` | Green case, "XBOX" moulded in a band above the sleeve |
| `Translucent Lime-Green Xbox Game Case Template.png` | `xbox-360` | Lime case, white and green header printed on the insert |
| `Dark GameCube Case Front View.png` | `gamecube` | Dark case, curved header line on the insert |
| `Photorealistic Wii Case Template.png` | `wii` | White case, white curved header on the insert |
| `Blue Wii U-Style Game Case Template.png` | `wii-u` | Blue case, blue curved header on the insert |

Every reference is an RGBA PNG with real transparency, not a baked background. The canvases are 1055 × 1491, except the blue PS2 (1254 × 1254) and the Xbox 360 (1052 × 1494).

Defects found and fixed:

- **The case body was not quite opaque.** It had alpha 252–253, so the wood would show faintly through it. It is now made fully opaque.
- **Coloured fringes outside the case** were left over from background removal: green around the Xbox cases, blue around the blue PS2 and the Wii U, and magenta specks on the Xbox 360 and the Wii. Between 22,000 and 61,000 faint pixels per image were cleared.
- **The antialiased rim carried the fringe colour.** Between 350 and 3,060 rim pixels per image took the colour of their nearest solid neighbour.

Nothing else was changed. The silhouettes, the moulded and printed details, the plastic borders and the sleeve reflections are the references' own. No asset was generated or redrawn.

### Preparation

[`scripts/prepare-keep-cases.mjs`](../../scripts/prepare-keep-cases.mjs) reads the references' folder and writes the WebP images and their `manifest.json` entries. Run it with `node scripts/prepare-keep-cases.mjs <path to design-references/v3/dvd-cases>`. It follows the existing conventions in `derive-collection-art.mjs`:

- each case is cropped to its own box;
- it gets the shared transparent padding, 3% of its larger side;
- it is fitted into 600 px with lanczos3 and a mild sharpen;
- it is written as WebP at quality 90 with full alpha quality.

Aspect ratios are kept, so the cases are never stretched to one size.

The front cover area is measured by hand on zoomed corner crops. It runs from the hinge line and the top edge of the clear sleeve to the sleeve's inner right and bottom edges. The script writes it as percentages of the image.

### Production assets

| Model | Image | Size | Object (w ÷ h) | Cover area (left, top, width, height, % of image) | Cover w ÷ h | Bottom pad (% of width) |
| --- | --- | --- | --- | --- | --- | --- |
| `ps2-black` | 430 × 600 | 10 KB | 0.701 | 5.52, 5.26, 87.54, 89.42 | 0.702 | 3.90 |
| `ps2-blue` | 443 × 600 | 11 KB | 0.723 | 5.74, 5.58, 87.13, 89.24 | 0.721 | 3.83 |
| `xbox` | 436 × 600 | 12 KB | 0.710 | 6.12, 7.61, 85.90, 86.93 | 0.718 | 3.90 |
| `xbox-360` | 429 × 600 | 15 KB | 0.699 | 6.56, 4.96, 86.51, 90.22 | 0.686 | 3.92 |
| `gamecube` | 434 × 600 | 12 KB | 0.707 | 5.48, 4.89, 88.12, 89.42 | 0.713 | 3.93 |
| `wii` | 434 × 600 | 7 KB | 0.707 | 5.48, 5.02, 87.58, 89.23 | 0.710 | 3.93 |
| `wii-u` | 434 × 600 | 13 KB | 0.707 | 5.56, 4.88, 87.78, 89.58 | 0.709 | 3.92 |

A real DVD keep case is 135 × 190 mm, which is 0.711. The references are between 0.699 and 0.723.

A DVD cover insert's front is about 0.705. That is within the 6% tolerance (`LABEL_FIT_TOLERANCE`) of every cover area, so a real cover scan would be accepted without stretching.

### Physical proportions and regional packaging

Checked against references (Wikipedia's keep case and DVD case articles, collector sources). Uncertain points are marked.

| Platform | Case | Regions drawn | Notes |
| --- | --- | --- | --- |
| PlayStation 2 | 190 × 135 mm keep case | all | Black is the standard case. Navy blue cases appear in some later PAL releases and a few others, and Platinum releases differ. Colour can't be told from the region, so blue is drawn only from verified packaging. The early CD-ROM releases came in the same case. |
| Xbox | 190 × 135 mm keep case, green | all | Green is the standard colour. North American Platinum Hits cases are silver, which isn't drawn. Whether the "XBOX" band is moulded on every real case, or printed on the cover, is **uncertain**. |
| Xbox 360 | 190 × 135 mm keep case, green | all | The header band is printed on the insert, and a full cover scan includes it. |
| GameCube | about 190 × 135 × 14 mm (North American and PAL) | North America, PAL | Japanese GameCube games came in a much smaller case, about 149 × 107 mm. It isn't drawn, so they get the placeholder, and so does a copy whose region isn't recorded. The North American size comes from a reproduction case listing: **approximately confirmed**. |
| Wii | 190 × 135 mm keep case, white | all | — |
| Wii U | treated as a 190 × 135 mm keep case, blue | all | No reliable source gives the Wii U case's height: hobbyist sources disagree between Wii size and Blu-ray size (about 171 mm). The reference has a keep case's proportions, so it is drawn as one. **Uncertain.** |

The case is the platform's standard retail case, not the release's verified packaging. Every keep case is marked `representative`, as `data-media-basis="representative"` on the page.

A collector's box is never inferred: the shelf draws the platform's case for every copy, whatever its completeness, as it draws loose cartridges whatever their box.

### Model selection rules

`physicalMedia` in `src/features/shelf/copies.ts` adds a `KEEP_CASES` table. A copy, claim, release or wish is drawn in its platform's case when both of these hold:

- its format is the platform's own disc (`dvd-rom`, plus `cd-rom` on the PS2; `gamecube-game-disc`; `wii-optical-disc`; `wii-u-optical-disc`), or no format is recorded;
- its region is one the case is right for: every region for five platforms, and North America and PAL only for the GameCube.

Anything else is the neutral placeholder: another disc, a Japanese GameCube copy, or a GameCube copy whose region isn't recorded.

A packaging variant (`caseVariant`, only `"blue"` for the PS2) is drawn only when it is passed from verified packaging. The catalog doesn't record a case colour today, so production always draws the standard case.

Each platform's shelf is framed for its case (`shelfFrame`). The existing cartridge and jewel-case rules are unchanged.

### Shared model definitions

`src/components/shelf/media-shells.ts` now holds every model in two tables:

- **`SHELLS`**, one per image: the image, the artwork area's corner rounding, the bottom padding (moved here from `game-cabinet.tsx`'s `SHELL_BOTTOM_PAD`, with the same values), and how a blank artwork area looks:
  - `dark`, the existing recess;
  - `light`, the HuCard;
  - `insert`, the keep case's own empty insert, with nothing drawn over it.

  The image size and the artwork area stay in `manifest.json`, written by the asset scripts.
- **`KINDS`**, one per media kind:
  - the object (`cartridge`, `card`, `jewel-case` or `keep-case`);
  - its shells (a standard shell, plus `regions` and `variants` where they differ: the SNES by region, the PS2 by colour);
  - the real size where checked;
  - the shelf height;
  - whether the shell is representative.

`shellFor`, `recessAspect`, `frameAspect`, `shelfShape` and the new `bottomPadFor`, `mediaObject`, `isRepresentative` and `physicalSize` read only these tables.

Adding a model in a later batch:

1. Its image and manifest entry, written by a script.
2. A `SHELLS` entry.
3. For a new kind: the kind in `MediaKind` (`browse.ts`), a `KINDS` entry, and the platform's rule in `physicalMedia` and `shelfFrame`. A case kind's id ends in `-case`, which `featured.ts` reads to ask for a case photo.

Every renderer draws through `GameMedia` or `shellFor`: the cabinet, the wishlist, Recently Added, the collection list, a copy's page, the release cards and the Game Details hero. No platform has its own component.

### Artwork

- **The `LABEL_KINDS` inconsistency is resolved.** The collection's label pilot was limited to the SNES cartridge, while the wishlist allowed any shell. Both now use one rule:
  - the exact release's approved artwork, in its own region;
  - on any drawn shell;
  - refused unless it fits the shell's artwork area (`recessAspect`, within `LABEL_FIT_TOLERANCE`), never cropped or stretched;
  - never on a placeholder, a claim or a private game.
- **The registry's `label` kind now also covers a case's front cover insert.** It is still a flat scan of one release's printed front, with its release and region required. The approval rules are unchanged.
- **The cover area is the whole insert, including any header band printed on it** (Xbox 360, Wii, Wii U, GameCube). A full cover scan therefore covers that band and doesn't duplicate it.
  - On the Xbox case the "XBOX" band is moulded plastic above the sleeve, so it stays visible over the cover.
- **Over a cover, a drawn sheen stands for the clear sleeve**: a gloss across the cover, with a bright edge along the hinge. The case's photograph isn't laid over the art, so nothing printed on the empty insert shows through. The plastic border stays visible around the cover.
- **Production artwork stays blank.** The registry is still empty and D15 is unresolved. A blank keep case shows its own empty insert as photographed, the header bands included.
- **Verification used synthetic artwork only.** The review used clearly marked "TEST LABEL" SVGs through the existing scratch-only label fixtures (`MGD_LABEL_FIXTURES`). One square cover checked that wrong proportions are refused.

### Shelf proportions

- **A keep case's shelf height is 1.12.** It is anchored on the PlayStation's 125 mm jewel case at 0.91: 0.91 × √(190 / 125). The Saturn case stays at 1.
- **Shelves without a keep case are unchanged.**
  - Every single-platform shelf, and every mixed shelf without a keep case, was pixel-identical before and after: 72 of 98 review screenshots.
  - The mixed cabinet (wishlist) sizes items relative to each other. A row with a keep case is about 23% taller than a row with a PlayStation case, and the other items keep their size.
- **Recently Added has a fixed stage, one Saturn case tall.** A keep case rises 12% above it into the shelf's top padding, so every other item keeps its approved size and the row keeps its height.
  - The other option scaled the whole shelf down when a keep case was present, which made the existing cases about 11% smaller. It was rejected.
- **The Game Details hero sizes a keep case by the stage's height**, so the tall case stays inside it. Cartridges and jewel cases are unchanged.

### Checks

- **`npm run shelf:test`:**
  - the selection rules for every platform and region, the GameCube's Japanese and region-unknown fallback, and formats that don't match;
  - colour never inferred from the region, the blue variant only when passed, and the shelf frames;
  - every prepared image against its manifest entry (size, alpha, transparent margins, opaque body, a cover inside the plastic border, own proportions).
- **`npm run app:shelf-layout-checks`** (V3.1 section, fixture games):
  - each keep-case platform's shelf at 320, 390, 1024 and 1440 px;
  - the representative marking with no colour inferred;
  - Recently Added with the cases on one baseline, inside the shelf;
  - axe WCAG 2.2 AA.

  Wishes for the fixture's games on these platforms can't be made: a wish names a platform its game is published on, and publishing one needs a published release. The wishes' models therefore come from `physicalMedia`, covered by `shelf:test`.
- **`app:physical-releases-checks`:** a PlayStation 2 DVD of unknown region is now drawn in its case. The Famicom cartridge still checks the plain shape for a format with no shell.

### Known limitations

- **The Wii U case's real height is unconfirmed.** It is drawn as a 190 mm keep case.
- **There is no Japanese GameCube case**, so those copies get the placeholder.
- **Packaging variants aren't recorded in the catalog** (case colour, Platinum Hits silver, PAL Platinum, Classics, special editions). The blue PS2 case is supported but never selected in production.
- **The Xbox "XBOX" band** is moulded in the reference and kept (product decision). A cover scan that has its own printed header would sit under it; this is reevaluated once authentic approved artwork exists.
- **The PS2's early Japanese CD-ROM packaging** isn't verified case by case.
- **Production shows no artwork** until D15 is resolved and approved artwork exists.
