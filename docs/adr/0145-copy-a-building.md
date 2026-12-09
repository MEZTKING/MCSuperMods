# ADR 0145: Copy a building, and Put it in my world

Drafted by the orchestrator on 2026-12-08 at commit `e6e1710f` (1.5.28 in CI), from the user's request of 2026-12-08 (their words): "make an application which is able to look at any building/structure and replicate it and is able to bring it straight to our minecraft world./ other schematics". The plan was `docs/PLAN-copy-a-building.md` (briefs B1112 to B1132, reserves B1133 to B1137); it was deleted at the close B1132, its rules, waves, reserves and notes moved into "Close (B1132)" at the end.

**Status: Accepted with findings (B1132, 2026-12-09).** Proposed 2026-12-08; amended from the spikes B1112 to B1114 on 2026-12-09 (A1 to A16 below) and at B1123's merge (the jobs in a `utilityProcess`, the amendment at the end); accepted at the close with each decision's outcome as built, the spikes' answers as found, limits CL1 to CL14 as they now stand, the measured sizes, times and parity counts, findings F1 to F24 and the named follow-ups in "Close (B1132)" at the end. Where a decision's text and an amendment differ, the amendment stands; where an amendment and the close differ, the close records what was built. The user's word of 2026-12-08 ("do all the recommended") answers the plan's three questions: inside MSM as **Copy a building**; photos and the user's own worlds both in scope, a server world folder the user points at included; **Straight into the save** offered as D11 guards it. The spikes B1112, B1113 and B1114 answered CQ1 to CQ18 on 2026-12-09 (`docs/reference/spikes/b1112/`, `b1113/`, `b1114/`). **Amended from the spikes on 2026-12-09**: D2 to D11, D13, D14, the limits and the vetoable defaults, in the section "Amendment after the spikes (B1112 to B1114)" below (A1 to A16, the answers CQ1 to CQ18 and the twelve verdicts). Where a decision's text and the amendment differ, the amendment stands; the lines changed in place say "as amended". The amended decisions stand for implementation from wave K1. The vetoable defaults are listed at the end.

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

- **Pieces** are at most **32 by 32 by 32** (as amended, A2: 48 was the structure block's limit, which `place template` does not have; a dense 32-cube is 32,768 blocks, about 2 MB of JSON, placed in about a third of a second and under one tick part's budget). A copy that fits is one piece. Pieces hold no air entries, so a placed building leaves the world's blocks where it has none (CL11). Pieces are named `<building path>/piece_<i>_<j>_<k>` by their place in the grid; empty grid cells make no piece.
- `source` is one of `file` (file name, format, the file's data version and author when it carries one), `world` (world name, dimension, the two corners, the save's data version), `model` (the kept model asset `buildings/<name>.<ext>` and the voxel settings of D5) or `plan` (the building plan of D6). It records where the copy came from and lets **Make it again** rebuild the pieces (from a kept model or a plan; a file or world copy is rebuilt only by choosing the file or box again).
- `replaced` is the report of D7, kept so the Studio can show it later and **Use instead** can change a choice.
- `origin` is the block of the building that lands on the chosen spot (by default the middle of the bottom layer).
- **Lowering** writes, besides the pieces' own `.nbt` files, four functions `data/<ns>/function/build/<path>.mcfunction`, `.../<path>/turned_90`, `_180` and `_270`, each one `place template` line a piece at its offset from the spot where the function runs (`~dx ~dy ~dz`, turned with the piece's rotation for the turned versions), forceloading first and spread over ticks in parts (as amended, A3). So any copied building can be placed in any world with `/function ns:build/castle`, from a vanilla data pack, a Map, the Fabric mod or a Paper plugin, with no MSM code in the game.
- **Validators:** `buildings.piece-missing` (error: a piece names a template that is not in the project), `buildings.piece-too-large` (error: a piece over 32 on an axis; as amended, A2), `buildings.too-large` (warning past the limits of D9), `buildings.blocks-replaced` (info, the count of D7's replacements).
- **Live view (ADR 0119 D1):** the whole building drawn in block colours by a mesher of its own (as amended, A8: the structure preview's renderer cannot draw a large building), with each piece opened in the textured structure preview, following every edit of a piece or the building; **Walk in it**; Try it's **One of my buildings** takes a building as well as a template (larger than the test area: the part around the origin, with "Keeps going in Minecraft" at the edge, as the redstone area says it). `docs/LIVE-VIEW-AUDIT.md` gains the row at the close.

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
- The tool and its prompt topic follow ADR 0125: a topic file `packages/ai/src/prompt/buildings.md` pinned by a truth test, and no raise of the prompt budget (as amended, A12: the guidance travels with the photo run and the prompt gains one short paragraph paid for by a trim).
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

- A copy is at most **512 by 384 by 512** blocks, **500,000** blocks that are not air and **1,000 pieces** (as amended, A2 and A9: about 32 MB of project files at the measured 63 bytes a block); past that, the dialog asks the user to copy a smaller box or a lower size and says why. These are vetoable defaults (vetoable default 4) and the spike measures load, save and the preview at the limit (CQ15) before they are fixed.
- A compact block layout for large templates (a packed field in `minecraft:structure_template`) is not part of this ADR; it is reserve B1136, taken only if the spike shows the limits are too tight for real buildings.

### D10. Where the work runs

- **Main**, in a Node worker thread (after the spike, CQ12: how electron-vite bundles a worker entry and how it runs in the packaged app), runs every reader, the voxeliser, the plan generator, the colour table, the world box reader and the region writer. The renderer sends a request and gets back element JSON, a summary and a preview of the blocks. Images (model textures, photos for colour picking) are decoded in main with Electron's `nativeImage` (PNG and JPEG; CQ13) and handed to the worker as pixels.
- **IPC:** one family `copyBuilding:*` (`readFile`, `listWorldBox`, `readWorldBox`, `readHeights`, `voxelise`, `buildPlan`, `blockColours`, `placeInSave`, `takeBackOut`, `installForGame`, `cancel`), every path checked as the existing world readers check (real paths inside the location's `saves/` or a world folder the user chose, which must hold `level.dat`, the user's chosen files only through the open dialog), every answer bounded in size, the worker cancelled when the dialog closes.
- **The renderer** carries only the dialog, the review step, the world box picker, the plan editor and **Put it in my world**, each a lazy chunk (`app/src/renderer/src/copybuilding/`), plus the Building Studio's lazy chunk; first paint carries only the entry points and the kind.

### D11. Put it in my world

From the Building Studio, the review step and the palette: **Put it in my world…** picks the game location and world, the dimension, the spot (coordinates; **Where I stood when the game last saved**; **Where I am standing now** while Play runs), the turn, and shows a **preview** (as amended, A8: the land around the spot read from the save and drawn in block colours by the building view, with the building see-through in it), **Show what it replaces** (the blocks inside its box that change, with a warning when a container with items or a block entity is among them), and the count. Then one of two ways, chosen for the user by the world's state:

1. **In the game** (the default whenever the game is or may be open, and the only way when the world's data version differs from the target's or the land at the spot is not made yet). MSM backs the world up (ADR 0102 D1, following `backups.beforeInstall`), installs the project's data pack into the world (`datapacks/`), and:
   - in Play's managed instance while it runs: asks the runtime to run the building's function at the spot (a new request action `run_function` with the dimension, position and function, allowed only for `build/` functions of the project's namespaces; the runtime answers in `status.json`, which also gains the player's dimension and position for **Where I am standing now**);
   - in any other world: shows the line to type, `/execute in <dim> positioned <x> <y> <z> run function ns:build/castle`, with **Copy**, and says that the world needs cheats on (or Open to LAN with cheats) for it.
2. **Straight into the save** (only when the game is closed and every chunk the building touches exists, is `full` and is at the target's data version; as amended, A1). MSM always backs the world up first (this cannot be switched off), saves the blocks the building will cover into `<msmHome>/backups/<location>/<world>/placed-<stamp>.nbt`, writes the blocks, block entities and entities into the region files (each file through a temporary file and one rename), marks what the game must work out again (light, height maps and anything else the spike names), and offers **Take it back out**, which writes the saved blocks back by the same rules. A world whose lock file is held is refused ("Close Minecraft first"); a building over land that is not made yet is refused ("Walk there in the game once, or use In the game").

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
- **First paint:** the batch's ceiling is Rules on Paper's ceiling plus 2,200 bytes (**5,678,564**), at most the plan's share a brief. Rules on Paper's B1099 is bringing first paint down (to about 5,605,000); the ceiling is measured again after B1099 merges and stays the lower of the two (A15). **Renderer total:** the batch adds at most 110 KB and leaves the total at least 40 KB under the 20.8 MB stop line; a brief that would go past its share stops and reports, and the orchestrator asks the user before any raise of the stop line. **`app.asar`:** at most **450 KB** for the batch (as amended, A11; it was 800 KB).
- **Time** (as amended, A9): a 32-cube file read and shown in at most 1 s (a dense one in at most 2.5 s); a 500,000-block file read in at most 1 s in the worker and its first picture in at most 5 s, with a progress line; a 32-block model voxelised in at most 2 s; a plan rebuilt in at most 300 ms; a straight-into-the-save write of a 48-cube building in at most 3 s on the CI machine (after the spike, CQ15).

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

## Amendment after the spikes (B1112 to B1114)

2026-12-09, the orchestrator, at `290081d7`, from `docs/reference/spikes/b1112/README.md` (CQ1 to CQ11, on the vanilla 26.3 and 26.4-snapshot-7 dedicated servers), `b1113/README.md` (CQ12 to CQ15, in the built and the packaged app) and `b1114/README.md` (CQ16 to CQ18). No answer was a no-go. The legacy format stays in the batch. A1 to A16 amend the decisions; the plan's briefs are rewritten to match.

### A1. Straight into the save: the refusal and the fields a write changes (D11, D8; CQ4 to CQ7, CQ11)

- **Refused unless every chunk the building touches exists, has the status `minecraft:full` and carries the target's data version.** A part-made chunk of a noise world loses the write (0 of 1,152 blocks kept at `structure_starts` and `biomes`), and part-made chunks are the usual state at the edge of explored land (a fresh world: 1 `full` chunk among 529). An old world opened in 26.x keeps its chunks' old data versions until each is saved again, so the check is a chunk's, not the world's. The sentences: "This land is not finished yet. Walk there in the game once, or use In the game." and "This part of the world was last saved by an older Minecraft. Walk there in the game once, or use In the game." Each names the chunk's place, and the dialog shows it on the map.
- **A write changes exactly this** in each chunk it touches, and nothing in a neighbour:
  - the sections' block palettes and data (the 26.x form: a bare name only for a block's default state, `{id, properties}` with every property otherwise; bits `max(4, ceil(log2(palette size)))`, not spanning longs; no `data` for a one-entry palette);
  - `SkyLight` and `BlockLight` **removed from every section of the chunk**, not only the touched ones (a floating building casts its shadow into sections below), and `isLightOn` set to `0b`;
  - the `Heightmaps` compound removed (the game rebuilds all four);
  - in the `poi` region file, every touched section's entry marked `Valid: 0b` (the game rebuilds the records from the blocks; villagers then claim a written bed and bell);
  - `block_entities` and the entity file's `Entities` replaced within the box, block entities in the game's form (`components: {}` and `keepPacked` where the game writes them), entities with new UUIDs.
- Each of the three region files (`region`, `entities`, `poi`) goes through a temporary file and one rename. **Take it back out** writes by the same rules.
- The status key (`Status` on 26.3, `status` on 26.4), the full status's name and the list above are facts (`BuildingFacts.save`), never literals in the writer.

### A2. Pieces are 32 cubed, and a copy has at most 1,000 of them (D2, D9; CQ8, CQ9, CQ15)

The 48 limit belongs to the structure block; `place template` has none. A dense 48-cube takes 0.7 to 1.2 s to place (a visible stall), cannot be split across ticks, is 6.9 MB of JSON and takes 6.8 s to show. A 32-cube is at most 32,768 blocks: under one part's budget (A3), about 2 MB of JSON, about a third of the time to place and to show. So a piece is at most 32 by 32 by 32. The cost is more pieces (B1113's town of 221 pieces at 48 becomes several hundred), so a copy is also limited to **1,000 pieces**, the element list folds a building's pieces under its row, and the render-time cost of many pieces is removed (A10). Today's warning `structures.template-too-large` (an axis over 48) is unchanged for templates that are not pieces.

### A3. Lowering: forceload, parts over ticks, a marker for the spot (D2; CQ8, CQ9)

- `place template` fails whole, and silently inside a function, when any chunk under the piece is not loaded. So each function forceloads before it places: `forceload add` works in the same function, takes at most 256 chunks a command, and costs time itself (990 chunks: 2.5 s), so a part forceloads only its own pieces' chunks.
- The pieces are grouped, in grid order, into **parts of at most 50,000 template entries** (about 0.3 to 0.5 s of server time; one 32-cube always fits). `build/<path>` is the first part; the others are `build/<path>/part_<n>`, and the turned versions `build/<path>/turned_90`, `turned_90/part_<n>` and so on. A part places its pieces and schedules the next one tick later; the part after it removes the forceload the earlier one added, and a last part removes the last.
- A scheduled function does not keep the place it was run from. The first part therefore summons a marker entity at the spot, tagged for this building and its step; each scheduled part runs `as` and `at` the markers at its step, moves them to the next step, and the last part removes them. Two builds of the same building at once do not disturb each other (verify at implementation: B1121 against the function checker, B1130 on the game).
- A chunk the map itself keeps forceloaded loses that when the building's last part removes its forceload, unless B1121 finds a guard that both targets accept; said in the guide (CL12).
- Turns and mirrors are about the template's origin: `clockwise_90` maps (x, z) to (-z, x), `180` to (-x, -z), `counterclockwise_90` to (z, -x). A turned function places each piece at its offset turned the same way with the same rotation argument. These maps and the budget are `BuildingFacts.placeTemplate`.
- **In the game** therefore finishes a few ticks after the function returns; the runtime's `run_function` answers when the first part has run, and the app says how long the rest takes.

**As built (B1130b).** B1130 ran A3 on the game and three of its findings changed the lowering; B1130's `SampleBuildingsParityTest` now requires each on both targets.

- **The box `place template` checks (F1).** Read from `PlaceCommand.placeTemplate` on both targets and confirmed on the game: the command refuses unless every chunk from `ChunkPos(pos)` to `ChunkPos(pos + template size)` is loaded, the size unturned whatever the rotation argument, so one block past the template's last block on x and z. For a turned piece that box lies on the other side of its position from the blocks it fills (half way round, up to 32 blocks east and south of a piece that fills west and north). Each part now forceloads the union of the box its pieces fill and the box the game checks for each of them (`PLACE_TEMPLATE_CHECK_PAST`); the plain placement gains the one block past.
- **The marker (F2).** A marker summoned into a chunk its function has just loaded is not seen by `@e` until the game has loaded that chunk's entities. The entry function now only keeps the spot: it notes whether the spot's chunk was forceloaded already, forceloads it, summons the marker (with the tag `msm.build.spot` when it was) and schedules step 2; it places nothing, so a building appears from the next tick. Every later step takes one marker of its step (`limit=1`, tagged `msm.build.now` for that run) and, when it sees none, schedules itself again a tick later, at most 1,200 times a step, a minute on a server keeping time (`BUILDING_MARKER_WAIT`; a counter `#<step tag>` in the scoreboard objective `msm.build`, which the entry adds, reset when a marker is seen or the wait is given up). 200 was tried first and was too short: on the GameTest server, which runs ticks as fast as it can while land is made on other threads, a building over land not yet made waited 16 to 562 ticks for its marker. One marker a run keeps two builds at once apart. The game keeps one scheduled call of a function a tick (a second `schedule ... append` of the same function for the same tick replaces the first), so two runs of a turn at once share a step's calls: a count `#<step tag>.n` of the markers waiting at a step, added to as a marker reaches it and taken from as one leaves, makes the step call itself again while a marker waits. A wait given up leaves the spot's chunk forceloaded, as nothing knows where it is any more. Storage was considered for carrying the spot and rejected: a function cannot learn its own dimension, and what a step notes about its chunks has to stay with its build.
- **Chunks forceloaded before (F5).** Before a step forceloads its areas it asks `forceload query` for one column in every chunk of them (each area's corners and every 16 blocks between, wherever the spot lies in its chunk) and tags the marker `msm.build.kept.<step>.<n>` for each column already forceloaded; the next step lets go of each column's chunk unless its tag is there (`forceload remove` a chunk at a time), and the last step lets go of the spot's chunk unless the marker has `msm.build.spot`. A chunk the map keeps forceloaded, or another build holds, is never let go of, which answers this section's fourth point and CL12.
- Measured with the B1130b lowering on 26.3 and 26.4: `SampleBuildingsParityTest` 13 of 13 required on both targets, twice each (with the new `chunksForcedBefore`: five chunks forceloaded before kept); `tools/run-fabric-server/vanilla-buildings.ts` passes on both, with A's chunk still forceloaded after run 1 (F5) and no section of block light beside the box's chunks differing from C after Take it back out (F6).
- So a building of `n` parts lowers to `n + 2` functions a turn: the entry, `part_2` to `part_<n + 1>` and the last step `part_<n + 2>`. `buildingGeneratedIds` names the tags and the objective too.
- **Take it back out (F6).** The `putBack` job asks `writeWorldBox` for `relightBeside`: every finished chunk of the target's data version within one chunk of the box's, that the write does not change itself, loses its light arrays and gets `isLightOn` 0, as a written chunk does, so light the building shed beside its chunks goes when the game loads them. A placement still changes nothing in a neighbour (A1).

### A4. Facts: every name of every release, the block entity cases, the 1.12 named states (D8; CQ2, CQ3)

- Both servers still upgrade 1.12.2 chunks (4,032 of 4,096 id and data pairs give a block, 1,581 distinct states) and chunks with no data version. One pair differs between the targets (the jukebox), which is why the tables are measured for each target.
- `legacyBlocks` holds the id and data table and, beside it, the cases a block entity decides (bed colour, skull type and rotation, flower pot contents, banner base and patterns, note) and the old block entity ids (the 1.10 and the 1.11 forms) with their fields' new forms. An id above 255 (`Add`) is unknown and goes to D7's rule.
- **`legacyNamedStates`** is new: every 1.12 named state (`log[axis=x,variant=birch]`) to the target's state, for Sponge v1 and for a Litematica file whose data version is missing or below 1451. Measured through a structure template stamped 1343, two-part blocks placed as both halves and wall-attached blocks with a wall behind them.
- `renames` is measured by feeding **every name of every release at its own data version**, not only the names the target lacks, because a name can be given to another block later (`stone_slab` meant smooth stone until 1.14). Each entry carries the last data version at which the old name had the old meaning. Releases from 1.18 on go through a chunk stamped with the release's data version in the `{Name, Properties}` palette form (the 26.x form under an old data version is not fixed by the game); 1.13 to 1.17 through one template a release. The names come from mcmeta's per-release registries, fetched by the tool at run time and never vendored, and for 1.13 from the string constants of the flattening class in the target's own server jar.
- `save` gains what A1 lists, both folder layouts for the three dimensions, and the data versions read: from **2844** (21w43a, the format's real start, which `@msm/interop` already uses; D4 and CL3 said 2860) up to the target's.
- The game places a state whose property value the block does not have with the default value and only logs it. So every palette state of every source is checked against the target's block facts by MSM, and a bad one is listed in the review step with the reason `bad_state` (D7), never left to the game.

### A5. Large files are read and written on typed arrays (D3, D10; CQ12)

The plugin's tree reader (deepslate's NBT, then `structureTemplateFromSchem`) takes 10 to 13 s and up to 2.2 GB for a 500,000-block Sponge file and would pass the heap limit at D9's full box; its writer takes 9 to 24 s. A reader over the raw bytes takes 0.2 s and a few MB. So:

- every large array (Sponge v1 to v3 `BlockData`, Litematica's `BlockStates`, the legacy `Blocks`, `Add` and `Data`, a chunk section's data) is decoded from the bytes into typed arrays, and the whole-building writers write varints and packed longs straight into a `Uint8Array`. deepslate's tree is used only for small compounds (palettes, block entities, entities, metadata), and copies go through the binary form (deepslate prints a long array as SNBT that cannot be read back);
- **`CopiedBlocks.blocks` is an `Int32Array`** of `x, y, z, palette index` a block, air left out, so the worker hands it over without a copy. `CopiedBlocks` is declared in `@msm/plugin-structures/formats`; `@msm/interop`, which may not import a plugin, returns the same shape under its own name, and a type test in the app pins the two together;
- the existing `.nbt` and `.schem` importers, which run in the renderer, keep the tree reader for small files; a file over 1 MB or larger than one piece goes to main's readers through the dialog.

### A6. The worker, the lock and where each thing runs (D10, D11; CQ10, CQ12)

- B1113's pattern is taken whole: one entry imported with `?nodeWorker` (no config line); the worker imports only pure code, never `electron` or a `platform/` module, held by a test; one worker a dialog session, one job at a time with a job id; **cancel is `terminate()`** and the next request makes a new worker; `resourceLimits.maxOldGenerationSizeMb` 1024, so a runaway file ends as a problem and not a crash; bytes in and typed arrays out through the transfer list; main checks every path first.
- `isWorldOpen` never takes a lock and never trusts the file's presence (`session.lock` stays after the game closes). Linux: a POSIX write lock on the file's inode in `/proc/locks`. Windows: reading the file's three bytes fails with `EBUSY` or `EPERM` while the game holds it (verify at implementation and in the user's check list). macOS: no check exists yet, so the answer is "cannot tell" and **Straight into the save is not offered there**.
- Bukkit-style server folders (`<name>_nether/DIM-1`, `<name>_the_end/DIM1`) were not measured; B1117 reads them from the documented layout and B1130 checks them on the Paper server `tools/run-paper-server` makes.

### A7. Pictures: premultiplied alpha and EXIF orientation (D5, D6, D10; CQ13)

- `nativeImage` is main's only (not in a worker); `toBitmap()` is BGRA with premultiplied alpha and honours `gAMA`. The worker turns pixels to RGBA and divides by alpha before sampling a colour; a texel with alpha below 8 has no colour and is skipped (the block takes the material's base colour, or its neighbours').
- Textures are decoded one at a time with a yield between them (a 4096-pixel picture blocks main for 0.1 to 0.3 s); a texture over 4096 pixels a side is made smaller first.
- `nativeImage` ignores a JPEG's EXIF orientation. **Photos are never decoded in main**: the photo route keeps them in the renderer, where the picture is decoded with its orientation applied (verify at implementation), for the helper's re-encode and for colour picking. Model textures are taken as stored, orientation ignored, as model viewers do (verify at implementation).
- D5's 256 MB cap stands. Text formats (OBJ, text STL) are read into growable typed arrays, and the voxeliser walks the cells a triangle crosses, not its whole bounding box.

### A8. The live view of a whole building: block colours from a mesher of our own, in main's worker (D2, D7, D11, D13; CQ15)

Today's renderer (deepslate's `StructureRenderer`, behind the structure preview, the assembly view, Walk in it and Try it) took 120 s and 2.9 GB for 500,000 blocks. Two answers were open: a capped view, or a mesher of our own. A capped view shows a castle's gatehouse and outlines of the rest, which is not "everything visible live". A textured mesher in the renderer would cost 10 to 20 KB there, where the batch has none to spare. The decision:

- **The building view** draws a whole building in **block colours** (D5's colour table: each block's average side and top colour, shaded by face). The mesh is built in main's worker by a mesher in `@msm/buildings` (`src/mesh/`): from a piece's typed-array blocks, only faces that touch air or a block that is not a full cube, same-coloured faces in a plane merged, blocks that are not full cubes drawn as their family's simple box. One set of buffers a piece, rebuilt only for an edited piece. The renderer gets typed arrays and only uploads and draws them: a small view (`copybuilding/view/`, a lazy chunk of at most 8 KB) used by the review step, the Building Studio and **Put it in my world**.
- **Textures** stay where today's renderer is fast enough: each piece opens in the structure preview, and **Walk in it** and Try it's **One of my buildings** take the part around the origin (D2).
- **Put it in my world's preview** is the same view: the land around the spot is read from the save (the building's box and 16 blocks around it, the top 48 blocks of each column) and drawn in block colours, with the building see-through in it and **Show what it replaces**. Try it gains no ghost.
- Without Minecraft's files in the asset cache there is no colour table; the view then draws in greys and says "Colours need Minecraft's files".
- **Budgets (B1119b, B1125, B1128):** the 500,000-block town meshed in at most 3 s in the worker; its first picture at most 5 s after the Studio opens; an edited piece redrawn within 300 ms; the mesh's buffers at most 160 MB and the renderer's working set at most 300 MB above its start, both at the limit; frame times are reported from the CI machine (SwiftShader) and not gated.

### A9. D9's limits stand, with the numbers measured (D9, D14; CQ15)

Reading (0.2 s), storing (31.6 MB for 500,000 blocks: 63 bytes a block, not 50), saving (1.0 s) and placing (3.1 to 4.7 s of server time, spread by A3) are fine at 500,000 blocks. Opening a project with such a building took 10.5 s against 3.7 to 5.1 s for a one-block project; A10 removes the larger part of the difference. Reserve B1136 (a compact block layout) stays a reserve.

### A10. Render-time lowering must not encode every piece (a new brief, B1121b)

About 3 s of opening B1113's town is the renderer lowering every structure template for its export-layer checks, building and gzipping each `.nbt` on the main thread. The fix is its own brief, **B1121b**, in `app/src/renderer/src/session/render-lowering.ts` (not `App.tsx`, which only calls it): a lowering known to be slow runs off the critical path, in idle slices, through the route that file already has for kinds that lower asynchronously, so the checks settle a little later and no task is long. No plugin API member is added for it. Bar: opening the town adds no task over 200 ms from render-time lowering, and the project opens within 4 s of the one-block baseline.

### A11. `app.asar`: the share cut to 450 KB, and a question for the user (D14)

`app.asar` is 32,410,604 bytes (30.9 MiB), not "about 29.9 MB": 95,252 bytes under the 31 MiB stop line the briefs keep, and 1,143,828 under `tools/check-size`'s 32 MiB budget. The batch's share is cut from 800 KB to **450 KB** (the worker chunk minified, the facts gzipped: the spike's whole worker was 45 KB). That still passes the stop line. The orchestrator does not raise a stop line by itself: **the user is asked** whether the budget may go to 34 MiB with the stop line at 33 (the cost is about 2 MB of download; nothing at run time). Until the answer: waves K1 and K2 run (packages that main does not import yet add nothing; B1115's facts take at most 90 KB), and B1123 does not start. If the answer is no, reserve **B1137** (a trim of `app.asar` of at least 400 KB, starting from ADR 0079 D4's reserve) runs before B1123. **Answered 2026-12-09:** the user raised the budget to 34 MB with the stop line at 33 MB (ADR 0126, amendment of that date); B1137 is not needed.

### A12. The AI prompt's budget is not raised (D6; CQ17)

ADR 0125 D7's budget stays at 110,300 characters. The plan guidance (2,284 characters in the spike) does not go into the system prompt: it travels with the request MSM writes when the user presses **Read my photos** (`buildingPlanRequest()` in `@msm/ai`, pinned by a truth test like a topic), and the tool `propose_building_plan` is offered **only in that run**, appended after the catalogue as plugin tools are, in its lean form (about 7,300 characters; it would add 31 % to every run's tools otherwise). The system prompt gains one short paragraph (at most 450 characters: what Copy a building is and where it is), paid for by a trim of at least as many characters elsewhere, in the same brief. D6's "raise of the prompt budget" is withdrawn.

### A13. The plan's schema and generator, after the twelve buildings (D6; CQ16, CQ18)

- `floorHeight` goes up to **12** (a nave, a barn, a hall).
- **`extras.sails`** (`length` 4 to 16, `face`) is added: without sails a windmill is a round tower.
- **A `spire` roof shape** is added (a pyramid or cone two and a half times as tall as the footprint's shorter side, at most 24 blocks; it ignores `pitch`).
- Generator rules: a mass standing on another cuts the lower roof flat under its floor (a pagoda's skirt roofs, a plant room, a lantern); the default overhang is 0 when the outline is under 5 blocks across.
- **Walls come from every full building block** (D5's **Building blocks** list), preferring a block of a family with stairs and slabs when one is within a small colour distance (CIELAB distance 6; verify at implementation); **roofs come only from families with stairs and slabs**. Limited to stairs families, a lighthouse's red bands came out as acacia planks and white render as quartz.
- The schema is built with `z.strictObject` throughout, so an unknown field is refused by the loop as the JSON Schema refuses it; a material with both a colour and a block is refused by the loop's check.
- Said as limits, not added: tapering walls, arches, dormers, balconies and a gallery wider than its tower (CL13).
- The editor's field order is CQ18's: size, floors, wall colour, roof (shape, colour, pitch), windows, doors, extras; the rest under **More options**.

### A14. The twelve verdicts (CQ16)

Judged by the orchestrator from both pictures of each plan in `docs/reference/spikes/b1114/results/pictures/`. The bar was ten of twelve.

| # | Building | Verdict | Note |
|---|---|---|---|
| 1 | Gabled cottage | Recognisable | |
| 2 | L-shaped farmhouse | Recognisable | Both wings gabled, the porch reads. |
| 3 | Terrace of houses | Recognisable | Four fronts, chimneys on the party walls. |
| 4 | Round tower, cone roof | Recognisable | The cone steps coarsely at 9 across. |
| 5 | Church, nave and tower | Recognisable | The spire is a stepped cap; the `spire` shape is added for it. |
| 6 | Flat-roofed modern box | Recognisable | |
| 7 | Barn, gambrel roof | Recognisable | Reads as a barn by its colour and bulk; the gambrel's break is clear from the front only. |
| 8 | Lighthouse | Recognisable | Banded tower and lantern; no gallery (CL13). |
| 9 | Castle keep, battlements | Recognisable | |
| 10 | Three-roof pagoda | Recognisable | |
| 11 | Tall office block | Recognisable | |
| 12 | Windmill's tower | **Not recognisable** without sails (a round tower) | With `sails` (12b): recognisable. |

**Eleven of twelve as D6 stood; twelve of twelve with A13's `sails`.** The bar is met and the schema grows only by A13.

### A15. Budgets (D14)

- First paint: the ceiling stays as D14 says for now and is measured again after Rules on Paper's B1099 merges (expected near 5,605,000); the batch's shares do not change.
- Renderer: the batch's 110 KB stands, with the building view's 8 KB inside B1125's 30 KB.
- `app.asar`: A11.
- Times: D14 as amended in place, with A8's and A10's bars.

### A16. Formats in detail (D3; CQ1)

Litematica writes `Version` 7 and `SubVersion` 1 on both targets; MSM writes that and reads versions 1 to 7. `BlockStates` is packed tightly at `max(2, ceil(log2(palette size)))` bits with entries **spanning longs**; a region's size may be negative on any axis and its blocks are indexed from its minimum corner (`y * sizeX * sizeZ + z * sizeX + x`); block entity positions are relative to the minimum corner, entity positions to the region's `Position` (verify at implementation against a file the mod saved; the spike had no client). Our own three-region file, converted and placed, matched the game block for block (3,276 of 3,276 on both targets). Vanilla structure files use `id`/`properties` palette keys from data version 5006 and `Name`/`Properties` below (ADR 0021's note).

### The spikes' answers (CQ1 to CQ18, folded on 2026-12-09)

| | Answer | Folded into |
|---|---|---|
| **CQ1** | Go. Litematica version 7, sub-version 1; the packing and corners of A16; a written file placed block for block on both targets. | A16 |
| **CQ2** | Go: the legacy format stays. 4,032 of 4,096 pairs give a block on both servers; old block entity ids come out right; one pair differs between the targets. | A4 |
| **CQ3** | Go with a change: every name of every release at its own data version, by two routes. Found: `grass_path`, `grass`, `chain`, 1.13's `sign`, `wall_sign` and the reused `stone_slab`. | A4 |
| **CQ4** | Go. A written house with a chest, a sign, a bed, a bell, an item frame, an armour stand and a painting survives two restarts (1,152 of 1,152 blocks). | A1 |
| **CQ5** | Go with a change: light removed from every section of the chunk and `isLightOn` 0; neighbours need nothing. | A1 |
| **CQ6** | Go with a change: `Heightmaps` removed (stale ones are used if kept); the POI section marked `Valid` 0 or removed; villagers then claim the written bed and bell. | A1 |
| **CQ7** | Go for the refusal: only `full` chunks at the target's data version. Part-made chunks of a noise world lose the write, and they are common. | A1 |
| **CQ8** | Go with a change: no size limit; a place over land that is not loaded fails whole and silently in a function; `forceload add` in the same function works (256 chunks a command). | A2, A3 |
| **CQ9** | Go with a change: a dense 48-cube 0.7 to 1.2 s; 220 pieces with 500,060 blocks 3.1 to 4.7 s in one function; spread over ticks. | A2, A3 |
| **CQ10** | Go with a change: a POSIX write lock seen in `/proc/locks` on Linux; a failing read on Windows (from the code, to verify); nothing yet on macOS. | A6 |
| **CQ11** | Go with a change: both folder layouts; chunks from data version 2844; 26.x converts an old world's folders on opening and the chunks keep their old data version. | A1, A4 |
| **CQ12** | Go. `?nodeWorker` with no config line, from `app.asar`, started in 32 to 51 ms, cancelled by `terminate()` in 2 to 84 ms; 500,000 blocks in 0.2 s on typed arrays against 10 to 13 s and up to 2.2 GB on the tree. | A5, A6 |
| **CQ13** | Go with changes: a 4096-pixel picture in 0.1 to 0.3 s on main's thread; BGRA, premultiplied, `gAMA` applied, EXIF orientation ignored; models up to 256 MB in 0.3 to 5 s; a 32-block voxelisation at most 0.5 s. | A7 |
| **CQ14** | Our own cottage in eight files; fixtures written by the tests; CC0 models named with their pages (nothing downloaded); no CC0 schematic found or needed. | the briefs |
| **CQ15** | The limits stand for reading, storing, saving and placing; not for the assembled view with today's renderer; 63 bytes a block; 3 s of opening is render-time lowering. | A8, A9, A10 |
| **CQ16** | Eleven of twelve recognisable, twelve with `sails`. | A13, A14 |
| **CQ17** | Schema 8,986 characters (lean 7,277), topic 2,284; a scripted call comes through unchanged; zod strips an unknown field unless strict. | A12, A13 |
| **CQ18** | Most changed: wall colour, width and depth, roof colour, floors, window count. | A13 |

### Limits added or changed

- **CL3** (changed) Saves older than data version 2844 (the 1.18 snapshots' new layout) are not read; chunks from then on are, in either folder layout.
- **CL4** (changed) **Straight into the save** only with the game closed, over land that is finished and was last saved by the target's version, chunk by chunk; not on macOS yet.
- **CL9** (changed) At most D9's size and 1,000 pieces.
- **CL11** A placed building does not clear the space inside its box: where it has no block, the world's block stays. Put it on open ground, or clear the space first. (A **Clear the space first** switch is a named follow-up with no brief id; the ids after B1137 belong to the world converter.)
- **CL12** Placing in the game forceloads the building's chunks for a moment and then lets them go; a chunk a map keeps forceloaded itself must be forceloaded again afterwards.
- **CL13** A plan has no tapering walls, arches, dormers, balconies or a gallery wider than its tower.
- **CL14** A whole building is drawn in block colours; Minecraft's textures are shown a piece at a time, in Walk in it and in Try it.

### To verify at implementation

Windows's lock read (B1117, the user's check list); Litematica entity positions in negative-size regions against a mod-saved file (B1116, the user's check list); Bukkit-style folders on Paper (B1130); the marker and the removed forceload across scheduled parts (B1121, B1130); the renderer applying a photo's orientation (B1127); the wall colour distance (B1120); the transfer of large typed arrays from main to the renderer (B1123).

## Limits (said in the guide; CL1 to CL10, as proposed; changed and added to by the amendment above)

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
- The AI prompt budget does not rise (A12).
- DESIGN gains a section 23 at the close; section 13's Structures paragraph points to this ADR now.

## Vetoable defaults (for the user, at the close)

1. The feature lives inside MSM as **Copy a building**, not as a separate program.
2. **In the game** is the default way to put a building into a world; **Straight into the save** is offered only when it is safe (D11).
3. A world is always backed up before **Straight into the save**, and that backup cannot be switched off.
4. Limits: 512 by 384 by 512 blocks, 500,000 blocks that are not air and 1,000 pieces a copy, in pieces of 32 cubed (D9, as amended).
5. Out of worlds, mobs and dropped items are not copied; item frames, armour stands, paintings and chest contents are.
6. A block the game lacks becomes the nearest block by D7's order, named in the review step.
7. Models: hollow, 32 blocks on the longest side, **Building blocks**.
8. Photos: read by the AI helper only when the user asks and has a key; otherwise the plan is made by hand.
9. A building placed turned uses four functions (one a turn) rather than one function with a choice.
10. Legacy ids and renames are measured on each target's game rather than taken from another tool's tables.
11. A whole building is drawn in block colours; its pieces are drawn with Minecraft's textures one at a time (A8).
12. A placed building does not clear the space inside its box (CL11).
13. A plan's walls may be any full building block; only roofs are kept to the blocks that have stairs and slabs (A13).
14. Where MSM cannot tell whether the game has a world open (macOS today), **Straight into the save** is not offered (A6).

## Amendment (2026-12-09, the main session at B1123's merge)

**The worker's heap cap does not protect the app in Electron.** B1113's point 4 assumed a worker thread past `resourceLimits.maxOldGenerationSizeMb` ends with `ERR_WORKER_OUT_OF_MEMORY`. B1123 measured that in plain Node (3 of 3), but in Electron 45.2.2 the same runaway aborted the whole app with V8's fatal error in 10 of 11 runs (five allocation patterns, caps of 64, 256 and 1024 MB). The size checks before any work (the 256 MB file limit, the formats' block and volume limits, the building limits, typed arrays outside the heap) keep jobs small, but a crash would lose the user's unsaved work, so the jobs move out of the app's process: **the copy-building jobs run in an Electron `utilityProcess`** (one a session, started at the first job, `--max-old-space-size` as the cap), with the same job protocol, the same thirteen channels and the same answers; `cancel` kills that process. A process that ends without an answer is a refused job ("This was too large for MCSuperMods to work on at once. Try a smaller part or a lower size."), and the next job starts a fresh one. Brief B1123b does this; nothing outside `app/src/main/platform/copy-building*.ts`, the worker entry and their tests changes.

B1123 also measured, for the record: answers cross from main to the window by `invoke` (1, 4 and 16 MB in about 4, 18 and 63 ms; a `MessagePort` was no faster and held main longer at 16 MB), so no port is used; `nativeImage` decodes PNG and JPEG only (WebP, KTX2, BMP, GIF, TGA and TIFF pictures of a model get the warning and plain colours) and ignores EXIF orientation.

## Close (B1132)

2026-12-09, the main session's close of the batch, at the merged tip of the Copy a building briefs (B1112 to B1131 with B1119b, B1121b, B1123b, B1129b and B1130b, and the world converter's B1147 for `.mcstructure`; release commit `dbb6e8aa` carries all but B1130b). Accepted with findings. The plan `docs/PLAN-copy-a-building.md` is deleted: its rules, waves, reserves and notes are folded below ("From the plan"). Reserves B1133, B1135 and B1136 were not run; B1134 was done by the world converter's B1147 (with **Export this building…** to `.mcstructure` from B1131); B1137 was not needed (the user raised `app.asar`'s budget, A11). Every content jar's recorded SHA-256 and every Java eject golden outside `fixtures/sample-buildings` stayed byte-identical: the batch adds a kind and does not change how any other kind lowers.

### Each decision's outcome as built

| Decision | Outcome |
|---|---|
| D1 One feature, four sources | Built: File > **Copy a building…**, the palette's command, Home's tile under Worlds (B1131), the Structure Studio's **Replace from…** (B1128) and Import Structure… for `.litematic`, `.schematic`, `.mcstructure` and any `.nbt` or `.schem` over 1 MB or larger than one piece (B1125, B1147) open one dialog (`app/src/renderer/src/copybuilding/`) with **From a file**, **From one of my worlds**, **From a 3D model** and **From photos**; each ends in the review step and **Add to project** adds the building, its pieces and a kept model as one undo step ("Copy a building: <name>"). The label is **Add to project**, pinned by B1124's truth test, not the app's usual "Add to my mod". |
| D2 `msm:building` (A2, A3) | Built by B1121 in `@msm/plugin-structures` (131 kinds; schema `packages/schemas/mcdoc/msm/building.mcdoc`, lean; `previewKind: 'live_view'`, no picker template): `size`, `origin`, `pieces`, `source?`, `replaced?`, the never-saved `generated_entries?` written by the project expander `msm.structures.building-entries`. Pieces at most 32 a side (B1118's `splitIntoPieces`: the B1113 town is 423 pieces). Lowering to data pack functions only, as amended by A3 and built by B1130b: `n + 2` functions a turn (the entry keeps the spot, `part_2` to `part_<n + 1>` place, the last step tidies up), four turns, the forceload of each piece's checked box, the marker that waits, the chunks forceloaded before kept, the objective `msm.build`. The four checks as D2 says. Three exporters (B1121) and a fourth, `.mcstructure`, through main (B1131). Plugin API 1.45.0 added `TargetFacts.placeTemplate?` for the lowering (the coordinator's decision during B1121). |
| D3 From a file (A5, A16) | Built by B1116: `@msm/plugin-structures/formats`, readers and writers over bytes that never throw (nineteen codes `structures.format-*`), Litematica read 1 to 7 and written 7.1, Sponge read 1 to 3 and written 3, the legacy `.schematic` read through the facts, vanilla `.nbt` of any size; `fflate` for gzip (already in the catalogue). `.mcstructure` read and written by B1147 in `@msm/interop` `bedrock/` through the world converter's measured tables. Read in main's jobs process, never in the window. |
| D4 From one of my worlds | Built by B1117 (`readWorldBox`, `readWorldHeights` in `@msm/interop` `world/`: every folder style, the palette forms, both status keys, item frames, glow item frames, armour stands and paintings with the rest counted) and B1126 (the step: worlds of every known game folder, **Choose a world folder…**, the dimensions the save has, **Around a spot** or **Two corners**, **Where I stood when the game last saved**, the heights map with the box dragged, D9's limits said before the read). **Where I am standing now** by B1129b (Play's `status.player`). Chosen folders last one run of main (finding F19). |
| D5 From a 3D model (A7) | Built by B1119 (`@msm/buildings/models`: glTF and GLB, OBJ with MTL, STL, `.bbmodel` through `meshFromCubes`; Draco, meshopt and skinned meshes refused by name; the voxeliser with Hollow and Solid; `modelBlockSet` for Building blocks, Wool and concrete, Terracotta) and B1123 (pictures decoded by `nativeImage`, PNG and JPEG only, one at a time, 4096 px a side at most and smaller once 64 and 128 MB of pixels are held). A model up to 16 MB is kept as `buildings/<name>.<ext>`; a larger one is not kept and the dialog says so (B1125). |
| D6 From photos (A12, A13) | Built by B1120 (`@msm/buildings/plan`: the schema as plain data with its own checker and a JSON Schema export, no zod; the generator; fourteen reference plans pinned, pictures in `docs/reference/copy-a-building/plans/`), B1124 (`propose_building_plan` offered only in a photo run, the lean schema 7,635 characters; `buildingPlanRequest()` 2,399 characters as a context block; the prompt's paragraph of 398 characters paid for by 462 characters of trims) and B1127 (the photos, **Read my photos**, the plan editor in CQ18's order with **More options**, the plain house without a key, colours taken by clicking a photo). The renderer applies a photo's EXIF orientation (checked by B1127 with a throwaway Electron script). B1131's e2e runs the scripted plan from a photo. |
| D7 The review step | Built by B1118 (`replaceBlocks`: renames, legacy, family by colour, nearest full block, A4's state check; reasons `renamed`, `legacy`, `not_in_target`, `other_mod`, `bad_state`, `chosen`) and B1125 (**Turn**, **Mirror**, **Trim empty edges**, **Move the spot**, **Blocks that change** with **Use instead…** and **Back to MSM's choice**, the Name, the Id and piece names under More options). |
| D8 Facts (A4) | Built by B1115: plugin API 1.44.0, `Target.loadBuildingFacts?` (not enumerable on the target; left out of the window's bundle, so `undefined` there), `tools/measure-building-facts/` on each target's own dedicated server (`--check` twice, byte for byte the same). 4,096 pairs (4,032 a block, 1,581 distinct states), six block entity cases, 48 old block entity ids, 5,485 named states, six renames, 312 building blocks on 26.3 and 319 on 26.4 (77 full blocks left out on each); 20,708 and 20,764 bytes packed. The 1.12 and 1.13 names are read from the server's flattening tables by reflection. |
| D9 Limits (A2, A9) | As amended: 512 by 384 by 512, 500,000 blocks, 1,000 pieces of 32; held twice, by `@msm/buildings`' `checkLimits` and the plugin's `BUILDING_LIMITS` (the plugin may not import the package; a test holds them equal). |
| D10 Where the work runs (A6, the B1123 amendment) | Built by B1123 and B1123b: an Electron `utilityProcess` (`platform/copy-building-worker.ts`, main's second entry, `--js-flags=--max-old-space-size=1024`), one a dialog session, `cancel` kills it, a process that ends without an answer refuses its job with one sentence; the pure jobs in `app/src/main/copy-building/`; fourteen channels `copyBuilding:*` (the thirteen of B1123 and `exportMcstructure` of B1131); every answer at most 16 MB, `mesh` and `makePieces` in parts; answers cross to the window by `invoke`, no port. The window imports no value of `@msm/buildings` or `@msm/plugin-structures/formats` (`copy-building-imports.test.ts`). |
| D11 Put it in my world (A1, A3, A6, A8) | Built by B1117 (`writeWorldBox`, `isWorldOpen`), B1122 (the runtime's `run_function` and `status.player`), B1123 (`placeInSave` with `check: true`, the backup that cannot be skipped, `placed-<stamp>.nbt`, `takeBackOut`, `installForGame`), B1129 (the dialog `copybuilding/place/`: world, dimension, spot, turn, the see-through preview over the land, the map with the chunks that would refuse, **Show what it replaces**, the way chosen by the world's state, **Take it back out**), B1129b (`play:runFunction` in main) and B1130b (`relightBeside` on Take it back out). **In the game** stays chosen when the save is also offered (vetoable default 2). |
| D12 Export | Built: **Building as Sponge schematic**, **Building as Litematica schematic**, **Building pieces as structure files** (B1121) and **Bedrock structure (.mcstructure)** (B1131 over B1147's writer). The three plugin exporters export every building of the mod; there is no per-building choice (B1131). |
| D13 Everything visible live (A8) | Built: the building's live view and the Building Studio (B1128) over the building view (B1125, WebGL2, block colours, only the pieces in view, far pieces coarse while turning), the review step and plan editor (B1125, B1127), Put it in my world's preview (B1129); Try it's **One of my buildings** and **Walk in it** on the part around the origin (B1128). `docs/LIVE-VIEW-AUDIT.md` row by B1131, count at this close. |
| D14 Versions and cost | Plugin API 1.44.0 and 1.45.0; Script API unchanged; 131 kinds; `@msm/buildings` with its layer line; no new third-party dependency. Sizes and times below. |
| D15 What does not change | Held: the template layout and its lowering, the jigsaw assembler, backups' settings, the AI helper's key handling and tray, Match my picture; Try it's areas read-only. |

### The spikes' answers as found

CQ1 to CQ18 held as A1 to A16 record them, with these outcomes from the briefs:

- **CQ8 and CQ9 on the game (B1130, B1130b).** `place template` checks a box that is the template's size unturned from the position, one block past its end on x and z, whatever the rotation (read from `PlaceCommand` on both targets); a marker summoned into a just-forceloaded chunk is not seen by `@e` until that chunk's entities load (16 to 562 ticks on the GameTest server for land not yet made); `forceload remove` lets go of chunks forceloaded before. A3's "As built (B1130b)" holds the lowering that answers all three.
- **CQ10.** The Linux lock read held (`/proc/locks`, a real `fcntl` lock in B1117's tests). Windows stays the user's check; macOS answers "cannot tell".
- **CQ11.** Paper 26.3 build 273 made no Bukkit-style `<name>_nether` and `<name>_the_end` folders for a new world (B1130 F7): the reader of that layout is still unverified on a real server.
- **CQ12.** A worker thread's heap cap does not protect the app in Electron (B1123: the app aborted in ten of eleven runs); the jobs run in a `utilityProcess` (the amendment at B1123's merge). A plain `--max-old-space-size` in `execArgv` is ignored there; `--js-flags=--max-old-space-size=1024` is taken (B1123b).
- **CQ13.** `nativeImage` decodes PNG and JPEG only; WebP, KTX2, BMP, GIF, TGA and TIFF model pictures get the warning and plain colours; EXIF orientation is ignored for model textures and applied by the renderer for photos (B1123, B1127).
- **CQ15.** Opening the town: 1.0 to 2.6 s after a one-block project with no task over 119 ms of render-time lowering (B1121b; the bars were 4 s and 200 ms).
- **CQ16 to CQ18.** Fourteen reference plans built and pinned (the twelve, the church with a spire, the windmill with sails); Ajv agreed with the checker on 420 of 420 cases (B1120, outside the repository); the editor's order is CQ18's.

### Limits as they now stand (CL1 to CL14)

CL1, CL2, CL7, CL8, CL10, CL11 and CL13 as written; CL3, CL4 and CL9 as changed by the amendment. The others as found:

- **CL5** Axiom's `.bp` is not read (reserve B1133). Bedrock's `.mcstructure` **is** read and written since B1147 and B1131: blocks through the world converter's measured tables, with block entities' contents and entities left behind and named.
- **CL6** Models: no Draco or meshopt compression, no animated poses, colours by the nearest block; pictures in PNG or JPEG only (others give plain colours), EXIF orientation of a model's pictures ignored.
- **CL12** (as built, B1130b; the guide's words corrected at this close) The line or Play's request only marks the spot: the building appears from the next game tick, part by part, and the app says "Building at x y z: it appears in a moment." or "Building at x y z: about N seconds." (`n + 2` steps a tick apart). Over land that is not loaded yet the game waits up to 1,200 ticks (a minute) for it. The building's chunks are forceloaded while it builds and let go afterwards, but a chunk forceloaded before (by the map or another build) stays forceloaded. A wait given up leaves the spot's chunk forceloaded.
- **CL14** A whole building is drawn in block colours; Minecraft's textures a piece at a time. Glass, leaves, ice and other blocks that fill their cube are drawn solid in their colour; signs, banners, torches and plants as small boxes; grass, leaves, water and vines in fixed tints, not by biome.

### Parity counts and checks on the game

- **`fixtures/sample-buildings`** (B1130; ten buildings from every format, a plan and a box of a made-up save; 137 lowered files a target after B1130b; deterministic): `SampleBuildingsParityTest` **13 of 13** required on 26.3 and 26.4, twice each, after B1130b (40 turns with 0 differences, two runs of `keep` at once with 0 differences, the cottage over land not loaded, five chunks forceloaded before kept, no marker and no forceloaded chunk left). The legacy pairs (47) and named states (36) of the fixture agree with both targets' facts.
- **`tools/run-fabric-server/vanilla-buildings.ts`** PASS on 26.3 and 26.4: the game builds the cottage at A; the region writer refuses land never made and an unfinished chunk and changes no file, then writes the cottage at B; after a restart B equals A (1,296 positions, block entities included), a villager in each house claims its own bed and bell, light and height maps of 16 chunks match; A's chunk stays forceloaded after run 1; Take it back out makes B equal to C again with no block light beside the box different.
- **Paper** (`tools/run-paper-server` suite `sample-buildings`): 7 of 7 on Paper 26.3 build 273 (the well built in all three dimensions, read back by the `readWorldBox` job).
- **The runtime** (B1122): 918 GameTests a variant with the two `run_function` tests; `MsmDevClientGameTest` plays the request's path through the files on both versions.
- **Formats** (B1116): the spike's three regions 2,812 of 2,812, CQ1's vector, byte-stable round trips of both writable formats, 9,000 scribbled files and every cut of three good files without an exception. **Functions** (B1121): every lowered function through the offline function checker on both targets with no error or warning.
- **Tests at the close:** `@msm/buildings` 290 (2 skipped), `@msm/plugin-structures` 220, `@msm/interop` `test/world/` 150; e2e `copy-a-building-path` 3 tests, green three times in a row (B1131).

### Measured sizes and times

- **First paint:** 5,621,230 bytes in 135 files at this close (from an empty `app/out`; stop line 5,767,168). By brief: B1115 +0, B1121b +756 (share 0), B1121 +4,193 (share 900; the coordinator accepted it during the brief), B1124 +268 (300), B1125 +762 (500), B1126 +0, B1127 +3,690 cut to about +52 at its merge by a `sideEffects` rule, B1128 +1,884 (300), B1129 and B1129b +0, B1123 and B1123b +0, B1131 +1,063 (the two Home tiles, one of them Convert a world's); every overrun accepted by the main session. The fold's ceiling (5,678,564 bytes) held throughout, since B1099 brought first paint near 5,608,000 first.
- **Renderer:** 21,909,911 bytes in 516 files at this close (budget 22 MiB, stop line 21.8 MiB, so 949,045 bytes under). The batch added about 186 KB against its 110 KB share (B1121 37.6 KB, B1125 34.1 KB, B1127 39.2 KB, B1128 29.7 KB, B1129 20.4 KB, B1126 15.6 KB, B1131 5.6 KB and less from the rest), all of it lazy; the user had raised the stop line from 20.8 MB on 2026-12-09.
- **Main:** 11,478,880 bytes in 33 files (reported only). **`app.asar`:** 33,587,501 bytes (32.03 MiB) from `dist:dir` at this close, with Rules on Paper and Convert a world in it; the budget is 34 MiB and the stop line 33 MiB (`tools/check-size` counts in MiB, which answers B1123b's question about units), so 1,015,507 bytes under the stop line. The batch's own measured share: B1115 57,833, B1123 359,805, B1123b 3,413, about 421 KB of 450 KB, plus B1147's read path (about 12 KB) and B1131's export job, not measured apart.
- **Times** against D14 and A8 to A10: a 500,000-block file read in 250 to 488 ms through the service (bar 1 s); its first picture 2.89 s in the dialog (B1125) and 1.97 s in the Studio (B1128) (bar 5 s); the town meshed in 230 to 290 ms in Node (B1119b) and 756 to 987 ms through the service for a scattered worst case (bar 3 s), 14.7 MB of buffers for the town (bar 160 MB); a 32-block voxelisation of a 999,698-triangle sphere 361 to 395 ms (bar 2 s); the largest reference plan rebuilt in about 8 ms, the plan editor's view 90 to 125 ms after a field for the plain house and 236 to 370 ms for eight large parts (bar 300 ms); a dense 48-cube written into a save in 75 to 130 ms on synthetic chunks (bar 3 s); an edited piece of the town redrawn in 387 ms (bar 300 ms, finding F12); opening the town (A10) as above.
- **AI prompt:** 110,268 of 110,300 characters after B1131 (the budget did not rise). **Search:** fourteen golden queries (B1131), every bar kept. **e2e:** 84 spec files with the gated `ui-shots` (`copy-a-building-path` and Convert a world's `convert-world-path`).

### Findings

- **F1** (fixed, B1130b) A turned piece's `place template` checks a box on the other side of its position from the blocks it fills, which the first lowering did not forceload (`keep`'s `turned_180.mcfunction` line 6 refused on both targets). Each part now forceloads both boxes.
- **F2** (fixed, B1130b) A marker summoned into a just-forceloaded chunk can be unseen by `@e`; the entry now places nothing and every later step waits for its marker up to 1,200 ticks.
- **F3** (open) The plan generator's glass panes under the eaves join the roof when the game places the piece (a non-strict `place template` updates their connections): four known pane states a turn in the parity test. Owner: the plan generator (`@msm/buildings/plan`).
- **F4** (open) A 1.12 MCEdit file's chest items keep their old form; the game does not convert items inside a placed block entity. Not checked by the parity test; a reader of the 1.12 item form is a follow-up.
- **F5** (fixed, B1130b) The last step let go of chunks that were forceloaded before the function ran; a step now asks `forceload query` and lets go only of what it forceloaded.
- **F6** (fixed, B1130b) Take it back out left the building's block light in the chunks beside the box; `relightBeside` now drops their light.
- **F7** (open) Paper 26.3 build 273 makes no Bukkit-style dimension folders for a new world, so `readWorldBox`'s reading of `<name>_nether` and `<name>_the_end` is still unverified on a real server.
- **F8** (fixed, the amendment at B1123's merge and B1123b) A worker thread past its heap cap aborts the whole Electron app; the jobs run in a `utilityProcess`.
- **F9** (fixed, B1131) `aiStart` dropped `images`, `pluginTools` and `photoRun` in the preload and in main's handler, so pictures, plugins' skills and **Read my photos** never reached the model; the unit tests called the service through the contract's parse and missed both hops. `app/test/main/ai-start-forwarding.test.ts` holds it.
- **F10** First paint went over brief shares six times (above); all accepted, and the batch stayed far under its ceiling because B1099 had won room back.
- **F11** The renderer total grew by about 186 KB against the batch's 110 KB share, all in lazy chunks.
- **F12** One piece's edit of the 423-piece town takes 387 ms to redraw against A8's 300 ms: main's call over 423 keys is most of it (381 ms).
- **F13** The renderer's working set peaked at 640 MB inside the dialog during **Add to project** of the town (B1128), above A8's 300 MB over its start; at rest it is below its start.
- **F14** Frame times under SwiftShader while turning the town: 95th percentile 817 ms in the dialog before culling (B1125), 300 ms after B1128's culling and coarse far pieces; not gated, as A8 says.
- **F15** (open) A marker wait given up leaves the spot's chunk forceloaded; nothing cleans up the `msm.build` leftovers (the objective's counters and a forceload no step knows).
- **F16** (open) The formats' and models' problem messages (`FORMAT_PROBLEM_CODES`, `MODEL_PROBLEM_CODES`) are shown in the review step as the readers wrote them; no test holds them as plain sentences for the user.
- **F17** (open) The Copy a building dialog's project context (the project's own blocks, for **Use instead…** and the colours) is never computed by `App.tsx`, so a block of the project's own is not offered there and is drawn as a small grey box.
- **F18** (open) A large file picked by path is read in main and copied to the jobs process (about 2.2 ms of main's loop a megabyte, about half a second for a file near 256 MB). The orchestrator's decision at B1123b: the jobs process reads a picked file by its path; not done.
- **F19** (open) A chosen world folder lasts one run of main; after a restart the step asks for it again by name.
- **F20** (open) The building view's highlights are boxes: the mesh carries no block names, so a chosen block cannot be lit block by block.
- **F21** (open) Not checked on the game: the player's place in a 26.x `level.dat` (`Data.Player`) as **Where I stood when the game last saved**; the mesher's door, trapdoor, ladder and outer stair shapes against a real building; the game's mirror of a chest's half and a sideways stair's corner against **Mirror**; an item frame's and a painting's facing after **Turn**.
- **F22** Two app tests flaked under the shared machine's load during B1129 (`RuleBookStudio` "adds a rule in one undo step", `ai-pictures-service` "cancels a running request"); both pass alone. To be fixed at their cause if they fail again.
- **F23** The voxeliser's timing test of one diagonal triangle across a box of 256 (bar 200 ms, measured 128 to 147 ms) sits near its bar for a slow CI machine.
- **F24** The smoke run sends a 1 GB runaway job to the jobs process every time (1 to 4 s and about 1.1 GB of memory for a moment).

### Named follow-ups (no brief id)

Besides F3, F4, F7 and F15 to F24 above, from the briefs' notes (none blocks the user's checks):

- **Clear the space first** when placing (CL11); a lock check on macOS; a textured whole-building view; a see-through pass for glass and leaves, and signs, banners, torches and plants as their real shapes.
- `packages/buildings/src/model/types.ts`: `BuildingSource`'s `model.settings` typed as `VoxelSettings` and `plan` as `BuildingPlan` (still open records).
- `packages/buildings/src/model/nbt.ts` imports the NBT helpers from `@msm/plugin-structures`' root; a narrow entry would let the `sideEffects: false` line for the structures plugin in `app/electron.vite.config.ts` go. `@msm/interop` declares no `sideEffects`, so about 115 KB of its box reading and writing and the Blockbench conversion sit unminified in main's shared `world-files-*.js` chunk.
- A cap on a whole mesh's bytes (A8's 160 MB is measured, not enforced; each answer is held to 16 MB).
- The colour table tints grass, leaves, water and vines with fixed picks, not the game's colour maps.
- `app/src/main/copy-building/jobs.ts` still answers `ping` from `worker_threads` (reached only by the in-process test port) and two comments speak of threads.
- `app/test/ai-prompt-truth-buildings.test.ts` reads `@msm/buildings` from its source by path, with the shapes written out; it can import `@msm/buildings` and `@msm/buildings/plan` now that the app depends on the package.
- Import Structure…'s dialog sentence lists only the importers' extensions (`.nbt`, `.schem`), though its picker takes `.litematic`, `.schematic` and `.mcstructure` for Copy a building.
- No spot cross on the heights map; B1126's `HeightsMap` and B1129's `PlaceMap` are two maps; `place-model`'s `isPlayWorld` is copied in `world/FromWorld.tsx`.
- An e2e of a photo with EXIF orientation 6 through the photo input (B1127 checked it once outside the repository); an e2e that sends a picture to the AI helper with a check of what main received.
- A test that `fixtures/sample-buildings/make_fixture.ts` still writes the committed files.
- The legacy chooser of the fixture leaves out lit states (lit redstone ore went out on a random tick on 26.4).
- A dense 48-cube as the first slow element of a project is still lowered at once one time (B1121b); `structures.template-too-large` (48) stands beside `buildings.piece-too-large` (32), and `schema.unknown-id` beside `buildings.piece-missing` for a missing piece; each target's building facts hold the place facts a second time (pinned equal to `TargetFacts.placeTemplate`).
- Not verified against files saved by the mods themselves (the user's check list): Litematica version 1's `TileNBT` and `EntityData` wrappers, entity positions in a region of negative size, `AddBlocks`' half-byte order, and the world lock read on Windows.
- Not measured by B1115: a flower pot whose `Item` is a number, old entities, a named 1.12 flower pot or skull (no block entity in a template).

### From the plan

- **Rules the briefs kept** (now part of this ADR): every brief ran on Fable (the user, 2026-12-09); the shape `CopiedBlocks` declared once in `@msm/plugin-structures/formats` (interop returns it as `WorldBox`, a type test in the app pins the two); typed arrays for anything large, deepslate's tree for small compounds only; heavy code never in the window (a test fails a value import from `@msm/buildings` or `@msm/plugin-structures/formats` under `app/src/renderer/`); version facts only in `packages/targets` (no `26.<n>` literal outside it); measured, not copied (no table of WorldEdit, Amulet, ViaVersion, Litematica or the Minecraft Wiki); the user's worlds read only inside a known location's `saves/` or a folder chosen through the open dialog, written only by `placeInSave` and `takeBackOut` after a backup with the game closed; tests on worlds they make; every user-facing sentence listed for B1131; budgets measured from an empty `app/out` before and after each app brief.
- **Waves:** K0 (B1112, B1113, B1114) and the fold; K1 (B1115, B1116, B1117, B1118, B1121b); K2 (B1119, B1119b, B1120, B1121, B1122); K3 (B1123, B1124, then B1123b after the amendment); K4a (B1125); K4b (B1126, B1127, B1128, B1129, then B1129b for Play's main side); K5 (B1130, B1131, then B1130b for F1, F2, F5 and F6); K6 this close. The world converter's B1147 ran in its own wave V3 and touched Copy a building's From a file and jobs.
- **The plan's questions:** 1 to 3 answered by the user on 2026-12-08 ("do all the recommended"); 4 (`app.asar`'s budget) answered on 2026-12-09 (34 MB, stop line 33 MB; ADR 0126's amendment).
- **Reserves:** B1133 (Axiom `.bp`, once a free sample exists), B1135 (a selection wand in the game: two corners marked in Play's world sent to **From one of my worlds**) and B1136 (a compact block layout for large templates) stay reserves on the main session's or the user's word; B1134 done by B1147; B1137 not needed.
- **Notes from implementation** (the plan's section 7): the fold of 2026-12-09 is A1 to A16 above; the briefs' notes are the findings and follow-ups of this close.

### Vetoable defaults, with their state

All fourteen were built as written and none has been vetoed; they are put to the user with the in-game checks (HANDOFF "Waiting on the user" item 48). Default 2 as built: **In the game** stays chosen when **Straight into the save** is also offered. Default 11 as built: the building view draws glass and leaves solid (CL14). Default 14 as built: on macOS **Straight into the save** is not offered.
