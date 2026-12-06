# B920 spike: what a world design can move, measured

Answers S1 to S12 of `docs/PLAN-world-designer.md` for draft [ADR 0139](../../../adr/0139-world-designer.md), measured on 2026-12-06 on this cloud machine (4 cores, 15 GB, shared with other workers) for the targets 26.3 and 26.4-snapshot-7. Nothing here is built, linted or shipped.

Clean room: the designs are MSM's own files written by `spike-src/make_designs.py`; vanilla files are named by id only. Vanilla worldgen JSON was read in memory from the Loom cache's client jars (`~/.gradle/caches/fabric-loom/<version>/minecraft-client.jar`) by `facts.py`, `s10_diff.py` and the S9 harness, and the S9 input file was written to the scratchpad only; `results/` holds ids and numbers, no vanilla file.

## What was run

- **Designs** (`spike-src/make_designs.py`, MSM's own files; 61 designs, a probe and six S4 dimensions, written per target): `msm_base` and each control of D4 at a low and a high end on **MCSuperMods land** (one parameterised recipe: a slope, continents, coast, mountains, ridges, hills, detail, rivers, noise caves, aquifers, vein rules, a deepslate rule, own stand-in biomes), the same controls on **Minecraft's land, reshaped** (`mc_*`: the overworld's density functions by id, wrapped) and on **Like Minecraft** (`preset_*`: the vanilla `minecraft:overworld` parameter list with the router's climate offset), five biome mixes (`mix_*`), a climate probe, and six S4 dimensions (`s4_*`). The table of designs is `designs.json` beside the pack.
- **On the real game** (`spike-src/java/B920SpikeTest.java`, a GameTest run against a local copy of `engine-mod/parity` with `tools/run-fabric-server`, `generate-structures=false`): per dimension and seed (0, 12345 and -7046235981325167892) a level of its own through the `WorldgenLevels` seam; the biome step alone on a 32 x 32 grid 192 blocks apart (64 x 64, 256 apart, for the mixes and the probe), two transects of 192 points 64 blocks apart, and 100 chunks at the terrain status (25 clusters of 2 x 2 chunks, 640 blocks apart) with 16 columns each: surface height, top block, the fluid above, the top deepslate, cave air, water and lava from 6 blocks above the floor to 6 below the surface, the vein blocks, and the time a chunk took. `spike-src/analyse.py` turns them into the numbers here (`results/measured-26.3.json`, `results/measured-26.4.json`, `results/controls.json`, `results/mix.json`, `results/cdf-26.3.json`; `cdf-26.4.json` is the same probe on 26.4, for comparison).
- **Two things that shaped the method:**
  - A noise's random field comes from its id. In the first run every design had its own noise ids, so each design was a different random world at the same seed and the controls could not be compared (land share at seed 0 ranged from 0.34 to 0.67 for designs differing only in "How jagged"). The final run names each noise by its parameters (`b920:shared/noise/<name>_o<octave>_<amplitudes>`), so designs that share a noise share its field. **For B923:** a design's noise ids must stay fixed while its controls move (`<ns>:<id>/noise/<name>`), so dragging reshapes the same world instead of drawing a new one; and the game builds each octave from its absolute octave number, so even a changed octave count keeps the octaves the two settings share.
  - A level closed by the seam keeps its chunk holders on the heap (about 480 MB a level with 100 lone chunks at the terrain status), so the run is cut into batches of five designs, each a fresh server (`spike-src/batch.sh`), and the terrain chunks come in 2 x 2 clusters, which share most of the neighbours the terrain status makes first. B928's GameTest needs the same care.
- **Speeds** (S9) in a Web Worker of Electron 45.2.2 (Chrome 156) started from a `blob:` URL under a CSP with `worker-src 'self' blob:` (`spike-src/s9/`, B574's pattern), over `@msm/terrain`'s own source bundled by esbuild.
- The machine was shared with other workers throughout (two of the spike's servers were killed for memory by the kernel and re-run); times are pessimistic.

## Findings that change the plan

1. **Every control of D4 but four moves the real world in its stated direction on MCSuperMods land on both targets** (S1). "How flat are the lowlands" did nothing measurable at the tried range and needs a wider one in blocks; "How big are the caves" changes the shape but not the amount of cave and belongs in More options; "more lava" in aquifers did nothing (the game decides lava by depth); "How jagged" is weak (14 %) and needs a wider range.
2. **Minecraft's land, reshaped, can honour few controls soundly** (S2): the land families (normal, large biomes, amplified) as steps, the sea level (the only sound "How much land"), fewer caves, the biome size, warmer and wetter. Shifting `final_density` breaks the world (+0.1 fills it to the build limit) and even ±0.02 moves caves more than land; wrapping the router's `continents` moves only the biomes (ocean biomes on land). D3 and D4 should say so and hide the rest for that land.
3. **The allocator works** (S3): with the measured climate histogram every asked share of 10 % or more came within 4.3 points on both targets (0.7 or less for five or twenty biomes of normal size; the 4.3 is the five-big-biomes mix, whose seeds themselves spread by 18 points).
4. **Land kinds of my own work as D6 says on both targets** (S4): ores none, normal and more; vanilla's order keeps the feature sorter quiet and a wrong order is caught; a village starts in an own biome through a `has_structure` tag entry.
5. **The five flows are one recipe** (S7) with More options numbers, two more biome layouts and two more land kinds (Caves only, Empty); the caves dimension type presets must move into the worldgen plugin.
6. **Speed** (S9): MCSuperMods land meets the 250 ms coarse map at the median on 26.3 (199 ms) and is at it on 26.4 (254 ms); Minecraft's land does not (about 0.8 s, all of it the coarse Height): draw biomes while dragging and Height on release for that land.
7. **MCSuperMods land is slower for the game to generate** than vanilla's (about 2 times a chunk at the terrain status, mostly its noise caves), because the flows' recipe uses no cell cache (`interpolated` on 26.3, `upscale` on 26.4). A cache would break D8's same bytes for the flows; an orchestrator choice (see the amendments).
8. **26.3 and 26.4 make the same land from the same design** (S10): every sampled column had the same height on both targets, on MCSuperMods land and on Minecraft's land alike, and every control moved the same way. The biomes did not quite: 7 to 22 % of the biome grid differs on MCSuperMods land (1 to 6 % on Minecraft's land, 22 to 49 % with the vanilla parameter list), cause not found here; B928's biome floors must be per target. 26.4 also drops `default_block` from noise settings and uses `upscale` for the cell cache: two facts for B921.

## S1 The controls on the real game

Each row is one control moved from its low to its high end with everything else at the base design's values, measured on the real server at three seeds; the numbers are the mean of the three seeds at the low end, the base design and the high end (or the named ends). The measure is the one the control promises:

- `landColumns`: the share of sampled columns whose surface is at or above the sea level (1,600 columns a seed);
- `coastCrossingsPerKm`: how often the transects cross between sea and land biomes, per km (fewer means bigger continents);
- `h50`, `h95`: the median and the 95th percentile of the surface height;
- `landRoughness`, `landRelief`: the mean height step between neighbouring columns 4 blocks apart in all-land chunks, and the 90th minus the 10th percentile of land heights;
- `riverShare`, `oceanShare`: the share of the biome grid's points (1,024 a seed, 6 km across) in the river or ocean biomes;
- `biomeChangesPerKm`: biome changes along the transects per km (fewer means bigger biomes);
- `warmShare`, `wetShare`: the warm or wet stand-ins' share of land biomes; `meanTemperature`, `meanDownfall`: the mean of the vanilla biomes' values over the land points (Like Minecraft);
- `cave.air`, `cave.water`: the share of cells from 6 blocks above the floor to 6 below the surface that are air or water;
- `deepslateTop50`: the median y of the highest deepslate; `veinsPerColumn`: raw iron or copper blocks, deepslate iron ore and copper ore found in a column.

| Control | Land | File and field | Range | Measure | 26.3 | 26.4 | Direction 26.3 / 26.4 | Kept or dropped |
|---|---|---|---|---|---|---|---|---|
| How much land | MCSuperMods | `density_function/<id>/land` (the slope sits at `sea - rise * shore`), the sea biomes' continentalness ranges and `spawn_target` | `shore` 0.35 to -0.35 | `landColumns` | 0.125 / 0.532 / 0.902 | 0.125 / 0.532 / 0.902 | up / up | Kept |
| How big are the continents | MCSuperMods | `noise/<land noise>` `base_octave` | -7 to -11 | `coastCrossingsPerKm` | 6.5 / 2.1 / 1.51 | 6.38 / 1.96 / 1.43 | down / down | Kept |
| Coastline | MCSuperMods | `density_function/<id>/continents`: weight of a coast noise (octave -6) added to the land noise | 0 to 0.4 | `coastCrossingsPerKm` | 1.8 / 2.1 / 3.31 | 1.72 / 1.96 / 3.41 | up / up | Kept |
| Sea level | MCSuperMods | `noise_settings` `sea_level`, and the slope follows it | 40 to 90 | `h50` | 43.3 / 66.7 / 93.3 | 43.3 / 66.7 / 93.3 | up / up | Kept (the land moves with the sea; "How much land" stays the same) |
| How tall are the mountains | MCSuperMods | `density_function/<id>/land`: the peaks term's weight from the asked top | top 110 to 290 | `h95` | 87.7 / 108 / 134 | 87.7 / 108 / 134 | up / up | Kept |
| How jagged | MCSuperMods | `density_function/<id>/land`: weight of `abs(ridges)` on the peaks | 0 to 1.2 | `landRoughness` | 1.1 / 1.18 / 1.25 | 1.1 / 1.18 / 1.25 | up / up | Kept, weak: re-specify as a wider range (see S1) |
| How flat are the lowlands | MCSuperMods | `density_function/<id>/land`: weight of a 2D hills noise | 0 to 0.8 | `landRelief` | 37.6 / 37.6 / 38.7 | 37.6 / 37.6 / 38.7 | up / up | Re-specify: no measurable change at this range (see S1) |
| Rivers | MCSuperMods | `density_function/<id>/land` channel cut over a river noise; router `ridges`; the river biome on a weirdness band | width 0 to 0.09 | `riverShare` | 0 / 0.0472 / 0.11 | 0 / 0.0495 / 0.103 | up / up | Kept |
| How big are the biomes | MCSuperMods | `noise/<temperature>`, `noise/<humidity>` `base_octave` | -7 to -11 | `biomeChangesPerKm` | 7.84 / 6.12 / 5.18 | 7.66 / 5.97 / 5.13 | down / down | Kept |
| Warmer or colder | MCSuperMods | `density_function/<id>/temperature`: an `add` on the climate noise | -0.4 to 0.4 | `warmShare` | 0.0664 / 0.488 / 0.93 | 0.0625 / 0.488 / 0.937 | up / up | Kept |
| Wetter or drier | MCSuperMods | `density_function/<id>/vegetation`: an `add` | -0.4 to 0.4 | `wetShare` | 0.0785 / 0.481 / 0.922 | 0.0772 / 0.483 / 0.925 | up / up | Kept |
| How many caves | MCSuperMods | `density_function/<id>/final_density`: cave terms (caverns and tunnels) and their threshold | 0 to 1 | `cave.air` | 0 / 0.0519 / 0.216 | 0 / 0.0519 / 0.216 | up / up | Kept |
| How big are the caves | MCSuperMods | `noise/<caverns>`, `noise/<tunnels>` `base_octave` | -5 to -7 | `cave.air` | 0.0499 / 0.0519 / 0.0407 | 0.0499 / 0.0519 / 0.0407 | down (not as asked) / down (not as asked) | More options only: cave volume does not follow it (see S1) |
| How deep the deepslate starts | MCSuperMods | surface rule: a `vertical_gradient` at the design's y | y -40 to 40 | `deepslateTop50` | -36 / 4 / 44 | -36 / 4 / 44 | up / up | Kept |
| Underground water and lava | MCSuperMods | `noise_settings` `aquifers` (absent, or an object naming the vanilla aquifer noises with an offset on floodedness or lava) | none, normal, wet, lava | `cave.water` | normal 0.0034 / none 0.0548 / wet 0.0169 / lava 0.0034 | normal 0.0034 / none 0.0548 / wet 0.0169 / lava 0.0034 | none: water up, air down; wet: water up; lava: no change, both targets | Kept as none, normal, wet; "more lava" dropped (no effect) |
| Big ore veins | MCSuperMods | surface rule: the two named vein rules by id, or not | on, off | `veinsPerColumn` | on 0.044 / off 0 | on 0.044 / off 0 | down / down | Kept |
| World height | MCSuperMods | `dimension_type/<id>_type` `min_y`, `height` (own type) | 0 to 256, -128 to 512 | `h95` | 108 / 108 / 108 | 108 / 108 / 108 | the same land (as expected), both targets | Kept (format and generation; the land is the same) |
| Carvers (in How many caves) | Land kind of my own | `worldgen/biome/<id>/<land>` `carvers` | none, the three overworld carvers | `cave.air` | off 0 / on 0.0114 | off 0 / on 0.0114 | up / up | Kept as a per land kind switch |
| How big are the continents | Minecraft's | the router's inputs from the `overworld_large_biomes` family | normal, large | `coastCrossingsPerKm` | 0.968 / 0.354 | 0.941 / 0.382 | down / down | Kept as two steps |
| How tall are the mountains | Minecraft's | the `overworld_amplified` family | normal, amplified | `h95` | 106 / 193 | 106 / 193 | up / up | Kept as two steps |
| How much land | Minecraft's | `final_density`: `add` of a constant | -0.1 to 0.1 | `landColumns` | 0.296 / 0.469 / 1 | 0.296 / 0.469 / 1 | up / up | Dropped: +0.1 fills the world to the build limit, -0.1 opens the ground |
| How much land | Minecraft's | `final_density`: `add` of a constant | -0.02 to 0.02 | `landColumns` | 0.436 / 0.469 / 0.511 | 0.436 / 0.469 / 0.511 | up / up | Dropped: it moves caves (cave air 14 % to 2 %) more than land |
| How much land | Minecraft's | router `continents`: `add` 0.3 | 0, 0.3 | `oceanShare` | 0.311 / 0.0879 | 0.313 / 0.0869 | down / down | Dropped: biomes move, land does not (ocean biomes on land) |
| Sea level (and How much land) | Minecraft's | `noise_settings` `sea_level` | 40 to 90 | `landColumns` | 0.911 / 0.469 / 0.206 | 0.911 / 0.469 / 0.206 | down / down | Kept: the only sound land and sea control here |
| How many caves (fewer) | Minecraft's | `final_density`: `max(final, fill * (preliminary_surface_level - 8 - y))` | 0, 0.05 | `cave.air` | 0.0025 / 0.0569 | 0.0025 / 0.0569 | down / down | Kept as "fewer caves" only |
| How big are the biomes | Minecraft's | router `temperature`, `vegetation`: own `noise` over the vanilla climate noise ids with `xz_scale` and the shift functions | 0.5 to 0.125 | `biomeChangesPerKm` | 3.9 / 3.33 / 2.82 | 3.78 / 3.18 / 2.69 | down / down | Kept |
| Warmer or colder | Minecraft's | router `temperature`: `add` | -0.3 to 0.3 | `warmShare` | 0.209 / 0.567 / 0.866 | 0.209 / 0.566 / 0.865 | up / up | Kept |
| Warmer or colder | Like Minecraft | router `temperature`: `add`, biomes by the vanilla preset | -0.3 to 0.3 | `meanTemperature` | 0.503 / 0.77 / 1.17 | 0.549 / 0.757 / 1.04 | up / up | Kept |
| Wetter or drier | Like Minecraft | router `vegetation`: `add` | -0.3 to 0.3 | `meanDownfall` | 0.432 / 0.554 / 0.665 | 0.417 / 0.504 / 0.533 | up / up | Kept |

Notes:

- **Separation:** the controls on MCSuperMods land move what they say and little else. The sea level moves the median height by 50 blocks and the land share by under 1 point; "How big are the biomes" leaves land and sea alone; "How big are the continents" changes the land share by 15 points at its high end only because a larger field holds fewer, bigger pieces in the 6 km sampled.
- **How jagged** raised the roughness of all-land chunks by 14 % from end to end on 26.3 (the same on 26.4 on 26.4). Kept, with a wider range for B923 (the ridges' weight up to about 3) and B928 checking it on a mountain-only sample.
- **How flat are the lowlands** moved `landRelief` from 37.6 to 38.7 blocks: nothing a player would see. The hills term's weight is in density units (0.4 is about 5 blocks at the slope's scale of 24). Re-specify it in blocks (hills up to 40 blocks high), measure again in B928, or drop it.
- **How big are the caves:** the cave noises' octave changes the shape and spacing of caves but cave air stayed at 4 to 5 % of the underground (the same on 26.4 on 26.4); with no measure of single cave size here, keep it in More options as "cave scale", not as a plain control.
- **Aquifers:** with no `aquifers` object every cave below the sea level fills with water (cave water 5.5 % and cave air 0.2 % against 0.3 % and 5.2 % with normal aquifers); "wet" (+0.5 on floodedness) gives 1.7 % water. An offset of +0.6 on the aquifers' lava noise changed nothing measurable (lava 0.24 % in both): the game picks lava by depth. Offer **None, Normal, Wet**.
- **Carvers** (measured with the noise caves off): 1.1 % cave air against 0 without. They act per biome, so they are a switch on a land kind of my own (S5), not a world control.
- **World height** keeps the land: the same columns at the same heights from `min_y` 0 (height 256) to `min_y` -128 (height 512); what changes is the room below and above. The tall world added 2 % lava in its deep caves (aquifer lava below the old floor).
- **Generation time:** a chunk of MCSuperMods land at the terrain status took 94 ms at the median of the designs with noise caves on 26.3 (66 ms on 26.4); of Minecraft's land 46 ms (30 ms on 26.4): about 2 times. The noise caves are half of it (50 ms on 26.3 and 43 ms on 26.4 without them).

## S2 Minecraft's land, reshaped

The overworld's density functions, by id, in three families (from the vendored registries and the jar, `results/facts-*.json` `minecraftLand.families`): `minecraft:overworld/*` (15 ids without caves and veins), `minecraft:overworld_large_biomes/*` (12: its own continents, erosion, temperature and vegetation; ridges are the overworld's) and `minecraft:overworld_amplified/*` (8: its own offset, factor, jaggedness, depth, sloped cheese and surfaces; its climate is the overworld's). The same ids exist on both targets.

What was wrapped, and whether the world stayed sound (no floating sea, no ground opened to the void, no biome on the wrong land):

| Wrap | Result | Sound? |
|---|---|---|
| The family switch (router inputs from `overworld_large_biomes` or `overworld_amplified`) | coast crossings 0.97 to 0.35 a km; the 95th percentile of height 106 to 193 | Yes |
| `sea_level` 40 and 90 | land share 0.91 and 0.21 against 0.47, the land itself unchanged | Yes |
| `final_density` + 0.1 | every column solid to the build limit (surface at y 319) | No |
| `final_density` - 0.1 | land share 0.30, 0.7 % of columns open to the void, 57 % of the underground air | No |
| `final_density` ± 0.02 | land share 0.44 to 0.51, but cave air 14 % to 1.8 % (5.7 % at 0) | No: it is a cave control, and a crude one |
| `max(final_density, 0.05 * (preliminary_surface_level - 8 - y))` | cave air 5.7 % to 0.25 %, land unchanged | Yes ("fewer caves") |
| Router `continents` + 0.3 | ocean biomes 31 % to 9 %, land and water unchanged | No: ocean water under land biomes |
| Router `temperature` ± 0.3 (own stand-ins, or the vanilla preset) | warm share 0.21 to 0.87; the preset's mean biome temperature 0.50 to 1.17 | Yes |
| Router `vegetation` ± 0.3 (the vanilla preset) | mean downfall 0.43 to 0.67 | Yes |
| Own `noise` over `minecraft:temperature` and `minecraft:vegetation` with `xz_scale` 0.5 and 0.125 and `minecraft:shift_x`/`shift_z` | biome changes 3.9 to 2.8 a km | Yes |

So the router's `continents`, `erosion`, `ridges` and `depth` reach the biome source only (the land reads vanilla's own ids inside `final_density`), and `final_density` sits on a knife edge underground. Nothing inside vanilla's functions can be changed without copying vanilla files, which the clean room forbids. **Minecraft's land honours:** the family (normal, large biomes, amplified), the sea level, fewer caves, biome size, warmer or colder, wetter or drier, and the biome mix by the allocator over the router's climate. It does not honour: how much land (other than by the sea level), coastline, jagged, lowlands, rivers, more caves, cave size, aquifers other than vanilla's, deepslate depth (the rule list is vanilla's by id), height (the overworld's functions are built for -64 to 320).

Which of these ids differ between 26.3 and 26.4-snapshot-7 (`spike-src/s10_diff.py`, `results/s10-diff.json`): the same 55 density function ids; 9 changed in content (`overworld/final_density`, `overworld/chunk_surface_level`, the same two in `overworld_large_biomes` and `overworld_amplified`, `overworld/caves/noodle`, `overworld/ore_vein/mask`, `overworld/ore_vein/toggle`). A design names them by id, so the content change follows the target by itself; the measured directions on 26.4 are in the table.

## S3 The biome allocator

The allocator (`make_designs.py` `allocate`, the B923 candidate) slices the climate into rows by temperature and each row into cells by humidity, about the square root of the number of biomes in rows, each slice a quantile of the climate value so that a biome's area equals its asked share when temperature and humidity are independent. The quantiles come from the climate noise's measured distribution: the probe dimension (40 biomes over temperature bands 0.05 wide) gave the cumulative table in `results/cdf-26.3.json` (12,288 points: 5 % below -0.45, the median at 0.0, 95 % below 0.45; the climate noise is the design's own, octave count 2, amplitudes [1, 0.5]). B923 keeps this table as a constant of the recipe (it is a property of MSM's own noise, not of a target).

Asked against measured (biome grid, 4,096 points a seed, 16 km across, mean of three seeds; `results/mix.json`):

| Mix | Asked | Largest error, 26.3 | Mean error, 26.3 | Largest error, 26.4 | Spread between seeds |
|---|---|---|---|---|---|
| One biome | 100 % | 0 | 0 | 0 | 0 |
| Five biomes | 40, 25, 15, 10, 10 % | 0.66 points | 0.33 | 0.71 | 1.7 |
| Twenty biomes | 5 % each | 0.67 | 0.25 | 0.62 | 1.7 |
| Twenty, mixed | 32, 11, 11 and 17 of 2.7 % | 1.5 | 0.28 | 1.4 | 1.9 |
| Five big biomes (biome size at its largest) | 40, 25, 15, 10, 10 % | 4.3 | 2.1 | 4.2 | 18 |

With a normal guess (sigma 0.3) in place of the measured table the errors were about twice as large (five biomes 1.3 points, twenty 0.8, twenty mixed 1.4, five big 3.1) and still within the target. One biome is exact. Twenty biomes of 5 % each come within 0.7 points. The error grows with the biome size because fewer, bigger patches fit in the sampled area: that is sampling, not the allocator (the spread between seeds is of the same size). The target "within 5 points for shares of 10 % or more" holds.

## S4 Land kinds of my own

Six dimensions on MSM's own land (`s4_*`), each with one biome written by MSM: `own_plains_none` (no features), `own_plains` (nine vanilla ore placed features by id in step 6, in the order of `packages/targets/<t>/vendor/worldgen/feature-order.json`), `own_plains_more` (the same plus an own placed feature `b920:more/ore_diamond` over the vanilla configured feature `minecraft:ore_diamond_small`, count 28), and `own_cycle` (`minecraft:ore_diamond` before `minecraft:ore_coal_upper`, against vanilla's order), the last two beside `minecraft:plains` in the same biome source. 16 chunks at the features status, three seeds (`results/specials-26.3.json`, `results/specials-26.4.json`):

| | 26.3 | 26.4 |
|---|---|---|
| Ores none: diamond, coal ore | 0, 0 | 0, 0 |
| Ores normal: diamond, coal ore | 357 to 405, 1,679 to 3,633 | 360 to 377, 1,604 to 3,111 |
| Ores more: diamond | 670 to 753 (about twice) | 694 to 705 (about twice) |
| Vanilla order beside `minecraft:plains` | loads, no cycle | loads, no cycle |
| Wrong order beside `minecraft:plains` | `Feature order cycle found` naming both biomes | the same |
| `has_structure/village_plains` entry for the own biome: village starts at the 64 potential spots | 64 of 64 (none without the entry) | 64 of 64 (none without the entry) |

So D6 stands: ores none, fewer, normal or more per ore through own placed features over vanilla configured features by id, in vanilla's order; structures through tag entries (`replace: false`) under `tags/worldgen/biome/has_structure/`. The tag entry is global, as the tag is (the own biome exists only in the design's world type, so nothing else changes). Iron still appeared with no ore features (79 to 411 blocks): the vein rules of S5, which are per world type. B923's validator checks a land kind's order against `vanillaFeatureOrder`, which is what the game checked here.

## S5 Ore veins, aquifers, deepslate and carvers

- **Ore veins:** 26.x has no `ore_veins_enabled` flag; veins are two named material rules (`minecraft:overworld/iron_ore_vein`, `minecraft:overworld/copper_ore_vein`, rule type `ore_vein`) that the overworld's rule list calls. A design turns veins on by naming the two rules by id in its own surface rule, and off by leaving them out: 0.044 vein blocks a column with the two rules, 0 without them, on both targets. The two rules and the density functions they read (`minecraft:overworld/ore_vein/*`, changed in 26.4) are facts.
- **Aquifers:** 26.x noise settings carry `aquifers` as an optional object (`barrier`, `fluid_level_floodedness`, `fluid_level_spread`, `lava`, `exclusion`, `surface_level`); without it the default fluid fills everything below the sea level that is not solid. The spike's object names the vanilla aquifer noises by id with its own scales (`minecraft:aquifer_barrier`, `..._fluid_level_floodedness`, `..._fluid_level_spread`, `minecraft:aquifer_lava`) and a `find_top_surface` over the design's own land: without the object, cave water 5.5 % and cave air 0.2 % of the underground (with normal aquifers 0.3 % and 5.2 %); the wet offset gives 1.7 % water; the lava offset changed nothing (lava about 0.2 % either way); the same on both targets.
- **Deepslate:** a `vertical_gradient` rule at the design's own y in the surface rule (no router field): the median top of the deepslate at y -36, 4 and 44 for the design's y -40, 0 and 40, on both targets.
- **Carvers:** 26.x biomes still have `carvers` (`minecraft:cave`, `minecraft:cave_extra_underground`, `minecraft:canyon` in overworld biomes on both targets; the fact `overworldCarvers`), run at the carvers step and act per biome. So carvers are a property of the land kinds of my own and of the vanilla biomes (which keep theirs), not of the world: "How many caves" on MCSuperMods land is the land's own cave terms (noise caves in `final_density`), and carvers stay a per-land-kind switch (on or off) for land kinds of my own: with the noise caves off, cave air 0 without carvers and 1.1 % with the three overworld carvers, on both targets.

## S6 World height

- **An own dimension type loads and generates on both targets** within `dimensionHeight` (`-2032` to `2031`, step 16): `msm_height_low` (`min_y` 0, height 256) and `msm_height_tall` (`min_y` -128, height 512) were generated at three seeds on each target (every sampled column has the same surface height as the base design, `h50` 67 and `h95` 108, on both targets). A design writes one only when the height differs from the overworld's (D2 stands).
- **What a 26.x dimension type must carry** (format, both targets): `default_clock`, `timelines` and `attributes` beside the old fields. The spike's own type (`make_designs.py` `own_dimension_type`) names the overworld's clock (`minecraft:overworld`) and timelines (`#minecraft:in_overworld`) by id and writes its own `attributes` (`minecraft:gameplay/bed_rule`, sky and fog colour, cloud height) as the overworld's do; so day and night, the sky and beds follow the overworld's rules by reference, without copying the overworld's file. Seen working: the type loads and its levels are built; not seen: a player sleeping, the sky drawn, a portal used (a client check, not run in this spike; B923's guide line and B928's server run can check beds and portals on a real server).
- **Portals:** the Nether portal links the dimension key `minecraft:overworld` with `minecraft:the_nether` whatever the overworld's type, and a world preset keeps the key `minecraft:overworld` for the design's dimension, so portals are not affected by an own type (format; not played).
- **Spawn:** the world spawn is searched near the noise settings' `spawn_target` climate points; the spike's designs write `[{continentalness: [shore + 0.1, 2]}]` so spawn lands on land. A design that is all sea, or whose land starts high above sea level (a tall `min_y`), needs B923's validator line: the spawn target must name a climate range that has land, and `min_y` must leave room below the sea level for the sea floor. With an own type of height 256 from y 0, the sea level 63 is 63 blocks above the floor: the low world kept its land and sea (no column open to the void), with more water in its caves below the sea level (8.7 % of those cells against 4.1 %) and fewer vein blocks (0.013 a column against 0.044), as it has 64 fewer blocks below y 0.

## S7 The flows as designs

**Yes, every answer of all five flows, on both targets.** `spike-src/flows/recipe.ts` is one parameterised recipe written from the data format (a `Design` of plain values: `land` one of `msm`, `caves`, `empty`, `minecraft`; `biomes` with a layout, a list and a climate noise; a snow line), and `flows.spike.ts` maps each flow's answers onto it (the tables B924 needs) and compares the elements it lowers to with what the flow writes today (`custom-world.ts` through the library), id, kind and data as sorted JSON, the `pack_mcmeta` element left out.

| Flow | Answers | Distinct outputs | Same elements, 26.3 | Same elements, 26.4 |
|---|---|---|---|---|
| Islands | 2,286 | 2,277 | 2,286 | 2,286 |
| Tall mountains | 2,268 | 2,268 | 2,268 | 2,268 |
| One biome everywhere | 39 | 39 | 39 | 39 |
| Caves only | 90 | 90 | 90 | 90 |
| Empty sky with a start island | 6 | 6 | 6 | 6 |

What the recipe needs to reach the same bytes, which B922's schema and B923's lowering must therefore carry:

- **More options** numbers behind the plain controls: the slope's `base` and `scale` (Islands 63 and 24, Mountains 80 and 64), the continents' `rise`, each noise's octave and amplitudes, the detail and hill weights, the mountains' `valleyDepth`. The plain controls set them; More options shows them.
- **Each term is present only when its control is on** (a `null` term writes nothing): Islands have no mountains, Mountains no continents. This is also how the S1 recipe adds caves, rivers, the coast and aquifers, so one recipe covers both (below).
- **Two biome layouts beside the allocator:** `fixed` (One biome everywhere) and `bands` (even temperature bands, what Islands and Mountains write, with deep ocean, ocean and beach by continentalness on Islands). The allocator of S3 is a third layout; a flow preset keeps `bands`.
- **Land kinds besides MCSuperMods land and Minecraft's land:** **Caves only** (a roof, a rock, lakes of water, lava or none, a glow block; own dimension type) and **Empty** (air everywhere, sea level at the bottom, `default_fluid` air; the flow makes the empty world only and hands the start island over to Skyblock). One biome everywhere with the shape "like the overworld" is Minecraft's land with a fixed biome.
- **The caves dimension type:** the flow borrows the library's `ownDimensionType` (`starters/dimension.ts`). B923 cannot import the library, so the worldgen plugin needs its own copy of those dimension type presets (or the library function moves to a package both can use; an orchestrator decision).

Caveat: the comparison is of element data, not of exported bytes. These kinds lower 1:1 to stable JSON (2-space, sorted keys), so equal data gives equal files; B924's golden test over the lowered files is still the proof.

Recommendation per flow (D8):

| Flow | Recommendation |
|---|---|
| Islands | Preset of MCSuperMods land with `bands` biomes and sea biomes. 9 pairs of answers give the same files (biome lists that collapse to the same set); the recogniser reports the first. |
| Tall mountains | Preset of MCSuperMods land (mountains, ridges and detail terms) with `bands` and a snow line. |
| One biome everywhere | Preset of MCSuperMods land (flat or hills) or Minecraft's land, with `fixed` biome. |
| Caves only | Preset of the land kind **Caves only**; its own dimension type presets move into the worldgen plugin. |
| Empty sky | Preset of the land kind **Empty** with a `fixed` biome; the start island stays Skyblock's, as today. |

## S8 The recogniser

- Answer combinations: 4,689 (above); enumerating and lowering every one through the recipe took 1,560 ms (26.3) and 1,649 ms (26.4), about 0.34 ms an answer, and gave 4,680 distinct fingerprints.
- One lookup (a project's world files renamed to the table's name, sorted, hashed) took 0.25 to 0.38 ms and found the right flow and answers (`world-mountains`, the five answers of the probe).
- Recommendation for B924: do not ship a table. Parse the project's world preset and noise settings structurally to a candidate design (the octaves, weights and biome list are readable from the files), lower that design once and compare bytes: one lowering is well under 1 ms, so the 200 ms budget holds with room. Fall back to building the fingerprint table lazily (1.6 s, in a worker) only if the parse finds nothing.

## S9 Speed while dragging

`spike-src/s9/`: `prepare.ts` reads vanilla's worldgen folders from the target's client jar (in memory, into a scratch file) and the spike's designs as project files; for each land kind the states of one drag share the base design's ids (the high end's files renamed onto the base's ids, as the Studio would rewrite them). `worker.ts` (bundled with esbuild, 0.32 MB) runs in a Web Worker of Electron 45.2.2: a first world and its coarse map, then six drags (alternating a changed control and the base: How much land, How tall are the mountains, How big are the biomes on MCSuperMods land; warmer and amplified on Minecraft's land; the twenty-biome mix), each the world rebuilt from the changed files plus the coarse map (biomes and heights 64 x 64 at step 16, 1 km across), then the same with nothing kept between drags, the full biome map (256 x 256 at step 4) and Height at 128 x 128 (step 8). Two runs a target; median and worst in ms (`results/s9-*.json`, `results/s9-summary.json`):

| target | land | after one change: world + coarse biomes + coarse heights (median / worst) | world | coarse biomes | coarse heights | nothing kept | full biome map | Height 128 x 128 |
|---|---|---|---|---|---|---|---|---|
| 26.3 | mc | 829 / 1216 | 5 / 255 | 34 / 51 | 780 / 929 | 1100 / 1350 | 475 / 532 | 2865 / 3399 |
| 26.3 | mix20 | 238 / 333 | 1 / 7 | 11 / 19 | 223 / 314 | 170 / 214 | 145 / 173 | 697 / 754 |
| 26.3 | msm | 199 / 291 | 4 / 14 | 14 / 28 | 181 / 248 | 169 / 238 | 154 / 176 | 670 / 678 |
| 26.4 | mc | 864 / 1344 | 3 / 319 | 35 / 61 | 834 / 1102 | 1046 / 1307 | 487 / 550 | 2853 / 3022 |
| 26.4 | mix20 | 203 / 249 | 1 / 6 | 9 / 16 | 192 / 239 | 244 / 263 | 188 / 219 | 808 / 880 |
| 26.4 | msm | 254 / 447 | 4 / 17 | 18 / 28 | 224 / 411 | 210 / 287 | 160 / 184 | 642 / 691 |

- **MCSuperMods land meets the 250 ms coarse map at the median on 26.3 and is at it on 26.4**; the worst drags (290 to 450 ms) are the coarse Height, which is nine tenths of the time. The coarse biomes take 14 to 18 ms.
- **Minecraft's land misses it** (about 0.8 s, nearly all coarse Height over vanilla's functions); its coarse biomes take 34 ms. While dragging on that land, draw the biomes (and the sea from them) and shade Height from the last full pass; draw Height when the drag ends. Height 128 x 128 there takes about 3 s.
- **The full biome map** takes 150 to 190 ms (MCSuperMods land) and about 0.5 s (Minecraft's land): well within 2 s.
- **Reuse between drags:** rebuilding the world after a change takes 1 to 5 ms at the median when the worker keeps its random states by noise id (ADR 0119 WS14); the first time a changed control brings a new function tree it takes up to 255 to 319 ms (Minecraft's land). With nothing kept, world plus coarse map takes 170 to 240 ms on MCSuperMods land and 1.0 to 1.35 s on Minecraft's land, so keeping states by id saves about 0.3 s a drag there and little on MCSuperMods land (its noises are few). Keep the noise ids fixed (S1 method note) so the kept states stay valid while dragging.
- Advice to B926: throttle to one coarse request per 100 ms as D7 says, and make the coarse Height step 32 (a quarter of the samples) while a control is held, step 16 on release, then the full pass.

## S10 26.3 and 26.4-snapshot-7

**What changed in the files** (`spike-src/s10_diff.py`, the two client jars compared by id and content, `results/s10-diff.json`):

- Density functions: the same 55 ids; 9 changed in content: `overworld/final_density` and `overworld/chunk_surface_level` in all three families (normal, large biomes, amplified), `overworld/caves/noodle`, `overworld/ore_vein/mask` and `overworld/ore_vein/toggle`. 26.4 writes `minecraft:upscale` where 26.3 writes `minecraft:interpolated` (the cell cache; the preview engine already maps it, B574 F4).
- Noise settings: all 7 changed; 26.4 has no `default_block` field.
- Added on 26.4: the biome `minecraft:ice_caves`, the noise `minecraft:ice_cave_gradient`, 2 material rules, 26 placed and 21 configured features (`ice_cave_*`), 3 biome tags; the dimension types `minecraft:overworld` and `minecraft:overworld_caves` changed.
- So a 26.4 design must not write `default_block` (B923 asks the target; the fact `noiseSettingsFields`), and must use the target's cell cache type if it uses one (`cellCache`). Every other field the spike writes is the same on both.

**What changed in the world** (the same designs, the same seeds, `results/measured-26.4.json`, `results/s10-same-on-both.json`):

- On MCSuperMods land every column's surface height is the same on both targets (100 % of the sampled columns in every design) and the top block is the same in 99.9 % or more; every control moves its measure in the same direction on 26.4 as on 26.3 (the control table).
- The biomes are not: for the same design and seed, 7 to 22 % of the biome grid's points (13 % on average) have a different biome on 26.4 on MCSuperMods land, and 1 to 11 % in the biome mixes (none with one biome). About two thirds of the changed points take a biome of a neighbouring point (sea, beach, river and land). The cause was not found in this spike: the land under them is identical, so it lies in how 26.4 samples the climate for biomes, not in the design's functions. The preview engine's 26.4 biome borders are already labelled approximate (ADR 0119); B928's biome floors must be per target, and the allocator's shares hold on 26.4 too (S3).
- Minecraft's land: every sampled column has the same height and top block on both targets, so the 26.4 changes to vanilla's functions listed above leave the land as it was; 1 to 6 % of the biome grid differs; every control moves the same way (the control table). Like Minecraft (the vanilla parameter list) differs at 22 to 49 % of the biome points between the targets, possibly from the 26.4 changes to the frozen biomes and `ice_caves` and must be measured per target in B928.

## S11 The parity fixture's shape and its time

Measured here, per design at three seeds on the cloud machine (shared): MCSuperMods land 26 to 42 s on 26.3 and 28 to 57 s (median 41 s) on 26.4 with the sample of this spike (1,024 biome points, two transects, 100 terrain chunks), Minecraft's land 12 to 30 s, a design measured by its biomes alone 3 to 10 s; a server start about 20 s. Nearly all the time is the 100 terrain chunks and the neighbours they make first.

Recommended fixture for B928 (`fixtures/world-designer-parity/`), 16 designs, lowered by B923's code, three seeds:

| # | Design | Checks |
|---|---|---|
| 1 | Blank (the base design) | biome cells and columns against `@msm/terrain` at D13's floors |
| 2, 3 | How much land at both ends | land columns up |
| 4 | Bigger continents | coast crossings down |
| 5 | Tallest mountains | 95th percentile up |
| 6 | Rivers many | river share up |
| 7, 8 | Caves none and many | cave air up |
| 9 | Aquifers none | cave water up, cave air down |
| 10 | Ore veins off | vein blocks 0 |
| 11 | World height tall (own type) | loads, the same columns |
| 12 | Five-biome mix | shares within 5 points |
| 13 | Islands flow preset at default answers | the flow's bytes (D8) and the game |
| 14 | Minecraft's land, large biomes and sea 90 | land columns down, coast crossings down |
| 15 | Like Minecraft, warmer | mean biome temperature up |
| 16 | A land kind of my own with ores more and a village tag | ores up, village starts |

Time: with this spike's sample, 12 terrain designs at about 33 s and 4 biome designs at about 6 s are about 7 minutes a target here and 40 minutes a target on CI (5.7 times): too long. The terrain status makes every chunk within 8 of a sampled chunk first, so the cost follows the neighbours, not the samples: 36 chunks a seed in four 3 x 3 clusters make about 1,400 neighbours a level against 8,100 here, which puts a terrain design at about 6 s (estimated from that count, not measured). With a 16 x 16 biome grid that is about 2.5 minutes a target here and about 14 minutes a target on CI. The direction checks keep their meaning (the effects above are 15 to 900 %), and D13's cell and column floors need only a few chunks. Batch the designs (five a server start, or a level storage of their own) because closed levels keep their chunk holders (method note above).

## S12 Facts

Script: `spike-src/facts.py` reads each target's vendored registries (`packages/targets/<t>/vendor/mcmeta/registries.json`) for ids, and the same version's client jar (Loom cache, in memory) for the links between them (a structure's biome tag, a placed feature's configured feature, a biome's temperature, downfall, precipitation and carvers). Output: `results/facts-mc-26.3.json`, `results/facts-mc-26.4.json`. Every id in them resolves in that target's vendored registries (`missingFromVendoredRegistries: []` on both), as B921's test must check.

Draft interface for B921 (plugin API 1.38.0, every member `@experimental`, "Since 1.38.0 (ADR 0139 D11)"):

```ts
/** What the World designer needs from a target ({@link WorldgenFacts.designer}). */
export interface WorldDesignerFacts {
  /** The noise router's fields, sorted: the keys a design's `noise_router` must have, no more. */
  readonly routerFields: readonly string[];
  /**
   * The density function type that caches a function on the noise cell grid, or null when the target has none
   * the lowering may use: `minecraft:interpolated` on 26.3, `minecraft:upscale` on 26.4 (S10).
   */
  readonly cellCache: { readonly type: string } | null;
  /** The noise settings' top-level fields a design may write: 26.4 has no `default_block` (S10). */
  readonly noiseSettingsFields: readonly string[];
  /** Minecraft's land, reshaped (S2): what the design names by id. */
  readonly minecraftLand: {
    /** The overworld's noise settings and named rule list, by id. */
    readonly noiseSettings: string;
    readonly materialRule: string;
    /** The density function families a design can start from, each its router inputs by field. */
    readonly families: Readonly<Record<'normal' | 'large_biomes' | 'amplified', MinecraftLandFamily>>;
    /** Vanilla noise ids for climate of its own over vanilla's noise (biome size), and the shift functions. */
    readonly climateNoises: { readonly temperature: string; readonly vegetation: string };
    readonly shift: { readonly x: string; readonly z: string };
    /** The multi-noise parameter list of **Like Minecraft** (D5). */
    readonly biomeParameterList: string;
  };
  /** The four aquifer noises by role (S5). */
  readonly aquiferNoises: {
    readonly barrier: string;
    readonly floodedness: string;
    readonly spread: string;
    readonly lava: string;
  };
  /** The named material rules a design's surface rule calls for **Big ore veins** (S5). */
  readonly oreVeinRules: readonly string[];
  /** The overworld's bedrock floor rule, by id. */
  readonly bedrockFloorRule: string;
  /** Carvers overworld biomes use, for land kinds of my own (S5). */
  readonly carvers: readonly string[];
  /** Overworld biomes the mix offers: id, a plain climate class and kind (S3, D5). */
  readonly biomes: readonly DesignerBiome[];
  /** Overworld structures and the `has_structure` tag a land kind of my own joins (S4, D6). */
  readonly structures: readonly { readonly id: string; readonly biomeTag: string }[];
  /** Ores by name: the placed features in vanilla's order and the configured feature each places (S4, D6). */
  readonly ores: Readonly<Record<DesignerOre, readonly { readonly placed: string; readonly feature: string }[]>>;
}

export interface MinecraftLandFamily {
  readonly finalDensity: string;
  readonly preliminarySurfaceLevel: string;
  readonly chunkSurfaceLevel: string;
  readonly depth: string;
  /** Climate inputs of the family (large biomes has its own; normal and amplified share the overworld's). */
  readonly continents: string;
  readonly erosion: string;
  readonly ridges: string;
  readonly temperature: string;
  readonly vegetation: string;
}

export interface DesignerBiome {
  readonly id: string;
  readonly kind: 'land' | 'mountain' | 'ocean' | 'river' | 'beach' | 'cave';
  readonly climate: 'frozen' | 'cold' | 'temperate' | 'warm';
  readonly dry: boolean;
}

export type DesignerOre = 'coal' | 'iron' | 'copper' | 'gold' | 'redstone' | 'lapis' | 'diamond' | 'emerald';
```

Values (full lists in `results/facts-mc-26.3.json` and `results/facts-mc-26.4.json`; sources: ids from `packages/targets/<t>/vendor/mcmeta/registries.json`, links and climate from that version's client jar):

| Fact | 26.3 | 26.4-snapshot-7 |
|---|---|---|
| `routerFields` | `chunk_surface_level`, `continents`, `depth`, `erosion`, `final_density`, `ridges`, `temperature`, `vegetation` | the same |
| `cellCache` | `minecraft:interpolated` | `minecraft:upscale` |
| `minecraftLand.noiseSettings`, `materialRule` | `minecraft:overworld`, the same id | the same |
| `minecraftLand.families` | `overworld/*` (15 ids), `overworld_large_biomes/*` (12), `overworld_amplified/*` (8) | the same ids (3 x 2 of them changed in content, S10) |
| `minecraftLand.climateNoises`, `shift` | `minecraft:temperature`, `minecraft:vegetation` (and `_large`), `minecraft:shift_x`, `minecraft:shift_z` | the same |
| `minecraftLand.biomeParameterList` | `minecraft:overworld` | the same |
| `aquiferNoises` | `minecraft:aquifer_barrier`, `..._fluid_level_floodedness`, `..._fluid_level_spread`, `minecraft:aquifer_lava` | the same |
| `oreVeinRules` | `minecraft:overworld/copper_ore_vein`, `minecraft:overworld/iron_ore_vein` | the same |
| `bedrockFloorRule` | `minecraft:bedrock_floor` | the same |
| `carvers` | `minecraft:canyon`, `minecraft:cave`, `minecraft:cave_extra_underground` | the same |
| `biomes` | 56 overworld biomes: 33 land, 6 mountain, 9 ocean, 2 river, 2 beach, 4 cave | 57: adds `minecraft:ice_caves` (cave, frozen) |
| `structures` | 52 overworld structures, each with its `#minecraft:has_structure/<id>` tag | the same |
| `ores` | coal 2, iron 3, copper 2, gold 3, redstone 2, lapis 2, diamond 4, emerald 1 placed features, each with its configured feature (`minecraft:ore_diamond` places `minecraft:ore_diamond_small`) | the same |
| `noiseSettingsFields` | with `default_block` | without `default_block` |

The climate class is a rule over the jar's biome temperature (frozen at 0 or below, cold below 0.3, temperate below 0.95, warm above) and the kind comes from vanilla's biome tags (`is_ocean`, `is_river`, `is_beach`, `is_mountain`, the cave biomes); B921 writes both as facts, so nothing in the plugin reads a temperature.

## Commands

From `docs/reference/spikes/b920/spike-src/` unless said otherwise, with JDK 25 and the targets' client jars in the Loom cache (`./gradlew build` in `engine-mod/` once per version puts them there). Nothing here runs in CI.

```sh
# 1. The designs, per target: a data pack folder with its designs.json (B920_CDF=1 slices by results/cdf-26.3.json),
#    packed as a Fabric mod jar of data only, so the server loads it
python3 make_designs.py <pack dir>/mc-26.3 mc-26.3
python3 make_jar.py <pack dir>/mc-26.3 <designs jar>
# 2. Copy engine-mod to a scratch folder, put the spike's GameTest and its slim parity build into it, and build the
#    parity jar there (./gradlew -p parity build -Pmc=26.3); then run every design in batches, one server at a time
#    (B920_BATCH=5 B920_MEMORY=3000M on a shared machine)
./sync.sh <scratch engine-mod>
./batch.sh 26.3 <scratch engine-mod> <designs jar> <pack dir>/mc-26.3 <out dir>
# 3. The numbers (results/measured-*.json, controls.json, mix.json, cdf-26.3.json), the cross-target comparison
#    (results/s10-same-on-both.json) and the control table of S1
python3 analyse.py <dir with designs-26.3.json and designs-26.4.json> <pack dir>/mc-26.3/designs.json
python3 analyse.py <same dir> <pack dir>/mc-26.3/designs.json cross
python3 table.py
# 4. S12 facts and S10 jar differences (vendored registries, client jars from the Loom cache read in memory)
python3 facts.py && python3 s10_diff.py
# 5. S9 in Electron (needs xvfb on a headless machine), twice per target, then the summary
s9/run.sh 26.3 <pack dir>/mc-26.3 <scratch dir> > ../results/s9-26.3-run1.json && python3 s9/summarise.py
# 6. S7 and S8: from packages/plugins/library, so the library's dependencies resolve
pnpm exec vitest run --config ../../../docs/reference/spikes/b920/spike-src/flows/vitest.config.ts
```

## Amendments for the orchestrator

### ADR 0139

1. **D3, Minecraft's land:** say what it honours (S2): the family (normal, large biomes, amplified) as steps, the sea level as its "How much land", fewer caves (a floor under vanilla's density by `max`), the biome size (own climate noise over vanilla's climate noise ids), warmer or colder and wetter or drier (router offsets), and the biome mix. Hidden for it: coastline, jagged, lowlands, rivers, more caves, cave scale, aquifers, deepslate depth, world height. Never offered: an offset on `final_density` (it moves caves, and at 0.1 fills or opens the world) or offsets on the router's `continents`, `erosion`, `ridges` or `depth` (they move the biomes off their land).
2. **D4, the controls**, as measured (S1): keep How much land, How big are the continents, Coastline, Sea level, How tall are the mountains, Rivers, How big are the biomes, Warmer or colder, Wetter or drier, How many caves, Big ore veins, How deep the deepslate starts and World height; **How jagged** with a wider range; **How flat are the lowlands** re-specified in blocks and measured again in B928 (dropped if it still does not move the world); **How big are the caves** moves to More options as "cave scale"; **Underground water and lava** offers None, Normal and Wet (no "more lava"); **carvers** are a switch of a land kind of my own (D6), under How many caves.
3. **D1 or D2, noise ids:** a design's noises keep fixed ids (`<ns>:<id>/noise/<name>`) whatever its controls say, so that moving a control reshapes the same world; a noise id that followed a control's value would draw a new random world each time (S1 method note).
4. **D2, the dimension type:** when the height differs, the own type names the overworld's `default_clock` and `timelines` by id and carries its own `attributes` (beds, sky, fog, clouds) as the overworld's do (S6). The world preset keeps the key `minecraft:overworld`, so portals are unchanged.
5. **D5, the allocator:** rows by temperature, cells by humidity, slices at quantiles of MSM's own climate noise from a table measured once (`results/cdf-26.3.json`; a constant of the recipe, not a target fact); within 0.7 points for twenty biomes and 4.3 at most (S3). Two more layouts for the flows: `fixed` (one biome) and `bands` (even temperature bands with the sea biomes by continentalness).
6. **D8, the flows:** every answer of the five flows lowers to the same elements through one recipe (S7) when the design carries the More options numbers (base, scale, rise, octaves, amplitudes, weights, valley depth), the layouts `fixed` and `bands`, and two more land kinds, **Caves only** and **Empty**. The caves flow's dimension type presets (`ownDimensionType`, `starters/dimension.ts`) must exist in `@msm/plugin-worldgen`: move or copy them (an orchestrator choice; B923 cannot import the library).
7. **D11, the facts:** the interface and values of S12 (`routerFields`, `cellCache`, `minecraftLand` with three families, `aquiferNoises`, `oreVeinRules`, `bedrockFloorRule`, `carvers`, `biomes` with a kind and a climate class, `structures` with their `has_structure` tags, `ores` with placed and configured features); every id resolves in the target's vendored registries.
8. **D13, the parity fixture:** the 16 designs and the sampling of S11 (clusters of chunks, a smaller biome grid, five designs a server start), the measures named in S1; the biome floors per target, since the same design gives slightly different biomes on 26.4 over the same land (S10).
9. **D14, speed:** MCSuperMods land meets 250 ms at the median with the coarse Height; while a control is held, draw the coarse Height at step 32; on Minecraft's land draw the biomes while dragging and Height on release (S9).
10. **Risks, a new one:** MCSuperMods land is about 2 times slower for the game to generate than vanilla's land (S1, generation time), because the recipe uses no cell cache. Options: (a) keep it, and say so in the guide; (b) wrap the land and caves in the target's cell cache (`interpolated` on 26.3, `upscale` on 26.4, the fact `cellCache`) for designs that are not a flow preset, and let the flow presets keep their bytes (D8). Recommendation: (b), with the preview engine's F4 (B574) already turning `upscale` into `interpolated`; measure in B928.
11. **Limits, a new one:** on Minecraft's land only some controls apply (L9, from amendment 1).

### docs/PLAN-world-designer.md

1. **Section 1:** a line C10 with this spike's results folder and its measured speeds and parity rates.
2. **Section 3:** S1 to S12 answered here; S6's beds, sky and portals in play remain to see (format checked, generation checked): B928 on a real server, or the close's in-game check.
3. **B921:** the interface and values of S12 (`results/facts-mc-26.3.json`, `results/facts-mc-26.4.json`, each with its source: the target's vendored registries for ids, the client jar for the links); add `cellCache` (26.3 `minecraft:interpolated`, 26.4 `minecraft:upscale`) and `noiseSettingsFields` (26.4 has no `default_block`), the climate class rule (frozen at a temperature of 0 or less, cold below 0.3, temperate below 0.95, warm above; ocean, river, beach, cave and mountain by vanilla's biome tags), Nether ores and Nether and End structures left out.
4. **B922:** the schema's `land` is `'msm' | 'minecraft' | 'caves' | 'empty'`; `biomes.layout` is `'mix' | 'bands' | 'fixed'`; `minecraft.family` is `'normal' | 'large_biomes' | 'amplified'`; `aquifers` is `'none' | 'normal' | 'wet'`; `more` holds the numbers of amendment 6 to ADR 0139; the stub stays the Islands default.
5. **B923:** `land-msm.ts` is the union of S7's recipe (`spike-src/flows/recipe.ts`) and S1's terms (`spike-src/make_designs.py` `msm_land`: coast, rivers, caves, aquifers, veins, deepslate), each term written only when its control is on, noise ids fixed; `land-minecraft.ts` wraps only as amendment 1 says; `biomes.ts` the allocator with the quantile table and the two layouts; validator lines: the spawn target must name a climate range with land, the feature order (S4, as the game's own check), the height within `dimensionHeight` and the sea level above `min_y`, and "Minecraft's land does not honour <control>" for a hidden control set by hand.
6. **B924:** the answer-to-design tables of `spike-src/flows/flows.spike.ts` (`PRESETS`); the recogniser by a structural parse and one lowering, not a table (S8); 9 Islands answers share their files with another answer and the recogniser reports the first.
7. **B926:** the throttle of D7 plus a coarse Height at step 32 while dragging; on Minecraft's land biomes only while dragging; the worker keeps random states by noise id between drags.
8. **B928:** the fixture of S11, sampled in clusters of 3 x 3 chunks, a fresh server (or level storage) every five designs because closed levels keep their chunk holders; the measures of S1; the CI time estimate (about 14 minutes a target) recorded and checked; biome floors per target (S10).
9. **Reserves:** a reserve for the cell cache of amendment 10 if the orchestrator picks (b) after B923.
