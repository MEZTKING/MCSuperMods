# Project history: plan and briefs

Orchestrator, 2026-12-10, at commit `eee92840`. Design: [ADR 0153](adr/0153-project-history.md) (Proposed: D1 to D13, six vetoable defaults). The user asked on 2026-12-10 to "do all" of a list that included a timeline of the user's mod across sessions. Brief ids **B1274 to B1284**; reserves **B1285 to B1287**. Sibling plans written with this one: publishing ([ADR 0152](adr/0152-publish-to-modrinth.md), `PLAN-publish-modrinth.md` (deleted at its close B1270, folded into ADR 0152), B1261 to B1273; its changelog drafts read this history) and the data pack performance check ([ADR 0154](adr/0154-datapack-performance-check.md), [`PLAN-datapack-performance.md`](PLAN-datapack-performance.md), B1288 to B1299). Open before them: Minecraft 26.4 (`PLAN-minecraft-26-4.md` (deleted at its close B1217, folded into ADR 0149)), Change anything in Minecraft (`PLAN-change-minecraft.md` (deleted at its close B1233, folded into ADR 0150)) and Bring in a pack or mod (`PLAN-import-packs-and-mods.md` (deleted at its close B1256, folded into ADR 0151)); another planner's Export to Bedrock plan ([ADR 0155](adr/0155-export-to-bedrock.md), [`PLAN-export-bedrock.md`](PLAN-export-bedrock.md)) holds B1300 to B1329. Section 4 names every shared file and when this plan may take it.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| The user, 2026-12-10 | A timeline of the mod across sessions: points on save and before big changes, named points, go back, compare | All |
| ADR 0153 D1, D2, D9 | Content-addressed, compressed points in `.msm/history/`, pruned, with the size shown | B1274, B1276, B1282 |
| ADR 0153 D6 | Go back as one undo step, the present a point first; bring back one thing | B1274, B1279 |
| ADR 0153 D7; ADR 0136 D13; ADR 0150 D8 | Compare any two points with each thing's live view twice | B1280 |
| ADR 0153 D8 | A project's git history read, never written | B1275, B1281 |
| ADR 0152 D5, D10 | Published points and the changelog's source | B1277 (the point), B1266 (the draft, in the publish plan) |

**Not in scope:** history exported as one file (reserve B1285); writing git commits (reserve B1286); history for modpacks (reserve B1287); worlds (ADR 0102 keeps world backups); any change to `@msm/plugin-api`, `packages/targets`, the other plans' briefs and the reserves of closed batches.

## 1. What was checked, and what is true in the code

Checked at `eee92840`:

- **P1** Save: `packages/core/src/io/save.ts` `saveProject(fs, project, registry, options)` (writes `msm.project.json` and `content/<ns>/<folder>/<path>.json`, 2-space, sorted keys; deletes only element files in the last manifest; never touches `.msm/`; assets are the host's); `layout.ts` (`PROJECT_FILE`, `CONTENT_DIR`, `ASSETS_DIR`, `UNKNOWN_KIND_FOLDER`, `elementFilePath`); `walk.ts` skips dot names; `loadProject(fs, registry)` over any `ProjectFileSystem`, also a memory one (`createMemoryFileSystem`, used by `session/upgrade/saved-report.ts` and `loadSnapshot`).
- **P2** The renderer's session (`app/src/renderer/src/session/project-session.ts`, 5,168 lines): `save()` (line 2222), `upgradeTarget` (line 1815), `applyChangeset(items, label, options)` (line 2662: `writes` as ADR 0045 asset effects, `flushAssetFiles`, `planChangeItems`), `removeAsset` (line 3023, bytes to `.msm/trash/`), `openPath` (line 2169), `loadSnapshot` (line 3380). `ChangeItem` (`changeset/changeset.ts`) has ops `create`, `update`, `delete`, `rename`, `asset` and `source`; no op removes an asset or sets a setting, the targets, the namespaces or the name.
- **P3** `@msm/core` commands (`packages/core/src/commands/commands.ts`): `addNamespace`, `removeNamespace`, `addElement`, `removeElement`, `setElementData`, `addAsset`, `removeAsset`, `renameElement`, `renameProject`, `setSetting`, `setTargets` and others; `CommandStack.execute`, `reset`.
- **P4** `.msm/` in a project today: `thumbnails/` (`app/src/main/platform/thumbnails.ts`), `undo/` and `trash/` (emptied on open), `upgrades/` (three kept copies, `saved-report.ts` `UPGRADES_DIR`, `KEPT_UPGRADES`), `msm-runtime.d.ts`; ADR 0152 adds `pictures/`.
- **P5** Main's project file system: `app/src/main/platform/scoped-fs.ts` (`createScopedFileSystem`, real-path containment, `stat`); `writeFileAtomic` in `platform/node-platform.ts`.
- **P6** Before and after (ADR 0136 D13): `components/upgrade/BeforeAfter.tsx` (lazy), `before-after/PairLayout.tsx`, `WorldgenPair.tsx`, `TextDifference.tsx`, `MovedVanillaFiles.tsx`, `host.ts` (`UpgradeViewsHost`), `sides.ts`; `preview/PreviewPanel.tsx` draws any element of any project. ADR 0150's compare views: `components/minecraft-files/compare/` (`index.ts` glob of `*.compare.tsx`, `picture.compare.tsx`, `text.compare.tsx`, data views by B1228), generalised by ADR 0151's B1252 after ADR 0150's close.
- **P7** Callers of `applyChangeset` (count of calls): `App.tsx` 7, `search/run-action.ts` 4, `minecraft-files/copy-model.ts` 2, `commands/plugin-commands.ts` 2, `changeset/plugin-changeset.ts` 2, `changeset/creator-sets.ts` 2, `studios/rules/add-rule.ts`, `redstone/RedstoneShowroom.tsx`, `copybuilding/Host.tsx`, `components/minecraft-files/MinecraftFilesDialog.tsx`, `components/creator/CreatorDialog.tsx`, `components/ai/ai-controller.ts`, `changeset/make-flow.ts` 1 each; ADR 0151's `bring-in/add-to-mod.ts` (B1246) will add one.
- **P8** No git code in the app or packages; HANDOFF: no new dependency.
- **P9** Settings pages `components/SettingsDialog.tsx` `SETTINGS_PAGES`; status bar `components/StatusBar.tsx`.
- **P10** Budgets: first paint 5,623,674 after B1215 (stop line 5,767,168); renderer 22,390,537 at the last report (stop line 22,858,956); `app.asar` 34,089,628 at B1205 (stop line 34,603,008); AI prompt 110,296 of 110,300; e2e 87 spec files, 90 after the three open plans, 91 after the publish plan.

## 2. Decisions and questions for the user

The decisions are ADR 0153 D1 to D13. Asked at the close with the checks (none blocks a wave):

1. MSM makes a point every time you save something new, and before big changes (moving versions, the AI helper's Apply, a plugin's changes, adding a pack, going back), without asking. Right?
2. History lives inside your mod's folder (`.msm/history/`), so it moves with the mod. Right?
3. Going back is one undo step and leaves your mod unsaved; you save when you are happy. Right?
4. MSM keeps named points for ever, everything from the last day, then a point a day for 30 days, then one a week, up to 1 GB a mod. Right?
5. If your mod is in a Git repository, MSM shows its commits beside its own points and never changes the repository. Right?
6. Going back to a point made on another Minecraft version moves the mod back to that version. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, `df -h` before building, no new dependency).

- **Read first:** root `CLAUDE.md`; ADR 0153 in full; ADR 0045 and ADR 0012; ADR 0136 D6, D7 and D13; `app/CLAUDE.md`, `packages/core/CLAUDE.md`, `packages/interop/CLAUDE.md` and the scoped `CLAUDE.md` of the area; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** as the publish plan's section 3 lists (root `CLAUDE.md`, HANDOFF, ROADMAP, DESIGN, the audits, `docs/adr/`, scoped `CLAUDE.md` files, every open plan).
- **History never loses the present and never blocks save** (ADR 0153 D6, D11): a test for every path that replaces project content makes the present a point first; a failing point store never fails a save.
- **Only `.msm/history/`.** History writes nowhere else in the project and deletes nothing outside it; git is read only (no write under `.git/`, no `git` program run, no hook run); tests prove both with a folder snapshot before and after.
- **Project files rules:** manifests and indexes are JSON, 2-space, sorted keys (`stableStringify`); paths project-relative and checked (`assertProjectRelativePath`).
- **Tests use MSM's own made-up projects** written by test helpers; git tests use repositories made by a helper that writes objects by hand, and, where the `git` program is on the test machine, repositories it makes (skipped without it).
- **One undo step** for going back and for bringing back one thing; Undo restores the present exactly (element data, settings, targets, name, namespaces, asset bytes), proven by a round-trip test.
- **Live view (ADR 0119 D1):** compare shows each changed thing's own live view twice; a thing without one shows its text difference; the timeline follows saves without reopening.
- **Findable (ADR 0124 D15):** every new command, setting and guide page gets search words; B1283 adds the golden queries (written by hand).
- **Plain words:** British English, no ids or hashes in the default view (under More options), times in the user's locale; every new user-facing sentence listed in the report for B1283.
- **Budgets (ADR 0153 D13):**
  - **First paint:** each app brief measures before and after on its own base from an empty `app/out`. Shares: B1277 1,000 bytes (the save hook, the `history` option, the opener), B1278 500 (the status bar's link, the palette lines), every other brief 0. Stop line 5,767,168.
  - **Renderer (lazy only):** at most +40 KB in all: B1278 14 KB, B1279 6 KB, B1280 12 KB, B1281 4 KB, B1282 3 KB, B1283 1 KB. Stop line 22,858,956. A brief that finds less room than its share stops and reports.
  - **`app.asar`:** at most +70 KB in all (main's part: B1275 16 KB, B1276 12 KB; the rest the renderer's chunks). Stop line 34,603,008. B1283 builds `dist:dir` once.
  - **Time:** as ADR 0153 D13; B1276 and B1279 measure.
  - **The AI prompt:** 110,300 characters, by rewording.
- **Gradle:** none in this plan.
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| H0 | **B1274** the model in core (high) · **B1275** the git reader (high) | at once | Pure code; B1275 adds one export line to `packages/interop/src/index.ts` (the publish plan's B1261 adds its own to `modrinth/index.ts`; the second of them to merge rebases). |
| H1 | **B1276** the store in main and its channels (high) | H0 merged; and ADR 0151's B1240 merged, and `ipc.ts` not held (the publish plan's B1263 or this, whichever starts first) | |
| H2 | **B1277** points made by themselves (high) · **B1278** the timeline (high) | B1276 merged; B1278 also after ADR 0151's I2 (B1244: `App.tsx`, `main/menu.ts`) and not while the publish plan's B1265 or ADR 0154's B1291 holds `App.tsx` or `built-in-commands.ts` | B1277 owns `project-session.ts`; B1278 owns the history views. |
| H3 | **B1279** go back and bring back one thing (high) · **B1280** compare (high) · **B1281** git in the timeline (medium) | H2 merged; B1280 also after ADR 0150's close B1233 (its compare views settled) | B1280 and B1281 add parts to B1278's timeline by a registry (`components/history/actions/` glob), no shared file. |
| H4 | **B1282** keeping it small, Settings > History (medium) | B1279 merged; `SettingsDialog.tsx` not held by the publish plan's B1265 or ADR 0151's B1257 | |
| H5 | **B1283** e2e, guide, search, palette words, changelog, AI words (medium) | H4 merged; the 26.4 plan's M4, ADR 0150's C3 and ADR 0151's I5 merged; not while the publish plan's P4 or ADR 0154's B1295 runs | One-owner files across all plans. |
| H6 | **B1284** close (main session) | H5 | ADR 0153 accepted with findings; DESIGN's next section; this plan folded in and deleted. |
| Reserve | **B1285**, **B1286**, **B1287** (section 6) | | On the user's word. |

**Files this plan shares with other open plans** (whichever wave starts first holds a file until it merges; the orchestrator records handovers in section 7 of each plan concerned):

| File | Other plans | This plan |
|---|---|---|
| `app/src/main/ipc.ts`, `preload/index.ts`, `shared/platform.ts`, `shared/ipc-channels.ts`, `shared/ipc-contract.ts`, `app/test/ipc-contract.test.ts` | ADR 0151 B1240 (I1), B1252 (I4); publish B1263 (P1); ADR 0154 B1294 (F3) | B1276 (H1) |
| `app/src/renderer/src/session/project-session.ts` | publish B1264 (P1: one public method) | B1277 (H2), then B1279 (H3) |
| `app/src/renderer/src/changeset/changeset.ts` (the `history` option's type, if `ApplyChangesetOptions` lives there; else in the session) | none | B1277 (H2) |
| `app/src/renderer/src/components/ai/ai-controller.ts`, `changeset/plugin-changeset.ts`, `changeset/creator-sets.ts` | none | B1277 (H2: one `history` option each) |
| `app/src/renderer/src/bring-in/add-to-mod.ts` | ADR 0151 B1246 (I2, creates it) | B1277 (H2: one line, only after B1246 has merged; if B1277 merges first, B1246's report or the orchestrator adds the line, named in section 7) |
| `app/src/renderer/src/App.tsx`, `app/src/main/menu.ts`, `commands/built-in-commands.ts` | ADR 0151 B1244 (I2), B1248 (I3), B1254 (I5); publish B1265 (P2), B1268 (P4); ADR 0154 B1291 (F2), B1295 (F4); 26.4 B1216; ADR 0150 B1231 | B1278 (H2: one lazy mount, File > **History…**, three commands), B1283 (H5: sentences) |
| `app/src/renderer/src/components/StatusBar.tsx` | none | B1278 (H2: the **History** link) |
| `app/src/renderer/src/components/SettingsDialog.tsx`, `components/settings-catalogue.ts` | ADR 0151 B1257 (I4b); publish B1265 (P2) | B1282 (H4: the page **History**) |
| `app/src/renderer/src/components/upgrade/before-after/` (`host.ts`, `PairLayout.tsx`, `WorldgenPair.tsx`, `TextDifference.tsx`) | ADR 0150 B1230 holds `components/upgrade/parts/VanillaFiles.tsx` only | B1280 (H3: read; at most one export or one optional prop, named in the report) |
| `app/src/renderer/src/components/minecraft-files/compare/` | ADR 0150 (to its close B1233), then ADR 0151 B1252 (I4, generalised) | B1280 (H3: imported, read only) |
| `packages/interop/src/index.ts` | publish B1261 (P0: `modrinth/index.ts` only) | B1275 (H0: one export line) |
| `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md`, `packages/ai/src/prompt/` with its pinned hashes | 26.4 B1216 (M4); ADR 0150 B1231, B1232 (C3); ADR 0151 B1254, B1255 (I5); publish B1268, B1269 (P4); ADR 0154 B1295 (F4) | B1283 (H5) |

**ADR 0155's plan** ([`PLAN-export-bedrock.md`](PLAN-export-bedrock.md), Export to Bedrock, committed by another planner at `8b161a8f` while this plan was written) holds the same kind of files in its waves: `ipc.ts`, the preload and `shared/platform.ts` (B1311, X3), `App.tsx`, `main/menu.ts`, `commands/built-in-commands.ts` and `Toolbar.tsx` (B1312, X4), `session/plain-problems.ts` (B1317, X4), and the one-owner e2e, search, guide, changelog and AI files (B1315, B1316, X5), with plugin API 1.51.0 (B1302, X1; none of this plan's briefs touches `packages/plugin-api/`). The same rule applies: whichever wave starts first holds a file until it merges.

Owners within this plan:

| Shared file or folder | Owner |
|---|---|
| `packages/core/src/history/` (new: `manifest.ts`, `paths.ts`, `diff.ts`, `prune.ts`, `restore-plan.ts`, `index.ts`), the export lines in `packages/core/src/index.ts`, `packages/core/test/history/` (new) | B1274 (H0) |
| `packages/interop/src/git/` (new: `repository.ts`, `refs.ts`, `objects.ts`, `pack.ts`, `delta.ts`, `commit.ts`, `tree.ts`, `log.ts`, `index.ts`), the export line in `packages/interop/src/index.ts`, `packages/interop/test/git/` (new), `packages/interop/test/helpers/made-up-git.ts` (new) | B1275 (H0) |
| `app/src/main/history/` (new, pure: `store.ts`, `blobs.ts`, `points.ts`, `lock.ts`, `sweep.ts`, `stat-cache.ts`, `git-points.ts`), `app/src/main/platform/project-history.ts` (new), `ipc.ts`, `preload/index.ts`, `shared/platform.ts` (`PlatformAdapter.history?`), `shared/history.ts` (new: types), `shared/ipc-channels.ts`, `shared/ipc-contract.ts`, `app/test/main-history*.test.ts` (new), `ipc-contract.test.ts` (samples) | B1276 (H1) |
| `app/src/renderer/src/session/history-points.ts` (new), `session/project-session.ts` (the save hook, the before points of `upgradeTarget` and moving back, the `history` option of `applyChangeset`, the outside-change check on open), the `history` option at the callers in `components/ai/ai-controller.ts`, `changeset/plugin-changeset.ts`, `changeset/creator-sets.ts` (the Update path only) and `bring-in/add-to-mod.ts` (after B1246), `app/test/session/history-points*.test.ts` (new) | B1277 (H2) |
| `app/src/renderer/src/components/history/` (new: `HistoryView.tsx`, `open.ts`, `Timeline.tsx`, `PointRow.tsx`, `NamePointDialog.tsx`, `history-store.ts`, `history-words.ts`, `actions/index.ts` with an `import.meta.glob` of `*.action.tsx`), `App.tsx`, `main/menu.ts`, `commands/built-in-commands.ts` (three commands: `history`, `savePoint`, `compareWithPoint`), `components/StatusBar.tsx`, `app/test/components/history/` (new) | B1278 (H2) |
| `app/src/renderer/src/session/history-restore.ts` (new), `components/history/actions/go-back.action.tsx`, `bring-back.action.tsx` (new), `session/project-session.ts` (`restoreFromPoint`, `bringBackFromPoint`), their tests | B1279 (H3) |
| `app/src/renderer/src/components/history/compare/` (new: `CompareView.tsx`, `ChangedList.tsx`, `point-project.ts`, `pairs.tsx`), `actions/compare.action.tsx`, `before-after/` (read; one export or prop if needed), their tests | B1280 (H3) |
| `components/history/git/` (new: `git-rows.ts`, `GitRow.tsx`), `actions/git.action.tsx`, their tests | B1281 (H3) |
| `components/history/HistorySettings.tsx` (new, lazy), `SettingsDialog.tsx` and `settings-catalogue.ts` (the page), the pruning trigger (a line in `history-points.ts` or main's store, named in the report), their tests | B1282 (H4) |
| `app/e2e/project-history-path.spec.ts` (new), `app/e2e/fixtures.ts` (only if needed), `app/test/search/golden-queries.json`, `commands/built-in-commands.ts` (sentences), `docs/guide/project-history.md` (new), `docs/guide/README.md`, `targets.md` and `ai-helper.md` (pointers), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]`, `packages/ai/src/prompt/` (`app-map.ts`) with the truth tests and pinned hashes | B1283 (H5) |

## 5. The briefs

### B1274 The model in core (wave H0; high)

- **Purpose:** ADR 0153 D1, D6, D7, D9: what a point is, the difference of two, what to prune, and the plans of going back and bringing back, as pure code.
- **Read first:** P1 to P3; `packages/core/CLAUDE.md`; `packages/core/src/io/load.ts`, `save.ts`, `layout.ts`; `commands/commands.ts`; `session/upgrade/saved-report.ts` (a memory file system and core's writer).
- **Owner files:** the B1274 row of section 4.
- **Work:**
  - `manifest.ts`: `HistoryPoint` (`formatVersion: 1`, `id`, `sequence`, `createdAt`, `kind`: `save`, `before`, `named`, `outside`, `published`, `git`; `label`, `name?`, `reason?`, `project`: name, targets, namespaces; `files`: path to `{ sha256, size }`; `counts`), `parsePoint` (every field checked), `serialisePoint` (sorted keys).
  - `paths.ts`: `inPoint(path)` (D1: `msm.project.json`, `content/**`, `assets/**`; never `.msm/`, `original/`, anything else).
  - `diff.ts`: `diffPoints(a, b, registry)` → added, removed, changed and renamed elements (by id from `content/` paths and the kinds' folders; a rename when the content's hash is the same under a new path), assets added, removed and changed, settings, targets and name changed; `labelOf(diff)` (the words of D3's label: names, not ids, at most three then "and 5 more").
  - `prune.ts`: `choosePrune(points, { now, capBytes, sizes })` (D9's rules; never the newest, never named or published, never a held point) and `unreferencedBlobs(points, blobs)`.
  - `restore-plan.ts`: `restorePlan(present, point)` → the `ProjectCommand`s (namespaces, elements, settings, targets, name) and the asset effects (write, remove) that make `present` equal `point`; `bringBackPlan(present, point, thing)` for one element or asset.
- **Exit criteria:** `pnpm --filter @msm/core test` (round trips; a diff with each change kind; a rename; labels; pruning by age, by cap and with named points; a restore plan applied to a made-up project equals the point's project, settings and assets included; bring back one element and one picture), typecheck, lint, check-deps.
- **Out of scope:** I/O.

### B1275 The git reader (wave H0; high)

- **Purpose:** ADR 0153 D8: a repository's commits and trees read without running anything.
- **Read first:** `packages/interop/CLAUDE.md`; git's documented formats (`gitformat-pack`, `gitformat-index`'s pack index version 2, loose objects, `packed-refs`); `packages/interop/src/node.ts` (range readers).
- **Owner files:** the B1275 row of section 4.
- **Work:** over an injected reader (`readFile`, `readRange`, `exists`, `list`): `findRepository(projectRoot)` (walks up to a `.git` folder or a `.git` file naming the git directory; stops at the filesystem root; the found path checked); `HEAD`, branches, `packed-refs`; loose objects (zlib through an injected inflater, Node's `zlib` in main); version 2 packs and their version 2 index, `OFS_DELTA` and `REF_DELTA` resolved with a depth limit; `commit.ts` and `tree.ts` parsers; `log({ paths, limit })` (first-parent walk from HEAD, the commits whose trees differ at the given paths, newest first, at most `limit`); `readTreeFiles(commit, filter)` (paths with blob ids and sizes); `readBlob(id, { maxBytes })`. Refused in one sentence each: SHA-256 repositories (`extensions.objectformat`), a missing object (a shallow end: "Git's history ends here"), packs over 2 GB, objects over 64 MB. LFS pointers named (`version https://git-lfs.github.com/spec/v1`). Nothing writes; no process is started.
- **Exit criteria:** `pnpm --filter @msm/interop test` (hand-made loose objects, a hand-made pack with an offset delta and a ref delta, packed refs, a `.git` file, a hostile path, every refusal; where `git` exists, a repository it makes with three commits read back equal, skipped without it), typecheck, lint, check-deps; the time to read 500 commits of a made-up repository in the report.
- **Out of scope:** the app.

### B1276 The store in main and its channels (wave H1; high)

- **Purpose:** ADR 0153 D2, D9, D11: points written and read efficiently and safely.
- **Read first:** B1274 and B1275 reports; P4, P5; `platform/thumbnails.ts` (a `.msm/` writer), `platform/scoped-fs.ts`; `ipc.ts`.
- **Owner files:** the B1276 row of section 4 (after ADR 0151's B1240 has merged and while no other brief holds `ipc.ts`).
- **Work:**
  - `history/store.ts` and friends: `recordPoint({ root, kind, label, name?, reason?, contentFiles })` where `contentFiles` are the renderer's serialised `msm.project.json` and `content/` bytes (the in-memory state), and the assets are read from disk by main (`stat-cache.ts` skips hashing an unchanged file); blobs gzip'd with Node's `zlib` and written before the manifest; no point when nothing differs from the newest; the lock (`lock.ts`: process id and start time, stale after the process is gone); `listPoints`, `readPointFiles(id, { paths? })` (bytes checked against the manifest's SHA-256), `namePoint`, `deletePoint` (named only by the user's call), `historySize`, `prune(rules)` with `sweep.ts`; `git-points.ts` over B1275 (`gitLog`, `gitPointFiles`) mapping commits to `HistoryPoint` of kind `git` (never stored).
  - Channels `msm:v1:history:record`, `list`, `read`, `name`, `delete`, `size`, `prune`, `gitLog`, `gitRead`, `setEnabled`, the push `msm:v1:history:changed`; types in `shared/history.ts`; the preload; `PlatformAdapter.history?`.
- **Exit criteria:** `app/test/main-history*.test.ts` (a point of a made-up project; a second save with one change stores one blob; nothing outside `.msm/history/` written (folder snapshot); a damaged blob refused on read; the lock; pruning and sweeping; a git project's commits; read-only project folder), `ipc-contract.test.ts`, `pnpm --filter @msm/app test`, typecheck, lint, check-deps; the timings of D13 for 2,000 files warm and cold; build and check-size (first paint unchanged; main's sizes).
- **Out of scope:** the renderer.

### B1277 Points made by themselves (wave H2; high)

- **Purpose:** ADR 0153 D3: on save, before big changes, when changed outside, and the published mark's hook.
- **Read first:** P2, P7; B1276's report; `session/project-session.ts` (`save`, `upgradeTarget`, moving back, `applyChangeset`, `openPath`); `components/ai/ai-controller.ts`, `changeset/plugin-changeset.ts`, `changeset/creator-sets.ts`.
- **Owner files:** the B1277 row of section 4.
- **Work:** `session/history-points.ts` (small, in first paint): `pointAfterSave`, `pointBefore(label)` (the state in memory serialised by core's writer into a memory file system, then `history.record`), `markPublished(version, site)` for ADR 0152 (called by the publish plan's B1265 after a send when this brief has merged first, else by its B1266: named in section 7); the save hook (after a successful save, never awaited by it, failures as one status line); the `history?: { before: string }` option of `applyChangeset` and its use at the named callers; before points for `upgradeTarget` and moving back; on open, an `outside` point when disk differs from the newest point; the project's `settings['msm.history']` (`{ enabled: false }` turns new points off).
- **Exit criteria:** app tests (a save makes a point and a second identical save none; each named caller makes a before point with its label; a failing store does not fail save; the outside point; history off), `pnpm --filter @msm/app test`, typecheck, lint; build and check-size (first paint within 1,000 bytes).
- **Out of scope:** the views (B1278).

### B1278 The timeline (wave H2; high)

- **Purpose:** ADR 0153 D4, D5.
- **Read first:** B1276's channels; `components/ui/DialogContent.tsx`; a lazy view's opener (`convertworld/open.ts`); `components/StatusBar.tsx`; `commands/built-in-commands.ts`.
- **Owner files:** the B1278 row of section 4 (after ADR 0151's I2 has merged).
- **Work:** the lazy **History** view (a panel in the editor area or a dialog at the page column's width, named in the report): points by day, labels, kinds' marks, what changed since the point before (B1274's diff, counts and names), **Only named points**, **Save a point…** (`NamePointDialog`), **Name it**, **Delete this point** under More options (named only), and the actions registry (`actions/index.ts` glob) that B1279 to B1281 fill; File > **History…**, palette `history`, `savePoint`, `compareWithPoint`; the status bar's **History** link beside the saved state; the view follows `history:changed`.
- **Exit criteria:** app tests over a stubbed `window.msm.history` (rows, grouping, the filter, naming, a damaged point listed as damaged, keyboard navigation), `pnpm --filter @msm/app test`, typecheck, lint; build and check-size (first paint within 500 bytes; chunks within 14 KB).
- **Out of scope:** going back and compare.

### B1279 Go back and bring back one thing (wave H3; high)

- **Purpose:** ADR 0153 D6.
- **Read first:** B1274's `restore-plan.ts`; B1277's `pointBefore`; ADR 0045 (asset effects); `project-session.ts` (`#requireStack`, `#stageAssetWrites`, `removeAsset`).
- **Owner files:** the B1279 row of section 4.
- **Work:** `session/history-restore.ts` and `project-session.ts` `restoreFromPoint(id)` (the present a point first; the point's files read and their hashes checked; core's loader over a memory file system for the point's project; B1274's plan applied as one command labelled "Go back to <label>" carrying asset write and removal effects; the project marked unsaved; another Minecraft version said first) and `bringBackFromPoint(id, thing)` (one element or one asset through `applyChangeset`); the two actions with their confirmations.
- **Exit criteria:** app tests (go back and Undo restore the present exactly, settings, targets and pictures included; Redo; a point on the other target; a damaged blob changes nothing; bring back a deleted element and a changed picture), `pnpm --filter @msm/app test`, typecheck, lint; the time of D13 for 2,000 files; check-size.
- **Out of scope:** compare.

### B1280 Compare (wave H3; high)

- **Purpose:** ADR 0153 D7.
- **Read first:** P6; ADR 0136 D13 and `BeforeAfter.tsx`; ADR 0150 D8 and its compare views as they stand after its close; B1274's `diff.ts`.
- **Owner files:** the B1280 row of section 4 (after ADR 0150's close B1233).
- **Work:** `CompareView.tsx` (lazy): the two sides picked (a point and now, or any two), `ChangedList.tsx` (grouped as the sidebar, words, counts), `point-project.ts` (each side's project loaded in memory and cached for the open compare), `pairs.tsx` (one pair open at a time: `PairLayout` with two preview panels, `WorldgenPair` for world generation kinds, the picture compare view for pictures, Play on each side for sounds, `TextDifference` otherwise); **Compare with now** and **Compare with…** actions.
- **Exit criteria:** app tests (the list for a made-up pair of points; a block's pair drawn from each side's project; a biome through the world pair's host stub; a picture; a text difference for a kind without a view; one pair at a time), `pnpm --filter @msm/app test`, typecheck, lint; check-size (chunks within 12 KB).
- **Out of scope:** git rows (B1281).

### B1281 Git in the timeline (wave H3; medium)

- **Purpose:** ADR 0153 D8 in the app.
- **Read first:** B1275 and B1276 reports; B1278's actions registry.
- **Owner files:** the B1281 row of section 4.
- **Work:** **From Git** rows interleaved by time (message's first line, author, date; the commit id under More options), loaded on opening the timeline and when **Show Git's history** is on (on by default when a repository is found); Compare and Go back to work on them through B1276's `gitRead`; the one-line limits (D8).
- **Exit criteria:** app tests over a stubbed git log (rows, interleaving, a refusal's line), `pnpm --filter @msm/app test`, typecheck, lint; check-size.
- **Out of scope:** writing to git (reserve B1286).

### B1282 Keeping it small, Settings > History (wave H4; medium)

- **Purpose:** ADR 0153 D9.
- **Read first:** B1274's `prune.ts`; B1276's `prune` and `size`; `SettingsDialog.tsx` and the catalogue.
- **Owner files:** the B1282 row of section 4.
- **Work:** the page **History** (the size of the open mod's history, the cap's choice, **Make it smaller** with what it would remove first, **Turn history off for this mod**); the timeline header's size line; pruning after a save when the last run was over an hour ago (the trigger named in the report); the catalogue's lines.
- **Exit criteria:** app tests (the page; a prune choosing what B1274 chose; the cap's setting kept), `pnpm --filter @msm/app test`, typecheck, lint; check-size.
- **Out of scope:** none.

### B1283 e2e, guide, search, palette words, changelog, AI words (wave H5; medium)

- **Purpose:** the batch proven end to end, findable and explained.
- **Read first:** section 3; every brief's notes; `app/e2e/upgrade-path.spec.ts` (Before and after), `search-path.spec.ts`; `packages/ai/src/prompt/app-map.ts`.
- **Owner files:** the B1283 row of section 4.
- **Work:** `project-history-path`: a copy of a library example saved three times with changes, a named point, the timeline's rows; the AI helper's scripted Apply making a before point; **Compare with now** with a block's pair drawn; **Go back to this point**, the mod unsaved, Undo back to the present; bring back a deleted thing; a restart of the app with the timeline still there; a project in a git repository made by the spec (when `git` exists) with **From Git** rows; Settings > History's size; nothing outside `.msm/history/` changed by history. Guide `project-history.md` (points, names, the timeline, going back, compare, git, size and pruning, limits); search words and at least eight golden queries; the palette's sentences; `CHANGELOG.md` `[Unreleased]`; the AI prompt's lines (the timeline exists; the helper never goes back by itself) within 110,300 characters with the pinned hashes.
- **Exit criteria:** the new spec green three runs in a row under `xvfb-run -a` and the whole suite once; `pnpm build`, `dist:dir`, check-size with `app.asar`; `pnpm --filter @msm/ai test` and the truth tests; the golden first rates in the report, not lower.
- **Out of scope:** none.

### B1284 Close (wave H6; main session)

ADR 0153 accepted with findings (each decision as built, timings, sizes, budgets, findings, the vetoable defaults and the questions); DESIGN's next free section "Project history"; this plan folded into the ADR and deleted; ROADMAP ticked with a Milestone Log row; `docs/LIVE-VIEW-AUDIT.md` (compare's pairs); `packages/core/CLAUDE.md` and `app/CLAUDE.md` status lines; HANDOFF's "Waiting on the user" item with section 2's questions and the checks (a week of real use: points made, a go back and Undo, compare after the AI helper's Apply, the size after pruning; a mod kept in git); then the release cut after the open plans'.

## 6. Reserves

- **B1285** History as one file: **Save my history…** writes `.msmhistory` (a zip of `.msm/history/`) and opening it beside a mod brings the points in; on the user's word.
- **B1286** Git writes: **Commit these changes** from MSM (message, the mod's files only), on the user's word and with its own ADR (it runs or writes git).
- **B1287** History for a modpack in the Modpack Studio (its members' versions and settings as points).

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-10).** Nothing in MSM keeps a mod's past beyond a session today but the three kept copies of version moves. A point is made from the state in memory (core's own writer into a memory file system, as the version move's kept copy is), so a "before" point never needs a save. Assets are on disk at once (the host writes them), so main hashes them in place with a size-and-time cache and nothing big crosses to the renderer. Git is read by MSM's own reader because the rules allow no new dependency, and because running `git` in a folder the user did not make could run that repository's configuration and hooks. Going back is built from core's commands plus ADR 0045's asset effects, so Undo, Redo and the trash already work.
- **ADR 0156 (orchestrator, 2026-12-10; Proposed, ADR 0151's wave I1b).** ADR 0151's **B1242b** edits `packages/core/src/` (commands, load, save, refs, lowering, `index.ts` export lines) and **B1242c** holds `session/project-session.ts`, `changeset/changeset.ts`, `plugin-changeset.ts` and `creator-sets.ts`, both before H2. B1274's `src/history/` is a new folder: the second of B1242b and B1274 to merge rebases its export lines. A point's diff is by file path, which ADR 0156 leaves unchanged; a restore that names elements names them by id and kind.
- Briefs add their notes here through the orchestrator.
