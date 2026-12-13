# Game Details V5: the Collector Showcase

V5 redesigns the game page (`/games/<slug>`) as a collector's showcase. It builds on the approved V1 system cards, the V2 wall and shelves, the V3 physical media and the V4 headers, without changing any of them. [Game Details M17b](game-details-m17b.md) describes the page's data and tabs, which V5 keeps.

| Step | Scope | Status |
| --- | --- | --- |
| V5.1 | Audit of the game page: layout, data, states, accessibility, defects | approved (material only) |
| V5.2 | Prototypes A (Collector Showcase), B (Premium Game Exhibition) and C (Compact Collector) on `/design/game-details` (sample-data builds only) | reviewed; A chosen, with C's compact spacing (4f9babc) |
| V5.2b | A refined: A1 (board under the display) and A2 (one board across the hero), phone layouts M1 and M2, Editions by platform and region | approved: A2, M2 on a phone (aa4d1d6) |
| V5.3 | A2 and M2 integrated on the real game page; the V5.1 defects fixed | approved: A2 Continuous Shelf, M2 on a phone (1e90a9a) |
| V5.4 | Editions: the approved V5.2b display integrated (see [below](#v54-editions)) | approved; the Editions layout stays as it is (cc88856) |
| V5.5 | My Copies: two isolated prototypes, A (Collector Cards) and B (Collector Shelf), on `/design/my-copies` (see [below](#v55-my-copies-prototypes)) | approved: A, Collector Cards, on desktop, tablet and phone (ea24cb0); B recorded for V6 |
| V5.5b | Collector Cards integrated in the real My Copies tab (see [below](#v55b-collector-cards)) | approved (3334797); the longer phone section for many copies accepted |
| V5.6 | Collection and wishlist actions: one action hierarchy across the hero, Editions and My Copies, and a compact Your wishlist section (see [below](#v56-collection-and-wishlist-actions)) | approved (2257eab): the action hierarchy, the ownership and exact-edition distinctions, the compact Your wishlist section, the A2/M2 hero kept |
| V5.6b | Overview and Gallery in the approved A2 organization (see [below](#v56b-overview-and-gallery)) | approved (0853b74) |
| V5.7 | Responsive and accessibility polish, with no new design: every recorded issue resolved (see [below](#v57-responsive-and-accessibility-polish)) | approved (b9ec558) |
| V5.8 | Final integration audit and release readiness, no redesign (see [below](#v58-final-integration-audit)) | awaiting release approval |

**Design freeze.** With V5.7's approval the A2 hero (desktop and tablet) and the M2 hero (phone), the Editions, My Copies, Overview and Gallery layouts are frozen for V5. Further visual changes go to the [V6 backlog](#v6-backlog-from-v5).

V5.6b was the last major visual step. The visual design is frozen from its approval: V5.7 changes only what the recorded issues and the accessibility audit require. V5.8 and V6 follow.

## V5.3: the hero

The hero is one wall (the V2 texture under the V4 plaster) with one wooden board across it (the V2 board). Components are in `src/components/games/game-showcase.tsx`, styles in `game-showcase.css` (`.gs-*`, imported by that component only).

| Area | What |
| --- | --- |
| Display (left) | The game's IGDB artwork, where it fits the selected platform, leaning at the back of the board as a print of its own; the model standing in front of its lower corner, covering under a tenth of it. Without artwork the model stands alone and the display is only as tall as the model |
| Board | Across the whole hero, with warm light pooled where the display and My Copy stand |
| Caption (under the board) | What the model is ("Representative SNES cartridge · blank label", "SNES · PAL cartridge · approved label of this edition") and the artwork's source ("Artwork: IGDB.com, not this edition"; "No authorized artwork for SNES" when IGDB has artwork only for another platform; "No artwork for this game yet." when there is none) |
| Identity (centre) | The platform selector, the title, the game's kind when it isn't a plain game, then Add to Collection, Wishlist and More, then the facts: first release (the game's, on any platform), developers, publisher, up to three genres, each credit marked with its source |
| My Copy (right) | Owners only (see below); no column is reserved for anyone else |

From 600px the display stands left of the title and actions, the board across, My Copy under it. From 1060px My Copy becomes a third column standing on the board. Layout follows the hero's own width (a container query), not the window's.

**Phones (M2).** The model, with a smaller print of the artwork behind it, stands in a narrow column beside the title; then the board, the caption, Add to Collection and Wishlist, and My Copy. The column narrows with the hero, so the title keeps whole words at 320px. The facts and genres are left to Overview, which has them in full.

**Height.** The display is as tall as what stands on it: there is no minimum inherited from a vertical cover.

### What the model is (D15)

1. An edition is selected and has approved artwork (the label pilot): its own shell, with that label.
2. An edition is selected without approved artwork: its own shell, the label recess blank.
3. No edition is selected: the platform's representative shell, blank.
4. No shell exists for it: the neutral placeholder.

The IGDB artwork is never inside a shell. It is game-level, shown only on a platform IGDB lists for the game, and credited as not this edition; a cover that depicts another platform's box may stay, with that credit. Nothing unverified is ever drawn on a label or packaging. The model depends on the selected game, platform and edition only, never on what the viewer owns. An approved photo of the real item (the image registry, empty today) would stand in place of the drawn model, with its source and terms.

### My Copy

Only for a signed-in collector who owns the game. The copy shown is the first on the selected platform, else the first; it is drawn in its own shell with its release's approved label, else blank (a private game's copy always blank). Then, as recorded: platform, region, edition, completeness and condition ("Not recorded" when neither was), the copy's standing ("Exact release not identified"), the owned count, **Edit** and **View copy**, the other copies one line each and **Manage all copies** (the My Copies tab). On a phone the fields are chips and the other copies a row of small models. Nothing private (purchase, price, location, notes), never another collector's copies.

### Platform selector

- The selected platform is always a chip, with its console illustration, plus up to two others.
- With more than two platforms, one disclosure button ("All N") lists every platform, so a game on fifteen systems keeps a one-line selector. With two, both stay as chips, also on a phone.
- On a phone: the selected chip and the disclosure.
- Each platform is a link to `?platform=<slug>`: deep links, the back button and the existing parameters work as before.
- **Accessibility.** The V5.2 prototype used a modal menu, which hid the rest of the page from assistive technology while open (axe: aria-hidden-focus, page-has-heading-one, region). V5.3 uses a disclosure: a button with `aria-expanded` and `aria-controls`, and a list of links in the page's order after it. It is a native popover, so it stands above the hero (whose wall clips its overflow) without hiding anything else; Escape and a click elsewhere close it, and focus returns to the button when it closes from inside.

### Tabs

The production tabs keep their behaviour and availability rules (Overview always; Editions only with published editions; My Copies always; Gallery only with images). V5.3 gives them the approved tab bar: an icon, the label and a quiet count, the active tab lit from below. The count is read as "(18)" with the tab's name ("Editions (18)"): its brackets are inline and visually hidden, so the name never reads "Editions ( 18 )". The Editions and Gallery content is unchanged.

### V5.1 defects fixed

- The window's title is the game's title (it was "Game" on every game), and "Game not found" for an unknown game.
- The empty My Copies' **Add your copy** went to `#choose-release`, which exists only on the step-by-step add. It now opens the step-by-step add on the selected platform.
- An edition's approved artwork now shows in the hero, in its own shell.
- The platform selector's accessibility (above).

### Unknown games

Until V5.7 an unknown game showed the "Game not found" page with a 200. It is now a real 404: see [V5.7](#a-real-404-for-a-game-that-isnt-there).

## V5.4: Editions

Approved at V5.2b: a hierarchy of platform, then region, then edition, the selected platform first; compact edition cards with platform and region filters; every edition reachable, the sections expanded on a phone too, never collapsible. V5.4 integrates it in the Editions tab. Components: `PhysicalReleases` in `src/components/games/game-details.tsx`, `EditionCard` in `release-card.tsx`, `EditionsFilter` in `editions-filter.tsx`; styles in `game-editions.css` (`.ged-*`, imported by `game-details.tsx` only).

### Grouping

- **Platforms.** The selected platform first, then the catalog's order. A platform with more than one edition, or the selected one, has its own section: its console illustration, its name and "N editions · NTSC-U/C" (or "· n regions").
- **Other platforms.** Platforms with one edition each share one section, "Other platforms · one edition each", where each card names its platform and region. With fewer than two such platforms they keep their own sections.
- **Regions.** Inside a platform, a region heading only when it helps: a region with two or more editions has its own row (NTSC-U/C, PAL, NTSC-J, NTSC-K, NTSC-C, then unknown); the other editions share "Other regions", where each card names its region. A platform whose editions are all of one region has no region rows.
- Headings nest: the section's h2 "Editions", platforms h3, region rows h4, cards h4 or h5 under them. No empty group is ever shown.

### Cards

A card does not repeat what its headings already say: under a platform's heading it doesn't name the platform; in a region row it doesn't name the region (both stay in the card's accessible name). It shows the edition's name (else its region), the variant on its own line, the product code (monospace, never truncated), media format and packaging, the title on the box when it differs, and, for a signed-in collector, the exact ownership ("You own 2 copies of this release") and the exact wish. The actions are the existing ones: **Want this edition** and **Add to collection**, which opens the exact-release add (`data-exact`) and returns to the page. A release whose exact copy cannot be recorded says so. Visitors see no ownership or wish state; **Add to collection** links to the add steps as before. The edition shown in the hero is marked among the cards (`data-current-release`).

### What the card's model is (D15)

The card uses the V3 renderers (`GameMedia`), no new assets:

1. The edition has approved artwork (the label pilot): its own shell, with that edition's label.
2. Otherwise its own shell, the label recess blank.
3. No shell exists for it (the Sega Card, the Korean cartridge): the neutral placeholder.

A card never shows IGDB artwork, or another region's, platform's or edition's art. An approved photo of the real item (the image registry, empty today) stands in place of the drawn model, with its credit. The rule is the hero's: `editionLabel()` in `game-showcase.tsx` decides both. The scratch TEST LABEL fixtures stay scratch-only (`MGD_LABEL_FIXTURES`).

### Filters

- **Platform** chips with up to six platforms (All, then each with its count); beyond six, a native select ("All platforms (N)"). **Region** chips with two or more regions. The two combine.
- "All N editions", or "Showing n of N editions" with **Show all**. When nothing matches, "No edition matches this platform and region." with **Show all editions**, which clears both filters and returns focus to the first filter.
- Chips are buttons with `aria-pressed`; the count line is a polite live region. Filtering hides cards with `hidden`, then the platform notes and the groups left empty.
- Filtering is local to the tab: it changes neither the URL nor the hero; `?platform=` and `?release=` deep links work as before, and every card keeps its `#release-<id>` anchor.

### Height

The Fixture's 18 editions on 15 platforms take 1,850 px at 1440 (5,857 before) and 4,383 at 390 (11,426 before). Measurements are in the V5.4 review material.

### Test updates

The approved compact design changed what some existing assertions read; none was weakened:

- `app:physical-releases-checks`: region rows are h4 and cards h5 (was one heading level per card); a card is named by any heading level; the model's stage is at least 64 px (the compact card, was 160); the edition is the card's name and a variant has its own line (was a labelled list); on a tablet the cards are at least 303 px wide (was one column).
- The V3.7 scratch checks: every fixture card now prints exactly its own edition's TEST LABEL (was blank on every card), and no card carries more than one label.

### Accessibility notes

- axe finds no violation in normal rendering. Under emulated forced colors axe reports color contrast; the cause is established in [V5.7](#forced-colors). The cards keep a `CanvasText` outline and the pressed chip a `Highlight` border.
- With reduced motion the Editions controls have no transition. The shared button's own transition is off too since V5.7.

## V5.5: My Copies prototypes

Two concepts for the My Copies tab, on the sample-data design route `/design/my-copies` (`?game=<slug>&concept=a|b&platform=<slug>`). The route is a 404 on any build without sample data. The production tab (`GameCopies`) is unchanged until the product owner chooses a concept.

- **A, Collector Cards**: one card per copy. A large model stands on a small wooden shelf. Under it: platform and region, the edition ("Exact edition not identified" when the copy's release is not known), completeness, condition, the copy's standing, **Edit** and **View copy**. The cards form a responsive grid; on a phone the shelf sits beside the details.
- **B, Collector Shelf**: every copy on one continuous shelf. Each model has its own plate directly under it, joined to the model by a notch, with the same details and actions.

Both concepts:

- keep every copy separate, never merged;
- draw each copy's model under the hero's D15 rule: its own release's approved label, else a blank shell; a private game's copy is always blank; never IGDB art or another release's art;
- say under each model that it is an illustration;
- show "Copy 1 of 2" only between copies of the same release (the number follows creation order and can change);
- keep **Add another copy** for the owner and **Add your copy** when no copy is owned;
- show nothing to a visitor.

Copy details and the edit page are not redesigned.

**Decision (V5.5 review).** A, Collector Cards, is approved for desktop, tablet and phone. B is not the default on any width; it is recorded for V6 as a possible optional display mode, mainly for collectors with many copies.

## V5.5b: Collector Cards

The approved concept A replaces the copy list in the real My Copies tab (`GameCopyCards`, `src/components/collection/game-copy-cards.tsx`). The step-by-step add page (`/games/<slug>/add`) keeps its own copy list (`GameCopies`), unchanged.

- **Cards.** One card per copy, in a grid of 16 rem columns (auto-fill, so one copy is one card, never the tab's full width). Each card has its model standing on a small V2 board in the V2 wall, the warm pool of light, and the caption saying what the drawing is ("Illustration · cartridge, blank label"). On a phone (under 640 px) a card is a row: the shelf on the left (42%), the copy's details on the right.
- **Model size.** About 17% larger than in the prototype (the height of a model whose mixed-shelf height is 1: 140 px, was 120; on a phone 106 px, was 92). The display is as tall as the tallest model in the grid, so a grid of cartridges has no empty space above them while every card in one grid keeps one height. A model is never wider than 92% of its shelf, so a wide case shrinks rather than clips.
- **What a card says.** Platform · region (h3); the edition, or an amber "Exact edition not identified" (the V5.3 standing chip, so it never reads like an edition's name); "Copy 1 of 2" as a quiet pill, only between copies of one release; completeness and condition as the V5.3 My Copy rows (condition green), "Not recorded" when it wasn't; any other standing; **Edit** and **View copy**, named with the copy ("Edit, SNES, PAL, Standard, copy 1 of 2"). Nothing private.
- **Order.** The page's platform first, then the game's platforms in their order; copies of one platform in the collection's order.
- **Head and foot.** "My Copies", "Owned: N copies · n platforms" and **Add another copy** (the add steps on the page's platform). Under the cards, **By release** (M12b's summary with each release's standing), folded in a native disclosure when there are several releases, its summary counting them ("9 releases · 10 copies"); then **See them in your collection** and the platform shelves in one wrapping row ("Shelves: SNES PS2 …", each named "Your SNES shelf"). Empty: "Not in your collection yet." and **Add your copy**. A visitor: the sign-in line only.
- **The tab's width.** The cards use the tab's full width; the Wishlist card stays under them, unchanged, at its own width (it was the whole tab's width limit before).
- **D15.** The copy's model follows `copyLabel` exactly as before: its own release's approved label on its own shell, else blank, a private game's always blank, the neutral shape for a format without a model. Never the game's artwork.

**Decision (V5.5b review).** Approved after review at all six widths. The longer My Copies section on a phone, for collectors with many copies, is accepted. The Collector Cards stay as they are for the rest of V5: no further compact mode, and the Collector Shelf (B) stays in the V6 backlog.


## V5.6: collection and wishlist actions

One action hierarchy for the game page. The hero keeps the approved A2/M2 layout and its My Copy panel; Editions and the Collector Cards keep theirs. No business rule, form or flow changes: the quick add, the step-by-step add, the copy pages, the wishlist forms (`AddWishForm`, `WantReleaseForm`, the entry page) and their server actions are the existing ones.

### What the page is about

The hero speaks for what the page shows: its platform, or one exact edition when `?release=` chooses one. `heroScope` (in `game-sections.tsx`) and `wishCovers` (in `features/wishlist/format.ts`) decide it, the same way for the hero and the Your wishlist section.

- **Owned here.** With an edition chosen, only copies of that edition count: owning another edition, or a copy whose edition isn't identified, is never said as owning this one.
- **Wanted here.** A wish covers the page when it wants any version, or this platform. With an edition chosen, a region wish must match its region and an exact wish must be that edition. A wish for another edition, platform or region never covers it. An entry whose record left the catalog covers nothing.

### Collection actions

| Where | Action | Says | Goes to |
| --- | --- | --- | --- |
| Hero, not owned here | Add to Collection | (primary) | The quick add, the page's platform chosen |
| Hero, owned here | In your collection | (status, secondary) | My Collection, filtered to the game and platform (UX-7, unchanged) |
| Hero, owned here | **Add another copy** (new) | | The same quick add: a further copy without a menu |
| Hero, More | Add step by step / **Add this edition step by step** | | The step-by-step add on the page's platform, with the chosen edition when there is one. V5.6 keeps it once the game is owned (UX-7 hid it) |
| Hero, My Copy | Edit, View copy, Manage all copies | | Unchanged (V5.3) |
| Editions card | Add to collection, or **Add another copy** once that edition is owned | | The exact-release add, unchanged |
| My Copies | Add another copy, Add your copy, Edit, View copy | | Unchanged (V5.5b) |

Under the hero's actions, one quiet status line says what the page's edition is to the collector when it isn't obvious:

- "You own 2 copies of this edition."
- "You own 3 copies on SNES, none of this edition."
- "You own 1 copy on SNES whose exact edition isn't identified."
- "In your collection on PS1."

When an edition is chosen and not owned, the primary action is Add to Collection again. A copy just added there isn't shown as owned until the page's own read says so, because the quick add may record another edition.

### Wishlist actions

- **Hero Wishlist.**
  - No wish: adds any version, as before.
  - One any-version wish: toggles it, as before.
  - Any other case (several wishes, or one that isn't any version): the button no longer removes a wish it can't name. It shows the count ("Wishlisted 4"), filled only when a wish covers the page ("Wishlist 1" for a Game Boy edition wanted on the SNES page). It opens My Copies at Your wishlist, with focus on its heading.
  - A status line names the state:
    - "This edition is on your wishlist."
    - "This edition matches your wish: SNES · any region."
    - "This edition isn't on your wishlist. You want another version."
    - "On your wishlist: 2 wishes for this platform. 1 wish for other versions."
    - "Not wanted on SNES. You want another version."
- **More → Wishlist options…** opens the section with its add form open, with focus on the form's summary.
- **Editions card.** Want this edition, unchanged, an exact toggle per edition. It now follows changes made elsewhere on the page (the hero, the form) instead of staying as first rendered.

### Your wishlist (compact)

Below the Collector Cards, at its own width.

- **No wishes:** "This game isn't on your wishlist." and **Add to wishlist**.
- **With wishes:** "N wishes for this game, each kept on its own", then one row per entry:
  - the level as a chip (Any version, Platform, Platform and region, Exact edition);
  - what it wants (`targetLine`);
  - its priority (High marked) and minimum completeness, and "With a note" when it has one;
  - **View or edit**, where it is changed or removed, each entry on its own.
- **With an edition chosen:** one line says whether that edition is on the wishlist exactly, wanted through a broader wish (named), or not on it.
- **The add form** is the existing `AddWishForm`, folded in a disclosure until asked for ("Add to wishlist", or "Want another version"). All four levels, priority, completeness and note are as before. Before V5.6 it was open on every page with no wish: 577 px of form at 1440.
- **The link** to the whole wishlist stays.
- **Visitors** see the sign-in line only.

The rules stay: owning doesn't stop a wish; adding or removing a copy doesn't touch the wishlist; removing a wish doesn't touch the collection; a duplicate target is refused as "Already on your wishlist" with a link to it. All of this is checked against the database.

### Test updates

- `app:physical-releases-checks`: the owned North American card's add now reads "Add another copy" (its accessible name too). The check also confirms that an edition not owned still reads "Add to collection".

## V5.6b: Overview and Gallery

The Overview tab takes the approved V5.2 A2 organization (`src/components/games/game-overview.tsx`, styles in `game-overview.css`, `.gov-*`). The Gallery keeps its behaviour and takes the same card surface. The hero, Editions, My Copies and the V5.6 actions are unchanged.

### Layout

| Width | Layout |
| --- | --- |
| From 1280px, with a description or screenshots | Two columns (1.4 : 1). Main: About the Game, then Screenshots. Secondary: Game Details, then Available Platforms |
| From 768px to 1279px | One column: About the Game, Screenshots, then Game Details and Available Platforms side by side where both fit (20rem each) |
| Below 768px | One column in reading order: About the Game, Screenshots, Game Details, Available Platforms |
| No description and no screenshots | No main column: Game Details and Available Platforms share the width |
| More than six platforms | Available Platforms takes the tab's full width below the rest, in columns (15.5rem each); no system is hidden |

Every section is a card (the V5 dark surface, a quiet border, 16px corners); no shelf or board inside them. The tab has one h2 per card; only Game Details' source groups are h3.

### About the Game

The existing description (the catalog's, else IGDB's, credited "Description from IGDB.com"), shown once on the page and never in the hero. Blank-line paragraphs become paragraphs; single line breaks are kept. At most 36em wide (about 75 characters a line), line height 1.7. Without a description the card is absent, never "No description".

### Screenshots

The Gallery's own IGDB screenshots (the ones that fit the page's platform, the existing rule), never a registry photo of a release. Up to four, in the Gallery's frame (16:10, the image whole on a dark matte, `object-fit: contain`): 2 columns on a phone, 4 from 640px. "See all N in the Gallery" ("See it in the Gallery" for one) and each frame lead to the Gallery tab; a frame also moves focus to that screenshot's frame in the Gallery (`data-gallery-index`), one Enter from the viewer. Credited "Game screenshots from IGDB.com, not tied to a platform or release." No screenshots: no card.

### Game Details

One card, "Game Details". Inside it each source keeps its own group and heading, never mixed (the Phase 2 rule): **My Game Dex catalog** (first released, the full date; type; regions; other titles), then **From IGDB** (developers, publishers, genres, themes, platforms listed, IGDB's own date where it differs), then **From Wikidata** (only for the fields IGDB lacks). Each external group keeps its note (about the game as a whole, verifying no release, region or edition) and its credit link. Long lists keep the existing "Show all N" disclosure. Nothing is invented.

The hero keeps its summary (the year, up to two developers, one publisher, up to three genres). Game Details is the full, credited record. The full first-release date appears only here.

### Available Platforms

"Available Platforms" ("Available Platform" for one): each platform with its console art and full name, its edition count where the game has editions ("See editions" below), nothing about editions where it has none. Each row is a link to the page on that platform (`?platform=<slug>`, no release: V5.3's rule, as the hero's selector), 44px tall, with a visible focus ring. The platform shown carries `aria-current`, a violet fill and the word "Selected" (an outline in forced colors). With one platform the row is plain text, not a link to the same page. Nothing is said about ownership.

### Gallery

Audited: grid (2, 3 and 4 columns at phone, 768 and 1024px), one frame shape (16:10), whole images, the viewer (arrows, Escape, focus back to the last image's frame, a safe "not available" state), labels ("Screenshot 3, 3 of 8: open larger"), IGDB's credit, and no tab without images. All of it is kept. Changed: each group is a V5 card with the Overview's card title, slightly tighter gaps, and `data-gallery-index` on each frame.

### Navigation

A link into a tab from the page (the screenshots' "See all", "See editions", the hero's links) now leaves the tab to the address's hash alone. The back button therefore returns to the tab the link was followed from: Overview's screenshots → Gallery → back → Overview. Before, the tabs remembered the linked tab and stayed on it.

### Test updates

- `app:game-page-checks`: "the catalog's details and IGDB's side by side" required the two panels' tops to align. In the A2 card they are consecutive groups, so the check now requires the catalog's group followed by IGDB's inside the Game Details card, each under its own heading. Its source headings, notes, credit link, "Show all 4" disclosure and the "no genres outside IGDB's" rule are checked as before.

## V5.7: responsive and accessibility polish

No new component, layout or feature. Every change answers a recorded issue or a finding of the final audit.

### A real 404 for a game that isn't there

With Cache Components a page whose parameters aren't known at build time is answered with its static shell first, with a 200, before anything is read. `notFound()`, at any level of the page, comes too late. The proxy therefore decides (`src/proxy.ts`, `src/features/catalog/game-exists.ts`):

- For a page load of `/games/<slug>` or `/games/<slug>/add`, it asks the catalog the page's own question (`get_release_picker`, as anon, with the publishable key). The same rule decides in both places: a published game, a merged game's address and a link by id are there; an unknown, unpublished, rejected or excluded game isn't. The answer tells a visitor nothing the page doesn't.
- When there is no game, the response goes on with the status 404. Next would replace that status with its static shell's 200, except for clients it treats as readers of HTML only (`htmlLimitedBots`), which get the page rendered whole. The proxy therefore adds such a token to the user agent the renderer sees, for that one request only. The page is the same "Game not found", inside the app, with one h1, its title and `noindex`.
- **Cost.** One small indexed call for each page load. The app's own navigations and prefetches (`Sec-Fetch-Dest: empty`) make none. They show the same not-found page, and have no document status to set. Nothing else about caching changes.
- **Failure.** If the catalog doesn't answer in 2 seconds, or fails, the proxy doesn't say the game is missing: the page renders and reports the problem itself.

This depends on two Next.js behaviours: a static shell overrides the proxy's status, and `htmlLimitedBots` clients skip it. `v5-7/checks.mjs` checks the real status, so an upgrade that changes either is seen at once.

### Forced colors

Every finding was checked against the painted pixels, in both emulated palettes (light and dark).

- **axe's color-contrast findings are a testing limitation.** axe reads `-webkit-text-fill-color` before `color`. In forced colors the browser replaces `color` but reports the author's value for the other, so axe compares a color nobody sees with the theme's canvas. The text as painted is at least 4.5:1 everywhere measured (most of it above 12:1). No axe rule is turned off.
- **Real defects, found by looking rather than by axe, and fixed** in one block at the end of `globals.css` and in the components' own styles:
  - The focus ring is a shadow, which forced colors removes, so most controls had no visible focus. They now have a 2px `Highlight` outline.
  - The current navigation item, the open tab and the edition shown were marked by tint alone. They now use `Highlight`.
  - The wall's texture stayed dark behind themed text in a light theme. The walls are `Canvas` there, and the system logos keep a dark plate, so their white parts stay visible.
  - Icons kept their author color; they now follow the text. Open menus have an edge.
- `forced-color-adjust` is used only on the physical models and logos, which are pictures, never on text.
- Tested with the browser's forced-colors emulation, not by switching Windows itself to a contrast theme.

### Reduced motion

The shared button, input, dialog overlay, dropdown menu, skeleton, navigation, breadcrumbs and wishlist fields have no transition or animation when reduced motion is asked for. Hover, press, loading and status feedback stay, at once. Nothing on the game page or in Explore's search animates in that mode.

### Narrow widths

| Issue | Now |
| --- | --- |
| My Copy's **View copy** crossed the panel's edge at 320px | In the narrow panel Edit and View copy share its width, and **Manage all copies** has its own line |
| The wishlist button touched or covered **More** | 8px between them at every width. Where a count doesn't fit beside the word, the button shows its icon and the count; its accessible name stays whole |
| Empty space between the phone hero's actions, its status and My Copy | The empty live region takes no height; 12px above My Copy. It is still announced when it fills |
| A long platform name took three lines below 390px | One platform with a name over 20 characters shows the catalog's own short name there (SNES); the full name is what a screen reader reads, and shows wherever it fits. Nothing is abbreviated that the catalog doesn't abbreviate |
| The open tab could be out of view in the tab row | Opening a tab by any way (tap, arrow keys, a link, the address) brings it into view |
| Overview's labels and values at 320px | A wider label column; other titles take the card's width; Japanese titles break by the strict rule |

### Accessibility audit

- "My Copies" the section and "My Copy" the hero's panel have different names ("My Copies, summary" for the panel with several copies).
- The edition shown in the hero says so among the cards, for a screen reader and in forced colors, not only by its tint.
- "Game not found" has an h1, for the game page and its add steps.
- A dialog opened by a button without a Radix trigger (the quick add) lost the focus to the page when it closed. The shared dialog now returns it to what opened it or, when that was replaced (Add to Collection becomes In your collection), to the control in its place. Focus moved elsewhere on purpose is left alone.
- The Gallery's IGDB credit says that its link opens in a new tab, as the others do.

### Known and accepted

- React can log its recoverable error #419 in the console when leaving "Game not found": the page's boundary ended in `notFound()`. It did so before V5.7 too, at the same rate, and nothing of it is seen.
- A missing address with letters outside a–z (no catalog slug has any) makes Next.js log "Unexpected cache miss" on the server. The answer is still the right 404 page.

### Test updates

- The V5.6b check of the Gallery's credit reads the sentence without the new "(opens in a new tab)" of its link. The V5.3 check of an unknown game now requires the 404. The V5.3 and V5.4 reduced-motion checks now cover the shared controls, which they used to list apart. `app:game-page-checks` and `app:igdb-checks` now require the credit with its "(opens in a new tab)".

The V5.1 audit's findings and their final status are in the V5.7 review material.

## V5.8: final integration audit

The whole branch was audited against its base, V4 (`b2e82d6`), and tested on scratch only. No layout, rule or flow changed.

- **Scope.** No migration, SQL, dependency, configuration or CI change. No server action and no read of a collector's data changed: the hero, My Copies and Your wishlist use the existing session reads. The one new read is the proxy's public catalog question ([above](#a-real-404-for-a-game-that-isnt-there)).
- **Prototypes.** `/design/game-details` and `/design/my-copies` name scratch fixture ids in their example lists. They hold no data or artwork, nothing outside `/design` imports them, and the proxy answers 404 for them without sample data. TEST LABEL images exist only in scratch review material, read only with `MGD_STACK=scratch` and `MGD_LABEL_FIXTURES`.
- **Journeys.** Explore, My Collection, the shelves, and the wishlist's shelf and list all reach the game page and return. A collector's whole cycle (quick add, step by step, another copy, edit, view, remove; four independent wishes, one edited, two removed one by one) was compared with the database after every step, for the platform page and each of four editions: the hero, Editions, My Copies and Your wishlist always agreed, and the collector's other games and wishes never changed.
- **One fix.** An edition's approved photo credit now says that its source link opens a new tab. No photo is registered today, so no page shows it yet.
- **One changed check.** `app-merge-checks.mjs` is outside the V5 regression and failed here. It requires a link to a merged submission to look exactly like a link to an id that doesn't exist. V5.3's real page title is read from the catalog, so on the first request after the cache is cleared it streams later in the HTML, whichever of the two links is asked first. The words and the title are the same, so nothing about the submission shows. The check now compares that first pair without the title (compared on its own, as before) and a second pair word for word.

### Not verified by hand

These stay open. Nothing in V5 claims them as done:

- a real Windows contrast theme (the browser's emulation was used, in a light and a dark palette);
- a screen reader (names, roles, reading order, live regions and focus were checked in the page and by keyboard).

### Found, not caused by V5

| Finding | Effect | Class |
| --- | --- | --- |
| React's recoverable error #419 in the console when leaving "Game not found" | None observed: in every run the navigation arrived without a reload, the next pages worked, the session and the data were unchanged | Existing, accepted |
| A closed `/sign-up` answers 500 when the server is bound to a loopback address other than localhost | The page is closed either way, but the status is wrong | **Required before public hosting**, outside V5 |
| After a visitor presses Add to Collection or Wishlist and signs in, they return to the right page, platform and edition, but the dialog doesn't open by itself. The kept page starts with the signed-out state. It opens after a refresh or a second press. The same in V4, on the game page and in Explore | One more press. Nothing is lost or added | Existing, a small follow-up |
| Explore's cover-art credit opens IGDB.com in a new tab without saying so | Minor, for screen readers | Existing, a small follow-up |
| `batches:test` fails one check: the admin's list of distribution formats (`features/batches/form.ts`) lacks the formats ACP-2 added to the importer, such as HuCard and Nintendo Game Card. CI doesn't run this test | The admin's review-batch pages don't know the new formats | Existing since ACP-2, a follow-up; also add the test to CI |
| `app:publication-checks` fails one check: it expects "No verified physical release recorded yet" on the page of a game without editions. UX-2 removed the Editions tab there on purpose, and `app:catalog-identity-checks` requires its absence | The check is out of date, and so are two admin texts that promise the sentence | Existing since UX-2, a follow-up |

## V6 backlog from V5

Accepted at the V5.2b approval and deferred to V6. None blocks V5.

- The unused space above the model in an artwork-free A2 hero.
- The size of a model standing alone (no artwork).
- The scale of the model in the My Copy panel.
- The attribution's typography and spacing.
- Editions: an edition's model 10–15% larger (optional polish, accepted at the V5.4 approval).
- The balance of the artwork and the model on a phone.
- The tab row on a phone: a clearer sign that more tabs lie beyond its edge.
- My Copies: the V5.5 concept B, Collector Shelf (every copy on one continuous shelf, a plate under each), as an optional display mode, especially for collectors with many copies.
- Overview: larger screenshot thumbnails where the width allows (V5.6b approval).
- Gallery: a better presentation for a game with one screenshot (V5.6b approval).
- Overview: further balancing of the two columns when the metadata's length differs much (V5.6b approval).
