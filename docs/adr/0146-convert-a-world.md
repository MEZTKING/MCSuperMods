# ADR 0146: Convert a world: Java to Bedrock, Bedrock to Java, and between versions

Drafted by the orchestrator on 2026-12-09 at commit `e6e1710f` (1.5.28 in CI), from the user's request of 2026-12-08 (their words): "also make a world convertor from java to bedrock, bedrock to java, and more". The plan is `docs/PLAN-world-converter.md` (briefs B1138 to B1150, reserves B1151 to B1155). It follows [ADR 0145](0145-copy-a-building.md) (Copy a building) and shares its world readers and writer.

**Status: Proposed (2026-12-09).** The spikes B1138 and B1139 answer WQ1 to WQ16 below; the orchestrator folds their answers in before wave V1, and the decisions marked "after the spike" may change then. The vetoable defaults are listed at the end. The user's word of 2026-12-08 ("do all the recommended") stands for this batch's recommended answers too. **The user's answers of 2026-12-09** ("do all the recommended"): Chunker, downloaded on first use, rather than a converter of MSM's own (D2 stands, its vetoable default answered); the check on a real Bedrock device covers Bedrock on Windows and a phone, through a `.mcworld` file.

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

MSM's targets stay Java versions. Each target gains `conversion` facts (plugin API **1.45.0**, `@experimental`, loaded on first use: `Target.loadConversionFacts?(): Promise<ConversionFacts>`), holding: the Chunker release (tag, URL, SHA-256, the Java it needs); the Chunker format names for this target (`JAVA_<x>_<y>` (verify at implementation for snapshots)) and for the **paired Bedrock version** (the newest Bedrock release Chunker supports at that tag, as `BEDROCK_<x>_<y>_<z>`), plus the older Bedrock and Java versions offered as **To**; the measured block tables of D7 for `.mcstructure`; the Bedrock world folder layout facts the readers need (`level.dat`'s header and storage version, the LevelDB key prefixes and sub-chunk versions MSM reads) (after the spike, WQ8 to WQ10). Bedrock facts that belong to a computer, not a version (where Bedrock keeps its worlds on Windows), live in `@msm/interop` beside the Java launcher folders (ADR 0019). No Bedrock version number appears outside `packages/targets` (`tools/check-deps` already fails a version literal; it learns the Bedrock pattern).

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
- **Budgets:** first paint at most **+800 bytes** for the batch (entry points only; ceiling **5,679,364**, after ADR 0145's 5,678,564); renderer total at most **+20 KB** (the converter's dialog and report); `app.asar` at most **+400 KB** (the Bedrock reader, the runner, the facts); the Chunker jar is downloaded, never in `app.asar` or the installer. Disk: a conversion needs about three times the world's size free (the backup, the copy, the result); MSM checks before starting.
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

## Limits (said in the guide and the dialog; WL1 to WL10, as proposed)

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
