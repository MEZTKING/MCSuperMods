# ADR 0143: UI polish: one page column, a type floor, distinct pictures and a visual system every screen follows

## Context

On 2026-12-07 the user sent five screenshots of 1.5.25 on Windows (Home from the hero to More ideas, and the Game and map Studio's **Pick a game type**) and asked: "improve all the ui". The screenshots are 2000 by 1125 pixels, scaled from a window of about 2560 by 1440 at a display scale of 100 % (the taskbar's icons are about 0.78 of their real size), so every size below is in CSS pixels at that window.

What the screenshots and the code show (checked 2026-12-07 at commit `c37aff6c`):

| # | Where | Finding |
|---|---|---|
| C1 | Home (`components/home/Home.tsx`) | The content column is `max-w-[100rem]` (1,400 px at the app's 14-pixel root) in a window of about 2,560: 55 % of the width, centred, with about 580 px of empty dark on each side. The Game and map Studio (`gamehub/Catalogue.tsx`) uses the whole width. The two main screens disagree. |
| C2 | Home's rows (`gallery/Rail.tsx`, `card-style.ts` `railClass`) | Every group is one sideways-scrolling rail of 242-pixel cards with a thin scrollbar; at 1,400 px the sixth card is cut in half on every row, and the rails' scrollbars stack down the page. |
| C3 | The hero (`Home.tsx` header, `gallery/HeroPicture.tsx`) | A drawn still of the first Featured example: three 16-pixel faces of the wood set scaled up on a flat brown tint, about 470 by 260 px, beside a short paragraph; about half the hero is empty. The Featured row right under it shows the same wood set as a 3D clip, which looks far better. |
| C4 | Learn (`gallery/LearnRow.tsx`) | Two 242-pixel cards whose pictures are a 48-pixel line icon on a dark gradient (most of each picture box empty), and about 800 px of nothing to their right. |
| C5 | Type | The root is 14 px, so Tailwind's `text-xs` is 10.5 px and `text-sm` 12.25 px. Card sentences are `text-xs` (10.5 px), card titles `text-sm` (12.25 px), the group tag 10 px uppercase, the Preview and Play badges 10 px. `text-xs` is used 1,762 times in the renderer and `text-[9px]` to `text-[11px]` 32 times. |
| C6 | Contrast | The eight colour tokens pass WCAG AA for text (dark: muted on panel 5.45:1, muted on bg 6.05:1, panel text on the accent 7.56:1; light: 5.43, 5.02 and 5.99). Text reads as faint because it is 10 to 12 px, not because of the colours. The border token is 1.37:1 on panel (dark) and 1.49:1 (light), under the 3:1 WCAG 1.4.11 asks of a control's only visible edge (chips, secondary buttons, inputs). `themes/contrast.ts` checks text on bg and panel (4.5:1) and accent and error on panel (3:1), not muted text or the text on an accent button. |
| C7 | The kicker | Every gallery card carries its group's name in small caps above its title ("FEATURED" in Featured, "GEAR" in Gear, "GAMES AND MAPS" in Games and maps), repeating the row heading on every card. |
| C8 | Pictures | Duplicates and near-duplicates on one screen: **Lifesteal** and **Open the Game and map Studio** (the same red drop); **Resource pack** and **Resource and data pack** (both show their examples' same pictures); **Plants that grow** and **Crop**; **Custom command** and **Data pack** (the same scroll); **Status effect** and **Potion** (two bottles); **Bed Wars-style** and **TNT run** in the Catalogue (the same red grid); four flags in the Catalogue's lower rows. **Simple block** reads as a flat colour square. Card pictures are `ArtLook`s in `showcase/flow-clips.ts` (`FLOW_CARDS`) and `gamehub/catalogue-model.ts`, drawn by the library's `artLookPng` (Blockloom where it draws the slot, 100 of 101 slots; ADR 0141), or an example's own pictures (`card-picture.ts`). |
| C9 | Badges and buttons | The Preview tag and the Play or Pause chip are 10 px on black at 70 %; **Make this** and **See the example** are `text-xs` with `py-1` (about 22 px high, under WCAG 2.2's 24-pixel target size); icon buttons are 24 px (`size-6`). |
| C10 | The Game and map Studio | `gridClass` (`repeat(auto-fill, minmax(14rem, 1fr))`) makes twelve columns of about 196 px at 2,560; each card carries three pills (kind, players, **Plays without mods**), and **Plays without mods** is on 23 of the 24 cards; the second and third sections end in half-empty rows. |
| C11 | Focus and motion | `:focus-visible` draws a 2-pixel accent outline (global, `styles.css`), but 26 class strings set `outline-none` or `outline-hidden`; 17 places honour `prefers-reduced-motion`. Hover lifts cards by 2 px (`hover:-translate-y-0.5`). |
| C12 | Size | There is no zoom or text size setting and no View > Bigger or Smaller; at 2,560 by 1,440 and 100 % everything is drawn at the sizes above. |
| C13 | Themes | Plugin themes (ADR 0137 D2, `themes`) set the eight tokens only; about 590 colour uses in 96 files do not follow a theme (ADR 0137 "Context"); B848 converted 38 and kept 153 on purpose. |

ADR 0129 D5 asked for "a professional look ... one visual system ... spacing and type scale from the app's tokens"; it was built for Home's cards (`card-style.ts`) without a page width rule, a type floor or a picture rule, and the Studios were never measured against it. Only Home and one Studio were in the screenshots; the user asked for all of the UI, so the batch starts with an audit of every main screen (D15).

## Decision

### D1 One page column, snapped to whole cards

Every full-page view (Home with and without a mod, the Game and map Studio's tabs, New project and Examples when full size, the Modpack Studio, Settings' pages, the World designer's side panel excepted) lays its content in one **page column** (`components/ui/PageColumn.tsx`, with the maths in `components/ui/layout.ts`):

- **Gutter** 24 px each side (16 px below 1,000 px of window).
- **Width.** The column is as wide as a whole number of cards fits: `n = floor((window - 2 * gutter + gap) / (card + gap))`, with the card 242 px and the gap 12 px (today's sizes, so drawn stills stay one still pixel per device pixel and More ideas' placing in `ideas/idea-seeds.ts` holds), `n` between 2 and **10**, and the column `n * card + (n - 1) * gap` wide, centred. At 1,280 px that is 4 cards (1,004 px), at 1,920 px 7 (1,766 px), at 2,560 px 9 (2,274 px); from a window of about 2,580 px the column holds 10 cards (2,528 px), stops growing and centres.
- Everything on the page aligns to the column's edges: the search bar, the hero, Learn, every row and grid. Paragraphs are capped at 72 characters (`max-w-[72ch]`) inside it.
- Studios with a form and a preview keep their split layout (form, preview panel) at full width; the column applies to pages of cards and lists.
- **Added at the fold (audit K1):** "window" in the formula is the width of the box the column sits in: the window on Home, the editor panel between the element list and the dock in a Studio (the Game and map Studio's picker shows 7 cards a row in a 2,560-pixel window with both open, not 9). Dialogs take their width from D17.

### D2 Rows show whole cards; no sideways scrollbars on Home

A group's row on Home shows exactly `n` whole cards (the column's count) in one grid row, never a cut card and never a horizontal scrollbar. **Show all N** keeps today's behaviour (the whole group as a grid with **Back**, ADR 0129 D1). A group with fewer cards than `n` ends where its cards end. More ideas keeps its endless Show all grid. The rails' snap scrolling, scrollbars and partial sixth card go (`Rail.tsx` becomes a one-row grid); the keyboard order is the reading order, and arrow keys move between cards as `onCardArrows` does today.

### D3 A type scale with a 12-pixel floor

The app's text sizes are a fixed scale set once in `styles.css` `@theme` (Tailwind's own size variables redefined, so the 1,762 existing `text-xs` uses rise at once without touching their files):

| Name | Tailwind class | Size / line height | Used for |
|---|---|---|---|
| Caption | `text-xs` | 12 / 16 | tags, badges, counts, meta lines, keyboard hints |
| Small | `text-sm` | 13 / 18 | card sentences, chips, secondary buttons, field help |
| Body | `text-base` | 14 / 20 | body text, labels, inputs, menus, primary buttons |
| Title | `text-lg` | 16 / 22 | card titles, dialog section titles |
| Heading | `text-xl` | 18 / 24 | row and section headings |
| Page | `text-2xl` | 22 / 28 | page and Studio titles |
| Display | `text-3xl` | 28 / 34 | the hero's headline only |

No text in the app is smaller than **12 px** at 100 %: the arbitrary `text-[9px]` to `text-[11px]` classes go, and a unit test (`app/test/ui/type-floor.test.ts`) fails on any `text-[Npx]` under 12 or `text-[N rem]` under 0.857 in `app/src/renderer/src/`, with one allow-list: Try it's HUD (`tryit/hud/`, Minecraft's own GUI scale) and canvas drawing code. Uppercase small caps are no longer used for labels; tags are sentence case. Weights: 400 body, 600 titles, headings and primary buttons; nothing lighter than 400. The root stays 14 px (rem-based layout does not move).

### D4 Contrast targets (WCAG 2.2 AA), and tokens derived for themes

- Text at least **4.5:1** on whatever is behind it, including muted text on bg and on panel and the text on an accent button; large text (18 px and up, or 14 px bold and up) at least 3:1.
- A control's visible edge (chip, secondary button, input, checkbox, card in focus) and every focus indicator at least **3:1** against its surroundings.
- Text over a picture (Preview tag, captions, Play) sits on an opaque scrim of at least 4.5:1, never on the picture itself.
- New tokens are **derived** from the eight in CSS (`color-mix()` in OKLab), not added to the theme format: `--color-border-strong` (border mixed toward text until 3:1 on panel), `--color-surface-raised` (panel a step toward text, for hovered rows), `--color-on-accent` (the panel colour, the accent button's text), `--color-scrim` (bg at 85 %), `--color-focus` (the accent). Exact mixes are tuned by B1052 to pass both built-in looks; a plugin theme still sets only the eight colours of `ThemeColours` (plugin API unchanged) and inherits the rest.
- `themes/contrast.ts` checks four more pairs for every theme, light and dark: muted on bg and on panel (4.5:1), on-accent on accent (4.5:1), border-strong on panel (3:1, computed from the derived mix). A theme that fails is refused with the pair named, as today.
- **Added at the fold (audit S3):** a tinted note (New here?, and every other note that today uses the accent at 10 % over the background) takes its fill from one more derived token, `--color-note` (the accent mixed into bg; the share tuned by B1052, at most 10 %), and a fifth pair is checked for every theme, light and dark: **muted on note, 4.5:1** (computed from the same mix). Today's light look fails it: **Got it** is `#6a6a66` on `#e2e8e3`, 4.36:1, the only contrast failure the audit measured (19 hits, all this pair). No class in `components/`, `studios/`, `gamehub/` or `redstone/` writes `bg-accent/10` after B1052; notes use `bg-note`.

### D5 Card anatomy

Every card in the app (Home's gallery and Learn, the Showcase cards, More ideas, the Catalogue, New project's starters, Examples, and, added at the fold for audit C1 and M1, the Creator's flow cards and Home with a mod's Make tiles, D25) has, top to bottom:

1. **Picture**, 16:10 (240 by 150 inside a 242-pixel card), drawn pixel for pixel; at most one badge row on it (D7).
2. **Kicker**, only where cards from several groups share one heading (Featured, Show all of Featured, search results, New project's All): the card's own group in sentence case, `text-xs` muted ("Blocks", "Mobs"). Never the heading it sits under: no "Featured" in Featured, no "Gear" in Gear.
3. **Title**, `text-lg` semibold, up to two lines (no truncation; `line-clamp-2`).
4. **Sentence**, `text-sm` muted, up to two lines, the space kept so cards in a row line up.
5. **Facts line** where the card has facts (the Catalogue's kind and players: "Team · 4–16 players"), `text-xs` muted, as plain text, not pills.
6. **Actions**, one primary and at most one secondary, at the bottom (D7).

A fact true of every card in a section is said once in the section's sentence, not on each card (D9). `STORE_CARD_HEIGHT` is re-measured by B1055 and `home-gallery-path` holds the new value.

### D6 The hero is a stage

Home's hero (no mod open) is one band across the column: on the left the product name as a `text-xs` muted line, the headline at Display size, the sentence (`text-base`, 72 characters at most) and the three actions as large buttons (D7); on the right a **stage**, 16:9, as wide as half the column, that plays a **Featured clip** (the Showcase's own clips, ADR 0118) with its caption, the card's title and **Make this**, and a row of five small thumbnails under it (the first five Featured cards) that switch the clip; every 12 seconds the stage moves to the next of the five unless the pointer or focus is on it.

- **One clip at a time** (ADR 0118's rule) still holds on all of Home: the stage is a clip spot of the lowest priority; a hovered or focused card (Featured or any row) takes the clip, and the stage shows that clip's last frame as a still until the card lets go.
- With **Play showcase clips** off, `prefers-reduced-motion`, a covered or hidden window, or no WebGL: the stage shows the clip's still (a frame drawn once at the clip's still time, which is not motion, or the drawn still without WebGL) and no timer runs.
- The stage and its clip code are lazy (`ClipView` is already a lazy chunk); `HeroPicture.tsx` is removed. Below 1,000 px the stage moves under the words instead of hiding.

### D7 Badges and buttons

- **Button sizes:** compact 28 px high (toolbar, chips, icon buttons 28 by 28), default 32 px (cards, dialogs, forms), large 40 px (the hero's three actions and a dialog's main action). Every target is at least 24 by 24 px (WCAG 2.2 2.5.8).
- **Primary** (one per card or dialog): accent fill, `--color-on-accent` text, `text-sm` semibold at compact and default, `text-base` at large. **Secondary**: panel fill, `--color-border-strong` edge, text colour. **Quiet**: no edge until hovered (toolbar and inline actions). Hover changes fill or edge, never only opacity.
- **Badges on a picture:** at most two, in the picture's corners on the scrim (D4), `text-xs`, sentence case: the **Preview** tag (top left; kept wherever a clip plays, ADR 0118) and a round 28-pixel Play or Pause button (bottom right, with its label for screen readers), shown on hover, on focus and while playing, else hidden. A card without a clip has no badge.

### D8 Pictures on cards are distinct

Blockloom draws every card picture it can (ADR 0141); MSM chooses what each card shows. The rules:

- **P1 Shows what the flow makes.** A card's look names the slot of the thing the flow makes (a potion bottle for Potion; the effect's icon on a small figure for Status effect; a pack icon for Resource pack and a pack icon with a data book for Resource and data pack). A look may compose up to three slots side by side (lead and two companions), as today.
- **P2 Distinct on one screen.** On one screen (Home as a whole, the Catalogue as a whole, New project, Examples, and, added at the fold, the Creator's flow picker and Home with a mod's tiles; audit H7 adds the Mobs row's four grey spawn eggs, the three blue bottles and the Worlds row's flat squares to C8's list) no two cards share a lead slot with the same colours, no two cards in one row share a lead slot at all, and no two cards' stills are byte-identical. A card that would show its example's own pictures falls back to its look when another card on the screen already shows the same pictures (`card-picture.ts`).
- **P3 Not near-identical.** Two stills on one screen differ in at least 25 % of their pixels or by a mean colour difference of at least 0.08 in OKLab; the test (`app/test/ui/card-pictures-unique.test.ts`) draws every card's still in node with the library's `artLookPng` and the stills codec the existing card picture tests use (verify at implementation), and checks P2 and P3 for Home, the Catalogue and New project.
- **P4 Blocks as blocks.** A card whose lead is a block face draws it as a small cube (three faces, the top and two sides shaded at 100, 80 and 64 %) by the stills composer, so a block card never reads as a flat colour square; items stay flat sprites.
- **P5 No placeholders on cards.** Every card's lead slot is one Blockloom draws (`artRecipeInfo(id).drawn`); the test fails on one that is not.
- **P6 Better drawings arrive by themselves.** When Blockloom's vendored core changes (the user is adding training pictures for item shapes upstream), the stills' cache key already changes with the engine (ADR 0135 D5); the contact sheet (`tools/card-sheet`, B1053) and the uniqueness test are re-run in that brief. MSM never hand-draws a card picture and never edits `vendor/blockloom-core/`.

### D9 The Game and map Studio's picker

The Catalogue uses the page column (D1) and the card anatomy (D5): nine columns at 2,560 px instead of twelve, each card with its picture, title, sentence, the facts line ("Team · 4–16 players") and **Make this**. **Plays without mods** moves to the section's sentence ("Every game type here plays without mods.") and a card says only the exception (**Needs MSM's mod**, as a facts-line word with the warning colour). The kind chips stay (the filter); **Start from an empty game** stays at the top right. **More to start from** follows the same grid. Each game type gets a distinct picture under D8 (Bed Wars-style and TNT run, and the four flags, among them). The test ids `catalogue-kind-<id>`, `catalogue-players-<id>` and `catalogue-soon-<id>` stay on the facts line's parts.

### D10 Spacing rhythm

Spacing uses a 4-pixel grid with five steps between blocks: 4 (inside a control), 8 (between a label and its control, between badges), 12 (between cards, between a card's parts), 24 (between rows and sections), 40 (between the hero and the first row, and around a page's top). A row heading sits 12 px above its cards; **Show all N** aligns to the heading's baseline at the column's right edge. Corners: 6 px on controls, 10 px on cards and dialogs, 14 px on the hero.

### D11 Size of everything

**Settings > Looks > Size of everything** sets the window's zoom (Electron `webContents.setZoomFactor` in main, stored in the settings): **Automatic** (the default), 90 %, 100 %, 110 %, 125 % and 150 %; **View > Bigger** (Ctrl/Cmd+=), **Smaller** (Ctrl/Cmd+-) and **Normal size** (Ctrl/Cmd+0) step through the same list (clashes with `shortcuts.ts` and Monaco checked at implementation). **Automatic** is 100 % for a window under 2,200 device-independent pixels wide, 110 % from 2,200 and 125 % from 3,000, read from the window's content bounds (not CSS pixels, so the zoom cannot feed back on itself) and re-read on resize and on a move to another display. Drawn stills already follow `devicePixelRatio` and stay sharp. The page column (D1) works on the zoomed CSS width, so a 2,560-pixel window at Automatic (110 %, 2,327 CSS px) still shows 9 cards a row, each drawn 10 % larger.

### D12 Focus and motion

- **Focus:** every focusable element shows a 2-pixel `--color-focus` outline with a 2-pixel offset on keyboard focus (`:focus-visible`); `outline-none` and `outline-hidden` are allowed only in a class string that also sets a `focus-visible:` ring (a unit test in `type-floor.test.ts`'s file checks the class strings); a card shows its ring around the whole card when any of its controls has focus (`focus-within`), and its picture is not a separate tab stop.
- **Forced colours:** under `forced-colors: active` (Windows contrast themes) focus rings, edges and badges use system colours (`Highlight`, `CanvasText`, `ButtonBorder`); pictures stay.
- **Motion:** transitions 150 ms or less, on colour, edge and the 2-pixel hover lift only; under `prefers-reduced-motion` nothing moves (no lift, no smooth scroll, the hero's timer off, clips not started, D6). No layout shift when pictures arrive: every picture box keeps its size with a skeleton (ADR 0129 D5).

### D13 Themes inherit it

The visual system is colours from the eight theme tokens plus derived tokens (D4), and sizes, spacing, corners and type that are not themeable (ADR 0137's `themes` reach colours only). A plugin theme therefore changes every screen of this batch by its eight colours and must pass the wider contrast check (D4). Try it, the live views, the Showcase's clips and Surprise me keep their own game colours, as ADR 0137 kept them.

### D14 Measured, not judged

Every brief of the batch proves its screens with the same in-page checks (`app/e2e/ui-checks.ts`, B1050) run on the built app under xvfb with SwiftShader: no visible text under 12 px; text contrast at least 4.5:1 (3:1 large) against the nearest opaque background; every Tab stop shows a visible focus outline; no horizontal overflow of the page; every button and link target at least 24 by 24 px; on Home, no card cut by its row. Before and after screenshots at 1,920 by 1,080 and 2,560 by 1,440 (device scale 1, dark; light where a brief changes colours) go into `docs/reference/ui-polish/B<nnn>/`. First paint may grow at most 500 bytes a brief (stop line 5,767,168; 5,720,189 at B1048, 5,720,657 after B1051).

**Added at the fold:**

- The checks and the pictures run with **Size of everything at 100 %** (D11's Automatic would zoom the 2,560-pixel window to 110 % and the pictures could not be compared with the audit's `before/` set); one extra picture of `home-top` at Automatic is kept by the brief that owns Home.
- A brief's exit criteria are **counts in `checks.json` per screen id** of `app/e2e/ui-shots.spec.ts` (`-g <id>`), at 1,920 by 1,080 and 2,560 by 1,440 in both looks, against the audit's `checks-before.json`: `smallText` 0 (outside D3's allow-list), `lowContrast` 0, `overPicture` 0, `pageOverflowX` 0, `sidewaysScroll` 0 and `cutCards` 0 (outside code editors and Try it's log), `smallTargets` 0, the focus walk's `noFocus` 0 and `truncated` false (D24).
- Two checks are added to `ui-checks.ts` by B1052: `idText` (visible text that reads as an id, `namespace:path` or a bare `snake_case` path with a slash, outside an open **More options**, a code or raw text editor and an element marked `data-ids-ok`; D16) and `truncatedUntitled` (text cut with an ellipsis that has no `title` or tooltip; D23). Both must be 0 on a screen its brief owns.

### D15 The audit comes first

"All the UI" means every main screen, not only the two in the screenshots. The first brief (B1050) screenshots Home (with and without a mod), New project, Examples, the Creator, the most used Studios (Block, Item, Mob, Recipe, Rules, Function editor, Structure), Try it, Settings (every page), the Game and map Studio (every tab), the World designer, the Modpack Studio, search, the AI helper panel and Things to fix, in both looks, at 1,366 by 768, 1,920 by 1,080 and 2,560 by 1,440, runs D14's checks on each, and lists every concrete problem with the decision of this ADR it breaks and the brief that fixes it. The orchestrator folds the list into the plan before wave U1, as a spike is folded.

### Decisions added at the fold of the audit (2026-12-07)

The audit (`docs/reference/ui-polish/AUDIT.md`, B1050) listed fourteen kinds of problem no decision above covers. Each decision below names the audit's problem numbers it answers; the brief that carries it is in the plan.

### D16 No id in the default view (audit S8, P1, E1, C5, T2, T3, T4, T7, W2)

ADR 0130's plain words hold on every screen of this batch: the default view never shows a `namespace:path` id, a file path, a kind's id or a raw enum value. A thing is named by its name (the project's display name, Minecraft's own name for a vanilla thing through the app's plain-name helpers, a kind's plain word); its id is behind **More options**, in **Edit as raw text**, or in the name's tooltip. This covers Problems' rows (the thing's name, then the sentence), the Examples list, Add element's template names (no `block/` prefix, no namespace), the Recipe Studio's inputs and crafting preview, the Mob Studio's Category, the Structure Studio's palette and Notes, the Item Studio's Rarity ("Common (the usual)", not "(default: common)") and the World designer's **Where it goes** lines, which move under **More options** as in every other Studio. Checked by `idText` (D14) and the existing plain-words sweep (`app/test/components/plain-sweep.ts`).

### D17 Three dialog widths, capped at large windows (audit N1, E2, Q2, Y1)

A dialog is one of three widths, set by shared classes in `components/ui/layout.ts`: **small** `min(90vw, 440px)` (questions and confirmations), **medium** `min(94vw, 640px)` (forms), **large** `min(94vw, 1200px)` (anything that shows cards, a list with a detail pane, or pages: New project, Examples, Add element, Settings, the guide, search). A large dialog lays its cards on the whole-card grid of D2 inside its own width (four 242-pixel cards at 1,200 px) and is never taller than 90 % of the window. No dialog sets its own pixel width. A picker over a scene (Try it's block picker) is a medium dialog or a side sheet, never a cover of the scene (D26).

### D18 Settings is a list of pages (audit G1, G2, G3)

Settings is a large dialog (D17) with the pages listed down its left side (200 px, the eleven pages and plugins' pages by name, the current one marked, arrow keys move, one Tab stop) and one page shown at a time on the right, its text capped at 72 characters and its controls at the default size (D7). Opening Settings at a page (the catalogue's links, search, Settings > Looks) selects that page. Below 800 px of window the list becomes a select above the page. Paths are shown at `text-sm` and wrap; they are never cut.

### D19 Studio columns at large windows (audit S10, T5, T6, W5, C2, K5)

With a mod open the main area is the element list (200 to 280 px), the editor, and the dock (260 to 360 px; up to 440 px from a 2,200-pixel window). Inside the editor the **form is 480 to 880 px** wide and the preview takes the rest; when the preview has nothing to show it shrinks to a 320-pixel empty state (D22) and the form keeps its 880 px, the pair centred. A form's nested parts (the Rules Studio's steps) use the form's whole width. An editor that is the Studio's main part (the Function editor, Edit as raw text) fills the height left to it. A preview is sized to its panel, never to a fixed pixel size, and text drawn inside it follows the 12-pixel floor at the size shown (the Game tab's round preview, the recipe grid). The Creator's question column follows the same rule (480 to 880 px beside its preview), and the World designer's controls column is at least 360 px so no **Where it goes** line is wider than its control.

### D20 One count of things to fix (audit S6)

A thing to fix is a problem of severity error or warning (the status bar's rule today); tips are counted apart and never added to it. One function (`components/fix-count.ts`, B1066) gives both numbers, and the status bar, the Things to fix band and the dock's Problems tab all read it: "4 things to fix" everywhere, and "Problems (4)" with "Tips (2)" beside it. With nothing to fix the band over the status bar is not drawn; the status bar says "Nothing to fix" in its place.

### D21 One control for one thing (audit S7, W1, W4)

Nothing is offered twice on one screen. The live preview has one home, beside the form (ADR 0047 D4): while that pane is shown the dock has no Preview tab, and the Studio header's toggle is the one switch, worded **Hide preview** and **Show preview**; with the pane hidden the dock's Preview tab is there as today. The header's **Ask AI** stays (it asks about this thing, which the dock's tab does not) and is worded **Ask about this**. The World designer draws its map once (its own; no preview pane beside it) and asks the name once (the shared Name section; the designer's own Name field goes). Test ids stay; the changed labels go to the guide brief.

### D22 Empty states (audit S11, M4, T6, W3)

A section with nothing in it and nothing to add in the default view is not drawn (an empty Notes). A panel or page with nothing to show says so in one `text-base` sentence, centred in a block at most 320 px wide, with the one action that fills it where there is one ("No problems. Your mod is ready to play.", "Pick something with a picture to see it here.", the Modpack Studio's **Make a modpack** as a large button). An empty panel never keeps more width than that block needs (D19).

### D23 Long names and long text (audit M3, C4, H6, S9)

Titles follow D5 (two lines, not cut). In lists (the element list, asset lists, pickers) a name is one line, cut with an ellipsis only when it carries the full name as its `title` (the app's `Tip`), and the row shows the full name on keyboard focus too. Sentences wrap; text never runs under a panel's edge (Problems' **Last export** lines). A card's sentence is written to fit its two lines at the card's width; a test holds the library's card sentences to that length. Checked by `truncatedUntitled` (D14).

### D24 Tab order (audit S13, with S4 and K3)

A list or grid of like things is one Tab stop with a roving focus: arrow keys move inside it, Home and End jump, Tab leaves it. This holds for the element list, a row or grid of cards (`CardGrid`: Tab then reaches the current card's actions only), Settings' page list, tab lists and tab panels. A project screen starts with a link **Skip to the editor**, shown on focus. No screen's Tab walk is longer than 150 stops (the audit's eleven truncated walks), and every stop shows the focus ring of D12.

### D25 Home with a mod's tiles carry pictures (audit M1, M2)

Home with a mod open uses the page column (D1) and the card anatomy (D5): each Make tile is a card with the picture of what it makes (the still of its first flow's look, under D8's rules), its title and its sentence; tiles are grouped under sentence-case headings and laid on the whole-card grid, a group with one tile sharing its row with the next group rather than leaving the row empty. Outline icons are kept for tool-like tiles only (Surprise me, Ask the AI helper), drawn on the picture box at 48 px.

### D26 Try it's picker and side panel (audit Y1, Y2, Y5)

Try it's block picker is a side sheet 360 px wide over the scene's left edge (D17), with rows and a close button of at least 28 px, so the scene stays visible behind it. The side panel (Keys, What happened) is 280 px (240 px below 1,400 px of window), its lines wrap at words and nothing in it scrolls sideways. The scene, the HUD and behaviour do not change.

### D27 A search result's preview shows that result (audit Q3, Q2)

The preview beside a result draws the thing the line names: a template or flow line shows that template's or flow's own card still (D8), never another example's picture; a line with no picture of its own shows its kind's icon on the picture box. The search panel is a large dialog (D17) with result lines at `text-base`, kind labels and scope chips at the compact size (D7).

## Audit findings (B1050, folded 2026-12-07)

The audit shot 47 screen ids at 1,366, 1,920 and 2,560 px wide in both looks and ran D14's checks on each (`docs/reference/ui-polish/AUDIT.md`, `checks-before.json`, 202 pictures in `before/`). Its problem numbers (S1 to S13 the shared shell, H Home, M Home with a mod, N New project, E Examples, Q search, C the Creator and Add element, T the Studios, P Problems and the helper, Y Try it, G Settings, K the Game and map Studio, W the World designer and the Modpack Studio) are the numbers used in this ADR and in the plan.

- **Totals before** (dark / light): text under 12 px 1,971 / 1,970 at 1,920 and 2,465 / 2,466 at 2,560; targets under 24 px 1,308 and 1,581; low contrast 0 / 19 (all **Got it**, D4); sideways scrolls 16; cut cards 15; page overflow 0; Tab stops with no visible focus 29; Tab walks cut at 150 stops on 11 of 30 screens.
- **Confirmed:** C1 to C12 of the Context as measured (C6: the colours pass, the sizes do not).
- **Covered by D1 to D13:** S1, S2, S4, S5, S12, H1 to H5, H7 to H10, N2, E3, Q1, C3, T1, T8, P2, P3, Y3, Y4, K1 to K4, W3 (its sizes).
- **Covered by the fold:** S3 (D4, amended); C1 (D5, amended); S8, P1, E1, C5, T2, T3, T4, T7, W2 (D16); N1, E2, Q2, Y1 (D17); G1 to G3 (D18); S10, T5, T6, W5, C2, K5 (D19); S6 (D20); S7, W1, W4 (D21); S11, M4, T6, W3 (D22); M3, C4, H6, S9 (D23); S13 (D24); M1, M2 (D25); Y1, Y2, Y5 (D26); Q3 (D27).
- Every problem number has a brief in the plan's section 4 ("Every audit problem and its brief"). The checks after each wave are recorded here at the close (B1063).

## Consequences

- Home at 2,560 by 1,440 fills 2,274 px at 100 % (9 cards a row; 9 larger ones at Automatic) instead of 1,400; the hero carries a real scene; nothing on Home scrolls sideways.
- Text rises across the app at once (D3): every `text-xs` gains 1.5 px and every `text-sm` 0.75 px. Dense Studios and dialogs may wrap or overflow where they fitted; the audit's after shots and the per-screen checks find them, and the U2 and U3 briefs fix them.
- `STORE_CARD_HEIGHT` and the cards' line count change; `home-gallery-path`, `home-ideas-path` and `showcase-path` are updated by the brief that changes them.
- The theme contrast check is stricter; built-in looks pass; a third-party theme made before this may be refused with the pair named (no catalogue themes exist yet).
- First paint: CSS counts. The scale and derived tokens are a few hundred bytes; the hero's stage and the zoom setting are lazy; each brief measures from an empty `app/out`.
- The guide pages that name Home's parts (`showcase.md`, `first-mod.md`, `game-studio.md`, `looks.md`, `more-options.md`) and the search words for **Size of everything** and the View menu items are updated by the guide brief.
- The fold adds layout and wording changes the first draft did not have: Settings becomes pages (D18), three labels change (**Hide preview**, **Show preview**, **Ask about this**, D21), the dock's Preview tab is hidden while the preview pane is shown, the World designer loses its second map and second Name field, and ids leave seven default views (D16). Test ids stay; e2e specs that read those labels are updated by the brief that changes them.
- The theme check gains a fifth pair (muted on note); the built-in light look is retuned to pass it.
- No new dependency, no plugin API change, no change to a project file or the format.

## Vetoable defaults (for the user)

1. The page column snaps to whole 242-pixel cards and stops at 10 cards (2,528 px), centred (D1). Alternatives: full width with stretching cards, or a fixed cap.
2. Rows show whole cards and drop sideways scrolling (D2). Alternative: keep the rails, with arrow buttons and whole-card paging.
3. The 12-pixel floor and the scale 12, 13, 14, 16, 18, 22, 28 (D3).
4. The kicker shown only where groups mix (D5).
5. The hero as a stage that plays the Featured clips in turn every 12 seconds (D6). Alternatives: one fixed clip, or a still only.
6. **Plays without mods** said once per section (D9).
7. Blocks drawn as small cubes on cards (D8 P4).
8. **Size of everything** at Automatic by default: 110 % from 2,200 px wide windows, 125 % from 3,000 (D11). Alternative: 100 % unless the user changes it.
9. The stricter theme contrast check (D4).
10. Settings as a list of pages in a wide dialog (D18). Alternative: today's one scrolling dialog, only wider.
11. One preview at a time: the dock's Preview tab hidden while the preview beside the form is shown, and the header's buttons worded **Hide preview**, **Show preview** and **Ask about this** (D21).
12. Home with a mod's Make tiles as picture cards (D25). Alternative: keep the outline icons.
13. Try it's block picker as a side sheet instead of a dialog over the scene (D26).

## Status

Proposed (2026-12-07, the orchestrator, on the user's request "improve all the ui"). The plan is `docs/PLAN-ui-polish.md` (briefs B1050 to B1066, reserves B1067 to B1069 and B1073 to B1075; B1070 to B1072 belong to World designer part 2). The audit B1050 ran first and **its numbers are folded in** (2026-12-07): D1, D4, D5, D8 and D14 amended, D16 to D27 added, "Audit findings" above, thirteen vetoable defaults. The ADR stays Proposed until the batch closes (B1063), when it becomes accepted with findings. The defaults above are put to the user; work goes ahead on them unless vetoed, and a veto after a wave has merged becomes a follow-up brief.
