# Redstone part 2: plan and briefs

Orchestrator, 2026-12-08, at commit `8aa6ddca` (1.5.27 in CI). Design: [ADR 0138](adr/0138-redstone-signal-engine.md) "Part 2 (proposed, 2026-12-08)" (D7 to D18, spike questions R25 to R40, limits RL14 to RL17) and the line "D13 amended" in [ADR 0132](adr/0132-game-and-map-studio.md). Brief ids **B1076 to B1088**, reserves **B1089 to B1091** (B1067 to B1069 and B1073 to B1075 are the UI polish batch's, B1070 to B1072 World designer part 2's; B1076 onward were free in ROADMAP, HANDOFF, DEVLOG, every ADR and the code on 2026-12-08). **Start with wave R0:** the spike B1076 (Gradle), the room brief B1077 and the facts brief B1078 need nothing of each other. The engine core B1079 needs only B1078 and the four B913 cases already recorded in `fixtures/redstone-parity/`; the orchestrator folds B1076's answers into ADR 0138 Part 2 and into the briefs below before wave R2.

What this batch closes:

| Source | What | Carried by |
|---|---|---|
| Reserve B913 (RL6) | Quasi-connectivity; slime and honey sticking with the push limit; then the flying machine | B1076 (R25 to R29, R32), B1078, B1079, B1081, B1086 |
| D2 ("measured, not guessed") | What a piston does to every block, measured over the registry, in place of the guess by name in `facts.ts` | B1076 (R30), B1083, B1086 |
| The 16 named mismatches of `fixtures/redstone-parity` | `order_bud`, `piston_qc`, `piston_sticking`, `piston_sticking_air` (B1079); `conductors_lever` (B1079); `item_frame_reading` (B1080); `fluid_tick_phase` (B1082, go after R36); `buttons`, `plates_pig`, `plates_item`, `plates_arrow`, `tnt`, `others`, `sources` (B1084, case by case after R37); `comparator_reads`, `piston_movers` (B1084, go after R38) | as listed, counted by B1086 |
| ADR 0138's other limits and follow-ups | RL7 priorities and RL8 burnout window measured (R33, R34); a part set by a command (R39); item frames as things; the shelf's unit test; `partProperties` exported from `@msm/sim`; B906's `RunScene` exported; the lobby's start button and **Redstone in your map** without e2e; "and gate" missing with the sample mod open | B1076, B1079, B1080, B1083, B1085, B1087 |

**Not in scope:** thin vanilla blocks' shapes in Try it (the Try it follow-ups after Rules on Paper), the `/tp` yaw, the hub's import cycle, a 3D textured showroom detail, Rules on Paper (B793), any version or release step.

## 1. What was checked, and what is true in the code

| # | Subject | Verified in | Finding |
|---|---|---|---|
| A1 | Pistons | `packages/sim/src/redstone/parts/piston.ts` (194 lines) | A straight line only (`resolvePush`); slime and honey say `piston.sticky`; power from above says `piston.qc`; a sticky piston pulls the one block in front of its head. `PistonMove.blocks` already carries several blocks, and `RedstoneEngineImpl.movingPistons()` hands them to the drawing. |
| A2 | What a piston does to a block | `packages/sim/src/redstone/facts.ts` `pistonTreats` (lines 231 to 272) | The facts' three lists, then the part family, then a guess by name (`/flower|tulip|sapling|grass$|fern|carpet|torch|_head$|_skull$/`), else "moves". |
| A3 | Facts | `packages/plugin-api/src/target.ts` (`RedstonePistonFacts` line 1707, `RedstoneQuasiConnectivityFacts` line 1732, `RedstoneFacts` line 1914), `packages/targets/mc-26.3/src/redstone.ts` and `mc-26.4/src/redstone.ts` (31 KB each, the same but for the jukebox and `honeySupports`) | Plugin API 1.40.0. `pistons.sticky` is words; `quasiConnectivity` three booleans; `moves`, `breaks` and `willNotMove` list only the blocks B900 tried. |
| A4 | The engine | `packages/sim/src/redstone/` (`engine.ts` 844 lines, `parts/` 18 files, `placement.ts`, `words.ts`, `trace.ts`) | R1's phases; a fluid tick phase is named in the facts but runs nothing; no things; no frames. |
| A5 | Parity | `fixtures/redstone-parity/` (114 cases a version; `builds/cases.json`, `builds/contraptions.json`, `expectations.json`, `make_builds.ts`, `record.sh`), `engine-mod/parity/src/main/java/dev/mcsupermods/parity/RedstoneParityTest.java`, `engine-mod/parity/build.gradle.kts` (`redstoneParity`, `-PupdateRedstoneParity`), `.github/workflows/ci.yml` step "Redstone parity GameTest", `packages/sim/test/redstone-parity.test.ts` (`NOT_MATCHED`, 16 names), `packages/sim/test/redstone/spike-traces.test.ts` and `not-matched.ts` (14 names) | The four B913 cases (`order_bud`, `piston_qc`, `piston_sticking`, `piston_sticking_air`) and `conductors_lever` already have the game's traces on both targets: the engine core can be built against them before the spike ends. |
| A6 | The showroom | `packages/plugins/library/src/redstone/` (`movement.ts` has two contraptions; `index.ts` `REDSTONE_SHOWROOM_GROUPS`), `examples/redstone/` (25 folders), `packages/plugins/library/test/redstone-showroom.test.ts`, `content.test.ts`; `app/src/renderer/src/redstone/` (`ContraptionPicture.tsx` plain-colour isometric drawings) | 25 contraptions in seven groups, 313 examples. |
| A7 | The live views | `app/src/renderer/src/tryit/redstone/` (`redstone-things.ts`: the picker's Redstone group, slime and honey already in it, no obsidian; `piston-pass.ts`; `SignalOverlay.tsx`; `RedstoneBar.tsx`), `tryit/render/redstone-looks.ts`, `preview/RedstoneRunView.tsx` (B906; `RunScene` private), `studios/structures/RedstoneSection.tsx` and `redstone-model.ts` (a copy of `partProperties`) | All in lazy chunks. |
| A8 | Budgets | B1063's DEVLOG entry | First paint 5,698,145 bytes (stop line 5,767,168); renderer 21,653,721 bytes (stop line 20.8 MB, about 0.15 MB to spare); the targets' redstone facts sit in the first-paint chunk (B901: about +44 KB); AI prompt 110,296 of 110,300 characters; 79 e2e spec files. |

## 2. Decisions and questions for the user

The decisions are ADR 0138's D7 to D18; its "Vetoable defaults (part 2)" lists five defaults put to the user at the close. Work goes ahead on the standing word. Questions only the user can answer, asked at the close with the in-game checks:

1. The four new contraptions (Flying machine, Slime door, Twelve and no more, Powered from above): the right ones, or others (a hidden staircase, a tree farm)?
2. Should Try it let the player hang and turn item frames by hand (reserve B1091)?
3. If the spike finds vibrations too wide to run (D14 a no-go), is reserve B1089 wanted?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, no new dependency without the orchestrator's word).

- **Read first:** root `CLAUDE.md`; `packages/sim/CLAUDE.md` for every sim brief, `app/CLAUDE.md` for app briefs, `engine-mod/CLAUDE.md` for Gradle briefs, `packages/plugin-api/CLAUDE.md` and `packages/targets/CLAUDE.md` for the facts briefs; the last DEVLOG entry; ADR 0138 in full (D1 to D6, "Findings at the close", "Part 2"); `docs/reference/spikes/b900/README.md` (R1 to R24 and the method); `fixtures/redstone-parity/README.md`; `docs/reference/spikes/b1076/README.md` once it exists (the R sections the brief names); section 7 of this plan.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/COVERAGE-AUDIT.md`, `docs/DESIGN.md`, `docs/adr/`, the scoped `CLAUDE.md` files (above all `packages/sim/CLAUDE.md`'s redstone lines), this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`, `tryit/TryItView.tsx`, `tryit/tryit-store.ts`, `packages/sim/src/grounds/`. Section 4 names an owner for each one this plan needs; no brief here touches `App.tsx`, `Toolbar.tsx`, `TryItView.tsx` or `tryit-store.ts` (a brief that finds it must stops and reports).
- **Measured, not guessed (ADR 0138 D2):** every rule the engine learns has a trace recorded on the game on both targets (B900's, `fixtures/redstone-parity/`, or B1076's `results/`); the engine reads every number, list and rule from `TargetFacts.redstone`, never from a block id in its own code. Clean room: behaviour by observation only, no Mojang method body read.
- **Versions:** every version fact in `packages/targets` (plugin API 1.41.0, B1078 and B1083); the engine reads facts, never a version string; the parity GameTests keep version differences behind the parity mod's `src/mc/<mc>/` seams.
- **Not matched, by subject:** after B1079, the named mismatches live in one file a subject under `packages/sim/test/redstone/not-matched/` (`pistons.ts`, `frames.ts`, `fluids.ts`, `things.ts`, `vibrations.ts`), read by both `redstone-parity.test.ts` and `spike-traces.test.ts`; each engine brief owns its subject's file and removes the names it closes. A named case that starts to match fails the test, so the lists stay true.
- **Live view (ADR 0138 D17):** every brief that changes what the engine does says where it is seen (Try it, **Run its redstone**, **Redstone in this building**, the showroom) and which brief draws it; "Only in Minecraft" loses each line the brief runs, in the same brief (the words are in `packages/sim/src/redstone/` or `parts/`).
- **Findable:** every new contraption and Try it part gets search words (the library's `src/search/keywords.ts`) and one query in the notes; B1087 owns the golden file.
- **One mode and plain words:** labels in British English, no ids in the default view; ids and numbers under **More options** where a Studio shows them; the words go into the notes for B1087.
- **First paint and the renderer (D18):** every app brief and every facts brief measures first paint and the renderer total from an empty `app/out` before and after and reports both and every new chunk's size. After B1077 its measured figure is the batch's ceiling plus 8 KB in all; a brief may add at most 500 bytes of first paint and stops and reports above that or above the stop line 5,767,168. **New renderer code is lazy** (inside the Try it, showroom, preview or Structure Studio chunks, or a chunk of its own loaded on first use); a brief that would put new code in `index.js` stops and reports. The renderer total stays under 20.8 MB; a brief that would leave less than 50 KB under it stops and reports. Facts grow by exception lists only.
- **Cost (D5, D18):** `packages/sim/test/redstone/cost.test.ts` stays green: 0.2 ms median a tick for each showroom contraption (the four new ones included), 2 ms for the 48 by 48 dust layer, 1 ms for its switching ticks, and the new bars 0.2 ms for the flying machine's tick and 0.5 ms for a 12-block structure's push.
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, the touched packages' tests (`pnpm --filter @msm/sim test` for every sim brief, with `redstone-parity.test.ts` and `spike-traces.test.ts` printing their counts), `node tools/check-deps/index.ts`; library changes `UPDATE_GOLDENS=1` once, then a clean run, and `node tools/check-project/index.ts` on any new example; app briefs `pnpm --filter @msm/app build` and `node tools/check-size/index.ts` from an empty `app/out` (stop above 31 MB `app.asar`, 20.8 MB renderer, the first-paint ceiling above); Gradle briefs `./gradlew build`, `-Pmc=26.4` and `-PwithoutGeckolib`, `./gradlew -p parity build`, and the parity tasks they touch on both versions.
- **Models:** Opus `claude-opus-5-5` at medium unless the brief says high; Sonnet `claude-sonnet-5-5` where said; a stuck brief is rerun on Opus at high.

## 4. Waves and the owner of each shared file

At most five executors at once across all plans, and **at most two that run Gradle**. Gradle briefs here: **B1076** and **B1086** only, never at the same time.

| Wave | Briefs (model, effort) | After | Notes |
|---|---|---|---|
| R0 | **B1076** spike: what the game does, measured (Opus, high; Gradle) · **B1077** room in the first paint and the renderer (Opus, medium) · **B1078** plugin API 1.41.0, part 1: the sticking and quasi-connectivity facts B900 measured (Opus, medium) | nothing | Three executors. |
| R1 | **B1079** the engine: quasi-connectivity, sticking with the push limit, parts dropping off a moved block (Opus, high) | B1078 | B1076 and B1077 may still run. |
| Fold | The orchestrator folds B1076's answers into ADR 0138 Part 2 (go or no-go of D12 to D14, the facts' shapes of D16) and into the briefs of R2 to R4 | B1076 | Before R2. |
| R2 | **B1080** item frames in the engine (Opus, medium) · **B1081** four new showroom contraptions (Opus, medium) · **B1083** plugin API 1.41.0, part 2: the sweep and the spike's numbers (Opus, medium) | B1079 and the fold | Three executors. |
| R3 | **B1082** water and lava flowing in the area (Opus, high; only if D12 is a go) · **B1084** things and vibrations (Opus, high; the parts R37 and R38 call a go) | B1083 | B1081 may still run. |
| R4 | **B1085** the live views: Try it, Run its redstone, Redstone in this building, the showroom (Opus, medium) · **B1086** parity on the game: the fixture grows, the push sweep GameTest, the counts (Opus, high; Gradle) | B1077, B1080 to B1084 | Two executors. |
| R5 | **B1087** e2e, guide, search, AI helper lines, changelog lines (Opus for e2e and the prompt, Sonnet for the guide) | B1085, B1086 | |
| R6 | **B1088** close (main session) | B1087 | A release on the standing word. |
| Reserve | **B1089** to **B1091** (section 6) | | Only on the main session's or the user's word. |

The shared files and who owns each (anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them):

| Shared file | Owner |
|---|---|
| `docs/reference/spikes/b1076/` (new, all) | B1076 |
| `app/src/renderer/` (any file but those B1085 owns below), `app/electron.vite.config.ts`, `packages/targets/*/src/index.ts` and the targets' `target.ts` files (not `redstone.ts`, and no change to `TargetFacts`' shape), `tools/check-size/` (read-only unless a measure is missing) | B1077 (R0 to R1) |
| `packages/plugin-api/src/target.ts`, `index.ts`, `version.ts`, `package.json`, `CHANGELOG.md`, the API report; `app/src/renderer/src/components/plugins/dev/api-stability.ts`; `packages/plugin-kit`'s API stability table; `packages/targets/mc-26.3/src/redstone.ts`, `mc-26.4/src/redstone.ts`, `packages/targets/mc-26.3/test/target.test.ts` and the 26.4 one | B1078 (R0), then B1083 (R2) |
| `packages/sim/src/redstone/` (all), `packages/sim/src/index.ts`, `packages/sim/src/local-source.ts` (the stubs' calls only), `packages/sim/test/redstone/` (all), `packages/sim/test/redstone-parity.test.ts`, `packages/sim/test/fixtures/redstone-spike-cases.json` | B1079 (R1); then split in R2 and R3 as the next rows say |
| `packages/sim/src/redstone/frames.ts`, `parts/comparator.ts`, `redstone/placement.ts`, `packages/sim/test/redstone/harness.ts`, `test/redstone/not-matched/frames.ts`, new `test/redstone/frames.test.ts` | B1080 (R2) |
| `packages/sim/src/redstone/facts.ts`, `test/redstone/schema-walk.test.ts`, new `test/redstone/push-sweep.test.ts`, `test/redstone/not-matched/pistons.ts` (R2 only, for cases the sweep closes) | B1083 (R2) |
| `packages/plugins/library/src/redstone/` (all), `src/examples/redstone.ts`, `src/search/keywords.ts`, `packages/plugins/library/test/redstone-showroom.test.ts`, `content.test.ts` (the counts), the `examples/redstone/` mirror | B1081 (R2 to R3) |
| `packages/sim/src/redstone/flow.ts`, `packages/sim/src/fluids/` (all), `test/redstone/not-matched/fluids.ts`, new `test/redstone/flow.test.ts` | B1082 (R3) |
| `packages/sim/src/redstone/things.ts`, `vibrations.ts`, `parts/buttons-plates.ts`, `parts/sources.ts`, `parts/others.ts`, `packages/sim/src/local-source.ts`, `test/redstone/not-matched/things.ts`, `not-matched/vibrations.ts`, new `test/redstone/things.test.ts`, `vibrations.test.ts` | B1084 (R3) |
| `app/src/renderer/src/tryit/redstone/` (all), `tryit/render/redstone-looks.ts`, `tryit/render/TryItCanvas.tsx` (the redstone and things passes only), `tryit/fluids/` (the flowing look), `app/src/renderer/src/redstone/` (all), `preview/RedstoneRunView.tsx`, `studios/structures/RedstoneSection.tsx`, `studios/structures/redstone-model.ts`, `packages/sim/src/grounds/` (the building ground's frames only), the app tests of those folders | B1085 (R4) |
| `fixtures/redstone-parity/` (all), `fixtures/sim-parity/scenarios.json` and its README, `engine-mod/parity/src/main/java/dev/mcsupermods/parity/RedstoneParityTest.java`, new `PistonSweepParityTest.java`, `engine-mod/parity/src/main/resources/fabric.mod.json` (its entry), `engine-mod/parity/build.gradle.kts` (its tasks), `.github/workflows/ci.yml` (the redstone parity steps), `packages/sim/test/redstone-parity.test.ts`, `packages/sim/test/redstone/not-matched/` (all), `packages/sim/test/redstone/spike-traces.test.ts` | B1086 (R4) |
| new `app/e2e/redstone-2-path.spec.ts`, `app/e2e/fixtures.ts`, `app/e2e/redstone-path.spec.ts`, `redstone-showroom-path.spec.ts`, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/try-it.ts` and the pins, `app/test/ai-prompt-truth*.test.ts` (the redstone lines), `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]` | B1087 (R5) |

Merge order inside a wave: B1083 before B1080 if both touch a test that reads the facts; B1082 and B1084 in either order (no shared file); B1086 last in R4 (it counts what every engine brief closed).

## 5. The briefs

### B1076 Spike: what the game does, measured (wave R0; Opus, high; Gradle)

- **Purpose:** answer R25 to R40 of ADR 0138 Part 2 on 26.3 and 26.4-snapshot-7, and write the cases and traces the engine briefs test against.
- **Read first:** section 3; ADR 0138 in full; `docs/reference/spikes/b900/README.md` (its method: two places, four turns, the trace format) and `spike-src/` (`cases.py`, `run.py`, `collect.py`, `analyse.py`, the tracer `mod/`); `fixtures/redstone-parity/README.md` (the case format 1, the record path); `engine-mod/CLAUDE.md`.
- **Owner files:** new `docs/reference/spikes/b1076/` only (`README.md`, `spike-src/` with the throwaway case list and any throwaway mod or GameTest built against `engine-mod/parity`, `results/<target>/`). Nothing else in the repository changes.
- **Method:** B900's tracer on dedicated servers of both targets (copy `docs/reference/spikes/b900/spike-src/` into `spike-src/`, add the cases), or a throwaway GameTest mod over `engine-mod/parity`'s record path; every redstone case at two places and in four turns (R22's method); a case whose tick-level trace differs between runs is marked place-sensitive. The registry sweep (R30) on a GameTest server: every block of the target's block registry in its default state, pushed by a piston, pulled by a sticky piston and pulled by a slime block, each in a place of its own (multi-block blocks placed whole), the outcome read after the move.
- **Questions:** R25 to R40 as ADR 0138 Part 2 words them: quasi-connectivity of pistons (R25) and of droppers, dispensers and the crafter (R26); sticking (R27); the push limit with sticking (R28); pistons in structures and structures meeting (R29); the registry sweep with the project block types through the R18 content jar (`fixtures/redstone-parity/r18/`; R30); attached parts (R31); the four contraptions of D15, at least two flying machine designs (R32); the torch burnout window (R33); priorities (R34); item frames in templates (R35); water and lava (R36); things (R37); vibrations (R38); a part set by a command (R39); differences between the targets (R40).
- **Answers:** each of R25 to R40 a go, a go with a change or a no-go with its evidence file; `results/<target>/cases-<subject>.json` in the parity fixture's case format 1 (subjects `qc`, `sticking`, `attached`, `frames`, `fluids`, `things`, `vibrations`, `contraptions`) and `results/<target>/traces-<subject>.json` in `expectations.json`'s format, so the engine briefs' tests read them as they are; `results/<target>/push-sweep.json` (every block id with `push`, `pull`, `slimePull`: `moves`, `breaks` or `stays`, and the count); the drafted additions to `RedstoneFacts` (D16) with values for both targets, every id from the targets' vendored registries; the four contraptions' block lists, steps and expectations in the library's contraption shape (`packages/plugins/library/src/redstone/contraption.ts`); "What this changes in each brief", brief by brief (B1079 to B1086).
- **Live view:** none (a spike).
- **Exit criteria:** every question answered on both targets with evidence in `results/`; the sweep covers every block of each registry (the count against the vendored registry's); no file outside `docs/reference/spikes/b1076/` changed; any throwaway build referenced by no real build; build outputs deleted.
- **Out of scope:** product code; ADR 0138 and this plan (the orchestrator folds the report).
- **Not beside:** B1086, or any other Gradle brief of any plan if two already run.

### B1077 Room in the first paint and the renderer (wave R0; Opus, medium)

- **Purpose:** make room for the batch before it grows (D18): at least 16 KB off first paint and at least 100 KB off the renderer total, with no visible change.
- **Read first:** section 3; ADR 0126 D4 (as amended); the DEVLOG entries of B954, B1016, B1031 and B1034b (how room was won before); `app/CLAUDE.md`; `packages/targets/CLAUDE.md`.
- **Owner files:** the B1077 row of section 4. Not `App.tsx`; not `packages/targets/*/src/redstone.ts` (B1078's); not `packages/plugin-api`.
- **Scope:** measure what sits in first paint and in the renderer total (the chunks and their largest modules); candidates, to be measured before choosing: the targets' redstone facts in the first-paint chunk (B901, about 44 KB: load them only where the engine and the showroom need them, without changing `TargetFacts`' shape, for example by the targets' registration in the renderer handing the facts in from the lazy chunk; a plan that would change the plugin API stops and reports), the two targets' near-identical copies of the same facts in the renderer total, other target facts only lazy code reads (`designer`, `client`), and duplicated modules between lazy chunks. Choose the moves with the best gain for the least risk; every reader of a moved fact still gets it before it reads it (a test proves it for the Try it, showroom, preview and Structure Studio readers).
- **Live view:** unchanged (the e2e `redstone-path`, `redstone-showroom-path` and `showcase-path` prove it).
- **Exit criteria:** section 3's; first paint lower by at least 16 KB and the renderer total lower by at least 100 KB from an empty `app/out` (report before and after, and each moved chunk's size); every app unit test green; the three e2e specs above green under `xvfb-run -a`; `packages/targets` tests green on both targets; no change to any fact's value.
- **Out of scope:** new behaviour; the plugin API.

### B1078 Plugin API 1.41.0, part 1: the sticking and quasi-connectivity facts B900 measured (wave R0; Opus, medium)

- **Purpose:** give the engine core (B1079) structured facts for what B900 already measured, so it holds no rule of its own (D3, D16).
- **Read first:** section 3; `packages/plugin-api/CLAUDE.md` (versioning rules); `packages/targets/CLAUDE.md`; ADR 0138 R8, D7, D8, D10 and D16; `docs/reference/spikes/b900/README.md` R8 and `facts.json` `pistons`, `quasiConnectivity`; the `piston_sticking`, `piston_sticking_air`, `piston_qc`, `order_bud` and `conductors_lever` traces in `fixtures/redstone-parity/expectations.json`.
- **Owner files:** the B1078 row of section 4.
- **Scope:** plugin API **1.41.0** (`@experimental`, optional members, "Since 1.41.0"): `RedstonePistonFacts.sticking?: RedstoneStickingFacts` (`blocks`: the sticky blocks, `slime_block` and `honey_block`; `notTogether`: the pairs that do not stick, `[['slime_block', 'honey_block']]`; `immovableNeighbourStopsPush: false`; `pullsGroundBelow: true`, all from R8's words), `RedstoneQuasiConnectivityFacts.parts?` (the families that have it: `piston` from B900; droppers and dispensers left out until B1083) and `wakesOn?` (from the B900 traces: a neighbour update); `RedstoneFacts.attached?: RedstoneAttachedFacts` declared with the families B900's `conductors_lever` trace shows (a lever on a piston's side drops; the tick), the rest left for B1083; `pistons.sticky` marked deprecated in its JSDoc ("use `sticking`"). Both targets' `redstone.ts`, the same values (B900 found no difference here). Version bump, CHANGELOG, the API report and the stability tables.
- **Live view:** none (facts); the engine's readers come in B1079.
- **Exit criteria:** section 3's; `packages/plugin-api` and both targets' tests (a test reads each new member on both targets); the API report regenerated; first paint and the renderer total measured before and after (the facts are in the first-paint chunk until B1077 moves them: at most 1 KB more).
- **Out of scope:** the sweep and the spike's numbers (B1083); the engine.

### B1079 The engine: quasi-connectivity, sticking with the push limit, parts dropping off a moved block (wave R1; Opus, high)

- **Purpose:** run D7, D8 and D10 tick for tick, closing `order_bud`, `piston_qc`, `piston_sticking`, `piston_sticking_air` and `conductors_lever` on both targets; and lay the stubs the later engine briefs fill.
- **Read first:** section 3; `packages/sim/CLAUDE.md` in full; ADR 0138 R1, R2, R8, R24, D4, D7, D8, D10; the five cases' builds and steps in `fixtures/redstone-parity/builds/cases.json` and their traces in `expectations.json`; `packages/sim/test/redstone/harness.ts`.
- **Owner files:** the B1079 row of section 4.
- **Scope:**
  - Quasi-connectivity (D7): a part family named in `quasiConnectivity.parts` is also powered by what would power a piston in the block above it, acting on it only on a neighbour update (`wakesOn`), and then holding its state until the next one; What happened says "Powered from the block above it (quasi-connectivity)"; the `piston.qc` "Only in Minecraft" line goes.
  - Sticking (D8): new `parts/piston-structure.ts`, a pure resolver from (world, piston, direction, extending) to the moved blocks, the broken blocks, or "blocked", reading `pistons.sticking`, `pushLimit`, `pistonTreats`; the whole structure counts toward the limit; `piston.ts` uses it for pushing and for a sticky piston's pull; every moved block in `PistonMove.blocks` (the drawing already slides them); the `piston.sticky` line goes.
  - Attached parts (D10): parts that stand on or hang from a moved block drop, from `attached`; the "lever on a piston's side stays" limit goes.
  - Stubs (ADR 0138 "Stubs first"): `redstone/frames.ts`, `flow.ts`, `things.ts`, `vibrations.ts` with "not yet" bodies and their calls in `engine.ts`' phases and `local-source.ts` (frames read by the comparator, the fluid tick phase, the entities phase, a vibration listener), each a no-op today and covered by a test that they are called in their phase.
  - The not-matched split (section 3): `test/redstone/not-matched/{pistons,frames,fluids,things,vibrations}.ts`, read by `redstone-parity.test.ts` and `spike-traces.test.ts`; the five closed names removed.
  - `partProperties` exported from `@msm/sim` (`src/index.ts`) for B1085 to drop the copy in `redstone-model.ts`; the shelf's unit test (1, 3, 7 from `comparator.shelf`).
  - Cost: the new bar of a 12-block structure's push (0.5 ms median) in `cost.test.ts`.
- **Live view:** the engine drives Try it, **Run its redstone** and the showroom as they are (moved blocks already slide in `piston-pass.ts`); B1085 adds the words and pictures that are new.
- **Exit criteria:** section 3's; `redstone-parity.test.ts` at 103 of 114 a version (the five closed, no other case changed) and `spike-traces.test.ts` with the same five fewer; `determinism.test.ts`, `schema-walk.test.ts` and `cost.test.ts` green; every existing sim test green; the 25 contraptions still match.
- **Out of scope:** the sweep's lists (B1083 replaces the guess in `pistonTreats`); frames, water, things and vibrations beyond the stubs; the app.

### B1080 Item frames in the engine (wave R2; Opus, medium)

- **Purpose:** D11: frames as fixed things of the area, read by a comparator; closes `item_frame_reading`.
- **Read first:** section 3; ADR 0138 RL9 as found, D11; B1076's R35 and `results/<target>/cases-frames.json`; `fixtures/redstone-parity` case `item_frame_reading` and `comparator_item_frame`; `parts/comparator.ts`; `RedstoneItemFrameReading` in `packages/plugin-api/src/target.ts`.
- **Owner files:** the B1080 row of section 4.
- **Scope:** `frames.ts` holds frames (block, face, item, rotation) beside the world; the harness's `frame` step and a structure template's item frame entities (`framesFromTemplate`, pure, for B1085 to wire into **Run its redstone**, the showroom and Try it's building ground) put them there; the comparator reads one through a block by `comparator.itemFrame`; a frame changing wakes the comparator as R35 measures; What happened's line; the `item_frame_reading` name removed from `not-matched/frames.ts`.
- **Live view:** drawn by B1085 in Try it and **Run its redstone**; this brief hands it `RedstoneEngine.frames()`.
- **Exit criteria:** section 3's; `item_frame_reading` and `comparator_item_frame` match on both targets; B1076's frames cases match; `frames.test.ts` covers the template reading.
- **Out of scope:** hanging or turning a frame by hand in Try it (reserve B1091); drawing.

### B1081 Four new showroom contraptions (wave R2; Opus, medium)

- **Purpose:** D15: **Flying machine**, **Slime door** and **Twelve and no more** in Movement, **Powered from above** in Logic, from B1076's R32 block lists, steps and expectations.
- **Read first:** section 3; ADR 0132 D13 (as amended) and ADR 0138 R21 and D15; `packages/plugins/library/src/redstone/` (`contraption.ts`, `movement.ts`, `logic.ts`, `index.ts`); B1076's R32 and `results/<target>/cases-contraptions.json`; B905's DEVLOG entry.
- **Owner files:** the B1081 row of section 4.
- **Scope:** the four contraptions as library examples of `minecraft:structure_template` with `ExampleProject.showroom` (sentence, labelled parts, steps, expectations, the "Keeps going in Minecraft" line where RL14 applies), in their groups' order (each new one last in its group); mirrors in `examples/redstone/`; search words in `src/search/keywords.ts` (flying machine, slime, honey, push limit, quasi-connectivity, BUD); `tools/check-project` clean on both targets; 29 contraptions, 317 examples. A contraption that does not play every expectation in the engine on both targets is not added and is reported.
- **Live view:** the showroom's cards, clips and detail (the view lists contraptions from the library; B1085 adds the colours of slime, honey and obsidian to `ContraptionPicture.tsx`).
- **Exit criteria:** section 3's; `redstone-showroom.test.ts` plays all 29 to every expectation on both targets; `content.test.ts`' counts; the library goldens; first paint measured (library words sit in first-paint plugin chunks: at most 500 bytes).
- **Out of scope:** the app; recording on the game (B1086 records the contraptions into the fixture).

### B1082 Water and lava flowing in the area (wave R3; Opus, high; only if D12 is a go)

- **Purpose:** D12: vanilla water and lava spread, fall and recede at the measured delays in the fluid tick phase, washing away the parts R36 lists; closes `fluid_tick_phase`.
- **Read first:** section 3; ADR 0099 and ADR 0101 D5 (project fluids, limit Q29), ADR 0138 R1, RL9 as found, D12; B1076's R36 and `results/<target>/cases-fluids.json`; `packages/sim/src/fluids/` (`area.ts`, `catalogue.ts`, `cauldrons.ts`); the facts B1083 added (`fluidFlow`).
- **Owner files:** the B1082 row of section 4.
- **Scope:** `redstone/flow.ts` fills the fluid tick stub: sources and flowing levels of vanilla water and lava, by the facts' delays and levels; parts and blocks washed away or broken by the facts' lists; waterlogged parts keep their water; a vanilla bucket in Try it pours a source that flows (through `fluids/`), a project fluid still does not (Q29's line kept); What happened's lines; "Only in Minecraft" loses the flow line for vanilla fluids; `not-matched/fluids.ts` loses `fluid_tick_phase`. Cost: a 48 by 48 floor flooding from one source stays under the 2 ms bar.
- **Live view:** Try it draws the flowing levels (B1085, `tryit/fluids/`); **Run its redstone** the same.
- **Exit criteria:** section 3's; `fluid_tick_phase` and B1076's fluids cases match on both targets; `flow.test.ts`; every fluid and cauldron test of the sim green.
- **Out of scope:** project fluids flowing; swimming, pushing things, drowning.
- **If D12 is a no-go at the fold:** this brief does not run; `fluid_tick_phase` stays named with R36's cause.

### B1083 Plugin API 1.41.0, part 2: the sweep and the spike's numbers (wave R2; Opus, medium)

- **Purpose:** D9 and D16: every block's push outcome from the registry sweep, and the spike's other numbers, as facts; `pistonTreats` reads them in place of the guess.
- **Read first:** section 3; `packages/plugin-api/CLAUDE.md`; B1078's report; B1076's README (R25, R26, R30, R31, R33, R34, R36, R37, R38, the drafted facts) and `results/<target>/push-sweep.json`.
- **Owner files:** the B1083 row of section 4.
- **Scope:** still 1.41.0 (unreleased since B1078): `RedstonePistonFacts.sweep?` (`tried`: the count; `breaks`, `stays`, `notPulled`, `notSticky`: the exceptions to "moves, is pulled and sticks", ids without `minecraft:`); `quasiConnectivity.parts` with droppers, dispensers and the crafter where R26 found it; `attached` completed from R31; `torchBurnout.windowTicks` (R33); priorities assigned where R34 found a case; `fluidFlow?`, `things?` and `vibrations?` for the decisions the fold made a go, shaped as the fold says; values for both targets. `facts.ts`: `pistonTreats` from `sweep` (the name guess and the family fallbacks removed; a block not in the target's registry, a project block, keeps D9's project rule), project block types by the sweep's project part. `push-sweep.test.ts`: every block of each target's vendored registry gets the sweep's outcome. `schema-walk.test.ts` knows every new member.
- **Live view:** none of its own (facts); the engine's behaviour changes only where the guess was wrong, and the parity tests say which.
- **Exit criteria:** section 3's; plugin API and both targets' tests; the API report; the sim's tests green with any case the sweep closes or changes reported (and its name moved in `not-matched/pistons.ts`); first paint and the renderer total within D18 (exception lists only; report the facts' size on both targets).
- **Out of scope:** the engine's use of the flow, things and vibration facts (B1082, B1084).

### B1084 Things and vibrations (wave R3; Opus, high; the parts R37 and R38 call a go)

- **Purpose:** D13 and D14: the simple things and, if a go, vibrations; each closes its case only if it plays tick for tick on both targets.
- **Read first:** section 3; ADR 0138 R11, R12, R16, R22, RL1, RL2, D13, D14; B1076's R37, R38, R39 and `results/<target>/cases-things.json`, `cases-vibrations.json`; `parts/buttons-plates.ts`, `sources.ts`, `others.ts`; `packages/sim/src/local-source.ts` (the entities phase, summoned things pressing plates); `packages/sim/src/entities/`.
- **Owner files:** the B1084 row of section 4.
- **Scope:** `things.ts` fills the entities-phase stub for the go parts of R37: items and arrows falling straight down onto plates, buttons and targets, a killed mob's body for its death time and its drops, a minecart at rest on a detector rail, lit TNT and its fuse and the explosion's blocks where R37 found them fixed, a summoned lightning bolt on a rod; summoned by commands in Try it and by the harness's `cmd` steps (through `local-source.ts`); `vibrations.ts` for D14 if a go; R39's fix to a part set by a command (only the blocks the game updates); What happened's lines; the "Only in Minecraft" lines narrowed to RL15; `not-matched/things.ts` and `vibrations.ts` lose each case that now matches and keep the rest with R37's or R38's cause.
- **Live view:** Try it draws things on plates, lit TNT and the bolt (B1085, `tryit/render/`); **Run its redstone** the same.
- **Exit criteria:** section 3's; each go case matches on both targets and every other stays named with a sharper cause; `things.test.ts` and `vibrations.test.ts`; `determinism.test.ts` with things; `local-source.test.ts`; cost bars kept.
- **Out of scope:** sideways flight, things pushed by pistons, riders on moving blocks (RL15); drawing.

### B1085 The live views: Try it, Run its redstone, Redstone in this building, the showroom (wave R4; Opus, medium)

- **Purpose:** D17: everything the engine now runs is seen in the app; ADR 0138's app follow-ups.
- **Read first:** section 3; `app/CLAUDE.md`; ADR 0138 D17, R24, RL14; ADR 0132 D13; the reports of B1079 to B1084; `tryit/redstone/` and `redstone/` in full; `preview/RedstoneRunView.tsx`; `studios/structures/RedstoneSection.tsx` and `redstone-model.ts`.
- **Owner files:** the B1085 row of section 4. Not `TryItView.tsx`, `tryit-store.ts` or `App.tsx`: what needs them stops and reports.
- **Scope:**
  - Try it: obsidian (and any block the four contraptions use that the picker lacks) in the Redstone group; a piston's readout and the side panel say "Powered from the block above it" and "Carries 7 blocks"; slime and honey structures slide as one; "Keeps going in Minecraft" at the area's edge (RL14); item frames drawn flat with the item's picture from the jar (or MSM's look without it); flowing water and lava levels if B1082 ran; things on plates, lit TNT flashing and the bolt if B1084 ran; the building ground reads a template's frames (`packages/sim/src/grounds/`).
  - **Run its redstone:** frames from the template, the edge line; B906's `RunScene` exported from its module so the showroom can share it (the follow-up), used by `ContraptionDetail.tsx`.
  - **Redstone in this building:** **What powers what** names power from above; a slime or honey block lists the blocks it carries; `redstone-model.ts` imports `partProperties` from `@msm/sim` and drops its copy.
  - The showroom: `ContraptionPicture.tsx` colours for slime, honey and obsidian and a picture for each new contraption; the detail's part lines for the new parts.
  - Every new piece lazy (section 3); words in the notes for B1087.
- **Live view:** this brief is the live view; unit tests in the folders' tests for each new line and drawing pass.
- **Exit criteria:** section 3's; app unit tests green; first paint at most +500 bytes and the renderer total within D18 (report every chunk that grew); the existing e2e `redstone-path` and `redstone-showroom-path` green under `xvfb-run -a` (run, not edited).
- **Out of scope:** e2e specs (B1087); the engine.

### B1086 Parity on the game: the fixture grows, the push sweep GameTest, the counts (wave R4; Opus, high; Gradle)

- **Purpose:** D2 and D18's parity bars: the spike's kept cases and the four contraptions recorded on the game in `fixtures/redstone-parity/`; the registry sweep checked on every CI run; the preview's count.
- **Read first:** section 3; `engine-mod/CLAUDE.md`; `fixtures/redstone-parity/README.md`; B909's DEVLOG entry; B1076's README and `results/`; the reports of B1079 to B1084.
- **Owner files:** the B1086 row of section 4.
- **Scope:** `make_builds.ts` adds the spike's kept cases (from `docs/reference/spikes/b1076/results/`, groups by subject) and builds the four contraptions from the library; `record.sh` on both versions (every case twice, no difference); `RedstoneParityTest` plays them (and the harness's new steps, if any); new `PistonSweepParityTest` (a GameTest pushing, pulling and slime-pulling every block of the registry and comparing with `TargetFacts`' `pistons.sweep`, read from a file the parity build writes from the targets, failing on any difference); its Gradle task and a CI step on both versions within the parity job's timeout; two sim-parity scenarios (a quasi-connected piston, a slime structure) in `fixtures/sim-parity/scenarios.json`; `redstone-parity.test.ts` and `spike-traces.test.ts` over the grown fixture, every case not matched named in its subject's file with its cause; README's "Measured" section with the counts.
- **Live view:** none (tests).
- **Exit criteria:** section 3's; the game plays every case green on both versions, twice with no difference; the sweep GameTest green on both; the preview's count reported (bar: D18); `./gradlew -p parity build` and the redstone tasks on both versions; the CI step's time measured (report it).
- **Out of scope:** engine fixes (a mismatch found here goes to the report and, on the orchestrator's word, a fix brief).
- **Not beside:** B1076, or a third Gradle brief of any plan.

### B1087 e2e, guide, search, AI helper lines, changelog lines (wave R5; Opus for e2e and the prompt, Sonnet for the guide)

- **Purpose:** prove the batch end to end and make it findable and explained.
- **Read first:** section 3; `app/e2e/redstone-path.spec.ts` and `redstone-showroom-path.spec.ts`; `docs/guide/redstone.md`; the notes of B1079 to B1086 (labels, words, queries).
- **Owner files:** the B1087 row of section 4.
- **Scope:** new `app/e2e/redstone-2-path.spec.ts` (80 spec files): in Try it, a sticky piston moving a slime structure and a piston powered from above moving on a neighbour change; the showroom's **Flying machine** run in its detail to its wall; **Run its redstone** on a building holding a frame read by a comparator; and the two follow-ups without e2e: the lobby's **A button that starts the round** with **Try the button**, and the Map tab's **Redstone in your map**. The guide: `redstone.md`'s "not copied" lines rewritten (line 144 today), a section on pistons that stick, the push limit and power from above, the four contraptions, what is still only in Minecraft; `try-it.md` where it lists redstone. Search: one golden query for each new contraption and for "quasi connectivity", "slime block", "push limit"; the miss "and gate" with the sample mod open fixed or explained (ADR 0138 follow-up). The AI prompt's Try it redstone lines (`packages/ai/src/prompt/try-it.ts`): trim to make room (110,296 of 110,300 today), re-pin. CHANGELOG `[Unreleased]` Added and Changed lines.
- **Live view:** the e2e is the live check.
- **Exit criteria:** section 3's; the new spec green three runs in a row under `xvfb-run -a`, and `redstone-path` and `redstone-showroom-path` green; the golden queries' first-hit rate not lower than before; `ai-prompt-truth` tests green under the budget (no raise; a raise needs the orchestrator and a line in ADR 0125 D7); `docs/site` builds.
- **Out of scope:** product fixes beyond what a spec needs (report them).

### B1088 Close (wave R6; main session)

- ADR 0138 Part 2 accepted (with findings): each decision's outcome, the spike's answers R25 to R40, the limits as found, the budgets, the parity counts, findings, the notes of section 7; this plan deleted and its links fixed; DESIGN §20 rewritten for part 2; ADR 0132 D13's amendment as built; `packages/sim/CLAUDE.md`'s redstone lines (the limits that went); root `CLAUDE.md` (plugin API 1.41.0, 317 examples, the parity figures, e2e 80 spec files, the budgets); ROADMAP ticks and a Milestone Log row; HANDOFF's State, Next and "Waiting on the user" (the in-game checks: a flying machine, a slime door, a powered-from-above piston and a frame read by a comparator, each on both versions; the vetoable defaults; section 2's questions); the measured first paint and renderer total from an empty `app/out`; the release on the standing word (the version bump is the main session's).

## 6. Reserves

- **B1089** Vibrations in full (every game event a sculk sensor and a calibrated sculk sensor hear), if B1076 makes D14 a no-go or only a part (user's word).
- **B1090** A bigger or moving area for flying machines that leave Try it's 48 by 48 area (RL14; user's word).
- **B1091** Hanging and turning item frames by hand in Try it (D11; user's word).

## 7. Notes from implementation

(The main session appends each executor's "Notes for the plan" here.)
