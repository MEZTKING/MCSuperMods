# Redstone follow-ups: plan and briefs

Orchestrator, 2026-12-09, at commit `28d1bb79` (release 1.5.30, after the Try it follow-ups closed at B1178). Design: [ADR 0138](adr/0138-redstone-signal-engine.md) "Part 3: the Redstone follow-ups" (Proposed: D19 to D25, the probe's questions R41 to R57, limits RL18 to RL20, the vetoable defaults); D1 to D18 and Part 2's "Close (B1088)" stand. Sources: ROADMAP "Redstone follow-ups" and "Redstone part 2", HANDOFF "Waiting on the user" item 47 (answered 2026-12-08: "do all the recommended"), ADR 0147's "Close (B1178)", the code under `packages/sim/src/redstone/` and `app/src/renderer/src/tryit/redstone/`, `fixtures/redstone-parity/README.md`. Brief ids **B1184 to B1188** with the reserves' own ids **B1089** and **B1091**; reserves **B1189** and **B1190**. Work goes ahead on the user's word; no question blocks a wave.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| Part 2 reserve B1091; D11 "frames read but not hung by hand" | An item frame and a glow item frame in Try it's Redstone group: hung on any face the game allows, filled, turned, emptied and taken down by hand; a frame comes down with its block; the comparator follows; the item drawn turned | B1184, B1185, B1091 |
| Part 2 reserve B1089; D14 "go with a change"; R38's limits | Sensors hear game events, not only block changes: the player, mobs and things of the area; every frequency; a comparator reads a sensor; a calibrated sensor by its full table; resonance where the probe finds it the same every run | B1184, B1185, B1089 |
| Part 2's named runs `comparator_reads` and `piston_movers` | The stand-in's arrival heard as the game hears it | B1089, B1186 |
| Part 2's F2 and F12 | `buttons.releaseAfterArrowGone` deprecated; the harness tells the engine each command one at a time | B1185, B1186 |

**Not in scope:** B1090 (a bigger or moving area for flying machines, on the user's word); Part 2's F1 and F3 (reserve B1189), F4 to F11; sculk shriekers, catalysts and the warden (reserve B1190); frames on mobs, invisible or fixed frames; any version or release step.

## 1. What was checked, and what is true in the code

Checked at `28d1bb79`:

- **P1** `packages/sim/src/redstone/frames.ts`: `ItemFrames` (by cell, then facing), `frameSignal`, `frameSupport`, `framesFromTemplate`. `engine.ts` `hangFrame(frame, { quiet })` and `takeFrame(pos, facing)` say the What happened line and wake the comparators through the block behind (`frameChanged`); nothing takes a frame down when its block goes.
- **P2** `packages/sim/src/local-source.ts` (2,400 lines) `pointedAt` picks blocks, the floor, mobs, interactions and vehicles; `PointedAt` has no frame kind; `act(PlayerAction)` handles `place`, `break` and `use` on blocks (`packages/sim/src/types.ts`). Frames reach the engine from grounds, templates and From my world only (`settleRedstone`, the template path, B1170's extras).
- **P3** `app/src/renderer/src/tryit/redstone/things-pass.ts` draws a frame as a flat wooden border with the item's colour, the same at every rotation; `piston-pass.ts` hands it the frames; `redstone-things.ts` is the Redstone group's list; `tryit/hotbar.ts` the picker; `tryit/input.ts` turns clicks into actions.
- **P4** `packages/sim/src/redstone/vibrations.ts` (B1084): `vibrationKind` maps a block change and its `RedstoneChangeCause` to a heard kind; `Vibrations.heard`, `settled`, `tick`; the calibrated sensor's `FREQUENCY` knows 12 and 13 only. Facts: `RedstoneVibrationFacts` (`range`, `calibratedRange`, `delayAfterDistance`, `powerByDistance`, `activeTicks`, `calibratedActiveTicks`, `cooldownTicks`, `woolOnLineBlocks`, `heard`, `notHeard`, `calibratedInputFrom`) in `packages/targets/mc-26.3/src/redstone.ts` and `mc-26.4/src/redstone.ts`.
- **P5** The player's footsteps are counted in `packages/sim/src/sounds/steps.ts` (`STEP_EVERY_BLOCKS`, about right, TL6); mobs' sounds in `sounds/mobs.ts`; mob death in `entities/life.ts`; the engine's things (items, arrows, a body, a minecart, TNT, a bolt) in `redstone/things.ts`.
- **P6** `packages/sim/test/redstone/not-matched/vibrations.ts` names `comparator_reads` and `piston_movers` on both targets ("heard from the stand-in player, not from blocks"); `harness.ts` reads a tick's commands together (F12).
- **P7** `engine-mod/parity/.../RedstoneParityTest.java` has a `frame` step (an `ItemFrame` added by the API, its item and rotation set), not a player's use or hit; Pat is a real player the driver plays.
- **P8** Budgets: first paint 5,622,072 bytes, renderer 22,206,048, `app.asar` 34,008,580 (B1178's close); API_VERSION 1.47.0; the AI prompt 110,295 of 110,300 characters; 85 e2e spec files.

## 2. Decisions and questions for the user

The decisions are ADR 0138 D19 to D25; its "Vetoable defaults (part 3)" lists six. Work goes ahead on the user's word "do all the recommended". Asked at the close with the in-game checks (none blocks a wave):

1. Frames in Try it work as a creative player's: putting an item in does not use it up and taking one down drops nothing. Is that right?
2. Steps and other movement are heard "about right" in Try it (the game's distance between steps, not the exact tick). Enough?
3. Is reserve B1190 (sculk shriekers and the warden) wanted?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests).

- **Read first:** root `CLAUDE.md`; ADR 0138 Part 2's "Close (B1088)" and **Part 3 in full** (after the fold, its "Answers of the probe" above all); `packages/sim/CLAUDE.md`; `app/CLAUDE.md` (the `tryit/` lines) for app briefs; `engine-mod/CLAUDE.md` and `fixtures/redstone-parity/README.md` for B1184 and B1186; the probe's report `docs/reference/spikes/b1184/` (read-only; its scratch code is never imported or copied as it is); the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with its pinned hashes, `docs/guide/`, `app/src/main/ipc.ts`. Only B1187 takes any of them.
- **Measured, not guessed (D2):** every number, list and rule comes from the probe's evidence through the facts; `@msm/sim` takes them as arguments; no `26.<n>` literal outside `packages/targets` (`node tools/check-deps/index.ts`). A behaviour the facts do not cover says so once with `ctx.say(...)` / `SimLog.onlyInMinecraft(...)`, in plain words.
- **Clean room:** the probe and the parity GameTests call the game's public methods and observe; no Mojang method body is read, decompiled or transcribed. Sound and picture assets come only from the user's jar and asset store at runtime.
- **Levels (ADR 0085 D5):** a behaviour that is first level names the parity case (B1186) that checks it; one that hangs on how a thing moves is labelled "about right" where the user sees it (RL19).
- **Live view (ADR 0119 D1):** each app brief says what the user sees change in Try it and after which action, and how fast (a frame's reading one tick after the click, R42).
- **Plain words:** British English, no ids in the default view; every new user-facing sentence listed in the report for B1187.
- **Budgets (ADR 0138 D25):**
  - **First paint:** each brief that touches the app or the targets measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`). Shares: B1185 2,500 bytes (both targets' facts), B1187 300, every other brief 0. **Ceiling 5,622,072 + 3,000 = 5,625,072 bytes**; stop line 5,767,168. A brief over its share stops and reports.
  - **Renderer (lazy only):** at most +40 KB in all: B1091 15 KB in Try it's chunks, B1089 12 KB in the sim's chunk, B1185 10 KB (the sim's readers; the facts themselves count in first paint), B1187 1 KB, 2 KB spare. Base 22,206,048 bytes; stop line 22,858,956.
  - **`app.asar`:** at most +60 KB (base 34,008,580; stop line 34,603,008). B1187 builds `dist:dir` once and reports it.
  - **Cost** (Node, `packages/sim/test/redstone/cost.test.ts`, each tick's quickest of three runs): the vibrations of a tick with 16 sensors, 24 walking mobs and the walking player at most 0.1 ms median; D5's and D18's bars unchanged.
  - **The AI prompt:** new lines fit 110,300 characters by rewording; a raise is the close's to record.
- **Gradle:** B1184 and B1186 only; at most two Gradle briefs at once across all plans.
- **Tests:** one case an `it` (ADR 0147 F18: crammed tests time out under load); a named case that starts to match fails until it leaves the not-matched list.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| F0 | **B1184** the probe on the game (high; Gradle) | | One executor; no product file. |
| Fold | The orchestrator folds R41 to R57 into ADR 0138 Part 3 ("Answers of the probe") and rewrites sections 1, 3 and 5 where they differ | F0 | A no-go turns its part of D20 or D21 into a said line and a reserve. |
| F1 | **B1185** facts, plugin API 1.48.0 and the engine's seams (medium) | the fold | One executor. |
| F2 | **B1091** frames by hand (medium) · **B1089** vibrations in full (high) | F1 merged | Two executors. B1089 does its engine work first and takes `local-source.ts` and `types.ts` only after B1091 has merged. |
| F3 | **B1186** parity on the game (high; Gradle) | F2 merged | One executor. |
| F4 | **B1187** e2e, guide, search, changelog, AI words (medium) | F3 merged | One executor. |
| F5 | **B1188** close (main session) | F4 | ADR 0138 Part 3 accepted with findings; this plan folded in and deleted. |
| Reserve | **B1189**, **B1190** (section 6) | | Only on the main session's or the user's word. |

| Shared file or folder | Owner |
|---|---|
| `docs/reference/spikes/b1184/` (new) | B1184 (F0); read-only after |
| `packages/plugin-api/src/target.ts`, `src/index.ts` (exports), `src/version.ts`, `package.json` (version), `CHANGELOG.md`, `test/`; `packages/targets/mc-26.3/src/redstone.ts` and `mc-26.4/src/redstone.ts` with any new sibling modules they import (`redstone-vibrations.ts`, `redstone-frames.ts`), `packages/targets/all/test/redstone-*.test.ts` | B1185 (F1) |
| `packages/sim/src/redstone/facts.ts`, `engine.ts`, `types.ts`, `index.ts`, `test/redstone/facts*.test.ts` | B1185 (F1); then no one (a brief that needs a line asks the orchestrator) |
| `packages/sim/src/redstone/frames.ts` (B1185 adds stub signatures only), `test/redstone/frames-hand*.test.ts` (new) | B1185's stubs (F1), then B1091 (F2) |
| `packages/sim/src/redstone/vibrations.ts` (B1185 adds stub signatures only), `parts/others.ts` (the sensor), `parts/comparator.ts` (reading a sensor), `redstone/things.ts`, `test/redstone/vibrations*.test.ts`, `test/redstone/b1184-engine.test.ts` (new), `test/redstone/cost.test.ts` | B1185's stubs (F1), then B1089 (F2) |
| `packages/sim/src/local-source.ts`, `packages/sim/src/types.ts` | B1091 (F2) until it merges, then B1089 (F2) |
| `packages/sim/src/sounds/steps.ts`, `sounds/mobs.ts`, `entities/life.ts` (one event hook each) | B1089 (F2) |
| `app/src/renderer/src/tryit/input.ts`, `tryit/hotbar.ts`, `tryit/TryItView.tsx` (the pointed frame's outline only), `tryit/redstone/redstone-things.ts`, `tryit/redstone/things-pass.ts`, `tryit/redstone/piston-pass.ts`, `app/test/components/tryit/frames-hand.test.tsx` (new) | B1091 (F2) |
| `app/src/renderer/src/tryit/redstone/SignalOverlay.tsx` (a sensor's last frequency in the readout) | B1089 (F2) |
| `fixtures/redstone-parity/` (`make_builds.ts`, `builds/`, `expectations.json`, `README.md`), `engine-mod/parity/src/main/java/dev/mcsupermods/parity/RedstoneParityTest.java`, `packages/sim/test/redstone/harness.ts`, `redstone-parity.test.ts`, `spike-traces.test.ts`, `determinism.test.ts`, `test/redstone/not-matched/` | B1186 (F3) |
| `app/e2e/redstone-3-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `app/src/renderer/src/commands/built-in-commands.ts`, `docs/guide/redstone.md`, `docs/guide/try-it.md`, `CHANGELOG.md` `[Unreleased]`, `packages/ai/src/prompt/` and its pinned hashes | B1187 (F4) |

## 5. The briefs

### B1184 The probe on the game (wave F0; high; Gradle)

- **Purpose:** answer R41 to R57 of ADR 0138 Part 3 on 26.3 and 26.4-snapshot-7, as data the facts brief packs and the parity brief checks.
- **Read first:** section 3; ADR 0138 Part 3 (D20 to D23, R41 to R57), R35 and R38 of Part 2; `docs/reference/spikes/b1076/README.md` (the method: two places, four turns, results JSON per target); `RedstoneParityTest.java` (the `frame` step, how Pat is played, parked and teleported; MSM's own code, read freely); `PistonSweepParityTest.java` (how a sweep places every block and writes JSON); `BlockStateSweepParityTest.java` and `packages/plugin-api/src/target.ts` `BlockStateTable` (`flags`, shapes) for R41's predicate; `engine-mod/parity/build.gradle.kts`.
- **Owner files:** `docs/reference/spikes/b1184/` (README, `results/mc-26.3/` and `results/mc-26.4/` JSON, the probe's sources kept as text under `spike-src/`, never built into the product). The probe runs from a scratch copy of `engine-mod` outside the worktree; every product file is read-only.
- **Work:**
  - A probe GameTest class per subject in the scratch copy: frames (R41 to R45), the event table (R46, R47), the player (R48), mobs (R49), things (R50), distance, occluding and the comparator (R51 to R54), resonance (R55), the stand-in (R56). Events are observed by a game event listener registered through the public API at each case's place (name, position, game time); sounds by `ParityEars`; frequencies by the game's public frequency lookup; tags by reading their members at runtime.
  - R41 as a sweep: every block's default state on each registry, six faces, hung by the player's hand; outcomes compared with `PreviewFacts`' flags and shapes; the best predicate and its exceptions, counted; the exceptions encoded as the push sweep's family patterns where that is smaller, both sizes reported.
  - Every case at two places and in four turns (two turns where a case says why), Pat in creative and, where the hand differs, survival; each result marked "same in every run" or "differs" (with the runs).
  - `./gradlew -p parity <probe task> -Pmc=26.3` and `-Pmc=26.4` in the scratch copy (JDK 25).
- **Exit criteria:** every R answered "go", "go with a change" or "no-go" in the README with the evidence and counts; results JSON per target; the event table and the frame exceptions with their sizes (plain and in the planned encoding); R56 says whether the two named cases can match; nothing in `engine-mod/`, `packages/` or `fixtures/` changed; build outputs deleted.
- **Out of scope:** product code; the facts (B1185); fixture cases (B1186).

### B1185 Facts, plugin API 1.48.0 and the engine's seams (wave F1; medium)

- **Purpose:** ADR 0138 D23, and the hooks B1091 and B1089 fill so they never share `engine.ts`.
- **Read first:** section 3; ADR 0138 D21 to D23 and the probe's answers; `docs/reference/spikes/b1184/` (README and `results/`); how B1083 added 1.42.0 (`packages/plugin-api/CHANGELOG.md` 1.42.0, `redstone-sweep.ts` in each target, `packages/targets/all/test/`); `packages/plugin-api/CLAUDE.md`, `packages/targets/CLAUDE.md`; `packages/sim/src/redstone/facts.ts`, `engine.ts`, `frames.ts`, `vibrations.ts`.
- **Owner files:** the B1185 rows of section 4.
- **Work:**
  - Plugin API **1.48.0** (the next free minor if taken; say so), additive, every new member optional and `@experimental`: `VibrationEventName`; `RedstoneVibrationFacts.events?` (`RedstoneVibrationEventFacts`: name, frequency, heard, silencedBySneaking), `causeEvents?` (each `RedstoneChangeCause` to its event or `null`), `occluders?`, `dampeners?`, `comparatorReads?`, `resonance?` (on a go), `stepCadence?`; `RedstoneFacts.frames?` (`RedstoneItemFrameHandFacts`: faces, the hanging predicate and its exceptions, the box, rotation steps by item, when a frame comes down, each hand action's event and sound event names); `buttons.releaseAfterArrowGone` `@deprecated` with the reason (F2). JSDoc on every member; `API_VERSION`, package version, CHANGELOG, the API's tests.
  - Both targets' values from `results/<target>/`, compact where the lists are long (decoded and round-trip tested against the probe's JSON); a test in `packages/targets/all/test/` that every heard cause maps to an event of the table and that both targets' tables decode.
  - `facts.ts` readers (`vibrationEvent(name)`, `causeEvent(cause)`, `frameHandFacts()`, `frameHangs(state, face)`), with tests.
  - The seams, each a working pass-through with no new behaviour: `RedstoneEngine.gameEvent(name, at, source?)` (forwards to a stub `Vibrations.gameEvent` that does nothing yet), the engine telling `ItemFrames.supportChanged(ctx, pos)` (a stub) of every change at a cell that holds a frame's support, `RedstoneEngine.frameAt(pos, facing?)`, the `RedstoneGameEventSource` type; exported from `packages/sim/src/redstone/index.ts`.
- **Exit criteria:** `pnpm --filter @msm/plugin-api test`, `pnpm --filter @msm/targets test` (or the targets' own filters), `pnpm --filter @msm/sim test`, `pnpm typecheck`, `pnpm lint` and `node tools/check-deps/index.ts` green; `fixtures/redstone-parity` counts unchanged (311 of 326 runs); first paint at most +2,500 bytes on its own base (measured, reported with the file sizes); no behaviour change in Try it.
- **Out of scope:** the engine's new behaviour (B1091, B1089); app files.

### B1091 Item frames hung and turned by hand in Try it (wave F2; medium)

- **Purpose:** ADR 0138 D20.
- **Read first:** section 3; ADR 0138 D11, D20, RL18 and the probe's R41 to R45; `frames.ts`, `engine.ts` (`hangFrame`, `takeFrame`, B1185's seams); `local-source.ts` (`pointedAt`, `act`, the template and ground frame paths); `packages/sim/src/types.ts` `PlayerAction`; `tryit/input.ts`, `hotbar.ts`, `redstone/redstone-things.ts`, `redstone/things-pass.ts`, `redstone/piston-pass.ts`; `tryit/render/atlas.ts` (B1171, read-only); `tryit/sounds/` (B1164, read-only: how a sound event by name plays).
- **Owner files:** the B1091 rows of section 4 (`local-source.ts` and `types.ts` until this brief merges).
- **Work:**
  - `frames.ts`: placing by `frameHangs` (B1185's reader), refusing an occupied face or a filled cell; using (put in, turn by the item's steps, R42, R45); hitting (empty, then take down); `supportChanged` takes a frame down at R43's tick and wakes the comparators as R43 says. Each action sends its game event through `RedstoneEngine.gameEvent` (B1089 makes sensors hear it) and returns its sound event name.
  - `local-source.ts`: `PointedAt` gains `{ kind: 'frame', frame, block }` over the frame's measured box against real shapes; placing a held frame item against a face; `use` and the hit on a pointed frame; the sound through the existing sound effect path; nothing used up or dropped, said once (RL18).
  - The app: frame and glow frame in the Redstone group and the picker's search; clicks on a pointed frame; an outline on it; the item drawn as its atlas picture turned by its rotation (a colour mark without a picture), the glow frame lighter.
  - Tests: one `it` a case in `frames-hand.test.ts` for R41 to R45's readings (both targets' facts), and a component test of the picker and clicks.
- **Exit criteria:** section 3's; a frame hung, filled and turned by hand in Try it gives the comparator the measured reading one tick later (R42), on both targets' facts; a frame comes down with its block at R43's tick; the item's turn is seen; `pnpm --filter @msm/sim test`, `pnpm --filter @msm/app test`, `pnpm typecheck`, `pnpm lint` green; `tryit-path`, `redstone-path` and `redstone-2-path` green under `xvfb-run -a`; renderer at most +15 KB, first paint +0 (measured).
- **Out of scope:** sensors hearing the frame (B1089); fixture cases (B1186); the guide (B1187).

### B1089 Vibrations in full (wave F2; high)

- **Purpose:** ADR 0138 D21 and D22's engine half.
- **Read first:** section 3; ADR 0138 D14, R38, D21, D22, RL19, RL20 and the probe's R46 to R56; `vibrations.ts`, `parts/others.ts`, `parts/comparator.ts`, `things.ts`, B1185's seams and readers; `sounds/steps.ts`, `sounds/mobs.ts`, `entities/life.ts`; `local-source.ts` (after B1091 has merged); `test/redstone/vibrations.test.ts`, `b1076-engine.test.ts` (how spike traces are read), `cost.test.ts`.
- **Owner files:** the B1089 rows of section 4; `local-source.ts` and `types.ts` only after B1091 has merged (rebase first).
- **Work:**
  - `vibrations.ts`: `gameEvent` hears any event of the table by its frequency and the facts' rules (sneaking, dampening, occluding from the event's exact point, distance and choice by R51); the engine's block changes through `causeEvents` (R47) instead of the seven kinds; the calibrated sensor by its full table (R54), the 12 and 13 approximation removed; the sensor keeps its last frequency, which `parts/comparator.ts` reads by `comparatorReads` (R53); resonance and sensors hearing sensors where R55 is a go, else said; What happened lines naming what was heard in plain words.
  - Sources: `things.ts` events (R50); the player's steps, landings, swimming, eating and drinking, bow, bucket, spawn egg, containers and teleports (R48) and mobs' steps, hurt and death (R49) through one hook each in `sounds/steps.ts`, `sounds/mobs.ts` and `entities/life.ts` and the wiring in `local-source.ts`; movement events labelled "about right" (RL19).
  - `SignalOverlay.tsx`: a sensor's last frequency in the readout.
  - Tests: `b1184-engine.test.ts` plays the probe's kept cases (one `it` a case) on both targets' facts; `vibrations.test.ts` grows for R51 to R55; `cost.test.ts` gains D25's 0.1 ms bar.
- **Exit criteria:** section 3's; every probe case marked "same in every run" plays tick for tick in `b1184-engine.test.ts` or is named with its cause; the B1076 vibration cases still match; the 0.1 ms bar green; `pnpm --filter @msm/sim test`, `pnpm --filter @msm/app test`, `pnpm typecheck`, `pnpm lint` green; renderer at most +12 KB, first paint +0 (measured).
- **Out of scope:** the parity fixture and harness (B1186); frames' own behaviour (B1091); shriekers and the warden (B1190).

### B1186 Parity on the game (wave F3; high; Gradle)

- **Purpose:** ADR 0138 D22 and D24's parity: every first-level behaviour of D20 to D22 recorded on the game and played by the preview.
- **Read first:** section 3; `fixtures/redstone-parity/README.md`; `RedstoneParityTest.java`; `packages/sim/test/redstone/harness.ts`, `redstone-parity.test.ts`, `not-matched/`; the probe's report (R42, R43, R50, R53 to R56); Part 2's "Notes from implementation" (the two floors, the shared reader).
- **Owner files:** the B1186 row of section 4.
- **Work:**
  - New steps in the case format (format 1 kept): `use_frame` and `hit_frame` by Pat on a frame at a cell and facing; `drop` (an item or arrow straight down onto a block). New cases from the probe's kept cases: a frame used and hit by hand read by a comparator, a frame coming down with its block (broken and pushed), a comparator reading a sculk and a calibrated sensor, a calibrated sensor at chosen frequencies, items and arrows heard landing on stone and on wool, a mob's death heard, resonance if a go. `make_builds.ts` writes them; `record.sh` records both versions twice with no difference.
  - `harness.ts`: Pat's arrival as the game event R56 found (D22); the new steps; each command told to the engine one at a time (F12).
  - `not-matched/`: `comparator_reads` and `piston_movers` leave the list if they match on both targets, or stay with R56's sharper cause; every new case matches or is named with its cause.
  - CI's `engine-mod` job runs the fixture as today (no new task).
- **Exit criteria:** section 3's; `./gradlew -p parity redstoneParity -Pmc=26.3` and `-Pmc=26.4` green (and `pistonSweepParity` unchanged); the record run twice with no difference; the preview's count reported against 311 of 326 (more cases, fewer named); `pnpm --filter @msm/sim test` green; build outputs deleted.
- **Out of scope:** engine changes (a mismatch the engine causes goes back to B1089's owner through the orchestrator, or is named).

### B1187 e2e, guide, search, changelog, AI words (wave F4; medium)

- **Owner files:** the B1187 row of section 4.
- **Read first:** section 3; ADR 0138 Part 3 with the probe's answers; every brief's notes (section 7); `app/e2e/redstone-2-path.spec.ts` (the pattern); `docs/guide/redstone.md`, `try-it.md`.
- **Work:** e2e `redstone-3-path` (a frame placed from the picker on a block in front of a comparator, an item put in and turned three times with the readout rising by one each turn, a hit emptying it, the block broken and the frame gone; a sculk sensor hearing the player walk and a comparator beside it reading the frequency; a calibrated sensor ignoring another frequency); the guide's `redstone.md` (Item frames by hand; What a sculk sensor hears) and `try-it.md` Limits (RL18 to RL20); search words ("item frame", "turn item frame", "glow item frame", "sculk sensor", "vibration", "frequency", "calibrated sculk sensor", "amethyst resonance", "footsteps sculk") in `built-in-commands.ts` with golden queries; CHANGELOG `[Unreleased]`; the AI prompt's redstone lines with the pinned hashes, inside the budget.
- **Exit criteria:** section 3's; `redstone-3-path` green three runs in a row under `xvfb-run -a` (86 spec files); `redstone-path`, `redstone-2-path`, `tryit-path` and `tryit-2-path` green; the golden queries' first-hit rate not lower; first paint at most +300 bytes; `app.asar` reported from `dist:dir`.

### B1188 Close (wave F5; main session)

ADR 0138 Part 3 accepted with findings (each decision's outcome by brief, the probe's answers as they held, limits as found, budgets measured from an empty `app/out` and `dist:dir`, parity counts, cost, findings); DESIGN §20 updated; ROADMAP ticks and a Milestone Log row; HANDOFF state, item 0 and the user's check list (on both versions: a frame hung, filled and turned by hand with a comparator behind it; a frame dropping with its block; a sculk sensor hearing footsteps and not hearing a sneaking player; a comparator beside a sensor; a calibrated sensor tuned to one frequency) with section 2's questions; root `CLAUDE.md` and `packages/sim/CLAUDE.md`; this plan's notes moved into the ADR and the plan deleted.

## 6. Reserves

- **B1189** Part 2's F1 and F3: 26.4's rail on honey riding the move before it drops, and a note block's instrument from the block under it (engine fixes in `attached` and the note block's part; the two named runs `attached_honey` and `redstone_powered_from_above`).
- **B1190** Sculk shriekers, catalysts and the warden hearing and answering vibrations (RL20), only on the user's word (section 2, question 3).

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-09).** Budgets taken from B1178's close at `9cd498e7` (first paint 5,622,072 in 135 files; renderer 22,206,048 in 519 files; `app.asar` 34,008,580); the first brief that builds the app measures its own base. The engine seams go in first (B1185) so B1091 and B1089 never share `engine.ts`; `local-source.ts` passes from B1091 to B1089 at B1091's merge (Part 2's "hooks laid before their users" and ADR 0147's scaffold lesson).
- Briefs add their notes here through the orchestrator.
