# ADR 0145: Copy a building, and Put it in my world

Drafted by the orchestrator on 2026-12-08 at commit `e6e1710f` (1.5.28 in CI), from the user's request of 2026-12-08 (their words): "make an application which is able to look at any building/structure and replicate it and is able to bring it straight to our minecraft world./ other schematics". The plan is `docs/PLAN-copy-a-building.md` (briefs B1112 to B1132, reserves B1133 to B1137).

**Status: Proposed (2026-12-08).** The user's word of 2026-12-08 ("do all the recommended") answers the plan's three questions: inside MSM as **Copy a building**; photos and the user's own worlds both in scope, a server world folder the user points at included; **Straight into the save** offered as D11 guards it. The spikes B1112, B1113 and B1114 answer CQ1 to CQ18 below; the orchestrator folds their answers in before wave K1, and the decisions marked "after the spike" may change then. The vetoable defaults are listed at the end.

## Context

- **How the request is read** (the main session's reading, which the user can correct): not a separate program but a feature inside MSM, called **Copy a building**. It takes a building from four kinds of source, in this order of priority: (1) schematic and structure files made by other tools; (2) a box of one of the user's own worlds; (3) a 3D model file; (4) photos of a real building. Every source ends as a building in the project, seen live, walkable and editable in the Structure Studio, and **Put it in my world** places it into one of the user's worlds at a chosen spot, with a preview. The building also exports as `.schem`, `.litematic` and `.nbt` so other tools can use it.
- **What exists** (checked in the code on 2026-12-08):
  - `minecraft:structure_template` ([ADR 0021](0021-structure-templates-and-nbt.md)): a structure stored as JSON (`size`, `palette`, `blocks` as `[x, y, z, index]`, `block_entities` and `entities` as SNBT, `jigsaws`), lowered to gzip `.nbt` at the target's `dataVersion`. `@msm/plugin-structures` `src/nbt/` reads vanilla `.nbt` (both palette key styles, B547 Y12) and Sponge `.schem` versions 2 and 3, writes `.nbt` and `.schem` version 3, through deepslate's NBT module and our own SNBT printer. Import goes through the renderer (`session/importers.ts`, `importStructureFile`); File > Import Structure… lists the importers, with **From my test worlds** for builds saved by a structure block in the managed instance (ADR 0116 D3). An axis over 48 is the warning `structures.template-too-large`. A project file prints each `[x, y, z, i]` tuple over six lines: about 50 bytes a block.
  - The Structure Studio (`studios/structures/StructureStudio.tsx`) with Containers, Command blocks, **Run its redstone** and **Redstone in this building**; the structure preview; Live views 4 ([ADR 0122](0122-live-views-assembled-structures.md)): the jigsaw assembler, the assembly view and **Walk in it** (`terrain/walk-in.ts`); Try it's grounds **From my world** (a 48 by 32 by 48 read-only area of a save) and **One of my buildings** (a project structure template as the floor; [ADR 0117](0117-game-modes-flows-studios-try-it-and-tests.md) D4).
  - `@msm/interop` `world/`: `readWorldArea` reads a 48 by 32 by 48 area from a save's Anvil region files (gzip, zlib, uncompressed and `.mcc` chunks, the 1.18+ layout, 26.x palettes, `dimensions/minecraft/overworld/`; Overworld only; `WorldReadError` codes); `level.ts` reads `level.dat`; `map-export.ts` plans a world copy. Nothing writes region files.
  - World backups ([ADR 0102](0102-world-safety-backups-and-rename-warnings.md)): before MSM writes into `saves/<world>/`, main zips the world into `<msmHome>/backups/...` (D1); Restore unpacks beside the world (D3).
  - Play ([ADR 0084](0084-one-click-play-and-reload.md)): the managed Prism instance, the runtime's dev mode, `msm-dev/request.json` with the actions `reload`, `reopen` and `quit`, `status.json` written by the runtime.
  - Pictures: the AI helper already takes up to four pictures (ADR 0048 D3: re-encoded by a canvas, at most 1568 pixels a side, which drops a photo's EXIF and location data); Match my picture ([ADR 0140](0140-block-picture-taste-loop-and-quality-report.md) D6) maps a picture's colours, not its shapes; Blockloom draws block pictures ([ADR 0141](0141-blockloom-is-the-only-drawer.md)).
  - The AI helper ([ADR 0041](0041-ai-helper.md), [ADR 0125](0125-ai-helper-clarity.md)): the user's own key, proposal tools, a tray of things with **See it**; the prompt at 110,295 of 110,300 characters.
  - Budgets (B1098's DEVLOG entry): first paint 5,675,782 bytes (stop line 5,767,168; Rules on Paper's ceiling 5,676,364); the renderer total about 185 KB under its 20.8 MB stop line, and Rules on Paper keeps it at least 150 KB under; `app.asar` about 29.9 MB (stop line 31 MB). A building's heavy code cannot live in the renderer.
- **What other tools do, and what MSM will not do.** Schematic formats are documented by their projects (Sponge's specification; Litematica's and WorldEdit's sources, read for the format only, never copied). There is no honest way to turn photos into an exact building without photogrammetry, which needs dozens of overlapping pictures and heavy reconstruction, and whose result is a dense mesh, not a Minecraft build; MSM does not promise it. Map services and street imagery (Google Maps, Street View, Earth and the like) forbid this kind of extraction in their terms: MSM reads only files the user gives it.

## Decision

### D1. One feature, four sources, one result

**Copy a building** (File > **Copy a building…**, the palette, a card on Home's Make row, the Structure Studio's **Replace from…**, and Import Structure… for the new file types) opens one dialog with four source cards: **From a file**, **From one of my worlds**, **From a 3D model**, **From photos**. Each source ends in the same review step (D7) and adds, as one undo step, one `msm:building` element (D2) and its pieces, which are ordinary `minecraft:structure_template` elements. Nothing about a copied piece is special afterwards: the Structure Studio, jigsaw pools, the redstone views, Try it and the exporters treat it as any structure.

### D2. The kind `msm:building`: a building made of pieces

A new kind `msm:building` (131 kinds) in `@msm/plugin-structures`, folder `building`, schema `msm:building` (MSM mcdoc, as `msm:world_design`), holds:

```jsonc
{
  "size": [96, 41, 70],
  "origin": [48, 0, 35],
  "pieces": [{ "structure": "ns:castle/piece_0_0_0", "offset": [0, 0, 0] }, { "structure": "ns:castle/piece_1_0_0", "offset": [48, 0, 0] }],
  "source": { "type": "file", "file_name": "castle.litematic", "format": "litematic", "data_version": 4440, "author": "..." },
  "replaced": [{ "from": "minecraft:pale_oak_planks", "to": "minecraft:oak_planks", "count": 120, "why": "not_in_target" }]
}
```

- **Pieces** are at most 48 by 48 by 48 (the structure block's limit, which keeps each template editable and its JSON at most a few MB). A copy that fits is one piece. Pieces are named `<building path>/piece_<i>_<j>_<k>` by their place in the grid; empty grid cells make no piece.
- `source` is one of `file` (file name, format, the file's data version and author when it carries one), `world` (world name, dimension, the two corners, the save's data version), `model` (the kept model asset `buildings/<name>.<ext>` and the voxel settings of D5) or `plan` (the building plan of D6). It records where the copy came from and lets **Make it again** rebuild the pieces (from a kept model or a plan; a file or world copy is rebuilt only by choosing the file or box again).
- `replaced` is the report of D7, kept so the Studio can show it later and **Use instead** can change a choice.
- `origin` is the block of the building that lands on the chosen spot (by default the middle of the bottom layer).
- **Lowering** writes, besides the pieces' own `.nbt` files, four functions `data/<ns>/function/build/<path>.mcfunction`, `.../<path>/turned_90`, `_180` and `_270`, each one `place template` line a piece at its offset from the spot where the function runs (`~dx ~dy ~dz`, turned with the piece's rotation for the turned versions), plus whatever the spike says the area needs to be loaded first (after the spike, CQ8 and CQ9). So any copied building can be placed in any world with `/function ns:build/castle`, from a vanilla data pack, a Map, the Fabric mod or a Paper plugin, with no MSM code in the game.
- **Validators:** `buildings.piece-missing` (error: a piece names a template that is not in the project), `buildings.piece-too-large` (error: a piece over 48 on an axis), `buildings.too-large` (warning past the limits of D9), `buildings.blocks-replaced` (info, the count of D7's replacements).
- **Live view (ADR 0119 D1):** the building's pieces assembled in the structure preview (the assembly view of ADR 0122, fed the building's pieces and offsets instead of a jigsaw assembly), following every edit of a piece or the building; **Walk in it**; Try it's **One of my buildings** takes a building as well as a template (larger than the test area: the part around the origin, with "Keeps going in Minecraft" at the edge, as the redstone area says it). `docs/LIVE-VIEW-AUDIT.md` gains the row at the close.

### D3. From a file: every common format, read in main

| Format | Extension | Read | Write |
|---|---|---|---|
| Vanilla structure (also Create's and the structure block's) | `.nbt` | already (ADR 0021) | already, per piece |
| Sponge schematic v1, v2, v3 (WorldEdit 7, FAWE, Amulet) | `.schem` | v2 and v3 already; v1 new | v3, the whole building in one file (new) |
| Litematica (all regions) | `.litematic` | new (format versions after the spike, CQ1) | new, the whole building as one region |
| MCEdit and WorldEdit 6 legacy | `.schematic` | new: numeric ids and data through the measured table of D8 | no |

- The new readers and writers live in `@msm/plugin-structures` `src/formats/` (ADR 0021 D3 keeps structure I/O in this plugin), reached through a new subpath `@msm/plugin-structures/formats` that first paint never imports. The app's main process runs them in a worker thread (D10), so neither the renderer total nor first paint pays for them, and a 500,000-block file does not stall the window.
- A Litematica file's several regions become one building (each region's blocks at its own position); a file's entities and block entities come along (D9's rules on what is copied).
- Every block the target does not know is replaced by D7's rule and named; a file newer than the target gives today's `structures.newer-data-version` info.
- **Not read** (reserves): Axiom's `.bp` (closed format, no free sample to test against; B1133), Bedrock's `.mcstructure` (Bedrock block names; B1134).

### D4. From one of my worlds: a box out of the save

- The user picks a game location and a world (the lists Play and Maps already use; any location, read-only), or **Choose a world folder…**: any world folder the user points at through the open dialog, a server's world folder included (the folder named by its `level-name`, with `level.dat`, and for Bukkit-style servers its `<name>_nether` and `<name>_the_end` folders beside it; after the spike, CQ11). The user's answer of 2026-12-08 puts both photos and worlds, server worlds included, in scope. then a dimension (Overworld, the Nether, the End, and a project dimension if the save has one), and a box: two corners typed, or a size **around a spot**, where the spot is coordinates, **Where I stood when the game last saved** (the player's position in `level.dat`), or, while Play runs, **Where I am standing now** (D11). A top-down map of the save's heights and block colours around the spot (read from the chunks' height maps and the top blocks' map colours) lets the user drag the box.
- `@msm/interop` `world/` gains `readWorldBox` (any box up to D9's limits, all three dimensions in both the 26.x layout `dimensions/minecraft/<dim>/` and the older `DIM-1`/`DIM1`, block entities and the entity files' entities, through the existing region and chunk readers) and `readWorldHeights` (the top-down map). Saves older than the 1.18 layout (data version below 2860, after the spike, CQ11) are refused by a sentence ("Open this world in Minecraft 1.18 or newer once, then copy from it"). A save being played is read as it was last saved, and the dialog says so.
- What comes along: blocks, block entities (chest contents, signs, banners, command blocks' commands, said in the report), and item frames, armour stands, paintings and glow item frames. Mobs, villagers, items on the ground and players are not copied (vetoable default 5).

### D5. From a 3D model: voxelised at a chosen size

- **Reads** glTF 2.0 (`.gltf` with its files, `.glb`), Wavefront `.obj` with its `.mtl` and textures, `.stl` (binary and text), and Blockbench `.bbmodel` (its cubes and textures, through the existing reader of `@msm/interop` `blockbench/`). Refused by name: Draco and meshopt compression, skinned or animated poses (the model is taken as it stands), files over 256 MB (after the spike, CQ13).
- **Settings:** the size (the longest side in blocks, 32 by default, 8 to 256), which way is up, **Hollow** (the default: the shell two blocks thick, a floor where the model has one) or **Solid**, and the blocks to use: **Building blocks** (the default: full cubes that do not fall, glow, burn by themselves or need a tool to place, by the target's list of D8), **Wool and concrete**, **Terracotta**, or a list the user picks.
- **Colours:** each block takes the colour of the model's surface inside it (the texture at that spot, or the material's base colour), matched to the nearest block in CIELAB by each block's average side and top colour, computed in main from the textures of the user's own client jar in the asset cache (never stored in a project, an export or the AI's context; kept beside the cache as a derived file, recomputed when the cache changes). This is the colour rule of Match my picture applied to blocks instead of palettes; the matching code is our own in `@msm/buildings`, checked against the same test vectors as `@msm/plugin-library`'s colour maths.
- The model file is kept as the asset `buildings/<name>.<ext>` (never exported, like `blockbench/<name>.bbmodel`), so changing the size or the blocks and **Make it again** works later.
- The voxeliser is pure code in a new package `@msm/buildings` (`src/models/`): triangle and box overlap on the surface, a flood fill from outside for **Solid**, the texture sampled at each block's nearest surface point. It runs in main's worker (D10).

### D6. From photos: a plan the user can see and fix, read by the AI helper when there is a key

MSM does not reconstruct a building from photos. It offers an honest route in two halves:

1. **The building plan** (`src/plan/` of `@msm/buildings`, JSON in the building's `source.plan`): up to eight **masses** (each a footprint of rectangle, L, T, U, circle or a polygon of up to 12 corners, in blocks; floors and floor height; walls with a colour or a chosen block; a band between floors; corner posts), each with a **roof** (flat with a parapet, gable with its ridge direction, hip, shed, gambrel, mansard, pyramid, cone or dome; its pitch and overhang; a colour), **openings** per side and floor (windows by count, width, height and sill; doors by place), and **extras** (chimneys, a porch with steps, battlements). A deterministic generator turns the plan into blocks: walls and roofs from the block families that have stairs and slabs, chosen by colour as in D5, glass panes for windows, a door of the wall's wood. The same plan always gives the same blocks. Inside: floors and a ladder or stairs between them, nothing else.
2. **Reading the photos** (needs the user's own key): the user gives one to four photos; the AI helper looks at them and proposes a plan through a new proposal tool `propose_building_plan` (its input is the plan schema, checked before it reaches the tray). The plan appears in the plan editor beside the photos with a live 3D view; the user fixes the size, floors, roof and windows by hand and picks colours by clicking on a photo (Match my picture's colour picking). **Without a key** the same editor starts from a plain house, and the user builds the plan by hand while looking at the photos.

- The user is told, in the dialog and the guide, what this gives: the building's shape, size, roof and colours roughly, as a Minecraft builder would sketch it from a photo; not its exact details, ornaments or inside. Real size comes from the user ("about 12 metres wide"; one block is one metre) or from counting floors.
- Photos go to Anthropic only when the user presses **Read my photos**, with their key, re-encoded first (no location or camera data), and are never kept in the project unless the user keeps one as a reference picture (an asset, never exported). MSM fetches nothing from the web and reads no map service.
- The tool and its prompt topic follow ADR 0125: a topic file `packages/ai/src/prompt/buildings.md` pinned by a truth test, and a raise of the prompt budget recorded in ADR 0125 D7 (the prompt is full; after the spike, CQ17, about 2,500 characters).
- The photo route is measured only as far as a machine can measure it (CQ16 to CQ18: does the plan describe twelve kinds of building well enough to be recognised, and does a scripted plan come through the tool and the editor unchanged); how well the model reads real photos is the user's check with a real key, written in `docs/guide/copy-a-building-check.md`, never claimed in the guide.

### D7. The review step: what changes, said before anything is added

Every source ends in one screen: a 3D view of the result, its size and block count, **Turn** (90-degree steps), **Mirror**, **Trim empty edges**, **Move the spot** (D2's `origin`), and the list **Blocks that change**: each block the target does not have, with what MSM uses instead and why, and **Use instead…** to pick another. MSM's choice, in order:

1. the target's rename table (old names the game itself renames on loading, measured, D8);
2. for numeric ids of legacy files, the measured legacy table (D8);
3. a block of the same shape family (`_stairs`, `_slab`, `_wall`, `_fence`, `_planks`, `_log`, `_pane`, `_door`, `_trapdoor`, `_button`, `_pressure_plate`, `_carpet`, `_wool` and the rest) with the nearest colour, keeping the states that family has;
4. otherwise the nearest full block by colour.

Blocks from other mods' namespaces are replaced the same way and named with their mod. States the target's block lacks are dropped and counted. Nothing is replaced silently, and the counts stay in `replaced`.

### D8. Facts for each target: legacy ids, renames, saves, measured on the game

- Plugin API **1.44.0** (additive, `@experimental`): `Target.loadBuildingFacts?(): Promise<BuildingFacts>`, loaded on first use as `loadJavaProject` is (ADR 0126), so first paint does not carry the tables. `BuildingFacts` holds `legacyBlocks` (numeric id and data to a block state, and old block entity ids to new ones), `renames` (old block names the target's game turns into new ones on load), `save` (the region folders of each dimension, the newest and oldest data versions MSM reads, the height map names, the chunk fields a write must change, after CQ4 to CQ7), `placeTemplate` (what `place template` needs, after CQ8 and CQ9) and `buildingBlocks` (the blocks D5's **Building blocks** may use and the reason each other full block is left out).
- **Measured, not copied:** the legacy and rename tables are made by a tool, `tools/measure-building-facts/`, that writes a world in an old format with every legacy id and data value (and every old name) in it, lets the target's dedicated server upgrade it, and reads the result back (after the spike, CQ2 and CQ3). No third-party table (WorldEdit's, Amulet's, ViaVersion's) is vendored, which keeps MSM's licence clean and the table true to each target. If the game no longer upgrades pre-1.13 worlds, the spike says so and the legacy format moves to a reserve.

### D9. Limits of a copy

- A copy is at most **512 by 384 by 512** blocks and **500,000** blocks that are not air (about 25 MB of project files at the current one-tuple-a-block layout, and up to about 220 pieces); past that, the dialog asks the user to copy a smaller box or a lower size and says why. These are vetoable defaults (vetoable default 4) and the spike measures load, save and the preview at the limit (CQ15) before they are fixed.
- A compact block layout for large templates (a packed field in `minecraft:structure_template`) is not part of this ADR; it is reserve B1136, taken only if the spike shows the limits are too tight for real buildings.

### D10. Where the work runs

- **Main**, in a Node worker thread (after the spike, CQ12: how electron-vite bundles a worker entry and how it runs in the packaged app), runs every reader, the voxeliser, the plan generator, the colour table, the world box reader and the region writer. The renderer sends a request and gets back element JSON, a summary and a preview of the blocks. Images (model textures, photos for colour picking) are decoded in main with Electron's `nativeImage` (PNG and JPEG; CQ13) and handed to the worker as pixels.
- **IPC:** one family `copyBuilding:*` (`readFile`, `listWorldBox`, `readWorldBox`, `readHeights`, `voxelise`, `buildPlan`, `blockColours`, `placeInSave`, `takeBackOut`, `installForGame`, `cancel`), every path checked as the existing world readers check (real paths inside the location's `saves/` or a world folder the user chose, which must hold `level.dat`, the user's chosen files only through the open dialog), every answer bounded in size, the worker cancelled when the dialog closes.
- **The renderer** carries only the dialog, the review step, the world box picker, the plan editor and **Put it in my world**, each a lazy chunk (`app/src/renderer/src/copybuilding/`), plus the Building Studio's lazy chunk; first paint carries only the entry points and the kind.

### D11. Put it in my world

From the Building Studio, the review step and the palette: **Put it in my world…** picks the game location and world, the dimension, the spot (coordinates; **Where I stood when the game last saved**; **Where I am standing now** while Play runs), the turn, and shows a **preview**: Try it's **From my world** ground around the spot with the building drawn in it as a see-through ghost, **Show what it replaces** (the blocks inside its box that change, with a warning when a container with items or a block entity is among them), and the count. Then one of two ways, chosen for the user by the world's state:

1. **In the game** (the default whenever the game is or may be open, and the only way when the world's data version differs from the target's or the land at the spot is not made yet). MSM backs the world up (ADR 0102 D1, following `backups.beforeInstall`), installs the project's data pack into the world (`datapacks/`), and:
   - in Play's managed instance while it runs: asks the runtime to run the building's function at the spot (a new request action `run_function` with the dimension, position and function, allowed only for `build/` functions of the project's namespaces; the runtime answers in `status.json`, which also gains the player's dimension and position for **Where I am standing now**);
   - in any other world: shows the line to type, `/execute in <dim> positioned <x> <y> <z> run function ns:build/castle`, with **Copy**, and says that the world needs cheats on (or Open to LAN with cheats) for it.
2. **Straight into the save** (only when the game is closed, the world's data version equals the target's, and every chunk the building touches already exists; after the spike, CQ4 to CQ7 and CQ10). MSM always backs the world up first (this cannot be switched off), saves the blocks the building will cover into `<msmHome>/backups/<location>/<world>/placed-<stamp>.nbt`, writes the blocks, block entities and entities into the region files (each file through a temporary file and one rename), marks what the game must work out again (light, height maps and anything else the spike names), and offers **Take it back out**, which writes the saved blocks back by the same rules. A world whose lock file is held is refused ("Close Minecraft first"); a building over land that is not made yet is refused ("Walk there in the game once, or use In the game").

A world folder the user chose (a server's world included) is treated as a world of a location: **In the game** installs into its `datapacks/` (for a server, the line is typed in the server console or by an operator), and **Straight into the save** needs the server stopped (its lock free). `@msm/interop` `world/` gains `writeWorldBox` (pure over the injected file system, like the readers) and `isWorldOpen` (the lock check, CQ10). Nothing outside the chosen world folder and MSM's own backups folder is written.

### D12. Export as other tools' files

The Building Studio's **Export this building…** writes the whole building as one Sponge `.schem` (version 3), one `.litematic` (one region), or the pieces as `.nbt` files, through the plugin's exporters (ADR 0021 D3's contribution point) and the existing `exports:writeFiles` channel. The project's Export menu's two structure exports keep working on pieces as today.

### D13. Everything visible live

- `msm:building`: the assembled view, **Walk in it** and Try it's **One of my buildings** (D2).
- The dialog's review step and the plan editor each show a live 3D view of the result that follows every setting (turn, size, blocks, every plan field) within 300 ms of the edit; the plan editor's view is the structure preview over the generator's answer from main.
- **Put it in my world**'s preview (D11) follows the spot, the turn and the world.
- No other kind changes. The audit row for `msm:building` is added at the close.

### D14. Versions and cost

- Plugin API 1.44.0 (D8). Script API unchanged. One new kind (131). One new package `@msm/buildings` (layers: `@msm/plugin-api` and `@msm/plugin-structures`; `tools/check-deps/layers.json` gains its line). No new third-party dependency: deepslate's NBT module and fflate are already in the catalogue, image decoding is Electron's, and glTF, OBJ and STL are read by our own small readers.
- **First paint:** the batch's ceiling is Rules on Paper's ceiling plus 2,200 bytes (**5,678,564**), at most the plan's share a brief. **Renderer total:** the batch adds at most 110 KB and leaves the total at least 40 KB under the 20.8 MB stop line; a brief that would go past its share stops and reports, and the orchestrator asks the user before any raise of the stop line. **`app.asar`:** at most 800 KB for the batch (main code, the worker and the gzipped facts).
- **Time:** a 48-cube file read and shown in at most 1 s; a 500,000-block file in at most 10 s with a progress line; a 32-block model voxelised in at most 2 s; a plan rebuilt in at most 300 ms; a straight-into-the-save write of a 48-cube building in at most 3 s on the CI machine (after the spike, CQ15).

### D15. What does not change

The `minecraft:structure_template` layout and its lowering (ADR 0021), the jigsaw assembler (ADR 0122), backups' settings (ADR 0102), the AI helper's key handling and tray (ADR 0125), and Match my picture (ADR 0140). Try it's areas stay read-only views of a save.

## The spikes' questions (CQ1 to CQ18; B1112 to B1114)

B1112 (on the game, both targets; Gradle and the dedicated server):

- **CQ1** Litematica's format versions in use for 26.x (the `Version` and `SubVersion` fields), the bit packing of `BlockStates` (spanning longs, not padded), negative region sizes; checked against our own written files placed in the game by `place template` after conversion, block for block.
- **CQ2** Does the 26.3 and 26.4 server still upgrade a pre-1.13 chunk (data version 1343, 1.12.2) with numeric `Blocks`, `Add` and `Data` arrays? If yes, how many of the 4,096 id and data pairs map, and how old block entity ids (`Chest`, `Sign`, `MobSpawner`) come out.
- **CQ3** The same for block renames after 1.13 (chunks stamped with older data versions and old names such as `grass`, `grass_path`): the list of old names the game renames, and where to take the list of names to feed it from (mcmeta's per-version registries, fetched by the tool, never vendored).
- **CQ4** A box written by our own writer into a world the 26.3 server made: after a restart, are the blocks, block entities (chest items, sign text), entities (item frame, armour stand) all there?
- **CQ5** Light: what must a writer change so the game relights the written box (the chunk's light flag, removed light sections, or something else), checked by sky and block light read back inside and under the building.
- **CQ6** Height maps and points of interest: does the game rebuild them on load if the writer removes them, or does it need them written (a bed and a bell claimed by a villager after the write)?
- **CQ7** Writing into a chunk that does not exist yet, or one not at the full status: refused, as D11 says, or possible?
- **CQ8** `place template` of a template from a data pack: any size limit; what happens when part of the box is not loaded; does `forceload` in the same function help, or must placing wait a tick (a `schedule`)?
- **CQ9** The time `place template` takes for a 48-cube piece and for 220 pieces in one function; whether a large building needs its pieces spread over ticks.
- **CQ10** The world lock: how a held `session.lock` shows on Linux (and, from the code, on Windows), so `isWorldOpen` can tell an open world from a closed one without disturbing the game.
- **CQ11** The oldest save layout `readWorldBox` reads without a format of its own (the 1.18 layout, data version 2860), and the folders of the Nether and the End in 26.x saves.

B1113 (the app side, no Gradle):

- **CQ12** A Node worker thread from electron-vite's main build: how the entry is bundled, that it runs in `dist:dir` and the packaged smoke, how it is cancelled, and its memory for a 500,000-block file.
- **CQ13** `nativeImage` decoding PNG and JPEG in main (speed for a 4096-pixel texture, colour accuracy), and the largest model file the readers take in reasonable time.
- **CQ14** Free, licence-clean sample files for the fixtures: files the batch writes itself in each format, plus any CC0 schematic or model found (its licence recorded); none taken from a site whose terms forbid it.
- **CQ15** At D9's limits: a project with 500,000 blocks in 220 pieces, its load and save times, the element list, the structure preview's frame time, the renderer's memory; the 48-cube piece's JSON size.

B1114 (the photo route):

- **CQ16** Twelve kinds of building (a gabled cottage, an L-shaped farmhouse, a terrace of houses, a round tower with a cone roof, a church with a nave and a tower, a flat-roofed modern box, a barn with a gambrel roof, a lighthouse, a castle keep with battlements, a three-roof pagoda, a tall office block, a windmill's tower) written as plans by hand from the spike's own descriptions; the generator's pictures of each, judged by the orchestrator as recognisable or not. The bar: at least ten of twelve, or the plan schema grows before K2.
- **CQ17** The tool's input schema and the prompt topic's size in characters; a scripted model run through `propose_building_plan` into the tray and the editor, unchanged.
- **CQ18** Which settings of the plan the user changes most in a by-hand session of five buildings (the editor puts those first).

## Limits (said in the guide; CL1 to CL10, as proposed)

- **CL1** Photos give a building's shape, size, roof and colours roughly, not a copy: no ornaments, no inside, no exact windows. There is no photogrammetry and no 3D scan.
- **CL2** MSM reads only the user's own files and saves. It does not fetch pictures, models or schematics from the web or any map service.
- **CL3** Saves older than the 1.18 layout are not read (CQ11); a world in another version than the target is placed only **In the game**.
- **CL4** **Straight into the save** only with the game closed, in the target's version, over land that is already made.
- **CL5** Axiom's `.bp` and Bedrock's `.mcstructure` are not read (reserves B1133, B1134).
- **CL6** Models: no Draco or meshopt compression, no animated poses; colours by the nearest block, no textures of their own.
- **CL7** Mobs and dropped items are not copied out of worlds; command blocks' commands are copied as they are and named in the report.
- **CL8** Blocks of other mods are replaced by vanilla blocks (named).
- **CL9** At most D9's size; larger buildings are split by the user into several copies.
- **CL10** **In the game** in a world without cheats needs Open to LAN with cheats, or an operator on a server.

## Consequences

- Any schematic, world box, model or photo becomes ordinary structure templates and one small element, so every existing structure feature works on it, and the building plays in any world through one data pack function, with or without mods.
- MSM writes into a user's save for the first time beyond `datapacks/`. That is guarded by the closed-game check, the target's data version, a backup that cannot be turned off, the saved covered blocks with **Take it back out**, and a writer checked on the game on every CI run.
- The renderer stays near its stop line: the formats, voxeliser, plan generator and world I/O live in main, and the batch's renderer share is fixed.
- The AI prompt budget rises once, by a line in ADR 0125 D7.
- DESIGN gains a section 23 at the close; section 13's Structures paragraph points to this ADR now.

## Vetoable defaults (for the user, at the close)

1. The feature lives inside MSM as **Copy a building**, not as a separate program.
2. **In the game** is the default way to put a building into a world; **Straight into the save** is offered only when it is safe (D11).
3. A world is always backed up before **Straight into the save**, and that backup cannot be switched off.
4. Limits: 512 by 384 by 512 blocks and 500,000 blocks that are not air a copy, in pieces of 48 cubed (D9).
5. Out of worlds, mobs and dropped items are not copied; item frames, armour stands, paintings and chest contents are.
6. A block the game lacks becomes the nearest block by D7's order, named in the review step.
7. Models: hollow, 32 blocks on the longest side, **Building blocks**.
8. Photos: read by the AI helper only when the user asks and has a key; otherwise the plan is made by hand.
9. A building placed turned uses four functions (one a turn) rather than one function with a choice.
10. Legacy ids and renames are measured on each target's game rather than taken from another tool's tables.
