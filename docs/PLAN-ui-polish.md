# UI polish: plan and briefs

Orchestrator (Fable), 2026-12-07, at commit `c37aff6c` (1.5.25 with World designer part 2 up to B1048); **the audit folded 2026-12-07** at `8337b006` (1.5.26 released, B1050 and B1051 merged). Design: [ADR 0143](adr/0143-ui-polish.md) (Proposed; decisions D1 to D27, D16 to D27 added at the fold; thirteen vetoable defaults). The user's request: "improve all the ui" (2026-12-07, five screenshots of 1.5.25 on Windows at about 2,560 by 1,440 and 100 %). Brief ids **B1050 to B1066**, reserves **B1067 to B1069** and **B1073 to B1075** (B1070 to B1072 are World designer part 2's reserves and are never used here). The audit is `docs/reference/ui-polish/AUDIT.md`; every one of its problem numbers has a brief in section 4. **Next: wave U1** (B1052, B1053, B1054 in parallel; their briefs in section 5 are complete and can be handed over as written).

**When:** World designer part 2 is closed and released (B1044, 1.5.26), so nothing waits. First paint is 5,720,657 bytes after B1051 (stop line 5,767,168; 46,511 bytes of room).

## 1. What was checked, and what is true in the code

| # | Subject | Verified in | Finding |
|---|---|---|---|
| A1 | Home's column | `app/src/renderer/src/components/home/Home.tsx` line 196 | `max-w-[100rem]` (1,400 px); hero a two-column grid, picture hidden below 1,000 px. |
| A2 | Home's cards | `components/home/gallery/card-style.ts` | `STORE_CARD_WIDTH` 242, `STORE_CARD_HEIGHT` 272.25, gap 12; `storeTagClass` 10 px uppercase; title `text-sm`, sentence `text-xs`; `railClass` one sideways-scrolling line with snap; `gridClass` `auto-fill, minmax(14rem, 1fr)`; buttons `text-xs py-1`. Used by `Rail.tsx`, `LearnRow.tsx`, `HomeGallery.tsx`, `ideas/IdeaCard.tsx`, `ideas/idea-seeds.ts`, `gamehub/Catalogue.tsx`, `showcase/ShowcaseCard.tsx`. |
| A3 | The hero | `gallery/HeroPicture.tsx` (99 lines) | The first Showcase example's drawn still (flat faces), a still on purpose so the Showcase card is the one clip (ADR 0118). |
| A4 | Learn | `gallery/LearnRow.tsx` | Two `LearnCard`s, a 48-pixel lucide icon on a gradient with arbitrary colours `#ff3b2f`, `#7cc46b`. |
| A5 | Card pictures | `showcase/flow-clips.ts` (`FLOW_CARDS`, `look(recipe, colour[, colour])`), `gamehub/catalogue-model.ts`, `gallery/card-picture.ts` (`cardStill`: the example's own pictures first, else the look; `lookStill` cached with `blockPictureCacheKey()`), `showcase/drawn-still.ts` (`composeStill`, `StillCodec`) | Duplicates listed in ADR 0143 C8. |
| A6 | Tokens | `app/src/renderer/src/styles.css` (`@theme`, eight colour tokens with `light-dark()`, root 14 px, global `:focus-visible` 2 px accent), `themes/built-in.ts`, `themes/contrast.ts` (four pairs), `themes/apply.ts`, `themes/LooksSection.tsx` | Contrast figures in ADR 0143 C6. No type tokens; Tailwind defaults (`text-xs` 10.5 px at the 14-pixel root). |
| A7 | Buttons | `components/ui/Button.tsx` | `buttonClass` `text-sm px-2.5 py-1`; `iconButtonClass` `size-6`; `tabTriggerClass`. |
| A8 | The Game and map Studio | `gamehub/Catalogue.tsx` (334 lines), `catalogue-model.ts`, `GameHub.tsx`, `tabs/` (nine tabs) | Twelve columns at 2,560; three pills a card; test ids `catalogue-kind-<id>`, `catalogue-players-<id>`, `catalogue-soon-<id>`, `catalogue-has-game`, `catalogue-none`. |
| A9 | Counts | `grep` in `app/src/renderer/src` | `text-xs` 1,762 uses; `text-[9px]` to `text-[11px]` 32; `outline-none`/`outline-hidden` 26; `prefers-reduced-motion`/`motion-reduce` 17; files with `bg-[#` or `text-[#` 35. |
| A10 | Zoom | `app/src/main/menu.ts` (View: Home, Try it, AI helper, Reload window, Developer tools) | No zoom roles, no size setting. |
| A11 | Screenshots in e2e | `app/e2e/readme-shots.spec.ts` (gated by `README_SHOTS`, SwiftShader, device scale 2, 1,440 by 900), `app/e2e/home-gallery-path.spec.ts` (`sizeWindow`, `checkLayout` at 900, 1,280 and 1,920, its own `SHOTS`) | The pattern B1050 copies. |
| A12 | Budgets | `app/CLAUDE.md`, B1048's DEVLOG entry | First paint 5,720,189 bytes (stop line 5,767,168, 46,979 bytes of room); renderer about 20.3 MB (stop 20.8); `app.asar` about 29.9 MB (stop 31). 78 e2e spec files. |

## 2. Decisions and questions for the user

The decisions are ADR 0143's D1 to D27; its "Vetoable defaults" lists thirteen (four added at the fold: Settings as pages, one preview at a time with the reworded header buttons, Make tiles as picture cards, Try it's picker as a side sheet), put to the user now (HANDOFF "Waiting on the user" item 45). Work goes ahead on them unless vetoed; a veto after a wave has merged becomes a follow-up brief from the reserves. One question only the user can answer:

1. The user's screenshots are at about 2,560 by 1,440: is the display scale 100 % (as the taskbar suggests), and should **Size of everything** start at Automatic (110 % on that window) or at 100 %?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad from the commit the orchestrator names, commits as the user with no credit lines and ` [skip ci]`, never `git config`, owner files complete, no loosened tests, no new dependency without the orchestrator's word).

- **Read first:** root `CLAUDE.md`, `app/CLAUDE.md`, the last DEVLOG entry, ADR 0143 in full (and its "Audit findings" once folded), ADR 0129 D1 and D5, ADR 0118's one-clip rule, ADR 0130 (plain words, More options), ADR 0137 D2 `themes`, and `docs/reference/ui-polish/AUDIT.md` once B1050 has written it.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/adr/`, `CHANGELOG.md`, the scoped `CLAUDE.md` files, `docs/LIVE-VIEW-AUDIT.md`, `docs/COVERAGE-AUDIT.md`, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`, `tryit/TryItView.tsx`, `tryit/tryit-store.ts`. Section 4 names the owner of each one this plan needs. **No brief here edits `App.tsx`** unless section 4 names it; a brief that finds it must stops and reports.
- **No change to behaviour, labels or test ids** beyond what the brief says: this batch changes how screens look and lay out, not what they do. A label that changes is listed in the notes for the guide brief (B1062); the only label changes decided are D21's **Hide preview**, **Show preview** and **Ask about this**. Existing `data-testid`s stay.
- **Plain words and one mode** (ADR 0130): no id in default text; sentence case; British English; no emojis.
- **The visual system** (ADR 0143): sizes from the type scale (D3), colours from the tokens and the derived tokens (D4), never a new hex literal or palette class in `components/`, `studios/`, `gamehub/`, `ideas/` or `themes/` (Try it, live views, the Showcase's clips and Surprise me keep their game colours, ADR 0137); spacing from the 4-pixel steps (D10); buttons from `components/ui/Button.tsx` (D7).
- **Size pinned:** from B1052 on, `ui-shots.spec.ts` sets Size of everything to 100 % after launch, so its pictures and counts compare with the audit's `before/` set (ADR 0143 D14 as amended).
- **Measured, not judged (D14):** every app brief runs `app/e2e/ui-checks.ts` (B1050) on its screens in its own spec or in `ui-shots.spec.ts` and reports the counts before and after; a brief ends with zero failures on the screens it owns (text under 12 px, text contrast, text over a picture, focus visible and the Tab walk not cut at 150 stops, horizontal overflow, sideways scrolls, targets under 24 by 24, cut cards, ids in the default view, cut text with no tooltip; section 5 says how the counts are read), or lists each remaining one with the brief that owns it.
- **Screenshots:** every app brief takes before (at its base commit) and after (at its tip) shots of the screens it changes with `ui-shots.spec.ts` (section 5, B1050) at **1,920 by 1,080 and 2,560 by 1,440**, device scale 1, dark (and light when it changes colours), from the built app under xvfb with SwiftShader, into `docs/reference/ui-polish/B<nnn>/before/` and `after/`. PNGs are optimised (`pngquant --quality 70-90` when the machine has it (verify at implementation); otherwise Playwright's PNG as is) and a brief's folder stays under 6 MB; above that it keeps 2,560 by 1,440 only.
- **First paint:** measure from an empty `app/out` before and after (`pnpm --filter @msm/app build`, `node tools/check-size/index.ts`) and report both. A brief may add at most **500 bytes** (CSS counts) and stops and reports above that or above the stop line 5,767,168. New components that are not on Home's first screen are lazy; the hero's stage is lazy (D6).
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @msm/app test`, `node tools/check-deps/index.ts`, the build and `check-size` from an empty `app/out` (stop above 31 MB `app.asar`, 20.8 MB renderer, the first-paint rule above), the e2e specs the brief names (`xvfb-run -a pnpm --filter @msm/app e2e -- <spec>`), and these always: `smoke.spec.ts`, `one-mode-path`, `home-gallery-path`, `showcase-path`, `search-keyboard-path`.
- **Findable:** a new setting, menu item or button gets search words (`components/settings-catalogue.ts` or `commands/built-in-commands.ts`) and one query in the notes; B1062 owns the golden file.
- **Models:** Opus `claude-opus-5-5` at medium unless the brief says otherwise; Sonnet `claude-sonnet-5-5` where said; a stuck brief is rerun at high.

## 4. Waves, the owner of each shared file, and every audit problem's brief

At most five executors at once across all plans; none of these run Gradle. U0 is done (B1050 `8337b006`, B1051 `c17f5cd7`); the fold is done (this plan and ADR 0143 D16 to D27, 2026-12-07). **Wave U1 may start.**

| Wave | Briefs (model, effort) | After | Notes |
|---|---|---|---|
| U0 | **B1050** the audit · **B1051** Size of everything | done | |
| U1 | **B1052** the type scale, tokens, contrast, buttons, focus and the checks (Opus, medium) · **B1053** distinct card pictures, blocks as cubes, the contact sheet (Opus, medium) · **B1054** the page column, the whole-card grid and the dialog widths (Opus, medium; new files only) | the fold | Three executors, no shared file (section 5 lists each brief's files in full). Merge order: B1054, B1053, B1052. |
| U2 | **B1055** Home: the column, rows, cards, badges and tiles (Opus, medium) · **B1056** the Game and map Studio (Opus, medium) · **B1057** New project, Examples, the Creator and Add element (Opus, medium) · **B1058** the Studio shell: header, sections, columns, preview frame (Opus, medium) · **B1066** the element list, the dock, Problems and one count of things to fix (Opus, medium) | U1 | Five executors. Merge order: B1055 before B1056 (`card-style.ts` is read by the Catalogue). |
| U3 | **B1059** the hero's stage and the Learn row (Opus, medium) · **B1060** the toolbar, the status bar, search and Try it's chrome (Opus, medium) · **B1061** the World designer, the Modpack Studio, the AI helper panel and the small dialogs (Opus, medium) · **B1064** the Studios: plain names, not ids, and small controls (Opus, medium) · **B1065** Settings as a list of pages (Opus, medium) | U2 (B1059 after B1055; B1065 after B1058) | Five executors. |
| U4 | **B1062** e2e sweep, guide, search words, README pictures, changelog lines (Opus for e2e, Sonnet for the guide) | U3 | |
| U5 | **B1063** close (main session) | B1062 | A release. |
| Reserve | **B1067** to **B1069**, **B1073** to **B1075** (section 6) | | Only on the main session's or the user's word. B1070 to B1072 are World designer part 2's reserves and are not used here. |

The shared files and who owns each (paths under `app/src/renderer/src/` unless they start with `app/`, `tools/` or `docs/`; anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them):

| Shared file | Owner |
|---|---|
| `app/e2e/ui-shots.spec.ts`, `app/e2e/ui-checks.ts` | B1052 in U1, B1058 in U2, B1061 in U3, B1062 in U4 (others read them and run them with `-g`) |
| `styles.css`, `themes/contrast.ts`, `themes/built-in.ts`, `themes/apply.ts`, `themes/LooksSection.tsx`, `components/ui/Button.tsx`, `components/ui/Tip.tsx`, `components/ui/MoreOptions.tsx`, `components/home/gallery/card-style.ts`, new `app/test/components/ui/type-floor.test.ts`, `app/test/components/themes/`, `app/test/components/home/idea-cards.test.tsx`, and in U1 `app/e2e/home-gallery-path.spec.ts` and `home-ideas-path.spec.ts` (a measured card height only) | B1052 (U1); `card-style.ts`, `idea-cards.test.tsx` and the two specs then B1055 (U2); `MoreOptions.tsx` then B1058 (U2); `LooksSection.tsx` then B1065 (U3) |
| The class-string sweep (sizes under 12 px, bare outline removals, uppercase labels, `bg-accent/10` notes) in the files B1052's brief lists | B1052 (U1) |
| `showcase/flow-clips.ts` (the `look(...)` arguments only), `gamehub/catalogue-model.ts` (the looks only), `components/home/gallery/card-picture.ts`, `showcase/drawn-still.ts`, new `app/test/components/ui/card-pictures-unique.test.ts`, new `tools/card-sheet/` | B1053 (U1) |
| new `components/ui/PageColumn.tsx`, `components/ui/layout.ts`, `components/ui/CardGrid.tsx`, their tests under `app/test/components/ui/` | B1054 (U1) |
| `components/home/Home.tsx`, `MakeTiles.tsx`, `MakeChooser.tsx`, `tiles.ts`, `MyThings.tsx`, `YourMods.tsx`, `YourModpacks.tsx`, `MoreIdeas.tsx`, `PluginRows.tsx`, `gallery/HomeGallery.tsx`, `gallery/Rail.tsx`, `gallery/gallery-model.ts`, `gallery/card-style.ts`, `showcase/ShowcaseCard.tsx`, `showcase/ShowcaseGallery.tsx`, `ideas/IdeaCard.tsx`, `ideas/IdeaList.tsx`, `ideas/idea-seeds.ts`, `app/e2e/home-gallery-path.spec.ts`, `home-ideas-path.spec.ts`, `showcase-path.spec.ts`, `app/test/components/Home.test.tsx`, `app/test/components/home/`, `app/test/components/showcase/gallery.test.tsx` | B1055 (U2); `Home.tsx` (the hero only), `showcase-path.spec.ts` and `Home.test.tsx` then B1059 (U3) |
| `gamehub/Catalogue.tsx`, `gamehub/catalogue-model.ts` (but the looks), `gamehub/GameHub.tsx`, `gamehub/GameNameDialog.tsx`, `gamehub/tabs/` (all of it, `shared/TabIntro.tsx` included), `app/test/components/gamehub/`, `app/e2e/game-hub-path.spec.ts`, `game-types-path.spec.ts`, `game-types-2-path.spec.ts`, `game-types-3-path.spec.ts` (only where a visible text they read changes) | B1056 (U2) |
| `components/NewProjectDialog.tsx`, `ExamplesDialog.tsx`, `NewElementDialog.tsx`, `components/creator/`, `components/wizard/`, their unit tests, `app/e2e/library-path.spec.ts`, `creator-path.spec.ts` (as above) | B1057 (U2) |
| `components/EditorArea.tsx`, `studios/ElementForm.tsx`, `studios/section-why.ts`, `components/ui/MoreOptions.tsx`, `components/ui/DialogContent.tsx`, `components/main-layout.ts`, `preview/PreviewPanel.tsx` (its frame and empty state only), `app/test/components/EditorArea.test.tsx`, `ElementForm.test.tsx`, `main-layout.test.ts`, `more-options.test.tsx`, `app/e2e/one-mode-path.spec.ts` (the two header labels only) | B1058 (U2) |
| `components/ElementSidebar.tsx`, `AssetList.tsx`, `RightDock.tsx`, `ProblemsPanel.tsx`, `ThingsToFix.tsx`, `StatusBar.tsx` (the count only), new `components/fix-count.ts`, `App.tsx` (only the props it passes to those five), their unit tests (`ElementSidebar.test.tsx`, `AssetList.test.tsx`, `RightDock.test.tsx`, `ProblemsPanel.test.tsx`, `StatusBar.test.tsx`, `ThingsToFix-after-moving.test.tsx`, `lists-plain.test.tsx`) | B1066 (U2); `StatusBar.tsx` then B1060 (U3) |
| new `components/home/gallery/HeroStage.tsx`, `gallery/HeroPicture.tsx` (removed), `gallery/LearnRow.tsx`, `showcase/home-live.ts`, `app/test/components/home/learn-row.test.tsx` | B1059 (U3) |
| `components/Toolbar.tsx`, `components/play/PlayControls.tsx`, `components/StatusBar.tsx`, `StatusToast.tsx`, `CommandPalette.tsx`, `search/` (the panel's classes, `ResultPreview.tsx`, `sources/templates.ts` and `sources/flows.ts` for the preview's picture), `tryit/TryItView.tsx` (the chrome and the picker, not the scene), `tryit/WhatHappened.tsx`, `tryit/GroundPicker.tsx`, `tryit/Chips.tsx`, `tryit/games/GamesPanel.tsx` (the overlay's scrim, not the HUD), `app/e2e/toolbar-path.spec.ts`, `tryit-path.spec.ts`, `search-path.spec.ts` | B1060 (U3) |
| `studios/world-designer/` (layout, the second map and the second Name), `modpacks/`, `components/ai/` (classes only), `components/instances/ServerPanel.tsx`, `components/ExportPaperDialog.tsx`, the small dialogs (`ChoiceDialog.tsx`, `ConfirmDialog.tsx`, `UsagesDialog.tsx`, `WhatsNewDialog.tsx`, `GuideDialog.tsx`, `UpgradeTargetDialog.tsx`, `RecoveryNoticeDialog.tsx`, `ExportFabricJarDialog.tsx`, `ExportJavaProjectDialog.tsx`, `ExportMapDialog.tsx`; the width classes of D17 only), `app/e2e/world-designer-path.spec.ts`, `world-designer-2-path.spec.ts` (as above) | B1061 (U3) |
| `studios/RecipeStudio.tsx`, `components/recipe-grid/RecipeGridView.tsx`, `studios/entities/EntityStudio.tsx`, `studios/entities/mob-kinds.ts`, `studios/structures/StructureStudio.tsx`, `studios/FunctionEditor.tsx`, `studios/rules/` (`RuleBookStudio.tsx`, `RuleCard.tsx`, `ConditionList.tsx`, `parts.tsx`), `studios/blocks-items/ItemStudio.tsx` (Rarity only), their unit tests | B1064 (U3) |
| `components/SettingsDialog.tsx`, `components/settings-catalogue.ts` (the page list and layout; no line's words), `components/WorldBackupsSection.tsx`, `themes/LooksSection.tsx` (layout only), `components/ai/AiSettingsSection.tsx` (layout only; B1061 does not touch this one file), `components/plugins/PluginsPage.tsx` (layout only), `app/test/components/SettingsDialog.test.tsx`, `settings-catalogue.test.tsx`, `settings-over-dialog.test.tsx`, `app/e2e/settings-over-dialog-path.spec.ts` | B1065 (U3) |
| `docs/guide/`, `docs/site/.vitepress/config.ts`, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` and the pins (only if a label the prompt names changed), `app/e2e/fixtures.ts`, `app/e2e/readme-shots.spec.ts`, `docs/images/` | B1062 (U4) |

### Every audit problem and its brief

Numbers are `docs/reference/ui-polish/AUDIT.md`'s. Where two briefs are named, the first makes the shared change and the second finishes it on its own screen.

| Problem | Decision | Brief |
|---|---|---|
| S1 text under 12 px everywhere | D3 | B1052 |
| S2 icon buttons 21 px, group toggles 14 px | D7 | B1052 (the shared button classes), B1066 (the element list's rows and toggles), B1060 (the toolbar) |
| S3 **Got it** 4.36:1 in light | D4 (amended) | B1052 |
| S4 the element list's search box shows no focus | D12 | B1052 (the ring), B1066 (checks it) |
| S5 uppercase small labels | D3 | B1052 |
| S6 the status band and three counts | D20 | B1066 |
| S7 **Preview** and **Ask AI** twice | D21 | B1058 (the header), B1066 (the dock's tab) |
| S8 ids on Problems' rows | D16 | B1066 |
| S9 text under the dock's edge | D23 | B1066 |
| S10 Studio columns at 2,560 | D19 | B1058 |
| S11 an empty Notes section | D22 | B1058 |
| S12 the Prism pill at 10 px | D3, D7 | B1052 (size), B1060 (the pill) |
| S13 Tab walks over 150 stops | D24 | B1066 (the element list, the skip link), B1054 and B1055 (cards) |
| H1 Home's 1,400-pixel column | D1 | B1054, B1055 |
| H2 rails, cut cards, scrollbars | D2 | B1054, B1055 |
| H3 the hero | D6 | B1059 |
| H4 Learn | D5, D6 | B1059 |
| H5 the kicker repeats the heading | D5 | B1055 |
| H6 card sentences cut | D23 | B1055 |
| H7 near-identical pictures on Home | D8 | B1053 |
| H8 Play chip, Preview tag, card actions | D7 | B1052 (button classes), B1055 |
| H9 group chips and Show all under 24 px | D7 | B1055 |
| H10 Show all's six columns | D1 | B1055 |
| M1 Home with a mod's layout and outline tiles | D1, D25 | B1053 (a look for every tile), B1055 |
| M2 uppercase headings, one-tile rows | D3, D25 | B1055 |
| M3 element names cut | D23 | B1066 |
| M4 the empty Problems dock | D22 | B1066 |
| N1 New project 560 px with a cut strip | D17, D2 | B1057 |
| N2 New project's chips and headings | D3, D5, D7 | B1057 |
| E1 ids in Examples | D16 | B1057 |
| E2 Examples 820 px | D17 | B1057 |
| E3 Examples' small text and targets | D3, D7 | B1052, B1057 |
| Q1 search's uppercase headings | D3 | B1052, B1060 |
| Q2 the search panel's width, lines and chips | D17, D27 | B1060 |
| Q3 **Weapon** previews a Ruby Spear | D27 | B1060 |
| C1 the Creator's text-only flow cards | D5 (amended), D8 | B1053 (a look for every flow), B1057 |
| C2 the Creator's 320-pixel question column | D19 | B1057 |
| C3 the Creator's text over the canvas at 1,366 | D4 | B1057 |
| C4 asset names cut in the Creator and Add element | D23 | B1057 |
| C5 Add element's sideways grid and ids | D2, D16 | B1057 |
| T1 the Rules Studio's 103 small targets | D7 | B1064 |
| T2 the Recipe Studio's ids and 7-pixel labels | D16, D19 | B1064 |
| T3 the Mob Studio's Category and selects | D16, D7 | B1064 |
| T4 the Structure Studio's palette by id | D16 | B1064 |
| T5 the Function editor's height | D19 | B1064 |
| T6 the empty preview column | D19, D22 | B1058 |
| T7 Rarity's "(default: common)" | D16 | B1064 |
| T8 field help at 10.5 px | D3 | B1052 |
| P1 Problems' rows | D16 | B1066 |
| P2 the AI helper's key card | D3, D7 | B1052, B1061 |
| P3 Play with friends and the Paper dialog | D3, D7, D17 | B1052, B1061 |
| Y1 the block picker covers the scene | D26 | B1060 |
| Y2 the 200-pixel side panel | D26 | B1060 |
| Y3 the games overlay's text on the scene | D4 | B1060 |
| Y4 the strip and the tool buttons | D3, D7 | B1052, B1060 |
| Y5 the picker's close button and rows | D26 | B1060 |
| G1 Settings as one 520-pixel dialog | D18 | B1065 |
| G2 paths in small monospace | D18 | B1065 |
| G3 Settings' small text and targets | D3, D7 | B1052, B1065 |
| K1 the picker's pills and columns | D9, D5 | B1056 |
| K2 the Catalogue's repeated pictures | D8 | B1053 |
| K3 the tab list and panels show no focus | D12, D24 | B1052 (the ring), B1056 |
| K4 wide tabs mostly empty | D1, D10 | B1056 |
| K5 the round preview's fixed 250 px | D19 | B1056 |
| W1 the live map drawn twice | D21 | B1061 |
| W2 **Where it goes** ids in the default text | D16 | B1061 |
| W3 the empty Modpack Studio | D22 | B1061 |
| W4 **Name** asked twice | D21 | B1061 |
| W5 the designer's 260-pixel controls column | D19 | B1061 |

## 5. The briefs

Section 3 applies to every brief. How a brief measures itself (ADR 0143 D14 as amended), said once here:

- **The run:** from `app/`, after `pnpm --filter @msm/app build`: `UI_SHOTS=<folder> UI_SHOTS_SIZES=1920x1080,2560x1440 xvfb-run -a -s "-screen 0 2600x1500x24" pnpm exec playwright test -c e2e/playwright.config.ts ui-shots -g <screen id>` (one `-g` a screen id of `app/e2e/ui-shots.spec.ts`; a regular expression `-g "home-top|home-rows"` takes several). It writes `<folder>/<id>-<w>x<h>-<look>.png` and `<folder>/checks.json`.
- **The counts:** in `checks.json`, under the screen id, then `<w>x<h>-<look>`: `smallText.count`, `lowContrast.count`, `overPicture.count`, `pageOverflowX`, `sidewaysScroll.count`, `cutCards.count`, `truncatedText.count`, `smallTargets.count`, and from B1052 on `idText.count` and `truncatedUntitled.count`; under `focus`: `stops`, `truncated`, `noFocus.count`, `backgroundOnly.count`. The numbers before are in `docs/reference/ui-polish/checks-before.json` and in the audit's totals table.
- **"Zero on its screens"** means every count above is 0 at both sizes in both looks for examples whose `where` lies in the brief's own files; an example that lies in another brief's files (the toolbar on a Studio screen) is listed in the notes with that brief's number, not fixed. The named exceptions are D3's allow-list (`tryit/hud/`, canvas drawing) and sideways scrolling inside a code or raw text editor.
- **Until B1052 has merged**, a run at 2,560 by 1,440 meets Size of everything's Automatic (110 %); B1053 therefore takes its pictures at 1,920 by 1,080 only (`UI_SHOTS_SIZES=1920x1080`).

### B1050 The audit (wave U0; done, `8337b006`)

`app/e2e/ui-checks.ts`, `app/e2e/ui-shots.spec.ts` (47 screen ids, gated by `UI_SHOTS`), `docs/reference/ui-polish/` (`AUDIT.md`, `before/`, `checks-before.json`). Folded into ADR 0143 and this plan on 2026-12-07.

### B1051 Size of everything (wave U0; done, `c17f5cd7`)

ADR 0143 D11: `looks.size`, `app/src/main/zoom.ts`, View > Bigger, Smaller and Normal size, Settings > Looks > Size of everything. First paint 5,720,657 bytes. Left for B1062: Bigger and Smaller in the command palette.

### B1052 The type scale, tokens, contrast, buttons, focus and the checks (wave U1; Opus `claude-opus-5-5`, medium)

- **Purpose:** ADR 0143 D3, D4 (with the fold's fifth pair, muted on note), D7 (button sizes), D10 (corners) and D12 (focus, forced colours, motion) as app-wide foundations, and the two checks and the 100 % pin D14 gained at the fold. Answers audit S1, S3, S4, S5, T8 and the shared part of S2, S12, H8, K3, E3, G3, P2, P3, Y4, Q1.
- **Worktree and commit:** a worktree in the scratchpad from the commit the orchestrator names; one commit, as the user, no credit lines, message ending ` [skip ci]`; never `git config`; do not push.
- **Read first:** root `CLAUDE.md`; `app/CLAUDE.md`; the last `docs/DEVLOG.md` entry; `docs/adr/0143-ui-polish.md` in full (Context C5, C6, C9, C11; D3, D4, D7, D10, D12, D13, D14, D16, D23; "Audit findings"); `docs/reference/ui-polish/AUDIT.md` ("Everywhere" S1 to S13, the totals table); ADR 0137 D2 `themes`; this plan's section 3 and the start of section 5.
- **Owner files (complete; paths under `app/src/renderer/src/` unless they start with `app/` or `docs/`):**
  - Foundations: `styles.css`; `themes/contrast.ts`, `themes/built-in.ts`, `themes/apply.ts`, `themes/LooksSection.tsx` (the refusal messages for the new pairs only); `components/ui/Button.tsx`, `components/ui/Tip.tsx`, `components/ui/MoreOptions.tsx` (classes only); `components/home/gallery/card-style.ts`.
  - The sweep, class strings only, in exactly these files. Sizes under 12 px (36 files): `components/ElementSidebar.tsx`, `components/NewProjectDialog.tsx`, `components/StatusBar.tsx`, `components/UpgradeTargetDialog.tsx`, `components/art/DrawPictureDialog.tsx`, `components/creator/CreatorCards.tsx`, `components/creator/CreatorImageField.tsx`, `components/home/gallery/HomeGallery.tsx`, `components/home/gallery/card-style.ts`, `components/recipe-grid/RecipeGridView.tsx`, `components/wizard/ParameterField.tsx`, `components/wizard/StarterWizard.tsx`, `forms/NodeEditor.tsx`, `gamehub/Catalogue.tsx`, `gamehub/GameNameDialog.tsx`, `ideas/IdeaCard.tsx`, `liveviews/data/advancement/AdvancementTree.tsx`, `liveviews/data/loot/Odds.tsx`, `liveviews/frame/ItemSlot.tsx`, `liveviews/looks/tab/CreativeTabView.tsx`, `liveviews/looks/variant/VariantView.tsx`, `liveviews/looks/waypoint/WaypointStyleView.tsx`, `redstone/ContraptionCard.tsx`, `search/ResultPreview.tsx`, `showcase/ShowcaseCard.tsx`, `studios/blocks-items/DisplaySection.tsx`, `studios/blocks-items/MachineRecipePicture.tsx`, `studios/entities/vehicle/SeatsSection.tsx`, `studios/entities/vehicle/VehicleCanvas.tsx`, `studios/games/game-sections/DisguiseSection.tsx`, `GraceSection.tsx`, `RanksSection.tsx`, `SecretRolesSection.tsx`, `terrain/SideCut.tsx`, `tryit/blocks2/SignPlaque.tsx`, `tryit/redstone/SignalOverlay.tsx`. Bare outline removals (23 files): `components/ElementSidebar.tsx`, `components/GuideDialog.tsx`, `components/StatusToast.tsx`, `components/Toolbar.tsx`, `components/home/MyThings.tsx`, `components/home/YourMods.tsx`, `components/play/PlayControls.tsx`, `components/thing-picker/ThingPicker.tsx`, `gamehub/GameHub.tsx`, `liveviews/data/advancement/AdvancementTree.tsx`, `liveviews/data/dialog/DialogScreen.tsx`, `liveviews/frame/ItemSlot.tsx`, `liveviews/looks/variant/BodyCanvas.tsx`, `preview/PreviewCanvas.tsx`, `preview/RedstoneRunView.tsx`, `preview/geo/GeoCanvas.tsx`, `studios/entities/vehicle/SeatsSection.tsx`, `studios/rules/parts.tsx`, `tryit/MockScreen.tsx`, `tryit/TryItView.tsx`, `tryit/blocks2/BagScreen.tsx`, `tryit/blocks2/ChatBox.tsx`, `tryit/traders/MerchantScreen.tsx`. Uppercase labels (18 files): `components/AssetList.tsx`, `components/ElementSidebar.tsx`, `components/ExamplesDialog.tsx`, `components/NewElementDialog.tsx`, `components/NewProjectDialog.tsx`, `components/ProblemsPanel.tsx`, `components/ai/AiChangesetReview.tsx`, `components/ai/AiSeeIt.tsx`, `components/creator/CreatorDialog.tsx`, `components/creator/CreatorElements.tsx`, `components/home/MakeTiles.tsx`, `components/home/gallery/card-style.ts`, `liveviews/data/loot/Odds.tsx`, `liveviews/frame/LiveViewFrame.tsx`, `search/ResultPreview.tsx`, `search/SearchPanel.tsx`, `showcase/ShowcaseCard.tsx`, `terrain/controls.tsx`. Tinted notes, `bg-accent/10` to `bg-note` (11 files): `components/EditorArea.tsx`, `gamehub/tabs/GameTab.tsx`, `gamehub/tabs/shared/TabIntro.tsx`, `redstone/RedstoneShowroom.tsx`, `studios/blocks-items/BlockTypeSection.tsx`, `studios/controls/HudStudio.tsx`, `studios/entities/vehicle/MovementSection.tsx`, `studios/games/GameStudio.tsx`, `studios/games/MainLobbyStudio.tsx`, `studios/games/game-sections/MagicBlockSection.tsx`, `tryit/TryItView.tsx`. A file outside these lists that the new unit test names (the lists were made by `grep` at `8337b006`) may be swept the same way and is named in the notes; a file B1053 or B1054 owns is never touched.
  - Tests: new `app/test/components/ui/type-floor.test.ts`; `app/test/components/themes/contrast.test.ts`, `apply.test.ts`, `LooksSection.test.tsx`; `app/test/components/Tip.test.tsx`; `app/test/components/more-options.test.tsx`; `app/test/components/home/idea-cards.test.tsx`.
  - e2e: `app/e2e/ui-checks.ts`, `app/e2e/ui-shots.spec.ts`; `app/e2e/home-gallery-path.spec.ts` and `home-ideas-path.spec.ts` (only a measured card height, if it moves).
  - Docs: new `docs/reference/ui-polish/B1052/` (`after/`, `checks-after.json`).
- **Scope:**
  1. `styles.css` `@theme`: Tailwind's `--text-xs` to `--text-3xl` and their line heights set to D3's scale (12/16, 13/18, 14/20, 16/22, 18/24, 22/28, 28/34 px, written in rem of the 14-pixel root so the root stays the one base); the derived tokens of D4 as `color-mix(in oklab, ...)` of the eight theme colours: `--color-border-strong` (3:1 on panel), `--color-surface-raised`, `--color-on-accent`, `--color-scrim` (bg at 85 %), `--color-focus`, `--color-note` (the accent mixed into bg, at most 10 %, tuned so muted text on it is at least 4.5:1 in both built-in looks); radius tokens of 6, 10 and 14 px; `:focus-visible` with `--color-focus` and a 2-pixel offset; one `@media (forced-colors: active)` block (focus `Highlight`, edges `ButtonBorder`, text `CanvasText`); one `@media (prefers-reduced-motion: reduce)` block that stops transforms, transitions over 0.01 ms and smooth scrolling app-wide. Keep each block as short as it can be: CSS is first paint.
  2. `themes/contrast.ts`: five more pairs for every theme, light and dark, each with plain words for the refusal: muted on bg (4.5), muted on panel (4.5), on-accent on accent (4.5), border-strong on panel (3), muted on note (4.5). The derived colours are computed in TypeScript with the same OKLab mix the CSS uses (one small pure function, tested against the values a browser gives for both built-in looks to within 1 of 255 a channel; verify at implementation how the unit tests can read a browser's value, else pin the expected hex values from a run of the built app and say so). `themes/built-in.ts` and `styles.css` stay mirrors of each other; if a built-in colour must move to pass, move it in both and report the old and new values.
  3. `components/ui/Button.tsx`: `buttonClass` 32 px high at `text-sm`; new `compactButtonClass` (28 px), `largeButtonClass` (40 px, `text-base`); `primaryButtonClass` (accent fill, `text-on-accent`, semibold) and `secondaryButtonClass` (`border-border-strong`) defined here and re-exported from `card-style.ts` under the same names so `HomeGallery.tsx`, `LearnRow.tsx`, `Catalogue.tsx`, `IdeaCard.tsx` and `ShowcaseCard.tsx` keep working unedited; `iconButtonClass` 28 by 28; `tabTriggerClass` at `text-base`, at least 28 px high. Hover changes fill or edge, never only opacity.
  4. `card-style.ts`: `storeTagClass` to `text-xs` sentence case (no `uppercase`, no tracking); `storeTitleClass` and `storeSentenceClass` stay as they are apart from sizes that come from the scale (the anatomy is B1055's); re-measure `STORE_CARD_HEIGHT` after the scale change with `home-gallery-path` and set the new value with a comment saying how it was measured.
  5. The sweep in the listed files: every `text-[9px]`, `text-[10px]`, `text-[11px]` and rem size under 0.857 to `text-xs` (not inside `tryit/hud/` or canvas drawing code); every bare `outline-none` or `outline-hidden` given `focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2` (or removed where the global ring is enough); `uppercase` and its `tracking-*` removed from labels (the words themselves are already sentence case in the source; where one is written in capitals in the source, leave it and list it for its owner); `bg-accent/10` on a note to `bg-note` (its border stays).
  6. `app/test/components/ui/type-floor.test.ts`: reads every `.ts` and `.tsx` under `app/src/renderer/src/` and fails on a `text-[Npx]` under 12 or `text-[Nrem]` under 0.857, on a class string with `outline-none` or `outline-hidden` and no `focus-visible:` ring, on `uppercase` in a class string, and on `bg-accent/10`; one allow-list in the test for `tryit/hud/` and canvas drawing code, each entry with its reason. It must fail when one of the swept classes is put back (show this in the report).
  7. `app/e2e/ui-checks.ts`: add `idText` and `truncatedUntitled` to `UiStaticChecks` as D14 defines them (an id is `^[a-z0-9_.-]+:[a-z0-9_./-]+$` or a `snake_case/path` with a slash, in a visible text node or an input's value, outside an open More options, a `.monaco-editor`, a `textarea`, `pre` or `code`, and any element under `[data-ids-ok]`). `app/e2e/ui-shots.spec.ts`: after each launch set Size of everything to 100 % (through the settings bridge the Looks section uses, `looks.size`, verify at implementation; do not edit `app/e2e/fixtures.ts`), so the 2,560-pixel window is 2,560 CSS pixels wide.
  8. Run `ui-shots` on every screen at 1,920 by 1,080 and 2,560 by 1,440 in both looks into `docs/reference/ui-polish/B1052/after/` (optimised as section 3 says; if the folder passes 6 MB keep 2,560 by 1,440 only) with `checks-after.json`, and list in the notes every screen where text now wraps, clips or overflows, with the brief of section 4 that owns it.
- **Live view:** every screen.
- **Exit criteria:**
  - Section 3's (`pnpm lint`, `pnpm typecheck`, `pnpm --filter @msm/app test`, `node tools/check-deps/index.ts`, the build and `node tools/check-size/index.ts` from an empty `app/out`), with e2e `smoke.spec.ts`, `one-mode-path`, `home-gallery-path`, `home-ideas-path`, `showcase-path`, `search-keyboard-path`, `settings-over-dialog-path` and `plugins-app-path` green.
  - `type-floor.test.ts` and the contrast tests green; both built-in looks pass all nine pairs.
  - In `checks-after.json`, on all 47 screen ids at both sizes in both looks: `smallText.count` 0 (before: 1,971 at 1,920, 2,465 at 2,560) but for text whose size is not a class of the scale (each one listed with its file and owning brief); `lowContrast.count` 0 (before: 19 in light); the focus walk's `noFocus.count` 0 on every walked screen (before: 29); `pageOverflowX` 0 as before; `smallTargets.count` not higher than before on any screen, and no example left whose element uses `buttonClass`, `iconButtonClass`, `tabTriggerClass`, `primaryButtonClass` or `secondaryButtonClass`. `idText` and `truncatedUntitled` are reported per screen as the new baseline (no target for this brief).
  - First paint measured before and after from an empty `app/out`: at most +500 bytes over 5,720,657 and under the stop line 5,767,168. If the CSS of scope 1 cannot fit in 500 bytes, stop and report the measured figure and what each block costs; do not drop the forced-colours or reduced-motion block on your own.
  - Pictures after of `home-top`, `studio-block`, `settings-looks`, `game-picker` and `studio-rules` in both looks named in the report (the before set is `docs/reference/ui-polish/before/`).
- **Out of scope:** layout, widths and columns (B1054, U2); card anatomy and Home (B1055); pictures (B1053); any word a user reads; any file B1053 or B1054 owns (`showcase/flow-clips.ts`, `showcase/drawn-still.ts`, `gamehub/catalogue-model.ts`, `components/home/gallery/card-picture.ts`, `components/ui/PageColumn.tsx`, `layout.ts`, `CardGrid.tsx`, their tests). A unit test another U1 brief owns that fails because of a class this brief changed: stop and report it, do not edit it.
- **Report:** what changed, the counts before and after per check, first paint before and after, the files swept beyond the lists, "Notes for the plan" (wraps and overflows by owner, labels in capitals in the source, anything for the guide).

### B1053 Card pictures: distinct, blocks as cubes, the contact sheet (wave U1; Opus `claude-opus-5-5`, medium)

- **Purpose:** ADR 0143 D8 (P1 to P6) for Home, the Catalogue, New project, and (added at the fold) the Creator's flow picker and Home with a mod's tiles (D5 as amended, D25). Answers audit H7, K2 and the picture half of C1 and M1.
- **Worktree and commit:** as B1052.
- **Read first:** root `CLAUDE.md`; `app/CLAUDE.md`; the last `docs/DEVLOG.md` entry; ADR 0143 C8, D5, D8, D25; ADR 0141 D2, D3, D8; ADR 0135 D5; the audit's H7, K2, C1, M1 and their pictures in `docs/reference/ui-polish/before/` (`home-rows-p2-1920x1080-dark.png`, `home-rows-p3-1920x1080-dark.png`, `home-show-all-2560x1440-light.png`, `game-picker-1920x1080-dark.png`, `creator-2560x1440-dark.png`, `home-with-mod-1920x1080-light.png`); `tools/art-quality/` (`sheet.ts`, `font.ts`: how a labelled contact sheet is drawn in node); `packages/plugins/library/src/art/` (`ART_RECIPE_INFO`, `artRecipeInfo`, `artLookPng`; read only); `components/home/tiles.ts` (which flows each Make tile opens; read only).
- **Owner files (complete):**
  - Product, under `app/src/renderer/src/`: `showcase/flow-clips.ts` (the `look(...)` arguments of `FLOW_CARDS`, and new entries where a Creator flow or a Make tile's first flow has none; nothing else in the file), `gamehub/catalogue-model.ts` (the looks only), `components/home/gallery/card-picture.ts`, `showcase/drawn-still.ts` (`composeStill`'s cube mode).
  - Tests: new `app/test/components/ui/card-pictures-unique.test.ts`; `app/test/components/showcase/drawn-still.test.ts`, `flow-clips.test.ts`, `calm-stills.test.ts`, `sharp-pictures.test.tsx`, `world-stills.test.tsx`; `app/test/components/gamehub/catalogue-model.test.ts`, `Catalogue.test.tsx`; `app/test/components/home/gallery-polish.test.tsx`, `gallery.test.tsx`; `app/test/components/plugin-home-rows.test.tsx` (each only where a picture it pins changes).
  - Tool: new `tools/card-sheet/` (`index.ts`, `README.md`, a unit test) and its line in `tools/README.md`.
  - Docs: new `docs/reference/ui-polish/card-pictures-before.png` and `card-pictures-after.png`, new `docs/reference/ui-polish/B1053/`.
- **Scope:**
  1. `tools/card-sheet/` (`node tools/card-sheet/index.ts --out <file>`): draws at 240 by 150 every Home card's still (the gallery's flow cards and starters, Learn's two, the first five Featured), every Catalogue card, every New project starter, every Creator flow card and every Make tile of Home with a mod, into one labelled contact sheet PNG grouped by screen and row, with each card's lead slot and colours under it, and prints the P2, P3 and P5 breaches. Run it first at the base commit for `card-pictures-before.png`. If `node tools/check-deps/index.ts` refuses a tool that imports `app/src/renderer/src/showcase/flow-clips.ts`, draw the sheet instead from a vitest file `app/test/components/ui/card-sheet.test.ts` gated by `CARD_SHEET=<file>` and do not make `tools/card-sheet/`; say which in the report.
  2. The looks in `FLOW_CARDS` and `catalogue-model.ts` changed so P1, P2 and P5 hold on each screen: each card's lead slot names what it makes, with companions or colours where two flows make the same kind of thing. At least these, from ADR 0143 C8 and the audit: Lifesteal and Open the Game and map Studio; Resource pack, Data pack and Resource and data pack; Custom command and Data pack; Status effect, Potion and Consumable (three bottles); Crop and Plants that grow; Mob skin, Custom mob, Pet and Farm animal (four grey spawn eggs in one row); the Worlds row's flat squares; Simple block and Flower pot (flat shapes); in the Catalogue Bed Wars-style and TNT run, the flags of Manhunt, Parkour, Capture the flag, Adventure map, Arena game and Goals, and Skyblock's and Sky battles' neighbours. Only slots Blockloom draws (`artRecipeInfo(id).drawn`).
  3. A look for every Creator flow (the library's starters with `creator`) and for the first flow of every Make tile in `components/home/tiles.ts`, so B1057 and B1055 can show pictures there; a unit test fails when a flow or tile has none.
  4. `card-picture.ts`: P2's run-time fallback (a card whose example's own pictures equal those of a card already shown on the screen uses its look instead). `drawn-still.ts`: P4's cube mode in `composeStill` for a lead that is a block face (three faces, the top at 100 %, the two sides at 80 and 64 %, whole-pixel scaling, still drawn pixel for pixel); items stay flat sprites.
  5. `app/test/components/ui/card-pictures-unique.test.ts`: draws every card's still in node (the library's `artLookPng` and the stills codec the existing card picture tests use, verify at implementation) and checks P2 (no two cards on a screen share a lead slot with the same colours; none in one row share a lead slot; no byte-identical stills), P3 (two stills on a screen differ in at least 25 % of their pixels or by a mean OKLab difference of at least 0.08) and P5 for Home, the Catalogue, New project, the Creator's flow picker and Home with a mod's tiles.
  6. Run the sheet again for `card-pictures-after.png`, and `ui-shots` with `UI_SHOTS_SIZES=1920x1080` and `-g "home-rows|home-show-all|game-picker"` into `docs/reference/ui-polish/B1053/after/`.
- **Live view:** the cards themselves (stills redraw when the engine or a look changes).
- **Exit criteria:**
  - Section 3's, with e2e `smoke.spec.ts`, `one-mode-path`, `home-gallery-path`, `showcase-path`, `search-keyboard-path`, `game-hub-path` and `creator-path` green, none of them edited.
  - `card-pictures-unique.test.ts` green with zero P2, P3 and P5 breaches on all five screens, and shown to bite (the report shows it failing when two looks are made equal, then restored).
  - Both contact sheets committed, each under 3 MB; the after sheet's printed breach list empty.
  - On `home-rows`, `home-show-all` and `game-picker` at 1,920 by 1,080 in both looks, no count of `checks.json` higher than in `checks-before.json` (this brief changes pictures, not layout).
  - First paint at most +500 bytes over 5,720,657 (the looks table is first-paint data: report its size before and after; new looks for flows shown only in the Creator must not enter the first-paint chunk if they would pass the limit: say where they landed).
- **Out of scope:** drawing a picture by hand; editing `vendor/blockloom-core/` or `packages/plugins/library/`; the Showcase's clips; More ideas' composed pictures unless the sheet shows a breach; how a card or tile is laid out or which component shows the picture (B1055, B1057); any class string (B1052); any file B1052 or B1054 owns.
- **Report:** the looks changed (card, old lead, new lead), the breaches before and after, first paint before and after, "Notes for the plan" (cards Blockloom cannot draw well yet, for wishlist lines in `docs/reference/blockloom-upstream.md`, which the orchestrator edits).

### B1054 The page column, the whole-card grid and the dialog widths (wave U1; Opus `claude-opus-5-5`, medium; new files only)

- **Purpose:** ADR 0143 D1, D2, D17 and the card part of D24 as reusable parts, before any screen uses them. Prepares audit H1, H2, H10, N1, E2, Q2, S13 for the U2 and U3 briefs.
- **Worktree and commit:** as B1052.
- **Read first:** root `CLAUDE.md`; `app/CLAUDE.md`; the last `docs/DEVLOG.md` entry; ADR 0143 D1, D2, D5, D10, D11 (the zoomed CSS width), D17, D24; `app/src/renderer/src/components/home/gallery/card-style.ts` (`STORE_CARD_WIDTH` 242, `STORE_CARD_GAP` 12; read only); `components/home/gallery/Rail.tsx` (`onCardArrows`; read only); `ideas/idea-seeds.ts` (how More ideas places cards by the constants; read only).
- **Owner files (complete; all new):** `app/src/renderer/src/components/ui/layout.ts`, `components/ui/PageColumn.tsx`, `components/ui/CardGrid.tsx`; `app/test/components/ui/layout.test.ts`, `app/test/components/ui/PageColumn.test.tsx`, `app/test/components/ui/CardGrid.test.tsx`. No existing file is edited.
- **Scope:**
  1. `layout.ts` (pure, no DOM): `columnFor(width)` returning the gutter (24 px; 16 px below 1,000), the card count `n = floor((width - 2 * gutter + gap) / (card + gap))` held between 2 and 10, and the column width `n * 242 + (n - 1) * 12`; it imports the card width and gap from `card-style.ts`. The three dialog width classes of D17 as constants (`dialogSmallClass` `w-[min(90vw,440px)]`, `dialogMediumClass` `w-[min(94vw,640px)]`, `dialogLargeClass` `w-[min(94vw,1200px)]`) and `cardsIn(width)` for a grid inside a dialog.
  2. `PageColumn.tsx`: a `ResizeObserver` on its own box (the column is counted from the width of the box it sits in, which is the window on Home and the editor panel in a Studio); sets `--page-column` (px) and `--page-cards` (a number) on itself for its children; applies the gutter and centres the column; exports `Prose` (a block capped at `max-w-[72ch]`). No layout shift on first render: before the observer reports, it uses `columnFor(window.innerWidth)`.
  3. `CardGrid.tsx`: props `rows: 1 | 'all'`, `label` (the list's accessible name) and children (list items); `role="list"`; a grid of `--page-cards` columns of 242 px with a 12-pixel gap; with `rows={1}` it renders only the first `--page-cards` children (never a cut card, never a horizontal scrollbar); a copy of `onCardArrows`'s arrow-key behaviour (Rail.tsx is not edited; B1055 removes the old one) extended with Home and End and a **roving focus** (D24): only the current card's controls are in the Tab order, arrow keys move the current card, Tab leaves the grid after the current card's last control.
  4. Tests: `columnFor` at 900 (3 cards, 750 px, gutter 16), 1,280 (4, 1,004), 1,366 (5, 1,258), 1,920 (7, 1,766), 2,327 (9, 2,274; a 2,560-pixel window at 110 %), 2,560 (9, 2,274), 2,580 (10, 2,528) and 3,840 (10, 2,528); `cardsIn(1200)` is 4; a one-row grid of twelve children at `--page-cards` 7 renders 7; arrow keys, Home and End move the current card; the Tab order of a grid of ten cards with two buttons each holds two stops; `PageColumn` sets both variables and follows a resize.
- **Live view:** none (parts not yet on a screen).
- **Exit criteria:** section 3's, with e2e `smoke.spec.ts`, `one-mode-path`, `home-gallery-path`, `showcase-path` and `search-keyboard-path` green and unedited; the three new test files green; no existing file changed (`git diff --stat` against the base shows only the six new files); first paint unchanged from 5,720,657 bytes (the parts are imported by nothing yet; report the figure) and each component under 2 kB minified so B1055's use on Home's first screen fits the 500-byte rule with the rail code it removes (report the minified sizes).
- **Out of scope:** using the parts on any screen; editing `card-style.ts`, `Rail.tsx`, `HomeGallery.tsx`, `Catalogue.tsx` or any dialog; any class sweep (B1052); pictures (B1053).
- **Report:** the exported names and their signatures (U2's briefs quote them), the minified sizes, "Notes for the plan".

### B1055 Home: the column, rows, cards, badges and tiles (wave U2; Opus, medium)

- **Purpose:** ADR 0143 D1, D2, D5, D7 (badges), D10, D23 (card sentences), D24 (cards) and D25 on Home with and without a mod, the Showcase cards, More ideas and Your mods. Audit H1, H2, H5, H6, H8, H9, H10, M1, M2.
- **Read first:** ADR 0143; ADR 0129 D1 and D5; ADR 0118 (the Preview tag, one clip); the audit's Home tables; B1052's, B1053's and B1054's notes.
- **Owner files:** section 4's B1055 row.
- **Scope:** Home's content in `PageColumn`; every group row a one-row `CardGrid` (`Rail.tsx` and `railClass` removed); **Show all N** at the column's right edge on the heading's baseline, at least 24 px high; the card anatomy of D5 (kicker only in Featured and its Show all, naming the card's own group; title `text-lg`, two lines, not cut; sentence `text-sm`, two lines, a unit test holding every app-owned card sentence to the length that fits, library-owned ones that do not fit listed for B1062); badges of D7 on `ShowcaseCard` and gallery cards with clips; group chips at the compact size; `STORE_CARD_HEIGHT` re-measured and `idea-seeds.ts` kept in step; Home with a mod in the same column, its Make tiles as picture cards by D25 (the still of the tile's first flow's look through `cardStill`; sentence-case group headings; one-tile groups sharing a row); spacing of D10. Update `home-gallery-path` (`checkLayout` at 900, 1,280, 1,920 and 2,560) and the Home unit tests.
- **Live view:** Home itself; the Showcase's one clip as before.
- **Exit criteria:** section 3's, with `home-gallery-path`, `home-ideas-path`, `showcase-path`, `recent-path`, `modpack-studio-path` and `surprise-path` green; zero on its screens (`-g "home-top|home-rows|home-show-all|home-with-mod"`): `cutCards` 0 (before 1, 13, 0, 0 at 1,920), `sidewaysScroll` 0 (before 1, 13), `smallText` 0, `smallTargets` 0 inside Home (before 15, 208, 15, 32), `truncatedUntitled` 0, `home-top`'s focus walk not truncated (before 150+); the column 1,766 px at 1,920 and 2,274 px at 2,560 with 7 and 9 whole cards a row; before and after pictures of the four screens, and one of `home-top` at Automatic.
- **Out of scope:** the hero and Learn (B1059); the looks (B1053); the element list beside Home with a mod (B1066).

### B1056 The Game and map Studio (wave U2; Opus, medium)

- **Purpose:** ADR 0143 D9, D19 (previews sized to their panel), D24 (tabs) and the audit's K1, K3, K4, K5.
- **Read first:** ADR 0143 C10, D5, D9, D19, D24; ADR 0132 (the picker's purpose); `gamehub/`; the audit's Game and map Studio table.
- **Owner files:** section 4's B1056 row.
- **Scope:** the picker and **More to start from** in `PageColumn` with `CardGrid rows="all"`; the facts line (kind and players as text, the test ids on its parts); **Plays without mods** once in each section's sentence and **Needs MSM's mod** on the exceptions; one action a card plus at most one secondary; the page heading at `text-2xl`, the tabs at `text-base` with 28-pixel targets and one Tab stop for the tab list (arrow keys), panels with a visible focus; Teams, Timers and Areas laid in the column so the editor pane is not half empty (list 280 to 360 px, editor capped at 880 px, D19); the Game tab's round preview sized to its panel with names at 12 px or more.
- **Live view:** the Studio's own (Try it plays a round, as before).
- **Exit criteria:** section 3's, with `game-hub-path`, `game-types-path`, `game-types-2-path`, `game-types-3-path`, `games-path`, `game-story-path`, `main-lobby-path`, `command-blocks-path` and `redstone-showroom-path` green; zero on its screens (`-g "game-picker|game-game|game-teams|game-timers|game-areas|game-command-blocks|game-map|game-story|game-lobby|game-test-share"`): `smallText` 0 (before 108 on the picker, 24 to 44 a tab), `smallTargets` 0 inside the Studio (before 39 and 23 to 28), `noFocus` 0 (before 2 to 3 a screen), `game-game`'s walk not truncated; whole cards only on the picker, as many as `columnFor` gives for the panel it sits in (the editor between the element list and the dock: report the counts at 1,920 and 2,560); before and after pictures.
- **Out of scope:** the game types' behaviour, the hub's model, the looks (B1053).

### B1057 New project, Examples, the Creator and Add element (wave U2; Opus, medium)

- **Purpose:** D5 (with the Creator's flow cards), D16, D17, D19 (the Creator's question column), D23 on the dialogs that list things to make. Audit N1, N2, E1 to E3, C1 to C5.
- **Read first:** ADR 0143; ADR 0020 and ADR 0129 (what these dialogs show); the audit's tables for these screens; B1053's notes (the flows' looks) and B1054's (the dialog classes, `cardsIn`).
- **Owner files:** section 4's B1057 row.
- **Scope:** New project, Examples and Add element as large dialogs (`dialogLargeClass`), their cards on a whole-card grid inside the dialog (no sideways strip, no cut card); cards by D5; the Creator's flow picker as picture cards (`cardStill` of the flow's look) under sentence-case group headings; the Creator's question column 480 to 880 px beside its preview, controls at the default size, names and why lines never over the canvas (C3); no id in the default view of Examples and Add element (kinds by their plain words, no `block/` prefix or namespace; ids in the detail pane's More options); asset names with their full name as `title` where cut.
- **Exit criteria:** section 3's, with `library-path`, `creator-path`, `blocks-items-path` and `golden-path` green; zero on its screens (`-g "new-project|examples|creator|add-element"`, which also takes `creator-questions` and `creator-live`): `smallText` 0 (before 40, 28, 59, 25, 40, 16 at 1,920), `smallTargets` 0 (before 8, 10, 0, 19, 12, 11), `sidewaysScroll` and `cutCards` 0 (before 1 and 1 on New project, 1 on Add element), `overPicture` 0 at 1,366 on `creator-questions` (before 3), `idText` 0, `truncatedUntitled` 0; each dialog 1,200 px wide at 1,920 and 2,560; before and after pictures.
- **Out of scope:** the flows' questions and their words; the looks (B1053); `DialogContent.tsx` (B1058).

### B1058 The Studio shell: header, sections, columns and the preview's frame (wave U2; Opus, medium)

- **Purpose:** D19, D21 (the header), D22 (sections and the preview) and the shell's part of D3, D7 and D12, so every Studio inherits them without its own files changing. Audit S7 (header), S10, S11, T6.
- **Read first:** ADR 0143 D16, D19, D21, D22; ADR 0047 D4 (the preview beside the form); ADR 0130 (More options, New here?, Where it goes); the audit's "Everywhere" and Studios tables; B1052's notes.
- **Owner files:** section 4's B1058 row, and `ui-shots.spec.ts` and `ui-checks.ts` in U2.
- **Scope:** `EditorArea.tsx`: the header's actions at the compact size, the toggle worded **Hide preview** and **Show preview**, **Ask AI** worded **Ask about this** (test ids `editor-toggle-preview` and `editor-ask-ai` stay; the labels listed for B1062), the form 480 to 880 px with the preview taking the rest, an empty preview as a 320-pixel empty state with the pair centred, an editor that is the main part filling the height; an empty Notes section not drawn; `main-layout.ts`: the dock up to 440 px from 2,200 px of window; `PreviewPanel.tsx`: its empty state by D22; `ElementForm.tsx` and `MoreOptions.tsx`: section headings, help and More options at the scale with 28-pixel targets; `DialogContent.tsx`: the three widths of D17 as its `size` prop. In `ui-shots.spec.ts`: a `studio-empty-preview` shot (the Rules Studio) and the dock closed and open.
- **Exit criteria:** section 3's, with `one-mode-path`, `entities-path`, `rules-path`, `datapack-path` and `golden-path` green; zero in the editor area on `-g "studio-block|studio-item|studio-mob|studio-recipe|studio-rules|studio-function|studio-structure"` for `smallText` and for `smallTargets` in the header and section frame (the Studios' own controls are B1064's, the list and dock B1066's: listed, not fixed); at 2,560 the form no wider than 880 px and an empty preview no wider than 320 px on `studio-rules`; before and after pictures.
- **Out of scope:** Studio content and fields (B1064); the element list, the dock and Problems (B1066); Settings (B1065).

### B1066 The element list, the dock, Problems and one count of things to fix (wave U2; Opus, medium)

- **Purpose:** D16 (Problems), D20, D21 (the dock's Preview tab), D22 (the empty dock), D23 (names in lists, wrapped text) and D24 (the list as one Tab stop, the skip link). Audit S2 (list), S4, S6, S8, S9, S13, M3, M4, P1.
- **Read first:** ADR 0143 D16, D20 to D24; ADR 0083 D5 (Things to fix); the audit's "Everywhere" table and `problems`, `things-to-fix`; B1052's notes.
- **Owner files:** section 4's B1066 row. `App.tsx` only for the props it passes to `ThingsToFix`, `StatusBar`, `RightDock`, `ElementSidebar` (a diff of more than 30 lines there: stop and report).
- **Scope:** new `components/fix-count.ts` (`fixCounts(problems, exportProblems)` giving `toFix` (errors and warnings) and `tips`; unit tested) read by the status bar, the Things to fix band and the Problems tab ("Problems (4)" and "Tips (2)"); no band when nothing is to fix, the status bar saying "Nothing to fix"; the dock without a Preview tab while the editor's preview pane is shown; Problems' rows as the thing's name and the sentence, the id under More options or in the row's `title`, **Last export** lines wrapped; the empty dock by D22; the element list as one Tab stop with a roving focus (arrow keys, Home, End), rows and group toggles at least 24 px high, sub-headings at `text-xs`, names with their full name as `title` where cut, the search box with a visible focus, and **Skip to the editor** as the first Tab stop of a project screen.
- **Exit criteria:** section 3's, with `one-mode-path`, `entities-path`, `datapack-path`, `play-path` and `ai-clarity-path` green; on every project screen of `ui-shots` one count (a new e2e assertion in the spec this brief names in its report, or a unit test over the three components with one fixture: the three numbers equal); zero on `-g "problems|things-to-fix"` and inside the element list and dock on every `studio-*` screen for `smallText`, `smallTargets` (before 57 on `problems`, 36 on `things-to-fix`), `idText`, `truncatedUntitled`; the focus walk not truncated on any `studio-*` screen or `home-with-mod` (before 150+ on nine of them) and `noFocus` 0; before and after pictures.
- **Out of scope:** the status bar's look (B1060); the Studio header (B1058); the AI helper panel's content (B1061).

### B1059 The hero's stage and the Learn row (wave U3; Opus, medium)

- **Purpose:** ADR 0143 D6 and the Learn part of D5. Audit H3, H4.
- **Read first:** ADR 0143 C3, C4, D6; ADR 0118 in full (the one-clip rule, stills, reduced motion, no WebGL, `Play showcase clips`); `showcase/home-live.ts`, `ClipView.tsx`, `ShowcaseGallery.tsx`, `drawn-still.ts`; B1055's notes.
- **Owner files:** section 4's B1059 row, and in `Home.tsx` the hero only.
- **Scope:** `HeroStage.tsx` (lazy): the stage at 16:9 as wide as half the column, the Featured clip with its caption, title and **Make this**, five thumbnails that switch it (a `tablist` with arrow keys, one Tab stop), the 12-second turn paused on pointer or focus, the clip arbitration of `home-live.ts` with the stage as the lowest-priority spot, the still rules of D6; the hero's words at the Display and Body sizes and the three large buttons; below 1,000 px the stage under the words, and at 1,366 by 768 the hero no taller than 60 % of the window. `LearnRow.tsx`: two horizontal cards (a 160 by 100 picture of what the guide or the showroom makes, drawn from its library example's still; words; the action) filling the column in two halves, no arbitrary colours. `HeroPicture.tsx` removed.
- **Live view:** the stage is one.
- **Exit criteria:** section 3's, with `showcase-path` (the one-clip rule with the stage: hover a card, the stage stills; leave, it plays; reduced motion: no timer, no clip), `home-gallery-path` and `redstone-showroom-path` green; zero on `-g home-top` for every count; first paint at most +500 (the stage lazy); the clip's first frame on the stage within ADR 0118's measured times on SwiftShader (report them); before and after pictures of `home-top` at both sizes and with reduced motion.
- **Out of scope:** new clips; the Showcase's card list.

### B1060 The toolbar, the status bar, search and Try it's chrome (wave U3; Opus, medium)

- **Purpose:** D17 and D27 (search), D26 (Try it), D4's scrim on the games overlay, and D3 and D7 on the toolbar and the status bar. Audit S2 (toolbar), S12, Q1 to Q3, Y1 to Y5.
- **Read first:** ADR 0143 D4, D7, D17, D26, D27; ADR 0130 (the one-row toolbar); ADR 0124 (the panel and `ResultPreview`); the audit's search and Try it tables; B1066's notes (the count the status bar shows).
- **Owner files:** section 4's B1060 row.
- **Scope:** the toolbar's icon buttons at 28 px and the Prism pill at `text-xs` in a 24-pixel pill; the status bar at `text-xs` with 24-pixel targets; the search panel as a large dialog with result lines at `text-base`, sentence-case headings, compact chips, and a preview that shows the line's own picture (a template or flow line draws that template's or flow's card still; **Weapon** shows a sword, not the Ruby Spear; a unit test over the search sources: every template and flow result's preview names its own id); Try it's block picker as a 360-pixel side sheet with 28-pixel rows and close button, the side panel 280 px (240 below 1,400) with wrapped lines and no sideways scroll, the strip and tool buttons at the scale, the games overlay's board and boss bar on a scrim. A `tryit-scene` shot (picker closed, the games overlay on) is asked of B1061, which owns `ui-shots.spec.ts` in this wave: send it the steps in the first hour.
- **Exit criteria:** section 3's, with `toolbar-path`, `search-path`, `search-keyboard-path`, `tryit-path` and `play-path` green; zero on `-g "search|tryit"` (and `tryit-scene`): `smallText` 0 (before 36 on search), `smallTargets` 0 (before 4 and 41), `sidewaysScroll` 0, `overPicture` 0 at 1,366 on the overlay (before 2); no toolbar or status bar example left in `smallTargets` or `smallText` on any project screen (before 21-pixel buttons on 21 screens); the picker no wider than 360 px; before and after pictures.
- **Out of scope:** Try it's scene, HUD (Minecraft's GUI scale) and behaviour; the search engine and its ranking (the golden rate must not move).

### B1061 The World designer, the Modpack Studio, the AI helper panel and the small dialogs (wave U3; Opus, medium)

- **Purpose:** D16, D19 and D21 on the World designer, D22 on the Modpack Studio, D3 and D7 on the AI helper panel, Play with friends and the Paper dialog, D17 on every dialog no other brief owns, and the batch's last full run. Audit W1 to W5, P2, P3.
- **Read first:** ADR 0143 D16, D17, D19, D21, D22; ADR 0139 (the designer's screen); the audit's tables for these screens; B1058's notes (the editor's columns).
- **Owner files:** section 4's B1061 row, and `ui-shots.spec.ts` and `ui-checks.ts` in U3.
- **Scope:** the World designer with one map (its own; no preview pane) and one Name (the shared section), its controls column at least 360 px, **Where it goes** under More options; the Modpack Studio's empty state centred with **Make a modpack** as a large button, in the page column; the AI helper's key card and steps at the scale with default-size buttons (**Save and check** as a primary that reads as enabled when it is); Play with friends and Export as a Paper plugin at the scale; the listed small dialogs on D17's three widths; `tryit-scene` added to `ui-shots.spec.ts` from B1060's steps; then a full `ui-shots` run at both sizes and looks into `docs/reference/ui-polish/after/` with `checks-after.json`.
- **Exit criteria:** section 3's, with `world-designer-path`, `world-designer-2-path`, `modpack-studio-path`, `paper-path`, `local-server-path` and `ai-clarity-path` green; zero on `-g "world-designer|modpacks|ai-panel|play-friends|paper-dialog"` (before: `smallText` 46, 2, 63, 0, 1; `smallTargets` 44, 0, 51, 0, 0; `noFocus` 1 on the designer); one map canvas and one Name field on `world-designer`; the full run's `checks-after.json` with every count 0 on all screens once U3 has merged, or each remaining example listed with its file and a reason.
- **Out of scope:** the World designer's map and controls' behaviour; `components/ai/AiSettingsSection.tsx` (B1065).

### B1064 The Studios: plain names, not ids, and small controls (wave U3; Opus, medium)

- **Purpose:** D16 and D7 inside the Studios the audit shot. Audit T1 to T5, T7.
- **Read first:** ADR 0143 D7, D16, D19; ADR 0130 D2 (plain words) and `docs/ONE-MODE-AUDIT.md`; `studios/plain.ts`, `studios/plain-things.tsx` (the plain-name helpers; read only); `app/test/components/plain-sweep.ts`; the audit's Studios table; B1058's notes.
- **Owner files:** section 4's B1064 row.
- **Scope:** the Recipe Studio's inputs and crafting preview by plain names (ids under More options), preview labels at 12 px or more without broken words, Category as a plain word; the Mob Studio's Category as plain words and its animation selects at the default height; the Structure Studio's palette by plain names with the id and state in each row's `title` and under More options, its Notes in plain words; the Function editor filling its column's height; the Rules Studio's step chips and the up, down, copy and remove buttons at 28 px, condition chips at 24 px or more; the Item Studio's Rarity as "Common (the usual)".
- **Exit criteria:** section 3's, with `rules-path`, `entities-path`, `datapack-path`, `structures-path` (verify the spec's name at implementation) and `one-mode-path` green; the plain-words sweep extended to these five Studios and green; zero in the form on `-g "studio-recipe|studio-mob|studio-structure|studio-function|studio-rules|studio-item"`: `idText` 0, `smallTargets` 0 (before 103 on `studio-rules`, 50 to 66 on the others, the shell's share gone with B1058 and B1066), `smallText` 0; before and after pictures.
- **Out of scope:** what the fields do; any Studio the audit did not shoot (their lines stay in `docs/ONE-MODE-AUDIT.md` and `PLAN-one-mode-rest.md`).

### B1065 Settings as a list of pages (wave U3; Opus, medium)

- **Purpose:** D18. Audit G1 to G3.
- **Read first:** ADR 0143 D17, D18, D24; ADR 0137 D2 (plugins' settings pages); `components/SettingsDialog.tsx`, `components/settings-catalogue.ts`; B1058's notes (`DialogContent`'s sizes).
- **Owner files:** section 4's B1065 row.
- **Scope:** Settings as a large dialog with the page list on the left (200 px, one Tab stop, arrow keys, the current page marked) and one page on the right (text capped at 72 characters, controls at the default size, paths at `text-sm` and wrapped); opening at a page (the catalogue's links, search results, Looks) selects it; below 800 px the list as a select; every existing test id and every setting's words unchanged.
- **Exit criteria:** section 3's, with `settings-over-dialog-path`, `plugins-app-path`, `search-path` (a setting found opens its page) and `one-mode-path` green; zero on every `-g settings-` screen (before: `smallText` 7 to 17 a page at 1,920, `smallTargets` 2 to 8), the walk of `settings-game-locations` not truncated (before 43+); the dialog 1,200 px wide at 1,920 and 2,560; before and after pictures of all eleven pages.
- **Out of scope:** any setting's behaviour or words; Size of everything (B1051).

### B1062 e2e sweep, guide, search words, README pictures, changelog lines (wave U4; Opus for e2e, Sonnet for the guide)

- **Scope:** the full e2e suite green (fix only selectors broken by the batch, never loosen an assertion); `docs/guide/` pages that name Home's parts, the hero, the Learn row, **Plays without mods**, Settings' pages, **Hide preview**, **Show preview**, **Ask about this**, Settings > Looks > **Size of everything** and View > **Bigger**, **Smaller**, **Normal size** (`showcase.md`, `first-mod.md`, `game-studio.md`, `looks.md`, `more-options.md`, `getting-started.md`, `try-it.md`, `search.md`, `README.md` where they apply); golden queries for **Size of everything** and the three menu items, and Bigger and Smaller in the command palette (`commands/built-in-commands.ts`); library-owned card sentences B1055 listed as too long; the AI helper prompt only where a label it names changed (with the pins); `readme-shots` re-run into `docs/images/`; CHANGELOG lines under `[Unreleased]` in the notes.
- **Exit criteria:** section 3's and the full `pnpm --filter @msm/app e2e`; the search golden rate not lower than before; a last full `ui-shots` run with every count 0 on all screens (or the list B1061 left, unchanged).

### B1063 Close (wave U5; main session)

- ADR 0143 to Accepted with findings (the audit's outcome, the checks before and after, the measured first paint, the user's vetoes), DESIGN §8 "Visual system" updated, ROADMAP ticked, HANDOFF, CHANGELOG, a release on the user's standing word; this plan deleted with its notes moved into the ADR.

## 6. Reserves

- **B1067 Light look tuned** (Opus, medium): only if the light-look checks after U3 show more than the tokens fix.
- **B1068 Density for small windows** (Opus, medium): 1,366 by 768 and smaller, if the 1,366 run after U3 shows screens that do not fit.
- **B1069 Plugin theme gallery in Looks** (Opus, medium): previews of the built-in and plugin looks with the contrast result; only on the user's word.
- **B1073** to **B1075** free (vetoes after a wave, or lines a brief hands back). B1070 to B1072 are not this plan's.

## 7. What this plan does not change

Behaviour (but the dock's Preview tab hidden while the preview pane shows, D21, and Settings opening on pages, D18), labels (but **Hide preview**, **Show preview**, **Ask about this** and those listed for the guide), test ids, project files, the format, the plugin API (`ThemeColours` stays eight colours), the Showcase's clips and their one-clip rule, Try it's scene and HUD, the live views' content, Blockloom (`vendor/blockloom-core/` untouched).

## 8. Notes from implementation

- **B1050** (U0): the X screen must be 2,600 by 1,500 for a 2,560 by 1,440 window; pictures through `pngquant --quality 70-90 --speed 1`; dialog screens are checked inside the dialog only; Play with friends is reached only in its failure state without a runtime jar; a full run takes about 19 minutes.
- **B1051** (U0): main owns the size; `index.ts` gained one call; Monaco's fold chords (Ctrl+K Ctrl+-, =, 0) unchecked against the menu's accelerators; Bigger and Smaller are not yet in the command palette (B1062).
- **The fold** (2026-12-07): ADR 0143 D4, D5, D8 and D14 amended and D16 to D27 added; B1058 split into B1058 (the Studio shell), B1066 (the list, the dock, the count) and B1065 (Settings); the Studios' ids and small controls moved from B1061 to B1064; the old reserves B1064 to B1066 renumbered B1067 to B1069.
