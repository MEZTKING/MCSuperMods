# worldgen-parity

Parity fixture for the live world generation preview (ADR 0119 D13; plan brief B579). It holds the MSM project `worldgen_parity` once per target, its lowered data pack, and `expectations.json`: what the real game makes of those files, measured by a GameTest. `@msm/terrain`'s `test/parity.test.ts` plays the same file through the engine at D13's tolerances (B581), and `@msm/exporters`' `test/worldgen-parity.golden.test.ts` checks that MSM's export of each project equals its `lowered/data/`. No vanilla file is ever committed here.

## What is here

- `mc-26.3/` and `mc-26.4/`: the project (`msm.project.json`, `content/`, plugins `msm.datapack` and `msm.worldgen`) and `lowered/data/`, the data pack MSM's export writes for it (worldgen, dimension, dimension type, tag and rule kinds lower one element to one file; no `pack.mcmeta`). Two projects because a project has one target: 26.4's noise settings have no `default_block`, 26.4 has `upscale` and `domain_warp` and no `interpolated`.
- `make_fixture.py`: writes both projects and their lowered data (`python3 fixtures/worldgen-parity/make_fixture.py` from the repository root; `--table` prints the table below). Every file is MSM's own, written from the data format (the targets' vendored mcdoc), never copied from vanilla.
- `expectations.json`: per target, per dimension, per seed (0, 12345, -7046235981325167892): the stored biome of 200 quart cells (`biomeCells`, quart x, y, z scattered over 2,048 blocks each way and the dimension's height) and 100 whole block columns (`columns`, block x and z: 25 in each of the chunks (0, 0), (-55, 66), (68, 27) and (45, -56)), each column from `minY` up as runs of block palette index and length. About 1.3 MB: 21 dimensions and 40,410 runs on 26.3, 29 dimensions and 44,616 runs on 26.4.
- `check_real_world.py`: checks the GameTest's way of measuring against an ordinary world (below).
- `vanilla/data/worldgen_vanilla/dimension/`: MSM's own test dimensions over vanilla's own noise settings (overworld with a climate list and a checkerboard of its own, plains, large biomes, amplified, caves, floating islands, the Nether, the End), for D13's vanilla step (B581, below). Only dimension files, naming vanilla ids; no vanilla file.

Self-contained: own noises, named density functions, noise settings, named rules and conditions, six biomes (no carvers, no features), a biome tag, two dimension types (y 0 to 127; y -64 to 127). The game's surface code reads three noise ids by name; the project defines them with values of its own (`minecraft:surface`, `minecraft:surface_secondary`, `minecraft:clay_bands_offset`), so no world here depends on a vanilla file and the engine needs no jar to play it. Blocks are vanilla block ids (not files).

## The dimensions

Each isolates one group of types (namespace `worldgen_parity`):

| Dimension | Isolates | Targets |
|---|---|---|
| `aquifers` | aquifers (barrier, floodedness, spread, lava, exclusion, surface level) in caves below sea level, a world from y -64 | mc-26.3, mc-26.4 |
| `condition_hole` | the hole condition | mc-26.3, mc-26.4 |
| `condition_steep` | the steep condition on tall, steep land | mc-26.3, mc-26.4 |
| `condition_temperature` | the temperature condition over biomes near freezing on tall land | mc-26.3, mc-26.4 |
| `flat` | a flat generator: layers stacked from the bottom, an air layer, its biome | mc-26.3, mc-26.4 |
| `functions_choice` | min, max, range_choice, interval_select (its last function too), lerp, sign | mc-26.3, mc-26.4 |
| `functions_rounding` | floor, ceil, round, truncate (with and without multiple), sqrt, log, pow, div, reciprocal | mc-26.3, mc-26.4 |
| `functions_shape` | abs, square, cube, half_negative, quarter_negative, squeeze, clamp, negate | mc-26.3, mc-26.4 |
| `functions_space` | shift_a, shift_b, shift, noise shift fields, distance_to_point, gradient on x and z with tiling, slice | mc-26.3, mc-26.4 |
| `markers` | cache, interpolated (26.3) or upscale with linear axes (26.4), blend_alpha, blend_offset, blend_density, beardifier, old_blended_noise | mc-26.3, mc-26.4 |
| `plain` | noise terrain: gradient, noise, add, mul, constant, a named function, sea level, default block and fluid; one fixed biome | mc-26.3, mc-26.4 |
| `plain_legacy` | the same land with legacy_random_source true | mc-26.3, mc-26.4 |
| `rule_bandlands` | the bandlands rule | mc-26.3, mc-26.4 |
| `rule_ore_vein` | the ore_vein rule underground | mc-26.3, mc-26.4 |
| `rules_biome` | the biome condition by list and by tag, a named rule and a named condition, over a checkerboard | mc-26.3, mc-26.4 |
| `rules_depth` | sequence, condition, block; stone_depth (floor, ceiling, offset, surface depth, secondary range), y_above (multiplier, add_stone_depth), water, not | mc-26.3, mc-26.4 |
| `rules_noise` | noise_threshold (2D and 3D), vertical_gradient, a y_above relative to sea level | mc-26.3, mc-26.4 |
| `rules_preliminary` | above_preliminary_surface over the router chunk_surface_level (find_top_surface) | mc-26.3, mc-26.4 |
| `source_checkerboard` | a checkerboard biome source (scale 2, four biomes) | mc-26.3, mc-26.4 |
| `source_multi_noise` | a multi_noise biome source with a list of its own over the router's climate functions (depth from height) | mc-26.3, mc-26.4 |
| `spline` | spline with a nested spline, named functions as coordinates | mc-26.3, mc-26.4 |
| `upscale_b_spline` | upscale, every axis b_spline_cubic (cells 8, 4, 8) | mc-26.4 |
| `upscale_cosine` | upscale, every axis interpolate_cosine (cells 8, 4, 8) | mc-26.4 |
| `upscale_cubic` | upscale, every axis interpolate_cubic (cells 8, 4, 8) | mc-26.4 |
| `upscale_linear` | upscale, every axis interpolate_linear (cells 8, 4, 8) | mc-26.4 |
| `upscale_mixed` | upscale with a mode and cell size of its own on each axis | mc-26.4 |
| `upscale_nearest` | upscale, every axis nearest_neighbor (cells 8, 4, 8) | mc-26.4 |
| `warp_constant` | domain_warp with constant offsets | mc-26.4 |
| `warp_function` | domain_warp with functions as offsets | mc-26.4 |

## How it is measured

`engine-mod/parity`'s `WorldgenParityTest` (`msm_parity_tests:worldgen_parity_test_measures_every_dimension`). The parity jar carries `expectations.json` and its target id; this version's `lowered/data/` (and `vanilla/data/`) are mod data of a jar of their own, `msm_worldgen_parity_fixture` (the parity build's `worldgenFixtureJar` task, B581), which only the `worldgenParity` and `worldgenVanilla` tasks load, so the fixture's own values for `minecraft:surface` and the other noise ids are never active in another parity run. The GameTest server makes no level of a data pack dimension and its world has one fixed seed, so for each dimension and seed the test parses the dimension with the server's registries and builds a level of its own whose `getSeed()` is that seed (the version seam `WorldgenLevels`; only vanilla constructors and methods are called). The level's own chunk pipeline makes the four column chunks to the `terrain` status (land, aquifers and surface; no carvers or features in the fixture). Biome cells come from fresh chunks after the generator's biome step alone; on every run the test checks that step against the level's own column chunks, cell by cell. Without `MSM_WORLDGEN_PARITY_WRITE` the measurements must equal the target's section exactly.

```sh
cd engine-mod
./gradlew -p parity worldgenParity [-Pmc=26.4]                         # check (about 3 to 5 minutes since B1041)
./gradlew -p parity worldgenParity [-Pmc=26.4] -PupdateWorldgenParity  # rewrite this version's section
```

The task runs `tools/run-fabric-server` on a production GameTest server with the fixture jar as the mod and the parity jar as the tests (it needs `node` and JDK 25). After changing `make_fixture.py`, run it, then the task with `-PupdateWorldgenParity` on both versions. CI's `engine-mod` job runs the check on every version.

## Carved cells (B1041)

`WorldgenParityTest.measuresCarvedCells` (in the same task) measures what the carvers do, by the twin method of the spike B1030 (S24): for every `vanilla/` test dimension but the End (vanilla's own noise settings and biomes, so vanilla's own carvers) and each of ten seeds (0, 12345, -7046235981325167892, 1, 2, 3, 42, 2026, -12345, 987654321), the 36 chunks of four clusters of 3 x 3 (centres (-40, -40), (40, -40), (-40, 40), (40, 40)) at the `terrain` status, against the same chunks of a twin level: the same noise settings and seed over the fixture's own biome `worldgen_parity:meadow`, which has no carvers. A cell is carved where its class (solid, water, lava, air) differs and it is not solid in the level. Written to each target's `carved` section of `expectations.json`: the count of every chunk, and for the first three seeds the centre chunks' carved cells as runs (column = local x * 16 + local z, lowest y, length, class taken). Counts and positions only, never vanilla's land. The check compares them exactly.

`@msm/terrain`'s `parity.test.ts` plays them through the engine's carvers (`carvedCells`, the views' own path) with the Loom cache's client jar of the target's version (skipped without it), at the gate of ADR 0139 D19 on the three seeds: the per-chunk carved share's mean within 25 % and its 90th percentile within 40 % of the game's, the fill agreement of the cells both carve at least 85 %, the cell match reported; and the long-run ratio (the engine's mean share over the game's at all ten seeds) between 0.85 and 1.18 (B1046; 0.75 to 1.33 before). `TERRAIN_PARITY=1` prints every source.

Measured 2026-12-07 by B1041, before the recalibration (both targets within a point of each other; 26.3 shown; the last column is superseded by B1046, below):

| Dimension | Game mean / p90, three seeds | Engine against it | Fill | Ten seeds: game mean | Engine/game, ten seeds |
|---|---|---|---|---|---|
| `overworld_plains` | 0.737 % / 1.959 % | +12.9 % / -10.2 % | 100 % | 0.716 % | **1.434** |
| `overworld_climate` | 0.738 % / 1.959 % | +12.8 % / -10.2 % | 100 % | 0.717 % | **1.433** |
| `overworld_checker` | 0.737 % / 1.959 % | +12.9 % / -10.2 % | 100 % | 0.716 % | **1.434** |
| `large_biomes_forest` | 0.683 % / 1.681 % | +14.2 % / -2.2 % | 100 % | 0.702 % | **1.398** |
| `amplified_meadow` | 0.736 % / 1.813 % | +21.6 % / +3.9 % | 100 % | 0.787 % | **1.436** |
| `caves_plains` | 0.561 % / 1.461 % | +11.8 % / +6.3 % | 100 % | 0.575 % | 1.320 (26.4: 1.285) |
| `floating_islands_plains` | 0.404 % / 1.151 % | -5.6 % / -2.5 % | 100 % (of 4 cells) | 0.515 % | 1.200 |
| `nether_wastes` | 1.806 % / 6.120 % | -12.7 % / -33.5 % | 100 % | 2.035 % | 0.863 (26.4: 0.837) |

At B1041 every source met D19's gate on the three seeds, but five of the overworld sources carved 1.40 to 1.44 times the game's long-run share: B1036 had calibrated on the three gate seeds, which are a little above the game's long run. The cell match is 0.05 to 1.5 % (about right in other places, as S25 found).

**Since B1046** (ADR 0139 D19 as built; `packages/terrain/src/carvers/walk.ts` refitted on the seven seeds that are not the gate's, the stream chosen on the three gate seeds): the engine carves **0.88 to 1.00 times** the game's long-run share for every overworld source on both targets (on the fit seeds: amplified 0.98, plains 1.01, large biomes 0.98, caves plains 0.85 to 0.88), and every source still meets the gate on the three seeds. **Held** in `parity.test.ts` at their readings, with their reasons: `floating_islands_plains` 0.815 on both targets (it carves short whatever the walk; cause unknown) and `nether_wastes` 0.847 on 26.4 (0.874 on 26.3, within the band). The design fixture reads 1.047 to 1.078 (`fixtures/world-designer-parity`).

## On the 26.4 release (B1215)

Measured again on Minecraft 26.4, the release, on 2026-12-10 (`-Pmc=26.4`, Fabric API `0.169.3+26.4`). Of the release's data files only the seven vanilla noise settings changed against snapshot-7, and only in their `debug_functions` labels (`docs/reference/spikes/b1215/`).

- **The fixture's 29 dimensions:** the same as on snapshot-7, cell for cell and run for run (the check passed with the snapshot's section unchanged). Through the engine: biomes 97.65 % (reported: the checkerboard 90.33 %, the multi-noise source 60.83 %, as on snapshot-7), cells 99.95 %, height exact 99.95 %, top four 96.14 %; so `terrainPreview.approximate` keeps `biome_layout` on 26.4.
- **Carved cells:** the release carves less than snapshot-7 in the two dimensions with a roof and as 26.3 does: `caves_plains` 203,541 cells over the ten seeds (snapshot-7 209,146, 26.3 203,563) and `nether_wastes` 480,025 (495,211, 480,038); every other source within 20 cells of snapshot-7. The `carved` section of 26.4 was rewritten (`-PupdateWorldgenParity`); nothing else moved. A change in the game's code: the carvers' files are the snapshot's. Through the engine (`TERRAIN_PARITY=1`): long-run ratios 0.986 amplified, 0.905 caves plains, 0.815 floating islands, 0.969 large biomes, 0.874 the Nether, 0.993 to 0.995 the three overworld sources, every source within D19's gate on the three seeds; the Nether's 0.874 on 26.4 is now the default's and inside the band, so its hold in `parity.test.ts` (0.847) is no longer needed.
- **The vanilla step:** biomes 100 % on every source but the checkerboard (89.83 %) and the climate source (97.33 %), both reported for the approximate layout; cells 99.15 % over all but the End (99.17 to 99.78 % a source, the Nether 96.84 % reported); height exact 97.33 to 100 %; the End 52.17 % biomes, 52.00 % heights, reported; all but the End: biomes 98.40 %, cells 99.15 %, height exact 98.63 %.

## The vanilla step (B581)

```sh
cd engine-mod
./gradlew -p parity worldgenVanilla [-Pmc=26.4]     # writes engine-mod/parity/build/worldgen-vanilla/measured.json
cd ..
MSM_WORLDGEN_VANILLA="$PWD/engine-mod/parity/build/worldgen-vanilla/measured.json" \
  pnpm --filter @msm/terrain exec vitest run test/vanilla-parity.test.ts
```

`WorldgenParityTest.measuresVanillaSettings` measures the `vanilla/` test dimensions as above into that file (never committed: it holds vanilla's land), and the engine plays it with the vanilla files of the Loom cache's client jar of the same version. The test prints every rate and fails only below D13's floor for this step (biome cells 99.5 % where the target's biome layout is not approximate, cells of the same class 98 %, surface height exact 85 %); the End is reported while the target marks it approximate. CI's `engine-mod` job runs both on every version.

## Checked against real worlds (B579)

`check_real_world.py` makes the same dimensions in an ordinary world of the plain vanilla dedicated server with a given seed and compares the column chunks with `expectations.json`. On 2026-11-22, every dimension, 100 columns each: 26.3 with seed 0 (21 dimensions) and 26.4-snapshot-7 with seed -7046235981325167892 (29 dimensions) gave no miss. The only differences were grass under water or lava that random ticks had turned to dirt while the world ran (the script counts them apart: 23 and 17 columns in `aquifers`, 0 to 5 elsewhere). The project also loads in MSM with no problem, validates against the targets' schemas with none, and MSM's data pack export of it equals `lowered/data/` file for file (checked with the exporters' test helpers the same day).

```sh
JAVA_HOME=<jdk 25> python3 fixtures/worldgen-parity/check_real_world.py --target mc-26.3 --minecraft 26.3 \
  --pack-format 121 --seed 0 --dims plain,rules_biome,aquifers --work <scratch folder>
```

The pack format is the target's data pack format (`packages/targets`); the server jar is the one `tools/run-fabric-server` caches. Delete the work folder afterwards.

## On Minecraft 1.21.11 (B1383)

No 1.21.11 project yet: the fixture's dimensions use density functions, named surface rules and conditions, ore veins by a surface rule and noise shapes 1.21.11 lacks (`node tools/check-project/index.ts` on a 1.21.11 copy names each), so `make_fixture.py` needs a 1.21.11 set of dimensions of its own before `worldgenParity` can record one; until then the step fails on 1.21.11 with "no worldgen_parity dimension". `worldgenVanilla` (MSM's own test dimensions over vanilla's noise settings, `vanilla/`) runs on 1.21.11: its one GameTest passes, and `@msm/terrain`'s `vanilla-parity.test.ts` with the 1.21.11 Loom jar passes 11 of 11 (all but the End: biomes 100.00 %, cells 99.15 %, height exact 98.63 %, within one 99.08 %, top four 98.30 %; the End reported). The 1.21.11 `WorldgenLevels` seam gives the biome step's chunk a noise chunk with the empty beardifier first: 1.21.11's step otherwise asks the level for the structures around the chunk and never returns on the server thread.
