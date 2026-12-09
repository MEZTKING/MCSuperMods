# Try it follow-ups: plan and briefs

**Folded on 2026-12-09.** The spikes B1156 and B1157 answered TQ1 to TQ18; ADR 0147's "Amendment after the spikes (B1156 and B1157)" (A1 to A20) holds their answers, and sections 1 and 3 to 7 below are rewritten to match. D18 is a no-go: B1176 does not run. The first paint ceiling is 5,622,230 bytes (section 3).

Orchestrator, 2026-12-09, from the working tree while Copy a building closes (Convert a world's B1148 merged). Design: [ADR 0147](adr/0147-try-it-follow-ups.md) (Proposed: D1 to D20, the spikes' questions TQ1 to TQ18, limits TL1 to TL17, and the amendment A1 to A20, which stands where it differs). It amends [ADR 0085](adr/0085-try-it-in-app-test-area.md) and [ADR 0087](adr/0087-try-it-worlds.md). Sources: ROADMAP "Add-on after 1.0 — Try it, the in-app test area" (its follow-ups line), ADR 0085's findings and limits (T1–T16, L1–L24), ADR 0087's findings, the Try it lines of ADRs 0101, 0112, 0117, 0119, 0122, 0132, 0138 and 0142, `docs/HANDOFF.md` ("thin vanilla blocks' shapes in Try it"), `docs/guide/try-it.md#limits`. Brief ids **B1156 to B1178**, reserves **B1179 to B1183** (B1112 to B1137 are Copy a building's, B1138 to B1155 Convert a world's). **Order** (the user's standing order): Rules on Paper, Copy a building, Convert a world, **this batch**, then the Redstone follow-ups B1091 and B1089. The two spikes (wave T0) touch no product file and may start while Convert a world closes, where workers are free. Every brief runs on Fable (the user's rule of 2026-12-09), at the effort its heading names. The facts take plugin API **1.47.0** (Convert a world's B1140 took 1.46.0).

What this batch brings, ranked by value to a mod maker:

| Source | What | Carried by |
|---|---|---|
| HANDOFF "thin vanilla blocks' shapes"; ADR 0138 open follow-up; L2, L10 | Minecraft's blocks on their real shapes and surfaces; sprinting, sneaking at edges, swimming | B1156, B1158, B1161 |
| L11; ADR 0101 D5, 0112 D5 | Screens that work: items move, machines and furnaces smelt, crafting by recipes | B1156, B1165 |
| L3; ADR 0085 D9 events never fired | Mobs with health, hurt, death and drops listed; goals about right | B1156, B1158, B1167, B1168 |
| ADR 0085 follow-ups (`while_held`, `while_worn`, `key.*`, `vehicle.*`) | Held and worn items run; keys and vehicles reach scripts | B1166 |
| L7; ADR 0085 "light levels said, not drawn" | Light drawn, night falls | B1156, B1157, B1162, B1163 |
| L13 (since ADR 0121 the app can play them) | Minecraft's sounds in Try it | B1158, B1164 |
| L12 | Portal frames light, portals take you to the destination | B1156, B1169 |
| ADR 0087 follow-ups (Nether, End, custom dimensions, LZ4, `Data.spawn`) | From my world: any dimension, block entities, frames, project mobs, where I last stood | B1156, B1170 |
| L23 | Animated and large pictures | B1157, B1171 |
| L9 | Saplings into trees | B1157, B1172 |
| ADR 0132 reserve B914; ADR 0142 CL14; ADR 0085 follow-ups | Practice players, held items, trails, displays, chips over mobs | B1173 |
| ADR 0085, 0101 small follow-ups | Doors, scaffolding, support, `knows item`, the hanging sign, the picker, the look | B1174 |
| T9, HANDOFF question 6 | Software drawing when the GPU is blocked | B1157, B1159 |
| ADR 0085 D10 gaps | Sim-parity scenarios for the twenty types, weathering, `on_trade`, `on_entity_inside`, vehicles, and the batch's new first-level behaviours | B1175 |
| ADR 0085 D4 (per element) | Faster re-lowering, only if measured slow: **closed as a no-go** (30.7 ms median on a 297-element project against the 150 ms bar; A12) | B1157 |

**Not in scope:** the player's own health, hunger or damage (ADR 0085 D6 for the player stands); a bigger area (B1180); Bedrock worlds in From my world (B1179; Convert a world's reserve B1155 is its sibling); item frames hung by hand (Redstone follow-up B1091); vibrations in full (B1089); mirroring a real server (ADR 0085 D15); a re-measure on a hardware GPU (the user's check list); any version or release step.

## 1. What was checked, and what is true in the code

Checked by reading the tree on 2026-12-09 (no build run).

| # | Subject | Verified in | Finding |
|---|---|---|---|
| P1 | Vanilla props' shapes | `packages/sim/src/blocks/catalogue.ts` `shapes()`; `blocks/shapes.ts` `ShapeFacts`, `partOutline`, `partCollision` | Every vanilla block that is not a redstone part is a full cube; redstone parts have shapes read by eye (B910); `ShapeFacts` is sim-internal. |
| P2 | Sound types | `packages/targets/mc-26.3/src/sound-types.ts` (131 names, `BlockFacts.soundTypes`) | Names only; no per-state type, no event ids. |
| P3 | Vanilla sounds | `app/src/renderer/src/audio/` (`player.ts`, `resolve.ts`, `vanilla-sounds.ts`); `tryit/effects.ts` `VANILLA_SOUND_NOTE` | The app plays Minecraft's sounds from the asset store (ADR 0121); Try it still captions them. |
| P4 | Container items | `packages/sim/src/commands/containers.ts` (`containerItems`, `writeItems`); `redstone/parts/hopper.ts`; `SimWorld.blockEntity` | Items live in block entity data; comparators and hoppers read them. |
| P5 | Screens | `tryit/MockScreen.tsx`, `blocks2/BagScreen.tsx`, `sim/blocks/screens.ts`, `sim/items/bags.ts` | Mock-ups; nothing moves. |
| P6 | Vanilla data files | `app/src/shared/ipc-contract.ts` `minecraftDataFiles` (`folders`, `DATA_FILES_MAX`); `app/src/shared/platform.ts` `LIVE_VIEW_DATA_FOLDERS`, `LOOKS_DATA_FOLDERS`; `app/src/main/platform/node-platform.ts` | **Corrected at the fold (B1157 TQ18):** the channel serves only the folders the asset cache keeps, and `recipe` is not one of them, so the renderer gets no recipes today. Adding it to `LIVE_VIEW_DATA_FOLDERS` makes the cache re-extract itself once per target (12 to 14 s). |
| P7 | Mobs | `sim/entities/` (`entity-world.ts`, `sim-entity.ts`, `wander.ts`, `spawn.ts`, `mobs2.ts`, `boats.ts`) | Wander or hover; a hit removes and fires `on_death`. |
| P8 | Goal types | `packages/schemas/mcdoc/msm/definition.mcdoc` `GoalType` | 16: wander, look_at_player, look_around, melee_attack, flee, follow, ranged_attack, tempt, panic, leap_at_target, swoop, roost, collect_items, dig_items, play_dead, barter. |
| P9 | Held and worn | `sim/events/definitions.ts` (specs for `msm:while_held`, `msm:while_worn`) | In the table, never ticked. |
| P10 | Script events never fired | `sim/script/bridge.ts` `NOT_FIRED` | `entity.hurt`, `entity.damaged`, `player.respawn`, `player.leave`, `player.changeDimension`, the 1.7 events; key and vehicle events are not sent. |
| P11 | Light | `sim/` (no light module); T3 | None. |
| P12 | Portals | `sim/events/actions.ts` (`light_portal` said), `tryit/render/portal.ts` | Look and particles only. |
| P13 | Reading saves | `packages/interop/src/world/area.ts` (Overworld only), `box.ts` (`readWorldBox`, `SaveReader`, `dimensionFolders`, any dimension, block entities, entities), `region.ts` (LZ4 type 4 refused), `level.ts` | Copy a building's box reader exists and is merged (B1117). |
| P14 | Generated ground | `tryit/grounds.ts` (`generatedSources`: project dimensions, designs, presets), `session-source.ts` `GeneratedGround` | Any project dimension, and the Nether and End of a design, can be a window. |
| P15 | Atlas | `tryit/render/resources.ts` (deepslate `TextureAtlas`) | 16 by 16 tiles, first frame. |
| P16 | Lowering | `tryit/session-source.ts` `SessionFiles`, `LOWER_DEBOUNCE_MS` 300; `packages/core/src/lowering/lower-project.ts` (entries carry `elementId`) | Whole expanded project each time; the element id is available per output. |
| P17 | Picker | `tryit/TryItView.tsx` `PROP_LIST_LIMIT = 60` | Cap stands. |
| P18 | WebGL fallback | `app/src/main/` (no `swiftshader` anywhere); `preview/webgl.ts` | No switch. |
| P19 | Parity | `fixtures/sim-parity/scenarios.json` (110 scenarios), `engine-mod/src/gametest/java/dev/mcsupermods/runtime/gametest/MsmSimParityGameTest.java`, `packages/sim/test/sim-parity.test.ts`; `engine-mod/parity/src/main/java/dev/mcsupermods/parity/PistonSweepParityTest.java` | No scenario for the twenty types, weathering, `on_trade`, `on_entity_inside`, vehicles. The push sweep is the pattern for a state sweep. |
| P20 | Lazy facts | `packages/targets/mc-26.3/src/index.ts` (`Object.defineProperty` for `loadBuildingFacts`, `loadConversionFacts`); `packages/plugin-api/src/version.ts` `1.46.0` | The pattern for `loadPreviewFacts`. |
| P21 | Turbo | `turbo.json` | No `@msm/sim#test` entry. |
| P22 | Hotspot files | `tryit/TryItView.tsx` 1,946 lines, `tryit/session-source.ts` 1,784, `sim/src/local-source.ts` 2,476 | Every feature touches them; the scaffold (B1160) adds every seam so later briefs do not. |
| P23 | Budgets | `tools/check-size/index.ts` | `app.asar` budget 34 MB, stop line 33 MB; renderer 22 MB, stop line 21.8 MB; first paint 6 MB, stop line 5,767,168 bytes (the tool counts in MiB). Measured at the fold (2026-12-09, `2ac45121`, empty `app/out`): first paint 5,621,230 bytes in 135 files, renderer 21,909,911 bytes in 516 files; `app.asar` 33,587,501 bytes at B1132 (stop line 34,603,008). |
| P24 | Feature at a spot | `packages/terrain/src/index.ts` (exports `placeFeatures` only), `src/features/kinds.ts` (`placeConfigured(ctx, ref, p, where, depth)`), `features/level.ts` (`FeatureLevel`), `features/random.ts` (`FeatureRandom`) | One configured feature can be placed at a spot (B1157 TQ17: 0.1 to 1.8 ms) but nothing exports it; huge mushrooms and huge fungi are not engine types. |
| P25 | The player in a save | `packages/interop/src/world/level.ts` (reads `Data.spawn` already), `src/convert/copy.ts` (pairs `players/data` with `singleplayer_uuid`) | 26.x keeps the single player in `players/data/<singleplayer_uuid>.dat`, not `level.dat` (B1156 TQ9). |
| P26 | Lazy facts storage | `packages/targets/mc-26.3/src/building-facts/` (`measured.generated.ts` deflate-raw base64, inflated by `DecompressionStream`) | The pattern B1158 follows; the targets have no `fflate`. |
| P27 | Sound sets | `packages/targets/mc-26.4/src/sound-sets.ts` (`BlockFacts.soundSetEvents`); `mc-26.3/src/sound-types.ts` (names only) | 26.4's sets equal the game's in every event (B1156 TQ2); 26.3 needs the measured events. |
| P28 | Parity mod layout | `engine-mod/parity/src/mc/26.3/java/`, `src/mc/26.4/java/` (per-version seams), `build.gradle.kts` (a task per parity group) | Where the sweep's sound seam and its task go. |

## 2. Decisions and questions for the user

The decisions are ADR 0147's D1 to D20; its "Vetoable defaults" lists twelve. Work goes ahead on the user's word "do all the recommended". Questions asked at the close with the checks (none blocks a wave):

1. Mobs in Try it now have health, get hurt and die, with their drops listed rather than given (ADR 0085 said no damage at all). Is that right, or should a hit still only remove a mob?
2. When a PC's graphics card is blocked, Try it and the previews offer **Use software drawing** (slower) rather than turning it on by themselves. Is the offer enough? (HANDOFF question 6.)
3. Should Try it's area grow to 64 by 64 by 48 (reserve B1180)? The spike drew it at 26.2 frames a second with light (bar 20) and a full build of 0.3 to 0.5 s (ADR 0147 A16).

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests).

- **Read first:** root `CLAUDE.md`; ADR 0147 in full, **its "Amendment after the spikes (B1156 and B1157)" (A1 to A20) above all**; ADR 0085 (D5, D10, the findings, L1 to L24) and ADR 0087; `packages/sim/CLAUDE.md`; `app/CLAUDE.md` (the `tryit/` lines) for app briefs; `packages/interop/CLAUDE.md` for B1170; `engine-mod/CLAUDE.md` for B1156, B1158 and B1175; the spikes' reports `docs/reference/spikes/b1156/` and `b1157/` (read-only; their scratch code is never imported or copied as it is); the last DEVLOG entry; section 7 of this plan.
- **Who runs what:** every brief runs on Fable at the effort its heading names; a stuck brief is rerun on Fable at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with its pinned hashes, `docs/guide/`, `app/src/main/ipc.ts`. This batch needs none of them before Copy a building and Convert a world have closed; section 4 names the owner of each.
- **Say it out loud (ADR 0085 D5):** whatever a brief does not run calls `SimLog.onlyInMinecraft(...)` once, in plain words. A behaviour that moves to the first level ("shown as in the game") names the scenario (B1175) or the sweep (B1158) that checks it; anything else is labelled "about right" where the user sees it.
- **Pure sim:** `@msm/sim` stays free of DOM, Node and Electron, deterministic (seeded randomness only), and takes version facts as arguments (`PreviewFacts`, `TargetFacts`); no `26.<n>` literal outside `packages/targets` (`tools/check-deps`).
- **Clean room:** the sweep and the scenarios learn by calling the game's own methods and observing; no Mojang method body is read, decompiled or transcribed. Vanilla recipes, sounds, models and worldgen come only from the user's jar and asset store at runtime, never committed, bundled or exported.
- **Live view (ADR 0119 D1):** each app brief says what the user sees change in Try it and after which edit or action, and how fast.
- **Findable:** new words ("light", "night", "dark", "sounds", "footsteps", "portal travel", "go through my portal", "my nether", "chest contents", "where I stood", "animated texture", "hd texture", "grow a tree", "mob health", "hit a mob", "mob chases", "crafting", "smelting", "furnace", "machine works", "armour slots", "off hand", "software drawing", "graphics card", "webgl", "sprint", "swim") go to the app's command sentences (`commands/built-in-commands.ts`) and the settings catalogue; B1177 owns the golden queries.
- **Plain words:** British English, no ids in the default view, every user-facing sentence in the notes for B1177.
- **Budgets (ADR 0147 D19):**
  - **First paint:** each app brief measures before and after on its own base (`pnpm --filter @msm/app build`, `node tools/check-size/index.ts`, from an empty `app/out`). Shares: B1159 300 bytes, B1177 600, every other brief 0. **Ceiling: 5,622,230 bytes** (the fold's measurement, 5,621,230 bytes in 135 files on 2026-12-09, plus 1,000); stop line 5,767,168.
  - **Renderer (lazy chunks):** the facts chunks at most **120 KB** for both targets together (B1158; expected about 65 KB: 54 KB of base64 for 26.3's table, 6 KB for 26.4's differences, a few KB of item, fuel and sound tables; ADR 0147 A18); Try it's chunks at most +200 KB in all: B1160 5, B1161 20, B1162 12, B1163 12, B1164 10, B1165 30, B1166 10, B1167 12, B1168 20, B1169 15, B1170 10, B1171 15, B1172 6, B1173 15, B1174 8 (KB). Measured at the fold: 21,909,911 bytes against the stop line of 21.8 MiB (22,858,957 bytes), room about 949 KB.
  - **`app.asar`:** at most +550 KB for the batch (B1158 the facts, the rest the chunks and B1170's interop code). Last measured 33,587,501 bytes at B1132 (after Convert a world's code merged) against the stop line of 33 MiB (34,603,008 bytes): room 1,015,507 bytes, so no question to the user is needed. B1158 and B1170 build `dist:dir` and report `app.asar` before and after.
  - **Frame rate:** every brief that draws (B1161, B1163, B1171, B1173) measures 640 by 360 under SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`, `xvfb-run -a`) on the grid, a Flat world and a From my world area, before and after, with **Smaller picture** off, as **the median of three interleaved runs with the range** (B1157 found the same scene reading 1 to 2 times faster across runs on a shared machine); the From my world area is a vanilla 26.3 server world of seed 3141592 made in a scratch folder by the method of `docs/reference/spikes/b1157/scratch/server-run.sh` and deleted after. The bar is ADR 0085 D11's 20 frames a second at the median with everything of the batch on. A brief below the bar stops and reports.
- **Gradle:** B1156, B1158 and B1175; at most two Gradle briefs at once across all plans; client GameTests one at a time per container (HANDOFF).
- **No new dependency** (ADR 0147 D19): the LZ4 decoder and its XXH32 check, the light engine, path search and recipe matcher are MSM's own; the facts are inflated with `DecompressionStream`, as the building facts are.
- **The spikes' answers are binding:** each brief's work and exit criteria below follow ADR 0147 A1 to A20; where a brief and the amendment differ, the amendment stands and the brief says so in its report.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| T0 | **B1156** spike on the game (high; Gradle) · **B1157** spike in the app (high) | | Two executors; no product file. May run while Convert a world closes. |
| Fold | Done 2026-12-09: ADR 0147's "Amendment after the spikes" (A1 to A20), sections 1 and 3 to 7 rewritten, the ceilings in section 3 | T0 | The orchestrator. Wave T1 starts once Convert a world has closed (B1150). |
| T1 | **B1158** facts, plugin API 1.47.0 and the sweep (medium; Gradle) · **B1159** software drawing (medium) · **B1160** the scaffold (medium) | the fold | Three executors. B1160 writes the facts adapter against section 5's `PreviewFacts` shape and merges after B1158. |
| T2 | **B1161** real shapes, surfaces and movement (high) · **B1162** the light engine (high) · **B1163** light drawn (medium) · **B1164** Minecraft's sounds (medium) · **B1165** screens that work (high) | T1 merged | Five executors, no Gradle. |
| T3 | **B1166** held, worn, keys and vehicles (medium) · **B1167** mobs that live (high) · **B1168** mob goals (high) · **B1169** portals (high) · **B1170** From my world 2 (high) | T2 merged | Five executors, no Gradle. |
| T4 | **B1171** pictures (medium) · **B1172** trees (medium) · **B1173** drawn in the 3D view (medium) · **B1174** the smaller fixes (medium) · **B1175** sim-parity scenarios (high; Gradle) | T3 merged | Five executors, one Gradle. |
| T5 | **B1177** e2e, guide, search, changelog, AI words (medium) | T4 merged | One executor. B1176 does not run (D18 no-go, A12). |
| T6 | **B1178** close (main session) | T5 | ADR 0147 accepted with findings; the plan folded in and deleted. |
| Reserve | **B1179** to **B1183** (section 6) | | Only on the main session's or the user's word. |

| Shared file or folder | Owner |
|---|---|
| `docs/reference/spikes/b1156/` (new) | B1156 (T0); read-only after |
| `docs/reference/spikes/b1157/` (new) | B1157 (T0); read-only after |
| `packages/plugin-api/src/target.ts`, `version.ts`, `CHANGELOG.md`, the API's tests; `packages/targets/mc-26.3/src/preview-facts/` and `mc-26.4/src/preview-facts/` (new) and one loader line in each target's `src/index.ts`; `packages/targets/all/test/` (a preview facts test); `engine-mod/parity/src/main/java/dev/mcsupermods/parity/BlockStateSweepParityTest.java` (new), its per-version sound seam in `engine-mod/parity/src/mc/26.3/java/` and `src/mc/26.4/java/` (new files only), its task in `engine-mod/parity/build.gradle.kts` and its line in the parity mod's `fabric.mod.json`; `tools/measure-block-states/` (new) | B1158 (T1) |
| `app/src/main/index.ts` (the switches at start), `app/src/main/platform/settings.ts` (one setting), `app/src/main/ipc.ts`, `app/src/preload/`, `app/src/shared/ipc-contract.ts` and the channel list (the relaunch channel), `app/src/renderer/src/global.d.ts` (its line), `preview/webgl.ts` and the no-WebGL message component, Settings' Looks page, `components/settings-catalogue.ts` | B1159 (T1); one comment line of `ipc-contract.ts` to B1165 (T2); `ipc.ts`, preload, `ipc-contract.ts`, `global.d.ts` then B1170 (T3) |
| `packages/sim/src/local-source.ts`, `src/types.ts`, `src/index.ts`, `src/entities/entity-world.ts`, `src/entities/sim-entity.ts`, `src/blocks/state-facts.ts` (new), the stub files of section 5's B1160 list, `turbo.json`; `app/src/renderer/src/tryit/TryItView.tsx`, `session-source.ts`, `tryit-store.ts`, `render/TryItCanvas.tsx`, the stub files under `tryit/` of B1160's list; `app/e2e/tryit-2-path.spec.ts` (new, skipped) | B1160 (T1); then `TryItCanvas.tsx` to B1163 (T2); `local-source.ts` and `TryItView.tsx` to B1174 (T4); `session-source.ts` to no one (B1176 does not run; a brief that needs it asks the orchestrator); the e2e spec to B1177 (T5) |
| `packages/sim/src/blocks/catalogue.ts`, `shapes.ts`, `state-facts.ts`, `placement.ts`, `src/player/` (all), `test/blocks/`, `test/player/`, the expected boxes in `test/redstone/` that A1 corrects; `tryit/input.ts` | B1161 (T2); `input.ts` then B1166 (T3) |
| `packages/sim/src/light/` (B1160's stub filled), `test/light/` | B1162 (T2) |
| `tryit/render/light.ts`, `tryit/panels/LightPanel.tsx`, `tryit/render/sky.ts` | B1163 (T2) |
| `packages/sim/src/sounds/`, `test/sounds/`; `tryit/effects.ts`, `tryit/sounds/` (new), `tryit/panels/SoundsPanel.tsx` | B1164 (T2) |
| `packages/sim/src/screens/` (new), `src/blocks/screens.ts`, `src/items/bags.ts`, `test/screens/`; `tryit/MockScreen.tsx`, `tryit/blocks2/BagScreen.tsx`; `app/src/shared/platform.ts` (`recipe` in `LIVE_VIEW_DATA_FOLDERS` and the tests that pin that list); the `DATA_FILES_MAX` comment in `app/src/shared/ipc-contract.ts` (one line, between B1159 and B1170) | B1165 (T2) |
| `packages/sim/src/items/held.ts` (stub filled), `src/events/triggers.ts`, `src/events/definitions.ts`, `src/script/bridge.ts`, `src/controls/key-engine.ts`, `src/vehicles/` (the script event lines only), `test/events/`, `test/script/`; `tryit/hotbar.ts`, `tryit/panels/WornSlots.tsx`, `tryit/input.ts` | B1166 (T3); `hotbar.ts` then B1174 (T4) |
| `packages/sim/src/entities/life.ts` (stub filled), `src/entities/damage.ts` (new), `test/entities/life*` | B1167 (T3) |
| `packages/sim/src/entities/goals/` (stub filled), `src/entities/paths.ts` (new), `src/entities/wander.ts`, `test/entities/goals*` | B1168 (T3) |
| `packages/sim/src/travel/` (stub filled), `src/events/actions.ts` (the `light_portal` case), `test/travel/`; `tryit/travel.ts` (stub filled), `tryit/panels/TravelBar.tsx` | B1169 (T3) |
| `packages/interop/src/world/lz4.ts` (new, with its XXH32), `region.ts` (the LZ4 case, external chunks too), `level.ts` (the comment settled) and a reader for `players/data/<singleplayer_uuid>.dat` (`world/player.ts`, new), `test/world/`; `app/src/main/platform/try-it-worlds.ts`, `ipc.ts`, preload, `ipc-contract.ts`, `global.d.ts` (the Try it world lines); `tryit/grounds.ts`, `tryit/GroundPicker.tsx`; `packages/sim/src/grounds/extras.ts` (stub filled) | B1170 (T3) |
| `tryit/render/atlas.ts` (stub filled), `tryit/render/resources.ts` | B1171 (T4) |
| `packages/sim/src/tick/growth.ts`, `tryit/trees.ts` (stub filled), `app/src/renderer/src/terrain/worker.ts` and `client.ts` (one request kind), `packages/terrain/src/features/at-spot.ts` (new), one export line in `packages/terrain/src/index.ts`, `packages/terrain/test/features/at-spot.test.ts` (new) | B1172 (T4) |
| `tryit/render/mobs.ts`, `render/players.ts` and `render/held.ts` (stubs filled), `tryit/Chips.tsx`, `tryit/client-emitters.ts`, `app/src/renderer/src/preview/geo/renderer.ts`, `preview/PreviewCanvas.tsx` (opacity flags only) | B1173 (T4) |
| `packages/sim/src/local-source.ts`, `src/blocks/types2/`, `src/blocks/types3/`, `src/blocks/neighbours.ts`, `src/blocks/interact.ts`, `src/blocks/weathering.ts`; `tryit/TryItView.tsx`, `tryit/hotbar.ts` (scaffolding's collision is B1161's, A1) | B1174 (T4) |
| `fixtures/sim-parity/` (scenarios, the fixture project, its lowered content), `MsmSimParityGameTest.java`, `packages/sim/test/sim-parity.test.ts` and its step reader | B1175 (T4) |
| `app/e2e/tryit-2-path.spec.ts`, `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `commands/built-in-commands.ts`, `docs/guide/try-it.md`, `entities-and-models.md`, `mob-behaviours.md`, `portals.md`, `containers-and-machines.md`, `playing-and-testing.md`, `looks.md`, `CHANGELOG.md` `[Unreleased]`, `packages/ai/src/prompt/` and its pinned hashes | B1177 (T5) |

## 5. The briefs

### B1156 Spike on the game (wave T0; high; Gradle)

**Done 2026-12-09** (`docs/reference/spikes/b1156/`; answers folded as ADR 0147 A1 to A3, A5 to A11). The brief below is kept as it was run.

- **Purpose:** answer TQ1 to TQ10 of ADR 0147 on each target's real server, as data the facts brief packs and the scenarios brief checks.
- **Read first:** section 3; ADR 0147 D2 to D10, D16, D17, TQ1 to TQ10; `PistonSweepParityTest.java` (how a sweep places every state and writes JSON); `MsmSimParityGameTest.java` (how a scenario is played); `tools/measure-building-facts/README.md` (a scratch server, frozen ticks); ADR 0077 and `engine-mod`'s portal code (MSM's own, read freely); ADR 0075 machines; `fixtures/sample-portals`, `sample-machines`, `sample-mob`.
- **Owner files:** `docs/reference/spikes/b1156/` (README, results JSON, throwaway GameTest sources kept as text, never built into the mod). Product files are read-only; throwaway test classes live in a scratch copy of `engine-mod`.
- **Work:**
  - TQ1 to TQ4: a throwaway sweep that places every block state of the target on a frozen server and reads the collision and outline shapes, `getLightEmission`, the light blocking, the sound type (matched by identity against the public `SoundType` constants) with its five events, volume and pitch, friction, speed and jump factors, and "can be replaced" when placing stone; counts, distinct shapes, an encoding and its size (plain and deflated), 26.4 as differences; offset plants and position-dependent shapes listed; B910's eyeballed sizes compared.
  - TQ3's twelve light layouts: block and sky light at named positions, both targets.
  - TQ5: a mock player hits a project mob of 20 health with the hand, a project sword and an iron sword: health after each hit at ticks 0, 5, 10, 11 and 20; ticks from 0 health to removal; every vanilla item's attack damage from its attribute modifiers.
  - TQ6: crafting results through the game's recipe lookup for a set of grids (shaped, shapeless, tags, project and vanilla); a furnace and a smoker with coal (output per tick); a project machine (output and time); a shift-click count, observed through a container menu where a GameTest can drive one (else said and left to B1165's approximation).
  - TQ7: a project portal frame lit by its igniter and by `light_portal`: sizes that fill and are refused, ticks before travel, exit placement.
  - TQ8: a world written with `region-file-compression=lz4`: the chunk bytes' framing, documented with offsets, and one decoded chunk compared with the zlib copy.
  - TQ9: a single-player world saved by a client GameTest on each target: `level.dat`'s spawn fields and the player's position and dimension fields.
  - TQ10: `msm:while_held` and `msm:while_worn` ticks in the runtime.
- **Exit criteria:** every TQ answered "go", "go with a change" or "no-go" in the README with the evidence; results JSON per target; the encoding's sizes; nothing in `engine-mod/` or `packages/` changed; build outputs deleted.
- **Out of scope:** product code; the committed sweep (B1158); scenarios (B1175).

### B1157 Spike in the app (wave T0; high)

**Done 2026-12-09** (`docs/reference/spikes/b1157/`; answers folded as ADR 0147 A4, A7 and A12 to A17; D18 a no-go). The brief below is kept as it was run.

- **Purpose:** answer TQ11 to TQ18 in the running app, by throwaway prototypes outside the product files.
- **Read first:** section 3; ADR 0147 D7, D11 to D15, D18, TQ11 to TQ18; `tryit/render/TryItCanvas.tsx`, `resources.ts`, `world-structure.ts`; `tryit/session-source.ts`; `terrain/worker.ts`; `preview/webgl.ts`; ADR 0085 D11's method (SwiftShader, 640 by 360, B385).
- **Owner files:** `docs/reference/spikes/b1157/` (README, numbers, scratch code kept as text). Prototypes live in a throwaway worktree that is never committed.
- **Work:** TQ11 lowering times (three projects, median and worst of ten, in the renderer); TQ12 light as vertex colours in Try it's own chunk building, flat and smooth, rebuild cost, frame rate; TQ13 an atlas of Try it's own with 16, 32 and 64 pixel tiles and strips, `texSubImage2D` per tick, memory; TQ14 the main process's view of a blocked GPU and a relaunch with the switches in a packaged Linux build (`dist:dir`), and no change with a GPU; TQ15 frame rate with a From my world area of a server-made world in a scratch folder (full cubes against a rough shape mix), 24 mobs with an A* each at 20 ticks a second, a batched mob shader against today's; TQ16 a 64 by 64 by 48 area; TQ17 one configured feature placed at a spot by the terrain worker on demand; TQ18 the jar's `recipe` folder through `minecraft:dataFiles` (size, read time, recipe types per target).
- **Exit criteria:** every TQ answered with numbers and a go or no-go in the README; D18's go or no-go stated against its 150 ms bar; nothing in the product tree changed; `app/out` and `app/dist` deleted.
- **Out of scope:** product code.

### B1158 Facts, plugin API 1.47.0 and the sweep (wave T1; medium; Gradle)

- **Purpose:** ADR 0147 D16 as amended by A18: the measured facts every sim brief takes as arguments, lazily loaded, and a sweep that fails when the game drifts.
- **Read first:** section 3; ADR 0147 D16, A1 to A8 and A18; B1156's README, `results/mc-26.3/states-packed.json` (the packed layout: `shapes`, `sounds`, `blocks[id] = { default, props, f: { field: value | { p: [property indexes], v: [values] } } }`), `states-diff.json`, `states-summary.json`, `items.json`, `cook.json`, and the probe sources in `spike-src/` (read-only: their method, never their code as it is); how B1115 added `loadBuildingFacts` (`packages/plugin-api/src/target.ts`; `packages/targets/mc-26.3/src/index.ts` lines 13 to 20; `building-facts/index.ts` `inflateJson`, `measured.generated.ts`); `packages/plugin-api/CLAUDE.md`, `packages/targets/CLAUDE.md`; `PistonSweepParityTest.java` and the parity build's `pistonSweepParity` task.
- **Owner files:** the B1158 row of section 4.
- **Work:**
  - `Target.loadPreviewFacts?(): Promise<PreviewFacts>` (`@experimental`, lazy, not enumerable on the built-in targets), `API_VERSION` 1.47.0 (the next free minor if 1.47.0 is taken; say so), the CHANGELOG entry, the API's tests. The shape (B1160 codes against it; a member B1156's data cannot fill stops the brief and is reported, never invented):
    ```ts
    /** Since 1.47.0. @experimental */
    export interface PreviewFacts {
      blockStates: BlockStateTable;
      /** Per block id, only blocks whose friction, speed or jump factor differ from 0.6, 1 and 1. */
      surfaces: Readonly<Record<string, SurfaceFacts>>;
      /** Per block id, the plants the game offsets by position (39 on both targets). */
      offsets: Readonly<Record<string, PlantOffsetFacts>>;
      /** Per sound type or sound set name; 26.4's built from `blocks.soundSetEvents`. */
      soundTypes: Readonly<Record<string, SoundTypeFacts>>;
      mobLife: MobLifeFacts;
      /** Per item id, its burn time in a furnace and what it leaves in the fuel slot. */
      fuel: Readonly<Record<string, FuelFacts>>;
      light: LightFacts;
    }
    /** A box in pixels (sixteenths of a block; 33 shapes need decimals) [x1, y1, z1, x2, y2, z2]. */
    export type ShapeBox = readonly [number, number, number, number, number, number];
    /** One field over a block's states: one value for all, or a table over only the properties it depends on (by index into `properties`, the last fastest). */
    export type StateField<T> = T | { readonly by: readonly number[]; readonly values: readonly T[] };
    export interface BlockStateTable {
      /** Shapes, de-duplicated; index 0 is empty, 1 the full cube. */
      shapes: readonly (readonly ShapeBox[])[];
      blocks: Readonly<Record<string, BlockStateRows>>;
    }
    export interface BlockStateRows {
      properties: readonly (readonly [string, readonly string[]])[];
      /** The default state's index (the last property fastest, as the game counts states). */
      defaultState: number;
      collision: StateField<number>;
      outline: StateField<number>;
      lightEmission: StateField<number>;
      /** 0, 1 or 15; a state with `faceOcclusion` blocks by its face shapes instead. */
      lightBlock: StateField<number>;
      /** Shape indices of the six faces (down, up, north, south, west, east), for states that block light by shape. */
      faceOcclusion?: StateField<readonly [number, number, number, number, number, number] | null>;
      /** Bits, low first: sky light passes down, can occlude, solid render, replaceable, replaceable when clicked, replaceable beside, sturdy top, air. */
      flags: StateField<number>;
      /** A sound type or set name; null for none (water, lava, bubble columns on 26.4). */
      soundType: StateField<string | null>;
      fluid?: StateField<string | null>;
      /** Only scaffolding: its collision depends on who collides (A1). */
      collisionByEntity?: true;
      blockEntity?: true;
    }
    export interface SurfaceFacts { friction?: number; speedFactor?: number; jumpFactor?: number }
    /** Offsets in blocks, in 16 steps an axis: x and z within plus or minus `xz`, y from `-y` to 0. */
    export interface PlantOffsetFacts { xz: number; y?: number; collision?: true }
    export interface SoundTypeFacts { break?: string; step?: string; place?: string; hit?: string; fall?: string; volume: number; pitch: number }
    export interface ItemCombatFacts { damage: number; attackSpeed: number }
    export interface MobLifeFacts {
      hand: ItemCombatFacts;
      /** Ticks after a hit during which only a stronger hit lands, dealing the difference (10). */
      hurtTicks: number;
      /** Ticks from 0 health to removal (20). */
      removeAfterDeathTicks: number;
      /** The attack cooldown's floor (0.2): damage * (floor + (1 - floor) * s * s). */
      cooldownFloor: number;
      /** Per vanilla item that differs from the hand. */
      items: Readonly<Record<string, ItemCombatFacts>>;
    }
    export interface FuelFacts { ticks: number; remainder?: string }
    export interface LightFacts { max: number; skyFull: number }
    ```
  - `packages/targets/mc-26.3/src/preview-facts/` (`index.ts` and `measured.generated.ts`: deflate-raw base64 inflated with `DecompressionStream`, as `building-facts/` does; no `fflate`) and `mc-26.4/src/preview-facts/` as differences from 26.3 (new, changed and removed blocks, items and fuel), applied by 26.4's loader so callers see full tables; 26.4's `soundTypes` built from `blocks.soundSetEvents`; one `Object.defineProperty` loader line in each `src/index.ts`, through a dynamic `import()` so first paint does not carry the tables.
  - `BlockStateSweepParityTest` in `engine-mod/parity` on both versions (the sound lookup in the per-version seam: 26.3's `SoundType` constants by identity, 26.4's `block_sound_set` key; A2): places every state frozen and reads the A18 fields through the game's own public methods (B1156's way; no method body read), sweeps every item for its attack damage and speed (default attribute modifiers) and its fuel ticks and remainder, and compares with the committed JSON; `-PupdateBlockStates` rewrites it; a `blockStateSweepParity` task beside `pistonSweepParity`. `tools/measure-block-states/` packs the JSON into the generated TS byte for byte, with `--check` for CI if the parity job does not already run every parity class.
  - Version facts only here; `tools/check-deps` unchanged unless a new literal pattern is needed.
- **Exit criteria:** section 3's; the sweep green on 26.3 and 26.4 twice; the packer reproduces the committed files byte for byte; target tests: every block of each target's block list has a row, every shape index exists, every state count equals the product of its properties' values, every sound type is one of `BlockFacts.soundTypes` (26.3) or `soundSetEvents` (26.4), 26.4's differences applied give a table equal to a full 26.4 pack, B1156's counts hold (966 shapes; 109 and 110 emitting blocks; 39 offset plants; 7 surface rows on 26.3 and 8 on 26.4; the hand 1 and 4, `minecraft:iron_sword` 6, hurt 10, removal 20; coal 1,600, planks 300, the lava bucket's bucket); the facts chunks named and sized (at most 120 KB both targets together, A18), first paint +0, `app.asar` before and after from `dist:dir`; `pnpm lint`, `pnpm typecheck`, the packages' tests green; `./gradlew -p parity build`.
- **Out of scope:** any sim or app code; portal and cooking-time facts (A8, A7: the runtime's code, the game rules and the recipes hold them).

### B1159 Software drawing (wave T1; medium)

- **Purpose:** ADR 0147 D15 as amended by A14.
- **Read first:** section 3; ADR 0147 D15 and A14; B1157's README TQ14, `results/tq14/` and `scratch/main-probe.diff` (read-only); ADR 0085 D12, T9; `preview/webgl.ts`; `app/src/main/index.ts`; `app/src/main/platform/settings.ts`; ADR 0143's dialog and button rules.
- **Owner files:** the B1159 row of section 4.
- **Work:** the setting **Draw without the graphics card** (Settings > Looks, off by default); at start, when it is on, `app.commandLine.appendSwitch('use-angle', 'swiftshader')` and `appendSwitch('enable-unsafe-swiftshader')` before `ready` (software always, even with a working GPU, which is what the setting says); a channel that saves the setting and relaunches (`app.relaunch()` then `app.exit()`); the no-WebGL message (Try it and every preview; the renderer still learns of a blocked GPU from `getContext('webgl')` returning `null`) gains **Use software drawing** with one sentence ("Slower, but every preview works. MCSuperMods restarts."); **Smaller picture** on under software drawing as today; under the setting, Settings > Looks says which drawing is in use (there is no About diagnostics line to put it in), from `app.getGPUFeatureStatus().webgl` read **only after the first `gpu-info-update`** (never at `ready`, where it reads `disabled_off` in every case): `enabled` with the setting on is "software drawing", `unavailable_software` "software drawing (the graphics card is blocked)", `disabled_off` "WebGL is blocked".
- **Exit criteria:** section 3's; main tests (the two switches added only with the setting on, before `ready`; the status read after `gpu-info-update`, with a fake event, and sent with the setting; the relaunch channel validated); a renderer test of the message's button; `smoke:packaged` lists the channel; on Linux the packaged app (`dist:dir`) started under `xvfb-run -a` with the setting on draws Try it (a WebGL context and SwiftShader's renderer string, TQ14's method) and with it off shows the message; first paint at most +300 bytes; the user's Windows check (a PC without a GPU, and that a PC with one is unchanged with the setting off) in the notes for B1178.
- **Out of scope:** turning it on by itself; `--enable-unsafe-swiftshader` alone as a silent fallback.

### B1160 The scaffold (wave T1; medium)

- **Purpose:** every seam later waves fill, so no two later briefs edit the hotspot files (P22), plus the facts adapter and Turbo inputs.
- **Read first:** section 3; ADR 0147 in full with A1 to A20; `packages/sim/src/local-source.ts`, `types.ts`, `index.ts`, `entities/`, `blocks/catalogue.ts`; `tryit/TryItView.tsx`, `session-source.ts`, `tryit-store.ts`, `render/TryItCanvas.tsx`; the `PreviewFacts` shape in B1158 (as rewritten at the fold).
- **Owner files:** the B1160 row of section 4.
- **Work** (stubs keep today's behaviour exactly; each named file exists after this brief, with a "not yet" body and a test that today's behaviour holds):
  - `@msm/sim`: `blocks/state-facts.ts` (`VanillaStateFacts`: `collision(state, who?)` (who collides: standing or sneaking above, for scaffolding, A1), `outline(state)`, `offset(state, pos)` (zero in the stub), `lightEmission(state)`, `lightBlock(state)`, `faceOcclusion(state, face)`, `skyPassesDown(state)`, `sturdyTop(state)`, `sounds(state): SoundTypeFacts | undefined`, `surface(blockId)` (per block, A5), `replaceable(state, how: 'plain' | 'clicked' | 'beside')`; a state index from a state's properties by `StateField`'s rule (the last property fastest); `NO_STATE_FACTS` giving today's answers; `fromPreviewFacts(facts)` written against B1158's shape) and `LocalWorldSource.setStateFacts`; `BlockCatalogue.lightOf(state)` (a project block's `luminance` and the state facts); `light/index.ts` (`LightEngine`: `blockLight`, `skyLight`, `changed(pos)`, `endOfTick()` (where B1162 applies a tick's changes, A3), `changedSince(version)`, `version`; stub: 15 everywhere) with the world change hook; `sounds/steps.ts` (`StepSounds.tick`, stub silent) and a `blockSound` effect `{ state, action: 'place' | 'break' | 'step' | 'hit' | 'fall' | 'open' | 'close', pos }` emitted where `local-source.ts` places, breaks and uses; `screens/index.ts` (`ScreenInventories` with `open`, `act`, `tick`; stub: today's mock-ups) and the `screen` action type routed to it; `items/held.ts` (`HeldItems.tick`, stub) called each tick; `entities/life.ts` (`MobLife.hit(entity, item)`: stub removes as today) and `entities/goals/index.ts` (`MobGoals.step`: stub returns false so wander runs), hooked in `entity-world.ts`, with `SimEntity` fields `health?`, `hurtUntil?`, `goal?` and `plate?` (the name plate's text, drawn by the renderer); `travel/index.ts` (`PortalTravel.tick(player)`, stub; `LocalWorldSource.onTravel`); `grounds/extras.ts` (`GroundExtras` `{ blockEntities, frames, mobs }` and `applyGroundExtras`, stub; `loadGround(ground, extras?)`); `tick/growth.ts` gains the host hook `growTree?(pos, feature)` (stub: said, as today); a `scriptEvent(name, payload)` route from the source to `ScriptBridge` for B1166 and B1167; the export lines in `src/index.ts` for every new module.
  - App: `session-source.ts` loads `target.loadPreviewFacts?.()` once per target (lazy) and calls `setStateFacts`; `TryItArea.requestGeneratedWindow(source, centre)` and `TryItArea.loadGround` exposed for travel; `tryit/travel.ts` and `tryit/trees.ts` stubs; `render/TryItCanvas.tsx` calls `render/light.ts` (`lightPass`, identity), `render/atlas.ts` (`TryItAtlas` with `tick(now)`, deepslate's atlas as today), `render/players.ts` and `render/held.ts` (no-op passes); `TryItView.tsx` mounts `panels/LightPanel.tsx`, `SoundsPanel.tsx`, `WornSlots.tsx`, `TravelBar.tsx` (each `null`); `tryit-store.ts` gains `light: boolean` and `sounds: boolean` (true); `app/e2e/tryit-2-path.spec.ts` (one skipped test).
  - `turbo.json`: `@msm/sim#test` with `inputs` covering the package, `fixtures/sim-parity/**`, `fixtures/live-views/**`, `fixtures/redstone-parity/**` and the plugins it lowers through.
- **Exit criteria:** section 3's; `pnpm --filter @msm/sim test` and the app's tests unchanged in count except the new stub tests, all green; `tryit-path` and `redstone-path` e2e green; Try it's chunks at most +5 KB; first paint +0; the adapter's test over a hand-written `PreviewFacts` (a stairs block with a `StateField` table, a scaffolding row, an offset plant, a surface row) and, once B1158 has merged, the real one (oak stairs' collision for every state; honey block's speed 0.4).
- **Out of scope:** any behaviour behind a stub.

### B1161 Real shapes, surfaces and movement (wave T2; high)

- **Purpose:** ADR 0147 D2 as amended by A1 and A5.
- **Read first:** section 3; ADR 0147 D2, A1, A5, TL13, TL17; B1156's README TQ1 and TQ4 and `results/*/b910-shapes.json`; `blocks/shapes.ts` (B910's part shapes), `catalogue.ts`, `placement.ts`; `player/` (`controller.ts`, `collide.ts`, `constants.ts`, `pick.ts`); `VanillaStateFacts` (B1160).
- **Owner files:** the B1161 row of section 4.
- **Work:** vanilla props take collision and outline from `VanillaStateFacts` (shapes in pixels, decimals kept); B910's eyeballed part shapes replaced by the measured ones, and the redstone tests' expected boxes for piston heads, wall levers, hopper outlines, hung bells, shelves and copper golem statues corrected to the sweep's (named one by one in the report; no test loosened or removed); the 39 offset plants drawn, picked and (bamboo, pointed dripstone, the sulfur spike) collided at an offset from a hash of MSM's own of x and z over the game's 16 steps an axis and its y range (`PlantOffsetFacts`), the same offset every time for a position; **scaffolding's collision by entity** (standing above: its top; sneaking above: nothing, or its two-pixel floor for a bottom piece; below or inside: nothing); placing into a block replaces it by the placement answers (`replaceableClicked` for the clicked block, `replaceableBeside` for the one beside: one snow layer only, vines but not the all-faces state, sculk veins always; rails as the flags say, verify at implementation); friction, speed and jump factors from the per-block `surfaces` under the feet; sprinting (double tap forward and a sprint key, `TRYIT_KEYS`), sneaking stops at an edge, swimming and sinking in water and lava (the area's still water and project fluids), each movement number a named constant marked approximate; a project block keeps its own shape; without facts (no target facts loaded) today's full cubes.
- **Exit criteria:** section 3's; tests: a player walks up stairs and slabs, through flowers and rails, over a carpet's height, not over a fence, slides on ice (0.98) and blue ice (0.989), slows on soul sand and honey (0.4), jumps lower from honey (0.5), stands on scaffolding and drops through it while sneaking, stops at an edge while sneaking, sinks and rises in water; placing stone into grass replaces it and into two snow layers does not; an offset flower's outline is the same at the same spot twice and inside the game's range at every spot of a 16 by 16 grid; every redstone and part-shape test green with the corrected boxes; the `fixtures/redstone-parity` preview count not lower than 311 of 326 runs; frame rate on the three grounds by section 3's method (bar 20); share at most 20 KB.
- **Out of scope:** scaffolding's falling and support (B1174); the player's health; powder snow with leather boots (said, A1).

### B1162 The light engine (wave T2; high)

- **Purpose:** ADR 0147 D7, the sim's half, as amended by A3 and A4.
- **Read first:** section 3; ADR 0147 D7, A3, A4, TL5; B1156's README TQ3 and `results/*/light.json` (the twelve layouts, block and sky light in slices); `light/index.ts` (B1160); `SimWorld`'s change listeners; `blocks/catalogue.ts` `lightOf`; `VanillaStateFacts` (`lightEmission`, `lightBlock`, `faceOcclusion`, the "sky passes down" flag).
- **Owner files:** the B1162 row of section 4.
- **Work:** vanilla's flood fill as A3 describes it: block light from each source's emission (and a project block's `luminance`), dropping by one a block and by the next cell's blocking (0, 1 or 15); the **face rule** (light does not cross between two cells whose touching face shapes together cover the face, from `faceOcclusion`, compared on a grid of sixteenths of a block, finer where one of the 33 off-grid shapes needs it); sky light 15 straight down through cells whose "sky passes down" flag is set, otherwise spreading like block light; each cell the higher of what reaches it; kept per cell and updated **incrementally** from the changed cell (removal and re-spread, never a whole flood per change); applied at the end of the tick in which the block changed, with the changed positions and a `version` for the renderer; the area's top open to the sky, its sides as the ground says (a ground's edge is open); the dimension type's `has_skylight` respected; deterministic.
- **Exit criteria:** section 3's; the twelve layouts of TQ3 give the game's levels on both targets, read after a settle (two ticks with no change; any difference named and justified, or a no-go reported); a full area lights in at most 30 ms and a single change in at most 2 ms median on the test machine (reported, with the worst); share at most 12 KB.
- **Out of scope:** drawing (B1163); light-dependent growth or spawning.

### B1163 Light drawn (wave T2; medium)

- **Purpose:** ADR 0147 D7, the drawing, as amended by A4.
- **Read first:** section 3; ADR 0147 D7, A4, TL5; B1157's README TQ12, `results/e2e-scenes.json` (`light *`) and `scratch/harness.tsx.txt` and `renderer-hooks.diff` (read-only: the vertex colour route; never copied as it is); `render/TryItCanvas.tsx`, `world-structure.ts`, `sky.ts`; `LightEngine` (B1160's interface; tests use a fake until B1162 merges).
- **Owner files:** the B1163 row of section 4.
- **Work:** after deepslate's `ChunkBuilder` makes a chunk's mesh in Try it's own chunk building, each vertex colour multiplied by a brightness from the light of the four cells around the vertex on the face's side (**smooth**; flat is not offered), from block light and sky light times the time of day by the area's clock (sky darkens towards night as `sky.ts` does), the dimension type's ambient light and fixed time when chosen as **Sky**; no shader change and no light texture; only the chunks whose light changed are rebuilt (by `LightEngine.version` and the changed positions), within 16 ms; the **Light** switch and the readout "Light here: N from blocks, M from the sky" in `LightPanel.tsx`; mobs and particles tinted by their cell's light.
- **Exit criteria:** section 3's; a test of the brightness from levels and time; e2e-ready readouts (test ids in the notes); a lamp switched rebuilds at most the chunks it touches in at most 16 ms (reported with the count; B1157 found 7 of 144 in 6 to 12 ms); frame rate on the three grounds with light on, by section 3's method (bar 20); a `readPixels` check that a lit and an unlit corner differ and that night is darker than day (L17's style); share at most 12 KB.
- **Out of scope:** shadows, ambient occlusion by face, the client's brightness curve exactly (TL5).

### B1164 Minecraft's sounds (wave T2; medium)

- **Purpose:** ADR 0147 D8 as amended by A2.
- **Read first:** section 3; ADR 0147 D8, A2, TL6; ADR 0121 D1, D2; `audio/`; `tryit/effects.ts`; the `blockSound` effect (B1160); `VanillaStateFacts.sounds`; `PreviewFacts.soundTypes`.
- **Owner files:** the B1164 row of section 4.
- **Work:** `blockSound` effects resolved to their event by the state's sound type (per state, for the decorated pot; project blocks by `sound_type` or own sounds) and played through the app's player with the type's volume and pitch (`anvil` 0.3 volume, `metal` 1.5 pitch, `twisting_vines` 0.5 pitch among them); `minecraft:intentionally_empty`, an absent event and a block with no type (water, lava, bubble columns) are silent; footsteps every distance walked on the ground (`sounds/steps.ts`), fall sounds on landing; doors, trapdoors, gates, buttons, levers and containers by their set types' events (`BlockFacts`); mobs' own events (ambient on a timer, hurt and death from B1167's effects when they arrive); `playsound` of vanilla events; captions stay without the Minecraft folder; the **Sounds** switch in `SoundsPanel.tsx`; at most eight sounds a tick.
- **Exit criteria:** section 3's; tests with a fake sound out on both targets: placing stone plays `minecraft:block.stone.place` at the type's pitch, placing an anvil at volume 0.3, walking 10 blocks plays the expected number of steps, a door plays its set type's open sound, water is silent, without the folder a caption; share at most 10 KB.
- **Out of scope:** distance and echo (ADR 0121 D2).

### B1165 Screens that work (wave T2; high)

- **Purpose:** ADR 0147 D3 as amended by A7.
- **Read first:** section 3; ADR 0147 D3, A7, TL8; B1156's README TQ6, `results/*/craft.json`, `cook.json`, `menus.json`; B1157's README TQ18 and `results/e2e-recipes.json`; ADR 0074 to 0076, 0142 (the screen drawing); ADR 0119 D4 (the cache re-extracts when its folder list changes); `app/src/shared/platform.ts` (`LIVE_VIEW_DATA_FOLDERS`), `app/src/main/platform/node-platform.ts` (how the lists reach the cache); `commands/containers.ts`; `blocks/screens.ts`, `items/bags.ts`; `tryit/MockScreen.tsx`, `blocks2/BagScreen.tsx`; `screens/index.ts` (B1160); the redstone engine's `dataChanged`; `PreviewFacts.fuel`.
- **Owner files:** the B1165 row of section 4.
- **Work:**
  - `recipe` added to `LIVE_VIEW_DATA_FOLDERS` (the cache re-extracts itself once per target, 12 to 14 s; the first working crafting table or furnace waits for it, saying so in one line), the tests that pin the list updated, and the `DATA_FILES_MAX` comment in `ipc-contract.ts` corrected (about 7,600 files); vanilla recipes read once per target through `minecraft:dataFiles` and cached in memory (168 to 280 ms median).
  - `ScreenInventories` over the block entity data: open, click, shift-click and right-click as B1156 measured them for the slots Try it has (a creative-like hotbar that taking from never empties, no main inventory): shift-click from a container into the hotbar from its last slot, only what fits; from the hotbar into the container's first empty slot; a furnace's shift-click sends a smeltable item to the input and fuel to the fuel slot and leaves an item whose slot is taken; a right-click takes half rounded up and places one on an empty slot; every change calls the redstone engine's `dataChanged` so comparators follow.
  - A crafting table matches `crafting_shaped` (anywhere in the grid, mirrored), `crafting_shapeless`, `crafting_transmute`, `crafting_dye` and `crafting_imbue` (fields read from the jar's files; a field the matcher does not know makes that recipe said by name), tags through the sim's tag resolver, **project recipes before vanilla's** (A7), an extra item giving nothing, remainders given back; the result slot gives one craft a click and crafts until the ingredients run out on shift-click; `item.crafted` and the Rules crafting trigger fire. `crafting_special_*` and `crafting_decorated_pot` are said ("Made in Minecraft's own code: only in Minecraft"); `stonecutting`, `smithing_*`, `campfire_cooking` and `brewing` are said with their block.
  - Furnaces, smokers and blast furnaces run `smelting`, `blasting` and `smoking` recipes by each recipe's `cookingtime` (200 and 100 for vanilla's), fuel from `PreviewFacts.fuel` (coal 1,600 ticks, planks 300, a lava bucket leaving its bucket), a blast furnace never lighting for food and keeping the fuel; project machines (ADR 0075) at their own times, staying lit until their fuel is spent; the arrow and the flame drawn as they fill.
  - Bags move items too; the screen drawing from ADR 0142 where a block names one; **Mock-up** stays only on merchants.
- **Exit criteria:** section 3's; tests: TQ6's 32 grids give the game's results on both targets (special recipes excluded and said), 2 by 2 stone gives the project's `ruby_bricks` in `fixtures/sample-mod`; 8 raw iron and one coal give an ingot every 200 ticks and go out at tick 1,601; a smoker's 100; the sample machines' `fast_furnace` and `grinder` outputs and times as `cook.json` gives them; a comparator reading follows an item put in by hand; shift-click and right-click counts as `menus.json` found; the cache's folder list includes `recipe` and `readDataFiles` returns 2,042 files on a 26.3 jar where one is present (skipped elsewhere); share at most 30 KB.
- **Out of scope:** hoppers and droppers beyond the redstone engine's; the recipe book; brewing, stonecutter and smithing screens.

### B1166 Held, worn, keys and vehicles (wave T3; medium)

- **Purpose:** ADR 0147 D6 as amended by A11.
- **Read first:** section 3; ADR 0147 D6, A11, TL14; B1156's README TQ10 and `results/*/held.json`; `engine-mod`'s `MsmItem` (`due`, the worn slot check; MSM's own code, read freely); `events/triggers.ts`, `definitions.ts`; `script/bridge.ts`; `controls/key-engine.ts`; `vehicles/`; `tryit/hotbar.ts`, `input.ts`.
- **Owner files:** the B1166 row of section 4.
- **Work:** `HeldItems` fires `msm:while_held` for the item in the main hand and the off hand only (never another hotbar slot), and `msm:while_worn` for an item only in its own armour slot, both on the ticks where `(area time + the sim player's id) mod interval_ticks == 0`, as the runtime does; the off hand (`F` swaps) and `WornSlots.tsx` beside the hotbar (**Wear** or the use key on an armour item puts it into its own slot; a click takes it off); `key.pressed`, `key.released` and the `vehicle.*` events sent to scripts; `entity.hurt` and `entity.damaged` taken out of `NOT_FIRED` (fired by B1167 through the `scriptEvent` route); `TriggerEngine` unsubscribes from `world.onChange` when replaced.
- **Exit criteria:** section 3's; tests: over 45 ticks the purse fires five times in either hand and never in another slot, the crown five times on the head and never in the hand, with the phase above; a key bind's script event; a vehicle's enter and leave events; no listener left after `setFiles` twice; share at most 10 KB.
- **Out of scope:** armour's protection.

### B1167 Mobs that live (wave T3; high)

- **Purpose:** ADR 0147 D4 as amended by A6.
- **Read first:** section 3; ADR 0147 D4, A6, TL2, TL3; B1156's README TQ5, `results/*/mobs.json` and `items.json`; `entities/` with B1160's hooks; `loot/`; `events/triggers.ts` (`fireOwned`, read-only); `PreviewFacts.mobLife`.
- **Owner files:** the B1167 row of section 4.
- **Work:** health from the definition; a hit deals the held item's damage (a project item's attack damage and speed from its lowered `attribute_modifiers`, a vanilla item's from `mobLife.items`, else `mobLife.hand`) scaled by the **attack cooldown**, `damage * (cooldownFloor + (1 - cooldownFloor) * s * s)` with `s = min(1, (ticks since the last swing + 0.5) / (20 / attack speed))`; for `hurtTicks` (10) after a hit a weaker or equal hit does nothing and a stronger one deals only the difference; a red flash, `msm:on_hurt`, `entity.hurt` and `entity.damaged`; at 0 the mob dies: `msm:on_death` and `entity.death` fire, its loot table rolls and is listed at the killing hit ("Would drop ..."), and the mob is removed `removeAfterDeathTicks` (20) later; the plate shows "12 of 20" while hurt and the label "moves about right in the preview"; **Shift and hit** removes at once; a hurt and a death effect for B1164's sounds; what is not run said once (armour, enchantments, critical hits, knock-back).
- **Exit criteria:** section 3's; tests on both targets: TQ5's readings (the hand 1, `ruby_sword` 6 and an iron sword 6 from 20 health; a second hit at 1, 5 and 9 ticks does nothing and at 10, 11 and 20 lands; the hand then an iron sword 5 ticks later deals 0.576 more; a second mob hit 2, 5, 10 and 13 ticks after a sword hit takes 1.392, 2.129, 4.587 and 6); death, the events in order and removal 20 ticks after; a loot roll listed; share at most 12 KB.
- **Out of scope:** the player's health; goals (B1168); armour's reduction.

### B1168 Mob goals (wave T3; high)

- **Purpose:** ADR 0147 D5.
- **Read first:** section 3; ADR 0147 D5, A15, TL4; ADR 0070, 0071, 0109; B1157's README TQ15 (an A* for each of 24 mobs cost 0.5 ms a tick median, worst 9.2; a search visits 41 nodes median) and `scratch/harness.tsx.txt` (read-only); `entities/wander.ts`, `mobs2.ts`; the goal schema (P8).
- **Owner files:** the B1168 row of section 4.
- **Work:** goals run by priority with the definition's fields: `look_at_player`, `look_around`, `tempt`, `follow`, `flee`, `panic` (reads B1167's hurt state through `SimEntity.hurtUntil`), `melee_attack` and `leap_at_target` (a blow is a chip and a log line, at the goal's interval), `ranged_attack` (keeps distance, shoots its projectile's look as a particle trail and a chip), `wander` as today; `paths.ts` an A* over the area's collision grid (B1161's real shapes) with the mob's size, step one, fall three, re-planned at most once a second a mob and within a budget of nodes a tick for all mobs together; the habits said once; flyers and swimmers by their movement modes.
- **Exit criteria:** section 3's; tests: a tempted mob follows the item holder and stops when it is put away, a fleeing mob increases its distance, a melee mob reaches the player round a wall, paths never enter a collision box; 24 mobs at 20 ticks a second at most 1 ms a tick median and 10 ms worst (reported); share at most 20 KB.
- **Out of scope:** breeding, taming by use, riding, targets other than the player.

### B1169 Portals (wave T3; high)

- **Purpose:** ADR 0147 D9 as amended by A8.
- **Read first:** section 3; ADR 0147 D9, A8, TL7; ADR 0077, 0078; B1156's README TQ7 and `results/*/portals.json`; `engine-mod`'s `PortalFrame`, `PortalLighting`, `PortalTravel`, `ExitPortals` (MSM's own code, read freely); `TargetFacts`' game rule defaults (`players_nether_portal_default_delay`); `events/actions.ts` (`light_portal`); `travel/` and `tryit/travel.ts` (B1160); `TryItArea.requestGeneratedWindow`; `tryit/grounds.ts` `generatedSources` (read-only).
- **Owner files:** the B1169 row of section 4.
- **Work:** frame detection and filling as the runtime does it: an inside from 2 by 3 to 21 by 21, corners optional, fire inside allowed, the frame block and igniter by the portal's tags; by the igniter in the hand and by the `light_portal` action (a frame beside the block); a refused frame says why in one line and the igniter's own use happens instead (flint and steel lights a fire); the igniter is not worn down. Standing in a portal for the **survival** wait (the portal's `delay_ticks`, else the game rule's default, plus 2: 82 ticks by default) asks the app for the destination's window (a project dimension, a design's or preset's, vanilla's Nether and End when the jar is set up), centred on the position scaled by the two dimension types' coordinate scales; keeps the area left once; builds a 2 by 3 exit portal of the frame block on the ground for `arrival: "portal"`, or places the player on the surface for `"surface"`, with a 10-tick portal cooldown and the same yaw; `TravelBar.tsx` with **Back**, the line "You are in <dimension> (a window of it)" and, while waiting in a portal, "In creative it is at once."; a vanilla obsidian frame lit by flint and steel goes to vanilla's Nether by the same rule; a destination with no ground says why.
- **Exit criteria:** section 3's; tests: TQ7's sizes fill and its refusals refuse (1 by 3, 2 by 2, 22 by 3, 2 by 22, a block inside, the wrong frame or igniter), an igniter fills every frame of its tag, `light_portal` two blocks away does nothing; travel after 82 ticks and not at 81; the exit portal's 6 portal and 14 frame blocks; a portal at x 5000, z 5560 in the Overworld centres the Nether window on x 625, z 695 (the runtime built its exit near 641, 700); travel and Back give the same blocks back; e2e-ready test ids in the notes; share at most 15 KB.
- **Out of scope:** more than one area kept; portal linking across trips.

### B1170 From my world 2 (wave T3; high)

- **Purpose:** ADR 0147 D10 as amended by A9 and A10.
- **Read first:** section 3; ADR 0147 D10, A9, A10, TL10; ADR 0087; ADR 0145 D4 and `packages/interop/src/world/box.ts`; B1156's README TQ8 and TQ9, `results/*/lz4.json` and `level-dat.json`, `spike-src/py/region_lz4.py` (read-only: the method); `packages/interop/src/world/region.ts`, `level.ts`, `convert/copy.ts` (the `players/data` and `singleplayer_uuid` pair); `app/src/main/platform/try-it-worlds.ts`; `tryit/grounds.ts`, `GroundPicker.tsx`; `grounds/extras.ts` (B1160).
- **Owner files:** the B1170 row of section 4.
- **Work:** `world/lz4.ts`: the lz4-java block stream (frames of the 21-byte header: magic `LZ4Block`, the token's method `0x10` raw or `0x20` LZ4 and block size, the little-endian lengths and checksum; a raw LZ4 block; the empty end frame; chunks over 64 KiB in several frames) with an XXH32 of MSM's own (seed `0x9747B28C`, masked to 28 bits) checked on every frame; `region.ts` reads type 4 through it, in the region and in an external `.mcc` chunk (type 4 + 128); `world/player.ts` reads `Data.singleplayer_uuid` from `level.dat` and the player's `Pos`, `Dimension` and `Rotation` from `players/data/<uuid>.dat` (none for a dedicated server's save); `level.ts`'s spawn reader kept, its "verify at implementation" settled; `listWorlds` gains each world's dimensions (from `dimensionFolders`) and whether it has a single player; `readArea` becomes a box read through `readWorldBox` for any dimension and centre (`spawn`, `lastStood`, `{ x, z }`), returning the blocks, block entities and the frames, armour stands and mobs inside, within ADR 0087 D2's path checks (unchanged); the picker gains **Dimension** and **Where I last stood** (offered only with a single player, defaulting to that player's dimension; otherwise "This world has no single player: use its spawn or type where."); `applyGroundExtras` puts block entities into the world (containers' items, signs' text, banners, command blocks' commands), hangs frames on the redstone engine, spawns the project's own mobs and counts the others in one line.
- **Exit criteria:** section 3's; interop tests: chunks made by a test-only encoder in one and in two frames decode and pass their checksums, a wrong checksum is refused with a plain message, an external `.mcc` LZ4 chunk reads; a Nether box and a custom dimension's box read; the spawn and the player's fields from files shaped as `level-dat.json` shows, and a save with no `singleplayer_uuid`; main tests for the path checks with a dimension; a sim test that a chest's items open in B1165's screen; the source world's bytes unchanged; `app.asar` before and after from `dist:dir`; share at most 10 KB of renderer.
- **Out of scope:** Bedrock worlds (B1179); writing the save.

### B1171 Pictures (wave T4; medium)

- **Purpose:** ADR 0147 D11 (A13: as written).
- **Read first:** section 3; ADR 0147 D11, A13, TL11; B1157's README TQ13, `results/e2e-scenes.json` (`atlas *`) and `scratch/harness.tsx.txt` (`ownAtlas`, read-only); `render/resources.ts`, `atlas.ts` (B1160).
- **Owner files:** the B1171 row of section 4.
- **Work:** `TryItAtlas` packs tiles at their own sizes (power-of-two cells), animation strips by `.mcmeta` (`frametime`, `frames`, `interpolate` blended), one frame a tile in the atlas and the strips kept on the CPU, the changed tiles copied with `texSubImage2D` when the area's clock moves a frame on; deepslate's chunk builder fed a `TextureAtlasProvider` over it (any rectangle's UVs work, TQ13); the structure preview keeps deepslate's atlas.
- **Exit criteria:** section 3's; tests of the packing and of frame order and interpolation; a 32 by 32 project texture drawn at 32 (a checker's colour changes counted along a row, TQ13's method); a frame step at most 1 ms median with ten animated tiles (reported with the worst); the atlas's memory reported; frame rate with ten animated blocks by section 3's method (bar 20); share at most 15 KB.
- **Out of scope:** mipmaps.

### B1172 Trees (wave T4; medium)

- **Purpose:** ADR 0147 D12 as amended by A17.
- **Read first:** section 3; ADR 0147 D12, A17, TL9; ADR 0069; B1157's README TQ17, `results/tq17.json` and `scratch/b1157-tree.test.ts.txt` (read-only); `packages/terrain/src/features/kinds.ts` (`placeConfigured`), `features/level.ts` (`FeatureLevel`), `features/random.ts` (`FeatureRandom`), `features/index.ts` (`placeFeatures`); `packages/terrain/CLAUDE.md`; `tick/growth.ts`; `terrain/worker.ts`, `client.ts`; `tryit/trees.ts` (B1160).
- **Owner files:** the B1172 row of section 4.
- **Work:**
  - `@msm/terrain`: `features/at-spot.ts` exporting `placeFeatureAt(request: FeatureAtSpotRequest): FeatureAtSpotResult` (one configured feature by id or written out, a spot, a window of the caller's blocks, the feature files, a seed from the spot; the result: placed or not, the block changes inside the window, the notes), built on `placeConfigured` over a `FeatureLevel` and a `FeatureRandom`; the exact input types follow `FeatureContext` and are given in the report; one export line in `src/index.ts`; `huge_red_mushroom`, `huge_brown_mushroom` and `huge_fungus` return a note ("Huge mushrooms and fungi grow only in Minecraft."), as do mangrove roots and pale moss left out.
  - The terrain worker gains one message kind (`featureAt`) and `client.ts` its request; the window is built from the Try it area's blocks on the first Grow (about 50 ms) and kept in step with later changes.
  - Grow on a sapling at its last stage asks `growTree(pos, feature)`; the app asks the worker over the project's and, with the jar, vanilla's worldgen files (the folders the cache already keeps for the terrain preview), and lays the blocks in quietly; no room or no feature says so; "about right" in the log.
- **Exit criteria:** section 3's; `@msm/terrain` tests: the sample mod's maple tree placed on a flat window, a spot with no soil refused, a huge mushroom said; app tests with a fake worker; with a jar present (skipped elsewhere) a vanilla oak grown in under 10 ms worst; share at most 6 KB.
- **Out of scope:** huge mushrooms and fungi; bone meal on other plants.

### B1173 Drawn in the 3D view (wave T4; medium)

- **Purpose:** ADR 0147 D13 as amended by A15 (no batched mob draw); the `CULL_FACE` and opacity follow-ups.
- **Read first:** section 3; ADR 0147 D13, A15; ADR 0142 D5, CL14; ADR 0132 GL11 and reserve B914; B1157's README TQ15; `render/mobs.ts`, `players.ts`, `held.ts` (B1160); `Chips.tsx`; `client-emitters.ts`; `preview/geo/renderer.ts`; `preview/PreviewCanvas.tsx`.
- **Owner files:** the B1173 row of section 4.
- **Work:** practice players drawn with MSM's own player body in their team's colour; held items at mobs' hand bones with aiming; thrown things' trails; `msm:display` items in their blocks (the sim's `displaysIn`); chips about a mob over that mob through the camera; mobs keep today's draw, one draw per bone per mob (B1157 found a batched draw no faster under SwiftShader); the geo renderer restores `CULL_FACE`; the structure preview marks real opacity as Try it does.
- **Exit criteria:** section 3's; tests of placements and projections; `readPixels` checks that a practice player and a display draw something; frame rate with 7 players and 24 mobs by section 3's method (bar 20); share at most 15 KB.
- **Out of scope:** a batched mob draw (A15).

### B1174 The smaller fixes (wave T4; medium)

- **Purpose:** ADR 0147 D14 (scaffolding's collision moved to B1161 by A1).
- **Read first:** section 3; ADR 0147 D14, A1, A5; ADR 0094 to 0097; `blocks/types2/`, `types3/`, `neighbours.ts`, `interact.ts`, `weathering.ts`; `local-source.ts`; `TryItView.tsx`, `hotbar.ts`; `VanillaStateFacts` (the replaceable flags, sturdy top).
- **Owner files:** the B1174 row of section 4.
- **Work:** doors age both halves together; scaffolding falls beyond its distance as the runtime's does (standing on it and sneaking through it are B1161's); support by type (torches, lanterns, vines, cocoa, carpets, plants, rails, buttons, levers) dropping when what holds them goes, vanilla's by the measured shapes and the "sturdy top" flag; `knows item` for berry-style block items; the hanging sign's wall facing matched to B1175's scenario (coordinate through the notes); a log line when a door, trapdoor or gate opens or closes; the look kept after a Studio; placing uses the click's frame look; the picker's search over every vanilla block (no 60 cap).
- **Exit criteria:** section 3's; a test for each item; the guide lines it drops in the notes for B1177; share at most 8 KB.

### B1175 Sim-parity scenarios (wave T4; high; Gradle)

- **Purpose:** ADR 0147 D17 as amended by A3, A6, A7, A8 and A11.
- **Read first:** section 3; ADR 0147 D17 and A1 to A11; ADR 0085 D10 and findings; `fixtures/sim-parity/`, `MsmSimParityGameTest.java`, `packages/sim/test/sim-parity.test.ts`; the B1156 results (`light.json`, `mobs.json`, `craft.json`, `cook.json`, `menus.json`, `portals.json`, `held.json`).
- **Owner files:** the B1175 row of section 4.
- **Work:** scenario steps and checks on both sides: `light` (read only after a settle: two ticks with no change, A3; never at an exact tick), `hit` with `health` and the tick of each hit (the hurt window, the stronger hit's difference and the cooldown, A6), `craft`, `smelt` (ticks), `machine`, `light_frame` with `portal_filled`, `travel` (the tick of arrival, A8), `move_items` (click, shift-click, right-click), `held` and `worn` (the count of firings in a window and their phase, A11); scenarios recorded in the game for the twenty block types of ADR 0094, weathering, `on_trade`, `on_entity_inside`, vehicles' events, the hanging sign's wall facing, doors ageing, scaffolding (falling; its collision is checked by the sweep), and the batch's first-level behaviours (TQ3's twelve layouts, TQ5, TQ6 with the 2 by 2 stone grid of `fixtures/sample-mod` giving `ruby_bricks`, TQ7, TQ10); the sim plays them; any disagreement is either fixed in the brief that owns the code (through the notes and the orchestrator) or named in the fixture's `known` list with the reason.
- **Exit criteria:** section 3's; both versions' GameTests green twice; `sim-parity.test.ts` green on both targets; the count of scenarios before (110) and after in the report; `everyScenarioHasAGameTest` holds.

### B1176 Per-element lowering (wave T5): does not run

- **No-go at the fold** (ADR 0147 D18 and A12): B1157 measured the 297-element project's whole lowering at 30.7 ms median (worst 275.2, cold path 101.8) in the renderer, against D18's bar of 150 ms; on that project the expansion (83.9 ms) costs more than the lowering (22.5 ms), so per-element lowering would not help much. The brief does not run; its owner files return to no one; B1178 records the numbers and the named follow-up (cache each expander's output by its inputs, outside this batch).

### B1177 e2e, guide, search, changelog, AI words (wave T5; medium)

- **Owner files:** the B1177 row of section 4.
- **Read first:** section 3; ADR 0147 in full and its amendment (A1 to A20; limits TL1 to TL17); every brief's notes (section 7).
- **Work:** e2e `tryit-2-path` (a From my world area of a test-made world in the Nether; walking onto a slab and through flowers by the readouts; a lamp lit and the light readout; a furnace smelting; a mob hit to death and its drops line; a sapling grown; a portal lit and travelled and **Back**; the Light and Sounds switches; the off hand and a worn helmet's event line); the guide's `try-it.md` (Limits rewritten from TL1 to TL17 and ADR 0085's that stand; new sections for screens, mobs, light and sounds, portals, From my world), `entities-and-models.md`, `mob-behaviours.md`, `portals.md`, `containers-and-machines.md`, `playing-and-testing.md`, `looks.md` (software drawing: slower, always software once on, never turned on by itself; A14); search words and golden queries (section 3's list); CHANGELOG `[Unreleased]`; the AI prompt's Try it lines with the pinned hashes, inside the budget (ADR 0125 D7).
- **Exit criteria:** section 3's; the e2e green three times under `xvfb-run -a`; `tryit-path`, `redstone-path` and `redstone-2-path` still green; the golden queries' first-hit rate not lower; first paint at most +600 bytes.

### B1178 Close (wave T6; main session)

ADR 0147 accepted with findings (what shipped by brief, the spikes' answers and the amendment A1 to A20 as they held, B1176 recorded as not run with A12's numbers and the follow-up to cache each expander's output by its inputs, A20's open findings, limits as found, budgets, parity counts, the user's questions); ADR 0085's D6 and limits and ADR 0087's D1 and D3 to D5 marked amended; DESIGN §8 "Try it"; ROADMAP ticks and a Milestone Log row; LIVE-VIEW-AUDIT's Try it surface row; HANDOFF state, the user's check list (on Windows: a real save in the Nether, light at night, sounds, a machine, a mob fight, a portal trip, software drawing on a PC without a GPU if one is at hand, a hardware GPU's frame rate, and on Windows that **Draw without the graphics card** works on a PC without a GPU and that a PC with one is unchanged while it is off, A14) and the questions of section 2; the plan's notes moved into the ADR and the plan deleted.

## 6. Reserves

- **B1179** Bedrock worlds in From my world, through `@msm/interop` `bedrock/` and `states.ts` (ADR 0146), as a `WorldBox`; beside Convert a world's B1155, sharing its box reader.
- **B1180** A bigger area (64 by 64 by 48), only if the user says yes (section 2, question 3). B1157's TQ16 is a go with vertex light: 26.2 frames a second with everything on, a full build of 0.3 to 0.5 s that needs a loading message, Smaller picture on under software drawing (ADR 0147 A16).
- **B1181** **Play here**: from Try it on From my world, Play opens the real game at the same spot (the runtime's dev mode, ADR 0084).
- **B1182** Minecraft's mobs in the picker as Live views 3's stand-in bodies, wandering and with health.
- **B1183** The story's person to talk to in Try it and a sim-parity scenario for a story (ADR 0132 batch 2 follow-up).

## 7. Notes from implementation

- **The fold (orchestrator, 2026-12-09).** Measured from an empty `app/out` at `2ac45121`: first paint 5,621,230 bytes in 135 files (**ceiling 5,622,230**), renderer 21,909,911 bytes in 516 files (stop line 22,858,957); `app.asar` taken from B1132's close, 33,587,501 bytes (stop line 34,603,008, room 1,015,507), so the batch's 550 KB needs no question to the user. `app/out` deleted after.
- **Briefs the spikes changed:** B1158 (the `PreviewFacts` shape rewritten from the packed layout: `StateField` tables, per-block surfaces, offsets, face occlusion and flags, fuel and items' attack speed swept, 26.4's sound types from `soundSetEvents`, deflate-raw base64 like the building facts, the facts chunks at most 120 KB); B1159 (the two switches; the status read after `gpu-info-update`; no About line exists, so Settings > Looks shows the drawing in use); B1160 (the adapter's methods for who collides, offsets, face shapes, flags, per-block surfaces and placement replacing; the light engine's end-of-tick hook); B1161 (B910's wrong shapes named; offset plants by MSM's own hash; scaffolding's collision moved here from B1174; placement replacing; the redstone parity preview count held); B1162 (the flood fill with the face rule and the sky flag; incremental; applied at the end of the tick; read after a settle); B1163 (smooth vertex colours only; the 16 ms rebuild); B1164 (silent events; per-state type); B1165 (`recipe` in the cache's kept folders, one re-extract; which recipe types run and which are said; project recipes first; the measured clicks, times and fuel); B1166 (hands and the item's own slot; the phase); B1167 (the hurt window's difference, the cooldown, removal 20 ticks after); B1168 (the measured A* cost as its bar); B1169 (sizes, refusal, the survival wait, the scaled centre, the exit portal); B1170 (the LZ4 framing with XXH32, external chunks, the player file); B1171 (no change but the method); B1172 (the export `placeFeatureAt` and a worker message; huge mushrooms and fungi said); B1173 (no batched mob draw); B1174 (scaffolding's collision moved out); B1175 (light after a settle; the new steps; the stone recipe scenario); B1176 (does not run); B1177 and B1178 (TL17, A14's Windows check, A12's numbers).
- **Every frame-rate check** uses section 3's method (three interleaved runs, the median against 20, the range reported).
- Briefs add their notes here through the orchestrator.

## For the main session

Lines for files this plan does not edit (the agent closing Copy a building owns them now):

- **ROADMAP.md**, after "Add-on after 1.0 — Try it, the in-app test area": a new section "### Try it follow-ups (queued 2026-12-09 on the user's word "do all the recommended"; after Convert a world)" with: "Design: [ADR 0147](adr/0147-try-it-follow-ups.md) (Proposed); plan [`PLAN-try-it-follow-ups.md`](PLAN-try-it-follow-ups.md), briefs B1156 to B1178, reserves B1179 to B1183." and unticked items: `[ ] T0 spikes B1156 (on the game) and B1157 (in the app)`, `[ ] T1 B1158 facts and plugin API 1.47.0, B1159 software drawing, B1160 scaffold`, `[ ] T2 B1161 shapes, B1162 light engine, B1163 light drawn, B1164 sounds, B1165 screens`, `[ ] T3 B1166 held and worn, B1167 mob life, B1168 goals, B1169 portals, B1170 From my world 2`, `[ ] T4 B1171 pictures, B1172 trees, B1173 drawn, B1174 fixes, B1175 scenarios`, `[ ] T5 B1176 lowering (on a go), B1177 e2e and guide`, `[ ] B1178 close`. The Try it section's follow-ups line gains "(taken by ADR 0147 but for: a re-measure on a hardware GPU, Surprise me's items)". The Redstone follow-ups section's heading already says "after the Try it follow-ups".
- **HANDOFF.md** "State": "(2026-12-09, orchestrator) **Try it follow-ups planned**: [ADR 0147](adr/0147-try-it-follow-ups.md) Proposed, [`PLAN-try-it-follow-ups.md`](PLAN-try-it-follow-ups.md), briefs B1156 to B1178, reserves B1179 to B1183; real shapes for Minecraft's blocks, working screens, mobs with health and goals, held and worn items, light, Minecraft's sounds, portal travel, From my world in every dimension, animated pictures, trees, more drawn, smaller fixes, software drawing, scenarios; plugin API 1.47.0 (`PreviewFacts`). The spikes T0 may start while Convert a world closes." Item 0's "Next" line: point "the Try it follow-ups" to the plan. "Waiting on the user": the three questions of section 2 (mob health, software drawing as an offer, a bigger area); HANDOFF question 6 is answered by D15 as a vetoable default once the user agrees.
- **DESIGN.md** §8 "Try it": one line "Follow-ups: ADR 0147 (Proposed): measured shapes, light, sounds, screens, mob life and goals, portal travel, From my world in every dimension; plugin API 1.47.0 `PreviewFacts`." (the full rewrite at B1178).
- **docs/CLAUDE.md** status line: add `PLAN-try-it-follow-ups.md` (ADR 0147, Try it follow-ups, proposed 2026-12-09) to the open plans.
- **LIVE-VIEW-AUDIT.md**: no change now (no kind added); B1178 updates the Try it surface row.
- **DEVLOG.md** entry: "## 2026-12-09 — orchestrator — Try it follow-ups planned" / **What**: ADR 0147 (Proposed) and `docs/PLAN-try-it-follow-ups.md` written from the ROADMAP's Try it follow-ups, ADR 0085's and 0087's findings and the later ADRs' Try it lines, checked against the code (section 1, P1 to P23). Twenty decisions; briefs B1156 to B1178 in seven waves; reserves B1179 to B1183. / **Decisions**: facts measured on the game by a state sweep and lazily loaded (plugin API 1.47.0 `PreviewFacts`), not shapes by eye; mobs gain health and death (ADR 0085 D6 amended for mobs, vetoable), the player does not; software drawing offered, never automatic; From my world moves onto Copy a building's `readWorldBox`; per-element lowering only if the spike measures over 150 ms; a scaffold brief owns `local-source.ts`, `TryItView.tsx`, `session-source.ts` and `TryItCanvas.tsx` first so later waves never share them. / **Next**: the spikes B1156 and B1157 when workers are free; the fold after Copy a building and Convert a world close.
- **Root CLAUDE.md**: no change until the close.

Lines after the fold (2026-12-09), for the session that owns those files:

- **ROADMAP.md**, the Try it follow-ups section: tick `T0 spikes B1156 (on the game) and B1157 (in the app)`; add and tick "Fold: ADR 0147 amended after the spikes (A1 to A20), the plan's briefs rewritten, first paint ceiling 5,622,230 bytes"; the T5 item becomes `[ ] T5 B1177 e2e and guide (B1176 not run: D18 a no-go, 30.7 ms median against 150 ms)`.
- **HANDOFF.md** "State": "(2026-12-09, orchestrator) **Try it follow-ups folded**: ADR 0147's amendment A1 to A20 from the spikes B1156 and B1157; D18 a no-go (B1176 does not run); light as smooth vertex colours updated incrementally; today's mob draw kept; software drawing relaunches with `--use-angle=swiftshader --enable-unsafe-swiftshader`; `recipe` joins the asset cache's folders (one re-extract); Where I last stood reads `players/data/<singleplayer_uuid>.dat`; the facts chunks at most 120 KB; first paint ceiling 5,622,230. Wave T1 (B1158, B1159, B1160) starts once Convert a world has closed." The user's check list gains A14's Windows check.
- **DESIGN.md** §8 "Try it": no change until the close (the line added at planning stands).
- **DEVLOG.md** entry: "## 2026-12-09 — orchestrator — Try it follow-ups folded" / **What**: ADR 0147's "Amendment after the spikes (B1156 and B1157)", A1 to A20; limits TL3, TL5, TL7, TL9, TL10, TL16 amended and TL17 added; the vetoable defaults gain the cooldown, the survival wait, offset plants and the recipe re-extract; the plan marked folded, sections 1 and 3 to 7 rewritten (P6 corrected, P24 to P28 added; B1158 to B1175 rewritten, B1176 not run); first paint measured 5,621,230 bytes, ceiling 5,622,230. / **Decisions**: as the main session's summary and A1 to A20. / **Next**: wave T1 after Convert a world closes.
