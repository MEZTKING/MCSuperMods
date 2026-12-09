# Convert a world: plan and briefs

Orchestrator, 2026-12-09, at commit `e6e1710f` (release 1.5.28 in CI). Design: [ADR 0146](adr/0146-convert-a-world.md) (Proposed: D1 to D10, the spikes' questions WQ1 to WQ16, limits WL1 to WL10). The user's request (2026-12-08): "also make a world convertor from java to bedrock, bedrock to java, and more". Brief ids **B1138 to B1150**, reserves **B1151 to B1155** (B1112 to B1132 are Copy a building's and B1133 to B1137 its reserves). **Order:** Rules on Paper, then Copy a building, then this batch; its two spikes (wave V0) may run earlier where workers are free, since they touch no product file. **Folded on 2026-12-09** (at `4b2f109d`): wave V0 is done, ADR 0146 carries "Amendment after the spikes (B1138 and B1139)" (A1 to A12, the answers WQ1 to WQ16, limits WL11 to WL21), and sections 3 to 5 below are rewritten to match. Every brief runs on Fable (the user's rule of 2026-12-09), at the effort its heading names. The facts take plugin API **1.46.0** (Copy a building's B1121 takes 1.45.0). Waves V2 and later need Copy a building's B1123 (the main worker); B1147 needs B1116, B1123 and B1125; B1117 (the region reader and writer) is merged.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| "java to bedrock, bedrock to java" | Whole worlds both ways through the pinned Chunker, from a copy, with a backup | B1138, B1140, B1142, B1145, B1146 |
| "and more" | Java worlds forward by the game's own upgrade, backwards by Chunker; `.mcworld` in and out; `.mcstructure` in Copy a building | B1142, B1141, B1143, B1147 |
| (the main session's reading) | A report in plain words of what converted, became another block or was dropped | B1139, B1141, B1144 |
| Parity | `fixtures/world-converter-parity`: worlds each way and back, measured | B1148 |

**Not in scope:** carrying entities Chunker leaves out (B1151), opening results in Bedrock Dedicated Server in CI if WQ15 says no (B1152), `.mcpack` and Java to Bedrock add-ons (B1153), worlds older than Java 1.8.8 or Bedrock 1.12.0 (B1154), a box out of a Bedrock world for Copy a building (B1155), any version or release step.

## 1. What was checked, and what is true in the code

| # | Subject | Verified in | Finding |
|---|---|---|---|
| W1 | Java saves | `packages/interop/src/world/`; ADR 0145 D4, D11 | Readers exist; the box reader, heights and the writer come with Copy a building (B1117). |
| W2 | Servers and Java | `packages/interop/src/server/` (`java.ts` `findJava`, `fabric-launcher.ts`, `paper.ts` with `cachedPaperServer` by SHA-256) | The pattern for a pinned download and a Java child process exists. |
| W3 | Backups | `app/src/main/platform/world-backups.ts`; ADR 0102 | A world zipped before MSM writes. |
| W4 | Targets | `packages/targets/mc-26.3/`, `mc-26.4/`; `packages/plugin-api/src/target.ts` | Java versions only; no Bedrock facts; lazy loaders exist (`loadJavaProject`). |
| W5 | Chunker | its public page and releases (2026-12-09) | MIT; Java 17+; CLI jar in releases; Java 1.8.8 to 26.4, Bedrock 1.12.0 to 1.26.70; entities other than paintings and item frames and structure data not converted; players, maps and snapshots (verify at implementation). |
| W6 | GeyserMC/mappings, Amulet | their public pages | Geyser MIT, Java to Bedrock for one Java version; Amulet's licence not confirmed (verify at implementation). Neither is used (ADR 0146 D2, D7). |
| W7 | Budgets | ADR 0145 D14 | After Copy a building: first paint ceiling 5,678,564 bytes; renderer at least 40 KB under 20.8 MB. **At the fold:** first paint about 5,610,000 bytes after Rules on Paper's B1099; `app.asar` 34 MB with the stop line at 33 MB (ADR 0126, amended 2026-12-09). |
| W8 | Chunker 1.21.0 (the fold) | `docs/reference/spikes/b1138/README.md` | Newest Java 26.3, newest Bedrock 1.26.60, no 26.4 format; a blocks converter (entities lost both ways but paintings and item frames; the local player only); the facts table "The facts B1140 needs". W5's "26.4" and "1.26.70" are wrong for this release. |
| W9 | Reading Bedrock (the fold) | `docs/reference/spikes/b1139/README.md` | Our own little-endian NBT and LevelDB reader (16,872 bytes minified); the every-state table 3.9 MB plain, about 204 KB deflated a target; 62 biome id pairs. |
| W10 | Plugin API | `packages/plugin-api/CHANGELOG.md` (2026-12-09) | At 1.44.0 (B1115); B1121 takes 1.45.0; this batch's facts take 1.46.0. |

## 2. Decisions and questions for the user

The decisions are ADR 0146's D1 to D10 as amended by A1 to A12; its "Vetoable defaults" lists thirteen (five from the fold). Work goes ahead on the user's word of 2026-12-08 ("do all the recommended"). Questions only the user can answer, asked at the close with the checks on a real Bedrock device:

1. Is using Chunker (a free, MIT-licensed converter made by Hive Games, downloaded the first time you convert) fine, rather than MSM writing its own converter over many batches?
2. Which Bedrock devices should the guide's check cover (Windows, phone, console)?

**Answered by the user on 2026-12-09** ("do all the recommended", relayed by the coordinator): (1) Convert a world uses Chunker, downloaded on first use, not a converter of MSM's own: ADR 0146 D2 stands. (2) The check on a real Bedrock device covers Bedrock on Windows and a phone, each through a `.mcworld` file (no console); B1149's `convert-a-world-check.md` says so.

**Decided at the fold** (each a vetoable default; the user may overrule any at the close): a 26.4 world is converted through 26.3 with its limits said first, not refused (A2); on a server world the dialog asks which player is "you" (A3); `datapacks/` is copied on a Java to Java run only (A3); blocks from mods MSM does not know become one stand-in block (A4); a world with such blocks goes to Bedrock in two runs (A4); the dialog lists **What will not come along** before **Convert** (A3). **New questions for the user** (asked at the close with the checks; work goes ahead on the defaults): none that blocks a wave. The check list of B1149 is the user's part.

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief" and to the Copy a building plan's rules (deleted at B1132; kept in [ADR 0145](adr/0145-copy-a-building.md) "Close (B1132)", "From the plan": heavy code in main, versions only in `packages/targets`, the user's worlds read only, plain words, Gradle slots), which all apply.

- **Read first:** root `CLAUDE.md`; ADR 0146 in full, **the amendment (A1 to A12) before the decisions**: where they differ the amendment wins; ADR 0145 D4, D7, D10, D11 and A1; `packages/interop/CLAUDE.md`; `app/CLAUDE.md` for app briefs; the spikes' reports `docs/reference/spikes/b1138/README.md` and `b1139/README.md` (their scripts are methods to read, never code to import); section 7.
- **Agents:** every brief runs on Fable; "medium" and "high" in a heading are the effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan. **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`. `docs/reference/spikes/` is read-only.
- **Chunker:** only the release the target's facts pin (1.21.0), downloaded from its GitHub release URL with redirects followed (`release-assets.githubusercontent.com`), its SHA-256 checked before it is kept or run; never committed, never in `app.asar` or the installer; run with arguments as an array (no shell), inside a scratch folder MSM made, its output folder new and empty; every setting passed on the command line; its MIT notice in About > Licences. A brief that needs another tag stops and reports.
- **No Mojang software or data:** no Bedrock Dedicated Server, client file or pack in the repository, the app or CI (A11). Fixtures are written by the tests; a world made by a server and converted by Chunker lives only in a scratch folder or a CI run.
- **The source world is never written:** every run copies it first; tests check the source's bytes before and after. Everything MSM changes (pruned chunks, removed `*.chunker.json`, the chosen player) is changed in the copy.
- **Version facts** live only in `packages/targets` (`ConversionFacts`, plugin API 1.46.0 by B1140): Bedrock versions, Chunker's format names, console patterns, chunk status names and keys, the heap numbers, the limits. Code outside it takes them as arguments; a Bedrock version or Chunker format literal outside it fails `tools/check-deps` (B1140 adds the patterns). Tests may use made-up values.
- **Layers:** `@msm/interop`'s entry point stays free of Node built-ins (files, processes, downloads and inflate are injected; Node adapters under `@msm/interop/node`); a built-in plugin never imports `@msm/interop`.
- **Findable:** words ("convert a world", "java to bedrock", "bedrock to java", "world converter", "mcworld", "mcstructure", "chunker", "downgrade world", "upgrade world", "old world") go to the app's command sentences (B1146); B1149 owns the golden queries.
- **Budgets (A10):** first paint: each brief measures before and after on its own base (`pnpm --filter @msm/app build`, `node tools/check-size/index.ts`, from an empty `app/out`); shares B1140 200 bytes, B1146 600, every other brief 0; under **5,620,000 bytes** at the close. The dialog's chunk at most 20 KB. `app.asar` at most **+500 KB** for the batch: B1143's tables 260, B1140's other facts 20, B1141 and B1147 60 together, B1142 25, B1144 35, B1145 45, 55 kept back; each brief reports its share (packages main does not import yet add nothing until B1145).
- **Gradle:** B1143 (the 26.3 server from Gradle's cache, as B1115 did) and B1148; at most two Gradle briefs at once across all plans.
- **Network:** B1143 and B1148 download the pinned jar from its release asset address (the plain request B1138 made; GitHub's API and release pages are refused in cloud sessions and are not retried or worked around). A brief that cannot reach the asset stops and reports.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| V0 | **B1138** · **B1139** | | **Done** (2026-12-09; `ba512f5a`, `b1c76fde`). |
| Fold | ADR 0146's amendment A1 to A12, the briefs below | V0 | **Done** (2026-12-09, the orchestrator). |
| V1 | **B1141** `@msm/interop` `bedrock/`: the reader and `.mcworld` (high) · **B1142** the runner (high) · **B1140** facts and plugin API 1.46.0 (medium) | the fold (B1141, B1142: they can start now; B1117 is merged); **Copy a building's B1121 merged** (B1140: it holds 1.45.0 and the API's files) | Three executors, no shared file, no Gradle. B1141 and B1142 take facts as arguments, so they do not wait for B1140. |
| V2 | **B1143** the measured tables (medium; Gradle's slot for the server; downloads the jar) · **B1144** the counter and the report (medium) · **B1145** the main service and IPC (high) | V1 merged; Copy a building's B1123 merged (B1145: the worker and `ipc.ts`) | Three executors. B1145 takes the counters and the report as injected functions with the signatures of B1144's brief, so the two do not wait on each other; the orchestrator checks the wiring line at the merge. |
| V3 | **B1146** the dialog and the report view (medium) · **B1147** `.mcstructure` in Copy a building (medium) | B1145 (B1146); B1143 and Copy a building's B1116, B1123, B1125 (B1147) | Two executors. B1146 owns `App.tsx` for this plan, after Copy a building's B1125 has merged. |
| V4 | **B1148** `fixtures/world-converter-parity` and CI (high; Gradle) · **B1149** e2e, guide, search, changelog, the user's check list (medium) | V3 | Two executors. |
| V5 | **B1150** close (main session) | B1148, B1149 | ADR 0146 accepted with findings, DESIGN section 24, the plan folded in and deleted. |
| Reserve | **B1151** to **B1155** (section 6) | | Only on the main session's or the user's word. |

| Shared file | Owner |
|---|---|
| `docs/reference/spikes/b1138/`, `b1139/` | read-only |
| The plugin API files B1115 owned for 1.44.0 (`packages/plugin-api/src/target.ts`, `index.ts`, `version.ts`, `package.json`'s version, `CHANGELOG.md`, the API report, `test/types.test.ts`, `test/define-plugin.test.ts`, the two `api-stability.ts` lists, `packages/core/test/registry.test.ts`'s version; for 1.46.0, after B1121); `packages/targets/mc-26.3/src/conversion-facts/` and `mc-26.4/src/conversion-facts/` (new) and one loader line in each target's `src/index.ts`; their tests; `tools/check-deps/` (the Bedrock and Chunker format patterns) | B1140 (V1) |
| `packages/interop/src/bedrock/` (new: `nbt.ts`, `leveldb.ts`, `keys.ts`, `level.ts`, `chunk.ts`, `count.ts`, `mcworld.ts`, `locations.ts`, `errors.ts`, `index.ts`, `node.ts`), `packages/interop/src/index.ts` (the `bedrock/index` export line), `src/node.ts` (one export line), `test/bedrock/` (new) | B1141 (V1); then `bedrock/mcstructure.ts` and `bedrock/states.ts` (new) to B1147 |
| `packages/interop/src/convert/` (new: `chunker.ts`, `mapping.ts`, `upgrade.ts`, `copy.ts`, `index.ts`), `test/convert/` (new). The `convert/index` export line in `src/index.ts` is added by the orchestrator when V1 merges | B1142 (V1) |
| `packages/interop/src/convert/count-java.ts`, `counts.ts`, `report.ts` (new), their tests, and their export lines in `convert/index.ts` | B1144 (V2) |
| `tools/measure-bedrock-blocks/` (new); in the facts folders B1140 made, only the table files (`tables/`) and the block-entity kinds list | B1143 (V2) |
| `app/src/main/platform/convert-world.ts` (new) and its tests, `app/src/main/ipc.ts`, `app/src/preload/`, `app/src/renderer/src/global.d.ts` (the `convertWorld:*` lines), About > Licences' entry, the worker's task list (one line, after B1123) | B1145 (V2) |
| `app/src/renderer/src/convertworld/` (new), `App.tsx` (one lazy mount and commands), `app/src/main/menu.ts` (File > Convert a world…), the palette's list, Home's Play row, Play's instance card's world list (its one button) | B1146 (V3) |
| `packages/interop/src/bedrock/mcstructure.ts`, `states.ts` and their tests; the Copy a building main service's file-type line and exporter list line (B1123's files, after B1125); `copybuilding/file/` (the `.mcstructure` line) | B1147 (V3) |
| `fixtures/world-converter-parity/` (new), `tools/run-fabric-server/` a new check file, `.github/workflows/` the step or workflow that runs it | B1148 (V4) |
| `app/e2e/convert-world-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `docs/guide/convert-a-world.md`, `docs/guide/convert-a-world-check.md`, `docs/guide/README.md`, the site's sidebar line, `CHANGELOG.md` `[Unreleased]` | B1149 (V4) |

## 5. The briefs

### B1138 and B1139 The spikes (wave V0)

**Done.** Their reports are `docs/reference/spikes/b1138/README.md` and `b1139/README.md`; their answers are folded into ADR 0146's amendment.

### B1140 Facts and plugin API 1.46.0 (wave V1; medium)

- **Purpose:** ADR 0146 D4 as amended by A1, A2, A5, A6, A8 and A9: everything version-shaped that the other briefs take as arguments.
- **Starts after:** Copy a building's B1121 has merged (plugin API 1.45.0). If `packages/plugin-api/CHANGELOG.md`'s newest entry is not 1.45.0 then, take the next free version and say so in the report.
- **Read first:** section 3; ADR 0146 A1, A2, A5, A6, A8, A9; B1138's README "The facts B1140 needs", WQ2, WQ8, WQ11, WQ12; B1139's README WQ9, WQ10 (the keys, the sub-chunk table), `results/every-biome.json`; how B1115 added 1.44.0 (`packages/plugin-api/src/target.ts` `loadBuildingFacts`, `packages/targets/mc-26.3/src/building-facts/index.ts`, `src/index.ts`'s `Object.defineProperty`); `packages/plugin-api/CLAUDE.md`, `packages/targets/CLAUDE.md`.
- **Owner files:** the B1140 row of section 4.
- **Work:**
  - `ConversionFacts` and `Target.loadConversionFacts?(): Promise<ConversionFacts>` in the API (`@experimental`, lazy, not enumerable on the built-in targets), with the members A9 lists: `chunker`, `formats`, `run`, `save`, `standIns`, `bedrock`, `leftOut`. `API_VERSION`, the CHANGELOG entry and the API's own tests as B1115 did.
  - 26.3's facts: the values of B1138's facts table (tag, commit, asset, URL, the two hosts, 31,883,497 bytes, the measured SHA-256, MIT, Java 17, the main class); `JAVA_26_3` and `BEDROCK_R26_60`; the older formats offered, each with a display name; the `-c` keys of A5; the nine skipped statuses; the console patterns; exit statuses 0, 1 and 143; heap 2 GB up to 1 GB of world and 4 GB above with 8 GB of memory; 100,000 and 100,000 (A6); `save`: `Status`, `cells`, biomes not re-made, 5017 and 5023; the Bedrock layout facts; the 62 biome id pairs from `every-biome.json` and the five biomes without one; `leftOut`'s lists (A3).
  - 26.4's facts: the same release and Bedrock pair; the route (read as `JAVA_26_3` after the copy's fixes; written as `JAVA_26_3`, then the game's upgrade); `save`: `status`, `blocks`, biomes re-made, 5017 and 5127; `standIns` for the 25 blocks 26.3 lacks (found by comparing the two targets' block facts in a test; each stand-in a 26.3 block with the same states where one exists, `minecraft:snow_bricks` to `minecraft:quartz_bricks` as the spike ran; chosen by hand and listed in the report for review); everything else shared with 26.3's through a common module inside `packages/targets` if the package layout allows it, else repeated.
  - The stand-ins for an unknown mod's block and item (proposed: `minecraft:stone` and `minecraft:paper`; said in the report).
  - The block tables' loader returns empty tables and an empty block-entity kinds list until B1143; the table's shape is fixed here (a Java state string in `BuildingFacts`' form to `{ name, states: [key, type, value][], layer2? }`, the way back, the kinds list) so B1143 fills and B1147 reads it.
  - `tools/check-deps`: fail a Bedrock version literal (`1.26.60` and the like) and a Chunker format name (`BEDROCK_R…`, `JAVA_\d…`) outside `packages/targets` and tests.
  - Before it lands: the release page's digest read once against the pinned hash on a machine that can (the main session or the user if the executor's session is refused); the outcome in the report (verify at implementation).
- **Exit criteria:** section 3's; target tests: the facts' shape on both targets, the hash is 64 hex digits, every stand-in is a block of 26.3's block facts and the 25 are exactly the blocks 26.4 has and 26.3 lacks, every biome of the id table is a biome of the target, the progress pattern matches `62.40%` and not `WARNING: ...`; the facts are in a lazy chunk (named in the report); first paint at most +200 bytes; `app.asar` share at most 20 KB; `pnpm lint`, `pnpm typecheck` and the two packages' tests green.
- **Out of scope:** the block tables' contents (B1143); any reader or runner code.

### B1141 `@msm/interop` `bedrock/`: the reader and `.mcworld` (wave V1; high)

- **Purpose:** ADR 0146 D5 as amended by A7.
- **Read first:** section 3; ADR 0146 D5, A7; B1139's README in full ("The reader's design for B1141" is the design; `spike-src/leveldb.ts`, `nbt-le.ts`, `bedrock.ts` are the method, to be written afresh with tests); B1138's README "What a Bedrock result holds" and WQ3, WQ4 (the player and map keys); `packages/interop/src/world/` as the Java pattern (`WorldReadError`, injected files).
- **Owner files:** the B1141 row of section 4 (not `mcstructure.ts` and `states.ts`).
- **Work:**
  - `bedrock/nbt.ts`: little-endian NBT of our own, reader and writer, tagged values, longs as bigint, a depth limit, `readNbt(bytes, offset)` returning where it stopped. Not deepslate (it swaps the halves of little-endian longs).
  - `bedrock/leveldb.ts`: `LevelDb.open(files, { inflate, verifyChecksums?, cacheBlocks? })` over injected `{ list(), read(name), readRange(name, from, length) }`; `CURRENT`, the manifest, only the listed tables, the logs replayed (a truncated last record ends a log); `get(key)` with an LRU of blocks and `entries()` as a merge in key order; block types 0, 2 and 4; Snappy and other comparators refused by name. Read-only: never writes, deletes or locks. A table is read by ranges (footer, index, one data block), never whole.
  - `bedrock/keys.ts`, `level.ts`, `chunk.ts`: the classifier (text keys and prefixes first); `readBedrockLevel` (name from `LevelName` else `levelname.txt`, the version from `lastOpenedWithVersion`, seed, spawn, storage version); `listBedrockChunks` from one pass; `readBedrockChunk` (blocks by palette with both layers, biomes as ids, block entities, entities from both storages); **a column's top block from the sub-chunks**, never from the stored heights; Chunker's quirks of A7 (out-of-range sub-chunks ignored, a missing one is air, the shift of 4 from the Version record, the runtime-id flag refused). The layout numbers come in as a `bedrock` facts argument (B1140's shape; the tests pass the spike's values).
  - `bedrock/count.ts`: `countBedrockWorld` in one `entries()` pass: finished chunks, blocks by name (the second layer apart), biomes by id, block entities by `id`, entities by `identifier`, players and maps by key, per dimension; constant memory beyond the counts; a `positions` option for A6's sample.
  - `bedrock/mcworld.ts`: `readMcworld` and `writeMcworld` streaming through fflate's `Unzip` and `Zip` over injected file calls (`level.dat` at the root or one folder down; `levelname.txt` added on writing; stored or level 1; forward slashes; no folder entries; path, count and size limits), with an in-memory path for tests.
  - `bedrock/locations.ts`: `findBedrockWorldFolders(env, files)` in A7's order; a folder is a world when it has `level.dat` and `db/CURRENT`; each path constant carries "(verify at implementation)".
  - `bedrock/errors.ts`: `BedrockReadError` with the codes of B1139's design; nothing throws to the caller.
  - `bedrock/node.ts` and its line in `src/node.ts`: the Node files adapter with `readRange` (a file handle read, not the whole file).
  - **Fixtures are written by the tests:** a test-only LevelDB table and log writer and the NBT writer build small databases, including the forms Chunker never writes (a version 1 sub-chunk, a zero-bit palette, a 0xff biome section, a player and a map key, a log that still holds writes, tables on levels 0 to 2, a left-over table). No file from Chunker, a server or the game is committed.
- **Exit criteria:** section 3's; every fixture read; `get` and `entries()` agree on every fixture; a 1 GB table is never read whole (a test with a fake file that fails on `read` of a table and counts `readRange` calls); `.mcworld` round trip equal; deepslate is not imported under `bedrock/` (a test); the minified size of `bedrock/` reported (bar 45 KB without `mcstructure`); the entry point still has no Node built-in (the package's existing check).
- **Out of scope:** `.mcstructure` (B1147); writing LevelDB in product code; a box out of a Bedrock world for Copy a building (B1155).

### B1142 The runner: Chunker and the game's upgrade (wave V1; high)

- **Purpose:** ADR 0146 D2 and D3's running parts as amended by A2, A4 and A5.
- **Read first:** section 3; ADR 0146 D2, D3, A2, A4, A5; B1138's README WQ2, WQ7, WQ8, WQ11 and `scratch/prune-unfinished.ts`, `add-singleplayer.ts` (methods); `packages/interop/src/server/paper.ts` (`cachedPaperServer`), `java.ts`, `fabric-launcher.ts`; `packages/interop/src/world/region.ts`, `write.ts`, `level.ts`, `lock.ts` (read-only: a helper they lack is written in `convert/`, not added there).
- **Owner files:** the B1142 row of section 4.
- **Work** (every version-shaped value is an argument of B1140's `ConversionFacts` shape; the tests pass the spike's values):
  - `cachedChunker(facts.chunker, { download, files })`: by the URL with redirects followed, the size and SHA-256 checked before the file is kept, cached under `<cache>/chunker/<sha256>/`; a wrong hash deletes the download and answers a refusal.
  - `copyWorld(source, scratch, options)`: the copy; `session.lock` left out; every `*.chunker.json` removed; for a source whose facts say the status key Chunker cannot read (26.4), the region header entries of chunks with a skipped status zeroed in the copy; `localPlayer` written into the copy's `level.dat` when asked; the free-space check (three times the world). `listPlayers(source)` (UUIDs, names from `usercache.json` when there, dates) and whether `level.dat` names a local player.
  - `chunkerMapping(rows, catchAll)` to the `-m` JSON of WQ7 (`identifiers`, `items`, `state_list` `"*"` or state value rows, `$custom_block`), in the words the caller gives; `planRuns(source, to, mapping)`: one run, or two (to `JAVA_26_3` with the mapping, then to Bedrock) when the result is Bedrock and there is a mapping.
  - `chunkerArguments` (A5's list, `-c` with every key) and `runChunker(start, args, { onProgress, signal })` over an injected process starter: `JAVA_TOOL_OPTIONS` and `_JAVA_OPTIONS` removed from the child's environment; `-Xmx` from `heapFor(worldBytes, memoryBytes, facts)`; progress from the facts' pattern; the compaction lines turned into a named step; a heartbeat event at least every two seconds while the process lives; Java 25's `WARNING:` lines ignored; the `Missing ...` lines collected by kind; success only on exit 0 with the last-line pattern; **the output folder deleted on any other end** (failure, cancel, the starter throwing), the last 40 lines kept in the answer.
  - `upgradeWithServer(copy, target, deps)` through `server/` (the target's server once with `--forceUpgrade` and `--eraseCache`, EULA handling as `server/` has it), for D3's forwards route and as the second step to 26.4; its answer says whether the facts expect biomes to be re-made.
  - One check by hand, outside the repository, if the release asset can be downloaded: whether `$custom_block` still catches with `customIdentifiers` off (A4), on a tiny world written with `world/write.ts`; the answer in the report, and the `-c` default set to match. If the asset cannot be reached, said in the report and left to B1148.
- **Exit criteria:** section 3's; tests with a fake process and a fake download: a wrong hash refused, cancel and a non-zero exit both delete the output, exit 0 without the last line is a failure, the child's environment has neither variable, the source's bytes unchanged, a pruned 26.4 copy keeps exactly its finished chunks (a region written by the test), a `*.chunker.json` is gone from the copy, two runs planned only for Bedrock with a mapping, the heartbeat during a silent stretch; no shell (`spawn` with an array, a test on the starter's arguments); Windows' kill status and line ends handled as "any non-zero" and `\r?\n` (verify at implementation).
- **Out of scope:** counting and the report (B1144); IPC (B1145); `-p` pruning.

### B1143 The measured tables for `.mcstructure` (wave V2; medium; Gradle's slot)

- **Purpose:** ADR 0146 D7's tables as amended by A8, made by `tools/measure-bedrock-blocks/`.
- **Read first:** section 3; ADR 0146 D7, A8; B1139's README WQ16 and `spike-src/every-state.ts` (the method); how B1115's `tools/measure-building-facts` gets and runs the dedicated server.
- **Owner files:** the B1143 row of section 4.
- **Work:** the tool: the 26.3 server places every state of its own `blocks.json` report by functions (`setblock ... strict` under `tick freeze`) and a strip of every biome; B1142's runner converts with the pinned jar to the paired Bedrock; B1141's reader reads it; the runner converts back; the tool expands bare-name palette entries and writes (a) Java state to Bedrock state with typed values and the second layer, (b) Bedrock state to the Java state that came back, (c) the biome id pairs (checked against B1140's 62), (d) the candidates for the block-entity kinds list (the Bedrock states with several Java blocks), from which the executor writes the short hand list (banners, beds, shulker boxes, chests and copper chests, heads, flower pots, note blocks, pistons, copper golem statues: for each, the block entity field that chooses and how). Storage: 26.3's tables deflated (inflated on first use with fflate), 26.4's as differences from 26.3's (its 25 extra blocks point at their stand-ins' rows). The share of states one to one and the states lost on the way back, reported by property.
- **Exit criteria:** section 3's; the tool reproduces the committed files byte for byte on a second run; target tests: every Java state of each target has a row, every row's value types are byte, int or string, the 246-state candidates are all covered by the kinds list or named as not carried; the committed table files at most 260 KB together (reported); the numbers against the spike's (35,723 states, 30,157 Bedrock states, 73.2 % back identical) reported.
- **Out of scope:** reading or writing `.mcstructure` (B1147).

### B1144 The counter and the report (wave V2; medium)

- **Purpose:** ADR 0146 D6 as amended by A3 and A6.
- **Read first:** section 3; ADR 0146 D6, A3, A6; B1138's README WQ8 ("Unfinished chunks"), WQ12, "Other findings" 1 to 6 and 9, `scratch/count-fast.ts` (the method); `packages/interop/src/world/chunk.ts` (`blockStateString`, the three palette spellings) and `region.ts`; B1141's `count.ts`.
- **Owner files:** the B1144 row of section 4.
- **Work:**
  - `convert/counts.ts`: `WorldCounts` (per dimension: finished chunks, blocks by name, biomes by name, block entities by kind, entities by kind; players; maps; what the source has of A3's never-carried things: a `datapacks/` folder, a scoreboard, structure starts), and a function turning B1141's Bedrock counts into it through the facts' tables (names and biome ids).
  - `convert/count-java.ts`: `countJavaWorld(files, facts, { positions?, onProgress, signal })`: **the skipping counter**: a region's chunks inflated through an injected inflate and walked once, reading only the status (by the facts' key), each section's block and biome palettes and data and the block entities' ids, everything else stepped over by length (the light arrays above all); the three palette spellings; `cave_air` and `void_air` as air; chunks counted by the facts' skipped statuses; entities by kind from the entity region files; player files; map files. Both biome storages (cells and blocks) by the facts.
  - `convert/report.ts`: `conversionReport({ source, result, sourceCounts, resultCounts, runs, mappingRows, missingKinds, facts, sampled? })` to `{ text, summary }`: the sorted plain-words text of D6 and a structured summary for the dialog, with A6's groups (**The same block under Bedrock's name**, **Became another block**, **Left out**), the fixed lines when they apply (redstone, structures, map zoom, data packs and scoreboard, 26.4's biomes, the one player), "compared over 100,000 of N chunks" when sampled, and no biome comparison on a route that ends on 26.4. `whatWillNotComeAlong(sourceCounts, plan, facts)` for the dialog's panel before a run (A3).
- **Exit criteria:** section 3's; the skipping counter gives the same numbers as a tag-building count (through `world/`'s reader) on every fixture region the tests write (all three spellings, both status keys, both biome storages, a chunk with light arrays, an unfinished chunk); a test that it never builds a tag tree (no deepslate import in `count-java.ts`); 10,000 written chunks counted at 2,000 chunks a second or better on the test machine (reported, not a hard bar in CI); golden reports for three fixture pairs (Java to Bedrock, Bedrock to Java, 26.4 to 26.3); no ids in the plain text but block names as the game shows them (names from the facts, not the jar).
- **Out of scope:** the dialog (B1146); IPC.

### B1145 The main service and IPC (wave V2; high)

- **Purpose:** ADR 0146 D8's main side as amended by A2 to A6.
- **Read first:** section 3; ADR 0146 D1, D8, A2 to A6; Copy a building's B1123 as merged (the worker, the path checks, `ipc.ts`'s pattern); `app/src/main/platform/world-backups.ts`; `app/CLAUDE.md`.
- **Owner files:** the B1145 row of section 4.
- **Work:** `convert-world.ts` with `convertWorld:listSources`, `plan`, `start`, `progress`, `cancel`, `report`, `openResult`:
  - **Sources:** the locations' Java worlds, a chosen Java or server world folder, Bedrock folders `findBedrockWorldFolders` finds, a chosen Bedrock folder, a `.mcworld` (unpacked into the scratch folder). A world open in the game is refused (`world/lock.ts`; a Bedrock `db/LOCK` held).
  - **The plan step** (no writing): the detected version and edition; the routes offered as **To** from the facts (Bedrock 1.26.60 and the older ones; Java 26.3; Java 26.4 as the two-step route; older Java); the runs (`planRuns`); the mapping rows (the open project's blocks when its namespace is in the world, by the block's look or ADR 0145 D7's rule; 26.4's stand-ins; the catch-alls); the players found and whether one must be picked; the space needed and free; the heap and the "may be too large" sentence; `whatWillNotComeAlong`.
  - **The run** (in main's worker or a child process, never on main's thread): the backup (always), the copy with its fixes, the source counted while Chunker runs, the run or runs, the upgrade step when the route has one, `datapacks/` copied on a Java to Java run, the result counted, the report written into the result as `MSM conversion report.txt`, the result moved to **Where** (or packed as `.mcworld`) only after exit 0; the scratch folder removed at every end.
  - **Cancel** at any step; progress events bounded (at most ten a second) with the step's name, the figure and the heartbeat.
  - The counters and the report come in as injected functions (signatures of B1144's brief), with the real ones wired in one line.
  - About > Licences: Chunker, MIT, "Copyright (c) 2024 Hive Games".
- **Exit criteria:** section 3's; main tests with fakes for every channel and each refusal (no Java 17, not enough space, a world open, an unsupported version, a wrong hash, a failed run leaves no result and no scratch folder); the source's bytes unchanged; `smoke:packaged` lists the channels; `app.asar` share at most 45 KB and the batch's total so far reported; first paint +0.
- **Out of scope:** the renderer (B1146).

### B1146 The dialog and the report view (wave V3; medium)

- **Purpose:** ADR 0146 D1 as amended by A2, A3 and A5.
- **Owner files:** the B1146 row of section 4.
- **Read first:** section 3; ADR 0146 D1, A2, A3, A5, A6; `app/CLAUDE.md`; ADR 0143's dialog widths and the page column.
- **Work:** **Convert a world…** in File, the palette, Home's Play row and Play's instance card; the dialog: **From**, **To** (Bedrock first for a Java world, Java 26.3 first for a Bedrock world; older versions under **More options**; **Java 26.4** with its sentence that the game makes the biomes again), **Where**, **Which player is you?** when the plan asks, the space it needs, the panel **What will not come along** (mobs and other entities first, with counts; always shown on a run through Chunker, a Java world going back a version included), **Convert**; progress with the step's name, the figure as given, the compaction sentence and a **still working** sign driven by the heartbeat, no "time left"; **Cancel**; the report view (counts by dimension, **The same block under Bedrock's name**, **Became another block**, **Left out**, **Open the new world's folder**, **Open the report**); plain words for each refusal (no Java, not enough space, an unsupported version, a world open in the game, "This world may be too large to convert on this computer").
- **Live view:** the report fills as the run goes; the result's top-down map when it ends (ADR 0145's heights map for a Java result; B1141's top blocks for a Bedrock one, in block colours).
- **Exit criteria:** section 3's; unit tests of the dialog's model (the panel's lines for a Java to Java backwards run, a server world, a 26.4 source and result); first paint at most +600 bytes; the chunk at most 20 KB; a `ui-shots` picture of the dialog before a run and of the report in the brief's report.

### B1147 `.mcstructure` in Copy a building (wave V3; medium)

- **Purpose:** ADR 0146 D7 as amended by A8.
- **Read first:** section 3; ADR 0146 D7, A8; B1139's README WQ16 and `spike-src/mcstructure-format.ts` (the method); B1143's tables and kinds list; Copy a building's B1116 formats and B1123's file reading as merged.
- **Owner files:** the B1147 row of section 4.
- **Work:** `bedrock/mcstructure.ts` in `@msm/interop`: `readMcstructure` (format versions 1 and 2 and the compressed form) and `writeMcstructure` (version 1, uncompressed, both index layers, the palette's `version` from the facts) over `bedrock/nbt.ts`, in a neutral Bedrock form (size, palette with typed state values, two layers of indices on typed arrays, block entities, entities). `bedrock/states.ts`: `bedrockToJava` and `javaToBedrock` over the facts' tables and kinds list, giving and taking Java state strings in `BuildingFacts`' form: the block entity chooses for the listed kinds; an unknown Bedrock state falls to the block's default state, then to ADR 0145 D7's rule, and is named; writing puts the colour, the pot's plant and a chest's other half into the Bedrock block entity. In the app: **From a file** takes `.mcstructure`; **Export this building…** offers **Bedrock structure (.mcstructure)**; the review step names every replacement. If `tools/check-deps` does not let Copy a building's service import these from `@msm/interop`, stop and report.
- **Exit criteria:** section 3's; the spike's kind of box (a platform with twelve block entity kinds, waterlogged blocks, a painting) written and read back equal; a building through `.mcstructure` and back equal except for the named replacements; a banner, a bed, a double chest and a potted plant keep colour, colour, pairing and plant both ways; value types as the table gives them (a test on the written bytes); `app.asar` share with B1141 at most 60 KB.

### B1148 `fixtures/world-converter-parity` and CI (wave V4; high; Gradle)

- **Purpose:** ADR 0146 D9 as amended by A11.
- **Read first:** section 3; ADR 0146 D9, A2, A11; B1138's README "The worlds", `scratch/make-world.ts`, `bot.ts` (how a real player and a filled map get into a server world), "What this changes in each brief" (B1148); B1139's README (B1148 line).
- **Owner files:** the B1148 row of section 4.
- **Work:** the exhibit world made at CI time by each target's server (block entity exhibits, paintings, frames, one of every entity kind, a player with an inventory and a map by the bot or by a written player file, the 25 blocks on 26.4), never committed; each converted by the pinned jar (cached by its hash) through B1142's runner: 26.3 to Bedrock and back, 26.3 to an older Java, 26.4 to 26.3 (pruned, mapped), Bedrock to 26.4 (with the upgrade step), a world with a foreign namespace's blocks to Bedrock (two runs); counted by B1144 and B1141; B1141's reader compared once with the jar's own LevelDB library on the same world; the rates per state, block entity kind, entity kind, biomes, players and maps; the floors of A11 measured again here and pinned (a drop fails); the times and the peak memory on the CI machine; a larger world for the heap rule if the minutes allow; the open questions of the ADR's "To verify at implementation" that CI can answer (`--forceUpgrade` on 26.3, copied data packs, a comparator, the catch-all with `customIdentifiers` off if B1142 could not). Its own workflow if the minutes need it.
- **Exit criteria:** section 3's; green twice; the rates and times in the report for the close.

### B1149 e2e, guide, search, changelog, the user's check list (wave V4; medium)

- **Owner files:** the B1149 row of section 4.
- **Read first:** section 3; ADR 0146's amendment, "Limits added or changed" and A11.
- **Work:** e2e `convert-world-path` (a scratch Java world to Bedrock and back with a fake Chunker process: the panel before the run, the progress with the still-working sign, the report view, a cancel that leaves nothing, a refusal); the guide page `convert-a-world.md` (what converts; **mobs are left behind, also when a Java world goes back a version**; the limits WL1 to WL21 in plain words; 26.4 through 26.3; Chunker, its licence, that it is downloaded once and that its README states it receives funding from Mojang Studios; backups; how a Bedrock world gets a building through `.mcstructure`); `convert-a-world-check.md`, **the user's check list** of A11: open a converted world in a real Bedrock on Windows and on a phone from a `.mcworld` MSM packed; open a back-converted world in single-player and see whether the player has the inventory; hold a carried map and walk; load a `.mcstructure` MSM wrote with a structure block; whether MSM found the Windows folders; convert a world last played in the real Bedrock game to Java; a 26.4 world back to 26.3 and to Bedrock (the biomes); an old Java world forward; golden queries; CHANGELOG `[Unreleased]`; guide index and sidebar.
- **Exit criteria:** section 3's; the e2e green three times under `xvfb-run -a`.

### B1150 Close (wave V5; main session)

ADR 0146 accepted with findings and the parity rates; DESIGN section 24 "Convert a world"; COVERAGE-AUDIT line; ROADMAP ticks and a Milestone Log row; HANDOFF state and the user's questions (the thirteen vetoable defaults, the check list); the handover facts of A9 pointed to from `packages/targets/CLAUDE.md`; the plan's notes moved into the ADR and the plan deleted.

## 6. Reserves

- **B1151** Entities Chunker leaves out, carried by MSM's own pass over the result. WQ5 shows the gap is every mob, in both directions and Java to Java; it is MSM's own work on both editions' entity storage, on the user's word.
- **B1152** A script a person runs on a Bedrock Dedicated Server they downloaded themselves, to open a converted world (WQ15: never a CI download).
- **B1153** Java packs and mods to Bedrock add-ons (`.mcpack`): its own ADR first; ROADMAP "Post-1.0 Ideas".
- **B1154** Worlds older than Java 1.8.8 (McRegion and Alpha) forward.
- **B1155** A box out of a Bedrock world in Copy a building's **From one of my worlds**.

## 7. Notes from implementation

- **Named follow-ups with no brief id** (from the fold): a 26.4 source's biomes rewritten to 26.3's cells in the copy (A2); a carried map's scale set back in a Java result (A3); one run to Bedrock with a mapping in Bedrock's words from the measured table (A4); `-p` for "only this part of the world".
- Briefs add their notes here through the orchestrator.
