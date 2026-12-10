# Plain everywhere: plan and briefs

Orchestrator, 2026-12-10, at commit `38dadcd8` (the 1.5.30 release commit, after the Redstone follow-ups closed at B1188). Design: [ADR 0148](adr/0148-plain-everywhere.md) (Proposed: D1 to D9, seven vetoable defaults). Sources: `docs/PLAN-one-mode-rest.md` (its briefs B704, B706 to B710 and B715 never ran), `docs/ONE-MODE-AUDIT.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md` (needs one: 0), ADR 0143's named follow-up B1073 and findings F3, F5, F7, ADR 0112 limit N17, ADR 0064 D5, `PLAN-version-upgrades.md` (close B827 not run) and `PLAN-game-studio.md` (all four batches closed). Brief ids **B1192 to B1205** with Version upgrades' own **B827**; reserves **B1206 to B1208**. Work goes ahead on the user's standing words ("keep going and publishing", "do all the recommended"); no question blocks a wave.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| `PLAN-one-mode-rest.md` B706 | The worldgen Studios split (Biome, Placed feature, Tree, Dimension type) | B1193 |
| `PLAN-one-mode-rest.md` B707 | Recipe, Tag, Names and translations, Pack settings split | B1194 |
| `PLAN-one-mode-rest.md` B709; ADR 0148 D2 | The schema form in words for every kind without a Studio | B1195 |
| ADR 0112 N17; ADR 0148 D6 | A project fluid's cauldron drawn in the fluid's colour, in the mod and the 26.3 eject | B1196 |
| `PLAN-one-mode-rest.md` B715 | Structure and Template pool split | B1197 |
| `PLAN-one-mode-rest.md` B710 (Add half); ADR 0143 F3; ADR 0148 D3 | Add asks for a name; `Modal`'s medium width | B1198 |
| `PLAN-one-mode-rest.md` B708 | Rule book, Script and Function frames swept | B1199 |
| ADR 0143 B1073 | The small targets, ids and untitled cut names of AUDIT.md "After U3" | B1200 |
| ADR 0064 D5; ADR 0148 D5 | `wolf_sound_variant` back, through a named vanilla-mcdoc correction | B1201 |
| `PLAN-one-mode-rest.md` B704; ADR 0148 D8 | Search's four misses | B1202 |
| B705's and B716's leftovers; ADR 0143 F5, F7 | Vanilla block rules' view by name, messages after an export in plain words, Set up Minecraft folder at Vanilla assets, the loading line's ground | B1203 |
| COVERAGE-AUDIT section 1 stale; ADR 0148 D4 | `tools/coverage-check` and the audit rewritten from it | B1192 |
| ADR 0136 Proposed; ADR 0132's plan open | Version upgrades closed (B827); the Game and map Studio plan folded and deleted | B827 |

**Not in scope:** the 26.4 re-pin (its own batch when Minecraft 26.4 ships; question 3); NeoForge (its own plan); the Problems tab (done by B1066) and the asset list (done by B703), which the close only re-checks in the audit; new Studios for kinds that have none (D2 makes their forms plain instead); the reserves of closed batches; any release step (the main session's).

## 1. What was checked, and what is true in the code

Checked at `38dadcd8`:

- **P1** `app/src/renderer/src/studios/types.ts` line 85: `StudioEntry.common?: readonly string[]` names a Studio's main-area sections; `studios/plain.ts` `useCommonSection(testId)` (line 29) reads it through `CommonSectionsContext`, provided by `studios/ElementForm.tsx` (lines 330 to 333, 472). The shared `Section` is `studios/worldgen/parts.tsx` line 40 (`title`, `testId`, `why`, `more`); a section not on the list shows its title, its why and a More options with the rest.
- **P2** `studios/worldgen/studios.tsx` (56 lines): four entries (`msm.worldgen.biome`, `.placed-feature`, `.tree-feature`, `.dimension-type`), none with `common`. Section test ids in `BiomeStudio.tsx` include `biome-climate` (171), `biome-colours` (229), `biome-features` (282), `biome-spawns` (355), `biome-carvers` (499). `studios/structures/studios.tsx` has no `common` either.
- **P3** The Studios' own Every setting switches: `RecipeStudio.tsx` line 70 (`advanced`, label at 111), `structures/StructureStudio.tsx` line 178 (label 243), `structures/TemplatePoolStudio.tsx` line 77. `PackSettings.tsx` line 21 shows `Target: Minecraft {mcVersion} (<code>{target.id}</code>)`. Recipe, Tag, Lang and Pack settings are routed by `ElementForm.tsx` (built-in entries; `RECIPE_KIND` at line 40).
- **P4** `forms/StructEditor.tsx` line 135 `label={field.key}`; `forms/NodeEditor.tsx` renders `label` in the field header (line 174) and `DescriptionTip` (line 84) with the schema's `desc`. `usePlain()` and `InMore` are in `components/ui/MoreOptions.tsx` (lines 26 and 156); the plain id field is `studios/structures/pickers.tsx` `IdField` (line 39). Form tests: `app/test/components/forms/SchemaForm.test.tsx`, `field-dispatch.test.tsx`, `worldgen-forms.test.tsx`.
- **P5** `components/NewElementDialog.tsx` (423 lines): `Modal` (line 15, `wide` 560 else 380); the template list with titles by `templateTitle` (no kind id shown); the name input `new-element-name` with placeholder `ruby_block` (383) and the hint at 386; `MoreOptions storageKey="new-element"` (399) holding the namespace select (`new-element-namespace`) and the id line `new-element-id` ("Creates `<id>`"); the warning `new-element-new-namespace` says "project" and "namespace" in the default view (396). `ExportFabricJarDialog`, `ExportJavaProjectDialog` and `ExportMapDialog` use this `Modal` (ADR 0143 F3).
- **P6** `studios/rules/` (22 files: `RuleBookStudio.tsx`, `RuleCard.tsx`, `StepList.tsx`, `ConditionList.tsx`, `WhatThisBecomes.tsx`, `copy-as-script.ts`, …); `studios/scripting/ScriptStudio.tsx`; `studios/FunctionEditor.tsx`. The sweep helper is `app/test/components/plain-sweep.ts` (`expectPlain`, line 133); `forbiddenIn` is `components/ai/ai-words.ts` line 76; default-view tests close More options, e2e opens them (`app/test/more-options-open.ts`, `MSM_E2E_MORE_OPTIONS=open`).
- **P7** `app/test/components/studios/blocks-items/plain-split.test.tsx` line 282 `KNOWN_LEAKS` (Vanilla block rules: sounds, a drop and Try it's blocks and tools by id, from `liveviews/data/block-rules/BlockRules.tsx`).
- **P8** `App.tsx` line 1531: "Exported the Fabric mod jar to ${result.location …}. Put it in the mods folder with Fabric API."; line 1523 "next to Fabric API"; `components/instances/words.ts` line 88 already says "Fabric's mod library". `App.tsx` lines 3301 to 3320: `openSettings(focus?, focusSetting?)` and every Set up Minecraft folder (ADR 0131 D5). `tryit/render/TryItCanvas.tsx` line 1225, `tryit/render/TryItScene.tsx` line 59 and `tryit/TryItView.tsx` line 1338: "Loading the test area…".
- **P9** `packages/plugins/datapack/src/kinds/generic.ts` line 41: `wolf_sound_variant` out (ADR 0064 D5). `packages/targets/mc-26.3/vendor/vanilla-mcdoc/SOURCE.json`: ref `0ca060a4f1631f9d5eb7198cfe94c7b77a773d32`, fetched 2026-11-04; `::java::data::variants::wolf::OptionalWolfSounds` has ambient, death, growl, hurt, pant and whine sounds and no `step_sound`. `packages/schemas/src/msm/symbols.ts` lines 284 to 302 merge MSM's symbols into vanilla's, vanilla winning a clash. The cat, pig, cow and chicken sound variants have the live view of B627 (`liveviews/looks/index.ts`, `liveviews/looks/bodies/index.ts`; LIVE-VIEW-AUDIT lines 101 to 104); examples in `packages/plugins/library/src/examples/data-kinds.ts`; search words in `packages/plugins/datapack/src/search.ts`.
- **P10** `engine-mod/src/main/java/dev/mcsupermods/runtime/client/MsmRuntimeClient.java` line 56 registers tinted leaves with Fabric's `BlockColorRegistry` (`tintSource`, line 107); nothing for `registry/fluid/MsmCauldronBlock.java`. `FluidDefinition.tint` is `Optional<Integer>` (line 32). The cauldron models are lowered by `packages/plugins/blocks-items/src/lowering/cauldron.ts` (parents vanilla's `template_cauldron_level1`, `_level2`, `_full`, line 9). The 26.3 eject's client entry is `packages/targets/mc-26.3/src/java-project/client.ts` (leaf tints at line 119). Client GameTests: `engine-mod/src/gametest/java/dev/mcsupermods/runtime/gametest/MsmFluidClientGameTest.java`; run with `./gradlew runClientGameTest -Pmc=<version>` (`engine-mod/CLAUDE.md` line 50).
- **P11** A walk of `packages/targets/mc-26.3/vendor/mcmeta/files.json` (data and asset folders) against the kind ids in the datapack, resourcepack, worldgen and structures plugins finds only `wolf_sound_variant` without a kind (with `atlases`, `blockstates`, `textures`, `texts` and `tags/worldgen` matched under other names). `registries.json` has 190 registries. `tools/check-project/check.ts` lines 14 to 18 show how a tool loads `builtInPlugins` and `builtInTargets`. `tools/package.json` runs `vitest run`.
- **P12** Search: `docs/reference/search-golden-report.md` lines 186 to 190 list the four misses and what ranks first; `app/test/search/golden-queries.json` lines 275, 943, 1123, 1692; the guide source is `app/src/renderer/src/search/sources/guide.ts`; ranking signals in `packages/search/src/rank/` (`signals.ts`, `weights.ts`). Golden first rate 97.92 % at B1187.
- **P13** Budgets at B1187/B1188: first paint 5,625,148 bytes; renderer 22,239,557 bytes; `app.asar` 34,053,802 bytes (budgets in `tools/check-size/index.ts` lines 46 to 51: asar 34 MiB, renderer 22 MiB, first paint 6 MiB; stop lines 33 MiB = 34,603,008, 21.8 MiB = 22,858,956, 5.5 MiB = 5,767,168); AI prompt 110,300 of 110,300 characters; 86 e2e spec files; 131 kinds; 317 examples.
- **P14** `PLAN-version-upgrades.md`: DEVLOG entries exist for B810 to B826 and B831; none for B827; ADR 0136's Status reads "Proposed (2026-11-25)" with the spike's findings; ROADMAP "Version upgrades" (line 1197) has every box unticked. `PLAN-game-studio.md`: sections 6 to 6d all closed; sections 11 (notes from implementation) and 12 (the approved mock-up) not in ADR 0132.

Could not verify here (no installed `node_modules`, no jar): the current ranks of the four search queries (B1202 measures them first); whether vanilla's `template_cauldron_*` models carry a tint index on the content face (B1196 reads them from the user's jar on both targets); whether upstream vanilla-mcdoc has gained `step_sound` since 2026-11-04 (B1201 checks before writing a correction); Minecraft 26.4's release date (release candidate 1 is on minecraft.net; verify at implementation).

## 2. Decisions and questions for the user

The decisions are ADR 0148 D1 to D9 with its seven vetoable defaults. Asked at the close with the batch's look (none blocks a wave):

1. **Add asks only for a name** ("Ruby block"); the id is made from it and edited under More options. Default: yes.
2. **Every setting keeps the schema's keys** inside More options while the main area speaks in words. Default: yes.
3. **When Minecraft 26.4 is released** (release candidate 1 is out; date unconfirmed), the running wave finishes, the re-pin from B826's report section 10 becomes the next batch with its own plan, and this batch's later waves wait. Default: yes.
4. **Mods save by themselves?** (ADR 0131's open question since 2026-11-23, never answered.) Default: keep the Save button, accented while there are unsaved changes.

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with `GIT_AUTHOR_NAME=Rakib GIT_AUTHOR_EMAIL=rakib1insta@gmail.com GIT_COMMITTER_NAME=Rakib GIT_COMMITTER_EMAIL=rakib1insta@gmail.com`, no credit or trailer lines, ` [skip ci]` on docs-only commits, never `git config`, never `git stash`, owner files complete, no loosened tests).

- **Read first:** root `CLAUDE.md`; ADR 0148 in full; ADR 0130 and ADR 0131; `docs/ONE-MODE-AUDIT.md` ("How a Studio is split" above all); `app/CLAUDE.md` for app briefs, the package's own `CLAUDE.md` otherwise; ADR 0143's "Notes from implementation" for anything visible (sizes from the scale, colours from the tokens, buttons from `components/ui/Button.tsx`, dialogs through `DialogContent`'s `size`); the last DEVLOG entry; section 7.
- **How to split a Studio** (as B705 did; its test `app/test/components/studios/blocks-items/plain-split.test.tsx` is the model): give the entry a `common` list of the sections a first-timer sets; every other section shows its title, its why and a More options; id fields go through `InMore`; a new section's one-line why is passed as the `why` prop in the brief's own Studio file (**`studios/section-why.ts` and `studios/plain.ts` are read-only in this batch**); the brief's new test sweeps the default view with `expectPlain` over a real example and checks with every More options open that no field was lost.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/ONE-MODE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, `CHANGELOG.md`, this plan. Exception: B1192 owns `docs/COVERAGE-AUDIT.md` section 1 (D4). Lines for the others go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx` and `app/test/components/App.test.tsx` (B1203 only), `Toolbar.tsx` (no one), `app/e2e/fixtures.ts` (B1204 only), `app/test/search/golden-queries.json` (B1202, then B1204), `packages/ai/src/prompt/` with its pinned hashes (B1204 only), `docs/guide/` (B1204 only), `app/src/main/ipc.ts` (no one). **Existing e2e specs** have the owner section 4 names for each wave; anyone may run them, only the owner edits them; a brief whose label change breaks a spec it does not own stops and reports the exact line.
- **Plain words:** British English; no id, path, namespace, kind id, version id or raw enum value in a default view, label, tooltip or placeholder; "mod", never "project"; every new user-facing sentence listed in the report for B1204's guide and changelog lines.
- **Live view (ADR 0119 D1):** a split never removes a live view from the main area (the world map line in the worldgen Studios, the 3D view in the structure Studios, Everything in it in a tag, the recipe picture); B1201 names the wolf sound variant's view; B1196 says what the user sees change in the game.
- **Budgets (ADR 0148 D9):**
  - **First paint:** each app brief measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`). Shares: B1195 1,500 bytes; B1198 600; B1193, B1194, B1197 and B1203 300 each; B1199, B1200 and B1204 200 each; every other brief 0 (B1201's view is lazy). **Ceiling 5,625,148 + 4,000 = 5,629,148 bytes** (the first brief to build records the real base; the ceiling moves with it); stop line 5,767,168. A brief over its share stops and reports.
  - **Renderer (lazy only):** at most +40 KB in all (base 22,239,557; stop line 22,858,956).
  - **`app.asar`:** at most +80 KB (base 34,053,802; stop line 34,603,008). B1204 builds `dist:dir` once and reports it.
  - **The AI prompt:** stays at 110,300 characters; B1204 rewords to fit; a raise is the close's to record in ADR 0125 D7.
  - **Search:** the golden first rate not below its base (97.92 %), every query whose rank moves listed with its reason line.
- **Gradle:** B1196 (build, GameTests and client GameTests on both versions) and B1201 (one `tools/run-fabric-server` data pack check on each version) only; at most two Gradle briefs at once across all plans.
- **Tests:** one case an `it`; a default-view test closes More options; component tests start with them open (`test/more-options-open.ts`).
- **Screenshots** for every visible change at 1366 and 1920 wide (ADR 0143's `ui-shots` where the screen has an id), saved under `<scratchpad>/shots/B<nnn>/` and listed in the report.
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, the touched packages' tests; for app briefs `pnpm --filter @msm/app build` and `node tools/check-size/index.ts`, and the named e2e specs under `xvfb-run -a` (`--trace off`). Delete `app/out`, `app/dist` and `node_modules/.cache` in the worktree before reporting; `df -h` before each build, stop below 10 GB free.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| E0 | **B827** Version upgrades closed and the Game and map Studio plan folded (main session; docs only) | | Beside E1; touches no executor's file. |
| E1 | **B1192** coverage check (medium) · **B1193** worldgen split (medium) · **B1194** Recipe, Tag, Names, Pack settings split (medium) · **B1195** schema form in words (medium) · **B1196** cauldron tint (medium; Gradle) | | Five executors. |
| E2 | **B1197** Structure and Template pool split (medium) · **B1198** Add asks for a name (medium) · **B1199** Rule book, Script and Function (medium) · **B1200** small targets and ids (medium) · **B1201** `wolf_sound_variant` (medium; Gradle) | E1 merged | Five executors. B1201 reads B1192's tool and adds its reason change. |
| E3 | **B1202** search misses (high) · **B1203** leftovers (medium) | E2 merged | Two executors. |
| E4 | **B1204** e2e, guide, search words, changelog, AI words (medium) | E3 merged | One executor. |
| E5 | **B1205** close (main session) | E4 | ADR 0148 accepted with findings; this plan and `PLAN-one-mode-rest.md` folded and deleted; a release on the user's standing word. |
| Reserve | **B1206**, **B1207**, **B1208** (section 6) | | Only on the main session's or the user's word. |

| Shared file or folder | Owner |
|---|---|
| `docs/adr/0136-…`, `docs/adr/0132-…`, `docs/PLAN-version-upgrades.md`, `docs/PLAN-game-studio.md`, ROADMAP "Version upgrades" and "Game and map Studio" | B827 (E0) |
| `tools/coverage-check/` (new), `docs/COVERAGE-AUDIT.md` section 1 | B1192 (E1); `tools/coverage-check/reasons.json` then B1201 (E2) for its one line |
| `studios/worldgen/BiomeStudio.tsx`, `PlacedFeatureStudio.tsx`, `TreeFeatureStudio.tsx`, `DimensionTypeStudio.tsx`, `dimension-type-sections.tsx`, `studios/worldgen/studios.tsx`; e2e `worldgen-path`, `worldgen-live-path` | B1193 (E1) |
| `studios/RecipeStudio.tsx`, `TagStudio.tsx`, `LangStudio.tsx`, `PackSettings.tsx`, `studios/ElementForm.tsx`, `studios/recipe-grid.ts`; e2e `datapack-path`, `golden-path`, `library-path` | B1194 (E1) |
| `app/src/renderer/src/forms/` (all), `app/test/components/forms/` | B1195 (E1) |
| `engine-mod/src/main/java/dev/mcsupermods/runtime/client/MsmRuntimeClient.java`, `registry/fluid/MsmCauldrons.java`, `MsmCauldronBlock.java`, `engine-mod/src/gametest/.../MsmFluidClientGameTest.java` (or a new `MsmCauldronTintClientGameTest.java`), `packages/plugins/blocks-items/src/lowering/cauldron.ts` and its test, `packages/targets/mc-26.3/src/java-project/client.ts` and `fluids.ts`; e2e `fluid-path`, `eject-path` (run only) | B1196 (E1) |
| `studios/structures/StructureStudio.tsx`, `TemplatePoolStudio.tsx`, `ContainersSection.tsx`, `studios/structures/studios.tsx`; e2e `live-views-structures-path`, `maps-path` | B1197 (E2) |
| `components/NewElementDialog.tsx`, `app/test/components/NewElementDialog.test.tsx`, `ExportFabricJarDialog.tsx`, `ExportJavaProjectDialog.tsx`, `ExportMapDialog.tsx` (their `Modal` width only); e2e `golden-path`, `creator-path` | B1198 (E2) |
| `studios/rules/` (all), `studios/scripting/ScriptStudio.tsx`, `studios/FunctionEditor.tsx`; e2e `rules-path`, `scripting-path` | B1199 (E2) |
| The files of AUDIT.md "After U3": `studios/blocks-items/BlockTypeSection.tsx`, `BlockStudio.tsx`, `ItemInventorySection.tsx`, `studios/entities/ShoulderSection.tsx`, `BucketSection.tsx`, `TraderSection.tsx`, `BossBarSection.tsx`, the preview's animation select (`preview/`), `audio/SoundPlayButton.tsx`, `components/home/Home.tsx`, `components/home/MyThings.tsx`, `studios/games/GameStudio.tsx`, `terrain/controls.tsx`; e2e `home-gallery-path` | B1200 (E2) |
| `packages/schemas/src/msm/symbols.ts`, `packages/schemas/src/msm/vanilla-corrections.ts` (new) and their tests; `packages/plugins/datapack/src/kinds/generic.ts`, `search.ts`, `templates/registries.ts`; `packages/plugins/library/src/examples/data-kinds.ts`; `examples/` goldens; `liveviews/looks/index.ts`, `liveviews/looks/bodies/index.ts`, `liveviews/plugin/from-files-index.ts`, `components/ElementSidebar.tsx` (the kind's group line only) | B1201 (E2) |
| `packages/search/src/`, `packages/search/test/`, `app/src/renderer/src/search/sources/guide.ts`, `app/test/search/` with `golden-queries.json`; e2e `search-path`, `search-keyboard-path` | B1202 (E3) |
| `App.tsx`, `app/test/components/App.test.tsx`, `liveviews/data/block-rules/BlockRules.tsx`, `app/test/components/studios/blocks-items/plain-split.test.tsx`, `app/test/components/studios/plain-no-ids.test.tsx`, `components/TestInMinecraftDialog.tsx`, `components/WelcomeDialog.tsx`, `components/ExportFabricJarDialog.tsx` (words only), `modpacks/` (messages only), `tryit/render/TryItCanvas.tsx`, `tryit/render/TryItScene.tsx`, `tryit/TryItView.tsx` (the loading line only); e2e `one-mode-path`, `settings-over-dialog-path` | B1203 (E3) |
| `app/e2e/plain-everywhere-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `app/src/renderer/src/commands/built-in-commands.ts`, `docs/guide/` (all), `packages/ai/src/prompt/` and its pinned hashes | B1204 (E4) |

## 5. The briefs

### B827 Version upgrades closed; the Game and map Studio plan folded (wave E0; main session; docs only)

- **Purpose:** ADR 0148 D7: two plans whose work is done stop being open.
- **Read first:** `docs/PLAN-version-upgrades.md` (all, sections 7 and 8 above all); the DEVLOG entries of B810 to B826 and B831 (`grep -n '^## .*B8[123][0-9]' docs/DEVLOG.md`); `docs/reference/spikes/b810/README.md` and `b826/README.md`; ADR 0136; `docs/PLAN-game-studio.md` sections 11 and 12; ADR 0132's last section and Status.
- **Owner files:** the B827 row of section 4.
- **Work:**
  - ADR 0136: a section "Close (B827)": what shipped by brief with commits (from the DEVLOG), B810's answers V1 to V20 as they held, B826's dry run (the 26.4-pre-3 numbers) and what the release re-pin still needs (its section 10), the limits of the plan's section 7 as found, the notes of section 8 worth keeping, reserves B828 to B830 not run; Status "Accepted with findings at close B827 (2026-12-10)". DESIGN section 9's pointer says accepted.
  - ADR 0132: a section "From the plan" with section 11's notes worth keeping and section 12's mock-up in words.
  - Delete both plans; make every link to them plain text in HANDOFF, ROADMAP, DESIGN, `docs/CLAUDE.md` and the ADRs (earlier DEVLOG entries stay as history).
  - ROADMAP "Version upgrades": B810 to B826 ticked with commits, B827 ticked, reserves line; a Milestone Log row. ROADMAP "Game and map Studio": a closing line.
- **Exit criteria:** both plans gone and no live link to them (`grep -rn 'PLAN-version-upgrades\|PLAN-game-studio' docs --include=*.md` finds only DEVLOG history); ADR 0136 accepted with findings; DESIGN still 24 H2 headings; a DEVLOG entry. Commit ending ` [skip ci]`.

### B1192 The coverage check and the audit made true (wave E1; medium)

- **Purpose:** ADR 0148 D4.
- **Read first:** section 3; ADR 0148 D4; `docs/COVERAGE-AUDIT.md` (all); `tools/check-project/check.ts` (how a tool loads `builtInPlugins` from `app/src/renderer/src/plugins/built-in.ts` and `builtInTargets`); `tools/README.md`; `tools/vitest.config.ts`; each target's `src/vendored.ts` (where `files.json` and `registries.json` are); ADRs 0063, 0064, 0106 (the data kinds sweeps and what they dropped).
- **Owner files:** `tools/coverage-check/` (new: `index.ts`, `check.ts`, `reasons.json`, `README.md`, `coverage-check.test.ts`); `docs/COVERAGE-AUDIT.md` section 1; `tools/README.md` (one line).
- **Work:**
  - `check.ts`: for each built-in target, the folders under `data/minecraft/` (with `tags/<registry>` and `worldgen/<registry>` one level deeper) and `assets/minecraft/` of its vendored file list, and the data-driven registries of `registries.json`, matched to the kind ids the built-in plugins contribute (by the kind's data folder, its tag registry, or a `covered-by` reason); output a table (folder or registry, target, kind or reason).
  - `reasons.json`: every unmatched entry with `cut` (and the ADR), `waits` (on what), `code-only` (a registry vanilla fills only from code, so a data pack cannot add to it) or `covered-by` (the kind or asset route that writes it, such as `textures` by project assets). `wolf_sound_variant` is `waits` on ADR 0148 D5 (B1201 removes the line).
  - The test fails on an unmatched entry without a reason, on a reason for an entry that no longer exists or is now matched, and on a `cut` without an ADR; it runs in `pnpm --filter @msm/tools test`.
  - `docs/COVERAGE-AUDIT.md` section 1 rewritten from the tool's output and the ADRs: one row per group as today, each "MSM today" cell true at `38dadcd8` with the ADR that made it so; a line at the top of section 1 that the table is checked by `tools/coverage-check` and how to run it; sections 2 to 4 untouched but for links.
- **Exit criteria:** `pnpm --filter @msm/tools test` green with the new test; `pnpm lint`, `pnpm typecheck`; the report lists every reason by kind (counts per reason on each target) and every row of section 1 that changed with its evidence.
- **Out of scope:** new kinds (B1201 only); sections 2 to 4 of the audit.

### B1193 Split: the worldgen Studios (wave E1; medium)

- **Purpose:** ADR 0148 D1 (was B706).
- **Read first:** section 3 ("How to split a Studio"); P1, P2; `studios/worldgen/parts.tsx` (read-only), `MapLine.tsx` (read-only), `MadeByDesign.tsx` (read-only); B705's test as the model.
- **Owner files:** the B1193 row of section 4; new `app/test/components/studios/worldgen/plain-split.test.tsx`.
- **Work:** `common` lists for Biome, Placed feature, Tree and Dimension type; the live world map line (**See it on the map**, **Walk in it**) common in each; ids of features, spawns, carvers and blocks shown by name with the id in More options; the Dimension type's numbers in words where its sections show raw keys.
- **Exit criteria:** the new test (default view `expectPlain` over a library example of each kind on both targets; with every More options open, every field of the kind's schema reachable); app tests, lint, typecheck, build, check-size (share 300 bytes); e2e `worldgen-path` and `worldgen-live-path` green; screenshots of each Studio.
- **Out of scope:** `parts.tsx`'s `Section` (shared by thirty Studios); the World designer.

### B1194 Split: Recipe, Tag, Names and translations, Pack settings (wave E1; medium)

- **Purpose:** ADR 0148 D1 (was B707).
- **Read first:** section 3; P1, P3; `studios/ElementForm.tsx` (the built-in entries and how a `common` list reaches `CommonSectionsContext`); the tag live view "Everything in it" (`liveviews/data/`, read-only).
- **Owner files:** the B1194 row of section 4; new `app/test/components/studios/plain-split-built-in.test.tsx`.
- **Work:** Recipe: the grid and result common, ingredients by name with the id in More options, its own Every setting switch removed for the shared one. Tag: members by name with pictures and Everything in it common; ids, `replace` and required flags in More options. Names and translations: names listed by thing; language codes and keys in More options. Pack settings: the pack's name, description and picture common; "Made for Minecraft 26.3" in words, the target id, formats and filters in More options.
- **Exit criteria:** the new test over a library example of each; with More options open, no field lost; app tests, lint, typecheck, build, check-size (share 300 bytes); e2e `datapack-path`, `golden-path`, `library-path` green; screenshots of each.
- **Out of scope:** the Function editor (B1199); the schema form (B1195).

### B1195 The schema form in words (wave E1; medium)

- **Purpose:** ADR 0148 D2 (was B709).
- **Read first:** section 3; P4; ADR 0130 D3 and D4; `packages/schemas/CLAUDE.md` (what a field's `desc` holds; read-only package); `studios/plain-things.tsx` (`usePlainWords`, read-only) and `IdField`.
- **Owner files:** the B1195 row of section 4; new `forms/field-words.ts` and `app/test/components/forms/plain-labels.test.tsx`.
- **Work:** where `usePlain()` is true: labels from `fieldWords(key)` (underscores and camel case to words, the first letter capital, a short table for the schema's abbreviations and Minecraft terms: `min`, `max`, `id`, `nbt`, `rgb`, `xp`, `uv`), the mcdoc description as the help line, enum values as words, id fields by name with the id in the field's More options; the map editor's key column and Add field menu in words too. Inside More options and in Every setting nothing changes. Pointers, test ids and `aria-label`s keep their meaning (an `aria-label` may read the words).
- **Exit criteria:** the new test over five kinds without a Studio from `examples/` (an advancement, a loot table, a damage type, a font, an enchantment): the main area passes `expectPlain` but for the user's own text values, every field stays editable, and inside More options the keys are as before; the existing forms tests unchanged in meaning; app tests, lint, typecheck, build, check-size (share 1,500 bytes; `field-words.ts` lazy if it grows past 1 KB); e2e `datapack-path` and `golden-path` green (run only; B1194 owns them this wave, so a needed edit is reported); screenshots of two kinds.
- **Out of scope:** new Studios; `@msm/schemas`.

### B1196 A project cauldron in its fluid's colour (wave E1; medium; Gradle)

- **Purpose:** ADR 0148 D6, limit N17.
- **Read first:** section 3; P10; ADR 0108 D2, ADR 0112 N17, ADR 0068 D6 (leaf tints); `engine-mod/CLAUDE.md`; `MsmRuntimeClient.java` (leaf tints), `MsmCauldrons.java`, `MsmCauldronBlock.java`, `FluidDefinition.java`; `lowering/cauldron.ts`; the eject's `client.ts` and `fluids.ts`; `MsmFluidClientGameTest.java` and `ClientBatchPixels.java` (how a client GameTest reads a pixel).
- **Owner files:** the B1196 row of section 4.
- **Work:**
  - Read vanilla's `template_cauldron_level1`, `_level2` and `_full` models from the user's client jar on both targets (`unzip -p`) and record whether the content face carries a `tintindex`; if not, the lowering writes the content face with `tintindex: 0` itself (both targets' goldens).
  - `MsmRuntimeClient`: each project cauldron whose fluid has a `tint` registered with `BlockColorRegistry` as `BlockTintSources.constant(0xFF000000 | rgb)`; a fluid without a tint keeps the picture's colours (as today).
  - The 26.3 eject's client entry does the same for ejected cauldrons.
  - A client GameTest: a cauldron of the sample fluid at each level, the content's pixel within a stated distance of the tint on both versions.
- **Exit criteria:** `./gradlew build -Pmc=26.3` and `-Pmc=26.4` with GameTests; `./gradlew runClientGameTest` on both versions with the new test green; the ejected build of `fixtures/sample-villagers-and-fluids` compiles (as CI's step does); blocks-items plugin tests and goldens; lint, typecheck; e2e `fluid-path` and `eject-path` green (run); the client GameTest's screenshots listed.
- **Out of scope:** potion-like mixtures (N17's "no mixtures" stays); the liquid block's own tint.

### B1197 Split: Structure and Template pool (wave E2; medium)

- **Purpose:** ADR 0148 D1 (was B715).
- **Read first:** section 3; P1, P3; ADR 0122 (the assembly and processor views), ADR 0132 D7 (Command blocks), ADR 0138 (Redstone in this building); `studios/structures/` (all).
- **Owner files:** the B1197 row of section 4; new `app/test/components/studios/structures/plain-split.test.tsx`.
- **Work:** common: the 3D view, Chests and containers, Command blocks, Redstone in this building, the processor view's link and **Assemble from here**; the Studios' own Every setting switches removed for the shared one; ids of blocks, pools and processors by name with the id in More options.
- **Exit criteria:** the new test over the library's structure and pool examples; no field lost with More options open; app tests, lint, typecheck, build, check-size (share 300 bytes); e2e `live-views-structures-path`, `maps-path` and `redstone-path` (run) green; screenshots.
- **Out of scope:** the Building Studio (ADR 0145; already plain).

### B1198 Add asks for a name (wave E2; medium)

- **Purpose:** ADR 0148 D3 and ADR 0143 F3.
- **Read first:** section 3; P5; ADR 0143 D17 (dialog widths) and its notes; how the Creator's flows write a display name to the language entry (the flows in `packages/plugins/library/src/starters/`, read-only); `templateElementId` and `templateContext` in `NewElementDialog.tsx`.
- **Owner files:** the B1198 row of section 4; new `app/test/components/add-plain.test.tsx`.
- **Work:**
  - The name field takes words ("Ruby block"; placeholder a name, no rule line); the id is made from it (lower case, spaces to `_`, characters outside the id set dropped, a number on a clash with an element of the same kind) and shown with an editable id field (`new-element-id-field`) under the existing More options beside the namespace; editing the id there stops it following the name.
  - The new-namespace warning moves into More options and reads in plain words ("This adds a new part to your mod.").
  - Where the template has a language entry, the name becomes the thing's shown name.
  - `Modal` gains a `size` of `small`, `medium` or `wide` on ADR 0143 D17's widths; the three export dialogs take `medium`.
- **Exit criteria:** the new test: the default view passes `expectPlain` over the template list on both targets; "Ruby block" makes `ruby_block` in the first namespace; a clash makes `ruby_block_2`; an edited id is kept; the existing `NewElementDialog.test.tsx` cases keep their meaning (updated only where the name field is now words); app tests, lint, typecheck, build, check-size (share 600 bytes); e2e `golden-path`, `creator-path` and `datapack-path` (run) green; screenshots of Add and one export dialog.
- **Out of scope:** the template list itself; the search's templates source.

### B1199 Rule book, Script and Function: the frames (wave E2; medium)

- **Purpose:** ADR 0148 D1 (was B708).
- **Read first:** section 3; P6; ADR 0082, ADR 0130 D4; `docs/ONE-MODE-AUDIT.md` rows for Rule book, Script and Function.
- **Owner files:** the B1199 row of section 4; new `app/test/components/studios/rules/plain-book.test.tsx` and `app/test/components/studios/editors-plain.test.tsx`.
- **Work:** the Rule book's default view passes the sweep over the library's rules examples (any id left in a card moved to the card's More options; the book's entry gets a `common` list if it has sections); Script and Function: only the frame (titles, help lines, buttons, summary lines, empty states) is swept; the code is the user's text and is not.
- **Exit criteria:** the two tests; app tests, lint, typecheck, build, check-size (share 200 bytes); e2e `rules-path`, `scripting-path` green; notes: the audit's "by decision" rows; screenshots.

### B1200 Small targets, ids and cut names (wave E2; medium)

- **Purpose:** ADR 0143's named follow-up B1073.
- **Read first:** section 3; ADR 0143 D3, D14 and "Measured budgets"; `docs/reference/ui-polish/AUDIT.md` "After U3" (the list with files); `components/ui/Tip.tsx` (the `title` route), `components/ui/Button.tsx`.
- **Owner files:** the B1200 row of section 4.
- **Work:** each listed control at least the scale's target size (one class each), each id named by its name with the id behind More options or the tip, each cut name with its full name as `title` and on focus; the function live view's note kept (it is the command to type) with the reason in the report.
- **Exit criteria:** `ui-shots` for the touched screens before and after with `smallTargets` and `idText` at 0 for the listed controls and no cut name without its `title` (the audit's `cutCards` reading and a check by hand) (or each left one named with its reason); app tests, lint, typecheck, build, check-size (share 200 bytes); e2e `home-gallery-path` green.

### B1201 `wolf_sound_variant` back (wave E2; medium; Gradle for one server check)

- **Purpose:** ADR 0148 D5.
- **Read first:** section 3; P9; ADR 0064 D4 and D5, ADR 0106 D1, ADR 0121 (the sound variant view); `packages/schemas/CLAUDE.md`; `packages/schemas/src/msm/symbols.ts`, `packages/schemas/src/symbols/parse.ts`; `tools/sync-mcdoc/README.md`; `tools/coverage-check/` (B1192's).
- **Owner files:** the B1201 row of section 4; `tools/coverage-check/reasons.json` (the one line).
- **Work:**
  - Check upstream vanilla-mcdoc for `step_sound` (`tools/sync-mcdoc` in a dry run, or the repository at its current tag); if it has it, stop and report (a re-sync is its own brief).
  - `vanilla-corrections.ts`: the table and the function that applies it after parsing (struct path, field, type reference, `since` as vanilla-mcdoc writes it, evidence); applied where `symbols.ts` builds the merged symbols; a test that fails when the vendored symbols already have the field.
  - `wolf_sound_variant` in the generic data kinds; the default data from the 26.3 jar's own `minecraft:classic` file (shape only, never copied text); a template, an example in `data-kinds.ts` with `UPDATE_GOLDENS=1`, search words; the live view of the other sound variants (Play per sound, grown-up and baby) registered for it; the sidebar group.
  - Validate every vanilla `wolf_sound_variant` file of both jars with `validateJson` (as ADR 0064 did); the example exported as a vanilla data pack and loaded by `tools/run-fabric-server` on both versions without a data pack error.
  - Remove its line from `reasons.json`.
- **Exit criteria:** schemas, datapack, library and exporters tests; `pnpm --filter @msm/tools test` (the coverage check with no `wolf_sound_variant` reason); every vanilla file valid on both targets (counts in the report); the server check on both versions; app tests for the live view; lint, typecheck, build, check-size (0 bytes of first paint; the view is lazy); notes: the audit lines (132 kinds, 318 examples, the live view row).

### B1202 Search: the four misses (wave E3; high)

- **Purpose:** ADR 0148 D8 (was B704).
- **Read first:** section 3; P12; `packages/search/CLAUDE.md`; ADR 0124's open items; `docs/reference/search-golden-report.md` (the misses and the three engine fixes tried and reverted at line 117).
- **Owner files:** the B1202 row of section 4.
- **Work:** run the golden test first and record each of the four's rank on all eight configurations; guide entries carry their heading depth (1 for a page title to 4) and a signal prefers the shallower of two guide entries that match about as well (`rank/signals.ts`, a weight in `weights.ts`); "tp" a same-word of teleport where the Rules plugin's vocabulary has it (if that is `packages/plugins/rules/src/search*`, stop and report the line: not yours); find the cause of each how-to miss and say whether depth alone fixes it.
- **Exit criteria:** the four first on all eight configurations; every bar of the golden test met and the first rate not below its measured base; every query whose rank moved listed with its reason line; the search worker's time for the golden set not slower by more than 5 %; `packages/search` tests, app search tests, lint, typecheck; e2e `search-path`, `search-keyboard-path` green.

### B1203 Leftovers: the block rules view, messages, Settings and the loading line (wave E3; medium)

- **Purpose:** B705's and B716's leftovers; ADR 0143 F5 and F7; ADR 0148 default 7.
- **Read first:** section 3; P7, P8; `PLAN-one-mode-rest.md` section 9 ("B705's leftovers", "B716's leftovers"); `components/instances/words.ts` (line 83 onwards); ADR 0131 D5.
- **Owner files:** the B1203 row of section 4.
- **Work:**
  - Vanilla block rules' live view names sounds, drops and Try it's blocks and tools by name (`thingName` or the lang table); `KNOWN_LEAKS` emptied; World addition, Extra drops and Vanilla block rules added to `plain-no-ids.test.tsx`.
  - Messages after an export, a Test in Minecraft run and a modpack test: no path in the default line (a **Show in folder** button where there is one), "Fabric's mod library" for "Fabric API" in user words.
  - Every **Set up Minecraft folder** opens Settings at Vanilla assets (`focusSetting: 'vanilla-assets'`).
  - "Loading the test area…" on a `bg-scrim` ground in its three places.
- **Exit criteria:** the tests above; `App.test.tsx` updated only for the moved words; app tests, lint, typecheck, build, check-size (share 300 bytes); e2e `one-mode-path`, `settings-over-dialog-path`, `tryit-2-path` (run) green; screenshots.

### B1204 e2e, guide, search words, changelog, AI words (wave E4; medium)

- **Purpose:** the batch seen end to end and said everywhere.
- **Read first:** section 3; every brief's report "Notes for the plan" (handed over by the orchestrator); `app/e2e/one-mode-path.spec.ts` (the model); `docs/guide/more-options.md`; `packages/ai/src/prompt/` (the app map and the plain-words topic) with `app/test/ai-prompt-truth*.test.ts`.
- **Owner files:** the B1204 row of section 4.
- **Work:**
  - e2e `plain-everywhere-path`: Add with a name only; a biome, a recipe, a structure and an advancement each opened, default view checked for ids by the same rule as the unit sweeps, then More options open and an id edited; the Rule book's default view; a wolf sound variant's Play.
  - The guide: `more-options.md` (every Studio split, the schema form's words), `templates-and-examples.md` (Add asks for a name), `rules.md`, `scripting.md`, `structures.md`, `worldgen.md`, `fluids.md` (the cauldron's colour), `adding-to-vanilla.md` or the data kinds page (wolf sounds); the sentences from the reports.
  - Search golden queries for "wolf sounds", "add a block by name" and two more from the reports; the palette's "Upgrade project target" wording if still there.
  - The AI prompt: the Add dialog, the schema form's words and wolf sound variants, reworded to stay at 110,300 characters.
  - `CHANGELOG.md` `[Unreleased]` lines in the report (the orchestrator writes them).
- **Exit criteria:** the new spec green three runs in a row and the full e2e run green once (87 spec files); `dist:dir` built once with `app.asar` reported; the AI prompt truth tests green at or under 110,300; the golden test's bars met; lint, typecheck, build, check-size (share 200 bytes).

### B1205 Close (wave E5; main session)

- ADR 0148 accepted with findings ("Close (B1205)": what shipped by brief with commits, each decision's outcome, budgets measured from an empty `app/out`, the search rate, findings and named follow-ups, the vetoable defaults as built, the user's questions); ADR 0131 gains "From the plan" with `PLAN-one-mode-rest.md`'s notes worth keeping; both plans deleted and links made plain; `docs/ONE-MODE-AUDIT.md` (the "Not split yet" table reduced to the by-decision rows and kinds without a Studio, the surfaces list re-checked), `docs/LIVE-VIEW-AUDIT.md` (132 kinds), `docs/COVERAGE-AUDIT.md` (sections 2 and 3 notes for N17 and `wolf_sound_variant`); DESIGN section 8's ADR 0148 line says accepted; ROADMAP ticks, a Milestone Log row; HANDOFF State line and a "Waiting on the user" item with section 2's questions; `CHANGELOG.md`; root and scoped `CLAUDE.md` counts; then the release on the user's standing word.

## 6. Reserves

- **B1206** What happened in plain words: Try it's log echoing the game's own feedback with ids ("Modified storage msm_examples:msm_games"; ADR 0143 F8; `@msm/sim` feedback words).
- **B1207** The game type sentences in one place (ADR 0143 F1: `gamehub/catalogue-model.ts`, `studios/games/game-sections/game-model.ts` and `packages/schemas/mcdoc/msm/games.mcdoc` keep their own copies).
- **B1208** Plugins' settings pages listed by name in Settings' page list (ADR 0143 F10).

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-10).** Budgets taken from B1187's and B1188's figures (first paint 5,625,148; renderer 22,239,557; `app.asar` 34,053,802); the first brief that builds the app measures its own base. `section-why.ts` and `plain.ts` stay read-only so the three split briefs never share a file; their whys are passed inline. B1192 runs before B1201 so the wolf line is removed by the brief that closes it. The four search queries' current ranks were not run here (no installed dependencies in the planning session); B1202 records them first.
- Briefs add their notes here through the orchestrator.
