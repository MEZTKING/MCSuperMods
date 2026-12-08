# UI polish audit (B1050, before)

The audit ADR 0143 D15 asks for: every main screen of the app shot at three window sizes in both looks, the in-page checks of D14 run on each, and every concrete problem listed with the decision it breaks and the brief that fixes it. It was made on the base commit of B1050 (wave U0), before any UI polish brief. The orchestrator folded it into ADR 0143 ("Audit findings") and the plan before wave U1 (2026-12-07); the plan is deleted since the close, and ADR 0143 "Close (B1063)" records what each brief did and what was left (the "After U3" table below, reserve B1073).

## How it was made, and how to make it again

From `app/`, after `pnpm --filter @msm/app build`:

```sh
UI_SHOTS="$PWD/../docs/reference/ui-polish/before" \
  xvfb-run -a -s "-screen 0 2600x1500x24" \
  pnpm exec playwright test -c e2e/playwright.config.ts ui-shots
```

- `app/e2e/ui-shots.spec.ts` runs only when `UI_SHOTS` names a folder (`testIgnore` in `playwright.config.ts` and a `test.skip`), so CI and the normal e2e run never see it. `UI_SHOTS_SIZES` (default `1366x768,1920x1080,2560x1440`) and `UI_SHOTS_LOOKS` (default `dark,light`) narrow a run; `-g <screen id>` runs one screen.
- The X screen is 2,600 by 1,500 (not 2,560 by 1,440 as the plan wrote) so the window of 2,560 by 1,440 content plus its frame fits; the content size is set with `BrowserWindow.setContentSize` and checked against `window.innerWidth`. SwiftShader, device scale 1. No Minecraft folder and no AI key, as the brief asks.
- The look is set by `emulateMedia({ colorScheme })` and the root's `data-scheme`, the same as Settings > Looks does.
- Pictures: `<screen>[-p<n>]-<w>x<h>-<look>.png`. **Committed:** the 1,920 by 1,080 and 2,560 by 1,440 sets, optimised with `pngquant --quality 70-90 --speed 1` (WebP at quality 80 was no smaller). **Not committed:** the 1,366 by 768 set (regenerate with `UI_SHOTS_SIZES=1366x768`); its checks are in `checks-before.json` all the same, and this page quotes them where the small window matters.
- Size: `before/` holds 202 pictures, 17.4 MB (17,376,587 bytes); `checks-before.json` is 1.7 MB. The 1,366 set would add 106 pictures.
- `checks-before.json`: one object per screen id; under it one entry per `<w>x<h>-<look>` (or `p<n> <w>x<h>-<look>` for a paged screen) with the checks below, and `focus` (the Tab walk, run once per screen at 1,920 dark). A screen that could not be reached would carry `unreachable` with the reason; none does.

## The checks (`app/e2e/ui-checks.ts`)

`runUiChecks(page)` reads the visible document (or, when a dialog is open, the top `[role="dialog"]` / `[role="alertdialog"]`, named in `scope`). Each check returns a count and up to 20 examples (`where`: the nearest `data-testid` and tag, the text, the size, the ratio, the colours, the box).

| Check | What counts |
|---|---|
| `smallText` | a visible text node whose computed font size is under 12 px (D3). SVG text and disabled text are skipped. `fontSizes` is the histogram of every visible text's size. |
| `lowContrast` | text under 4.5:1 (3:1 for 18 px, or 14 px bold, and up) against the layers behind it composited down to the first opaque background (D4). |
| `overPicture` | text with a picture (`background-image`, or an `img`, `canvas` or `video` under its middle) behind it and no opaque scrim; the ratio is the worse of the text over black and over white through whatever translucent layers there are (D4). |
| `pageOverflowX` | how far the document scrolls sideways (D1, D14). |
| `sidewaysScroll` | an element that scrolls sideways inside the page (D2). |
| `cutCards` | a list item or card only partly visible inside a sideways-scrolling box (D2). |
| `truncatedText` | text cut with an ellipsis (D5: titles are never truncated). |
| `smallTargets` | a button, link outside running text, tab, menu item, checkbox, switch, radio, select or summary under 24 by 24 px (D7, WCAG 2.2 2.5.8). |

`runFocusChecks(page)` presses Tab up to 150 times and classifies each stop: an outline, a box-shadow change or an edge change on the element or its two nearest ancestors is a visible focus; a stop with none is `noFocus`; one whose only change is its background is `backgroundOnly` (D12). `truncated: true` means the walk reached 150 stops before coming back to the first.

## Screens

47 screen ids, all reached. Settings is eleven ids (one per page); Home's rows are paged (`home-rows-p1` to `-p7` at 1,366, `-p5` at 1,920, `-p4` at 2,560, one picture per screenful).

| Screen id | What is on it | Project |
|---|---|---|
| `home-top` | Home with no mod open, at the top | none (new install) |
| `home-rows` | Home scrolled through every row and More ideas, one picture per screenful | none |
| `home-show-all` | Blocks' **Show all** | none |
| `home-with-mod` | Home with a mod open (Make tiles, My things) | `fixtures/sample-mod` |
| `things-to-fix` | the status area and Problems dock with that mod | `fixtures/sample-mod` |
| `new-project` | New project | none |
| `examples` | Examples | none |
| `search` | the search panel with "sword" | none |
| `modpacks` | the Modpack Studio, empty | none |
| `settings-<page>` | each Settings page, scrolled to its heading: `game-locations`, `vanilla-assets`, `updates`, `looks`, `showcase`, `pictures`, `search`, `world-backups`, `ai-helper`, `ai-pictures`, `plugins` | none |
| `studio-block`, `-item`, `-mob`, `-recipe`, `-rules`, `-function`, `-structure` | the Studios on `curio_block`, `ruby_gem`, `wanderer`, `lucky_lantern`, `lucky_block_rules`, `check_sky`, `stone_well` | `examples/all-kinds` |
| `add-element` | the Add element dialog | `examples/all-kinds` |
| `creator`, `creator-questions`, `creator-live` | the Creator's flow picker, Gear set's questions (Sapphire), its Live tab | `examples/all-kinds` |
| `problems` | the Problems dock with problems | `examples/all-kinds` |
| `ai-panel` | the AI helper panel with no key | `examples/all-kinds` |
| `play-friends` | Play with friends | `examples/all-kinds` |
| `tryit` | Try it, Grid ground, the block picker open | `examples/all-kinds` |
| `game-picker` | the Game and map Studio's **Pick a game type** | a new mod |
| `game-game`, `-teams`, `-timers`, `-areas`, `-command-blocks`, `-map`, `-story`, `-lobby`, `-test-share` | every tab of the Game and map Studio | `examples/games/bed-wars` |
| `paper-dialog` | Export as a Paper plugin | `examples/games/bed-wars` |
| `world-designer` | the World designer on the Islands preset | a new mod |

What could not be reached as the user would see it, without the Minecraft folder or a key:

- **Play with friends** shows only its failure state ("Your mod could not be built"): this environment has no runtime jar, so the offer view (host, invite, the local Paper server) is not shot. A run with `MSM_E2E_RUNTIME_DIR` set, or on a machine with the Minecraft folder, reaches it.
- **Every Studio's preview** of a vanilla-based model draws Minecraft's missing texture (the magenta and black cube of `studio-structure`) and shows **Vanilla assets not found**; Try it's vanilla blocks show stand-ins. These are the environment, not audit lines.
- **The AI helper** shows the no-key card and the line "This computer cannot lock the key away safely" (no keyring under xvfb); the chat itself needs a key.
- **Things to fix** with `fixtures/sample-mod` has nothing to fix, so `things-to-fix` shows its empty state; the full list with problems is on `problems` and in the status area of every `examples/all-kinds` screen.
- **The Showcase clips** on Home ran with SwiftShader; the drawn stills are what a machine without WebGL sees.

## Problems by screen

Severity: **blocks use** (a thing cannot be done or read at all), **hard to read**, **looks unfinished**, **polish**. "Brief" is the proposed owner from the plan. Pictures are in `before/` (the 1,366 ones are not committed; their names are given for regeneration). Measures quote the 1,920 dark run unless named.

### Everywhere (the shell every screen shares)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| S1 | Text under 12 px on every screen: `text-xs` is 10.5 px and `text-sm` 12.25 px; 10 px tags; 9.8 px sub-headings in the element list (`ElementSidebar.tsx` `subHeadingClass`: "Animations", "Block tags", "Function tags"); 8.4 px somewhere in the dialogs | every picture | `fontSizes` over all screens at 1,920 dark: 1,725 texts at 10.5 px, 189 at 10, 51 at 9.8, 6 at 8.4; 1,253 at 12.25, 707 at 14 | D3 (C5) | hard to read | B1052 |
| S2 | The toolbar's icon buttons and the element list's row and group actions are 21 by 21 px; the element list's group toggles are 14 px high | `studio-block-1920x1080-dark.png` | `main-area button` 21×21 (235 examples on 21 screens); `group-toggle-*` 261×14 (on 10 screens) | D7 | hard to read | B1052 (sizes), B1058 (list), B1060 (toolbar) |
| S3 | **New here?**'s **Got it** is muted text on the note's tint: 4.36:1 in light, on every Studio and every Game and map Studio tab | `studio-item-1920x1080-light.png` | `new-here-dismiss` `#6a6a66` on `#e2e8e3`, 10.5 px, 4.36:1 | D4 (a pair D4 does not list: muted on the tinted note) | hard to read | B1052 |
| S4 | The element list's search box has no visible focus | `game-areas-1920x1080-dark.png` | focus walk: `sidebar-search` (232×21) noFocus on all 12 walks that reached it | D12 (C11) | hard to read | B1052 (sweep), B1058 |
| S5 | Uppercase small labels: the element list's sub-labels in some lists, Problems' **LAST EXPORT**, Home's group tags, New project's **BLANK**/**PACKS**, search's **BEST MATCHES**, the Creator's group headings, Home with a mod's **BLOCKS AND ITEMS** | `tryit-1920x1080-dark.png`, `home-with-mod-1920x1080-light.png`, `search-1920x1080-dark.png` | 10 to 10.5 px, `uppercase` | D3 ("Uppercase small caps are no longer used") | polish | B1052 (classes), owners per screen |
| S6 | The status area over the status bar takes about 50 px on every project screen with three lines ("Nothing to fix", "Everything is ready to play.", "Tips (6)") while the status bar under it says "4 things to fix" and the Problems tab says "(6)": three counts that disagree | `studio-item-1920x1080-light.png` | band 50 px high at 1,920; counts 0, 4 and 6 on one screen | new: status area and its counts | looks unfinished | B1060 (status bar), B1058 (Things to fix) |
| S7 | Every Studio has a **Preview** toggle in its title row beside the dock's own **Preview** tab, and **Ask AI** beside the dock's **AI helper** tab | `studio-rules-1920x1080-dark.png` | two controls 10.5 px, 64×16 | new: duplicated Studio header actions | polish | B1058 |
| S8 | The Problems dock shows full ids in monospace (`msm_examples:lone_tower /model`) before every sentence, in the default view | `problems-1920x1080-dark.png` | ids at 10.5 px mono on every row | new: ids in default text (ADR 0130 plain words) | hard to read | B1058 |
| S9 | Text runs off the dock's right edge: Problems' **LAST EXPORT** sentence ("The msm_runtime jar cannot be nested: the runtim…") is cut by the dock, not wrapped | `tryit-1920x1080-dark.png` | about 30 px of each line hidden at 1,920 | new: unwrapped text in the dock | hard to read | B1058 |
| S10 | At 2,560 a Studio splits its middle evenly between the form and the preview (about 950 px each) while the element list stays 280 px and the dock 360 px: an empty preview takes 960 px, and the Rules Studio's nested steps stop at about 830 px inside the 950 px form | `studio-rules-2560x1440-dark.png`, `studio-function-2560x1440-dark.png` | 280 / 950 / 960 / 360 px at 2,560 | new: Studio columns at large windows | looks unfinished | B1058 |
| S11 | An empty **Notes** section is still shown (a heading and **More options** with nothing in it) | `studio-block-1920x1080-dark.png` | 46 px | new: empty sections | polish | B1058 |
| S12 | The toolbar's **Prism Launcher not found** pill is 10 px text in a 19 px pill | every project picture | 10 px, 154×19 (`play-chip`) | D3, D7 | hard to read | B1060 |
| S13 | Many Tab walks reach 150 stops without coming back (Studios, the Game and map Studio): the element list's every row is a stop before the form | `checks-before.json` `focus` | `truncated: true` on 11 of the 30 walked screens (every Studio, Home, Home with a mod, the Game tab) | new: tab order length (a skip link or roving focus in the list) | hard to read | B1058 |

### Home with no mod (`home-top`, `home-rows`, `home-show-all`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| H1 | The column is 1,400 px at every large window: 580 px empty each side at 2,560, 260 at 1,920 | `home-top-2560x1440-dark.png` | column 1,400 of 2,560 (55 %) | D1 (C1) | looks unfinished | B1055 (with B1054) |
| H2 | Every row is a sideways rail with a cut last card and its own scrollbar | `home-top-1920x1080-dark.png`, `home-rows-p2-1920x1080-dark.png` | `cutCards` 1 to 2 a screenful ("130 of 242 px shown" at 1,920 and 2,560; "39 of 242 px" at 1,366); `sidewaysScroll` 1 to 2 a screenful (Featured 3,544 px in 1,400; Games and maps 6,338 px in 1,309 at 1,366) | D2 (C2) | looks unfinished | B1055 |
| H3 | The hero is a flat still of three wood faces on brown beside a short paragraph; half the hero is empty, and the Featured row under it shows the same wood set as a far better 3D clip. At 1,366 the hero fills the whole first screen | `home-top-2560x1440-light.png`, `home-top-1366x768-dark.png` (not committed) | hero about 1,090×300 at 2,560, picture 470×265 | D6 (C3) | looks unfinished | B1059 |
| H4 | Learn: two 242 px cards with a 48 px line icon on a dark gradient, and about 700 px empty beside them | `home-top-2560x1440-light.png` | 2 cards in 1,400 | D5, D6 (C4) | looks unfinished | B1059 |
| H5 | The kicker repeats the row's heading on every card ("FEATURED" in Featured, "BLOCKS" in Blocks, "GEAR" in Gear) | `home-show-all-2560x1440-light.png` | 10 px uppercase on every card | D5 (C7) | polish | B1055 |
| H6 | Card sentences are clipped with an ellipsis after two lines ("watch the signal, th…") | `home-show-all-2560x1440-light.png` | 10.5 px, `line-clamp-2` | D3, D5 | polish | B1055 |
| H7 | Near-identical pictures: the Mobs row shows four grey spawn eggs side by side (Mob skin, Custom mob, Pet, Farm animal); three blue bottles (Consumable in Food, Status effect and Potion in Magic); the Worlds row is flat squares of sand, snow, pink and stone; **Simple block** is a flat green square; **Flower pot** a flat terracotta shape | `home-rows-p2-1920x1080-dark.png`, `home-rows-p3-1920x1080-dark.png`, `home-show-all-2560x1440-light.png` | four eggs in one row; three bottles on one screen | D8 P2, P3, P4 (C8, extended: the Mobs row) | looks unfinished | B1053 |
| H8 | **Play** chip and **Preview** tag are 10 px on black at 70 %; the **Play** chip is 19.5 px high; **Make this** and **See the example** 22 px high | `home-show-all-2560x1440-light.png` | `play-chip` 19.5 px high; actions 23 px | D7 (C9) | hard to read | B1055 |
| H9 | The group chips (Featured, Gear, Blocks…) and the Learn buttons are 23 px high; **Show all** 17.5 px | `home-top-1920x1080-dark.png` | `gallery-chip-*` 23 px; `gallery-show-all-*` 17.5 px | D7 | polish | B1055 |
| H10 | Home's Show all grid is six columns in the 1,400 px column, and the chip bar sits under a hairline that runs the column's width | `home-show-all-2560x1440-light.png` | 6 × 242 | D1 | looks unfinished | B1055 |

### Home with a mod (`home-with-mod`) and Things to fix (`things-to-fix`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| M1 | Home with a mod uses a different layout from Home without one: the Make tiles grid runs the full main area (seven tiles across at 1,920) and is not in the column, and its tiles are outline icons where Home without a mod shows pictures | `home-with-mod-1920x1080-light.png` | tiles 170×140, grid 1,240 px | D1, D5 | looks unfinished | B1055 |
| M2 | Uppercase group headings over the tiles (**BLOCKS AND ITEMS**, **CREATURES**, **VEHICLES**) and single-tile rows leave most of each row empty | same | 10.5 px uppercase; Vehicles one tile in 1,240 | D3, D10 | polish | B1055 |
| M3 | Element names are cut with an ellipsis in the list ("Ruby bricks slab from ruby bricks stonecutting") | `home-with-mod-2560x1440-dark.png` | `truncatedText` 2 at 1,920 and 2,560 | new: long names in the element list (a tooltip or two lines) | polish | B1058 |
| M4 | With nothing to fix, the Problems dock says only "No problems." in a 360 px column with nothing else; the status area still takes its band | `things-to-fix-1920x1080-light.png` | dock 360×1,000 empty | new: empty states | polish | B1058 |

### New project (`new-project`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| N1 | A narrow dialog (`w-[min(94vw,560px)]`) at every size: 560 px at 2,560, with a sideways Showcase strip inside it whose last card is cut | `new-project-2560x1440-dark.png`, `new-project-1366x768-dark.png` (not committed) | 560 of 2,560; `showcase-gallery ul` 3,227 px in 515; `cutCards` "53 of 224 px shown" at 1,366 | D1, D2 | looks unfinished | B1057 |
| N2 | The kind chips (Resource pack, Data pack, Mod, Wizard) are small pills; uppercase **BLANK** and **PACKS** headings; long sentences at 10.5 px | `new-project-1920x1080-dark.png` | chips about 22 px high | D3, D5, D7 | hard to read | B1057 |

### Examples (`examples`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| E1 | Ids in the default list text (`minecraft:model`, kinds by id) | `examples-1920x1080-dark.png` | 10.5 px mono | new: ids in default text (ADR 0130) | hard to read | B1057 |
| E2 | The dialog is 820 px at every size (`w-[min(94vw,820px)]`), a third of the window at 2,560 | `examples-2560x1440-dark.png` | 820 of 2,560 | new: dialog widths at large windows | looks unfinished | B1057 |
| E3 | 28 to 33 texts under 12 px; 10 to 13 small targets | as above | see totals | D3, D7 | hard to read | B1057 |

### Search (`search`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| Q1 | Uppercase **BEST MATCHES** and group headings; result lines at 10.5 px | `search-1920x1080-dark.png` | 10 px uppercase | D3 | polish | B1060 |
| Q2 | The panel is about 1,040 px at 2,560; its preview half is mostly empty under a small picture, the result lines are 10.5 px, the kind labels (Make, Example, Minecraft, How to) 10 px, and the filter chips (Make, My mod, Minecraft, Help) about 18 px high | `search-2560x1440-dark.png` | 1,040 of 2,560; chips about 18 px | D3, D7 | hard to read | B1060 |
| Q3 | The first result **Weapon** ("Sword.") previews a **Ruby Spear**: the preview's picture names another thing than the line | same | — | new: preview picture of a template | polish | B1060 |

### The Creator (`creator`, `creator-questions`, `creator-live`) and Add element (`add-element`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| C1 | The flow picker is nine columns of text-only cards (no pictures) under uppercase group headings, in a dialog that fills the window | `creator-2560x1440-dark.png` | 59 texts under 12 px at 1,920, 81 at 2,560 | D5 (cards have a picture), D3 | looks unfinished | B1057 (with B1053 for the pictures) |
| C2 | The question column is about 320 px wide beside a mostly empty preview; the Items tab shows one 200 px picture and nothing else | `creator-questions-1920x1080-dark.png` | column 320 of 1,888 | new: Creator layout at large windows | looks unfinished | B1057 |
| C3 | At 1,366 the Creator's names and why lines sit over the preview canvas with no scrim | `creator-questions-1366x768-dark.png` (not committed) | `overPicture` 3: "Name" 1.25:1, "What this is called…" 2.83:1 | D4 | hard to read | B1057 |
| C4 | Asset names cut with an ellipsis in the Creator's and Add element's picture lists ("Ruby armour (humanoid leggings)") | `add-element-1920x1080-dark.png` | `truncatedText` 3 | new: long names in lists | polish | B1057 |
| C5 | Add element: the template grid scrolls sideways at 1,366 and descriptions are cut at the right edge; the `block/` prefix and the namespace show in the default view | `add-element-1920x1080-dark.png` | `kind-picker div` 518 px in 515 at every size; 11 small targets at 1,920, 13 at 2,560 | D2, D7, new: ids in default text | hard to read | B1057 |

### The Studios (`studio-block`, `-item`, `-mob`, `-recipe`, `-rules`, `-function`, `-structure`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| T1 | Rules Studio: 103 targets under 24 px (the step chips, the up, down, copy and remove icons at 18 px); the condition chips 22 px | `studio-rules-1920x1080-dark.png` | `smallTargets` 103 at 1,920 | D7 | hard to read | B1058 (the frame), B1061 (the Rules chips) |
| T2 | Recipe Studio: raw ids in the inputs, cut ("minecraft:gold_nugg"); the crafting preview breaks words at about 7 px ("gold_nug get"); Category shows the raw id `misc` | `studio-recipe-1920x1080-dark.png` | preview labels about 7 px | new: ids in default text; D3 | hard to read | B1061 |
| T3 | Mob Studio: the Category select shows the raw id `creature`; the animation selects are 20 px high | `studio-mob-1920x1080-dark.png` | selects 20 px | new: ids in default text; D7 | hard to read | B1061 |
| T4 | Structure Studio: the palette is listed by id in monospace (`minecraft:cobblestone`, `minecraft:water[level=0]`) in the default view; the Notes are technical ("palette index") | `studio-structure-1920x1080-light.png` | 10.5 px mono | new: ids in default text | hard to read | B1061 |
| T5 | Function editor at 2,560: the editor is short with empty space under it | `studio-function-2560x1440-dark.png` | editor about 40 % of the column's height | new: editor height | looks unfinished | B1061 |
| T6 | Rules Studio's empty preview is a 630 px column holding one sentence ("Select an item, block, armour look… to preview it") | `studio-rules-1920x1080-dark.png` | 630×900 empty | new: empty preview | polish | B1058 |
| T7 | Item Studio's Rarity select shows "(default: common)" as its value | `studio-item-1920x1080-light.png` | — | new: placeholder wording | polish | B1061 |
| T8 | Small field help at 10.5 px under every heading ("What this is called in your mod and in the game.") | every Studio picture | about 30 a Studio | D3 | hard to read | B1052 (scale) |

### Problems (`problems`), the AI helper (`ai-panel`), Play with friends (`play-friends`), Paper (`paper-dialog`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| P1 | Problems: ids first in monospace on every row (see S8); the row is a button whose text is 14 px but its id 10.5 px | `problems-1920x1080-dark.png` | — | new: ids in default text | hard to read | B1058 |
| P2 | AI helper: the key card's "What is sent" lists and the steps are 10.5 px in a 360 px dock; **Save and check** reads as disabled grey | `ai-panel-1920x1080-dark.png` | 63 texts under 12 px | D3, D7 | hard to read | B1058 |
| P3 | Play with friends and Export as a Paper plugin: readable, but their sentences are 10.5 px and their secondary buttons 22 px | `play-friends-1920x1080-dark.png`, `paper-dialog-1920x1080-dark.png` | see totals | D3, D7 | polish | B1061 |

### Try it (`tryit`)

The shot opens the block picker, which is a dialog, so the committed checks read only the picker. Y2 and Y3 come from a first run that read the whole page; B1060 should add a `tryit-scene` shot with the picker closed and the games overlay on.

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| Y1 | The block picker covers almost the whole scene (1,000 by 800 at 1,920) | `tryit-1920x1080-dark.png` | picker 1,010×790 of 1,040×900 | new: picker size | polish | B1060 |
| Y2 | The side panel is 200 px: **Keys** wraps one word a line ("Jump; while flying, go up"), **What happened** scrolls sideways | same | `tryit-log` 225 px in 191 at 1,366 (`sidewaysScroll`, first run, before the checks were scoped to the open dialog) | D2, new: panel width | hard to read | B1060 |
| Y3 | The games overlay's board and boss bar are white text on the scene behind a 40 % black layer | `tryit-1366x768-dark.png` (not committed) | `overPicture` 2.85:1 ("Game night"), 1.1:1 (the red score "0"), first run at 1,366 | D4 (scrim) | hard to read | B1060 (the overlay is chrome; the HUD itself is Minecraft's) |
| Y5 | The picker's close button is 16 by 16 px and its rows 23.5 px high | `tryit-1920x1080-dark.png` | `tryit-picker-close` 16×16; 41 small targets at 1,920, 46 at 2,560 | D7 | hard to read | B1060 |
| Y4 | **Preview, not the real game.** strip and the tool buttons at 10.5 to 12.25 px; the speed select 20 px | same | — | D3, D7 | polish | B1060 |

### Settings (`settings-*`, eleven pages)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| G1 | Settings is one fixed 520 px dialog that scrolls through all eleven pages at every window size; no list of pages to jump to | `settings-looks-2560x1440-dark.png` | 520 of 2,560 | new: Settings layout (pages with a side list) | hard to read | B1058 |
| G2 | Paths in monospace at 10.5 px (world backups, game locations) | `settings-world-backups-1920x1080-dark.png` | 10.5 px mono | D3 | hard to read | B1058 |
| G3 | Texts under 12 px and targets under 24 px on every page (see totals) | every `settings-*` | 20 to 40 small texts a page | D3, D7 | hard to read | B1058 |

### The Game and map Studio (`game-picker`, `game-<tab>`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| K1 | The picker's grid has nine columns at 2,560 inside the main area; each card carries three pills, and **Plays without mods** repeats on almost every card; each card also has its own **Try it** | `game-picker-2560x1440-dark.png` | 150 texts under 12 px at 2,560 | D9, D5 (C10) | looks unfinished | B1056 |
| K2 | Bed Wars-style and TNT run share a red grid; Manhunt, Parkour and Capture the flag in the first two rows and Adventure map, Arena game and Goals in **More to start from** are flags; Skyblock and Sky battles' neighbours repeat grass and swords; card sentences cut with an ellipsis | `game-picker-1920x1080-dark.png` | — | D8 (C8) | looks unfinished | B1053 |
| K3 | The tab panels (`game-hub-panel-*`) and the tab list (`game-hub-tabs`) are Tab stops with no visible focus | `checks-before.json` `game-*` `focus` | noFocus 1 to 3 on every tab | D12 (C11) | hard to read | B1056 |
| K4 | Wide tabs are mostly empty: the Teams editor pane, Timers and Areas leave half the panel blank at 1,920 and more at 2,560 | `game-teams-2560x1440-dark.png` | — | D1, D10 | looks unfinished | B1056 |
| K5 | The round preview is a fixed 250 px map; the player names on it are clipped ("Sam") | `game-game-1920x1080-dark.png` | 250 px; names drawn at 2.2 px in the SVG | new: fixed preview size | polish | B1056 |

### The World designer (`world-designer`) and the Modpack Studio (`modpacks`)

| # | Problem | Picture | Measure | Breaks | Severity | Brief |
|---|---|---|---|---|---|---|
| W1 | The live map is drawn twice: in the designer and again in the preview panel beside it | `world-designer-2560x1440-dark.png` | two maps at 2,560 | new: duplicated live map | looks unfinished | B1061 |
| W2 | "Where it goes: density_function/…" ids in the default text; help at 10.5 px | same | — | new: ids in default text; D3 | hard to read | B1061 |
| W4 | **Name** is asked twice: the shared Name section (with **Rename…**) and the designer's own **Name** field right under it | `world-designer-2560x1440-dark.png` | two "Name" headings 60 px apart | new: duplicated field | looks unfinished | B1061 |
| W5 | The designer's controls are a 260 px column of sliders whose "Where it goes" lines are longer than the controls themselves; the map column beside it is 470 px while the preview panel's copy is 940 px | same | 260 / 470 / 940 px at 2,560 | D3, new: designer layout | hard to read | B1061 |
| W3 | The Modpack Studio when empty: left-aligned, a large empty area, small buttons | `modpacks-2560x1440-dark.png` | — | D1, D7 | looks unfinished | B1061 |

## Summary

### The checks' totals per screen

Counts at 1,920 by 1,080 and 2,560 by 1,440 (dark / light), and the focus walk. A paged screen sums its pages.

A cell with two numbers is dark / light. On a screen with a dialog open (New project, Examples, the Creator, Add element, Settings, search, Play with friends, the Paper dialog, Try it's picker) the checks read only the dialog (`scope` in `checks-before.json`). "Focus" is the Tab walk at 1,920 dark: stops (`+` when it reached 150 or repeated before coming back), stops with no visible focus, stops whose only change is the background; "—" where the screen was not walked (its look is the same as a walked one). Page overflow is the most any size or look scrolled sideways.

| Screen | Size | Small text | Low contrast | Over a picture | Sideways scroll | Cut cards | Truncated | Small targets | Page overflow | Focus: stops / no focus / background only |
|---|---|---|---|---|---|---|---|---|---|---|
| `add-element` | 1920x1080 | 16 | 0 | 0 | 1 | 0 | 0 | 11 | 0 | 6 / 0 / 0 |
|  | 2560x1440 | 19 | 0 | 0 | 1 | 0 | 0 | 13 | 0 |  |
| `ai-panel` | 1920x1080 | 63 | 0 / 1 | 0 | 0 | 0 | 0 | 51 | 0 | — |
|  | 2560x1440 | 88 | 0 / 1 | 0 | 0 | 0 | 0 | 70 | 0 |  |
| `creator` | 1920x1080 | 59 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 73 / 0 / 0 |
|  | 2560x1440 | 81 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| `creator-live` | 1920x1080 | 40 | 0 | 0 | 0 | 0 | 0 | 12 | 0 | — |
|  | 2560x1440 | 45 | 0 | 0 | 0 | 0 | 0 | 12 | 0 |  |
| `creator-questions` | 1920x1080 | 25 | 0 | 0 | 0 | 0 | 0 | 19 | 0 | 55 / 0 / 0 |
|  | 2560x1440 | 29 | 0 | 0 | 0 | 0 | 0 | 19 | 0 |  |
| `examples` | 1920x1080 | 28 | 0 | 0 | 0 | 0 | 0 | 10 | 0 | 5 / 0 / 0 |
|  | 2560x1440 | 33 | 0 | 0 | 0 | 0 | 0 | 13 | 0 |  |
| `game-areas` | 1920x1080 | 39 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 | 57 / 3 / 0 |
|  | 2560x1440 | 39 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 |  |
| `game-command-blocks` | 1920x1080 | 24 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 | 45 / 3 / 0 |
|  | 2560x1440 | 24 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 |  |
| `game-game` | 1920x1080 | 44 / 43 | 0 / 1 | 0 | 0 | 0 | 0 | 27 | 0 | 150+ / 1 / 0 |
|  | 2560x1440 | 63 | 0 / 1 | 0 | 0 | 0 | 0 | 29 | 0 |  |
| `game-lobby` | 1920x1080 | 38 | 0 / 1 | 0 | 0 | 0 | 0 | 28 | 0 | 52 / 3 / 0 |
|  | 2560x1440 | 40 | 0 / 1 | 0 | 0 | 0 | 0 | 29 | 0 |  |
| `game-map` | 1920x1080 | 34 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 | 54 / 3 / 0 |
|  | 2560x1440 | 36 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 |  |
| `game-picker` | 1920x1080 | 108 | 0 | 0 | 0 | 0 | 0 | 39 | 0 | 66 / 2 / 0 |
|  | 2560x1440 | 150 | 0 | 0 | 0 | 0 | 0 | 63 | 0 |  |
| `game-story` | 1920x1080 | 24 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 | 44 / 3 / 0 |
|  | 2560x1440 | 24 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 |  |
| `game-teams` | 1920x1080 | 27 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 | 47 / 3 / 0 |
|  | 2560x1440 | 27 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 |  |
| `game-test-share` | 1920x1080 | 32 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 | 49 / 3 / 0 |
|  | 2560x1440 | 32 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 |  |
| `game-timers` | 1920x1080 | 24 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 | 43 / 3 / 0 |
|  | 2560x1440 | 24 | 0 / 1 | 0 | 0 | 0 | 0 | 23 | 0 |  |
| `home-rows` | 1920x1080 | 392 | 0 | 0 | 13 | 13 | 0 | 208 | 0 | — |
|  | 2560x1440 | 410 | 0 | 0 | 12 | 12 | 0 | 215 | 0 |  |
| `home-show-all` | 1920x1080 | 29 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 67 / 0 / 0 |
|  | 2560x1440 | 71 | 0 | 0 | 0 | 0 | 0 | 27 | 0 |  |
| `home-top` | 1920x1080 | 33 | 0 | 0 | 1 | 1 | 0 | 15 | 0 | 150+ / 0 / 0 |
|  | 2560x1440 | 58 / 59 | 0 | 0 | 2 | 2 | 0 | 28 | 0 |  |
| `home-with-mod` | 1920x1080 | 41 | 0 | 0 | 0 | 0 | 2 | 32 | 0 | 150+ / 1 / 0 |
|  | 2560x1440 | 59 | 0 | 0 | 0 | 0 | 4 | 45 | 0 |  |
| `modpacks` | 1920x1080 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 / 0 / 0 |
|  | 2560x1440 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| `new-project` | 1920x1080 | 40 | 0 | 0 | 1 | 1 | 0 | 8 | 0 | 8 / 0 / 0 |
|  | 2560x1440 | 54 | 0 | 0 | 1 | 1 | 0 | 11 | 0 |  |
| `paper-dialog` | 1920x1080 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 / 0 / 0 |
|  | 2560x1440 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| `play-friends` | 1920x1080 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 / 0 / 0 |
|  | 2560x1440 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |  |
| `problems` | 1920x1080 | 67 | 0 / 1 | 0 | 0 | 0 | 0 | 57 | 0 | — |
|  | 2560x1440 | 92 | 0 / 1 | 0 | 0 | 0 | 0 | 76 | 0 |  |
| `search` | 1920x1080 | 36 | 0 | 0 | 0 | 0 | 0 | 4 | 0 | — |
|  | 2560x1440 | 36 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |  |
| `settings-ai-helper` | 1920x1080 | 17 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | — |
|  | 2560x1440 | 20 | 0 | 0 | 0 | 0 | 0 | 3 | 0 |  |
| `settings-ai-pictures` | 1920x1080 | 11 | 0 | 0 | 0 | 0 | 0 | 5 | 0 | — |
|  | 2560x1440 | 21 | 0 | 0 | 0 | 0 | 0 | 5 | 0 |  |
| `settings-game-locations` | 1920x1080 | 10 | 0 | 0 | 0 | 0 | 0 | 5 | 0 | 43+ / 0 / 0 |
|  | 2560x1440 | 13 | 0 | 0 | 0 | 0 | 0 | 7 | 0 |  |
| `settings-looks` | 1920x1080 | 12 | 0 | 0 | 0 | 0 | 0 | 7 | 0 | — |
|  | 2560x1440 | 13 | 0 | 0 | 0 | 0 | 0 | 7 | 0 |  |
| `settings-pictures` | 1920x1080 | 7 | 0 | 0 | 0 | 0 | 0 | 3 | 0 | — |
|  | 2560x1440 | 17 | 0 | 0 | 0 | 0 | 0 | 3 | 0 |  |
| `settings-plugins` | 1920x1080 | 11 | 0 | 0 | 0 | 0 | 0 | 5 | 0 | — |
|  | 2560x1440 | 21 | 0 | 0 | 0 | 0 | 0 | 5 | 0 |  |
| `settings-search` | 1920x1080 | 15 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | — |
|  | 2560x1440 | 20 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |  |
| `settings-showcase` | 1920x1080 | 8 | 0 | 0 | 0 | 0 | 0 | 4 | 0 | — |
|  | 2560x1440 | 18 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |  |
| `settings-updates` | 1920x1080 | 13 | 0 | 0 | 0 | 0 | 0 | 8 | 0 | — |
|  | 2560x1440 | 14 | 0 | 0 | 0 | 0 | 0 | 9 | 0 |  |
| `settings-vanilla-assets` | 1920x1080 | 12 | 0 | 0 | 0 | 0 | 0 | 8 | 0 | — |
|  | 2560x1440 | 15 | 0 | 0 | 0 | 0 | 0 | 9 | 0 |  |
| `settings-world-backups` | 1920x1080 | 15 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | — |
|  | 2560x1440 | 20 | 0 | 0 | 0 | 0 | 0 | 3 | 0 |  |
| `studio-block` | 1920x1080 | 69 | 0 / 1 | 0 | 0 | 0 | 0 | 59 | 0 | 150+ / 0 / 0 |
|  | 2560x1440 | 92 | 0 / 1 | 0 | 0 | 0 | 0 | 77 | 0 |  |
| `studio-function` | 1920x1080 | 68 | 0 / 1 | 0 | 0 | 0 | 0 | 50 | 0 | 150+ / 0 / 0 |
|  | 2560x1440 | 80 | 0 / 1 | 0 | 0 | 0 | 0 | 63 | 0 |  |
| `studio-item` | 1920x1080 | 74 | 0 / 1 | 0 | 0 | 0 | 0 | 58 | 0 | 150+ / 0 / 0 |
|  | 2560x1440 | 93 | 0 / 1 | 0 | 0 | 0 | 0 | 76 | 0 |  |
| `studio-mob` | 1920x1080 | 85 | 0 / 1 | 0 | 0 | 0 | 0 | 66 | 0 | 150+ / 0 / 0 |
|  | 2560x1440 | 114 | 0 / 1 | 0 | 0 | 0 | 0 | 84 | 0 |  |
| `studio-recipe` | 1920x1080 | 73 | 0 / 1 | 0 | 0 | 0 | 0 | 52 | 0 | 150+ / 0 / 0 |
|  | 2560x1440 | 83 | 0 / 1 | 0 | 0 | 0 | 0 | 65 | 0 |  |
| `studio-rules` | 1920x1080 | 61 | 0 / 1 | 0 | 0 | 0 | 0 | 103 | 0 | 150+ / 0 / 0 |
|  | 2560x1440 | 79 | 0 / 1 | 0 | 0 | 0 | 0 | 138 | 0 |  |
| `studio-structure` | 1920x1080 | 66 | 0 / 1 | 0 | 0 | 0 | 0 | 51 | 0 | 150+ / 0 / 0 |
|  | 2560x1440 | 72 | 0 / 1 | 0 | 0 | 0 | 0 | 60 | 0 |  |
| `things-to-fix` | 1920x1080 | 32 | 0 | 0 | 0 | 0 | 0 | 36 | 0 | — |
|  | 2560x1440 | 48 | 0 | 0 | 0 | 0 | 0 | 49 | 0 |  |
| `tryit` | 1920x1080 | 0 | 0 | 0 | 0 | 0 | 0 | 41 | 0 | — |
|  | 2560x1440 | 0 | 0 | 0 | 0 | 0 | 0 | 46 | 0 |  |
| `world-designer` | 1920x1080 | 46 | 0 / 1 | 0 | 0 | 0 | 0 | 44 | 0 | 114 / 1 / 0 |
|  | 2560x1440 | 75 | 0 / 1 | 0 | 0 | 0 | 0 | 49 | 0 |  |
| **All screens** | 1920x1080 | 1971 / 1970 | 0 / 19 | 0 / 0 | 16 / 16 | 15 / 15 | 2 / 2 | 1308 / 1308 | | |
| **All screens** | 2560x1440 | 2465 / 2466 | 0 / 19 | 0 / 0 | 16 / 16 | 15 / 15 | 4 / 4 | 1581 / 1581 | | |

What the totals say:

- **Contrast passes but for one pair.** Every low-contrast hit (19 in light, at each size) is **Got it** on a New here? note (S3: `new-here-dismiss`, `game-new-here-dismiss`, `game-hub-new-here-<tab>-dismiss`, 4.36:1). No text in the dark look is under 4.5:1. The tokens are not the problem; size is (C6 confirmed).
- **Nothing scrolls the page sideways** (page overflow 0 everywhere), but Home has 13 sideways rails and 13 cut cards at 1,920 (12 at 2,560), New project one of each, Add element one.
- **Text under 12 px and targets under 24 px are on every screen** except the error state of Play with friends; they grow with the window because larger windows show more.
- **Focus** is missing on 29 stops: the element list's search box on every screen whose walk reached it (Home with a mod, the World designer, ten Game and map Studio screens; the Studios' walks ran out at 150 stops before it), and the Game and map Studio's tab list and panels (K3).

### The ten worst problems

Ranked by how many people meet them and how much they cost to read or use.

1. **S1, text under 12 px everywhere** (D3): about 1,970 texts at 1,920 and 2,465 at 2,560 across the 47 screens; `text-xs` (10.5 px) is the app's commonest size. B1052.
2. **H1 and H2, Home's 1,400 px column and its rails with a cut card and a scrollbar on every row** (D1, D2): the first screen everyone sees. B1054, B1055.
3. **S2, T1, H8, H9, targets under 24 px** (D7): 1,308 at 1,920 and 1,581 at 2,560, led by the 21 px icon buttons (toolbar, element list) and the Rules Studio's step controls. B1052, B1058, B1060.
4. **H3 and H4, the hero and Learn** (D6, C3, C4): half-empty bands with a flat still and line icons above far better clips. B1059.
5. **S8, E1, T2, T3, T4, W2, ids in the default view** (new): Problems, Examples, the Recipe, Mob and Structure Studios and the World designer show `namespace:path` ids where ADR 0130 promises plain words. B1057, B1058, B1061, and a decision.
6. **G1, Settings as one 520 px scrolling dialog of eleven pages** (new): at 2,560 it fills a fifth of the window and has no page list. B1058.
7. **H7 and K2, near-identical pictures** (D8): four grey eggs in Mobs, flags and red grids in the Catalogue, a flat square for Simple block. B1053.
8. **K1, the Game and map Studio's picker** (D9, C10): three pills a card, **Plays without mods** on almost every card, 150 small texts at 2,560. B1056.
9. **S6, the status area's band and its three counts that disagree** (new): "Nothing to fix" over "4 things to fix" beside "Problems (6)". B1058, B1060.
10. **S4, K3, focus not shown** (D12, C11): the element list's search box wherever the walk reached it and every Game and map Studio tab panel; S13, Tab walks of 150 stops through the element list before the form. B1052, B1056, B1058.

### Problems no decision of ADR 0143 covers (for the orchestrator)

Each needs a line in ADR 0143 (a new decision or an amendment to one) before a brief can be held to it:

- **Ids in the default view** (S8, P1, E1, C5, T2, T3, T4, W2): Problems' rows, the Examples list, Add element's `block/` prefixes, the Recipe Studio's inputs and preview, the Mob Studio's Category, the Structure Studio's palette and the World designer's "Where it goes" lines. ADR 0130 says plain words by default; ADR 0143 does not say who sweeps these screens. Proposed: a decision "no id in the default view of the screens of this batch", with Problems and Examples in B1058 and B1057 and the Studios in B1061.
- **The muted text on the tinted New here? note** (S3): D4 lists muted on bg and on panel, not muted on a tint. Proposed: add the pair to `themes/contrast.ts` in B1052.
- **The status area and its counts** (S6): the band over the status bar and three counts that disagree. Proposed: one count, one line (B1060 with B1058).
- **Duplicated controls** (S7, W1, W4): the Studio header's **Preview** and **Ask AI** beside the dock's tabs; the World designer's two maps and two Name fields.
- **Settings' layout** (G1): a fixed 520 px dialog at every window size. Proposed: pages with a side list, as wide as the column allows (B1058).
- **Dialog widths at large windows** (N1, E2, Q2): New project 560 px, Examples 820 px, Settings 520 px at 2,560. The plan's B1057 names a 1,200 px cap; no decision says it. Proposed: a line in D1.
- **Studio columns at large windows** (S10, T5, T6, W5): the middle is split evenly whatever it holds, so an empty preview takes 960 px at 2,560 and the dock stays 360 px.
- **The Creator's layout** (C1, C2): text-only flow cards (D5 says every card has a picture, but the Creator's flows are not named in D5's list) and a 320 px question column.
- **Empty sections and empty states** (S11, M4, T6): an empty Notes section, an empty Problems dock, an empty preview.
- **Long names in lists** (M3, C4): the element list and the asset lists cut names with an ellipsis.
- **Tab order length** (S13): every element in the list is a Tab stop before the form; D12 covers a visible ring, not the order.
- **Home with a mod** (M1, M2): D1 names it, but its Make tiles are outline icons where Home without a mod has pictures; D5 or D8 should say whether tiles get pictures.
- **Try it's panel widths** (Y1, Y2): the picker over the scene and the 200 px side panel.
- **The search preview's picture** (Q3): a template line previewed with another thing's picture.

### Proposed owner files for B1058, B1060 and B1061

Files are under `app/src/renderer/src/` unless named; each is read-only to every other brief of its wave.

- **B1058** (Settings, dialogs, the Studios' shell and lists): `components/SettingsDialog.tsx`, `components/settings-catalogue.ts` (layout only; B1051 owns its lines in U0), `components/ui/DialogContent.tsx`, `components/ElementSidebar.tsx` (the list, its sub-headings, its search box, its actions), `components/EditorArea.tsx` (the Studio header, New here?, Notes, Where it goes, the frame), `components/RightDock.tsx`, `components/ProblemsPanel.tsx`, `components/ThingsToFix.tsx`, `studios/section-why.ts`, `studios/ElementForm.tsx` (the section frame), `components/ui/MoreOptions.tsx` (after B1052), `gamehub/tabs/shared/TabIntro.tsx` (New here? in the Game and map Studio, classes only), `app/e2e/settings-over-dialog-path.spec.ts`, and `app/e2e/ui-shots.spec.ts` in U2.
- **B1060** (the toolbar, the status bar, search and Try it's chrome): `components/Toolbar.tsx`, `components/play/PlayControls.tsx` (the Prism pill), `components/StatusBar.tsx`, `components/StatusToast.tsx`, `search/` (the panel's classes and its preview), `tryit/TryItView.tsx` (chrome only), `tryit/WhatHappened.tsx`, `tryit/games/GamesPanel.tsx` (the overlay's scrim, not the HUD), the Try it picker's file (named at the fold), `app/e2e/toolbar-path.spec.ts`, `tryit-path.spec.ts`, `search-path.spec.ts`.
- **B1061** (the World designer, the Modpack Studio and the rest): `studios/world-designer/` (layout classes, the duplicated map and Name), `modpacks/ModpackStudio.tsx`, `studios/RecipeStudio.tsx` and `components/recipe-grid/RecipeGridView.tsx` (ids and the preview's labels), `studios/entities/EntityStudio.tsx` and `studios/entities/mob-kinds.ts` (the Category's words, the animation selects), `studios/structures/StructureStudio.tsx` (the palette's words), `studios/FunctionEditor.tsx` (its height), `studios/rules/` (the step controls' sizes, after B1052's button sizes), `studios/blocks-items/` (Rarity's placeholder), `components/instances/ServerPanel.tsx` (Play with friends) and `components/ExportPaperDialog.tsx` (classes only), and `app/e2e/ui-shots.spec.ts` in U3.

## After U3

The full run after waves U1 to U3 and B1062a's fixes (`app/e2e/ui-shots.spec.ts`, 47 tests, 50 screen ids, 1,920 by 1,080 and 2,560 by 1,440 in both looks; `after/checks-after.json`, the 2,560 dark pictures in `after/`), beside B1061's full run on its tip (`after/checks-after.json` before this run, U3's other briefs not merged then). Totals over every screen; dark and light are the same in both runs.

| Check | B1061's run, 1,920 / 2,560 | After U3, 1,920 / 2,560 |
|---|---|---|
| Small text | 0 / 0 | 0 / 0 |
| Low contrast | 0 / 0 | 0 / 0 |
| Text over a picture | 1 / 1 | 1 / 1 |
| Sideways scroll | 1 / 1 | 0 / 0 |
| Cut cards | 0 / 0 | 0 / 0 |
| Truncated text (with a `title`) | 36 / 45 | 12 / 20 |
| Truncated text without a `title` | 3 / 7 | 4 / 7 |
| Small targets | 205 / 281 | 11 / 17 |
| Ids in the default view | 11 / 11 | 5 / 5 |
| Page overflow | 0 | 0 |
| Focus walks: stops with no visible focus | 0 | 0 |

What is left, with the file that holds it and a proposed owner (none of it is in a file B1062 may touch; the orchestrator decides between a reserve brief, B1073, and the list B1063 closes with):

| Screens | Check | What | File | Owner |
|---|---|---|---|---|
| `studio-block`, `ai-panel`, `problems` (the Block Studio beside them) | Small target | **Pick from pictures**' summary, 16 px high | `studios/blocks-items/BlockTypeSection.tsx` | B1073 |
| `studio-block`, `ai-panel`, `problems` | Id | the appearance list's warning names `msm_examples:block/curio_block` | `studios/blocks-items/BlockStudio.tsx` (the appearance list) | B1073 |
| `studio-mob` | Small target | the Shoulder, Bucket, Trader and Boss bar checkboxes (13 px) and the preview's animation select (22.5 px) | `studios/entities/` | B1073 |
| `studio-item` (2,560) | Small target | the inventory's **Holds** select, 23.5 px | `studios/blocks-items/ItemInventorySection.tsx` | B1073 |
| `studio-rules`, `studio-empty-preview`, `studio-preview-in-dock`, `things-to-fix` | Small target | the compact sound **Play** button, 21 px (`size-6` at the 14-pixel root) | `audio/SoundPlayButton.tsx` | B1073 |
| `things-to-fix` | Small target | **Show what you can make**, 18 px | `components/home/Home.tsx` (the Showcase toggle) | B1073 |
| `game-game` | Small target | New here?'s **Got it**, 19.5 px | `studios/games/GameStudio.tsx` | B1073 |
| `world-designer` | Small target | **Seed of one of my worlds**' select, 20 px | `terrain/controls.tsx` | B1073 |
| `studio-function` | Id | the function live view's note names `/function msm_examples:check_sky` | `liveviews/` | B1073 or kept (it is the command to type) |
| `tryit-scene` | Id; over a picture | the log's storage line names `msm_examples:msm_games`; the cross-hair `+` over the scene | `tryit/WhatHappened.tsx`; the cross-hair by design | kept (the log reads what the game says; the cross-hair is drawn over the world) |
| `home-with-mod`, `things-to-fix` | Truncated | long element and asset names in the list (with their `title`) and My things' names without a `title` (4 at 1,920, 7 at 2,560) | `components/ElementSidebar.tsx`, `components/home/MyThings.tsx` | B1073 (a `title` on My things' names) |
