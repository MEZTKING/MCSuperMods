# World designer: plan and briefs

Orchestrator (Fable), 2026-12-06, against the code at commit `6d15a0c2` (1.5.21, the Paper batch closed at B792). Brief ids **B920 to B930**, reserves **B931 to B939** (B920 to B959 were free in `docs`, `packages`, `app` and `engine-mod` on this day; B930 was named only as "B900 to B930 were free"). Draft decision: [ADR 0139](adr/0139-world-designer.md), Proposed. Start with the spike **B920** alone; amend this plan and ADR 0139 from its report; then the waves W1 to W5.

The user's words (2026-12-06): "add a world designer option". Their choice of how: **sliders and a live map** on one screen, making a real World Type that players pick when creating a world; infinite, vanilla data only, lowered to files like everything else.

## 1. What was checked, and what is true

| # | Subject | Verified in | Finding |
|---|---|---|---|
| C1 | Make a world | `packages/plugins/library/src/starters/custom-world.ts` (1,316 lines, `WORLD_FLOW_IDS`), `examples/worlds.ts`, `app/src/renderer/src/components/home/tiles.ts` (the five worlds and the Skyblock hand-over), `docs/guide/creator.md` "Make a world", `docs/guide/worldgen.md` "Make a world in a few questions" | Five flows of two to four questions each write loose elements: a `world_preset` in `#minecraft:normal`, its English name, its own noises (`<ns>:<id>/noise/*`), density functions (`<ns>:<id>/*`), noise settings (`<ns>:<id>/terrain`, the surface rule inline) and, for caves, a dimension type (`ownDimensionType` from `starters/dimension.ts`). Only density function types both targets have are used (no `interpolated`). The Nether and End are vanilla by id; biomes are vanilla by id. The answers are not kept. |
| C2 | The live world map | `app/src/renderer/src/terrain/` (`LiveMap.tsx`, `WorldMap.tsx`, `SideCut.tsx`, `CompareView.tsx`, `client.ts`, `worker.ts`, `view-store.ts`, `walk-in.ts`, `hosts.ts`), ADR 0119 D5 to D9 | One worker, requests by region with a cancel token, coarse pass first; the seed per project in the view store; **Walk in it** to Try it; **Compare with vanilla** needs the jar. |
| C3 | The engine | `packages/terrain/` (`CLAUDE.md`, `src/api.ts`), ADR 0119 findings | Node: coarse biome map 49 to 54 ms, full 642 to 744 ms, side cut 156 to 161 ms; Height full 15 to 16 s (coarse first). 26.4-snapshot-7's biome layout approximate; carvers and structure pieces not drawn; features "about there". |
| C4 | Expanders and lowering | `packages/plugin-api/src/contributions.ts` (`ProjectExpander`, `ElementPatch`, lines 397 to 502) | An expander patches copies of existing elements only. A kind's `lower()` returns any number of files. So `msm:world_design` lowers itself (ADR 0139 D1). |
| C5 | Worldgen plugin | `packages/plugins/worldgen/src/` (`kinds/index.ts`, `kinds/defaults.ts`, `kinds/per-target.ts`, `lowering/index.ts`, `lowering/paths.ts`, `templates/worlds.ts`, `search.ts`, `validators.ts`) | Every worldgen kind lowers 1:1 today. The design's lowering goes in a new folder `src/design/` so it does not touch the 1:1 lowering. |
| C6 | Target facts | `packages/plugin-api/src/target.ts` (`WorldgenFacts` line 536: `featureSteps`, `noiseSettingsDefaultBlock`, `vanillaFeatureOrder`, `dimensionHeight`, `terrainPreview`; `WorldFacts` line 1788), `packages/plugin-api/package.json` 1.37.0 | Nothing names the router fields, the overworld's density function ids, the vanilla biomes with a climate class, the structures and their `has_structure` tags, or the ore features by ore. These become `WorldgenFacts.designer?` in **plugin API 1.38.0**. |
| C7 | Parity | `fixtures/worldgen-parity/` (`make_fixture.py`, `expectations.json`, `mc-26.3/`, `mc-26.4/`), `engine-mod/parity/src/main/java/dev/mcsupermods/parity/WorldgenParityTest.java`, `engine-mod/parity/src/mc/<mc>/java/.../WorldgenLevels.java`, `packages/terrain/test/parity.test.ts` | The pattern to copy: projects written by a script, lowered files beside them, a GameTest that builds its own level per dimension and seed and records biomes and columns, a Vitest that plays them at ADR 0119 D13's floors. |
| C8 | Budgets after B792 | `tools/check-size/index.ts`, `app/test/ai-prompt-truth.test.ts`, `app/test/search/golden-queries.json` | `app.asar` 28.7 of 32 MB; renderer 19.2 of 21; first paint 5.4 of 6 MB (stop line 5.5); AI prompt 110,216 of 110,300 characters; 74 e2e spec files in `app/e2e/`. |
| C9 | Live view audit | `docs/LIVE-VIEW-AUDIT.md` | 128 kinds, 119 with a live view. The new kind's line is B922's. |

Outside the code: nothing was looked up on the web for this plan. The field names below come from the vendored mcdoc of each target (`packages/targets/mc-<v>/`) and ADR 0119's spike; anything the spike B920 does not measure is "(verify at implementation)".

## 2. Decisions

[ADR 0139](adr/0139-world-designer.md) D1 to D15, in short: a new kind `msm:world_design` in `@msm/plugin-worldgen`, plain values, lowered by its own `lower()` (D1, D2); two kinds of land, **MCSuperMods land** (default, previews without the jar) and **Minecraft's land, reshaped** (vanilla density functions by id) (D3); the controls (D4); biome mixes by MSM's own allocator, **Like Minecraft** through the vanilla preset (D5); ores and structures only in land kinds of my own (D6); the screen (D7); the flows write designs with the same bytes (D8); **See the files** and the one-way **Make them my own files** (D9); entry points (D10); facts in 1.38.0 (D11); live view (D12); the parity fixture and "no dead control" (D13); budgets (D14); One mode (D15).

Vetoable defaults to tell the user at the close: one-way hand-off (D9); vanilla biomes keep their ores and structures, no global changes (D6); the five flows become presets of the designer (D8).

## 3. Spike questions (B920 answers each with a measurement or "no")

| # | Question |
|---|---|
| S1 | For each control of ADR 0139 D4: which file and field it writes on each kind of land, its range, and whether moving it end to end changes the real game's world monotonically in the stated direction (measured on the real server on both targets at three seeds: land share, the 95th percentile of surface height, air below sea level, ocean columns, river columns). A control that is not monotonic is dropped or re-specified. |
| S2 | **Minecraft's land, reshaped**: which overworld density function ids (by name, from the jar of each target) can be wrapped by reference with `add`/`mul`/`clamp` offsets and scales and still give a sound world (no floating sea, no spawn in the void); which of them differ between 26.3 and 26.4-snapshot-7. |
| S3 | The biome allocator: turning shares and a biome size into `multi_noise` points; measured share of each biome on the game against the asked share (target within 5 points for shares of 10 % or more); how it behaves with one biome and with twenty. |
| S4 | Land kinds of my own: a biome written by MSM with vanilla placed feature ids per step in `vanillaFeatureOrder`'s order; no "Feature order cycle" with vanilla biomes on either target; ores "more" through own placed features over vanilla configured features by id; structures through `has_structure` tag entries: does a village start in an own biome on both targets. |
| S5 | Ore veins and aquifers as per-world flags in noise settings on both targets; deepslate depth through the surface rule or the router; carvers on both targets (do 26.x biomes still carry `carvers`; if so, how "How many caves" reaches them) (verify at implementation). |
| S6 | World height: own dimension type within `dimensionHeight`; does the World Type keep the overworld's sky, beds and portals with an own dimension type; what changes for spawn. |
| S7 | The flows as designs: can each of the five flows' outputs, at every answer, be produced byte for byte by one parameterised recipe; list any answer that cannot. |
| S8 | The recogniser: the number of answer combinations of the five flows and the time to match a project's files against them (target under 200 ms for a project). |
| S9 | Speed while dragging, in an Electron worker on the cloud machine: the coarse map after one control change for each kind of land (target 250 ms), the full biome map (2 s), Height coarse; what the worker can reuse between two drags (noise instances by id, ADR 0119 WS14). |
| S10 | 26.4-snapshot-7: the field and type differences the lowering must follow (`default_block`, `interpolated`, the router field names, F1 to F4 of ADR 0119), and the biome layout's match on designed worlds. |
| S11 | The parity fixture's shape: 12 to 16 designs at the ends and middle of each group, three seeds; GameTest time on CI (the `engine-mod` job is about 5.7 times slower than the cloud machine). |
| S12 | Facts: the exact list for `WorldDesignerFacts` per target, each id taken from the target's own vendored data or registries, none from memory. |

## 4. Rules for every brief below

- Version facts only in `packages/targets`; `@msm/terrain` and the worldgen plugin hold no version literal (ADR 0119 D3). The flows' existing literals stay where they are.
- Clean room: MSM writes its own land, biomes and features; vanilla ids by reference only; never a vanilla file copied into a project, an export, a fixture or a test (ADR 0119 D2).
- The designer screen and the design's lowering load lazily; first paint does not grow. Each app brief runs `node tools/check-size/index.ts` from an empty `app/out` and reports the numbers; stop above `app.asar` 31 MB, renderer 20.8 MB or first paint 5.5 MB.
- The findable rule (HANDOFF "Rules for every brief"): every control, button and preset has search words.
- Every view says what it left out by name (ADR 0119 D6: "Silence is not allowed").
- Tests that do real engine work carry explicit timeouts with their measurements in a comment.
- Seam stubs: B926 leaves `HandOff.tsx` and `DesignerEntry.ts` as stubs that B925 and B927 fill, so the waves do not touch the same files.
- British English, no emojis, TypeScript strict; Biome; commits authored as the user (HANDOFF), no trailer lines.

## 5. Order

| Wave | Briefs, in parallel | Needs |
|---|---|---|
| W0 | B920 (alone) | |
| W1 | B921, B922 | B920 merged; the plan and ADR 0139 amended from its report |
| W2 | B923, B926 | B921, B922 |
| W3 | B924, B925 part 1, B927, B928 | B923 (all four), B926 (B925, B927) |
| W3b | B925 part 2 | B924 (its `world-recognise.ts`) |
| W4 | B929 | W3 |
| W5 | B930 (main session) | W4 |

File owners never overlap inside a wave. B928 holds the Gradle slot in W3. The picture quality plan (`docs/PLAN-picture-quality.md`) can run beside any wave of this one, except that B929 and B948 both touch `CHANGELOG.md`, `app/test/search/golden-queries.json` and `docs/guide/README.md`, so they never run at the same time.

## 6. The briefs

### B920 Spike: what a world design can move, measured (wave W0; Opus, high; Gradle)

- **Purpose:** answer S1 to S12 on the real game and in the engine before any code is planned in detail.
- **Owner files:** new `docs/reference/spikes/b920/README.md` (answers S1 to S12, each with its numbers, the commands and the seeds), `docs/reference/spikes/b920/spike-src/` (throwaway: a script writing designs as plain worldgen files, a GameTest or server run that measures them, the Electron worker timing harness); nothing under `packages/`, `app/` or `engine-mod/src` is changed (the measuring GameTest may live in the spike folder and be run against `engine-mod/parity` by a local copy).
- **Method:** reuse `fixtures/worldgen-parity/make_fixture.py`'s way of writing projects and `WorldgenLevels` for levels per seed; read vanilla density function ids from the Loom cache jar of each target at run time and record ids only.
- **Out of scope:** the kind, facts, UI, any committed product code.
- **Exit criteria:** every S question answered with a measurement or "no, because"; a table "control, land kind, file and field, range, measured direction on 26.3 and 26.4, kept or dropped"; the draft `WorldDesignerFacts` interface and its values for both targets with their sources; timings for S9 in an Electron worker; a recommendation per flow for S7; the amendments the orchestrator should make to ADR 0139 and this plan listed at the end. No vanilla file in the commit.

### B921 Plugin API 1.38.0 and the designer facts (wave W1; Opus, medium)

- **Purpose:** the facts of ADR 0139 D11 on both targets.
- **Owner files:** `packages/plugin-api/src/target.ts` (`WorldDesignerFacts`, `WorldgenFacts.designer?`, every member `@experimental`, TSDoc saying "Since 1.38.0 (ADR 0139 D11)"), `packages/plugin-api/package.json` and `CHANGELOG.md` (1.38.0; the next free minor if another brief took it first), `packages/plugin-api/test/*` for the new type's shape test if the package has one for facts; `packages/targets/mc-26.3/` and `packages/targets/mc-26.4/` (the values from B920's report, each with its source in a comment), `packages/targets/test/` (both targets carry the fact; every id resolves in that target's vendored registries or data), `tools/new-target/verify.ts` if it lists worldgen facts.
- **Out of scope:** the worldgen plugin, the app.
- **Exit criteria:** `pnpm --filter @msm/plugin-api test`, `pnpm --filter @msm/targets test` (and the per-target packages) green; `pnpm typecheck`, `pnpm lint`; every id in the fact found in the target's vendored data by a test; root `CLAUDE.md` plugin API line updated within its 70 lines.

### B922 Format: the `msm:world_design` kind (wave W1; Opus, medium)

- **Purpose:** the kind, its schema and a stub lowering, so the lowering and the screen can be built side by side.
- **Owner files:** new `packages/schemas/mcdoc/msm/world_design.mcdoc` (every control of ADR 0139 D4 as amended by B920, plain values with ranges and defaults, `land: 'msm' | 'minecraft'`, `biomes` as `{ biome, share }[]`, `lands` (land kinds of my own: name, look preset, top block, ores per ore, structures), `height`, `more` for the More options numbers), `packages/schemas/mcdoc/msm/symbols.json` if kinds are listed there; `packages/plugins/worldgen/src/kinds/index.ts` and `kinds/defaults.ts` (the kind, `previewKind: 'worldgen_map'`, its default data = the Blank preset), new `packages/plugins/worldgen/src/design/index.ts` exporting `lowerWorldDesign(element, target): OutputFile[]` as a **stub** that returns the files of the Islands flow's default answers (copied from the flow's output through the library is not allowed across plugins: write the stub's files by hand in `design/stub.ts`), `packages/plugins/worldgen/test/design-kind.test.ts`; `docs/LIVE-VIEW-AUDIT.md` (the line; 129 kinds, 120 with a live view) and the kind count in root `CLAUDE.md` and `docs/CLAUDE.md` if they state it.
- **Out of scope:** the real lowering (B923), the screen (B926), flows (B924).
- **Exit criteria:** a project with a design validates, lowers (stub) and exports as a data pack and as a content jar on both targets; schema round-trip test (sorted keys, 2-space); `pnpm --filter @msm/schemas test`, `pnpm --filter @msm/plugin-worldgen test`, typecheck, lint; the count tests that count kinds updated, not skipped.

### B923 The design's lowering (wave W2; Opus, high)

- **Purpose:** ADR 0139 D2, D3, D5 and D6: every control lowered to real files on both targets.
- **Owner files:** `packages/plugins/worldgen/src/design/` (replace the stub: `land-msm.ts` (the parameterised recipe of the five flows' land, rewritten in the plugin from the data format, not imported from the library), `land-minecraft.ts` (wrapping vanilla density functions by the fact's ids), `biomes.ts` (the allocator), `lands.ts` (land kinds of my own: biome files, features per step in `vanillaFeatureOrder` order, own placed features for "more", `has_structure` tag entries), `height.ts` (own dimension type when needed), `preset.ts` (world preset, the `#minecraft:normal` entry, lang), `index.ts`), `packages/plugins/worldgen/src/validators.ts` (design problems in plain words: no biome, shares not adding up are normalised with a note, a feature order cycle, a height outside the fact), `packages/plugins/worldgen/test/design-*.test.ts` and goldens under `packages/plugins/worldgen/test/fixtures/design/` (`UPDATE_GOLDENS=1`).
- **Out of scope:** the flows (B924), any app file.
- **Exit criteria:** goldens for Blank, each of the five flow presets and **Like Minecraft** on both targets; the **no dead control** test (ADR 0139 D13): each control moved end to end changes the lowered files; the lowered files of every golden play through `@msm/terrain` without an `unsupported()` entry the design itself caused (a test in `packages/terrain/test/design.test.ts` is allowed only as a read of the worldgen plugin's goldens, so `@msm/terrain` gains no dependency); lowering a design under 20 ms (median of 50, cloud machine); no vanilla file anywhere; package tests, typecheck, lint.

### B926 The World designer screen (wave W2; Opus, high)

- **Purpose:** ADR 0139 D7, D12, D15: the kind's Studio as one screen of controls over the live map.
- **Owner files:** new `app/src/renderer/src/studios/world-designer/` (`WorldDesigner.tsx`, `controls.tsx`, `presets.ts` (the strip: Blank, the five flows' presets as data, Like Minecraft), `design-model.ts` (pure: control values to element data, ranges, which controls each land kind shows), `HandOff.tsx` (stub returning `null`, filled by B925), `DesignerEntry.ts` (stub, filled by B927), `words.ts`), `app/src/renderer/src/studios/studio-registry.ts` (register for `msm:world_design`, lazy `import()`), `app/src/renderer/src/terrain/client.ts` only if a throttle helper is needed (say so in the report), `app/test/world-designer/*.test.ts`.
- **Behaviour:** controls in a left column with **More options** at the bottom of each group; the map large on the right with Biomes, Height and Side cut; dragging sends a coarse request at most every 100 ms and a full one on release; the notes line lists what is left out; **Walk in it** and **Compare with vanilla** reuse `terrain/walk-in.ts` and `CompareView.tsx`; until B923 merges the map draws the stub's files.
- **Out of scope:** the hand-off buttons (B925), Home, palette, search and Try it (B927), the lowering (B923).
- **Exit criteria:** unit tests of `design-model.ts` (every control writes its field; hidden controls per land kind); a component test that a drag of **How much land** sends coarse requests no more often than every 100 ms and a full request on release; the measured time from a control change to the coarse map in the built app under `xvfb-run` (report; budget 250 ms); `node tools/check-size/index.ts` from an empty `app/out` with first paint unchanged and the new chunk's size reported; `pnpm --filter @msm/app test`, typecheck, lint.

### B924 Make a world writes designs; the recogniser (wave W3; Opus, high)

- **Purpose:** ADR 0139 D8.
- **Owner files:** `packages/plugins/library/src/starters/custom-world.ts` (each flow writes one `msm:world_design` with its answers mapped onto controls), `packages/plugins/library/src/starters/index.ts` (a new Creator flow **World designer** in the Worlds group: a design from a preset), `packages/plugins/library/src/examples/worlds.ts` (the five examples as designs), new `packages/plugins/library/src/starters/world-recognise.ts` (given a project's worldgen elements, the flow and answers whose output equals them byte for byte, or none), `packages/plugins/library/test/world-flows-design.test.ts` (every answer of every flow: the design lowers to the bytes the old flow wrote, kept as goldens before the change), the `examples/` mirror (`UPDATE_GOLDENS=1`).
- **Out of scope:** the app's button for the recogniser (B925), Home tiles (B927).
- **Exit criteria:** the byte-equality test green for every answer, or each difference listed with B920's reason and accepted by the orchestrator; the recogniser finds all five examples' old files and nothing in `fixtures/worldgen-parity`, under 200 ms per project; library and worldgen tests, typecheck, lint.

### B925 See the files and Make them my own files (wave W3; Opus, medium)

- **Purpose:** ADR 0139 D9 and the recogniser's button.
- **Owner files:** `packages/core/src/commands/` (a new command `expandWorldDesign`: replaces the design with the elements its lowering's files map to, one undo step; `packages/core/test/expand-world-design.test.ts`), `app/src/renderer/src/studios/world-designer/HandOff.tsx` (fill the stub: **See the files**, **Make them my own files** with its one-way sentence), `app/src/renderer/src/studios/worldgen/` (a read-only banner "Made by the world design <name>" with **Open the World designer**, in the file that renders Studio banners; name it in the report), and, as **part 2** after B924 merges, the Studio banner for old flow worlds: **Open in the World designer** when `world-recognise.ts` matches; tests under `app/test/world-designer/`.
- **Out of scope:** `WorldDesigner.tsx` itself, entry points (B927).
- **Exit criteria:** undo restores the design byte for byte; the expanded elements lower to the same files as the design did (test); the read-only view refuses edits; app and core tests, typecheck, lint.

### B927 Where people find it (wave W3; Opus, medium)

- **Purpose:** ADR 0139 D10.
- **Owner files:** `app/src/renderer/src/components/home/tiles.ts` (**Design my own world** first under Make a world), `app/src/renderer/src/studios/world-designer/DesignerEntry.ts` (fill the stub: create a design from a preset and open it), the palette's command list file (name it in the report), `packages/plugins/worldgen/src/search.ts` (words for the kind, every control and preset), `app/src/renderer/src/tryit/grounds.ts` (designs listed in My world generation by their names), tests beside each.
- **Out of scope:** `custom-world.ts` and `starters/index.ts` (B924), the guide (B929).
- **Exit criteria:** search finds the designer for "design a world", "world designer", "bigger continents", "more caves", "no structures" (tests in the worldgen plugin's search tests); Home and palette open a new design in two clicks; Try it lists a design; app and worldgen tests, typecheck, lint.

### B928 The parity fixture and its GameTest (wave W3; Opus, high; Gradle)

- **Purpose:** ADR 0139 D13 on the real game.
- **Owner files:** new `fixtures/world-designer-parity/` (`make_fixture.py` or a TypeScript writer that lowers the designs through the worldgen plugin; `mc-26.3/` and `mc-26.4/` projects and their lowered data; `expectations.json`; `README.md` with the table of designs), new `engine-mod/parity/src/main/java/dev/mcsupermods/parity/WorldDesignerParityTest.java` (reusing `WorldgenLevels`; biomes and columns as `WorldgenParityTest`, plus the direction checks of S1), the parity build's resource step for the fixture, the CI step in `.github/workflows/ci.yml`'s `engine-mod` job (next to the worldgen parity step), new `packages/terrain/test/design-parity.test.ts`; grep for code that counts fixture folders first (HANDOFF "Live world generation lessons").
- **Out of scope:** product code.
- **Exit criteria:** `./gradlew -p parity build` and the GameTest on 26.3 and 26.4 locally; the Vitest at ADR 0119 D13's floors on 26.3, the `multi_noise` biome cells reported on 26.4; every control's direction holds on the game; the run's time recorded with the CI factor; no vanilla file in the fixture.

### B929 e2e, guide, AI helper lines, search queries and changelog (wave W4; Opus for e2e and the prompt, Sonnet for the guide)

- **Owner files:** new `app/e2e/world-designer-path.spec.ts` (Home, Design my own world, drag How much land, the map changes, Walk in it, See the files, Make them my own files and undo); new `docs/guide/world-designer.md`; `docs/guide/creator.md` "Make a world", `docs/guide/worldgen.md`, `docs/guide/live-world.md`, `docs/guide/README.md`; a topic file in `packages/ai/src/prompt/` and its truth test, paid for by trims (or a raise line in ADR 0125 D7); `app/test/search/golden-queries.json` (eight queries); `CHANGELOG.md` `[Unreleased]`.
- **Exit criteria:** the e2e green under `xvfb-run -a` twice in a row; the AI prompt truth tests and budget green; the search golden test's first-place rate not lower than before; guide pages link from `README.md`; lint.

### B930 Close (wave W5; main session)

ADR 0139 accepted with findings (each decision's outcome, the spike's answers, limits as found, measured budgets, parity rates); `docs/DESIGN.md` a new section at the end ("The World designer") and the worldgen section's link; `docs/LIVE-VIEW-AUDIT.md` and `docs/COVERAGE-AUDIT.md` lines; ROADMAP ticks and a Milestone Log row; HANDOFF (state, "Waiting on the user": the vetoable defaults of section 2 and a look at the designer, "Next"); root `CLAUDE.md` status line within 70 lines; this plan deleted with its notes moved to the ADR. Sizes from an empty `app/out`. **Release:** the next version after the close (1.5.22 if this batch closes first), cut once CI is green on the tip, published on the user's standing word.

### Reserves (only on the user's or the main session's word)

B931 the Nether and the End in a design; B932 global structure spacing and vanilla ore changes, with a warning that every world changes; B933 a Showcase card for a design; B934 carvers drawn on the map; B935 opening world types not made by the flows as a design (nearest preset); B936 to B939 free.

## 7. Limits to say in the guide

ADR 0139 L1 to L8, in plain words.

## 8. Notes from implementation

(Empty. Each brief adds its notes here; the orchestrator folds B920's report into sections 1 to 6.)
