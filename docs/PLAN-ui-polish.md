# UI polish: plan and briefs

Orchestrator (Fable), 2026-12-07, at commit `c37aff6c` (1.5.25 with World designer part 2 up to B1048). Design: [ADR 0143](adr/0143-ui-polish.md) (Proposed; decisions D1 to D15, nine vetoable defaults). The user's request: "improve all the ui" (2026-12-07, five screenshots of 1.5.25 on Windows at about 2,560 by 1,440 and 100 %). Brief ids **B1050 to B1063**, reserves **B1064 to B1069** (B1050 to B1069 were free in ROADMAP, HANDOFF, DEVLOG, every plan and every ADR on 2026-12-07; World designer part 2 ends at B1049). **Start with the audit B1050**, which may run now beside the World designer part 2 close; the orchestrator folds its findings into ADR 0143 ("Audit findings") and into the briefs of waves U2 and U3 (their scope lines and owner files) before wave U1 starts.

**When:** after World designer part 2 closes (B1044, a release). B1050 (screenshots and a new spec gated by an environment variable; no product file) and B1051 (Size of everything: main, menu and settings; none of that batch's files) may run before it; B1051 merges only after B1044's release commit, so the release carries no half of this batch. Every other brief starts after B1044.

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

The decisions are ADR 0143's D1 to D15; its "Vetoable defaults" lists nine, put to the user now (HANDOFF "Waiting on the user" item 45). Work goes ahead on them unless vetoed; a veto after a wave has merged becomes a follow-up brief from the reserves. One question only the user can answer:

1. The user's screenshots are at about 2,560 by 1,440: is the display scale 100 % (as the taskbar suggests), and should **Size of everything** start at Automatic (110 % on that window) or at 100 %?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad from the commit the orchestrator names, commits as the user with no credit lines and ` [skip ci]`, never `git config`, owner files complete, no loosened tests, no new dependency without the orchestrator's word).

- **Read first:** root `CLAUDE.md`, `app/CLAUDE.md`, the last DEVLOG entry, ADR 0143 in full (and its "Audit findings" once folded), ADR 0129 D1 and D5, ADR 0118's one-clip rule, ADR 0130 (plain words, More options), ADR 0137 D2 `themes`, and `docs/reference/ui-polish/AUDIT.md` once B1050 has written it.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/adr/`, `CHANGELOG.md`, the scoped `CLAUDE.md` files, `docs/LIVE-VIEW-AUDIT.md`, `docs/COVERAGE-AUDIT.md`, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`, `tryit/TryItView.tsx`, `tryit/tryit-store.ts`. Section 4 names the owner of each one this plan needs. **No brief here edits `App.tsx`** unless section 4 names it; a brief that finds it must stops and reports.
- **No change to behaviour, labels or test ids** beyond what the brief says: this batch changes how screens look and lay out, not what they do. A label that changes is listed in the notes for the guide brief (B1062). Existing `data-testid`s stay.
- **Plain words and one mode** (ADR 0130): no id in default text; sentence case; British English; no emojis.
- **The visual system** (ADR 0143): sizes from the type scale (D3), colours from the tokens and the derived tokens (D4), never a new hex literal or palette class in `components/`, `studios/`, `gamehub/`, `ideas/` or `themes/` (Try it, live views, the Showcase's clips and Surprise me keep their game colours, ADR 0137); spacing from the 4-pixel steps (D10); buttons from `components/ui/Button.tsx` (D7).
- **Measured, not judged (D14):** every app brief runs `app/e2e/ui-checks.ts` (B1050) on its screens in its own spec or in `ui-shots.spec.ts` and reports the counts before and after; a brief ends with zero failures on the screens it owns (text under 12 px, text contrast, focus visible, horizontal overflow, targets under 24 by 24, cut cards on Home), or lists each remaining one with the brief that owns it.
- **Screenshots:** every app brief takes before (at its base commit) and after (at its tip) shots of the screens it changes with `ui-shots.spec.ts` (section 5, B1050) at **1,920 by 1,080 and 2,560 by 1,440**, device scale 1, dark (and light when it changes colours), from the built app under xvfb with SwiftShader, into `docs/reference/ui-polish/B<nnn>/before/` and `after/`. PNGs are optimised (`pngquant --quality 70-90` when the machine has it (verify at implementation); otherwise Playwright's PNG as is) and a brief's folder stays under 6 MB; above that it keeps 2,560 by 1,440 only.
- **First paint:** measure from an empty `app/out` before and after (`pnpm --filter @msm/app build`, `node tools/check-size/index.ts`) and report both. A brief may add at most **500 bytes** (CSS counts) and stops and reports above that or above the stop line 5,767,168. New components that are not on Home's first screen are lazy; the hero's stage is lazy (D6).
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @msm/app test`, `node tools/check-deps/index.ts`, the build and `check-size` from an empty `app/out` (stop above 31 MB `app.asar`, 20.8 MB renderer, the first-paint rule above), the e2e specs the brief names (`xvfb-run -a pnpm --filter @msm/app e2e -- <spec>`), and these always: `smoke.spec.ts`, `one-mode-path`, `home-gallery-path`, `showcase-path`, `search-keyboard-path`.
- **Findable:** a new setting, menu item or button gets search words (`components/settings-catalogue.ts` or `commands/built-in-commands.ts`) and one query in the notes; B1062 owns the golden file.
- **Models:** Opus `claude-opus-5-5` at medium unless the brief says otherwise; Sonnet `claude-sonnet-5-5` where said; a stuck brief is rerun at high.

## 4. Waves and the owner of each shared file

At most five executors at once across all plans; none of these run Gradle.

| Wave | Briefs (model, effort) | After | Notes |
|---|---|---|---|
| U0 | **B1050** the audit (Opus, medium) · **B1051** Size of everything (Opus, medium) | nothing (beside B1044) | B1051 merges after B1044's release commit. The orchestrator folds B1050 into ADR 0143 and sections 4 and 5 before U1. |
| U1 | **B1052** the type scale, tokens, contrast, buttons and focus (Opus, medium) · **B1053** distinct card pictures, blocks as cubes, the contact sheet (Opus, medium) · **B1054** the page column and the whole-card grid (Opus, medium; new files only) | B1044; the fold | Three executors. |
| U2 | **B1055** Home: the column, rows, cards and badges (Opus, medium) · **B1056** the Game and map Studio (Opus, medium) · **B1057** New project, Examples, the Creator and the Add element dialog (Opus, medium) · **B1058** Settings, dialogs, the Studios' shell and lists (Opus, medium) | U1 | Scopes finalised at the fold from the audit. |
| U3 | **B1059** the hero's stage and the Learn row (Opus, medium) · **B1060** the toolbar, the status bar, search and Try it's chrome (Opus, medium) · **B1061** the World designer, the Modpack Studio and every screen left in the audit (Opus, medium) | U2 (B1059 after B1055) | |
| U4 | **B1062** e2e sweep, guide, search words, README pictures, changelog lines (Opus for e2e, Sonnet for the guide) | U3 | |
| U5 | **B1063** close (main session) | B1062 | A release. |
| Reserve | **B1064** to **B1069** (section 6) | | Only on the main session's or the user's word. |

The shared files and who owns each (anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them):

| Shared file | Owner |
|---|---|
| new `app/e2e/ui-shots.spec.ts`, new `app/e2e/ui-checks.ts`, `app/e2e/playwright.config.ts` (the ignore line only), new `docs/reference/ui-polish/` (`AUDIT.md`, `before/`, `checks-before.json`) | B1050; afterwards `ui-shots.spec.ts` is extended only by the brief of a wave that owns it: B1052 in U1, B1058 in U2, B1061 in U3, B1062 in U4 (others read it and run it with `-g`) |
| `app/src/main/menu.ts`, `app/src/main/window.ts`, new `app/src/main/zoom.ts`, `app/src/main/platform/settings.ts` and the settings type, `app/src/preload/index.ts` (if a channel is needed), `app/test/ipc-contract.test.ts`, `app/test/main-menu.test.ts`, `app/test/main-settings.test.ts`, `components/settings-catalogue.ts` (its lines), `themes/LooksSection.tsx` | B1051 (U0); `LooksSection.tsx` then B1052 in U1 for its messages |
| `app/src/renderer/src/styles.css`, `themes/contrast.ts`, `themes/built-in.ts`, `themes/apply.ts`, `components/ui/Button.tsx`, `components/ui/Tip.tsx`, `components/ui/MoreOptions.tsx` (classes only), `components/home/gallery/card-style.ts`, new `app/test/ui/type-floor.test.ts`, `app/test/themes/` | B1052 (U1); `card-style.ts` then B1055 (U2) |
| The sweep of `text-[9px]` to `text-[11px]` and of bare `outline-none` across `app/src/renderer/src/` (class strings only) | B1052 (U1), in every file but those B1053 and B1054 own |
| `showcase/flow-clips.ts` (the `look(...)` arguments only), `gamehub/catalogue-model.ts` (the looks only), `components/home/gallery/card-picture.ts`, `showcase/drawn-still.ts` (`composeStill`'s cube mode), new `app/test/ui/card-pictures-unique.test.ts`, new `tools/card-sheet/` | B1053 (U1) |
| new `components/ui/PageColumn.tsx`, new `components/ui/layout.ts`, new `components/ui/CardGrid.tsx`, new `app/test/ui/layout.test.ts` | B1054 (U1) |
| `components/home/Home.tsx`, `gallery/HomeGallery.tsx`, `gallery/Rail.tsx`, `gallery/gallery-model.ts`, `gallery/card-style.ts`, `showcase/ShowcaseCard.tsx`, `showcase/ShowcaseGallery.tsx`, `ideas/IdeaCard.tsx`, `ideas/IdeaList.tsx`, `ideas/idea-seeds.ts`, `components/home/MoreIdeas.tsx`, `YourMods.tsx`, `YourModpacks.tsx`, `MakeTiles.tsx`, `MyThings.tsx`, `PluginRows.tsx`, `app/e2e/home-gallery-path.spec.ts`, `home-ideas-path.spec.ts`, `showcase-path.spec.ts`, `app/test/components/Home.test.tsx`, `app/test/components/home/`, `app/test/components/showcase/` | B1055 (U2); `Home.tsx` (the hero only), `showcase/home-live.ts`, `showcase-path.spec.ts` and `Home.test.tsx` then B1059 (U3) |
| `gamehub/Catalogue.tsx`, `gamehub/catalogue-model.ts` (but the looks), `gamehub/GameHub.tsx`, `gamehub/tabs/` (layout classes), `app/e2e/game-hub-path.spec.ts`, `game-types-path.spec.ts`, `game-types-2-path.spec.ts`, `game-types-3-path.spec.ts` (only where a visible text they read changes) | B1056 (U2) |
| `components/NewProjectDialog.tsx`, `ExamplesDialog.tsx`, `NewElementDialog.tsx`, `components/creator/`, `components/wizard/`, `app/e2e/library-path.spec.ts`, `creator-path.spec.ts` (as above) | B1057 (U2) |
| `components/SettingsDialog.tsx`, `components/ui/DialogContent.tsx`, `ElementSidebar.tsx`, `EditorArea.tsx`, `RightDock.tsx`, `ProblemsPanel.tsx`, `ThingsToFix.tsx`, `studios/section-why.ts` and the Studio section frame the audit names (finalised at the fold), `app/e2e/settings-over-dialog-path.spec.ts` | B1058 (U2) |
| new `components/home/gallery/HeroStage.tsx`, `gallery/HeroPicture.tsx` (removed), `gallery/LearnRow.tsx`, `showcase/home-live.ts` | B1059 (U3) |
| `components/Toolbar.tsx`, `components/StatusBar.tsx`, `search/` (the panel's classes), `tryit/TryItView.tsx` (layout classes of the chrome only, not the scene), `app/e2e/toolbar-path.spec.ts`, `tryit-path.spec.ts` (as above) | B1060 (U3) |
| `studios/world-designer/` (layout classes only), the Modpack Studio's view (path named at the fold), every other file the audit lists and section 4 does not give to U2 | B1061 (U3) |
| `docs/guide/`, `docs/site/.vitepress/config.ts`, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` and the pins (only if a label the prompt names changed), `app/e2e/fixtures.ts`, `app/e2e/readme-shots.spec.ts`, `docs/images/` | B1062 (U4) |

Merge order inside a wave: B1052 before B1053 and B1054 when two touch one test helper (none planned); B1055 before B1056 (`card-style.ts` is read by the Catalogue).

## 5. The briefs

### B1050 The audit: every main screen, screenshot and measured (wave U0; Opus, medium)

- **Purpose:** cover "all the UI" (ADR 0143 D15): pictures of every main screen at three sizes and both looks, the D14 checks run on each, and a list of concrete problems with the decision each breaks and the brief that fixes it.
- **Read first:** ADR 0143; `app/e2e/readme-shots.spec.ts` (gating, SwiftShader, saving); `app/e2e/home-gallery-path.spec.ts` (`sizeWindow`, `checkLayout`); `app/e2e/fixtures.ts` (`launchApp`, `newProjectInFolder`, `openCreator`, `toolbarMenu`; read only); `docs/ONE-MODE-AUDIT.md` (the shape of an audit file).
- **Owner files:** new `app/e2e/ui-shots.spec.ts`, new `app/e2e/ui-checks.ts`, `app/e2e/playwright.config.ts` (ignore `ui-shots` unless `UI_SHOTS` is set, as `readme-shots` is), new `docs/reference/ui-polish/` (`AUDIT.md`, `before/`, `checks-before.json`). No product file.
- **Scope:**
  - `ui-checks.ts`: a function run in the page (`page.evaluate`) that returns, for the visible document: every text node under 12 px computed; every text node whose colour against the nearest opaque ancestor background is under 4.5:1 (3:1 for 18 px or 14 px bold and up; text over an `img` or `canvas` counted as "over a picture" unless a scrim ancestor is opaque); every focusable element that shows no outline, box shadow or border change on `:focus-visible` (Tab through the page, read the computed style); the page's horizontal overflow; buttons and links under 24 by 24; on Home, cards whose box is cut by their row's box. It returns counts and up to 20 examples each (selector, text, size, ratio). Usable from any spec.
  - `ui-shots.spec.ts` (gated by `UI_SHOTS=<folder>`; sizes from `UI_SHOTS_SIZES`, default `1366x768,1920x1080,2560x1440`; looks from `UI_SHOTS_LOOKS`, default `dark,light`; args `--use-angle=swiftshader --enable-unsafe-swiftshader --force-device-scale-factor=1`; no Minecraft folder): one test per screen, named by a stable screen id so later briefs run `-g <id>`. Screens: `home-top`, `home-rows` (each group row and More ideas), `home-show-all`, `home-with-mod` (a project from `fixtures/sample-mod` or a starter), `new-project`, `examples`, `creator` (a flow's questions and its Live tab), `add-element`, `studio-block`, `studio-item`, `studio-mob`, `studio-recipe`, `studio-rules`, `studio-function`, `studio-structure`, `tryit` (Grid ground, the tools open), `settings-<page>` (every page, Looks included), `game-picker` and `game-<tab>` (every Game and map Studio tab, with a game made from a starter), `world-designer`, `modpacks`, `search` (the panel with results for "sword"), `ai-panel` (no key), `things-to-fix`, `problems`, and the dialogs Export as a Paper plugin and Play with friends. Each test saves `<folder>/<id>-<w>x<h>-<look>.png` and appends the checks' result to `<folder>/checks.json`.
  - Run it at the base commit: `UI_SHOTS="$PWD/../docs/reference/ui-polish/before" xvfb-run -a -s "-screen 0 2560x1440x24" pnpm exec playwright test -c e2e/playwright.config.ts ui-shots` from `app/` after `pnpm --filter @msm/app build`. Commit the 1,920 and 2,560 pictures optimised (section 3) and `checks-before.json`; keep the 1,366 set out of git (described in `AUDIT.md`, regenerable). Keep `before/` under 25 MB.
  - `AUDIT.md`: one table per screen: problem, picture file, measure (size, ratio, pixels), the ADR 0143 decision it breaks (D1 to D13, or "new: <short>" when no decision covers it), severity (blocks use, hard to read, looks unfinished, polish), and the proposed brief (B1052 to B1061). Then a summary: the checks' totals per screen, the ten worst problems, problems no decision covers (for the orchestrator to decide), and a proposed owner-file list for B1058, B1060 and B1061.
- **Live view:** none.
- **Exit criteria:** every screen above shot at both committed sizes in both looks (a screen that cannot be reached without the Minecraft folder or a key says so in `AUDIT.md`); `checks-before.json` has every screen; `AUDIT.md` lists at least the problems of ADR 0143 C1 to C12 that its screens show plus every failure of the checks; `pnpm lint`, `pnpm typecheck`; the normal e2e run unchanged (the spec is ignored without `UI_SHOTS`); no product file changed; `app/out` and Playwright outputs deleted.
- **Out of scope:** fixing anything; editing ADR 0143 or this plan.

### B1051 Size of everything (wave U0; Opus, medium)

- **Purpose:** ADR 0143 D11: a zoom the user can set, with an automatic default for large windows.
- **Read first:** ADR 0143 D11; `app/CLAUDE.md` (IPC rules, settings); `app/src/main/menu.ts`, `window.ts`, `platform/settings.ts`; `themes/LooksSection.tsx`; `components/settings-catalogue.ts`; `shortcuts.ts`.
- **Owner files:** section 4's B1051 row.
- **Scope:** a setting `looks.size` (`'auto' | 90 | 100 | 110 | 125 | 150`, default `'auto'`; the settings file's own shape, verify at implementation) applied in main by `webContents.setZoomFactor` (`zoom.ts`: `zoomFor(setting, contentWidthDip)` pure and tested: auto is 1.0 under 2,200, 1.1 from 2,200, 1.25 from 3,000; re-applied on `resize`, `move` to another display and `did-finish-load`); View > **Bigger** (CmdOrCtrl+=, and CmdOrCtrl+Plus), **Smaller** (CmdOrCtrl+-), **Normal size** (CmdOrCtrl+0) stepping through 90 to 150 and storing the result (Normal size stores `'auto'`); Settings > Looks > **Size of everything** with the six choices and one sentence ("Makes all text and pictures bigger or smaller. Automatic makes them a little bigger on very wide windows."); search words in `settings-catalogue.ts`. Check the accelerators against `shortcuts.ts` and Monaco's default bindings and report any clash. e2e: none of the existing specs may change size (they run under 2,200 px); add a unit test for `zoomFor` and the menu items, and a Looks test for the choice.
- **Live view:** the whole window (the change shows at once).
- **Exit criteria:** section 3's, with `smoke`, `settings-over-dialog-path` and `one-mode-path` green; screenshots of Settings > Looks and of Home at 2,560 by 1,440 at Automatic and at 100 %; first paint at most +500 (the Looks section's words are in its chunk; measure).
- **Out of scope:** any layout change; the type scale (B1052).

### B1052 The type scale, tokens, contrast, buttons and focus (wave U1; Opus, medium)

- **Purpose:** ADR 0143 D3, D4, D7 (buttons), D10 (corners) and D12 (focus, forced colours, motion) as app-wide foundations.
- **Read first:** ADR 0143 C5, C6, C9, C11, D3, D4, D7, D10, D12, D13; ADR 0137 D2 `themes` and B848's notes; `styles.css`; `themes/`; `components/ui/Button.tsx`; the audit's lines for these decisions.
- **Owner files:** section 4's B1052 rows, `LooksSection.tsx` (messages for the new pairs), and the class-string sweep.
- **Scope:**
  - `styles.css` `@theme`: Tailwind's `--text-xs` to `--text-3xl` and their line heights set to the D3 scale; the derived tokens of D4 (`--color-border-strong`, `--color-surface-raised`, `--color-on-accent`, `--color-scrim`, `--color-focus`) as `color-mix(in oklab, ...)` of the eight, tuned so both built-in looks pass; radius tokens (6, 10, 14); `:focus-visible` with a 2-pixel offset; a `@media (forced-colors: active)` block for focus, edges and badges; a `@media (prefers-reduced-motion: reduce)` block that stops transforms and smooth scrolling app-wide.
  - `themes/contrast.ts`: the four new pairs of D4, light and dark, with their plain names for the refusal message; tests for each pair and for both built-in looks.
  - `Button.tsx`: `buttonClass` (default 32 px), `compactButtonClass` (28), `largeButtonClass` (40), `primaryButtonClass` and `secondaryButtonClass` moved here from `card-style.ts` (re-exported there so callers keep working), `iconButtonClass` at 28 by 28, `tabTriggerClass` at `text-base`; secondary edges `border-border-strong`.
  - The sweep: every `text-[9px]`, `text-[10px]`, `text-[11px]` (and rem equivalents) in `app/src/renderer/src/` to `text-xs`, except `tryit/hud/` and canvas drawing; every bare `outline-none`/`outline-hidden` given a `focus-visible:` ring; `uppercase tracking-*` on labels removed (sentence case).
  - `app/test/ui/type-floor.test.ts`: fails on a text size under 12 px or a bare outline removal in a renderer class string, with the allow-list of D3.
  - Run `ui-shots.spec.ts` on every screen after the change and add the after pictures and `checks-after-B1052.json`; list every screen where text now wraps, clips or overflows (the notes; U2 and U3 fix them by owner).
- **Live view:** every screen.
- **Exit criteria:** section 3's; the type-floor and contrast tests green; the checks' "text under 12 px" count zero outside the allow-list on every screen; contrast failures from token colours zero; before and after pictures of `home-top`, `studio-block`, `settings-looks`, `game-picker` in both looks; all e2e specs that read sizes or card heights (at least `home-gallery-path`, `home-ideas-path`) green or the measured constant updated in `card-style.ts` with the reason in the notes.
- **Out of scope:** layout and widths (B1054, U2); pictures (B1053).

### B1053 Card pictures: distinct, blocks as cubes, the contact sheet (wave U1; Opus, medium)

- **Purpose:** ADR 0143 D8 (P1 to P6) for Home, the Catalogue and New project.
- **Read first:** ADR 0143 C8 and D8; ADR 0141 D2, D3, D8; ADR 0135 D5; `showcase/flow-clips.ts`, `gamehub/catalogue-model.ts`, `gallery/card-picture.ts`, `showcase/drawn-still.ts`; `tools/art-quality/` (how a contact sheet is drawn in node); `packages/plugins/library/src/art/` (`ART_RECIPE_INFO`, `artRecipeInfo`, `artLookPng`; read only).
- **Owner files:** section 4's B1053 row.
- **Scope:**
  - `tools/card-sheet/` (`node tools/card-sheet/index.ts --out <file>`): draws every Home card's still (flow cards and starters, Learn, the hero's five), every Catalogue card and every New project starter at 240 by 150 into one labelled contact sheet PNG, with each card's lead slot and colours under it, and prints the P2 and P3 breaches. Write `docs/reference/ui-polish/card-pictures-before.png` and `-after.png`.
  - The looks in `FLOW_CARDS` and `catalogue-model.ts` changed so P1, P2 and P5 hold: each card's lead slot names what it makes, with companions where two flows make the same kind of thing (Resource pack, Data pack, Resource and data pack; Status effect and Potion; Crop and Plants that grow; Lifesteal and Open the Game and map Studio; Bed Wars-style and TNT run; the Catalogue's four flags). Only slots Blockloom draws.
  - `card-picture.ts`: P2's run-time fallback (a card whose example's pictures equal another visible card's uses its look), and P4's cube mode for a block-face lead in `composeStill` (three faces, 100, 80 and 64 %, whole-pixel scaling, `pixelated`).
  - `app/test/ui/card-pictures-unique.test.ts`: P2, P3 and P5 over the same sets as the sheet, in node.
- **Live view:** the cards themselves (stills redraw when the engine changes).
- **Exit criteria:** section 3's; the uniqueness test green and biting (it fails when two looks are made equal); both contact sheets committed (each under 3 MB); before and after pictures of `home-rows` and `game-picker`; `showcase-path` and `home-gallery-path` green; first paint at most +500 (the looks table is first-paint data: report its size before and after).
- **Out of scope:** drawing pictures by hand; editing `vendor/blockloom-core/`; the Showcase's clips; More ideas' composed pictures (already varied, ADR 0129 D3) unless the sheet shows a breach.

### B1054 The page column and the whole-card grid (wave U1; Opus, medium; new files only)

- **Purpose:** ADR 0143 D1 and D2 as reusable parts, before any screen uses them.
- **Read first:** ADR 0143 D1, D2, D5, D10; `card-style.ts`; `ideas/idea-seeds.ts` (how More ideas places cards by the constants); `HomeGallery.tsx` `onCardArrows`.
- **Owner files:** section 4's B1054 row.
- **Scope:** `layout.ts` (`columnFor(windowWidth)`: gutter, card count 2 to 10, column width, by D1's formula, pure); `PageColumn.tsx` (a `ResizeObserver` on its parent, `--page-column` and `--page-cards` as CSS variables for its children, the gutter, centring, `max-w-[72ch]` for its `Prose` child); `CardGrid.tsx` (`rows: 1 | 'all'`, whole cards only, the arrow-key handling of `onCardArrows` moved here unchanged and re-exported, `role="list"`, no horizontal scroll). Tests: the column at 900, 1,280, 1,366, 1,920, 2,560 and 3,840 CSS px; a one-row grid never renders a card past `--page-cards`; arrow keys.
- **Live view:** none (parts).
- **Exit criteria:** section 3's (no screen changes, so no screenshots); first paint at most +500 (the parts are on Home's first screen once B1055 uses them: keep them small).
- **Out of scope:** using them on a screen.

### B1055 Home: the column, rows, cards and badges (wave U2; Opus, medium)

- **Purpose:** ADR 0143 D1, D2, D5, D7 (badges) and D10 on Home with and without a mod, the Showcase cards, More ideas and Your mods.
- **Read first:** ADR 0143; ADR 0129 D1 and D5; ADR 0118 (the Preview tag, one clip); the audit's Home lines; B1052's, B1053's and B1054's notes.
- **Owner files:** section 4's B1055 row.
- **Scope:** Home's content in `PageColumn`; every group row a one-row `CardGrid` (no rails, no sideways scrollbars; `Rail.tsx` removed or reduced to the grid); **Show all N** at the column's right edge on the heading's baseline; the card anatomy of D5 (kicker only in Featured and its Show all, naming the card's own group; title `text-lg` two lines; sentence `text-sm`; actions default size); badges of D7 on `ShowcaseCard` and gallery cards with clips; `STORE_CARD_HEIGHT` re-measured and `idea-seeds.ts` kept in step; Home with a mod (Make tiles, My things) in the same column; spacing of D10. Update `home-gallery-path` (`checkLayout` at 900, 1,280, 1,920 and 2,560: no sideways overflow, no cut card, the heights) and the Home unit tests.
- **Live view:** Home itself; the Showcase's one clip as before.
- **Exit criteria:** section 3's, with `home-gallery-path`, `home-ideas-path`, `showcase-path`, `recent-path`, `modpack-studio-path` and `surprise-path` green; the checks zero on `home-top`, `home-rows`, `home-show-all`, `home-with-mod`; before and after pictures of those four.
- **Out of scope:** the hero and Learn (B1059); pictures (B1053).

### B1056 The Game and map Studio (wave U2; Opus, medium)

- **Purpose:** ADR 0143 D9 and the audit's lines for the Studio's tabs.
- **Read first:** ADR 0143 C10, D5, D9; ADR 0132 (the picker's purpose); `gamehub/`; the audit's Game and map Studio lines.
- **Owner files:** section 4's B1056 row.
- **Scope:** the picker and **More to start from** in `PageColumn` with `CardGrid rows="all"`; the facts line (kind and players as text, the test ids on its parts); **Plays without mods** once in each section's sentence and **Needs MSM's mod** on the exceptions; the page heading at `text-2xl`, the tabs at `text-base` with 28-pixel targets; each tab's layout fixed where the audit says (finalised at the fold).
- **Live view:** the Studio's own (Try it plays a round, as before).
- **Exit criteria:** section 3's, with `game-hub-path`, `game-types-path`, `game-types-2-path`, `game-types-3-path`, `games-path`, `game-story-path`, `main-lobby-path`, `command-blocks-path` and `redstone-showroom-path` green; checks zero on `game-picker` and every `game-<tab>`; before and after pictures of them.
- **Out of scope:** the game types' behaviour, the hub's model, the pictures (B1053).

### B1057 New project, Examples, the Creator and Add element (wave U2; Opus, medium)

- **Purpose:** the card anatomy (D5), the type scale's fixes and the audit's lines on the dialogs that list things to make.
- **Read first:** ADR 0143; ADR 0020 and ADR 0129 (what these dialogs show); the audit's lines.
- **Owner files:** section 4's B1057 row (finalised at the fold).
- **Scope:** as the audit lists for `new-project`, `examples`, `creator` and `add-element`: cards by D5, dialogs sized to the column at large windows (a dialog no wider than 1,200 px, no narrower than its content's minimum), lists at the type scale, the Creator's question forms at `text-base` with 32-pixel controls, focus order and visible focus.
- **Exit criteria:** section 3's, with `library-path`, `creator-path`, `blocks-items-path` and `golden-path` green; checks zero on those four screens; before and after pictures.
- **Out of scope:** the flows' questions and their words.

### B1058 Settings, dialogs, the Studios' shell and lists (wave U2; Opus, medium)

- **Purpose:** the audit's lines on Settings, `DialogContent`, the element list, the Studio section frame (**More options**, New here?, Where it goes), the preview panel's frame, Problems and Things to fix.
- **Owner files:** section 4's B1058 row (finalised at the fold), and `ui-shots.spec.ts` in U2.
- **Scope:** as the audit lists; the rules of D3, D4, D7, D10 and D12 applied to those frames so every Studio inherits them without its own files changing.
- **Exit criteria:** section 3's, with `settings-over-dialog-path`, `one-mode-path`, `plugins-app-path`, `entities-path`, `rules-path` and `datapack-path` green; checks zero on `settings-*`, `studio-*`, `problems`, `things-to-fix`; before and after pictures.
- **Out of scope:** Studio content and fields.

### B1059 The hero's stage and the Learn row (wave U3; Opus, medium)

- **Purpose:** ADR 0143 D6 and the Learn part of D5.
- **Read first:** ADR 0143 C3, C4, D6; ADR 0118 in full (the one-clip rule, stills, reduced motion, no WebGL, `Play showcase clips`); `showcase/home-live.ts`, `ClipView.tsx`, `ShowcaseGallery.tsx`, `drawn-still.ts`; B1055's notes.
- **Owner files:** section 4's B1059 row, and in `Home.tsx` the hero only.
- **Scope:** `HeroStage.tsx` (lazy): the stage at 16:9 as wide as half the column, the Featured clip with its caption, title and **Make this**, five thumbnails that switch it (a `tablist` with arrow keys), the 12-second turn paused on pointer or focus, the clip arbitration of `home-live.ts` with the stage as the lowest-priority spot, the still rules of D6; the hero's words at the Display and Body sizes and the three large buttons; below 1,000 px the stage under the words. `LearnRow.tsx`: two horizontal cards (a 160 by 100 picture of what the guide or the showroom makes, drawn from its library example's still; words; the action) filling the column in two halves, no arbitrary colours. `HeroPicture.tsx` removed.
- **Live view:** the stage is one.
- **Exit criteria:** section 3's, with `showcase-path` (the one-clip rule with the stage: hover a card, the stage stills; leave, it plays; reduced motion: no timer, no clip), `home-gallery-path` and `redstone-showroom-path` green; first paint at most +500 (the stage lazy); the clip's first frame on the stage within ADR 0118's measured times on SwiftShader (report them); before and after pictures of `home-top` at both sizes and with reduced motion.
- **Out of scope:** new clips; the Showcase's card list.

### B1060 The toolbar, the status bar, search and Try it's chrome (wave U3; Opus, medium)

- **Purpose:** the audit's lines on the toolbar (one row, ADR 0130), the status bar, the search panel and Try it's frame (its strip "Preview, not the real game.", its tool and ground pickers; not the scene).
- **Owner files:** section 4's B1060 row (finalised at the fold).
- **Exit criteria:** section 3's, with `toolbar-path`, `search-path`, `search-keyboard-path`, `tryit-path` and `play-path` green; checks zero on `search`, `tryit` and every screen's toolbar; before and after pictures.
- **Out of scope:** Try it's scene, HUD (Minecraft's GUI scale) and behaviour.

### B1061 The World designer, the Modpack Studio and the rest of the audit (wave U3; Opus, medium)

- **Purpose:** every audit line no other brief owns, so the audit closes with no open line.
- **Owner files:** section 4's B1061 row (finalised at the fold), and `ui-shots.spec.ts` in U3.
- **Exit criteria:** section 3's, with `world-designer-path`, `world-designer-2-path`, `modpack-studio-path`, `paper-path` and `local-server-path` green; checks zero on every screen of the audit or each remaining line listed with a reason; a full `ui-shots` run at both sizes and looks into `docs/reference/ui-polish/after/` and `checks-after.json`.
- **Out of scope:** the World designer's map and controls' behaviour.

### B1062 e2e sweep, guide, search words, README pictures, changelog lines (wave U4; Opus for e2e, Sonnet for the guide)

- **Scope:** the full e2e suite green (fix only selectors broken by the batch, never loosen an assertion); `docs/guide/` pages that name Home's parts, the hero, the Learn row, **Plays without mods**, Settings > Looks > **Size of everything** and View > **Bigger**, **Smaller**, **Normal size** (`showcase.md`, `first-mod.md`, `game-studio.md`, `looks.md`, `more-options.md`, `getting-started.md`, `README.md` where they apply); golden queries for **Size of everything** and the three menu items; the AI helper prompt only where a label it names changed (with the pins); `readme-shots` re-run into `docs/images/`; CHANGELOG lines under `[Unreleased]` in the notes.
- **Exit criteria:** section 3's and the full `pnpm --filter @msm/app e2e`; the search golden rate not lower than before.

### B1063 Close (wave U5; main session)

- ADR 0143 to Accepted with findings (the audit's outcome, the checks before and after, the measured first paint, the user's vetoes), DESIGN §8 "Visual system" updated, ROADMAP ticked, HANDOFF, CHANGELOG, a release on the user's standing word; this plan deleted with its notes moved into the ADR.

## 6. Reserves

- **B1064 Light look tuned** (Opus, medium): only if the audit's light-look checks show more than the tokens fix.
- **B1065 Density for small windows** (Opus, medium): 1,366 by 768 and smaller, if the audit shows screens that do not fit.
- **B1066 Plugin theme gallery in Looks** (Opus, medium): previews of the built-in and plugin looks with the contrast result; only on the user's word.
- **B1067** to **B1069** free (vetoes after a wave, or audit lines the fold could not place).

## 7. What this plan does not change

Behaviour, labels (but those listed for the guide), test ids, project files, the format, the plugin API (`ThemeColours` stays eight colours), the Showcase's clips and their one-clip rule, Try it's scene and HUD, the live views' content, Blockloom (`vendor/blockloom-core/` untouched).

## 8. Notes from implementation

(Filled by the main session from each brief's "Notes for the plan".)
