# ADR 0154: Will it slow the game?: the project's functions read and run in Try it's engine, what runs every tick and what is heavy shown in plain words with suggestions, and a route to measure in the real game

Drafted by the orchestrator on 2026-12-10, beside [ADR 0152](0152-publish-to-modrinth.md) and [ADR 0153](0153-project-history.md), while the plans of ADRs 0149, 0150 and 0151 are open and another planner plans [ADR 0155](0155-export-to-bedrock.md) (Export to Bedrock). The user asked the same day to "do all" of a list that included a data pack performance check. The plan is [`docs/PLAN-datapack-performance.md`](../PLAN-datapack-performance.md) (briefs B1288 to B1296; reserves B1297 to B1299).

**Status: Proposed (2026-12-10).**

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

## Status

Proposed (2026-12-10). Waves F0 to F5 go ahead on the user's request of 2026-12-10 ("do all") and the standing words; the vetoable defaults are asked at the close with the checks. DESIGN gets its own section at the close (the next free number).
