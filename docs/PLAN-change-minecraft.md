# Change anything in Minecraft: plan and briefs

Orchestrator, 2026-12-10, at commit `78c0c876` (B1209 of the Minecraft 26.4 plan merged on the branch; 1.5.31 cut). Design: [ADR 0150](adr/0150-change-anything-in-minecraft.md) (Proposed: D1 to D14, nine vetoable defaults). The user's words (2026-12-10): "Allow importing the textures if you bought the game so you can edit them yourself and whatever else mcsupermod can do". Brief ids **B1221 to B1233**; reserves **B1234 to B1236**. B1209 to B1220 belong to the Minecraft 26.4 plan ([ADR 0149](adr/0149-minecraft-26-4-release.md), `PLAN-minecraft-26-4.md` (deleted at its close B1217, folded into ADR 0149)), which is open and runs beside this one: section 4 says which files the two plans share and who holds them when. No brief here touches `packages/targets/mc-26.4/`; the only `engine-mod/` work is the spike B1223's new probe files, after that plan's wave M1 has merged.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| The user, 2026-12-10 | Start from, or change, any of Minecraft's own files, read from the user's game when asked, edited in MSM's Studios and exported as an override | All |
| ADR 0129 D4 (textures only today) | The texture picker on every texture folder and the store's pictures, Minecraft's own sidecars kept | B1226 |
| ADR 0121 D3 (sounds played in place) | Change Minecraft's sounds and music, with Play, without copying Minecraft's sound files | B1227 |
| `docs/LIVE-VIEW-AUDIT.md` (language row: "only `en_us` is read") | Change any of Minecraft's words in any language, drawn in the game's font | B1227 |
| ADR 0066, ADR 0136 D11, vanilla parity | Changes kept safe in vanilla packs, shown in version moves, and the coverage row | B1225, B1228, B1230 |

**Not in scope:** blocks, items and mobs "made like Minecraft's" (reserve B1235), Minecraft's built-in feature packs and resource packs as sources (reserve B1236), a three-way merge on version moves (reserve B1234), anything only code can change, any change to `@msm/plugin-api`, `packages/targets/mc-26.4/`, the 26.4 plan's briefs and the reserves and follow-ups of closed batches.

## 1. What was checked, and what is true in the code

Checked at `78c0c876` and on the Loom cache's 26.3 client jar and asset index on 2026-12-10 (paths, sizes and counts only; no content of a Minecraft file was read):

- **P1** Textures today: `app/src/renderer/src/components/mc-textures/` (`catalogue.ts` `MC_TEXTURE_FOLDERS`: `block`, `item`, `entity`, `particle`, `gui`, `painting`; `MinecraftTexturePicker.tsx`; `StartFromMinecraftButton.tsx`; `host.ts`; `picture-change.ts`: `MINECRAFT_NAMESPACE`, `pictureChange`, `overrideOf`, `hasOverride`, MSM's own `.png.mcmeta` only for a strip), `components/home/minecraft-texture-tile.ts` (`MINECRAFT_TEXTURE_COMMAND` `changeMinecraftTexture`, tile `minecraft-texture`, group `looks`), `App.tsx` (`paintMinecraftTexture`, around line 4460), `commands/built-in-commands.ts`; tests `app/test/components/mc-textures/catalogue.test.ts`, `app/test/mc-texture-override.test.ts`, `app/test/components/Home.test.tsx`; e2e `app/e2e/minecraft-textures-path.spec.ts` over `app/test/helpers/synthetic-jar.ts` (`makePng`, `KEPT_ENTRIES`) and `fake-launchers.ts` (`makeOfficialDir`); AI words in `packages/ai/src/prompt/app-map.ts`; search in `app/test/search/golden-queries.json`.
- **P2** The extracted cache: `packages/interop/src/minecraft-install/extract.ts` (`PREVIEW_ASSET_PATTERNS`, `LOOKS_ASSET_PATTERNS`, `PICKER_TEXTURE_PATTERNS`, `STRUCTURE_TEMPLATE_PATTERN`), `cache.ts` (`ASSET_CACHE_SCHEMA_VERSION` 8); the data folders `LIVE_VIEW_DATA_FOLDERS` and `LOOKS_DATA_FOLDERS` in `app/src/shared/platform.ts`, whose comments say the files are "never committed, bundled, exported, written into a project or sent to the AI helper". `MinecraftService` in `app/src/main/platform/minecraft.ts` (`extract`, `readAsset`, `listAssets`, `readWorldgenFiles`, `readDataFiles`, `readLangNames`, `readAssetObject`, `readStructureTemplates`).
- **P3** The asset store reader: `packages/interop/src/minecraft-install/asset-index.ts` `ASSET_OBJECT_KEY_PATTERNS` (four patterns: `sounds.json`, sounds, unifont archives and includes), `ASSET_OBJECT_MAX_BYTES` 16 MB; renderer caller `app/src/renderer/src/audio/vanilla-sounds.ts` only.
- **P4** The 26.3 client jar (`~/.gradle/caches/fabric-loom/26.3/minecraft-client.jar`): 41,483,720 bytes, 34,227 entries, 22,258 below `assets/minecraft/` and `data/minecraft/` (16,017,747 bytes inflated). Counts by folder: models 4,195, blockstates 1,289, items 1,659, particles 116, shaders 93, atlases 13, font 9, equipment 46, post_effect 6, waypoint_style 3, texts 5 (`credits.json`, `end.txt`, `postcredits.txt`, `splashes.txt`), lang 3 (`en_us.json`, `deprecated.json` and the folder), textures 4,352 in `block`, `colormap`, `effect`, `entity`, `environment`, `font`, `gui`, `item`, `map`, `misc`, `mob_effect`, `painting`, `palettes`, `particle`, `trims`, with 218 `.png.mcmeta` (53 below `gui/`); recipe 2,044, advancement 1,882, loot_table 1,476, structure 1,710, tags 929 files in 19 folders, worldgen 1,005 in 18 folders, villager_trade 472, trade_set 83, damage_type 52, painting_variant 52, enchantment 44, banner_pattern 44, trial_spawner 48, jukebox_song 23, decorated_pot_pattern 24, trim_pattern 19, trim_material 12, dimension_type 5, dialog 4, predicate 6, the mob and sound variants, instrument, timeline, world_clock, sulfur_cube_archetype, block_transformer, chat_type, the two context providers, enchantment_provider, test_environment, test_instance; `datapacks/` 132 files in `minecart_improvements`, `redstone_experiments`, `trade_rebalance`. No `function/`, `item_modifier/` or `dimension/` folder.
- **P5** The 26.3 asset index (`~/.gradle/caches/fabric-loom/assets/indexes/26.3-34.json`): `minecraft/sounds.json` (635,867 bytes), 4,961 sounds (70 below `music/`, 22 below `records/`), 144 languages below `minecraft/lang/`, `minecraft/textures/gui/title/background/panorama_0.png` to `_5` and `panorama_overlay.png`, five unifont files, `minecraft/resourcepacks/high_contrast.zip` and `programmer_art.zip`.
- **P6** `packages/targets/mc-26.3/vendor/mcmeta/files.json`: `{ files, leftOut, refs, version }`, 25,116 paths with 12-character hashes, `leftOut` `data/<namespace>/structure/<path>.nbt`; read by `tools/diff-targets` and `tools/coverage-check`, not by the app.
- **P7** The upgrade report's part **Minecraft changed these too**: `app/src/renderer/src/components/upgrade/parts/VanillaFiles.tsx` (`VanillaFileHit.how`: `replaces` or `adds-to`; elements' lowered files only; both versions side by side under More options when both are set up).
- **P8** Kinds and Studios: 132 kinds. Built-in Studios listed by `ElementForm` (`LangStudio.tsx`, `PackSettings.tsx`, `FunctionEditor.tsx`, `RecipeStudio.tsx`, `TagStudio.tsx`); area Studios discovered from `studios/<area>/studios.tsx` by `studio-registry.ts`'s glob (a new area folder needs no shared file). `minecraft:sounds` (`packages/plugins/resourcepack/src/kinds/sounds.ts`, id `<ns>:sounds` only) has no Studio: the schema form and its live view (`liveviews/looks/sounds/`, Play per event and file). `minecraft:lang` lowers with `merge: 'object'`. `BundleLiveView.tsx` draws a bundle held in memory over the project. Structure files import through `importStructureFile` (`packages/plugins/structures/src/importers.ts`) via `app/src/renderer/src/session/importers.ts`.
- **P9** `@msm/core` `io/load.ts` `toElement` keeps only `createdAt`, `notes`, `tags`, `creator` and `plugins` of an element's `meta`; anything else is dropped on load. A record of where a copy came from would need a plugin API minor (ADR 0150 D13: not stored).
- **P10** ADR 0066's table: a file in a fatal folder naming an id only the mod jar registers is left out of the vanilla data pack with `export.mod-only-reference` (`packages/exporters/src/vanilla-packs/mod-only.ts`); the data pack's `pack.mcmeta` is synthesised in `packages/exporters/src/vanilla-packs/index.ts` when the project has none.
- **P11** Plain words of client codes live in the lazy `app/src/renderer/src/session/plain-problems-client.ts`, merged by `clientPlainProblemsLoaded` in `plain-problems.ts`: the pattern this plan copies for its codes.
- **P12** Budgets after B1205: first paint 5,601,147 (stop line 5,767,168); renderer 22,271,869 (stop line 22,858,956); `app.asar` 34,089,628 (stop line 34,603,008); AI prompt 110,298 of 110,300; e2e 87 spec files. The 26.4 plan spends up to +24,000 bytes of first paint, +40 KB of renderer, +150 KB of `app.asar` and one spec file (88). This plan's shares (section 3) come on top, each brief measuring on its own base.

## 2. Decisions and questions for the user

The decisions are ADR 0150 D1 to D14. Asked at the close with the checks (none blocks a wave):

1. One Home tile, **Change something in Minecraft**, takes the place of **Change a Minecraft texture**. Right?
2. A tag change keeps what other mods add unless you take one of Minecraft's entries out. Right?
3. A language change keeps only the lines you changed. Right?
4. Recipes and advancements can be taken out of the game (where the game allows it). Wanted?
5. MSM never copies Minecraft's sound files into your project; it plays them in place, and your own sounds replace them. Right?
6. One file at a time, by your pick: no "copy all of Minecraft's recipes" button. Right?
7. The AI helper may change Minecraft's files for you, and reads a copy in your project like anything else you made. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, `df -h` before building).

- **Read first:** root `CLAUDE.md`; ADR 0150 in full; ADR 0129 D4, ADR 0121 D3, ADR 0066 and ADR 0136 D11; `app/CLAUDE.md` and `packages/interop/CLAUDE.md`; the scoped `CLAUDE.md` of the area; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/ONE-MODE-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Never bundle Mojang assets.** No Minecraft file, or part of one, is committed, bundled, cached by the new reader, written anywhere but the user's project on the user's pick, or used in a test, fixture, example or the docs. Tests use MSM's own stand-ins at Minecraft's paths (`app/test/helpers/synthetic-jar.ts`; a synthetic asset store with MSM's own `sounds.json`, a tone `.ogg` MSM writes and language files with MSM's words). A test that wants the real jar reads `MSM_REAL_CLIENT_JAR` and skips without it, reporting only counts, sizes and times.
- **Clean room:** as HANDOFF says; the spike observes the game through its public methods and never reads a Mojang method body.
- **No version literal** outside `packages/targets`: folders come from `Target.folders` (and `dataSince?` when present) and the kinds' `folder` and `registry`; versions from `mcVersion` (`node tools/check-deps/index.ts`).
- **One undo step** for every Start from, Change, Put Minecraft's back and Start again, through `applyChangeset` (asset bytes through its `writes`, ADR 0045).
- **Live view (ADR 0119 D1):** every brief names the view that shows its result before and after a change, and how fast it follows an edit; a part that cannot be shown is a line for the guide's limits.
- **Findable (ADR 0124 D15):** every new command, tile, Studio part and guide page gets search words; B1231 adds the golden queries (written by hand).
- **Plain words:** British English, no ids in the default view (ids under More options), every new user-facing sentence listed in the report for B1231; versions named from the facts.
- **Budgets (ADR 0150 D14):**
  - **First paint:** each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`). Shares: B1224 1,000 bytes (the tile and the palette lines; the dialog behind a lazy `open.ts`), B1225 500 (the sidebar group's label and the banner's lazy mount), every other brief 0. A brief over its share stops and reports. Stop line 5,767,168.
  - **Renderer (lazy only):** at most +200 KB in all: B1222 15 KB, B1224 60 KB, B1225 25 KB, B1226 10 KB, B1227 45 KB, B1228 20 KB, B1229 10 KB, B1230 10 KB, B1231 and B1232 5 KB together. Stop line 22,858,956.
  - **`app.asar`:** at most +80 KB (main's reader and channels, the renderer's chunks). Stop line 34,603,008. B1231 builds `dist:dir` once and reports it.
  - **The AI prompt:** new lines fit 110,300 characters by rewording; a raise is the close's to record.
- **Gradle:** B1223 only, and only while at most one other Gradle brief of either plan runs (HANDOFF: at most two at once). It starts after the 26.4 plan's B1210 and B1211 have merged (so it measures 26.4 on the release) and not while that plan's M3 runs both B1214 and B1215.
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved; `minecraft-textures-path` stays green throughout.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| C0 | **B1221** the reader (medium) · **B1222** the catalogue and the copy model (high) | at once | Pure code and main; no Gradle. B1222 types the reader's answer itself and does not wait for B1221. |
| C1 | **B1223** the spike on the game (high; Gradle) · **B1224** the picker and the two ways in (high) · **B1225** changes shown as changes (medium) · **B1226** every picture (medium) | C0 merged; B1223 also after the 26.4 plan's B1210 and B1211 | B1225 creates `compare/` and the lazy words file used by C2. |
| C2 | **B1227** sounds and words (high) · **B1228** data: tags, taking out, compare, Try it (high) · **B1229** buildings and worlds (medium) · **B1230** version moves and exports (medium) | C1 merged (B1228's taking out also after B1223's report) | |
| C3 | **B1231** e2e, guide, search, palette words, changelog (medium) · **B1232** the AI helper's tool and words (medium) | C2 merged | Each holds the files the 26.4 plan's M4 (B1216) also holds: see below. |
| C4 | **B1233** close (main session) | C3 | ADR 0150 accepted with findings; DESIGN section 25; this plan folded in and deleted. |
| Reserve | **B1234**, **B1235**, **B1236** (section 6) | | On the user's word. |

**Files both plans hold.** HANDOFF names some files with one owner at a time across all plans. Between this plan and the 26.4 plan, whichever wave starts first with one of them holds it until that wave merges; the other waits (a brief that finds the file held stops before editing it and reports). The orchestrator records each handover in section 7.

| File | 26.4 plan | This plan |
|---|---|---|
| `app/src/main/ipc.ts`, `app/src/preload/index.ts`, `app/src/shared/platform.ts` | B1213 only if it needs a channel (M2) | B1221 (C0) |
| `app/src/renderer/src/App.tsx` | none | B1224 (C1) |
| `app/src/renderer/src/session/plain-problems.ts` | B1213 then B1212 (M2) | B1225 (C1: one line, the lazy file's merge) |
| `app/src/renderer/src/components/export-paper-model.ts` | B1213 (M2) | B1230 (C2: one line) |
| `app/src/renderer/src/liveviews/registry.ts` | B1212 (M2: one entry) | none (B1227 registers in `liveviews/looks/index.ts`) |
| `app/src/renderer/src/commands/built-in-commands.ts` | B1216 (M4) | B1224 (C1: two commands), B1231 (C3: sentences) |
| `app/e2e/fixtures.ts` and every existing spec | B1213 (M2), B1216 (M4) | B1226 (C1: `minecraft-textures-path` only if its change needs it), B1231 (C3) |
| `app/test/search/golden-queries.json`, `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md`, `packages/ai/src/prompt/` with its pinned hashes | B1216 (M4) | B1231 (C3; the prompt: B1232) |
| `engine-mod/parity/` | B1214, B1215 (M3: their named test classes) | B1223 (new files only, named below) |

Owners within this plan:

| Shared file or folder | Owner |
|---|---|
| `packages/interop/src/minecraft-install/jar-index.ts` (new), `asset-index.ts` (`ASSET_OBJECT_KEY_PATTERNS`), `index.ts` (exports), `packages/interop/src/node.ts` (the range reader), `packages/interop/test/jar-index.test.ts` (new), `asset-index` tests; `app/src/main/platform/minecraft.ts`, `app/src/main/platform/minecraft-files.ts` (new), `app/src/main/ipc.ts`, `app/src/preload/index.ts`, `app/src/shared/platform.ts` (types and channel names), `app/test/main-minecraft-files.test.ts` (new) | B1221 (C0) |
| `app/src/renderer/src/minecraft-files/` (new: `catalogue.ts`, `groups.ts`, `not-offered.ts`, `copy-model.ts`, `classify.ts`, `names.ts`), `app/test/minecraft-files/` (new) | B1222 (C0); then read-only but for the brief that names a change in its row |
| `engine-mod/parity/src/main/java/dev/mcsupermods/parity/OverrideProbeTest.java` (new), its client counterpart where the parity mod keeps client GameTests (new file, named in the report), the parity mod's `fabric.mod.json` entrypoint lines for them (only after the 26.4 plan's M3 has merged, or with that plan's owner's word), `fixtures/change-minecraft-probe/` (new, MSM's own files only), `docs/reference/spikes/b1223/` (new) | B1223 (C1) |
| `app/src/renderer/src/components/minecraft-files/` (new: `MinecraftFilesDialog.tsx`, `EntryList.tsx`, `EntryPreview.tsx`, `NameStep.tsx`, `use-minecraft-files.ts`, `open.ts`), `components/home/change-minecraft-tile.ts` (new), `components/home/tiles.ts` (one line), `components/home/minecraft-texture-tile.ts`, `App.tsx`, `commands/built-in-commands.ts` (two commands), `app/test/components/minecraft-files/` (new), `app/test/components/Home.test.tsx` (the tile) | B1224 (C1) |
| `app/src/renderer/src/components/minecraft-files/banner/` (new: `ChangeBanner.tsx`, `CompareView.tsx`), `components/minecraft-files/compare/` (new: `index.ts` with its `import.meta.glob` of `*.compare.tsx`, `picture.compare.tsx`, `text.compare.tsx`), `components/EditorArea.tsx` (the banner's lazy mount), `components/ElementSidebar.tsx`, `components/AssetList.tsx`, `components/home/MyThings.tsx`, `components/ExportFabricJarDialog.tsx` (one line), `session/minecraft-changes.ts` (new: the host checks), `session/plain-problems-minecraft.ts` (new, lazy), `session/plain-problems.ts` (one merge line), the session file that runs host checks (named in the report) | B1225 (C1) |
| `app/src/renderer/src/components/mc-textures/` (all), `components/texture-editor/NewTextureDialog.tsx` (only if its Start from needs the new listing), `app/test/components/mc-textures/`, `app/test/mc-texture-override.test.ts` | B1226 (C1) |
| `app/src/renderer/src/studios/sounds/` (new area: `studios.tsx`, `SoundsStudio.tsx`, `sound-change.ts`), `liveviews/looks/sounds/` (Minecraft's and yours), `studios/LangStudio.tsx`, `studios/lang/` (new: `MinecraftLines.tsx`, `lines-model.ts`), `liveviews/looks/words/` (new), `liveviews/looks/index.ts` (one entry), `components/minecraft-files/texts/` (new: the splash list), their tests | B1227 (C2) |
| `studios/TagStudio.tsx` (Minecraft's entries, added and taken out), `components/minecraft-files/compare/data-*.compare.tsx` (new), the pack settings' `filter` (`packages/plugins/resourcepack/src/kinds/pack-mcmeta.ts` and `packages/exporters/src/vanilla-packs/index.ts`, as B1223's answer allows), `app/src/renderer/src/tryit/` files that must read a project change over Minecraft's (named in the report), their tests | B1228 (C2) |
| `components/minecraft-files/compare/structure.compare.tsx` and `world.compare.tsx` (new), `components/minecraft-files/structure-change.ts` (new), `liveviews/structures/vanilla-pieces.ts` (a project change over the cache's piece), `studios/worldgen/MapLine.tsx` (Compare on for a change), their tests | B1229 (C2) |
| `components/upgrade/parts/VanillaFiles.tsx`, `app/test/components/UpgradeVanillaFiles.test.tsx`, `packages/exporters/src/vanilla-packs/mod-only.ts` (the message for a change left out), `components/export-paper-model.ts` (one line), `session/plain-problems-minecraft.ts` (its codes after B1225), `packages/plugins/library/test/no-minecraft-copies.test.ts` (new) | B1230 (C2) |
| `app/e2e/change-minecraft-path.spec.ts` (new), `app/e2e/fixtures.ts`, `app/test/helpers/synthetic-jar.ts` and a new `synthetic-asset-store.ts`, `app/test/search/golden-queries.json`, `app/src/renderer/src/search/sources/minecraft-files.ts` (new) and its one registration line, `commands/built-in-commands.ts` (sentences), `docs/guide/` (`change-minecraft.md` new, `README.md`, `pictures.md`, `sounds.md`, `adding-to-vanilla.md`, `targets.md`, `live-views.md`), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]` | B1231 (C3) |
| `packages/ai/src/prompt/` (`app-map.ts`, `textures.ts`, `vanilla-additions.ts` and whichever topic file the words fit), `packages/ai/src/tools/` (the new tool), `app/src/renderer/src/ai/tool-executor.ts` and a new `ai/minecraft-file-tool.ts`, `app/test/ai-prompt-truth*.test.ts` and the pinned hashes, `packages/ai/test/` | B1232 (C3) |

## 5. The briefs

### B1221 The reader (wave C0; medium)

- **Purpose:** ADR 0150 D2: Minecraft's files listed and read from the user's own jar and asset store at the moment asked, never cached.
- **Read first:** section 3; `packages/interop/src/minecraft-install/` (`extract.ts`, `cache.ts`, `asset-index.ts`), `packages/interop/src/launchers/client-jar.ts` (`findClientJar`), `app/src/main/platform/minecraft.ts` (how `extract` and `readAssetObject` find the jar and the store; the containment checks), `app/src/shared/platform.ts`, `app/src/main/ipc.ts` (zod checks).
- **Owner files:** the B1221 rows of section 4.
- **Work:**
  - `jar-index.ts`: `readJarIndex(read: RangeReader, size: number): Promise<JarIndex>` (the end of central directory record found within the last 65,557 bytes, the central directory read in one range, entries with path, method, compressed and inflated sizes and the local header offset; Zip64 and encrypted entries refused with a `JarIndexError` code; paths with `..`, a leading `/` or a backslash skipped) and `readJarEntry(read, index, path, { maxBytes })` (the local header, then stored or deflated bytes inflated with fflate's `inflateSync`; inflated size checked against the directory and `maxBytes` before and after). Pure over an injected `RangeReader` (`(offset, length) => Promise<Uint8Array>`); the Node adapter in `node.ts`.
  - `asset-index.ts`: `ASSET_OBJECT_KEY_PATTERNS` gains `minecraft/lang/<code>.json` and `minecraft/textures/**.png`; the module comment and ADR 0121's rule as amended by ADR 0150 D9.
  - Main: `minecraft-files.ts` with `listMinecraftFiles(mcVersion)` (the jar index kept in memory per jar SHA-1 for the run, at most two jars; answers `{ version, jar: { path, size }[], store: { key, size }[] }` for `assets/minecraft/`, `data/minecraft/` and the allowed store keys), `readMinecraftFile(mcVersion, path)` and `readMinecraftFiles(mcVersion, paths)` (at most 64), each answering `{ ok: true, bytes }` or `{ ok: false, reason: 'no-minecraft' | 'not-found' | 'too-large' | 'not-allowed' }`; a path is a jar path below `assets/minecraft/` or `data/minecraft/`, or a store key the allow-list passes; at most 16 MB a file and 32 MB an answer. `MinecraftService` exposes them; channels `msm:v1:minecraft:listFiles`, `readFile`, `readFiles` with zod; the preload and the renderer's types.
  - Tests: synthetic jars made with fflate's `zipSync` (stored and deflated entries, a data descriptor, an archive comment, a Zip64 marker refused, a hostile path, a lying size); main's answers for each reason; the store's new keys allowed and `minecraft/realms/...` refused. A timing test over `MSM_REAL_CLIENT_JAR`, skipped without it, logs the listing time and the read time of ten entries.
- **Exit criteria:** `pnpm --filter @msm/interop test`, `pnpm --filter @msm/app test`, `pnpm typecheck`, `pnpm lint`, `node tools/check-deps/index.ts` green; `pnpm --filter @msm/app build` and `node tools/check-size/index.ts` (first paint unchanged); the report gives the listing and read times on the real jar (the Loom cache's 26.3 jar if present), the entry count and the in-memory size of one index.
- **Out of scope:** the renderer's use (B1222, B1224); the cache.

### B1222 The catalogue and the copy model (wave C0; high)

- **Purpose:** ADR 0150 D1, D3 and D8's classification, as pure code the picker, the Studios and the checks share.
- **Read first:** section 3; `components/mc-textures/catalogue.ts` and `picture-change.ts` (the patterns to follow); `packages/plugin-api/src/target.ts` (`folders`), `packages/plugin-api/src/contributions.ts` (`ElementKind`: `folder`, `registry`); `changeset/changeset.ts` (`ChangeItem`, `ChangeAsset`); `components/ai-pictures/texture-write.ts` (`textureChange`); `components/NewElementDialog.tsx` (how a name becomes an id); `search/vanilla-names.ts`; `packages/plugins/datapack/src/kinds/generic.ts`; `packages/plugins/resourcepack/src/kinds/`.
- **Owner files:** the B1222 rows of section 4.
- **Work:**
  - `catalogue.ts`: `minecraftCatalogue({ listing, kinds, target, names })` gives one entry per offered file: `path`, `source` (`jar` or `store`), `group` (`groups.ts`, words and order as ADR 0150 D1), `kindId` or the asset role (`texture`, `texture-meta`, `sound-event`, `language`, `texts`), `id` (shown under More options), `name` (from `names`, the user's language file through `readLangNames`, where the file names a block, item, entity, biome, enchantment or effect; else from the file name), and `how` (`replaces`, `by-key`, `adds-to`). Folders come from `target.folders` (both records and `dataSince?` when present, read optionally so the code builds before and after B1212) and the kinds' `folder` and `registry`; no folder literal. Sound events come from the store's `sounds.json` (one entry per event, read lazily by the picker), languages from the jar and the store.
  - `not-offered.ts`: the named files and folders the picker leaves out, each with its reason (D1); a test over each target's `vendor/mcmeta/files.json` (test-only `@msm/targets`) fails when a folder is neither offered nor listed.
  - `copy-model.ts`: `startFrom(entry, bytes, { namespace, name, project })` and `changeOf(entry, bytes, project)` give `{ items, writes }` for `applyChangeset`: a JSON element of the entry's kind (the id in the user's namespace, a reference to the copied file itself rewritten; or Minecraft's id in the `minecraft` namespace), a texture with Minecraft's sidecar, a structure template through an injected importer, a sound event change and a language change that start empty (B1227 fills them), a tag change that starts with no entries and no `replace`. `putBack(project, target)` removes a change (an element, an asset and its sidecar, one language line, one sound event, one tag change). `tagChange(minecraftValues, wanted)` decides `replace` as D3 says.
  - `classify.ts`: `minecraftChangeOf(project, path, listing | null)`: `replaces`, `by-key`, `adds-to` or `null`, with the listing or, without it, by namespace and kind.
- **Exit criteria:** `pnpm --filter @msm/app test` (the new tests, among them both targets' `files.json` fully accounted for, every merge rule, one undo step per action in a session test), `pnpm typecheck`, `pnpm lint`, `node tools/check-deps/index.ts`; the renderer chunk sizes in the report (nothing in first paint).
- **Out of scope:** any UI; the reader (B1221).

### B1223 The spike: how the game takes a changed file (wave C1; high; Gradle)

- **Purpose:** ADR 0150's "(verify at implementation)" facts measured on both targets before B1227 and B1228 build on them; answers S1 to S14 in `docs/reference/spikes/b1223/README.md`.
- **Read first:** section 3; the 26.4 plan's section 3 Gradle rules; `engine-mod/CLAUDE.md`; `SampleClientParityTest.java` and how the parity mod runs client GameTests; `tools/run-fabric-server/` (read-only: how vanilla packs are loaded on a vanilla server).
- **Owner files:** the B1223 rows of section 4. The probe's packs are MSM's own files: its own words, its own tone, its own one-pixel pictures, its own shader.
- **Questions (each answered on 26.3 and on the 26.4 release, in a data pack or resource pack and in a Fabric mod jar):** S1 a language file is merged line by line (and in a mod jar); S2 `sounds.json` is merged by event, and `replace: true` drops the lower packs' sounds of that event; S3 fonts' providers from two packs are combined (order); S4 atlases' sources are combined; S5 a tag without `replace` merges with Minecraft's, with `replace: true` replaces it; S6 the data pack's `pack.mcmeta` `filter` takes a recipe, an advancement and a loot table out (the recipe book, the advancement screen, a block's drops), and whether a Fabric mod jar's own `pack.mcmeta` filter is honoured; S7 a core shader from a resource pack is used; S8 a structure template at Minecraft's path is used by a newly generated village piece; S9 a changed dimension type and noise settings apply to a new world and what an open world does; S10 a GUI sprite's copied scaling sidecar keeps a button's nine-slice; S11 a recipe with Minecraft's id replaces it in the crafting table and the recipe book; S12 the title screen's panorama picture from a resource pack is used; S13 a broken change fails the whole data pack as ADR 0066's table says for its folder; S14 a change in the vanilla data pack of a Map and of a Paper plugin's data half behaves as in a world's data pack (Paper on 26.3 only).
- **Exit criteria:** the README with each answer, its evidence (a log line, a read-back value, a count) and what B1227, B1228 and B1229 must do differently if an answer is not what ADR 0150 assumed; the probe green on both versions; `./gradlew build` and `./gradlew -p parity build` green; no Mojang file committed.
- **Out of scope:** changing the runtime; anything outside the named files.

### B1224 The picker and the two ways in (wave C1; high)

- **Purpose:** ADR 0150 D1, D3, D7 and D12's doors: one picker, a live view before anything is written, Start from and Change.
- **Read first:** section 3; B1221's and B1222's reports; `components/mc-textures/MinecraftTexturePicker.tsx`; `liveviews/BundleLiveView.tsx` and `preview/bundle-source.ts`; `convertworld/open.ts` (the lazy opener pattern); `components/home/tiles.ts` and `minecraft-texture-tile.ts`; `App.tsx` around `paintMinecraftTexture`; `components/ui/` (`PageColumn`, `CardGrid`, `MoreOptions`, `DialogRoot`).
- **Owner files:** the B1224 rows of section 4.
- **Work:**
  - `MinecraftFilesDialog.tsx` (lazy, a wide dialog): the groups as a list, the search box over names (and over ids inside More options), entries with small pictures drawn pixel-sharp as they come into view, the selected entry's live view (`EntryPreview.tsx`: the file as an in-memory element of the `minecraft` namespace over the project through `BundleLiveView`; a picture at its size; a sound event on Play), **Start from this** (`NameStep.tsx`: a name, the id under More options) and **Change this in Minecraft** with the line "This changes Minecraft itself, in every world that uses your pack or mod." When the project already changes the file, the second button reads **Open my change**. Not set up: "Minecraft's files come from your own Minecraft: set up the Minecraft folder first." with **Set up Minecraft folder**.
  - After either action, one `applyChangeset` step, then the element is selected and its Studio opens (a picture opens in the painter as today).
  - The tile **Change something in Minecraft** (group `looks`, sentence "Change Minecraft's pictures, sounds, words, recipes, drops, buildings or land; the game uses yours.") in place of **Change a Minecraft texture**; `changeMinecraftTexture` opens the picker on Pictures; two palette commands, **Change something in Minecraft…** and **Start from something in Minecraft…**; each Studio's **Start from Minecraft's …** button where a Studio already has a "start from" place (named in the report; the texture ones stay B1226's).
  - Keyboard: the list is a listbox with type-ahead, the dialog closes on Escape, focus returns to the opener.
- **Exit criteria:** app tests for the dialog's states (not set up, empty search, a picked texture, a picked recipe, a picked sound event), one undo step per action, `Home.test.tsx`; `pnpm build`, check-size (first paint within 1,000 bytes; the dialog's chunk size); screenshots at device scale 2 of the dialog with a recipe, a picture and a sound selected (`docs/reference/spikes/b1224/`, MSM's stand-in files only).
- **Out of scope:** the banner, Compare and Put back (B1225); per-kind editing (C2).

### B1225 Changes shown as changes (wave C1; medium)

- **Purpose:** ADR 0150 D8 and D7's Compare: a change is visible as one, can be compared and put back.
- **Read first:** section 3; B1222's `classify.ts`; `components/EditorArea.tsx` (Name and Where it goes), `ElementSidebar.tsx`, `AssetList.tsx`, `home/MyThings.tsx`, `ExportFabricJarDialog.tsx`; `session/plain-problems-client.ts` and its merge.
- **Owner files:** the B1225 rows of section 4 (`plain-problems.ts`'s one line only when the 26.4 plan's M2 is not holding it).
- **Work:** the banner **This changes Minecraft itself** (or **This adds to Minecraft's list** for a tag that only adds) above the Studio with **Compare with Minecraft's** and **Put Minecraft's back** (one undo step); `CompareView.tsx` over `compare/index.ts`, which discovers `*.compare.tsx` by glob (pictures side by side at the same scale, with a moving picture's frames in step; text side by side under More options for any kind); the sidebar group **Changes to Minecraft**; the asset list's mark on changed pictures; My things' mark; the Fabric jar dialog's line "Changes N of Minecraft's own files." (and the same count where the pack exports report what they wrote, named in the report); host checks in `session/minecraft-changes.ts` with codes `minecraft.change-same` (info), `minecraft.change-not-in-version` (warning), `minecraft.change-new-land-only` (info), `minecraft.tag-takes-out` (info), their plain words in the lazy `plain-problems-minecraft.ts`.
- **Exit criteria:** app tests (each code, the banner on an element and an asset, Put back undone and redone, the compare registry finding a file added by glob); check-size (first paint within 500 bytes).
- **Out of scope:** per-kind compare views (B1228, B1229); the upgrade report (B1230).

### B1226 Every picture (wave C1; medium)

- **Purpose:** ADR 0150 D4's pictures: every texture folder and the store's pictures, Minecraft's sidecars kept.
- **Read first:** section 3; `components/mc-textures/` in full; `picture-change.ts`; B1221's reader; `docs/guide/pictures.md` (labels).
- **Owner files:** the B1226 rows of section 4.
- **Work:** the texture picker lists from the reader (no cache growth) with folders in words for every `textures/` folder of the jar (Blocks, Items, Mobs, Armour (the `entity/equipment/` part of Mobs as its own folder), Particles, Screens and icons, Paintings, Sky and weather, Screen effects, Maps, Grass and leaf colours, Letters, Effect icons, Armour trims, Palettes and the rest from the listing) and the store's title screen pictures (**Title screen**); a change or a Start from at the same size copies Minecraft's `.png.mcmeta` (animation, interpolation, GUI scaling and border) as one write with the picture; MSM's own sidecar only when the strip's frame count changed; `Start from a Minecraft texture` everywhere keeps working; the painter is unchanged.
- **Exit criteria:** app tests (each folder named, a GUI sprite's sidecar copied, an animation's sidecar copied, a resized strip given MSM's sidecar); `minecraft-textures-path` green (edited only as the change needs, under section 4's rule); check-size.
- **Out of scope:** new pictures by Blockloom; the one picker (B1224) beyond its Pictures group.

### B1227 Sounds and words (wave C2; high)

- **Purpose:** ADR 0150 D4's sounds and D5's words.
- **Read first:** section 3; B1223's answers S1, S2; `packages/plugins/resourcepack/src/kinds/sounds.ts` and `lang.ts`; `liveviews/looks/sounds/`, `liveviews/looks/font/`, `audio/` (`player.ts`, `vanilla-sounds.ts`, `SoundPlayButton.tsx`); `studios/LangStudio.tsx`; `docs/guide/sounds.md`.
- **Owner files:** the B1227 rows of section 4.
- **Work:**
  - The Sounds Studio (`studios/sounds/`, lazy, for `minecraft:sounds`): each event of the element in words (subtitle, files), and for a change of Minecraft's event its files from the store's `sounds.json` with **Play**, **Replace with my sound** (import an `.ogg` into the user's namespace and the event replaced, `replace: true`), **Add my sound**, **Keep Minecraft's**, and the subtitle; the element holds only changed events. **Start from Minecraft's sound** makes a new event in the user's namespace naming Minecraft's files. The sounds live view plays **Minecraft's** and **Yours**.
  - Words: `LangStudio.tsx` gains **Minecraft's lines** (`studios/lang/`): the chosen language's lines (English from the jar, the others from the store), searchable by text and by the thing they name, each with Minecraft's text and the user's, **Put Minecraft's back** per line; the element holds only changed lines. The words live view (`liveviews/looks/words/`) draws a changed line in the game's font beside Minecraft's with the font view's drawing, within 150 ms of an edit. Try it shows changed names (check; a limit line otherwise).
  - The splash list (`components/minecraft-files/texts/`): `texts/splashes.txt` as a list of lines, with a splash drawn as the title screen draws it (yellow, tilted, pulsing; reduced motion still).
- **Exit criteria:** app tests (a replaced event's `replace`, an added sound, only changed lines kept, a language from the store, the splash list's file), the live views' timings in the report; check-size; the `LIVE-VIEW-AUDIT.md` lines for the orchestrator.
- **Out of scope:** editing sound files; copying Minecraft's sound files (never).

### B1228 Data: tags, taking out, compare, Try it (wave C2; high)

- **Purpose:** ADR 0150 D3's tags and taking out, D6's data, D7's data compare and Try it.
- **Read first:** section 3; B1223's answers S5, S6, S11, S13; `studios/TagStudio.tsx`; `liveviews/data/` (loot, advancement, recipe preview); `packages/exporters/src/vanilla-packs/index.ts`; `tryit/` (how its crafting table and drops read vanilla data).
- **Owner files:** the B1228 rows of section 4.
- **Work:** the Tag Studio for a change shows Minecraft's entries with the user's additions and the ones taken out, writing `replace` as `tagChange` says with the sentence; **Take it out of the game** for recipes and advancements (and loot tables if S6 says it is safe) through the pack settings' `filter`, offered in the picker and the banner, only on the routes S6 confirmed (elsewhere the export's line names the route that keeps Minecraft's); compare views for recipes (two crafting pictures), loot tables (**Roll it** and **The odds** on both), advancements (two trees) and tags (the two lists' members); Try it's crafting table, drops and names follow the project's changes over Minecraft's (fixes in the `tryit/` files named in the report; anything left is a limit line).
- **Exit criteria:** app and exporter tests (a filtered recipe in the data pack's `pack.mcmeta`, `replace` on a taken-out entry, each compare view with two subjects, Try it's crafting result from a changed recipe); check-size.
- **Out of scope:** structures and world generation (B1229).

### B1229 Buildings and worlds (wave C2; medium)

- **Purpose:** ADR 0150 D6's structures and world generation.
- **Read first:** section 3; B1223's answers S8, S9; `packages/plugins/structures/src/importers.ts` and `session/importers.ts`; `liveviews/structures/` (`vanilla-pieces.ts`, the assembly view); `studios/worldgen/MapLine.tsx` and `terrain/files.ts` (project over vanilla).
- **Owner files:** the B1229 rows of section 4.
- **Work:** a structure template's Start from and Change through the reader and the importer (`structure-change.ts`), opening in the Structure Studio; the assembled view of a template pool uses the project's changed piece over the cache's; a world generation or dimension type change opens with the map's **Compare with vanilla** on; compare views for structures (two 3D views turning together) and world generation (the map's Compare).
- **Exit criteria:** app tests (a changed piece drawn in the assembly, the template's id and data version); check-size.
- **Out of scope:** Copy a building (ADR 0145) and its formats.

### B1230 Version moves and exports (wave C2; medium)

- **Purpose:** ADR 0150 D9 and D10.
- **Read first:** section 3; `components/upgrade/parts/VanillaFiles.tsx` and its tests; `packages/exporters/src/vanilla-packs/mod-only.ts`; `components/export-paper-model.ts`; the library's tests.
- **Owner files:** the B1230 rows of section 4 (`export-paper-model.ts` only when the 26.4 plan's M2 is not holding it).
- **Work:** **Minecraft changed these too** lists changed pictures and sidecars beside elements, and offers **Start again from the new one** (Minecraft's newer file becomes the change, the old change shown beside it, one undo step; structure templates said to be left out of the comparison); the mod-only warning for a change says "Minecraft's own file stays in a vanilla data pack"; the Paper card's line "Changes to Minecraft's looks and sounds need the resource pack."; `no-minecraft-copies.test.ts` over every starter, example, template, `examples/` and `fixtures/` (an additive tag and a language element with MSM's own lines allowed).
- **Exit criteria:** app, exporter and library tests; check-size.
- **Out of scope:** the three-way merge (reserve B1234).

### B1231 e2e, guide, search, palette words and changelog (wave C3; medium)

- **Purpose:** the batch proven end to end and findable; ADR 0150 D9's guide line.
- **Read first:** section 3; every C0 to C2 report's notes; `app/e2e/minecraft-textures-path.spec.ts`; `search/sources/`; `docs/guide/pictures.md`, `sounds.md`, `adding-to-vanilla.md`, `targets.md`, `live-views.md`.
- **Owner files:** the B1231 rows of section 4.
- **Work:**
  - `change-minecraft-path` over a made-up `.minecraft` (MSM's stand-ins at Minecraft's paths and a synthetic asset store) and `watchNetwork`: Home's tile with the Minecraft folder not set up, then set up; Words: change Diamond's name, the words view drawing it, Put back per line; a recipe: **Change**, the Recipe Studio, the count changed, **Compare**, the data pack holding `data/minecraft/recipe/<path>.json`, **Put Minecraft's back**, Undo; a sound event: **Replace with my sound**, Play; a loot table: **Start from**, named, in the user's namespace with **Roll it**; a tag with one entry taken out and its sentence; a structure template in the Structure Studio; a GUI picture with its sidecar in the resource pack; the sidebar's **Changes to Minecraft**; the Fabric jar dialog's count.
  - Guide: `change-minecraft.md` (the picker, both ways, what each group opens, how each kind reaches the game, Compare and Put back, taking out, moving versions, limits, and the sharing line of D9), its sidebar entry, `README.md`, and the other pages' pointers and labels.
  - Search: `search/sources/minecraft-files.ts` (the picker's names in the search worker from the user's own game; the result opens the picker on that file) and at least ten golden queries; the palette commands' sentences; `CHANGELOG.md` `[Unreleased]`.
- **Exit criteria:** the new spec and `minecraft-textures-path` green, the whole e2e suite once; `pnpm build`, `dist:dir`, check-size with `app.asar`; the golden first rates in the report.
- **Out of scope:** the AI helper (B1232).

### B1232 The AI helper's tool and words (wave C3; medium)

- **Purpose:** ADR 0150 D11.
- **Read first:** section 3; `packages/ai/src/tools/`, `packages/ai/src/prompt/` (`app-map.ts`, `textures.ts`, `vanilla-additions.ts`), `app/src/renderer/src/ai/tool-executor.ts`, `app/test/ai-prompt-truth*.test.ts`; ADR 0125 D7.
- **Owner files:** the B1232 rows of section 4.
- **Work:** a tool `minecraft_file` (`start_from` or `change`, by path or by a name the catalogue resolves) run by the host as a proposal through the tray with **See it** and **Undo**; the words for the picker and the two ways in, fitted into 110,300 characters by rewording; the truth tests pinned.
- **Exit criteria:** `pnpm --filter @msm/ai test`, the truth tests, `pnpm --filter @msm/app test`; the prompt's length in the report.
- **Out of scope:** reading the cache or the listing into the prompt (never).

### B1233 Close (wave C4; main session)

ADR 0150 accepted with findings (each decision as built, the spike's answers as they held, budgets, findings, the vetoable defaults and the questions); DESIGN section 25 "Change anything in Minecraft" and its count in `docs/CLAUDE.md`; this plan folded into the ADR and deleted; ROADMAP ticked with a Milestone Log row; `docs/COVERAGE-AUDIT.md` section 3's paragraph closed; `docs/LIVE-VIEW-AUDIT.md` (the language row, the picker's previews); HANDOFF's "Waiting on the user" item with section 2's questions and the checks in the app and in the game; root and scoped `CLAUDE.md` status lines; then the release cut after the 26.4 plan's.

## 6. Reserves

- **B1234** A three-way merge on a version move: the user's change applied onto Minecraft's newer file when both of Minecraft's versions are set up and the changes do not touch the same keys; else the side-by-side of D10.
- **B1235** "Make one like Minecraft's" for blocks, items and mobs: a spike over what is in files (models, block states, loot, tags, sounds) and what is not (hardness, tools, behaviour), then an ADR; on the user's word.
- **B1236** Minecraft's built-in feature packs (`datapacks/`) and the store's built-in resource packs as sources in the picker.

## 7. Notes from implementation

- **Recipe live view (B1224's finding; the user's word 2026-12-10).** A recipe picked in the picker shows "This kind has no live view yet": `minecraft:recipe` gets a live view in `BundleLiveView` (the recipe grid of `components/recipe-grid/` with its result, for every recipe type the target has), as brief **B1228b** in wave C2, owned beside B1228.

- **Planning (orchestrator, 2026-12-10).** The jar and asset index counts in section 1 were taken from the Loom cache's 26.3 files, listing paths and sizes only. The 26.4 release's jar was in the same cache but was not counted: B1221's real-jar test does both. The extracted cache is left alone on purpose: growing it to every file would copy about 16 MB a version into `<msmHome>/cache/` for a picker that needs one file at a time. Fonts' and atlases' merging across packs and the Fabric mod jar's handling of a `pack.mcmeta` filter are the facts least sure; B1223 settles them before B1227 and B1228 rely on them.
- **ADR 0156 (orchestrator, 2026-12-10; Proposed, ADR 0151's wave I1b).** Ids become unique within an id space, so a block state and an item definition of one id are two elements. `copy-model.ts`'s `changeOf` and `putBack` and `classify.ts` looked up by id alone: with a block state change in the project, **Change Minecraft's** on the same block's item definition opened the block state. ADR 0151's **B1242c** changes those lookups to the entry's kind (an optional `kind` on `PutBackTarget`) and nothing else in `minecraft-files/`; it stops if a C2 or C3 brief has taken either file. `components/minecraft-files/` is not touched: **the banner's Put Minecraft's back passes its element's kind** (one line in `banner/ChangeBanner.tsx` or where it calls `putBack`), done by whichever brief next holds that folder (B1228, B1230 or B1231, else ADR 0151's B1252 after the close); until then Put back on a shared id does nothing and says so.
- Briefs add their notes here through the orchestrator.
