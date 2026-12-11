# The dev request `measure` and `measure.json` (format 1)

ADR 0154 D7, B1293 (the runtime's side). The app's side, **Measure in Minecraft**, is B1294: it writes the request, waits for the answer in `status.json` and reads `measure.json` (`app/src/main/platform/measure-results.ts`, read as `worldgen-biome-lists.ts` reads `biome-lists.json`). The runtime's code is `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/DevMeasure.java`; the request is parsed in `runtime/client/dev/DevClientFiles.java` and handed to the server in `DevClient.java`. What the game allows is the spike B1288's ([`spikes/b1288/README.md`](spikes/b1288/README.md), S1 to S3, S11, S12).

## Where it runs

Only in Play's dev mode: the integrated server of a client whose `<gameDir>/msm-dev/dev.json` is valid (ADR 0084 D4), or a GameTest run. Never on a dedicated server: the runtime refuses there even if a request reached it. One measure at a time. Only the project's own namespaces (`dev.json`'s `namespaces`) are paused or traced.

## The request

`<gameDir>/msm-dev/request.json`, written atomically as every other dev request (`@msm/interop` `fabric/dev-session.ts`), sorted keys, `seq` one more than any written or handled:

```json
{
  "action": "measure",
  "assets": false,
  "changes": 0,
  "compareWithout": true,
  "format": 1,
  "seconds": 10,
  "seq": 12,
  "trace": "ruby:heavy"
}
```

| Key | Value |
|---|---|
| `action` | `"measure"` |
| `assets`, `changes` | `false` and `0`, as every request carries them (required by the parser) |
| `seconds` | a whole number; the runtime measures only **5 to 30** and refuses any other with a plain line. Each reading lasts `seconds` times 20 ticks. |
| `compareWithout` | `true` to read the ticks a second time with the project's tick functions paused |
| `trace` | optional (absent or `null` for none): one of the project's functions, `<namespace>:<path>`, traced with `/debug function` after the readings. **Tracing runs the function once more** (its side effects happen), so the page asks before it sends one. |

A request whose keys are missing or of the wrong type is ignored (as every dev request), so the app's request must be exactly this shape.

## The answer in `status.json`

The dev client handles the request **when the measure is over** (a 10-second measure with `compareWithout` takes about 22 to 25 seconds: two readings, a settle of 20 ticks and two reloads of about a second each). While it runs, the client handles no other request (a reload, reopen or quit waits).

- Measured: `handled` is `{"ok": true, "seq": <seq>}` with **no `result`** (the app's parser accepts only `started` there today), and `measure.json` holds the same `seq`.
- Refused or stopped: `handled` is `{"message": "<plain line>", "ok": false, "seq": <seq>}`, and `measure.json` is not written (a file there is an earlier measure's; check its `seq`).

The plain lines the runtime gives (shown as they are):

| When | Line |
|---|---|
| No world open | No world is open, so nothing was measured. |
| Not opened by Play | This world was not opened by MCSuperMods' Play, so nothing was measured. |
| A dedicated server | MCSuperMods measures only in a world opened by Play, not on a server. |
| Another measure running | A measure is already under way; wait for it to finish. |
| `/tick freeze` on | The game's ticks are frozen, so nothing can be measured. Type /tick unfreeze first. |
| `seconds` outside 5 to 30 | A measure lasts 5 to 30 seconds. |
| `trace` of another namespace | MCSuperMods only traces your project's own functions, and `<id>` is not one. |
| `trace` not loaded | This world does not have the function `<id>` yet. Press Reload, then try again. |
| The world closed | The world closed before the measure finished. |
| The client's wait ran out | The measure did not finish in time. Keep the game running and not paused while it measures. |
| Anything else | The measure stopped; see the game log. / The measure could not be saved; see the game log. |

The client's wait is `(2 × seconds + 120) × 20` client ticks (`DevMeasure.clientTimeoutTicks`); when it runs out the server's measure is cancelled (the tick functions come back first). The app should wait at least that long, plus the client's poll, before it gives up.

**Paused game.** The readings count only ticks the server ran: while the game is paused (single player with its menu open, which also happens when the game's window loses focus with **Pause on lost focus** on, Minecraft's default) the measure waits. The page should tell the user to go back to the game; the game says in chat "MCSuperMods: measuring your mod for 10 seconds. Keep the game running and not paused until it says it is done." when it starts and "MCSuperMods: measured; the numbers are in MCSuperMods." when it is done.

## What the runtime does

1. **With the tick functions:** `seconds × 20` ticks, each tick's work time read from `MinecraftServer.getTickTimesNanos()` (the window `/tick query` reads, S3), one new slot a tick.
2. **Without them**, when `compareWithout` and the project has functions in `#minecraft:tick`: an overlay data pack `msm_dev_measure_pause` is written into the world's `datapacks/` and enabled with a reload, on top of every other pack. Its `#minecraft:tick` replaces the tag with every member but the project's (other data packs' and mods' tick functions keep running) and its `#minecraft:load` is empty. After 20 ticks the same count of ticks is read, then the pack is disabled with a second reload and deleted. `/tick freeze` is not used: it stops everything (S11). The project's load functions run once, at the second reload, as after Reload; scripts reload with the data packs. If the game stops during a measure, the pack is deleted when the server stops, and a pack left by a crash is taken out when Play next opens a world in dev mode. (B1294 or a later brief: **Export as a Map** could leave out a folder of that name, in case a crash left one in a test world opened without Play.)
3. **The trace**, when asked: `/debug function <id>` run as the server (S2), after the tick functions are back. The trace file Minecraft writes, `debug/debug-trace-<yyyy-mm-dd_hh.mm.ss>.txt` in the server's folder (the game folder for single player), is found by its time and read back as a count of each command by function; the file stays where Minecraft wrote it.
4. **Per function:** not measured. `/perf` names each tick function's share, but it is not on a single-player world's server (S1), so the file has a note instead.

## `measure.json`

`<gameDir>/msm-dev/measure.json`, written atomically (a `.tmp` file moved into place), UTF-8, sorted keys, 2-space indent, a final newline, at most **1 MB** (`DevMeasure.MAX_BYTES`; a trace that does not fit is left out with the note `trace-too-big`).

| Key | Value |
|---|---|
| `formatVersion` | `1` |
| `mcVersion` | the running game's version id (`WorldVersion.id()`); the reader checks it equals the target's |
| `seq` | the request's `seq` (a safe integer of 1 or more) |
| `seconds` | the request's `seconds` (5 to 30) |
| `tickRate` | ticks a second the world aims at (`/tick rate`; 20 normally) |
| `targetMs` | a tick's budget at that rate in milliseconds (50 normally): beyond it the game slows |
| `withFunctions` | the first reading (always present) |
| `withoutFunctions` | the second reading; **absent** when not asked, when the project has no tick functions, or when the pause failed (a note says which) |
| `tickFunctions` | the project's functions in `#minecraft:tick` as the game runs them (nested tags resolved, in order, at most 2,000); empty when none |
| `trace` | absent when not asked or not found (a note says which) |
| `notes` | what the measure could not do or wants said, in order: objects `{"id", "text"}` |

A reading (`withFunctions`, `withoutFunctions`):

| Key | Value |
|---|---|
| `ticks` | the ticks read (`seconds × 20`, give or take one) |
| `meanMs` | their mean work time in milliseconds, to a thousandth |
| `p95Ms` | the 95th percentile (nearest rank) |
| `slowestMs` | the slowest tick |

All four are finite numbers of 0 or more. The difference of the two means is what the project's tick functions cost a tick: "Your tick functions take about 1.8 ms of each tick (50 ms is the limit before the game slows)". It can come out slightly below zero on a light mod (the game's own work varies from second to second); the page should then say the functions cost too little to measure.

`trace`:

| Key | Value |
|---|---|
| `function` | the function traced |
| `file` | the trace file, relative to the folder holding `debug/` (the game folder), with `/` |
| `commands` | every command the trace ran, counted |
| `functions` | each function in the order first seen: `{"calls", "commands", "id"}`; `calls` how often it was called (0 for the traced one when the file names no function), `commands` its commands in the order first run, each `{"command", "count"}` (a command's text as Minecraft ran it, a macro line with its values, without the ` -> <result>` Minecraft writes after a command that returned one, cut at 1,000 characters) |
| `cut` | `true` when some functions or commands were left out for size (present only then) |

Minecraft's trace file, as `MsmDevMeasureGameTest` logs it on both targets: the traced id on the first line, then `[F] <id> size=<lines>` for each call and `[C] <command>` for each command run (with ` -> <result>` when it returned one), indented four spaces a level, a function's commands one level deeper than its `[F]` line; `[M]` lines carry a command's messages. A trace gives **counts by command text**, not line numbers: the app matches each `command` to the lines of that function (the same text may stand on several lines; a macro line's text has its values filled in).

`notes`, by `id` (the `text` is the runtime's plain line; the app may show it or its own words):

| `id` | When | `text` |
|---|---|---|
| `per-function` | always | Minecraft's /perf, which names each function's share of a tick, is not on a single-player world's server, so this measure gives the whole tick's time only. |
| `game-paused` | the runtime saw the server paused during a reading (the readings then wait) | The game was paused for a while during the measure; that time was left out. |
| `no-tick-functions` | `compareWithout`, but no project function in `#minecraft:tick` | Your mod has no functions that run every tick, so there was nothing to pause. |
| `pause-failed` | the pause's reload failed, or the tag still held a project function | The game could not pause your tick functions (the data packs did not reload), so there is no time without them. |
| `resume-failed` | the second reload failed | The game could not bring your tick functions back after the measure; press Reload in MCSuperMods. |
| `reloads` | paused and brought back | Pausing and bringing back your tick functions reloaded the data packs twice, about a second each time; your load functions ran once more, as after Reload. |
| `others-kept` | paused, and other packs had tick functions | The tick functions of other data packs and mods kept running while yours were paused. |
| `trace-ran-function` | a trace was asked | Tracing ran `<id>` once more, as the server, so whatever it does happened again. |
| `trace-not-found` | no trace file appeared within 40 ticks, or it could not be read | Minecraft did not write the trace file, so there is no count by line. |
| `trace-too-big` | the trace did not fit in 1 MB | The trace was too big to keep, so there is no count by line. |

A reader should accept unknown note ids (later runtimes may add some) and refuse anything else that is not as above.

## Example

Rendered by `DevMeasureTest` from a made-up report (`UPDATE_GOLDENS=1 ./gradlew test --tests '*DevMeasureTest'` rewrites it; the test fails when it and the code differ). The version is a made-up one.

<!-- example: DevMeasureTest -->
```json
{
  "formatVersion": 1,
  "mcVersion": "msm-test-version",
  "notes": [
    {
      "id": "per-function",
      "text": "Minecraft's /perf, which names each function's share of a tick, is not on a single-player world's server, so this measure gives the whole tick's time only."
    },
    {
      "id": "reloads",
      "text": "Pausing and bringing back your tick functions reloaded the data packs twice, about a second each time; your load functions ran once more, as after Reload."
    },
    {
      "id": "trace-ran-function",
      "text": "Tracing ran ruby:heavy once more, as the server, so whatever it does happened again."
    }
  ],
  "seconds": 10,
  "seq": 12,
  "targetMs": 50.0,
  "tickFunctions": [
    "ruby:tick",
    "ruby:timers/second"
  ],
  "tickRate": 20.0,
  "trace": {
    "commands": 8,
    "file": "debug/debug-trace-2026-12-11_10.15.42.txt",
    "function": "ruby:heavy",
    "functions": [
      {
        "calls": 1,
        "commands": [
          {
            "command": "scoreboard players add #c ruby 1",
            "count": 2
          },
          {
            "command": "function ruby:helper",
            "count": 2
          }
        ],
        "id": "ruby:heavy"
      },
      {
        "calls": 2,
        "commands": [
          {
            "command": "say hi",
            "count": 2
          },
          {
            "command": "scoreboard players add #c ruby 1",
            "count": 2
          }
        ],
        "id": "ruby:helper"
      }
    ]
  },
  "withFunctions": {
    "meanMs": 2.481,
    "p95Ms": 3.902,
    "slowestMs": 7.115,
    "ticks": 200
  },
  "withoutFunctions": {
    "meanMs": 0.674,
    "p95Ms": 1.02,
    "slowestMs": 2.5,
    "ticks": 200
  }
}
```

## Measured on both targets

`MsmDevMeasureGameTest` measures a made-up tick function on the GameTest server of 26.3 and 26.4 (5 seconds, with and without, a trace of a function that calls another twice) and proves the refusals; the numbers it logs are this machine's, not a promise. Both targets behave the same (S12); the one difference, `ServerFunctionManager.getTag` returning a list on 26.3 and an `Optional` on 26.4, is the version seam `FunctionTags` in `engine-mod/src/mc/<mc>/java/dev/mcsupermods/runtime/dev/`.
