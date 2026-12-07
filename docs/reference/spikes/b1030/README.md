# B1030 spike: the Nether, the End and carvers, measured on the game

Answers S13 to S29 of the World designer part 2 plan (`PLAN-world-designer-2.md`, folded into ADR 0139 "Part 2" and deleted at its close, B1044) for [ADR 0139](../../../adr/0139-world-designer.md) part 2, measured on 2026-12-07 on this cloud machine (4 cores, 15 GB, shared with other workers) for the targets 26.3 and 26.4-snapshot-7. Nothing here is built, linted or shipped, and no real build refers to `spike-src/`.

Clean room: the designs are MSM's own files written by hand (`spike-src/make_designs.py`) or by the worldgen plugin's own `lowerWorldDesign` (`spike-src/lower_overworld.ts`, the product code called, never edited); vanilla files are named by id only. The carver prototype (`spike-src/carver-proto/`) was written from the carver files' fields and from S24's observations only; no Mojang method body was read. Vanilla files were read at run time from the user's jars (the prepared server jars and the Loom cache's client jars) and never written into this folder; `results/` holds ids, numbers and observed cell positions, no vanilla file.

## What was run

- **Designs, per target** (`spike-src/make_designs.py`, 27 designs and five play World Types; `spike-src/lower_overworld.ts`, 34 overworld designs): the Nether as Minecraft's by id (`n_vanilla`), Minecraft's land with biomes of its own (`n_vset_*`: one, three and five biomes over vanilla's Nether climate, one over the wrong table, one biome everywhere) and an **MCSuperMods Nether** recipe (`n_msm_*`: the base, each control at a low and a high end, one, three and five biomes, and a roof of 256 in a dimension type of its own); the End as Minecraft's (`e_vanilla`), vanilla's `end` settings with a data biome source and no `the_end` (`e_outer_mix`), and an End of its own (`e_own_*`: own noise settings naming vanilla's island density by id, a distance mask that keeps `the_end` in the middle, and outer island terms); the carver designs (Blank, caves many, a land kind of my own with and without carvers, the same without rivers as the control, and a checkerboard of the two kinds); the mountain designs (How tall are the mountains from 60 to 640 on Blank and on a mountain world; How jagged from 0 to 16 on both). Noise ids are named by their parameters, so variants share their random fields (B920 S1's method).
- **On the real game** (`spike-src/java/B1030SpikeTest.java`, a GameTest built against a scratch copy of `engine-mod/parity` with its `WorldgenLevels` seam, run by `tools/run-fabric-server`): per design and seed (0, 12345, -7046235981325167892) a level of its own through the seam. Jobs: `sweep` (S29: vanilla's overworld parameter list swept along continentalness), `nether` (S15 to S17: 16,384 climate samples, a 64 x 64 biome grid, two transects, and 36 chunks at the terrain status), `end` (S19, S20: the biome grid, the middle and outer columns, the fight's observable parts), `carvers` (S24, S26: 36 chunks at the terrain status against a twin, cells kept for 18), `strip` (S25: 128 chunks across a checkerboard edge) and `heights` (S28: B920's grid of 100 chunks). 70 jobs a target.
- **The carved cells** (S24): the terrain status runs the noise, the surface and the carvers in one step (verified at implementation: `ChunkGenerator.buildTerrain` has no public "before carving" step), so each chunk is generated twice: in the design's level and in a twin level with the same noise settings and seed over a fixed biome source of a biome with no carvers (`b1030ow:nocarve`). The carved cells are the cells whose class (solid, water, lava, air) differs. The control `c_own_off_dry` (no carver anywhere, no river) reads exactly 0 carved cells on both targets at every seed, and a first method (the base columns) gave the same numbers.
- **Play checks** (S13, S14, S18, S21; `spike-src/java/B1030Probe.java` on a dedicated Fabric server per World Type, seed 12345, structures on): a Nether portal built at (800, ground, 400) and crossed there and back by `PortalForcer`'s search, the Nether's rules (water from a bucket, beds, piglins, respawn anchors), structure starts at the potential chunks of `minecraft:nether_complexes` and `minecraft:end_cities`, a fake player sent into the End, the dragon, its pillars and crystals, the dragon killed, the exit portal, the first gateway and where it leads.
- **The carver prototype** (S25, `spike-src/carver-proto/`): caves and canyons as walks of spheres from the carver files' fields (probability, count, heights, radii, the canyon's shape), seeded per source chunk from the world seed by a stream of its own, carving only solid cells, filled by S26's observations; scored by `score.ts` against S24's cells, the walk lengths calibrated on the carved shares.
- **Speeds** (S27) in a Web Worker of Electron 45.2.2 (Chrome 156) as B920 S9 did (`spike-src/s27/`), over `@msm/terrain`'s source bundled by esbuild, on the Blank design with a fresh world per measure.
- The machine was shared with other workers throughout; times are pessimistic.

## Findings that change the plan

1. **The Nether can be the design's own on both targets** (S13 to S17, S22): a stem with noise settings and a biome source of its own (or vanilla's settings by id with its own biomes) loads, portals link both ways at the 8 x scale, fortresses and bastions start, and the Nether's rules hold. Every control of the MCSuperMods Nether moves its measure in its stated direction at every seed on both targets. Its recipe names **no Minecraft data id** (only blocks and biomes), so it previews without the Minecraft folder and B937's stand-ins need not grow.
2. **A Nether dimension type of the design's own works** (S14) when it states the Nether's rules as its own attributes: portals link (the portal was found at y 146 under a logical height of 192), water evaporates, beds are destroyed, piglins stay. The roof can also move within vanilla's type (height 256) without one.
3. **The End needs its own noise settings, not vanilla's** (S18, S20): with vanilla's `end` settings by id and a data biome source the middle island cannot keep `the_end` (the settings carry nothing that marks the middle), and without `the_end` there the dragon spawns but **the pillars are not built and there are no crystals**. An End of the design's own that names vanilla's island density functions by id and puts a distance mask in the router's `continents` keeps `the_end` in the middle exactly where vanilla has it, and the whole fight works: the dragon at the first entry, 10 pillars with obsidian and 10 crystals, the exit portal after the kill, gateways to the outer islands, End cities.
4. **Outer island terms are sound for two of three** (S19): bigger (+0.1) and fewer (-0.1) move the outer land share by +17 % and -17 % with the middle untouched (every middle column the same as vanilla's); "more" (an own noise adding islands) moved it only +6 %.
5. **Carvers cannot be drawn exactly from the data format and observation** (S25): the prototype matches the game's carved share (overworld mean within 1 to 25 %, Nether within 7 %), but only 1 to 2 % of the cells. D19's outcome is **about right**, gated on the per-chunk carved share. The game carves the same cells on 26.3 and 26.4 (99.9 % on every overworld source), so one engine stage serves both targets.
6. **Carved cells take the fluid the noise settings would put there** (S26): carvers replace only solid cells; below y = min_y + 10 in the overworld (y -55 and lower) and below the Nether's sea level they fill with lava; elsewhere water where the aquifer floods (under the sea, beside water) and air otherwise. The engine's aquifer already answers this.
7. **The full Height pass cannot afford carving** (S27): +1.2 s on 0.55 s. The Side cut (+10 to 12 %) and Try it's ground (+1.3 to 1.5 %) can.
8. **F3 was the fixture's sampling, not the controls** (S28): on B920's grid of 100 chunks today's ranges already move h95 by +81 % (How tall are the mountains, 110 to 290). How jagged needs a wider range (16) to move land roughness by +24 %. The lower end of How tall are the mountains can go to 60; the upper cannot pass 290 on Blank without reaching the build limit.
9. **The sea thresholds are the same on both targets** (S29): -0.455, -0.19 and -0.11, exact.

## S13 The Nether of a design: loading, portals, structures

Each World Type is a whole world on a dedicated server (seed 12345). Its portal was built at (800, ground, 400) in the overworld; the forcer's search found or made the Nether portal and the way back found the same overworld portal (distance 0). The Nether's rules are read from the Nether level's environment attributes and checked in play: a water bucket emptied in the Nether leaves air, a piglin in the Nether stays and one in the overworld zombifies. Structure starts are counted at the 36 potential chunks of `minecraft:nether_complexes` (fortresses and bastions) and the 119 potential chunks of `minecraft:end_cities` within the probed regions.

The World Types (`b1030:play_*`, `spike-src/make_designs.py`):

- `normal`: Minecraft's own (`minecraft:normal`), the control.
- `play_a`: the Nether as Minecraft's land with an own three-biome mix (50, 30, 20 over vanilla's Nether climate); the End as vanilla's `end` settings with the four outer biomes by the router's `erosion` and no `the_end`.
- `play_b`: the MCSuperMods Nether (type `minecraft:the_nether` by id); an End of its own, `the_end` kept in the middle.
- `play_c`: the MCSuperMods Nether with its roof at 256 in a dimension type of its own (S14); an End of its own with more outer islands.
- `play_d`: no Nether and no End stem (S21).
- `play_e`: the Nether as Minecraft's land with warped forest everywhere; an End of its own with end_highlands outside the middle.

26.3 (`results/mc-26.3/s13-s21-play.json`):

| World Type | Levels | Nether portal found (back, blocks) | Nether rules | Fortress / bastion starts of 36 | Dragons | Pillars / crystals | Exit portal blocks | Gateway exit (block) | End cities of 119 |
|---|---|---|---|---|---|---|---|---|---|
| normal | overworld, the_end, the_nether | 105, 73, 47 (back 0.0) | yes | 15 / 21 | 1 | 10 / 10 | 20 | 983 (end_stone) | 12 |
| play_a | overworld, the_nether, the_end | 105, 73, 47 (back 0.0) | yes | 8 / 28 | 1 | 0 / 0 | 20 | 983 (end_stone) | 12 |
| play_b | overworld, the_end, the_nether | 93, 32, 39 (back 0.0) | yes | 15 / 21 | 1 | 10 / 10 | 20 | 983 (end_stone) | 12 |
| play_c | overworld, the_end, the_nether | 116, 146, 62 (back 0.0) | yes | 15 / 21 | 1 | 10 / 10 | 20 | 983 (end_stone) | 12 |
| play_d | overworld | - | - | - | - | - / - | - | - | - |
| play_e | overworld, the_end, the_nether | 105, 73, 47 (back 0.0) | yes | 8 / 28 | 1 | 10 / 10 | 20 | 983 (end_stone) | 12 |

26.4-snapshot-7 (`results/mc-26.4/s13-s21-play.json`), the same in every cell:

| World Type | Levels | Nether portal found (back, blocks) | Nether rules | Fortress / bastion starts of 36 | Dragons | Pillars / crystals | Exit portal blocks | Gateway exit (block) | End cities of 119 |
|---|---|---|---|---|---|---|---|---|---|
| normal | overworld, the_nether, the_end | 105, 73, 47 (back 0.0) | yes | 15 / 21 | 1 | 10 / 10 | 20 | 983 (end_stone) | 12 |
| play_a | overworld, the_nether, the_end | 105, 73, 47 (back 0.0) | yes | 8 / 28 | 1 | 0 / 0 | 20 | 983 (end_stone) | 12 |
| play_b | overworld, the_nether, the_end | 93, 32, 39 (back 0.0) | yes | 15 / 21 | 1 | 10 / 10 | 20 | 983 (end_stone) | 12 |
| play_c | overworld, the_end, the_nether | 116, 146, 62 (back 0.0) | yes | 15 / 21 | 1 | 10 / 10 | 20 | 983 (end_stone) | 12 |
| play_d | overworld | - | - | - | - | - / - | - | - | - |
| play_e | overworld, the_end, the_nether | 105, 73, 47 (back 0.0) | yes | 8 / 28 | 1 | 10 / 10 | 20 | 983 (end_stone) | 12 |

- **Loads on both targets:** every stem of a design's own (vanilla's settings with own biomes: play_a and play_e; the MCSuperMods Nether: play_b and play_c) loads with the dimension type `minecraft:the_nether` by id, and the GameTest made a level for every Nether design on both targets (`results/<target>/s15-s17-nether.json`).
- **Portals:** linked there and back at the coordinate scale (8): the overworld portal at x 804, z 396 found or made its Nether portal near x 100, z 50 (the forcer's own search radius decides the exact spot: (105, 73, 47) in Minecraft's Nether, (93, 32, 39) on the MCSuperMods Nether's lava sea shore), and the way back reached the same overworld portal.
- **Structures:** fortresses and bastions start in a design's own Nether where its biomes allow them, as vanilla's structure sets say: the MCSuperMods Nether with all five biomes 15 fortresses and 21 bastions of 36 as Minecraft's own; the three-biome mix (play_a) and warped forest everywhere (play_e) 8 and 28 on both targets (and Nether fossils where soul sand valley lies).
- **Verdict: go.**

## S14 A Nether dimension type of the design's own

`b1030:nether_tall` (`spike-src/make_designs.py`, `NETHER_TYPE`): height 320, logical height 192, coordinate scale 8, `has_ceiling`, the Nether's light and the Nether's rules as attributes of its own (`water_evaporates`, the bed rule with `destroy_on_use`, `piglins_zombify` false, `respawn_anchor_works`, `fast_lava`, the Nether's sky light), `timelines` `#minecraft:in_nether`; with the MCSuperMods Nether's roof at 256 (play_c, and the GameTest's `n_msm_tall`).

- It loads on both targets; the level reports height 320 and logical height 192.
- Portals link both ways: the Nether portal was made at (116, 146, 62), above vanilla's logical height of 128, so the type's own logical height is what the forcer uses.
- The rules hold as stated: water evaporates, beds are destroyed on use, piglins do not zombify, respawn anchors work.
- The roof at 256 stands (roof top 255, ceiling 237 to 245 in the GameTest on both targets).
- Without a type of its own the roof can still move within vanilla's type (height 256): The roof 96 to 192 worked with `minecraft:the_nether` by id (S15), and portals there stay below y 128.
- **Verdict: go with a change.** D16's own roof is sound, but the own type must state every Nether rule as an attribute value of its own (a type cannot inherit them by id), and its logical height decides how high portals may be made. Offer it only for a roof above 256 (the Nether's own height); below that, The roof moves the noise settings' height inside `minecraft:the_nether`.

## S15 The MCSuperMods Nether's controls

The recipe (`msm_nether` in `spike-src/make_designs.py`): caverns where a three-octave noise (first octave -6, amplitudes 1, 0.5, 0.25) is below a threshold; solid near the floor (a gradient from y 0 to 20) and under the roof (the last 24 blocks below the noise height); the lava sea as the noise settings' sea level with `default_fluid` lava and no aquifers; bedrock floor and roof rules of its own (`vertical_gradient` with `above_bottom` 0 to 5 and `below_top` 5 to 0); the rock as the material rule's last block (and `default_block` on 26.3); a climate of two two-octave noises (amplitudes 1, 0.5) at the first octave How big are the biomes. Every value at three seeds (0, 12345, -7046235981325167892), low end / base / high end (`results/<target>/s15-controls.json`):

| Control | Values | Measure | 26.3 | 26.4 | File and field |
|---|---|---|---|---|---|
| How open | -0.25 / 0 / 0.25 | cavern air share between the floor and the ceiling | 0.51-0.77 / 0.64-0.81 / 0.75-0.80 | 0.52-0.77 / 0.64-0.80 / 0.75-0.80 | `density_function/<id>/nether/final_density`: the offset on the cavern noise |
| The lava sea | 16 / 32 / 48 | median top of the lava sea | 15 / 31 / 47 at every seed | the same | `noise_settings/<id>/nether/terrain`: `sea_level` |
| The roof | 96 / 128 / 192 | median top of the roof | 95 / 127 / 191 at every seed | the same | `noise_settings/<id>/nether/terrain`: `noise.height` (the roof rule's `below_top` follows) |
| The rock | netherrack / blackstone | share of the solid band | 99.8-99.96 % netherrack / 99.8-99.96 % blackstone | 99.2-99.96 % / the same | `noise_settings/<id>/nether/terrain`: the material rule's last block, and `default_block` where the target has it |
| How big are the biomes | -7 / -9 / -11 | biome changes a km | 15.9-17.9 / 3.4-4.0 / 0.9-1.5 | 16.8-17.2 / 3.7-4.3 / 0.9-1.6 | `noise/<id>/nether/temperature` and `humidity`: `firstOctave` (`base_octave`) |

- Every control moves its measure end to end in its stated direction at every seed on both targets. How open at seed 12345 is flat from the base to the high end (0.808 to 0.804): the caverns there are already open; end to end it still rises.
- The lava sea's level also moves the lava share (5 % at 16, 18 % at 32, 30 % at 48 of the band).
- **Verdict: go for all five.** Ranges to offer: How open -0.25 to 0.25, The lava sea 16 to 48 (above 8, below the roof), The roof 96 to 256 in vanilla's type, The rock any solid block (netherrack, blackstone, basalt; the validator rejects a non-solid one), How big are the biomes -7 to -11.

## S16 The allocator over a Nether climate

`results/<target>/s16-nether-climate.json` holds both climates as measured (49,152 samples a design: 16,384 points 48 blocks apart at three seeds), as quantiles and as the share below each value from -1 to 1 by 0.05 (the form of the worldgen plugin's `CLIMATE_CDF`). `results/<target>/s16-shares.json` holds each asked share against the measured share at each seed.

| Mix (asked) | (a) MSM's allocator over MSM's own Nether climate | (b) over vanilla's Nether climate (measured table) | (b) laid over the wrong (MSM) table |
|---|---|---|---|
| one biome | exact | exact | |
| three: 50, 30, 20 | worst seed 1.6 to 1.8 points, mean 0.7 to 0.8 | worst seed 2.7 to 2.9, mean 1.2 to 1.3 | |
| five: 40, 25, 15, 10, 10 | worst seed 2.2 to 2.5, mean 0.8 | worst seed 3.3 to 3.4, mean 0.9 to 1.1 | worst seed 4.9 to 5.2, mean 2.0 to 2.2 |

- The Nether's biomes are big (about four biome changes a km at the base size against the overworld's), so a seed spreads further than B920's mixes; every result with the right table is within D5's 4.3 points for big biomes at every seed, and within 1.3 points on the mean of the three seeds.
- Vanilla's Nether climate is wider than MSM's at the tails (temperature 5th and 95th percentiles -0.52 and 0.54 against -0.48 and 0.44); laid over the wrong table the five-biome mix misses by up to 5.2 points, so the table matters.
- Vanilla's Nether climate table is **the same on 26.3 and 26.4** (every value of the CDF equal), so the fact is one table with the same values in both targets.
- MSM's own Nether climate table is close to the overworld's `CLIMATE_CDF` (the same noise shape); it is a constant of the recipe, measured once (`b1030_n_msm`).
- **Verdict: go for both.** (a) as D16 says; (b) with vanilla's table as the target fact `nether.climate`.

## S17 The Nether's chunk time

Chunk time at the terrain status, the mean of 36 chunks a seed (the twin's time excluded; `terrainChunkMs` in `s15-s17-nether.json`):

| | 26.3 | 26.4 |
|---|---|---|
| Minecraft's Nether (`n_vanilla`) | 20.0 to 25.9 ms | 16.7 to 18.9 ms |
| MCSuperMods Nether (`n_msm`) | 18.2 to 20.1 ms | 17.7 to 19.2 ms |
| MCSuperMods Nether, any control | 13.7 to 25.1 ms | 16.6 to 22.0 ms |

The MCSuperMods Nether is no slower than Minecraft's (no cell cache: its density is small). **Verdict: go.**

## S18 The End of a design and the dragon fight

From the play table above (play_a, play_b, play_c, play_e) and the GameTest's End jobs (`results/<target>/s19-s20-end.json`):

| End | `the_end` in the middle | Dragon at first entry | Pillars with obsidian / crystals | Exit portal after the kill | Gateway leads out | End cities |
|---|---|---|---|---|---|---|
| Minecraft's (normal) | yes | yes | 10 / 10 | yes (20 portal blocks) | 983 blocks, end stone | 12 of 119 |
| Vanilla's `end` settings, four outer biomes by the router's erosion, no `the_end` (play_a, `e_outer_mix`) | no | yes | **0 / 0** (the pillars' positions are listed, nothing is built) | yes | yes | 12 |
| Own End settings with the distance mask (play_b, play_c, play_e, `e_own_*`) | yes, 77 of 81 middle samples as vanilla | yes | 10 / 10 | yes | yes | 12 |

- The pillars and their crystals are the `the_end` biome's own feature: where the middle is not `the_end`, the fight has a dragon and nothing to heal it or stand on. The dragon fight flag itself comes from the dimension type (`has_ender_dragon_fight`), so it is on in every End above.
- Vanilla's `end` noise settings by id cannot keep `the_end` in the middle under a data biome source: their router gives a multi-noise source nothing that marks the middle (`erosion` is the island density; the other climate fields are 0).
- An End of the design's own: noise settings `<ns>:<id>/end/terrain` (vanilla's End shape: height 128, `default_fluid` air, `material_rule` `minecraft:end` by id) whose final density names `minecraft:end/sloped_cheese` and `minecraft:end/islands` by id, wrapped by the outer term; the router's `continents` a distance mask, `clamp((distance_to_point(0, 0, 0) sliced at y 0 - 1024) / 1024, -1, 1)`, so `continents` below 0 inside 1,024 blocks; a multi-noise source with `the_end` at `continentalness` -2 to 0 and the outer biomes at 0 to 2 by `erosion` (highlands above 0.25, midlands -0.0625 to 0.25, barrens -0.21875 to -0.0625, small islands below; with these thresholds `e_outer_mix` lays 98.8 % of the biome grid as vanilla's End on 26.3). The cell cache type is the target's (`interpolated` on 26.3, `upscale` on 26.4). Its middle island is every column the same as vanilla's at every seed.
- On 26.4 the outer biomes of an own End follow vanilla's layout less closely (80.4 % of the biome grid the same as vanilla's End, against 99.95 % on 26.3; the shares within 2.2 points); the middle and the fight are the same.
- **Verdict: go with a change.** "Minecraft's End, my own outer biomes" is offered only as an End of the design's own settings (naming vanilla's density functions by id), never as vanilla's `end` settings with a data biome source.

## S19 Outer island terms

Outer land share: columns at least 1,100 blocks from the middle (15,708 a seed, 64 blocks apart over ±4,096) with any end stone; the middle: 1,089 columns 16 apart over ±256. Mean of three seeds, the same on both targets (`s19-s20-end.json`):

| Design | Outer land share | Outer columns changed against vanilla | Middle columns the same as vanilla |
|---|---|---|---|
| vanilla, own End with no term | 0.439 | 0 | 100 % |
| bigger (+0.1 on the outer density) | 0.513 (+17 %) | 51 % | 100 % |
| fewer (-0.1) | 0.363 (-17 %) | 44 % | 100 % |
| more (an own noise adds island density where it is high) | 0.466 (+6 %) | 9 % | 100 % |
| end_highlands everywhere outside the middle | 0.439 | 0 | 100 % |

- The outer term is masked to 0 inside 1,100 blocks and full from 1,500, so the middle island and the ring around it never change.
- "Bigger" and "fewer" are the two ends of one term: **How much outer island land**, -0.1 to 0.1 on the outer density.
- "More" moved the share only +6 % and its islands are the same islands thickened; it adds nothing that the term does not.
- The outer biomes do not change the land (the End's land does not read its biome): one biome or a mix outside the middle is a biome choice only.
- **Verdict: go for one control** (How much outer island land, -0.1 to 0.1) **and the outer biome choice** (one, or a mix of the four); "more" dropped.

## S20 Keeping `the_end` in the middle

- A multi-noise biome source can keep `the_end` in the middle when the noise settings are the design's own and their router's `continents` carries the distance mask (S18): `the_end` covers the middle as vanilla's End biome source does (inside 1,024 blocks: 77 of the 81 middle samples on both, the four corners at 1,131 blocks outside), the pillars and crystals stand and the fight completes.
- With vanilla's `end` settings it cannot (S18), and without `the_end` the fight has no pillars: **the fight needs it.**
- The whole biome grid of an own End with vanilla's four biomes by `erosion` matches vanilla's End at 99.95 % on 26.3 (80.4 % on 26.4).
- **Verdict: go** with the own settings of S18; the middle radius (1,024 blocks) and the outer term's mask (1,100 to 1,500) are facts of the drafted `end`.

## S21 A World Type without the Nether or the End

`b1030:play_d` lists only `minecraft:overworld`. The server starts with one level; a Nether portal has no destination (the portal block's destination is null: the player stays), and there is no End level (an End portal would have nowhere to send a player; not tried). Recorded only: D17 offers neither, and a World Type always lists all three stems.

## S22 The Minecraft ids a design's Nether and End name

- **MCSuperMods Nether:** no Minecraft data id. It names the dimension type `minecraft:the_nether` by id (the stem's type, which every world has), blocks (`minecraft:netherrack`, `bedrock`, `lava`, the chosen rock) and biomes. Its noises, density functions, bedrock rules and climate are its own. It previews without the Minecraft folder; **B937's stand-ins need not grow.**
- **Minecraft's Nether, my own biomes:** `minecraft:nether` noise settings by id, so its preview needs the folder (L16).
- **The End of the design's own:** `minecraft:end/islands`, `minecraft:end/sloped_cheese` (density functions) and `minecraft:end` (material rule) by id, so it needs the folder (L16).

Every id above is in both targets' vendored registries (`results/<target>/facts-draft.json`, `checked`).

## S23 The parity seam and the dragon fight in a GameTest

- `WorldgenLevels` makes a level from a World Type's `minecraft:the_nether` and `minecraft:the_end` stems on both versions: every Nether and End job ran through it (source `p:<preset>#<stem>`), as did the own dimension type of `n_msm_tall`.
- What a GameTest level shows of the fight: the dimension type's dragon fight flag (true on every End level), the ten pillar positions with their radii and heights (`EndSpikeFeature.getSpikesForLevel`, verify at implementation), obsidian at them once the chunks are decorated, and ten end crystals in the decorated chunks' entities. It does not run the fight: the dragon, the exit portal and the gateways need a player entering the level, which the play probe did on a dedicated server.
- **Verdict: go.** B1041's GameTest checks the middle's biome, the pillars' obsidian and the crystals for every End design; the dragon, the exit portal and the gateways stay in-game checks (the user's), backed by this spike's play probe.

## S24 The game's carved cells

`results/<target>/carvers-<source>.json` (one file a source; B1036 reads them): per seed and chunk the number of carved cells (`changed`; a chunk holds 256 x height cells), and for the first 18 chunks of each seed (54 a source) every carved cell as runs `[column, y0, length, class before, class after]` (column = local x * 16 + local z; classes 0 solid, 1 water, 2 lava, 3 air). `results/<target>/s24-s26-carvers.json` is the summary. Sources: Blank, caves many, a land kind of my own without and with carvers, its control without rivers, `fixtures/worldgen-parity`'s overworld dimensions (plains, the climate fixture, caves, amplified, large biomes, floating islands) and the Nether (Minecraft's, and nether wastes alone).

| Source | Carved share a chunk, mean of each seed (26.3) | 90th percentile | Chunks with none, of 36 |
|---|---|---|---|
| Blank | 0.50 to 0.93 % | 1.2 to 2.1 % | 2 to 5 |
| Caves many | 0.45 to 0.97 % | 1.1 to 2.1 % | 2 to 8 |
| A land kind of my own, carvers on | 0.56 to 1.02 % | 1.4 to 1.9 % | 0 to 7 |
| The same, carvers off | 0 to 0.12 % (rivers carve; see below) | 0 to 0.3 % | 25 to 36 |
| The same, no rivers (control) | 0 | 0 | 36 |
| Minecraft's plains | 0.44 to 0.99 % | 1.1 to 2.1 % | 1 to 5 |
| Minecraft's Nether | 0.84 to 3.24 % | 2.2 to 8.4 % | 5 to 10 |

- 26.4 within 0.1 points of 26.3 for every source. Cell by cell the game carves the same cells on both targets: 99.92 to 99.97 % of carved cells on every overworld source but the caves dimension (97.3 %), and 96.1 % in the Nether (`results/mc-26.4/s24-vs-26.3.json`); the difference is the terrain under the carvers, not the carvers.
- A land kind of my own without carvers still has carved cells where the design's rivers lay `minecraft:river`, whose carvers are vanilla's: a river biome carves. The engine must read the carvers of every biome the source lays, not only the design's own.
- Caves many (noise caves) does not raise the carved share: carvers do not carve what the noise caves already opened.

## S25 The prototype: exact or about right

`results/<target>/s25-prototype.json` (calibrated walk lengths: caves 40 steps, canyons 120, on the overworld sources; the same tuning on 26.4):

| Source | Cell match | Game's share mean / p90 | Prototype's mean / p90 | Fill agreement of shared cells |
|---|---|---|---|---|
| Blank | 2.1 % | 0.72 / 1.76 % | 0.72 / 1.49 % | 97.6 % |
| Caves many | 1.9 % | 0.59 / 1.12 % | 0.64 / 1.47 % | 95.4 % |
| A land kind of my own, carvers on | 1.1 % | 0.65 / 1.36 % | 0.81 / 1.89 % | 100 % |
| Minecraft's plains | 2.4 % | 0.70 / 1.70 % | 0.63 / 1.49 % | 87.8 % |
| Minecraft's Nether | 0.4 % (26.3), 0.5 % (26.4) | 1.71 to 1.78 / 6.1 % | 1.66 / 3.9 % | 100 % |

- **Cell match 0.4 to 2.4 %**, far from D19's 95 %; the per-chunk shares do not correlate (-0.12 to 0.11). The prototype draws caves of the right amount, size and fill in the wrong places.
- What was learned about seeding: carving in a chunk is decided per **source chunk** within a radius (the prototype walks 8 chunks); across the checkerboard edge, carving reached 1 to 5 chunks into squares whose biome has no carvers at every seed (`results/<target>/s25-strip.json`: 9 to 14 of 64 such chunks carved, the farthest 4 or 5 chunks from a square with carvers) and none farther, so **the source chunk's biome decides**, not the carved chunk's. It is a pure function of the world seed, the chunk and the carver files (the same cells on both targets). The order and kind of the random draws are not in the data format, and observation in the spike's time did not recover them.
- Speed: 0.35 to 0.72 ms a chunk in Node at the calibrated tuning.
- **Verdict: about right** (D19's second outcome). Gate B1036 on the per-chunk carved share: the mean within 25 % and the 90th percentile within 40 % of the game's on every source (the prototype's own worst: Blank -1 / -15 %, a land kind of my own +25 / +39 %, the Nether -3 / -36 %), the fill agreement of shared cells at 85 % or more, and report the cell match. Label carved caves "about right" as ADR 0119 D6 labels features. An exact carver would need the random draws' order from a source the clean room allows; none is known.

## S26 Lava, water and air in carved cells

`fillByPlace` and `transitions` in `s24-s26-carvers.json`, on both targets:

- **Carvers replace only solid cells.** No water or lava cell became air or another fluid at any seed (the transitions water to air, lava to air and water to lava are 0 everywhere).
- **Lava below the lava line.** In the overworld every carved cell at y -55 or lower (min_y + 9) is lava and none is air or water (1,492 to 1,493 cells at y ≤ -56 on Blank and plains, all lava); carved air starts at y -54. In the Nether every carved cell at y 31 or lower is lava and every one from y 32 (the sea level) up is air.
- **Higher lava comes from lava aquifers:** carved lava up to y -21 on plains and -34 on Blank, where the aquifer itself is lava.
- **Water where the aquifer floods:** under the sea level carved cells are water or air as the aquifer says (Blank: 29,192 air and 4,729 water), beside water before carving almost always water (259 of 262 on Blank), and elsewhere water only inside flooded aquifers.
- **Verdict:** a carved cell takes what the noise settings' fluid rules give at that cell: the aquifer's answer (with the global lava line at min_y + 10 in the overworld, and the sea level of `default_fluid` lava in the Nether). B1036 asks the engine's aquifer for every carved cell; no `lava_level` field is read (26.x carver files have none).

## S27 Speed in an Electron worker

`results/<target>/s27-timings.json`, Blank, a fresh world per measure (26.3 twice):

| | 26.3 | 26.4 |
|---|---|---|
| Side cut today (256 columns at zoom 4, 1,088 blocks, y step 2) | 296 / 319 ms | 310 ms |
| Prototype on the 68 chunks the cut crosses: cold / warm | 36, 33 / 15, 14 ms (+10 to +12 % / +5 %) | 33 / 15 ms (+11 % / +5 %) |
| Full Height pass today (step 8 over 1,088 x 1,088) | 561 / 560 ms | 551 ms |
| Prototype on its 4,624 chunks | 1,264 / 1,221 ms (+225 %, +218 %) | 1,227 ms (+223 %) |
| Try it's ground today (3 x 3 chunks: surface, then features) | 201 + 210 / 220 + 202 ms | 193 + 198 ms |
| Prototype on the ground's window | 6.0 / 5.4 ms (+1.5 %, +1.3 %) | 5.6 ms (+1.4 %) |

The prototype ran at its default walk lengths (caves 90 steps); the calibrated 40 cost less.

- **Verdict:** the Side cut with carving is within D27's 1.5 times (1.11), the ground within 1.3 times (1.02): go. The full Height pass is not (3.2 times): **Height keeps today's picture and says so** (D20's fallback); a ravine-only pass is not measured here.

## S28 Wider ranges for the two weak controls

Base-column heights on B920's grid (100 chunks, 25 clusters of 2 x 2 chunks 640 blocks apart, 16 columns each; three seeds), the same on both targets to the block (`results/<target>/s28-ranges.json`). h95 and land roughness (mean height step between neighbouring land columns) are the means of three seeds; "at the limit" counts columns at y 319 at each seed.

**How tall are the mountains** (Blank: How much land 0, top as given; a mountain world: How much land 0.35):

| Top | Blank h95 | Blank at the limit | Mountain world h95 | Mountain world at the limit |
|---|---|---|---|---|
| 60 | 81.3 | 0, 0, 0 | 97.7 | 0, 0, 0 |
| 110 (today's low end) | 94.7 | 0, 0, 0 | 124.0 | 0, 0, 0 |
| 200 (Blank) | 132.4 | 0, 0, 0 | 176.7 | 0, 0, 0 |
| 290 (today's high end) | 171.0 | 0, 0, 0 | 228.4 | 60, 0, 0 |
| 350 | 196.4 | 4, 0, 0 | 264.4 | 64, 53, 0 |
| 400 | 216.4 | 30, 0, 0 | 287.7 | 102, 60, 37 |
| 520 | 255.0 | 89, 0, 20 | 319 | 138, 85, 153 |
| 640 | 268.7 | 106, 0, 148 | 319 | 207, 159, 314 |

- Today's range (110 to 290) moves h95 by **+81 %** on Blank (+84 % on the mountain world) on this grid. B928's +1.3 % (76 to 77) came from the parity fixture's four clusters of 3 x 3 chunks, which hold almost no mountains: a sampling artefact, not a weak control.
- 60 at the low end moves h95 a further -14 % on Blank without anything breaking; 350 reaches the build limit on Blank at one seed. On a mountain world 290 already reaches it at one seed (60 columns), as it does today.
- **Verdict: go with a change:** the range 60 to 290 (h95 81 to 171 on Blank, +110 %); the high end stays 290; the validator may say "the peaks may reach the build limit" when How much land is high and the top is above 200 (a suggestion, not measured further). B1041 samples this control on B920's grid, not on four clusters.

**How jagged** (Blank, top 200; a mountain world, top 290):

| Jagged | Blank land roughness | Blank h95 | Mountain world land roughness | Mountain world at the limit |
|---|---|---|---|---|
| 0 | 1.378 | 131.5 | 2.196 | 51, 0, 0 |
| 0.6 (Blank) | 1.379 | 132.4 | 2.199 | 60, 0, 0 |
| 3 (today's high end) | 1.396 (+1.3 %) | 134.4 | 2.242 (+2.1 %) | 64, 0, 0 |
| 6 | 1.437 (+4.3 %) | 137.4 | 2.320 (+5.6 %) | 64, 0, 0 |
| 10 | 1.513 (+9.8 %) | 140.7 | 2.460 (+12.0 %) | 64, 5, 0 |
| 16 | 1.702 (+23.5 %) | 145.0 | 2.722 (+24.0 %) | 64, 17, 0 |

- Today's 0 to 3 moves land roughness by 1 to 2 %. 16 moves it by +24 % on both lands; Blank never reaches the build limit (its highest column 222); on the mountain world the limit is the top's doing (51 columns at jagged 0).
- **Verdict: go with a change:** the range 0 to 16 (step 0.1 above 3 is enough); old values keep their bytes.

## S29 Minecraft's land's ocean thresholds

`results/<target>/s29-sea-thresholds.json`: vanilla's overworld parameter list (the `minecraft:overworld` preset's biome source, called through the game) swept along continentalness in steps of 0.0005 at 2,268 points of the other parameters; each edge is where the biome changes kind, and it is the same at every row that has it.

| Edge | 26.3 | 26.4 |
|---|---|---|
| mushroom fields to deep ocean | -1.05 | -1.05 |
| deep ocean to ocean | -0.455 | -0.455 |
| ocean to coast or land | -0.19 | -0.19 |
| coast to land | -0.11 | -0.11 |

On 26.3 the first new biome is read at -0.1095 (the edge excluded), on 26.4 at -0.11 itself (included); the threshold is the same number. **Verdict: go:** `minecraftLand.seaThresholds` `{ deepOcean: -0.455, ocean: -0.19, coast: -0.11 }` on both, today's constants of `land-minecraft.ts`, so its bytes stay.

## The drafted facts (D23)

`results/<target>/facts-draft.json` (written by `spike-src/facts.py`, 19 ids checked against `packages/targets/<target>/vendor/mcmeta/registries.json`, none missing). The values are the same on both targets:

```ts
interface WorldDesignerFacts {
  // ...as today, plus:
  readonly minecraftLand: {
    // ...as today, plus:
    /** The continentalness where vanilla's overworld lays deep ocean, ocean and coast (B1030 S29). */
    readonly seaThresholds: { readonly deepOcean: number; readonly ocean: number; readonly coast: number };
  };
  readonly nether?: NetherDesignerFacts;
  readonly end?: EndDesignerFacts;
}

interface NetherDesignerFacts {
  readonly noiseSettings: string; // 'minecraft:nether'
  readonly dimensionType: string; // 'minecraft:the_nether'
  readonly biomeParameterList: string; // 'minecraft:nether' (Minecraft's Nether by id)
  /** The five Nether biomes, sorted by id, with plain names. */
  readonly biomes: readonly { readonly id: string; readonly name: string }[];
  readonly carvers: readonly string[]; // ['minecraft:nether_cave']
  /** Vanilla's Nether climate: the share below each value from -1 to 1 by 0.05 (S16 b). */
  readonly climate: {
    readonly temperature: readonly (readonly [number, number])[];
    readonly vegetation: readonly (readonly [number, number])[];
  };
}

interface EndDesignerFacts {
  readonly noiseSettings: string; // 'minecraft:end' (Minecraft's End by id)
  readonly dimensionType: string; // 'minecraft:the_end'
  readonly materialRule: string; // 'minecraft:end'
  readonly middleBiome: string; // 'minecraft:the_end'
  /** The four outer biomes, sorted by id, with plain names. */
  readonly outerBiomes: readonly { readonly id: string; readonly name: string }[];
  readonly islands: string; // 'minecraft:end/islands'
  readonly slopedCheese: string; // 'minecraft:end/sloped_cheese'
  readonly middleRadius: number; // 1024: the_end inside it (observed, S20)
  readonly outerFrom: number; // 1100: the outer term starts
  readonly outerFull: number; // 1500: the outer term at full weight
}
```

- `seaThresholds`: deepOcean -0.455, ocean -0.19, coast -0.11.
- `nether.biomes`: basalt_deltas (Basalt deltas), crimson_forest (Crimson forest), nether_wastes (Nether wastes), soul_sand_valley (Soul sand valley), warped_forest (Warped forest).
- `nether.climate`: the 41-value tables of `s16-nether-climate.json` (`b1030_n_vanilla`, `temperatureCdf` and `humidityCdf`).
- `end.outerBiomes`: end_barrens (End barrens), end_highlands (End highlands), end_midlands (End midlands), small_end_islands (Small End islands).
- The outer biomes' `erosion` thresholds of S18 (0.25, -0.0625, -0.21875) are the recipe's constants, read from the island density's observed range; they are not a target fact.
- MSM's own Nether climate table (`b1030_n_msm` in `s16-nether-climate.json`) is a constant of the recipe, not a fact.

## What this changes in each brief

- **B1031** (first paint): nothing.
- **B1032** (facts): the interfaces above, with the values of `facts-draft.json` on both targets; `seaThresholds` under `minecraftLand`; the id test covers the 19 ids; `nether.climate` holds two 41-value tables.
- **B1033** (format):
  - `nether?`: `kind` `minecraft` | `minecraft_biomes` | `msm`; for `minecraft_biomes` the biomes as `mix` or `fixed`; for `msm` the five controls with S15's ranges (`open` -0.25 to 0.25, `lava_sea` 16 to 48, `roof` 96 to 256, `rock` a block id, `biome_size` -7 to -11) and the biome mix; the own dimension type only with a roof above 256 (S14), so the format holds the roof up to 320 at most and says so.
  - `end?`: `kind` `minecraft` | `own`; for `own` `outer_islands` -0.1 to 0.1 and `outer_biomes` as `mix` or `fixed` over the four outer biomes. No "more islands".
  - `mountain_top` 60 to 290 (today 110 to 290 in the designer, `-2032..2031` in the mcdoc); `jagged` 0 to 16 (today `0..3`).
- **B1034** (lowering):
  - `design/nether.ts`: the stem by id; vanilla's settings by id with points laid over `nether.climate`, or `fixed`; MSM's recipe as `spike-src/make_designs.py` `msm_nether` (its own bedrock rules, no Minecraft data id), with an own dimension type only for a roof above 256 that states every Nether attribute and the logical height.
  - `design/end.ts`: only the own End of S18 (`<ns>:<id>/end/terrain` naming `end.islands`, `end.slopedCheese` and `end.materialRule` by id; the distance mask from `end.middleRadius`; the outer term masked from `outerFrom` to `outerFull`; the target's cell cache type wrapping the final density, as vanilla's End has, which D2's "no cell cache" does not forbid here because no flow writes an End); never vanilla's `end` settings with a data biome source.
  - `land-minecraft.ts` reads `seaThresholds` (same bytes); `land-msm.ts` maps the wider ranges unchanged below today's ends.
  - Validator codes: a Nether biome that is not one of the five; an End outer biome that is not one of the four; `the_end` asked as an outer biome; a roof that does not fit the type; a target without `nether` or `end`.
- **B1035** (designer): The Nether group with the five controls of S15; The End group with **How much outer island land** and the outer biomes (one sentence on the middle staying Minecraft's); the End's preview needs the Minecraft folder (vanilla's density functions by id) and the MCSuperMods Nether does not.
- **B1036** (carvers in the engine): "about right" (S25). Seed per source chunk within 8 chunks, read each source chunk's biome's carver list (any biome the source lays, rivers included), carve only solid cells, fill from the engine's aquifer with the lava line at min_y + 10 and the Nether's lava sea (S26). Tests against `results/<target>/carvers-*.json`: per source the per-chunk carved share's mean within 25 % and 90th percentile within 40 % of the game's, the fill agreement of shared cells at 85 % or more, the cell match reported; one implementation for both targets (S24). Speed gates: Side cut within 1.5 times, ground within 1.3 times (S27 measured 1.11 and 1.02 for the prototype).
- **B1037** (carvers on the map): no carving on the Height pass (S27); the notes say carved caves are drawn about right on the Side cut and the ground; the stand-ins do not grow (S22).
- **B1038** (nearest preset): a World Type whose Nether is an own `msm` recipe of this format may be read back as a design's Nether only if it is byte-equal to a lowering; otherwise D22's rule stands (not offered).
- **B1039** (one map worker): nothing.
- **B1040** (Showcase card): nothing.
- **B1041** (parity on the game): the Nether group (each S15 control at both ends, a three-biome mix over both tables, one biome), the End group (own End with no term, bigger, fewer, one outer biome) with the middle's biome, the pillars' obsidian and the crystals checked in the GameTest (S23); carved cells read by the twin method of S24 (the seam makes the twin level: same settings over a fixed carver-less biome); the mountains control sampled on B920's grid (S28), not on four clusters; the time: a Nether job took 5 to 25 s a design for three seeds, an End job 13 to 21 s, a carvers job 4 to 13 s and a heights job 14 to 22 s (26.4), against B928's 2.6 and 5.1 minutes for the whole step.
- **B1042** (library example): an MCSuperMods Nether draws without the Minecraft folder (S22); an own End in the example needs the folder, so the example keeps Minecraft's End or says so.

## Amendments for the orchestrator

### ADR 0139

- **D16:** the MCSuperMods Nether keeps all five controls with S15's ranges; it names no Minecraft data id (S22). **Minecraft's Nether, my own biomes** is a go over vanilla's Nether climate as the fact `nether.climate` (S16; the same table on both targets). The own dimension type is a go (S14) only for a roof above 256, and states every Nether rule as its own attribute and its own logical height (portals are made up to it); below 256 The roof moves the noise settings' height inside `minecraft:the_nether`.
- **D17:** offered: **An End of my own**, own noise settings naming vanilla's island density functions by id with the middle kept `the_end` (S18, S20), with **How much outer island land** (-0.1 to 0.1) and the outer biomes (one or a mix of the four). Not offered: vanilla's `end` settings with a data biome source (no pillars, no crystals) and "more islands" (+6 %). The End is never left without `the_end` in the middle.
- **D18:** the MCSuperMods Nether draws without the Minecraft folder; the End of my own needs it (vanilla's density functions by id).
- **D19:** the outcome is **about right** (S25): gated on the per-chunk carved share (mean within 25 %, 90th percentile within 40 %), the fill agreement at 85 % or more, the cell match reported; seeding per source chunk within 8 chunks by the source chunk's biome; the fill from the aquifer (S26); one stage for both targets.
- **D20:** the full Height pass does not carve (S27: +225 %); Height keeps today's picture and says so.
- **D23:** the facts as drafted above.
- **D24 (F3):** How tall are the mountains 60 to 290; How jagged 0 to 16; F3's mountain reading was the fixture's sampling.
- **L12:** the End of my own keeps the middle island, its pillars and the exit portal Minecraft's, as observed.
- **L13:** about right, not exact.
- **New limit:** on 26.4 an End of my own lays the outer biomes 80 % like Minecraft's End (99.95 % on 26.3); the middle and the fight are the same.

### The part 2 plan (`PLAN-world-designer-2.md`, since folded into ADR 0139 "Part 2")

- B1032, B1033, B1034, B1035, B1036, B1037, B1041 and B1042 as in "What this changes in each brief"; B1038 gains one sentence; B1031, B1039 and B1040 unchanged.
- Section 7's in-game checks gain: a round trip through a portal into an MCSuperMods Nether, a dragon fight in an End of my own (pillars, crystals, the exit portal, a gateway), and the roof above 256 with its own type.

## Commands

```sh
S=<scratch>; H=docs/reference/spikes/b1030/spike-src
export JAVA_HOME=<jdk 25> PATH=$JAVA_HOME/bin:$PATH
# 1. The designs, per target: the Nether, End and play designs (with vanilla's Nether climate table once measured),
#    the overworld designs through the plugin's own lowering, each packed as a Fabric mod jar of data only; the jobs
python3 $H/make_designs.py $S/pack/mc-26.3 mc-26.3 [$S/tables-26.3.json]
node $H/lower_overworld.ts $S/ow/mc-26.3 mc-26.3   # then copy fixtures/worldgen-parity's vanilla dimensions into it
python3 $H/make_jar.py $S/pack/mc-26.3 $S/jars/designs-26.3.jar msm_b1030_designs
python3 $H/make_jar.py $S/ow/mc-26.3 $S/jars/overworld-26.3.jar msm_b1030_overworld
python3 $H/jobs.py $S/pack/mc-26.3 $S/ow/mc-26.3 $S/jobs/mc-26.3
# 2. A scratch copy of engine-mod with the spike's GameTest in place of the parity sources; build it per version
cp -r engine-mod $S/em && sh $H/sync.sh $S/em && (cd $S/em && ./gradlew -p parity build -Pmc=26.3)
# 3. The GameTest, one server at a time
sh $H/run.sh 26.3 $S/em $S/out/26.3 $S/jobs/mc-26.3/all.txt $S/jars/designs-26.3.jar $S/jars/overworld-26.3.jar
# 4. The numbers; vanilla's Nether climate table for phase 2 of S16; the facts
python3 $H/analyse.py $S/out/26.3 $H/../results/mc-26.3 mc-26.3
python3 $H/tables.py $H/../results/mc-26.3/s16-nether-climate.json $S/tables-26.3.json
python3 $H/facts.py $H/../results/mc-26.3 mc-26.3
# 5. The play checks, one dedicated server at a time, and their summary
sh $H/play_all.sh 26.3 <prepared server folder> $S/play $S/em/parity/build/libs/msm_b1030_spike-0.0.0+mc26.3.jar \
  $S/jars/designs-26.3.jar <fabric-api jar> 25811
python3 $H/play_summary.py $S/play 26.3 $H/../results/mc-26.3
# 6. The carver prototype against S24's cells (overworld lava line 9 above the bottom, the Nether's at 31)
node $H/carver-proto/score.ts <server jar> 9 --calibrate $S/out/26.3/<carvers jobs>...
# 7. S27 in Electron under xvfb
sh $H/s27/run.sh 26.3 $S/ow/mc-26.3 $S/s27
```

Build outputs (the scratch engine-mod copy, the jars, the servers' worlds and raw job files) were deleted after the run.
