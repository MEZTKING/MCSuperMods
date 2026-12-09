# Convert a world: plan and briefs

Orchestrator, 2026-12-09, at commit `e6e1710f` (release 1.5.28 in CI). Design: [ADR 0146](adr/0146-convert-a-world.md) (Proposed: D1 to D10, the spikes' questions WQ1 to WQ16, limits WL1 to WL10). The user's request (2026-12-08): "also make a world convertor from java to bedrock, bedrock to java, and more". Brief ids **B1138 to B1150**, reserves **B1151 to B1155** (B1112 to B1132 are Copy a building's and B1133 to B1137 its reserves). **Order:** Rules on Paper, then Copy a building, then this batch; its two spikes (wave V0) may run earlier where workers are free, since they touch no product file. Waves V2 and later need Copy a building's B1117 (the region writer) and B1123 (the main worker); B1147 needs B1116, B1121 and B1125. The orchestrator folds the spikes' answers into ADR 0146 and the briefs below before wave V1.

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
| W7 | Budgets | ADR 0145 D14 | After Copy a building: first paint ceiling 5,678,564 bytes; renderer at least 40 KB under 20.8 MB. |

## 2. Decisions and questions for the user

The decisions are ADR 0146's D1 to D10; its "Vetoable defaults" lists eight. Work goes ahead on the user's word of 2026-12-08 ("do all the recommended"). Questions only the user can answer, asked at the close with the checks on a real Bedrock device:

1. Is using Chunker (a free, MIT-licensed converter made by Hive Games, downloaded the first time you convert) fine, rather than MSM writing its own converter over many batches?
2. Which Bedrock devices should the guide's check cover (Windows, phone, console)?

**Answered by the user on 2026-12-09** ("do all the recommended", relayed by the coordinator): (1) Convert a world uses Chunker, downloaded on first use, not a converter of MSM's own: ADR 0146 D2 stands. (2) The check on a real Bedrock device covers Bedrock on Windows and a phone, each through a `.mcworld` file (no console); B1149's `convert-a-world-check.md` says so.

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief" and to section 3 of `PLAN-copy-a-building.md` (heavy code in main, versions only in `packages/targets`, the user's worlds read only, plain words, Gradle slots), which all apply.

- **Read first:** root `CLAUDE.md`; ADR 0146 in full; ADR 0145 D4, D7, D10, D11; `packages/interop/CLAUDE.md`; `app/CLAUDE.md` for app briefs; the spikes' reports `docs/reference/spikes/b1138/` and `b1139/` once they exist; section 7.
- **Files only the orchestrator edits** and **files with one owner at a time across all plans**: as `PLAN-copy-a-building.md` section 3.
- **Chunker:** only the release the target's facts pin, downloaded from its GitHub release URL, its SHA-256 checked before it is kept or run; never committed, never in `app.asar` or the installer; run with arguments as an array (no shell), inside a scratch folder MSM made, its output folder new and empty; its MIT notice in About > Licences. A brief that needs another tag stops and reports.
- **No Mojang software or data:** no Bedrock Dedicated Server, client file or pack in the repository or the app; WQ15 decides whether CI may download Bedrock Dedicated Server for checks only.
- **The source world is never written:** every run copies it first; tests check the source's bytes before and after.
- **Bedrock facts** live only in `packages/targets` (`ConversionFacts`, plugin API 1.45.0 by B1140); a Bedrock version literal outside it fails `tools/check-deps` (B1140 adds the pattern).
- **Findable:** words ("convert a world", "java to bedrock", "bedrock to java", "world converter", "mcworld", "mcstructure", "chunker", "downgrade world", "upgrade world", "old world") go to the app's command sentences (B1146); B1149 owns the golden queries.
- **First paint and the renderer:** ceiling **5,679,364 bytes**; shares B1140 200, B1146 600, every other brief 0; the dialog's chunk at most 20 KB; `app.asar` at most +400 KB for the batch.
- **Gradle:** B1148 only (with the dedicated servers); at most two Gradle briefs at once across all plans.

## 4. Waves and the owner of each shared file

| Wave | Briefs (tier, effort) | After | Notes |
|---|---|---|---|
| V0 | **B1138** spike: Chunker on MSM's targets (worker, high) · **B1139** spike: reading Bedrock in MSM (worker, high) | nothing (no product file) | May run beside another batch's wave when two workers are free. |
| Fold | ADR 0146's answers; the briefs amended | B1138, B1139 | The orchestrator. |
| V1 | **B1140** facts and plugin API 1.45.0 (worker, medium) · **B1141** `@msm/interop` `bedrock/`: the reader and `.mcworld` (worker, high) · **B1142** the runner: Chunker and the game's upgrade (worker, high) | the fold; Copy a building's B1115 merged (1.44.0) | Three executors. |
| V2 | **B1143** the measured block tables for `.mcstructure` (worker, medium) · **B1144** the report (worker, medium) · **B1145** the main service and IPC (worker, high) | V1; Copy a building's B1117 and B1123 | Three executors. |
| V3 | **B1146** the dialog and the report view (worker, medium) · **B1147** `.mcstructure` in Copy a building (worker, medium) | B1145 (B1146); B1143 and Copy a building's B1116, B1121, B1125 (B1147) | Two executors. |
| V4 | **B1148** `fixtures/world-converter-parity` and CI (worker, high; Gradle) · **B1149** e2e, guide, search, changelog, the user's check list (worker for e2e, light for the guide; medium) | V3 | Two executors. |
| V5 | **B1150** close (main session) | B1148, B1149 | ADR 0146 accepted with findings, DESIGN section 24, the plan folded in and deleted. |
| Reserve | **B1151** to **B1155** (section 6) | | Only on the main session's or the user's word. |

| Shared file | Owner |
|---|---|
| `docs/reference/spikes/b1138/`, `b1139/` | their spike; read-only from V1 on |
| The plugin API files of `PLAN-copy-a-building.md` section 4's B1115 row (now for 1.45.0); `packages/targets/mc-26.3/src/` and `mc-26.4/src/` conversion facts files (new) and their loader lines; `tools/check-deps/` (the Bedrock version pattern) | B1140 (V1) |
| `packages/interop/src/bedrock/` (new), `src/index.ts` (its export line), `test/bedrock/` (new) | B1141 (V1) |
| `packages/interop/src/convert/` (new: `chunker.ts`, `upgrade.ts`, `copy.ts`), its tests | B1142 (V1); then `convert/report.ts` (new) to B1144 |
| `tools/measure-bedrock-blocks/` (new); the facts files' block tables (the files B1140 made, their table fields only) | B1143 (V2) |
| `packages/interop/src/convert/report.ts`, its tests | B1144 (V2) |
| `app/src/main/platform/convert-world.ts` (new), `app/src/main/ipc.ts`, `app/src/preload/`, `app/src/renderer/src/global.d.ts` (the `convertWorld:*` lines), About > Licences' entry | B1145 (V2) |
| `app/src/renderer/src/convertworld/` (new), `App.tsx` (one lazy mount and commands), `app/src/main/menu.ts` (File > Convert a world…), the palette's list, Home's Play row, Play's instance card's world list (its one button) | B1146 (V3) |
| `packages/plugins/structures/src/formats/mcstructure.ts` (new) and its test; `copybuilding/file/` (the `.mcstructure` line); the building exporter list (its one line) | B1147 (V3) |
| `fixtures/world-converter-parity/` (new), `tools/run-fabric-server/` a new check file, `.github/workflows/` the step or workflow that runs it | B1148 (V4) |
| `app/e2e/convert-world-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `docs/guide/convert-a-world.md`, `docs/guide/convert-a-world-check.md`, `docs/guide/README.md`, the site's sidebar line, `CHANGELOG.md` `[Unreleased]` | B1149 (V4) |

## 5. The briefs

### B1138 Spike: Chunker on MSM's targets (wave V0; worker, high)

- **Purpose:** answer WQ1 to WQ8, WQ11, WQ12 and WQ15 with evidence.
- **Read first:** section 3; ADR 0146 (all); Chunker's README and release notes at the latest tag; `packages/interop/src/server/` (`java.ts`, `paper.ts`).
- **Owner files:** `docs/reference/spikes/b1138/` only (README a section a question, `results/`, throwaway scripts in `scratch/`).
- **Work:** download the latest CLI jar by tag and record its SHA-256 and licence; make Java worlds on the 26.3 and 26.4 servers in a scratch folder (fixed seeds; chests, signs, banners, a lectern, a spawner, every mob kind, frames, paintings, a player with an inventory and a map, a project block from `fixtures/sample-mod`'s content jar); convert each to Bedrock and back, and 26.4 to 26.3; count what came through with throwaway readers or Chunker's own output; time and memory on a 100 MB and a 1 GB world; the unknown-block behaviour and a `-m` mapping; Bedrock Dedicated Server's use in CI (its licence text for automated checks, headless start) as a recommendation, not a download in CI unless the licence clearly allows it.
- **Answers:** each WQ a go, a go with a change, or a no-go with evidence; the facts B1140 needs (tag, URL, hash, format names, paired Bedrock version); "What this changes in each brief"; whether D2 stands.
- **Exit criteria:** every question answered; nothing outside the folder changed; scratch worlds, servers and the jar deleted.
- **Out of scope:** product code.

### B1139 Spike: reading Bedrock in MSM (wave V0; worker, high)

- **Purpose:** answer WQ9, WQ10, WQ13, WQ14 and WQ16.
- **Read first:** section 3; ADR 0146 D5, D7; deepslate's NBT module (little-endian support); `packages/interop/src/world/` as the Java pattern.
- **Owner files:** `docs/reference/spikes/b1139/` only.
- **Work:** on Bedrock worlds Chunker wrote (made in the spike's scratch folder from a Java world made by the spike), a throwaway LevelDB reader and sub-chunk decoder; the key prefixes found; little-endian NBT; `level.dat`'s header; a `.mcworld` packed and its layout; a `.mcstructure` made by Chunker-converted data or written by the spike and read back; the reader's size; Windows' Bedrock world folders from public documentation (marked "(verify at implementation)").
- **Answers:** each WQ with evidence; the reader's design for B1141; whether the measured table of D7 works.
- **Exit criteria:** every question answered; nothing outside the folder changed.

### B1140 Facts and plugin API 1.45.0 (wave V1; worker, medium)

- **Purpose:** ADR 0146 D4.
- **Read first:** section 3; ADR 0146 D4; the B1138 report; how B1115 added 1.44.0.
- **Owner files:** the B1140 row of section 4.
- **Work:** `ConversionFacts` and `Target.loadConversionFacts?` (`@experimental`); 1.45.0 in the API's files; each target's facts (the Chunker release, its format names, the paired and offered Bedrock and Java versions, the Bedrock layout facts from B1139) with empty block tables for B1143; the Bedrock version pattern in `tools/check-deps`.
- **Exit criteria:** section 3's; target tests check the facts' shape and that the hash is 64 hex digits; first paint at most +200 bytes.

### B1141 `@msm/interop` `bedrock/`: the reader and `.mcworld` (wave V1; worker, high)

- **Purpose:** ADR 0146 D5.
- **Read first:** section 3; ADR 0146 D5; the B1139 report.
- **Owner files:** the B1141 row of section 4.
- **Work:** `readBedrockLevel` (name, version, seed, spawn), `listBedrockChunks`, `readBedrockChunk` (blocks by palette, biomes, block entities), `countBedrockWorld` (blocks by name, block entities by kind, entities by kind, players, maps, per dimension), `readMcworld` and `writeMcworld`; pure over an injected file reader; never throws (`BedrockReadError` codes); fixtures made by the test or by B1138's method, never a Mojang file.
- **Exit criteria:** section 3's; the reader reads every fixture; its size reported for `app.asar`.

### B1142 The runner: Chunker and the game's upgrade (wave V1; worker, high)

- **Purpose:** ADR 0146 D2 and D3's running parts.
- **Read first:** section 3; ADR 0146 D2, D3; the B1138 report; `packages/interop/src/server/paper.ts` (`cachedPaperServer`) and `java.ts`.
- **Owner files:** the B1142 row of section 4.
- **Work:** `cachedChunker` (download by the facts' URL, SHA-256 checked, cached; a downloader injected); `chunkerArguments` (input, output, format, the mapping file of MSM's blocks); `runChunker` over an injected process starter with progress and cancel; `upgradeWithServer` (the target's server on a copy with `--forceUpgrade` and `--eraseCache`, through `server/`); `copyWorld` into a scratch folder; free-space check (three times the world).
- **Exit criteria:** section 3's; tests with a fake process and a fake download (hash refused, cancel cleans the output, the source untouched).

### B1143 The measured block tables for `.mcstructure` (wave V2; worker, medium)

- **Purpose:** ADR 0146 D7's tables, made by `tools/measure-bedrock-blocks/`.
- **Read first:** section 3; ADR 0146 D7; the B1139 report (WQ16); Copy a building's `writeWorldBox` (B1117).
- **Owner files:** the B1143 row of section 4.
- **Work:** the tool (every block state of the target into a Java world, Chunker to Bedrock, B1141's reader back, then the inverse by converting back); the tables in both targets' facts; the share of states that map one to one, reported.
- **Exit criteria:** section 3's; the tool reproduces the files on a second run; target tests check every Java state of the target has a row.

### B1144 The report (wave V2; worker, medium)

- **Purpose:** ADR 0146 D6.
- **Owner files:** `packages/interop/src/convert/report.ts`, its tests.
- **Work:** `conversionReport(sourceCounts, resultCounts, chunkerLog, msmMappings, limits)` to a sorted plain-words text and a structured summary for the dialog; the sampling rule above WQ12's size, said in the report; the redstone line when the world has redstone components.
- **Exit criteria:** section 3's; golden reports for three fixture pairs; no ids in the plain text but block names as the game shows them (the names from the facts, not the jar).

### B1145 The main service and IPC (wave V2; worker, high)

- **Purpose:** ADR 0146 D8's main side.
- **Owner files:** the B1145 row of section 4.
- **Work:** `convert-world.ts` with the `convertWorld:*` channels; sources (locations' worlds, a chosen folder, a Bedrock folder MSM finds, a `.mcworld`); the backup (always), the copy, the run (Chunker or the upgrade), the counts, the report written into the result; cancel; bounded answers; About > Licences' Chunker entry.
- **Exit criteria:** section 3's; main tests with fakes for every channel and refusal; `smoke:packaged` lists the channels.

### B1146 The dialog and the report view (wave V3; worker, medium)

- **Owner files:** the B1146 row of section 4.
- **Work:** **Convert a world…** in File, the palette, Home's Play row and Play's instance card; the dialog (From, To, Where, the space it needs, **Convert**, progress, **Cancel**); the report view (counts, **Blocks that changed**, **Left out**, **Open the new world's folder**); plain words for each refusal (no Java, not enough space, an unsupported version, a world open in the game).
- **Live view:** the report fills as the run goes; the result's top-down map (ADR 0145's heights map for Java results, the Bedrock reader for Bedrock) when it ends.
- **Exit criteria:** section 3's; first paint at most +600 bytes; the chunk at most 20 KB.

### B1147 `.mcstructure` in Copy a building (wave V3; worker, medium)

- **Owner files:** the B1147 row of section 4.
- **Work:** `readMcstructure` and `writeMcstructure` in `@msm/plugin-structures/formats` through the target's measured tables; **From a file** takes `.mcstructure`; **Export this building…** offers **Bedrock structure (.mcstructure)**; unmapped states replaced by ADR 0145 D7's rule and named.
- **Exit criteria:** section 3's; a round trip of a building through `.mcstructure` equal except for the named replacements.

### B1148 `fixtures/world-converter-parity` and CI (wave V4; worker, high; Gradle)

- **Owner files:** the B1148 row of section 4.
- **Work:** ADR 0146 D9's worlds (made by the servers and the region writer at CI time, never committed as world files over a few MB), each converted each way and back; the measured rates per state, block entity kind, entity kind, biomes, players and maps; floors pinned (a drop fails); the CI step (in its own workflow if its minutes need it, with the Chunker jar cached by hash).
- **Exit criteria:** section 3's; green twice; the rates in the report for the close.

### B1149 e2e, guide, search, changelog, the user's check list (wave V4; worker for e2e, light for the guide; medium)

- **Owner files:** the B1149 row of section 4.
- **Work:** e2e `convert-world-path` (a scratch Java world to Bedrock and back with a fake Chunker process, the report view, a refusal); the guide page `convert-a-world.md` (what converts, the limits WL1 to WL10, Chunker and its licence, backups); `convert-a-world-check.md` (a converted world on a real Bedrock device and back, a 26.4 world back to 26.3, an old Java world forward); golden queries; CHANGELOG `[Unreleased]`; guide index and sidebar.
- **Exit criteria:** section 3's; the e2e green three times under `xvfb-run -a`.

### B1150 Close (wave V5; main session)

ADR 0146 accepted with findings and the parity rates; DESIGN section 24 "Convert a world"; COVERAGE-AUDIT line; ROADMAP ticks and a Milestone Log row; HANDOFF state and the user's questions; the plan's notes moved into the ADR and the plan deleted.

## 6. Reserves

- **B1151** Entities Chunker leaves out, carried by MSM's own pass over the result (if WQ5 shows a gap worth it).
- **B1152** Bedrock Dedicated Server in CI to open every converted world (if WQ15 allows it).
- **B1153** Java packs and mods to Bedrock add-ons (`.mcpack`): its own ADR first; ROADMAP "Post-1.0 Ideas".
- **B1154** Worlds older than Java 1.8.8 (McRegion and Alpha) forward.
- **B1155** A box out of a Bedrock world in Copy a building's **From one of my worlds**.

## 7. Notes from implementation

(Empty: briefs add their notes here through the orchestrator.)
