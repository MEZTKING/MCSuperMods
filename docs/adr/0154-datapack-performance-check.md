# ADR 0154: Will it slow the game?: the project's functions read and run in Try it's engine, what runs every tick and what is heavy shown in plain words with suggestions, and a route to measure in the real game

Drafted by the orchestrator on 2026-12-10, beside [ADR 0152](0152-publish-to-modrinth.md) and [ADR 0153](0153-project-history.md), while the plans of ADRs 0149, 0150 and 0151 are open and another planner plans [ADR 0155](0155-export-to-bedrock.md) (Export to Bedrock). The user asked the same day to "do all" of a list that included a data pack performance check. The plan was `docs/PLAN-datapack-performance.md` (briefs B1288 to B1296; reserves B1297 to B1299), folded into "Close (B1296)" below and deleted at the close.

**Status: Accepted with findings at close B1296 (2026-12-12).** Each decision as built, the spike's answers S1 to S12, the levels' sources, timings, budgets, findings F1 to F15, the vetoable defaults and the user's questions are in "Close (B1296)" below; the plan is folded in there and deleted.

## Context

**What runs a project's functions today** (read at `eee92840`):

- **Try it's command engine** (`@msm/sim` `commands/`, [ADR 0120](0120-live-views-data.md) D8): `functions.ts` runs the project's lowered `data/<ns>/function/<path>.mcfunction` files line by line with the commands the preview honours (`vanilla.ts`, 5,035 lines; `compileLine`, `runCompiled`, `lineSupport`); `#minecraft:load` when the area starts and after an edit, `#minecraft:tick` every tick, `schedule` on its tick; calls depth first on an explicit stack; macros; at most `TICK_COMMAND_CAP` (10,000) commands a tick, then one line; every command the preview does not run is one "Only in Minecraft" line. The live views worker (`app/src/renderer/src/liveviews/worker.ts`, `client.ts`) is the only module that takes `@msm/sim`'s evaluators.
- **What runs when** ([ADR 0151](0151-bring-in-a-pack-or-mod.md) D9, brief B1249, wave I3 of its plan): a graph of the functions by what starts them (load, every tick, an advancement's reward, later by `schedule`, an enchantment's or a dialog's run, another function, nothing), built from the lowered files by `@msm/sim`'s reader in the live views worker (`liveviews/functions/graph.ts`, `starters.ts`), shown on **What this mod does** (`whats-in-mod/parts/runs.part.tsx`).
- **Where functions come from:** hand-written functions (the Function editor, with its plain frame, [ADR 0148](0148-plain-everywhere.md), and its line marks, ADR 0120), the Rules' function route for games and Paper ([ADR 0115](0115-rules-3-for-games.md), [ADR 0144](0144-rules-on-paper.md): `msm_signal_<ns>` and generated run functions), the game kits ([ADR 0113](0113-game-kits-plugin-and-kinds.md)), buildings placed by functions over ticks ([ADR 0145](0145-copy-a-building.md) A3), command blocks ([ADR 0132](0132-game-and-map-studio.md)), brought-in data packs (ADR 0151). The session lowers the expanded project (`lowerExpandedProject`).
- **The game's own limits, as target facts:** `GameRuleFacts.defaults` (measured, plugin API 1.35.0): `max_command_sequence_length` 65,536, `max_command_forks` 65,536, `max_block_modifications` 32,768 on both targets.
- **The game's own measuring commands:** both targets' vendored command trees (`packages/targets/mc-26.3/vendor/mcmeta/commands.json`, the same for `mc-26.4`) hold `perf start|stop` (owners), `debug start|stop|function` (admins), `tick query|rate|freeze|step|sprint|unfreeze` (admins) and `jfr start|stop` (owners). What each writes and where, and whether `/perf`'s report names functions, is not read (verify at implementation: the spike B1288).
- **Play's dev mode** ([ADR 0084](0084-one-click-play-and-reload.md) D4): the runtime reads `<gameDir>/msm-dev/request.json` on the integrated server only (never a dedicated server) and answers in `status.json`; `run_function` runs a project's `build/` function ([ADR 0145](0145-copy-a-building.md) D11, `engine-mod` `runtime/dev/DevFunctions.java`); the runtime writes files main reads like a save (`DevBiomeLists`, and B1251's `registered.json`).
- **Problems:** host checks with plain words in lazy files merged into Things to fix (`session/plain-problems-client.ts`, `plain-problems-minecraft.ts`, the pattern); warnings never block export.

**What is missing:** nothing tells a maker that a function in `#minecraft:tick` runs `execute as @e at @s if entity @e[distance=..3]` for every entity against every entity twenty times a second, that a `fill` changes 200,000 blocks, or that a function calls itself with no way out. Such packs are the commonest cause of lag in data packs; the maker finds out from players.

## Decision

### D1. One check, in three places

**Will it slow the game?** is a page (lazy) that reads the whole mod's functions; the same findings appear as a line under each function in the Function editor (**How heavy it is**, beside its marks), as warnings in Things to fix (never errors, never blocking an export), and as a part of **What this mod does** (a new `perf.part.tsx` beside B1249's **What runs when**, by that page's part glob). It is reached from the palette, search, the Function editor, Things to fix and What this mod does.

### D2. What it reads

The lowered files of the expanded project (as export and Try it see them): every function, the function tags `#minecraft:load` and `#minecraft:tick`, advancements' `rewards.function`, enchantments' and dialogs' runs, `schedule` lines, the Rules' generated functions, and the starters of B1249's graph. A function's **starter** says how often it can run: **Every tick** (20 times a second, and everything it calls), **Often** (scheduled again by itself or from a tick function), **Once** (load, a reward, a player's action), **Nothing starts this**.

### D3. Reading the lines (instant)

`@msm/sim` gains `perf/` (pure): each function's lines read through the engine's own `compileLine`, and these **findings**, each with a stable id, the line, a level and a suggestion in words:

| Id | What it finds | Suggestion |
|---|---|---|
| `perf.all-entities` | `@e` with no `type`, `limit`, `distance`, `tag` or `x/y/z` box, in a function that runs often | Name the kind (`type=`), a distance or a tag |
| `perf.entities-squared` | a selector over many entities inside `execute as|at @e` over many entities (every one against every one) | Check from one side only, or tag the few that matter |
| `perf.execute-as-all` | `execute as @e` or `at @e` with no limit, running every tick | Run it less often, or narrow it |
| `perf.big-fill` | `fill`, `clone`, `place` or `setblock` loops changing more blocks than a tenth of `max_block_modifications`, or over it (the game refuses it) | Split it over ticks (MSM's building route does), or make it smaller |
| `perf.recursion` | a cycle in the call graph with no condition before the call (`execute if|unless`, `return`), or self-calls deeper than the game's `max_command_sequence_length` would allow | Add a stopping condition, or use `schedule` |
| `perf.schedule-every-tick` | `schedule function` with `1t` from a function it starts, or from a tick function | Use `#minecraft:tick`, or a longer wait |
| `perf.nbt-every-tick` | `data get|modify entity @e|@a …` or NBT in a selector (`nbt=`) in a function that runs every tick | Use a score or a tag instead |
| `perf.macro-every-tick` | a macro function (`$` lines) called every tick | Pass the values once, or use scores (verify at implementation: the spike measures what a macro costs) |
| `perf.long-tick` | a tick function whose worst case runs more than 1,000 commands | See its biggest lines |
| `perf.over-limit` | a call that can run more than `max_command_sequence_length` commands (the game stops it) | Split it |
| `perf.load-heavy` | a load function that does `perf.big-fill` work or forceloads many chunks | Do it once, on a player's action |

Limits come from the target's `GameRuleFacts.defaults`; no number of the game is typed in the app. Each finding names its line and opens it in the Function editor.

### D4. Running it (Try it's engine)

**Run it for ten seconds** runs the mod's load functions, then 200 ticks of its tick functions and schedules, in Try it's engine in the live views worker, on a scenario the user picks: **An empty world**, **A busy world** (40 mobs of the mod's own and Minecraft's kinds around the player, verify at implementation against the preview's mob limits) and **My Try it area as it is**. A meter (a hook in `@msm/sim`'s function runner, off unless asked) counts per function and per tick: commands run, entities each selector looked at, blocks changed, functions scheduled, the deepest call; and the ticks that reached the game's `max_command_sequence_length`. For the measuring run only, the preview's own cap of 10,000 commands a tick is raised to the game's rule (still bounded by a time limit of 5 seconds a run in the worker). Commands the preview does not run are counted from their line alone and named "counted, not run".

### D5. Plain words and levels

Each function and the whole mod get a level, **Light**, **Busy** or **Heavy**, from the counts (commands a tick, entity looks a tick, blocks a tick), by MSM's rule of thumb in `perf/levels.ts`, calibrated once by the spike's measurements in the real game (B1288) and said as a rule of thumb: "MSM's estimate from running your functions in the preview. Measure in Minecraft for real times." The preview never claims milliseconds. The page lists **What runs every tick**, **The heaviest** (by commands and by entity looks, with their lines), **Findings** with suggestions, and a small chart of commands per tick over the ten seconds.

### D6. Fix it, only where safe

Three findings get **Fix it**, each one undo step in the Function editor's file: `perf.all-entities` on a line whose function already names one kind elsewhere (**Add type=<kind>**, offered with the kind named); `perf.schedule-every-tick` (move the function into `#minecraft:tick`); `perf.long-tick` and `perf.execute-as-all` (**Run it every second instead**: the line's work moved into a new function run by `schedule` every 20 ticks, the tick function keeping a counter, shown before it is applied). Everything else is a suggestion in words. Rules' generated functions are never edited: their finding points to the rule in the Rule book.

### D7. Measure in the game

**Measure in Minecraft** (on the page, when Play is set up) asks the running game through Play's dev mode (a new dev request `measure`, integrated server only, the project's own namespaces only, answered in `<gameDir>/msm-dev/measure.json` and read by main like `biome-lists.json`):

- the server's tick times for 10 seconds with the mod as it is (mean and slowest, in milliseconds), and the same with the mod's tick functions paused for 10 seconds where the game allows it (verify at implementation: the spike finds the clean way, such as `/tick freeze` excluded and the function tag swapped through the runtime's overlay), so the page can say "Your tick functions take about 1.8 ms of each tick (50 ms is the limit before the game slows)";
- per function, where the game's profiler names functions (`/perf`, verify at implementation), its share of the tick;
- for one function the user picks, `/debug function`'s trace of the commands it ran (verify at implementation: where the game writes it), shown as a count by line.

Without Play set up, or on a target where the spike finds a command missing, the page shows the commands to type in the game and where their files appear, in words. The runtime's new class sits beside `DevFunctions` in `runtime/dev/`, with a seam only if the two targets differ.

### D8. Live view (ADR 0119 D1)

The line under each function and the findings follow edits: the reading (D3) within 300 ms after the session's lowering debounce, in the live views worker's lane `perf`, cancelled by a newer edit. The run (D4) is on the press, and re-runs by itself 1 s after an edit while the page is open with **Keep it up to date** on (on by default for mods with fewer than 200 functions). Functions have a live view already (their marks); this adds a part, not a new kind.

### D9. Things to fix

Findings at level Heavy, and every `perf.over-limit` and `perf.recursion`, become warnings `perf.<id>` with the function's name and the line, worded in a lazy `session/plain-problems-perf.ts` merged as the client words are. They never block an export or Play.

### D10. Honest limits

The preview is MSM's interpretation of the game: it counts what it runs, estimates the rest from the line, and never says milliseconds. Command blocks and redstone clocks are outside this check (reserve B1298); Paper servers' timings are outside it (reserve B1297). The page says both.

### D11. No plugin API change; one runtime request

The findings, meter and levels live in `@msm/sim` (pure) and the app. The runtime gains the dev request `measure` (Gradle, both targets; ADR 0084 D4's rules: dev mode only, never a dedicated server). No `TargetFacts` member: the limits are `GameRuleFacts.defaults`, and whether a target has the measuring commands is read from `commands.vanillaNames` and the vendored command tree.

### D12. Findable and explained

Search finds **Will it slow the game?** ("lag", "performance", "is my data pack slow", "tick function", "what runs every tick", "measure lag"); the AI helper gets the words and one read-only tool, `performance_check` (the findings and levels of the open mod, with lines; never runs the game), fitted into 110,300 characters by rewording. The guide gains `performance.md`.

### D13. Budgets

- **First paint:** at most +800 bytes (the palette lines and the lazy opener; the Function editor's line is in its lazy chunk). Stop line 5,767,168.
- **Renderer (lazy only):** at most +25 KB (see ADR 0152 D17 for the shared arithmetic). Stop line 22,858,956.
- **`app.asar`:** at most +35 KB (the renderer's chunks, `@msm/sim`'s `perf/` in the worker chunk, main's reader of `measure.json`). Stop line 34,603,008.
- **Time:** the reading of 500 functions within 300 ms in the worker; ten seconds of a busy world within 5 s (B1289 and B1290 measure; a miss is a finding).
- **The AI prompt:** 110,300 characters, by rewording.

### Vetoable defaults

1. Findings are warnings, never errors; nothing is blocked (D9).
2. Levels are MSM's rule of thumb from the preview, never milliseconds; real times come only from Measure in Minecraft (D5, D7).
3. **Fix it** only for the three safe rewrites; everything else is advice (D6).
4. The run re-runs by itself while the page is open, for mods with fewer than 200 functions (D8).
5. A busy world for the run means 40 mobs around the player (D4).

## Consequences

- A maker sees, before players do, which functions run every tick and which are heavy, why, and what to change, and can check it in the real game in one press.
- `@msm/sim` gains a meter and a reader of costs; the function runner carries one hook, off by default.
- The runtime gains one dev request; nothing changes on a dedicated server.
- Left for later: Paper servers' timings (reserve B1297), command blocks and redstone clocks (reserve B1298), more automatic rewrites and an AI helper tool that proposes them (reserve B1299).


## Close (B1296)

Closed by the orchestrator on 2026-12-12 at `795db90f`, docs only. Waves F0 to F4 ran on 2026-12-10 and 2026-12-11 beside the other open plans; the files shared with them (`functions.ts`, `vanilla.ts` and `src/index.ts` of `@msm/sim`, the live views worker and client, `whats-in-mod/parts/`, `plain-problems.ts`, `App.tsx`, `built-in-commands.ts`, `play.ts`, `ipc.ts` and the contract, the runtime's `dev/` folders, the specs, the golden queries, the prompt, `CHANGELOG.md`) were held in turn as the plan's section 4 said, and B1294 freed `ipc-channels.ts` for Project history's File > History… (`a93fa963`). The reserves **B1297** to **B1299** were not run.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `6afc8333` | This ADR proposed with ADRs 0152 and 0153, the plan, ROADMAP section, HANDOFF state line |
| B1289 | F0 | `dbd558de` | `@msm/sim` `perf/` (pure): `read.ts` (`readPerfFunctions`, `readPerfLine` through the engine's `compileLine`), `starters.ts` (`perfStarters`, `PerfRate`), `call-graph.ts` (`perfCallGraph`: rates by fixpoint, cycles with and without a condition, the worst case of one call), `findings.ts` (D3's eleven findings, `perfLimits` from `GameRuleFacts.defaults`, `readPerformance`); 40 cases |
| B1288 | F0 | `1d04a417` | The spike: `PerfProbeTest` in the parity mod (only with `MSM_PERF_PROBE=1` and its own filter), seam `PerfProbeCommands`, `docs/reference/spikes/b1288/` (`README.md` with S1 to S12 and the costs in units of one plain command, `measurements.json`, `collect.ts`); three runs on each version |
| B1290 | F1 | `16c499dd` | The meter and the levels: `CommandMeter` and `RunContext.meter` in `vanilla.ts`, `FunctionEngine.measureWith` in `functions.ts` (one `undefined` test with no meter), counting points for selectors, executes, NBT reads, blocks and schedules; `perf/meter.ts`, `run.ts` (`measureRun` on a small host of its own), `scenarios.ts`, `levels.ts` from B1288's units; 19 cases |
| B1293 | F2 | `159024e3` | The runtime's `measure` request: `runtime/dev/DevMeasure.java` (tick times with and without the project's tick functions, a `/debug function` trace counted by command, `<gameDir>/msm-dev/measure.json` format 1), seam `dev/FunctionTags`, the dev client's dispatch, `MsmDevMeasureGameTest` (974 required GameTests a version), `docs/reference/dev-measure-format.md` |
| (fix) | | `bcc84388` | `DevMeasureTest` reads the format document with LF line ends, so a Windows checkout's CRLF no longer hides its example (F10) |
| B1292 | F2 | `b60b30b5` | Things to fix: `session/perf-checks.ts` (Heavy findings, every over-limit and loop as warnings, a Rules function pointing to its rule book), the lazy words `plain-problems-perf.ts`; `liveviews/perf/fix-it.ts` (the three rewrites worked out first, applied as one undo step) |
| B1291 | F2 | `ddaacb97` | The page **Will it slow the game?**, the Function editor's **How heavy it is**, What this mod does' part (`perf.part.tsx`, order 35), the worker's lanes `perf` and `perf:run`, `session/perf-doors.tsx` registering the findings source, palette `performanceCheck` and `runPerformanceCheck` |
| B1294 | F3 | `fda15870` | **Measure in Minecraft**: main's `platform/measure-results.ts` (the request and the reader), `play.ts` `measure` and `measureResult`, channels `msm:v1:play:measure` and `play:measureResult`, `liveviews/perf/MeasureInGame.tsx` (its own lazy chunk) |
| B1295 | F4 | `29419eae` | e2e `performance-path` (and the stub launcher's `measure` answer), guide `performance.md` and its pointers, D12's words with ten golden queries, the AI helper's words and the read-only `performance_check`, the changelog |
| (fix) | | `795db90f` | `app/test/ai-rules.test.ts` follows the AI prompt trim pass's wording (F11) |
| B1296 | F5 | this commit | This close |

### The spike's answers (B1288)

Measured on 26.3 and the 26.4 release, three runs each, on a GameTest server in a shared container; the times are that machine's, the ratios carry. The full answers, the run commands and every number are in [`docs/reference/spikes/b1288/README.md`](../reference/spikes/b1288/README.md).

- **S1** `/perf` profiles for 10 seconds into `debug/profiling/<time>-<world>-<version>.zip` and names each tick-tag function with its commands' counts, in shares only; a called function is counted under the tick function that started it. **It is not registered on an integrated server**, so Play's dev mode cannot use it (F2).
- **S2** `/debug function <id>` (level 3, on integrated servers) **runs the function again** and writes `debug/debug-trace-<time>.txt` with each command, message and result, indented by depth; two traces in one second share a file name (F3).
- **S3** `getTickTimesNanos()` holds the last 100 ticks; `/tick query` equals it to its 0.1 ms rounding.
- **S4** One plain command is 0.2 to 0.36 µs: about 3,000 a millisecond, 150,000 to 250,000 in the tick's 50 ms.
- **S5, S6** `execute as @e` grows with every entity and costs 44 times a typed selector at 1,000 entities; every-entity-against-every-entity grows with the square, while `distance=` keeps it near-linear.
- **S7** A changed block costs 8 to 21 units; `fill` of exactly 32,768 blocks succeeds (110 to 200 ms) and one layer more fails.
- **S8** A macro call is cheap (+0.35 to +0.6 units) unless its arguments are new each call (+6 to +10).
- **S9** Each function the tick tag runs gets its own 65,536 commands; at the limit that run stops silently with one INFO line and the next tick function still runs. The preview stopped at 10,000 for the whole tick; the measuring run now follows the game (D4 as built).
- **S10** An entity's NBT costs about ten times a score read (a player's 25 units); `nbt=` costs 4 to 7 units for each entity it checks.
- **S11** An overlay pack replacing `#minecraft:tick`, enabled by a reload, pauses the tick functions cleanly (about a second's hitch each way); `/tick freeze` stops everything and is not a way.
- **S12** Every answer is the same on 26.3 and 26.4 but for speeds within the machine's noise and the Java API (`getTag` an `Optional` on 26.4), which the seams `PerfProbeCommands` and `FunctionTags` cover.

### The levels' sources

`perf/levels.ts` counts a tick's work in units of one plain command, each weight naming its line of the spike's README: a command 1, a function call with its line about 1, a macro call +0.5 with recent arguments and +10 with new ones (eight kept), an entity a selector looks at 0.05 (only those of the kind `type=` names, and those within a `distance=` bound), an entity selected by `execute as|at` 0.5 with its commands, an NBT read 5 and a player's 25, a block changed 10. **Light** up to 1,500 units a tick (up to about 0.5 ms, 1 % of the tick), **Busy** to 15,000 (0.5 to 5 ms), **Heavy** above, or any run reaching `max_command_sequence_length` (a recursion at the limit took 13.5 to 17.6 ms a tick). B1289's reading thresholds fit: 1,000 commands starts Busy, 10,000 is inside it, a tenth of `max_block_modifications` every tick is Heavy. A function's level, and the mod's, is its worst tick's; the load is levelled apart.

### Each decision as built

- **D1 One check, in three places** as written, in four: the page (lazy, in the centre view; from What this mod does it opens over that page, so closing it comes back), **How heavy it is** under the Function editor (the level, how often it runs, the top finding with its suggestion, **See all**), the warnings in Things to fix, and What this mod does' part (`perf.part.tsx`). Reached from the palette (`performanceCheck`, `runPerformanceCheck`), search, the Function editor's line, a warning's line and What this mod does.
- **D2 What it reads** as written: the lowered files of the expanded project; starters through tags naming tags, advancements' rewards, enchantments' `run_function` effects (every tick under a `tick` component), dialogs' `run_command` actions and schedules; rates **every tick**, **often**, **once**, **nothing**. `perf/starters.ts` is the reader's own, beside B1249's graph in the live views worker (F8).
- **D3 Reading the lines** as written: the eleven findings with ids, lines, levels (Busy or Heavy) and suggestions, through the engine's `compileLine` (`lineSupport` for a macro line); thresholds are named constants calibrated by the spike. A big fill in a function run only at load is `perf.load-heavy` unless the game refuses it; `setblock` loops are left to the run. `data … entity @s` under `execute as @e|@a` counts as reading many entities. The "(verify at implementation)" on the macro's cost is settled by S8: the finding matters only when the arguments change.
- **D4 Running it** as written, with: the run on its own small host (the world, the block and mob catalogues, the player standing, predicates and tags; no redstone, light or sounds), never the user's area; the game's `max_command_sequence_length` per run of the tick tag, a schedule, the load tag or a typed line, as S9 found, and a run reaching it stops alone while the next tick function runs (Try it on the same files still stops at 10,000 a tick); a busy world is 40 mobs, half the project's kinds walking (at most the preview's 24) and the rest Minecraft's kept as things 2 to 8 blocks round the player, which settles D4's "(verify at implementation)"; lines only the game runs are counted from their line and named "counted, not run". The run's code is loaded by a dynamic import, but the bundler keeps it in the worker's entry (F5).
- **D5 Plain words and levels** as written; the page never says "ms" outside Measure in Minecraft (a test greps it). The chart is `TickChart.tsx`; the heaviest are listed by commands and by mobs and things looked at, with the limit's source and a run stopped by time named.
- **D6 Fix it** as written for the three findings, offered only on the project's own functions, on lines that still read as found, never on a macro line or after a `return`, each shown before it applies as one undo step through `applyChangeset`: **Add type=<kind>**; **Run it every tick instead** (a bare `schedule function … 1t` in a function that already runs every tick); **Run it every second instead**, built with a counter (`<ns>.every_second`, holder `#<function path>`) in the tick function calling `<function>_every_second`, which resets it, the scoreboard made in the mod's load function or a new `<ns>:load`, and offered only for functions directly in `#minecraft:tick` (a schedule loop would need a start of its own). Rules' functions point to their rule book.
- **D7 Measure in the game** as built in part: the request `measure` (`seconds` 5 to 30, `compareWithout`, `trace`) on Play's integrated server or a GameTest root only, the tick times as mean, 95th percentile and slowest with and without the project's tick functions (the overlay pack `msm_dev_measure_pause` of S11, listing every other pack's tick function, with `#minecraft:load` emptied while it is on), and one function's `/debug function` trace counted by line, asked first because it runs the function once more (F3). **Per-function shares are not measured** (F2): `/perf` is not on an integrated server, so `measure.json` carries the note `per-function`. The page measures for 10 seconds (F13). Without Play, the page names `/tick query`, `/debug function` and `/perf start` with where their files appear, each only where the target's command tree has it. The pause pack is deleted when the server stops and at the next dev-mode start if a crash left one; Export as a Map, Play without mods and Open this map leave one out (`DEV_MEASURE_PAUSE_PACK` in `@msm/interop`'s `fabric/dev-session.ts`, pinned to `DevMeasure.java`'s name by a test; F7, fixed by B1357).
- **D8 Live view** as written: the lane `perf` reads on every session pass, a newer pass cancelling the older; the Function editor's line followed the session's pass in 29.5 ms against 300 ms. **Keep it up to date** is on below 200 functions and runs again 1 s after a new reading. The lane lowers the whole mod after every pass while registered (F9).
- **D9 Things to fix** as written: Heavy findings and every `perf.over-limit` and `perf.recursion` as warnings with the finding's id as their code, on the function and its line; Busy findings never warnings. The findings come from a source the window registers (`setPerfFindingsSource`), so without a worker there are no performance warnings.
- **D10 Honest limits** as written: the page says what is not checked (command blocks, redstone clocks, Paper).
- **D11 No plugin API change; one runtime request** as written: no `TargetFacts` member; the limits from `GameRuleFacts.defaults`; the commands to type from the vendored command tree. The runtime's seam `FunctionTags` (`src/mc/26.3`, `src/mc/26.4`) is the one version difference (S12). `@msm/interop`'s `DevRequestAction` does not know `measure` (F6).
- **D12 Findable and explained** as written: ten golden queries ("lag", "laggy data pack", "is my data pack slow", "my mod lags", "data pack performance", "measure lag", "server tps", "heavy functions", "will it slow the game", "benchmark my functions"), each first; "tick function" and "what runs every tick" left to the tick templates and What this mod does, fairly. The AI helper's read-only `performance_check` (28 tools; the mod's level, what runs every tick, the heaviest and each finding with its line; never runs the game, never milliseconds) reads through a summary source the window registers beside Things to fix's; `PERFORMANCE_LABELS` and one app-map line, 107,622 to 107,820 characters of 110,400, with `ai-prompt-truth.performance.test.ts`. Guide `performance.md` with pointers from `try-it.md`, `live-views.md` and `rules.md`.
- **D13 Budgets**: below.

### Timings (ADR 0154 D13)

| What | Budget | Measured |
|---|---|---|
| The reading of 500 functions of 20 lines | 300 ms | 108 to 127 ms warm, 229 ms beside other tests, 150 to 320 ms cold (B1289) |
| Ten seconds of a busy world with a heavy made-up mod (402,000 commands) | 5 s | 1,418 to 1,483 ms (B1290) |
| The meter off | nothing measurable | 100 ticks of about 3,750 commands: base 416 to 460 ms, branch 421 to 442 ms, within the noise (B1290) |
| The Function editor's line after the session's pass | 300 ms | 29.5 ms (B1291) |
| A made-up tick function of 51 commands in the game | | a mean of 4.8 ms a tick with it, 2.3 to 2.8 ms without, on a busy GameTest server (B1293) |
| The e2e path | | about 30 s, four runs in a row (B1295) |

### Budgets (ADR 0154 D13)

Each brief measured from an empty `app/out` on its own base (the briefs' own numbers; none measured again at this close).

| Brief | First paint (share) | Renderer (share) | Notes |
|---|---|---|---|
| B1289 with B1290 | 0 (0) | in B1291's worker chunk (8 KB together) | `perf/` about 63 KB unminified; the run adds about 87 KB minified to whatever imports it (mostly the mobs' goals and the player controller; its own code about 11.5 KB) |
| B1292 | **about +360** (200) | 2,254 (2 KB) | `perf-checks` 1,295 and `plain-problems-perf` 959; `fix-it.ts` (about 4.7 KB) rides in the page's chunk |
| B1291 | **+1,225** (600) | **+153,793** (12 KB) | The live views worker's chunk +122,722 (the reading and the run's host, F5); the page 16,428, the line 983, the doors 5,264, the reading 2,037, the summary and words 7,993 |
| B1294 | 0 (0) | **about +6,250** (2 KB) | `MeasureInGame` 6,057 (the words, the trace by line, the commands to type) and about 200 in `perf-doors` |
| B1295 | **+1,022** (0) | **+4,191** (1 KB) | The palette words, the tool's handler and catalogue entry and the prompt line, in the first paint's `@msm/ai` chunk |
| **The batch** | **about +2,600** over D13's +800 (F4) | **about +166,500** over +25 KB (F4, F5) | `app.asar` not measured per brief; 35,566,871 at B1295 against D13's +35 KB |

At B1295 (`29419eae`, with every open plan's merged briefs): first paint 5,692,005 bytes (stop line 5,767,168); renderer 23,269,495 (stop line 23,907,532 since ADR 0126's second amendment of 2026-12-11, `2c5d1406`; the plan's 22,858,956 was the earlier one); `app.asar` 35,566,871 (stop line 36,700,160, raised the same day). AI prompt 107,820 of 110,400. Golden first rates unchanged (99.2 % and 98.9 % on each target, every new query first). e2e 94 spec files with `performance-path`; the whole suite 174 of 175 in 38.8 minutes (F12).

### Findings

- **F1 A busy run can read Light where the reading says Heavy.** B1295's busy world of 40 mobs runs the every-mob-against-every-mob line at about 344 looks a tick, Light, while the reading calls the same line Heavy (`perf.entities-squared`, which assumes many entities). The page shows both; the busy scenario may be too small to show what the reading warns of (a larger crowd, or the count the reading assumes, named on the run).
- **F2 No per-function shares from the game.** D7's second point is not built: `/perf` is registered on dedicated servers only (S1) and dev mode runs on Play's integrated server, so `measure.json` always carries the note `per-function`. Paper or a dedicated server (reserve B1297) is where shares could come from.
- **F3 `/debug function` runs the function again** (S2): its side effects happen. The page asks before counting ("Counting runs … once more"), and the runtime runs the trace after the tick functions are back, outside both readings.
- **F4 Budgets over D13.** First paint about +2,600 against +800 (B1291's commands, store, centre view and lazy imports; B1292's merge line and the session's lazy pass; B1295's words, handler and tool entry); renderer about +166,500 against +25 KB (F5, `MeasureInGame` 6 KB against 2 KB). All under the stop lines of the day.
- **F5 The run's code stays in the worker's entry.** `measureRun` is loaded by a dynamic import, but the live views worker already takes `@msm/sim` through its barrel, so the bundler keeps the run's host (catalogues, mobs, player) in the worker's entry chunk: the renderer +154 KB at B1291 (+122,722 in that chunk), and the run's own chunk is 178 bytes. Keeping it out needs `@msm/sim` marked free of side effects or a deep import.
- **F6 `measure` is not in `@msm/interop`'s `DevRequestAction`.** Not needed: `play.ts` reads the request's `seq` itself and every later request continues after it; the runtime answers a measure with no `handled.result` (the app's `status.json` parser knows only `started` there), and `measure.json`'s `seq` ties the file to the request. Teaching the parser would remove `play.ts`'s side path.
- **F7 Export as a Map does not leave out `msm_dev_measure_pause`.** The runtime deletes the pause pack when the server stops and at the next dev-mode start, but a crash between them leaves it in the world's `datapacks/`, and a map exported from that world would carry it. **Fixed by B1357** (`07f7014d`, 2026-12-12, in the plan `PLAN-follow-ups-2.md`, deleted at its close B1361): `@msm/interop`'s map plan (`world/map-export.ts`, `MAP_MEASURE_PAUSE_PACK_PATH`) leaves out `datapacks/msm_dev_measure_pause` as a folder or a `.zip` with the reason `dev-pack`, for Export as a Map, Play without mods and Open this map; `dev-measure-pause-pack.test.ts` reads the name from `DevMeasure.java`.
- **F8 Two readers of what starts a function.** `@msm/sim` `perf/starters.ts` (B1289) and the live views' `liveviews/functions/starters.ts` (ADR 0151's B1249) work out the same starters for different pages; one should go.
- **F9 The lane lowers the whole mod after every pass** while it is registered (for Things to fix's warnings), one more lowering an edit on a large mod.
- **F10 The 1.5.33 Windows build stopped on `DevMeasureTest`**, which read `dev-measure-format.md`'s example with a Windows checkout's CRLF line ends; fixed by `bcc84388` (the v1.5.33 tag has no release; 1.5.34 carried B1290 and B1293).
- **F11 `app/test/ai-rules.test.ts` broke on the AI prompt trim pass** `0be58abb` (its phrase for a creative tab's order was reworded), met by B1295 on its base and fixed in `795db90f`; not this batch's code.
- **F12 `home-gallery-path`'s 900 px layout check is flaky** (a row's left edge at 60 against the column's 67, once in the full suite, green alone): a race with the window's resize, being fixed at its cause separately; nothing of this batch is on Home.
- **F13 Measure in Minecraft is fixed at 10 seconds** on the page (the request takes 5 to 30) and waits 145 s, longer than the client's 140 s; no picker.
- **F14 Try it's own `fill` check types 32,768.** `vanilla.ts`'s `BLOCK_LIMIT` (older than this batch) equals both targets' measured `max_block_modifications`, but the reading and the run take the target's rule while Try it's refusal does not.
- **F15 The spike is switched by `MSM_PERF_PROBE=1`**, not the plan's `-PperfProbe` Gradle property (that needed `engine-mod/parity/build.gradle.kts`, outside B1288's files); run by `tools/run-fabric-server` with its own filter `msm_parity_tests:perf_probe_test_*`, which no CI step names, so the required GameTests are unchanged.

### Named follow-ups

In ROADMAP "Will it slow the game?": F1's busy scenario; F5's barrel or deep import; F6's `measure` in `DevRequestAction`; F7's pause pack left out of Export as a Map (done, B1357); F8's one reader of starters; F9's lowering shared with the session; F13's seconds; F14's limit from the target.

### Reserves not run

On the user's word (none given at the close): **B1297** Paper servers' timings on a local Paper server; **B1298** command blocks and redstone clocks counted per tick; **B1299** more rewrites, and the AI helper proposing a lighter function through the tray.

### Vetoable defaults as built

All five were built as written, none vetoed: (1) findings are warnings, never errors, and nothing is blocked; (2) Light, Busy and Heavy from the preview, never milliseconds, real times only from Measure in Minecraft; (3) **Fix it** only for the three safe rewrites (the third with a counter, D6 as built); (4) the run repeats while the page is open, for mods under 200 functions; (5) a busy world of 40 mobs (at most 24 of the project's walking, F1).

### The user's questions

The plan's five questions were never put to the user and are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 62). Built on their defaults (yes to each).

### From the plan

The plan (`docs/PLAN-datapack-performance.md`, deleted at this close) held the facts P1 to P9, the questions S1 to S12 for the spike, the five questions for the user, the rules, the waves and owners and the briefs; what lasts is here.

- **P1 to P9 as they ended.** P1: the function engine's cap of 10,000 a tick stays Try it's; the measuring run takes the game's rule per run. P2: the live views worker is still the only module that takes `@msm/sim`'s evaluators (the lanes `perf` and `perf:run` beside B1249's `function_graph`); the Function editor's line is in its lazy chunk. P3: ADR 0151's B1248 and B1249 merged first, and the page's part joined their glob. P4: the limits are `GameRuleFacts.defaults` on both targets. P5: the measuring commands are read from the vendored command tree. P6: dev mode gained `DevMeasure` beside `DevFunctions`, `DevBiomeLists` and B1251's `DevRegistered`; main's reader follows `worldgen-biome-lists.ts`. P7: the warnings' words are lazy, merged as the client's and Minecraft's are. P8: `performance_check` sits after `whats_in_mod`. P9: the budgets above.
- **Rules that worked:** the meter off by default, proven by a meter given and taken away hearing nothing and changing no outcome, and by the sim parity and Try it suites unchanged; no "ms" outside Measure in Minecraft, by a test; tests on MSM's own made-up functions only; one undo step for each Fix it; dev mode only for `measure`, proven by `MsmDevMeasureGameTest`'s refusals; the clean room of the spike (public methods, the game's own command answers and files, `javap` without `-c`, no game file committed).
- **Notes from implementation:** the game's limits were already measured facts, so no number was typed in the reading or the run (F14 is Try it's older check); the levels are a rule of thumb calibrated once in the game and said as one; an integrated server lacks `/perf`, which only the spike could have found (F2).

## Status

**Accepted with findings at close B1296 (2026-12-12)**: briefs B1288 to B1295; reserves B1297 to B1299 not run, on the user's word; findings F1 to F15, the spike's answers, the levels' sources and each decision as built in "Close (B1296)" above. DESIGN section 30 "Will it slow the game?". The plan `PLAN-datapack-performance.md` is deleted; its facts, rules and notes are above. Released in part: the spike and the reading (B1288, B1289) are in 1.5.32's build (published) with no door; the meter and the runtime's `measure` (B1290, B1293) in 1.5.33's tag (no release) and 1.5.34 (published), with no door; Things to fix's checks and Fix it (B1292) in 1.5.34, inert until B1291 registered their source; the page, the Function editor's line, What this mod does' part, the warnings, Fix it and Measure in Minecraft (B1291, B1292, B1294) in 1.5.35 (cut); the e2e, the guide, the search words, the AI helper's words and `performance_check` (B1295) ship in the next version.

**F7 closed at B1361 (2026-12-15)**: fixed by B1357 (`07f7014d`) in the plan `PLAN-follow-ups-2.md` (deleted; its table in [ADR 0151](0151-bring-in-a-pack-or-mod.md)'s "Close of the follow-ups (B1361)"); D7's last sentence and DESIGN section 30 say so. In 1.5.37.

Earlier: **Proposed (2026-12-10).** Waves F0 to F5 went ahead on the user's request of 2026-12-10 ("do all") and the standing words; the vetoable defaults were asked at the close with the checks.
