# Game Details V5: the Collector Showcase

V5 redesigns the game page (`/games/<slug>`) as a collector's showcase. It builds on the approved V1 system cards, the V2 wall and shelves, the V3 physical media and the V4 headers, without changing any of them. [Game Details M17b](game-details-m17b.md) describes the page's data and tabs, which V5 keeps.

| Step | Scope | Status |
| --- | --- | --- |
| V5.1 | Audit of the game page: layout, data, states, accessibility, defects | approved (material only) |
| V5.2 | Prototypes A (Collector Showcase), B (Premium Game Exhibition) and C (Compact Collector) on `/design/game-details` (sample-data builds only) | reviewed; A chosen, with C's compact spacing (4f9babc) |
| V5.2b | A refined: A1 (board under the display) and A2 (one board across the hero), phone layouts M1 and M2, Editions by platform and region | approved: A2, M2 on a phone (aa4d1d6) |
| V5.3 | A2 and M2 integrated on the real game page; the V5.1 defects fixed | awaiting visual review |
| V5.4 | Editions: the V5.2b display integrated (see [below](#v54-editions-decision)) | not started |
| V5.5 | The full My Copies tab | not started |
| V5.7 | A real 404 for an unknown game (see [below](#unknown-games-soft-404)) | not started |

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

### Unknown games (soft 404)

An unknown game shows the "Game not found" page with `noindex`, but the response is 200. With Cache Components the layout's static shell is sent before the page decides, so `notFound()` cannot change the status. A real 404 needs the proxy to look the slug up in the catalog before rendering, which would add a catalog read to every game request and has to keep the merged-game and slug-by-id redirects. That is outside V5.3's scope; it is deferred to V5.7.

## V5.4: Editions decision

Approved at V5.2b, for V5.4 (not integrated in V5.3):

- A hierarchy of platform, then region, then edition, the selected platform first.
- Compact edition cards, with platform and region filters.
- Every edition stays reachable; on a phone the sections are expanded, never collapsible.
- The modest height increase is accepted.

## V6 backlog from V5

Accepted at the V5.2b approval and deferred to V6. None blocks V5.

- The unused space above the model in an artwork-free A2 hero.
- The size of a model standing alone (no artwork).
- The scale of the model in the My Copy panel.
- The attribution's typography and spacing.
