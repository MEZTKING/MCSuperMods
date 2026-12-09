# B1157 spike: Try it in the app

ADR 0147's questions TQ11 to TQ18 (and D18's go or no-go), answered by throwaway prototypes run in the built app under SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`, `xvfb-run -a`), at 640 by 360 unless said. The prototypes lived in a separate worktree of the same commit (2f0b5f70) that was never committed and is deleted; nothing in the product tree changed. Nothing of Mojang's is in this folder: the client jars were read in place from the Loom cache, the world was made by the vanilla 26.3 dedicated server in a scratch folder and deleted, and the results hold only ids, counts and times.

- `scratch/` holds the throwaway code as text: the in-app harness (`harness.tsx.txt`), the Playwright driver (`b1157-spike.spec.ts.txt`, phases `lowering`, `recipes`, `scenes`, `repeat`, `big`), the hooks it needed in the renderer (`renderer-hooks.diff`: `TryItCanvas` hooks for drawing blocks, the atlas and each frame; `drawMany` in the geo renderer; `window.__b1157`), the main-process probe for TQ14 and the one-line folder change for TQ18 (`main-probe.diff`), the Node measurements (`b1157-lowering.test.ts.txt` for TQ11 outside the app, `b1157-tree.test.ts.txt` for TQ17, `b1157-area.test.ts.txt` to count the world area), `make-large.py` (the 297-element project), `recipes.py` (the recipe folder's raw size), `server-run.sh` and `tq14-run.sh`. No build, test or lint step references them; Biome skips `docs/reference/spikes`.
- `results/` holds the evidence each answer cites, with the scratch path masked as `<scratch>`.

**The machine.** A shared 4-core Linux container with no GPU. Another spike (B1156, Java servers) ran beside this one: the load average was 6.5 to 8.3 throughout the frame-rate runs (`results/load-repeat.txt`, `results/load-big.txt`). Frame rates are therefore worst-case and noisy: the same scene read anywhere from 1x to 2x across runs. Each scene that matters was run three times interleaved (`results/e2e-repeat.json`) and the answers below give the median of three and the range. ADR 0085 D11's bar (20 frames a second under SwiftShader at 640 by 360) is the yardstick.

**The world.** A 26.3 vanilla server world, seed 3141592 (`minecraft:normal`), its spawn chunks force-loaded and saved; Try it's From my world read its spawn area: 48 by 32 by 48 with **21,844 blocks** (stone, dirt, sand, grass, sandstone, ores, grass plants, water; 27 props), 9,316 quads drawn with the jar's models.

## Answers

| | Answer | Evidence |
|---|---|---|
| TQ11 lowering, D18 | **D18: no-go.** The 297-element project lowers in **30.7 ms median** (worst 275 ms) in the renderer after an edit, against the 150 ms bar; even the cold path (edit, expansion, lowering, sim files at once) is 101.8 ms median | `results/e2e-lowering.json`, `results/tq11-node.json` |
| TQ12 light drawing | **go, as vertex colours** (smooth). Colouring adds about 0.1 to 0.3 ms a chunk to a build; a light change touches 7 of 144 chunks and rebuilds them in 6 to 12 ms; no frame-rate cost the runs can separate from their spread | `results/e2e-scenes.json` (`light *`), `results/e2e-repeat.json` |
| TQ13 atlas | **go.** deepslate's chunk builder takes any rectangle's UVs (16, 32 and 64 pixel tiles drawn at full size); a frame step with `texSubImage2D` is 0.1 ms median, 3.7 ms worst; 64 KiB to 1 MiB of atlas | `results/e2e-scenes.json` (`atlas *`) |
| TQ14 software drawing | **go with a change.** Main reads `app.getGPUFeatureStatus().webgl` only after the first `gpu-info-update` (at `ready` it reads `disabled_off` in every case). A relaunch with `--enable-unsafe-swiftshader` gives WebGL in the packaged Linux build; `--use-angle=swiftshader` forces software and so does change things when a GPU works | `results/tq14/*.json` |
| TQ15 frame rate | **go with conditions.** Real shapes cost nothing measurable against full cubes (31.2 against 28.6 frames a second, median); 24 mobs with an A* each cost 0.5 ms a tick (worst 9.2); all of it together 20.6 to 45.4 median by light route; **no-go for the batched mob draw** (no gain) | `results/e2e-repeat.json`, `results/e2e-scenes.json` |
| TQ16 bigger area | **go for reserve B1180, with vertex light and Smaller picture.** 64 by 64 by 48: 68,919 blocks, 26.2 frames a second with everything and vertex light (16.4 with texture light); full build 293 to 541 ms | `results/e2e-big.json` |
| TQ17 trees | **go with a change.** `@msm/terrain` places one configured feature at a spot over any window in 0.1 to 1.8 ms median (worst under 10 ms); it needs an exported entry point and a worker message; huge mushrooms and huge fungi are not drawn | `results/tq17.json` |
| TQ18 vanilla recipes | **go with a change; P6 is wrong as written.** `minecraft:dataFiles` serves only the folders the asset cache keeps, and `recipe` is not one of them; once added, the cache re-extracts itself once (11.9 s on 26.3, 14.2 s on 26.4); 2,042 and 2,107 files, read in 168 and 280 ms median | `results/e2e-recipes.json` |

## TQ11 Lowering, and D18

Measured in the renderer as Try it runs it: `ProjectSession.lowerExpandedProject()` (the expansion cached by project, then `lowerProjectAsync`), `toSimFiles` and the `sameFiles` comparison, after an edit of one element's name (`setElementData`) and a 300 ms wait (`SessionFiles`' debounce), ten times. The "cold" column times the same path with no wait after the edit, so the expansion is not yet cached and the app's own reactions to the edit run at the same time.

| Project | Elements | Files | Median | Worst | Lowering alone | Expansion after an edit | Cold median | Cold worst |
|---|---|---|---|---|---|---|---|---|
| `fixtures/sample-mod` | 94 | 318 | 4.0 ms | 41.4 | 2.7 | 21.5 | 31.5 | 43.0 |
| `fixtures/sample-community-games/game-night` | 33 | 323 | 48.9 ms | 57.1 | 48.5 | 18.5 | 69.1 | 182.2 |
| made large project (`scratch/make-large.py`) | 297 | 1,107 | **30.7 ms** | 275.2 | 22.5 | 83.9 | **101.8** | 231.5 |

The large project merges `sample-mod`, `sample-vanilla-blocks`, `sample-mobs-and-commands`, `sample-plants-and-storage`, `sample-machines`, `sample-rules` and `sample-mob` (297 elements, mc-26.3). In Node outside the app (`results/tq11-node.json`) the same three take 4.1 to 4.9, 22.9 to 28.8 and 20 to 24.4 ms median on the two targets, worst 35.2; every element lowers in under 2.5 ms (`king_of_the_hill/field`, a structure, is the slowest at 8 to 12 ms).

**D18: no-go.** The median whole-project lowering on the large project is 30.7 ms, a fifth of the 150 ms bar; the cold path is 101.8 ms. Per-element lowering would not help much anyway: on the large project the **expansion** (the Rules compiler and the other expanders, 83.9 ms median after an edit) costs more than the lowering (22.5 ms), and D18 already says expanders run again whole. If edits ever need to be faster, the place is caching each expander's output by its inputs, not lowering per element. B1176 does not run; its close records these numbers.

## TQ12 Light drawing

The prototype keeps block and sky light for every cell (a flood from emitting blocks and the open sky; the emission and see-through tables are a rough name match, not D16's measured facts), then lights deepslate's chunk meshes in Try it's own chunk building in two ways:

- **Vertex colours** (the brief's route): after `ChunkBuilder` makes a chunk's mesh, each vertex colour is multiplied by the light of the cell the face looks into (flat), or by the average of the four cells around the vertex on that side (smooth). deepslate's shader already multiplies the texture by the vertex colour, so no shader changes.
- **A light texture** (the alternative): the light field as a texture sampled per fragment by a shader of the prototype's own, with no mesh rebuild on a light change.

| Measure (48 by 32 by 48, 21,844 blocks) | Vertex flat | Vertex smooth | Texture flat | Texture smooth |
|---|---|---|---|---|
| Light field for the whole area | 42.8 ms | 54.4 | 5.2 | 8.6 |
| Full build, 144 chunks, lit (plain in brackets) | 294.8 (365.7) | 227.7 (217.1) | (177.2) | (164.8) |
| Light change: chunks touched | 7 of 144 | 7 of 144 | 7 of 144 | 7 of 144 |
| Light change: field again | 28.7 to 43.8 ms | 23.9 to 51.5 | 22.8 to 65.1 | 7.2 to 26.4 |
| Light change: chunks rebuilt or texture uploaded | 11.4 to 11.5 ms | 5.8 to 11.2 | 0.3 to 14.4 | 0.2 to 2.2 |

Frame rate, median of three interleaved runs (range): no light 31.2 (24.4 to 48), vertex smooth 21.8 (19.6 to 44.8), texture smooth 26.6 (18.4 to 27.8). The difference lies inside the spread; lit full builds against plain ones differ by noise too (about 10 to 50 ms over 144 chunks, 0.1 to 0.3 ms a chunk). Night (the area's clock at night with 16 torches) draws darker: mean brightness 89.5 against 155.8 by day.

**Go, as vertex colours, smooth.** A light change rebuilds the handful of chunks it touches within the 16 ms budget of ADR 0085 D11, and the frame costs nothing more. The light field itself must be updated incrementally from the changed cell (the prototype floods the whole area: 5 to 65 ms, too slow for a tick); the levels come from B1156's TQ3.

## TQ13 Atlas

The prototype packs the scene's textures into an atlas of its own (`ownAtlas` in the harness) and hands deepslate a `TextureAtlasProvider` over it.

- **UVs: taken.** A single stone block whose picture is replaced by a checker of 16, 32 or 64 pixels, viewed face on, shows 17, 33 and 65 colour changes along the middle row of the picture: the chunk builder draws each tile at its full size (`getTextureUV` scaled by `(u1 - u0) / 16`, so any rectangle works).
- **Animation.** Animation strips of 16 frames are kept on the CPU and the current frame of each animated tile is copied into the atlas with `texSubImage2D` every third drawn frame. Per step: **0.1 ms median**; worst 0.2 ms (10 tiles of 16 px) to 3.7 ms (23 tiles of 32 px). The scene holds 23 distinct block pictures, so "50 animated tiles" animated all 23.
- **Memory.** The atlas holds one frame per tile: 128 px wide, 64 KiB for 23 tiles of 16 px; 256 KiB for 23 of 32 px; 1 MiB (512 px) for 23 of 64 px. The strips on the CPU are 16 times that (frames by size). Packing took 1 to 46 ms at mount.
- Frame rate with animated tiles: 19 to 32 frames a second, inside the spread of the plain scene.

**Go.** `tryit/render/atlas.ts` can keep pictures their size and play strips by `texSubImage2D` on the clock.

## TQ14 Software drawing

The packaged Linux build (`pnpm --filter @msm/app dist:dir`, Electron 45.2.2) was started under `xvfb-run -a` (no GPU) with a probe in main (`scratch/main-probe.diff`) that sets the switches a relaunch would add, records `app.getGPUFeatureStatus()` at `ready` and at every `gpu-info-update`, and asks the page for a WebGL context and its renderer string. Passing the switches on the command line instead (`argv-angle-unsafe`) gave the same result as setting them in main.

| Switches | `webgl` at `ready` | `webgl` after `gpu-info-update` | WebGL in the page | Renderer |
|---|---|---|---|---|
| none | `disabled_off` | `disabled_off` (log: "WebGL1 blocklisted") | no | none |
| `--enable-unsafe-swiftshader` | `disabled_off` | `unavailable_software` | yes | ANGLE, Vulkan 1.3.0, SwiftShader Device (Subzero) |
| `--use-angle=swiftshader` | `disabled_off` | `enabled` | yes | the same |
| both | `disabled_off` | `enabled` | yes | the same |
| `disableHardwareAcceleration()` | `disabled_off` | `disabled_off` | no | none (`getGPUInfo('basic')` rejects) |
| `disableHardwareAcceleration()` and `--enable-unsafe-swiftshader` | `disabled_off` | `unavailable_software` | yes | the same SwiftShader |

- **How main learns.** `app.getGPUFeatureStatus().webgl` is right only after the first `gpu-info-update` event (here 30 to 150 ms after `ready`); at `ready` it reads `disabled_off` even when WebGL then works. Blocked reads `disabled_off`; the software fallback reads `unavailable_software`; SwiftShader as ANGLE's backend reads `enabled`. The page itself learns more simply: `getContext('webgl')` returns `null`, which is what the preview's message already sees.
- **The relaunch works.** Either switch gives WebGL in the packaged build; `libvk_swiftshader.so` ships in `dist/linux-unpacked`.
- **With a working GPU.** There is no GPU here, so this is read from the table, not measured: `--enable-unsafe-swiftshader` alone only allows the software fallback when the GPU is blocked or missing (status `unavailable_software`), so it changes nothing when a GPU works; `--use-angle=swiftshader` makes SwiftShader ANGLE's backend (status `enabled`), so it draws in software even with a working GPU. Verify on the user's Windows machine at implementation, and that Windows ships the same SwiftShader library.

**Go with a change.** D15 should name the switches: **Draw without the graphics card** relaunches with `--use-angle=swiftshader --enable-unsafe-swiftshader` (software always, which is what the setting's name says, and why it is never automatic); main checks `webgl` after `gpu-info-update`, never at `ready`.

## TQ15 Frame rate

The From my world area above, 640 by 360, the sim at 20 ticks a second. "Real shapes" are the jar's block models through deepslate (the rough mix of shapes as drawn; B1156's TQ1 shape table was not ready), against every block drawn as a full cube. Mobs: 24 of `fixtures/sample-mob`'s glow golem in view, each running an A* over the area's solid cells (a capped search, re-planned once a second). The batched mob draw bakes every mob's bones into one buffer on the CPU and draws each model once (`drawMany`), against today's one draw per bone per mob.

| Scene, three interleaved runs | Median frames a second | Range | p95 frame |
|---|---|---|---|
| Full cubes | 28.6 | 22.4 to 39.4 | 38.8 to 74.3 ms |
| Jar models | 31.2 | 24.4 to 48.0 | 29.3 to 71.7 |
| 24 mobs, A*, today's draw | 27.2 | 25.2 to 33.4 | 42.6 to 74.5 |
| 24 mobs, A*, batched draw | 25.2 | 20.8 to 36.6 | 38.9 to 84.4 |
| Everything, vertex light (own atlas with 10 animated tiles, 16 torches, 24 mobs, A*, batched) | 45.4 | 23.0 to 47.4 | 28.8 to 66.8 |
| Everything, vertex light, today's mob draw | 35.0 | 16.6 to 38.6 | 34.2 to 103.7 |
| Everything, texture light, batched | 20.6 | 15.0 to 27.2 | 49.9 to 128.4 |

A* for 24 mobs: 0.5 ms a tick median, worst 2 to 9.2 ms; a search visits 41 nodes median and takes under 0.05 ms (worst 5.7 ms). Smaller picture (320 by 180) read 22.4 against 19.6 in the single run of `e2e-scenes.json`. The page's heap stayed between 50 and 183 MB.

**Go with conditions.** Real shapes, 24 mobs with path search and the light all fit at or above the 20 frames a second bar at the median on a loaded 4-core machine, with vertex light; texture light dipped to 15. Smaller picture stays on under SwiftShader. **The batched mob draw shows no gain** (under SwiftShader the cost is in filling pixels, not in draw calls), so D13's condition is not met: keep today's draw.

## TQ16 A bigger area

`AREA_SIZE_X`, `_Z` and `_Y` set to 64, 64 and 48 in the prototype only; the ground stitched from four From my world reads (8 stone layers under, 8 air over): **68,919 blocks**, 19,394 quads, 384 chunks. One run of each (`results/e2e-big.json`).

| Scene | Frames a second | p95 frame | Full build | Light field | Light change |
|---|---|---|---|---|---|
| Plain | 33.6 | 46.8 ms | 426.7 ms | | |
| Everything, vertex light | 26.2 | 54.4 | 292.9 (lit 352.2) | 14.4 ms | 16 of 384 chunks, rebuilt in 12.0 to 12.4 ms |
| Everything, texture light, batched | 16.4 | 93.5 | 540.9 | 34.3 | upload 2.2 to 3.2 ms |
| Everything, texture light, today's mobs | 14.8 | 123.3 | 425.4 | 38.5 | |

The page's heap reached 236 MB. **Go for reserve B1180, with vertex light and Smaller picture**: the bigger area draws above the bar with vertex light; the full build roughly doubles (to 0.3 to 0.5 s) and needs the loading message.

## TQ17 Trees

In Node over `@msm/terrain`'s own feature code (`placeConfigured` with a `FeatureLevel` over a 48 by 32 by 48 window, a `FeatureRandom` seeded by the spot), with the vanilla `worldgen/feature`, `placed_feature`, `block_state_provider` and `tags/block` folders read from the jar, and `fixtures/sample-mod`'s maple tree as the project tree (26.x tree JSON).

| | Flat window, 26.3 | Flat window, 26.4 |
|---|---|---|
| World over the window | 51.2 ms (once per area) | 50.4 ms |
| 13 vanilla trees and the project tree placed | all 14 | all 14 |
| Median per tree | 0.12 to 1.83 ms | 0.12 to 1.49 ms |
| Worst per tree | 9.9 ms (mega spruce) | 1.8 ms |
| Blocks changed | 49 (azalea) to 505 (cherry) | the same |

On a noise window (seed 7) the chosen spot had no soil, so every tree was refused; each refused call took 19 to 32 ms there, with the noise world built in 245 to 312 ms once. Huge red mushrooms and crimson fungi are not placed (`huge_red_mushroom` and `huge_fungus` are not among the engine's feature types); mangrove roots and the pale oak's pale moss are left out and noted.

**Go with a change.** The terrain worker can place one configured feature at a spot on demand, quickly. `@msm/terrain` exports only `placeFeatures` today; B1172 needs an exported entry point (one configured feature, a spot, a window, a seed) and a worker message for it, and says "about right" where a type is not drawn.

## TQ18 Vanilla recipes

| | 26.3 | 26.4-snapshot-7 |
|---|---|---|
| Files in `data/minecraft/recipe/` | 2,042 | 2,107 |
| Size in the jar (raw / stored) | 553,819 / 276,419 bytes | 568,145 / 284,143 |
| Re-extract of the cache with `recipe` added | 11.9 s, once | 14.2 s, once |
| `readDataFiles` of `recipe`, median (worst) | 167.6 ms (452.7) | 279.9 ms (323.5) |
| With `tags/item` too, median | 115.1 ms (236 tags) | 256.8 ms (241 tags) |

Recipe types, 26.3 (26.4 where it differs): `crafting_shaped` 827 (848), `crafting_shapeless` 375, `stonecutting` 351 (382), `brewing` 279 (292), `smelting` 73, `crafting_transmute` 33, `blasting` 25, `smithing_trim` 18, `crafting_special_bannerduplicate` 16, `smithing_transform` 12, `campfire_cooking` 9, `smoking` 9, `crafting_dye` 6, and one each of `crafting_special_bookcloning`, `crafting_decorated_pot`, `crafting_special_firework_rocket`, `crafting_special_firework_star`, `crafting_special_firework_star_fade`, `crafting_special_mapextending`, `crafting_special_repairitem`, `crafting_special_shielddecoration` and `crafting_imbue`.

**Go with a change; P6 is wrong as written.** `minecraft:dataFiles` reads the asset cache, which keeps only `LIVE_VIEW_DATA_FOLDERS`, `LOOKS_DATA_FOLDERS` (`app/src/shared/platform.ts`) and the target's terrain folders; `recipe` is in none of them, so today the renderer gets no recipes. Adding `recipe` to a kept list is enough: a cache made for another folder list is extracted again by itself (ADR 0119 D4), once per target. `DATA_FILES_MAX` (20,000) holds; the comment's "about 5,500" becomes about 7,600. Brewing is data on 26.x (`minecraft:brewing`), as are `crafting_transmute`, `crafting_dye` and `crafting_imbue`: B1165's matcher should know them or say them.

## For the fold

- D18 closes as no-go with the TQ11 table; B1176 does not run. The expansion, not the lowering, is the larger share on a big project.
- D7 (B1162, B1163): vertex colours, smooth; the light field updated incrementally.
- D11 (B1171): go as written.
- D13 (B1173): no batched mob draw.
- D15 (B1159): the switches are `--use-angle=swiftshader --enable-unsafe-swiftshader`; main reads `webgl` after `gpu-info-update`.
- D12 and B1172: an exported "one configured feature at a spot" entry in `@msm/terrain` and a worker message; huge mushrooms and fungi are said, not drawn.
- P6 and B1165: add `recipe` to the cache's kept folders (one re-extract a target); brewing recipes are data.
- B1180: a 64 by 64 by 48 area is affordable with vertex light.
