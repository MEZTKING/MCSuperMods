# World designer part 2: plan and briefs

Orchestrator (Fable), 2026-12-07, at commit `395b137c` (1.5.25). Design: [ADR 0139](adr/0139-world-designer.md) "Part 2 (proposed)" (D16 to D27, limits L11 to L16). Brief ids **B1030 to B1044**, reserves **B1045 to B1049** (B1018 and B1019 are the client batch's reserves and B1020 is taken; B1030 to B1049 were free in ROADMAP, HANDOFF, DEVLOG and every ADR on 2026-12-07). **Start with the spike B1030** (Gradle) beside B1031 and B1038, which need nothing of it; fold the spike's answers into ADR 0139 Part 2 and into the briefs below before wave V1. **Folded on 2026-12-07:** ADR 0139 Part 2 is amended from B1030 (D16 to D20, D23, D24, L12, L13, the new L17, "Spike answers (B1030)"), and the briefs B1032 to B1037, B1041 and B1042 below carry its answers; wave V1 may start.

What this batch closes: the reserves of ADR 0139 the user accepted by the standing word "do all the recommended" (2026-12-07):

| Reserve | What | Carried by |
|---|---|---|
| B931 | The Nether and the End in a design (limit L6) | B1030 (S13 to S23), B1032, B1033, B1034, B1035, B1041, B1042 |
| B933 | A Showcase card for a design | B1031 (first paint room), B1040 |
| B934 | Carvers drawn on the map | B1030 (S24 to S27), B1036, B1037, B1041 |
| B935 | World types not made by the flows opened as designs, at the nearest preset | B1038 |

Folded in from ADR 0139's open findings (D24): wider ranges for the two weak controls (F3; B1030 S28, B1033, B1034, B1041), one map worker while a design is open (F8; B1039), `WORLD_DESIGN_PROBLEM_CODES` exported (F10; B1034), Minecraft's land's sea thresholds as target facts (B1030 S29, B1032, B1034). Left out (D24): the shore aquifer and beach border shortfalls (reserve B1047), F9 the designer's first open (by design), the in-game checks (the user's). **Not in scope:** B932, global structure spacing and vanilla ore changes, which waits for the user's own word.

## 1. What was checked, and what is true in the code

| # | Subject | Verified in | Finding |
|---|---|---|---|
| A1 | The design's lowering | `packages/plugins/worldgen/src/design/` (`index.ts`, `preset.ts`, `context.ts`, `land-msm.ts`, `land-minecraft.ts`, `land-special.ts`, `lands.ts`, `biomes.ts`, `height.ts`, `dimension-type.ts`, `types.ts`) | `worldPresetFile` writes `minecraft:the_nether` and `minecraft:the_end` as `VANILLA_NETHER` and `VANILLA_END` (`context.ts`: vanilla's `nether` and `end` settings and biome sources by id). Minecraft's land's ocean thresholds are a constant `SEA = { deepOcean: -0.455, ocean: -0.19, beach: -0.11 }` in `land-minecraft.ts`. |
| A2 | The format | `design/types.ts` (`WorldDesignData`), `packages/schemas/mcdoc/msm/world_design.mcdoc` | No Nether or End field; `hills_and_mountains.mountain_top` and `jagged` carry today's ranges. |
| A3 | Facts | `packages/plugin-api/src/target.ts` (`WorldDesignerFacts`, line 607), `packages/targets/mc-26.3/src/designer.ts`, `mc-26.4/src/designer.ts`, `packages/targets/mc-26.3/test/target.test.ts` | Plugin API 1.39.0. Overworld only: router fields, cell cache, noise settings fields, Minecraft's land, aquifer noises, vein and bedrock rules, three overworld carvers, 56 or 57 biomes, 47 structures, eight ores. |
| A4 | The designer and its map | `app/src/renderer/src/studios/world-designer/` (17 files; `DesignerMap.tsx` `designDimension`), `terrain/hosts.ts` (`DESIGN_DIMENSION = 'minecraft:overworld'`, `designHostKey`) | The map and the preview panel draw only the overworld stem. Two map workers while a design is open (F8). |
| A5 | The preview engine | `packages/terrain/src/api.ts` (`ColumnStage = 'terrain' \| 'surface' \| 'features'`), `CLAUDE.md` | No carvers (ADR 0119 WF5, WL4; reserve B593 not run). `api.ts` changes are reported to the orchestrator: this plan authorises B1036's (section 5). |
| A6 | The engine's other dimensions | ADR 0119 close | The Nether's land exact (heights gated), its cells 96.8 % for want of its cave carver; the End approximate (WL16: biomes and heights 52 %). Carver types `cave` and `canyon` on both targets (WF6). |
| A7 | The Showcase | `app/src/renderer/src/showcase/showcases.ts` (13 cards, world cards 11 to 13 a look round on a `generated` ground), `showcase/flow-clips.ts` (1,027 lines; the gallery card `world_designer` has a look and no clip), `components/home/gallery/flow-examples.ts`, `App.tsx` lines 115 and 255 | Both clip files are in the first paint (`App.tsx` imports `showcasesFor` and `exampleForStarter`, which imports `FLOW_CARDS`). `clip-player.ts`' `exampleTerrainFiles` passes `standIns: []`, so Four Climes (a design of its own) would need the Minecraft folder in a clip. |
| A8 | First paint | B1016's DEVLOG entry | 5,764,575 bytes, 2,593 under the stop line 5,767,168. Plugin message strings and search words sit in first-paint plugin chunks; a lazy import does not move them. |
| A9 | Opening old worlds | `packages/plugins/library/src/starters/world-recognise.ts` (704 lines, subpath `@msm/plugin-library/world-recognise`), `studios/world-designer/flow-world.ts` (`planFlowWorld`), `flow-world.worker.ts`, `flow-world-client.ts`, `studios/worldgen/MadeByDesign.tsx` (`FlowWorldBanner`) | Byte-exact only: a world not written by a flow, or edited since, gets no banner. |
| A10 | Parity | `fixtures/world-designer-parity/` (30 designs, groups `a` and `b`), `fixtures/worldgen-parity/`, `engine-mod/parity/src/main/java/dev/mcsupermods/parity/WorldDesignerParityTest.java`, `WorldgenParityTest.java`, seam `src/mc/<mc>/java/.../WorldgenLevels.java`, `packages/terrain/test/design-parity.test.ts`, `parity.test.ts`, `parity-fixture.ts` | The game sampled at the `terrain` status; heights and the top four scored against the game's base column (no carvers); `BELOW_FLOOR` holds the shore shortfalls. Cloud run 249 s (26.3) and 498 s (26.4); CI step `timeout-minutes: 25`. |
| A11 | Numbers | root `CLAUDE.md`, B1016 | 130 kinds, 121 with a live view; renderer 20.3 MB (stop line 20.8); `app.asar` about 29 MB of 32; AI prompt 110,064 of 110,300; 78 e2e spec files. |
| A12 | Examples | `packages/plugins/library/src/examples/worlds.ts` | Six world examples; Four Climes (`example_world_four_climes`) is the World designer flow at `preset: 'blank'`. |

## 2. Decisions and questions for the user

The decisions are ADR 0139's D16 to D27; its "Vetoable defaults (part 2)" lists eight defaults put to the user at the close. Work goes ahead on the standing word. Questions only the user can answer, asked at the close with the in-game checks:

1. A roof above 256 needs a Nether dimension type of the design's own that restates every Nether rule (B1030 S14; built in part 2 as D16 amended): keep it, or hold The roof at 256 inside vanilla's type?
2. **An End of my own** previews only with the Minecraft folder and lays its outer biomes about 80 % like vanilla's on 26.4 (L17): keep it on both targets as built, and is reserve B1045 (the 26.4 cause) wanted?
3. Should Nether land kinds of my own (Nether ores and structures in a design's own Nether biome) come next (reserve B1046)?
4. B932, global structure spacing and vanilla ore changes: still not wanted?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees, commits as the user with no credit lines and ` [skip ci]`, never `git config`, owner files complete, no loosened tests, no new dependency without the orchestrator's word, the world generation clean-room rules).

- **Read first:** root `CLAUDE.md`, the scoped `CLAUDE.md` of the area (`packages/terrain/CLAUDE.md` for every engine brief, `engine-mod/CLAUDE.md` for the Gradle briefs), the last DEVLOG entry, ADR 0139 in full (D1 to D15, "Close (B930)" and "Part 2 (proposed)" as amended by the spike), ADR 0119's limits and "Rules that stay", `docs/reference/spikes/b1030/README.md` once it exists (the S sections the brief names), and section 9 of this plan.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/COVERAGE-AUDIT.md`, `docs/DESIGN.md`, `docs/adr/`, `CHANGELOG.md`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`, `tryit/TryItView.tsx`, `tryit/tryit-store.ts`, `packages/sim/src/grounds/`. This plan names an owner for each one it needs (section 4); no brief here touches `App.tsx`, `TryItView.tsx` or `tryit-store.ts` (a brief that finds it must stops and reports).
- **Versions:** every version fact in `packages/targets` (`WorldDesignerFacts`, plugin API 1.40.0, B1032); the lowering and the engine read facts, never a version string. The parity GameTests keep version differences in the `WorldgenLevels` seam on both versions.
- **Vanilla data only:** a design lowers to world generation data; no Mixin, no runtime code, nothing replaces a vanilla file, no vanilla file is copied (ADR 0139 D2).
- **Clean room (world generation):** the carver code is written from the data format and from observation of generated chunks (B1030's datasets), never from a Mojang method body; deepslate's MIT source may be read and adapted with its licence line; vanilla files only from the user's jar at runtime, never committed.
- **Live view:** every brief that adds a control, a choice, a view or a card names its live view (ADR 0139 D25); lines for `docs/LIVE-VIEW-AUDIT.md` go in the notes.
- **Findable:** every new control, choice, button and card gets search words (the app's `studios/world-designer/words.ts` and its copy in `packages/plugins/worldgen/src/search.ts`, held in step by `app/test/world-designer/entry-search.test.ts`) and one query in the notes; B1043 owns the golden file.
- **One mode:** plain words, a one-line why per group, ids and exact numbers under **More options**, **Where it goes** on every control (ADR 0130, ADR 0139 D15).
- **First paint (D27):** every app brief measures first paint from an empty `app/out` before and after and reports both. After B1031, its measured figure is the batch's ceiling: a brief may add at most 500 bytes and stops and reports above that or above the stop line 5,767,168. New screen parts, worker code and the stand-ins stay lazy; plugin words are measured (they sit in first-paint plugin chunks).
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, the touched packages' tests, `node tools/check-deps/index.ts`; mcdoc changes `node tools/build-msm-mcdoc/index.ts --check`; library changes `UPDATE_GOLDENS=1` once, then a clean run; app briefs `pnpm --filter @msm/app build` and `node tools/check-size/index.ts` from an empty `app/out` (stop above 31 MB `app.asar`, 20.8 MB renderer, the first-paint ceiling above); Gradle briefs `./gradlew build`, `-Pmc=26.4` and `-PwithoutGeckolib`, and `./gradlew -p parity build`. `app/test/world-flows-design.test.ts` (the flows' 4,689 answers) passes unchanged in every brief.
- **Models:** Opus `claude-opus-5-5` at medium unless the brief says high; Sonnet `claude-sonnet-5-5` where said; a stuck brief is rerun at high.

## 4. Waves and the owner of each shared file

At most five executors at once across all plans, and **at most two that run Gradle**. Gradle briefs here: **B1030** and **B1041** only, never at the same time.

| Wave | Briefs (model, effort) | After | Notes |
|---|---|---|---|
| V0 | **B1030** spike (Opus, high; Gradle; **done**, 2026-12-07, folded) · **B1031** first paint room: clip scripts out of the first paint (Opus, medium) · **B1038** world types not made by the flows, at the nearest preset (Opus, high) | nothing | Three executors. B1031 and B1038 need nothing of the spike. The orchestrator folds B1030's answers into ADR 0139 Part 2 and this plan before V1. |
| V1 | **B1032** plugin API 1.40.0 and the facts (Opus, medium) · **B1033** format: `nether`, `end`, wider ranges (Opus, medium) · **B1036** carvers in `@msm/terrain` (Opus, high) · **B1040** the Showcase card (Opus, medium) | B1030 folded; B1040 after B1031 | B1038 may still run (five at most). |
| V2 | **B1034** the lowering: the Nether, the End, wider ranges, codes exported (Opus, high) · **B1037** carvers on the map and in Try it (Opus, high) | B1032 and B1033 for B1034; B1036 for B1037 | |
| V3 | **B1035** the designer: the Nether and the End, the map's dimension (Opus, high) · **B1041** parity on the game: the Nether and the End, carved cells, the new ranges (Opus, high; Gradle) · **B1042** library: a world example with its own Nether (Opus, medium) | B1034 and B1038 for B1035; B1034 and B1036 for B1041; B1034 for B1042 | B1035 after B1037 too (it owns `terrain/hosts.ts` after it). |
| V4 | **B1039** one map worker while a design is open (Opus, medium) | B1035, B1037 | May run beside B1041. |
| V5 | **B1043** e2e, guide, search, AI helper lines, audit lines, changelog lines (Opus for e2e and the prompt, Sonnet for the guide) | B1035 to B1042 | |
| V6 | **B1044** close (main session) | B1043 | A release. |
| Reserve | **B1045** to **B1049** (section 6) | | Only on the main session's or the user's word. |

The shared files and who owns each (anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them):

| Shared file | Owner |
|---|---|
| `docs/reference/spikes/b1030/` (new, all) | B1030 |
| `app/src/renderer/src/showcase/showcases.ts`, `showcase/flow-clips.ts`, new `showcase/scripts/` (or the name B1031 chooses for the lazy scripts), `showcase/ShowcaseGallery.tsx`, `ClipView.tsx`, `components/home/gallery/flow-examples.ts`, `HomeGallery.tsx`, `card-picture.ts`, `gamehub/Catalogue.tsx` (import lines only), `search/ResultPreview.tsx`, `search/sources/showcases.ts` (import lines only), `app/test/components/showcase/` | B1031 in V0, then B1040 (V1) for `showcases.ts`, `flow-clips.ts` and the scripts module |
| `showcase/clip-player.ts`, `showcase/land-still.ts`, `showcase/still-cache.ts` | B1040 |
| `packages/plugins/library/src/starters/world-recognise.ts`, new `starters/world-nearest.ts`, `packages/plugins/library/package.json` (the subpath export), `studios/world-designer/flow-world.ts`, `flow-world.worker.ts`, `flow-world-client.ts`, `host.ts`, new `studios/world-designer/NearestWorldCard.tsx`, `studios/worldgen/MadeByDesign.tsx`, `packages/core/src/commands/` (the world design commands only), `app/test/world-designer/flow-world.test.tsx` | B1038 (V0 to V1); then the four `studios/world-designer/` files B1035 |
| `packages/plugin-api/src/target.ts`, `index.ts`, `version.ts`, `package.json`, `CHANGELOG.md`, the API report; `packages/plugin-kit` API stability table; `packages/targets/mc-26.3/src/designer.ts`, `mc-26.4/src/designer.ts`, `packages/targets/mc-26.3/test/target.test.ts` and the 26.4 one | B1032 |
| `packages/schemas/mcdoc/msm/world_design.mcdoc`, its conformance cases, `symbols.json`; `packages/plugins/worldgen/src/design/types.ts`, `src/kinds/defaults.ts`, `packages/plugins/worldgen/test/design-kind.test.ts` | B1033 |
| `packages/terrain/src/` (all but `index.ts` re-exports, which B1036 may add to), new `packages/terrain/src/carvers/`, `packages/terrain/test/` (new carver tests only; `parity.test.ts`, `design-parity.test.ts`, `parity-fixture.ts` read-only) | B1036 |
| `packages/plugins/worldgen/src/design/` (all but `types.ts`; new `nether.ts`, `end.ts`), `src/validators.ts`, `src/index.ts`, `test/design-goldens.test.ts`, `design-controls.test.ts`, `design-validators.test.ts`, `lowering.golden.test.ts` | B1034 |
| `app/src/renderer/src/terrain/` (all but `hosts.ts` and `walk-in.ts` after V2), `packages/sim/src/grounds/generated.ts`, `app/src/renderer/src/tryit/session-source.ts` and the generated-ground glue in `tryit/` (not `TryItView.tsx` or `tryit-store.ts`), `studios/worldgen/MapLine.tsx`, `app/test/` terrain and Try it ground tests | B1037; `terrain/hosts.ts` B1037 in V2 (the carver kind's host), then B1035 in V3, then B1039 in V4 |
| `app/src/renderer/src/studios/world-designer/` (all, after B1038), `terrain/hosts.ts` (V3), `terrain/walk-in.ts`, `tryit/GroundPicker.tsx`, `packages/plugins/worldgen/src/search.ts`, `app/test/world-designer/` (but `flow-world.test.tsx` after B1038) | B1035; then B1039 for `DesignerMap.tsx`, `map-requests.ts`, `terrain/client.ts`, `terrain/hosts.ts` |
| `fixtures/world-designer-parity/` (all), `fixtures/worldgen-parity/expectations.json` and `make_fixture.py`, `engine-mod/parity/src/main/java/dev/mcsupermods/parity/WorldDesignerParityTest.java`, `WorldgenParityTest.java`, `engine-mod/parity/src/mc/26.3/java/.../WorldgenLevels.java` and the 26.4 one, `engine-mod/parity/build.gradle.kts` (its tasks), `packages/terrain/test/design-parity.test.ts`, `parity.test.ts`, `parity-fixture.ts`, `.github/workflows/ci.yml` (the parity steps' timeouts) | B1041 |
| `packages/plugins/library/src/examples/worlds.ts`, `src/search/keywords.ts`, the `examples/worlds/` mirror | B1042 |
| new `app/e2e/world-designer-2-path.spec.ts`, `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/worlds.ts` and the pins, `app/test/ai-prompt-truth.worlds.test.ts`, `docs/guide/`, `docs/site/.vitepress/config.ts` | B1043 |

Merge order inside a wave: B1032 before B1033 if both touch a test that reads the facts; B1036 before B1037; B1037 before B1035 (`terrain/hosts.ts`); B1034 before B1035, B1041 and B1042.

## 5. The briefs

### B1030 Spike: the Nether, the End and carvers, measured on the game (wave V0; Opus, high; Gradle)

- **Purpose:** answer S13 to S29 on 26.3 and 26.4-snapshot-7 before anything is built, and write the datasets B1036 tests against.
- **Read first:** ADR 0139 in full (D2, D3, D5, D6, D11, D13, D14, "Close (B930)", "Part 2 (proposed)"); `docs/reference/spikes/b920/README.md` (the shape of the README and the measures S1 and S11 used); ADR 0119 WF5, WF6, WL4, WL16 and D13; `engine-mod/CLAUDE.md`; `packages/terrain/CLAUDE.md`; `fixtures/world-designer-parity/README.md` (the `WorldgenLevels` seam and its sampling).
- **Owner files:** new `docs/reference/spikes/b1030/` only (`README.md`, `spike-src/` with throwaway designs written by hand, a throwaway GameTest mod built against `engine-mod/parity`, a throwaway TypeScript carver prototype, `results/<target>/`). Nothing else in the repository changes.
- **Questions:**
  - **The Nether.** S13: a World Type whose `minecraft:the_nether` stem names noise settings and a biome source of its own, with the dimension type `minecraft:the_nether` by id: does it load on both targets, do portals link both ways at the coordinate scale (built in each dimension, a GameTest teleport and `PortalForcer` search, or the nearest observable), and do fortresses and bastions start in its vanilla biomes? S14: the same with a Nether dimension type of its own (another height or roof): load, portal linking, beds exploding, water evaporating, piglins safe; go or no-go for D16's own roof. S15: an MCSuperMods Nether recipe (MSM's own noises and density functions; written in `spike-src/`): does each control (How open, The lava sea, The roof, The rock, How big are the biomes) move its measure (cavern air share, lava sea surface, ceiling height, rock share, biome changes a km) in its stated direction at three seeds; the table of each control's file and field. S16: MSM's allocator over (a) MSM's own Nether climate noise (measure its quantile table once, as B920's `cdf-26.3.json`) and (b) vanilla's Nether climate noises (their quantile table per target, a fact): shares within D5's accuracy for one, three and five biomes? S17: the Nether's chunk time at the `terrain` status, MSM's against vanilla's.
  - **The End.** S18: a World Type whose `minecraft:the_end` stem is changed (vanilla's `end` settings with a biome source of data; a term of its own over vanilla's island density): does the dragon spawn at the first entry, do the pillars and their crystals stand, does the exit portal form, do gateways appear and lead to the outer islands, do End cities start? S19: which outer island terms are sound (more, fewer, bigger) without touching the middle island. S20: can a biome source of data keep `the_end` biome at the middle island where the fight needs it (or does the fight not need it)? S21: what the game does with a World Type that leaves out the Nether or the End (recorded only; D17 offers neither).
  - **Both.** S22: which Minecraft ids an MCSuperMods Nether names (the bedrock floor and roof rules, any noise), so D18 knows whether B937's stand-ins must grow. S23: can the parity seam `WorldgenLevels` generate a World Type's Nether and End stems on both versions, and what of the dragon fight a GameTest can observe.
  - **Carvers.** S24: ground truth on both targets at three seeds: the cells the game's carvers change, for the clusters of `fixtures/world-designer-parity` (Blank, caves many, a land kind of my own with and without carvers), for `fixtures/worldgen-parity`'s overworld dimensions and for the Nether; read as the difference between a chunk before and after the game's carver step (name the status; verify at implementation); per chunk and per cell, with lava and water; written to `results/<target>/carvers-*.json` in a form B1036's tests can read. S25: a throwaway carver prototype in TypeScript written from the configured carver's data format and the observations of S24 only: the cell match (carved in both over carved in either) and the per-chunk carved share it reaches; what was learned about how a chunk's carvers are seeded and which neighbouring chunks carve into it; go for "exact" (95 % or more on 26.3) or "about right". S26: carved cells below the configured lava level, and carved cells under the sea or beside an aquifer: lava, water or air, as observed. S27: in an Electron worker as B920 S9 did, today's Side cut, full Height pass and Try it ground of 3 x 3 chunks on Blank, and the prototype's cost on each.
  - **Folded findings.** S28: for **How tall are the mountains** and **How jagged**, the end values that move h95 and land roughness by at least 10 % end to end on both targets without reaching the build limit, with the flows' old values unchanged. S29: Minecraft's land's ocean thresholds (deep ocean, ocean, coast) on both targets, read as B920 S2 did.
- **Answers:** each of S13 to S29 go, go with a change, or no-go, with its evidence file; the drafted additions to `WorldDesignerFacts` (D23) with values for both targets, every id from the targets' vendored registries; "What this changes in each brief", brief by brief (B1032 to B1042).
- **Live view:** none (a spike).
- **Exit criteria:** every question answered on both targets with evidence in `results/`; the README's sections above; no file outside `docs/reference/spikes/b1030/` changed; the throwaway build referenced by no real build; build outputs deleted.
- **Out of scope:** product code; changing ADR 0139 or this plan (the orchestrator folds the report).
- **Not beside:** any other Gradle brief of any plan if two already run.

### B1031 First paint room: the clips' scripts out of the first paint (wave V0; Opus, medium)

- **Purpose:** win at least 8 kB of first paint with no visible change, so the batch (and B1040's card) has room (ADR 0139 D21, D27).
- **Read first:** section 3; ADR 0118 D3, D4 and D12; ADR 0129 D1 and D2; ADR 0126 D4 (as amended) and B954's and B1016's DEVLOG entries (how first paint was won before); `app/CLAUDE.md`.
- **Owner files:** the B1031 rows of section 4. Not `App.tsx`: keep `showcase/showcases.ts`' exported names (`SHOWCASES`, `showcasesFor`, `showcaseModName`) and `flow-examples.ts`' `exampleForStarter` where `App.tsx` imports them.
- **Scope:** split each clip into an eager index line (id, title, sentence, example id, **Make this**, mod name, and whatever the gallery and search need to show a card without playing it) and its lazy script (ground, set-up, steps, camera, captions, still tick, length), loaded with the clip view (`ClipView`, `land-still`, the gallery's lazy chunk); the same for `flow-clips.ts`' clips; `validateClip` and the tests that play every clip on both targets read the scripts through the lazy module. Search entries and `ResultPreview` keep their words.
- **Live view:** unchanged (the same clips, stills and cards; the e2e `showcase-path` and the gallery's tests prove it).
- **Exit criteria:** section 3's; first paint lower by at least 8 kB from an empty `app/out` (report before and after, and the new chunk's size); every showcase and gallery test green, the clips still played to their end on both targets; e2e `showcase-path` green under `xvfb-run -a`; no change to any clip's script (a test compares the scripts before and after).
- **Out of scope:** new cards (B1040); `App.tsx`.
- **Not beside:** any brief touching `showcase/` or `components/home/gallery/`.

### B1032 Plugin API 1.40.0 and the facts (wave V1; Opus, medium)

- **Purpose:** the version facts of D23, as the spike drafted them.
- **Read first:** section 3; ADR 0139 D11 and D23 as amended; B1030's drafted facts; `packages/plugin-api/CLAUDE.md`; `packages/targets/CLAUDE.md`.
- **Owner files:** the B1032 row of section 4.
- **Scope:** `WorldDesignerFacts.nether?` and `end?` (types `NetherDesignerFacts`, `EndDesignerFacts`, exactly the interfaces of B1030 README "The drafted facts"), `minecraftLand.seaThresholds` `{ deepOcean, ocean, coast }`, every member `@experimental`; values for both targets in `designer.ts` from `docs/reference/spikes/b1030/results/<target>/facts-draft.json` (the same values on both targets: `seaThresholds` -0.455, -0.19, -0.11; `nether.biomes` the five with plain names, sorted by id; `nether.carvers` `['minecraft:nether_cave']`; `nether.climate` two 41-value tables, `temperature` and `vegetation`, from `s16-nether-climate.json` `b1030_n_vanilla` `temperatureCdf` and `humidityCdf`; `end.outerBiomes` the four with plain names; `end.middleRadius` 1024, `outerFrom` 1100, `outerFull` 1500); the outer biomes' `erosion` thresholds and MSM's own Nether climate table are not facts (they are B1034's recipe constants); the id test extended to the 19 ids the spike checked (every new id resolves in that target's vendored registries); plugin API 1.40.0 with its CHANGELOG line and API report; the stability table (`UPDATE_API_STABILITY=1` inside `packages/plugin-kit`).
- **Live view:** none (facts); B1035 draws them.
- **Exit criteria:** section 3's; the plugin-api, targets and plugin-kit tests; `node tools/check-deps/index.ts`.
- **Out of scope:** the lowering (B1034) and the format (B1033).

### B1033 Format: the Nether, the End and wider ranges (wave V1; Opus, medium)

- **Purpose:** the whole part 2 format in one place, so later briefs read it and never change it.
- **Read first:** section 3; ADR 0139 D1, D4, D16, D17, D24 as amended; `packages/schemas/CLAUDE.md`; B1030 S15, S16, S19, S20, S28.
- **Owner files:** the B1033 row of section 4.
- **Scope:** `nether?` (`kind`: `minecraft`, `minecraft_biomes`, `msm`; `biomes` as `{ layout: 'mix' | 'fixed', list }` with vanilla Nether biome ids and shares, for both `minecraft_biomes` and `msm`; for `msm` the five controls B1030 S15 kept, each with its range and what absent means: `open` -0.25 to 0.25, `lava_sea` 16 to 48, `roof` 96 to 320 (above 256 the lowering writes an own dimension type; the format says so in its doc comment and holds 320 at most), `rock` a block id, `biome_size` -7 to -11) and `end?` (`kind`: `minecraft` | `own`; for `own` `outer_islands` -0.1 to 0.1 and `outer_biomes` as `{ layout: 'mix' | 'fixed', list }` over the four outer End biomes; no "more islands"; absent means Minecraft's End) in `world_design.mcdoc` and `WorldDesignData`; the wider ranges (S28): `mountain_top` 60 to 290 (today 110 to 290 in the designer, `-2032..2031` in the mcdoc) and `jagged` 0 to 16 (today `0..3`; a step of 0.1 above 3 is enough); conformance cases valid and invalid for each; defaults unchanged (a design without the new fields is today's design).
- **Live view:** none (format); B1035 gives each field its control on the map.
- **Exit criteria:** section 3's; `node tools/build-msm-mcdoc/index.ts --check`; the schemas tests; the worldgen plugin's `design-kind.test.ts`; every existing golden unchanged.
- **Out of scope:** lowering and validators (B1034); the designer (B1035).

### B1034 The lowering: the Nether, the End, wider ranges, codes exported (wave V2; Opus, high)

- **Purpose:** a design writes its Nether and End (D16, D17) and the wider ranges (D24) in vanilla data only, on both targets.
- **Read first:** section 3; ADR 0139 D2, D5, D6, D16, D17, D23, D24 as amended; B1030 S13 to S16, S19, S20, S22, S28, S29; `packages/plugins/CLAUDE.md`.
- **Owner files:** the B1034 row of section 4.
- **Scope:** new `design/nether.ts` (the three choices: the stem by id; vanilla's settings by id with `multi_noise` points laid over the fact `nether.climate`, or `fixed`; MSM's own Nether recipe with fixed ids under `<ns>:<id>/nether/` as B1030's `spike-src/make_designs.py` `msm_nether` writes it: its own noises, density functions, bedrock floor and roof rules (`vertical_gradient`) and climate, naming no Minecraft data id; the stem's type `minecraft:the_nether` by id up to a roof of 256, and above 256 a dimension type of the design's own as S14's `NETHER_TYPE` (height 320, logical height 192, coordinate scale 8, `has_ceiling`, `timelines` `#minecraft:in_nether`, every Nether rule stated as its own attribute)) and `design/end.ts` (only the End of the design's own of S18: `<ns>:<id>/end/terrain` naming `end.islands`, `end.slopedCheese` and `end.materialRule` from the facts by id; the router's `continents` the distance mask from `end.middleRadius`; the outer term How much outer island land masked from `outerFrom` to `outerFull`; the outer biomes by `erosion` at the recipe's thresholds 0.25, -0.0625, -0.21875; the final density wrapped in the target's cell cache type as vanilla's End is (ADR 0139 D17 as amended; D2's "no cell cache" does not apply to an End); never vanilla's `end` settings with a data biome source); `preset.ts` writes the stems through them (no `nether`/`end` field gives today's bytes exactly); the allocator (`biomes.ts`) takes the Nether's climate table (MSM's own constant, or the target's fact); `land-minecraft.ts` reads `seaThresholds` from the facts (the same bytes on both targets); `land-msm.ts` maps the wider ranges, unchanged below today's ends (old values keep their bytes); validator codes for the new groups (a Nether biome that is not one of the five, an End outer biome that is not one of the four, `the_end` asked as an outer biome, shares that do not add up, a roof that does not fit its type, a rock that is not a solid block, a target without `nether`/`end`), and a warning (not an error) that the peaks may reach the build limit when How much land is high and How tall are the mountains is above 200 (B1030 S28); `WORLD_DESIGN_PROBLEM_CODES` exported from `src/index.ts`; goldens for each new choice on both targets; the "no dead control" test (ADR 0139 D13) extended to every new control.
- **Live view:** the lowered files feed B1035's map; until it merges, the preview panel's map draws the design's overworld as today.
- **Exit criteria:** section 3's; the worldgen plugin's tests; `app/test/world-flows-design.test.ts` unchanged and green; the five flow examples' and Four Climes' goldens unchanged; every new id from the facts; first paint measured (the validator messages sit in a first-paint plugin chunk; D27's 500 bytes).
- **Out of scope:** the designer screen and the plugin's `search.ts` (B1035); parity (B1041).

### B1035 The designer: the Nether and the End, the map's dimension (wave V3; Opus, high)

- **Purpose:** D16 to D18 on the screen, with their live views.
- **Read first:** section 3; ADR 0139 D7, D14, D15, D16 to D18, D25 as amended, L16, L17; B1030 S15, S17 to S19, S22; B926's and B937's DEVLOG entries; `app/CLAUDE.md`.
- **Owner files:** the B1035 row of section 4.
- **Scope:** **Overworld**, **The Nether** and **The End** above the map's tabs, opening that dimension's group in the control column; the groups **The Nether** (What the Nether is; for MCSuperMods Nether the five controls of B1030 S15 at their ranges (How open, The lava sea, The roof, The rock, How big are the biomes), the biome mix and one biome everywhere; for Minecraft's Nether, my own biomes the mix or one biome) and **The End** (What the End is: Minecraft's End or **An End of my own**, with **How much outer island land** and the outer biomes, one or a mix of the four, and one sentence that the middle island and the dragon fight stay Minecraft's); presets unchanged (every preset's Nether and End are Minecraft's); **Where it goes** and **More options** for each control; the map's requests per dimension (`map-requests.ts`, throttling and cancelling as D7), host keys per dimension (`terrain/hosts.ts`), no change to the stand-ins (S22: the MCSuperMods Nether names no Minecraft data id); the End of my own and Minecraft's Nether with own biomes show the set-up banner without the Minecraft folder (L16), the MCSuperMods Nether draws without it; the preview panel's map offers the design's three dimensions; Try it's My world generation lists a design's own Nether and End (`tryit/GroundPicker.tsx`); **Walk in it** walks in the dimension shown (`terrain/walk-in.ts`); the notes under the map (the End about right, WL16; on 26.4 the End's outer biomes about 80 % like vanilla's, L17; the Minecraft folder where L16 says); search words for every new control in `words.ts` and the plugin's `search.ts`.
- **Live view:** the designer's map on each dimension, redrawing while a Nether or End control is dragged (D18); the preview panel; Try it.
- **Exit criteria:** section 3's; `app/test/world-designer/` green with new tests (each dimension's request; each control's **Where it goes**; the End's sentence when it offers nothing); the drag budget on **MCSuperMods Nether** measured in the built app (coarse map within 250 ms of the throttle, D14); first paint within D27; `entry-search.test.ts` green.
- **Out of scope:** e2e and the guide (B1043); one map worker (B1039).

### B1036 Carvers in `@msm/terrain` (wave V1; Opus, high)

- **Purpose:** D19 as amended: the carver stage in the engine, **about right** (B1030 S25), one implementation for both targets (S24).
- **Read first:** section 3; ADR 0119 WF5, WF6, WL4, D6, D13 and "Rules that stay"; ADR 0139 D19; B1030 S24 to S27 and its datasets; `packages/terrain/CLAUDE.md`.
- **Owner files:** the B1036 row of section 4. This plan authorises one change to `src/api.ts`: a `carvers` stage between `surface` and `features` in `ColumnStage`, and a `carve` option on the slice, heights and column requests, off by default.
- **Scope:** new `src/carvers/` (`cave` and `canyon` from the configured carver's fields: probability, count, heights, radii, the canyon's shape; B1030's `spike-src/carver-proto/` is a clean-room prototype that may be read and adapted, calibrated walk lengths caves 40 steps and canyons 120); seeding per **source chunk** within 8 chunks of the carved chunk, from the world seed by a stream of its own, by the **source chunk's biome's** carver list (every biome the source lays, vanilla's river biome included); carve **only solid cells**; fill each carved cell from the engine's aquifer, with the overworld's lava line at min_y + 10 (lava at min_y + 9 and below) and lava below the Nether's sea level of `default_fluid` lava (S26); no `lava_level` field is read (26.x carver files have none); `columns.ts`, `sample.ts` and `world.ts` call it when `carve` is on; `unsupported.ts` stops naming the two types and labels carved caves "about right" as features are (other carver types stay named); tests against `docs/reference/spikes/b1030/results/<target>/carvers-*.json` on 26.3 and 26.4, per source: the per-chunk carved share's mean within 25 % and 90th percentile within 40 % of the game's, the fill agreement of shared cells at 85 % or more, the cell match reported (not gated); speed tests at S27's budgets (Side cut within 1.5 times, the ground within 1.3 times; `TERRAIN_SPEED=1`; S27 measured 1.11 and 1.02 for the prototype).
- **Live view:** none yet in the app (B1037 turns it on); the tests draw nothing.
- **Exit criteria:** section 3's; `pnpm --filter @msm/terrain test` with every existing parity gate unchanged (carving is off in them); the carver tests at the gate above on every source of the datasets on both targets; deterministic for the same files and seed; no DOM or Node API in `src/`.
- **Out of scope:** the parity fixtures' carved scoring (B1041); the app (B1037).

### B1037 Carvers on the map and in Try it (wave V2; Opus, high)

- **Purpose:** D20: carved caves seen wherever the engine draws the underground.
- **Read first:** section 3; ADR 0139 D19, D20, D25 as amended; ADR 0119 D7 and the notes rules; B1030 S22, S25, S27; B1036's report.
- **Owner files:** the B1037 rows of section 4.
- **Scope:** the terrain worker passes `carve` (on by default) for the Side cut and Try it's generated ground, never for the full Height pass (B1030 S27: +225 %; its notes say carved caves are not drawn there) (`packages/sim/src/grounds/generated.ts` and the app's glue); never for a coarse pass; a **Carved caves** switch under the map (`terrain/controls.tsx`, remembered per view as other switches are); the notes and labels: "Carved caves show only in the game" removed where carving is drawn, carved caves labelled "about right" on the Side cut and the ground (S25); a host for `minecraft:worldgen/carver` in `terrain/hosts.ts` that draws a Side cut of a world using the carver, replacing its one line; the stand-ins do not grow (S22).
- **Live view:** the Side cut, Try it's ground and Walk in it (the full Height pass keeps today's picture); a land kind of my own's carvers switch now changes the Side cut (check it in a test); the carver kind's Side cut.
- **Exit criteria:** section 3's; the terrain view tests and Try it's generated ground tests green, with new ones for the switch and the carver host; the Side cut's time in the built app within D27; first paint within D27.
- **Out of scope:** the designer's own files (B1035); one map worker (B1039).

### B1038 World types not made by the flows, at the nearest preset (wave V0; Opus, high)

- **Purpose:** D22 (B935).
- **Read first:** section 3; ADR 0139 D8, D9, D22; B924's and B925 part 2's DEVLOG entries; `packages/plugins/library/src/starters/world-recognise.ts`; `studios/world-designer/flow-world.ts`.
- **Owner files:** the B1038 row of section 4.
- **Scope:** new `starters/world-nearest.ts` in the library (step 1 of D22: read the land, sea level, height and biome source into a candidate per preset; the library cannot import the worldgen plugin, so the lowering is a parameter as in the recogniser), exported through the existing subpath; the worker (`flow-world.worker.ts`) scores each candidate against the old world's coarse map on the engine (three seeds, the D14 coarse pass) and returns the nearest with its score, what changes and the elements it replaces; the banner's **Open in the World designer (nearest)** on a World Type the exact recogniser does not match (`MadeByDesign.tsx`), and the sentence for those not offered (flat, debug, a Nether or End of its own); `NearestWorldCard.tsx` with both maps side by side (reuse `CompareView`'s compare slot), "About N % of the map stays the same", "This will look quite different." below 50 %, the list of what changes, **Open as a design** and **Keep my files**; one undo step through core `commands.collapseIntoWorldDesign` (a flag or a sibling command in place of the equal-bytes check, with core tests); without the Minecraft folder, the nearest from step 1 alone and the card says so.
- **Live view:** the card's two maps (D25).
- **Exit criteria:** section 3's; the library's and core's tests; `app/test/world-designer/flow-world.test.tsx` extended (a hand-made world type, an edited flow world, a flat world type refused, a world type with its own Nether refused, undo brings the old files back byte for byte); exact flow worlds still recognised as before (their tests unchanged); nothing of the nearest search on the main thread; first paint within D27 (measure before and after; B1031 may not have merged, so the ceiling is the stop line until it has).
- **Out of scope:** Nether or End read into a design (L14); the designer's controls.

### B1039 One map worker while a design is open (wave V4; Opus, medium)

- **Purpose:** F8 (D24).
- **Read first:** section 3; ADR 0139 F8 and D7; B926's DEVLOG entry; `terrain/client.ts`.
- **Owner files:** the B1039 row of section 4.
- **Scope:** while a design is open in the designer, the preview panel's map for that design (any dimension) is answered by the designer's worker; the panel's own worker is not started for it, and is started again when the designer closes; the throttle and cancelling of D7 unchanged.
- **Live view:** unchanged (both maps still follow every edit).
- **Exit criteria:** section 3's; a test that counts terrain workers with a design open (one) and after it closes; the drag budget unchanged in the built app.
- **Out of scope:** anything else in the terrain views.

### B1040 A Showcase card for a design (wave V1; Opus, medium; after B1031)

- **Purpose:** D21 (B933).
- **Read first:** section 3; ADR 0118 D3, D4, D10 to D12 and its world cards amendment; ADR 0139 D3 as amended (the stand-ins) and D21; B1031's report.
- **Owner files:** the B1040 rows of section 4.
- **Scope:** card 14 **Design your own world** (index line eager, script lazy as B1031 made them): a look round Four Climes' land at the world cards' seed, a place picked from its map that shows a coast with two biomes, the captions of D21, **Make this** opening the Creator flow `world_designer` and then the designer; `MOD_NAMES` gains it; the gallery's `world_designer` card reuses the clip; a generated ground whose example names any of the seven ids gets B937's stand-ins (`exampleTerrainFiles` in `clip-player.ts`, loading `terrain/stand-ins.ts` lazily), and its still the same; the reduced-motion still.
- **Live view:** the clip (D25).
- **Exit criteria:** section 3's; the clip validated and played to its end on both targets without the Minecraft folder (the showcase tests); the e2e `showcase-path` green (B1031's run); first paint within D27 (the card's index line only); the card hidden where the example is unsupported.
- **Out of scope:** a map clip kind (reserve B1048); the e2e spec (B1043 adds the card to its walk).

### B1041 Parity on the game: the Nether and the End, carved cells, the new ranges (wave V3; Opus, high; Gradle)

- **Purpose:** D26: what part 2 draws and lowers, measured on the real game on both targets.
- **Read first:** section 3; ADR 0139 D13, D26 and "Close (B930)" parity rates; `fixtures/world-designer-parity/README.md`; `fixtures/worldgen-parity/README.md`; B1030 S23 to S25; B1034's and B1036's reports; `engine-mod/CLAUDE.md`.
- **Owner files:** the B1041 row of section 4.
- **Scope:** `designs.json` and `make_fixture.ts` gain a Nether group (each MCSuperMods Nether control at both ends, a three-biome Nether mix over MSM's table and over vanilla's (Minecraft's Nether with own biomes), one biome, and a roof above 256 in its own type) and an End group (an End of my own with no term, with the term at -0.1 and at 0.1, one outer biome), and the two widened controls' new ends (How tall are the mountains 60 and 290, How jagged 16), with the mountains sampled on B920's grid of 100 chunks (25 clusters of 2 x 2 chunks 640 blocks apart), not on four clusters (S28); the GameTest generates the Nether and End stems through `WorldgenLevels` (both versions), checks for every End design the middle's biome (`the_end`), the pillars' obsidian and the ten crystals (S23; the dragon, exit portal and gateways stay in-game checks), and records, for every terrain cluster, the game's carved cells by S24's twin method (the seam makes a twin level with the same noise settings and seed over a fixed carver-less biome; the carved cells are those whose class differs); `WorldgenParityTest` records carved cells for `fixtures/worldgen-parity`; the Vitest scores carved cells with the engine's `carve` on at D19's gate as amended (per-chunk share mean within 25 %, 90th percentile within 40 %, fill agreement at least 85 %, cell match reported), beside today's base-column scores (unchanged); the 26.4 End's outer biome rate reported, not gated (L17); each new control's direction on both targets; the shore shortfalls (`BELOW_FLOOR`) re-measured with carving and reported; the CI steps' `timeout-minutes` set from the measured time (B1030 on 26.4: a Nether job 5 to 25 s a design for three seeds, an End job 13 to 21 s, a carvers job 4 to 13 s, a heights job 14 to 22 s, against B928's 2.6 and 5.1 minutes for the whole step); the README's tables updated, with the in-game checks of section 7 written step by step.
- **Live view:** none (the fixture checks the views' engine).
- **Exit criteria:** section 3's; `./gradlew -p parity worldDesignerParity` and the worldgen parity task on both versions, with and without `-PupdateWorldDesignerParity`; `design-parity.test.ts` and `parity.test.ts` green at the floors; the cloud run times in the README.
- **Out of scope:** changing the engine or the lowering (report a mismatch with its numbers).
- **Not beside:** any other Gradle brief if two already run.

### B1042 Library: a world example with its own Nether (wave V3; Opus, medium)

- **Purpose:** an example for the new groups (ADR 0129 D2), findable and mirrored.
- **Read first:** section 3; ADR 0129 D2; ADR 0139 D16 to D18 as amended; B1030 S15, S22; `packages/plugins/library/src/examples/worlds.ts`; B1034's report.
- **Owner files:** the B1042 row of section 4.
- **Scope:** one example world design whose Nether is an MCSuperMods Nether (it draws without the Minecraft folder, B1030 S22) and whose End stays Minecraft's (an End of my own would need the folder to preview; if the example uses one, its description says so), with a plain title and description; search keywords; the `examples/` mirror (`UPDATE_GOLDENS=1` once).
- **Live view:** the example opens in the designer on its map; the preview panel's map draws it.
- **Exit criteria:** section 3's; the library's tests; the mirror's golden test; the example's Nether draws without the Minecraft folder (S22).
- **Out of scope:** the Showcase (B1040); Creator flow changes.

### B1043 e2e, guide, search, AI helper lines, audit lines and changelog lines (wave V5; Opus for e2e and the prompt, Sonnet for the guide)

- **Purpose:** make part 2 checked end to end, documented and findable.
- **Read first:** section 3; every merged brief's report and section 9.
- **Owner files:** the B1043 row of section 4.
- **Scope:** new e2e `app/e2e/world-designer-2-path.spec.ts` (Blank without the Minecraft folder: **The Nether** on the map, an MCSuperMods Nether control dragged with the coarse map redrawn, **Walk in it** in the Nether; the Side cut with **Carved caves** on and off; a hand-made world type opened at the nearest preset, the card's two maps and Undo; the Showcase card 14 and its **Make this**); guide: `world-designer.md` (the Nether and the End, carvers, the nearest preset, the limits L11 to L16), `live-world.md` (carvers), `showcase.md`, `try-it.md`, the docs site sidebar if a page is added; golden queries for every new control, choice, button and the card (first rate not below today's); the worlds topic's lines in the AI prompt, paid for by trims or a raise line proposed for ADR 0125 D7, pinned again; the LIVE-VIEW-AUDIT lines and the CHANGELOG lines in the notes.
- **Live view:** the e2e walks each D25 view once.
- **Exit criteria:** section 3's; the new spec and `world-designer-path` green under `xvfb-run -a`; the guide test; the AI prompt truth tests; the search golden test.
- **Out of scope:** product code (report a defect found by the e2e).

### B1044 Close (wave V6; main session)

ADR 0139 "Part 2" accepted with findings (each decision's outcome, the spike's answers, limits as found, budgets, parity rates, the vetoable defaults and the questions of section 2); this plan folded into the ADR and deleted; DESIGN section 22, LIVE-VIEW-AUDIT, ROADMAP, HANDOFF, CHANGELOG, root `CLAUDE.md`; a clean-worktree verification ("How to run a phase", step 5) and CI on the tip; a release on the standing word.

## 6. Reserves

- **B1045 The own End's outer biome layout on 26.4** (Opus, high; root cause): D17 as amended offers an End of my own in part 2, so this reserve now holds why an End of my own lays its outer biomes only about 80 % like vanilla's on 26.4-snapshot-7 (99.95 % on 26.3; L17, B1030 S18). Only on the user's word (section 2, question 2).
- **B1046 Nether land kinds of my own** (Opus, high): Nether biomes the design writes itself, with their ores and structures (fortress and bastion `has_structure` entries), as D6 does for the overworld. Only on the user's word (question 3).
- **B1047 The shore aquifer and beach border shortfalls** (Opus, high; root cause): ADR 0119 WL18 and `BELOW_FLOOR`, re-measured by B1041. Only on the main session's word.
- **B1048 A map clip for the Showcase** (Opus, medium): a clip kind that draws the designer's map while a slider moves. Only on the user's word.
- **B1049** free.

B932 stays ADR 0139's reserve, only on the user's own word. Brief ids after B1049 belong to the next plan.

## 7. In-game checks (for the user, at the close)

Written step by step in `fixtures/world-designer-parity/README.md` by B1041, on 26.3 and 26.4-snapshot-7:

- **A designed Nether:** create a world of the example of B1042, build a portal, go through: the Nether is the design's MCSuperMods Nether (its roof, its lava sea, its biomes); ghasts, piglins, a fortress and a bastion found; come back through the linked portal to the same overworld portal (a round trip); a bed explodes there and water evaporates.
- **A roof above 256:** a design whose MCSuperMods Nether has The roof above 256 (its own dimension type): build a portal high in the Nether (above y 128) and go back and forth through it; beds explode, water evaporates, piglins do not zombify, a respawn anchor works.
- **A designed End:** a design with **An End of my own** (How much outer island land at an end, a mix of outer biomes): reach the End through a stronghold, the dragon spawns at the first entry, the ten pillars and their crystals stand, the exit portal forms when it dies, a gateway leads to outer islands shaped as the map showed.
- **Carvers:** at the map's seed, a ravine and a cave the Side cut draws are found at the same place in the game.
- **The nearest preset:** a hand-made world type opened as a design; the new World Type in Create New World looks as its map did.
- **Carried from part 1** (ADR 0139 F4): in a world with its own height, a real player sleeps, a portal round trip, and the sky, fog and clouds as drawn.
- **In the app** (the user's look): the Showcase card 14 and its **Make this**; the three dimensions on the designer's map; the **Carved caves** switch.

## 8. What this plan does not change

Every design written before part 2 (no `nether` or `end` field: Minecraft's, the same bytes); the five flows' bytes and every example's goldens but B1042's new one; vanilla biomes' ores, structures and carvers (D6, L3); the runtime and the eject (a design is vanilla data only); Paper (a World Type is data, exported as today); B932.

## 9. Notes from implementation

(Filled by the main session from each brief's "Notes for the plan".)

- **B1030 (done, 2026-12-07; folded the same day):** `docs/reference/spikes/b1030/README.md` answers S13 to S29 on both targets ("Spike answers (B1030)" in ADR 0139). Folded into ADR 0139 Part 2 (D16 to D20, D23, D24, D25's carvers row, L12, L13, the new L17) and into B1032 to B1037, B1041 and B1042 above; B1031, B1039 and B1040 unchanged. In short: all three Nether choices go, MCSuperMods Nether with five controls and no Minecraft data id, an own Nether dimension type only for a roof above 256; the End only as **An End of my own** (own settings naming vanilla's island density by id, a distance mask keeping `the_end` in the middle) with **How much outer island land** and the outer biomes, "more islands" dropped; carvers about right with a share gate, not on the full Height pass; How tall are the mountains 60 to 290, How jagged 0 to 16; the sea thresholds as facts. Its datasets (`results/<target>/carvers-*.json`, `s16-nether-climate.json`, `facts-draft.json`) are read by B1032, B1036 and B1041; `spike-src/` is throwaway and no real build refers to it. Follow-ups placed: B1041 samples How tall are the mountains on B920's grid of 100 chunks (B1041's scope); the validator's warning for peaks at the build limit (B1034's scope); the cause of the 26.4 End's outer biome layout (reserve B1045, L17); a ravine-only Height pass (not measured, not planned); an "about right" flag on `@msm/terrain`'s `Unsupported` (from B1040's note) fits B1036, which owns `src/`, and B1036 may take it.

- **B1031 (done, 2026-12-07):** first paint 5,764,609 to 5,743,169 bytes (21,440 won). The batch's ceiling (D27) is 5,743,169 plus 500 bytes a brief, ending at or below 5,744,169 per brief's own measure. `ShowcaseClip` is now only the eager index line (with `world?: boolean`); a playable clip is `PlayableClip`, joined by `playable()` from the lazy `showcase/scripts/`, imported only by `ClipView.tsx` and `land-still.ts`. For B1040: a new card is an index line in `showcases.ts` plus a script in `scripts/showcase-scripts.ts`; add its hash to `BEFORE` in `app/test/components/showcase/clip-scripts.test.ts` and the card to `showcases.test.ts`.
- **B1038 (done, 2026-12-07):** after B1030: a World Type whose Nether is an own `msm` recipe of this format may be read back as a design's Nether only if it is byte-equal to a lowering; otherwise D22's rule stands (not offered); B1038 as built refuses every own Nether, which that rule allows, and reading one back is not in part 2. `packages/plugins/library/src/starters/world-nearest.ts` (read, candidates, `mapAgreement`, `nearestChanges`); the search is lazy `studios/world-designer/nearest-world.ts`, sampling in a terrain worker (not a second engine copy in `flow-world.worker.ts`); the card `NearestWorldCard.tsx`. A dimension of its own beside the three is refused; a World Type with no Nether or End is offered (the design adds Minecraft's). The main session passes `nearest` through `project-session.ts` so the undo label says "at the nearest preset". First paint +112 bytes. For B1035: it now owns `flow-world.ts`, `flow-world.worker.ts`, `flow-world-client.ts` and `host.ts`; the card reads only the overworld (L14). For B1043: copy `OPEN_NEAREST_WORDS` and `NEAREST_CARD_WORDS` into `words.ts` and the worldgen plugin's `search.ts` (golden query "open my hand-made world type in the world designer"); test ids `flow-world-nearest`, `nearest-world-card` and its parts; Coral Isles with `noise/land` `base_octave` -7 to -6 is a dependable nearest case; the guide needs a section on the card's sentences and refusals; LIVE-VIEW-AUDIT's `msm:world_design` row gains the card's two maps.
- **B1040 (done, 2026-12-07):** card 14 **Design your own world** on `example_world_four_climes` (seed 12345, X 904 Z -648), a coast of desert and grassland, not a mix of climes: without the Minecraft folder snowy plains draw as grass (their snow is a vanilla feature), so sand against grass is the pair that shows as two biomes (D21 as built). `exampleTerrainFiles` is async and loads `terrain/stand-ins.ts` only by a dynamic import. The clip player lets "About right" parts through (`leftOut` in `clip-player.ts`, matched on the engine's words); a real "about right" flag on `@msm/terrain`'s `Unsupported` is a follow-up. First paint 5,743,312 to 5,743,567 (+255). For B1043: add `world-designer` to `WORLD_IDS` in `showcase-path.spec.ts`; a golden query "design your own world"; "thirteen" cards still in `docs/guide/README.md`, `first-mod.md` and `more-options.md` (two places); LIVE-VIEW-AUDIT's `msm:world_design` row gains the card's clip.
