# world-designer-parity

Parity fixture for the World designer (ADR 0139 D13; plan brief B928): designs made with the World designer's element `msm:world_design`, lowered by the worldgen plugin, measured on the real game by `engine-mod/parity`'s `WorldDesignerParityTest` and read back by `@msm/terrain`'s `test/design-parity.test.ts`. No vanilla file is ever committed here: every file is the plugin's own output, naming vanilla content by id only.

## What is here

- `make_fixture.ts`: writes everything below (`node fixtures/world-designer-parity/make_fixture.ts` from the repository root). It lowers each design with the plugin's own lowering (B923's code, not edited here).
- `designs.json`: every design with its group, its number in the plan (B920 S11) or its role (`twin`, `jagged low` ...), what the GameTest samples (`terrain`, `biomes` or `ores`) and a line about it.
- `mc-26.3/` and `mc-26.4/`: per target, two projects `a/` and `b/` (`msm.project.json`, `content/wdp/world_design/`) and their lowered data packs (`lowered/data/`), and `expectations.json`, the game's measurements (about 1.3 MB on 26.3).

### Why two groups

A design's noises have fixed ids (`<ns>:<id>/noise/<name>`, ADR 0139 D2) and a noise's random field comes from its id, so the two ends of a control must share an element id to be compared over the same land, and one data pack cannot hold an id twice. The low end of a control (or Blank's value) is in group `a` and the high end in group `b`; each group is a fixture jar of its own, measured by a server run of its own. A control's ends are compared with each other only: every pair's twin is Blank's values under the pair's own id, so the twins of two pairs make different land.

## The designs

Namespace `wdp`, seeds 0, 12345 and -7046235981325167892.

| Id | Group a | Group b | Sample | Checks (game) |
|---|---|---|---|---|
| `world` | 1 Blank | Blank again (until B936: Blank with the target's cell cache taken out) | terrain | the two read the same; D13's floors |
| `land` | 2 How much land -0.35 | 3 How much land 0.35 | terrain | land columns up |
| `continents` | Blank | 4 bigger continents (size -11) | biomes | coast crossings a km down |
| `mountains` | Blank | 5 tallest mountains (top 290) | terrain | h95 up |
| `rivers` | Blank | 6 rivers many | biomes | river share up |
| `caves` | 7 caves none (0) | 8 caves many (1) | terrain | cave air up |
| `aquifers` | Blank | 9 underground water None | terrain | cave water up, cave air down |
| `veins` | Blank | 10 ore veins off | terrain | vein blocks to 0 |
| `tall` | 11 a tall world (y -128, height 512) with its own type | Blank | terrain | its height, the same land; beds, sky, portals |
| `jagged` | mountains-only land (how much land 0.35, top 290), jagged 0 | the same, jagged 3 | terrain | land roughness up |
| `lowlands` | lowland hills 0 | lowland hills 40 | terrain | land relief up by 10 % or more |
| `mix` | 12 five-biome mix: plains, forest, desert, taiga, savanna 40, 25, 15, 10, 10 % | | biomes | each share within 5 points |
| `islands` | 13 the Islands flow preset at its default answers | | terrain | D13's floors |
| `minecraft` | Minecraft's land, normal, sea 63 | 14 large biomes, sea 90 | terrain | land columns down, coast crossings down |
| `like` | Like Minecraft | 15 warmer 0.3 | biomes | mean biome temperature up |
| `own` | a land kind of my own (`deep`, plains look, no carvers) | 16 the same with diamond ore more and a plains village tag | ores | diamond up, village starts |

## What the GameTest measures

As B920 S1 and S11 (`docs/reference/spikes/b920/`): per design and seed, a level through the `WorldgenLevels` seam, and

- biomes: a 16 x 16 grid 384 blocks apart and two transects of 192 points 64 blocks apart, from fresh chunks after the biome step, at the sea level's quart;
- `terrain`: four clusters of 3 x 3 chunks (centres (-40, -40), (40, -40), (-40, 40), (40, 40)) at the `terrain` status, 16 columns a chunk: the surface height and block, the fluid above, the highest deepslate, cave air, water and lava from 6 above the floor to 6 below the surface, the vein blocks; for the centre chunks the whole column as block runs and the generator's base column (its density and aquifers, before the surface rule and the carvers) as class runs;
- `ores`: diamond ore in 16 chunks at the `features` status, and the plains village at the `minecraft:villages` set's 64 potential spots: how many have a biome the village accepts, and of the first four of those how many start (a start assembles the whole village, about 1.4 s each).

Without `-PupdateWorldDesignerParity` the measurements must equal `expectations.json` exactly. The directions and floors are the Vitest's.

## Commands

```
node fixtures/world-designer-parity/make_fixture.ts
cd engine-mod
./gradlew -p parity worldDesignerParity -Pmc=26.3 [-PupdateWorldDesignerParity]
./gradlew -p parity worldDesignerParity -Pmc=26.4 [-PupdateWorldDesignerParity]
cd ..
pnpm --filter @msm/terrain exec vitest run test/design-parity.test.ts
UPDATE_DESIGN_PARITY=1 pnpm --filter @msm/terrain exec vitest run test/design-parity.test.ts
```

`DESIGN_PARITY=1` prints every measure, direction and rate. The last line rewrites `mc-26.4/expectations.json`'s `reported` key (the biome cells the engine draws as 26.4 stores them; reported, not gated); the GameTest keeps that key when it rewrites its groups. `-PworldDesignerParityMemory=` sets the server's heap (2G by default; the heap stays at about 245 MB in use, below).

## Measured (2026-12-06, B928)

On the cloud machine (shared with other workers; load about 5 to 8), `-PupdateWorldDesignerParity` runs.

### Time

| | 26.3 | 26.4 |
|---|---|---|
| Gradle task `worldDesignerParity` (both groups, jars, two server runs) | 249 s | 498 s |
| group `a` (16 designs) / group `b` (14 designs) | 99.8 s / 105.0 s | 211.0 s / 219.8 s |
| slowest design | `b own` 22.6 s | `b own` 41.4 s |
| times the brief's CI factor 5.7 | 23.7 min | 47.3 min |
| times the factor measured on CI (0.62: run 47644545344's Worldgen parity GameTest took 28 s against 45 s here) | 2.6 min | 5.1 min |

26.4 is slower on biomes: its `createBiomes` fills a whole chunk through `CachedChunkBiomeResolver`, so the biome grid is 16 x 16 points 384 blocks apart (32 x 32 doubled 26.4's run). A village start assembles the whole village (about 1.4 s), so only the first four spots with a biome the village accepts are started.

### Chunks at the `terrain` status (108 a design, mean / median)

| | 26.3 | 26.4 |
|---|---|---|
| Blank with the cell cache (`a world`) | 51.7 / 40.7 ms | 39.5 / 28.1 ms |
| Blank without it (`b world`) | 73.4 / 67.0 ms | 71.2 / 59.9 ms |
| Islands (`a islands`) | 29.8 / 19.5 ms | 33.9 / 18.3 ms |
| Minecraft's overworld (`minecraft:normal`) | 53.1 / 20.8 ms | 54.9 / 20.1 ms |

### The cell cache changes the land

Blank with the target's cell cache against the same design without it, on the game (both targets the same): surface heights exact 82.06 %, within one 93.81 %, top blocks 100 % where the heights match, biomes 100 %; land columns 0.4253 against 0.4288, cave air 0.0485 against 0.0643. The engine's rates are the same for both (it gives the same land either way). Reported to the orchestrator (reserve B936).

Since B936 no design carries the cell cache (ADR 0139 D2, option (a)) and the tall type writes the overworld's sky, fog and cloud colours: the lowered files of every MCSuperMods land design changed, so the terrain readings in both `expectations.json` files are B928's, taken with the cache, until the GameTest re-measures them (`-PupdateWorldDesignerParity` on both targets). Until then the Vitest scores those designs' biome cells only (`READ_WITH_CACHE` in `design-parity.test.ts`), and fails once Blank reads the same in both groups, so the list is emptied with the re-measure. The chunk times above are B928's: a design's own land now generates at the "without it" times. **Re-measured after B936** (2026-12-06, both targets, both groups): Blank and its twin read the same, `READ_WITH_CACHE` is empty, and the floors below hold at their readings (the lowlands' top four now 92.94 %).

### The heap

Each level's chunk tasks stayed in `GameTestServer`'s queue of `TickTask`s (a test runs inside one tick, so the queue never drained), each holding its `ServerLevel`: 317, 397, 478, 569 MB in use after 3, 6, 9 and 12 levels, every closed level still on the heap. `WorldgenLevels.close` now runs the queue before and after closing the level: 240 to 256 MB all run long, 0 of 48 closed levels still on the heap.

### Directions (the game)

| Control | Measure | 26.3 | 26.4 |
|---|---|---|---|
| How much land -0.35 to 0.35 | land columns | 0.0012 to 0.9196 | 0.0012 to 0.9196 |
| Bigger continents | coast crossings a km | 2.03 to 1.42 (-30 %) | 2.06 to 1.47 (-29 %) |
| Tallest mountains 290 | h95 | 76 to 77 (+1.3 %) | 76 to 77 (+1.3 %) |
| Rivers many | river share | 0.048 to 0.122 | 0.052 to 0.117 |
| Caves none to many | cave air | 0.021 to 0.228 | 0.021 to 0.228 |
| Underground water None | cave water / cave air | 0.008 to 0.067 / 0.058 to 0.001 | the same |
| Ore veins off | vein blocks a column | 0.011 to 0 | 0.011 to 0 |
| How jagged 0 to 3 | land roughness | 3.32 to 3.50 (+5.4 %) | the same |
| How flat are the lowlands 0 to 40 | land relief | 25.6 to 57.1 (+123 %) | the same |
| Minecraft's land, large biomes, sea 90 | land columns / coast crossings | 0.499 to 0.023 / 0.97 to 0.35 | 0.499 to 0.023 / 0.94 to 0.38 |
| Like Minecraft, warmer 0.3 | mean temperature | 0.78 to 1.17 | 0.76 to 1.06 |
| A land kind of my own, diamond more | diamond ore in 16 chunks | 373 to 452 | 373 to 453 |
| ... and a plains village tag | spots with a village biome / starts of four | 0 to 57-58 / 0 to 4 | 0 to 55-60 / 0 to 4 |
| The tall world against its twin | heights within one | 98.21 % | 98.21 % |
| The five-biome mix (40, 25, 15, 10, 10) | shares | 42.2, 24.0, 13.2, 11.1, 9.4 | 40.6, 23.0, 16.3, 10.6, 9.5 |

### Floors (the engine against the game)

Biome cells meet 99.5 % on 26.3 for every design but Like Minecraft (99.84 % the lowest; Like Minecraft's biomes come from the `minecraft:overworld` multi-noise preset, which the engine draws only with the runtime's biome lists, so they are not drawn here). On 26.4 they are 86.4 % to 98.6 %, recorded under `reported`. Cells of the same class meet 99 % everywhere (99.59 % the lowest). Heights and the top four are scored against the game's base column (the carvers are not drawn by the engine, reserve B593; with them, cells are 98.8 to 99.1 %). Below the floors, the same on both targets, held in the test's `BELOW_FLOOR`:

| Design | Heights exact | Within one | Top four |
|---|---|---|---|
| `a world`, `b world` (Blank) | 93.75 % | 95.83 % | |
| `a mountains`, `b mountains` | 94.27 % | 95.83 % | |
| `a aquifers` (Blank) | 94.27 % | 95.31 % | 91.86 % |
| `a lowlands` (hills 0) | 94.79 % | 97.40 % | 92.94 % (94.08 % with the cache) |
| `b land` (0.35) | | | 92.74 % |
| `a caves`, `b caves` | | | 94.24 %, 94.18 % |

The heights miss at shores, where the engine's aquifers fill water the game keeps solid or dry (or the reverse); `b aquifers` (Underground water None) meets every floor. The top four miss near biome borders (beach sand against grass and dirt, ADR 0119's limit WL18).

### The tall world's own type (26.3 and 26.4 the same)

Beds: can sleep at night and midnight, not by day, noon or after the wake-up marker. Nether portals: obsidian frames at y -110 and 330 light and are found; a portal built for an arrival at (40, 70, 40) lands at (45, 58, 31). The type differs from the overworld's only in its sky colour (the design's `#78a8ff`, a hair from the overworld's) and its cloud colour (none written, so the clouds come out clear): a lowering finding for B923.
