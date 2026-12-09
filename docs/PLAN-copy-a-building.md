# Copy a building: plan and briefs

Orchestrator, 2026-12-08, at commit `e6e1710f` (release 1.5.28 in CI). Design: [ADR 0145](adr/0145-copy-a-building.md) (Proposed: D1 to D15, the spikes' questions CQ1 to CQ18, limits CL1 to CL10). The user's request (2026-12-08): "make an application which is able to look at any building/structure and replicate it and is able to bring it straight to our minecraft world./ other schematics". Brief ids **B1112 to B1132**, reserves **B1133 to B1137** (B1096 to B1108 are Rules on Paper's and B1109 to B1111 its reserves; B1138 onward belong to the world converter, `PLAN-world-converter.md`). **Order:** after Rules on Paper; wave K0 (three spikes) may start while Rules on Paper's later waves run, when a worker and a Gradle slot are free (section 4). The orchestrator folds the spikes' answers into ADR 0145 and the briefs below before wave K1.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| "replicate ... other schematics" | `.litematic`, legacy `.schematic` and Sponge v1 read; whole-building `.schem` and `.litematic` written | B1112, B1113, B1115, B1116, B1121 |
| "look at any building/structure" | A box out of one of the user's worlds, all three dimensions, with block entities and frames | B1112, B1117, B1123, B1126 |
| (the main session's reading) | 3D models voxelised with block colours from the user's jar | B1113, B1118, B1119, B1123, B1125 |
| (the main session's reading) | Photos to a building plan, read by the AI helper with the user's key, fixed by hand | B1114, B1120, B1124, B1127 |
| "bring it straight to our minecraft world" | **Put it in my world**: in the game by a data pack function, or straight into a closed save with a backup and **Take it back out** | B1112, B1117, B1121, B1122, B1123, B1129 |
| Everything visible live | `msm:building`'s assembled view, Walk in it, Try it, the review and plan views | B1121, B1125, B1127, B1128 |

**Not in scope:** Axiom `.bp` (B1133), Bedrock `.mcstructure` (B1134, or the world converter's B1147), a selection wand in the game (B1135), a compact block layout for large templates (B1136), photogrammetry of any kind, fetching anything from the web or a map service, any version or release step (the main session bumps versions and cuts releases; no brief touches `app/package.json`'s version, any `mod_version`, the CHANGELOG's release sections or anything `release.sh` reads).

## 1. What was checked, and what is true in the code

| # | Subject | Verified in | Finding |
|---|---|---|---|
| C1 | Structure I/O | `packages/plugins/structures/src/nbt/` (`binary.ts`, `block-state.ts`, `schem.ts`, `structure-template.ts`), `src/importers.ts`, `src/exporters.ts` | Vanilla `.nbt` read and write (both palette key styles), Sponge `.schem` v2 and v3 read, v3 write; `MAX_RECOMMENDED_SIZE` 48; import runs in the renderer through `app/src/renderer/src/session/importers.ts`. |
| C2 | The template layout | ADR 0021 D1; `examples/starters/skyblock/content/msm_starter/structure/sky_survival/island.json` | `blocks` are `[x, y, z, i]` tuples printed over six lines: about 50 bytes a block in a project file. |
| C3 | World reading | `packages/interop/src/world/` (`area.ts` 405 lines, `chunk.ts`, `region.ts`, `level.ts`, `map-export.ts`, `worldgen-settings.ts`) | `readWorldArea` reads 48 by 32 by 48 of the Overworld, 1.18+ layout; no writer; no entities beyond positions (`parseEntityChunk`). |
| C4 | Backups and Play | `app/src/main/platform/world-backups.ts`, `play.ts`; `packages/interop/src/fabric/dev-session.ts` (`DevRequestAction` is `reload`, `reopen`, `quit`) | Backups per ADR 0102; no request runs a function. |
| C5 | Live views and Try it | `app/src/renderer/src/liveviews/structures/assembly/`, `terrain/walk-in.ts`, `tryit/grounds.ts` (`kind: 'structure'`) | The assembly view and Walk in it take an assembly; One of my buildings takes a template id. |
| C6 | Pictures and the AI helper | ADR 0048 D3 (`AiStartRequest.images`, four pictures); `components/art/DrawPictureDialog.tsx` (Match my picture); `packages/ai/src/prompt/` | Pictures re-encoded in the renderer; the prompt at 110,295 of 110,300 characters. |
| C7 | Layers | `tools/check-deps/layers.json` | Plugins may use the plugin API, schemas and targets only; a new package needs a line. |
| C8 | Budgets | B1098's DEVLOG entry; PLAN-rules-on-paper section 3 | First paint 5,675,782 bytes (Rules on Paper's ceiling 5,676,364; stop line 5,767,168); renderer about 185 KB under 20.8 MB, kept at least 150 KB under by Rules on Paper; `app.asar` about 29.9 MB (stop line 31 MB). |

## 2. Decisions and questions for the user

The decisions are ADR 0145's D1 to D15; its "Vetoable defaults" lists ten defaults put to the user at the close. **Answered by the user on 2026-12-08 ("do all the recommended"):** both photos of real buildings and buildings in the user's own worlds are in scope, including a server world folder the user points at (**Choose a world folder…**, ADR 0145 D4; B1117 and B1126 carry it); the three questions below take the recommended answer (inside MSM; the rough photo building is wanted; **Straight into the save** offered as D11 guards it). They are kept for the record:

1. Is **Copy a building** inside MSM what you meant, or did you want a separate program?
2. For photos: is a building that is right in shape, size, roof and colours, but not in its details, useful enough (it needs your own AI key to read the photos; without one you draw the plan by hand beside them)?
3. Should MSM ever write straight into a save (only with the game closed, always with a backup), or only put buildings in through the game?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, no new third-party dependency: ADR 0145 D14 allows none).

- **Read first:** root `CLAUDE.md`; ADR 0145 in full; ADR 0021; `packages/plugins/CLAUDE.md` and `packages/interop/CLAUDE.md` for package briefs; `app/CLAUDE.md` for app briefs; `engine-mod/CLAUDE.md` for B1112, B1122 and B1130; the spikes' reports `docs/reference/spikes/b1112/`, `b1113/`, `b1114/` (once they exist); the last DEVLOG entry; section 7 of this plan.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`. Section 4 names this plan's owner of each; none runs while a Rules on Paper brief owns the same file.
- **Heavy code stays out of the renderer (D10):** readers, writers, the voxeliser, the plan generator, the colour table and world I/O run in main's worker; the renderer imports only types from `@msm/buildings` and `@msm/plugin-structures/formats` (a test in B1123 fails a value import from either in `app/src/renderer/`).
- **Versions:** version facts only in `packages/targets` (`BuildingFacts`, plugin API 1.44.0 by B1115, additive); no `26.<n>` literal outside it (`tools/check-deps`); data versions come from `target.dataVersion` or the facts.
- **Measured, not copied (D8):** no table from WorldEdit, Amulet, ViaVersion, Litematica or the Minecraft Wiki is copied; formats are implemented from their documentation and our own test files; a reader never reads a format's source code into the repository.
- **The user's worlds:** read only inside a known location's `saves/` or a world folder the user chose through the open dialog (real paths, as `try-it-worlds.ts` does; a chosen folder must hold `level.dat`); written only by B1123's `placeInSave` and `takeBackOut`, after a backup, with the game closed; tests use worlds made by the test or by the dedicated server in a scratch folder, never a user's.
- **Live view (ADR 0145 D13):** each app brief says what the user sees change and after which edit, and how fast (D14's times).
- **Findable:** new words ("copy a building", "schematic", "litematic", "litematica", "worldedit", "mcedit", "import a build", "copy from my world", "3d model", "voxel", "gltf", "obj", "stl", "photo", "picture of a building", "put it in my world", "place in world", "paste build") go to `@msm/plugin-structures`' `src/search.ts` (B1121) and the app's command sentences (B1125); B1131 owns the golden queries.
- **Plain words:** British English, no ids in the default view; ids, piece names and file names under **More options**; every user-facing sentence goes into the notes for B1131.
- **First paint and the renderer (D14):** every app brief, B1115 and B1121 measure first paint and the renderer total from an empty `app/out` before and after (`pnpm --filter @msm/app build`, `node tools/check-size/index.ts`) and report both and each new chunk. Batch ceiling **5,678,564 bytes**; shares: B1115 200, B1121 900, B1124 300, B1125 500, B1128 300, every other brief 0. Renderer shares (lazy chunks): B1125 30 KB, B1126 15 KB, B1127 30 KB, B1128 15 KB, B1129 20 KB; the renderer total at least 40 KB under 20.8 MB at the close. `app.asar` at most +800 KB for the batch (B1123 and B1115 report it). A brief over its share, the ceiling or a stop line stops and reports.
- **The AI prompt** is full: B1124 adds its topic and records the raise in its notes for ADR 0125 D7 (the orchestrator writes the line); nobody else touches the prompt.
- **Gradle:** at most two Gradle briefs at once across all plans (this plan: B1112, B1115, B1122, B1130); never `./gradlew --stop`; JDK 25; `-Dorg.gradle.internal.repository.max.retries=8` when Maven Central answers 429.
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, the touched packages' tests, `node tools/check-deps/index.ts`; Gradle briefs `JAVA_HOME=<jdk 25> ./gradlew build` in `engine-mod` (with `-Pmc=26.4`) and `./gradlew -p parity build` where they touch it; app briefs the size check above; build outputs and scratch worlds deleted before reporting.
- **Tiers:** "worker" is the default implementation model of root `CLAUDE.md`'s Agent workflow, "light" the smaller one it allows for docs and mechanical parts; a stuck brief is rerun on the worker tier at high effort.

## 4. Waves and the owner of each shared file

At most five executors at once across all plans; at most two Gradle briefs at once.

| Wave | Briefs (tier, effort) | After | Notes |
|---|---|---|---|
| K0 | **B1112** spike on the game (worker, high; Gradle and the dedicated server) · **B1113** spike in the app (worker, high) · **B1114** spike: the photo route's plans (worker, medium) | Rules on Paper's wave P1 merged (no shared file; B1112 needs a Gradle slot) | Three executors, no shared file. |
| Fold | ADR 0145's answers, the decisions marked "after the spike", the briefs below amended | B1112 to B1114 | The orchestrator. |
| K1 | **B1115** facts and plugin API 1.44.0 (worker, medium; Gradle) · **B1116** the formats (worker, medium) · **B1117** world box, heights and the region writer (worker, high) · **B1118** `@msm/buildings`: the model, pieces, replacements, colours (worker, medium) | the fold; Rules on Paper's B1098 merged (1.43.0) | Four executors, one Gradle. |
| K2 | **B1119** the voxeliser (worker, medium) · **B1120** the building plan and its generator (worker, high) · **B1121** the kind `msm:building` (worker, medium) · **B1122** Play's `run_function` and the player's place (worker, medium; Gradle) | B1115, B1116, B1118 | Four executors; B1122 not beside two other Gradle briefs. |
| K3 | **B1123** the main service, the worker and IPC (worker, high) · **B1124** the AI helper's plan tool (worker, medium) | B1116 to B1121 (B1123); B1120 (B1124) | Two executors. |
| K4a | **B1125** the dialog, From a file, From a 3D model, the review step, the entry points (worker, medium) | B1123 | Owns `App.tsx` for this plan. |
| K4b | **B1126** From one of my worlds (worker, medium) · **B1127** From photos and the plan editor (worker, medium) · **B1128** the Building Studio and its live views (worker, medium) · **B1129** Put it in my world (worker, high) | B1125; B1122 (B1129); B1124 (B1127) | Four executors. |
| K5 | **B1130** `fixtures/sample-buildings` and parity on the game (worker, high; Gradle) · **B1131** e2e, guide, search, changelog, the user's check list (worker for e2e, light for the guide; medium) | K4b | Two executors. |
| K6 | **B1132** close (main session) | B1130, B1131 | ADR 0145 accepted with findings, DESIGN section 23, the plan folded in and deleted. |
| Reserve | **B1133** to **B1137** (section 6) | | Only on the main session's or the user's word. |

The shared files and who owns each (anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them; "then" passes a file on only after the earlier owner has merged):

| Shared file | Owner |
|---|---|
| `docs/reference/spikes/b1112/`, `b1113/`, `b1114/` | their spike; read-only from K1 on |
| `packages/plugin-api/src/target.ts`, `index.ts`, `version.ts`, `package.json` (its version only), `CHANGELOG.md`, the API report, `test/types.test.ts`, `test/define-plugin.test.ts`; `app/src/renderer/src/components/plugins/dev/api-stability.ts`; `packages/plugin-kit/src/api-stability.ts`; `packages/core/test/registry.test.ts` (the version); `packages/targets/mc-26.3/src/` and `mc-26.4/src/` building facts files (new) and their loader line in each target's `index.ts`; new `tools/measure-building-facts/` | B1115 (K1); read-only after |
| `packages/plugins/structures/src/formats/` (new), `package.json` (the `./formats` export only), `test/formats/` (new) | B1116 (K1); then `src/formats/` read-only but for B1121's building-level writers |
| `packages/interop/src/world/` new files (`box.ts`, `heights.ts`, `write.ts`, `lock.ts`, `entities.ts`) and `world/index.ts`; `area.ts` and `chunk.ts` only for shared helpers moved without changing behaviour; `test/world/` new files | B1117 (K1) |
| `packages/buildings/` (new package: `package.json`, `src/index.ts`, `src/model/`, `src/colours/`, `tsconfig.json`, `CLAUDE.md`), `tools/check-deps/layers.json` (its one line), `pnpm-workspace` entries if needed | B1118 (K1); then `src/models/` to B1119 and `src/plan/` to B1120 (each adds its subpath export to `package.json`, B1119 first, B1120 after it merges) |
| `packages/plugins/structures/src/kinds/` (the new `building.ts` and `index.ts`), `src/lowering/` (new `building.ts` and `index.ts`), `src/validators.ts`, `src/search.ts`, `src/exporters.ts`, `src/index.ts`; the schema `msm:building` where `msm:world_design`'s lives; `packages/schemas` built-in kind lists if the kind needs a line | B1121 (K2) |
| `engine-mod/` dev-mode request and status files; `packages/interop/src/fabric/dev-session.ts` and its test | B1122 (K2) |
| `app/src/main/platform/copy-building.ts`, `copy-building-worker.ts` (new), `app/src/main/ipc.ts` (the `copyBuilding:*` lines), `app/src/preload/` (the same), `app/src/renderer/src/global.d.ts` (the same), `app/electron.vite.config.ts` (the worker entry only) | B1123 (K3) |
| `packages/ai/src/tools/` (the new tool's file and the catalogue line), `packages/ai/src/prompt/buildings.md` (new), the prompt's pinned hashes and budget constant, `app/test/ai-prompt-truth-buildings.test.ts` (new), the tray card's renderer file for the tool | B1124 (K3) |
| `app/src/renderer/src/App.tsx` (one lazy mount and the commands), `app/src/main/menu.ts` (File > Copy a building…), the palette's command list, Home's Make row card list, `app/src/renderer/src/copybuilding/` (new: shell, `sources.ts`, `file/`, `model/`, `review/`) | B1125 (K4a); `App.tsx` passes to B1131 after K4b |
| `app/src/renderer/src/copybuilding/world/` | B1126 |
| `app/src/renderer/src/copybuilding/photos/`, `copybuilding/plan/` | B1127 |
| `app/src/renderer/src/studios/structures/BuildingStudio.tsx` (new), `studios/studio-registry.ts` (its line), `StructureStudio.tsx` (**Replace from…** and **Part of a building** lines only), `liveviews/structures/assembly/` (taking a building), `tryit/grounds.ts` and `GroundPicker.tsx` (a building for One of my buildings) | B1128 |
| `app/src/renderer/src/copybuilding/place/` (new), `tryit/` ghost overlay files (new) | B1129 |
| `fixtures/sample-buildings/` (new), `engine-mod/parity/` new test class, `tools/run-fabric-server/` a new check file and its line in the tool's list, `.github/workflows/` the step that runs it | B1130 (K5) |
| `app/e2e/copy-a-building-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `docs/guide/copy-a-building.md`, `docs/guide/copy-a-building-check.md`, `docs/guide/README.md`, `docs/site/.vitepress/config.ts` (the sidebar line), `CHANGELOG.md` `[Unreleased]` | B1131 (K5) |

## 5. The briefs

### B1112 Spike: formats, saves and `place template` on the game (wave K0; worker, high; Gradle and the dedicated server)

- **Purpose:** answer CQ1 to CQ11 on both targets with evidence, so the briefs build on measured facts.
- **Read first:** section 3; ADR 0145 (all, CQ1 to CQ11); `packages/interop/src/world/`; `tools/run-fabric-server/` (how it makes a server folder, runs GameTests and checks); `engine-mod/parity/` (a parity GameTest); ADR 0021's note on palette keys (B547 Y12).
- **Owner files:** `docs/reference/spikes/b1112/` only (README with one section a question, `results/`, throwaway scripts under `docs/reference/spikes/b1112/scratch/` that no build references).
- **Work:** for each question, the smallest experiment on a 26.3 and a 26.4 server made in a scratch folder: write files with a throwaway writer, start the server, read back with GameTest or with the interop readers; time what CQ9 asks; for CQ2 and CQ3 produce a first draft of the legacy and rename tables and the method `tools/measure-building-facts/` will use; for CQ10, how a held lock looks to another process on Linux, and the Windows behaviour from Minecraft's documented lock (marked "(verify at implementation)" if not checkable here).
- **Answers:** each CQ a go, a go with a change, or a no-go with its evidence file; "What this changes in each brief" (B1115 to B1130), including the exact chunk fields a write must change (CQ5, CQ6) and whether the legacy format stays in the batch (CQ2).
- **Live view:** none (a spike).
- **Exit criteria:** every question answered; no file outside `docs/reference/spikes/b1112/` changed; scratch servers and worlds deleted.
- **Out of scope:** product code; ADR 0145 and this plan.
- **Not beside:** two other Gradle briefs of any plan.

### B1113 Spike: the app side (wave K0; worker, high)

- **Purpose:** answer CQ12 to CQ15.
- **Read first:** section 3; ADR 0145 D9, D10, D14; `app/electron.vite.config.ts`; `app/src/main/platform/try-it-worlds.ts` (how main reads saves); `tools/check-size/`; `app/CLAUDE.md`'s budget lines.
- **Owner files:** `docs/reference/spikes/b1113/` only (a throwaway branch of the app may be built but nothing of it is committed outside that folder).
- **Work:** a throwaway worker entry in main built by electron-vite and run in `dist:dir` and `smoke:packaged` (CQ12: entry, cancel, memory at 500,000 blocks); `nativeImage` decode of PNG and JPEG at 4096 pixels (CQ13); the sample files the fixtures can use, each with its licence (CQ14: our own files first; any CC0 file with its source page); a project with 500,000 blocks in 220 pieces: load, save, element list, the structure preview's frame time, memory (CQ15).
- **Answers:** each CQ with numbers; the worker pattern B1123 follows; whether D9's limits stand.
- **Exit criteria:** every question answered; nothing outside the folder committed; `app/out` deleted.
- **Out of scope:** product code.

### B1114 Spike: the photo route's plans (wave K0; worker, medium)

- **Purpose:** answer CQ16 to CQ18: is the plan of D6 rich enough, and how large is its tool schema.
- **Read first:** section 3; ADR 0145 D6; `packages/ai/src/tools/` (how a proposal tool is declared and checked) and `packages/ai/src/prompt/` (topic files, budget); `app/src/renderer/src/liveviews/structures/` (to render pictures of a template headless, as `ui-shots` or the structure tests do).
- **Owner files:** `docs/reference/spikes/b1114/` only.
- **Work:** a throwaway plan schema and generator (D6's masses, roofs, openings, extras) in the spike folder; the twelve buildings of CQ16 written as plans from plain descriptions the spike writes itself (no copied photos); a picture of each from two sides; the JSON schema the tool would take and its size; a scripted tool call's input checked against it; a by-hand session of five buildings noting which fields were changed (CQ18).
- **Answers:** the twelve pictures with the orchestrator's verdict left blank for the fold; the schema and its character count; a proposed prompt topic within 2,500 characters; the editor's field order.
- **Exit criteria:** every question answered; nothing outside the folder changed.
- **Out of scope:** product code; any call to a real model.

### B1115 Facts and plugin API 1.44.0 (wave K1; worker, medium; Gradle)

- **Purpose:** ADR 0145 D8: `BuildingFacts` on both targets, loaded on first use, from the measuring tool.
- **Read first:** section 3; ADR 0145 D8; the B1112 report (CQ2 to CQ9, CQ11); `packages/plugin-api/CLAUDE.md`, `packages/targets/CLAUDE.md`; how 1.24.0 added `loadJavaProject` (ADR 0126) and how vendored data is gzipped (ADR 0123).
- **Owner files:** the B1115 row of section 4.
- **Work:** `BuildingFacts` and `Target.loadBuildingFacts?` (`@experimental`) in the plugin API; 1.44.0 in `version.ts`, `package.json`, the CHANGELOG, the API report and the stability lists; `tools/measure-building-facts/` (writes the old-format world, runs the target's server through `tools/run-fabric-server`'s helpers, reads back, writes the facts files sorted); the facts files for 26.3 and 26.4 as the tool writes them, gzipped like vendored data; each target's loader.
- **Live view:** none.
- **Exit criteria:** section 3's; the tool reproduces the committed files byte for byte on a second run; target tests check every legacy entry names a block state of that target and every rename's new name exists; first paint at most +200 bytes; the tables are in a lazy chunk (named in the report).
- **Out of scope:** any reader using the facts (B1116, B1118).

### B1116 The formats (wave K1; worker, medium)

- **Purpose:** ADR 0145 D3: `.litematic` read and write, legacy `.schematic` read, Sponge v1 read, the whole-building `.schem` v3 writer, in `@msm/plugin-structures/formats`.
- **Read first:** section 3; ADR 0145 D3, D7; ADR 0021; the B1112 report (CQ1, CQ2) and the B1113 report (CQ14); `src/nbt/` of the plugin.
- **Owner files:** the B1116 row of section 4.
- **Work:** a common result type `CopiedBlocks` (box size, palette of block-state strings, blocks, block entities and entities as SNBT, the file's data version, author and name when present) and one function a format: `readLitematic`, `writeLitematic` (one region), `readLegacySchematic(bytes, legacyFacts)`, `readSchem` for v1 (v2 and v3 call the existing code), `writeSchem` for a whole building; all pure and synchronous over bytes; never throw (problems with codes `structures.format-*`); the subpath export `./formats`; fixtures written by the tests themselves plus B1113's licensed samples.
- **Live view:** none here (the review step, B1125).
- **Exit criteria:** section 3's; a round trip per writable format byte-stable; every B1112 sample read to the block the game placed; a 500,000-block file read in under the time D14 gives (measured in the test, reported); first paint unchanged (the subpath is not imported by first paint, checked by B1123's test later and by a grep here).
- **Out of scope:** the building kind (B1121); main and IPC (B1123).

### B1117 World box, heights and the region writer (wave K1; worker, high)

- **Purpose:** ADR 0145 D4 and D11's interop parts: `readWorldBox`, `readWorldHeights`, `writeWorldBox`, `isWorldOpen`.
- **Read first:** section 3; ADR 0145 D4, D9, D11; the B1112 report (CQ4 to CQ7, CQ10, CQ11); `packages/interop/src/world/` all; `packages/interop/CLAUDE.md`.
- **Owner files:** the B1117 row of section 4.
- **Work:** `readWorldBox(readFile, worldDir, { dimension, from, to })` (a world in a location's `saves/` or a folder the user chose, a server's world with Bukkit-style dimension folders included) returning `CopiedBlocks`-shaped data (the type re-declared here or imported from `@msm/plugin-api` if B1115 put it there; never from a plugin) with block entities and the entity files' frames, stands and paintings; `readWorldHeights(readFile, worldDir, { dimension, centre, radius })` (top block and height per column from the height maps); `writeWorldBox(fs, worldDir, blocks, { dimension, at, turn, facts })` writing chunks as B1112 says, refusing missing or not-full chunks and other data versions, returning the covered blocks first so the caller can save them; `isWorldOpen(fs, worldDir)`; every write through a temporary file and one rename a region file.
- **Live view:** none here.
- **Exit criteria:** section 3's; tests on worlds built by the test (a synthetic region file) for every dimension folder style, every refusal and a write then read back equal; the server check of the written world is B1130's.
- **Out of scope:** backups, IPC, the app.

### B1118 `@msm/buildings`: the model, pieces, replacements and colours (wave K1; worker, medium)

- **Purpose:** ADR 0145 D2, D7, D9 and D5's colour rule as one pure package.
- **Read first:** section 3; ADR 0145 D2, D5, D7, D9; `packages/search/` as an example of a small pure package (its `package.json`, `tsconfig.json`, `CLAUDE.md`); the colour maths of Match my picture in `@msm/plugin-library` (for the test vectors only).
- **Owner files:** the B1118 row of section 4.
- **Work:** the package (layers line: `@msm/plugin-api`, `@msm/plugin-structures`); `src/model/`: turn, mirror, trim, the origin, split into pieces of at most 48 cubed (`piece_<i>_<j>_<k>`), the `msm:building` data and its pieces' `minecraft:structure_template` data, the stats; `src/model/replace.ts`: D7's four-step rule given the target's block list, the facts and a colour table, returning `replaced`; `src/colours/`: CIELAB, a `BlockColourTable` built from block textures' pixels passed in (side and top averages), nearest by colour within a chosen set; `CLAUDE.md`; stub subpaths `./models` and `./plan` left for B1119 and B1120 (declared, not written).
- **Live view:** none here.
- **Exit criteria:** section 3's; the same test vectors as the library's colour maths; a split and join round trip equal; every replacement carries its reason.
- **Out of scope:** reading files (B1116, B1117), models (B1119), plans (B1120).

### B1119 The voxeliser (wave K2; worker, medium)

- **Purpose:** ADR 0145 D5: glTF and GLB, OBJ with MTL, STL and `.bbmodel` cubes to blocks.
- **Read first:** section 3; ADR 0145 D5; the B1113 report (CQ13); `packages/interop/src/blockbench/` (the `.bbmodel` reader); B1118's package.
- **Owner files:** `packages/buildings/src/models/`, its tests, the `./models` export in `package.json`.
- **Work:** the readers (images arrive as decoded pixels from the caller; Draco, meshopt, skins refused with codes `buildings.model-*`); surface voxelisation at a size; Hollow and Solid; the colour sampled per block; `.bbmodel` through a small adapter that takes the existing reader's cubes (passed in by the caller, so no `@msm/interop` dependency).
- **Live view:** none here (B1125).
- **Exit criteria:** section 3's; a cube, a sphere, a textured house model made by the test give known block counts and colours; a 32-block voxelisation inside D14's 2 s in the test.
- **Out of scope:** main, the app.

### B1120 The building plan and its generator (wave K2; worker, high)

- **Purpose:** ADR 0145 D6 part 1: the plan schema and the deterministic generator.
- **Read first:** section 3; ADR 0145 D6; the B1114 report (all); B1118's package.
- **Owner files:** `packages/buildings/src/plan/`, its tests, the `./plan` export in `package.json`; `docs/reference/copy-a-building/plans/` (pictures of the twelve buildings as generated).
- **Work:** the schema (as the fold leaves it) with a JSON Schema export for B1124; `buildPlan(plan, blockList, colourTable)` to blocks; the block families with stairs and slabs found from the block list; the twelve reference plans as tests (block counts pinned) and pictures.
- **Live view:** none here (B1127).
- **Exit criteria:** section 3's; the same plan gives the same blocks; every field of the schema changes the output (a test a field); a rebuild inside D14's 300 ms for the largest reference plan.
- **Out of scope:** the AI tool (B1124), the editor (B1127).

### B1121 The kind `msm:building` (wave K2; worker, medium)

- **Purpose:** ADR 0145 D2 and D12: the kind, its lowering, validators, search words and the building-level exporters.
- **Read first:** section 3; ADR 0145 D2, D12; the B1112 report (CQ8, CQ9); `packages/plugins/CLAUDE.md`; how `msm:world_design` was added (B922's DEVLOG entry); `src/exporters.ts`.
- **Owner files:** the B1121 row of section 4.
- **Work:** the kind and its MSM mcdoc schema; lowering to the four functions (with what CQ8 and CQ9 require for loading and spreading); the four validators; search words (section 3); exporters **Building as Sponge schematic**, **Building as Litematica schematic** and the pieces as `.nbt`, using B1116's writers; goldens for a small building.
- **Live view:** the kind's preview hook declared (`previewKind` as the structure kinds use), drawn by B1128.
- **Exit criteria:** section 3's; the lowered functions pass the offline function checker on both targets; first paint at most +900 bytes; the exporters' output read back by B1116's readers equal.
- **Out of scope:** the Studio (B1128).

### B1122 Play's `run_function` and the player's place (wave K2; worker, medium; Gradle)

- **Purpose:** ADR 0145 D11: the request action `run_function` and the player's dimension and position in `status.json`.
- **Read first:** section 3; ADR 0084 D3 to D6; ADR 0145 D11; `packages/interop/src/fabric/dev-session.ts`; `engine-mod/CLAUDE.md` and the runtime's dev-mode request handling.
- **Owner files:** the B1122 row of section 4.
- **Work:** `run_function` with `function`, `dimension`, `position`, `turn`; the runtime runs it as the server at permission level 2, only for `<project namespace>:build/...`, and answers in `status.json` (`done`, or the reason); `status.json` gains `player` (`dimension`, `x`, `y`, `z`) while a player is in the world; types, builders and parsers in `dev-session.ts`.
- **Live view:** none here (B1129 shows it).
- **Exit criteria:** section 3's; a GameTest on both versions running a function placed by the request at a position; a refused function outside `build/`; `dev-session.ts` tests.
- **Out of scope:** the app (B1129).
- **Not beside:** two other Gradle briefs.

### B1123 The main service, the worker and IPC (wave K3; worker, high)

- **Purpose:** ADR 0145 D10 and D11's main side.
- **Read first:** section 3; ADR 0145 D4, D5, D10, D11; ADR 0102; the B1113 report (CQ12, CQ13); `app/src/main/platform/try-it-worlds.ts`, `world-backups.ts`, `play.ts`, `ipc.ts`; `app/CLAUDE.md`'s IPC rules.
- **Owner files:** the B1123 row of section 4.
- **Work:** `copy-building.ts` and its worker: the `copyBuilding:*` channels of D10; the block colour table from the asset cache (a derived file beside the cache, rebuilt when the cache's jar changes); `placeInSave` (lock check, data version check, backup per ADR 0102 that cannot be skipped, covered blocks saved as `placed-<stamp>.nbt`, write, answer with the backup's name) and `takeBackOut`; `installForGame` (backup per `backups.beforeInstall`, the data pack into `datapacks/`, the line to type); answers bounded; cancel; a test failing any value import of `@msm/buildings` or `@msm/plugin-structures/formats` under `app/src/renderer/`.
- **Live view:** none here.
- **Exit criteria:** section 3's; main tests over a scratch `saves/` for every channel and refusal; `app.asar` growth reported; `smoke:packaged` runs the worker.
- **Out of scope:** the renderer.

### B1124 The AI helper's plan tool (wave K3; worker, medium)

- **Purpose:** ADR 0145 D6 part 2: `propose_building_plan`, its prompt topic and its card.
- **Read first:** section 3; ADR 0125 (D5 to D8), ADR 0145 D6; the B1114 report (CQ17); `packages/ai/src/tools/`, `prompt/`, `app/test/ai-prompt-truth*.test.ts`.
- **Owner files:** the B1124 row of section 4.
- **Work:** the tool (input: B1120's JSON Schema; checked; output: a tray card **A building from your photos** with **Open in the plan editor**); `prompt/buildings.md` within the size the fold sets; its truth test; a scripted model script for B1131's e2e; the notes line for ADR 0125 D7.
- **Live view:** the card's **See it** shows the plan's 3D view (through B1127's view once it merges; until then the card's text).
- **Exit criteria:** section 3's; `@msm/ai` tests; the truth tests; first paint at most +300 bytes.
- **Out of scope:** the editor (B1127).

### B1125 The dialog, From a file, From a 3D model, the review step, the entry points (wave K4a; worker, medium)

- **Purpose:** ADR 0145 D1, D3, D5 and D7 in the app.
- **Read first:** section 3; ADR 0145 D1, D3, D5, D7, D13; ADR 0143's rules (HANDOFF Next item 0: sizes, tokens, `Button.tsx`, `DialogContent`'s `size`, `PageColumn`, `CardGrid`, `ui-shots`); `app/CLAUDE.md`; the structure preview.
- **Owner files:** the B1125 row of section 4.
- **Work:** File > **Copy a building…**, the palette command, the Home card, Import Structure…'s new extensions routed to main; the dialog (one lazy chunk) with the four source cards (World and Photos lazy slots for B1126 and B1127, shown as "Coming in this version" until they merge, never released so); From a file; From a 3D model with its settings; the review step (D7) with the live 3D view, Turn, Mirror, Trim, Move the spot, **Blocks that change** with **Use instead…**; **Add to my mod** as one undo step.
- **Live view:** the review step's 3D view follows every setting within 300 ms.
- **Exit criteria:** section 3's; unit tests for the dialog's model; first paint at most +500 bytes, the chunk at most 30 KB; a `ui-shots` picture of the review step in the report.
- **Out of scope:** worlds, photos, the Studio, placing.

### B1126 From one of my worlds (wave K4b; worker, medium)

- **Purpose:** ADR 0145 D4 in the app.
- **Owner files:** `app/src/renderer/src/copybuilding/world/`.
- **Read first:** section 3; ADR 0145 D4; B1125's `sources.ts`; Try it's world picker (`tryit/GroundPicker.tsx`).
- **Work:** location, world and dimension pickers, and **Choose a world folder…** for any world folder the user points at (a server's world with its Bukkit-style `_nether` and `_the_end` folders included; the folder is remembered for this project only); the box by corners or around a spot (coordinates, **Where I stood when the game last saved**, **Where I am standing now** while Play runs); the top-down heights map with a draggable box; the size and block count before reading; the read through main, then B1125's review step.
- **Live view:** the heights map follows the spot; the review step as B1125.
- **Exit criteria:** section 3's; the chunk at most 15 KB; unit tests for the box model.

### B1127 From photos and the plan editor (wave K4b; worker, medium)

- **Purpose:** ADR 0145 D6 in the app.
- **Owner files:** `app/src/renderer/src/copybuilding/photos/`, `copybuilding/plan/`.
- **Read first:** section 3; ADR 0145 D6; the B1114 report (CQ18); B1124's card; the AI panel's picture handling (ADR 0048 D3).
- **Work:** up to four photos (paste, drop, choose); **Read my photos** (with a key: starts the helper with the photos and the plan request; without: says what it needs and opens the plan editor on a plain house); the plan editor (fields in CQ18's order, plain words, More options for the rest) beside the photos with the live 3D view; colour picking by clicking a photo; the plan kept in the building's `source.plan`; **Make it again** from the Building Studio reopens it.
- **Live view:** the 3D view follows every field within 300 ms.
- **Exit criteria:** section 3's; the chunk at most 30 KB; unit tests for the editor's model.

### B1128 The Building Studio and its live views (wave K4b; worker, medium)

- **Purpose:** ADR 0145 D2's live view, D12, and the Studio.
- **Owner files:** the B1128 row of section 4.
- **Read first:** section 3; ADR 0145 D2, D12, D13; ADR 0122 (the assembly view, Walk in it); the Structure Studio.
- **Work:** the Building Studio (the assembled view; pieces with **Open**; where it came from; **Blocks that change** with **Use instead…**; **Make it again**; **Export this building…**; **Put it in my world…**, opening B1129's chunk); the assembly view taking a building; Walk in it; Try it's One of my buildings taking a building; the Structure Studio's **Replace from…** opening the dialog and a **Part of a building** line on pieces.
- **Live view:** the assembled view follows a piece's edit.
- **Exit criteria:** section 3's; first paint at most +300 bytes; the chunk at most 15 KB.

### B1129 Put it in my world (wave K4b; worker, high)

- **Purpose:** ADR 0145 D11 in the app.
- **Owner files:** the B1129 row of section 4.
- **Read first:** section 3; ADR 0145 D11; ADR 0102; Try it's From my world ground; B1122's request and B1123's channels.
- **Work:** the place dialog (world, dimension, spot, turn); the preview on From my world with the ghost and **Show what it replaces** and the container warning; the way chosen by the world's state, each said in one sentence; **In the game** (Play's request, or the line to type with **Copy**); **Straight into the save** with the backup named and **Take it back out**; every refusal in plain words.
- **Live view:** the preview follows the spot and the turn.
- **Exit criteria:** section 3's; the chunk at most 20 KB; unit tests for the choice of way.

### B1130 `fixtures/sample-buildings` and parity on the game (wave K5; worker, high; Gradle)

- **Purpose:** prove every format, the lowering and the region writer on the game, on both targets, in CI.
- **Owner files:** the B1130 row of section 4.
- **Read first:** section 3; the B1112 report; `engine-mod/parity/`; `tools/run-fabric-server/`.
- **Work:** a fixture project with one building from each format (files written by our tests or licensed samples), a voxelised model, a plan, and a world box; a parity GameTest that runs each building's function and compares every block with the building; a server check that writes a building into a world with `writeWorldBox`, starts the server and compares blocks, light under the roof, a villager claiming a bed and a bell, and **Take it back out**; the CI step.
- **Exit criteria:** section 3's; green on both targets; the counts in the report.

### B1131 e2e, guide, search, changelog, the user's check list (wave K5; worker for e2e, light for the guide; medium)

- **Owner files:** the B1131 row of section 4.
- **Work:** e2e `copy-a-building-path` (a `.litematic` and a legacy file through the review step with a replaced block; a world box from a scratch save; a model; a plan by hand and a scripted AI plan; the Building Studio; Put it in my world straight into a scratch save and back out; Export this building); the guide page `copy-a-building.md` (D1 to D11 in tasks, the limits CL1 to CL10, the honest photo sentence, whose builds may be shared); `copy-a-building-check.md` for the user (a real key on three photos, Litematica opening our `.litematic`, WorldEdit opening our `.schem`, the lock on Windows, a building in the game); search golden queries; the CHANGELOG `[Unreleased]` lines; the guide index and sidebar.
- **Exit criteria:** section 3's; the e2e green three times under `xvfb-run -a`; the golden queries first.

### B1132 Close (wave K6; main session)

ADR 0145 accepted with findings; DESIGN section 23 "Copy a building"; LIVE-VIEW-AUDIT and COVERAGE-AUDIT rows; ROADMAP ticks and a Milestone Log row; HANDOFF state and the user's questions; the plan's notes moved into the ADR and the plan deleted; sizes measured from an empty `app/out`.

## 6. Reserves

- **B1133** Axiom `.bp` read, once a free sample exists to test against.
- **B1134** Bedrock `.mcstructure` read and write (if the world converter's B1147 has not done it).
- **B1135** A selection wand in the game: two corners marked in Play's world sent to **From one of my worlds**.
- **B1136** A compact block layout for large templates, if CQ15 or the user's use shows D9's limits are too tight.
- **B1137** Free.

## 7. Notes from implementation

(Empty: briefs add their notes here through the orchestrator.)
