# Physical media V3

V3 adds physical media models to the shelves, one batch at a time. It starts from the inventory in [physical-media-inventory-v3.md](physical-media-inventory-v3.md). This document records what each batch added and how the models are defined.

| Batch | Scope | Status |
| --- | --- | --- |
| V3.1 | DVD-style keep cases (PlayStation 2, Xbox, Xbox 360, GameCube, Wii, Wii U) and the shared model definitions | approved (f6323fa), completed |
| V3.2 | Regional variants: the Japanese Mega Drive cartridge, the North American Saturn long case, the Famicom cartridge, the Japanese GameCube package, the HuCard for the PC Engine and SuperGrafx (V3.2b) | approved (96a3509, V3.2b 2f540bb), completed |
| V3.3 | Blu-ray cases (PlayStation 3, 4 and 5, Xbox One, Xbox Series) | approved (276516d), completed |
| V3.4 | CD jewel cases: the Dreamcast's regional inserts and a generic jewel case (Mega-CD, PC Engine CD-ROM², PC-FX, Neo Geo CD, 3DO, CD-i, Atari Jaguar CD) | approved (7de3cec, with the Mega-CD fallback), completed |
| V3.5 | Handheld media: the DS, 3DS, PSP, PS Vita, Switch and Switch 2 retail cases (always the case), and the Game Boy Color, Game Gear, Lynx, Neo Geo Pocket and Pocket Color, WonderSwan and WonderSwan Color cartridges | approved (47834e4), completed |
| V3.6 | Retro media: the Master System, 32X, Neo Geo AES and MVS, Virtual Boy, Atari 2600, 5200, 7800 and Jaguar cartridges and the Famicom Disk System's disk card | approved (85dba6c, with the Master System's representative default), completed |
| V3.7 | Final integration: one rule, shell registry, renderer and label rule on every surface; permanent product rules; final inventory; consolidated V6 backlog | approved (a284409), completed |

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

[`scripts/prepare-photo-shells.mjs`](../../scripts/prepare-photo-shells.mjs) (named `prepare-keep-cases.mjs` in V3.1) reads the references' folder and writes the WebP images and their `manifest.json` entries. Run it with `node scripts/prepare-photo-shells.mjs dvd-cases <path to design-references/v3/dvd-cases>`. It follows the existing conventions in `derive-collection-art.mjs`:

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
| GameCube | about 190 × 135 × 14 mm (North American and PAL) | North America, PAL | Japanese GameCube games came in their own, smaller package (about 148 × 106 mm), drawn since V3.2b as `gc-jp-case`. A copy whose region isn't recorded gets the placeholder. The North American size comes from a reproduction case listing: **approximately confirmed**. |
| Wii | 190 × 135 mm keep case, white | all | — |
| Wii U | treated as a 190 × 135 mm keep case, blue | all | No reliable source gives the Wii U case's height: hobbyist sources disagree between Wii size and Blu-ray size (about 171 mm). The reference has a keep case's proportions, so it is drawn as one. **Uncertain.** |

The case is the platform's standard retail case, not the release's verified packaging. Every keep case is marked `representative`, as `data-media-basis="representative"` on the page.

A collector's box is never inferred: the shelf draws the platform's case for every copy, whatever its completeness, as it draws loose cartridges whatever their box.

### Model selection rules

`physicalMedia` in `src/features/shelf/copies.ts` adds a `KEEP_CASES` table. A copy, claim, release or wish is drawn in its platform's case when both of these hold:

- its format is the platform's own disc (`dvd-rom`, plus `cd-rom` on the PS2; `gamecube-game-disc`; `wii-optical-disc`; `wii-u-optical-disc`), or no format is recorded;
- its region is one the case is right for: every region for five platforms, and North America and PAL only for the GameCube.

Anything else is the neutral placeholder: another disc, or a GameCube copy whose region isn't recorded (a Japanese GameCube copy has its own package since V3.2b).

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
- **There was no Japanese GameCube case** in V3.1; V3.2b added it.
- **Packaging variants aren't recorded in the catalog** (case colour, Platinum Hits silver, PAL Platinum, Classics, special editions). The blue PS2 case is supported but never selected in production.
- **The Xbox "XBOX" band** is moulded in the reference and kept (product decision). A cover scan that has its own printed header would sit under it; this is reevaluated once authentic approved artwork exists.
- **The PS2's early Japanese CD-ROM packaging** isn't verified case by case.
- **Production shows no artwork** until D15 is resolved and approved artwork exists.

## V3.2: regional variants

V3.2 was reviewed in two rounds. The first (96a3509) accepted two references and rejected two. V3.2b added the owner's replacements for the rejected two and the approved HuCard rule.

Product decisions (V3.2b approval): the Famicom cartridge, the Japanese GameCube package and the HuCard rule are accepted, with their documented deviations in proportions and construction; the regional selection rules are kept. No further visual corrections in V3.2: the remaining aesthetic points are in the V6 backlog (`shelves-v2.md`).

### Source assets and historical review

The owner supplied the references in `design-references/v3/regional-variants/`, outside Git. They have descriptive names, so each was mapped by its content. The references are generated renders, not photographs of real items, so they were checked against collector and reference sources before any use.

| Reference file | Intended model | Verdict | Why |
| --- | --- | --- | --- |
| `Japanese Mega Drive Cartridge Render.png` | Japanese Mega Drive cartridge | **accepted** | Black shell with gripped sides and its own outline and locking tab: Japanese cartridges are a different, thicker shell than the Genesis and PAL one. The "MEGA DRIVE" header and red stripe are printed on the label, so they belong to the artwork area. |
| `Sega Saturn Longbox Case Mockup.png` | North American Saturn long case | **accepted** | North American Saturn releases came in a long jewel case, around VHS-case height, apart from some bundled copies. The black hinge is the case. The white "SEGA SATURN" band is printed on the insert, on every North American cover. |
| `Super Famicom Cartridge Close-Up.png` | Super Famicom cartridge | **not integrated** (approved) | PAL and Super Famicom cartridges share one moulding; only the North American cartridge differs. The approved PAL shell is therefore already the accurate Super Famicom shell. Everything that tells this reference apart (the "Nintendo", "スーパーファミコン" and "SUPER FAMICOM" logos) is printed on the label, which is artwork. |
| `Classic Nintendo Famicom Cartridge Render.png` | Famicom cartridge | **rejected**, replaced in V3.2b | The proportions were right, but the shell was drawn in the Famicom console's cream-and-red trim, with "FAMILY COMPUTER" and "Nintendo" moulded on it and a red band across. |
| `Nintendo GameCube Japanese Case Template.png` | Japanese GameCube case | **rejected**, replaced in V3.2b | A North American-style keep case, printed with one title's CERO "A" rating, player count and genre. CERO ratings only began in 2002, after the GameCube's Japanese launch. |
| `famicom-front.png` (V3.2b) | Famicom cartridge | **accepted**, with one documented deviation | A single-colour black shell with moulded grip ridges, a recessed label area and a narrower connector tab, and no branding, stripe or label. Its proportions are 1.587 against the real cartridge's 108 × 69 mm (1.565), within 1.5%. Black stands for the cartridge, as the representative colour: official cartridges came in many colours, which nothing records. **Deviation:** the moulded recess is about 2.42:1, wider than a real Famicom label (about 89.9 × 43.7 mm, 2.06:1). The artwork area is therefore a real label's proportions at the recess's full height, centred in it, so a real label scan fits without cropping or stretching. |
| `gamecube-jp-fron.png` (V3.2b; the file name lacks its last "t") | Japanese GameCube package | **accepted**, with one documented deviation | A clear plastic case in a blank paperboard outer sleeve, the clear case showing above and below it. There is no title art, rating, logo or text. Japanese single-disc packages measure about 147.9 × 105.9 × 15.3 mm (a caliper measurement; a protective case sold for them is 147 × 105 × 15 mm). That is much smaller than the 190 × 135 mm Western case, and the reference draws it at that size relative to the others. A 2001 report describes the Japanese package as a slipcase design, which this matches. No text source describes the construction in detail, so it is **consistent with the evidence but not independently confirmed**. **Deviation:** the reference is 0.685 wide for its height against the measured 0.716 (about 4% narrower); this is kept, not stretched. Two-disc packages are thicker (about 19.8 mm) but the same front size. |

### Preparation

`scripts/prepare-photo-shells.mjs regional-variants <folder> [model,…]` uses the V3.1 pipeline. V3.2b prepared only the two new models, so the approved images weren't rewritten.

- The alpha was checked: real transparency. The Saturn's clear plastic and the Japanese GameCube's clear case are effectively opaque in the renders.
- 19,000–29,000 faint fringe pixels were cleared per image, including the coloured specks under the Japanese GameCube package. Between 2,300 and 5,300 rim pixels took their nearest solid colour.
- The shared 3% padding was added, the image fitted into 600 px, and written as WebP at quality 90.

| Model | Image | Size | Object (w ÷ h) | Artwork area (left, top, width, height, % of image) | Area w ÷ h | Bottom pad (% of width) | Blank |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mega-drive-jp` | 600 × 410 | 30 KB | 1.506 | 15.15, 13.59, 69.53, 62.18 (the whole label) | 1.637 | 2.80 | dark recess, as every cartridge label |
| `saturn-na` | 411 × 600 | 24 KB | 0.666 | 13.76, 4.74, 79.13, 90.58 (the whole insert, the band included) | 0.598 | 4.16 | its own empty insert, the printed band showing |
| `famicom` | 600 × 391 | 31 KB | 1.587 | 15.39, 25.86, 68.70, 51.31 (a real label's proportions, centred in the recess) | 2.057 | 2.82 | dark recess, as every cartridge label |
| `gamecube-jp` | 422 × 600 | 16 KB | 0.685 | 4.33, 5.95, 91.33, 89.87 (the whole outer sleeve) | 0.715 | 4.03 | its own blank sleeve, as photographed |

### Kinds and sizes

- **Each model is a kind of its own:** `md-jp-cart`, `saturn-long-case`, `famicom-cart` and `gc-jp-case`. None is a regional shell of the Western kind. A kind's frame is shared by all its shells, so adding them there would have changed the frames, and the sizes, of approved shelves and of Recently Added.
- **The Japanese GameCube package's object type is new:** `sleeved-case`, a clear case in a paperboard sleeve. Its artwork is printed on the outside, so a cover on it gets a paper sheen, not the clear-sleeve gloss the keep and jewel cases get.
- **Shelf heights**, by the square-root rule (Saturn case = 1, PlayStation case = 0.91):
  - Japanese Mega Drive cartridge **0.72**, approximate: at the Genesis cartridge's width its reference is about 12% taller, so 0.68 × √1.12.
  - Saturn long case **1.19**, approximate: at a jewel case's 142 mm width its reference is about 213 mm tall, so 0.91 × √(213 / 125).
  - Famicom cartridge **0.68**, from its real 69 mm height: 0.91 × √(69 / 125).
  - Japanese GameCube package **0.99**, from its measured 148 mm height: 0.91 × √(148 / 125).
- **The frame a platform's shelf uses** comes from `frameFor` in `media-shells.ts`:
  - the platform's frame when every drawn copy is of its kind, so those shelves are unchanged;
  - the other kind when every copy is of that kind (a shelf of Japanese cartridges only);
  - no frame when both kinds are on one shelf: each stands at its real size relative to the other, as on a shelf of mixed systems.
- **Recently Added** frames each item by its own kind.
- **The Game Details hero** uses the shelves' rule for the game's region where it decides a shell (a Japanese Mega Drive, Famicom or GameCube game, a North American Saturn game). Every other hero is unchanged.

### Selection rules

| Platform | Record | Drawn as |
| --- | --- | --- |
| Mega Drive | generic cartridge (or none), North America or PAL | `md-cart` (unchanged) |
| Mega Drive | generic cartridge (or none), Japan | `md-jp-cart` (new) |
| Mega Drive | no recorded region | placeholder: the two shells differ (unchanged) |
| Saturn | CD (or none), Japan or PAL | `saturn-case` (unchanged) |
| Saturn | CD (or none), North America | `saturn-long-case` (new) |
| Saturn | no recorded region | placeholder (unchanged) |
| SNES | NTSC-J | the PAL shell, the same moulding as the Super Famicom (unchanged; no longer called an approximation) |
| NES | `nes-game-pak`, or a generic cartridge in North America or PAL | `nes-cart` (unchanged) |
| NES | `famicom-cartridge`, or a generic cartridge (or none) in Japan | `famicom-cart` (new, V3.2b) |
| NES | no recorded region | placeholder: the two shells differ (unchanged) |
| GameCube | its disc (or none), North America or PAL | `gc-case` (unchanged) |
| GameCube | its disc (or none), Japan | `gc-jp-case` (new, V3.2b) |
| GameCube | no recorded region | placeholder (unchanged) |
| PC Engine, SuperGrafx | `hucard`, or no recorded format | the approved HuCard (V3.2b, approved rule change) |
| PC Engine, SuperGrafx | any other recorded format | placeholder: never overridden |
| PC Engine CD-ROM² | anything | placeholder: a separate platform, never the HuCard (superseded in V3.4: the generic jewel case) |

A recorded format always wins over the region (an `nes-game-pak` copy is the NES Game Pak whatever its region).

The featured display follows the same rules:

- A mostly Japanese Mega Drive, NES or GameCube collection shows the Japanese shell.
- A North American Saturn collection shows the long case.
- The PC Engine and SuperGrafx displays show the HuCard.
- The Saturn's default display stays the Japanese and PAL case.

### The HuCard rule for the PC Engine and the SuperGrafx

- **The catalog's constraints:** `pc-engine` and `supergrafx` each allow exactly one media format, `hucard` (`platform_media_formats`, M1 reference seed). CD releases are the separate `pc-engine-cd` platform, and release formats are checked against the platform.
- **The rule (approved in V3.2b):** a copy, claim, release or wish on either platform is drawn as the HuCard when its format is `hucard` or not recorded. An explicitly recorded other format is never overridden: it stays the placeholder.
- **Where it lives:** in `physicalMedia` (`HUCARD_ONLY`), so every surface follows it.
- **Untouched:** catalog records are neither changed nor backfilled, and nothing infers that a collector owns the HuCard's packaging.

### Artwork

- **Eligibility:** the V3.1 rule is unchanged. The exact release's approved artwork, in its own region, fitting its artwork area, on a drawn shell only.
- **Japanese Mega Drive:** the artwork area is the whole label, header and stripe included, so a real label scan covers the printed "MEGA DRIVE" header instead of duplicating it.
- **Saturn long case:** the cover area is the whole insert, band included.
- **Famicom:** the artwork area has a real label's proportions.
- **Japanese GameCube:** the cover area is the whole outer sleeve.
- **Verification:** synthetic "TEST LABEL" fixtures (scratch only) checked placement on the Japanese and Genesis cartridges, both Saturn cases, the Super Famicom, the SuperGrafx HuCard, the Famicom cartridge and the Japanese GameCube sleeve. A square label was refused.
- **Production:** no authentic artwork; D15 is unchanged. No IGDB cover is ever used as a label or cover.

### Known limitations

- The Japanese Mega Drive cartridge's and the Saturn long case's real dimensions aren't measured; their shelf heights are approximate.
- The Famicom reference's moulded recess is wider than a real label; the artwork area follows the real label, not the recess.
- The Japanese GameCube reference is about 4% narrower than the measured package. Its construction matches a 2001 report but isn't confirmed by a detailed source.
- Famicom cartridges came in many colours; black is the representative colour, never a claim about a release.
- At small sizes, blank black cartridges (Japanese Mega Drive, Famicom) read close to the neutral placeholder (V6).
- Some North American Saturn copies (console bundles) came in a standard jewel case. The long case is the platform's representative packaging, and it is marked so.

## V3.3: Blu-ray cases

Product decisions (V3.3 approval): the PS3 and PS4 blank covers show the neutral dark recess rather than a possibly wrong header; the PS5, Xbox One and Xbox Series keep their standard headers; the platform's case is always shown, whatever the copy's completeness, condition or original packaging, and never claims the collector owns that packaging. Non-functional visual points are in the V6 backlog.

### Source assets and review

The owner supplied five references in `design-references/v3/blu-ray-cases/`, outside Git, each mapped by its content. They were checked against collector and reference sources:

| Reference file | Model | Case | Printed header (on the insert) |
| --- | --- | --- | --- |
| `Empty PS3 Blu-ray Game Case.png` | `ps3` | Clear Blu-ray case, its top section moulded with the Blu-ray Disc logo above the insert | "PS3" and a PlayStation Network logo |
| `Blank PS4 Game Case Mockup.png` | `ps4` | Blue case | "PS4" and "Only On PlayStation" |
| `Photorealistic PS5 Game Case Template.png` | `ps5` | Blue case | White band with "PS5" |
| `Xbox One Case Template.png` | `xbox-one` | Green case | Green band with "XBOX ONE" |
| `Xbox Series X Game Case Cover.png` | `xbox-series` | Green case | "XBOX SERIES X" band |

- **Sizes:** a Blu-ray case is 135 × 171.5 mm, and the PS4, PS5 and Xbox cases share that footprint (about 135 × 170 mm). The references are 0.778–0.794 wide for their height, against the real 0.787.
- **Case colours:** the case colours are the platforms' standard ones (PS3 clear, PS4 and PS5 blue, Xbox green). They are drawn as each platform's representative retail case.
- **Headers that vary by title:** the PS4 header's "Only On PlayStation" banner was printed on exclusive titles only, and the PS3 header's PlayStation Network logo also varies by title and era. Showing either on every blank case would be wrong for most games. These two cases therefore draw their blank cover area with the dark recess. Their cover area is still the whole insert, so approved artwork covers the header with its own print. The PS5 and Xbox headers are the same on every cover and show as photographed.

### Preparation

`scripts/prepare-photo-shells.mjs blu-ray-cases <folder>`, the V3.1 pipeline:

- real alpha;
- 47,000–78,000 faint fringe pixels cleared per image (the green and blue halos);
- the shared 3% padding, fitted into 600 px, WebP at quality 90.

| Model | Image | Size | Object (w ÷ h) | Cover area (left, top, width, height, % of image) | Cover w ÷ h | Bottom pad (% of width) | Blank |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ps3` | 475 × 600 | 17 KB | 0.779 | 5.27, 12.93, 88.66, 80.88 | 0.868 | 3.60 | dark recess |
| `ps4` | 482 × 600 | 16 KB | 0.792 | 4.71, 5.78, 90.07, 88.92 | 0.814 | 3.51 | dark recess |
| `ps5` | 481 × 600 | 13 KB | 0.790 | 4.71, 6.18, 89.72, 88.19 | 0.815 | 3.51 | its own insert |
| `xbox-one` | 484 × 600 | 15 KB | 0.794 | 4.71, 5.45, 90.33, 89.16 | 0.817 | 3.51 | its own insert |
| `xbox-series` | 480 × 600 | 17 KB | 0.789 | 4.63, 5.83, 90.23, 88.34 | 0.818 | 3.51 | its own insert |

The PS3 cover area starts below the case's moulded top section, as a Blu-ray insert does (about 130 × 150 mm, 0.867). The other covers run nearly the case's full height.

### Kinds, sizes and selection

- **Kinds:** `ps3-case`, `ps4-case`, `ps5-case`, `xone-case` and `xseries-case`, all keep cases.
  - **Real size:** 135 × 171.5 mm.
  - **Shelf height:** 1.07 (0.91 × √(171.5 / 125)), between the PlayStation jewel case (0.91) and a DVD keep case (1.12).
  - **Representative:** yes.
- **Sleeve:** every case keeps the clear sleeve's gloss over approved artwork, including the PS3 and PS4, whose blank cover is the dark recess. This uses the new `sleeve` flag on a shell.
- **Selection** (`physicalMedia`, `KEEP_CASES`): every region, for the platform's own disc or no recorded format.
  - The disc is `blu-ray-disc` on the PS3, PS4 and Xbox One, and `ultra-hd-blu-ray` on the PS5 and Xbox Series.
  - Another disc is never drawn in the case.
- **Retail case regardless of completeness:** the case is the standard presentation whatever the copy's completeness. It doesn't claim the collector owns the case.
- **No disc is drawn.**

### Artwork and checks

- **Artwork:** the V3.1 rule is unchanged: exact release, own region, fitting the cover area. D15 is unchanged and there's no authentic artwork.
- **Synthetic covers** (scratch only) were checked on all five cases. A square one was refused.
- **`shelf:test`:**
  - the five platforms' rules and frames;
  - formats that don't match;
  - no inferred variant;
  - each image against its manifest entry.
- **`app:shelf-layout-checks`:**
  - the five platforms' shelves at four widths, with axe;
  - Recently Added's Blu-ray cases one height, and shorter than a DVD case.

### Known limitations

- **Header era:** the references show one header design per platform. PS3 covers changed header style over the console's life (an earlier "PLAYSTATION 3" header), and Xbox Series covers vary ("XBOX SERIES X", "XBOX SERIES X|S", cross-generation headers). The blank PS5 and Xbox headers are representative, never a claim about a release.
- **Missing Xbox titles:** the demo catalog has one Xbox One game and no Xbox Series games, so on the demo these cases are reached mostly through unidentified copies and fixtures.
- **Thickness:** PS4 and PS5 cases are slightly thicker than a movie Blu-ray case. Front views don't show thickness.

## V3.4: CD jewel cases

Product decisions (V3.4 approval): one generic jewel case for the CD platforms; the Dreamcast's regional inserts; the standard PlayStation jewel case for multi-disc copies, with no model of its own; the references with invented covers are not used. North American, PAL and region-unknown Mega-CD copies are drawn in the generic jewel case as a representative visual model, not as historically confirmed regional packaging; authentic Mega-CD regional cases are a V6 item.

V3.4 adds the CD jewel cases: a generic jewel case shared by every platform whose games came in a standard jewel case with no printed template of its own, and the Dreamcast's jewel case with each region's standard printed insert. They use the shared `physicalMedia` rules and the same renderer; no platform has a component of its own.

### Source assets and review

The owner's references are in `design-references/v3/cd-cases` (outside Git, read only).

| Reference | Used as | Decision |
| --- | --- | --- |
| Transparent jewel case | `jewel-case` | prepared: a clear jewel case with no insert, its black tray showing through the lid |
| Dreamcast, orange corner and orange-and-white spine | `dreamcast-jp` | prepared: the Japanese insert |
| Dreamcast, blue band and blue spine | `dreamcast-pal` | prepared: the PAL insert |
| Dreamcast, white curved band, "Sega Dreamcast" spine (file named "PAL and NTSC-U") | `dreamcast-na` | prepared: the North American insert, by its print; the SEGA logo at the foot of the band removed (below) |
| Mega-CD, PC Engine CD-ROM² (two), PC-FX, Neo Geo CD, 3DO, CD-i, Atari Jaguar CD | none | not prepared: each insert carries an invented cover (a large platform logo over the whole insert, the "Compact Disc" mark), not a blank template. The cases themselves are standard jewel cases, so these platforms use the generic case. |
| PlayStation 4-disc | none | not prepared: an invented cover ("PAL", "4 Discs", a large logo). Seen from the front, a multi-disc case is the standard jewel case (below). |
| PlayStation charcoal | none | not requested; the approved PlayStation model is unchanged |

- **The North American publisher logo.** The North American Dreamcast band carries the publisher's logo at its foot, and the reference has SEGA's, which only Sega's own releases print. Like the PS3 and PS4 headers (V3.3), a blank shell must not show a mark that is wrong for most games, so the preparation fills that rectangle with the band's own white (`erase` in the batch). The swirl, the "Dreamcast" logo and the spine stay: every North American cover prints them.
- **The PAL band.** The PAL template's blue band sits inset on the black insert. Real PAL covers vary in how the band meets the edges; the band is kept as photographed.

### Preparation

`scripts/prepare-photo-shells.mjs cd-cases <folder>`, the V3.1 pipeline with two per-reference options:

- **`solid`:** the Dreamcast templates' bodies are slightly translucent edge to edge (alpha 240–249; the Japanese one down to 229), so the object is found, and its body made opaque, from that threshold rather than 250. Without it the Japanese insert's black showed translucent patches.
- **`erase`:** rectangles filled with the mean colour of the print around them (the North American SEGA logo).

| Model | Image | Size | Object (w ÷ h) | Cover area (left, top, width, height, % of image) | Cover w ÷ h | Bottom pad (% of width) | Blank |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `jewel-case` | 600 × 536 | 19 KB | 1.128 | 12.49, 6.12, 80.95, 87.76 | 1.033 | 2.81 | the black tray, as photographed |
| `dreamcast-jp` | 600 × 521 | 26 KB | 1.162 | 12.76, 5.60, 81.73, 88.31 | 1.065 | 2.82 | its own insert |
| `dreamcast-pal` | 600 × 527 | 35 KB | 1.149 | 14.76, 5.76, 79.47, 88.13 | 1.028 | 2.83 | its own insert |
| `dreamcast-na` | 600 × 528 | 27 KB | 1.147 | 13.27, 4.95, 80.95, 89.29 | 1.031 | 2.84 | its own insert |

A standard jewel case is 142 × 125 mm (1.136). Each cover area is the front insert's window, from the hinge line to the lid's inner edges, including the regional print, so a full cover scan covers that print instead of sitting under it.

### Kinds, sizes and selection

- **Kinds:** `jewel-case` (shell `jewel-case`) and `dc-case` (shells `dreamcast-jp`, `dreamcast-pal`, `dreamcast-na` by region), both jewel cases.
  - **Real size:** 142 × 125 mm, the PlayStation's jewel case. PAL Dreamcast cases are thicker; a front view doesn't show thickness.
  - **Shelf height:** 0.91, the PlayStation case's, so on a mixed shelf they stand at its height, below Blu-ray (1.07) and DVD cases (1.12).
  - **Representative:** yes. The case stands for the platform's standard packaging, whatever the copy's completeness; it never claims the collector owns the case.
- **Sleeve:** both keep the clear lid's gloss over approved artwork.
- **Selection** (`physicalMedia`, `JEWEL_CASES`): the platform's own disc (the catalog's `platform_media_formats`) or no recorded format.

| Platform | Disc | Regions | Shell |
| --- | --- | --- | --- |
| Dreamcast | `gd-rom` | Japan, PAL, North America | that region's insert |
| Dreamcast | `gd-rom` | not known, or another region | the generic case (the same case; only the print differs) |
| Mega-CD | `cd-rom` | Japan | the generic case |
| Mega-CD | `cd-rom` | North America, PAL, not known | the generic case, as a representative visual model (approved fallback) |
| PC Engine CD-ROM², PC-FX, Neo Geo CD, 3DO | `cd-rom` | every region, known or not | the generic case |
| CD-i | `cd-i-disc` | every region, known or not | the generic case |
| Atari Jaguar CD | `jaguar-cd` | every region, known or not | the generic case |

- **The Mega-CD.** Outside Japan, Mega-CD games came in a larger plastic case, not a jewel case. A North American source confirms it; for PAL copies it is the usual account, not confirmed by a source here. There is no reference for that case, so (as approved) those copies, and copies of no known region, are drawn in the generic jewel case: a representative visual model, never a claim about their packaging. No release data changes, and a release's cover must still fit the jewel case's cover area: a long-case scan is refused, never cropped or stretched.
- **Outer boxes.** North American 3DO, CD-i and Jaguar CD jewel cases often came inside a cardboard box. The case itself is drawn.
- **Another disc** is never drawn in the case, and no packaging variant applies to a jewel case.
- **The PlayStation multi-disc case.** Not added. The supplied reference has an invented cover. Seen from the front, a double-depth case looks the same as the standard jewel case, so a separate model would draw the same image. A copy's disc count alone would be an inference about its case, and the shelves' payload has no packaging code. Multi-disc PlayStation copies, a two-disc release in a `double-depth-jewel-case` among them, stay in the approved PlayStation case.
- **Featured displays:** each CD platform's display is its case, in the collector's dominant region (the Dreamcast's insert follows it).

### Artwork and checks

- **Artwork:** the V3.1 rule is unchanged: exact release, own region, fitting the cover area. D15 is unchanged and there's no authentic artwork. A jewel case's cover area is nearly square, so a portrait cover is refused.
- **Synthetic covers** (scratch only) were checked on the three Dreamcast inserts, the generic case on all seven of its platforms, and the PlayStation case for a two-disc release. A portrait one was refused, among them a long-case-shaped cover on a North American Mega-CD release, which is drawn in the generic case without it.
- **`shelf:test`:**
  - every platform's rules and frames, regions known and not;
  - formats that don't match;
  - no variant;
  - featured displays;
  - each image against its manifest entry.
- **`app:shelf-layout-checks`:** the eight platforms' shelves at four widths, with axe. Every copy is in its case whatever its completeness, the Mega-CD's North American and region-unknown copies are in the generic case, and each shelf's cases are one height.

### Known limitations

- **One generic case for seven platforms.** Their real jewel cases differ in small ways (tray colour, some double-depth cases, Japanese spine cards), and the generic case draws none of them. Each is representative, never a claim about a release.
- **No North American or PAL Mega-CD case:** the generic jewel case stands in for the larger case until authentic models exist (V6).
- **The Dreamcast NTSC-U reference's file name says PAL and NTSC-U;** it was assigned to North America by its print.
- **Few catalog releases:** the demo catalog has no published release on these platforms (and few published games on some: 2 on the Jaguar CD, Neo Geo CD and PC-FX). On the demo, these cases are reached through unidentified copies and wishes.

## V3.5: handheld physical media

Product decisions (V3.5 brief; approved as 47834e4, with the visual limitations below accepted and left for V6):

- **Permanent product rule.** The DS, 3DS, PSP, PS Vita, Switch and Switch 2 always show their retail case, whether or not the collector has the original packaging and whatever the copy's completeness. A later change must not switch them to bare cards or UMDs automatically.

- **The six modern handhelds are always drawn in their retail case.** That covers the DS, 3DS, PSP, PS Vita, Switch and Switch 2. The case is drawn whatever the copy records: its completeness (loose, incomplete, complete, sealed), its condition, whether the box is owned, its region, and the medium inside (card, cartridge or UMD). They are never drawn as the bare card or UMD. The supplied card and UMD images are kept for later and aren't integrated.
- **Showing the case is not an ownership claim.** Each case is marked representative, and the copy's completeness is unchanged.
- **Retro handhelds keep their cartridges.** The Game Boy and the Game Boy Advance keep their existing cartridges. New cartridges: the Game Boy Color, Game Gear, Atari Lynx, Neo Geo Pocket, Neo Geo Pocket Color, WonderSwan and WonderSwan Color.
- **The Game Boy Color cartridge is black.** Black, the dual-mode cartridge's colour, is the standard. The clear Game Boy Color-only cartridge is an alternative model, drawn only from verified packaging, never inferred from the title or the region.

The models use the shared `physicalMedia` rules and the same renderer, and no platform has a component of its own.

### Source assets and review

The owner's references are in `design-references/v3/handheld` (`cases/` and `cartridges/`, outside Git, read only). Each was identified by how it looks.

| Reference | Used as | Decision |
| --- | --- | --- |
| `cases/nds-case.png` | `nintendo-ds` | Prepared, with its proportions corrected (below). A clear case: the European one. North American and Japanese DS cases are black. |
| `cases/3ds-case.png` | `nintendo-3ds` | Prepared, with its proportions corrected and its band moved to the hinge edge (below). A white case, as in every region. |
| `cases/psp-case.png` | `psp` | Prepared. A clear UMD case with the black "PSP" header. |
| `cases/ps-vita-case.png` | `ps-vita` | Prepared. The blue case with the blue "PS Vita" header. |
| `cases/switch-case.png` | `switch` | Prepared. A clear case with the small red logo in the corner. |
| `cases/switch-2-case.png` | `switch-2` | Prepared. The red case with the red "Switch 2" banner. |
| `cartridges/gbc-black.png` | `gbc-black` | Prepared. The black dual-mode cartridge, with the Game Boy shell's notched corner. |
| `cartridges/gbc-transparent.png` | `gbc-clear` | Prepared as the clear variant. |
| `cartridges/game-gear-cartridge.png`, `atari-lynx-cartridge.png`, `neo-geo-pocket-cartridge.png`, `neo-geo-pocket-color-cartridge.png`, `wonderswan-cartridge.png` | `game-gear`, `lynx`, `neo-geo-pocket`, `neo-geo-pocket-color`, `wonderswan` | Prepared. |
| `cartridges/wonderswan-color-cartridge.png` | `wonderswan-color` | Prepared, with its proportions corrected (below). |
| `cartridges/nds-cartridge.png`, `3ds-cartridge.png`, `switch-cartridge.png`, `switch-2-cartridge.png`, `ps-vita-cartridge.png`, `psp-umd.png` | none | Not integrated (product decision). Kept for later. |

Three references needed corrections:

- **The DS and 3DS cases were drawn landscape**, at 1.14 and 1.11. The real case is 122 × 135 mm (0.904; the Keep case article's figures, height first as for the DVD case). The preparation's new `stretch` option resamples only plain rows to that aspect: the insert and frame above and below the logo, chosen to avoid the logo and the case's moulded clips. The "NINTENDO DS" and "NINTENDO 3DS" logos keep their own proportions, and no pixel is redrawn. The clips in the stretched rows are about 1.6 times taller than photographed.
- **The 3DS reference printed its white band at the case's opening edge.** Every 3DS cover prints it at the hinge edge, as the DS's does. The new `move` option moves the band's columns, with the frame segment above and below them, to the hinge side. The logo reads as before, and the clasp stays at the opening edge.
- **The WonderSwan Color reference is wider than the WonderSwan's** (1.72 against 1.44), but WonderSwan Color games use the WonderSwan's cartridge shell. The plain rows of its label recess are stretched to the WonderSwan's aspect. Neither reference's real size is confirmed by a source.

### Preparation

`scripts/prepare-photo-shells.mjs handheld <folder>` uses the V3.1 pipeline. Two new per-reference options run after `erase` and before the object is found:

- **`move`:** moves a band of columns.
- **`stretch`:** resamples rows to a real aspect. `cover` stays in the reference's own pixels and is mapped through the stretch.

| Model | Image | Object (w ÷ h) | Artwork area (left, top, width, height, % of image) | Area w ÷ h | Bottom pad (% of width) | Blank |
| --- | --- | --- | --- | --- | --- | --- |
| `nintendo-ds` | 545 × 600 | 0.904 | 6.59, 5.57, 87.13, 89.26 | 0.887 | 3.10 | its own insert |
| `nintendo-3ds` | 545 × 600 | 0.904 | 3.79, 5.58, 89.62, 89.46 | 0.911 | 3.11 | its own insert |
| `psp` | 360 × 600 | 0.576 | 6.19, 5.67, 84.89, 89.23 | 0.571 | 4.72 | its own insert |
| `ps-vita` | 470 × 600 | 0.770 | 5.61, 6.05, 86.67, 88.41 | 0.768 | 3.58 | its own insert |
| `switch` | 389 × 600 | 0.628 | 4.33, 5.21, 87.23, 89.57 | 0.632 | 4.33 | its own insert |
| `switch-2` | 384 × 600 | 0.618 | 5.52, 5.58, 86.46, 89.10 | 0.621 | 4.41 | its own insert |
| `gbc-black` | 535 × 600 | 0.886 | 14.65, 30.75, 70.70, 52.74 | 1.196 | 3.16 | dark recess |
| `gbc-clear` | 531 × 600 | 0.879 | 15.46, 31.86, 69.00, 54.83 | 1.114 | 3.23 | dark recess |
| `game-gear` | 600 × 507 | 1.197 | 10.30, 22.00, 79.33, 53.62 | 1.751 | 2.84 | dark recess |
| `lynx` | 600 × 561 | 1.074 | 5.90, 29.89, 87.87, 54.69 | 1.718 | 2.87 | dark recess |
| `neo-geo-pocket` | 600 × 558 | 1.080 | 11.15, 22.52, 77.28, 51.17 | 1.623 | 2.85 | dark recess |
| `neo-geo-pocket-color` | 600 × 543 | 1.111 | 11.30, 25.22, 76.69, 46.62 | 1.816 | 2.83 | dark recess |
| `wonderswan` | 600 × 428 | 1.438 | 8.00, 27.71, 84.35, 49.27 | 2.402 | 2.85 | dark recess |
| `wonderswan-color` | 600 × 427 | 1.438 | 8.55, 28.30, 86.30, 47.71 | 2.539 | 2.80 | dark recess |

- **A case's artwork area** is its whole insert, including the band or header every cover of the platform prints, so a full cover scan covers that print.
- **A cartridge's artwork area** is its label recess.

### Kinds, sizes and selection

| Platform | Kind | Shell | Real size (mm) | Shelf height | Representative | Drawn for |
| --- | --- | --- | --- | --- | --- | --- |
| Nintendo DS | `ds-case` | `nintendo-ds` | 122 × 135 | 0.95 | yes | every copy |
| Nintendo 3DS | `3ds-case` | `nintendo-3ds` | 122 × 135 | 0.95 | yes | every copy |
| PSP | `psp-case` | `psp` | 99 × 168 | 1.05 | yes | every copy |
| PS Vita | `vita-case` | `ps-vita` | 105 × 135 | 0.95 | yes | every copy |
| Nintendo Switch | `switch-case` | `switch` | 104 × 170 | 1.06 | yes | every copy |
| Nintendo Switch 2 | `switch2-case` | `switch-2` | 104 × 170 | 1.06 | yes | every copy |
| Game Boy Color | `gbc-cart` | `gbc-black`; `gbc-clear` as the `clear` variant | the Game Boy's | 0.66 | yes (colour) | `game-boy-game-pak` or no format |
| Game Gear | `gg-cart` | `game-gear` | not recorded | 0.60 (estimate) | no | `rom-cartridge` or no format |
| Atari Lynx | `lynx-cart` | `lynx` | not recorded | 0.57 (estimate) | yes (two mouldings) | `rom-cartridge` or no format |
| Neo Geo Pocket | `ngp-cart` | `neo-geo-pocket` | not recorded | 0.50 (estimate) | no | `rom-cartridge` or no format |
| Neo Geo Pocket Color | `ngpc-cart` | `neo-geo-pocket-color` | not recorded | 0.50 (estimate) | no | `rom-cartridge` or no format |
| WonderSwan | `ws-cart` | `wonderswan` | not recorded | 0.53 (estimate) | no | `rom-cartridge` or no format |
| WonderSwan Color | `wsc-cart` | `wonderswan-color` | not recorded | 0.53 (estimate) | yes (colour) | `rom-cartridge` or no format |

- **Shelf heights** use the square-root rule anchored on the PlayStation's 125 mm jewel case (0.91). The case sizes are the Keep case article's figures.
- **Estimated cartridge heights.** The retro cartridges' real sizes aren't confirmed by a reliable source, so their heights are estimated from their references beside the Game Boy cartridge.
- **The six modern handhelds (`HANDHELD_CASES`).** The case is returned before any format or region rule. That means every format (the catalog's `platform_media_formats` allows only the platform's own card or UMD, but any recorded value draws the case), every region known or not, and no packaging variant. Completeness and condition never reach `physicalMedia`.
- **The retro cartridges (`HANDHELD_CARTRIDGES`).** One shell in every region, for the catalog's generic `rom-cartridge` (their only format) or no recorded format. Another recorded format gets the placeholder.
- **The Game Boy Color.** `gbc-cart` is drawn for the Game Boy Game Pak or no recorded format. It is drawn clear only when `caseVariant` is `clear`, which nothing records yet: like the blue PlayStation 2 case, it awaits verified packaging data.
- **Featured displays:** each handheld's display is its case or cartridge, the same in every region.
- **Surfaces.** Every surface that draws physical media uses the same rule: My Collection, Wishlist, Recently Added, Featured, Game Details, Copy Details, mixed shelves and the List views (V3.7 made the Game Details hero follow it too; see V3.7, Surfaces).

### Artwork and checks

- **Artwork:** the V3.1 rule is unchanged: the exact release, its own region, fitting the artwork area. D15 is unchanged, and there's no authentic artwork.
- **Synthetic artwork** (scratch only, via `MGD_LABEL_FIXTURES`) was checked on every new model. A cover with the wrong proportions was refused.
- **`shelf:test`:**
  - every platform's rule, for every format, region and variant;
  - the six cases never yielding a card or UMD;
  - the Game Boy Color's variant;
  - featured displays;
  - each image against its manifest entry, with its real aspect.
- **`app:shelf-layout-checks`:** a collector with copies on all 13 platforms, checked at four widths:
  - every copy of the six (loose, incomplete, complete, sealed and not recorded; every region and none) in the one retail case, at one height, marked representative, never a card image;
  - the cartridges;
  - Recently Added on one baseline;
  - completeness unchanged in the database;
  - axe.

### Known limitations

- **Regional cases.** One case per platform. North American and Japanese DS cases are black (the model is the clear European one), DSi-only cases are white, and some Mario titles came in red DS and 3DS cases. North American Switch covers print a red banner across the top (the model has the small corner logo). These are V6 items. Each case is representative, never a claim about a release.
- **Corrected references:** the DS and 3DS proportions, the 3DS band and the WonderSwan Color proportions (above). The stretched clips on the DS case are slightly taller than real ones.
- **Unconfirmed cartridge sizes:** the Game Gear, Lynx, Neo Geo Pocket and WonderSwan heights are estimates.
- **The Lynx reference** shows the flat first moulding, which stands for both.
- **The WonderSwan Color reference** is the clear cartridge. Black and coloured ones exist, and nothing records which a copy is.
- **No console art** for the WonderSwan, WonderSwan Color and Switch 2 (the V1 cards' fallback), unchanged.

## V3.6: retro physical media

Product decisions (V3.6 brief): ten new models, through the shared `physicalMedia` rules, `media-shells.ts` and the same renderer, with no component of any platform's own. The Neo Geo AES and MVS cartridges are two different models. The Famicom Disk System is drawn as its disk card, never a Famicom cartridge. Platforms still without a model keep the neutral placeholder. The nine other models of the original V3.6 plan are deferred on purpose and don't block V3 (below).

### Source assets and review

The owner's references are in `design-references/v3/retro-media` (outside Git, read only), one front view per model. Each was identified by how it looks; every file's name matched its content.

| Reference | Used as | Decision |
| --- | --- | --- |
| `sega-master-system-front.png` | `master-system` | Prepared, at its measured proportions (below). The export (North American and PAL) cartridge: the label recess, the ribbed lower half and the moulded "SEGA Master System" plate. The Japanese Mark III cartridge is a different shell and isn't drawn. |
| `sega-32x-front.png` | `sega-32x` | Prepared, at its measured proportions. The rounded top shoulders and the moulded "SEGA 32X" mark. |
| `neo-geo-aes-front.png` | `neo-geo-aes` | Prepared, at its measured proportions. The raised centre of the top edge and the label recess under it; the ribbed lower edge. |
| `neo-geo-mvs-front.png` | `neo-geo-mvs` | Prepared at its own proportions (no reliable measurement). The light label strip at the top, the ribbing, the two screws and the moulded "MVS" plate: a different shell from the AES's. |
| `virtual-boy-front.png` | `virtual-boy` | Prepared, at its measured proportions. The wide body, the narrower connector edge and the moulded Nintendo mark and arrow. |
| `famicom-disk-system-front.png` | `famicom-disk` | Prepared at its own proportions (no reliable measurement). The yellow disk card without a shutter: the head window, the hub, the moulded "FAMICOM DISK SYSTEM" mark and Disk-kun, the light label panel and the moulded "NINTENDO" along the bottom. The hub's hole and the two corner holes are transparent. |
| `atari-2600-front.png` | `atari-2600` | Prepared, at its measured proportions. A plain cartridge with a full-face label recess and the narrower connector end. |
| `atari-5200-front.png` | `atari-5200` | Prepared, at its measured proportions. The ribbed sides and the moulded "ATARI 5200" mark under the label recess. |
| `atari-7800-front.png` | `atari-7800` | Prepared, at its measured proportions. The moulded "ATARI 7800 PROSYSTEM" header above the label recess. |
| `atari-jaguar-front.png` | `atari-jaguar` | Prepared, at its measured proportions. The cartridge's handle, whose opening is transparent, the label recess and the ribbed lower edge. |

Every shape is authentic. Seven references were drawn wider or narrower than their real cartridge. Each was resampled evenly to the measured size, every row together, so nothing is redrawn and no detail moves. Moulded marks are stretched by the same amount as the rest, at most 14% (the 5200's).

| Model | Measured (width × height, mm) | Reference (w ÷ h) | Drawn (w ÷ h) |
| --- | --- | --- | --- |
| `master-system` | 108 × 69 | 1.518 | 1.566 |
| `sega-32x` | 111 × 72 | 1.716 | 1.543 |
| `neo-geo-aes` | 190.5 × 146.05 | 1.418 | 1.306 |
| `virtual-boy` | 75.8 × 68.36 | 1.204 | 1.109 |
| `atari-2600` | 82 × 98 | 0.818 | 0.837 |
| `atari-5200` | 112 × 104 | 1.230 | 1.077 |
| `atari-7800` | 81 × 87 | 0.829 | 0.931 |
| `atari-jaguar` | 108 × 88.4 (handle included) | 1.378 | 1.221 |

The sizes are the ConsoleMods wiki's cartridge dimensions table (as quoted in search results; the page itself refuses automated reads), with the 2600's confirmed by AtariAge measurements and a museum record. Its column order isn't reliable in those quotes. Each orientation was taken from the cartridge's shape: the 5200's label is the 2600's turned on its side (AtariAge), and the 32X's cartridge is a landscape Mega Drive shape, slightly bigger. The Neo Geo MVS and the disk card (often quoted at about 71 × 76 mm, without a reliable source) keep their reference's proportions.

### Preparation

`scripts/prepare-photo-shells.mjs retro-media <folder>` uses the V3.1 pipeline, with `stretch` (V3.5) taking all of the object's rows. A new per-reference option, `span`, is the share of a row or column that must be solid to belong to the object (default 30%). The Jaguar uses 8%, since its handle's ends stand alone above the body and would otherwise be cut off.

| Model | Image | Object (w ÷ h) | Artwork area (left, top, width, height, % of image) | Area w ÷ h | Bottom pad (% of width) | Blank |
| --- | --- | --- | --- | --- | --- | --- |
| `master-system` | 600 × 395 | 1.566 | 8.91, 10.98, 82.38, 51.73 | 2.419 | 2.81 | dark recess |
| `sega-32x` | 600 × 401 | 1.543 | 17.98, 16.31, 65.09, 50.00 | 1.948 | 2.82 | dark recess |
| `neo-geo-aes` | 600 × 467 | 1.306 | 28.06, 5.10, 44.35, 39.37 | 1.447 | 2.81 | dark recess |
| `neo-geo-mvs` | 600 × 409 | 1.509 | 7.88, 9.26, 84.38, 11.06 | 11.192 | 2.85 | light label strip |
| `virtual-boy` | 600 × 545 | 1.109 | 16.49, 11.08, 66.79, 53.14 | 1.384 | 2.81 | dark recess |
| `famicom-disk` | 593 × 600 | 0.987 | 13.47, 58.35, 72.73, 22.11 | 3.251 | 2.86 | light label panel |
| `atari-2600` | 507 × 600 | 0.837 | 10.08, 11.09, 79.28, 75.08 | 0.892 | 3.33 | dark recess |
| `atari-5200` | 600 × 559 | 1.077 | 13.47, 11.21, 72.77, 63.85 | 1.223 | 2.80 | dark recess |
| `atari-7800` | 561 × 600 | 0.931 | 9.70, 15.97, 80.59, 74.45 | 1.012 | 3.05 | dark recess |
| `atari-jaguar` | 600 × 497 | 1.221 | 9.23, 33.99, 81.12, 41.17 | 2.379 | 2.80 | dark recess |

- **The artwork area** is the label recess: the label panel on the disk card and the top label strip on the MVS cartridge, where a real label goes. A release's approved label must fit it, never cropped.
- **The alpha channel** is cleaned as in V3.1: everything outside the object cleared, faint haze cleared, the body made opaque and the soft rim recoloured from its solid neighbours, so no background colour or halo survives. The references have no outer shadow. The Jaguar handle's opening and the disk card's holes stay fully transparent.

### Kinds, sizes and selection

| Platform | Kind | Shell | Real size (mm) | Shelf height | Representative | Drawn for |
| --- | --- | --- | --- | --- | --- | --- |
| Master System | `sms-cart` | `master-system` | 108 × 69 | 0.68 | no | `rom-cartridge` or no format; North American, PAL or no known region |
| 32X | `32x-cart` | `sega-32x` | 111 × 72 | 0.69 | no | `rom-cartridge` or no format, every region |
| Neo Geo AES | `aes-cart` | `neo-geo-aes` | 190.5 × 146.05 | 0.98 | no | `rom-cartridge` or no format, every region |
| Neo Geo MVS | `mvs-cart` | `neo-geo-mvs` | not recorded | 0.91 (estimate) | no | `neo-geo-mvs-cartridge` or no format, every region |
| Virtual Boy | `vb-cart` | `virtual-boy` | 75.8 × 68.36 | 0.67 | no | `rom-cartridge` or no format, every region |
| Famicom Disk System | `fds-disk` | `famicom-disk` | not recorded (about 71 × 76) | 0.71 (estimate) | yes (colour) | `famicom-disk-card` or no format, every region |
| Atari 2600 | `2600-cart` | `atari-2600` | 82 × 98 | 0.81 | yes (publishers' shells) | `rom-cartridge` or no format, every region |
| Atari 5200 | `5200-cart` | `atari-5200` | 112 × 104 | 0.83 | no | `rom-cartridge` or no format, every region |
| Atari 7800 | `7800-cart` | `atari-7800` | 81 × 87 | 0.76 | no | `rom-cartridge` or no format, every region |
| Atari Jaguar | `jaguar-cart` | `atari-jaguar` | 108 × 88.4 | 0.77 | no | `rom-cartridge` or no format, every region |

- **Shelf heights** use the square-root rule anchored on the PlayStation's 125 mm jewel case (0.91): 0.91 × √(height / 125). The MVS's height assumes its reference at the AES's width, and the disk card's assumes 76 mm.
- **`RETRO_CARTRIDGES`** (`copies.ts`): the 32X, Virtual Boy, Atari 2600, 5200, 7800 and Jaguar and the Neo Geo AES, for their only format (`rom-cartridge`) or none recorded; the MVS for its own `neo-geo-mvs-cartridge` or none. One shell in every region: the 32X's moulding is shared by every region and the Virtual Boy's Japanese and North American cartridges are identical (ConsoleMods). An AES copy recorded as an MVS cartridge, or the reverse, gets the placeholder.
- **The Master System** is drawn in the export cartridge for North American and PAL copies. The Japanese Mark III and Master System cartridge is a different shell (the platform's own note: not interchangeable), so a Japanese (or Korean) copy keeps the placeholder. A Sega Card is never drawn as a cartridge.
- **Representative default (approved correction):** a copy, release or wish of no known region, with no incompatible format recorded, is drawn in the standard export cartridge, the platform's representative model; so is a platform-only wish. The model is never a claim about the release's region or physical format, and nothing in the catalog or the collection changes.
- **The Game Details hero** follows the shelves for a selected release of known region: the platform's frame is its representative model only when no region is known (no release selected, or the release's region unknown). A Japanese Master System release's hero is the neutral box, as on the shelves (previously the hero fell back to the platform's frame for any region the shelves don't draw).
- **The Famicom Disk System** is drawn as the disk card, for `famicom-disk-card` or no format, never as a Famicom cartridge; an NES copy recorded as a disk card is still the placeholder.
- **Featured displays:** each platform's display is its cartridge or the disk card. A mostly Japanese Master System collection's display keeps the placeholder.
- **Surfaces.** Every surface that draws physical media uses the same rule: My Collection, Wishlist, Recently Added, Featured, Game Details, Copy Details, the List views and mixed shelves (V3.7 made the Game Details hero follow it too; see V3.7, Surfaces). The design cabinet (`retro-media`, `retro-mixed`) shows every model by name.

### Artwork and checks

- **Artwork:** the V3.1 rule is unchanged: the exact release, its own region, fitting the artwork area. D15 is unchanged, and there's no authentic artwork.
- **Synthetic labels** (scratch only, via `MGD_LABEL_FIXTURES`) were checked on every new model. Two labels with the wrong proportions were refused, and a Japanese Master System release's label is never drawn (it has no shell).
- **`shelf:test`:**
  - every platform's rule, for every format, region and variant;
  - AES and MVS kept apart;
  - the disk card never a cartridge;
  - the Master System's regions;
  - featured displays;
  - each image against its manifest entry, near its measured aspect.
- **`app:shelf-layout-checks`:** a collector with copies of every region and none on all ten platforms, at four widths. It checks:
  - each copy in its shell at one height (the Master System's Japanese copies the placeholder, its region-unknown ones the export cartridge);
  - Recently Added at their relative real sizes on one baseline;
  - completeness unchanged;
  - axe.

### Deferred (not part of V3)

The nine other models of the original V3.6 plan are deferred on purpose. They have no references, none is generated, and none blocks V3. Their platforms keep the neutral placeholder.

- **Sega:** the SG-1000 cartridge, the Sega Card (SG-1000 and Master System) and the Japanese Mark III and Master System cartridge.
- **Other consoles:**
  - the Intellivision, ColecoVision, Odyssey² and Vectrex cartridges;
  - the Channel F Videocart;
  - the 64DD disk.

### Known limitations

- **Resampled references:** seven references were resampled evenly to their measured proportions (above). Their moulded marks are stretched by the same amount, at most 14%. References photographed at the real proportions would replace them (V6).
- **Unconfirmed sizes:** the MVS cartridge and the disk card have no reliable measurement, so their proportions are their references' and their shelf heights are estimates.
- **Representative shells:**
  - 2600 cartridges came in many publishers' shells;
  - disk cards were also sold blue, with a shutter;
  - Codemasters, Tec Toy and other publishers made Master System and other cartridges of their own.
  
  Each model is the platform's standard shell, never a claim about a release.
- **The Neo Geo AES label** is drawn as the reference's recess under the raised top edge. A real AES label's exact extent would be confirmed with a verified release (V6).

## V3.7: final integration

V3.7 closes V3. It is a consolidation, not a visual iteration: every approved model, shelf and surface design (V1, V2, V3.1–V3.6) is unchanged. It checked the whole physical media system for duplicated logic, per-platform rendering, conflicting mappings and stale rules, fixed what it found, and recorded the permanent product rules, the final inventory ([physical-media-inventory-v3.md](physical-media-inventory-v3.md#final-inventory-v37)) and the consolidated V6 backlog (below).

### One path from a record to a drawn object

1. **The rule.** `physicalMedia(platform, format, region, caseVariant)` in `src/features/shelf/copies.ts` is the only place that decides a media kind. It reads its tables first (`HANDHELD_CASES`, `HANDHELD_CARTRIDGES`, `RETRO_CARTRIDGES`, `HUCARD_ONLY`, `KEEP_CASES`, `JEWEL_CASES`), then a short switch for the platforms whose shell depends on format and region together (SNES, NES, N64, Master System, Game Boy family, Mega Drive, PlayStation, Saturn, Dreamcast; the Famicom Disk System and the Japanese GameCube before the tables). Callers reach it through four thin wrappers that only read the record: `copyItem` and `copyMedia` (a copy), `releaseMedia` (a catalog release) and `wishMedia` (a wish). The featured display receives it as `mediaFor`.
2. **The frame.** `shelfFrame(platform)`, the platform's standard shell (shelf baselines, the placeholder's shape, the Game Details hero without a selected release), is now derived from the same tables, plus a literal list only for the switch's platforms. A new model is added in one table, not two.
3. **The shells.** `MediaKind` (`browse.ts`), `KINDS` and `SHELLS` (`src/components/shelf/media-shells.ts`) and `src/assets/collection/manifest.json` match one to one: 49 kinds, 54 shell images, each image's size equal to its manifest entry and each artwork area inside its image (checked by `shelf:test`). Heights, frames, bottom margins, artwork areas and their proportions (`shelfShape`, `frameAspect`, `bottomPadFor`, `recessAspect`) are computed there only.
4. **The renderer.** `GameMedia` (`src/components/shelf/game-media.tsx`) draws a shell, its highlight, and the approved label or the blank label; with no decided shell, the neutral placeholder. Every surface uses it, except the Game Details hero and the release cards, which keep their approved muted presentation but now use the same rule (`releaseMedia`) and the same `BlankLabel`, in the shell's own tone.
5. **The label.** `approvedLabelFor` (`src/features/media/registry.ts`) is the only way to an approved label, through two rules: `copyLabel` (a copy, `src/features/shelf/collection.ts`) and `wishLabel` (an exact-release wish, `src/components/wishlist/wish-parts.tsx`).
6. **The fallback.** When the rule returns null, every surface draws the neutral placeholder: a dark box with a blank recess, shaped by the platform's frame where it has one (`frameAspect`), else 1.3 wide (`PLACEHOLDER_ASPECT`); the release card draws a plain shape of the format's kind. No surface guesses a shell.

No platform has its own component or renderer.

### Corrections made in V3.7

| Found | Fixed |
| --- | --- |
| The Game Details hero decided its shell by itself: it ignored the selected release's format, and fell back to the platform's frame for a region the shelves don't draw. A Sega Card release or a Korean Master System release got the export cartridge; a SNES release of an unknown region got the cartridge while its release card showed the placeholder. | The hero draws a selected release with `releaseMedia`, exactly as its release card and the shelves do. The platform's frame stands in only when no release is selected. |
| The hero and the release cards drew every blank label dark, so the HuCard's, the disk card's and the MVS cartridge's light labels looked different on Game Details than on the shelves. | Both use the shared `BlankLabel` in the shell's tone. |
| The hero's caption called the HuCard and the disk card "cartridges". | It names the object from `mediaObject`: card, cartridge or case. |
| An approved label would show on the shelf and the List view but not on Recently Added, the game's copies, the collection list, the copy's page, the wishlist list or the wish's page. Not visible yet (the registry is empty), but each surface had its own idea of the label. | Every surface that draws a copy uses `copyLabel`; every surface that draws a wish uses `wishLabel`. |
| `FRAMES` repeated every kind of the rule tables (52 entries edited twice per model). `shelfFrame("__proto__")` returned an object. | Derived from the tables; own-key lookup. A test checks that every frame is a shell the rule draws, for all 59 platforms. |
| Duplicated facts: the featured display's `DISPLAY_FORMAT` (the HuCard rule already accepts no format), the placeholder's proportions in three files, the default bottom margin in two, the region-code map in two. | One copy each (`PLACEHOLDER_ASPECT`, `PAD`, `SHELL_REGION_CODE`). |
| Unused: `Shell.isCase`, `physicalSize`. | Removed. |
| Stale comments: "never a guessed shell" without the approved representative models, "only the SNES cartridge differs", the `MediaKind` history stopping at V3.5, the Saturn default's reason, "never cropped". | Reworded to the current rules. |

The behaviour of `physicalMedia` is unchanged: a snapshot of every platform × format × region × variant combination (73,810, from the catalog's own platforms, formats and regions) is identical before and after V3.7, except `shelfFrame("__proto__")`, now null.

### Deliberate exceptions

- **The design cabinet** (`/design/cabinet`, seed builds only), **the Home example shelf** (decorative, signed-out) and **the dev seed** name their kinds directly: they are showcases of every model, not records.
- **Featured displays and release photos** replace the shell with an approved photo of the whole object; their proportions are the photo's own.
- **Packaging variants** (`caseVariant`: the blue PS2 case, the clear Game Boy Color cartridge) are supported but never selected in production, since nothing records verified packaging yet.

### Permanent product rules

1. CD, DVD and Blu-ray platforms show their representative case (jewel case, keep case, Blu-ray case), never a bare disc.
2. The Nintendo DS, Nintendo 3DS, Nintendo Switch, Nintendo Switch 2, Sony PSP and PS Vita always show the retail case, never the bare game card or UMD.
3. Retro cartridge platforms show their cartridge; the Famicom Disk System shows its disk card, and the PC Engine and SuperGrafx their HuCard.
4. The drawn object is independent of a copy's completeness, condition and whether the collector has the original box. A drawn case or box is the platform's representative object, never a claim that the collector owns the original packaging.
5. Collectors' data is never changed by how it is drawn.
6. Regional and format variants are chosen only from recorded data (the release's format and region, or a copy's or wish's claimed region), or from a documented representative default: the platform's standard retail case (V3.5), the generic jewel case for the Dreamcast of no known region and for the Mega-CD outside Japan (V3.4), and the Master System's export cartridge for a copy, release or wish of no known region (V3.6). A representative model is never a claim about a release.
7. An unsupported format, or a region with no model, gets the neutral placeholder.
8. Missing artwork never shows an invented label or another release's cover: the artwork area stays blank (D15), a case shows its own empty insert.
9. Every surface uses the one central model rule (`physicalMedia`), the shared shell registry and renderer, and the same label and artwork rules (see Surfaces); no platform or surface has its own.
10. Artwork is drawn only when it is approved and belongs to that exact release, and fits the model's artwork area. D15 is unchanged.

### Surfaces

| Surface | Media from | Label from | Fallback |
| --- | --- | --- | --- |
| My Collection (system shelf, cabinet and List view) | `copyItem` | `copyLabel` | placeholder in the shelf's frame |
| Collection list (all copies) | `copyMedia` | `copyLabel` | placeholder |
| Copy Details | `copyMedia` | `copyLabel` | placeholder |
| Recently Added (Home) | `copyItem` | `copyLabel` | placeholder shaped by the platform's frame |
| The game's copies (Game Details) | `copyItem` | `copyLabel` | placeholder |
| Wishlist (cabinet, list, wish page) | `wishMedia` | `wishLabel` | placeholder |
| Featured display (system shelf) | `featuredLineup` with `physicalMedia` | approved photos only | placeholder |
| Game Details hero | `releaseMedia` (selected release), else the platform's frame | none (approved image or provider cover replaces it) | neutral box |
| Release cards (Game Details) | `releaseMedia` | none (approved photo replaces it) | plain shape of the format's kind |
| Mixed shelves (Recently Added, wishlist, cabinets) | as above | as above | each item at its real relative size (`shelfShape`) |
| Design cabinet, Home example | named kinds (showcase) | none, or test labels on scratch | — |

The same game, platform and known format get the same model on every surface; only its size follows the surface.

### Artwork readiness

- **Separate layers:** the shell image; the highlight, masked to the shell's outline; then the approved label, or the blank label. A case's artwork area is its front cover; a keep case's clear sleeve and a cartridge's paper sheen are drawn over the artwork, not taken from the photograph.
- **Clipping:** the artwork is placed at the manifest's artwork area and clipped to it, with the shell's own corner radius.
- **Proportions:** `labelFitsRecess` refuses artwork more than 6% (`LABEL_FIT_TOLERANCE`) off the artwork area's proportions, region and variant included (`recessAspect`). Refused artwork isn't drawn; the area stays blank. It is never stretched, and cropped by at most that sliver.
- **Blank:** without approved artwork, the dark or light recess, or the case's own empty insert.
- **D15 unchanged:** production has no approved label artwork; the registry is empty.
- **Synthetic artwork, scratch only:** `MGD_LABEL_FIXTURES` is read only when `MGD_STACK` is `scratch`, and only fixtures marked `test-label-` with a "TEST LABEL" SVG. The demo and pilot previews force their own stack, so they cannot load fixtures.

No artwork import, scraping or new source was started.

### Checks

- `shelf:test` (31): every rule; the V3.7 frame test over all 59 platforms; every image against its manifest.
- The full V1–V3.6 regression, plus the V3.7 review suite (local review tooling, not in the repository): the same game and copy on every surface, mixed shelves of every media family, the hero and release cards with light labels, wrong-ratio test labels refused, blank and synthetic labels, desktop, tablet and mobile, hover, focus and axe.

## V3 closed

V3.1 to V3.7 are approved, merged and completed; the V3 milestone is closed. Final state:

- 52 of 59 platforms drawn with a model; 54 physical media images; 49 media kinds.
- Seven platforms deliberately keep the neutral placeholder (SG-1000, Intellivision, ColecoVision, Odyssey², Vectrex, Channel F, 64DD).
- Every known visual and regional gap is in the V6 backlog below. No further models or model corrections are planned in V3.

## V6 backlog (consolidated from V3)

None of these blocks V3. Each was accepted by the product owner during its phase.

**Proportions and references**

- References photographed at the real proportions: the DS and 3DS (stretched plain rows, slightly tall clips), the WonderSwan Color, and the seven resampled retro cartridges (Master System, 32X, Neo Geo AES, Virtual Boy, Atari 2600, 5200, 7800 and Jaguar; at most 14%).
- Confirmed sizes: the Wii U case; the Japanese Mega Drive cartridge and the Saturn long case; the Game Gear, Lynx, Neo Geo Pocket and WonderSwan cartridges; the Neo Geo MVS cartridge and the Famicom Disk System disk card.
- The Japanese GameCube reference is about 4% narrower than the measured package.
- The Neo Geo AES label's exact extent, with a verified release.

**Regional and packaging variants (need models, or verified packaging data)**

- The black North American and Japanese DS case; the white DSi-only and red Mario DS and 3DS cases; the North American Switch cover's red banner.
- The North American and PAL Mega-CD case (the generic jewel case stands in).
- The Japanese Mark III and Master System cartridge, and the Sega Card.
- Header eras: the early PS3 header; the Xbox Series X|S and cross-generation headers.
- Publisher and colour variants: the blue PS2 case and the clear Game Boy Color cartridge (supported, never selected), Platinum and Classics packaging, the blue disk card with a shutter, Famicom and WonderSwan Color colours, publishers' 2600 and Master System cartridges.
- The PS2's early Japanese CD-ROM packaging.

**Missing models (deferred, not V3)**

- The SG-1000 cartridge, the Intellivision, ColecoVision, Odyssey² and Vectrex cartridges, the Channel F Videocart and the 64DD disk (their seven platforms keep the placeholder), if references are ever supplied.

**Shelves and presentation**

- Recently Added's proportions with tall media (keep cases at 1.12 stages, the Saturn long case at 1.19).
- The title overlay over tall cases; row heights on shelves mixing keep cases with smaller media.
- Shelves holding both regions' shells leave the frame for mixed sizing, so their rows differ slightly from one-region shelves.
- At small sizes, blank black cartridges read close to the neutral placeholder; the Japanese and Western GameCube packages tell apart mostly by size.
- The PS3 and PS4 blank covers read plainer than the PS5 and Xbox headers; the generic jewel case's clear frame is lighter than the PlayStation's.
- The PAL Dreamcast insert's inset blue band.
- The Xbox "XBOX" band over a cover with its own printed header, once authentic artwork exists.
- No console art for the WonderSwan, WonderSwan Color and Switch 2 (the V1 cards' fallback).

**Decorative headers (added at the V4.1d approval)**

None of these blocks V4. The product owner accepted them at the V4.1d approval and deferred them to V6. The details are in [decorative-headers-v4.md](decorative-headers-v4.md#v6-backlog-from-v4).

- **Console perspective.** On some illustrations the controller touches the wood, but the console's body seems to float. The illustrations were drawn from a higher angle, for the Systems cards. Keep the measured padding and perspective analysis of all 49 illustrations, and the deeper-top-surface experiment. Then decide between a deeper board, stronger contact shadows, or header renders for the problem platforms only.
- **Neon logos.** Check the legibility of dark blue and other dark logos on the violet board, Game Boy and Nintendo 64 first. Light them better only with non-destructive effects, keeping each platform's identity.
- **Overall composition.** Settle the following:
  - the console proportions;
  - the spacing between the decorations;
  - the contact and ambient shadows;
  - the neon light's intensity;
  - the reflections on the wood;
  - how the header, the controls and the shelves read together;
  - the proportions on phones.

**Wishlist header (added at the V4.3b approval)**

The product owner approved V4.3b and kept the "Wishes" label. The details are in [decorative-headers-v4.md](decorative-headers-v4.md#v6-backlog-from-v4).

- Move the decorative star to the right side of the header.
- Place the "Find games" button better.
- Make the header more compact, on desktop and on phones.
- Remove the repeated total: the header's "Wishes" number and the count line under it ("N wishes in all") say the same. Keep the privacy note ("Private: only you can see your wishlist").

**Explore (added at the V4.3c approval)**

The product owner approved V4.3 and V4.3c. The details are in [decorative-headers-v4.md](decorative-headers-v4.md#v6-backlog-from-v4).

- At 1024 px, the Wishlist buttons on Explore's game cards are partly cut off.
- In the suggestions, a game without cover artwork shows an empty thumbnail area.
- Decide whether the suggestions follow the chosen system (today they list every platform's games).

**Featured shelf (added at the V4.4c approval)**

The product owner approved V4.4c. The details are in [decorative-headers-v4.md](decorative-headers-v4.md#v6-backlog-from-v4).

- Check the Featured shelf's decorative fallback for collectors with no games, or with fewer than 7, 5 or 3 games.

**General headers (added at the V4.5 approval)**

The product owner approved V4.5. The details are in [decorative-headers-v4.md](decorative-headers-v4.md#v6-backlog-from-v4).

- The Explore landing's header has too much unused vertical space on desktop.
- Review the size, position and visual balance of the framed picture in the general headers.
- Make My Collection's header lower on desktop, and tune its spacing.
- Review how consistently the decorative headers, the functional controls and the shelf sections are spaced.
