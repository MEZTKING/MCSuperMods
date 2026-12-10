# world-designer-parity

Parity fixture for the World designer (ADR 0139 D13; plan brief B928): designs made with the World designer's element `msm:world_design`, lowered by the worldgen plugin, measured on the real game by `engine-mod/parity`'s `WorldDesignerParityTest` and read back by `@msm/terrain`'s `test/design-parity.test.ts`. No vanilla file is ever committed here: every file is the plugin's own output, naming vanilla content by id only.

## What is here

- `make_fixture.ts`: writes everything below (`node fixtures/world-designer-parity/make_fixture.ts` from the repository root). It lowers each design with the plugin's own lowering (B923's code, not edited here).
- `designs.json`: every design with its group, its number in the plan (B920 S11) or its role (`twin`, `jagged low` ...), what the GameTest samples (`terrain`, `biomes`, `ores`, `nether` or `end`), the dimension it is read in (`minecraft:overworld`, `minecraft:the_nether` or `minecraft:the_end`), `grid` (base heights on B920's grid of 100 chunks), `longRun` (carved counts at ten seeds) and a line about it.
- `mc-26.3/` and `mc-26.4/`: per target, two projects `a/` and `b/` (`msm.project.json`, `content/wdp/world_design/`) and their lowered data packs (`lowered/data/`), and `expectations.json`, the game's measurements (about 3.8 MB a target since B1041).

### Why two groups

A design's noises have fixed ids (`<ns>:<id>/noise/<name>`, ADR 0139 D2) and a noise's random field comes from its id, so the two ends of a control must share an element id to be compared over the same land, and one data pack cannot hold an id twice. The low end of a control (or Blank's value) is in group `a` and the high end in group `b`; each group is a fixture jar of its own, measured by a server run of its own. A control's ends are compared with each other only: every pair's twin is Blank's values under the pair's own id, so the twins of two pairs make different land.

## The designs

Namespace `wdp`, seeds 0, 12345 and -7046235981325167892.

| Id | Group a | Group b | Sample | Checks (game) |
|---|---|---|---|---|
| `world` | 1 Blank, carved at ten seeds | Blank again (until B936: Blank with the target's cell cache taken out) | terrain | the two read the same; D13's floors |
| `land` | 2 How much land -0.35 | 3 How much land 0.35 | terrain | land columns up |
| `continents` | Blank | 4 bigger continents (size -11) | biomes | coast crossings a km down |
| `mountains` | How tall are the mountains at 60 (B1030 S28) | 5 tallest mountains (top 290) | terrain, grid | h95 on the grid of 100 chunks up by 10 % or more |
| `rivers` | Blank | 6 rivers many | biomes | river share up |
| `caves` | 7 caves none (0) | 8 caves many (1), carved at ten seeds | terrain | cave air up |
| `aquifers` | Blank | 9 underground water None | terrain | cave water up, cave air down |
| `veins` | Blank | 10 ore veins off | terrain | vein blocks to 0 |
| `tall` | 11 a tall world (y -128, height 512) with its own type | Blank | terrain | its height, the same land; beds, sky, portals |
| `jagged` | mountains-only land (how much land 0.35, top 290), jagged 0 | the same, jagged 16 (3 until B1030 S28) | terrain, grid | land roughness on the grid of 100 chunks up by 10 % or more |
| `lowlands` | lowland hills 0 | lowland hills 40 | terrain | land relief up by 10 % or more |
| `mix` | 12 five-biome mix: plains, forest, desert, taiga, savanna 40, 25, 15, 10, 10 % | | biomes | each share within 5 points |
| `islands` | 13 the Islands flow preset at its default answers | | terrain | D13's floors |
| `minecraft` | Minecraft's land, normal, sea 63 | 14 large biomes, sea 90 | terrain | land columns down, coast crossings down |
| `like` | Like Minecraft | 15 warmer 0.3 | biomes | mean biome temperature up |
| `own` | a land kind of my own (`deep`, plains look, no carvers) | 16 the same with diamond ore more and a plains village tag | ores | diamond up, village starts |
| `nether_open` | MCSuperMods Nether, How open -0.25 | 0.25 | nether | air between floor and ceiling up |
| `nether_lava` | The lava sea 16 | 48 | nether | the lava sea's median top up |
| `nether_roof` | The roof 96 | 256 | nether | the roof's median top up |
| `nether_rock` | The rock netherrack | blackstone | nether | netherrack's share of the solid cells down |
| `nether_size` | How big are the biomes -7 | -11 | nether | biome changes a km down |
| `nether_msm` | MCSuperMods Nether at its base, five biomes in equal shares (golden `nether-msm`) | | nether | each share within 5 points |
| `nether_tall` | | every Nether control at its high end, the roof at 320 in a dimension type of its own (golden `nether-msm-tall`) | nether | height 320, the roof above 256 |
| `nether_mix` | Minecraft's Nether land, a three-biome mix over vanilla's Nether climate (golden `nether-own-biomes`) | | nether | each share within 5 points |
| `nether_one` | | Minecraft's Nether land, warped forest everywhere (golden `nether-one-biome`) | nether | warped forest only |
| `end_own` | An End of my own, no term, no outer biomes (golden `end-own`) | | end | the fight; outer land between its neighbours |
| `end_fewer` | An End of my own, How much outer island land -0.1, three outer biomes 30, 30, 40 (golden `end-own-mix`) | | end | the fight; outer land down |
| `end_bigger` | | An End of my own, 0.1, end highlands outside the middle (golden `end-own-islands`) | end | the fight; outer land up; one outer biome |

The five Nether pairs are MCSuperMods Nether at its base values (`WORLD_DESIGN_MSM_NETHER`) over a three-biome mix (nether wastes, crimson forest, soul sand valley: 50, 30, 20) with one control changed. Each Nether and End design stands on the Empty sky flow's overworld (no land), as the worldgen plugin's part 2 goldens do (`packages/plugins/worldgen/test/fixtures/design-dimensions/`); its overworld is never measured. A single design sits in whichever group keeps the two runs about the same length.

## What the GameTest measures

As B920 S1 and S11 (`docs/reference/spikes/b920/`): per design and seed, a level through the `WorldgenLevels` seam, and

- biomes: a 16 x 16 grid 384 blocks apart and two transects of 192 points 64 blocks apart, from fresh chunks after the biome step, at the sea level's quart;
- `terrain`: four clusters of 3 x 3 chunks (centres (-40, -40), (40, -40), (-40, 40), (40, 40)) at the `terrain` status, 16 columns a chunk: the surface height and block, the fluid above, the highest deepslate, cave air, water and lava from 6 above the floor to 6 below the surface, the vein blocks; for the centre chunks the whole column as block runs and the generator's base column (its density and aquifers, before the surface rule and the carvers) as class runs;
- `ores`: diamond ore in 16 chunks at the `features` status, and the plains village at the `minecraft:villages` set's 64 potential spots: how many have a biome the village accepts, and of the first four of those how many start (a start assembles the whole village, about 1.4 s each);
- carved cells (B1041, the twin method of B1030 S24): for `terrain` and `nether`, each cluster chunk at the `terrain` status (noise, surface and carvers in one step) against the same chunk of a twin level (the same noise settings and seed over the fixture's own biome `wdp:own/deep`, which has no carvers, `WorldgenLevels.twin`): a cell is carved where its class (solid, water, lava, air) differs and it is not solid in the level. The count of every chunk, and every carved cell of the centre chunks as runs (column, lowest y, length, class taken). A `longRun` design also counts them at the seven seeds 1, 2, 3, 42, 2026, -12345 and 987654321;
- `nether`: the terrain sample over the Nether stem, and per column the roof's top, the ceiling, the floor and the lava sea's top, the air and lava between the floor and the ceiling, the solid cells by block (bedrock left out);
- `end`: the biome grid and transects, the middle's biomes (9 x 9 points 200 apart, every one within 1,024 blocks must be `the_end`), base-column heights over the middle island (every 16 blocks over ±256) and the outer islands (every 128 over ±4,096), and the dragon fight as a GameTest sees it (B1030 S23): the ten pillars of `EndSpikeFeature.getSpikesForLevel`, obsidian at each once its chunk is decorated, and the ten end crystals in those chunks; a miss fails the GameTest;
- `grid`: base-column heights on B920's grid of 100 chunks (25 clusters of 2 x 2 chunks, 40 chunks apart), 16 columns a chunk (B1030 S28).

Without `-PupdateWorldDesignerParity` the measurements must equal `expectations.json` exactly. The directions and floors are the Vitest's.

## Commands

```
node fixtures/world-designer-parity/make_fixture.ts
cd engine-mod
# MSM_WORLD_DESIGNER_ONLY=wdp:nether_open,wdp:end_own measures only those designs (prints, checks nothing)
./gradlew -p parity worldDesignerParity -Pmc=26.3 [-PupdateWorldDesignerParity]
./gradlew -p parity worldDesignerParity -Pmc=26.4 [-PupdateWorldDesignerParity]
cd ..
pnpm --filter @msm/terrain exec vitest run test/design-parity.test.ts
UPDATE_DESIGN_PARITY=1 pnpm --filter @msm/terrain exec vitest run test/design-parity.test.ts
```

`DESIGN_PARITY=1` prints every measure, direction and rate (add `--silent=false`: Vitest prints a passing test's output only then). The last line rewrites `mc-26.4/expectations.json`'s `reported` key (the biome cells the engine draws as 26.4 stores them; reported, not gated); the GameTest keeps that key when it rewrites its groups. `-PworldDesignerParityMemory=` sets the server's heap (2G by default; the heap stays at about 245 MB in use, below).

## On the 26.4 release (2026-12-10, B1215)

`mc-26.4/` measured again on Minecraft 26.4, the release (`-Pmc=26.4`, Fabric API `0.169.3+26.4`; the lowered designs written again by `make_fixture.ts` came out byte for byte the same). The check failed on the Nether designs only, and `-PupdateWorldDesignerParity` (1,533 s for both groups beside other builds) rewrote 234 values of 12 Nether designs and nothing else (`b nether_roof` and `b nether_tall`, whose roofs are high, did not move): every overworld and End design, every grid, transect and biome cell is snapshot-7's exactly. The release's game carves the Nether as 26.3 does (snapshot-7 carved 2.7 to 3.1 % more near the roof): the carved cells of the three seeds come out within 10 cells of 26.3's for every Nether design (`a nether_lava` 66,631 on 26.3, 71,900 on snapshot-7, 66,631 on the release), as `fixtures/worldgen-parity`'s `nether_wastes` and `caves_plains` do. The facts of `designer.ts` read again from the release's client jar are the snapshot's (`docs/reference/spikes/b1215/`).

Through the engine (`DESIGN_PARITY=1`, the release's client jar): 148 passed and 2 skipped of 150 on both targets; the Nether's directions as above (how open 0.581 to 0.737, the lava sea y 15 to 47, the roof y 95 to 255, netherrack 0.975 to 0.00, biome changes 7.49 to 0.60 a km); every Nether design's cells, heights and top four 100 %, biome cells 87.9 to 99.3 % reported; carved against the game on the three seeds `a nether_roof` +18.5 % / +32.2 % (snapshot-7 +8.7 %), `b nether_roof` +17.6 % / -12.4 %, `b nether_open` +24.7 % / +16.6 % (snapshot-7 +11.9 %, the gate is 25 %), `a nether_open` +0.1 % / -22.2 %, the MCSuperMods Nether at its base +9.7 % / -10.7 %; the long run of `b caves` 1.047 as before.

## Measured (2026-12-07, B1041)

On the cloud machine (4 shared cores, load about 3 to 5; other workers and the Vitest runs beside some runs).

### Time

| | 26.3 | 26.4 |
|---|---|---|
| Gradle task `worldDesignerParity`, `-PupdateWorldDesignerParity` | 620 s | 762 s |
| the same, the check | 581 s | 765 s |
| group `a` (25 designs) / group `b` (22 designs), update | 281.0 s / 278.3 s | 356.2 s / 358.7 s |
| slowest designs | `b caves` 47.4 s, `a world` 45.7 s (ten seeds' carved cells); the four `grid` designs 28 to 35 s | `b caves` 49.5 s, `a world` 48.0 s; the `grid` designs 31 to 38 s |
| a Nether design / an End design | 4 to 6 s / 3 to 5 s | 5 to 7 s / 3 to 5 s |
| Gradle task `worldgenParity` (with the carved cells), update / check | 194 s / 305 s (the check under a Vitest run's load) | 201 s / 224 s |
| of which the carved cells (8 dimensions, ten seeds) | 144 s / 248 s | 133 s / 140 s |
| times CI's factor 0.62 (B928), the slower of update and check | `worldDesignerParity` 6.4 min, `worldgenParity` 3.2 min | `worldDesignerParity` 7.9 min, `worldgenParity` 2.3 min |

The heap stays at 248 to 260 MB in use after a collection, every closed level gone (`WorldgenLevels.close`). The `grid` heights (1,600 base columns a seed) and the long-run carved cells (14 more levels a design) are the new cost; the Nether and End designs are cheap. `design-parity.test.ts` takes 343 s alone (both targets with the jars; 3 minutes before B1041), most of it the carved cells. CI's steps: `timeout-minutes` 35 for the World designer parity GameTest, 15 for the Worldgen parity GameTest and 30 for the preview engine's Vitest (`.github/workflows/ci.yml`; the Vitest runs about three times slower on CI's runner, by `parity.test.ts`'s measure).

### Directions (the game; 26.3, 26.4 the same where one number is shown)

| Control | Measure | Low end to high end |
|---|---|---|
| How tall are the mountains 60 to 290 | h95 on the grid of 100 chunks / on the clusters | 81.7 to 151.4 (+85 %) / 76.0 to 77.7 (+2.2 %) |
| How jagged 0 to 16 | land roughness on the grid / on the clusters | 1.97 to 2.72 (+38 %) / 3.31 to 4.45 (+34 %) |
| Nether: How open -0.25 to 0.25 | air between floor and ceiling | 0.581 to 0.737 (+27 %) |
| Nether: The lava sea 16 to 48 | the lava sea's median top | y 15 to 47 |
| Nether: The roof 96 to 256 | the roof's median top | y 95 to 255 |
| Nether: The rock netherrack to blackstone | netherrack's share of the solid cells (bedrock left out) | 1.00 to 0.00 (since B1047's floors 0.971 to 0.00; 26.4: 0.975 to 0.00) |
| Nether: How big are the biomes -7 to -11 | biome changes a km | 7.69 to 0.59 (26.4: 7.49 to 0.60) |
| End: How much outer island land -0.1, none, 0.1 | land at the outer points 1,100 blocks out and more | 0.360, 0.438, 0.514 (the spike: 0.363, 0.439, 0.513) |

Every other direction of B928 holds as before. The Nether mixes keep their shares within 5 points on both targets (the three-biome pairs 50, 30, 20: 47.0 to 53.6, 29.8 to 33.7, 16.0 to 20.7; Minecraft's Nether land with that mix 49.5, 31.4, 19.1 on 26.3; MCSuperMods Nether's five 17.2 to 24.1 each); Minecraft's Nether with one biome is warped forest everywhere; the tall Nether (the roof at 320) has height 320 and every other Nether 256. Every End design on both targets: every middle point within 1,024 blocks is `the_end`, ten pillars, ten with obsidian, ten end crystals, and with one outer biome every outer grid point is end highlands. Since B1047 the MCSuperMods Nether's material rule gives each biome its floor (MSM's own rule over three noises of its own, `nether/noise/mix`, `bare` and `shore`), with The rock under the floors. The floors the surface rule lays, read on the game from the centre chunks' whole columns (a solid block with air above that was air before the carvers too; carved floors are bare rock and left out; the biome as the engine reads it at that column), every MCSuperMods Nether design together, the same on 26.3 and 26.4: crimson forest 94.6 % crimson nylium (The rock and wart blocks the rest), warped forest 94.0 % warped nylium, soul sand valley 71.6 % soul soil and 28.4 % soul sand, basalt deltas 51.7 % basalt and 48.3 % blackstone, nether wastes The rock (84.8 % netherrack, 10.8 % blackstone from the blackstone design) with soul sand 3.7 % and gravel 0.7 % along the lava sea. The engine lays the same block on 97.5 to 100 % of those floors (B1047).

### Floors (the engine against the game)

- **The Nether**: every MCSuperMods Nether design meets every floor on 26.3 (biome cells 99.95 to 100 %, cells, heights and the top four 100 %); Minecraft's Nether land with a mix of my own reads biome cells at 97.50 %, held in `BELOW_FLOOR` (`biomes`). On 26.4 the cells, heights and top four are 100 % too; biome cells 87.9 to 100 % are recorded under `reported`.
- **The End** (reported, WL16): biome cells within the middle 100 % on 26.3 (98.77 % on 26.4); the middle island's base heights exact 100 % on both; the outer islands' heights exact 42.5 to 57.8 % on both, and an End of my own's outer biomes (vanilla's layout by the islands' density) 39.0 % (26.3) and 38.3 % (26.4). The engine's outer islands are not where the game's are (an End of my own at seeds 0 and 12345: land or void the same at about 55 % of the outer points; the engine has 26 to 37 % land there against the game's 43 to 45 %): reported to the orchestrator. The mixed and the fixed outer biomes do not follow the islands, so they read 93.8 to 100 %.
- **The widened mountains**: `a mountains` (top 60) and `b mountains` (290) read the same in the clusters (heights 95.31 % exact, 96.35 % within one, top four 95.58 %): `BELOW_FLOOR` holds them at 96.35 % within one, the exact heights now meet 95 %. Every other `BELOW_FLOOR` entry reads as B928's.
- **With the engine's carvers** against the game's carved columns (`carve` on, the `carvers` stage; reported): Blank cells 98.34 %, heights 92.71 % exact, 94.79 % within one, top four 98.31 %; `a mountains` 98.33 %, 94.79 %, 95.83 %, 93.96 %; `a aquifers` 98.33 %, 91.67 %, 93.75 %, 87.50 %; `a lowlands` 98.22 %, 91.67 %, 95.83 %, 87.50 %; `b land` 97.97 %, 97.40 %, 97.40 %, 88.24 %; `a caves`, `b caves` 98.23 and 98.46 %, 93.75 %, 93.75 %, 91.67 % (both targets the same). Carving does not close the shore shortfalls: the heights still miss where the engine's aquifers fill water the game keeps dry, and a carved surface the engine and the game open in different places costs more columns than it wins.

### Carved cells (ADR 0139 D19's gate on the three seeds)

Fill agreement 100 % for every design on both targets; the cell match 0.9 to 6.9 %, reported. At B1041 every overworld design met the gate (the engine 0.3 to 15.9 % over the game's mean, its 90th percentile -20.9 to +11.5 %), and the MCSuperMods Nether at its base and at most ends too (How open -0.25, the lava sea, the rock, the biome size, MCSuperMods Nether's five biomes, Minecraft's Nether land); the misses were held in `CARVED_HELD` (B1041's readings, superseded by B1046 below):

| Design | 26.3: mean / p90 against the game | 26.4 |
|---|---|---|
| `a nether_roof` (The roof 96) | +45.7 % / +62.5 % | +33.7 % / +47.5 % |
| `b nether_roof` (256) | +29.8 % / -10.9 % | +29.8 % / -10.9 % |
| `b nether_tall` (320, its own type) | +35.0 % / +47.6 % | +35.0 % / +47.6 % |
| `b nether_open` (How open 0.25) | -15.3 % / -12.3 % (meets) | -24.0 % / -41.2 % |

**Since B1046** (the carvers refitted on ten seeds) every design meets the gate and `CARVED_HELD` is empty: `a nether_roof` +18.5 % (26.3) and +8.7 % (26.4), `b nether_roof` +17.6 %, `b nether_tall` +13.1 %, `b nether_open` +11.9 % on 26.4 (p90 -21.8 %). No cause of the roof's own was found: the old walk was too long.

The long run (ten seeds): at B1041 Blank carved 1.458 times the game's mean share and caves many 1.306. **Since B1046** Blank reads 1.078 and caves many 1.047 on both targets, inside the band 0.85 to 1.18, and `LONG_RUN_HELD` is empty; the vanilla test dimensions of `fixtures/worldgen-parity` read 0.88 to 1.00 (its README; floating islands and 26.4's `nether_wastes` held there).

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

## In-game checks (part 2)

For the user, from ADR 0139 Part 2 ("Close (B1044)"; the plan's section 7).

On both 26.3 and 26.4, in a Prism instance made by **Play** (or **Play with friends** for a server), each in a new world. Note anything that differs from a step and tell the orchestrator; the GameTests above cannot see a player, a portal trip, the dragon or the exit portal.

### 1. A designed Nether (Crimson Isles)

1. In MCSuperMods, open **Examples**, find **Crimson Isles** (`example_world_crimson_isles`, B1042) and choose **Make this**. It is the Islands flow (large islands, about half sea) with an MCSuperMods Nether of its own: How open 0.15, the lava sea at 24, the roof at 128, the rock netherrack, How big are the biomes -10, crimson forest 40 %, soul sand valley 30 %, basalt deltas 30 %.
2. On the World designer's map choose **The Nether**: note the seed and look at **Biomes** and **Side cut** (wide caverns, a lava sea at y 24, the roof at y 128).
3. **Play**, and in Create New World pick the world type **Crimson Isles** (More world options), with the seed from step 2.
4. Build an obsidian portal in the overworld, light it and go through.
5. In the Nether: the caverns are wider than Minecraft's, the lava sea's top is at y 24 (F3 on the lava's surface), the bedrock roof is at y 127 and the biomes are crimson forest, soul sand valley and basalt deltas in big patches (F3 shows the biome). The floors are each biome's own (B1047): crimson nylium with crimson fungi, roots and huge fungi in the crimson forest, soul sand and soul soil (and soul fire) in the soul sand valley, basalt and blackstone in the basalt deltas; netherrack under them and on the walls. Say whether crimson fungi and huge fungi grow there.
6. Find ghasts and piglins, a Nether fortress and a bastion (`/locate structure minecraft:fortress`, `minecraft:bastion_remnant`, then go there).
7. Go back through the same portal: you arrive at the overworld portal you left by (a round trip).
8. In the Nether again: place a bed and use it (it explodes); empty a water bucket (it evaporates).

### 2. A roof above 256

1. In the World designer, make a design with **MCSuperMods Nether** and **The roof** at 320 (it writes a dimension type of its own; the map's **Side cut** shows the roof at 320).
2. **Play** a new world of it; go to the Nether through a portal.
3. Climb or pillar above y 128 (for example to y 200) and build and light a portal there; go through and back, twice.
4. In that Nether, above y 128 and below it: a bed explodes; water evaporates; a piglin there does not turn into a zombified piglin (watch one for a minute); charge a respawn anchor with glowstone, set your spawn at it and die: you respawn at it.

### 3. A designed End

1. Make a design with **An End of my own**, **How much outer island land** at one end (-0.1 or 0.1) and a mix of outer biomes (for example end highlands, end midlands and small end islands).
2. On the map choose **The End**: the middle island and the outer islands from about 1,100 blocks out. Note the seed.
3. **Play** a new world of it with that seed; find a stronghold (`/locate structure minecraft:stronghold`) and go through the End portal.
4. The dragon appears at the first entry; the ten obsidian pillars stand, each with its end crystal (the GameTests check the pillars and crystals on both targets).
5. Kill the dragon: the exit portal forms in the middle and an End gateway appears.
6. Throw an ender pearl into the gateway: you land on outer islands about 1,000 blocks out. Fly or walk to a few places the map showed and compare: the outer islands' shapes and their biomes (F3). The preview engine draws the outer islands only about right (below: about 50 % of the outer heights exact), so say how close they look.

### 4. Carvers

1. Open any design (for example Blank) and on the map's **Side cut** turn **Carved caves** on (B1037); pan until a ravine or a large cave crosses the cut. Note the seed, X and Z.
2. **Play** a new world of the design with that seed; `/tp` to that X and Z and dig down or look in spectator mode: the ravine or cave is at the same place and depth.
3. The engine's carvers are about right, not exact: the right amount (0.88 to 1.08 times the game's carved share over ten seeds since B1046), in other places; say how close it looks.

### 5. The nearest preset

1. Open a world type MCSuperMods did not make with a flow (one of your own projects' World Type, or one made by hand) and choose to open it as a design (B1038's card names the nearest preset).
2. Compare its map with the World Type's own map; **Play** a new world of the design: the land in Create New World's world looks as its map did.

### 6. Carried from part 1 (ADR 0139 F4)

1. Make a design with its own height (**Lowest block** -128, **Highest block** 383).
2. **Play** a new world of it: sleep in a bed at night (it skips the night); build portals at y -110 and y 330 and take each to the Nether and back; look at the sky, the fog and the clouds by day and at dusk: they are the overworld's.

### 7. In the app (your look)

1. Home: the Showcase card 14 (the World designer) plays its clip; **Make this** opens the designer with its design.
2. In the World designer: the map's **Overworld**, **The Nether** and **The End** each draw their dimension and follow their controls.
3. The **Carved caves** switch on the map draws and hides the carvers' caves.
