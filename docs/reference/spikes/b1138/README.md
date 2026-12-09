# B1138 spike: Chunker on MSM's targets

ADR 0146's questions WQ1 to WQ8, WQ11, WQ12 and WQ15, answered with runs of **Chunker 1.21.0**'s command-line jar on worlds made by the vanilla dedicated servers of both targets: 26.3 (data version 5023) and 26.4-snapshot-7 (data version 5127). Everything ran in a scratch folder outside the repository, which was deleted afterwards with the worlds, the servers and the jar. Nothing of Mojang's and nothing of Chunker's is in this folder: the files here are the spike's own scripts, their counts, and Chunker's console output.

- `scratch/` holds the throwaway scripts. No build, test or lint step references them; Biome skips `docs/reference/spikes`. They run with Node 24 from the repository root (`node --import ./docs/reference/spikes/b1138/scratch/register.mjs docs/reference/spikes/b1138/scratch/<script>.ts ...`; each script's header says its arguments) and read NBT with the vendored deepslate through `@msm/interop`'s readers. `DumpDb.java` reads a Bedrock world's LevelDB with the library inside the Chunker jar (`java -cp <jar> DumpDb.java <db> <out>`), so the Bedrock counts here do not depend on B1139's reader.
- `results/` holds the evidence each answer cites: the counters' JSON, the comparisons (`cmp-*.json`), what the real servers said when they opened a result (`open-*.json`, `open-264-upgrade.txt`), the run table (`runs.json`) and Chunker's console output of every run (`logs/`, with the scratch path masked).

**The worlds.**

- **The exhibit world** (`scratch/make-world.ts`, seed 1138, on each target): a stone platform at y 200 with about 65 block entity exhibits (the full list is in `results/exhibit-<version>-truth.json`), a wall of 4 paintings, 5 item frames (one holding a filled map) and a glow item frame, one of every entity type the game's registry lists (154 kinds summoned, with `NoAI`), a chest, a sign and a painting in the Nether and in the End, and a real player: a small protocol bot (`scratch/bot.ts`, offline mode) that joined, filled a map by using an empty one, and was given an inventory, armour, an off hand, an ender chest, a spawn point, 30 levels and an effect. On 26.4 it also holds the 25 blocks 26.3 does not have. 18 MB; 3,667 chunks, of which **827 are finished** (729 in the Overworld, 49 in the Nether, 49 in the End).
- **The large worlds** (`scratch/big-world.ts`, seed 1138, 26.3): a plain generated world grown ring by ring to about 100 MB (15,300 chunks, 10,500 finished) and to about 1 GB.
- **The project world** (`scratch/fabric-world.ts`): a Fabric 26.3 server with `fixtures/sample-mod`'s content jar, every project block placed, project items in a chest and an item frame.

| | Answer | Evidence |
|---|---|---|
| WQ1 the release | **go with a change** (the hash is measured on the downloaded asset; the release page's own digest could not be read here) | `results/wq1-jar.txt` |
| WQ2 26.3 and 26.4-snapshot-7 | **26.3: go.** **26.4-snapshot-7: go with a change** (no 26.4 format; a 26.4 world is read as 26.3 with three faults MSM has to handle) | `results/formats.txt`, `results/cmp-a263sp-*.json`, `results/cmp-a264*.json`, `results/open-*.json` |
| WQ3 players | **go with a change** (one player only, and only when `level.dat` names it; inventory, armour and off hand; not the ender chest, spawn point, levels or effects) | `results/cmp-a263sp-bedrock-java.json` (`players`), `results/a263-bedrock.json` |
| WQ4 maps | **go with a change** (the picture is carried; the scale is not) | `results/cmp-a263sp-bedrock-java.json` (`maps`) |
| WQ5 entities | **no-go beyond paintings and item frames**, and that holds for Java to Java too | `results/cmp-a263sp-bedrock-java.json`, `results/cmp-a263sp-java263.json`, `results/logs/a263sp-bedrock.txt` |
| WQ6 block entities | **go** (99 of 100 came back; what each kind keeps and loses is listed) | `results/cmp-a263sp-bedrock-java.json` (`exhibits`) |
| WQ7 unknown blocks and `-m` | **go with a change** (other namespaces are kept under their own names unless MSM maps them; a mapping is in the output edition's words; the log names no replacement) | `results/wq7-project-world.json`, `results/wq7-states.txt`, `results/logs/fab-*.txt` |
| WQ8 `-c` and `-p` | **go** (the defaults are right; MSM passes every setting itself and removes `*.chunker.json` from the copy) | `results/wq8-settings.json`, `results/logs/c-*.txt` |
| WQ11 time, memory, progress | **go with a change** (MSM gives the child a fixed heap: 2 GB carried the 1 GB world and 1 GB did not; the progress figure stands still for minutes at a time; a cancelled or failed run leaves a half-written folder that MSM deletes) | `results/runs.json`, `results/big*.stamps.json` |
| WQ12 the report's reach | **go with a change** (every chunk on both sides up to 100,000 finished chunks, about 1 GB of Java world, with a counter that skips what it does not count; a stated sample of 100,000 chunk positions above that) | `results/wq12-counting.json` |
| WQ15 Bedrock Dedicated Server in CI | **no-go for CI**; the Bedrock side is checked by MSM's reader and by the user | the section below |

**D2 stands**, with the corrections under "Whether D2 stands" at the end.

## The facts B1140 needs

| Fact | Value |
|---|---|
| Release tag | `1.21.0` (commit `50aaf6d82e8b68929279161b790d95fdddfe0a40`, 2026-10-02; the newest tag `git ls-remote --tags` lists) |
| Asset | `chunker-cli-1.21.0.jar` |
| URL | `https://github.com/HiveGamesOSS/Chunker/releases/download/1.21.0/chunker-cli-1.21.0.jar` (redirects to `release-assets.githubusercontent.com`; a download must follow redirects) |
| Size | 31,883,497 bytes |
| SHA-256 | `63148e587f5ee5a2ca7ebae1079b235c82ae4d1eff8f7a8a8a3398332513dda6` (measured on the downloaded asset, twice; the release's own published digest: verify at implementation) |
| Licence | MIT, "Copyright (c) 2024 Hive Games" (`LICENSE` at the tag, SHA-256 `c6ca7f62565b630e6104b47800aadfa37f160a5baf7d043c0bea236342c9fd2f`) |
| Java | 17 or newer (the README's words; class file version 61). Ran here on 21 and on 25 |
| Main class | `com.hivemc.chunker.cli.CLI` (the jar's manifest; `java -jar` is enough) |
| Java format name, 26.3 | `JAVA_26_3` (written at data version 5017, which the 26.3 game upgrades to 5023 when it opens the world) |
| Java format name, 26.4-snapshot-7 | **none.** A 26.4 world is read as 26.3. To reach 26.4: `JAVA_26_3`, then the game's own upgrade on the 26.4 server, which re-makes the biomes from the seed (WQ2) |
| Paired Bedrock version, both targets | **1.26.60**, format name `BEDROCK_R26_60` (`BEDROCK_1_26_60` is accepted too). Not 1.26.70 |
| Older Bedrock versions it writes | `BEDROCK_R12` to `BEDROCK_R21_130` and `BEDROCK_R26` to `BEDROCK_R26_50`; the full list is in `results/formats.txt` |
| Older Java versions it writes | `JAVA_1_8_8` to `JAVA_1_21_11`, `JAVA_26_1`, `JAVA_26_1_1`, `JAVA_26_1_2`, `JAVA_26_2` |
| Same version as the input | `INPUT` (with `-k` it keeps the original NBT; see WQ5) |
| First console line | `Converting from Java 26.3.0 to Bedrock 1.26.60` (the versions Chunker detected and writes) |
| Progress lines | a line that is only a figure and a percent sign, two decimals: `62.40%` |
| Last console line | `Conversion complete! Took 0h 0m 45s 835ms` |
| Exit status | 0 done; 1 any failure (bad settings, out of memory); 143 when stopped by a signal |
| The child's heap (WQ11) | `-Xmx1g` carried the 100 MB world and failed on the 1 GB world; `-Xmx2g` carried the 1 GB world; `-Xmx512m` failed on 100 MB. Peak memory with the default 4 GB heap: 1.7 GB and 3.1 GB |
| Time (WQ11) | 37 to 47 s to Bedrock and 25 s back for 100 MB; 474 s and 210 s for 1 GB (a shared 4-core machine) |
| The report's every-chunk limit (WQ12) | 100,000 finished chunks a side; above it a sample of 100,000 chunk positions |
| What a Bedrock result holds | `level.dat` and `db/` only. `level.dat`: header version 10, `StorageVersion` 10, `NetworkVersion` 2223, `lastOpenedWithVersion` [1, 26, 60, 0, 0]. Sub-chunk version 9. Chunk record tags 43, 44, 47, 49, 61, 64 and 118; keys `digp`, `actorprefix`, `map_<id>`, `~local_player`, `PosTrackDB-0x...`, `PositionTrackDB-LastId` |

## WQ1 The release

**Go with a change.** The jar exists, is MIT, and runs on the Java MSM already finds. The change: the pinned hash is the one measured here, and the release page's digest still has to be read once.

- **Tag and jar:** see the table above. The tag list came from `git ls-remote --tags` (a read-only git request); `1.21.0` is the newest. The jar's manifest says `Chunker-Version: 1.21.0`, `Git-Version: main-50aaf6d`, `Build-Timestamp: 2026-10-02T12:04:45Z`, which is the tag's commit.
- **How the hash was got:** GitHub's API and the release pages answered 403 through this machine's proxy, and were not asked again. The asset address itself answered a plain request normally, which is the request the app will make on the user's computer. The jar was downloaded twice; both copies have the same SHA-256. **The digest GitHub shows on the release page could not be read**, and the release has no `.sha256` asset. B1140 pins the measured hash and reads the page's digest once on a machine that can (verify at implementation). If they differ, the pin is wrong and nothing else here changes.
- **The same as the tagged source:** the tag was cloned and its 988 source files compiled with `javac --release 17` against the libraries inside the jar. That build and the release jar converted the exhibit world to Bedrock: the two LevelDB databases hold **the same records byte for byte** (35,447,272 bytes of keys and values, same SHA-256), `level.dat` differs in 2 bytes (the time), and both results converted back to Java give the same counts and the same block entity details. So the jar is what the tag's source builds.
- **Licence:** MIT at the tag. The jar is a fat jar: it also holds fastutil, Guava, Caffeine, Gson, LZ4, picocli, JetBrains annotations and Hive's fork of the iq80 LevelDB library, and its `META-INF/LICENSE` is the Apache 2.0 text of one of those, not Chunker's own notice. MSM does not ship the jar, so those notices are not MSM's to carry; About > Licences names Chunker with its MIT notice as D2 says. Chunker's README says "This project receives funding from Mojang Studios", which is worth a line in the guide.
- **Java:** the README asks for "Java 17 or higher"; the classes are version 61 (Java 17). Every run here was on OpenJDK 21; one conversion each way was repeated on **Java 25** and gave the same counts. On 25 the console also gets four `WARNING:` lines (`sun.misc.Unsafe::invokeCleaner ... will be removed in a future release`, from the LevelDB library). They are harmless today; the runner must not read them as a failure, and a later Java may turn them into one.

## WQ2 26.3 and 26.4-snapshot-7

**26.3: go. 26.4-snapshot-7: go with a change.** Chunker 1.21.0's newest Java is 26.3 and its newest Bedrock is 1.26.60. ADR 0146 names 26.4 and 1.26.70; neither exists in this release.

**How Chunker picks a reader.** It lists 26.3 as data version **5017** and takes the nearest version at or below the world's. The 26.3 server writes 5023 and the 26.4-snapshot-7 server writes 5127, so both worlds are announced as `Converting from Java 26.3.0`. There is no check that the world is newer than Chunker knows.

**26.3 (go).** The exhibit world, 26.3 to Bedrock 1.26.60 and back to `JAVA_26_3`:

- **Chunks:** 729 / 49 / 49 finished chunks in the three dimensions, each way.
- **Blocks:** 71,663,616 Overworld blocks on both sides. **165 of 170** block names came back with the same count. The five:
  - `cave_air` (45,915) comes back as `air`;
  - `test_block` becomes air (see WQ6);
  - `cave_vines` 146 becomes 109 and `cave_vines_plant` 261 becomes 298 (the same 407 vines, the tip and body told apart differently).
  - Nether 22 of 22 names, End 8 of 8.
- **Biomes:** identical counts in all three dimensions.
- **Straight to Java:** 26.3 to `JAVA_26_3` keeps 170 of 170 names; to `JAVA_1_21_11` it loses `potent_sulfur`; to `JAVA_1_20_1`, 14 kinds; to `BEDROCK_R21_130`, `test_block` and `potent_sulfur`.
- **What a Java result is:** the 26.x folder layout (`dimensions/minecraft/<dimension>/region`), every chunk `Status: full` at data version 5017. A chunk holds its blocks, biomes and block entities and nothing else: **no height maps, no light (`isLightOn` 0, the light arrays written as zeros), no structure starts or references, no block or fluid ticks, no `InhabitedTime`.** The game rebuilds light and height maps when it loads the chunk. Structure data is gone for good (see "Other findings").
- **Opened in the game:** the 26.3 server loaded the result of 26.3 to Bedrock and back in 12.8 s with no line about the world in its log (its 17 warning lines are its own: no services in this container, offline mode, one `Can't keep up`). `data get block` answered with block data at 59 of the 67 exhibit positions, where the source answered at 61 (six of the positions are not block entities in 26.3: the two bed halves, a flower pot, a note block, a cauldron, a piston). The two missing are the test block (air, WQ6) and the comparator, which had dropped off in the source before the world was saved and so was never converted. 4 paintings, 5 item frames and 1 glow item frame were there (WQ5). After a save, the 96 chunks the server had loaded were at data version 5023 with height maps and light, the other 633 were as Chunker wrote them, and all 168 block names counted the same as before (`results/open-263.json`, `results/open-264-upgrade.txt`).

**26.4-snapshot-7 (go with a change).** There is no `JAVA_26_4` format, so nothing is ever written as 26.4. A 26.4-snapshot-7 world is read with the 26.3 reader, and three things go wrong:

1. **Unfinished chunks are taken for finished ones.** 26.4-snapshot-7 writes a chunk's status under the key `status`; Chunker reads `Status`. Every chunk the server had only started (2,840 of the exhibit world's 3,667) was converted as if it were finished, so the result has half-made land around the real world: 3,667 chunks out, where 827 were right.
2. **Biomes are read wrongly.** 26.4-snapshot-7 keeps a section's biomes **one entry a block** (4,096 a section; a two-biome section has 64 longs of data), where 26.3 keeps one a 4 by 4 by 4 cell (64 a section). Chunker reads the start of that data as if it were the 64 cells. Sections with one biome are right; every section with more than one (3,369 in the exhibit world's finished chunks) gets a wrong pattern. The totals moved by 0.4 % (desert) to 27 % (lush caves).
3. **The 25 blocks 26.3 does not have become air**, each named once in the log: `Missing block mapping for {id:"minecraft:snow_bricks"}`.

**The change.** For a 26.4 source MSM works on its copy before Chunker sees it:

- it forgets the unfinished chunks (`scratch/prune-unfinished.ts` zeroes their entries in the region headers of the copy; with that, 827 chunks go in and 827 come out, 167 of 193 block names with the same count, the 25 new blocks lost and `cave_air` as above);
- it names the 25 blocks in the report, or maps them to a near block with `-m` (measured: `minecraft:snow_bricks` mapped to `minecraft:quartz_bricks` came out as 1 quartz bricks block and left the log, `results/m-264-java263.json`; the file's form is under WQ7);
- it says in the report that biome borders are approximate.

Block entities, the player and the map came through from 26.4 as from 26.3 (99 of 100 block entities, the same player and map facts).

**To 26.4** (from Bedrock or from an older Java): `JAVA_26_3`, then the 26.4 server's own upgrade of the result. Measured: the 26.4-snapshot-7 server opened the same result (26.3 to Bedrock and back) in 12.8 s with no line about the world in its log, and answered at the same 59 exhibit positions, with the same paintings and frames (`results/open-264.json`).

**But 26.4-snapshot-7 re-makes the biomes of every older chunk, and that is the game's doing, not Chunker's.** At its first start the server rewrote all 729 Overworld chunks at data version 5127. The 179 it had loaded were finished again, with biomes one entry a block. The other 550 were saved with `status: minecraft:noise_biomes` and `retrogen: {statuses_to_rerun: ["minecraft:biomes"], target_status: "minecraft:full"}`: their blocks are in place (13,200 sections, 5,044 of them not all air), every section's biomes are one placeholder entry (`minecraft:plains`), and the game runs its biome step again when it next loads the chunk. It also started 278 new chunks around them. The 26.3 exhibit world itself, written by the 26.3 server, got the same treatment (592 chunks with the same `retrogen`; `results/open-264-control.json`), so this is the snapshot's own upgrade (`results/open-264-upgrade.txt`).

**`--forceUpgrade` does not finish it.** Started with `--forceUpgrade`, the 26.4-snapshot-7 server upgraded 827 chunks in 5 s ("World optimization finished after 5 seconds") and left 728 of the 729 Overworld chunks with the same `retrogen` tag and no biomes at all; each chunk gets its biomes when the game next loads it (`scratch/force-upgrade.ts`).

What it means for the converter: on the route to 26.4 the result's biomes are the ones the 26.4 game makes from the world's seed and generator (both carried in `level.dat`, Other findings 1), **not the ones Chunker carried**. For a Java world going forward that is what the game's own upgrade does anyway. For a Bedrock world, or any world whose biomes are not what its seed gives (a custom or edited world), the grass and water colours, the weather and the mob spawns of the result follow Java's biome map for that seed. The report says so for every run that ends on 26.4, and MSM's report does not compare biomes on that route.

**WL9 as measured:** "a 26.4 snapshot world goes back to 26.3 only as far as Chunker supports that snapshot" is true with the three faults above; with MSM's two fixes to the copy, what is lost is the 25 new blocks and exact biome borders.

## WQ3 Players, inventories, ender chests, the spawn point

**Go with a change.** Chunker converts **one** player, the "local player", and only when `level.dat` points at it.

- **Which player.** In the 26.x layout Chunker reads the file `players/data/<uuid>.dat` whose UUID is in `level.dat`'s `singleplayer_uuid` (before 26.1: `level.dat`'s `Player`). A world from a dedicated server has no such entry: its players are files only, and **none is converted** (the 26.3 exhibit world: 1 player in, 0 out). `scratch/add-singleplayer.ts` wrote the bot's UUID into `singleplayer_uuid` of a copy; then the player was converted. What a world saved by the real single-player game holds there could not be seen (no client here): verify at implementation.
- **What is carried, Java to Bedrock** (`~local_player`): position (y plus 1.62, the eye height), rotation, motion, dimension, game mode, the whole inventory (10 of 10 stacks with their slots, enchantments, damage, a custom name, a shulker box with its contents, a written book, a potion), the four armour pieces (a trim and enchantments kept) and the off hand (a shield with its colour).
- **What is not:** the ender chest (2 stacks in, none out), the spawn point, experience, effects, health and hunger. The Bedrock player starts with defaults for those. **The filled map in the inventory loses its map number** (no `map_uuid` in Bedrock, no `minecraft:map_id` back in Java), so it is a map with no picture; the same map in a chest or an item frame keeps its number (WQ4).
- **Back to Java:** the player is `players/data/00000000-0000-0000-0000-000000000000.dat`, with `singleplayer_uuid` [0, 0, 0, 0] in `level.dat`, holding only `Pos`, `Rotation`, `Motion`, `Dimension`, `playerGameType`, `Inventory` and `equipment`. Position, dimension, game mode, the 10 stacks, armour and off hand are the same as the source's. To `JAVA_1_21_11` and `JAVA_1_20_1` the player is `level.dat`'s `Player`.
- **What it means for MSM.** The report counts player files in the source and says how many were carried (at most one). For a server world the dialog can ask which player is "you" and write that UUID into the copy's `level.dat`; that is a small decision for the orchestrator, not a blocker. Whether the game gives the all-zero player to whoever opens the world in single-player needs a real client: verify at implementation (it goes on B1149's check list).

## WQ4 Maps

**Go with a change.** The map's picture is carried both ways; its scale is not.

- **Java to Bedrock:** `data/minecraft/maps/0.dat` (16,384 colours, 15,875 of them set, 29 distinct) becomes the key `map_0` with a 65,536-byte picture (128 by 128, four bytes a pixel). The map items in the chest and in the item frame still name map 0 (`map_uuid` "0"); the one in the player's inventory does not (WQ3).
- **Back to Java:** `data/minecraft/maps/0.dat` again, 16,384 colours with the same sum (310,530) and the same 29 distinct colours, the same centre and dimension.
- **The scale:** Chunker writes Bedrock `scale` 4 for the map, and it comes back to Java as `scale` 4 where the source had 0. A map that is not locked redraws itself at the new zoom as its holder walks, over the old picture. Java to Java (`JAVA_26_3`) keeps scale 0. The report says so; a later fix could set the scale back in the result (the source's value is known).
- **Also lost:** the item frames' marks on the map (`frames`).
- **Off:** `-c '{"mapConversion":false}'` leaves maps out: no map key, and the map items in the chest and the frame lose their number.

## WQ5 Entities

**No-go beyond paintings and item frames.** WL2 stands, and it is wider than the ADR thought.

- **Java to Bedrock:** of 324 Overworld entities (154 kinds), **4 paintings** reach Bedrock as entities (and 1 in the End). The 5 item frames and the glow item frame become Bedrock block entities (`ItemFrame`, `GlowItemFrame`), as Bedrock has them, with their items and rotation. Everything else is dropped: every mob, armour stands, minecarts, boats, displays, markers, dropped items, experience orbs.
- **Back to Java:** 10 Overworld entities: the 4 paintings, 5 item frames and 1 glow item frame, each with its variant, facing and item.
- **Java to Java drops them too.** 26.3 to `JAVA_26_3` (and so 26.4 to 26.3, D3's "backwards uses Chunker"): 324 entities in, **10 out**. Chunker's own model has paintings and item frames and nothing else, whichever format it writes. A world taken back a version loses its animals, villagers (and their trades), pets, armour stands and minecarts with chests.
- **The one exception:** `-f INPUT -k` (the same version out, original NBT kept) kept 330 of 335 entities and 100 of 100 block entities. It is no use for a conversion, since the output version is the input's.
- **The log** names each dropped kind once (`Missing entity mapping for VILLAGER`; 151 lines for the exhibit world) with no count. MSM's report has to count the source's entities by kind with its own reader, as D3 says.
- **The Nether painting** was not in the source (it was summoned before its wall existed), so the Nether shows 0 in and 0 out.

Carrying mobs stays reserve B1151, and it would be MSM's own work both ways (Bedrock's actor storage), not a Chunker setting.

## WQ6 Block entities

**Go.** 99 of the 100 block entities of the exhibit world came back at the same place after Java to Bedrock to Java, and the items inside were the same in 25 of 27 containers. The Bedrock result has 114 block entities, since Bedrock also makes them of beds, cauldrons, flower pots, note blocks, a piston's arm, the spore blossom and the six frames.

**The losses are Chunker's, not Bedrock's:** 26.3 straight to `JAVA_26_3` loses the same things as the round trip through Bedrock, except the two marked "Bedrock only" below.

| Kind | Carried | Lost or changed |
|---|---|---|
| Chest (single, double, trapped, copper), barrel | every stack with its slot, count and components; the name | the loot table's seed (the table's name is carried unless `lootTableConversion` is off) |
| Shulker boxes | contents, colour, nested items | |
| Signs, wall signs, hanging signs | both sides' four lines, the dye colour, glowing text, wax | texts come back as `{text: ...}` objects; `allow_op_features` is added |
| Banners | the base colour and every pattern | the banner's name (Bedrock only) |
| Lectern | the book and its pages | the open page goes back to 0 (Bedrock only) |
| Command blocks (impulse, chain, repeating) | the command, the name, `auto`, `TrackOutput`; the kind, facing and conditional state (block states) | `powered`, `SuccessCount`, `conditionMet`, `UpdateLastExecution`. Commands are copied as text and not translated, so a Java command in a Bedrock world does what Bedrock makes of it (D10) |
| Spawners | the mob (`SpawnData`), delays and ranges | `SpawnPotentials` (the weighted list) |
| Trial spawner, vault | the block and its state | the vault's key item. The exhibit's trial spawner had no settings of its own, so those were not measured |
| Bee nest | the block and its honey level (a block state) | **the bees inside** (2 in, 0 out) |
| Decorated pot | the four sherds and the item inside | |
| Furnace, blast furnace, smoker, brewing stand | the items, the fuel left and the time cooked so far | the recipes used (so the stored experience), the total cook time |
| Hopper, dispenser, dropper, crafter | the items | the hopper's cooldown, the crafter's `triggered` |
| Jukebox, campfire, chiseled bookshelf, shelf, suspicious sand | the disc, the food, the books, the items, the hidden item | small counters |
| Skulls | the kind and rotation (block states) | a player head's name |
| Beacon | the primary effect (the exhibit had no secondary one) | `Levels` (the game recounts it) |
| Structure block, jigsaw, end gateway, end portal, sculk blocks, conduit, bell, enchanting table, daylight detector | the block and its main data | the gateway's `ExactTeleport`, a sculk shrieker's warning level |
| Bed | (not a block entity in 26.3) the block and its colour | |
| `test_block` | nothing: the block becomes air and the log says `Missing block entity mapping for minecraft:test_block` | all of it |

**Items inside containers:** of 27 kinds of item in the big chest, two changed. A firework star's colour 16711680 came back as 11743532 (Bedrock only: Bedrock keeps a dye index, not a colour), a dyed leather item's colour came back as -65536 (the same red with an alpha byte), a crossbow lost its loaded arrow, and `custom_data` was dropped. Written books keep their pages, title and author.

**Off:** `-c '{"itemConversion":false}'` empties every container and the player's inventory; nothing recommends it.

## WQ7 Unknown blocks and a `-m` mapping

**Go with a change.** A `-m` mapping does what D3 wants, but three things are not as the ADR assumes: by default Chunker **keeps** unknown blocks instead of replacing them, a mapping is written **in the words of the output edition**, and the log **never names a replacement**.

The project world: a Fabric 26.3 server with `fixtures/sample-mod`'s content jar (exported by the golden test with a built `msm_runtime` 1.5.25 for 26.3 that was already on this machine; the runtime registered 31 blocks and 48 items with no errors). All 31 project blocks were placed, some with states (`maple_stairs[facing=east,half=top]`, `maple_log[axis=x]`, a double `ruby_bricks_slab`, `ruby_berries_crop[age=7]`), a box of 256 `ruby_bricks`, a chest holding project items (one inside a shulker box) and an item frame holding a ruby. `results/project-world-truth.json`, `results/wq7-project-world.json`, `results/wq7-states.txt`.

**What Chunker does with an unknown block.**

| The block | Setting | What happens | The log |
|---|---|---|---|
| A name with another namespace (`msm_sample_mod:ruby_bricks`) | default (`customIdentifiers` on) | **written into the result under its own name, with its Java state names**, in a Bedrock world too. Items the same (`msm_sample_mod:ruby` in the chest, the frame, the shulker box). Back in Java every project block and item is there again (257 of 257 `ruby_bricks`, the stairs still `facing=east,half=top`) | **nothing** |
| The same | `-c '{"customIdentifiers":false}'` | air; the items are removed from their containers | one line a kind: `Missing block mapping for {id:"msm_sample_mod:maple_log",properties:{axis:"x"}}`; items too, also worded "block mapping" (`Missing block mapping for msm_sample_mod:ruby[data=0]`) |
| A `minecraft:` name Chunker does not know (26.4's `minecraft:snow_bricks`) | either | air | `Missing block mapping for {id:"minecraft:snow_bricks"}` |
| A block the output edition has no form of (`test_block` to Bedrock) | either | air | `Missing block mapping for ChunkerBlockIdentifier{type=TEST_BLOCK, states=waterlogged=FALSE}` |

So a Java world with a mod's blocks, converted to Bedrock with no mapping, **silently** becomes a Bedrock world holding block names Bedrock has never heard of. What Bedrock shows for them was not seen (no Bedrock here; verify at implementation). It is kind to a round trip and wrong for a world someone will play on Bedrock. MSM must not leave it to the default.

**How a mapping file is written** (`MappingsFile` at the tag; `-m` takes the file or the JSON itself). The forms that were run, shown in one file:

```json
{
  "identifiers": [
    { "old_identifier": "msm_sample_mod:ruby_bricks", "new_identifier": "minecraft:bricks" },
    { "old_identifier": "msm_sample_mod:maple_stairs", "new_identifier": "minecraft:oak_stairs", "state_list": "*" },
    { "old_identifier": "msm_sample_mod:maple_log", "new_identifier": "minecraft:oak_log",
      "old_state_values": { "axis": "x" }, "new_state_values": { "pillar_axis": "x" } },
    { "old_identifier": "$custom_block", "new_identifier": "minecraft:glass" }
  ],
  "items": [
    { "old_identifier": "msm_sample_mod:ruby", "new_identifier": "minecraft:emerald" }
  ]
}
```

- `identifiers` are blocks, `items` are items. An item with no row of its own falls back to the block rows (the item `ruby_bricks` became `bricks` through the block row).
- **States.** With no `state_list` a row passes **no** states: the mapped block gets the output block's defaults (the east-facing upside-down stairs came out `facing=north,half=bottom`, the sideways log upright, the double slab a bottom slab). `"state_list": "*"` passes every state through by name. `old_state_values` and `new_state_values` choose and set states row by row. Named state lists and value types (`state_lists`, `types`) exist for renaming states in bulk; they were read, not run.
- **`$custom_block`** as the old name catches every block and item of another namespace that has no row of its own (35 project blocks became glass; so did the pickaxe in the chest, so a catch-all for blocks wants an `items` catch-all of its own).
- **The new name and its states are in the output edition's words.** Chunker hands them to the writer as they are.
  - To Java this is easy: `minecraft:oak_stairs` with `"*"` gave `oak_stairs[facing=east,half=top,shape=straight,waterlogged=false]`, `oak_log[axis=x]`, a double `brick_slab` and `wheat[age=7]`, all right.
  - To Bedrock the same file is **wrong**: it wrote `minecraft:bricks` (Bedrock's block is `brick_block`), `oak_log[axis=x,pillar_axis=y]` and stairs carrying both Java's and Bedrock's states. Written in Bedrock's words (`brick_block`; `weirdo_direction` 0 and `upside_down_bit` true; `pillar_axis` x) it came out right, and converted back to Java as `bricks`, `oak_stairs[facing=east,half=top]` and `oak_log[axis=x]`.
- A mapping also works on a `minecraft:` name Chunker does not know: `minecraft:snow_bricks` to `minecraft:quartz_bricks` on the 26.4 world (WQ2).

**Does the log name every replacement? No.** A run with a mapping logs nothing about it: not the rows used, not a count. Only blocks with no mapping and no pass-through are named, once a kind. The report's "became another block" lines come from MSM: it wrote the mapping, so it knows each row, and the counts come from the source's block counts by name.

**The change, for a world with project or mod blocks.**

1. **To a Java version:** one run with a mapping MSM writes in Java words: a row a project block (`"*"` when the stand-in has the same states, state rows otherwise), `items` rows for project items, and a `$custom_block` catch-all (blocks and items) to the stand-in for "a block from a mod MSM does not know", so nothing slips through under its own name.
2. **To Bedrock,** either
   - **two runs:** the same Java-words mapping to `JAVA_26_3` first, then that result to Bedrock. Measured: `brick_block`, `brick_double_slab`, `oak_log[pillar_axis=x]`, `oak_stairs[upside_down_bit=1,weirdo_direction=0]`, `wheat[growth=7]`, all right. It costs a second Chunker run and needs nothing MSM does not have in wave V1;
   - **or one run** with the rows in Bedrock's words, taken from B1143's measured table. That is faster and depends on B1143.

   Two runs is the safe default for B1142; the one-run form can replace it when B1143's tables exist. The orchestrator decides.
3. **A round trip that is meant to keep mod blocks** (Java to Bedrock for storage, then back) is the one case for the default. It is not what the dialog offers.

A block in its default state is stored as its bare name in these 26.3 worlds (`minecraft:chest`, `msm_sample_mod:maple_stairs` with no properties, beside the full form for other states), so a mapped default-state block gets the stand-in's default state: a stand-in must share the project block's defaults or have a row for them.

## WQ8 The `-c` converter settings and `-p` pruning

**Go: the defaults are right, and MSM says every setting itself.** All of this was run on the exhibit world to Bedrock (`results/wq8-settings.json`).

**`-c` takes a JSON object or a file** with these keys (from `CLI.java` at the tag; a key left out keeps its default):

| Key | Default | Measured | For MSM |
|---|---|---|---|
| `mapConversion` | on | off: no map keys, map items lose their number | leave on |
| `lootTableConversion` | on | off: the 19 chests that still had a loot table (the exhibit's and 18 the land generated) come out with no table, so they stay empty | leave on |
| `itemConversion` | on | off: every container and the player's inventory come out empty | leave on |
| `blockConnections` | on | off: no difference in this world's counts (it is the pass that fixes fences, walls and the like against their neighbours) | leave on |
| `enableCompact` | on | off: the Bedrock result is one 35 MB write-ahead log instead of a 4 MB table file; it reads the same (827 chunks, 114 block entities) | leave on; the compaction is the quiet stretch near the end of the progress (WQ11) |
| `discardEmptyChunks` | off | on: the same 827 chunks here, but all-air sub-chunks are not written (48.7 million air blocks counted become 4.5 million) | leave off: the report's air count would no longer match |
| `preventYBiomeBlending` | off | not measured (it matters for worlds from before 1.18) | leave off |
| `customIdentifiers` | on | see WQ7 | see WQ7 |

**`-p` takes** `{"configs": {"<dimension id>": {"include": true|false, "regions": [{"minChunkX": 0, "minChunkZ": 0, "maxChunkX": 3, "maxChunkZ": 7}]}}}`, keyed by the dimension's id (`minecraft:overworld`). Measured: `include: true` with one region of 4 by 8 chunks kept 32 Overworld chunks and left the Nether and the End whole (49 each); `include: false` with the same region kept 697 of 729. A dimension that is not named is not pruned. **MSM does not need it in this batch**: Chunker already leaves out unfinished chunks on its own (see below), which is the "unexplored chunks" case the question asks about. It is the right tool for a later "only this part of the world".

**Unfinished chunks.** Chunker converts a Java chunk unless its status is one of `empty`, `structure_starts`, `structure_references`, `biomes`, `noise`, `surface`, `carvers`, `liquid_carvers` or `terrain` (with or without `minecraft:`). The 26.3 exhibit world has 3,667 chunks on disk and 827 are converted. **MSM's report must count the source's chunks by the same rule**, or it will say that three quarters of the world went missing. (26.4-snapshot-7 breaks this, see WQ2.)

**Settings found in the world folder.** When a parameter is not given, Chunker loads `block_mappings.chunker.json`, `world_settings.chunker.json`, `pruning.chunker.json`, `converter_settings.chunker.json`, `dimension_mappings.chunker.json`, `biome_mappings.chunker.json` and `custom_dimensions.chunker.json` **from the input folder** if they are there (its web app's export puts them there). A stranger's world could carry one. MSM removes every `*.chunker.json` from its copy before the run, so a run does only what MSM asked.

**A bad setting** (`-c` with broken JSON) ends in 1.6 s with `Failed to parse converter settings.`, a stack trace and exit status 1, before anything is written.

**The source is not written.** A hash of every file of the source folder (but `session.lock`) was the same before and after a run, for the exhibit world, the 100 MB world and the 1 GB world (`results/runs.json`, `sourceUnchanged`). MSM still converts from a copy, as D3 says.

## WQ11 Time, memory and progress

**Go with a change.** Chunker is fast enough and its memory follows the heap it is given. MSM has to give it that heap, treat the progress figure with care, and clean up after a run that did not finish.

Every run here is one run on a 4-core, 16 GB Linux machine shared with other work (load 5 to 11), so the times vary by a quarter from run to run. This is not the CI machine; B1148 measures there. Time is wall clock; memory is the process's high-water mark (`VmHWM`). Java's default heap is a quarter of the RAM: 4 GB here, 2 GB on an 8 GB computer.

| World | Run | Heap | Time | Peak memory | Output |
|---|---|---|---|---|---|
| Exhibit world, 18 MB, 827 finished chunks | either way | default | 3.5 to 11 s | 430 to 990 MB | 4 to 7 MB |
| 100 MB (110 MB on disk; 15,300 chunks, 10,500 finished) | to Bedrock | default (4 GB) | 36.9, 45.1, 46.6 s | 1,703 to 1,743 MB | 58 MB |
| | to Bedrock | `-Xmx2g` | 36.8 s | 1,496 MB | 58 MB |
| | to Bedrock | `-Xmx1g` | 28.4 s | 1,194 MB | 58 MB |
| | to Bedrock | `-Xmx512m` | **fails** after 27.4 s, exit 1 | 641 MB | 337 MB left behind |
| | back to Java | default | 24.9 s | 1,310 MB | 92 MB |
| 1 GB (1,008 MB; 119,108 chunks, 105,348 finished) | to Bedrock | default (4 GB) | **473.8 s** (7 min 54 s) | **3,103 MB** | 594 MB |
| | to Bedrock | `-Xmx2g` | 759.6 s (other measurements were running beside it; not a fair time) | 2,274 MB | done |
| | to Bedrock | `-Xmx1g` | **fails**: the first `OutOfMemoryError` at 256.9 s, exit 1 at 289.9 s | 1,185 MB | `level.dat` and a half-written `db/` |
| | back to Java | default | **210.1 s** (3 min 30 s) | **2,668 MB** | 942 MB |

- **Speed.** About 220 to 285 finished chunks a second to Bedrock and 420 to 500 a second to Java, so the time grows with the world: a 1 GB world is 8 minutes one way and 3.5 the other on this machine.
- **Memory.** Chunker uses what the heap allows, and the peak is at most the heap plus about 130 to 230 MB. A heap that is too small does not slow it down first: it fails late (after 4 minutes of an 8-minute run), with `java.lang.OutOfMemoryError: Java heap space`, `Failed with exception` and exit status 1.
  - **MSM sets `-Xmx` itself**, so a run does not depend on how much RAM Java sees. Measured: 1 GB is enough for 100 MB and not for 1 GB; 2 GB is enough for 1 GB; 512 MB is not enough for 100 MB.
  - A rule that fits the measurements: 2 GB up to 1 GB of world, 4 GB above it when the computer has it, and a plain sentence before the run when it does not ("This world may be too large to convert on this computer"). The numbers are facts for B1140; the size above which 2 GB fails was not found (verify at implementation with a larger world).
- **Progress can be read**: lines that are only a figure and a percent sign (`62.40%`), each ended by a line feed, 200 to 275 lines for 100 MB and 1,755 to 2,431 for 1 GB. The figure is not time:
  - **To Bedrock** it jumps to about 62 % in the first second (reading is counted before it is done), reaches 70 % at 21 s, 80 % at 163 s and 90 % at 260 s on the 1 GB world. Then Chunker prints `Compacting world, this may take a while...` and **nothing for 214 s** (45 % of the run) until `Finished compacting world.` and 100 %. On 100 MB the quiet stretch is 15.8 s of 36.9 s.
  - **To Java** nothing passes 10 % for the first 26 to 28 s (the longest gap, 25.7 s), then it climbs steadily to 70 % at 207 s and jumps to 100 % at 209.8 s.
  - So B1142 shows the figure as Chunker gives it, names the compacting step when its line appears, and keeps a sign that work goes on. A "time left" from the figure would be wrong.
- **Cancel.** A terminated process exits with 143 (Linux) and leaves its output behind: to Bedrock at 2 s, `level.dat` and a `db/` with one log file; at 85 % of the 100 MB world, 439 MB (more than the finished world's 58 MB, since nothing is compacted yet); to Java at 50 % of the 1 GB world, 556 MB in 93 files. A failed run leaves the same kind of folder. **MSM deletes the output folder of any run that did not end with exit status 0**, and never treats a folder with a `level.dat` as a finished world without that status.
- **Disk.** While it writes a Bedrock world Chunker needs several times the result's size (439 MB on the way to 58 MB), so D8's "three times the world's size free" is about right for a Bedrock result and generous for a Java one (a Java result is about the source's size).
- **MSM's own part.** A copy of the 1 GB world took 1.2 s and a hash of every file 1.1 s here (the files were in the disk cache; a cold disk is slower). The report's counting is the large part: WQ12.

Evidence: `results/runs.json`, `results/big*.stamps.json` (the second at which each tenth was reached, the longest gap, the lines that are not progress), `results/logs/big*.txt`.

## WQ12 How far the report can compare every chunk

**Go with a change.** MSM can count every chunk of both worlds for a 1 GB world in well under Chunker's own time, but not with the chunk reader as it is: the counter must skip what it does not count.

| World | Side | Full count (every tag built) | Skipping count | Chunker's own run |
|---|---|---|---|---|
| 100 MB, 10,500 finished chunks | Java source | 14.4 s | **3.1 s** | 37 to 47 s to Bedrock |
| | Bedrock result | 9.5 s | | |
| | Java result of the way back | 51.5 s | **5.0 s** | 24.9 s |
| 1 GB, 105,348 finished chunks | Java source | 172.6 s | **33.7 s** | 473.8 s to Bedrock |
| | Bedrock result | 143.3 s | | |
| | Java result of the way back | 583.2 s | **43.1 s** | 210.1 s |

- **The full count** (`scratch/count-java.ts`) inflates each chunk and builds every tag with deepslate's NBT reader, as `@msm/interop`'s `world/` reads a chunk today. Building the tags is the cost, not reading or inflating: for the 1 GB source, 1.3 s to read the files, 15.4 s to inflate them and 133 s to build the tags (`results/wq12-phases-*.json`). A Java result is worse than a source, because each of its sections carries two zero-filled light arrays: the 1 GB result inflates to 15.8 GB where its source is 4.6 GB, and counting it took longer than Chunker took to write it.
- **The skipping count** (`scratch/count-fast.ts`, 190 lines, no dependency but zlib) walks the NBT bytes once and reads only the status, each section's block and biome palettes and data, and the block entities' ids; everything else is stepped over by its length. It gave **the same numbers as the full count** for all four worlds (every block name, biome and block entity id; `results/wq12-counting.json`) and is 5 to 13 times as fast: 3,500 chunks a second on a source and 2,400 on a result, one thread.
- **The Bedrock side** was counted with the jar's own LevelDB library and a script (735 chunks a second); B1139 measured its TypeScript reader at about 690 chunks a second. With the skipping count on the Java side, the Bedrock side is the larger part of the report's time.
- **Against D8's "at most a third of the run".** Both Chunker's time and the counting grow with the number of chunks, so the share is the same at any size and no size limit comes out of it. With the skipping count: Java to Bedrock, 34 s for the source and 143 s for the result against 474 s (37 %); Bedrock to Java, 143 s and 43 s against 210 s (89 %). **The source can be counted while Chunker runs** (both only read the copy), and then MSM's added time is the result's count alone: 30 % one way and 21 % the other. With the full count neither way comes near (67 % and 3.5 times).
- **The limit and the sample.** Every chunk on both sides up to **100,000 finished chunks a side** (about 1 GB of Java world, the largest size measured here: about 40 s for a Java side and about two and a half minutes for a Bedrock side on this machine). Above that, blocks, biomes and block entities are compared over **100,000 chunk positions** taken from the source's list by a fixed rule (for example every k-th finished chunk in sorted order) and read at the same positions on the other side, and the report says "compared over 100,000 of N chunks". Whatever the size, the chunk counts cover the whole world (a chunk's status is found by a byte scan of the inflated data in 0.6 s for 105,348 chunks, agreeing exactly with the parsed status; a Bedrock chunk is counted from its keys), and so do entities, players and maps, which are small. The number 100,000 is a fact for B1140, to be moved once B1144's own counter is measured on the CI machine (verify at implementation).
- **What the counts showed on the large worlds** (natural land, no exhibits), Java to Bedrock and back: 346 of 350 block names with the same count on 100 MB and 464 of 470 on 1 GB (`cave_air` to `air`, the `cave_vines` pair, and 2 blocks between `kelp` and `kelp_plant`); every biome count the same but `plains` on 1 GB, which gained 1,920 cells because the result has 30 all-air sections the source's chunks did not have; every block entity with a real id came back (the 93 and 202 that did not are the game's own `DUMMY` stand-ins).

B1144 therefore starts with the counter: a skipping reader in `@msm/interop` beside the one that builds tags, checked against it on the fixtures.

## WQ15 Bedrock Dedicated Server in CI

**No-go for CI. The Bedrock side is checked by MSM's own reader in CI and by the user on a real Bedrock.** Nothing was downloaded; this is from the public pages (read on 2026-12-09), which are not copied here.

- **The licence gate.** The download page (`minecraft.net/en-us/download/server/bedrock`) gives the file only after a box is ticked: "I agree to the Minecraft End User License Agreement and Privacy Policy". There is no file to accept it in, as the Java server has with `eula.txt`.
- **What the agreement says.** The Minecraft EULA allows installing "the server version of Minecraft: Java Edition" to "host online play", says "you must not distribute anything we've made", and says tools may be developed "as long as they do not seem official". It does not name Bedrock Dedicated Server, and nothing in it or on the download page speaks of automated checks, CI, or fetching the file by script. That is not a clear permission, and the plan asks for a clear one.
- **The download itself.** The page builds its links by script: the page as served holds no address of the server file, so there is no stable, versioned address on it to pin by hash the way the Java server's manifest gives one. A pin would be an address guessed from the pattern (verify at implementation), which breaks the "by tag, hash checked" rule in spirit.
- **Running it headless** would be possible: Microsoft's own instructions are to unzip it on Ubuntu (22.04 or later per the download page) and start `LD_LIBRARY_PATH=. ./bedrock_server` from a terminal; it has a console (`stop` shuts it down) and no window. So the obstacle is the licence and the pin, not the machine.
- **The version.** It would also have to be the paired version or newer (1.26.60, WQ2), and the page offers only the current release.

**Recommendation.**

1. CI checks a Bedrock result with **B1141's reader** against the counts in this spike (the reader and `DumpDb.java` here can be compared on the same world once in B1148).
2. The user's check list (B1149's `convert-a-world-check.md`) has the real-game step: open the converted world on a Bedrock device.
3. If the user later wants a real Bedrock in the loop, it is a manual tool a person runs after accepting the agreement themselves (a `tools/` script that takes the path of a server they downloaded), never a CI download. That is a decision for the user, not for this batch.

## Other findings

Things the runs showed that no question asked about. Each is a line for the report (D6) or a correction to D3.

1. **`level.dat` and the world's side files.** Carried each way: the name, the seed and the generator (written out in full in `world_gen_settings.dat`), the world spawn, the game mode, the difficulty, the time of day, the weather, the world border, and **22 of the source's 58 game rules** (the ones both editions have). Not carried: the scoreboard, boss bars, scheduled functions and stopwatches, force-loaded chunks, raids, the End's dragon fight state, advancements and statistics, `level.dat`'s data pack list, and **the `datapacks/` folder**. A game made with MSM's games kinds (a data pack, objectives, teams) does not survive a conversion as a game, in either direction. For Java to Java MSM could copy `datapacks/` across itself; that is a decision, not a fix made here.
2. **Structures are forgotten.** A Java result has no structure starts or references (the exhibit world's source knew of 4 mineshafts, a desert village and 3 Nether fossils; the result knows of none), and a Bedrock result has no structure records. The buildings are there as blocks. What the game does because it knows a structure is there is gone: the mobs a fortress, monument, outpost or hut spawns, `locate` of an already generated one, treasure maps and eyes of ender pointing at one, a village's cats. New chunks still generate structures, because the seed is carried.
3. **Light and height maps** are rebuilt by the game when a chunk loads (WQ2), so the first visit of a converted Java world is slower than a normal load, and MSM's own readers must not expect `Heightmaps` in a result.
4. **Chunks keep nothing but blocks, biomes and block entities:** no pending block or fluid ticks (water that was mid-flow stops until something touches it), no `InhabitedTime` (regional difficulty starts again), no points of interest files (the game rebuilds them; villagers were dropped anyway).
5. **The entity log is per kind, not per entity.** `Missing entity mapping for COW` appears once however many cows there were, and in no fixed order (the conversion is threaded). The same holds for `Missing block mapping` and `Missing block entity mapping`. The log tells the report **which** kinds had no mapping; the **counts** must come from MSM's readers.
6. **Reading a Java result is slower than reading a source.** A result chunk carries 24 sections with two zero-filled light arrays each: 113 MB of NBT for the 729 Overworld chunks, where the source's 2,209 chunks are 35 MB. B1144's counter should skip the light arrays instead of parsing them (WQ12).
7. **A comparator was not tested.** The exhibit world's comparator dropped off before the world was saved, so no run converted one. The large worlds' natural block entities (8 comparators among them on 100 MB) all came back by id (WQ12).
8. **26.4-snapshot-7 re-makes an older world's biomes** when it opens it (WQ2, "To 26.4"): every chunk below its data version is rewritten at start with a `retrogen` tag and placeholder biomes, and gets new biomes from the generator when it is next loaded. That is a version fact for `packages/targets` (the upgrade route's facts), and it touches every feature that hands a 26.3 world to a 26.4 game, not only this one.
9. **26.x palettes have three spellings.** A palette entry is a plain string in a list of strings, a compound `{"": "<name>"}` in a mixed list (the 26.3 server writes default states so), or a compound with `id` and `properties` (Chunker's results, and the server's entries with states). `@msm/interop`'s `blockStateString` reads all three; a new counter must too (`scratch/count-fast.ts` does).
10. **26.4-snapshot-7's biome storage** (one entry a block, WQ2) is a version fact for `packages/targets`, and matters to any reader of 26.4 chunks, not only to this feature. `@msm/interop`'s `world/` does not read biomes today, so nothing is wrong yet.

## What this changes in each brief

- **ADR 0146 (the fold).**
  - The paired Bedrock version is **1.26.60**, not 1.26.70; Chunker's newest Java is **26.3**, and there is no 26.4 format (Context, D3, D4, WL9).
  - D3 "Chunker's part": players are **one local player, inventory and armour only** (WQ3); maps are carried without their scale (WQ4); game rules are the shared ones (22 of 58); the data pack folder, scoreboard and structure data are not carried (Other findings 1 and 2).
  - D3 "Java between versions, backwards uses Chunker": true, and it **drops every entity but paintings and item frames** (WQ5) and everything in Other findings 1, 2 and 4. The dialog should say so before a backwards run, not only in the report.
  - D3 "the copy": the copy is also where MSM (a) removes `*.chunker.json`, (b) for a 26.4 source forgets unfinished chunks, (c) for a server world may write the chosen player's UUID into `level.dat` (WQ3, the orchestrator's call).
  - New limits to list beside WL1 to WL10: the local player only; no ender chest, spawn point, levels or effects; bees in hives, a vault's key, a spawner's weighted list, a loaded crossbow; data packs and scoreboards; structure knowledge; 26.4 biome borders approximate; the 25 blocks of 26.4 going back to 26.3.
  - WL2 stands (mobs are not carried); reserve B1151 would be MSM's own work in both directions.
- **B1140 (facts, plugin API 1.45.0).** The table "The facts B1140 needs" above. `ConversionFacts` also wants: the list of chunk statuses Chunker skips (WQ8); the chunk status key and the biome storage of the target (`Status` and cells on 26.3, `status` and blocks on 26.4-snapshot-7); for 26.4 the route `JAVA_26_3` then the game's upgrade, and the 25 blocks with no 26.3 form (already derivable from the two targets' block facts); the console patterns (first line, progress, the three `Missing ...` forms, the last line, exit statuses). The SHA-256 is the measured one, with the release page's digest to be read once (verify at implementation). Also: the heap figures and the every-chunk limit of the facts table, and for 26.4 the fact that the game's upgrade re-makes biomes (WQ2).
- **B1141 (the Bedrock reader).** Fixtures "by B1138's method" means: a world made by the server, converted by the pinned jar, read by `DumpDb.java` for the expected counts (`results/a263sp-bedrock.json`: 827 chunks, 114 block entities, 5 entities, 1 player, 1 map). Item frames are block entities in Bedrock (`ItemFrame`, `GlowItemFrame`); the player is `~local_player`; a map is `map_<id>`. With `enableCompact` off a result is a log file only, so the reader's log-file path is worth a fixture.
- **B1142 (the runner).**
  - Arguments: `-i`, `-o`, `-f`, and always `-c` with every key spelt out (WQ8) and `-m` when there is a mapping (WQ7); never rely on files in the input folder, and delete `*.chunker.json` from the copy.
  - Java: clear `JAVA_TOOL_OPTIONS` and `_JAVA_OPTIONS` for the child (their "Picked up ..." lines land in the output), accept the four `WARNING:` lines of Java 25, and set `-Xmx` (WQ11).
  - Progress: lines matching `^\d+\.\d\d%$`; the figure is not even over time (WQ11), so show it as it is and keep an "it is still working" sign for the quiet stretches.
  - Cancel: kill the process, then delete the output folder; a stopped run leaves `level.dat` and a half-written `db/` behind (WQ11) and exits 143 on Linux.
  - Failure: any non-zero exit; keep the last lines of the output for the report (`Failed with exception`, `java.lang.OutOfMemoryError: Java heap space`).
  - `upgradeWithServer`: also the second step of "to 26.4" (WQ2). On 26.4-snapshot-7 neither a plain start nor `--forceUpgrade` finishes the chunks: they are rewritten at the new data version and wait for their biomes (`retrogen`) until the game loads them. So the runner's upgrade step is quick (5 s for 827 chunks) and its result is a world whose biomes the game still has to make.
  - `copyWorld`: the 26.4 fix (forget unfinished chunks) belongs here; `scratch/prune-unfinished.ts` is the method.
- **B1143 (measured block tables).** The method works: an every-state Java world through the pinned jar and back gives per-state answers, and the log names each kind with no Bedrock form. Expect a few one-to-many cases like `cave_vines` (the tip and the body) and `cave_air` to `air`. Run it from a 26.3 world; a 26.4 world's 25 extra blocks have no Bedrock form in this release.
- **B1144 (the report).**
  - Count the source's chunks by Chunker's rule (WQ8), per dimension.
  - Blocks by name on both sides, with `cave_air` counted as air.
  - Entities: by kind from the source; say what was carried (paintings, item frames) and list the rest as left out, for Java to Java as well.
  - Players: files in the source, at most one carried, and what it lost.
  - Maps: carried, with the scale note.
  - Fixed lines for Other findings 1 to 4 when they apply (a `datapacks/` folder, a scoreboard, structure starts in the source).
  - The log gives kinds only (Other findings 5).
  - The counter comes first: a skipping reader beside `@msm/interop`'s tag-building one, checked against it (`scratch/count-fast.ts` is the method; WQ12). Without it the report costs more time than the conversion.
  - The sampling rule: every chunk up to 100,000 finished chunks a side, 100,000 chunk positions above it (WQ12).
  - A result opened by 26.4: a fixed line that the game re-makes the biomes (WQ2), and no biome comparison on that route.
- **B1145 (the main service).** The plan step should refuse or warn before the run: a 26.4 source (what is approximate), a server world (which player), a world with a data pack. Memory: the child's `-Xmx` from WQ11 (2 GB up to 1 GB of world, more above it when the computer has it, a warning when it does not). The source is counted while Chunker runs, the result after it (WQ12). The free-space check as D8 says (a Bedrock result is about half the Java source's size; a Java result about the same).
- **B1146 (the dialog).** **To** offers Bedrock 1.26.60 (and the older ones from the facts) and Java versions down to 1.8.8; "Java 26.4" as a target is the two-step route and can be offered as one choice, with its sentence that the game re-makes the biomes there (WQ2). A backwards Java run needs its "mobs are left behind" sentence on the dialog.
- **B1148 (parity fixtures and CI).** The exhibit list and `make-world.ts` are the starting point; the bot (`bot.ts`) is how a real player and a real map get into a server world without a client. Floors to pin from this spike: finished chunks 100 %, block names 165 of 170 with the five named exceptions, biomes 100 % on 26.3, block entities 99 of 100, entities exactly the paintings and frames, the local player's inventory 10 of 10. No Bedrock Dedicated Server in CI (WQ15). The Chunker jar is cached by its hash; a run of the exhibit world each way is under 20 s.
- **B1149 (e2e, guide, check list).** The guide's limits follow the list above. The check list gains: open a converted world on a real Bedrock; open a back-converted world in single-player and see that the player has the inventory (the all-zero player file, WQ3); hold a carried map and watch whether it redraws (WQ4).

## Whether D2 stands

**Yes: Chunker, run by MSM as a child process from a pinned release jar, is the right engine, and nothing measured here calls for a converter of MSM's own.** The fallback in D2 (no release jar, a licence change, a crash on MSM's targets) did not happen: the jar is there under MIT, it is what the tag's source builds, it runs on Java 17 to 25, it never wrote to the source, and on a 26.3 world it carried every finished chunk, 165 of 170 block names, every biome and 99 of 100 block entities to Bedrock and back.

What D2 and D3 must say differently after this spike:

1. **The versions.** Bedrock **1.26.60**, Java **26.3**. A 26.4 world is a source with three known faults and two fixes in MSM's copy; 26.4 as a result is `JAVA_26_3` plus the game's own upgrade, which re-makes the biomes from the seed (WQ2).
2. **The pin.** The hash in the facts is measured on the asset, and the release page's digest is read once before B1140 lands (WQ1). The download follows a redirect to another host, so the downloader and any network allowlist must allow `release-assets.githubusercontent.com` as well as `github.com`.
3. **Chunker is a blocks converter.** It carries land, biomes, block entities, the local player's inventory, maps, paintings and item frames. It does not carry mobs or any other entity, in any direction, Java to Java included; nor the ender chest, the spawn point, data packs, scoreboards or structure knowledge. D3's "backwards uses Chunker" is still the only way back, so the dialog has to say what a backwards run leaves behind before it starts.
4. **MSM controls the run.** Every setting is passed on the command line, settings files in the world folder are removed from the copy, the child gets a fixed `-Xmx`, and a cancelled run's output is deleted by MSM (WQ8, WQ11).
5. **The log is not the report.** It names kinds, once each, with no counts. The report's numbers come from MSM's readers on both sides (WQ12).

## Not done, and not seen

- **A real Bedrock game or server opened no result** (WQ15). Every Bedrock fact here is from reading Chunker's output with its own LevelDB library.
- **No real client.** What `level.dat` holds for a single-player 26.x world (`singleplayer_uuid`), and whether the game hands the all-zero player file to whoever opens a back-converted world, are unverified (WQ3). So is how a carried map behaves in the hand (WQ4).
- **The release page's digest** (WQ1).
- **Windows.** Every run was on Linux. The exit status of a killed process and the console's line ends on Windows are for B1142 to check (verify at implementation).
- **Java 17** itself was not on this machine; 21 and 25 were.
- **The CI machine.** WQ11's times are from a shared 4-core development machine, not from CI; B1148 measures there. A world larger than 1 GB was not run, so the size at which a 2 GB heap fails is not known.
- **A comparator with its signal** (Other findings 7).
- **What the 26.4 game makes of a Bedrock world's biomes** when it re-makes them (WQ2): no Bedrock-made world was a source here, and the worlds here have the biomes their seed gives, so the re-made biomes could not be told from the carried ones.
- **Bedrock to Java from a world Bedrock itself made.** Every Bedrock source here was Chunker's own output.
