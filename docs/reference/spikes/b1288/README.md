# B1288 spike: what a data pack's functions cost in the game

Measured 2026-12-11 on Minecraft 26.3 and the 26.4 release (Fabric loader 0.20.1, Fabric API 0.165.2+26.3 and 0.169.3+26.4), three runs each, on a production GameTest server started by `tools/run-fabric-server`. The questions are S1 to S12 of `docs/PLAN-datapack-performance.md` (deleted at its close B1296, folded into [ADR 0154](../../../adr/0154-datapack-performance-check.md)'s "Close (B1296)", where the answers are summed up). The answers feed B1290 (the levels) and B1293 (Measure in Minecraft).

**The machine.** This session's container (4 cores of an Intel Xeon at 2.10 GHz, JDK 25.0.5.1, 15 GB shared with other workers), not CI's runner: the times below are this machine's, and noisy (other builds ran beside it). The **ratios** are what carries to another machine, so every cost is also given in units of one plain command. Each function was called 20 times untimed, then 30 times timed; a reading is the lower quartile of the 30 (the median is in `measurements.json` too), and the value given is the median over the three runs. Tick times are read over 300 ticks.

**Clean room.** The game was observed only through its public methods (`MinecraftServer.getTickTimesNanos`, `getAverageTickTimeNanos`, `getFunctions().getTag`, the scoreboard, the command tree) and the answers and files its own commands write; signatures were read with `javap` without `-c`. Every function is MSM's own, written by the probe into a data pack at run time. Nothing of the game is committed: `measurements.json` holds times, counts and results only.

## How to run it

The probe is `engine-mod/parity/src/main/java/dev/mcsupermods/parity/PerfProbeTest.java` (version seam `PerfProbeCommands` in `engine-mod/parity/src/mc/<mc>/`). It measures only when `MSM_PERF_PROBE=1` is set and only under its own filter, which no CI step names; without the variable it passes at once. From the repository root, with JDK 25 as `JAVA_HOME`:

```sh
cd engine-mod && ./gradlew -p parity build blockStateSweepFixtureJar [-Pmc=26.4] && cd ..
MSM_PERF_PROBE=1 node tools/run-fabric-server/index.ts \
  --jar engine-mod/parity/build/block-state-sweep-fixture/msm_block_state_sweep_fixture-0.0.0+mc26.3.jar --no-runtime \
  --gametest engine-mod/parity/build/libs/msm_parity_tests-0.0.0+mc26.3.jar \
  --gametest-filter 'msm_parity_tests:perf_probe_test_*' \
  --minecraft 26.3 --loader 0.20.1 --fabric-api 0.165.2+26.3 --work <dir>
node docs/reference/spikes/b1288/collect.ts mc-26.3=<dir>/logs/latest.log [mc-26.3=<another run>] mc-26.4=<dir for 26.4>/logs/latest.log
```

For 26.4 use the `mc26.4` jars and `--minecraft 26.4 --fabric-api 0.169.3+26.4` (the versions are those of `engine-mod/versions/<mc>.properties`). The empty `msm_block_state_sweep_fixture` jar is only the mod under test the tool asks for. A run takes about two minutes. `collect.ts` turns the `[msm_perf_probe] <key> = <value>` log lines into `measurements.json` (`median` over the runs, then each run) and prints the `note` lines (the game's answers in words) for this README.

## One line per answer

| | Answer |
|---|---|
| S1 | `/perf start` (owners, level 4, as the command tree requires; run as an owner) profiles for 10 seconds or until `/perf stop`; the stop's answer comes a moment later: "Stopped performance profiling after *s* second(s) and *n* tick(s)" and "Created debug report in *name*.zip". The zip is `debug/profiling/<yyyy-mm-dd_hh_mm_ss>-<world name>-<version>.zip` in the server's folder (33 to 36 KB, about 40 files). Its `server/profiling.txt` has "Time span: *ms*" and "Tick span: *ticks*" and a tree whose lines read `[depth] name(count/…) - <% of parent>/<% of total>`. **It names functions**: every function the tick tag runs is a line `function <id>` under `tick > commandFunctions > minecraft:tick`, and under it each command text with how many times it ran (`scoreboard players add #c msm_perf 1(1010000/10000)`, ten thousand a tick). A function called by another is **not** a line of its own: its commands are counted under the tick function that started it, and the call is a `prepare <line>` entry. **Shares only, no milliseconds per function** (a share times the time span over the tick span gives them). Slow ticks get their own tree in `server/deviations/ticktime/<tick>@<time>.txt`. **`/perf` is not registered on an integrated server** (single player or a LAN host): it is in the `DEDICATED` and `ALL` command sets only. |
| S2 | `/debug function <id or #tag>` needs admins (level 3; at level 2 it is "Unknown or incomplete command"). It **runs the function** (its scores changed: the side effects happen) and writes `debug/debug-trace-<yyyy-mm-dd_hh.mm.ss>.txt` in the server's folder, answering "Traced *n* command(s) from function '*id*' to output file *name*" (for a tag, "from *k* functions"). The file lists each function (`[F] <id> size=<lines>`), each command run (`[C] <command>`), its message (`[M] …`) and result (`[R = n] …`), indented by depth. Two traces in the same second write the same file name: the later replaces the earlier. `/debug start` and `/debug stop` write no file; the stop answers only the ticks per second. `/debug` is on integrated servers. |
| S3 | `MinecraftServer.getTickTimesNanos()` (public) holds the last **100** ticks' work times in nanoseconds; `getAverageTickTimeNanos()` is their mean. `/tick query` (admins; on integrated servers) reads the same window: "Average time per tick: *x*ms (Target: 50.0ms)" and "Percentiles: P50 P95 P99. Sample: 100"; in 120 of 120 comparisons it equalled the methods to its 0.1 ms rounding (its P99 of 100 samples is the slowest tick). A window longer than 100 ticks needs the array read every 100 ticks. |
| S4 | 1,000 plain commands (`scoreboard players add`) in a tick function: **0.18 to 0.21 ms a tick** on 26.3 and **0.19 ms** on 26.4 (the lower quartile of 300 ticks with 1,000 and with 10,000 such commands, less the idle tick). Timed alone (one `function` call): 0.36 ms (26.3), 0.30 ms (26.4). So one plain command is **0.2 to 0.36 µs**: about 3,000 to 5,000 a millisecond, 150,000 to 250,000 in the tick's 50 ms. |
| S5 | `execute as @e run <plain>` grows with every entity; `@e[type=<kind>]` looks only at that kind. Per line, with 0, 100 and 1,000 markers: `execute as @e run …` 0.9, 20.6 and 162 µs (26.3; 26.4 the same from 100 on); `execute as @e[type=minecraft:pig] run …` (no pig among them) 0.9, 2.5 and 3.7 µs. At 1,000 entities the unfiltered line costs **44 times** the typed one. Each entity `execute as` selects costs **0.44 to 0.54 units** with its one command; an entity a selector merely looks at (`@e[tag=…]` that matches none) **0.035 to 0.075 units**; one of another kind under `type=`, about 0.01 (effectively free). |
| S6 | `execute as @e at @s if entity @e[distance=..3]` (each marker had 5 to 8 others within 3 blocks): 103, 87 and 173 µs a line at 50, 100 and 200 entities on 26.3 (112, 81 and 176 on 26.4): it grows **with the count, not its square** (about 0.9 µs, 2.4 to 3 units, per entity), since the game looks only nearby. The same against every entity (`if entity @e[tag=…]` matching none): 138, 158 and 839 µs a line (102, 182 and 520 on 26.4): **with the square**, 0.013 to 0.021 µs (0.04 to 0.06 units) a pair. At 200 entities the every-against-every line costs **3 to 5 times** the near one (1 to 2 times at 50 and 100), and the gap grows with the count. One such line at 200 entities every tick: 0.5 to 0.8 ms a tick. |
| S7 | Per 10,000 blocks: `fill` air into stone **34 ms** (26.3) and **48 ms** (26.4), stone into air 45 and 61 ms; `clone` 29 and 38 ms; `setblock` lines 1.4 to 2.5 µs a block. A changed block costs **8 to 21 units** (light work after the command is not counted). `fill` of exactly 32,768 blocks (`max_block_modifications`) succeeds ("Successfully filled 32768 block(s)", about 110 to 200 ms); one layer more (33,024) **fails** with "Too many blocks in the specified area (maximum 32768, but specified 33024)" and a failed result. |
| S8 | A call of a one-line function costs 0.7 to 0.8 units with its line. A macro function's call costs **0.35 to 0.6 units more** when its arguments repeat (the same set, or eight sets in turn: the game keeps recent instantiations), but **6 to 10 units more** (lower quartile; 18 to 36 at the median) when each call brings new arguments, as the macro's lines are read again each time. |
| S9 | Each function the tick tag runs and each command from the console get their own **65,536 commands** (scheduled runs were not measured) (`max_command_sequence_length`), counting every command, the `function` call itself included (with the rule at 1,000, a 1,000-line function ran 999 lines). A function that calls itself runs 32,768 deep (two commands a level), then the game **stops that run silently**: the rest of that function does not run, the caller sees only "Running function …", and the log gets one INFO line "Command execution stopped due to limit (executed 65536 commands)" each time (each tick, in a tick function). **The next function of the tick tag still runs.** Such a tick function took **13.5 to 17.6 ms a tick** (the median; 0.2 to 0.26 µs a command). The preview differs: Try it stops after **10,000 commands a tick for all functions together**, with one line, and the rest of that tick's run does not happen. |
| S10 | `data get entity @a[limit=1]` on a player: **9.1 to 9.2 µs** (25 to 31 units), with a path (`Health`) 6.8 to 8.5 µs (23 units: the whole player is read either way); `scoreboard players get @a[limit=1] …` 0.8 to 0.9 µs (2.5 to 2.7 units, the selector included): **about 10 times** cheaper. On a marker: `data get entity` 5 to 6.5 units against 0.65 to 1.2 for a score. An `nbt=` test in a selector costs **4 to 7 units for each entity it checks** (markers, the smallest entities; 100 to 150 times a tag test). |
| S11 | **An overlay data pack whose `#minecraft:tick` is `{"replace": true, "values": []}`, enabled by a reload, pauses the tick functions cleanly**: the tag was empty and the scores stood still for 120 ticks; disabling it gave both functions back. Each reload took **1.0 to 1.2 s** (the first enabling of the probe's own pack 2.5 to 5.7 s), a hitch on both sides of the pause. `replace` also drops other packs' tick functions; to keep them the overlay lists every member but the project's, read from `ServerFunctionManager.getTag(minecraft:tick)` (ids in order). **`/tick freeze` is not a way**: it stops the tick functions, but also everything else (entities, and the GameTest runner did not tick at all while frozen), so it measures nothing of the functions alone. |
| S12 | **Every answer is the same on 26.3 and 26.4**: the commands' words, the files and their formats, which command sets hold `/perf`, `/debug`, `/tick` and `/jfr`, the limits (65,536, 65,536, 32,768), the stop at the limit and the pause. Differences: on 26.4 `fill` and `clone` putting stone where air was measured 1.3 to 1.4 times slower and `nbt=` up to 1.6 times, the rest within this machine's noise (some readings were faster on 26.4); a command run from Java with `performPrefixedCommand` costs about 21 µs more on 26.4 (a one-line function called that way: 2 µs on 26.3, 24 µs on 26.4), which touches a runtime's own commands, not the lines of functions; and the Java API differs (the command tree is built by `Commands.registerVanillaCommands` on 26.4, and `getTag` returns an `Optional` there), which the probe's seam covers and B1293 will need too. |

## Costs in units of one plain command

One unit is one `scoreboard players add #c <objective> 1` line in a function: 0.36 µs on 26.3 and 0.30 µs on 26.4 timed alone, 0.18 to 0.26 µs inside a tick function on both. Per-entity values are read at 200 and 1,000 entities (the smaller counts were still warming the game's code up).

| Work | 26.3 | 26.4 |
|---|---|---|
| A plain command | 1 | 1 |
| A call of a one-line function, with its line | 0.7 | 0.8 |
| A macro call, arguments seen recently (extra over a plain call) | +0.4 | +0.35 to +0.6 |
| A macro call, new arguments each time (extra) | +6 (median +18) | +10 (median +36) |
| An entity looked at by a selector (`@e[tag=…]`, no `type=`) | 0.035 to 0.07 | 0.04 to 0.075 |
| An entity of another kind under `type=` | about 0.01 | about 0.01 |
| An entity selected by `execute as`, with one command run as it | 0.44 to 0.47 | 0.54 |
| An outer entity of `execute as @e at @s if entity @e[distance=..3]` | 2.4 | 2.7 to 3.0 |
| A pair of every-against-every (`execute as @e at @s if entity @e[tag=…]`) | 0.04 to 0.06 | 0.04 to 0.06 |
| An entity checked by `nbt=` (marker) | 4 to 4.5 | 5 to 7 |
| `data get entity` of a marker / its score | 5 / 0.65 | 6.5 / 1.2 |
| `data get entity @a[limit=1]` (whole, with a path) / its score | 25, 23 / 2.5 | 31, 23 / 2.7 |
| A block changed by `fill` (into stone, into air) | 9, 12 | 16, 21 |
| A block changed by `clone` | 8 | 13 |
| A block changed by a `setblock` line (stone, air) | 4, 7 | 6, 7 |

## What B1290's levels should be

MSM's rule of thumb, from the table: count a tick's work in units (a plain command 1; a function call 1 with its line; a macro call +0.5 when its arguments repeat, +10 when they are new; each entity a selector looks at 0.05, or only those of the kind under `type=`; each entity run by `execute as` or `at` 0.5 plus its commands; each entity an `nbt=` test checks 5, and 25 for a player; a `data get` or `data modify` of an entity 5, a player's 25; each block changed 10). One millisecond is about 3,000 units on this machine (a unit 0.2 to 0.36 µs), and the game's tick has 50 ms.

| Level | Units a tick | About | Why |
|---|---|---|---|
| **Light** | up to 1,500 | up to 0.5 ms, 1 % of the tick | Lost in the game's own work (an idle test server ticks in 0.3 ms at the median). |
| **Busy** | 1,500 to 15,000 | 0.5 to 5 ms, 1 to 10 % | Noticeable on a server with players; worth a look. |
| **Heavy** | over 15,000, or any tick reaching `max_command_sequence_length` | over 5 ms, 10 % of the tick | A recursion at the limit took 13.5 to 17.6 ms a tick; one full `fill` (32,768 blocks) 110 to 200 ms, two to four ticks' whole budget. |

B1289's thresholds fit: `PERF_LONG_TICK_COMMANDS` 1,000 (0.2 to 0.36 ms) is the start of Busy, `PERF_HEAVY_TICK_COMMANDS` 10,000 (2 to 3.6 ms) inside Busy, and `PERF_BIG_FILL_SHARE` 0.1 (3,277 blocks, about 33,000 units, 11 to 20 ms) Heavy when it runs every tick. `perf.macro-every-tick` matters only when the arguments change from call to call. `perf.entities-squared` matters most without a distance: with `distance=` the game looks only nearby.

## What B1293 (Measure in Minecraft) can rely on

- **Tick times:** `getTickTimesNanos()` and `getAverageTickTimeNanos()` are public on both targets and equal `/tick query`. The array holds 100 ticks: for 10 seconds (200 ticks) read it twice, 100 ticks apart.
- **With and without the tick functions:** the overlay pack replacing `#minecraft:tick`, enabled and disabled by a reload, works on both targets; list in it every member of the tick tag but the project's own (read by `getTag`, which needs a seam: a `List` on 26.3, an `Optional` on 26.4), and say that the reload pauses the game about a second each way. `/tick freeze` cannot replace it.
- **Per function:** `/perf` is **not on the integrated server** that Play's dev mode runs on, so its per-function shares are not available there; on a dedicated server it names only the tick tag's own functions, in shares. `/debug function` is on the integrated server (level 3) and gives a command count by line, but it **runs the function once more** (its side effects happen), so the page must say so before the user picks one; and two traces in one second share a file name.
- **Where files go:** `debug/` in the server's folder (on the GameTest server, its working folder; for the integrated server, the game folder is the expected place, verify at implementation).
- **The limit:** a stopped run shows only in the log (one INFO line each time), not in chat: the runtime can count the ticks that reached it only by counting commands itself or reading the log.

## Limits of this spike

- The test server ticks as fast as it can (50 to 300 ticks a second here), not 20; a tick's work time is what was read, so this does not change the times.
- Entities were markers (no AI, no physics, small NBT). Mobs and players make `nbt=` and `data` dearer (a player's `data get` is five times a marker's); selectors and `execute as` cost the same per entity.
- Light updates after `fill`, `clone` and `setblock` run later in the tick and are not in the block times.
- Schedules, advancements' rewards and command blocks were not measured (command blocks are reserve B1298).
- The machine was shared: medians moved up to 2 times between runs where another build ran; the lower quartiles moved less (up to 1.5 times). The ratios held within that.

## Evidence

`measurements.json`, keyed `mc-26.3` and `mc-26.4`, each with `median` (over the three runs) and `runs`. The keys:

- `commands.<all|dedicated|integrated|server>.<perf|debug|tick|jfr>` 1 when the command set registers it (S1, S2, S3).
- `rule.*` the three limits as the game reports them.
- `s.n<count>.<function>.<median_us|q1_us|min_us|adds>`: each function of the probe timed at that entity count (`adds` the score added a call, proving the lines ran); `near_pairs.count` the pairs within 3 blocks. The functions: `plain_<n>` (S4), `call_plain_1000`, `call_macro_same_1000`, `call_macro_vary_8`, `call_macro_vary_1000` (S8), `fill_stone`, `fill_air`, `clone_10k`, `clear_clone`, `setblock_1000`, `setblock_1000_air` with their `result` (S7), `sel_*` (S5), `near_if`, `all_if_none` (S6), `nbt_selector`, `tag_selector`, `data_marker_100`, `score_marker_100` (S10).
- `tick.<idle|plain_1000|plain_10000>.*`, `s9.tick.*`, `s11.paused.*`: tick times (`windows.*` over 300 ticks; the rest over the last 100 with `tick_query.ms0` to `ms4`: the average, the target, P50, P95, P99 as `/tick query` printed them).
- `s1.*`: the profile's files (`time_span`, `tick_span`, `naming_lines`); `s2.*`: `/debug function` by permission (`result` -1 is a failure, `adds` the function's lines that ran), the trace file's lines; `s7.limit.*`, `s9.direct.*`, `s9.lowered.*`, `s9.tick.*` (`depth` the recursion's depth, `after_runs` the next tick function's runs, `main_finished` unchanged when the rest of the stopped function did not run); `s10.*`; `s11.*` (the reloads' milliseconds, the tag's size, `adds` while paused, `freeze.callbacks` the GameTest ticks while frozen).
