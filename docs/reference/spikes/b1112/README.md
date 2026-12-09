# B1112 spike: formats, saves and `place template` on the game

ADR 0145's questions CQ1 to CQ11, answered on both targets: 26.3 (data version 5023, data pack format 121) and 26.4-snapshot-7 (data version 5127, format 126). Every experiment ran on the vanilla dedicated server jars that `tools/run-fabric-server` caches, in scratch folders that were deleted afterwards. Old worlds came from the 1.18 and 1.21.11 server jars, downloaded from Mojang's piston-data with their SHA-1 checked and never committed.

- `scratch/` holds the throwaway scripts. No build, test or lint step references them; Biome skips `docs/reference/spikes`. They run with Node 24 from the repository root: `node --import ./docs/reference/spikes/b1112/scratch/register.mjs docs/reference/spikes/b1112/scratch/<script>.ts <26.3|26.4>`. They read and write NBT with the vendored deepslate through `@msm/interop`'s readers.
- `results/` holds the evidence each answer cites. The JSON files are the scripts' own output; the `.txt` files are server logs with the scratch path masked.

| | Answer | Evidence |
|---|---|---|
| CQ1 Litematica format | **go** (Version 7, SubVersion 1) | `results/cq1-litematic-*.json` |
| CQ2 pre-1.13 chunks | **go**: the legacy format stays in the batch | `results/cq2-legacy-*.json`, `results/cq3-named-*.json` |
| CQ3 renames after 1.13 | **go with a change** (every name of every release, two routes) | `results/cq3-renames-*.json`, `results/cq3-named-*.json`, `results/cq3-chunk-route-*.json` |
| CQ4 a written box survives | **go** | `results/cq4-7-*.json` (`checks`, `run2`) |
| CQ5 light | **go with a change** (every section of the chunk, not the touched ones) | `results/cq4-7-*.json` (`compare`) |
| CQ6 height maps and POI | **go with a change** (remove `Heightmaps`; POI section `Valid` 0 or removed) | `results/cq4-7-*.json`, `results/cq6-villagers-*.json` |
| CQ7 chunks not made yet | **go for D11's refusal** (refuse anything not `full` or not at the target's data version) | `results/cq4-7-*.json` (F, F2, G), `results/cq7-noise-*.json` |
| CQ8 `place template` | **go with a change** (forceload first, in the same function) | `results/cq8-9-*.json` |
| CQ9 time | **go with a change** (spread the pieces over ticks) | `results/cq8-9-*.json` |
| CQ10 world lock | **go with a change** (Linux: `/proc/locks`; Windows: a read that fails) | `results/cq10-lock-*.txt` |
| CQ11 oldest layout and folders | **go with a change** (both layouts, chunks at old data versions) | `results/cq11-*.txt` |

Both targets gave the same answers everywhere, except the details named under CQ2, CQ5 to CQ7 and CQ11 (26.4's `status` key, its `noise_biomes` status, and the jukebox's new property).

## CQ1 Litematica's format

**Go.** On 26.3 and on 26.4, Litematica writes `Version` **7** and `SubVersion` **1**. The source of the maintained fork (sakura-ryoko's `litematica`, branches `26.3` and `DEV/26.4`) was read for the format only; nothing was copied.

What the source says (`LitematicaSchematic`, `LitematicaBitArray`, `SchematicMetadata`):

- **Versions read:** 1 to 7. A v6 file can still be written for data version 3700. MSM writes 7 and reads what the mod reads. A file whose `MinecraftDataVersion` is missing or below 1451 holds pre-1.13 names and goes through the 1.12 named-state table of CQ2; files of versions 1 to 4 were not seen, so how often that happens is unmeasured (verify at implementation).
- **Top level:**
  - `Version`, `SubVersion`, `MinecraftDataVersion`;
  - `Metadata`, holding `Name`, `Author`, `Description`, `RegionCount`, `TotalVolume`, `TotalBlocks`, `TimeCreated`, `TimeModified`, `EnclosingSize {x,y,z}` and an optional `PreviewImageData` (int array);
  - `Regions`, a compound of region name to region.
- **A region:**
  - `Position {x,y,z}` and `Size {x,y,z}`; either can be negative on any axis.
  - `BlockStatePalette`, a list of `{Name, Properties}`, with air as entry 0. The reader also takes `id`/`properties`.
  - `BlockStates`, a long array.
  - `TileEntities`, `Entities`, `PendingBlockTicks` and `PendingFluidTicks`.
- **Region corners:**
  - the end corner is `Position + Size - 1` on axes where the size is positive, and `Position + Size + 1` where it is negative;
  - the minimum corner is the smaller of the two on each axis.
- **Block order:** the index is `y * sizeX * sizeZ + z * sizeX + x`, counted from the region's minimum corner.
- **Packing:**
  - `bits = max(2, ceil(log2(palette size)))`;
  - entries are packed tightly and **span longs**: they are not padded, unlike chunk sections;
  - the long count is `ceil(volume * bits / 64)`.
- **Block entities:** `x`, `y`, `z` are relative to the minimum corner.
- **Entities:** `Pos`, and a hanging entity's block position, are relative to the region's `Position`, not its minimum corner. This matters only for regions with negative sizes. Verify at implementation against a file the mod saved in game; the spike had no client to save one.

**The check** (`scratch/litematic.ts`, `scratch/cq1.ts`):

1. A writer and reader written from that description made a file of three regions:
   - `main`, with a positive size and 5 states, at 3 bits;
   - `negative sizes` (Position 30,5,25, Size -7,-3,-9), with 20 states at 5 bits, a chest holding items, and an armour stand;
   - `big`, with 300 states at 9 bits.
2. A 22-entry test vector at 3 bits spans the first long's boundary. It packs to `[-8588063626344774008, 0]` and reads back unchanged.
3. The file round-trips 2,812 of 2,812 blocks with its region count. It was converted to one structure template of 31 × 19 × 26 (3,276 entries, air included), placed with `place template` at 100 -50 100, and checked block for block in game: **3,276 of 3,276** on both targets. The chest's item and the armour stand's position also checked out.

**Finding.** A palette entry whose property value the block does not have (the probe first wrote `nether_portal[axis=y]`) is placed with the default value. The server only logs `Unable to read property: axis with value: "y"`. A converter must check every state against the target's block facts and report the bad entries; it must not trust the game to refuse them.

## CQ2 Pre-1.13 chunks (1.12.2, data version 1343)

**Go: the legacy format stays in the batch.** Both servers still upgrade 1.12.2 chunks with numeric `Blocks` and `Data`, and also chunks with no `DataVersion` at all.

**The check** (`scratch/cq2.ts`):

- **The world:** a world in the old layout. Its chunks 100..107 × 100..107 hold every id and data pair, 0:0 to 255:15 (4,096 pairs), at y 100 over a dirt floor. Two more chunks hold old block entities:
  - (110,100), stamped 1343, uses the 1.11 ids;
  - (111,100) has no `DataVersion` and uses the 1.10 ids (`Chest`, `Sign`, `MobSpawner`, `FlowerPot`, `Skull`, `Banner`).
- **Upgrade times:** `--forceUpgrade` plus the start took 16.5 s on 26.3 and 12.0 s on 26.4 ("Forcing world upgrade!", "Upgrading all chunks...", "World optimization finished after 4 seconds"). Every chunk read back with the target's data version, through `@msm/interop`'s own `parseChunk`.

Results, the same on both targets apart from one pair:

- **Pairs:**
  - 4,032 of 4,096 pairs give a block that is not air, in 1,581 distinct states, and 252 ids give some block.
  - Ids 0, 144, 253 and 254 give air. 144 is the skull: without its block entity it is air.
  - 2,437 pairs give the same state as data 0. Unused data values fall back to the id's base state; for example, 1:7 is stone.
- **Examples:**
  - 1:1 granite;
  - 17:4 `oak_log[axis=x]`; 17:13 spruce_wood;
  - 44:0 smooth_stone_slab; 44:8 `smooth_stone_slab[type=top]`; 43:8 smooth_stone;
  - 64:0 `oak_door[...,half=lower,hinge=right]`; 64:8 `oak_door[...,half=upper,hinge=left]`;
  - 175:8 `peony[half=upper]`: the upper half of a double plant takes its kind from the block below;
  - 26:0 `red_bed[part=foot]`: the colour comes from the block entity and falls back to red;
  - 84:1 `jukebox[has_record=true]` on 26.3, but `jukebox[has_record=true,playlist_mode=false]` on 26.4. This is the one pair that differs, and why the table is measured for each target.
- **Block entities taken into account** (the 1.11 ids, chunk 110):
  - a flower pot with `Item` `red_flower`, `Data` 2 becomes `potted_allium`;
  - a skull with `SkullType` 1 and `Rot` 4 becomes `wither_skeleton_skull[rotation=4]`;
  - a banner with `Base` 1 becomes `red_banner`, and its patterns become `{color, pattern:"minecraft:bricks"}`;
  - a note block with `note` 12 becomes `note_block[note=12]`;
  - a chest's items with `Damage` 14 wool become `red_wool`, and the numeric item id 264 becomes diamond;
  - a sign's `Text1`..`Text4` become `front_text.messages`;
  - a spawner becomes `mob_spawner` with `SpawnData` converted;
  - a bed foot alone, with `color` 14, became air: a lone half is dropped.
- **The 1.10 ids** (chunk 111, no `DataVersion`): `Chest`, `Sign`, `MobSpawner`, `FlowerPot` with `Item` 38 (`flower_pot`), `Skull` 4 (`creeper_head`) and `Banner` `Base` 4 (`blue_banner`) all came out right, their block entities included.
- **`Add`:** not exercised. Vanilla 1.12 has no block id above 255, so `Add` is only for mods. The reader keeps it (`id = Blocks | Add << 8`) and treats any id above 255 as unknown.

**The 1.12 named states** (Sponge v1 and pre-1.13 structure files name their blocks this way, for example `minecraft:log[axis=x,variant=birch]`) go through the same fixers when a structure template is stamped with data version 1343 (`scratch/cq3b.ts`, `results/cq3-named-*.json`). Some results:

- `log[variant=birch,axis=x]` becomes `birch_log[axis=x]`;
- `stone_slab[variant=stone,half=bottom]` becomes `smooth_stone_slab`;
- `double_stone_slab` becomes `smooth_stone_slab[type=double]`;
- `red_flower[type=allium]` becomes `allium`;
- `tallgrass[type=tall_grass]` becomes `short_grass`;
- `lit_furnace` becomes `furnace[lit=true]`;
- `monster_egg[variant=stone_brick]` becomes `infested_stone_bricks`;
- `standing_sign` becomes `oak_sign`;
- `sandstone[type=smooth_sandstone]` becomes `cut_sandstone`;
- `silver_glazed_terracotta` becomes `light_gray_glazed_terracotta`.

In that test a lone door half and a lone double-plant half became air: `place template` applies the placement rules. In the chunk route above no blocks are updated, so lone halves stay. See the method below.

### Draft legacy table

The full draft for each target is the `table` of `results/cq2-legacy-26.3.json` and `results/cq2-legacy-26.4.json`, 4,096 `"id:data": "state"` entries each. The block entity cases are under `summary.teStates`. These are drafts measured by the spike. The facts that ship are made by the tool below and checked in by B1115.

## CQ3 Renames after 1.13

**Go with a change.** The game still renames every old name the spike fed it. The list must be measured by feeding **every** name of every release at its own data version, not only the names the target lacks, because a name can be given to another block later.

**The names fed:**

- **From 1.14 on:** mcmeta's per-release block registries (`raw.githubusercontent.com/misode/mcmeta/<release>-registries/block/data.json`), 49 releases from 1.14 to 1.21.11, fetched at run time and never vendored. The data versions come from mcmeta's `summary/versions/data.json`.
- **1.13:** mcmeta has nothing, so the names came from the string constants of the game's own flattening class (`BlockStateData`) in the target's server jar.

**Renames found, the same on both targets** (`results/cq3-renames-*.json`, `cq3-named-*.json`, `cq3-chunk-route-*.json`):

| Old name | Last release with it (data version) | Becomes |
|---|---|---|
| `grass_path` | 1.16.5 (2586) | `dirt_path` |
| `grass` | 1.20.2 (3578) | `short_grass` |
| `chain` | 1.21.8 (4440) | `iron_chain` |
| `sign` (1.13) | 1.13.2 (1631) | `oak_sign` |
| `wall_sign` (1.13) | 1.13.2 (1631) | `oak_wall_sign`. It became air in the probe because it had no wall: a placement artefact. |
| `stone_slab` (1.13 meaning) | 1.13.2 (1631) | `smooth_stone_slab`. The name was reused in 1.14: at 1976, `stone_slab` stays `stone_slab`. |

The 76 other names of the 1.13 group that "went to air" are 1.12 names that are not valid at 1631. That probe was the wrong stamp for them, and the 1343 template above is the right one.

### The method for `tools/measure-building-facts/`

- **Legacy ids** (CQ2): write a world in the 1.12.2 chunk layout as `scratch/cq2.ts` does:
  - the region files are `region/r.x.z.mca`;
  - each chunk is `Level.Sections[]` with `Y`, `Blocks` (4,096 bytes, index `y<<8 | z<<4 | x`), `Data` (2,048 nibbles), `BlockLight` and `SkyLight`, plus `Level.TileEntities`, `xPos`, `zPos`, `TerrainPopulated` and `LightPopulated`;
  - `level.dat` gets `DataVersion` 1343 and `Version.Id` 1343.

  Put every pair on a full floor, then the old block entities in separate chunks: for each of the bed colours, skull types, flower pot contents, banner bases and note values one block entity, and every two-part block with both halves. Run the target's server with `--forceUpgrade` once, read the chunks back with `@msm/interop`, then delete the world.
- **1.12 named states** (for Sponge v1): one structure template stamped 1343 holding every 1.12 named state, placed with `place template`. Two-part blocks go in as both halves, and wall-attached blocks get a wall behind them. Read back from the save.
- **Renames from 1.18 on:** for each release with data version 2860 or above, overwrite a full chunk's section with **every** name of that release in its default state:
  - stamp the chunk's `DataVersion` with that release's;
  - write the palette in the old form, `{Name, Properties}`;
  - write `Status` with a capital S;
  - drop the light (CQ5).

  Load the chunk and read it back. Chunks are not updated on load, so lone halves stay (`scratch/cq3c.ts`). With the 26.x palette form under an old data version, the fixers do **not** run: the server logs "Failed to parse either ... Unknown registry key ... using default" and the block becomes air.
- **Renames from 1.13 to 1.17:** one template a release, stamped with its data version, using both halves and walls as above. The chunk layout before 1.18 differs, so templates are simpler there.
- **Output:** a name that comes out different from what went in is a rename. A name that comes out as air in both routes is "gone". Run it on each target's own server; the tables differ (the jukebox in CQ2).

## CQ4 A box written into a world the server made

**Go.** `scratch/sample.ts` had the server make a flat world and build, through commands, a sample of each thing a building holds:

- a chest with items, a sign, a bed and a bell;
- an item frame, an armour stand and a painting;
- 55 forceloaded chunks (0 0 to 175 79).

With the server stopped, `scratch/writer.ts` then wrote a 12 × 8 × 12 house into 14 chunks, by different rules (groups A to S below). The house had walls, a roof, glass, two glowstones, a door, a chest, a sign, a bed and a bell. Each write moved the game's own block entity and entity compounds to the house and gave the entities new UUIDs. Each region file was written through a temporary file and one rename.

- **After two restarts:** every group had **1,152 of 1,152** blocks, the three entities, the chest's items (`[{count: 3, Slot: 0b, id: "minecraft:diamond"}, {count: 64, Slot: 5b, id: "minecraft:red_wool"}]`) and the sign's four lines (`checks`, `run2`).
- **Palette forms:** both were accepted: the game's own, and `{id, properties}` with no bare-name shortcut.
- **The game's forms**, the same on both targets (`scratch/dumpchunk.ts`):
  - A section palette entry is a **bare name** (`{"": "minecraft:oak_sign"}`, NBT's wrapper for a mixed list) when the state is the block's **default state**. Otherwise it is `{id, properties}` with every property. A reader must expand a bare name to the default state from the target's block facts, not to "no properties".
  - Data bits are `max(4, ceil(log2(palette size)))`, not spanning longs. `data` is absent when the palette has one entry.
  - A block entity is `{id, x, y, z, components: {}, keepPacked: 0b, ...}`. Beds have no block entity.
  - The entity file's chunk is `{DataVersion, Position: [I; cx, cz], Entities: [...]}`. An item frame and a painting carry `block_pos` (int array).
- **A writer of the target's minimal compounds** was not tried: the spike moved the game's own compounds. B1117 writes what B1112 moved: the game's keys, and `components: {}` where the game writes it.

## CQ5 Light

**Go with a change.** On every chunk the writer changes, remove `SkyLight` and `BlockLight` from **every section** and set `isLightOn` to `0b`. Neighbouring chunks need nothing. These are the light values read from the save and compared with a house the game itself built with `setblock` (`compare`, 6,656 positions each, the same on both targets):

| Group | Light arrays | `isLightOn` | Sky light wrong | Block light wrong |
|---|---|---|---|---|
| A | kept | kept (1) | 1,152 | 1,436 |
| H | kept | 0 | 1,152 | 246* |
| C | removed (touched section and the one above) | kept (1) | 2,612 (dark) | 1,200 |
| D, E, S, B | removed (touched and above) | 0 | 0 | 0 to 246* |
| M (floating platform) | removed (touched and above) | 0 | 1,728 (no shadow under it) | 28 |
| N (floating platform) | removed in **every** section | 0 | 0 | 0 |
| K, L, F, F2, G | removed (touched and above) | 0 | 0 | 0 or 246* |

\* The 242 to 246 block light differences come from the next house's east glowstone shining through its window into the chunk. The reference house has such a neighbour; the groups that differ do not, or have a dark one. They are not a fault of the write.

- **Neighbours:** chunk K's east neighbour, relit, and chunk L's east neighbour, left alone, both matched the reference, so the game carries the new light across chunk borders by itself.
- **Why every section:** the touched section and the one above it are enough for a house on the ground. A building that casts a shadow down into a section below (M) needs every section, and dropping every section costs nothing extra.

## CQ6 Height maps and points of interest

**Go with a change.**

**Height maps:** remove the chunk's `Heightmaps` compound. The game rebuilds all four (`WORLD_SURFACE`, `MOTION_BLOCKING`, `MOTION_BLOCKING_NO_LEAVES`, `OCEAN_FLOOR`) on load, equal to the reference house's. Height maps kept stale (A, I) stay stale and are used: the in-game check that `positioned over world_surface` and `motion_blocking` land on the roof failed for them and passed for every group that removed them (`checks.*.heightmapTopIsRoof`; M and N are stone platforms, where the planks check does not apply).

**Points of interest:** in the `poi/r.x.z.mca` file of the chunk, for every section Y the write touches, either set the section's `Valid` to `0b` (E) or remove that section from `Sections` (S). The game then rebuilds the records from the blocks.

- **A section left `Valid: 1b` (D) stays stale:** the old bed's home record survived where no bed was, and the new bed and bell had no record.
- **Villagers** (`scratch/cq6b.ts`, `results/cq6-villagers-*.json`, the same on both targets): one villager was summoned in each of the houses D, E, S and the game-built reference.
  - The villagers in E, S and the reference claimed their own house's bed and bell within 20 s (`home` at `89/105/121, -60, 23`, `meeting_point` at `91/107/123, -60, 27`). After a save, the records had lost their free ticket.
  - The villager in D could not claim D's bed, which had no record. It walked to house C's bed instead (57, -60, 23). D's stale record stayed unclaimed.

## CQ7 Chunks below `full`, and chunks not made yet

**Go for D11's refusal.** Refuse a write when any chunk the building touches is missing or not at `minecraft:full`.

- **Flat world** (`compare.F`, `F2`, `G`): the writes into a chunk at `initialize_light` (F) and at `structure_starts` (F2; `noise_biomes` on 26.4), and into a chunk that did not exist (G, made by copying a neighbour), all survived and became `full`.
- **Noise world** (`scratch/cq7b.ts`, `results/cq7-noise-*.json`, seed 2, normal world type): a house was written at floor y 0 (inside the land) and at floor y 200 (in the air) into chunks the server had left part-made:

| Status when written | 26.3, high / low house kept | 26.4, high / low |
|---|---|---|
| `structure_starts` | 913 / **0** of 1,152 | 1,152 / **0** |
| `biomes` (26.3), `noise_biomes` (26.4) | 896 / **0** | 1,152 / **0** |
| `terrain` | 1,152 / 1,151 | 1,152 / 1,152 |
| `initialize_light` | 1,152 / 1,152 | 1,152 / 1,152 |

Generation fills the land over the low house and decorates over the high one. Only a chunk past `terrain` keeps its blocks, and nothing about status names is stable between versions:

- `biomes` is `noise_biomes` on 26.4;
- the status key is `Status` on 26.3 and `status` on 26.4.

So the rule stays the simple one: the chunk must be `full`.

**Part-made chunks are common.** A world the dedicated server had just made had 1 `full` chunk, 8 `initialize_light`, 16 `terrain`, 24 `biomes` and 480 `structure_starts`. The flat world, with 55 chunks forceloaded, had 135 `full` among 1,147 saved. The refusal's sentence ("Walk there in the game once") will be met often near a world's edge.

**Also refuse a chunk whose `DataVersion` is not the target's** (see CQ11): an old world opened in 26.x keeps its old chunks' data versions until each chunk is saved again.

**Writer speed:** the throwaway writer wrote a dense 48 × 48 × 48 box (110,592 blocks, 9 chunks, 3 region files) in 105 ms on the 26.3 run and 74 ms on the 26.4 run (`denseWriteMs`). This is well inside D14's 3 s.

## CQ8 `place template` from a data pack

**Go with a change.** All on both targets (`scratch/cq8-9.ts`, `results/cq8-9-*.json`):

- **No size limit:** a 160 × 8 × 160 template placed whole (`wide`). The 48 limit belongs to the structure block, not to the command.
- **Not loaded:** at a place that is not loaded, the command fails with "That position is not loaded". Inside a function the failure is silent: "Running function" is answered and nothing is placed (`unloaded`, `unloadedBlock`).
- **Partly loaded:** a template only partly in loaded chunks fails **whole**, with nothing placed (`halfLoaded`).
- **Forceload in the same function works:** `forceload add` followed by `place template` in the same function placed the template, because forceload loads the chunks at once (`flSame`). Scheduling the place 1 tick or 20 ticks later also works (`flSched`, `flSched20`). `forceload add` takes at most 256 chunks a command, so the lowering tiles it (16 × 16 chunks a line).
- **Air and contents:** a template's air entries clear blocks, and positions missing from the template leave the world's blocks (`airLeftAlone`). Chests with items, signs, item frames and armour stands in templates come out right (`ent`).
- **Turns and mirrors** are about the template's origin:
  - `clockwise_90` maps (x, z) to (-z, x);
  - `180` maps it to (-x, -z);
  - `counterclockwise_90` maps it to (z, -x);
  - `left_right` maps z to -z;
  - `front_back` maps x to -x.

  So a turned function places each piece at its offset turned the same way, with the same rotation argument (`turnCells`, `mirrorCells`).

## CQ9 How long `place template` takes

**Go with a change.** All times are measured with a `say` marker in the same tick on this shared 15 GB machine (`one`, `all`):

| | 26.3 | 26.4 |
|---|---|---|
| One dense 48³ piece (110,592 blocks) | 1,182 ms | 697 ms |
| 220 pieces, 500,060 blocks, one function | 4,729 ms ("93 ticks behind") | 3,104 ms ("60 ticks behind") |
| Forceloading 990 flat chunks first | 2,509 ms | 2,498 ms |

That is about 6 to 11 µs a block. Placing everything in one function freezes the server for seconds; a player sees the game stop and a server logs that it cannot keep up. **Spread the pieces over ticks:** the lowered `build/<path>` function forceloads the box and places pieces up to a budget (suggested: about 50,000 blocks, around 0.3 to 0.5 s), then `schedule function <ns>:build/<path>/part_2 1t`, and so on. The last part removes the forceload. That the forceload can be removed in the same tick as the last place is not measured: verify at implementation.

Even one dense 48³ piece takes 0.7 to 1.2 s. If that is too long, D9's piece size should go down. A 32³ piece is about a third of the time.

## CQ10 The world lock

**Go with a change.** Minecraft's `DirectoryLock` (read with `javap` from the 26.3 server jar, which is not obfuscated):

1. opens `<world>/session.lock` with CREATE and WRITE;
2. writes the snowman `☃` (3 bytes, `E2 98 83`) and `force`s it;
3. takes `FileChannel.tryLock()` over the whole file.

The file **stays after the game closes**, so its presence means nothing.

- **Linux** (`results/cq10-lock-*.txt`):
  - The lock is a **POSIX (fcntl) write lock**. `lslocks` shows `java <pid> POSIX WRITE 0 .../session.lock`, and `/proc/locks` has `POSIX ADVISORY WRITE <pid> fe:00:<inode> 0 EOF`, where the inode is the session.lock's.
  - `flock -n -x` still succeeds while the server runs, so `flock` is no test.
  - `fcntl.lockf(LOCK_EX | LOCK_NB)` is refused with EAGAIN while the server runs and succeeds after it stops.
  - Node has no fcntl, so `isWorldOpen` on Linux reads `/proc/locks` and looks for a POSIX lock whose inode equals `fs.stat(session.lock).ino`. The device field is `major:minor` in hex, which the check may compare with `stat.dev` or ignore. It never takes a lock itself.
- **Windows**, from the code: `tryLock` maps to `LockFileEx`, which is a **mandatory** byte-range lock. Another process's `read` of the locked bytes fails with `ERROR_LOCK_VIOLATION`, which libuv reports as `EBUSY`. So `isWorldOpen` reads the file's 3 bytes: an `EBUSY` (or `EPERM`) answer means open, and success means closed (verify at implementation on the user's Windows machine).
- **macOS:** Java's `tryLock` there is also `fcntl`, but there is no `/proc/locks`. Either `lsof` or a short native call would do; which one is not measured here (verify at implementation). MSM's releases are Windows only, so a sentence ("Close Minecraft first") with no check is acceptable on macOS until then.

## CQ11 The oldest layout, and the Nether and the End in 26.x saves

**Go with a change.** `scratch/cq11.ts` made worlds with the 1.18 server (data version 2860) and the 1.21.11 server (4671), put a gold block in each dimension, and read them with `@msm/interop`'s `parseChunk` as they were.

- **Old layout:** `region/`, `entities/`, `poi/` for the Overworld, `DIM-1/region` etc. for the Nether, `DIM1/region` etc. for the End, and `playerdata/`. The 1.18 chunks are `Status: "full"`, with no namespace. All three gold blocks read back as they were.
- **26.x layout:**
  - `dimensions/minecraft/overworld|the_nether|the_end/{region, entities, poi, data}`;
  - `players/` instead of `playerdata/`;
  - the world's own `data/minecraft/*.dat`.
- **Opening an old world:** a 26.3 or 26.4 server **converts** an old world when it opens it ("Starting upgrade for world", a hardlinked move, "Upgrade done"), and the old folders are gone afterwards. **The chunks keep their old data version** (2860) until each is saved again. The gold blocks were still there in all three dimensions after the conversion.
- **What `readWorldBox` reads:**
  - both layouts;
  - chunks from data version 2860 up to the target's, with the palette in either form (`{Name, Properties}` before 26.x; a bare name or `{id, properties}` in 26.x) and the status under `Status` or `status`.

  `@msm/interop` already sets `FIRST_FLAT_CHUNK_DATA_VERSION` to 2844 (21w43a), against ADR 0145's 2860 (1.18). Keep 2844, the format's real start, and give the refusal sentence below it.
- **Bukkit-style servers** put the Nether in `<name>_nether/DIM-1/region` and the End in `<name>_the_end/DIM1/region`. This was not tried here: Paper was not run, and Paper's 26.x layout is unmeasured (verify at implementation).

## Other findings

- **deepslate's SNBT:** deepslate 0.27.3 prints a long array as `[I; ... L]` in `toString`, so its SNBT cannot be read back. Copies and comparisons must go through the binary form (`writer.ts` `clone`).
- **26.4's chunk status key:** 26.4 writes the chunk's status as lowercase `status`; 26.3 writes `Status`.
- **Console commands:** commands sent to the server console run one per tick. A batch of `execute if block` checks gets one answer a command, in order (`scratch/batch.ts`).

## What this changes in each brief

- **B1115 Facts and plugin API 1.44.0:**
  - **Legacy and renames:** `legacyBlocks` and `renames` are measured for each target by `tools/measure-building-facts/` with the method under CQ3. The legacy format stays in the batch.
  - **Block entity cases:** `legacyBlocks` needs these alongside the id and data table:
    - the bed colour;
    - skull type and rotation;
    - flower pot contents;
    - banner base and patterns;
    - note;
    - the old block entity ids (`Chest`, `Sign`, `MobSpawner`, `FlowerPot`, `Skull`, `Banner` and the 1.11 ids), with their fields' new forms.
  - **1.12 named states:** add a table of them for Sponge v1, made by the template route.
  - **`save`, the region folders:** both layouts for the three dimensions.
  - **`save`, data versions:** the oldest data version read is 2844 (the refusal below it); the newest is the target's. Writes are refused into chunks at any other data version.
  - **`save`, height maps:** the four height map names.
  - **`save`, the status key:** `Status` on 26.3 and `status` on 26.4, and the full status `minecraft:full`.
  - **`save`, the chunk fields a write changes:**
    - `sections[*].SkyLight` and `BlockLight`, removed in every section;
    - `isLightOn`, set to `0b`;
    - `Heightmaps`, removed;
    - in the POI file, `Sections.<y>.Valid`, set to `0b` for each touched section Y;
    - `block_entities` and the entity file's `Entities`, replaced within the box.
  - **`placeTemplate`:**
    - no size limit;
    - every chunk under the piece must be loaded;
    - `forceload add` works in the same function, at most 256 chunks a command;
    - a block budget a tick (CQ9);
    - the rotation and mirror maps of CQ8.
- **B1116 The formats:**
  - **`.litematic`:** read versions 1 to 7 as the mod does and write 7 with `SubVersion` 1, using the bit packing and corners of CQ1. Check entity positions in negative-size regions against a file the mod saved.
  - **State checks:** every palette state is checked against the target's block facts, and invalid ones are listed in the review step, not passed to the game.
  - **Legacy `.schematic`:** read it through `legacyBlocks`, including the block entity cases. Two-part blocks need both halves, or they drop out the way the game drops them.
  - **Sponge v1:** read it through the 1.12 named-state table.
  - **Structure templates:** keys `id`/`properties` at data version 5006 and above (ADR 0021's note), and `Name`/`Properties` below.
- **B1117 World box, heights and the region writer:**
  - **`readWorldBox`:** reads both layouts, data versions 2844 up to the target's, both palette forms and both status keys. It expands a bare name to the default state from the target's facts.
  - **`writeWorldBox`:**
    - It writes the 26.x palette form, with a bare name only for a default state. It writes `{id, properties}` with every property otherwise; also accepted.
    - It uses bits `max(4, ...)`, not spanning longs, and no `data` for a one-entry palette.
    - It changes exactly the fields listed under B1115.
    - It writes each region file (`region`, `entities`, `poi`) through a temporary file and one rename.
    - It refuses unless every touched chunk exists, is `minecraft:full` and is at the target's data version.
    - It gives entities new UUIDs.
    - It leaves neighbouring chunks alone.
  - **`isWorldOpen`:** as CQ10 describes. Linux uses `/proc/locks` with the inode, and Windows uses a 3-byte read that fails with `EBUSY` (to verify). It never locks the file itself, and the file's presence alone means nothing.
- **B1118 `@msm/buildings`:** pieces placed by functions should stay well under 110,592 blocks each, or the lowering splits the work across ticks (CQ9). Consider 32³ pieces if a 0.7 to 1.2 s stall for one dense 48³ piece is too long.
- **B1121 The kind `msm:building`:**
  - **Before the places:** each `build/<path>` function begins with `forceload add` lines (tiled, at most 256 chunks each) covering the turned box, before any `place template`.
  - **Over ticks:** the places are split into parts of about 50,000 blocks, chained with `schedule function ... 1t`, and the last part removes the forceload (to verify).
  - **Turned versions:** the turned functions use CQ8's offset maps.
  - **The guide:** a failed place is silent inside a function; say so in the guide.
- **B1122 Play's `run_function`:** the runtime's request runs the build function as is. Expect a stall of several seconds for a large building's first part when it is not split.
- **B1123 The main service:** `isWorldOpen` and the refusal sentences come from B1117. A refusal for a chunk at another data version ("Walk there in the game once") is as common as one for a missing chunk.
- **B1126 From one of my worlds:**
  - **Old worlds:** a world opened only in an older version reads fine (old layout, chunks at data version 2844 and above).
  - **Converted worlds:** a world opened once in 26.x has the new layout and mixed data versions.
  - **The dialog's words:** "read as it was last saved" stays true for both.
- **B1129 Put it in my world:**
  - **The refusals:** expect the refusal for land not yet made near the edges of explored land (CQ7). The sentence should name the chunk's place, or show it on the heights map.
  - **Take it back out:** this writes by the same rules, the light, height maps and POI included.
- **B1130 `fixtures/sample-buildings` and parity:**
  - **The parity checks:**
    - the CQ1 round trip, placed block for block;
    - the legacy pairs and block entity cases of CQ2, spot-checked;
    - a written house's light and height maps compared with a game-built one, as in CQ5 and CQ6;
    - a villager claiming the written bed and bell;
    - the `place template` cases of CQ8: unloaded, partly loaded, forceload in the same function, turns and mirrors.
  - **Where to reuse from:** the scratch scripts show each step but are throwaway and are not reused as they are.
