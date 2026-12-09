# B1113 spike: the app side of Copy a building, measured

Answers CQ12 to CQ15 of [ADR 0145](../../../adr/0145-copy-a-building.md) for the Copy a building plan (deleted at B1132; its notes are in ADR 0145 "Close (B1132)"), measured on 2026-12-09 at `5c59434f` on this cloud machine (4 cores, 15 GB, shared with other workers, so times are pessimistic) with Electron 45.2.2 (Node 24.22.2, V8 15.6), electron-vite 6.0.0 and Node 22.23.5 for the Node-only parts. Nothing here is built, linted or shipped (`docs/reference/spikes` is outside Biome and the type checks). The throwaway app build was made in the worktree, measured, and removed: no product file changed.

Clean room: every input is MSM's own, made by the scripts in `spike-src/` (a made-up town at D9's limits, test pictures, spheres, the cottage samples). No Mojang file, no third-party schematic or model was downloaded or read. The structures plugin's own readers and writers were used as they are, by path.

## What was run

| Script (`spike-src/`) | What it does | Results |
|---|---|---|
| `city.ts`, `gen.ts` | A deterministic town of hollow towers (stone, brick, plank and concrete walls, floors every six blocks, glass panes with their states, stairs rims, a chest with bread on every floor): exactly **500,000 blocks that are not air in 221 pieces of 48 cubed** (box 510 by 159 by 504). Writes the project as `saveProject` prints it, the same blocks as one template, a dense 48-cube, and both as Sponge v3 files through the plugin's own writer. | `results/gen-stats.json` |
| `node-measure.ts` | The plugin's tree reader (deepslate's NBT, then `structureTemplateFromSchem`) on both files; `@msm/core`'s `loadProject` and `saveProject` over Node's file system. | `results/node-measure.json` |
| `fast-schem.ts` | A minimal typed-array reader of the same Sponge file: the big arrays stay views over the inflated bytes, `BlockData`'s varints decoded straight into an `Int32Array` of `x, y, z, palette`. | `results/fast-schem-500k.json` |
| `app/worker.ts`, `app/harness.ts`, `app/index.ts.patch`, `app/node-worker.d.ts` | Copied into `app/src/main/spike-b1113/` for the measuring build: a worker entry bundled by electron-vite through `import createWorker from './worker?nodeWorker'`, run unpackaged (`pnpm build`), from `app.asar` (`dist:dir`), and pinged in `smoke:packaged`. The harness also decodes the test pictures with `nativeImage`. | `results/electron-dev.json`, `results/electron-packaged.json` |
| `make_images.py` | The CQ13 pictures: 4096-pixel gradients and noise as PNG and JPEG (baseline and progressive), four-pixel probes (RGBA, a `gAMA` chunk, palette with `tRNS`, 16-bit, grey with alpha), JPEGs with an EXIF orientation, CMYK and greyscale, and a file that is not a picture. | (in the two Electron results) |
| `models.ts` | Minimal readers of our own for binary and text STL, OBJ and GLB (positions only), a surface voxeliser (triangle-box overlap by the separating axis method over each triangle's bounding cells), spheres of 10,000 to 5,000,000 triangles. | `results/models.json` |
| `samples.ts`, `check-samples.ts` | MSM's own sample files (CQ14) and their read-back. | `samples/`, `results/samples-check.txt` |
| `cq15.spec.ts`, `cq15-profile.spec.ts` | Playwright runs of the built app (copied into `app/e2e/` for one run each, SwiftShader under xvfb): open each project, the element list, the preview of the largest template, frame times while dragging it, a save, the renderer's memory, and CPU profiles of opening and of the preview. | `results/cq15-app.json`, `results/cq15-app-baseline.json`, `results/cq15-profile.json` |
| `bundle.sh` | Bundles an entry with the repository's esbuild so the scripts run without a package. | |

## Answers in short

| Question | Answer |
|---|---|
| **CQ12** worker | **Go.** `?nodeWorker` needs no config change, runs from `app.asar`, starts in 32 to 51 ms, cancels by `terminate()` in 2 to 84 ms. A 500,000-block Sponge file is read in about 0.2 s with a 5 MB worker heap **when the reader keeps typed arrays**; the plugin's existing tree reader takes 10 to 13 s and 1.1 to 2.2 GB on the same file and would run out of memory at D9's full box. |
| **CQ13** pictures and models | **Go with changes.** `nativeImage` decodes a 4096-pixel PNG or JPEG in 0.1 to 0.3 s (main thread only: Electron's API is not available in a worker), PNG exactly, but `toBitmap()` is **BGRA with premultiplied alpha**, honours `gAMA`, and **ignores EXIF orientation**. Model files up to D5's 256 MB read in 0.3 to 0.6 s (binary STL, GLB) or about 2 to 5 s (OBJ, text STL); a voxelisation at 32 takes at most 0.5 s even for 5,000,000 triangles. |
| **CQ14** samples | Our own cottage in eight files (`samples/`, MIT, made by `samples.ts`); fixtures should be written by the tests themselves. CC0 models exist (Kenney's City Kit (Suburban), some Khronos glTF sample models, Poly Haven); no CC0 schematic of any format was found, and none is needed. Nothing third-party is committed. |
| **CQ15** limits | **D9's numbers stand for reading, storing, saving and placing; they do not stand for the live view as the app draws today.** 221 pieces load (10.5 s in the app against 3.7 to 5.1 s for a one-block project), list and save (1.0 s) acceptably; the largest piece shows in 1.3 s. But the whole building through today's preview renderer (deepslate's `StructureRenderer`, used by the preview, the assembly view, Walk in it and Try it) took **120 s and 2.9 GB** of renderer heap, and one dense 48-cube took 6.8 s. D2's assembled view needs a mesher of its own (B1128) or a capped view. |

## CQ12 A Node worker thread from electron-vite's main build

**How the entry is bundled.** electron-vite 6.0.0's `vite:node-worker` plugin turns `import createWorker from './x?nodeWorker'` into `(options) => new Worker(new URL('./x-<hash>.js', import.meta.url), options)` and emits the entry as its own chunk in `out/main/`. No line in `electron.vite.config.ts` is needed. The types come from `electron-vite/node` (`declare module '*?nodeWorker'`); the spike added `/// <reference types="electron-vite/node" />` in a `.d.ts` beside the entry and did not run the app's type check over it (verify at implementation). Modules the worker shares with the rest of main go to a shared chunk that both import (here deepslate's NBT classes went to `main-<hash>.js`, imported by `index.js` and the worker), never into `index.js` itself, so the worker does not start the app. The worker chunk was 35,420 bytes with the plugin's NBT code and the typed-array reader.

**Where it runs.** Unpackaged (`pnpm build`, `electron .`) and packaged (`dist:dir`: the worker file is read from inside `resources/app.asar` with no `asarUnpack`). `smoke:packaged` passed with the worker pinged from smoke mode: "B1113 worker ping in 63 ms (heap limit 4192 MB, packaged true)". The default worker heap limit is 4,192 MB.

**Electron's API in a worker.** `import('electron')` in the worker resolves to an object without `nativeImage` (`typeof nativeImage` is `undefined`): pictures are decoded in main and handed to the worker as pixels, as D10 says.

**Numbers** (packaged run; the unpackaged run within 20 % of each, `results/electron-*.json`):

| Job | Time | Worker heap | Process | Main event loop |
|---|---|---|---|---|
| Start a worker and get its first answer (5 times) | 51, 34, 33, 33, 32 ms | | | |
| 500,000 blocks, typed-array reader (`fast-schem.ts`): inflate 69 ms, walk 20 ms, decode 122 ms; 8 MB `Int32Array` transferred back | 212 ms | 5 MB used | RSS 547 to 653 MB | delay at most 11 ms |
| Dense 48-cube, typed-array reader | 6 ms | | | |
| 500,000 blocks, the plugin's tree reader (`readNbt` 7.3 to 8.8 s, then `structureTemplateFromSchem` 2.5 to 3.4 s) | 10.2 to 11.4 s | 1.1 to 1.5 GB used | RSS peak 2.1 to 2.4 GB | delay at most 18 to 71 ms |
| Dense 48-cube, the tree reader | 93 to 141 ms | | | |
| The tree reader with `resourceLimits: { maxOldGenerationSizeMb: 1024 }` | packaged: refused after 15 s with "Worker terminated due to reaching memory limit: JS heap out of memory"; unpackaged it answered (garbage collection timing) | | | main unharmed |
| `terminate()` on a worker spinning in synchronous code | 2 to 6 ms, exit code 1 | | | |
| `terminate()` during the tree reader | 52 to 84 ms | | | |

The same file in plain Node 22: tree reader 12.8 s and 2.2 GB of heap; typed-array reader 235 ms, 94 MB outside the heap (the inflated 41 MB and the output). Why the tree reader is heavy: a Sponge file stores every position of its box (here 40.9 million, 1.2 % of them blocks), and deepslate keeps a byte array as a JavaScript number array. D9's full box (512 by 384 by 512, 100.7 million positions) would need about 2.5 times this: over the 4 GB heap limit.

The plugin's existing Sponge **writer** has the same cost: writing the 500,000-block town as one v3 file took 9 to 24 s (`gen-stats.json`'s `schemWriteMs`).

**The worker pattern B1123 follows:**

1. One entry, `app/src/main/platform/copy-building-worker.ts`, imported by `copy-building.ts` as `import createWorker from './copy-building-worker?nodeWorker'`, with the `electron-vite/node` types reference. No config change; the plan's `electron.vite.config.ts` line is not needed (and if the chunk should be minified, its prefix goes into `MINIFIED_CHUNK_PREFIXES`, the only config line).
2. The worker imports only pure code (`@msm/plugin-structures/formats`, `@msm/buildings`, `@msm/interop`'s pure world readers with Node's zlib, `node:*`), never `electron` and never a `platform/` module of main. A test should read the built chunk's imports (or the source's import graph) and fail on `electron`.
3. A worker per dialog session, made on the first request (about 35 ms), one job at a time with a job id; **cancel is `terminate()`** (the readers are synchronous and never see a message) and the next request makes a new worker. Each job's answer or failure names its job id, so an answer from a terminated job is never taken for a new one.
4. `resourceLimits: { maxOldGenerationSizeMb: 1024 }` (the typed-array readers need a few MB of heap; a runaway file ends as a clean error that main turns into a problem, not a crashed app).
5. Bytes in and blocks out as typed arrays in the transfer list (no copy); main checks every path first (real paths, as `try-it-worlds.ts` does) and either reads and transfers the bytes or gives the worker the checked paths of a world's region files.
6. **Every reader and writer of a large format works on typed arrays**, not on deepslate's NBT tree: Sponge v1, v2 and v3 `BlockData`, Litematica's `BlockStates` long array and the legacy `Blocks`, `Add` and `Data` arrays are decoded from the raw bytes; the whole-building `.schem` and `.litematic` writers write varints and packed longs straight into a `Uint8Array`. The tree is fine for the small compounds (palettes, block entities, entities, metadata).
7. Main's event loop stayed under 71 ms of delay while the worker worked: the window stays responsive.

## CQ13 `nativeImage` in main, and how large a model file is reasonable

**Decoding** (`nativeImage.createFromBuffer`, then `toBitmap`; packaged run):

| Picture | File | Create | `toBitmap` | Against the source |
|---|---|---|---|---|
| 4096 by 4096 RGBA PNG, gradients | 81 KB | 72 ms | 35 ms | every opaque pixel exact (mean and max error 0) |
| 4096 by 4096 RGB PNG, noise | 50 MB | 104 ms | 50 ms | |
| 4096 by 4096 JPEG quality 90, baseline | 502 KB | 60 ms | 41 ms | mean error 1.55, max 74 (JPEG's own loss at the hard stripes) |
| The same, progressive | 349 KB | 160 ms | 36 ms | the same |
| 4096 by 4096 JPEG quality 90, noise | 15 MB | 251 ms | 51 ms | |

A decoded 4096-pixel picture is 64 MiB. The unpackaged run was up to 1.6 times slower (noise JPEG 405 + 74 ms). Every decode runs on main's thread, so a large texture blocks main for 0.1 to 0.3 s.

**What the pixels are** (`probe-*` pictures):

- `toBitmap()` is **BGRA, alpha premultiplied**: the pixel (200, 100, 50, alpha 128) comes back as (100, 50, 25, 128); (10, 20, 30, 1) as (0, 0, 0, 1); a fully transparent pixel as (0, 0, 0, 0). The same for 16-bit PNG, palette PNG with `tRNS` and grey with alpha. A reader must divide by alpha before sampling a colour, and cannot recover the colour of a nearly or fully transparent texel (it should skip those).
- A PNG's `gAMA` chunk is **applied** (gamma 1.0 turned (100, 50, 25) into (115, 84, 61)): pictures are colour-managed to the display's sRGB, which is what the user sees, and fine for D5's colours.
- A JPEG's **EXIF orientation is ignored** (a 64 by 32 picture marked "turn 90 degrees" stays 64 by 32). Photos from phones must have their orientation read and applied by our code if main ever decodes them; the photo route (B1127) picks colours in the renderer, where Chromium's `createImageBitmap` applies it by default (verify at implementation).
- CMYK and greyscale JPEGs decode correctly; a file that is not a picture gives `isEmpty()` true and size 0, without throwing.

**Model files** (Node 22, minimal readers of our own, positions only, then the voxeliser; `results/models.json`):

| Triangles | Format | File | Read | Heap growth | Voxelise at 32 | At 256 |
|---|---|---|---|---|---|---|
| 1,000,000 | binary STL | 48 MB | 98 ms | 0 | 70 ms | 222 ms |
| 1,000,000 | GLB | 17 MB | 48 ms | 0 | 61 ms | 237 ms |
| 1,000,000 | OBJ | 51 MB | 924 ms | 131 MB | 69 ms | 249 ms |
| 1,000,000 | text STL | 249 MB | 1,800 ms | 397 MB | 65 ms | 244 ms |
| 5,000,000 | binary STL | 238 MB | 543 ms | 0 | 473 ms | 557 ms |
| 5,000,000 | GLB | 86 MB | 308 ms | 0 | 451 ms | 655 ms |
| 5,000,000 | OBJ | 264 MB | 4,640 ms | 975 MB | 360 ms | 513 ms |

So D5's **256 MB** cap stands: every format reads within D14's 10 s, and D14's 2 s for a 32-block voxelisation holds with a wide margin. Two cautions for B1119: the text readers above keep numbers in JavaScript arrays (about 4 bytes of heap a byte of OBJ), which under the 1 GB worker cap of the pattern would fail near 256 MB, so they should fill growable typed arrays; and the voxeliser tests every cell of a triangle's bounding box, so one huge diagonal triangle at 256 would test up to 16.7 million cells (not measured): walk the cells the triangle crosses, slab by slab.

## CQ14 Sample files and their licences

**Our own** (MIT like the rest of MSM; written by `spike-src/samples.ts`, read back by `check-samples.ts`, `results/samples-check.txt`), in `samples/`, 7 KB in all:

| File | What | Read back |
|---|---|---|
| `cottage.nbt` | A 9 by 9 by 9 cottage: stone brick floor, oak walls, a door (both halves), glass panes with their states, a spruce stairs roof, a chest with bread and a sign (292 blocks, 2 block entities), data version 5023 (26.3), by the plugin's own writer | the plugin's importer: 292 blocks, 2 block entities, no problems |
| `cottage.schem` | The same as Sponge v3, by the plugin's own writer | the same |
| `cottage.stl`, `cottage-text.stl` | The cottage's shape (box and gable roof, 16 triangles), binary and text | 16 triangles, 1,010 cells at 16 |
| `cottage.obj`, `cottage.mtl`, `cottage.png` | The same with texture coordinates, a material and a 16 by 16 texture (roof brown above, wall tan below) | the same |
| `cottage.glb` | The same as GLB (positions and indices) | the same |

They are not checked on the game (B1112's part, CQ1 and CQ4), and they do not cover `.litematic`, legacy `.schematic` or Sponge v1 and v2: **the fixtures for those should be written by B1116's tests with its own writers** (D3's "fixtures written by the tests themselves"), and checked once against files B1112 places in the game. Blockbench has `packages/interop/test/fixtures/blockbench/two_bones.bbmodel` already.

**Third-party, CC0** (checked on their pages on 2026-12-09; nothing downloaded or committed):

| Source | Licence as stated | Use |
|---|---|---|
| Kenney, City Kit (Suburban), `https://kenney.nl/assets/city-kit-suburban` | "CC0 License" on the page; formats not listed there (verify at implementation) | low-poly houses for B1119's checks by hand and the user's check list |
| Khronos glTF-Sample-Assets, `https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/Models.md` | per model; CC0 ("Creative Commons Zero v1.0 Universal") for, among others, Cube, Box Vertex Colors, Avocado, Lantern, Animated Cube and **Meshopt Cube Test** (a ready file for D5's meshopt refusal); BoxTextured is CC BY 4.0, not CC0, so not used | the meshopt and animated refusals; textured glTF |
| Poly Haven, `https://polyhaven.com/license` | "Our assets are all licensed as CC0" | props, not buildings; optional |

**Schematics:** no `.schem`, `.litematic` or `.schematic` under CC0 was found on a source whose terms were read; sites that host builds keep them under their creators' terms. None is needed, and none should be taken.

## CQ15 At D9's limits

**The project** (`gen-stats.json`): 500,000 blocks in 221 pieces (79 to 7,256 blocks a piece, mean 2,262), 25 palette entries, 1,460 chests, box 510 by 159 by 504.

- **Size:** 31,629,007 bytes of project files: **63 bytes a block**, not ADR 0145's 50 (the tuple over six lines at its indents). The largest piece's file is 458,342 bytes; a **dense 48-cube** (110,592 blocks) is 6,898,547 bytes. The same town as a gzipped Sponge v3 file is 292,929 bytes.
- **Core in Node:** `loadProject` 279 ms, `saveProject` 536 ms, 43 MB of heap.

**In the app** (the built app under SwiftShader and xvfb; drawing is done by the CPU, so frame times are far worse than on a real graphics card, while the meshing and the main-thread work are real):

| | One-block project (baseline) | 221 pieces | One dense 48-cube | All 500,000 blocks as one template |
|---|---|---|---|---|
| Open to every row in the element list | 3.7 to 5.1 s | **10.5 s** (all 221 rows in the DOM) | 5.0 s | 12.5 s |
| Longest task after opening | 0.36 to 0.41 s | 4.7 s | 1.2 s | 6.6 s |
| Renderer after opening (working set / JS heap) | 346 to 364 MB / 74 to 82 MB | 405 MB / 121 MB | 462 MB / 91 MB | 568 MB / 275 MB |
| Select the largest template to its 3D view | 0.93 s | **1.3 s** (7,256 blocks) | **6.8 s** (one 6.2 s task) | **120 s** (one 24.7 s task) |
| Renderer after the view | | 450 MB / 155 MB | 1.17 GB / 837 MB | **3.7 GB / 2.9 GB**, GPU process 1.07 GB |
| Frames while dragging the view (p50 / p95) | 17 / 33 to 50 ms | 100 / 133 ms | 17 / 1,033 ms (6 frames) | 33 / 1,783 ms (7 frames) |
| Save (every file rewritten) | 76 to 83 ms | **1.0 s** (one 388 ms task) | 1.3 s | 2.7 s |

**Where the time goes** (`cq15-profile.json`, an unminified build):

- **Opening:** besides the app's own start-up work (picture decoding and `toDataURL`, present in the baseline too), about 3 s is **render-time lowering**: `App.tsx`'s `renderLowering` lowers every element for the export-layer checks, and a structure template's `lower` builds its `.nbt` (`rawFromTemplate`, `structureTemplateToNbt`) and gzips it in JavaScript (`longest_match`, `crc32`) on the renderer's main thread, for every piece. That is the larger part of the building's extra 5 to 7 s.
- **The preview:** deepslate's `Mesh` (`rebuildBufferV`, `merge`) and garbage collection: the renderer builds a JavaScript object a vertex. Its cost grows with the number of faces: 7,256 blocks of thin walls in 1.3 s, 110,592 dense blocks in 6.8 s, 500,000 blocks of thin walls in 120 s.

**Whether D9's limits stand:**

1. **Reading, storing, saving, placing:** yes. 500,000 blocks, 512 by 384 by 512 and about 220 pieces are fine for the worker (0.2 s with typed-array readers), the project files (about 32 MB), `loadProject` and `saveProject`, the element list and saving (1 s). D14's 10 s for a 500,000-block file holds if the renderer's side stays near today's open cost; the render-time lowering above is the part to remove (see B1121 below).
2. **The assembled view of D2 and D13:** **not with today's renderer.** Handing 500,000 blocks to deepslate's `StructureRenderer` took two minutes and 3 GB; even a dense 48-cube misses D14's 1 s by six times. B1128 cannot reuse the preview or the assembly view's drawing for a whole building. Either the building's view gets a mesher of its own (built in a worker from the pieces' typed arrays, only the faces that touch air, per-piece buffers kept and rebuilt only for an edited piece; the main thread only uploads buffers), or the view is capped (the pieces nearest the origin up to a block count, the rest as outlines, "N of M pieces shown" as Walk in it says). The first is new code of perhaps 10 to 20 KB in a lazy worker chunk (an estimate, not measured); the second fits B1128's share.
3. **One piece in the preview:** typical pieces are fine (1.3 s); a dense full 48-cube takes 6.8 s, so D14's "a 48-cube file read and shown in at most 1 s" holds for reading (6 to 141 ms) but not for showing a dense one.

## What this changes in each brief

- **B1115:** no change from this spike.
- **B1116:** the formats cannot "call the existing code" for Sponge v2 and v3 at D9's sizes: `structureTemplateFromSchem` over deepslate's tree takes 10 to 13 s and up to 2.2 GB for this town and would exceed the heap at the full box. All big arrays (Sponge v1 to v3 `BlockData`, Litematica `BlockStates`, legacy `Blocks`/`Add`/`Data`) are decoded from the raw bytes into typed arrays (`fast-schem.ts` shows the shape: 0.2 s, a few MB); `writeSchem` and `writeLitematic` write straight into a `Uint8Array` (the existing writer took 9 to 24 s). `CopiedBlocks.blocks` as an `Int32Array` of `x, y, z, palette` lets the worker transfer it. The 500,000-block test file is the one `gen.ts` writes (`makeCity(500_000)`), if B1116 wants the same input. Its own fixtures for `.litematic`, legacy `.schematic` and Sponge v1 and v2 come from its tests; `samples/cottage.*` can be the `.nbt` and `.schem` round trip's input.
- **B1117:** the world readers return typed arrays too, and run in the worker with paths main has checked.
- **B1118:** the model, split and replacements work on the typed-array blocks; colours are sampled from un-premultiplied pixels (divide by alpha; skip alpha 0).
- **B1119:** readers into growable typed arrays (OBJ and text STL); un-premultiply texels and skip transparent ones; cells walked along each triangle, not its whole bounding box; D5's 256 MB cap stands; the Khronos Meshopt Cube Test (CC0) is a ready file for the meshopt refusal.
- **B1121:** a piece's `lower()` runs on every element in the renderer's render-time checks (`App.tsx` `renderLowering`) and gzips the `.nbt` there: about 3 s of main-thread time for this building on opening and again after edits. Either the checks learn which layers a template writes without encoding it, or the kind's lowering becomes cheap for them (this touches `App.tsx`, which B1121 does not own: an orchestrator decision). The project files are about 63 bytes a block (D9's 25 MB becomes about 32 MB).
- **B1123:** the worker pattern above; nothing in `electron.vite.config.ts`; the `electron-vite/node` types reference; `terminate()` for `cancel`; a 1 GB heap cap; pictures decoded in main with `nativeImage` (one at a time; un-premultiplied by the worker), EXIF orientation read by our code if main decodes photos; answers bounded and typed arrays transferred. `app.asar`: see the budget note below.
- **B1125:** the review step's 3D view cannot draw a large copy through the preview renderer (see B1128); a capped view until B1128's mesher exists.
- **B1127:** colour picking from photos in the renderer keeps EXIF orientation right (Chromium applies it, verify at implementation); main's `nativeImage` would not.
- **B1128:** the assembled building view needs its own mesher in a worker (or a capped view, as in point 2 above); its 15 KB share may not cover a mesher: an orchestrator decision.
- **B1129:** the ghost preview in Try it is drawn by the same deepslate renderer; the same cap applies to a large building there.
- **B1131:** no change.

## Budget note: `app.asar` (for the fold)

`dist:dir` at `5c59434f` without the spike gave `app.asar` = **32,410,604 bytes (30.9 MiB)**, which `tools/check-size` reports as "30.9 MB (budget 32.0 MB)". ADR 0145 D14 and the plan's section 1 (C8) take it as "about 29.9 MB (stop line 31 MB)"; at 30.9 MiB it is **95,252 bytes under a 31 MiB stop line**, so the batch's planned +800 KB does not fit under that stop line (it fits under the 32 MiB budget). The spike's worker and harness chunks together added 45,469 bytes. First paint and the renderer total are unchanged by this spike (no product code).

## Cleanup

The throwaway lines in `app/src/main/index.ts`, `app/src/main/spike-b1113/`, the two copied specs in `app/e2e/`, `app/out`, `app/dist`, `app/e2e/output` and `app/build/runtime` were removed; the generated projects, `.schem` files, pictures and model files (about 1.4 GB at most) lived in the scratchpad and were deleted.
