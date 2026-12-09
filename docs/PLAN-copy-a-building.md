# Copy a building: plan and briefs

Orchestrator, 2026-12-08, at commit `e6e1710f` (release 1.5.28 in CI). Design: [ADR 0145](adr/0145-copy-a-building.md) (Proposed: D1 to D15, the spikes' questions CQ1 to CQ18, limits CL1 to CL10). The user's request (2026-12-08): "make an application which is able to look at any building/structure and replicate it and is able to bring it straight to our minecraft world./ other schematics". Brief ids **B1112 to B1132**, reserves **B1133 to B1137** (B1096 to B1108 are Rules on Paper's and B1109 to B1111 its reserves; B1138 onward belong to the world converter, `PLAN-world-converter.md`). **Order:** after Rules on Paper; wave K0 (three spikes) may start while Rules on Paper's later waves run, when a worker and a Gradle slot are free (section 4). The orchestrator folds the spikes' answers into ADR 0145 and the briefs below before wave K1.

**Folded on 2026-12-09** (the orchestrator, at `290081d7`): wave K0 is done (B1112, B1113, B1114); ADR 0145 is amended from the spikes ("Amendment after the spikes (B1112 to B1114)", A1 to A16, with the answers CQ1 to CQ18 and the twelve verdicts). In short: a write straight into a save is refused unless every chunk is `full` and at the target's data version, and drops all light, the height maps and the POI sections' validity; pieces are **32 cubed**, at most 1,000 a copy; a building's function forceloads and places in parts of 50,000 blocks over ticks, holding its spot with a marker; the facts hold every name of every release and a 1.12 named-state table; every large reader and writer works on typed arrays and `CopiedBlocks.blocks` is an `Int32Array`; a whole building is drawn in block colours by a mesher of our own in main's worker (new brief **B1119b**); render-time lowering leaves the critical path (new brief **B1121b**); the AI prompt's budget is not raised; `app.asar`'s share is cut to 450 KB and the user is asked about its budget. Every brief runs on Fable (the user, 2026-12-09). **Wave K1 is next.**

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| "replicate ... other schematics" | `.litematic`, legacy `.schematic` and Sponge v1 read; whole-building `.schem` and `.litematic` written | B1112, B1113, B1115, B1116, B1121 |
| "look at any building/structure" | A box out of one of the user's worlds, all three dimensions, with block entities and frames | B1112, B1117, B1123, B1126 |
| (the main session's reading) | 3D models voxelised with block colours from the user's jar | B1113, B1118, B1119, B1123, B1125 |
| (the main session's reading) | Photos to a building plan, read by the AI helper with the user's key, fixed by hand | B1114, B1120, B1124, B1127 |
| "bring it straight to our minecraft world" | **Put it in my world**: in the game by a data pack function, or straight into a closed save with a backup and **Take it back out** | B1112, B1117, B1121, B1122, B1123, B1129 |
| Everything visible live | `msm:building`'s whole view in block colours, its pieces textured, Walk in it, Try it, the review and plan views | B1119b, B1121, B1125, B1127, B1128 |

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
| C8 | Budgets | B1098's DEVLOG entry; the Rules on Paper plan's section 3 (plan deleted at B1108; ADR 0144 A10 and "Close (B1108)") | First paint 5,675,782 bytes (Rules on Paper's ceiling 5,676,364; stop line 5,767,168); renderer about 185 KB under 20.8 MB, kept at least 150 KB under by Rules on Paper; `app.asar` about 29.9 MB (stop line 31 MB). **Corrected by B1113:** `app.asar` is 32,410,604 bytes (30.9 MiB), 95,252 under the 31 MiB stop line and 1,143,828 under `tools/check-size`'s 32 MiB budget. |

## 2. Decisions and questions for the user

The decisions are ADR 0145's D1 to D15; its "Vetoable defaults" lists ten defaults put to the user at the close. **Answered by the user on 2026-12-08 ("do all the recommended"):** both photos of real buildings and buildings in the user's own worlds are in scope, including a server world folder the user points at (**Choose a world folder…**, ADR 0145 D4; B1117 and B1126 carry it); the three questions below take the recommended answer (inside MSM; the rough photo building is wanted; **Straight into the save** offered as D11 guards it). They are kept for the record, and one new question from the fold follows them:

1. Is **Copy a building** inside MSM what you meant, or did you want a separate program?
2. For photos: is a building that is right in shape, size, roof and colours, but not in its details, useful enough (it needs your own AI key to read the photos; without one you draw the plan by hand beside them)?
3. Should MSM ever write straight into a save (only with the game closed, always with a backup), or only put buildings in through the game?

**Open, from the fold (ADR 0145 A11), needed before wave K3's B1123:**

4. The app's main file (`app.asar`) is 30.9 MB of a 32 MB limit, and Copy a building adds about 0.45 MB (Convert a world and Rules on Paper add more). May the limit go to 34 MB (briefs stop at 33)? It costs about 2 MB of download and nothing while the app runs. If not, a trim of the file (reserve B1137) runs first.

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, no new third-party dependency: ADR 0145 D14 allows none).

- **Read first:** root `CLAUDE.md`; ADR 0145 in full, **its "Amendment after the spikes" (A1 to A16) above all: where a decision and the amendment differ, the amendment stands**; ADR 0021; `packages/plugins/CLAUDE.md` and `packages/interop/CLAUDE.md` for package briefs; `app/CLAUDE.md` for app briefs; `engine-mod/CLAUDE.md` for B1122 and B1130; the spikes' reports `docs/reference/spikes/b1112/`, `b1113/`, `b1114/` (read-only; their `scratch/` and `spike-src/` show each step but are throwaway and are never imported or copied as they are); the last DEVLOG entry; section 7 of this plan.
- **Who runs what (the user, 2026-12-09: "use fable from now on"):** every brief runs on Fable, at the effort its heading names (medium unless it says high); a stuck brief is rerun on Fable at high effort. No brief names another model.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`. Section 4 names this plan's owner of each; none runs while a brief of another plan owns the same file.
- **The shape every source ends in (A5).** Declared once, by B1116, in `@msm/plugin-structures/formats`, word for word as here; B1117 returns the same shape under the name `WorldBox` (interop may not import a plugin), and B1118 declares it locally in wave K1 and B1119 replaces that with the import in K2:

  ```ts
  export interface CopiedBlocks {
    /** Box size in blocks: x, y, z. */
    size: [number, number, number];
    /** Block states as strings (`minecraft:oak_stairs[facing=east,half=bottom]`), properties sorted by name; no air entry. */
    palette: string[];
    /** Four ints a block: x, y, z, palette index. Air is left out. Sorted by y, then z, then x. */
    blocks: Int32Array;
    /** Block entities: position in the box and the compound as binary NBT (uncompressed, unnamed root), without x, y, z. */
    blockEntities: { pos: [number, number, number]; nbt: Uint8Array }[];
    /** Entities: position in the box (fractions kept) and the compound as binary NBT, without `Pos` and `UUID`. */
    entities: { pos: [number, number, number]; nbt: Uint8Array }[];
    /** The source's data version, when it carries one. */
    dataVersion?: number;
    name?: string;
    author?: string;
  }
  ```

  Block entities and entities are binary NBT, not SNBT (deepslate's SNBT of a long array cannot be read back, B1112). Everything that reads, turns, splits, replaces or meshes works on this shape; a piece's project JSON (ADR 0021's tuples and SNBT) is written only when the pieces are made.
- **Typed arrays for anything large (A5):** no reader or writer of a whole file, box or building builds deepslate's NBT tree over a big array, or a JavaScript array of numbers a block. The tree is for small compounds only.
- **Heavy code stays out of the renderer (D10):** readers, writers, the voxeliser, the plan generator, the mesher, the colour table and world I/O run in main's worker; the renderer imports only types from `@msm/buildings` and `@msm/plugin-structures/formats` (a test in B1123 fails a value import from either in `app/src/renderer/`).
- **Versions:** version facts only in `packages/targets` (`BuildingFacts`, plugin API 1.44.0 by B1115, additive); no `26.<n>` literal outside it (`tools/check-deps`); data versions, the chunk status key and name, the fields a write changes, the tick budget and the turn maps come from `target.dataVersion` or the facts, never from a literal.
- **Measured, not copied (D8):** no table from WorldEdit, Amulet, ViaVersion, Litematica or the Minecraft Wiki is copied; formats are implemented from their documentation, the spikes' descriptions and our own test files; a reader never reads a format's source code into the repository.
- **The user's worlds:** read only inside a known location's `saves/` or a world folder the user chose through the open dialog (real paths, as `try-it-worlds.ts` does; a chosen folder must hold `level.dat`); written only by B1123's `placeInSave` and `takeBackOut`, after a backup, with the game closed; tests use worlds made by the test or by the dedicated server in a scratch folder, never a user's.
- **Live view (ADR 0145 D13, A8):** each app brief says what the user sees change and after which edit, and how fast.
- **Findable:** new words ("copy a building", "schematic", "litematic", "litematica", "worldedit", "mcedit", "import a build", "copy from my world", "3d model", "voxel", "gltf", "obj", "stl", "photo", "picture of a building", "put it in my world", "place in world", "paste build") go to `@msm/plugin-structures`' `src/search.ts` (B1121) and the app's command sentences (B1125); B1131 owns the golden queries.
- **Plain words:** British English, no ids in the default view; ids, piece names and file names under **More options**; every user-facing sentence goes into the notes for B1131.
- **First paint and the renderer (D14, A15):** every app brief, B1115 and B1121 measure first paint and the renderer total from an empty `app/out` before and after (`pnpm --filter @msm/app build`, `node tools/check-size/index.ts`) and report both and each new chunk. Batch ceiling **5,678,564 bytes** for now; **the orchestrator measures it again after Rules on Paper's B1099 merges** (first paint is expected near 5,605,000 then) and writes the new ceiling here; the shares do not change: B1115 200, B1121 900, B1124 300, B1125 500, B1128 300, every other brief 0. Renderer shares (lazy chunks): B1125 30 KB (the building view's 8 KB inside it), B1126 15 KB, B1127 30 KB, B1128 15 KB, B1129 20 KB; the renderer total at least 40 KB under 20.8 MB at the close.
- **`app.asar` (A11):** 32,410,604 bytes at `5c59434f`; the batch may add at most **450 KB** (B1115 at most 90 KB, B1123 the rest, the worker chunk minified through `MINIFIED_CHUNK_PREFIXES`). The 31 MiB stop line is 95 KB away, so **B1123 does not start until the user has answered the question in section 2** (or B1137 has run). B1115 and B1123 report the measured size from `dist:dir`. A brief over its share, the ceiling or a stop line stops and reports. **Answered 2026-12-09 (user: "raise it to what you need"): the budget is 34 MB and the stop line 33 MB (ADR 0126 amendment), so B1123 is not blocked and B1137 does not run.**
- **The AI prompt (A12)** is full and is not raised: B1124 adds one paragraph of at most 450 characters and trims at least as many elsewhere; nobody else touches the prompt.
- **Gradle and the dedicated server:** at most two such briefs at once across all plans (this plan: B1115, B1122, B1130); never `./gradlew --stop`; JDK 25; `-Dorg.gradle.internal.repository.max.retries=8` when Maven Central answers 429.
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, the touched packages' tests, `node tools/check-deps/index.ts`; Gradle briefs `JAVA_HOME=<jdk 25> ./gradlew build` in `engine-mod` (with `-Pmc=26.4`) and `./gradlew -p parity build` where they touch it; app briefs the size check above; build outputs and scratch worlds deleted before reporting.

## 4. Waves and the owner of each shared file

At most five executors at once across all plans; at most two Gradle or dedicated-server briefs at once. Every brief runs on Fable.

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| K0 | **B1112** · **B1113** · **B1114** | | **Done** (2026-12-09; `290081d7`). |
| Fold | ADR 0145's amendment A1 to A16, the briefs below | K0 | **Done** (2026-12-09, the orchestrator). |
| K1 | **B1115** facts and plugin API 1.44.0 (medium; the dedicated server through Gradle's cache) · **B1116** the formats (high) · **B1117** world box, heights and the region writer (high) · **B1118** `@msm/buildings`: the model, pieces, replacements, colours (medium) · **B1121b** render-time lowering off the critical path (medium) | the fold; Rules on Paper's B1098 merged (1.43.0: it is) | Five executors, no shared file; one needs Gradle's slot (B1115). B1121b only when no brief of another plan owns `session/render-lowering.ts`. |
| K2 | **B1119** the voxeliser (medium) · **B1119b** the building mesher (high) · **B1120** the building plan and its generator (high) · **B1121** the kind `msm:building` (high) · **B1122** Play's `run_function` and the player's place (medium; Gradle) | B1115, B1116, B1118 | Five executors; B1122 not beside two other Gradle briefs. |
| K3 | **B1123** the main service, the worker and IPC (high) · **B1124** the AI helper's plan tool (medium) | B1116 to B1121 and the user's answer on `app.asar` (B1123); B1120 (B1124) | Two executors. |
| K4a | **B1125** the dialog, the building view, From a file, From a 3D model, the review step, the entry points (high) | B1123 | Owns `App.tsx` for this plan. |
| K4b | **B1126** From one of my worlds (medium) · **B1127** From photos and the plan editor (medium) · **B1128** the Building Studio and its live views (medium) · **B1129** Put it in my world (high) | B1125; B1122 (B1129); B1124 (B1127) | Four executors. |
| K5 | **B1130** `fixtures/sample-buildings` and parity on the game (high; Gradle) · **B1131** e2e, guide, search, changelog, the user's check list (medium) | K4b | Two executors. |
| K6 | **B1132** close (main session) | B1130, B1131 | ADR 0145 accepted with findings, DESIGN section 23, the plan folded in and deleted. |
| Reserve | **B1133** to **B1137** (section 6) | | Only on the main session's or the user's word. |

The shared files and who owns each (anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them; "then" passes a file on only after the earlier owner has merged):

| Shared file | Owner |
|---|---|
| `docs/reference/spikes/b1112/`, `b1113/`, `b1114/` | read-only |
| `packages/plugin-api/src/target.ts`, `index.ts`, `version.ts`, `package.json` (its version only), `CHANGELOG.md`, the API report, `test/types.test.ts`, `test/define-plugin.test.ts`; `app/src/renderer/src/components/plugins/dev/api-stability.ts`; `packages/plugin-kit/src/api-stability.ts`; `packages/core/test/registry.test.ts` (the version); `packages/targets/mc-26.3/src/` and `mc-26.4/src/` building facts files (new) and their loader line in each target's `index.ts`; new `tools/measure-building-facts/` | B1115 (K1); read-only after |
| `packages/plugins/structures/src/formats/` (new), `package.json` (the `./formats` export only), `test/formats/` (new) | B1116 (K1); then `src/formats/` read-only but for B1121's building-level export glue |
| `packages/interop/src/world/` new files (`box.ts`, `heights.ts`, `write.ts`, `lock.ts`, `entities.ts`) and `world/index.ts`; `area.ts` and `chunk.ts` only for shared helpers moved without changing behaviour; `test/world/` new files | B1117 (K1) |
| `packages/buildings/` (new package: `package.json` with the exports `.`, `./models`, `./plan` and `./mesh` all declared, each of the three with a stub `index.ts`; `src/index.ts`, `src/model/`, `src/colours/`, `tsconfig.json`, `CLAUDE.md`), `tools/check-deps/layers.json` (its one line), `pnpm-workspace` entries if needed | B1118 (K1); then `src/models/` to B1119 (with the one-line swap of the local `CopiedBlocks` for the import), `src/mesh/` to B1119b, `src/plan/` to B1120; nobody edits `package.json` after B1118 |
| `app/src/renderer/src/session/render-lowering.ts` and its test | B1121b (K1) |
| `packages/plugins/structures/src/kinds/` (the new `building.ts` and `index.ts`), `src/lowering/` (new `building.ts` and `index.ts`), `src/validators.ts`, `src/search.ts`, `src/exporters.ts`, `src/index.ts`; the schema `msm:building` where `msm:world_design`'s lives; `packages/schemas` built-in kind lists if the kind needs a line | B1121 (K2) |
| `engine-mod/` dev-mode request and status files; `packages/interop/src/fabric/dev-session.ts` and its test | B1122 (K2) |
| `app/src/main/platform/copy-building.ts`, `copy-building-worker.ts` and its `.d.ts` (new), `app/src/main/ipc.ts` (the `copyBuilding:*` lines), `app/src/preload/` (the same), `app/src/renderer/src/global.d.ts` (the same), `app/electron.vite.config.ts` (the worker chunk's prefix in `MINIFIED_CHUNK_PREFIXES` only) | B1123 (K3) |
| `packages/ai/src/tools/` (the new tool's file and how a run appends it), `packages/ai/src/prompt/` (the one paragraph, the trim, the pinned hashes; the budget constant unchanged), `packages/ai/src/building-plan-request.ts` (new), `app/test/ai-prompt-truth-buildings.test.ts` (new), the tray card's renderer file for the tool | B1124 (K3) |
| `app/src/renderer/src/App.tsx` (one lazy mount and the commands), `app/src/main/menu.ts` (File > Copy a building…), the palette's command list, Home's Make row card list, `app/src/renderer/src/copybuilding/` (new: shell, `sources.ts`, `file/`, `model/`, `review/`, `view/`) | B1125 (K4a); `App.tsx` passes to B1131 after K4b; `view/` read-only after |
| `app/src/renderer/src/copybuilding/world/` | B1126 |
| `app/src/renderer/src/copybuilding/photos/`, `copybuilding/plan/` | B1127 |
| `app/src/renderer/src/studios/structures/BuildingStudio.tsx` (new), `studios/studio-registry.ts` (its line), `StructureStudio.tsx` (**Replace from…** and **Part of a building** lines only), `components/ElementSidebar.tsx` (a building's pieces folded under its row only), `tryit/grounds.ts` and `GroundPicker.tsx` (a building for One of my buildings), `terrain/walk-in.ts` (a building's part around its origin) | B1128 |
| `app/src/renderer/src/copybuilding/place/` (new) | B1129 |
| `fixtures/sample-buildings/` (new), `engine-mod/parity/` new test class, `tools/run-fabric-server/` a new check file and its line in the tool's list, `tools/run-paper-server/` one check of the Bukkit-style folders, `.github/workflows/` the step that runs it | B1130 (K5) |
| `app/e2e/copy-a-building-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `docs/guide/copy-a-building.md`, `docs/guide/copy-a-building-check.md`, `docs/guide/README.md`, `docs/site/.vitepress/config.ts` (the sidebar line), `CHANGELOG.md` `[Unreleased]` | B1131 (K5) |

## 5. The briefs

B1112, B1113 and B1114 (wave K0) are done; their reports are `docs/reference/spikes/b1112/`, `b1113/` and `b1114/`, and ADR 0145's amendment holds their answers.

### B1115 Facts and plugin API 1.44.0 (wave K1; Fable, medium; the dedicated server)

- **Purpose:** ADR 0145 D8 as amended by A1, A3 and A4: `BuildingFacts` on both targets, loaded on first use, written by the measuring tool.
- **Read first:** section 3; ADR 0145 D8, A1, A3, A4; the B1112 report (CQ2 to CQ9, CQ11, "The method for `tools/measure-building-facts/`"); `packages/plugin-api/CLAUDE.md`, `packages/targets/CLAUDE.md`; how 1.24.0 added `loadJavaProject` (ADR 0126) and how vendored data is gzipped (ADR 0123); `tools/run-fabric-server/` (how it caches and starts the vanilla server).
- **Owner files:** the B1115 row of section 4.
- **Work:**
  - `Target.loadBuildingFacts?(): Promise<BuildingFacts>` (`@experimental`) and `BuildingFacts` in the plugin API, 1.44.0 in `version.ts`, `package.json`, the CHANGELOG, the API report and the stability lists. Members: `legacyBlocks` (`table`: `"id:data"` to a state for all 4,096 pairs; `blockEntityCases`: bed colour, skull type and rotation, flower pot contents, banner base, note; `blockEntityIds`: the 1.10 and 1.11 ids to today's, with each field's new form); `legacyNamedStates` (every 1.12 named state to a state); `renames` (`{ from, to, lastDataVersion }`, `to` null for a name that is gone); `save` (`folders` for the three dimensions in both layouts and the Bukkit-style one; `oldestDataVersion` 2844; `statusKey`; `fullStatus`; `heightmaps`, the four names; `write`: the list of A1 as data: light arrays removed in every section, `isLightOn` 0, `Heightmaps` removed, the POI section's `Valid` 0, the block entity keys the game writes); `placeTemplate` (`maxChunksPerForceload` 256, `entriesPerPart` 50,000, the three turn maps and two mirror maps of CQ8, `needsLoadedChunks` true); `buildingBlocks` (the blocks D5's **Building blocks** may use, and for every other full block the reason it is left out: falls, glows, burns out, needs support, is a block entity, is not survival-obtainable).
  - `tools/measure-building-facts/` by the method in B1112's README: the 1.12.2 world with every pair on a floor and the block entity cases in their own chunks, upgraded by the target's server with `--forceUpgrade`; the 1343 template of every 1.12 named state (both halves, walls behind); for each release from 1.18 a chunk stamped with its data version in the `{Name, Properties}` form holding every name of that release; for 1.13 to 1.17 one template a release; names from mcmeta's per-release registries fetched at run time (never written into the repository; if the host is not reachable from the session, stop and report, do not substitute another list) and for 1.13 from the flattening class's string constants in the target's own server jar. Output sorted, one facts file a target, gzipped like vendored data.
  - Each target's loader (a lazy chunk).
- **Live view:** none.
- **Exit criteria:** section 3's; the tool reproduces the committed files byte for byte on a second run; target tests: every legacy and named-state entry names a state of that target's block facts, every rename's `to` exists, the six renames of CQ3 are present with their data versions, 26.3 and 26.4 differ at 84:1 (the jukebox); first paint at most +200 bytes; the tables are in a lazy chunk (named in the report); the facts add at most 90 KB to `app.asar` (the gzipped files' sizes reported; `dist:dir` only if they pass 60 KB).
- **Out of scope:** any reader using the facts (B1116, B1117, B1118).

### B1116 The formats (wave K1; Fable, high)

- **Purpose:** ADR 0145 D3 as amended by A5 and A16: `.litematic` read and write, legacy `.schematic` read, Sponge v1, v2 and v3 read and whole-building v3 write, large `.nbt` read, all on typed arrays, in `@msm/plugin-structures/formats`.
- **Read first:** section 3 (the `CopiedBlocks` text); ADR 0145 D3, D7, A4, A5, A16; ADR 0021; the B1112 report (CQ1, CQ2, "Other findings") and the B1113 report (CQ12 and `spike-src/fast-schem.ts` for the shape of a typed-array reader, CQ14); `src/nbt/` of the plugin.
- **Owner files:** the B1116 row of section 4.
- **Work:** `CopiedBlocks` as section 3 gives it; `readLitematic` (versions 1 to 7, every region into one box, negative sizes, the packing of A16) and `writeLitematic` (version 7, sub-version 1, one region); `readLegacySchematic(bytes, facts.legacyBlocks)` (`Blocks`, `Add`, `Data`; block entities through the cases and old ids; an id over 255 or a pair with no entry kept as an unknown name `msm:legacy/<id>_<data>` for D7's rule); `readSchem` for v1 (through `facts.legacyNamedStates` when its data version is missing or below 1451), v2 and v3; `writeSchem` (v3, a whole building); `readStructureNbt` for a vanilla file of any size (both palette key styles; the keys by data version, 5006). A small byte-level NBT walker of our own finds the big arrays without building a tree; deepslate reads only the small compounds. All pure and synchronous over bytes; never throw (problems with codes `structures.format-*`); states normalised (properties sorted); the `./formats` export. The plugin's existing importers (`src/importers.ts`, run in the renderer) are left as they are; B1125 sends large files to main instead. Fixtures are written by the tests' own writers (and a legacy and a v1 and v2 file built byte by byte in the test); `docs/reference/spikes/b1113/samples/cottage.nbt` and `cottage.schem` may be copied into `test/formats/` as round-trip inputs.
- **Live view:** none here (the review step, B1125).
- **Exit criteria:** section 3's; a round trip per writable format byte-stable; CQ1's 22-entry vector at 3 bits packs to `[-8588063626344774008, 0]`; a three-region file with a negative-size region reads to the same blocks as B1112's (2,812 of 2,812); a 500,000-block Sponge v3 file (made by the test as B1113's `gen.ts` does, never committed) read in at most 1 s and written in at most 2 s with at most 64 MB of heap growth, measured in the test and reported; a test that fails if `formats/` builds an NBT tree over a big array (a 2,000,000-position file read under a 256 MB heap cap); first paint unchanged (a grep that nothing in first paint's graph imports the subpath).
- **Out of scope:** the building kind (B1121); main and IPC (B1123); checking states against the target (B1118's replace step).

### B1117 World box, heights and the region writer (wave K1; Fable, high)

- **Purpose:** ADR 0145 D4 and D11's interop parts as amended by A1 and A6: `readWorldBox`, `readWorldHeights`, `writeWorldBox`, `isWorldOpen`.
- **Read first:** section 3 (the shape); ADR 0145 D4, D9, D11, A1, A5, A6; the B1112 report (CQ4 to CQ7, CQ10, CQ11, and `scratch/writer.ts` and `dumpchunk.ts` for what the game's own chunks look like); `packages/interop/src/world/` all; `packages/interop/CLAUDE.md`.
- **Owner files:** the B1117 row of section 4.
- **Work:**
  - `readWorldBox(readFile, worldDir, { dimension, from, to, facts, defaultStates })` returning `WorldBox` (section 3's shape): both folder layouts and the Bukkit-style one; chunks from data version 2844 up to the target's (below: the refusal `world.too-old`); both palette forms, a bare name expanded to the block's default state from `defaultStates`; either status key; block entities; item frames, glow item frames, armour stands and paintings from the entity files; blocks decoded into the `Int32Array` straight from the sections' long arrays.
  - `readWorldHeights(readFile, worldDir, { dimension, centre, radius })`: top block and height a column from the height maps, and each chunk's state (`missing`, `not_full`, `old_version`, `ok`) for the map and the refusals.
  - `writeWorldBox(fs, worldDir, blocks, { dimension, at, turn, facts })`: first checks every touched chunk (exists, `facts.save.fullStatus`, the target's data version) and refuses with the list of chunks and reasons; returns the covered box (a `WorldBox`) before writing, so the caller can save it; writes exactly A1's list, from `facts.save.write`; three region files each through a temporary file and one rename; new UUIDs for entities; neighbours untouched.
  - `isWorldOpen(fs, worldDir)`: `'open' | 'closed' | 'unknown'` as A6 says (Linux `/proc/locks` by inode; Windows the three-byte read; anything else `unknown`); never locks, never judges by the file's presence.
- **Live view:** none here.
- **Exit criteria:** section 3's; tests on worlds built by the test (synthetic region files in both palette forms and both status keys) for every folder style, every refusal, and a write then read back equal, with the light arrays gone from every section, `isLightOn` 0, no `Heightmaps`, the POI sections `Valid` 0; a dense 48-cube written in at most 1 s; the lock test on Linux against a child process holding an `fcntl` lock if one can be made without a new dependency, otherwise the parser of `/proc/locks` over recorded text from `results/cq10-lock-*.txt`; the check on the game is B1130's.
- **Out of scope:** backups, IPC, the app.

### B1118 `@msm/buildings`: the model, pieces, replacements and colours (wave K1; Fable, medium)

- **Purpose:** ADR 0145 D2, D7, D9 and D5's colour rule as one pure package, on typed arrays.
- **Read first:** section 3 (the shape); ADR 0145 D2, D5, D7, D9, A2, A4, A7; `packages/search/` as an example of a small pure package; the colour maths of Match my picture in `@msm/plugin-library` (for the test vectors only).
- **Owner files:** the B1118 row of section 4.
- **Work:** the package (layers line: `@msm/plugin-api`, `@msm/plugin-structures`); `CopiedBlocks` declared locally, word for word (B1119 swaps it for the import); `src/model/`: turn, mirror, trim, the origin, the limits (512 by 384 by 512, 500,000 blocks, 1,000 pieces), the split into pieces of at most **32 cubed** (`piece_<i>_<j>_<k>`, empty cells make none), the `msm:building` data and each piece's `minecraft:structure_template` data (tuples and SNBT written here, once), the join back, the stats; `src/model/replace.ts`: D7's four-step rule given the target's block states, `BuildingFacts` and a colour table, plus the state check of A4 (a property or value the block lacks: reason `bad_state`, the default value used, counted), returning `replaced`; `src/colours/`: CIELAB, a `BlockColourTable` built from RGBA pixels passed in (premultiplied alpha already divided out by the caller; texels with alpha under 8 skipped; side and top averages), nearest by colour within a chosen set; `CLAUDE.md`; `package.json` with all four exports and stub `index.ts` files for `./models`, `./plan` and `./mesh`.
- **Live view:** none here.
- **Exit criteria:** section 3's; the same test vectors as the library's colour maths; a split and join round trip equal for a box with blocks on every piece border; B1113's town (made in the test as `gen.ts` does) split in at most 1 s, its piece count at 32 reported; every replacement carries its reason; a copy over a limit is refused with the limit named.
- **Out of scope:** reading files (B1116, B1117), models (B1119), the mesh (B1119b), plans (B1120).

### B1121b Render-time lowering off the critical path (wave K1; Fable, medium)

- **Purpose:** ADR 0145 A10: opening or editing a project with hundreds of structure templates must not gzip every one on the renderer's main thread.
- **Read first:** section 3; ADR 0145 A10; the B1113 report (CQ15, "Where the time goes", and `spike-src/cq15*.spec.ts` for how it was measured); `app/src/renderer/src/session/render-lowering.ts` and where `App.tsx` calls it (`lowerForTarget`, `elementLayers`; read only).
- **Owner files:** `app/src/renderer/src/session/render-lowering.ts` and its test. Not `App.tsx`: if the fix cannot be made without it, stop and report.
- **Work:** today a synchronous `lower` runs at once for every element when the checks run. Make a lowering that is known to be slow (measured: an element whose last lowering took more than 4 ms, or whose kind's did; the rule is the executor's, said in the report) count as pending, run it in idle slices (one element a slice, the element the user has selected first), and settle through the `onSettled` route the file already has for asynchronous kinds. Results stay cached by element object as today. Export does not go through this file and is unchanged.
- **Live view:** the export-layer checks and problems settle a moment later for large templates; nothing else changes.
- **Exit criteria:** section 3's; a unit test with a fake slow kind (pending, then settled, selected first, failure kept); measured as B1113 did, on the town split at 32 (made by a throwaway script, not committed): no task over 200 ms from render-time lowering while opening, the project open within 4 s of the one-block baseline, a small project's checks unchanged (the existing e2e specs that read Things to fix pass); first paint within +0 bytes of before (report the measured difference).
- **Out of scope:** the structure template's lowering itself; `App.tsx`; the preview.

### B1119 The voxeliser (wave K2; Fable, medium)

- **Purpose:** ADR 0145 D5 as amended by A7: glTF and GLB, OBJ with MTL, STL and `.bbmodel` cubes to blocks.
- **Read first:** section 3; ADR 0145 D5, A7; the B1113 report (CQ13, CQ14); `packages/interop/src/blockbench/` (the `.bbmodel` reader); B1118's package.
- **Owner files:** `packages/buildings/src/models/` and its tests; the one-line swap of B1118's local `CopiedBlocks` for the import from `@msm/plugin-structures/formats`.
- **Work:** the readers (text formats into growable typed arrays; images arrive as RGBA pixels, alpha already divided out, from the caller; Draco, meshopt, skins refused with codes `buildings.model-*`; files over 256 MB refused); surface voxelisation at a size, walking the cells each triangle crosses slab by slab; Hollow and Solid; the colour sampled a block from the nearest surface point, transparent texels skipped; `.bbmodel` through a small adapter that takes the existing reader's cubes (passed in by the caller, so no `@msm/interop` dependency); the result a `CopiedBlocks`.
- **Live view:** none here (B1125).
- **Exit criteria:** section 3's; a cube, a sphere and a textured house made by the test give known block counts and colours; one diagonal triangle across a 256 box in at most 200 ms; a 1,000,000-triangle sphere voxelised at 32 in at most 2 s and a 250 MB text STL (made by the test, never committed, skipped unless `MSM_SLOW_TESTS=1`) read under a 1 GB heap; a meshopt file refused (built by the test from the extension's name alone).
- **Out of scope:** main, the app.

### B1119b The building mesher (wave K2; Fable, high)

- **Purpose:** ADR 0145 A8: the mesh of a whole building in block colours, built from typed arrays, fast enough for 500,000 blocks.
- **Read first:** section 3; ADR 0145 A8, D13; the B1113 report (CQ15); B1118's package (`CopiedBlocks`, the colour table).
- **Owner files:** `packages/buildings/src/mesh/` and its tests.
- **Work:** `meshPiece(blocks, palette, shapes, colours)` returning `{ positions: Int16Array, colours: Uint8Array, indices: Uint32Array, quads: number }`: only faces between a block and air or a block that is not a full cube (neighbours across a piece border passed in as the six bordering layers, so borders have no inner faces); same-coloured faces in a plane merged (greedy); a face's colour is the block's top or side colour times a fixed shade a direction; blocks that are not full cubes drawn as one or two boxes by shape family (slab, stairs, wall, fence and pane as a post, carpet, door, trapdoor, anything else small as a half-size box), the family found from the block's name and states by a table in this folder; `shapes` says which palette entries are full cubes (from the target's block facts, passed in). `meshBuilding(pieces)` runs it a piece and reports totals. `meshGround(box)` is the same over a world box (B1129's land). Pure, synchronous, no DOM, no WebGL.
- **Live view:** none here (B1125 draws it).
- **Exit criteria:** section 3's; a single cube gives 6 quads; a solid 32-cube of one block gives 6; two pieces side by side give no faces on their shared border; the town at 500,000 blocks meshed in at most 3 s and at most 160 MB of buffers, a dense 32-cube of random blocks in at most 150 ms (measured in the test, reported with quad counts); the same input gives the same bytes.
- **Out of scope:** textures; the renderer; main.

### B1120 The building plan and its generator (wave K2; Fable, high)

- **Purpose:** ADR 0145 D6 part 1 as amended by A13: the plan schema and the deterministic generator.
- **Read first:** section 3; ADR 0145 D6, A13, A14; the B1114 report (all; `spike-src/schema.ts` and `generate.ts` as the starting shape, not as code to copy unread); B1118's package.
- **Owner files:** `packages/buildings/src/plan/`, its tests; `docs/reference/copy-a-building/plans/` (pictures of the twelve buildings as generated).
- **Work:** the schema with `z.strictObject` throughout (zod is `@msm/ai`'s dependency; if `@msm/buildings` may not take it under the layers and the no-new-dependency rule, write the schema as plain data with a checker of our own and a JSON Schema export, and say so in the report): up to eight masses; `floorHeight` up to 12; the roof shapes of D6 and `spire`; `extras.sails`; a material is a colour or a block, never both. A JSON Schema export in two forms: full, and lean (descriptions only on `at`, `ridge`, `floorHeight`, `sill`, `steps`, `corners`, `colour`, `pitch`, `note`). `buildPlan(plan, blockStates, colourTable, buildingBlocks)` returning `CopiedBlocks`: walls from every full building block with a stairs family preferred within CIELAB distance 6, roofs from stairs families only, stairs placed by facing; the skirt roof under a mass standing on another; no default overhang under 5 blocks across; floors and a ladder inside. The twelve plans of `docs/reference/spikes/b1114/results/plans/` and the windmill with sails as reference plans (block counts pinned by this brief), with two pictures each.
- **Live view:** none here (B1127).
- **Exit criteria:** section 3's; the same plan gives the same blocks; every field of the schema changes the output (a test a field); an unknown field and a colour-and-block material are refused; a rebuild inside 300 ms for the largest reference plan; the lean JSON Schema at most 7,700 characters (reported).
- **Out of scope:** the AI tool (B1124), the editor (B1127).

### B1121 The kind `msm:building` (wave K2; Fable, high)

- **Purpose:** ADR 0145 D2 and D12 as amended by A2 and A3: the kind, its lowering in parts, validators, search words and the building-level exporters.
- **Read first:** section 3; ADR 0145 D2, D12, A2, A3; the B1112 report (CQ8, CQ9); B1115's `placeTemplate` facts; `packages/plugins/CLAUDE.md`; how `msm:world_design` was added (B922's DEVLOG entry); `src/exporters.ts`.
- **Owner files:** the B1121 row of section 4.
- **Work:** the kind and its MSM mcdoc schema; lowering by A3: the pieces grouped in grid order into parts of at most `facts.placeTemplate.entriesPerPart`; for each turn the entry function `build/<path>` (or `.../turned_<n>`) and `part_<n>` functions; each part `forceload add` over its own pieces' chunks (tiled, at most 256 chunks a line), its `place template` lines at each piece's offset (turned by the facts' maps), the removal of the earlier part's forceload, the marker moved to the next step and `schedule function ... 1t append`; the first part summons the marker at the spot, the last removes it and the last forceload. Every part function is run `as` and `at` the markers of its step, so the spot and the dimension survive the schedule. If the offline function checker or a target refuses a line, stop and report the line. The four validators (`buildings.piece-too-large` at 32; `buildings.too-large` also past 1,000 pieces); search words (section 3); exporters **Building as Sponge schematic**, **Building as Litematica schematic** and the pieces as `.nbt`, joining the pieces with B1118 and writing with B1116's writers; goldens for a building of three pieces in two parts.
- **Live view:** the kind declares the `live_view` preview kind; B1128 draws it.
- **Exit criteria:** section 3's; the lowered functions pass the offline function checker on both targets; a test that the turned functions' offsets equal the facts' maps applied to the plain ones; no part over the budget; first paint at most +900 bytes; the exporters' output read back by B1116's readers equal.
- **Out of scope:** the Studio (B1128); proving the marker and the forceload on the game (B1130, which reports back if A3 needs a change).

### B1122 Play's `run_function` and the player's place (wave K2; Fable, medium; Gradle)

- **Purpose:** ADR 0145 D11: the request action `run_function` and the player's dimension and position in `status.json`.
- **Read first:** section 3; ADR 0084 D3 to D6; ADR 0145 D11, A3; `packages/interop/src/fabric/dev-session.ts`; `engine-mod/CLAUDE.md` and the runtime's dev-mode request handling.
- **Owner files:** the B1122 row of section 4.
- **Work:** `run_function` with `function`, `dimension`, `position`; the runtime runs it as the server at permission level 2, positioned there in that dimension, only for `<project namespace>:build/...`, and answers in `status.json` when the function has returned (`started`, or the reason it was refused); the building's later parts run by themselves (A3). `status.json` gains `player` (`dimension`, `x`, `y`, `z`) while a player is in the world. Types, builders and parsers in `dev-session.ts`. (The turn is the function's name, not a field.)
- **Live view:** none here (B1129 shows it).
- **Exit criteria:** section 3's; a GameTest on both versions running a function placed by the request at a position; a refused function outside `build/`; `dev-session.ts` tests.
- **Out of scope:** the app (B1129).
- **Not beside:** two other Gradle briefs.

### B1123 The main service, the worker and IPC (wave K3; Fable, high)

- **Purpose:** ADR 0145 D10 and D11's main side as amended by A6, A7 and A8.
- **Starts only** when the user has answered the `app.asar` question of section 2, or B1137 has run.
- **Read first:** section 3; ADR 0145 D4, D5, D10, D11, A1, A5 to A8, A11; ADR 0102; the B1113 report (CQ12 "The worker pattern B1123 follows", CQ13); `app/src/main/platform/try-it-worlds.ts`, `world-backups.ts`, `play.ts`, `ipc.ts`; `app/CLAUDE.md`'s IPC rules.
- **Owner files:** the B1123 row of section 4.
- **Work:**
  - The worker by B1113's seven points: `import createWorker from './copy-building-worker?nodeWorker'` with the `electron-vite/node` types reference; pure imports only; one worker a dialog session, a job id on every job and answer; `cancel` is `terminate()`; `resourceLimits: { maxOldGenerationSizeMb: 1024 }`; typed arrays in the transfer list between main and the worker; the worker chunk minified.
  - The channels: `readFile`, `listWorldBox`, `readWorldBox`, `readHeights`, `voxelise`, `buildPlan`, `blockColours`, `mesh` (a piece's or the ground's buffers; pieces cached in the worker by content, so an edit re-meshes one piece), `makePieces` (the element JSON of the building and its pieces, in bounded messages), `placeInSave`, `takeBackOut`, `installForGame`, `cancel`. Every answer bounded (at most 16 MB a message; larger results in parts); how typed arrays best cross from main to the renderer is the executor's to measure and report.
  - Pictures: model textures decoded in main with `nativeImage`, one at a time with a yield between, made smaller above 4096 pixels a side, handed to the worker as BGRA; the worker turns them to RGBA and divides by alpha. Main decodes no photos.
  - The block colour table from the asset cache (a derived file beside the cache, rebuilt when the cache's jar changes; without a jar the answer says so and the view draws greys).
  - `placeInSave`: `isWorldOpen` (`open`: "Close Minecraft first"; `unknown`: not offered), the chunk checks with B1117's reasons turned into A1's sentences, a backup per ADR 0102 that cannot be skipped, the covered box saved as `placed-<stamp>.nbt`, the write, the answer with the backup's name. `takeBackOut` by the same rules. `installForGame`: a backup per `backups.beforeInstall`, the data pack into `datapacks/`, the line to type.
  - Tests: one failing any value import of `@msm/buildings` or `@msm/plugin-structures/formats` under `app/src/renderer/`; one failing `electron` or a `platform/` module in the worker's import graph; a type test that interop's `WorldBox` and the formats' `CopiedBlocks` are assignable both ways.
- **Live view:** none here.
- **Exit criteria:** section 3's; main tests over a scratch `saves/` for every channel and refusal; a 500,000-block file through `readFile` and `makePieces` with main's event loop never delayed over 100 ms; `app.asar` measured from `dist:dir` before and after, within the batch's 450 KB with B1115's part; `smoke:packaged` runs the worker.
- **Out of scope:** the renderer.

### B1124 The AI helper's plan tool (wave K3; Fable, medium)

- **Purpose:** ADR 0145 D6 part 2 as amended by A12: `propose_building_plan`, offered only in a photo run, its request text and its card, with no raise of the prompt budget.
- **Read first:** section 3; ADR 0125 (D5 to D8 and "The prompt's budget"), ADR 0145 D6, A12, A13; the B1114 report (CQ17, `results/buildings-topic.txt`, `results/tool-check.json`); `packages/ai/src/tools/` (how plugin tools are appended after the catalogue), `prompt/`, `app/test/ai-prompt-truth*.test.ts`.
- **Owner files:** the B1124 row of section 4.
- **Work:** the tool (input: B1120's lean JSON Schema; checked by the loop with B1120's checker, so an unknown field and a colour-and-block material are refused; output: a tray card **A building from your photos** with **Open in the plan editor**), appended to a run's tools only when the run is started as a photo run; `buildingPlanRequest()` in `packages/ai/src/building-plan-request.ts`: the guidance of the spike's topic (at most 2,400 characters; when to call the tool, sizes, roofs with `spire`, colours, windows and doors, `sails`, what a plan cannot do), sent with the photos as the run's first message; its truth test (every label, count and limit it names pinned to the code); one paragraph of at most 450 characters in the system prompt's app map (what Copy a building is, where it is, that photos are read through **Read my photos**), and a trim of at least as many characters from other topics without dropping a pinned fact, so `systemPrompt().length` stays at most 110,300 and the constant is untouched (if no such trim exists, stop and report; do not raise); a scripted model script for B1131's e2e (B1114's `tool.ts` input as the truth case).
- **Live view:** the card's **See it** shows the plan's picture (through B1125's view once B1127 merges; until then the card's text).
- **Exit criteria:** section 3's; `@msm/ai` tests; the truth tests; the prompt's length before and after in the report; an ordinary run's tools list unchanged (a test); first paint at most +300 bytes.
- **Out of scope:** the editor (B1127).

### B1125 The dialog, the building view, From a file, From a 3D model, the review step, the entry points (wave K4a; Fable, high)

- **Purpose:** ADR 0145 D1, D3, D5, D7 and A8's view in the app.
- **Read first:** section 3; ADR 0145 D1, D3, D5, D7, D13, A7, A8; ADR 0143's rules (HANDOFF Next item 0: sizes, tokens, `Button.tsx`, `DialogContent`'s `size`, `PageColumn`, `CardGrid`, `ui-shots`); `app/CLAUDE.md`; B1123's channels.
- **Owner files:** the B1125 row of section 4.
- **Work:** File > **Copy a building…**, the palette command, the Home card, Import Structure…'s new extensions, and any `.nbt` or `.schem` over 1 MB or larger than one piece, routed to main (the plugin's renderer-side importers keep the small files); the dialog (one lazy chunk) with the four source cards (World and Photos lazy slots for B1126 and B1127, shown as "Coming in this version" until they merge, never released so); From a file; From a 3D model with its settings; **the building view** (`copybuilding/view/`, its own lazy chunk of at most 8 KB: WebGL2, one set of buffers a piece from `copyBuilding:mesh`, an orbit and pan camera, a see-through pass and a highlight for chosen blocks, a progress line while pieces arrive, greys and "Colours need Minecraft's files" without a colour table, a still picture when WebGL is missing; props documented for B1128 and B1129); the review step (D7) on that view with Turn, Mirror, Trim, Move the spot, **Blocks that change** (the `bad_state` reason included) with **Use instead…**; **Add to my mod** as one undo step.
- **Live view:** the review step's view follows every setting within 300 ms for a copy of one piece and shows progress above that; the 500,000-block town's first picture within 5 s.
- **Exit criteria:** section 3's; unit tests for the dialog's model and the view's buffer bookkeeping; first paint at most +500 bytes, the chunks at most 30 KB together; the town's time to first picture, renderer working set and frame times reported (SwiftShader); a `ui-shots` picture of the review step in the report.
- **Out of scope:** worlds, photos, the Studio, placing.

### B1126 From one of my worlds (wave K4b; Fable, medium)

- **Purpose:** ADR 0145 D4 in the app.
- **Owner files:** `app/src/renderer/src/copybuilding/world/`.
- **Read first:** section 3; ADR 0145 D4, A1, A4; B1125's `sources.ts`; Try it's world picker (`tryit/GroundPicker.tsx`).
- **Work:** location, world and dimension pickers, and **Choose a world folder…** for any world folder the user points at (a server's world with its Bukkit-style `_nether` and `_the_end` folders included; the folder is remembered for this project only); the box by corners or around a spot (coordinates, **Where I stood when the game last saved**, **Where I am standing now** while Play runs); the top-down heights map with a draggable box (also exported for B1129: it marks chunks that are missing, not finished or from an older version); the size and block count before reading, with D9's limits said before the read; the read through main, then B1125's review step. A world last opened in an older Minecraft reads as it is (chunks from data version 2844); older than that gets the sentence of D4.
- **Live view:** the heights map follows the spot; the review step as B1125.
- **Exit criteria:** section 3's; the chunk at most 15 KB; unit tests for the box model.

### B1127 From photos and the plan editor (wave K4b; Fable, medium)

- **Purpose:** ADR 0145 D6 in the app.
- **Owner files:** `app/src/renderer/src/copybuilding/photos/`, `copybuilding/plan/`.
- **Read first:** section 3; ADR 0145 D6, A7, A12, A13; the B1114 report (CQ18); B1124's card and request; the AI panel's picture handling (ADR 0048 D3).
- **Work:** up to four photos (paste, drop, choose), decoded in the renderer with their orientation applied (a test picture marked "turn 90 degrees" must come out turned; report how); **Read my photos** (with a key: starts a photo run with the re-encoded photos and B1124's request; without: says what it needs and opens the plan editor on the plain house: a rectangle 9 by 7, two floors, oak-coloured walls, a gable roof, two windows a side, a front door); the plan editor beside the photos with B1125's view over main's `buildPlan` and `mesh`; fields in CQ18's order a mass (size with the outline shape, floors, wall colour, roof shape, colour and pitch, windows, doors, extras with sails; under **More options** floor height, band, corner posts, overhang, ridge, sill, parapet, where the part stands, a block instead of a colour), masses as a list above (**Add a part**), the first open; colour picking by clicking a photo, the colour going to the wall or roof field last focused; the plan kept in the building's `source.plan`; **Make it again** from the Building Studio reopens it.
- **Live view:** the view follows every field within 300 ms.
- **Exit criteria:** section 3's; the chunk at most 30 KB; unit tests for the editor's model.

### B1128 The Building Studio and its live views (wave K4b; Fable, medium)

- **Purpose:** ADR 0145 D2's live view as amended by A8, D12, and the Studio.
- **Owner files:** the B1128 row of section 4.
- **Read first:** section 3; ADR 0145 D2, D12, D13, A2, A8; ADR 0122 (Walk in it); the Structure Studio; B1125's view and its props.
- **Work:** the Building Studio: the whole building in B1125's view (block colours), its pieces listed with **Open** (the textured structure preview of that piece) and a click on the view choosing a piece; where it came from; **Blocks that change** with **Use instead…**; **Make it again**; **Export this building…**; **Put it in my world…**, opening B1129's chunk. The kind's `live_view` registered. **Walk in it** and Try it's **One of my buildings** take a building: the pieces around its origin up to today's area, with "Keeps going in Minecraft" at the edge. The Structure Studio's **Replace from…** opening the dialog and a **Part of a building** line on pieces. The element list folds a building's pieces under its row (closed by default, the count beside it).
- **Live view and its budget (A8):** the whole building follows a piece's edit within 300 ms (one piece re-meshed); the town's first picture within 5 s of opening the Studio; the renderer's working set at most 300 MB above its start with the town shown; no call into `StructureRenderer` for more than one piece or today's Walk in it area.
- **Exit criteria:** section 3's; first paint at most +300 bytes; the chunk at most 15 KB; the three numbers above measured on the town and reported; the element list with 600 pieces folded opens no slower than with none (reported).

### B1129 Put it in my world (wave K4b; Fable, high)

- **Purpose:** ADR 0145 D11 in the app, as amended by A1, A3, A6 and A8.
- **Owner files:** the B1129 row of section 4.
- **Read first:** section 3; ADR 0145 D11, A1, A3, A6, A8; ADR 0102; B1122's request, B1123's channels, B1125's view, B1126's heights map.
- **Work:** the place dialog (world, dimension, spot, turn); the preview: B1126's map with the building's outline and the chunks that would refuse a straight write marked, and B1125's view with the land around the spot (`copyBuilding:mesh` for the ground: the building's box and 16 blocks around it, the top 48 blocks of each column) and the building see-through in it; **Show what it replaces** (the blocks under the building's own blocks; a building does not clear the space inside its box, and the dialog says so) and the container warning; the way chosen by the world's state, each said in one sentence: **In the game** (Play's request, then "Building… about N seconds" from the number of parts; or the line to type with **Copy**), **Straight into the save** only when `isWorldOpen` is `closed` and every chunk passes, with the backup named and **Take it back out**; every refusal in A1's sentences, naming the place.
- **Live view:** the preview follows the spot and the turn (the land read again after the spot rests for 300 ms).
- **Exit criteria:** section 3's; the chunk at most 20 KB; unit tests for the choice of way (open, closed, unknown; a missing, unfinished and old chunk; another data version; Play running or not).

### B1130 `fixtures/sample-buildings` and parity on the game (wave K5; Fable, high; Gradle)

- **Purpose:** prove every format, the lowering and the region writer on the game, on both targets, in CI.
- **Owner files:** the B1130 row of section 4.
- **Read first:** section 3; ADR 0145 A1, A3, A4, A6, A16; the B1112 report (every check it ran, and "What this changes in each brief" for B1130); `engine-mod/parity/`; `tools/run-fabric-server/`, `tools/run-paper-server/`.
- **Work:** a fixture project with one building from each format (files written by our tests), a voxelised model, a plan, and a world box; a parity GameTest that runs each building's function and compares every block with the building, including a building of several parts (the marker gone and no chunk left forceloaded at the end), the turned functions, a run over land that is not loaded, and two runs at once; the CQ1 round trip placed block for block; the legacy pairs and block entity cases spot-checked against the facts; a server check that writes a building into a world with `writeWorldBox`, starts the server and compares blocks, the light and height maps against a house the game built, a villager claiming the written bed and bell, a refused write into an unfinished chunk, and **Take it back out**; the Bukkit-style folders read from a world a Paper server made; the CI step.
- **Exit criteria:** section 3's; green on both targets; the counts in the report; anything of A3 that the game refuses reported to the orchestrator with the line, not worked around in the fixture.

### B1131 e2e, guide, search, changelog, the user's check list (wave K5; Fable, medium)

- **Owner files:** the B1131 row of section 4.
- **Work:** e2e `copy-a-building-path` (a `.litematic` and a legacy file through the review step with a replaced block; a world box from a scratch save; a model; a plan by hand and a scripted AI plan; the Building Studio; Put it in my world straight into a scratch save and back out; Export this building); the guide page `copy-a-building.md` (D1 to D11 in tasks, the limits CL1 to CL14, the honest photo sentence, whose builds may be shared, that a place in the game is silent when it fails and what to check); `copy-a-building-check.md` for the user (a real key on three photos and which fields they then changed; Litematica opening our `.litematic` and a Litematica-saved file with an armour stand in a region drawn backwards; WorldEdit opening our `.schem`; the lock on Windows with the game open and closed; a building put into a world both ways); search golden queries; the CHANGELOG `[Unreleased]` lines; the guide index and sidebar.
- **Exit criteria:** section 3's; the e2e green three times under `xvfb-run -a`; the golden queries first.

### B1132 Close (wave K6; main session)

ADR 0145 accepted with findings; DESIGN section 23 "Copy a building"; LIVE-VIEW-AUDIT and COVERAGE-AUDIT rows; ROADMAP ticks and a Milestone Log row; HANDOFF state and the user's questions; the plan's notes moved into the ADR and the plan deleted; sizes measured from an empty `app/out`.

## 6. Reserves

- **B1133** Axiom `.bp` read, once a free sample exists to test against.
- **B1134** Bedrock `.mcstructure` read and write (if the world converter's B1147 has not done it).
- **B1135** A selection wand in the game: two corners marked in Play's world sent to **From one of my worlds**.
- **B1136** A compact block layout for large templates, if the user's use shows D9's limits or 63 bytes a block are too much.
- **B1137** A trim of `app.asar` of at least 400 KB (starting from ADR 0079 D4's reserve), run before B1123 only if the user declines the larger budget (ADR 0145 A11).
- Named follow-ups without an id (B1138 onward are the world converter's): **Clear the space first** when placing (CL11); a lock check on macOS; a textured whole-building view.

## 7. Notes from implementation

- **The fold (2026-12-09, the orchestrator).** K0's three spikes are folded into ADR 0145 (A1 to A16) and the briefs above. New briefs: **B1119b** (the mesher) and **B1121b** (render-time lowering). Changed most: pieces 32 cubed and at most 1,000; lowering in parts with a marker; typed arrays and `CopiedBlocks`; the building view in block colours; no prompt raise; `app.asar` share 450 KB with a question for the user.
