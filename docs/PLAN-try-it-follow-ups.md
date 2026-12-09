# Try it follow-ups: plan and briefs

Orchestrator, 2026-12-09, from the working tree while Copy a building closes (Convert a world's B1148 merged). Design: [ADR 0147](adr/0147-try-it-follow-ups.md) (Proposed: D1 to D20, the spikes' questions TQ1 to TQ18, limits TL1 to TL16). It amends [ADR 0085](adr/0085-try-it-in-app-test-area.md) and [ADR 0087](adr/0087-try-it-worlds.md). Sources: ROADMAP "Add-on after 1.0 — Try it, the in-app test area" (its follow-ups line), ADR 0085's findings and limits (T1–T16, L1–L24), ADR 0087's findings, the Try it lines of ADRs 0101, 0112, 0117, 0119, 0122, 0132, 0138 and 0142, `docs/HANDOFF.md` ("thin vanilla blocks' shapes in Try it"), `docs/guide/try-it.md#limits`. Brief ids **B1156 to B1178**, reserves **B1179 to B1183** (B1112 to B1137 are Copy a building's, B1138 to B1155 Convert a world's). **Order** (the user's standing order): Rules on Paper, Copy a building, Convert a world, **this batch**, then the Redstone follow-ups B1091 and B1089. The two spikes (wave T0) touch no product file and may start while Convert a world closes, where workers are free. Every brief runs on Fable (the user's rule of 2026-12-09), at the effort its heading names. The facts take plugin API **1.47.0** (Convert a world's B1140 took 1.46.0).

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
| ADR 0085 D4 (per element) | Faster re-lowering, only if measured slow | B1157, B1176 |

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
| P6 | Vanilla data files | `app/src/shared/ipc-contract.ts` `minecraftDataFiles` (`folders`, `DATA_FILES_MAX`) | The renderer can ask for the jar's `recipe` folder. |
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
| P23 | Budgets | `tools/check-size/index.ts` | `app.asar` budget 34 MB, stop line 33 MB; renderer 22 MB, stop line 21.8 MB; first paint 6 MB, stop line 5,767,168 bytes; first paint about 5,621,000 bytes before this batch. |

## 2. Decisions and questions for the user

The decisions are ADR 0147's D1 to D20; its "Vetoable defaults" lists twelve. Work goes ahead on the user's word "do all the recommended". Questions asked at the close with the checks (none blocks a wave):

1. Mobs in Try it now have health, get hurt and die, with their drops listed rather than given (ADR 0085 said no damage at all). Is that right, or should a hit still only remove a mob?
2. When a PC's graphics card is blocked, Try it and the previews offer **Use software drawing** (slower) rather than turning it on by themselves. Is the offer enough? (HANDOFF question 6.)
3. Should Try it's area grow (64 by 64 by 48) if the spike's frame rate allows (reserve B1180)?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests).

- **Read first:** root `CLAUDE.md`; ADR 0147 in full, **its "Amendment after the spikes" above all once the fold has written it**; ADR 0085 (D5, D10, the findings, L1 to L24) and ADR 0087; `packages/sim/CLAUDE.md`; `app/CLAUDE.md` (the `tryit/` lines) for app briefs; `packages/interop/CLAUDE.md` for B1170; `engine-mod/CLAUDE.md` for B1156, B1158 and B1175; the spikes' reports `docs/reference/spikes/b1156/` and `b1157/` (read-only; their scratch code is never imported or copied as it is); the last DEVLOG entry; section 7 of this plan.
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
  - **First paint:** each app brief measures before and after on its own base (`pnpm --filter @msm/app build`, `node tools/check-size/index.ts`, from an empty `app/out`). Shares: B1159 300 bytes, B1177 600, every other brief 0. Ceiling: the fold's measurement plus 1,000 bytes (about 5,625,000), written in section 7 by the fold.
  - **Renderer (lazy chunks):** the facts chunk at most 200 KB for both targets together (B1158); Try it's chunks at most +210 KB in all: B1160 5, B1161 20, B1162 12, B1163 12, B1164 10, B1165 30, B1166 10, B1167 12, B1168 20, B1169 15, B1170 10, B1171 15, B1172 6, B1173 15, B1174 8, B1176 10 (KB). Stop line 21.8 MB.
  - **`app.asar`:** at most +550 KB for the batch (B1158 the facts, the rest the chunks and B1170's interop code); the fold measures `app.asar` after Copy a building and Convert a world close, and if 550 KB would cross the 33 MB stop line the question goes to the user before wave T2.
  - **Frame rate:** every brief that draws (B1161, B1163, B1171, B1173) measures 640 by 360 under SwiftShader on the grid, a Flat world and the B1157 From my world area, before and after, with **Smaller picture** off; the bar is ADR 0085 D11's 20 frames a second with everything of the batch on. A brief below the bar stops and reports.
- **Gradle:** B1156, B1158 and B1175; at most two Gradle briefs at once across all plans; client GameTests one at a time per container (HANDOFF).
- **No new dependency** (ADR 0147 D19): the LZ4 decoder, light engine, path search and recipe matcher are MSM's own.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| T0 | **B1156** spike on the game (high; Gradle) · **B1157** spike in the app (high) | | Two executors; no product file. May run while Convert a world closes. |
| Fold | ADR 0147's "Amendment after the spikes", sections 3 to 5 rewritten where the answers change them, the ceilings in section 7 | T0; Copy a building and Convert a world closed | The orchestrator. |
| T1 | **B1158** facts, plugin API 1.47.0 and the sweep (medium; Gradle) · **B1159** software drawing (medium) · **B1160** the scaffold (medium) | the fold | Three executors. B1160 writes the facts adapter against section 5's `PreviewFacts` shape and merges after B1158. |
| T2 | **B1161** real shapes, surfaces and movement (high) · **B1162** the light engine (high) · **B1163** light drawn (medium) · **B1164** Minecraft's sounds (medium) · **B1165** screens that work (high) | T1 merged | Five executors, no Gradle. |
| T3 | **B1166** held, worn, keys and vehicles (medium) · **B1167** mobs that live (high) · **B1168** mob goals (high) · **B1169** portals (high) · **B1170** From my world 2 (high) | T2 merged | Five executors, no Gradle. |
| T4 | **B1171** pictures (medium) · **B1172** trees (medium) · **B1173** drawn in the 3D view (medium) · **B1174** the smaller fixes (medium) · **B1175** sim-parity scenarios (high; Gradle) | T3 merged | Five executors, one Gradle. |
| T5 | **B1176** per-element lowering (high; only on B1157's go) · **B1177** e2e, guide, search, changelog, AI words (medium) | T4 merged | Two executors. |
| T6 | **B1178** close (main session) | T5 | ADR 0147 accepted with findings; the plan folded in and deleted. |
| Reserve | **B1179** to **B1183** (section 6) | | Only on the main session's or the user's word. |

| Shared file or folder | Owner |
|---|---|
| `docs/reference/spikes/b1156/` (new) | B1156 (T0); read-only after |
| `docs/reference/spikes/b1157/` (new) | B1157 (T0); read-only after |
| `packages/plugin-api/src/target.ts`, `version.ts`, `CHANGELOG.md`, the API's tests; `packages/targets/mc-26.3/src/preview-facts/` and `mc-26.4/src/preview-facts/` (new) and one loader line in each target's `src/index.ts`; `packages/targets/all/test/` (a preview facts test); `engine-mod/parity/src/main/java/dev/mcsupermods/parity/BlockStateSweepParityTest.java` (new) and its line in the parity mod's `fabric.mod.json`; `tools/measure-block-states/` (new) | B1158 (T1) |
| `app/src/main/index.ts` (the switches at start), `app/src/main/platform/settings.ts` (one setting), `app/src/main/ipc.ts`, `app/src/preload/`, `app/src/shared/ipc-contract.ts` and the channel list (the relaunch channel), `app/src/renderer/src/global.d.ts` (its line), `preview/webgl.ts` and the no-WebGL message component, Settings' Looks page, `components/settings-catalogue.ts` | B1159 (T1); `ipc.ts`, preload, `ipc-contract.ts`, `global.d.ts` then B1170 (T3) |
| `packages/sim/src/local-source.ts`, `src/types.ts`, `src/index.ts`, `src/entities/entity-world.ts`, `src/entities/sim-entity.ts`, `src/blocks/state-facts.ts` (new), the stub files of section 5's B1160 list, `turbo.json`; `app/src/renderer/src/tryit/TryItView.tsx`, `session-source.ts`, `tryit-store.ts`, `render/TryItCanvas.tsx`, the stub files under `tryit/` of B1160's list; `app/e2e/tryit-2-path.spec.ts` (new, skipped) | B1160 (T1); then `TryItCanvas.tsx` to B1163 (T2); `local-source.ts` and `TryItView.tsx` to B1174 (T4); `session-source.ts` to B1176 (T5); the e2e spec to B1177 (T5) |
| `packages/sim/src/blocks/catalogue.ts`, `shapes.ts`, `state-facts.ts`, `placement.ts`, `src/player/` (all), `test/blocks/`, `test/player/`; `tryit/input.ts` | B1161 (T2); `input.ts` then B1166 (T3) |
| `packages/sim/src/light/` (B1160's stub filled), `test/light/` | B1162 (T2) |
| `tryit/render/light.ts`, `tryit/panels/LightPanel.tsx`, `tryit/render/sky.ts` | B1163 (T2) |
| `packages/sim/src/sounds/`, `test/sounds/`; `tryit/effects.ts`, `tryit/sounds/` (new), `tryit/panels/SoundsPanel.tsx` | B1164 (T2) |
| `packages/sim/src/screens/` (new), `src/blocks/screens.ts`, `src/items/bags.ts`, `test/screens/`; `tryit/MockScreen.tsx`, `tryit/blocks2/BagScreen.tsx` | B1165 (T2) |
| `packages/sim/src/items/held.ts` (stub filled), `src/events/triggers.ts`, `src/events/definitions.ts`, `src/script/bridge.ts`, `src/controls/key-engine.ts`, `src/vehicles/` (the script event lines only), `test/events/`, `test/script/`; `tryit/hotbar.ts`, `tryit/panels/WornSlots.tsx`, `tryit/input.ts` | B1166 (T3); `hotbar.ts` then B1174 (T4) |
| `packages/sim/src/entities/life.ts` (stub filled), `src/entities/damage.ts` (new), `test/entities/life*` | B1167 (T3) |
| `packages/sim/src/entities/goals/` (stub filled), `src/entities/paths.ts` (new), `src/entities/wander.ts`, `test/entities/goals*` | B1168 (T3) |
| `packages/sim/src/travel/` (stub filled), `src/events/actions.ts` (the `light_portal` case), `test/travel/`; `tryit/travel.ts` (stub filled), `tryit/panels/TravelBar.tsx` | B1169 (T3) |
| `packages/interop/src/world/lz4.ts` (new), `region.ts` (the LZ4 case), `level.ts` (the player and spawn fields), `test/world/`; `app/src/main/platform/try-it-worlds.ts`, `ipc.ts`, preload, `ipc-contract.ts`, `global.d.ts` (the Try it world lines); `tryit/grounds.ts`, `tryit/GroundPicker.tsx`; `packages/sim/src/grounds/extras.ts` (stub filled) | B1170 (T3) |
| `tryit/render/atlas.ts` (stub filled), `tryit/render/resources.ts` | B1171 (T4) |
| `packages/sim/src/tick/growth.ts`, `tryit/trees.ts` (stub filled), `app/src/renderer/src/terrain/worker.ts` and `client.ts` (one request kind), `packages/terrain/src/` (a feature-at-a-spot export, if missing) | B1172 (T4) |
| `tryit/render/mobs.ts`, `render/players.ts` and `render/held.ts` (stubs filled), `tryit/Chips.tsx`, `tryit/client-emitters.ts`, `app/src/renderer/src/preview/geo/renderer.ts`, `preview/PreviewCanvas.tsx` (opacity flags only) | B1173 (T4) |
| `packages/sim/src/local-source.ts`, `src/blocks/types2/`, `src/blocks/types3/`, `src/blocks/neighbours.ts`, `src/blocks/interact.ts`, `src/blocks/weathering.ts`; `tryit/TryItView.tsx`, `tryit/hotbar.ts` | B1174 (T4) |
| `fixtures/sim-parity/` (scenarios, the fixture project, its lowered content), `MsmSimParityGameTest.java`, `packages/sim/test/sim-parity.test.ts` and its step reader | B1175 (T4) |
| `tryit/session-source.ts` (`SessionFiles`), `packages/core/src/lowering/` (only if the brief's design needs a per-element entry point; stop and report first) | B1176 (T5) |
| `app/e2e/tryit-2-path.spec.ts`, `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `commands/built-in-commands.ts`, `docs/guide/try-it.md`, `entities-and-models.md`, `mob-behaviours.md`, `portals.md`, `containers-and-machines.md`, `playing-and-testing.md`, `looks.md`, `CHANGELOG.md` `[Unreleased]`, `packages/ai/src/prompt/` and its pinned hashes | B1177 (T5) |

## 5. The briefs

### B1156 Spike on the game (wave T0; high; Gradle)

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

- **Purpose:** answer TQ11 to TQ18 in the running app, by throwaway prototypes outside the product files.
- **Read first:** section 3; ADR 0147 D7, D11 to D15, D18, TQ11 to TQ18; `tryit/render/TryItCanvas.tsx`, `resources.ts`, `world-structure.ts`; `tryit/session-source.ts`; `terrain/worker.ts`; `preview/webgl.ts`; ADR 0085 D11's method (SwiftShader, 640 by 360, B385).
- **Owner files:** `docs/reference/spikes/b1157/` (README, numbers, scratch code kept as text). Prototypes live in a throwaway worktree that is never committed.
- **Work:** TQ11 lowering times (three projects, median and worst of ten, in the renderer); TQ12 light as vertex colours in Try it's own chunk building, flat and smooth, rebuild cost, frame rate; TQ13 an atlas of Try it's own with 16, 32 and 64 pixel tiles and strips, `texSubImage2D` per tick, memory; TQ14 the main process's view of a blocked GPU and a relaunch with the switches in a packaged Linux build (`dist:dir`), and no change with a GPU; TQ15 frame rate with a From my world area of a server-made world in a scratch folder (full cubes against a rough shape mix), 24 mobs with an A* each at 20 ticks a second, a batched mob shader against today's; TQ16 a 64 by 64 by 48 area; TQ17 one configured feature placed at a spot by the terrain worker on demand; TQ18 the jar's `recipe` folder through `minecraft:dataFiles` (size, read time, recipe types per target).
- **Exit criteria:** every TQ answered with numbers and a go or no-go in the README; D18's go or no-go stated against its 150 ms bar; nothing in the product tree changed; `app/out` and `app/dist` deleted.
- **Out of scope:** product code.

### B1158 Facts, plugin API 1.47.0 and the sweep (wave T1; medium; Gradle)

- **Purpose:** ADR 0147 D16: the measured facts every sim brief takes as arguments, lazily loaded, and a sweep that fails when the game drifts.
- **Read first:** section 3; ADR 0147 D16 and the fold's amendment; B1156's README and results; how B1115 added `loadBuildingFacts` and B1140 `loadConversionFacts` (`packages/plugin-api/src/target.ts`, the targets' `src/index.ts`); `packages/plugin-api/CLAUDE.md`, `packages/targets/CLAUDE.md`; `PistonSweepParityTest.java`.
- **Owner files:** the B1158 row of section 4.
- **Work:**
  - `Target.loadPreviewFacts?(): Promise<PreviewFacts>` (`@experimental`, lazy, not enumerable on the built-in targets), `API_VERSION` 1.47.0 (the next free minor if 1.47.0 is taken; say so), the CHANGELOG entry, the API's tests. The minimum shape (the fold may change members; B1160 codes against this):
    ```ts
    /** Since 1.47.0. @experimental */
    export interface PreviewFacts {
      blockStates: BlockStateTable;
      soundTypes: Readonly<Record<string, SoundTypeFacts>>;
      mobLife: MobLifeFacts;
      light: LightFacts;
    }
    export interface BlockStateTable {
      /** Shapes as boxes in block units [x1, y1, z1, x2, y2, z2]; 0 is empty, 1 the full cube. */
      shapes: readonly (readonly (readonly [number, number, number, number, number, number])[])[];
      /** Per block id: its properties in the game's order and one value per state (last property fastest), or one value for all. */
      blocks: Readonly<Record<string, BlockStateRows>>;
    }
    export interface BlockStateRows {
      properties: readonly (readonly [string, readonly string[]])[];
      collision: number | readonly number[];
      outline: number | readonly number[];
      lightEmission: number | readonly number[];
      lightBlock: number | readonly number[];
      soundType: string | readonly string[];
      replaceable: boolean | readonly boolean[];
      friction?: number; speedFactor?: number; jumpFactor?: number;
      /** Plants the game offsets by position (TQ1), with the offset rule's name. */
      offset?: string;
    }
    export interface SoundTypeFacts { break: string; step: string; place: string; hit: string; fall: string; volume: number; pitch: number }
    export interface MobLifeFacts { handDamage: number; hurtTicks: number; removeAfterDeathTicks: number; itemDamage: Readonly<Record<string, number>> }
    export interface LightFacts { max: number; skyFull: number }
    ```
  - `packages/targets/mc-26.3/src/preview-facts/` (generated tables, compact, deflated by fflate where B1156 says it pays) and `mc-26.4/` as differences from 26.3; one `Object.defineProperty` loader line in each `src/index.ts`.
  - `BlockStateSweepParityTest` in `engine-mod/parity` on both versions: places every state frozen and compares each row with the committed JSON (`-PupdateBlockStates` rewrites it); `tools/measure-block-states/` packs the JSON into the generated TS byte for byte; `--check` mode for CI if the parity job does not already run every parity class.
  - Version facts only here; `tools/check-deps` unchanged unless a new literal pattern is needed.
- **Exit criteria:** section 3's; the sweep green on 26.3 and 26.4 twice; the packer reproduces the committed files byte for byte; target tests: every block of each target's block list has a row, every shape index exists, every sound type is one of `BlockFacts.soundTypes`, 26.4's differences apply to give 26.4's full table; the facts chunk named and sized (at most 200 KB both targets), first paint +0; `pnpm lint`, `pnpm typecheck`, the packages' tests green; `./gradlew -p parity build`.
- **Out of scope:** any sim or app code.

### B1159 Software drawing (wave T1; medium)

- **Purpose:** ADR 0147 D15.
- **Read first:** section 3; ADR 0147 D15, TQ14's answer; ADR 0085 D12, T9; `preview/webgl.ts`; `app/src/main/index.ts`; `app/src/main/platform/settings.ts`; ADR 0143's dialog and button rules.
- **Owner files:** the B1159 row of section 4.
- **Work:** the setting **Draw without the graphics card** (Settings > Looks, off by default); at start, when it is on, the switches B1157 found are appended before the app is ready; a channel that saves the setting and relaunches; the no-WebGL message (Try it and every preview) gains **Use software drawing** with one sentence ("Slower, but every preview works. MCSuperMods restarts."); **Smaller picture** on under software drawing as today; About's diagnostics line says which drawing is in use.
- **Exit criteria:** section 3's; main tests (the switches added only with the setting on, the relaunch channel validated); a renderer test of the message's button; `smoke:packaged` lists the channel; on Linux the packaged app started with the setting draws Try it (the method of TQ14); first paint at most +300 bytes.
- **Out of scope:** turning it on by itself.

### B1160 The scaffold (wave T1; medium)

- **Purpose:** every seam later waves fill, so no two later briefs edit the hotspot files (P22), plus the facts adapter and Turbo inputs.
- **Read first:** section 3; ADR 0147 in full; `packages/sim/src/local-source.ts`, `types.ts`, `index.ts`, `entities/`, `blocks/catalogue.ts`; `tryit/TryItView.tsx`, `session-source.ts`, `tryit-store.ts`, `render/TryItCanvas.tsx`; the `PreviewFacts` shape in B1158.
- **Owner files:** the B1160 row of section 4.
- **Work** (stubs keep today's behaviour exactly; each named file exists after this brief, with a "not yet" body and a test that today's behaviour holds):
  - `@msm/sim`: `blocks/state-facts.ts` (`VanillaStateFacts`: `collision(state)`, `outline(state)`, `lightEmission`, `lightBlock`, `sounds(state): SoundTypeFacts | undefined`, `surface(state)`, `replaceable(state)`; `NO_STATE_FACTS` giving today's answers; `fromPreviewFacts(facts)` written against B1158's shape) and `LocalWorldSource.setStateFacts`; `BlockCatalogue.lightOf(state)` (a project block's `luminance` and the state facts); `light/index.ts` (`LightEngine`: `blockLight`, `skyLight`, `changed(pos)`, `version`; stub: 15 everywhere) with the world change hook; `sounds/steps.ts` (`StepSounds.tick`, stub silent) and a `blockSound` effect `{ state, action: 'place' | 'break' | 'step' | 'hit' | 'fall' | 'open' | 'close', pos }` emitted where `local-source.ts` places, breaks and uses; `screens/index.ts` (`ScreenInventories` with `open`, `act`, `tick`; stub: today's mock-ups) and the `screen` action type routed to it; `items/held.ts` (`HeldItems.tick`, stub) called each tick; `entities/life.ts` (`MobLife.hit(entity, item)`: stub removes as today) and `entities/goals/index.ts` (`MobGoals.step`: stub returns false so wander runs), hooked in `entity-world.ts`, with `SimEntity` fields `health?`, `hurtUntil?`, `goal?` and `plate?` (the name plate's text, drawn by the renderer); `travel/index.ts` (`PortalTravel.tick(player)`, stub; `LocalWorldSource.onTravel`); `grounds/extras.ts` (`GroundExtras` `{ blockEntities, frames, mobs }` and `applyGroundExtras`, stub; `loadGround(ground, extras?)`); `tick/growth.ts` gains the host hook `growTree?(pos, feature)` (stub: said, as today); a `scriptEvent(name, payload)` route from the source to `ScriptBridge` for B1166 and B1167; the export lines in `src/index.ts` for every new module.
  - App: `session-source.ts` loads `target.loadPreviewFacts?.()` once per target (lazy) and calls `setStateFacts`; `TryItArea.requestGeneratedWindow(source, centre)` and `TryItArea.loadGround` exposed for travel; `tryit/travel.ts` and `tryit/trees.ts` stubs; `render/TryItCanvas.tsx` calls `render/light.ts` (`lightPass`, identity), `render/atlas.ts` (`TryItAtlas` with `tick(now)`, deepslate's atlas as today), `render/players.ts` and `render/held.ts` (no-op passes); `TryItView.tsx` mounts `panels/LightPanel.tsx`, `SoundsPanel.tsx`, `WornSlots.tsx`, `TravelBar.tsx` (each `null`); `tryit-store.ts` gains `light: boolean` and `sounds: boolean` (true); `app/e2e/tryit-2-path.spec.ts` (one skipped test).
  - `turbo.json`: `@msm/sim#test` with `inputs` covering the package, `fixtures/sim-parity/**`, `fixtures/live-views/**`, `fixtures/redstone-parity/**` and the plugins it lowers through.
- **Exit criteria:** section 3's; `pnpm --filter @msm/sim test` and the app's tests unchanged in count except the new stub tests, all green; `tryit-path` and `redstone-path` e2e green; Try it's chunks at most +5 KB; first paint +0; the adapter's test over a hand-written `PreviewFacts` and, once B1158 has merged, the real one.
- **Out of scope:** any behaviour behind a stub.

### B1161 Real shapes, surfaces and movement (wave T2; high)

- **Purpose:** ADR 0147 D2.
- **Read first:** section 3; ADR 0147 D2, TL13; B1156 TQ1 and TQ4; `blocks/shapes.ts` (B910's part shapes), `catalogue.ts`, `placement.ts`; `player/` (`controller.ts`, `collide.ts`, `constants.ts`, `pick.ts`).
- **Owner files:** the B1161 row of section 4.
- **Work:** vanilla props take collision and outline from `VanillaStateFacts`; B910's eyeballed part shapes replaced by the measured ones (the redstone tests still green); offset plants as TQ1 decides; placing into a replaceable state replaces it; friction, speed and jump factors under the feet; sprinting (double tap forward and a sprint key, `TRYIT_KEYS`), sneaking stops at an edge, swimming and sinking in water and lava (the area's still water and project fluids), each movement number a named constant marked approximate; a project block keeps its own shape; without facts (no target facts loaded) today's full cubes.
- **Exit criteria:** section 3's; tests: a player walks up stairs and slabs, through flowers and rails, over a carpet's height, not over a fence, slides on ice, slows on soul sand, stops at an edge while sneaking, sinks and rises in water; every redstone and part-shape test green; frame rate on the three grounds reported (bar 20); share at most 20 KB.
- **Out of scope:** scaffolding and support (B1174); the player's health.

### B1162 The light engine (wave T2; high)

- **Purpose:** ADR 0147 D7, the sim's half.
- **Read first:** section 3; ADR 0147 D7, TL5; B1156 TQ3 (the twelve layouts); `light/index.ts` (B1160); `SimWorld`'s change listeners; `blocks/catalogue.ts` `lightOf`.
- **Owner files:** the B1162 row of section 4.
- **Work:** block light (sources spread, dropping by one a block and by each state's light blocking) and sky light (15 down the open columns, spreading sideways and down under blocks), kept per cell and updated incrementally on each change (removal and re-spread), the area's top open to the sky, the area's sides as the ground says (a ground's edge is open); levels queried by the renderer and the readout; a `version` that changes when any level changes; deterministic; the dimension type's `has_skylight` respected.
- **Exit criteria:** section 3's; the twelve layouts of TQ3 give the game's levels on both targets (any difference named and justified, or a no-go reported); a full area lights in at most 30 ms and a single change in at most 2 ms median on the test machine (reported); share at most 12 KB.
- **Out of scope:** drawing (B1163); light-dependent growth or spawning.

### B1163 Light drawn (wave T2; medium)

- **Purpose:** ADR 0147 D7, the drawing.
- **Read first:** section 3; ADR 0147 D7; B1157 TQ12; `render/TryItCanvas.tsx`, `world-structure.ts`, `sky.ts`; `LightEngine` (B1160's interface; tests use a fake until B1162 merges).
- **Owner files:** the B1163 row of section 4.
- **Work:** each face coloured by the light of the cell it faces (flat, or smooth if TQ12 chose it), from a brightness of block light and sky light times the time of day by the area's clock (sky darkens towards night as `sky.ts` does), the dimension type's ambient light and fixed time when chosen as **Sky**; only the chunks whose light changed are rebuilt (by `LightEngine.version` and the changed positions); the **Light** switch and the readout "Light here: N from blocks, M from the sky" in `LightPanel.tsx`; mobs and particles tinted by their cell's light.
- **Exit criteria:** section 3's; a test of the brightness from levels and time; e2e-ready readouts (test ids in the notes); frame rate on the three grounds with light on (bar 20) and a lamp switched (rebuild time reported); a `readPixels` check that a lit and an unlit corner differ (L17's style); share at most 12 KB.
- **Out of scope:** shadows, the client's brightness curve exactly (TL5).

### B1164 Minecraft's sounds (wave T2; medium)

- **Purpose:** ADR 0147 D8.
- **Read first:** section 3; ADR 0147 D8, TL6; ADR 0121 D1, D2; `audio/`; `tryit/effects.ts`; the `blockSound` effect (B1160); `VanillaStateFacts.sounds`.
- **Owner files:** the B1164 row of section 4.
- **Work:** `blockSound` effects resolved to their event by the state's sound type (project blocks by `sound_type` or own sounds) and played through the app's player with the type's volume and pitch; footsteps every distance walked on the ground (`sounds/steps.ts`), fall sounds on landing; doors, trapdoors, gates, buttons, levers and containers by their set types' events (`BlockFacts`); mobs' own events (ambient on a timer, hurt and death from B1167's effects when they arrive); `playsound` of vanilla events; captions stay without the Minecraft folder; the **Sounds** switch in `SoundsPanel.tsx`; at most eight sounds a tick.
- **Exit criteria:** section 3's; tests with a fake sound out: placing stone plays `block.stone.place` at the type's pitch, walking 10 blocks plays the expected number of steps, a door plays its set type's open sound, without the folder a caption; share at most 10 KB.
- **Out of scope:** distance and echo (ADR 0121 D2).

### B1165 Screens that work (wave T2; high)

- **Purpose:** ADR 0147 D3.
- **Read first:** section 3; ADR 0147 D3, TL8; B1156 TQ6, B1157 TQ18; ADR 0074 to 0076, 0142 (the screen drawing); `commands/containers.ts`; `blocks/screens.ts`, `items/bags.ts`; `tryit/MockScreen.tsx`, `blocks2/BagScreen.tsx`; `screens/index.ts` (B1160); the redstone engine's `dataChanged`.
- **Owner files:** the B1165 row of section 4.
- **Work:** `ScreenInventories` over the block entity data: open, click, shift-click, right-click half, close; every change calls the redstone engine's `dataChanged` so comparators follow; machines and furnaces tick their recipes with fuel and time (the project's machine recipes, vanilla's furnace, smoker and blast furnace recipes from the jar through `minecraft:dataFiles`, read once per target and cached in memory); a crafting table matches shaped, shapeless and tagged recipes (the sim's tag resolver) and crafts one, firing `item.crafted` and the Rules crafting trigger; special recipe types said; bags move items too; the screen drawing from ADR 0142 where a block names one; **Mock-up** stays only on merchants; the hotbar stays creative-like (taking from it never empties it).
- **Exit criteria:** section 3's; tests: TQ6's grids give the game's results; coal smelts eight items at the game's time; a machine's output after its time; a comparator reading follows an item put in by hand; shift-click counts as TQ6 found; share at most 30 KB.
- **Out of scope:** hoppers and droppers beyond the redstone engine's; the recipe book.

### B1166 Held, worn, keys and vehicles (wave T3; medium)

- **Purpose:** ADR 0147 D6.
- **Read first:** section 3; ADR 0147 D6, TL14; B1156 TQ10; `events/triggers.ts`, `definitions.ts`; `script/bridge.ts`; `controls/key-engine.ts`; `vehicles/`; `tryit/hotbar.ts`, `input.ts`.
- **Owner files:** the B1166 row of section 4.
- **Work:** `HeldItems` fires `msm:while_held` for the main and off hand and `msm:while_worn` for four armour slots at their intervals; the off hand (`F` swaps) and `WornSlots.tsx` beside the hotbar (**Wear** or the use key on an armour item; a click takes it off); `key.pressed`, `key.released` and the `vehicle.*` events sent to scripts; `entity.hurt` and `entity.damaged` taken out of `NOT_FIRED` (fired by B1167 through the `scriptEvent` route); `TriggerEngine` unsubscribes from `world.onChange` when replaced.
- **Exit criteria:** section 3's; tests: TQ10's ticks; a key bind's script event; a vehicle's enter and leave events; no listener left after `setFiles` twice; share at most 10 KB.
- **Out of scope:** armour's protection.

### B1167 Mobs that live (wave T3; high)

- **Purpose:** ADR 0147 D4.
- **Read first:** section 3; ADR 0147 D4, TL2, TL3; B1156 TQ5; `entities/` with B1160's hooks; `loot/`; `events/triggers.ts` (`fireOwned`, read-only).
- **Owner files:** the B1167 row of section 4.
- **Work:** health from the definition; a hit deals the held item's damage (a project item's `attribute_modifiers` from its lowered definition, a vanilla item's from `MobLifeFacts.itemDamage`, else the hand's), ignored while hurt, red flash, `msm:on_hurt`, `entity.hurt` and `entity.damaged`; at 0 the mob dies after the measured ticks, `msm:on_death` and `entity.death` fire, its loot table rolls and is listed ("Would drop ..."); the plate shows "12 of 20" while hurt and the label "moves about right in the preview"; **Shift and hit** removes at once; a hurt and a death effect for B1164's sounds; what is not run said once (armour, enchantments, cooldown, crits, knock-back).
- **Exit criteria:** section 3's; tests: TQ5's health readings on both targets; the hurt window; death and the events in order; a loot roll listed; share at most 12 KB.
- **Out of scope:** the player's health; goals (B1168).

### B1168 Mob goals (wave T3; high)

- **Purpose:** ADR 0147 D5.
- **Read first:** section 3; ADR 0147 D5, TL4; ADR 0070, 0071, 0109; B1157 TQ15; `entities/wander.ts`, `mobs2.ts`; the goal schema (P8).
- **Owner files:** the B1168 row of section 4.
- **Work:** goals run by priority with the definition's fields: `look_at_player`, `look_around`, `tempt`, `follow`, `flee`, `panic` (reads B1167's hurt state through `SimEntity.hurtUntil`), `melee_attack` and `leap_at_target` (a blow is a chip and a log line, at the goal's interval), `ranged_attack` (keeps distance, shoots its projectile's look as a particle trail and a chip), `wander` as today; `paths.ts` an A* over the area's collision grid with the mob's size, step one, fall three, at most a budget of nodes a tick; the habits said once; flyers and swimmers by their movement modes.
- **Exit criteria:** section 3's; tests: a tempted mob follows the item holder and stops when it is put away, a fleeing mob increases its distance, a melee mob reaches the player round a wall, paths never enter a collision box; 24 mobs at 20 ticks a second within TQ15's measured cost (reported); share at most 20 KB.
- **Out of scope:** breeding, taming by use, riding, targets other than the player.

### B1169 Portals (wave T3; high)

- **Purpose:** ADR 0147 D9.
- **Read first:** section 3; ADR 0147 D9, TL7; ADR 0077, 0078; B1156 TQ7; `events/actions.ts` (`light_portal`); `travel/` and `tryit/travel.ts` (B1160); `TryItArea.requestGeneratedWindow`; `tryit/grounds.ts` `generatedSources` (read-only).
- **Owner files:** the B1169 row of section 4.
- **Work:** frame detection and filling as the runtime does it (TQ7), by the igniter in the hand and the `light_portal` action, with the reason when it does not light; standing in for the travel time asks the app for the destination's window (a project dimension, a design's or preset's, vanilla's Nether and End when the jar is set up), keeps the area left once, builds the exit portal or places the player on the surface by `arrival`; `TravelBar.tsx` with **Back** and the line "You are in <dimension> (a window of it)"; a vanilla obsidian frame lit by flint and steel goes to vanilla's Nether; a destination with no ground says why.
- **Exit criteria:** section 3's; tests: TQ7's sizes, the fill, the refusal; travel and Back give the same blocks back; e2e-ready test ids in the notes; share at most 15 KB.
- **Out of scope:** more than one area kept; portal linking across trips.

### B1170 From my world 2 (wave T3; high)

- **Purpose:** ADR 0147 D10.
- **Read first:** section 3; ADR 0147 D10, TL10; ADR 0087; ADR 0145 D4 and `packages/interop/src/world/box.ts`; B1156 TQ8, TQ9; `app/src/main/platform/try-it-worlds.ts`; `tryit/grounds.ts`, `GroundPicker.tsx`; `grounds/extras.ts` (B1160).
- **Owner files:** the B1170 row of section 4.
- **Work:** `world/lz4.ts` (the framing of TQ8 and an LZ4 block decoder, with tests over bytes the tests make by a small test-only encoder); `region.ts` reads type 4 through it; `level.ts` reads TQ9's spawn and player fields; `listWorlds` gains each world's dimensions (from `dimensionFolders`); `readArea` becomes a box read through `readWorldBox` for any dimension and centre (`spawn`, `lastStood`, `{ x, z }`), returning the blocks, block entities and the frames, armour stands and mobs inside, within ADR 0087 D2's path checks (unchanged); the picker gains **Dimension** and **Where I last stood**; `applyGroundExtras` puts block entities into the world (containers' items, signs' text, banners, command blocks' commands), hangs frames on the redstone engine, spawns the project's own mobs and counts the others in one line.
- **Exit criteria:** section 3's; interop tests: an LZ4 chunk equals its zlib twin; a Nether box and a custom dimension's box read; the spawn and the player's fields; main tests for the path checks with a dimension; a sim test that a chest's items open in B1165's screen; the source world's bytes unchanged; share at most 10 KB of renderer.
- **Out of scope:** Bedrock worlds (B1179); writing the save.

### B1171 Pictures (wave T4; medium)

- **Purpose:** ADR 0147 D11.
- **Read first:** section 3; ADR 0147 D11, TL11; B1157 TQ13; `render/resources.ts`, `atlas.ts` (B1160).
- **Owner files:** the B1171 row of section 4.
- **Work:** `TryItAtlas` packs tiles at their own sizes (power-of-two cells), animation strips by `.mcmeta` (`frametime`, `frames`, `interpolate` blended), frames advanced by the area's clock with `texSubImage2D`; deepslate's UVs fed from it as TQ13 found; the structure preview keeps deepslate's atlas.
- **Exit criteria:** section 3's; tests of the packing and of frame order and interpolation; a 32 by 32 project texture drawn at 32; frame rate with ten animated blocks (bar 20); share at most 15 KB.
- **Out of scope:** mipmaps.

### B1172 Trees (wave T4; medium)

- **Purpose:** ADR 0147 D12.
- **Read first:** section 3; ADR 0147 D12, TL9; ADR 0069; B1157 TQ17; `tick/growth.ts`; `terrain/worker.ts`, `client.ts`; `tryit/trees.ts` (B1160).
- **Owner files:** the B1172 row of section 4.
- **Work:** Grow on a sapling at its last stage asks `growTree(pos, feature)`; the app asks the terrain worker to place the feature at the spot (seeded by the position) over the project's and, with the jar, vanilla's worldgen files, and lays the blocks in quietly; no room or no feature says so; "about right" in the log.
- **Exit criteria:** section 3's; tests with a fake worker; one project tree grown in a test with the real worker where a jar is present (skipped elsewhere); share at most 6 KB.

### B1173 Drawn in the 3D view (wave T4; medium)

- **Purpose:** ADR 0147 D13; the `CULL_FACE` and opacity follow-ups.
- **Read first:** section 3; ADR 0147 D13; ADR 0142 D5, CL14; ADR 0132 GL11 and reserve B914; B1157 TQ15; `render/mobs.ts`, `players.ts`, `held.ts` (B1160); `Chips.tsx`; `client-emitters.ts`; `preview/geo/renderer.ts`; `preview/PreviewCanvas.tsx`.
- **Owner files:** the B1173 row of section 4.
- **Work:** practice players drawn with MSM's own player body in their team's colour; held items at mobs' hand bones with aiming; thrown things' trails; `msm:display` items in their blocks (the sim's `displaysIn`); chips about a mob over that mob through the camera; the batched mob shader if TQ15 showed a gain; the geo renderer restores `CULL_FACE`; the structure preview marks real opacity as Try it does.
- **Exit criteria:** section 3's; tests of placements and projections; `readPixels` checks that a practice player and a display draw something; frame rate with 7 players and 24 mobs (bar 20); share at most 15 KB.

### B1174 The smaller fixes (wave T4; medium)

- **Purpose:** ADR 0147 D14.
- **Read first:** section 3; ADR 0147 D14; ADR 0094 to 0097; `blocks/types2/`, `types3/`, `neighbours.ts`, `interact.ts`, `weathering.ts`; `local-source.ts`; `TryItView.tsx`, `hotbar.ts`.
- **Owner files:** the B1174 row of section 4.
- **Work:** doors age both halves together; scaffolding holds a standing player and falls beyond its distance; support by type (torches, lanterns, vines, cocoa, carpets, plants, rails, buttons, levers) dropping when what holds them goes, vanilla's by the measured shapes; `knows item` for berry-style block items; the hanging sign's wall facing matched to B1175's scenario (coordinate through the notes); a log line when a door, trapdoor or gate opens or closes; the look kept after a Studio; placing uses the click's frame look; the picker's search over every vanilla block (no 60 cap).
- **Exit criteria:** section 3's; a test for each item; the guide lines it drops in the notes for B1177; share at most 8 KB.

### B1175 Sim-parity scenarios (wave T4; high; Gradle)

- **Purpose:** ADR 0147 D17.
- **Read first:** section 3; ADR 0147 D17; ADR 0085 D10 and findings; `fixtures/sim-parity/`, `MsmSimParityGameTest.java`, `packages/sim/test/sim-parity.test.ts`; the B1156 results.
- **Owner files:** the B1175 row of section 4.
- **Work:** scenario steps and checks `light`, `hit` with `health`, `craft`, `smelt` (ticks), `machine`, `light_frame` with `portal_filled`, `move_items`, `held` and `worn` ticks, on both sides; scenarios recorded in the game for the twenty block types of ADR 0094, weathering, `on_trade`, `on_entity_inside`, vehicles' events, the hanging sign's wall facing, doors ageing, scaffolding, and the batch's first-level behaviours (TQ3's layouts, TQ5, TQ6, TQ7, TQ10); the sim plays them; any disagreement is either fixed in the brief that owns the code (through the notes and the orchestrator) or named in the fixture's `known` list with the reason.
- **Exit criteria:** section 3's; both versions' GameTests green twice; `sim-parity.test.ts` green on both targets; the count of scenarios before and after in the report; `everyScenarioHasAGameTest` holds.

### B1176 Per-element lowering (wave T5; high; only on B1157's go)

- **Purpose:** ADR 0147 D18.
- **Read first:** section 3; ADR 0147 D18; B1157 TQ11; `tryit/session-source.ts` `SessionFiles`; `packages/core/src/lowering/` (`lower-project.ts`, `lower-project-async.ts`, `expand-project.ts`).
- **Owner files:** the B1176 row of section 4.
- **Work:** keep the last lowered files by element id; an edit re-lowers the changed elements and every element an expander made from them (run the project's expanders again whole when any input changes); remove the files of removed elements; a property test of fifty random edits against a whole lowering; if core needs a new entry point, stop and report with its signature.
- **Exit criteria:** section 3's; the median edit-to-files time on TQ11's large project before and after; the property test; share at most 10 KB. **On a no-go** the brief does not run and the close records the numbers.

### B1177 e2e, guide, search, changelog, AI words (wave T5; medium)

- **Owner files:** the B1177 row of section 4.
- **Read first:** section 3; ADR 0147 in full and its amendment; every brief's notes (section 7).
- **Work:** e2e `tryit-2-path` (a From my world area of a test-made world in the Nether; walking onto a slab and through flowers by the readouts; a lamp lit and the light readout; a furnace smelting; a mob hit to death and its drops line; a sapling grown; a portal lit and travelled and **Back**; the Light and Sounds switches; the off hand and a worn helmet's event line); the guide's `try-it.md` (Limits rewritten from TL1 to TL16 and ADR 0085's that stand; new sections for screens, mobs, light and sounds, portals, From my world), `entities-and-models.md`, `mob-behaviours.md`, `portals.md`, `containers-and-machines.md`, `playing-and-testing.md`, `looks.md` (software drawing); search words and golden queries (section 3's list); CHANGELOG `[Unreleased]`; the AI prompt's Try it lines with the pinned hashes, inside the budget (ADR 0125 D7).
- **Exit criteria:** section 3's; the e2e green three times under `xvfb-run -a`; `tryit-path`, `redstone-path` and `redstone-2-path` still green; the golden queries' first-hit rate not lower; first paint at most +600 bytes.

### B1178 Close (wave T6; main session)

ADR 0147 accepted with findings (what shipped by brief, the spikes' answers, limits as found, budgets, parity counts, the user's questions); ADR 0085's D6 and limits and ADR 0087's D1 and D3 to D5 marked amended; DESIGN §8 "Try it"; ROADMAP ticks and a Milestone Log row; LIVE-VIEW-AUDIT's Try it surface row; HANDOFF state, the user's check list (on Windows: a real save in the Nether, light at night, sounds, a machine, a mob fight, a portal trip, software drawing on a PC without a GPU if one is at hand, a hardware GPU's frame rate) and the questions of section 2; the plan's notes moved into the ADR and the plan deleted.

## 6. Reserves

- **B1179** Bedrock worlds in From my world, through `@msm/interop` `bedrock/` and `states.ts` (ADR 0146), as a `WorldBox`; beside Convert a world's B1155, sharing its box reader.
- **B1180** A bigger area (64 by 64 by 48), only if B1157's TQ16 is a go and the user says yes (section 2, question 3).
- **B1181** **Play here**: from Try it on From my world, Play opens the real game at the same spot (the runtime's dev mode, ADR 0084).
- **B1182** Minecraft's mobs in the picker as Live views 3's stand-in bodies, wandering and with health.
- **B1183** The story's person to talk to in Try it and a sim-parity scenario for a story (ADR 0132 batch 2 follow-up).

## 7. Notes from implementation

- The fold writes here: the first paint ceiling, the measured `app.asar` and its room, and any brief the spikes changed.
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
