# Bring in a pack or mod: plan and briefs

Orchestrator, 2026-12-10, at commit `53822c51`, checked again at `81fd89c4` (the 26.4 plan's B1209 to B1212 and B1211b merged, plugin API 1.49.0; ADR 0150's B1221, B1222, B1224 and B1226 merged, B1225 running). Design: [ADR 0151](adr/0151-bring-in-a-pack-or-mod.md) (Proposed: D1 to D17, nine vetoable defaults). The user's words (2026-12-10): "You should be able to import any mod datapack resource pack from online and edit it however you like. You should be able to see all parts of what it does and how tweak it to what you like". Brief ids **B1237 to B1256**; reserves **B1257 to B1260**. Two plans are open beside this one: the Minecraft 26.4 release ([ADR 0149](adr/0149-minecraft-26-4-release.md), [`PLAN-minecraft-26-4.md`](PLAN-minecraft-26-4.md), briefs B1209 to B1220) and Change anything in Minecraft ([ADR 0150](adr/0150-change-anything-in-minecraft.md), [`PLAN-change-minecraft.md`](PLAN-change-minecraft.md), briefs B1221 to B1236). Section 4 names every file this plan shares with them and when it may take each one. No brief here touches `packages/targets/mc-26.4/src/target.ts`, the measured fact modules or the other plans' new folders while they hold them.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| The user, 2026-12-10 | Open any data pack, resource pack or mod, from a file, the user's game or online, as a mod of the user's own, every file editable in MSM's Studios | All |
| The user, 2026-12-10 ("see all parts of what it does") | **What this mod does**: what it adds and changes in words, what runs when, recipes and drops, world generation, a mod's code named; for every mod | B1248, B1249, B1250, B1251 |
| The user, 2026-12-10 ("tweak it to what you like") | Change a mod without changing its jar: an add-on over the mod, ADR 0150's Change, Compare and Put back with the mod as the base | B1252 |
| ADR 0046 D8, ADR 0136 D9 (Modrinth for extra mods only) | Modrinth search and SHA-512 checked downloads for packs and mods | B1239, B1240, B1245 |
| `docs/COVERAGE-AUDIT.md` section 3 | Files a pack holds that MSM has no kind for: kept, exported unchanged, and counted as rows | B1237, B1243 |

**Not in scope:** reading or decompiling mod code; changing a mod's jar (reserve B1258); CurseForge in the app (reserve B1257); `.mrpack` modpacks as a source (reserve B1259); Bedrock packs (reserve B1260); playing Forge, NeoForge or Quilt mods; any change to the other plans' briefs, the reserves and follow-ups of closed batches.

## 1. What was checked, and what is true in the code

Checked at `53822c51`, on Modrinth's public API and on mcmeta on 2026-12-10 (downloads into the planning session's scratch folder, SHA-512 checked, listed and discarded; counts, slugs and licence ids only; nothing kept or committed):

- **P1** No pack or mod import exists. What comes in today: structure and building files (Import Structure…, Copy a building, ADR 0145), Blockbench models, pictures and sounds one at a time (Import assets: `session/importers.ts`), worlds (Convert a world, ADR 0146), and Minecraft's own files one at a time (ADR 0150, in progress).
- **P2** The zip reader: `packages/interop/src/minecraft-install/jar-index.ts` (B1221): `readJarIndex(read, size, { keep? })`, `readJarEntry(read, index, path, { maxBytes })`, `JarIndexError`, fflate's streaming `Inflate` in 64 KB slices, CRC-32 checked; `openNodeRangeFile` and `sha1OfFile` in `packages/interop/src/node.ts`. Nothing in it is specific to Minecraft's jar but the callers' path filter.
- **P3** Placement: `app/src/renderer/src/minecraft-files/catalogue.ts` (B1222) `minecraftPlaces(kinds, target)` (one probe lowering a kind, folders from `Target.folders` and the kinds), `placeOf(packPath, places)` which returns `null` for any namespace but `minecraft` (line 291), `splitPackPath`, `idPathOf`, `howOfKind`; `copy-model.ts` `changeOf(entry, bytes, project, { sidecar, importStructure })` (JSON parsed, structure templates through an injected importer, languages and sound events start empty), `startFrom`, `putBack`, `tagChange`; `classify.ts` `minecraftChangeOf`, `minecraftChangesOf`, `elementPackPath`, `assetPackPath`; `groups.ts` `MINECRAFT_GROUPS`, `groupOfKind`, `words`; `names.ts`; `not-offered.ts`. All pure, in `tsconfig.node.json`'s list.
- **P4** Modrinth: `packages/interop/src/modrinth/resolve.ts` (`MODRINTH_API`, `modrinthProjectRef`, `resolveModrinthMod`, `ModrinthModFile` with SHA-1, SHA-512 and size, `ModrinthLookupError`, an injected `Downloader` from `fabric/types.ts`), `updates.ts` (`MODRINTH_UPDATE_URL`, the batched call), `index.ts`; modpacks pin and install extra mods SHA-512 checked (`app/src/main/platform/modpacks.ts`, `test-in-minecraft.ts`; `mods/.msm-installed.json` role `extra`).
- **P5** Modrinth's API, read by hand: `GET /v2/search` with `facets` `[["project_type:datapack"],["versions:26.3"]]` works without a key; a data pack hit reports `project_type: "mod"` and `all_project_types: ["datapack","mod",…]`; hits carry `slug`, `title`, `author`, `description`, `downloads`, `icon_url`, `license` (an SPDX id or `LicenseRef-…`), `versions`, `date_modified`; `GET /v2/project/{id}` gives `license: { id, name, url }` and `source_url`; `GET /v2/project/{id}/version?loaders=["datapack"]&game_versions=["26.3"]` gives files with `filename`, `size`, `primary`, `url` on `cdn.modrinth.com` and `hashes.sha1`, `hashes.sha512`; resource packs use the loader `minecraft`; `GET /v2/version_file/{sha1}?algorithm=sha1` answers 404 for an unknown file; headers `x-ratelimit-limit: 300`. `api.curseforge.com` answers 403 without a key.
- **P6** The sample (most downloaded with a 26.3 version): **35 data packs**, 24 with no file outside a known folder (root files aside), 862 of 37,023 files outside (801 in one pack's `data/lcmt/lostcities/`), 8 with overlays, 4 with the plural folders of 1.20, formats 121 (21 packs), 15 (6), others; **40 resource packs**, 18 with nothing outside, about 6,100 of 52,008 files outside (OptiFine's `optifine/` in nine packs, `mcpatcher/`, `emf/`, `optigui/`, `polytone/`, `celestial/`, `fabricskyboxes/`, `lang_rpo/`), `__MACOSX/` junk in three, 8 with overlays, 2 at 26.3's 97.1 and 16 at 15 with a range, 9 files in two packs not strict JSON; licences: all rights reserved for 11 data packs and 24 resource packs. The largest downloads were 45 MB (packs over that were not sampled: B1237 takes them). The classification was the orchestrator's folder list, not MSM's kinds: B1237 measures against `minecraftPlaces`.
- **P7** **44 Fabric mods** for 26.3 (one over 25 MB skipped): 41 have Mixin configurations, about half an access widener; client and performance mods are mostly classes and language files; Biomes O' Plenty holds 3,098 asset and 2,378 data files beside 296 classes (models 1,340, worldgen 721, textures 697, item definitions 497, block states 493, loot tables 463). Lithium (409 classes), AppleSkin (35), Biomes O' Plenty (278) and Entity Culling (33) name Minecraft's classes by Mojang's package names and never as `class_NNN`.
- **P8** Pack history: `https://raw.githubusercontent.com/misode/mcmeta/summary/versions/data.json` lists 474 versions with `data_pack_version`, `data_pack_version_minor`, `resource_pack_version`, `resource_pack_version_minor`, `type` and `release_time` (26.4: 129 and 104; 26.3: 121 and 97; 1.21: 48 and 34; 1.20.1: 15 and 15). `tools/sync-mcmeta` already vendors mcmeta's `version.json`, `registries.json`, `commands.json`, `blocks.json` and `files.json` per target (`--only files` alone).
- **P9** Exports: `packages/exporters/src/assets.ts` `EXPORTED_ASSET_FOLDERS` (`textures`, `sounds`, `font`, `texts`, `shaders`), `assetOutputFiles(project, readAsset)` writes each asset at `assets/<ns>/<path>` of the resource pack layer, anything else `export.asset-skipped`; the data pack exporter synthesises `pack.mcmeta` when the project has none; the pack picture is `assets/<ns>/pack.png` (`studios/PackSettings.tsx`, `packPicturePath`).
- **P10** The project: `Project.settings: Record<string, Json>` (`packages/plugin-api/src/model.ts`), read and kept as written by `packages/core/src/io/load.ts` (lines 98 to 100); `layout.ts` `CONTENT_DIR` `content`, `ASSETS_DIR` `assets`; `walk.ts` skips names that start with `.`. Whether load and save leave a third folder (`original/`) alone is not read: B1243 tests it.
- **P11** The game folders: `packages/interop/src/launchers/` (`discover.ts`, `official.ts`, `mmc.ts`, `curseforge.ts`, `client-jar.ts`), `instances/`; worlds are listed by `app/src/main/platform/try-it-worlds.ts` and `copy-building/world-files.ts` with their `level.dat` names.
- **P12** Jobs on untrusted files: `app/src/main/platform/copy-building.ts` starts `copy-building-worker.ts` (main's second entry) as a `utilityProcess`; `convert-world-process.ts` is main's third entry; both keep their pure jobs in `app/src/main/copy-building/` and `convert-world/` (never `electron` or `platform/`).
- **P13** The runtime's dev mode: `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/DevBiomeLists.java` writes `<gameDir>/msm-dev/biome-lists.json`; `app/src/main/platform/worldgen-biome-lists.ts` reads it like a save (real paths inside the game folder, 8 MB, every value checked, the version equal to the target's, the game folder Play last reported).
- **P14** Functions: `@msm/sim` reads commands for Try it and `lineSupport` (the Function editor's marks, a lazy chunk; ADR 0120); the live views worker (`app/src/renderer/src/liveviews/worker.ts`, `client.ts`) is the only module that takes `@msm/sim`'s evaluators. The Function editor's plain frame is ADR 0148's (B1199).
- **P15** Home's tile groups (`components/home/tiles.ts`): `start` (**Start here**), `blocks`, `creatures`, `vehicles`, `magic`, `worlds`, `games`, `looks`, `more`.
- **P16** Budgets at B1205's close: first paint 5,601,147 bytes (stop line 5,767,168); renderer 22,271,869 (stop line 22,858,956); `app.asar` 34,089,628 (stop line 34,603,008); AI prompt 110,298 of 110,300; e2e 87 spec files; plugin API 1.48.0. The 26.4 plan spends up to +24,000 bytes of first paint, +40 KB renderer, +150 KB `app.asar`, one spec and plugin API 1.49.0; ADR 0150's plan up to +1,500 bytes, +200 KB, +80 KB and one spec. This plan's shares (section 3) come on top; each brief measures on its own base.

## 2. Decisions and questions for the user

The decisions are ADR 0151 D1 to D17. Asked at the close with the checks (none blocks a wave):

1. **Bring it in** makes a new mod; adding a pack into the mod you have open is under More options. Right?
2. Search online is Modrinth, in the app. CurseForge and other sites open in your browser, and you bring the downloaded file in From a file. Right? (CurseForge in the app with your own key is reserve B1257, if you want it.)
3. Files MSM thinks are wrong (most worked in the game) are kept as they are, each with **Make it editable**. Right?
4. A pack made for 26.3 or 26.4 comes in on that version and is offered the Move; a pack for an older Minecraft comes in on the newest with its folders renamed, and what does not fit is kept as it is. Right?
5. A mod is changed through an add-on (a resource pack and a data pack beside the untouched mod). MSM never changes a mod's jar and never reads or decompiles its code. Right?
6. A copy of the original download is kept in your mod's `original/` folder (never exported), so Compare and Put back work. Right?
7. Files whose licence says "All rights reserved" may be changed for your own game; every export and share warns you and names the licence and the author, but never stops you. Right?
8. The AI helper may read and change brought-in files like the rest of your mod, only when you ask it something. Right?
9. **What this mod does** is for every mod, yours too. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, `df -h` before building).

- **Read first:** root `CLAUDE.md`; ADR 0151 in full; ADR 0150 D1 to D3 and D8; ADR 0145 D10 and A6 (the worker); ADR 0046 D5 and D6; ADR 0066 D1 to D3; `app/CLAUDE.md`, `packages/interop/CLAUDE.md` and the scoped `CLAUDE.md` of the area; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/ONE-MODE-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan and the other two plans. Lines for them go in the report's "Notes for the plan".
- **Nothing of anyone else's in the repository.** No pack, mod, picture, sound, class file or text from Modrinth or any other source is committed, bundled, used in a test, fixture, example or the docs, or written anywhere but the user's own project on the user's pick. Tests use MSM's own made-up packs and jars written by test helpers at test time (`app/test/helpers/` and `packages/interop/test/helpers/`: packs with MSM's own words, pictures from `makePng`, a tone `.ogg` MSM writes, structure templates MSM's writer makes, class files a helper writes byte by byte with MSM's own names), with `pack.mcmeta` formats taken from the target facts, never typed. A test that wants real downloads reads `MSM_REAL_PACKS_DIR` and skips without it, reporting only counts, sizes and times. Spikes report counts, slugs and licence ids only.
- **Never Mojang's files either:** ADR 0150's rule stands (`MSM_REAL_CLIENT_JAR` for real-jar tests; nothing of Minecraft's committed).
- **Read, never run:** brought-in files are untrusted data. Main reads them only in the bring-in `utilityProcess` (B1240); every path is checked against the archive root; nested archives are listed, never opened; class files are read only for names (the class's own name and the `@Mixin` annotation's target names in the constant pool and `RuntimeInvisibleAnnotations`); no method body is read, no decompiler is added, nothing is loaded into a JVM by MSM. Python scripts that read downloads run with `-I` from a folder of their own.
- **Network:** only on the user's press (Search, Bring it in, Where did this come from?); the app's generic user agent; the typed words, filters, ids and hashes only; e2e uses a local stub through `MSM_E2E_MODRINTH` (B1240) and `watchNetwork` fails a spec on any other request.
- **No version literal** outside `packages/targets` (`node tools/check-deps/index.ts`): formats and Minecraft versions come from the targets' facts and B1241's pack history; folders from `Target.folders` and the kinds.
- **One undo step** for **Add to my open mod**, **Make it editable**, **Put the original back**, **Change this in <mod>** and **Put <mod>'s back**, through `applyChangeset` (asset bytes through its `writes`, ADR 0045). A new mod is written by core's save and opened; it is not an undo step.
- **Live view (ADR 0119 D1):** every brief names the view that shows its result and how fast it follows an edit; a brought-in element uses its kind's existing view; a kept file shows its text or picture; a part that cannot be shown is a line for the guide's limits.
- **Findable (ADR 0124 D15):** every new command, tile, card, page and guide page gets search words; B1254 adds the golden queries (written by hand).
- **Plain words:** British English, no ids in the default view (ids under More options), versions named from the facts, licences in words; every new user-facing sentence listed in the report for B1254.
- **Budgets (ADR 0151 D17):**
  - **First paint:** each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`). Shares: B1244 1,000 bytes (the File menu item, the Home tile, the palette lines; the dialog behind a lazy `open.ts`), B1248 500 (the sidebar's link and its palette line), every other brief 0. A brief over its share stops and reports. Stop line 5,767,168.
  - **Renderer (lazy only):** at most +250 KB in all: B1242 30 KB, B1244 60 KB, B1245 30 KB, B1246 15 KB, B1248 50 KB, B1249 20 KB, B1250 20 KB, B1252 15 KB, B1253 5 KB, B1254 and B1255 5 KB together. Stop line 22,858,956.
  - **`app.asar`:** at most +120 KB: B1238 25 KB, B1239 15 KB, B1240 40 KB, B1241 25 KB (the pack history compacted and gzipped like the other vendored data), B1251 5 KB, 10 KB spare. Stop line 34,603,008. B1254 builds `dist:dir` once and reports it.
  - **The AI prompt:** new lines fit 110,300 characters by rewording; a raise is the close's to record.
  - **Time:** B1246 measures bringing in 2,000 and 8,000 files (within 10 s and 30 s on CI) and B1248 the page for 8,000 elements (within 2 s); a miss is a finding in the report, not a stop.
- **Gradle:** B1247 and B1251 only, at most two Gradle briefs at once across all plans (HANDOFF); both after the 26.4 plan's M3 (B1214, B1215) and ADR 0150's B1223 have merged.
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| I0 | **B1237** the census (high) · **B1238** the reader (medium) · **B1239** Modrinth (medium) | at once | New files only, but one export line each in `@msm/interop`'s indexes (below). No Gradle. |
| I1 | **B1240** main: the bring-in job and its channels (high) · **B1241** the pack history fact (medium) · **B1242** what becomes what (high) · **B1243** kept as is, the source record and `original/` (medium) | I0 merged; B1240 also after the 26.4 plan's M2 (B1213 may hold `ipc.ts`); B1241 after the 26.4 plan's B1212 (merged at `71cbe65e`: plugin API 1.49.0) | B1242 uses B1237's census to fix its reasons' words. |
| I2 | **B1244** the dialog, From a file and the review (high) · **B1245** From my game and Find online (medium) · **B1246** writing the mod, the round trip (high) · **B1247** the spike on the game (high; Gradle) | I1 merged; B1244 also after ADR 0150's wave C1 (`App.tsx`, `tiles.ts`, `built-in-commands.ts`) and not while its B1231 or the 26.4 plan's B1216 runs; B1247 after the 26.4 plan's M3 and ADR 0150's B1223 | B1245 and B1246 build into B1244's dialog: B1244 merges first, they rebase. |
| I3 | **B1248** What this mod does (high) · **B1249** what runs when (high) · **B1250** mods: their files, their code named (medium) · **B1251** what each mod registered, after a Play (high; Gradle) | I2 merged; B1248 also after ADR 0150's C1 (`ElementSidebar.tsx`, `MyThings.tsx`); B1251 within the Gradle limit | B1249 and B1250 add parts to B1248's page by its registry (no shared file). |
| I4 | **B1252** change a mod or pack without copying it (high) · **B1253** licences, credit and exports (medium) | I3 merged; B1252 after ADR 0150's close B1233; B1253 after ADR 0150's C2 (B1230) and the 26.4 plan's M2 | |
| I5 | **B1254** e2e, guide, search, palette words, changelog (medium) · **B1255** the AI helper's words and tool (medium) | I4 merged; and ADR 0150's C3 and the 26.4 plan's M4 merged | One-owner files across all plans. |
| I6 | **B1256** close (main session) | I5 | ADR 0151 accepted with findings; DESIGN section 26; this plan folded in and deleted. |
| Reserve | **B1257**, **B1258**, **B1259**, **B1260** (section 6) | | On the user's word. |

**Files this plan shares with the other two.** HANDOFF names some files with one owner at a time across all plans. Whichever wave starts first with one of them holds it until that wave merges; the other waits (a brief that finds the file held stops before editing it and reports). The orchestrator records each handover in the section 7 of every plan concerned.

| File | 26.4 plan | ADR 0150's plan | This plan |
|---|---|---|---|
| `app/src/main/ipc.ts`, `app/src/preload/index.ts`, `app/src/shared/platform.ts` | B1213 only if it needs a channel (M2) | B1221 (C0, merged) | B1240 (I1); B1252 only if Play needs a field (I4) |
| `app/src/renderer/src/App.tsx` | none | B1224 (C1) | B1244 (I2) |
| `app/src/renderer/src/commands/built-in-commands.ts` | B1216 (M4) | B1224 (C1), B1231 (C3) | B1244 (I2: commands), B1248 (I3: one command), B1254 (I5: sentences) |
| `app/src/renderer/src/components/home/tiles.ts` | none | B1224 (C1: one line) | B1244 (I2: one line) |
| `app/src/renderer/src/minecraft-files/catalogue.ts` | none | B1222 (C0, merged; read-only since) | B1242 (I1: one optional parameter of `placeOf`, below) |
| `app/src/renderer/src/minecraft-files/copy-model.ts`, `classify.ts`, `components/minecraft-files/` (picker, banner, compare) | none | B1222 to B1232 (C0 to C3) | B1252 (I4, after B1233) |
| `app/src/renderer/src/components/ElementSidebar.tsx`, `components/home/MyThings.tsx` | none | B1225 (C1) | B1248 (I3) |
| `app/src/renderer/src/components/ExportFabricJarDialog.tsx` | none | B1225 (C1: one line) | B1253 (I4: one line) |
| `app/src/renderer/src/components/export-paper-model.ts` | B1213 (M2) | B1230 (C2: one line) | B1253 (I4: one line) |
| `app/src/renderer/src/session/plain-problems.ts` | B1213 then B1212 (M2) | B1225 (C1: one merge line) | B1253 (I4: one merge line for `plain-problems-import.ts`) |
| `packages/plugin-api/src/target.ts`, `src/index.ts`, `src/version.ts`, `package.json`, `CHANGELOG.md`, `test/` | B1212 (M2: 1.49.0) | none | B1241 (I1: 1.50.0) |
| `packages/targets/mc-26.3/src/index.ts`, `mc-26.4/src/index.ts` (lazy hooks), each `vendor/mcmeta/SOURCE.json`, `tools/sync-mcmeta/` | B1210 (M1, merged) | none | B1241 (I1: one hook line each, a new `vendor/mcmeta/versions.json`) |
| `packages/interop/src/modrinth/index.ts` | B1213 (M2, if **Update mods** touches it) | none | B1239 (I0: one export line, after B1213 or at the end of the brief by a rebase) |
| `packages/interop/src/index.ts`, `src/node.ts` | none open | B1221 (C0, merged) | B1238, B1239 (I0: export lines only; the second to merge rebases) |
| `engine-mod/parity/` | B1214, B1215 (M3) | B1223 (C1: new files) | B1247 (I2: new files; the parity mod's `fabric.mod.json` entry lines after M3 and B1223 merged) |
| `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/` | B1211 (M1, merged) | none | B1251 (I3: a new class and one line where dev mode starts its writers) |
| `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md`, `packages/ai/src/prompt/` with its pinned hashes, `packages/ai/src/tools/`, `app/src/renderer/src/ai/tool-executor.ts` | B1213 (M2), B1216 (M4) | B1231, B1232 (C3) | B1254, B1255 (I5) |

**The one change in ADR 0150's files before its close:** B1242 gives `placeOf(packPath, places)` a third, optional parameter `{ namespace?: string | 'any' }` (default `minecraft`, so every present caller is unchanged), with its test in `app/test/minecraft-files/`. No other line of `minecraft-files/` changes before B1233; B1252 generalises the rest after it.

Owners within this plan:

| Shared file or folder | Owner |
|---|---|
| `tools/pack-census/` (new: `index.ts`, `classify.ts`, `README.md`), `docs/reference/spikes/b1237/` (new: `README.md`, `census.json` with counts, slugs and licence ids only) | B1237 (I0) |
| `packages/interop/src/packs/` (new: `archive.ts`, `folder.ts`, `root.ts`, `pack-meta.ts`, `identity.ts`, `mod-meta.ts`, `class-names.ts`, `junk.ts`, `limits.ts`, `index.ts`), `packages/interop/test/packs/` (new), `packages/interop/test/helpers/made-up-packs.ts` (new), the export lines in `src/index.ts` and `src/node.ts` | B1238 (I0) |
| `packages/interop/src/modrinth/search.ts`, `projects.ts`, `download.ts` (new), `modrinth/licences.ts` (new: SPDX ids to a licence family, no words), `packages/interop/test/modrinth/` (new), the export line in `modrinth/index.ts` | B1239 (I0) |
| `app/src/main/bring-in/` (new, pure: `jobs.ts`, `serve.ts`, `protocol.ts`, `write-project.ts`, `game-sources.ts`, `registered.ts`), `app/src/main/platform/bring-in.ts`, `bring-in-process.ts` (main's fourth entry), `online-packs.ts` (new), `app/electron.vite.config.ts` (the entry), `ipc.ts`, `preload/index.ts`, `shared/platform.ts` and a new `shared/bring-in.ts` (types), `main/e2e-hooks.ts` (`MSM_E2E_MODRINTH`), `app/test/main-bring-in*.test.ts` (new), `ipc-contract.test.ts` (samples) | B1240 (I1) |
| `packages/plugin-api/` (`PackHistory`, `Target.loadPackHistory?`, 1.50.0), `tools/sync-mcmeta/` (`--only versions`), `packages/targets/mc-26.3/` and `mc-26.4/` `vendor/mcmeta/versions.json` (new), `src/pack-history.ts` (new), the hook line in each `src/index.ts`, `packages/targets/all/test/pack-history.test.ts` (new), `app/electron.vite.config.ts`'s vendored list if it needs the file named (else nothing) | B1241 (I1) |
| `app/src/renderer/src/bring-in/` (new, pure: `places.ts`, `map.ts`, `lenient-json.ts`, `versions.ts`, `report.ts`, `reasons.ts`, `groups.ts`), `minecraft-files/catalogue.ts` (the one parameter), `app/test/bring-in/` (new) | B1242 (I1) |
| `packages/exporters/src/assets.ts` (the `kept/` route), `packages/exporters/src/problem-codes.ts` (one code if needed), `packages/exporters/test/kept-files.test.ts` (new), `packages/core/test/original-folder.test.ts` (new), `app/src/renderer/src/bring-in/source-record.ts` (new), `app/test/bring-in/source-record.test.ts` | B1243 (I1) |
| `app/src/renderer/src/components/bring-in/` (new: `BringInDialog.tsx`, `open.ts`, `FileSource.tsx`, `ReviewStep.tsx`, `MadeOf.tsx`, `use-bring-in.ts`), `main/menu.ts` (File > **Bring in a pack or mod…**), `App.tsx`, `components/home/bring-in-tile.ts` (new), `components/home/tiles.ts` (one line), `commands/built-in-commands.ts` (two commands), the window's drop handler (named in the report), `app/test/components/bring-in/` (new), `app/test/components/Home.test.tsx` (the tile) | B1244 (I2) |
| `components/bring-in/GameSource.tsx`, `OnlineSource.tsx`, `ResultCard.tsx`, `LicenceLine.tsx`, `where-from.ts` (new), their tests | B1245 (I2) |
| `app/src/renderer/src/bring-in/write.ts`, `add-to-mod.ts`, `round-trip.ts` (new), `app/test/bring-in/write*.test.ts`, `round-trip.test.ts`, the timing test | B1246 (I2) |
| `engine-mod/parity/src/main/java/dev/mcsupermods/parity/ModOverrideProbeTest.java` (new), its client counterpart where the parity mod keeps client GameTests (new, named in the report), two made-up probe mods built by the parity build (new, MSM's own files only, named in the report), the parity mod's `fabric.mod.json` entry lines, `fixtures/bring-in-probe/` (new), `docs/reference/spikes/b1247/` (new) | B1247 (I2) |
| `app/src/renderer/src/whats-in-mod/` (new: `WhatThisModDoes.tsx`, `open.ts`, `model.ts`, `parts/index.ts` with an `import.meta.glob` of `*.part.tsx`, `adds.part.tsx`, `changes.part.tsx`, `recipes.part.tsx`, `worldgen.part.tsx`, `looks.part.tsx`, `kept.part.tsx`, `credit.part.tsx`), `components/ElementSidebar.tsx` (the link), `components/home/MyThings.tsx` (the card's link), `commands/built-in-commands.ts` (one command), `app/test/whats-in-mod/` (new) | B1248 (I3) |
| `whats-in-mod/parts/runs.part.tsx` (new), `app/src/renderer/src/liveviews/functions/` (new: `graph.ts`, `starters.ts`), one lane in `liveviews/worker.ts` and `liveviews/client.ts`, their tests | B1249 (I3) |
| `whats-in-mod/parts/mod.part.tsx`, `code.part.tsx` (new), `app/src/renderer/src/bring-in/mod-things.ts`, `mixin-words.ts`, `loaders.ts` (new), their tests | B1250 (I3) |
| `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/DevRegistered.java` (new) and its one start line (named in the report), its JUnit or GameTest (new), `whats-in-mod/parts/registered.part.tsx` (new) | B1251 (I3) |
| `app/src/renderer/src/minecraft-files/` and `components/minecraft-files/` (generalised to a base: named in the report), `app/src/renderer/src/bring-in/add-on.ts` (new), `app/src/main/platform/play.ts` and `test-in-minecraft.ts` (the base mod installed; named lines), their tests | B1252 (I4) |
| `app/src/renderer/src/session/plain-problems-import.ts` (new, lazy), `session/plain-problems.ts` (one merge line), `bring-in/licences.ts` (words for B1239's families), `studios/PackSettings.tsx` (**Credit**), `components/ExportFabricJarDialog.tsx` and `export-paper-model.ts` (one line each), the other export and share dialogs (named in the report), `tools/community-repo/` (the refusal), `packages/plugins/library/test/no-brought-in-content.test.ts` (new), their tests | B1253 (I4) |
| `app/e2e/bring-in-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/search/golden-queries.json`, `app/src/renderer/src/search/sources/` (only if a new source is needed: named), `commands/built-in-commands.ts` (sentences), `docs/guide/` (`bring-in-a-pack-or-mod.md` and `bring-in-check.md` new, `README.md`, `modpacks.md`, `adding-to-vanilla.md`, `targets.md`, `live-views.md`, `change-minecraft.md` once it exists), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]` | B1254 (I5) |
| `packages/ai/src/prompt/` (`app-map.ts` and the topic file the words fit), `packages/ai/src/tools/` (the new tool), `app/src/renderer/src/ai/tool-executor.ts` and a new `ai/whats-in-mod-tool.ts`, `app/test/ai-prompt-truth*.test.ts` and the pinned hashes, `packages/ai/test/` | B1255 (I5) |

## 5. The briefs

### B1237 The census: what real packs and mods hold (wave I0; high)

- **Purpose:** ADR 0151's numbers measured against MSM's own placement and schemas on both targets, before B1242's reasons and D6's default rely on them; answers C1 to C14 in `docs/reference/spikes/b1237/README.md`.
- **Read first:** section 1 (P5 to P8); `app/src/renderer/src/minecraft-files/catalogue.ts`; `@msm/schemas` `validateJson`; `packages/targets/all/` (`builtInTargets`, `targetFacts`).
- **Owner files:** the B1237 row of section 4.
- **Work:** `tools/pack-census/index.ts` (Node; network; run by hand, never in CI) samples by Modrinth's most downloaded with a version for each target's `mcVersion`: at least 30 data packs, 30 resource packs and 30 Fabric mods per target, and the 10 largest packs it can find under 1 GB; downloads each primary file into a temporary folder outside the repository, checks its SHA-512, reads it, deletes it. It classifies every file with B1222's `minecraftPlaces` and a copy of the namespace option B1242 will add (the tool's own, until B1242 lands), parses JSON strictly and leniently, validates every placed element against the target with `validateJson`, and, for mods, counts classes, Mixin configurations and their targets (Mojang names or not) from the class file's annotation names only.
- **Questions:** C1 packs with no file kept as is, by type and target; C2 the kept folders, by count, with whom they belong to (OptiFine, a named mod, unknown); C3 placed files that fail MSM's validation, by kind and by the first problem's code, with ten sampled causes in words (a schema stricter than the game, the pack's own mistake, another version); C4 files not strict JSON, by kind; C5 formats and overlays; C6 the largest pack's entries and inflated size (D2's limits); C7 the read time of the five largest (index, then every entry); C8 licences by family; C9 for mods: classes, assets, data, Mixin configurations, Mixin targets named by Mojang's names, entry point kinds, nested jars, access wideners, JSON with `fabric:load_conditions`; C10 how many of a mod's blocks, items and mobs its files name (block states, item definitions, language keys) against the counts its language file implies; C11 among the 20 most downloaded Forge, NeoForge and Quilt mods for each target, which identity file each has; C12 the API as P5 says (facets, loaders, hash lookup, the rate limit) and what differs; C13 a dry round trip per pack (place, lower in memory, compare as D7 says), differences by reason; C14 every count on 26.4 as on 26.3.
- **Exit criteria:** the README with each answer, its evidence (counts) and what B1242, B1243 and B1246 must do differently if an answer is not what ADR 0151 assumed (D2's limits, D6's default, the kept reasons' words); `census.json` with counts, slugs and licence ids only; `pnpm lint`, `node tools/check-deps/index.ts`; nothing downloaded left on disk (the report says where the temporary folder was and that it is gone).
- **Out of scope:** the app; any change to `minecraft-files/`.

### B1238 The reader (wave I0; medium)

- **Purpose:** ADR 0151 D2: any zip, jar or folder read as a pack or mod, safely, without running anything.
- **Read first:** section 3's "Read, never run"; `packages/interop/src/minecraft-install/jar-index.ts` and its tests; `packages/interop/CLAUDE.md`.
- **Owner files:** the B1238 row of section 4.
- **Work:**
  - `archive.ts`: `openPackArchive(read, size)` over B1221's `readJarIndex` (all entries kept, not only Minecraft's folders) and `readPackEntry` over `readJarEntry`; `folder.ts`: the same answer for a folder through an injected file reader with real-path containment.
  - `root.ts`: the pack's root (the archive's top, or its one top folder holding `pack.mcmeta`, `fabric.mod.json` or `META-INF/`), and the paths relative to it.
  - `pack-meta.ts`: `pack.mcmeta` read leniently (a byte order mark, `//` and `/* */` comments, trailing commas; the lenient reader is shared with B1242's `lenient-json.ts` by export): `pack_format`, `supported_formats` in every form, `min_format`, `max_format`, `overlays.entries` (directory and formats), `filter`, `features`, description.
  - `identity.ts`: what the thing is (`datapack`, `resourcepack`, both, `fabric-mod`, `quilt-mod`, `forge-mod`, `neoforge-mod`, `modpack` (`modrinth.index.json`), `bedrock-pack` (`manifest.json` with `format_version` and `header`), `world` (`level.dat`), `unknown`), from the files present.
  - `mod-meta.ts`: `fabric.mod.json` (id, version, name, description, authors, contact, licence, icon, environment, entrypoints by kind with class names, mixins with their config paths, access widener, `depends`, `recommends`, `suggests`, `breaks`, `jars`), `quilt.mod.json`'s equivalent, the TOML files' `modId`, `version`, `displayName`, `license` (a small TOML reader of the keys named; anything else ignored); each Mixin configuration (`package`, `mixins`, `client`, `server`).
  - `class-names.ts`: from a class file's constant pool only, its own name and the class names a `@Mixin` annotation names (`RuntimeInvisibleAnnotations`, `RuntimeVisibleAnnotations`); no attribute holding code is read; malformed files answer `null`.
  - `junk.ts` (`__MACOSX/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`), `limits.ts` (D2's numbers as constants, adjusted by B1237's C6 if it has reported; otherwise the ADR's).
  - Tests over made-up packs and jars written by `test/helpers/made-up-packs.ts` (MSM's words, `makePng` pictures, class files written byte by byte): a pack inside one folder, overlays, every `supported_formats` form, comments, each identity, a Fabric and a NeoForge jar, a Mixin configuration and a class whose `@Mixin` names two classes, a hostile path, a nested jar listed and not opened, every limit, junk listed.
- **Exit criteria:** `pnpm --filter @msm/interop test`, `pnpm typecheck`, `pnpm lint`, `node tools/check-deps/index.ts`; the time to open and list a made-up pack of 10,000 entries in the report.
- **Out of scope:** main and the renderer (B1240, B1242).

### B1239 Modrinth (wave I0; medium)

- **Purpose:** ADR 0151 D3: search, project details, versions, a SHA-512 checked download and the hash lookup, as pure code over the injected downloader.
- **Read first:** section 1 P4 and P5; `packages/interop/src/modrinth/resolve.ts` and `updates.ts` with their tests; ADR 0046 D6.
- **Owner files:** the B1239 row of section 4.
- **Work:** `search.ts` (`searchModrinth({ query, type, mcVersion, loader?, sort, offset })` building the `facets` and answering hits with `projectId`, `slug`, `title`, `author`, `description`, `downloads`, `iconUrl`, `licenceId`, `updated`, `types` (from `all_project_types`), and `total`; `datapack` searched by `project_type:datapack`), `projects.ts` (`modrinthProject(id)`: licence `{ id, name, url }`, `sourceUrl`, `issuesUrl`, team members' names; `modrinthVersions(id, { loaders, mcVersion })`: the newest first with each file's name, size, primary flag, URL and hashes; `modrinthVersionByHash(sha1)`, `null` on 404), `download.ts` (`downloadChecked(download, file, { maxBytes })`: refused over the cap, SHA-512 compared, a mismatch an error with no bytes kept), `licences.ts` (SPDX ids and `LicenseRef-All-Rights-Reserved` to a family: `open`, `open-same-licence`, `credit`, `non-commercial`, `no-derivatives`, `public-domain`, `all-rights-reserved`, `own-terms`, `none`; words come in B1253). Only `cdn.modrinth.com` and `api.modrinth.com` URLs are fetched; the base URL is injectable for the e2e stub. Answers are checked field by field (unknown or missing fields skipped, never thrown on).
- **Exit criteria:** `pnpm --filter @msm/interop test` (each call against recorded answers written by hand in the test from P5's shapes, with MSM's made-up names; a lying hash; a 404; a 429 with its reset header turned into a sentence), typecheck, lint, check-deps.
- **Out of scope:** main's network (B1240); the UI (B1245).

### B1240 Main: the bring-in job and its channels (wave I1; high)

- **Purpose:** ADR 0151 D1, D2, D3, D7 and D10's after-a-Play read: everything main does, behind one set of channels.
- **Read first:** section 3; P11 to P13; `app/src/main/platform/copy-building.ts`, `copy-building-worker.ts`, `copy-building/serve.ts` and `protocol.ts` (the pattern); `platform/modpacks.ts` and the download cache; `worldgen-biome-lists.ts`; `ipc.ts`'s zod checks; B1238's and B1239's reports.
- **Owner files:** the B1240 row of section 4 (after the 26.4 plan's M2 has merged, or with B1213's report saying it added no channel).
- **Work:**
  - The process: `platform/bring-in-process.ts` (main's fourth entry, a `utilityProcess` with a heap limit set from B1237's C6) running `bring-in/serve.ts` over `jobs.ts`: `open` (a file, a folder, or a download in the cache) answering B1238's identity, root, meta, mod meta, the listing (path, size, kind of file) and junk; `read` (up to 64 entries, 32 MB an answer); `close`; a process that ends without an answer refuses its job in one sentence.
  - Writing a new mod: `write-project.ts` takes the renderer's plan (the project file and every element as JSON; each asset and kept file as a copy instruction from an archive path to a project path) and writes the folder: elements as given, bytes copied from the archive in the process (never through the renderer), `original/<file name>` copied unless told not to, atomically (a temporary folder, then a rename); refuses a folder that is not empty.
  - Add to my open mod: `read` gives the renderer the bytes of the files it will put into the changeset (at most 32 MB an answer, in parts).
  - Sources: `game-sources.ts` lists every found game folder's `resourcepacks/*`, each world's `datapacks/*` (with the world's name) and `mods/*.jar`, each with name, size and type, through `@msm/interop`'s launchers and instances; the listing is read-only.
  - Online: `platform/online-packs.ts` over B1239 with the app's user agent and the download cache (`<userData>/downloads/bring-in/<sha512>`), a size cap of D2's 1 GB, and `MSM_E2E_MODRINTH` (a base URL of a local stub, read in `e2e-hooks.ts`).
  - After a Play: `registered.ts` reads `<gameDir>/msm-dev/registered.json` like `worldgen-biome-lists.ts` reads its file (format below, written by B1251): real paths inside the game folder, 8 MB, every value checked, the version equal to the target's.
  - Channels (zod): `msm:v1:bringIn:open`, `read`, `close`, `writeProject`, `gameSources`, `registered`; `msm:v1:onlinePacks:search`, `project`, `versions`, `download`, `byHash`. Types in `shared/bring-in.ts`; the preload; `PlatformAdapter.bringIn?` and `onlinePacks?`.
  - The `registered.json` format (both sides): `{ "formatVersion": 1, "mcVersion": "<the target's>", "namespaces": { "<ns>": { "blocks": [{ "id", "hardness", "resistance", "light" }], "items": [{ "id", "maxStack", "maxDamage", "food" }], "entities": [{ "id", "category", "width", "height" }], "sounds": ["<id>"] } } }`, Minecraft's own namespace left out.
- **Exit criteria:** `app/test/main-bring-in*.test.ts` (each job and refusal over B1238's made-up packs; the plan written and nothing outside the folder; a hostile copy instruction refused; a download checked; the game sources over `fake-launchers.ts`; `registered.json` read and refused when too large or of another version), `ipc-contract.test.ts`, `pnpm --filter @msm/app test`, typecheck, lint, check-deps; `pnpm --filter @msm/app build` and check-size (first paint unchanged; main's sizes reported).
- **Out of scope:** the renderer's placement (B1242) and dialog (B1244).

### B1241 The pack history fact (wave I1; medium)

- **Purpose:** ADR 0151 D5 and D15: Minecraft versions named from a pack's formats, and the 1.21 folder renames, as target facts.
- **Read first:** P8; `packages/plugin-api/CLAUDE.md` and `packages/targets/CLAUDE.md`; how `loadConversionFacts` is declared and set (`packages/plugin-api/src/target.ts`, `mc-26.3/src/index.ts`); `tools/sync-mcmeta/`.
- **Owner files:** the B1241 row of section 4 (after the 26.4 plan's B1212 has merged).
- **Work:** `tools/sync-mcmeta --only versions` vendors mcmeta's `summary/versions/data.json` compacted to releases (name, data and resource pack versions with minors, release date) into each target's `vendor/mcmeta/versions.json`, cut at the target's own version, with the ref in `SOURCE.json`; `src/pack-history.ts` reads it and adds the data pack folder renames (from, to, the format they start at), each with its source in the header ("(verify at implementation)" against the vendored mcdoc's folder names where a rename is not in mcmeta's data); `Target.loadPackHistory?(): Promise<PackHistory>` (plugin API 1.50.0, `@experimental`, CHANGELOG), set as a non-enumerable hook in each target's `src/index.ts`; `@msm/targets`' test that each target's history ends at its own formats and that the renames name folders the target has.
- **Exit criteria:** `pnpm --filter "@msm/target-*" test`, `pnpm --filter @msm/plugin-api test`, typecheck, lint, check-deps; `app.asar` growth in the report.
- **Out of scope:** using it (B1242).

### B1242 What becomes what (wave I1; high)

- **Purpose:** ADR 0151 D4, D5 and D6, as pure code the dialog, the writer and the page share.
- **Read first:** section 3; P3; B1237's README; B1238's and B1241's reports; `minecraft-files/catalogue.ts`, `copy-model.ts`, `classify.ts`, `groups.ts`; `packages/plugins/structures/src/importers.ts`.
- **Owner files:** the B1242 row of section 4 (the one parameter of `placeOf` as section 4 says).
- **Work:**
  - `placeOf`'s `{ namespace }` option; `places.ts` places every pack path in any namespace (kinds, pictures, sidecars, sounds, languages, `sounds.json`, `texts/`, shader sources, `pack.mcmeta`, `pack.png`) and gives the rest a kept reason from `reasons.ts` (named owners from B1237's C2: OptiFine, a named mod's folder, a folder Minecraft does not read, a root file) or `junk`.
  - `lenient-json.ts` (shared with B1238's reader) and `map.ts`: `mapPack(listing, read, { kinds, target, places, history })` gives the plan: one entry per file with its outcome (`element` with kind, id and data; `asset`; `kept` with layer, path and reason; `left-out` with reason), the namespaces, the chosen target and why (D5: the pack's formats against both targets and the history, newest covered first), the overlay laid over and those kept, the 1.21 renames applied for an older pack, and every element validated: a failing one becomes `kept` with its problems' first sentence (D6), marked so **Make it editable** can turn it back. Structure templates go through the injected importer with the target's data version. Files in `minecraft` are marked as changes with `classify.ts`; other mods' namespaces as changes for other mods.
  - `report.ts`: **What this pack is made of** as a model (groups in words, counts, the kept and left-out lists with reasons, the version line, comments not kept, files kept because MSM thinks they are wrong), used by B1244's review and B1248's page.
- **Exit criteria:** app tests over made-up packs (each outcome; any namespace; an overlay; an older pack's renames; a range covering both targets; a failing recipe kept with its sentence; a structure template; `pack.png`; a kept OptiFine file's reason; junk), the existing `minecraft-files` tests unchanged and green, typecheck, lint, check-deps; the mapping time for a made-up pack of 8,000 files in the report; chunk sizes (nothing in first paint).
- **Out of scope:** writing anything (B1246); the UI.

### B1243 Kept as is, the source record and `original/` (wave I1; medium)

- **Purpose:** ADR 0151 D4's kept route, D7's `original/` and D13's record.
- **Read first:** P9 and P10; `packages/exporters/src/assets.ts` and its tests; `packages/core/src/io/load.ts`, `save.ts`, `walk.ts`; `packages/exporters/CLAUDE.md`.
- **Owner files:** the B1243 row of section 4.
- **Work:** `assets.ts`: a project asset at `kept/<layer>/<path>` (layer `resourcepack` or `datapack`, as `OutputLayer` names them) is written at `<path>` of that layer, byte for byte, without a schema, with the same path checks; a kept path that meets another file at the same layer and path is the existing conflict; the Fabric mod jar and the combined export carry them as they carry the layers (checked). `packages/core/test/original-folder.test.ts`: a project with `original/` (and any other folder) loads, saves and loads again without the folder being read, moved or removed. `source-record.ts`: the shape of `settings['msm.source']` (name, authors, link, version, licence id and name and URL, SHA-512, file name, kind, date brought in, and for an add-on the base mod's pinned file as `ModrinthModFile` or `original/`), a reader that checks every field and a writer with sorted keys.
- **Exit criteria:** `pnpm --filter @msm/exporters test` (a kept data file, a kept root file in each layer, a kept overlay folder, inside the jar), `pnpm --filter @msm/core test`, the app tests, typecheck, lint, check-deps; the vanilla packs' goldens unchanged (no project has a kept file).
- **Out of scope:** the warnings on export (B1253).

### B1244 The dialog, From a file and the review (wave I2; high)

- **Purpose:** ADR 0151 D1, D6 and D7's door: one dialog, its first source, and the review before anything is written.
- **Read first:** section 3; B1240 and B1242 reports; `copybuilding/Host.tsx`, `CopyBuildingDialog.tsx` and `convertworld/open.ts` (the lazy opener); `components/home/tiles.ts`; `main/menu.ts`; `components/ui/` (`PageColumn`, `CardGrid`, `MoreOptions`, `DialogRoot`).
- **Owner files:** the B1244 row of section 4 (as section 4's table says for the shared ones).
- **Work:** `BringInDialog.tsx` (lazy, wide): the four source cards (B1245 fills two; until then they say "Coming soon" only in a test build, never in a release), **From a file or folder** (a file picker for `.zip` and `.jar`, a folder picker, and a file dropped on the window), the reading step with progress and Cancel, refusals in one sentence (D2); the review (`ReviewStep.tsx`, `MadeOf.tsx`): the name, what it is, the version line, **What this pack is made of** from B1242's report, the licence line (B1245's `LicenceLine`), **Keep a copy of the original** (ticked), and **Bring it in** (a name, the folder, then B1246's writer) with **Add to my open mod** under More options. The tile **Bring in a pack or mod** (group `start`, sentence "Open a data pack, resource pack or mod, from your computer, your game or online, and change it your way."), File > **Bring in a pack or mod…**, palette **Bring in a pack or mod…**. Keyboard: the cards are a `CardGrid`, the dialog closes on Escape, focus returns to the opener.
- **Exit criteria:** app tests for the dialog's states (each source card, a refusal, a read cancelled, the review of a made-up data pack and of a made-up Fabric jar), `Home.test.tsx`; `pnpm build`, check-size (first paint within 1,000 bytes; the dialog's chunk size); screenshots at device scale 2 of the review for a made-up data pack and a made-up resource pack (`docs/reference/spikes/b1244/`, MSM's made-up files only).
- **Out of scope:** the other sources (B1245); writing (B1246).

### B1245 From my game and Find online (wave I2; medium)

- **Purpose:** ADR 0151 D1 and D3's other sources, and the licence line.
- **Read first:** B1239, B1240 and B1244 reports; `components/ui/`.
- **Owner files:** the B1245 row of section 4.
- **Work:** `GameSource.tsx`: the game folders' resource packs, worlds' data packs and mods by world and instance name, with a filter; `OnlineSource.tsx`: the search box, chips **Data packs**, **Resource packs**, **Mods**, the version line ("For Minecraft <mcVersion>"; **Any version** under More options), sort, result cards (`ResultCard.tsx`: picture, name, author, downloads in words, last updated, the licence line, **Open on Modrinth**, **Bring it in**), the download with progress and the checked hash ("Checked: this is the file Modrinth lists."), paging; nothing is sent until **Search** or Enter. **From another site**: the sentence of D3 with **Open CurseForge** and **Open Planet Minecraft** (in the browser). `where-from.ts`: **Where did this come from?** on a file from the computer or the game, by SHA-1 on the press. `LicenceLine.tsx` shows B1239's family in words (the words themselves are B1253's; a placeholder sentence per family until then, held by a test).
- **Exit criteria:** app tests (each state over a stubbed `onlinePacks` and `gameSources`, no request before Search, a hash mismatch's sentence, Where did this come from? found and not found); check-size.
- **Out of scope:** the add-on's base (B1252).

### B1246 Writing the mod, and the round trip (wave I2; high)

- **Purpose:** ADR 0151 D7: the new mod written, the open mod added to, and the round trip held.
- **Read first:** B1240, B1242, B1243 and B1244 reports; `session/project-session.ts` (`newProject`, how a project opens), `changeset/changeset.ts` (`applyChangeset`, `writes`).
- **Owner files:** the B1246 row of section 4.
- **Work:** `write.ts`: B1242's plan to B1240's `writeProject` plan (the project file with the pack's name, the chosen target, the namespaces, the source record; each element serialised as core saves it; copy instructions for assets and kept files), then the new mod opened on **What this mod does** (B1248; until it lands, on Home's My things). `add-to-mod.ts`: the same plan as one `applyChangeset` step, with **Keep mine**, **Use the pack's** and **Keep both** for ids the mod has (the pack's renamed with `freePath` and references rewritten as F2 rename does), the source record added to a list in `settings['msm.source']`. `round-trip.ts` and its test: a made-up pack brought in, exported with the existing exporters, and compared file by file (JSON equal once parsed, structure templates once read, everything else byte for byte), differences only from the listed reasons. **Make it editable** and **Put the original back** for one file (from `original/` through B1240's `read`), each one undo step. Timings over made-up packs of 2,000 and 8,000 files, bringing in and opening.
- **Exit criteria:** app tests (a new mod written and opened; Add to my open mod's three choices and one Undo; the round trip of a data pack, a resource pack, a pack with both, an overlay pack and a pack with kept files; Make it editable; Put the original back); the timings in the report; check-size.
- **Out of scope:** the page (B1248); add-ons (B1252).

### B1247 The spike: how the game takes a pack over a mod (wave I2; high; Gradle)

- **Purpose:** ADR 0151's "(verify at implementation)" facts on both targets, before B1252 builds on them; answers G1 to G10 in `docs/reference/spikes/b1247/README.md`.
- **Read first:** section 3's Gradle rule; `engine-mod/CLAUDE.md`; ADR 0150's B1223 README (`docs/reference/spikes/b1223/`) and its probe; how the parity mod runs client GameTests.
- **Owner files:** the B1247 row of section 4. The probe mods and packs are MSM's own files: its own ids, words, one-pixel pictures and recipes.
- **Questions (each on 26.3 and 26.4):** G1 a world data pack's file at a mod's own path replaces the mod's (a recipe, a loot table, a placed feature); G2 a resource pack's file at a mod's own path replaces the mod's (a model, a picture, a block state); G3 a pack's tag merges with a mod's and `replace: true` replaces it; G4 a pack's language file merges with a mod's line by line; G5 a data pack `filter` hides a mod's recipe; G6 which of two mods' files at one path wins, and whether it holds over five restarts (reported, not relied on); G7 JSON with comments and trailing commas in a resource pack and in a data pack: read, refused, or the file skipped with a log line; G8 a resource pack with an older `pack_format` and a range covering the target loads without the incompatible mark, and an overlay for the target's format is applied; G9 the plural folders of 1.20 in a data pack are ignored on the targets; G10 a kept `optifine/` file in a resource pack is ignored without a log error.
- **Exit criteria:** the README with each answer, its evidence (a log line, a read-back value, a count) and what B1252 must do differently if an answer is not what ADR 0151 assumed; the probe green on both versions; `./gradlew build` and `./gradlew -p parity build` green; nothing but MSM's own files committed.
- **Out of scope:** changing the runtime.

### B1248 What this mod does (wave I3; high)

- **Purpose:** ADR 0151 D8 and default 9: one page that says what any mod adds and changes, every line openable.
- **Read first:** B1242's `report.ts`; ADR 0150's `classify.ts`; `liveviews/` (registry, `LiveThings.tsx`, the loot and recipe views), `components/recipe-grid/`, `terrain/WorldMap.tsx` and `walk-in.ts`; `components/ElementSidebar.tsx`, `components/home/MyThings.tsx`.
- **Owner files:** the B1248 row of section 4.
- **Work:** `whats-in-mod/model.ts` builds the page's model from the expanded project (and the source record and B1242's report when brought in): **Adds** by kind in words with names from the mod's own language files and pictures; **Changes Minecraft's** (ADR 0150's classification, with Compare when Minecraft is set up); **Changes for other mods**; **Recipes and drops** in sentences; **World generation** (a small live map of the mod's biomes and **Walk in it**); **Pictures, sounds and words** (Play); **Kept as is**; **Credit and licence**. Parts are discovered by `parts/index.ts`'s glob (B1249, B1250 and B1251 add theirs without a shared file). Every line opens its element in its Studio or its asset in its view. The link **What this mod does** at the top of the sidebar, on My things' card and in the palette; the page follows edits (rebuilt 300 ms after one, like Try it's files).
- **Exit criteria:** app tests (the model of a made-up pack and of an MSM starter; each part; a line opening its Studio; a change shown with Compare; the page following an edit); the time for 8,000 elements in the report; check-size (first paint within 500 bytes).
- **Out of scope:** what runs when (B1249); mods' code (B1250).

### B1249 What runs when (wave I3; high)

- **Purpose:** ADR 0151 D9.
- **Read first:** P14; `@msm/sim`'s command reader and `lineSupport`; `liveviews/worker.ts` and `client.ts`; the Function editor's plain frame.
- **Owner files:** the B1249 row of section 4.
- **Work:** `liveviews/functions/graph.ts` (in the live views worker, a new lane): from the lowered files, the functions and what starts each (`#minecraft:load`, `#minecraft:tick`, function tags naming tags, advancement `rewards.function`, `function`, `execute … run function` and `schedule function` lines, enchantment `run_function` effects, dialog `run_command` actions, `/function` in a command block's text where a structure holds one), cycles marked, **Nothing starts this** for the rest; macro lines said as "runs a function named at the time". `runs.part.tsx`: **When the world loads**, **Every tick**, **When a player earns …**, **Later**, **When another function runs it**, as a tree with the first plain sentence of each function (the plain frame's words) and **Open** and **Run in Try it**. Follows edits within 300 ms of the files.
- **Exit criteria:** app tests over made-up packs (load and tick tags, a reward, a schedule, a cycle, an unreached function, a macro line); the worker's time on 1,000 functions in the report; check-size.
- **Out of scope:** running functions (Try it does).

### B1250 Mods: their files, their code named (wave I3; medium)

- **Purpose:** ADR 0151 D10's card and code part, and the other loaders' line.
- **Read first:** B1238's `mod-meta.ts` and `class-names.ts`; B1237's C9 and C10; B1248's part registry.
- **Owner files:** the B1250 row of section 4.
- **Work:** `mod-things.ts`: the blocks, items and mobs a mod's files name (block states, item definitions, models, language keys, loot tables, entity pictures), with what each file says (its model, its drops, its recipes, its tags) and "set in its code" for the rest; `mixin-words.ts`: Mojang class names to words for the classes MSM knows by name (blocks, items, mobs, screens, the world, the player; else the class's own name split into words), "Changes how zombies work"; `loaders.ts`: the Quilt, Forge and NeoForge lines of D10; `mod.part.tsx` (the card: name, version, authors, licence, links, what it needs with **Find on Modrinth**) and `code.part.tsx` (entry points by kind, Mixin configurations with their targets in words, the access widener's name, nested jars, the line "What its code does is not shown: MSM does not read or decompile Java code.", **See its source code** when the mod names a link).
- **Exit criteria:** app tests over made-up jars (a Fabric jar with two Mixins, a NeoForge jar, a Quilt jar, a jar with no assets); check-size.
- **Out of scope:** after a Play (B1251); changing a mod (B1252).

### B1251 What each mod registered, after a Play (wave I3; high; Gradle)

- **Purpose:** ADR 0151 D10's numbers from the running game.
- **Read first:** P13; `DevBiomeLists.java` and where dev mode starts it; B1240's `registered.ts` and the format in its brief; `engine-mod/CLAUDE.md` (Mojang names, Java 25).
- **Owner files:** the B1251 row of section 4.
- **Work:** `DevRegistered.java` writes `<gameDir>/msm-dev/registered.json` in dev mode once the server has started, in B1240's format, for every namespace but `minecraft`, through public methods only (a block's default destroy time, explosion resistance and the default state's light; an item's default stack size, its max damage and whether it has a food component; an entity type's category and dimensions; sound event ids), at most 8 MB (cut with a marker beyond); `registered.part.tsx` shows them on the mod's page with "Read from the game on <date>" and **Play to read them** when the file is missing or of another version.
- **Exit criteria:** a GameTest or JUnit that reads the file back after a test server with a made-up mod (MSM's own) has started, on both versions; `./gradlew build` green on both; app tests of the part; check-size.
- **Out of scope:** reading anything a mod does not register.

### B1252 Change a mod, or a pack, without copying it (wave I4; high)

- **Purpose:** ADR 0151 D11: the add-on.
- **Read first:** ADR 0150 as accepted at its close B1233 (its findings); B1247's README; `minecraft-files/` and `components/minecraft-files/` as they stand; `platform/play.ts`, `test-in-minecraft.ts` and ADR 0046 D5.
- **Owner files:** the B1252 row of section 4.
- **Work:** ADR 0150's picker, catalogue, copy model, banner, Compare and Put back generalised from Minecraft to a base (`minecraft`, a mod jar or a pack kept whole, read through B1240's `open` and `read`): **Change this mod** on a brought-in mod's page and on the review of a mod makes an add-on (the source record with `role: 'base'` and the pinned file or `original/`); **Change this in <mod>** writes at the mod's path in its namespace; the banner **This changes <mod> itself**; **Compare with <mod>'s**; **Put <mod>'s back**; the sidebar group **Changes to <mod>**. Play installs the base mod into MSM's instance (pinned and SHA-512 checked as an extra mod, or copied from `original/`), lists the required mods Modrinth names with **Find on Modrinth**, and puts the add-on's packs in place; Export writes the two packs. What B1247's answers rule out is a limit line.
- **Exit criteria:** app tests (Change, Compare and Put back on a made-up mod's picture, recipe, tag and language line, one undo step each; Play's install list for an add-on over a stubbed instance; the packs' paths), ADR 0150's tests unchanged and green, `minecraft-textures-path` and `change-minecraft-path` green; check-size.
- **Out of scope:** changing the jar (reserve B1258).

### B1253 Licences, credit and exports (wave I4; medium)

- **Purpose:** ADR 0151 D13 and the library guard.
- **Read first:** B1239's `licences.ts`, B1243's `source-record.ts`; every export and share dialog (named in the report); `tools/community-repo/`; `session/plain-problems-client.ts` and its merge (the lazy words pattern).
- **Owner files:** the B1253 row of section 4.
- **Work:** `bring-in/licences.ts` (each family in words, D13); Pack settings' **Credit** (the source record, **Read the licence**, **Remove this credit** behind a confirm); a host check `import.licence-share` (warning, never an error, one per source) with its words in the lazy `session/plain-problems-import.ts` and a line in every export and share route (vanilla packs, the Fabric mod jar, the Map, Paper, the modpack, **Share my mod**), naming the source, author and licence and what it asks; `tools/community-repo` refuses a project whose record's family is not open or public domain; `packages/plugins/library/test/no-brought-in-content.test.ts` (no starter, example, template, `examples/` or `fixtures/` project holds `settings['msm.source']` or a `kept/` asset, but the made-up test fixtures named in the test).
- **Exit criteria:** app tests (each family's words, the warning on each route, no warning for an open licence, the credit kept through a rename and a Move), the library test, `tools/community-repo`'s test; check-size.
- **Out of scope:** blocking an export (never).

### B1254 e2e, guide, search, palette words and changelog (wave I5; medium)

- **Purpose:** the batch proven end to end and findable.
- **Read first:** section 3; every brief's notes (section 7); `app/e2e/copy-a-building-path.spec.ts` and `search-path.spec.ts` (`watchNetwork`); `docs/guide/modpacks.md`, `adding-to-vanilla.md`.
- **Owner files:** the B1254 row of section 4.
- **Work:**
  - `bring-in-path` over made-up packs and jars written by the spec's helpers, a made-up `.minecraft` with an instance, and a local Modrinth stub through `MSM_E2E_MODRINTH` with `watchNetwork`: From a file, a data pack zip's review (made of, version line, kept as is, the licence line), **Bring it in**, the new mod on **What this mod does** with **Every tick** and a recipe in words, the recipe opened in its Studio and changed, a biome on the map, Export and the zip's files; From my game, a world's data pack; Find online, a search (nothing sent before Search), the checked download, **Add to my open mod** with **Keep both** and one Undo; a made-up Fabric jar's card, its Mixins in words, **Change this mod**, a picture changed, **Compare with <mod>'s**, **Put <mod>'s back**; the licence warning on Export.
  - Guide: `bring-in-a-pack-or-mod.md` (the four sources, what becomes what, kept as is, versions, the page, what runs when, mods and their code, add-ons, licences and sharing, limits), `bring-in-check.md` (what the user checks in the real game), their sidebar entries, `README.md` and the other pages' pointers.
  - Search words (the tile, the commands, the page, the sources; "import a data pack", "open a resource pack", "edit a mod", "change a mod's texture", "modrinth", "what does this mod do", "what runs every tick") with at least ten golden queries; the palette's sentences; `CHANGELOG.md` `[Unreleased]`.
- **Exit criteria:** the new spec green three runs in a row under `xvfb-run -a` (90 spec files after the other two plans' specs) and the whole suite green once; `pnpm build`, `dist:dir`, check-size with `app.asar`; the golden first rates in the report, not lower.
- **Out of scope:** the AI helper (B1255).

### B1255 The AI helper's words and tool (wave I5; medium)

- **Purpose:** ADR 0151 D14 and D16.
- **Read first:** `packages/ai/src/tools/`, `packages/ai/src/prompt/` (`app-map.ts`), `app/src/renderer/src/ai/tool-executor.ts`, `app/test/ai-prompt-truth*.test.ts`; ADR 0125 D7.
- **Owner files:** the B1255 row of section 4.
- **Work:** a read-only tool `whats_in_mod` (the page's model for the open mod: groups, counts, names, what runs when; never `original/` or a kept file's bytes); the words for the door, the page and add-ons, fitted into 110,300 characters by rewording; the truth tests pinned.
- **Exit criteria:** `pnpm --filter @msm/ai test`, the truth tests, `pnpm --filter @msm/app test`; the prompt's length in the report.
- **Out of scope:** the helper searching or downloading by itself (never).

### B1256 Close (wave I6; main session)

ADR 0151 accepted with findings (each decision as built, the census's and the spike's answers as they held, budgets, timings, findings, the vetoable defaults and the questions); DESIGN section 26 "Bring in a pack or mod" and its count in `docs/CLAUDE.md`; this plan folded into the ADR and deleted; ROADMAP ticked with a Milestone Log row; `docs/COVERAGE-AUDIT.md` section 3's paragraph closed with the rows B1237 found; `docs/LIVE-VIEW-AUDIT.md` (the page and kept files); HANDOFF's "Waiting on the user" item with section 2's questions and the checks (a Modrinth data pack, resource pack and mod brought in and played; an add-on over a real mod in the game; an all-rights-reserved pack's export warning); root and scoped `CLAUDE.md` status lines; then the release cut after the other two plans'.

## 6. Reserves

- **B1257** CurseForge in the app with the user's own API key (Settings, the key stored like the AI key; search and download only where the author allows API downloads); on the user's word, after reading CurseForge's terms for third-party keys.
- **B1258** A changed copy of a mod's jar for the user's own game (its classes copied byte for byte, the changed files in place; installed only into MSM's instance; export refused unless the licence allows it); on the user's word.
- **B1259** A Modrinth modpack (`.mrpack`) brought in as a modpack in the Modpack Studio, its mods as pinned extra mods and its overrides as packs.
- **B1260** Bedrock packs (`.mcpack`, `.mcaddon`): their pictures and sounds shown, and copied into a Java resource pack where the paths map; on the user's word.

## 7. Notes from implementation

- **The user's word on the reserves (2026-12-10: "do all of them").** B1257 (CurseForge with the user's own key, after reading CurseForge's terms), B1258 (a changed copy of a mod's jar for the user's own game), B1259 (`.mrpack` as a source) and B1260 (Bedrock packs) are approved; they run after wave I4 as wave I4b, before the close.

- **Planning (orchestrator, 2026-12-10).** The numbers in section 1 (P5 to P8) were read by hand from Modrinth's public API and mcmeta, the downloads counted in memory in the planning session's scratch folder and discarded; nothing of them is in the repository. The classification used the orchestrator's own folder list, not MSM's kinds: B1237 counts again with `minecraftPlaces` and the schemas. The facts least sure are how the game orders two mods' files at one path, whether the game reads JSON with comments in each pack type, and how often MSM's schemas refuse files the game accepts; B1237 and B1247 settle them before B1242's defaults and B1252's add-on rely on them. Mod class files on 26.3 name Minecraft's classes by Mojang's names (four checked), which is what makes D10's Mixins in words possible without reading code.
- **B1237 (census, merged 2026-12-10).** 361 files on both targets read through B1238's reader only. D2's limits hold (largest: 45,844 entries, 500 MB unpacked, 33 MB in one entry); one of the ten largest packs is Zip64, which B1238 refuses: reading Zip64 is a follow-up for B1240. ADR 0151 D6 is amended (unknown-field-only files come in editable). B1242 takes the kept reasons' words from the census README. B1246 brings structure templates in as bytes, read when first opened, and validates after writing (5,602 templates took 42 to 59 s to read; 2 to 3 ms a file to validate), with cases for a key written twice and a template the lowering refuses. B1243: a mod's files outside `assets/` and `data/` stay with the jar, not with kept files. B1253 adds an "author's own words" licence family (mods' metadata often gives free words). B1240 shows progress while a large pack is copied (unpacking 7 to 28 MB a second). The review says plainly when a pack listed for 26.4 declares 26.3's format (16 of the 35 most downloaded 26.4 data packs). Round trip: 34,207 of 34,210 on 26.3 data packs, every one of the others.
- Briefs add their notes here through the orchestrator.
