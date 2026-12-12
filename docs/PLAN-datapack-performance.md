# Will it slow the game? (the data pack performance check): plan and briefs

Orchestrator, 2026-12-10, at commit `eee92840`. Design: [ADR 0154](adr/0154-datapack-performance-check.md) (Proposed: D1 to D13, five vetoable defaults). The user asked on 2026-12-10 to "do all" of a list that included a data pack performance check. Brief ids **B1288 to B1296**; reserves **B1297 to B1299**. Sibling plans written with this one: publishing ([ADR 0152](adr/0152-publish-to-modrinth.md), `PLAN-publish-modrinth.md` (deleted at its close B1270, folded into ADR 0152), B1261 to B1273) and project history ([ADR 0153](adr/0153-project-history.md), `PLAN-project-history.md` (deleted at its close B1284, folded into ADR 0153), B1274 to B1287). Open before them: Minecraft 26.4 (`PLAN-minecraft-26-4.md` (deleted at its close B1217, folded into ADR 0149)), Change anything in Minecraft (`PLAN-change-minecraft.md` (deleted at its close B1233, folded into ADR 0150)) and Bring in a pack or mod (`PLAN-import-packs-and-mods.md` (deleted at its close B1256, folded into ADR 0151)), whose **What runs when** (B1249) this check builds on; another planner's Export to Bedrock plan ([ADR 0155](adr/0155-export-to-bedrock.md), `PLAN-export-bedrock.md` (deleted at its close B1319, folded into ADR 0155)) holds B1300 to B1329. Section 4 names every shared file and when this plan may take it.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| The user, 2026-12-10 | Which functions run every tick, which are heavy and why, in plain words, with suggestions | All |
| ADR 0154 D3 | Findings from reading the lines, limits from the target's game rule defaults | B1289 |
| ADR 0154 D4, D5 | Ten seconds run in Try it's engine with a meter; levels Light, Busy, Heavy | B1290 |
| ADR 0154 D1, D8 | The page, the Function editor's line, a part of What this mod does, live | B1291 |
| ADR 0154 D6, D9 | Things to fix warnings and three safe **Fix it** rewrites | B1292 |
| ADR 0154 D7 | Measure in Minecraft through Play's dev mode, the game's own commands where they help | B1288, B1293, B1294 |

**Not in scope:** Paper servers' timings (reserve B1297); command blocks and redstone clocks (reserve B1298); rewrites beyond the three and an AI tool that proposes them (reserve B1299); any change to `@msm/plugin-api`, `packages/targets`, the other plans' briefs and the reserves of closed batches.

## 1. What was checked, and what is true in the code

Checked at `eee92840`:

- **P1** `@msm/sim` `commands/functions.ts` (919 lines): `TICK_COMMAND_CAP` 10,000, `LOG_LINES_PER_RUN` 60, `LOAD_TAG` and `TICK_TAG`, `FunctionLine` (`text`, `line`, `macro`), `SimFunction`; calls depth first on an explicit stack; schedules; macros. `commands/vanilla.ts` (5,035 lines): `compileLine`, `CompiledLine`, `runCompiled`, `lineSupport`, `CommandState`, `VANILLA_COMMANDS`, `RunContext`, `Source`, `FunctionCall`. `commands/run.ts` `CommandRunner`, `CommandHost`.
- **P2** The live views worker (`app/src/renderer/src/liveviews/worker.ts`, `client.ts`: lanes, cancel tokens, an LRU of 32) is the only module that takes `@msm/sim`'s evaluators; the Function editor's marks come from `lineSupport` in a lazy chunk (`components/function-editor/`: `FunctionGutter.tsx`, `line-marks.ts`, `line-support.ts`, `run-in-tryit.ts`; `studios/FunctionEditor.tsx`).
- **P3** ADR 0151's B1248 (the page **What this mod does**, `whats-in-mod/`, parts by `import.meta.glob` of `*.part.tsx`) and B1249 (`liveviews/functions/graph.ts`, `starters.ts`, one lane in the worker, `whats-in-mod/parts/runs.part.tsx`) are wave I3, not merged.
- **P4** Game rule defaults on both targets (`GameRuleFacts.defaults`, plugin API 1.35.0; `packages/targets/mc-26.3/src/target.ts` lines 1799 to 1801): `max_block_modifications` 32,768, `max_command_forks` 65,536, `max_command_sequence_length` 65,536.
- **P5** Both targets' vendored command trees (`vendor/mcmeta/commands.json`, 94 root literals each): `perf` (`start`, `stop`; owners), `debug` (`start`, `stop`, `function`; admins), `tick` (`freeze`, `query`, `rate`, `sprint`, `step`, `unfreeze`; admins), `jfr` (`start`, `stop`; owners), `function`, `schedule` (`clear`, `function`), `execute`, `fill` (`from`), `clone` (`begin`, `from`), `forceload`, `return`. What `/perf` and `/debug function` write, where, and whether functions are named is not read (S1, S2).
- **P6** Play's dev mode: `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/` (`DevMode`, `DevFiles`, `DevFunctions` with `run_function`, `DevBiomeLists`, `DevSetup`, `EventOverlay`), `runtime/client/dev/` (`DevClient`, `DevClientFiles`, `DevWorldSettings`: `request.json`, `status.json`); main's `app/src/main/platform/play.ts` (`runFunction` line 977; `PlayRunFunctionInput`), the reader pattern `platform/worldgen-biome-lists.ts`. ADR 0151's B1251 adds `DevRegistered.java` and a start line (wave I3).
- **P7** Things to fix: host checks with lazy words (`session/plain-problems-client.ts` merged by `clientPlainProblemsLoaded`; `plain-problems-minecraft.ts` by B1225); ADR 0151's B1253 adds `plain-problems-import.ts` (I4).
- **P8** The AI helper's tools: `packages/ai/src/tools/`, `app/src/renderer/src/ai/tool-executor.ts`; ADR 0151's B1255 adds `whats_in_mod` (I5).
- **P9** Budgets: first paint 5,623,674 after B1215 (stop line 5,767,168); renderer 22,390,537 at the last report (stop line 22,858,956); `app.asar` 34,089,628 at B1205 (stop line 34,603,008); AI prompt 110,296 of 110,300.

**Questions the spike B1288 answers in the real game, on both targets** ("(verify at implementation)" until then): **S1** what `/perf start` and `stop` write, where, and whether the report names each function with its time; **S2** what `/debug function <id>` writes, where, at what permission, and whether it runs the function; **S3** the server's tick times: a public method, and whether `/tick query`'s numbers equal it; **S4** the time of 1,000 plain commands in a tick function (ms per 1,000 on CI's machine); **S5** `execute as @e` against `@e[type=…]` with 0, 100 and 1,000 entities; **S6** `execute as @e at @s if entity @e[distance=..3]` with 50, 100 and 200 entities; **S7** `fill` and `clone` time per 10,000 blocks, and the refusal over `max_block_modifications`; **S8** a macro function's call against a plain one; **S9** what the game does when a tick's chain reaches `max_command_sequence_length`, against the preview; **S10** `data get entity @a` against a score read; **S11** a clean way to pause the mod's tick functions for 10 seconds (for D7's with-and-without), such as the runtime's dev overlay emptying the tick tag and `/reload`; **S12** each answer the same on 26.3 and 26.4, or the difference.

## 2. Decisions and questions for the user

The decisions are ADR 0154 D1 to D13. Asked at the close with the checks (none blocks a wave):

1. Findings are warnings in Things to fix, never errors; nothing is blocked. Right?
2. The preview gives Light, Busy or Heavy as MSM's estimate, never milliseconds; real times only from **Measure in Minecraft**. Right?
3. **Fix it** only for three safe rewrites; the rest is advice. Right?
4. The ten-second run repeats by itself while the page is open (mods under 200 functions). Right?
5. "A busy world" means 40 mobs around the player. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, `df -h` before building, no new dependency).

- **Read first:** root `CLAUDE.md`; ADR 0154 in full; ADR 0120 D8 (functions in Try it); ADR 0151 D9 and B1249's report; ADR 0084 D4 (dev mode); `packages/sim/CLAUDE.md`, `app/CLAUDE.md`, `engine-mod/CLAUDE.md` as the area needs; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** as the publish plan's section 3 lists.
- **Clean room:** the spike and the runtime observe the game through its public methods and commands; signatures by `javap` (no `-c` on Mojang classes); no Mojang method body read; no Mojang file committed (counts, times, ids and paths only).
- **Never milliseconds from the preview** (ADR 0154 D5): a test greps the page's words for "ms" outside the Measure in Minecraft part.
- **The meter is off by default:** Try it, the Showcase and every existing live view run with no meter and no measurable cost; a test pins that the runner's hook is not called when the meter is off.
- **No version literal** outside `packages/targets` (`node tools/check-deps/index.ts`): limits from `GameRuleFacts.defaults`; the measuring commands from `commands.vanillaNames` and the vendored tree.
- **Dev mode only:** the runtime's `measure` request runs on the integrated server of a dev-mode client and in GameTests only, never on a dedicated server, and only for the project's own namespaces (ADR 0084 D4); a GameTest proves the refusal.
- **Tests use MSM's own made-up functions** written in the tests; no brought-in or Modrinth pack.
- **One undo step** for each **Fix it**.
- **Live view (ADR 0119 D1):** the findings follow an edit within 300 ms after the lowering debounce; B1291 measures it.
- **Findable (ADR 0124 D15):** every new command, page and guide page gets search words; B1295 adds the golden queries (written by hand).
- **Plain words:** British English; command text shown as the user wrote it; no finding id in the default view (ids under More options); every new user-facing sentence listed in the report for B1295.
- **Budgets (ADR 0154 D13):**
  - **First paint:** shares: B1291 600 bytes (the palette lines and the opener), B1292 200 (the merge line of the lazy words), every other brief 0. Stop line 5,767,168.
  - **Renderer (lazy only):** at most +25 KB in all: B1289 and B1290 8 KB together (in the live views worker's chunk), B1291 12 KB, B1292 2 KB, B1294 2 KB, B1295 1 KB. Stop line 22,858,956. A brief that finds less room than its share stops and reports.
  - **`app.asar`:** at most +35 KB in all (the renderer's chunks and main's reader of `measure.json`, about 3 KB). Stop line 34,603,008. B1295 builds `dist:dir` once.
  - **Time:** as ADR 0154 D13; B1289 and B1290 measure.
  - **The AI prompt:** 110,300 characters, by rewording.
- **Gradle:** B1288 and B1293 only, at most two Gradle briefs at once across all plans (HANDOFF): B1288 not while ADR 0150's B1223 and ADR 0151's B1247 both run; B1293 after ADR 0151's B1251 has merged.
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| F0 | **B1288** the spike in the game (high; Gradle) · **B1289** reading the lines (high) | at once; B1288 within the Gradle limit, and its parity mod entry lines after ADR 0150's B1223 and ADR 0151's B1247 have merged (or it rebases onto them) | B1289 is pure `@msm/sim` code. |
| F1 | **B1290** the meter and the levels (high) | B1289 merged; its levels after B1288's report | Owns the function runner's hook. |
| F2 | **B1291** the page, the Function editor's line, the lane (high) · **B1292** Things to fix and Fix it (medium) · **B1293** the runtime's measure request (high; Gradle) | B1290 merged (B1291, B1292); B1291 also after ADR 0151's I3 (B1248, B1249: the page's part glob and the worker's lanes) and not while the publish plan's B1265 or ADR 0153's B1278 holds `App.tsx` or `built-in-commands.ts`; B1292 also after ADR 0151's B1253 (`plain-problems.ts`); B1293 after B1288's report and ADR 0151's B1251 | |
| F3 | **B1294** Measure in Minecraft in the app (medium) | B1291 and B1293 merged; `ipc.ts` not held; `play.ts` not held by ADR 0151's B1252 | |
| F4 | **B1295** e2e, guide, search, palette words, changelog, the AI words and tool (medium) | F3 merged; the 26.4 plan's M4, ADR 0150's C3 and ADR 0151's I5 merged; not while the publish plan's P4 or ADR 0153's B1283 runs | One-owner files across all plans. |
| F5 | **B1296** close (main session) | F4 | ADR 0154 accepted with findings; DESIGN's next section; this plan folded in and deleted. |
| Reserve | **B1297**, **B1298**, **B1299** (section 6) | | On the user's word. |

**Files this plan shares with other open plans** (whichever wave starts first holds a file until it merges; the orchestrator records handovers in section 7 of each plan concerned):

| File | Other plans | This plan |
|---|---|---|
| `packages/sim/src/commands/functions.ts`, `commands/vanilla.ts` | the 26.4 plan's B1210 (done: the predicate context name); ADR 0151's B1249 (reads; if it adds an export, its report names it) | B1290 (F1: the meter's hook, off by default) |
| `packages/sim/src/index.ts` | ADR 0151's B1249 (I3, if it exports its reader) | B1289 (F0: one export line; the second to merge rebases) |
| `app/src/renderer/src/liveviews/worker.ts`, `liveviews/client.ts` | ADR 0151's B1249 (I3: lane `functions`) | B1291 (F2: lane `perf`) |
| `app/src/renderer/src/whats-in-mod/parts/` | ADR 0151's B1248, B1249, B1250, B1251 (I3: their parts) | B1291 (F2: a new `perf.part.tsx` only) |
| `app/src/renderer/src/components/function-editor/`, `studios/FunctionEditor.tsx` | none known (ADR 0151's B1249 opens functions in it; its report says whether it edited it) | B1291 (F2: the **How heavy it is** line) |
| `app/src/renderer/src/session/plain-problems.ts` and the session file that runs host checks | ADR 0151's B1253 (I4) | B1292 (F2: one merge line, one registration line) |
| `app/src/renderer/src/App.tsx`, `commands/built-in-commands.ts` | ADR 0151 B1244, B1248, B1254; publish B1265, B1268; history B1278, B1283; 26.4 B1216; ADR 0150 B1231 | B1291 (F2: one lazy mount, two commands), B1295 (F4: sentences) |
| `engine-mod/parity/` (new files) and the parity mod's `fabric.mod.json` entry lines | ADR 0150's B1223 (C1); ADR 0151's B1247 (I2) | B1288 (F0: new files; entry lines after B1223 and B1247 merged) |
| `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/`, `runtime/client/dev/` | ADR 0151's B1251 (I3: `DevRegistered.java` and a start line) | B1293 (F2: `DevMeasure.java`, the request's dispatch lines) |
| `app/src/main/platform/play.ts`, `test-in-minecraft.ts` | ADR 0151's B1252 (I4) | B1294 (F3: the `measure` request) |
| `app/src/main/ipc.ts`, `preload/index.ts`, `shared/platform.ts`, `shared/ipc-channels.ts`, `shared/ipc-contract.ts` | ADR 0151 B1240, B1252; publish B1263; history B1276 | B1294 (F3: `play:measure`, `play:measureResult`) |
| `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md`, `packages/ai/src/prompt/` with its pinned hashes, `packages/ai/src/tools/`, `app/src/renderer/src/ai/tool-executor.ts` | 26.4 B1216; ADR 0150 B1231, B1232; ADR 0151 B1254, B1255; publish B1268, B1269; history B1283 | B1295 (F4) |

**ADR 0155's plan** (`PLAN-export-bedrock.md` (deleted at its close B1319, folded into ADR 0155), Export to Bedrock, committed by another planner at `8b161a8f` while this plan was written) holds the same kind of files in its waves: `ipc.ts`, the preload and `shared/platform.ts` (B1311, X3), `App.tsx`, `main/menu.ts`, `commands/built-in-commands.ts` and `Toolbar.tsx` (B1312, X4), `session/plain-problems.ts` (B1317, X4), and the one-owner e2e, search, guide, changelog and AI files (B1315, B1316, X5), with plugin API 1.51.0 (B1302, X1; none of this plan's briefs touches `packages/plugin-api/`). The same rule applies: whichever wave starts first holds a file until it merges.

Owners within this plan:

| Shared file or folder | Owner |
|---|---|
| `engine-mod/parity/src/main/java/dev/mcsupermods/parity/PerfProbeTest.java` (new; run only with `-PperfProbe`, never in the required set), the parity mod's `fabric.mod.json` entry line for it, `docs/reference/spikes/b1288/` (new: `README.md` with S1 to S12, `measurements.json` with times and counts only) | B1288 (F0) |
| `packages/sim/src/perf/` (new: `read.ts`, `findings.ts`, `call-graph.ts`, `starters.ts` (or B1249's, if it lives in `@msm/sim` by then: named in the report), `index.ts`), the export line in `packages/sim/src/index.ts`, `packages/sim/test/perf/` (new) | B1289 (F0) |
| `packages/sim/src/perf/meter.ts`, `run.ts`, `scenarios.ts`, `levels.ts` (new), the hook in `commands/functions.ts` and the counting points in `commands/vanilla.ts` (selectors, block changes; named in the report), `packages/sim/test/perf/meter*.test.ts` | B1290 (F1) |
| `app/src/renderer/src/liveviews/perf/` (new: `PerfPage.tsx`, `open.ts`, `PerfLine.tsx`, `perf-words.ts`, `TickChart.tsx`), the lane in `liveviews/worker.ts` and `client.ts`, `whats-in-mod/parts/perf.part.tsx` (new), the line in `components/function-editor/` (the file named in the report), `App.tsx`, `commands/built-in-commands.ts` (two commands: `performanceCheck`, `runPerformanceCheck`), `app/test/liveviews/perf/` (new) | B1291 (F2) |
| `app/src/renderer/src/session/perf-checks.ts`, `session/plain-problems-perf.ts` (new, lazy), the merge line in `plain-problems.ts`, the registration line in the host checks' file, `liveviews/perf/fix-it.ts` (new), their tests | B1292 (F2) |
| `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/DevMeasure.java` (new), the `measure` dispatch in `runtime/client/dev/DevClient.java` and wherever `run_function` is handed to the server (named in the report), a seam in `src/mc/<mc>/` only if S12 finds a difference, `src/gametest/…/MsmDevMeasureGameTest.java` (new), `docs/reference/dev-measure-format.md` (new: the `measure.json` format both sides) | B1293 (F2) |
| `app/src/main/platform/measure-results.ts` (new: the reader, as `worldgen-biome-lists.ts`), `platform/play.ts` (`measure`), `ipc.ts`, `preload/index.ts`, `shared/platform.ts`, `shared/ipc-channels.ts`, `shared/ipc-contract.ts`, `liveviews/perf/MeasureInGame.tsx` (new), `app/test/main-measure*.test.ts` (new) | B1294 (F3) |
| `app/e2e/performance-path.spec.ts` (new), `app/e2e/fixtures.ts` (only if needed), `app/test/search/golden-queries.json`, `commands/built-in-commands.ts` (sentences), `docs/guide/performance.md` (new), `docs/guide/README.md`, `try-it.md`, `live-views.md` and `rules.md` (pointers), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]`, `packages/ai/src/prompt/` (`app-map.ts` and the topic file the words fit), `packages/ai/src/tools/` (`performance_check`), `app/src/renderer/src/ai/tool-executor.ts` and a new `ai/performance-tool.ts`, the truth tests and pinned hashes | B1295 (F4) |

## 5. The briefs

### B1288 The spike in the game (wave F0; high; Gradle)

- **Purpose:** S1 to S12 measured on both targets before the levels (B1290) and Measure in Minecraft (B1293) rely on them.
- **Read first:** section 1 (P4 to P6); section 3's clean room; `engine-mod/CLAUDE.md` (`parity/`); an existing parity test that runs commands (`SampleRulesPaperParityTest`) and `MsmDevBiomeListsGameTest` (dev mode in a GameTest).
- **Owner files:** the B1288 row of section 4.
- **Work:** `PerfProbeTest.java`, enabled only by `-PperfProbe` (so CI's required GameTests are unchanged): writes MSM's own functions into a test data pack at run time (the commands of S4 to S10), runs them in ticks, times them with the server's public tick time readings and the game's own `/perf` and `/debug function` (S1, S2), counts entities and blocks; tries S11's pause; logs `[msm_perf_probe]` lines a script turns into `measurements.json`. The README answers S1 to S12 with numbers and ratios on CI's machine (the cost of a plain command as 1; a selector look, a block change, a macro call, an NBT read in those units), what B1290's levels should be, and what B1293 can rely on.
- **Exit criteria:** `./gradlew -p parity build` and `-Pmc=26.4`, the probe run on both versions (`./gradlew -p parity runGameTest -PperfProbe` or the task the report names), the required parity GameTests unchanged; `pnpm lint`; no game file committed.
- **Out of scope:** the app; the runtime (B1293).

### B1289 Reading the lines (wave F0; high)

- **Purpose:** ADR 0154 D2, D3: each function's starter and findings, from the lowered files, pure.
- **Read first:** P1, P3, P4; `packages/sim/CLAUDE.md`; `commands/vanilla.ts` (`compileLine`, `CompiledLine`), `commands/functions.ts`; `local-source.ts` (how lowered files reach the engine); ADR 0151 B1249's brief and, if merged, its graph.
- **Owner files:** the B1289 row of section 4.
- **Work:** `perf/read.ts` (`readFunctions(files, target)`: per function its lines compiled, calls (`function`, `execute … run function`, tags), schedules with their delays, selectors with their arguments, `execute as|at` scopes and nesting, block-changing commands with their volumes where the coordinates are fixed numbers, NBT reads, macro lines, `return` and conditions before calls); `perf/starters.ts` (load, tick, rewards, enchantments' and dialogs' runs, schedules; or B1249's when it lives in `@msm/sim`); `perf/call-graph.ts` (cycles, the worst-case commands of one call through its calls with loops counted once and marked); `perf/findings.ts` (ADR 0154 D3's table, each finding `{ id, function, line, level, words key, suggestion key, numbers }`; limits from `GameRuleFacts.defaults` with "known only in Minecraft" when absent); the timing of 500 functions.
- **Exit criteria:** `pnpm --filter @msm/sim test` (one made-up function per finding and one that must not trigger it; a cycle with and without a condition; a tag of tick functions; a fill over the limit; a target without defaults), typecheck, lint, check-deps; 500 functions read within 300 ms (reported).
- **Out of scope:** running (B1290); the app.

### B1290 The meter and the levels (wave F1; high)

- **Purpose:** ADR 0154 D4, D5.
- **Read first:** B1289's report; B1288's README (levels); `commands/functions.ts` (the tick, schedules, the cap) and `commands/vanilla.ts` (selectors, `fill`, `clone`, `setblock`); `packages/sim/src/entities/` (spawning mobs for a scenario).
- **Owner files:** the B1290 row of section 4.
- **Work:** `perf/meter.ts` (a `PerfMeter` the runner calls when given: commands per function per tick, entities each selector looked at, blocks changed, schedules, the deepest call, ticks reaching the game's `max_command_sequence_length`); the hook in `functions.ts` (no call and no allocation when no meter is given) and the counting points in `vanilla.ts`; `perf/run.ts` (`measureRun(files, target, scenario, { ticks: 200, timeLimitMs: 5000 })`: load, then the ticks, the preview's cap raised to the game's rule for this run only; commands the preview does not run counted from their line, "counted, not run"); `perf/scenarios.ts` (an empty world, a busy world of 40 mobs, the user's area as given); `perf/levels.ts` (Light, Busy, Heavy per function and for the mod, from B1288's ratios, each threshold with its source line).
- **Exit criteria:** `pnpm --filter @msm/sim test` (counts on made-up functions equal hand-counted numbers; the meter off costs nothing measurable and changes no outcome (the sim parity and Try it tests unchanged); the cap raised only in the run; levels), the whole `@msm/sim` suite, typecheck, lint; ten seconds of a busy world within 5 s (reported).
- **Out of scope:** the app.

### B1291 The page, the Function editor's line, the lane (wave F2; high)

- **Purpose:** ADR 0154 D1, D5, D8.
- **Read first:** P2, P3; B1289 and B1290 reports; ADR 0151's B1248 and B1249 reports (the part glob, the `functions` lane); `liveviews/worker.ts`, `client.ts`; `components/function-editor/`.
- **Owner files:** the B1291 row of section 4.
- **Work:** the lane `perf` (the reading on every lowering, cancelled by a newer one; the run on request); `PerfPage.tsx` (lazy; **What runs every tick**, **The heaviest**, **Findings** with suggestions and each line opening in the Function editor, **Run it for ten seconds** with the scenario picker, **Keep it up to date**, the chart, the rule-of-thumb sentence); `PerfLine.tsx` (the Function editor's **How heavy it is** line: the level and the top finding, following edits); `whats-in-mod/parts/perf.part.tsx`; palette `performanceCheck` and `runPerformanceCheck`; the page's slot for **Measure in Minecraft** (filled by B1294).
- **Exit criteria:** app tests over a stubbed worker client (the page's parts; a finding opening its line; the line following an edit within 300 ms after the debounce, measured; no "ms" outside the measure part), `pnpm --filter @msm/app test`, typecheck, lint; build and check-size (first paint within 600 bytes; chunks within 12 KB).
- **Out of scope:** Things to fix (B1292); the game (B1294).

### B1292 Things to fix and Fix it (wave F2; medium)

- **Purpose:** ADR 0154 D6, D9.
- **Read first:** P7; `session/plain-problems.ts` and a lazy words file (`plain-problems-client.ts`); B1289's findings; how the Function editor's element is changed (`setElementData`, one undo step).
- **Owner files:** the B1292 row of section 4 (after ADR 0151's B1253 has merged).
- **Work:** `session/perf-checks.ts` (Heavy findings, every `perf.over-limit` and `perf.recursion` as warnings `perf.<id>` with the function and line; Rules' generated functions pointing to their rule); `plain-problems-perf.ts` (the words, lazy) and its merge line; `liveviews/perf/fix-it.ts` (the three rewrites of ADR 0154 D6, each previewed then applied as one undo step; **Run it every second instead** making the scheduled function and the counter with names the user can read).
- **Exit criteria:** app tests (each warning and its words; none for Light functions; each rewrite's result lines and Undo; a rule's function not editable), `pnpm --filter @msm/app test`, typecheck, lint; check-size (first paint within 200 bytes).
- **Out of scope:** blocking anything (never).

### B1293 The runtime's measure request (wave F2; high; Gradle)

- **Purpose:** ADR 0154 D7's game side.
- **Read first:** B1288's README; P6; `DevFunctions.java` and how `run_function` reaches the server; `DevBiomeLists.java` (an atomic file in `msm-dev/`); `MsmDevBiomeListsGameTest`.
- **Owner files:** the B1293 row of section 4 (after ADR 0151's B1251 has merged).
- **Work:** `DevMeasure.java`: the request `measure` (`seconds` 5 to 30, `compareWithout`, `trace` a function id of the project's namespaces), run on the server thread in dev mode only: the tick times over the seconds (mean, 95th percentile, slowest), the same with the mod's tick functions paused by S11's way when asked, `/perf`'s per-function shares when S1 found them named, `/debug function`'s trace read back when S2 found where it writes; written atomically to `<gameDir>/msm-dev/measure.json` (`formatVersion: 1`, `mcVersion`, the numbers, `notes` for what was not available); refused with a plain line for another namespace, a dedicated server, or a running measure; `docs/reference/dev-measure-format.md`; `MsmDevMeasureGameTest` (a made-up tick function measured; the refusals).
- **Exit criteria:** `./gradlew build` and `-Pmc=26.4` and `-PwithoutGeckolib` (the GameTest count up by the new tests), `./gradlew -p parity build`; `pnpm lint`.
- **Out of scope:** the app (B1294).

### B1294 Measure in Minecraft in the app (wave F3; medium)

- **Purpose:** ADR 0154 D7's app side.
- **Read first:** B1293's format; `platform/play.ts` (`runFunction`) and `worldgen-biome-lists.ts`; `ipc.ts`.
- **Owner files:** the B1294 row of section 4.
- **Work:** `platform/measure-results.ts` (the reader: real paths inside the game folder Play last reported, 1 MB, every value checked, the version equal to the target's); `play.ts` `measure(input)` (the request, the answer's `seq`); channels `msm:v1:play:measure` and `play:measureResult`; `MeasureInGame.tsx` in the page (**Measure in Minecraft** when Play runs the mod's world; the numbers in words, "Your tick functions take about 1.8 ms of each tick (50 ms is the limit before the game slows)", beside the preview's estimate; without Play, the commands to type and where their files appear, from S1 and S2).
- **Exit criteria:** app tests (the reader's refusals; the request written; the words for each answer and for no Play), `ipc-contract.test.ts`, `pnpm --filter @msm/app test`, typecheck, lint; check-size.
- **Out of scope:** Paper (reserve B1297).

### B1295 e2e, guide, search, palette words, changelog, the AI words and tool (wave F4; medium)

- **Purpose:** the batch proven end to end, findable and explained (ADR 0154 D12).
- **Read first:** section 3; every brief's notes; `app/e2e/live-views-data-path.spec.ts` (functions run in Try it) and `play-path.spec.ts` (the stub launcher); `packages/ai/src/tools/`, `app-map.ts`.
- **Owner files:** the B1295 row of section 4.
- **Work:** `performance-path`: a project written by the spec with a tick function holding `execute as @e at @s if entity @e[distance=..3]`, a fill over the limit and a self-call; the Function editor's line (Heavy) and its update after an edit; the page's findings and suggestions; **Run it for ten seconds** on a busy world with counts; **Fix it** (**Add type=…**) and Undo; Things to fix's warnings; **Measure in Minecraft** through the stub launcher answering a made-up `measure.json` (the words shown). Guide `performance.md` (what runs every tick, findings and what to do, levels and what they are not, measuring in the game, limits); search words and at least eight golden queries; the palette's sentences; `CHANGELOG.md` `[Unreleased]`; the AI words and the read-only tool `performance_check` (the open mod's findings and levels with lines; never runs the game) with the truth tests and pinned hashes, within 110,300 characters.
- **Exit criteria:** the new spec green three runs in a row under `xvfb-run -a` and the whole suite once; `pnpm build`, `dist:dir`, check-size with `app.asar`; `pnpm --filter @msm/ai test`; the golden first rates in the report, not lower.
- **Out of scope:** none.

### B1296 Close (wave F5; main session)

ADR 0154 accepted with findings (each decision as built, S1 to S12 as measured, the levels' sources, budgets, timings, findings, the vetoable defaults and the questions); DESIGN's next free section "Will it slow the game?"; this plan folded into the ADR and deleted; ROADMAP ticked with a Milestone Log row; `docs/LIVE-VIEW-AUDIT.md` (the function's new part); `packages/sim/CLAUDE.md` and `engine-mod/CLAUDE.md` status lines; HANDOFF's "Waiting on the user" item with section 2's questions and the checks (a real data pack checked, a Fix it played in the game, **Measure in Minecraft** with numbers compared to `/tick query`); then the release cut after the open plans'.

## 6. Reserves

- **B1297** Paper servers: measure a mod's functions and rules on a local Paper server (Play with friends' server) with Paper's own timings, on the user's word.
- **B1298** Command blocks and redstone clocks in the check (ADR 0132's command blocks and ADR 0138's clocks counted per tick), on the user's word.
- **B1299** More rewrites, and the AI helper proposing a lighter version of a heavy function through the tray (See it, Undo), on the user's word.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-10).** Both targets' command trees have `/perf`, `/debug function`, `/tick query` and `/jfr`; what they write is the spike's to read, in the game, before anything relies on it. The game's own limits (`max_command_sequence_length`, `max_block_modifications`) are already measured target facts, so no number is typed. The preview's engine already runs functions (ADR 0120) and B1249 builds the graph of what starts each one, so this check is a reading of lines plus a meter in the runner, not a second engine. The levels are a rule of thumb calibrated once against the game; the preview never claims milliseconds.
- **ADR 0156 (orchestrator, 2026-12-10; Proposed, ADR 0151's wave I1b).** ADR 0151's **B1242d** changes element lookups by id in `packages/sim/src/` to look up by kind as well; it does not edit `commands/functions.ts`, `commands/vanilla.ts` or `src/index.ts` (held by B1289 and B1290) and names any lookup found there for them. Functions are one kind, so a function's id stays unique among functions.
- Briefs add their notes here through the orchestrator.
