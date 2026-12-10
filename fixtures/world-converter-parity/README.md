# World converter parity

The world converter's parity check (ADR 0146 D9 as amended by A11, brief B1148). It holds what
**Convert a world** carries from one edition or version to another against floors measured on
real worlds, so a newer converter pin, a change to the copy, the counters, the mapping or the
facts cannot make a conversion worse without CI saying so.

```
node tools/run-fabric-server/world-converter-parity.ts [--chunker <jar>] [--converter-java <java>]
  [--only bedrock,older,newer,from-bedrock,foreign] [--skip-every-state] [--results <file>] [--write]
```

`JAVA_HOME` names a JDK 25 (the servers'); `--converter-java` gives the converter's runs another
Java (CI: 17, the oldest it supports). The server jars, the pinned converter (SHA-256 checked) and
the upgrade's Fabric server live in `~/.cache/msm-fabric-server`. Workflow:
`.github/workflows/world-converter-parity.yml` (its own, path-filtered; about 6 minutes of work).

## What is here

| File | What it is |
| --- | --- |
| `exhibits.json` | The exhibit world as data: the platform, 66 block entity exhibits, a comparator between two full chests, a wall of 4 paintings, 5 item frames and a glow frame, one of every entity kind the registry has (but the six a command cannot summon), the player's inventory, a chest, a sign and a painting in the Nether and the End, the foreign namespace's blocks and items. |
| `floors.json` | Route, rate, floor. `at-least` (the default), `at-most` (a count of names that differ) or `exactly`. A rate below its floor fails the check. |
| `measured.json` | The rates of the last run with `--write` (values and what they were measured over). The unit test holds `floors.json` against it. |
| `DumpDb.java` | Every record of a Bedrock world's LevelDB, read with the LevelDB library inside the converter's jar: `key-hex length sha256` a line. |

The check itself is `tools/run-fabric-server/world-converter-parity-check.ts` (TypeScript cannot
live here: the tools project's references do not reach `fixtures/`).

## How a run goes

1. **The exhibit worlds.** Each target's own vanilla server (26.3 and 26.4; snapshot-7 until 2026-12-10) makes a
   world of seed 1138 in the scratch folder: never committed. Console commands place everything
   of `exhibits.json` (every command's answer is checked: none may be refused), a data pack
   (`msm_wcp`, with a function) and a scoreboard. A real player joins (a minimal offline client
   that speaks the game's protocol, its packet ids from the server's own `--reports`), holds a map
   the game fills and is given 10 stacks, armour, an offhand item and ender chest items; the game
   writes its file. On 26.4 the 25 blocks 26.3 lacks stand in a row. The comparator's signal is
   read before the world is saved (15).
2. **Five routes**, each through the app's own pieces in the order `convert-world.ts` runs them:
   the copy (`copyWorld`, with the player chosen, pruned for 26.4), the counts (`runConvertJob`),
   the mapping (`planMapping`, `planRuns`, the dropped properties), the pinned converter
   (`runChunker`, heap by `heapFor`), the game's upgrade (`upgradeWithServer` on the target's
   Fabric server, `--forceUpgrade --eraseCache`), the data packs copied on Java to Java, the
   report.

   | Route | Way |
   | --- | --- |
   | `bedrock` | 26.3 to Bedrock (`BEDROCK_R26_60`) and back to 26.3 |
   | `older` | 26.3 to the newest older Java the facts offer (`JAVA_26_2`), then forward by the 26.3 game's upgrade |
   | `newer` | 26.4 to 26.3: pruned, 25 stand-in rows |
   | `from-bedrock` | the `bedrock` route's Bedrock world to 26.4: the converter to 26.3's format, then the 26.4 game's upgrade |
   | `foreign` | the 26.3 world with `msm_parity_mod` blocks and items written into its region file, to Bedrock in two runs (a project block to its look, an unknown one to the stand-in) |
3. **The game opens** the `bedrock` and `older` results once more (`datapack list enabled`, the
   data pack's function, the comparator).
4. **The reader and the library.** MSM's LevelDB reader and the converter's own LevelDB library
   list every record of the `bedrock` route's Bedrock world (on a copy); they must agree.
5. **Every state.** `tools/measure-bedrock-blocks`' every-state world (35,723 states of 1,286
   blocks, 67 biomes) through the converter and back: the per-state rates.

## The rates (2026-12-09, a shared 4-core Linux machine, 15 GB)

Measured six times (three with the converter on Java 21, three on 25); the last is in
`measured.json`. The exhibit world varies a little from run to run (finished chunks 709 to 827,
cave vines grow), so the block names are held as shares and as counts of names that differ.

| Rate | Measured | Floor | A11 |
| --- | --- | --- | --- |
| Finished chunks, every route and dimension | 100 % | exactly 100 % | 100 % |
| Block names with the same count, Bedrock and back (Overworld) | 166 of 170; the 4 that differ: air by one, the `cave_vines` pair, `test_block` | at least 95 %, at most 4 differ | 165 of 170 |
| The same in Bedrock (Overworld, Bedrock names counted as Java) | 152 of 170 (18 merged by Bedrock: seagrass, torches, beds, banners, pots) | at least 85 %, at most 24 | |
| Nether and End names | all | exactly | |
| Positions with the same block name in Bedrock | 99.929 % of 71,663,616 | at least 99.9 % | 99.96 % (B1139's plain world) |
| The same, Bedrock names read through the measured table | 99.998 % | at least 99.99 % | |
| Biomes, Bedrock and back, older and forward | 100 % | exactly | 100 % |
| Biomes, 26.4 to 26.3 | Overworld 99.68 %, Nether 94.49 %, End 100 % | 99 %, 94 %, exactly | |
| Block entities back (by count) | 100 of 101 (`test_block` is not carried) | at least 98 % | 99 of 100 |
| Block entity kinds with the same count | 46 of 47 | at least 97 % | |
| Entities: exactly the carried kinds, in their number | 12 hung, all saved and carried: 6 paintings (one each in the Nether and the End), 5 item frames, 1 glow frame | exactly | paintings and frames |
| Player's stacks (slot, id, count) | 10 of 10 on every route; 10 in Bedrock's local player | exactly | 10 of 10 |
| Map pictures | the same colours on every route | exactly | carried |
| Comparator's signal | 15 in the source and on every Java result | exactly 15 | (open) |
| The reader against the library | 24,860 records alike of 24,860 | exactly | |
| 26.4's 25 blocks | 25 rows, none left, every other name the same | exactly | |
| Foreign namespace | two runs; no foreign name left; 4,096 ruby bricks to bricks; 1,664 unknown blocks to stone | exactly | |
| Every-state: states back identical | 26,164 of 35,723 (73.24 %) | at least 73 % | 73.2 % |
| Every-state: blocks with every state back | 1,136 of 1,286 | at least 1,136 | 1,136 |
| Every-state: biomes the same after the way back | 62 of 67 | at least 62 | 62 |

Map scales: the converter writes 4 for a scale-0 map that went through Bedrock (`bedrock` back,
`from-bedrock`); the Java to Java routes keep 0. A11 says the scale is not carried; the check
reports it and does not hold it.

## The 26.4 rows on the release (2026-12-10, B1215)

The check run once with `--write --keep` on Minecraft 26.4, the release (the 26.4 exhibit world by the release's server, the `from-bedrock` route's upgrade on its Fabric server): the `newer` and `from-bedrock` routes green, with the same counts of differing names as on snapshot-7 (27 Overworld names in `newer`, every one a stand-in row's block or its stand-in; 4 in `from-bedrock`), 25 stand-in rows and no newer block left, 100 % finished chunks, 10 of 10 stacks, the map and the comparator's 15; `newer` biomes 99.77 % Overworld, 94.49 % Nether, 100 % End. Only those two routes and `exhibit-mc-26.4` were taken into `measured.json`: the same run's `bedrock` route (26.3 to Bedrock and back) made a smaller world under the machine's load (503 finished chunks against 709 to 827) and read 99.88 % positions with the same name, under its 99.9 % floor, so the 26.3 rows keep the run of 2026-12-09. The release's saves, read with the tools' own readers: `level.dat` and every chunk at data version 5136, the status under `status`, a section's biomes one entry a block (4,096; 26.3: 64 cells); the `from-bedrock` result's chunks at `minecraft:noise_biomes` after the upgrade, as before. Chunker 1.21.0 is still the newest release (git tags read 2026-12-10); its main branch (2026-11-19) has a Java 26.4 format at data version 5128, not released, so the route through 26.3 and the game's upgrade stays.

## Times and peak memory (the same machine)

| Step | Time | Peak memory |
| --- | --- | --- |
| 26.3 exhibit world (server start to stop, about 390 commands) | 75–101 s | 1.0–1.4 GB (server, `-Xmx2G`) |
| 26.4 exhibit world (about 415 commands) | 85–104 s | 1.0–1.5 GB |
| 26.3 (18 MB) to Bedrock | 4.6–9.9 s | 400–630 MB (heap 2 GB) |
| Bedrock (3.9 MB) to 26.3 | 2.8–10.3 s | 500–660 MB |
| 26.3 to Java 26.2 | 2.6–7.5 s | 415–520 MB |
| The 26.3 game's upgrade of the 26.2 world | 11–31 s | 630–790 MB |
| 26.4 (18.7 MB) to 26.3 | 3.4–6.8 s | 395–485 MB |
| Bedrock to 26.3's format, then the 26.4 game's upgrade | 4.5–11.4 s, then 12–28 s | 440–680 MB, then 700–750 MB |
| Foreign: the mapped Java run, then Bedrock | 3.3–6 s, then 5.6–8.4 s | 390–550 MB, then 550–800 MB |
| Counting a world (each side) | 0.2–1.2 s | |
| Every state (the server, the converter both ways, the reading) | 20–35 s | |
| The whole check (the slower runs shared the machine with another build) | 290–400 s | |

The converter's times are the same on Java 21 and 25 within the noise. On GitHub's runner the
workflow's artefact `world-converter-parity` holds the same figures (`--results`).

## The open questions, answered

- **`--forceUpgrade` on 26.3 for an older world:** yes. The 26.2 world the converter wrote (data
  version 4903) came back at 5023 through the 26.3 Fabric server's `--forceUpgrade --eraseCache`,
  every name, biome, block entity, stack, map and the comparator the same.
- **Packs in a copied `datapacks/` when the list is missing:** switched on. The converter's
  `level.dat` has no `DataPacks` list; after the copy and the upgrade the game lists
  `file/msm_wcp (world)` as enabled and runs its function.
- **A comparator with its signal:** carried. 15 between two full chests in the source, 15 in the
  Java world back from Bedrock, from 26.2 and from 26.4.
- **The catch-all with `customIdentifiers` off:** B1142 answered it (it catches); the `foreign`
  route holds it: every unknown block became the stand-in, none kept its name.
- **Java 17:** the workflow runs the converter on the runner's Java 17 (`JAVA_HOME_17_X64`); this
  machine had none (21 and 25 measured).
- **The size at which a 2 GB heap fails:** not measured here (the exhibit worlds are 18 MB). A
  larger world was left out of the workflow for its minutes; see the DEVLOG's Next.
- **The 26.4 game and a Bedrock world's biomes:** the upgraded chunks hold `retrogen` with status
  `noise_biomes`; their biomes are made again when the game first opens them, so the copy has none
  to count and the `from-bedrock` route does not hold biomes.
