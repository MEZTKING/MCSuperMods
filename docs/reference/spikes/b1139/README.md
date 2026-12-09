# B1139 spike: reading Bedrock in MSM (WQ9, WQ10, WQ13, WQ14, WQ16)

Executor B1139, 2026-12-09, at `7b4bf56f`. ADR 0146 D5 and D7; the Convert a world plan's B1139 (the plan was deleted at B1150; its notes are in ADR 0146 "Close (B1150)"). Throwaway code only, in `spike-src/`; nothing outside this folder changed (but the DEVLOG entry every executor writes). No Mojang file is in this folder: the Java worlds were made by the 26.3 server in a scratch folder outside the repository and deleted, and so were Chunker and its output. No Gradle was run.

**What was and was not measured.** Every Bedrock world read here was written by Chunker 1.21.0 from a Java 26.3 world the spike made. No world written by the Bedrock game itself was read (none may be in the repository, and none was on this machine), so whatever only the game writes is from public documentation and marked "(verify at implementation)". The LevelDB reader was checked beyond Chunker's tidy output by letting the Java LevelDB library Chunker uses write into copies of a database (overwrites, deletes, several tables on three levels, a log that still holds writes) and comparing key for key.

## Summary

| Question | Answer | Evidence |
|---|---|---|
| WQ9 Little-endian NBT: deepslate or our own? `level.dat`'s header | **Go with a change: a small reader of our own** (1,892 bytes minified; 3,068 with a writer). deepslate 0.27.3 reads little-endian NBT and the 8-byte header and writes the same bytes back, but **every long comes out wrong** (its two halves swapped: seed 1139 read as 4891967750144; 0 of 4 right), and reading the sub-chunk palettes takes it 27 ms against 16 ms. The header is two little-endian int32: the storage version (10 for 1.26.60 and 1.21.130, 9 for 1.18.30, 8 for 1.17.0 and 1.12.0) and the length of the NBT that follows (equal to the real length in all five worlds) | `results/nbt-check.json`, `results/census-*.json` (`levelDat`) |
| WQ10 A read-only LevelDB reader in TypeScript, and the layout | **Go.** `spike-src/leveldb.ts` (648 lines with its comments, no dependency but an injected inflate) reads `CURRENT`, the manifest, the tables it lists and the logs. Against the Java library on four played-in databases (raw deflate, zlib, none; tables on levels 0, 1 and 2; a log of 40 to 144 records; left-over tables in the folder): **every live key right by a scan and by a point read, every deleted key absent, key order right, every block checksum verified**. The decoder on top read all five of Chunker's Bedrock versions: **18 of 18 marker blocks right** on 1.26.60, 1.21.130, 1.18.30 and 1.17.0 (negative Y, y = 310, both layers, the Nether, the End), 12,681,216 positions compared with the Java world. Size: **16,872 bytes minified (6,691 gzip)** for LevelDB, the layout and NBT together. A 153 MB database of 27,225 chunks: every key in 8.4 s, a full count in 39.5 s at 186 MB, a 48 by 384 by 48 box in 0.13 s | `results/leveldb-check-*.json`, `census-*.json`, `check-against-java-*.json`, `size.json`, `timing.jsonl` |
| WQ13 Where Bedrock keeps worlds on Windows | Since 1.21.120 (the GDK build): `%APPDATA%\Minecraft Bedrock\Users\<user id>\games\com.mojang\minecraftWorlds\<folder>` and `...\Users\Shared\games\com.mojang\minecraftWorlds\`; Preview under `%APPDATA%\Minecraft Bedrock Preview\...`; before it `%LOCALAPPDATA%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang\minecraftWorlds\`. **All from public documentation, none seen on a Windows machine (verify at implementation)** | Microsoft Learn and the Minecraft Wiki, fetched 2026-12-09 (section WQ13) |
| WQ14 `.mcworld` packing | A plain zip of the world folder's **contents** with `level.dat` and `db/` at the zip's root (documentation; no Bedrock game here to import one: verify at implementation). Packed and read back in memory three ways (deflate, stored, one folder down): the same 6,706 records each time. Chunker writes **no `levelname.txt`**, so MSM adds it. Deflate saves 2.8 % (the tables are already compressed): pack stored or at a low level | `results/mcworld.json` |
| WQ16 `.mcstructure` and D7's measured table | **Layout: go.** Written from the 1.26.60 world and read back (format versions 1 and 2, and 2 compressed): 4,032 of 4,032 positions, 12 block entities and the painting the same. **The table: go with changes.** Java to Bedrock is complete: 35,723 of 35,723 states of 1,286 blocks placed, saved as asked and read back as 30,157 Bedrock states; a second run gives the same table. The inverse is sound only with rules on top (section WQ16): 73.2 % of states come back identical through Chunker, 246 Bedrock states need the block entity to choose the Java block, and the table costs **3.9 MB plain, about 204 to 260 KB compressed, a target**: against the batch's +400 KB that needs a decision | `results/mcstructure.json`, `spike-box.mcstructure`, `every-state-summary.json`, `every-state-examples.json`, `every-biome.json`, `every-state-second-run.json` |

Four findings outside the questions that the later briefs need (each has its section below):

1. **Chunker 1.21.0's newest Bedrock is 1.26.60 and its newest Java is 26.3.** ADR 0146's context says 1.26.70 and 26.4. It lists 26.3 as data version 5017; the 26.3 server writes 5023, and Chunker still read the world as "Java 26.3.0". For B1138 and B1140.
2. **Entities:** of a cow, a villager, two armour stands, a painting, an item frame and a chest minecart, only the painting reaches Bedrock as an entity (the frame becomes a block, as Bedrock has it). Chunker's log names each kind it leaves out.
3. **Heights in Chunker's worlds are not usable** (the stored height equals the highest block + 1 in only 7,477 of 39,168 columns): a map must find the top block from the sub-chunks.
4. **Java 26.3 saves a block's default state as a bare name** in a chunk's palette (884 of the 35,723 states): a tool that compares what it asked for with what was saved must expand those.

## How the spike works

Everything runs from one script; node 22.23.5 strips the types, `fflate` and `deepslate` are loaded from `@msm/interop`'s own dependencies (no dependency added).

```
SCRATCH=<a folder outside the repository> JAVA25=<java 25> SERVER_JAR=<the 26.3 server.jar> \
CHUNKER_CP=<Chunker 1.21.0's CLI classpath> [CHUNKER_LIBS=<its libraries>] \
docs/reference/spikes/b1139/spike-src/run-all.sh
```

- **Chunker.** The release jar could not be downloaded here (the session's proxy refuses GitHub release and API addresses of a repository that is not attached, and the request to attach it was denied; neither was worked around). Git reads were allowed, so the spike cloned `HiveGamesOSS/Chunker` read-only at tag `1.21.0` (commit `50aaf6d82e8b68929279161b790d95fdddfe0a40`, MIT), outside the worktree, and compiled its `cli` module with plain `javac --release 17` against its libraries from Maven Central. So this is the tag's code but **not the release asset**: B1138 owns the pinned jar, its hash and its command line. It was run as `java -cp <classes and libraries> com.hivemc.chunker.cli.CLI -i <in> -o <out> -f <FORMAT>`. Format names used: `BEDROCK_1_26_60`, `BEDROCK_1_21_130`, `BEDROCK_1_18_30`, `BEDROCK_1_17_0`, `BEDROCK_1_12_0`, `JAVA_26_3`.
- **World A** (`make-java-world.ts`): the 26.3 server, seed 1139, chunks -2 to 2 kept loaded, a platform at y = 100 with marker blocks (also at y = -60 and y = 310), waterlogged stairs and a sea pickle, eleven kinds of block entity with contents, a cow, a villager, armour stands, an item frame, a painting, a chest minecart, a lit Nether portal, three biomes set by `fillbiome`, and a gold block and a chest in the Nether and the End. 249 chunks (121, 64, 64). Each conversion took 2.5 to 3.7 s.
- **World B** (`every-state.ts plan`): a data pack of functions that place **every block state of the server's own `blocks.json` report** with `setblock ... strict` under `tick freeze`, two blocks apart, in layers four apart from y = 200, and a strip of `fillbiome` cells for all 67 biomes. Converted to Bedrock 1.26.60 and back to Java 26.3, twice.
- `leveldb.ts`, `nbt-le.ts`, `bedrock.ts`, `open.ts`, `world.ts`: the reader (design below). `census.ts` says what a world holds; `anvil.ts` is a small Java region reader for the comparison only (`@msm/interop` has its own); `check-against-java.ts` compares every position; `DbExercise.java` and `DbGrow.java` make the played-in and the large databases with the library Chunker uses (`com.hivemc.leveldb` 1.1.0, the `org.iq80.leveldb` API); `check-leveldb.ts`, `check-nbt.ts`, `mcworld.ts`, `mcstructure.ts` and `mcstructure-format.ts`, `timing.ts`, `size.ts` are the checks.
- Not kept: the worlds, the 7.5 MB table (`every-state-table.tsv`; `every-state-examples.json` holds samples of every class), the server, Chunker.

## WQ9: little-endian NBT and `level.dat`

`level.dat` = int32 LE storage version, int32 LE length, then one little-endian NBT compound with an empty name.

| Chunker's output | Storage version | Declared = real length | `NetworkVersion` | Keys |
|---|---|---|---|---|
| 1.26.60 | 10 | 1,652 | 2223 | 78 |
| 1.21.130 | 10 | 1,652 | 898 | 78 |
| 1.18.30 | 9 | 1,863 | 503 | 77 |
| 1.17.0 | 8 | 1,957 | 440 | 78 |
| 1.12.0 | 8 | 1,863 | 361 | 77 |

What a reader needs is there by these names: `LevelName` ("world"), `RandomSeed` (long), `SpawnX`/`SpawnY`/`SpawnZ`, `GameType`, `StorageVersion`, `NetworkVersion`, `lastOpenedWithVersion` and `MinimumCompatibleClientVersion` (lists of five ints, `[1, 26, 60, 0, 0]`), `LastPlayed` (long), `Time` (long). The Bedrock version of a world is `lastOpenedWithVersion`; the storage version alone does not tell 1.21 from 1.26.

deepslate (`deepslate/nbt` 0.27.3, already used by `@msm/interop`):

- `NbtFile.read(bytes, { littleEndian: true, bedrockHeader: true })` reads the file, gives the header (10) and 78 keys; 72 of 72 values that are not longs equal our reader's; `write()` gives back the same bytes.
- **Longs are wrong.** `NbtLong` reads two ints and takes the first as the high half whatever the byte order, so a little-endian long has its halves swapped: `RandomSeed` 1139 comes out as 4891967750144, `LastPlayed` 1796777658 as 7717101279293472768. 0 of 4 right; all 4 right after swapping the pair by hand. Writing back hides it (the same swap twice). Bedrock keeps actor ids, the seed, times and item data in longs, so this cannot be left.
- Sequences of compounds with no length between them (a sub-chunk's palette, the block entity record, an actor record) can be read with `RawDataInput` and its `offset`: 11 of 11 block entity records gave the same count as our reader.
- Speed on the 19,124 palette entries of the 1.26.60 world: ours 16 ms, deepslate 27 ms (it builds a class instance a tag).

Our own reader (`nbt-le.ts`): tagged values `{ t, v }` so a writer can give back the same tag types (a `.mcstructure` needs that: section WQ16), longs as bigint, a depth limit of 512, `readNbt(bytes, offset)` returning where it stopped so sequences are a loop. 1,892 bytes minified for the reader, 3,068 with the writer.

**Answer:** B1141 writes `bedrock/nbt.ts` of its own (the spike's is 264 lines with the writer) and does not route Bedrock NBT through deepslate. If the orchestrator prefers deepslate, the long fix is a wrapper that swaps the pair after every read and before every write, which is more code than the reader.

## WQ10: the LevelDB reader and the layout

### What Chunker writes

The same in all five versions: `level.dat` and `db/` with `CURRENT`, `MANIFEST-000002`, an **empty** `000004.log` and **one table `000005.ldb` on level 2** (Chunker compacts at the end), comparator `leveldb.BytewiseComparator`, every block of the table compression type **4** (raw deflate, no zlib header), blocks of about 160 KB. No `levelname.txt`, no `level.dat_old`, no `world_icon.jpeg`.

### The reader against the library

`DbExercise.java` opens a copy of the 1.26.60 database with the library, overwrites 1,181 keys, deletes 618 and adds 900 over three rounds with a 256 KB write buffer, leaves 40 writes in the log and writes the library's own view (each live key and the SHA-1 of its value). `level0` then closes and opens the database twice more with overlapping writes, which leaves three tables on level 0.

| Database | Tables (level: count) | Log records | Block types met | Live keys right (scan / point read) | Deleted keys absent | Checksums verified |
|---|---|---|---|---|---|---|
| raw deflate | 1: 2, 2: 1 | 144 | 0, 4 | 7,047 / 7,047 of 7,047 | 10 of 10 | 12,208 |
| zlib | 1: 2, 2: 1 | 144 | 0, 2, 4 | 7,047 / 7,047 | 10 of 10 | 12,208 |
| none | 1: 3, 2: 1 | 144 | 0, 4 | 7,047 / 7,047 | 10 of 10 | 12,204 |
| raw deflate, opened twice more | 0: 3, 1: 2, 2: 1 | 40 | 0, 4 | 7,008 / 7,008 of 7,008 | 10 of 10 | 31,999 |

Keys came out in byte order every time. The first three folders held five or six tables the manifest no longer lists; the reader took only the manifest's. A scan took 0.09 to 0.21 s. Point reads: 4 to 18 s for 7,000 keys with no cache, **0.7 to 1.6 s with a cache of 16 blocks**: the cache is not optional.

Not met and so refused by name, not guessed: block type 1 (Snappy, which stock LevelDB writes and Bedrock has not used since its early versions; documentation) and any comparator but the bytewise one.

### The keys

Measured in Chunker's worlds (`results/census-*.json`, no key the classifier could not place in any of the five):

| Key | Layout | In |
|---|---|---|
| Chunk record | x int32 LE, z int32 LE, [dimension int32 LE: 1 the Nether, 2 the End; absent for the Overworld], tag byte, [sub-chunk index as a signed byte, tag 47 only]: 9, 10, 13 or 14 bytes | all |
| tag 43 Data3D | 512 bytes of heights (256 int16 LE) then one biome palette a sub-chunk | 1.18.30 and later |
| tag 44 Version | one byte: 42 (1.26.60, 1.21.130), 40 (1.18.30), 37 (1.17.0) | 1.17.0 and later |
| tag 45 Data2D | 768 bytes: heights then 256 biome bytes | 1.17.0, 1.12.0 |
| tag 47 SubChunkPrefix | section below | all |
| tag 49 BlockEntity | little-endian NBT compounds one after another (`id`, `x`, `y`, `z`, ...) | all |
| tag 50 Entity | the older actor storage: compounds one after another (`identifier`, `Pos`, ...) | 1.17.0, 1.12.0 |
| tag 61, tag 64 BlendingData | small records Chunker writes for old-to-new blending; not needed | 1.17.0 and later, 1.18.30 and later |
| tag 118 LegacyVersion | one byte, 7 | all (the only per-chunk record in every version: `listBedrockChunks` lists by it, or by 44) |
| `digp` + chunk key | the newer actor storage: 8-byte actor ids one after another (empty for 248 of 249 chunks) | 1.18.30 and later |
| `actorprefix` + 8-byte id | one actor's compound | 1.18.30 and later |
| `portals` | one compound, `data.PortalRecords` (`DimId`, `Span`, `TpX`, `TpY`, `TpZ`, `Xa`, `Za`) | all, once the world has a Nether portal |

Record sizes in the 1.26.60 world: sub-chunks 6.0 MB, Data3D 2.8 MB, everything else under 5 KB.

From documentation and Chunker's source only, **not in any world read here (verify at implementation)**: `~local_player`, `player_<id>` and `player_server_<id>` (players), `map_<id>` (maps), `VILLAGE_...`, `structuretemplate_...`, `tickingarea_...`, `scoreboard`, `Overworld`, `Nether`, `TheEnd`, `AutonomousEntities`, `BiomeData`, `mobevents`, `schedulerWT`, `LevelChunkMetaDataDictionary`, `game_flatworldlayers`, `DynamicProperties`, `RealmsStoriesData_...`; chunk tags 46, 48, 51 to 60, 62, 63, 65, 119 and the 21-byte tag 120; tag 54 (FinalizedState), which Chunker does not write. A server-made world has no player and no map, so the counts of players and maps in D6's report rest on these names until B1141's fixtures (B1138's method with a player and a map) confirm them.

**Telling keys apart.** A text key can have a chunk key's length (`Overworld` is 9 bytes, `~local_player` 13), so the classifier tries the known text keys and prefixes first, and takes a key as a chunk record only when its length fits, its tag is a known one and its dimension is 1 or 2. Anything else is counted as unknown and never decoded.

### Sub-chunks

| | 1.26.60, 1.21.130, 1.18.30 | 1.17.0 | 1.12.0 |
|---|---|---|---|
| Version byte | 9 | 8 | 8 |
| After it | layer count, then the index again as a signed byte | layer count | layer count |
| Overworld indices | -4 to 20 | **0 to 24: add 4 to the index** (Chunker's own tall-world form) | 0 to 15 (the world is cut to 0..255) |
| Palette entry | `{ name, states, version }` | the same | `{ name, val }` (a number, no states) |
| Palette `version` | 18496512, 18186752, 17964544 | 17891328 | none |

Each layer: one byte `bits << 1 | runtime flag` (the flag was 0 everywhere; a 1 means network ids and is refused), then 4,096 indices packed low bits first into little-endian 32-bit words, floor(32 / bits) a word (padding at the top of the word), in the order `(x << 8) | (z << 4) | y`, then an int32 palette count and that many NBT compounds. Bits met: 1 to 6. Layers: 4,891 sub-chunks with one, 70 with two; the second held only `minecraft:water` (a waterlogged block's water). Chunker stores all 24 Overworld sub-chunks of a chunk, the all-air ones too (a palette of `minecraft:air` alone), and in the 9 chunks around the block at y = 310 a sub-chunk 20 above the build limit with a 25th biome palette: a reader ignores what is outside the dimension's height, and must also take a missing sub-chunk as air (the game leaves empty ones out: documentation, verify at implementation).

Not met, coded from documentation **(verify at implementation)**: version 1 (one layer, no count byte), bits 0 (one palette entry and no index words; whether a count is still written), bits 8 and 16, palettes over 64 entries.

**Checked against the Java world** (`check-against-java-*.json`), every position of all 249 chunks, 12,681,216 positions:

| Version | Markers right | Same block name | Other names |
|---|---|---|---|
| 1.26.60, 1.21.130 | 18 of 18 | 99.96 % | 11 true renames (`nether_quartz_ore` to `quartz_ore`, `magma_block` to `magma`, `cave_air` to `air`, `tall_seagrass` to `seagrass`, `cobweb` to `web`, `nether_portal` to `portal`, `spawner` to `mob_spawner`, `oak_sign` to `standing_sign`, a double `oak_slab` to `oak_double_slab`, `red_banner` to `standing_banner`, the item frame's air to `frame`) |
| 1.18.30 | 18 of 18 | 97.84 % | 35 pairs: the older names (`andesite` to `stone`, `grass_block` to `grass`) and blocks 1.18 lacks turned to air (cherry, sculk) |
| 1.17.0 | 18 of 18 (with the +4) | 97.84 % | 37 pairs, the same kind |
| 1.12.0 | 15 of 18 | 85.41 % | the three misses are right: copper did not exist, y = -60 and y = 310 are outside 0..255 |

### Biomes

Data3D after the 512 height bytes: one palette a sub-chunk from the bottom of the dimension (24 for the Overworld, 16 for the Nether and the End; 25 in the 9 chunks above), the same packing as blocks but the palette is plain int32 **numeric biome ids**, not names. Bits met: 1 and 2. Not met, from documentation **(verify at implementation)**: a header of 0xff ("the same as the section below") and bits 0 (one id, no count). Data2D: 256 biome bytes a column; documentation says 16-bit ids since 1.21.40, which Chunker's 1.17.0 and 1.12.0 worlds cannot show.

The ids need a table, and it can be measured the same way as D7's: world B's strip gave **62 distinct ids for 67 Java biomes, all 62 the same biome after the way back** (`every-biome.json` holds the table). The five others (`end_barrens`, `end_highlands`, `end_midlands`, `small_end_islands`, `the_void`) all become id 1 and come back as plains: Chunker has no Bedrock biome for them. On the older versions the biomes they lack fall to plains (`cherry_grove` and `deep_dark` on 1.17.0), and a biome set at one height only (world A's desert cells) is lost in 1.17.0's and 1.12.0's store of one biome a column. Chunker's log names each biome it has no answer for ("Missing biome mapping for DEEP_DARK", `CHERRY_GROVE`, `END_BARRENS`, ...).

### Heights

Data3D's and Data2D's heights are Chunker's own guess: stored minus (highest block that is not air + 1) is 0 in 7,477 of 39,168 Overworld columns and -95, -60, -59, -127 in most others. The reader ignores them and finds a column's top block from the sub-chunks, top one down, skipping a sub-chunk whose palette is air alone without unpacking its indices.

### Block entities and entities

Block entities read from tag 49, by `id`: Banner, Lectern, MobSpawner, Chest (6: the Nether's and the End's too; contents with `Name`, `Count`, `Slot`), Barrel, ShulkerBox, Sign (front and back text), ItemFrame (the Java entity became a block with its compass), CommandBlock (its command), Beehive, DecoratedPot (not before 1.21), Furnace, SculkSensor. Java's 26.3 chunks also hold four `DUMMY` block entities Chunker names as unmapped.

Entities: the painting only, through `digp` then `actorprefix` since 1.18.30 and in tag 50 before. Chunker's log: "Missing entity mapping for COW", `VILLAGER`, `ARMOR_STAND`, `CHEST_MINECART`, `END_CRYSTAL`, `ITEM`, `RABBIT`. So `countBedrockWorld` must read both storages, and D6's report will list most entities as left out on the way to Bedrock (reserve B1151 is real work). Whether the game's own worlds keep any actor outside `digp` (the `AutonomousEntities` key) is **(verify at implementation)**.

### Time, memory and size

`DbGrow.java` copies the Overworld's chunk records to 15 by 15 places with Chunker's own writer options: 153 MB on disk, 73 tables of about 2 MB, 818,775 keys, 1.33 GB of records, 27,225 chunks.

| | Small world (0.97 MB, 249 chunks) | Large database (153 MB, 27,225 chunks) |
|---|---|---|
| Every key and value | 91 ms | 8.4 s, 157 MB |
| The same with checksums | | 8.7 s |
| A full count (every sub-chunk, palette, biome, block entity) | 385 ms | 39.5 s, 186 MB (about 690 chunks a second, one thread) |
| A 48 by 384 by 48 box by point reads | 144 ms | 130 ms (9 blocks read, 209 cache hits) |

The files were read whole (`readFileSync`, one table at a time held, each about 2 MB in the large database). Chunker's single compacted table is as large as the world: a 1 GB world is one 1 GB file, which must be read through an injected "read a range of this file" call, not whole. The reader only needs the footer, the index block and one data block at a time, so that is a change to `DbFiles`, not to the design.

Size (`size.json`, esbuild, minified): LevelDB 8,984; the Bedrock layout 7,868; the NBT reader 1,892; together **16,872 bytes (6,691 gzip)**; the `.mcstructure` reader and writer with NBT 5,460. `fflate` is already in `app.asar`. So the reader costs about 17 KB of the +400 KB, before B1141's error handling and report counts (allow 30 KB).

### The reader's design for B1141

1. **`bedrock/leveldb.ts`**, pure: `LevelDb.open(files, { inflate, verifyChecksums?, cacheBlocks? })` over an injected `{ list(), read(name), readRange(name, from, length) }` and an injected `inflate(bytes, raw)`. It reads `CURRENT`, replays the manifest (comparator, log number, added and deleted files by level), opens only the listed tables, and replays the logs at or after the manifest's log number into a memory map (a truncated last record is where a log ends, not an error). Two reads: `get(key)` (memory, then level 0 by newest sequence, then the one table a deeper level can hold it in) with an LRU of blocks, and `entries()` (a merge of the memory map, each level-0 table and each deeper level as one run, giving the newest live version of each key in key order). Block types 0, 2 (zlib) and 4 (raw deflate); 1 and anything else refused. Read-only: it never writes, never deletes a left-over file, never creates a `LOCK`.
2. **`bedrock/nbt.ts`**: our own little-endian reader and writer (WQ9).
3. **`bedrock/level.ts`**: `readBedrockLevel` from `level.dat` (name from `LevelName`, else `levelname.txt`; version from `lastOpenedWithVersion`; seed; spawn; storage version).
4. **`bedrock/keys.ts`** and **`bedrock/chunk.ts`**: the classifier above; `listBedrockChunks` from one `entries()` pass (tags 118 or 44); `readBedrockChunk` by point reads of tags 47 (a loop over the dimension's range, both layers), 43 or 45, 49, `digp` and 50. The sub-chunk shift of 4 applies to the Overworld when the sub-chunk version is 8 and indices above 15 exist; B1141 should take it from the chunk's Version record (below 40 with tall data) rather than a guess **(verify at implementation on B1138's output)**.
5. **`bedrock/count.ts`**: `countBedrockWorld` from one `entries()` pass, counting blocks from each palette and index array (both layers apart: the second is water in a waterlogged block and must not count as a block of its own), block entities by `id`, entities by `identifier` from both storages, players and maps by key name. One pass, constant memory beyond the counts; about 690 chunks a second here, so 100,000 chunks is about two and a half minutes on one thread: run it in the main process's worker and give WQ12's sample rule this rate.
6. **`BedrockReadError` codes** (never throws to the caller): `no-level-dat`, `bad-level-dat`, `no-current`, `no-manifest`, `bad-manifest`, `comparator`, `missing-table`, `bad-table`, `bad-block`, `checksum`, `compression`, `runtime-ids`, `sub-chunk-version`, `bad-nbt`, `too-large`. The spike's `LevelDbError` already has the first nine.
7. **Checksums** on by default for the count (3 % slower), off for point reads of a box.
8. **A world open in the game:** the game holds `db/LOCK` and may be mid-write. Reading is still safe in the LevelDB sense (tables are never changed in place; the manifest and log are append-only), but D8 refuses a world that is open, which is simpler; MSM copies before it reads in any case.
9. **`.mcworld`:** section WQ14.
10. **Fixtures:** made by the tests with Chunker (B1138's method) or built by hand; B1141 can also write a tiny LevelDB **table writer in its tests only** (not shipped) to make the cases Chunker never writes: a version 1 sub-chunk, bits 0, a 0xff biome section, a player and a map key.

## WQ13: Bedrock's world folders on Windows

From public documentation only, fetched 2026-12-09; no Windows machine and no Bedrock install was looked at. **Everything in this section: (verify at implementation).**

- Microsoft Learn, "GDK Migration on Windows (from Minecraft version 1.21.120)" (`learn.microsoft.com/en-us/minecraft/creator/documents/gdkpcprojectfolder`): since 1.21.120 the game's folder is `%APPDATA%\Minecraft Bedrock\users\shared\games\com.mojang`, Preview's `%APPDATA%\Minecraft Bedrock Preview\users\shared\games\com.mojang`; before it `%LOCALAPPDATA%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang`.
- Minecraft Wiki, "com.mojang" (`minecraft.wiki/w/Com.mojang`): on Windows every signed-in user has its own `%APPDATA%\Minecraft Bedrock\Users\<user id>\games\com.mojang`; `Users\Shared\games\com.mojang` is for all players and signed-out players. Worlds are in `minecraftWorlds\<folder>` inside it; the folder's name is not the world's name (that is `levelname.txt` or `LevelName`).
- A world folder (Minecraft Wiki, "Bedrock Edition level format"): `db\`, `level.dat`, `level.dat_old`, `levelname.txt`, `world_icon.jpeg`, and pack folders and lists when the world has packs.

**Answer for B1145:** look in this order and list what exists: each `%APPDATA%\Minecraft Bedrock\Users\*\games\com.mojang\minecraftWorlds\*` (the shared folder is one of them), the same under `Minecraft Bedrock Preview`, then the old `%LOCALAPPDATA%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang\minecraftWorlds\*`; a folder counts as a world when it has `level.dat` and `db\CURRENT`. Whether the old folder is left behind after the migration, the form of the user id folders, and whether cloud-synchronised worlds (the wiki names Windows world synchronisation as new in 26.40) are all on disk are unknown here. These are facts of a computer, so they live in `@msm/interop` (D4), each with its "(verify at implementation)" until the user's Windows check.

## WQ14: `.mcworld`

- Documentation (Minecraft Wiki, "Bedrock Edition level format"): a `.mcworld` is a zip of the world folder's contents; `level.dat` is at the zip's root, not inside a folder. **Not imported into a real Bedrock game here (verify at implementation; `convert-a-world-check.md`, B1149).**
- Chunker's CLI takes and gives a folder only (its Electron app unpacks `.mcworld`, `.zip` and `.mctemplate` itself), so MSM unpacks before and packs after.
- `mcworld.ts` packs the 1.26.60 folder three ways and reads each back through `openMcworld` without touching the disk:

| Variant | Bytes (folder 975,116) | Records read back | Same as the folder |
|---|---|---|---|
| deflate, level 6 | 948,604 | 6,706 | yes |
| stored | 975,746 | 6,706 | yes |
| one folder down (`world/level.dat`) | 948,676 | 6,706 | yes |

**Answer for B1141:**

- `writeMcworld`: entries `level.dat`, `levelname.txt` (written from `LevelName` when the folder has none: Chunker's never has), `db/*` and whatever else the folder holds, with forward slashes, no folder at the top, no entry for the folders themselves; stored or deflate level 1, since the tables are already compressed (2.8 % saved at level 6).
- `readMcworld`: find `level.dat` at the root or one folder down (people zip the folder itself; reading that is harmless), then treat the entries beside it as the world folder; refuse a path that leaves the folder, an entry count or a total size over a limit, and a zip without `level.dat`.
- `fflate`'s `zipSync` and `unzipSync` hold everything in memory, which is fine for the spike's 1 MB and wrong for a 1 GB world: B1141 uses `fflate`'s streaming `Zip` and `Unzip` onto the disk in the scratch folder (the reader then works on the unpacked folder), and keeps the in-memory path for tests.

## WQ16: `.mcstructure` and the measured table

### The layout

Little-endian NBT, **not compressed and with no header**, an unnamed root compound (Bedrock Wiki, ".mcstructure", `wiki.bedrock.dev/nbt/mcstructure`):

- `format_version` int 1; `size` list of three ints (x, y, z); `structure_world_origin` list of three ints.
- `structure.block_indices`: a list of **two** lists of ints, the block layer and the second layer (water in a waterlogged block), each `x * y * z` long, in the order `(x * sizeY + y) * sizeZ + z`; -1 is "nothing here" (a structure void; and the whole second layer where it is empty).
- `structure.palette.default.block_palette`: a list of `{ name, states, version }`, the same compounds as a sub-chunk's palette; `structure.palette.default.block_position_data`: a compound keyed by the index as text, each `{ block_entity_data: {...} }` (and `tick_queue_data`).
- `structure.entities`: a list of actor compounds.
- Format version 2 (the documentation says since 1.26.50): the two index lists are int arrays and the second may be left out; since 1.26.60 the game may write `compression: 1` and `structure` as a byte array of the zlib-compressed compound.

`mcstructure.ts` wrote a 24 by 6 by 28 box of world A's platform (origin 0, 99, 0) from the Bedrock world and read it back:

| Form | Bytes | Positions the same as the world | Second-layer blocks | Palette | Block entities | Entities |
|---|---|---|---|---|---|---|
| version 1 | 37,390 | 4,032 of 4,032 | 2 | 36 | 12 | 1 |
| version 2 | 37,388 | 4,032 of 4,032 | 2 | 36 | 12 | 1 |
| version 2, compressed | 2,106 | 4,032 of 4,032 | 2 | 36 | 12 | 1 |

`results/spike-box.mcstructure` is the version 1 file (deepslate reads it too, longs aside). **It was not loaded by a structure block in a real Bedrock game (verify at implementation)**; the compressed form's exact tag types are from the documentation alone.

**For B1147:** write version 1, uncompressed (the documentation says older tools and game versions read only that); read versions 1 and 2 and the compressed form. A state's value type matters when writing: Bedrock states are bytes (`open_bit` 1b), ints (`facing_direction` 3) and strings (`minecraft:cardinal_direction` "south"), and a writer that guesses from the text gets them wrong. The table must carry the type (world B's Bedrock states: 21,599 byte values, 9,971 int, 32,995 string). The palette's `version` number comes from the paired Bedrock version's facts (18496512 for 1.26.60).

### Can D7's table be measured? The every-state world

Yes for Java to Bedrock; the inverse needs rules.

| | |
|---|---|
| States in the 26.3 server's `blocks.json` / placed and saved exactly as asked | 35,723 / 35,723 (1,286 blocks; 884 of them saved as a bare name: the block's default state) |
| Distinct Bedrock states they became (with the second layer) / Bedrock blocks | 30,157 / 1,291 |
| Java states with a second layer (water) | 13,357 |
| Java states that became air | 19, of 5 blocks: `cave_air`, `void_air`, `moving_piston`, `test_block`, `test_instance_block` |
| Java states alone on their Bedrock state / Bedrock states shared by several Java states | 27,967 / 2,190 |
| Back through Chunker: the same state | 26,164 (73.2 %) |
| The same block, another state | 9,534 |
| Another block | 25 (11 blocks: `kelp`, `cave_vines`, `twisting_vines`, `weeping_vines` to their `_plant`; `melon_stem` and `pumpkin_stem` at age 7 to the attached stem; the five that became air) |
| Java blocks with every state back | 1,136 of 1,286 |
| A second run of both conversions | the same table (the `.ldb` bytes differ; the content does not) |

Where states are lost on the way back (properties, by count): `up` 5,289 (walls: Bedrock's post bit and Java's do not agree), `powered` 2,315 (doors, gates, buttons, trapdoors: Bedrock does not store it), `instrument` 1,300 (note blocks), `power` 465, `distance` 336 (leaves, scaffolding), `in_wall` 208, `facing` 188, then `down`, the four sides, `signal_fire`, `locked`, `stage`, `short`, `cracked`, `has_book`, `snowy`, `has_record`. Most of these are states the game works out again from the neighbours or the block entity, so losing them does not change a building; `facing` (buttons on a floor or ceiling) and the wall posts do, a little.

**246 Bedrock states have several Java answers that differ in the block, not a detail**, because Bedrock keeps the choice in the block entity: `standing_banner` and `wall_banner` (16 colours), `bed` (16 colours), shulker boxes, `chest` and the copper chests (single, left, right), copper golem statues (poses), heads and skulls, `flower_pot` (what is in it), `noteblock`, pistons. Chunker's way back reads the block entity; a table alone cannot.

So D7's tables work like this:

1. **Java to Bedrock** (for **Export this building…**): one row a Java state: the Bedrock name, its typed states, a second-layer block where there is one, measured exactly as D7 says. Complete for the target. Banners, beds, heads, pots and chests also need their block entity written in Bedrock's form (colour, the item in the pot, the pair's other half), or the build arrives with white banners and red beds: B1147 needs a short hand-written list of these kinds on top of the table, and names any it does not carry.
2. **Bedrock to Java** (for **From a file**): take the pair's two tables as measured, not an inversion of the first: (a) the Bedrock state to the Java state Chunker's way back gave (29,911 of 30,157 Bedrock states have one answer); (b) for the 246, the answer by the block entity's fields, from the same hand-written list. A Bedrock state that is in neither (a `.mcstructure` from a newer game, a Bedrock-only block, a state Chunker never writes such as other `up` and `powered` combinations) falls back to the block's name with default states, then to ADR 0145 D7's rule, and is named.
3. **The table only covers what Java has.** Bedrock-only blocks and states never appear in a world made from Java. That is honest for a Java tool but must be said in the guide.
4. **The method needs B1141's reader and both conversions**, each conversion about 3 s here and the whole of world B well under a minute (the server's run was not timed apart). D7 says ADR 0145's region writer makes the world; the spike used server functions with `setblock ... strict` under `tick freeze` instead, because that lets the game itself confirm each state was accepted (it was, 35,723 times). Either works; with the region writer the tool must still expand bare-name palette entries when it reads the Java side back.

### The table's size

| Form | Bytes | gzip |
|---|---|---|
| One line a state (Java state, Bedrock state, second layer, the Java state back) | 7,539,349 | 260,224 |
| Coded by block (names once, states as lists) | 3,881,055 | 203,676 |

`app.asar` is not compressed, so a plain JSON table is 3.9 MB a target, far over the batch's +400 KB. Stored deflated (inflated on first use with `fflate`) it is about 204 KB a target, 408 KB for two, still over with the reader and the runner. **This needs the orchestrator's decision before B1143**; the options the spike sees: (a) store 26.3's table deflated and 26.4's as its differences (the two versions share nearly every block), which should fit about 230 KB in all (not measured: no Chunker support for 26.4 at this tag); (b) code by property rule instead of by state (a wall's 324 states are five properties mapped one by one), far smaller but more code and more risk, not tried; (c) raise the budget for this fact file by name. The spike recommends (a), measured at B1143.

## What this changes in each brief

- **ADR 0146** (the fold): the newest Bedrock at Chunker 1.21.0 is **1.26.60** and its newest Java **26.3** (the context says 1.26.70 and 26.4; B1138 has the last word); D5's "through deepslate's NBT module if it reads little-endian" becomes "a small reader of our own (deepslate swaps the halves of little-endian longs)"; D5 gains "heights are computed, not read" and "the block cache"; D7 gains the two measured tables, the block-entity kinds and the table's storage form; the `app.asar` budget line needs the table decision; WL lines for entities (only what Chunker maps) and the five End and void biomes.
- **B1138:** the release jar and its hash were not reachable from this session (above); Chunker's 26.3 data version (5017 against the server's 5023); its log lines ("Missing block mapping for ...", "Missing entity mapping for ...", "Missing block entity mapping for ...", "Missing biome mapping for ...") are what D6's report can read.
- **B1140:** the Bedrock layout facts to hold: storage versions (10, 9, 8), chunk Version values (42, 40, 37), sub-chunk versions (9, 8, 1), the shift of 4, the palette `version` a Bedrock version (18496512 for 1.26.60), the key tags and prefixes MSM reads, and **a biome id table** (62 pairs, measured like the block table) which D4 does not list yet. Format names as B1138 gives them.
- **B1141:** the design above; own NBT; `readRange` in the injected files; `levelname.txt` on writing; streaming zip; ignore stored heights and out-of-range sub-chunks; both actor storages; the second layer counted apart; the documented-only keys and forms behind tests made with a test-only table writer. Size to report: about 17 KB minified measured here.
- **B1142:** Chunker wants a folder in and gives a folder out; its progress is a percentage line rewritten with carriage returns and ends with "Conversion complete! Took ..."; it compacts at the end ("Compacting world, this may take a while...").
- **B1143:** the method and its numbers above; carry value types; two tables and the hand-written block-entity kinds; the size decision; reproducible on a second run; expand bare-name palette entries.
- **B1144:** the block renames are many and expected (11 pairs in a small plain world): the report should group "the same block under Bedrock's name" apart from "became another block", which needs the table; water counted in the second layer; entities left out by kind from Chunker's log.
- **B1145:** WQ13's search order; a folder is a world when it has `level.dat` and `db/CURRENT`.
- **B1147:** version 1 written, 1, 2 and compressed read; the typed states; the fallback order for unknown Bedrock states.
- **B1148:** rates to pin can start from here: positions with the same name 99.96 % (1.26.60), states back identical 73.2 %, blocks with every state back 1,136 of 1,286, biomes 62 of 67.
- **B1149:** the user's check list gains: import a `.mcworld` MSM packed, load a `.mcstructure` MSM wrote with a structure block, the Windows folders, a world last played in the game read by MSM's reader (the forms this spike could not meet).

## Files

- `README.md`: this report.
- `spike-src/`: `run-all.sh`, `make-java-world.ts`, `every-state.ts`, `leveldb.ts`, `nbt-le.ts`, `bedrock.ts`, `open.ts`, `world.ts`, `census.ts`, `anvil.ts`, `check-against-java.ts`, `check-leveldb.ts`, `check-nbt.ts`, `mcworld.ts`, `mcstructure.ts`, `mcstructure-format.ts`, `timing.ts`, `size.ts`, `deps.ts`, `DbExercise.java`, `DbGrow.java`. Throwaway: B1141 writes its own.
- `results/`: `census-<version>.json` and `check-against-java-<version>.json` for the five Bedrock versions, `leveldb-check-{ZLIB_RAW,ZLIB,NONE,level0}.json`, `nbt-check.json`, `mcworld.json`, `mcstructure.json`, `spike-box.mcstructure`, `every-state-summary.json`, `every-state-examples.json`, `every-state-second-run.json`, `every-biome.json`, `timing.jsonl`, `size.json`, `chunker-logs.txt`.
