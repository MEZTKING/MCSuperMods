# Block picture quality: plan and briefs

Orchestrator (Fable), 2026-12-06, against the code at commit `6d15a0c2` (1.5.21). Brief ids **B940 to B949**, reserves **B950 to B959** (free in `docs`, `packages`, `app` and `engine-mod` on this day). Draft decision: [ADR 0140](adr/0140-block-picture-taste-loop-and-quality-report.md), Proposed. No spike: the facts are in the repository (the vendored core, the adapters, the Draw dialog), and the first brief of the report is itself the measurement. Wave Q1 can start at once.

The user's words (2026-12-06): "how can we improve the texture models, so far its not great". Their choice of how: **(1) a pick-the-best loop** in the Draw dialog with the picks kept as their own style and **Match my picture**, and **(2) a quality report sheet** with measured checks, goldens and thresholds, and a list for Blockloom upstream. No AI, no network.

## 1. What was checked, and what is true

| # | Subject | Verified in | Finding |
|---|---|---|---|
| Q-C1 | Blockloom core | `vendor/blockloom-core/` (`index.d.ts`, `engine.js`, `data.js`, `golden.json`, `README.md`), `vendor/README.md`, ADR 0135 | `@blockloom/core` 1.1.0, engine 1.0.0, tag `core-v1.1.0`, MIT, vendored unchanged and updated only by tag. Rule engine: 89 materials in 9 families (`MATERIALS`, `MATERIAL_GROUPS`), 11 modifiers, colour words, `parsePrompt`, `generate(options)` returning RGBA and a `ResolvedRecipe`. Knobs: `seed`, `size`, `face`, `finish` (`FINISH_CONFIG`: grain, depth, dither, clutter), `grain`, `contrast`, `hue`, `modifiers`, `accent`, `promptColor`; `tint` gives black pixels in 1.1.0. One tint only; no palette input. |
| Q-C2 | MSM's adapters | `packages/plugins/library/src/art/blockloom/style.ts` (281 lines), `index.ts` | 15 recipes (`BLOCKLOOM_RECIPE_IDS`), `blockloomOptions(look)`, `colourTint`, `nearestOre`, `blockloomDrawing`, `blockloomPictureNote` (the `tEXt` note), the style setting and `blockPictureCacheKey`. |
| Q-C3 | Classic | `packages/plugins/library/src/art/` (`generator.ts`, `ramp.ts`, `palette.ts`, `noise.ts`, `materials.ts`, `rules.ts` with `checkArtRules`, `info.ts` with `ART_RECIPE_INFO`, `artpng.ts`), ADR 0092 | 101 recipes; hue shift 12; detail smooth, normal, rough; byte-stable PNGs; goldens in `packages/plugins/library/test/fixtures/art/`. |
| Q-C4 | The sheet today | `docs/reference/art/README.md`, `docs/reference/art/sheet.png`; `UPDATE_ART_SHEET=1 pnpm --filter @msm/plugin-library test` | Classic only, four theme colours, seed 0, no numbers. Blockloom has no sheet. |
| Q-C5 | The Draw dialog | `app/src/renderer/src/components/art/draw-model.ts` (`VARIATIONS_PER_PAGE = 6`, pure), `DrawPictureDialog.tsx` (lazy chunk), `DrawButton.tsx`; e2e `app/e2e/art-path.spec.ts` | Six variations, New looks, one pick, Describe it, More options with the block picture style. |
| Q-C6 | Preferences | `app/src/renderer/src/store/preferences.ts` (`msm.preferences.v1`, `blockStyle`), `app/src/main/platform/settings.ts`, `app/src/shared/platform.ts` | Renderer preferences live in localStorage; main has a settings module and the IPC pattern for files under `<msmHome>`. |
| Q-C7 | Tests and tools | `packages/plugins/library/test/art-blockloom.test.ts` (the core's 20 golden cases), `art-rules.test.ts`, `tools/package.json` (depends on `@msm/plugin-library`) | A tool under `tools/` can import the library and run with `node tools/<name>/index.ts`. |

## 2. Decisions

[ADR 0140](adr/0140-block-picture-taste-loop-and-quality-report.md) D1 to D13, in short: Blockloom unchanged (D1); eight variants: one as described, four near my style, three something different (D2); **I like this** and **More like these** (D3); My style kept by main in `<msmHome>/art/my-style.json`, Settings > Pictures > My style, shareable as `.msmstyle.json`, never in a project (D4); per-family centre and spread of knobs and a palette lean (D5); **Match my picture** by lightness-ranked palette mapping in MSM's code (D6); the PNG notes (D7); the style only in the Draw dialog (D8); the report tool, the checks, goldens and thresholds (D9 to D11); the upstream list and MSM's own fixes (D12); budgets (D13).

Vetoable defaults to tell the user at the close: the style is the user's, not the project's (D4); flows, examples and the AI helper do not use it (D8); MSM does not post-process Blockloom's pixels except for Match my picture (D12).

## 3. Rules for every brief below

- Never edit `vendor/blockloom-core/`; anything that needs it goes to `docs/reference/blockloom-upstream.md` with evidence (recipe, numbers, a crop).
- `@msm/plugin-library` keeps depending only on `@msm/plugin-api`, `@msm/schemas` and `@blockloom/core` (`tools/check-deps`); never reads a Minecraft file (ADR 0092 D12).
- Pure and deterministic: no `Math.random`, no clock; the same inputs give the same bytes (ADR 0092 D11).
- Existing goldens change only where a brief says so; Classic keeps its bytes.
- The Draw dialog stays a lazy chunk; first paint unchanged; each app brief reports `node tools/check-size/index.ts` from an empty `app/out`.
- The findable rule: every new control has search words.
- British English, no emojis, TypeScript strict; Biome; commits authored as the user, no trailer lines.

## 4. Order

| Wave | Briefs, in parallel | Needs |
|---|---|---|
| Q1 | B940, B942 | |
| Q2 | B941, B943, B946 | B940 (B941), B942 (B943, B946) |
| Q3 | B944, B945, B947 | B941 (B944, B945), B943 and B946 (B947) |
| Q4 | B948 | Q3 |
| Q5 | B949 (main session) | Q4 |

Owner files never overlap inside a wave: B940 `art/quality/`, B942 `art/taste/`; B941 `tools/art-quality/` and the test fixtures, B943 `art/artpng.ts` and `art/blockloom/style.ts`, B946 the app's main, preload, shared and Settings files; B944 docs only, B945 Classic recipes and `art/blockloom/style.ts`'s choices (after B943), B947 `components/art/`. B948 never runs beside the World designer's B929 (shared `CHANGELOG.md`, search golden queries, guide index).

## 5. The briefs

### B940 The checks (wave Q1; Opus, medium)

- **Purpose:** ADR 0140 D10 as pure functions.
- **Owner files:** new `packages/plugins/library/src/art/quality/` (`index.ts`, `colours.ts` (colour count, OKLab conversion reusing `art/colour.ts`), `values.ts` (lightness levels, largest gap, spread), `seam.ts` (seam score), `speckle.ts`, `coherence.ts` (top and side), `tint.ts` (tint fidelity)), exported from the library's art index under `quality` only for tools and tests (not imported by the app); new `packages/plugins/library/test/art-quality-checks.test.ts` with synthetic pictures proving each check both ways (a checkerboard is all speckle, a flat face has one colour, a picture shifted by half its width with a hard edge has a bad seam, a wrapped noise tile a good one).
- **Out of scope:** drawing recipes, thresholds, the tool.
- **Exit criteria:** every check proven both ways; each check under 0.2 ms on a 16 by 16 picture (median of 100); `pnpm --filter @msm/plugin-library test`, typecheck, lint; `tools/check-deps` green.
- **Added at B940's merge:** clear pixels count as absent (cut-outs are not punished); seam and speckle wrap round the edges, so for item pictures B941 reads colours and values only; the speckle distance (OKLab 0.08) and grey chroma (0.02) are parameters, not thresholds; `measureFace` runs the four single-face checks; no picture-to-picture distance yet (B942: `coherenceCheck(a, b)` plus `measureFace` differences); the checks reach the root as `minecraftArt.quality`, so B947 or B949 confirm with check-size that the app's bundle drops them. Timings 0.02 to 0.065 ms each.

### B942 The style model and Match my picture (wave Q1; Opus, high)

- **Purpose:** ADR 0140 D2, D3, D5, D6 as pure functions.
- **Owner files:** new `packages/plugins/library/src/art/taste/` (`types.ts`: `ArtStyle` (schema `msm.art-style` version 1: picks per family, pinned looks, palette lean, saved palettes), `ArtPick`, `ArtKnobs` (Blockloom and Classic), `ArtFamily`; `parse.ts`: `parseArtStyle` (validates a file, refuses with plain problems), `serialise.ts` (sorted keys, 2-space); `variants.ts`: `drawVariants(look, style, page)` returning eight knob sets in the order of D2; `learn.ts`: `addPick`, `removePick`, `familyOf(recipe)`; `palette.ts`: `paletteFromPicture(rgba, width, height, max = 8)` (median cut in OKLab, opaque pixels only), `applyPalette(rgba, palette)` (lightness rank, hard alpha kept)), exported from the library; new `packages/plugins/library/test/art-taste.test.ts`.
- **Out of scope:** drawing the variants into PNGs inside the dialog (B947), the notes (B943), storage (B946).
- **Exit criteria:** the same inputs give the same eight knob sets; with an empty style the four "near" variants are spread around the look's own knobs; after ten picks of one finish at least three of the four "near" variants use it and the three "different" ones do not all; no two of eight variants of one look are closer than a set distance measured with B940's checks once B940 merges (until then by knob distance; say which); `parseArtStyle` refuses a bad file with a sentence and keeps unknown fields of a newer minor version; `applyPalette` keeps alpha exactly and maps the darkest shade to the darkest colour; eight variants drawn through `blockloomDrawing` in under 40 ms on the cloud machine; library tests, typecheck, lint.
- **Added at B942's merge:** the spread was measured by knob distance (seed left out; minimum 0.06) because B940 had not merged: re-measure with B940's checks (B941 or B945). For B943: put the knobs into `options.recipe` whenever `blockloomOptions` returns a recipe object (the core reads those fields first; a deepslate ore's top-level `modifiers` would be ignored); MSM's seed + 1 is Blockloom's seed; the test's `drawKnobs` shows the merge. For B946 and B947: store with `parseArtStyle`/`serialiseArtStyle`, `pickCount` for Settings, record the drawn variant's palette with `addPick` (`paletteFromPicture`), labels in `ART_VARIANT_ROLE_LABELS` and `ART_FAMILY_LABELS`. The palette lean is derived on every read; hue on coloured looks turns the user's colour (near up to 12 degrees, different 30 to 60; `HUE.away`/`HUE.far` if too wild). Eight variants drawn in 5.5 ms.

### B941 The report tool, goldens and thresholds (wave Q2; Opus, high)

- **Purpose:** ADR 0140 D9 and D11.
- **Owner files:** new `tools/art-quality/` (`index.ts`: `node tools/art-quality/index.ts [--out <dir>] [--only blockloom|classic] [--recipe <id>]`; `sheet.ts` (contact sheets at 4x with labels drawn by MSM's own pixel font or none; Classic and Blockloom side by side per recipe; the 89 materials on side and top in three finishes), `report.ts` (`report.md`: the worst ten per check, everything past a threshold, what moved since the goldens), `README.md`), `tools/vitest.config.ts` only if the tool gets its own test (`tools/art-quality/art-quality.test.ts`), new `packages/plugins/library/test/fixtures/art-quality/metrics.json` and `thresholds.json`, new `packages/plugins/library/test/art-quality.test.ts` (fails past a threshold or worse than the golden by more than the tolerance; `UPDATE_GOLDENS=1`), new `docs/reference/art/quality/README.md` (how to read and regenerate the sheets; the first sheets and `report.md` committed there by this brief, PNGs under 2 MB in total).
- **Thresholds:** set from the first run by family and check at the worst value of the recipes the orchestrator accepts by eye on the sheet; the brief proposes them in its report, the review sets them.
- **Out of scope:** changing any recipe (B945), the upstream list (B944).
- **Exit criteria:** the tool draws every recipe of both engines in under 60 s on the cloud machine; the test green on the committed goldens and failing on a deliberately worsened recipe in a scratch change (shown in the report, not committed); the existing `art-blockloom.test.ts` and Classic goldens unchanged; library and tools tests, typecheck, lint.
- **Added at B941's merge:** Blockloom only, at the user's word (Classic is removed everywhere): 549 cases in 7.6 to 9.7 s; 14 groups of bounds, two borrowed (`blockloom:plants` from `leaves`, `blockloom:earth` coherence from `grass_block`); 35 waivers, each naming its brief; the measure module sits in the library's `test/art-quality-measure.ts`, imported by the tool. Judged bad, for B945: bark (tinted `oak_log` side goes flat), leaves (`leaves_cutout` is one stray shape; use `leaves`), `grass_top` against `grass_side` (top tinted, side stays green). For B944: `leaves_cutout`, the four coppers (gradients of 38 to 100 colours, patina keeps its hue when tinted), the tinted `oak_log` side, the tinted `grass_block` side's dirt. Checks the set misses: an opaque share for tiling faces (`leaves_cutout` shows 93 of 256 pixels) and a recipe-to-recipe distance (plain, stone, dirt, sand, grass_top and gravel look alike in the theme colours); deepslate ore's flecks barely show in Frost. Whoever fixes a recipe removes its waiver. The Classic removal retires `docs/reference/art/sheet.png` and `UPDATE_ART_SHEET`.

### B943 The PNG notes (wave Q2; Opus, medium)

- **Purpose:** ADR 0140 D7.
- **Owner files:** `packages/plugins/library/src/art/artpng.ts` (the Classic `msm-art` note: recipe, seed, detail, hue shift, palette), `packages/plugins/library/src/art/blockloom/style.ts` (`blockloomPictureNote` gains `knobs` and `palette`; a look may carry knobs and a palette from B942's types and `blockloomOptions` honours them; `applyPalette` after the core for a look with a palette), a reader `readArtNote(png)` returning either note, tests in `packages/plugins/library/test/art-notes.test.ts`.
- **Out of scope:** the dialog, the style file.
- **Exit criteria:** a look without knobs or palette draws the same pixels as before (goldens unchanged); its PNG changes only where the note gained a field, and only for Blockloom pictures (say which goldens moved and update them in this brief); a picture drawn with knobs and a palette is redrawn byte for byte from its note alone; the old note is still read; library tests, typecheck, lint.
- **Added at B943's merge:** Blockloom notes only (the user removed Classic): a look's `knobs` and `palette` reach the core through `options.recipe`, `applyPalette` after it; the note gains the resolved knobs and the palette only when drawn with them, so no golden moved. For B947: draw each variant with `artVariantPng({ ...look, knobs, palette })`, read them back with `readArtNote`. B942's test helper `drawKnobs` can become `blockloomDrawing({ ...look, knobs })`. ADR 0140 D7: Classic notes are read only, never written; no MSM version ever wrote an `msm-art` note (Classic PNGs carry no text), so `readClassicNote` is only a safety net the Classic removal may drop. An older plain note of a deepslate ore redraws without its vein colour.

### B946 My style in the app: storage and Settings (wave Q2; Opus, medium)

- **Purpose:** ADR 0140 D4.
- **Owner files:** new `app/src/main/platform/art-style.ts` (read and write `<msmHome>/art/my-style.json` atomically, `parseArtStyle` on read, a broken file moved aside with a notice), `app/src/shared/platform.ts` (the `artStyle:*` channel types), `app/src/preload/` (the bridge), the main IPC registration file (name it in the report), new `app/src/renderer/src/components/art/use-my-style.ts` (the renderer hook the dialog will use), the Settings > Pictures section file (**My style**: on or off, the count, **Forget my style**, **Save my style as a file…**, **Use a style file…**), the settings search words, tests under `app/test/art-style/`.
- **Out of scope:** `draw-model.ts` and `DrawPictureDialog.tsx` (B947).
- **Exit criteria:** a style survives a restart; export then import gives the same file byte for byte; a hand-broken file does not crash the app and is reported; IPC channels follow `app/CLAUDE.md`'s rules (and its line for the new module is added); app tests, typecheck, lint; check-size reported.

### B944 The upstream list from the report (wave Q3; Sonnet, medium)

- **Purpose:** ADR 0140 D12, the Blockloom side.
- **Owner files:** `docs/reference/blockloom-upstream.md` (add the measured findings of B941's report under its existing headings: each with the material, face, finish, the numbers, a crop path under `docs/reference/art/quality/crops/` and the change asked for), the crops.
- **Exit criteria:** every Blockloom recipe past a threshold has an entry or a line saying why MSM fixes it itself (B945); no change outside docs.

### B945 What MSM can fix itself (wave Q3; Opus, medium)

- **Purpose:** ADR 0140 D12, MSM's side: the adapters' choices and Classic's recipes where the report shows a problem.
- **Owner files:** `packages/plugins/library/src/art/blockloom/style.ts` (material per recipe, finish, tint rules, `nearestOre`; no pixel post-processing), the Classic recipe files the report names, the goldens they move (`UPDATE_GOLDENS=1`), `packages/plugins/library/test/fixtures/art-quality/metrics.json` (the improved numbers), the `examples/` mirror and `fixtures/sample-mod` if their pictures move (ADR 0135 D7).
- **Out of scope:** `vendor/`, the dialog.
- **Exit criteria:** every change shows its check improving in the report and nothing else worsening past tolerance; the before and after sheets in the report; `checkArtRules` still green for Classic; library tests, typecheck, lint.

### B947 The Draw dialog: eight variants, picks and Match my picture (wave Q3; Opus, high)

- **Purpose:** ADR 0140 D2, D3, D6, D8 in the app.
- **Owner files:** `app/src/renderer/src/components/art/draw-model.ts` (eight variants for block pictures through `drawVariants`, six for the rest; picks), `DrawPictureDialog.tsx` (**I like this**, **Use this**, **More like these**, **Match my picture** (choose, drop, paste; the extracted colours shown as swatches, **Keep these colours in my style**), the near and different labels in plain words, **Draw again with my style** on a picture field's Draw button), `DrawButton.tsx`, the dialog's tests and `app/e2e/art-path.spec.ts` only where its count of six changes.
- **Out of scope:** storage (B946's hook is used as is), library code.
- **Exit criteria:** with My style off the dialog shows today's pictures for the first six seeds plus two more (block pictures), item pictures unchanged; a pick reaches the style file through B946's hook; Match my picture with a two-colour picture gives a two-colour drawing; eight variants appear within 100 ms of opening in the built app (measured under `xvfb-run`); the dialog chunk's size reported; first paint unchanged; app tests, typecheck, lint.

### B948 e2e, guide, search queries and changelog (wave Q4; Opus for e2e, Sonnet for the guide)

- **Owner files:** new `app/e2e/picture-style-path.spec.ts` (open Draw on a block, like three variants, More like these, Match my picture with a fixture PNG of the user's own kind (drawn by the test), Settings > My style shows the count, export and import); `docs/guide/pictures.md` (My style, Match my picture, eight variants), `docs/guide/README.md` if a heading is added; `app/test/search/golden-queries.json` (five queries); `CHANGELOG.md` `[Unreleased]`. No AI prompt lines (the budget is 84 characters from full; the helper does not use the style, D8).
- **Exit criteria:** e2e green twice under `xvfb-run -a`; search golden rate not lower; lint.

### B949 Close (wave Q5; main session)

ADR 0140 accepted with findings (each decision's outcome, the thresholds as set, what B945 improved with numbers, the upstream entries' count, budgets measured); `docs/DESIGN.md` a section at the end or a paragraph in the art section; ADR 0092 and ADR 0135 each one amendment line (eight variants; the notes); ROADMAP ticks and a Milestone Log row; HANDOFF state, "Waiting on the user" (a look at the dialog, the vetoable defaults, taking the upstream list to Blockloom), "Next"; root `CLAUDE.md` status line; `docs/reference/art/quality/` sheets regenerated; this plan deleted with its notes moved to the ADR. **Release:** the next version after the close (1.5.22 if this batch closes first, else 1.5.23), cut once CI is green on the tip, published on the user's standing word.

### Reserves (only on the user's or the main session's word)

B950 picking up a new Blockloom tag after upstream changes (copy the core by tag, run the report before and after, update goldens); B951 the loop for item pictures; B952 My style in flows, Surprise me and the AI helper (a setting, goldens kept by a fixed style in tests); B953 a sheet in the docs site; B954 to B959 free.

## 6. Limits to say in the guide

ADR 0140 L1 to L5, in plain words.

## 7. Notes from implementation

(Empty. Each brief adds its notes here.)
