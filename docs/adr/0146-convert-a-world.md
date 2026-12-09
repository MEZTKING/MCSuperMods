# ADR 0146: Convert a world: Java to Bedrock, Bedrock to Java, and between versions

Drafted by the orchestrator on 2026-12-09 at commit `e6e1710f` (1.5.28 in CI), from the user's request of 2026-12-08 (their words): "also make a world convertor from java to bedrock, bedrock to java, and more". The plan is `docs/PLAN-world-converter.md` (briefs B1138 to B1150, reserves B1151 to B1155). It follows [ADR 0145](0145-copy-a-building.md) (Copy a building) and shares its world readers and writer.

**Status: Proposed (2026-12-09).** The spikes B1138 and B1139 answered WQ1 to WQ16 on 2026-12-09 (`docs/reference/spikes/b1138/`, `b1139/`). **Amended from the spikes on 2026-12-09**: D1 to D9, the limits and the vetoable defaults, in the section "Amendment after the spikes (B1138 and B1139)" below (A1 to A12 and the answers WQ1 to WQ16). Where a decision's text and the amendment differ, the amendment wins; the Context's "26.4" and "1.26.70" for Chunker are corrected there (its newest are Java 26.3 and Bedrock 1.26.60). The vetoable defaults are listed at the end. The user's word of 2026-12-08 ("do all the recommended") stands for this batch's recommended answers too. **The user's answers of 2026-12-09** ("do all the recommended"): Chunker, downloaded on first use, rather than a converter of MSM's own (D2 stands, its vetoable default answered); the check on a real Bedrock device covers Bedrock on Windows and a phone, through a `.mcworld` file.

## Context

- **How the request is read** (the main session's reading, which the user can correct): a feature inside MSM, called **Convert a world**. Whole worlds both ways between Java and Bedrock: blocks and their states, biomes, block entities (chests, signs, banners and the rest), entities where possible, players and their inventories, maps, and `level.dat` to Bedrock's `level.dat` with its LevelDB chunks, and back. "And more": older Java worlds forward to MSM's targets where the game's own upgrade does not already do it; Java to Java between MSM's two targets; worlds to and from MSM structures (with Copy a building); and whether Bedrock's `.mcstructure`, `.mcworld` and `.mcpack` are worth taking. Every run backs up first, never changes the source world, and writes a report in plain words of what was converted, replaced (with the block used instead) or dropped. A parity fixture converts a set of worlds each way and back and measures it.
- **What MSM has:** Java save reading (`@msm/interop` `world/`, ADR 0087, widened by ADR 0145 D4 to boxes in all three dimensions and server world folders), the region writer of ADR 0145 D11, world backups (ADR 0102), the game locations and their `saves/` (ADR 0019), Java found for servers (`@msm/interop` `server/java.ts`, ADR 0133), downloads pinned by hash (the Paper server, ADR 0134 D7). Nothing reads or writes Bedrock data. MSM's targets are Java versions only (26.3 and 26.4-snapshot-7); version facts live only in `packages/targets`.
- **What exists outside MSM** (checked on 2026-12-09 from each project's public page; anything not confirmed is marked):
  - **Chunker** (Hive Games, `HiveGamesOSS/Chunker`): MIT licence ("The project is MIT licensed"); Java, run as a command-line jar (`java -jar chunker-cli-<version>.jar -i <in> -o <out> -f <EDITION_X_Y_Z>`, with optional block, biome and dimension mappings, world settings, pruning and converter settings as JSON) or its own Electron app; needs Java 17 or newer; converts Java 1.8.8 to 26.4 and Bedrock 1.12.0 to 1.26.70 both ways and between versions of each; its page says entities other than paintings and item frames, and structure data (villages, strongholds), do not convert or convert only in part; pre-built jars in its GitHub releases, regular releases (1.21.0 in October 2026 with Bedrock 1.26.60; 1.20.0 with "updated Java 26.3 support"). Whether 26.4's snapshots are read, whether players, inventories and maps carry, and what it logs about blocks it could not map: (verify at implementation).
  - **GeyserMC/mappings**: MIT ("licensed by GeyserMC under the MIT license"); Java to Bedrock mappings of blocks (`blocks.nbt`), items, biomes, particles, sounds, effects and more, for the one Java version Geyser supports at a time. Its direction is Java to Bedrock (Bedrock to Java would be its inverse, not always one to one) (verify at implementation).
  - **Amulet** (`Amulet-Core`, `PyMCTranslate`): Python; reads and writes both editions. Its licence is not stated on its repository page or on PyPI as fetched here; it is understood to be the "Amulet Team License", which limits commercial use (verify at implementation). MSM is MIT and does not take code or data under a licence it cannot confirm.
- **What MSM will not take:** Mojang assets or code of any kind; Bedrock's game files (resource and behaviour packs from an install); a block table from a project whose licence is not confirmed. Bedrock Dedicated Server is Mojang's software under its own licence and is not shipped, downloaded by MSM for users, or vendored; whether CI may download it for checks is WQ15.

## Decision

### D1. One feature: Convert a world

**Convert a world…** (File, the palette, Home's Play row, and the world list of Play's instance card) opens one dialog: **From** (a Java world in any game location, a Java world folder the user points at, a server world folder, a Bedrock world folder, or a `.mcworld` file), **To** (Bedrock, a Java version among MSM's targets, or an older supported Java version for a world going backwards), **Where** (a game location's `saves/`, Bedrock's worlds folder when MSM finds it on this computer, any folder, or a `.mcworld` file), and **Convert**. The source is never written. The result is a new world beside it, named `<world> (Bedrock)`, `<world> (Java 26.3)` and the like, and a report (D6).

### D2. The engine: Chunker, run by MSM, not a converter of our own

- MSM converts whole worlds by running **Chunker**'s command-line jar in a child process, with the Java MSM already finds for servers (17 or newer; ADR 0133's `findJava`), with progress read from its output and **Cancel** that stops the process and removes the half-made output.
- **Why not our own:** a whole-world converter both ways covers every block state, block entity, item, biome and the LevelDB chunk format of each Bedrock version, and must follow both editions every few weeks. Chunker does that under MIT, is maintained by a large server network that depends on it, and already covers MSM's 26.3 target. Writing our own would cost many batches and would trail it. Amulet's licence is not confirmed (Context). Geyser's mappings cover one Java version and one direction (Context).
- **Pinned by tag, downloaded on first use:** the jar is not in the installer. Each Java target's facts (D8) name the Chunker release tag, its jar's URL on GitHub's releases and its SHA-256; MSM downloads it the first time a conversion runs, checks the hash before keeping it, and caches it under `<cache>/chunker/<sha256>/`, the same pattern as the Paper server (ADR 0134 D7). A changed tag is a facts change, reviewed like any. `vendor/README.md`'s "by tag" rule is kept in spirit: the tag and hash are in the repository; the jar is not. About > Licences names Chunker and its MIT notice; the guide links to its project.
- **Fallback:** if the spike finds that Chunker cannot be run this way (no release jar, a licence change, a crash on MSM's targets), this ADR is amended at the fold; an own converter would then be its own plan, not part of this batch.

### D3. What converts, and how MSM adds to it

- **Chunker's part:** chunks (blocks, states, biomes, block entities), `level.dat` (name, seed, spawn, game rules, time, weather), paintings and item frames, and whatever WQ3 to WQ6 measure (players and inventories, maps, other entities) (after the spike).
- **MSM's part:**
  - **The backup and the copy:** before a run MSM zips the source (ADR 0102 D1's backup, here always on) and converts from a copy in a scratch folder, so neither the game nor Chunker can touch the original.
  - **Mappings for MSM's own blocks:** for a Java world that has MSM-made blocks (a project's namespace), the run passes Chunker a block mapping (its `-m` file) that turns each into the vanilla block the project names as its look, or else the nearest by colour (ADR 0145 D7's rule), and says so in the report. Other mods' blocks are named in the report with what replaced them (Chunker's behaviour for unknown blocks after the spike, WQ7).
  - **Java between versions:** forwards (an older Java world to a target) uses the **game's own upgrade**: the target's dedicated server started once on the copy with `--forceUpgrade` (and `--eraseCache`) through `@msm/interop` `server/`, so the result is what Minecraft itself makes. Backwards (26.4 to 26.3, or a target to an older Java version) uses Chunker, since the game cannot go back. Worlds older than Chunker's oldest Java (1.8.8) are refused (reserve B1154).
  - **Entities Chunker leaves out:** counted from the source and named in the report as dropped ("12 villagers, 40 cows, 3 armour stands were not carried"). Carrying them is reserve B1151.

### D4. Bedrock version facts: in `packages/targets`, paired with each Java target

MSM's targets stay Java versions. Each target gains `conversion` facts (plugin API **1.46.0**, since Copy a building's B1121 takes 1.45.0 (A9), `@experimental`, loaded on first use: `Target.loadConversionFacts?(): Promise<ConversionFacts>`), holding: the Chunker release (tag, URL, SHA-256, the Java it needs); the Chunker format names for this target (`JAVA_<x>_<y>` (verify at implementation for snapshots)) and for the **paired Bedrock version** (the newest Bedrock release Chunker supports at that tag, as `BEDROCK_<x>_<y>_<z>`), plus the older Bedrock and Java versions offered as **To**; the measured block tables of D7 for `.mcstructure`; the Bedrock world folder layout facts the readers need (`level.dat`'s header and storage version, the LevelDB key prefixes and sub-chunk versions MSM reads) (after the spike, WQ8 to WQ10). Bedrock facts that belong to a computer, not a version (where Bedrock keeps its worlds on Windows), live in `@msm/interop` beside the Java launcher folders (ADR 0019). No Bedrock version number appears outside `packages/targets` (`tools/check-deps` already fails a version literal; it learns the Bedrock pattern).

### D5. Reading Bedrock in MSM: read-only, for the report, the preview and structures

`@msm/interop` gains `bedrock/`: a read-only LevelDB reader (log and table files, Bedrock's raw zlib compression), little-endian NBT (through deepslate's NBT module if it reads little-endian, else a small reader of our own; WQ9), `level.dat` with its 8-byte header, sub-chunks (palettes, block storage) and 3D biomes, block entities and the entity keys, enough to (1) count what is in a world for the report, (2) show a Bedrock world's top-down map and a box in Try it's From my world (reserve B1155), and (3) read `.mcstructure` (D7). MSM never writes LevelDB itself; Bedrock worlds are written by Chunker. `.mcworld` is a zip of a world folder: MSM unpacks one as a source and packs one as an output.

### D6. The report: what was converted, replaced and dropped, in plain words

Every run writes `<output>/MSM conversion report.txt` (plain words, sorted) and shows it in the dialog: the source and result names and versions; the backup's name; counts of chunks, blocks, block entities, entities, players and maps in the source and in the result, read by MSM's own readers (Java `world/`, Bedrock `bedrock/`), by dimension; each block that became another block, with its count and what it became (from comparing both worlds' block counts by name, Chunker's log, and MSM's own mappings of D3); each thing dropped and why (entities, structure data, custom data such as a mod's own block entities, command blocks that changed meaning, D10's limits); and a line for each known difference that is not an error (redstone, D10). The report is honest about method: block counts are compared over every chunk for worlds up to the size WQ12 sets, and over a stated sample above it.

### D7. "And more": structures, `.mcstructure`, `.mcworld`, `.mcpack`

- **`.mcstructure`** (Bedrock's structure file; little-endian NBT, a Bedrock block palette): worth it, because it is how Bedrock builders share builds. Read in Copy a building's **From a file** and written by **Export this building…** (ADR 0145 D3, D12), through a Java to Bedrock block-state table and its inverse, **measured** per target by a tool (`tools/measure-bedrock-blocks/`) that writes a Java world with every block state of the target (ADR 0145's writer), converts it with the pinned Chunker, and reads the result with D5's reader; the inverse is checked by converting back. The tables are target facts (D4). Not copied from Geyser or anyone else.
- **`.mcworld`**: worth it and cheap (a zip); a source and an output (D5).
- **`.mcpack`** (a Bedrock resource or behaviour pack): not part of this batch. Turning a Java mod or pack into a Bedrock add-on is a different feature (textures, models, behaviours); it is written down as reserve B1153 and in ROADMAP "Post-1.0 Ideas", not built here.
- **Worlds to and from MSM structures:** Copy a building's **From one of my worlds** reads Java worlds; a Bedrock world box is reserve B1155 (D5's reader makes it small). **Put it in my world** stays Java (a Bedrock world gets a building through `.mcstructure` and Bedrock's own structure block, which the guide explains).

### D8. Where the work runs, and the cost

- **Main** runs everything (the download, the copy, Chunker's process, the server for `--forceUpgrade`, the readers for the report) in the worker of ADR 0145 D10 or a child process; the renderer has one lazy dialog chunk with the report view.
- **IPC:** one family `convertWorld:*` (`listSources`, `plan`, `start`, `progress`, `cancel`, `report`, `openResult`), paths checked as ADR 0145 D10's.
- **Budgets (replaced by A10: `app.asar` +500 KB, first paint under 5,620,000 bytes):** first paint at most **+800 bytes** for the batch (entry points only; ceiling **5,679,364**, after ADR 0145's 5,678,564); renderer total at most **+20 KB** (the converter's dialog and report); `app.asar` at most **+400 KB** (the Bedrock reader, the runner, the facts); the Chunker jar is downloaded, never in `app.asar` or the installer. Disk: a conversion needs about three times the world's size free (the backup, the copy, the result); MSM checks before starting.
- **Time:** whatever Chunker takes (WQ11 measures it); MSM's own part (backup, copy, report) at most a third of the run on the CI machine.

### D9. Checked on the game, both ways and back

`fixtures/world-converter-parity` (B1148): a set of Java worlds made by the target's server from fixed seeds and filled by the region writer with every block state, chests with items, signs with text, banners, frames, paintings, a player with an inventory and a map; each converted to Bedrock and back, and each Bedrock result converted to the older Java version and back where offered; measured per state, per block entity kind, per entity kind and for biomes, players and maps; the rates recorded in this ADR at the close and pinned as floors in CI (a drop fails). Whether a Bedrock server can open the results in CI is WQ15; otherwise the Bedrock side is checked by MSM's reader and by the user on a real device (`docs/guide/convert-a-world-check.md`).

### D10. What does not change, and the honest limits

Nothing about projects, targets as Java versions, exporters or Play changes. The guide and the dialog say plainly (limits WL1 to WL10 below) what does not carry.

## The spikes' questions (WQ1 to WQ16; B1138 and B1139)

B1138 (Chunker on MSM's targets; Java, no Gradle):

- **WQ1** The latest Chunker release: its tag, the CLI jar asset's name, size and a SHA-256 taken from the release, its licence file at that tag, and the Java it runs on (MSM's Java 25 included).
- **WQ2** Does it read and write 26.3 and 26.4-snapshot-7 worlds (format names), and which Bedrock version pairs with each?
- **WQ3** Players and inventories, ender chests, the player's spawn: carried each way?
- **WQ4** Maps (`data/map_<n>.dat` and Bedrock's map keys): carried?
- **WQ5** Entities: paintings and item frames carried; which others, measured on a world with one of every mob kind and armour stands.
- **WQ6** Block entities: chests, barrels, shulker boxes, signs (both sides), banners, lecterns with books, command blocks, spawners, beehives, decorated pots: carried and how.
- **WQ7** Unknown blocks (a modded namespace, an MSM block): what Chunker does and logs; how a `-m` block mapping is written; whether its log names every replacement.
- **WQ8** The `-c` converter settings and `-p` pruning: which are useful (for example dropping unexplored chunks) and their defaults.
- **WQ11** Time and memory for a 100 MB and a 1 GB Java world each way on the CI machine; whether progress can be read from its output.
- **WQ12** How far MSM's report can compare every chunk in reasonable time (the sample size above it).
- **WQ15** Can CI start Bedrock Dedicated Server on Linux to open a converted world (its licence for this use; downloads; headless), or is the Bedrock side checked only by MSM's reader and the user?

B1139 (Bedrock reading in MSM; no Gradle):

- **WQ9** Little-endian NBT through deepslate's NBT module, or a reader of our own; `level.dat`'s header.
- **WQ10** A read-only LevelDB reader in TypeScript: log and table files, Bedrock's raw zlib compression, the key layout of chunks, sub-chunks (versions 8 and 9), 3D biomes, block entities and entities (the key prefixes and the newer actor storage), measured on worlds Chunker writes; its size in `app.asar`.
- **WQ13** Where Bedrock keeps worlds on Windows today (the older `Packages\Microsoft.MinecraftUWP_...` folder and any newer one) (verify at implementation); MSM reads only what it finds there.
- **WQ14** `.mcworld` packing: the zip layout Bedrock accepts on import.
- **WQ16** `.mcstructure`'s layout (little-endian NBT, `block_indices`, `block_palette`, `block_position_data`, entities) and whether the measured table of D7 can be made from Chunker's output of an every-state world.

## Amendment after the spikes (B1138 and B1139)

2026-12-09, the orchestrator, at `4b2f109d`, from `docs/reference/spikes/b1138/README.md` (WQ1 to WQ8, WQ11, WQ12, WQ15: Chunker 1.21.0's release jar on worlds made by the 26.3 and 26.4-snapshot-7 servers, a Fabric 26.3 server with `fixtures/sample-mod`, and worlds of 100 MB and 1 GB) and `b1139/README.md` (WQ9, WQ10, WQ13, WQ14, WQ16: a throwaway LevelDB reader and sub-chunk decoder on five Bedrock versions of Chunker's output, and an every-state world). **D2 stands:** the jar is there under MIT, is what the tag's source builds, runs on Java 17 to 25, never wrote to its source, and carried every finished chunk, 165 of 170 block names, every biome and 99 of 100 block entities of a 26.3 world to Bedrock and back. WQ5 is a no-go beyond paintings and item frames and WQ15 a no-go for CI; every other answer is a go or a go with a change. A1 to A12 amend the decisions; the plan's briefs B1140 to B1150 are rewritten to match. Every number below is the spikes' and is on a shared 4-core Linux machine unless it says otherwise.

### A1. The versions and the pin (Context, D2, D4; WQ1, WQ2)

- **Chunker 1.21.0** is the pinned release: tag `1.21.0`, commit `50aaf6d82e8b68929279161b790d95fdddfe0a40`, asset `chunker-cli-1.21.0.jar`, 31,883,497 bytes, SHA-256 `63148e587f5ee5a2ca7ebae1079b235c82ae4d1eff8f7a8a8a3398332513dda6`, MIT ("Copyright (c) 2024 Hive Games"). The hash is **measured on the downloaded asset** (twice); the release page's own digest could not be read from the spike's machine and is read once before B1140 lands (verify at implementation). If they differ the pin is wrong and nothing else changes.
- Its newest Java is **26.3** (format `JAVA_26_3`, written at data version 5017, which the 26.3 game raises to 5023 on opening) and its newest Bedrock is **1.26.60** (format `BEDROCK_R26_60`). The Context's "26.4" and "1.26.70" are wrong for this release. **Both targets pair with Bedrock 1.26.60.** There is no 26.4 format (A2).
- The asset's address redirects to `release-assets.githubusercontent.com`: the downloader follows redirects, and any host allowlist in the app names that host beside `github.com`.
- Older versions offered as **To**, from the facts: Bedrock `BEDROCK_R12` to `BEDROCK_R21_130` and `BEDROCK_R26` to `BEDROCK_R26_50`; Java `JAVA_1_8_8` to `JAVA_1_21_11`, `JAVA_26_1`, `JAVA_26_1_1`, `JAVA_26_1_2`, `JAVA_26_2`.
- Java 25 prints four `WARNING:` lines from the LevelDB library (`sun.misc.Unsafe::invokeCleaner`); they are not a failure.
- About > Licences names Chunker with its MIT notice. The jar's bundled libraries' notices are not MSM's to carry, since MSM never ships the jar. The guide says that Chunker's README states it receives funding from Mojang Studios.

### A2. 26.4-snapshot-7: offered, through 26.3, with its limits said first (D1, D3; WQ2)

**Decision: Convert a world does not refuse 26.4. It goes through 26.3 both ways and says what that costs in the dialog before the run and in the report.** A refusal would leave MSM's own second target out of the feature, and the measured losses are small and can be named.

- **A 26.4 world as the source** (to Bedrock, to 26.3 or to an older Java). Chunker reads it as 26.3, with three faults. MSM answers each:
  1. *Unfinished chunks taken for finished ones* (26.4 writes the status under `status`; Chunker reads `Status`; 3,667 chunks out where 827 were right). **MSM prunes them in its copy**: the copy step zeroes the region header entry of every chunk whose status is one Chunker would skip (A5's list), so 827 go in and 827 come out.
  2. *The 25 blocks 26.3 lacks become air.* MSM maps each to a stand-in with `-m` (A4); the stand-ins are a hand-checked list in 26.4's conversion facts, and the report names each with its count.
  3. *Biomes misread* (26.4 stores one entry a block, 4,096 a section; 26.3 one a 4 by 4 by 4 cell; a section with more than one biome gets a wrong pattern; totals moved by 0.4 % to 27 %). **Not fixed in this batch.** The dialog and the report say that biome borders are approximate (WL17). Rewriting the copy's biomes to 26.3's cells is a named follow-up with no brief id.
- **26.4 as the result** (from Bedrock or an older Java): Chunker writes `JAVA_26_3`, then the 26.4 server opens the result once (D3's upgrade step). That step is quick (827 chunks in 5 s) and **does not finish the chunks**: 26.4-snapshot-7 rewrites every older chunk at its data version with `retrogen` and placeholder biomes, and re-makes the biomes from the world's seed and generator when the game next loads each chunk, with or without `--forceUpgrade`. So on this route the biomes are the ones Java's generator gives for the seed, not the ones carried. For a Java world going forward that is what the game does anyway; for a Bedrock or edited world it changes grass and water colours, weather and spawns (WL18). The report does not compare biomes on this route.
- **26.3 to 26.4** is the game's own upgrade (D3 forwards), unchanged: mobs and everything else are kept, biomes re-made as above.
- The dialog offers **Java 26.4** as one choice in **To**, with its sentence; **Java 26.3** is the default result for a Bedrock source.
- These are version facts (A9): the status key, the biome storage, and "the game re-makes biomes on opening an older chunk". They matter to every feature that hands a 26.3 world to a 26.4 game, not only to this one.

### A3. Chunker is a blocks converter; the dialog says so before a run (D3, D6, D10; WQ3 to WQ6, Other findings)

What a run through Chunker carries, in every direction, **Java to Java included**:

- **Carried:** finished chunks (blocks, states, biomes, block entities); `level.dat`'s name, seed and generator, world spawn, game mode, difficulty, time, weather, world border and the game rules both editions have (22 of 58); paintings and item frames (to Bedrock the frames become block entities, as Bedrock has them); **one player**, the local player; maps' pictures.
- **Entities: lost.** Of 324 entities of 154 kinds, 10 come out (4 paintings, 5 item frames, a glow item frame) to Bedrock and back, and **also 26.3 to `JAVA_26_3`**. Mobs, villagers and their trades, pets, armour stands, minecarts, boats, displays, dropped items: none. D3's "backwards uses Chunker" is still the only way back, so a backwards run loses them too. Reserve B1151 would be MSM's own work in both directions.
- **Players: the local player only**, and only when `level.dat` names it (`singleplayer_uuid` in the 26.x layout; `Player` before 26.1). A server world's players are files only and none is carried. Carried: position, rotation, dimension, game mode, the whole inventory, armour and off hand. Not carried: the ender chest, the spawn point, experience, effects, health and hunger; a filled map in the inventory loses its map number. **Decision:** for a world with player files and no local player, the dialog asks **Which player is you?** (one file: that one, said; several: a list by name where `usercache.json` gives one, else by the file's date), and MSM writes that UUID into the copy's `level.dat`. Back in Java the player is the all-zero UUID's file; whether the single-player game hands it to whoever opens the world is for the user's check (A11).
- **Maps:** the picture is carried both ways; **the scale is not** (a scale 0 map comes back as scale 4 and redraws at the new zoom as its holder walks, unless locked), and frames' marks on a map are lost. Setting the scale back in a Java result is a named follow-up.
- **Block entities:** 99 of 100 came back. Lost inside them: bees in a hive, a vault's key item, a spawner's weighted list, a crossbow's loaded arrow, a loot table's seed, the recipes a furnace used, `custom_data`; a firework star's colour changes through Bedrock. Commands are copied as text, not translated. `test_block` becomes air.
- **Not carried at all:** the scoreboard, boss bars, scheduled functions, force-loaded chunks, raids, the dragon fight's state, advancements and statistics, the data pack list and the `datapacks/` folder; structure starts and references (the buildings are there as blocks; what the game does because it knows a structure is there is gone); pending block and fluid ticks, `InhabitedTime`, light and height maps (the game rebuilds those two).
- **Decision: `datapacks/` is copied across by MSM on a Java to Java run** (the same edition can read it; an older game may refuse a newer pack, which the report says), and never to or from Bedrock. A game made with MSM's games kinds still loses its scoreboard state.
- **The dialog says it before the run**, not only the report after: a fixed panel **What will not come along** built from the plan step, with the lines that apply (mobs and other entities with their count; players beyond the one; the ender chest; map zoom; data packs and scoreboards when the source has them; 26.4's lines of A2). **Convert** is under it.

### A4. Unknown blocks: mappings in the output edition's words, never left to Chunker's default (D3; WQ7)

- By default Chunker **keeps** a block or item of another namespace under its own name, in a Bedrock world too, and logs nothing. That is wrong for a world someone will play. **Every run passes `customIdentifiers: false`** and, when the source has blocks or items outside `minecraft:` (or 26.4's 25 blocks), a `-m` mapping MSM writes. Whether the `$custom_block` catch-all still catches with `customIdentifiers` off was not run; if it does not, the switch stays on and the catch-all alone keeps every foreign name out (verify at implementation, B1142, on the pinned jar).
- **A mapping's new names and states are in the output edition's words.** A row with no `state_list` passes no states; `"state_list": "*"` passes every state through by name; `old_state_values` and `new_state_values` set them row by row. An item with no row falls back to the block rows.
- **To a Java version:** one run with rows in Java's words: a row a known block (the open project's blocks when its namespace is in the world: the vanilla block of the block's look, else ADR 0145 D7's nearest by colour; 26.4's 25 blocks from the facts), `items` rows for the project's items, and a `$custom_block` catch-all for blocks and one for items to the stand-ins the facts name for "a block or item from a mod MSM does not know".
- **To Bedrock: two runs.** The same Java-words mapping to `JAVA_26_3` first, then that result to Bedrock (measured right: `brick_block`, `oak_stairs[upside_down_bit=1,weirdo_direction=0]`, `oak_log[pillar_axis=x]`). It costs a second run only for worlds that have such blocks and needs nothing from B1143. One run with rows in Bedrock's words from the measured table is a later saving, not this batch.
- A stand-in must share the mapped block's default state or have a row for it (a default state is stored as a bare name).
- **The log never names a replacement.** The report's "became another block" lines come from MSM's own rows and the source's counts by name.

### A5. MSM controls the child process (D2, D8; WQ8, WQ11)

- **Arguments**, as an array with no shell: `-Xmx<n>`, `-jar`, `-i`, `-o`, `-f`, always `-c` with every key spelt out (`mapConversion`, `lootTableConversion`, `itemConversion`, `blockConnections`, `enableCompact` on; `discardEmptyChunks`, `preventYBiomeBlending`, `customIdentifiers` off), and `-m` when there is a mapping. `-p` is not used.
- **The copy is cleaned first:** every `*.chunker.json` is removed from MSM's copy (Chunker loads settings files it finds in the input folder; a stranger's world could carry one); for a 26.4 source the unfinished chunks are pruned (A2); the chosen player's UUID is written (A3).
- **The environment:** `JAVA_TOOL_OPTIONS` and `_JAVA_OPTIONS` are cleared for the child (their "Picked up ..." lines would land in the output and they could change the heap).
- **The heap is MSM's, not Java's default:** `-Xmx2g` for a world up to 1 GB on disk (1 GB failed on the 1 GB world after four minutes; 2 GB carried it; peak memory is the heap plus about 130 to 230 MB), `-Xmx4g` above that when the computer has at least 8 GB of memory, and otherwise the plan step says "This world may be too large to convert on this computer" and the user may still try. The figures are facts; the size at which 2 GB fails is not known (verify at implementation).
- **Chunks Chunker skips:** a Java chunk whose status is `empty`, `structure_starts`, `structure_references`, `biomes`, `noise`, `surface`, `carvers`, `liquid_carvers` or `terrain`. MSM's counts use the same list (a fact), or the report would say most of a world went missing.
- **Progress:** lines matching `^\d+\.\d\d%$`. The figure is not time: to Bedrock it jumps to about 62 % in a second and then stands still for the whole compaction (214 s of 474 s on 1 GB) after the line `Compacting world, this may take a while...`; to Java nothing passes 10 % for the first 26 s. The dialog shows the figure as given, names the step ("Packing the Bedrock world. This can take several minutes.") when the compaction line appears, and always shows a **still working** sign that moves while the process is alive. No "time left".
- **The end:** exit status 0 with `Conversion complete!` is the only success. **MSM deletes the output folder of any run that does not exit 0** (a failure, a cancel, a crash), and never takes a folder with a `level.dat` for a finished world without that status. The last lines of the output are kept for the report (`Failed with exception`, `java.lang.OutOfMemoryError: Java heap space`). A stopped process exits 143 on Linux; Windows' status and line ends are verified at implementation.
- **Time:** 37 to 47 s to Bedrock and 25 s back for 100 MB; 474 s and 210 s for 1 GB. While it writes a Bedrock world Chunker needs several times the result's size, so D8's "three times the world's size free" stands.
- **`upgradeWithServer`** is D3's forwards route and the second step of "to 26.4" (A2). What `--forceUpgrade` does on the 26.3 server for an older world was not run in the spike (verify at implementation, B1142).

### A6. The report counts with a skipping reader (D6, D8; WQ12)

- **The log is not the report.** It names each kind once (`Missing block mapping for ...`, `Missing entity mapping for ...`, `Missing block entity mapping for ...`, `Missing biome mapping for ...`), with no counts and in no fixed order. It tells the report which kinds had no mapping; every number is MSM's own.
- **A skipping NBT counter in `@msm/interop`** beside the tag-building reader: it walks a chunk's bytes once and reads only the status, each section's block and biome palettes and data and the block entities' ids, stepping over everything else by its length (a Java result carries two zero-filled light arrays a section, which made the tag-building count of a 1 GB result take 583 s; the skipping count takes 43 s and gives the same numbers). It reads the **three palette spellings** of 26.x: a plain string, a compound `{"": "<name>"}`, and a compound with `id` and `properties`. It is checked against the tag-building reader on the fixtures.
- **Counting rules:** chunks by A5's list, per dimension; `cave_air` and `void_air` counted as air; water in a Bedrock block's second layer counted apart, not as a block of its own; entities by kind from the source; players as files; maps as files or keys.
- **The reach:** every chunk on both sides up to **100,000 finished chunks a side** (about 1 GB of Java world); above it, blocks, biomes and block entities over **100,000 chunk positions** taken from the source's sorted list by a fixed step and read at the same positions on the other side, and the report says "compared over 100,000 of N chunks". Chunk counts, entities, players and maps always cover the whole world. Both numbers are facts.
- **When:** the source is counted while Chunker runs (both only read the copy); the result after it. D8's "at most a third of the run" becomes: MSM's added time after Chunker ends (the result's count and the report) is at most 40 % of Chunker's own time on the CI machine (measured here: 30 % to Bedrock, 21 % to Java).
- **The report's groups:** **The same block under Bedrock's name** (the measured table's pairs: 11 in a small plain world) apart from **Became another block** (MSM's mapping rows, the table's many-to-one states, `cave_vines` and `kelp` tips and bodies) and **Left out** (entities by kind with counts, players, what A3 lists when the source has it). Fixed lines when they apply: redstone (WL4), structures forgotten, map zoom, data packs and scoreboard, 26.4's biomes.

### A7. The Bedrock reader: our own NBT and LevelDB, read-only (D5; WQ9, WQ10, WQ13, WQ14)

- **Little-endian NBT is our own** (`bedrock/nbt.ts`, a reader and a writer, about 3 KB minified). deepslate reads little-endian NBT but swaps the two halves of every long (seed 1139 read as 4891967750144), and Bedrock keeps seeds, times and actor ids in longs. Values are tagged so a writer gives back the same tag types; longs are bigint; a depth limit; `readNbt(bytes, offset)` returns where it stopped, since Bedrock writes compounds one after another with no length.
- **`level.dat`:** two little-endian int32 (the storage version; the NBT's length) and one compound. The world's Bedrock version is `lastOpenedWithVersion`, not the storage version.
- **LevelDB is our own, read-only** (`bedrock/leveldb.ts`): `CURRENT`, the manifest, the tables it lists (left-over tables ignored) and the logs replayed into memory; block types 0, 2 (zlib) and 4 (raw deflate), Snappy and any comparator but the bytewise one refused by name; checksums verified for a count; a cache of blocks for point reads (0.7 to 1.6 s for 7,000 keys with 16 blocks cached against 4 to 18 s without: the cache is not optional). It never writes, never deletes, never makes a `LOCK`. Checked against the Java library on four played-in databases: every live key right, every deleted key absent.
- **A "read a range" file call.** Chunker's compacted table is as large as the world, so the injected files are `{ list(), read(name), readRange(name, from, length) }` and the reader holds a footer, an index block and one data block at a time.
- **Keys and sub-chunks** as B1139 measured (chunk records by tag, `digp` and `actorprefix` for actors since 1.18.30 and tag 50 before, `~local_player`, `map_<id>`, `portals`); text keys are tried before a key is taken for a chunk record; an unknown key is counted and never decoded.
- **Heights are found, not read.** The stored heights in Chunker's worlds are wrong in most columns (right in 7,477 of 39,168). A column's top block comes from the sub-chunks, top one down, skipping a sub-chunk whose palette is air alone.
- **Chunker's sub-chunk quirks:** it writes all 24 Overworld sub-chunks, the all-air ones too, and sometimes one above the build limit with a 25th biome palette (ignored); its 1.17.0 form numbers a tall world's sub-chunks 0 to 24 (add 4, taken from the chunk's Version record, verify at implementation); a missing sub-chunk is air (the game leaves empty ones out); the runtime-id flag is refused. Forms only the game writes (sub-chunk version 1, zero-bit palettes, the 0xff biome section, 16-bit Data2D ids) are coded from documentation behind tests made with a test-only table writer (verify at implementation).
- **Biomes** in a Bedrock world are numeric ids; the id table is a measured fact (A8).
- **`.mcworld`:** a plain zip with `level.dat` and `db/` at the root; read with `level.dat` at the root or one folder down; written with `levelname.txt` added (Chunker never writes one), forward slashes, no folder entries, stored or deflate level 1 (the tables are already compressed). **Streaming** through fflate's `Zip` and `Unzip` onto the disk in the scratch folder, since a world may be 1 GB; a path that leaves the folder, too many entries or too large a total is refused.
- **Windows' folders** (from public documentation only, each verify at implementation): `%APPDATA%\Minecraft Bedrock\Users\*\games\com.mojang\minecraftWorlds\*` (the shared folder is one of them), the same under `Minecraft Bedrock Preview`, then the old `%LOCALAPPDATA%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang\minecraftWorlds\*`. A folder is a world when it has `level.dat` and `db/CURRENT`. These live in `@msm/interop` (D4).
- **Size:** 16,872 bytes minified measured (LevelDB 8,984, the layout 7,868 with the NBT reader in it); about 30 KB allowed with error handling and counts. Speed: about 690 chunks a second for a full count, one thread, so the count runs in main's worker.

### A8. `.mcstructure` and the measured tables (D7; WQ16)

- **The layout** is as documented and round-trips (4,032 of 4,032 positions, 12 block entities, a painting). MSM **writes format version 1, uncompressed**, and reads versions 1 and 2 and the compressed form. Not loaded by a real structure block yet (A11).
- **Java to Bedrock is complete and measured:** 35,723 of 35,723 states of 26.3's 1,286 blocks become 30,157 Bedrock states of 1,291 blocks; 13,357 have a second layer (water); 19 states of 5 blocks become air (`cave_air`, `void_air`, `moving_piston`, `test_block`, `test_instance_block`). A second run gives the same table.
- **Bedrock to Java is a second measured table, not an inversion:** the Java state Chunker's way back gave for each Bedrock state (29,911 of 30,157 have one answer; 73.2 % of Java states come back identical, 1,136 of 1,286 blocks with every state; the losses are mostly states the game works out again: a wall's `up`, `powered`, a note block's `instrument`, `distance`). **246 Bedrock states need the block entity to choose the Java block** (banners and beds by colour, shulker boxes, chests and copper chests as single, left or right, heads, flower pots by what is in them, note blocks, pistons, copper golem statues): a **short hand-written list of block-entity kinds** in the facts, used both ways (reading picks the Java block; writing puts the colour, the pot's plant and the pair's other half into Bedrock's block entity, or the build arrives with white banners and red beds). A Bedrock state in neither falls back to the block's name with default states, then to ADR 0145 D7's rule, and is named.
- **Bedrock value types are carried** in the table: a Bedrock state's value is a byte (`open_bit` 1b), an int (`facing_direction` 3) or a string, and a writer that guesses from the text gets them wrong. The palette's `version` number is a fact of the paired Bedrock version (18496512 for 1.26.60).
- **Storage: 26.3's table deflated, 26.4's as its differences.** `app.asar` is not compressed, so the plain table (3.9 MB a target) cannot ship. 26.3's is stored deflated (about 204 KB) and inflated on first use with fflate; 26.4's is the list of differences from 26.3's (its 25 extra blocks have no Bedrock form at this tag, so each is a row pointing at its stand-in's row); about **230 KB** in all, to be measured by B1143 against a cap of 260 KB. Coding by property rule is not tried.
- **The method:** an every-state world made by the 26.3 server's own functions (`setblock ... strict` under `tick freeze`, so the game confirms each state), converted by the pinned jar and read by B1141's reader, then converted back. The tool expands bare-name palette entries (884 default states) when it reads the Java side. This replaces D7's "written by ADR 0145's writer".
- **A biome id table**, measured the same way: **62 pairs** for 26.3's 67 biomes, all 62 the same biome after the way back; `end_barrens`, `end_highlands`, `end_midlands`, `small_end_islands` and `the_void` have no Bedrock biome and come back as plains (WL19). It is in B1140's facts from the spike's `results/every-biome.json`, and B1143's tool re-measures it.
- **The table covers what Java has.** Bedrock-only blocks and states never appear in a world made from Java; the guide says so.
- **Where the code lives:** the `.mcstructure` reader and writer are in `@msm/interop` `bedrock/` (they need the little-endian NBT, and a built-in plugin may not import `@msm/interop`), not in `@msm/plugin-structures` as the plan first said; the app's Copy a building service calls them.

### A9. Facts and plugin API 1.46.0 (D4)

- Copy a building's B1121 takes **1.45.0** (`placeTemplate` and the building kind; `packages/plugin-api/CHANGELOG.md` is at 1.44.0 on 2026-12-09). Convert a world's facts take the next free version, **1.46.0**, and B1140 starts after B1121 has merged (the API's files have one owner at a time). If another brief has taken 1.46.0 by then, B1140 takes the next and says so.
- `Target.loadConversionFacts?(): Promise<ConversionFacts>`, `@experimental`, lazy and not enumerable, as `loadBuildingFacts`. `ConversionFacts` holds:
  - `chunker`: tag, commit, asset name, URL, the hosts a download touches, size, SHA-256, licence, the least Java, the main class;
  - `formats`: this target's route (`JAVA_26_3` for 26.3; for 26.4 "read as `JAVA_26_3` with the copy's fixes; written as `JAVA_26_3`, then the game's upgrade"), the paired Bedrock format, and the older Bedrock and Java formats offered, each with the name the dialog shows;
  - `run`: the `-c` keys and their values, the skipped chunk statuses, the console patterns (first line, progress, the compaction lines, the four `Missing ...` forms, the last line), the exit statuses, the heap rule's numbers, the every-chunk limit and the sample size;
  - `save`: **the handover facts**: the chunk status key (`Status` on 26.3, `status` on 26.4), the biome storage (`cells` of 4 by 4 by 4 on 26.3, `blocks` on 26.4), whether the game re-makes an older chunk's biomes on opening (false on 26.3, true on 26.4), the data version Chunker writes (5017) and the target's own. `BuildingFacts.save.statusKey` already holds the first; the others are new, and they are for any feature that hands a world from one target to the other;
  - `standIns`: 26.4's 25 blocks each to a 26.3 block (26.3: empty), and the block and the item for an unknown mod's;
  - `bedrock`: the layout facts the reader needs (storage versions 10, 9, 8; chunk Version values 42, 40, 37; sub-chunk versions 9, 8, 1 and the shift of 4; the record tags and key prefixes; the palette `version` by Bedrock version; `lastOpenedWithVersion` of the paired version), the biome id table, the block tables' loader (empty until B1143) and the block-entity kinds list (B1143);
  - `leftOut`: the fixed lists the dialog and the report name (what a player loses, what a block entity loses, what is never carried).
- No Bedrock version, Chunker format name or console pattern appears outside `packages/targets`; `tools/check-deps` learns the Bedrock and Chunker format patterns.

### A10. Budgets (D8)

- **`app.asar`:** the user raised the budget to 34 MB with the stop line at 33 MB on 2026-12-09 (ADR 0126's amendment). Copy a building keeps 450 KB. Convert a world's share goes from 400 KB to **500 KB**, split: the block tables 260 KB (B1143), the other facts with the biome table 20 KB (B1140), the Bedrock reader, `.mcworld` and `.mcstructure` 60 KB (B1141, B1147), the runner 25 KB (B1142), the counter and the report 35 KB (B1144), the main service 45 KB (B1145), 55 KB kept back. Each brief reports its measured share; the Chunker jar is never in `app.asar` or the installer.
- **First paint:** about 5,610,000 bytes after Rules on Paper's B1099, far under the 5,767,168 stop line. D8's ceiling of 5,679,364 is replaced: the batch adds at most **800 bytes** (B1140 200, B1146 600, every other brief 0), each brief measured before and after on its own base, and first paint stays under **5,620,000 bytes** at the batch's close whatever the other batches add.
- **Renderer:** one lazy dialog chunk of at most 20 KB, as D8 says.
- **Time and disk:** A5 and A6.

### A11. Checks: no Bedrock server in CI; the user's check list (D9; WQ15)

- **No Bedrock Dedicated Server in CI.** Its download is behind a ticked agreement, the agreement does not speak of automated use, and the page gives no stable address to pin. CI checks a Bedrock result with MSM's reader; reserve B1152 becomes a script a person runs on a server they downloaded themselves, on the user's word only.
- **Floors for B1148, from the spikes:** finished chunks 100 %; block names with the same count 165 of 170 on the exhibit world with the five named (`cave_air`, `test_block`, the `cave_vines` pair); biomes 100 % on 26.3; block entities 99 of 100; entities exactly the paintings and frames; the local player's inventory 10 of 10; positions with the same block name in Bedrock 99.96 %; states back identical 73.2 %; blocks with every state back 1,136 of 1,286; biomes 62 of 67. B1148 measures them again on the CI machine before pinning.
- **The user's check list** (`convert-a-world-check.md`, B1149) carries what no spike could see: a converted world **opened in a real Bedrock** on Windows and on a phone through a `.mcworld` MSM packed; a back-converted world opened in **single-player** (does the player have the inventory: the all-zero player file); **a carried map in the hand** (does it redraw at the new zoom); a `.mcstructure` MSM wrote loaded with a structure block; **the Windows folders** found; **a world last played in the real Bedrock game** read by MSM's reader and converted to Java; what Bedrock shows for a 26.4 world's approximate biomes; a 26.4 world back to 26.3; an old Java world forward.

### A12. Agents

Every brief of this batch runs on Fable (the user's rule of 2026-12-09: "use fable from now on"), workers at medium effort, at high where the plan names high.

### The spikes' answers (WQ1 to WQ16, folded on 2026-12-09)

| | Answer | Folded into |
|---|---|---|
| **WQ1** | Go with a change: tag `1.21.0`, the jar's size and a SHA-256 measured on the asset; the release page's digest still to read once. MIT. Runs on Java 21 and 25. | A1 |
| **WQ2** | 26.3: go (729, 49 and 49 finished chunks, 165 of 170 names, every biome). 26.4-snapshot-7: go with a change (no 26.4 format; read as 26.3 with three faults; written as 26.3 then upgraded, and the game re-makes the biomes). Bedrock 1.26.60 for both. | A1, A2 |
| **WQ3** | Go with a change: one local player, and only when `level.dat` names it; inventory, armour, off hand; not the ender chest, spawn point, levels or effects. | A3 |
| **WQ4** | Go with a change: the picture is carried, the scale is not. | A3 |
| **WQ5** | No-go beyond paintings and item frames, Java to Java included (324 in, 10 out). | A3 |
| **WQ6** | Go: 99 of 100 block entities back; each kind's losses listed. | A3 |
| **WQ7** | Go with a change: other namespaces are kept under their own names unless MSM maps them; a mapping is in the output edition's words; the log names no replacement. | A4 |
| **WQ8** | Go: the defaults are right; MSM passes every setting and removes `*.chunker.json` from its copy. Chunker skips nine chunk statuses. | A5 |
| **WQ9** | Go with a change: a reader of our own; deepslate swaps the halves of little-endian longs. The header is two int32. | A7 |
| **WQ10** | Go: a read-only LevelDB reader in TypeScript, 16,872 bytes minified with the layout and NBT; right against the Java library on four played-in databases; five Bedrock versions read, 18 of 18 markers on four. | A7 |
| **WQ11** | Go with a change: a fixed heap (2 GB carried 1 GB of world, 1 GB did not); the progress figure stands still for minutes; a run that did not finish leaves a folder MSM deletes. | A5 |
| **WQ12** | Go with a change: every chunk on both sides up to 100,000 finished chunks with a skipping counter (34 s and 43 s where the tag-building count took 173 s and 583 s); 100,000 positions above it. | A6 |
| **WQ13** | Three places on Windows, from documentation only. | A7 |
| **WQ14** | A plain zip with `level.dat` at the root; `levelname.txt` added; streamed. Not imported into a real Bedrock. | A7 |
| **WQ15** | No-go for CI. | A11 |
| **WQ16** | Layout: go. The table: go with changes (Java to Bedrock complete; a second measured table back; 246 states by block entity; value types; 3.9 MB plain, about 204 KB deflated a target). | A8 |

### Limits added or changed

- **WL2** (changed) Mobs and every other entity but paintings and item frames are not carried, **in any run through Chunker, a Java world going back a version included**. Only a Java world going forward (the game's own upgrade) keeps them.
- **WL7** (changed) Bedrock worlds are written by Chunker and checked by MSM's reader; no Bedrock server runs in CI; a real Bedrock opens them only in the user's check.
- **WL9** (changed) A 26.4 world is read as 26.3: its 25 newer blocks become named stand-ins and its biome borders are approximate (WL17). A 26.4 result is a 26.3 world upgraded by the game (WL18).
- **WL11** One player is carried, the local player; on a server world the user picks which. Other players' inventories are left out.
- **WL12** The carried player keeps position, inventory, armour and off hand; not the ender chest, spawn point, experience, effects, health or hunger.
- **WL13** A map keeps its picture, not its zoom or the frames marked on it; a filled map held in the inventory loses its picture.
- **WL14** Inside block entities: bees in hives, a vault's key, a spawner's list of mobs, a loaded crossbow's arrow, a loot table's seed and a furnace's stored experience are lost.
- **WL15** Data packs, scoreboards, boss bars, advancements, statistics and force-loaded chunks are not carried (data packs are copied on a Java to Java run); a game made with MSM's games kinds does not survive as a game.
- **WL16** Only 22 of Java's 58 game rules (the ones both editions have) are carried.
- **WL17** From a 26.4 world, biome borders are approximate.
- **WL18** To 26.4, the game re-makes every biome from the world's seed; a Bedrock or edited world's biomes are not kept.
- **WL19** Five Java biomes (`end_barrens`, `end_highlands`, `end_midlands`, `small_end_islands`, `the_void`) have no Bedrock biome and come back as plains.
- **WL20** Blocks from a mod MSM does not know become one stand-in block, named in the report; their items become one stand-in item.
- **WL21** `.mcstructure` covers the blocks Java has; a state only Bedrock has becomes the block's default state or the nearest block, and is named.

### To verify at implementation

The release page's digest against the measured hash (B1140, before it lands); what a single-player 26.x world's `level.dat` holds for its player and the form of `singleplayer_uuid` (B1142, the user's check); who gets the all-zero player file (the user's check); a stopped process's exit status and the console's line ends on Windows (B1142, the user's check); Java 17 itself (B1148 if CI has it); the size at which a 2 GB heap fails and the times on the CI machine (B1148); `--forceUpgrade` on the 26.3 server for an older world, and whether packs in a copied `datapacks/` are switched on when the list is missing (B1142, B1148); what Bedrock shows for a name it does not know (not reached: A4 never writes one); the forms only the Bedrock game writes (sub-chunk version 1, zero-bit palettes, the 0xff biome section, 16-bit Data2D ids, `player_<id>`, `AutonomousEntities`), the shift of 4 from the Version record, and a missing sub-chunk (B1141 by test-made fixtures, the user's check on a real world); the Windows folders (the user's check); a `.mcworld` imported and a `.mcstructure` loaded by a real Bedrock (the user's check); 26.4's table as differences within the cap (B1143); a comparator with its signal (B1148); what the 26.4 game makes of a Bedrock world's biomes (the user's check).

## Limits (said in the guide and the dialog; WL1 to WL10, as proposed; changed and added to by the amendment above)

- **WL1** Blocks one edition has and the other lacks become the nearest block the other has, named in the report; their states may be simplified (for example a Java-only block state).
- **WL2** Mobs and other entities beyond paintings and item frames are not carried unless WQ5 shows Chunker carries them (reserve B1151 otherwise); the report counts what was left.
- **WL3** Structure data (where villages, strongholds and other structures are, so their mobs and loot keep spawning) is not carried.
- **WL4** Redstone behaves differently between the editions (quasi-connectivity is Java only, timings and piston rules differ), so contraptions may not work after conversion; the report says so when the world has redstone components.
- **WL5** Custom data (mods' own blocks and block entities, data packs, behaviour packs, scoreboards, command block commands whose syntax differs between the editions) is not converted; command blocks keep their text and are named.
- **WL6** Worlds older than Java 1.8.8 or Bedrock 1.12.0 are not read (reserve B1154).
- **WL7** Bedrock worlds are written by Chunker, not by MSM; MSM checks them with its own reader, and on a real device only by the user.
- **WL8** Realms, marketplace worlds and encrypted worlds are not read.
- **WL9** A 26.4 snapshot world goes back to 26.3 only as far as Chunker supports that snapshot (WQ2).
- **WL10** Java and Bedrock packs (`.mcpack`) are not converted (reserve B1153).

## Consequences

- MSM gains whole-world conversion both ways with little code of its own, at the cost of depending on a maintained MIT tool, pinned by tag and hash, downloaded on first use, and on the user's Java (which Play and servers already need).
- Bedrock appears in MSM for the first time, as facts paired with each Java target and a read-only reader; MSM still makes Java mods and packs only.
- The report and the parity fixture make every run's losses visible and every Chunker update measurable.
- DESIGN gains a section 24 at the close; section 13 points to this ADR now.

## Vetoable defaults (for the user, at the close)

1. The feature lives inside MSM as **Convert a world**.
2. Chunker does the whole-world conversion, downloaded on first use and pinned by tag and hash, rather than a converter of MSM's own.
3. Java worlds go forward through Minecraft's own upgrade (the server with `--forceUpgrade`), backwards through Chunker.
4. The source is always backed up and never written; the result is a new world beside it.
5. MSM's own blocks become the vanilla block of their look (or the nearest by colour) when a world goes to Bedrock.
6. `.mcstructure` and `.mcworld` are in; `.mcpack` is not (B1153).
7. The report is a plain text file in the result's folder as well as in the dialog.
8. Each Java target pairs with the newest Bedrock version Chunker supports at the pinned tag.
9. (from the fold) A 26.4 world is converted through 26.3, with its limits said before the run, rather than refused.
10. (from the fold) On a server world the dialog asks which player is "you"; only that player is carried.
11. (from the fold) `datapacks/` is copied across on a Java to Java run, and never to or from Bedrock.
12. (from the fold) Blocks and items from a mod MSM does not know become one stand-in each, named in the report, instead of being kept under names the other edition does not know.
13. (from the fold) The dialog lists **What will not come along** (mobs first) before **Convert**, on every run through Chunker.
