# ADR 0153: Project history: save points across sessions, named points, going back as one undoable step, comparing any two points with live views, stored in the project's own folder without git

Drafted by the orchestrator on 2026-12-10, beside [ADR 0152](0152-publish-to-modrinth.md) (publishing, whose changelog is drafted from this history) and [ADR 0154](0154-datapack-performance-check.md), while the plans of ADRs 0149, 0150 and 0151 are open and another planner plans [ADR 0155](0155-export-to-bedrock.md) (Export to Bedrock). The user asked the same day to "do all" of a list that included a timeline of the user's mod across sessions. The plan was `docs/PLAN-project-history.md` (briefs B1274 to B1284; reserves B1285 to B1287), folded into "Close (B1284)" below and deleted at the close.

**Status: Accepted with findings at close B1284 (2026-12-12).** Each decision as built, the timings, budgets, findings F1 to F11, the vetoable defaults and the user's questions are in "Close (B1284)" below; the plan is folded in there and deleted.

## Context

**What MSM keeps of the past today** (read at `eee92840`):

- **Undo** within a session: `@msm/core` `CommandStack` (`packages/core/src/commands/command-stack.ts`); asset bytes replaced by a command are kept in `.msm/undo/` and removed assets in `.msm/trash/` ([ADR 0045](0045-undoable-asset-writes.md)); both folders are emptied when a project is opened or created (`app/CLAUDE.md`). Nothing survives closing the app.
- **The kept copies of version moves** ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) D6): `.msm/upgrades/<from>-to-<to>-<date>/project/` holds `msm.project.json` and `content/` as they were before each move, with the reports, the three newest kept (`app/src/renderer/src/session/upgrade/saved-report.ts`); moving back reads them.
- **World backups** ([ADR 0102](0102-world-safety-backups-and-rename-warnings.md)) for worlds, not projects.
- **Save** writes `msm.project.json` and one JSON file per element under `content/` (2-space, sorted keys, deterministic), never touches `.msm/` and deletes only element files it wrote before ([ADR 0012](0012-save-deletes-only-loaded-files.md); `packages/core/src/io/save.ts`). Assets under `assets/` are written by the host at once (imports, the painter, changesets' `writes`). `walk.ts` skips names that start with `.`, so `.msm/` is MSM's own folder: never loaded, never exported. Brought-in mods keep `original/` ([ADR 0151](0151-bring-in-a-pack-or-mod.md) D7) and `assets/<ns>/kept/`.
- **Seeing two states side by side:** ADR 0136's **Before and after** (`components/upgrade/BeforeAfter.tsx`, `before-after/PairLayout.tsx`, `WorldgenPair.tsx`, `TextDifference.tsx`, `host.ts`): a live view is a function of a project and an element, so "before" is the same view given the other project; one pair open at a time. ADR 0150's **Compare with Minecraft's** (`components/minecraft-files/compare/`, views by glob: `picture.compare.tsx`, `text.compare.tsx`, data views) for pictures and data files.
- **Changes applied in one step** (`session.applyChangeset`, ADR 0041 D5, ADR 0045): creates, updates, deletes and renames of elements and asset writes as one undo step, with `source` on each item; a whole-project replacement does not exist.
- **Git:** MSM has no git code; a project folder may be in a git repository the user keeps by hand. HANDOFF's rule: no new dependency in the app.

**What is missing:** after closing the app there is no way back to how the mod was this morning, last week or before the AI helper's big change, no way to see what changed between two days, and no names for good moments ("before I tried the new mob"). The user asked for a timeline that works without git, stores efficiently, never loses the present, and compares with live views.

## Decision

### D1. What a point is

A **save point** is the mod's own files at one moment: `msm.project.json`, every file under `content/` and every file under `assets/`. Not in a point: `.msm/` (MSM's working folder, the history itself), `original/` (a brought-in mod's untouched download, which never changes and is kept once), anything else at the project's root (a `README`, a `.git` folder). A point records each file's path, size and SHA-256, the project's name, targets and namespaces, the time, its kind (D3), its label, and counts of things (elements by group, pictures, sounds).

### D2. Where and how it is stored

In the project's own `.msm/history/`, so history travels with the folder and needs no account, server or git:

- `blobs/<first two hex>/<sha256>.gz`: each distinct file content once, gzip-compressed, named by the SHA-256 of the uncompressed bytes. A file that did not change between points costs nothing; a changed element costs one small compressed JSON file.
- `points/<sequence>.json`: one manifest per point (JSON, 2-space, sorted keys, `formatVersion: 1`).
- `index.json`: the timeline's list (rebuilt from `points/` when missing or damaged).
- `stat-cache.json`: path, size and modified time to hash, so unchanged assets are not hashed again.

Main writes everything atomically (a temporary file, then a rename); a blob is written before the manifest that names it. One MSM window holds a project's history at a time (a lock file with the process id, released on close, taken over when stale). The history is never exported, never read by the loader or the exporters, never sent to the AI helper, never uploaded, and is not emptied on open (unlike `.msm/undo/` and `.msm/trash/`). A project's `.gitignore` written by MSM's starters (where any) lists `.msm/` (settled at the close: no starter writes one, MSM writes none, and the guide says so; F6).

### D3. Points made by themselves

- **On every save**, when anything differs from the newest point (else no point). Label: what changed, in words ("Ruby block changed, Ruby sword added").
- **Before a big change**, from the state in memory, before it runs: a version move and moving back ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md)), **Apply** of the AI helper's changes ([ADR 0125](0125-ai-helper-clarity.md)), a plugin's changes ([ADR 0137](0137-app-plugins-extension-points-permissions-and-the-catalogue.md)), **Add to my open mod** from Bring in a pack or mod ([ADR 0151](0151-bring-in-a-pack-or-mod.md) D7), the Creator's **Update** of an existing set, and going back (D6). Label: "Before <the action's undo label>". The list lives in one module with each caller named; an action joins it with one line where it calls `applyChangeset` (its `history: { before: '<label>' }` option).
- **When the folder changed outside MSM** (for example a `git pull` or a copy from another computer): on open, when the files differ from the newest point, a point "Changed outside MCSuperMods" is made of what is on disk.
- **Published** ([ADR 0152](0152-publish-to-modrinth.md) D10): a publish marks the point it published from "Published <version> to Modrinth", kept as a named point.

A point "before" an action is made from the project in memory: the elements serialised exactly as save would write them (core's own writer into a memory file system), the assets as they are on disk (assets are written at once, so disk is the present). It does not save the project.

### D4. Named points

**Save a point…** (the timeline, the palette, Ctrl+Alt+S (not built: F3)) asks for a name ("Before the new mob") and makes a point now, from memory, without saving the project. Any point can be named or renamed later. Named points and Published points are kept until the user deletes them (D9).

### D5. The timeline

**History** (File menu, the palette, search, a "History" link beside the status bar's saved state) opens a lazy view: points newest first, grouped by day, each with its time, label, kind (a mark for named, before and published points), and what changed since the point before it in words with counts. **Only named points** filters. Each point offers **Compare with now**, **Compare with…**, **Go back to this point**, **Bring back one thing**, **Name it**, and under More options **Delete this point** (named points only by the user; automatic points by pruning, D9). The view follows the project: a save adds a row without reopening.

### D6. Going back, without losing the present

**Go back to this point** first makes a point of the present ("Before going back to <label or time>"), then replaces the project in memory with the point's files as **one undo step** ("Go back to <label>"): elements added, changed and removed, settings, namespaces, targets and the project name set, pictures and sounds written back and removed through ADR 0045's asset effects (bytes kept in `.msm/undo/` and `.msm/trash/` as for any command). The project is marked unsaved; the user saves as usual. **Undo** returns to the present at once; the present is also a point, so it survives a restart.

A point on another Minecraft version restores that version too, said first in words ("This point is for Minecraft 26.3. Going back moves your mod back to 26.3."); ADR 0136's kept copies and moving back are unchanged.

**Bring back one thing** restores one element or one picture or sound from a point (added if it is gone, set to the point's content if it is there) as one undo step, through `applyChangeset`.

Before anything is written, each restored file's SHA-256 is checked against the manifest; a damaged blob stops the restore with nothing changed and names the file.

### D7. Compare any two points

**Compare** shows, between two points or a point and now: the things added, removed, renamed (same content, new id) and changed, grouped as the element sidebar groups them, in words, with the pictures and sounds changed. Opening one changed thing shows its own live view twice, from each side's project, by ADR 0136's `PairLayout` (side by side, or one over the other with a slider on a narrow window); world generation through `WorldgenPair` (the live map, one side "Before"); a picture through ADR 0150's picture compare view; a sound with Play on each side; anything without a view as `TextDifference` of its file. One pair is open at a time. Each side's project is loaded in memory from its point (core's own loader over a memory file system), never written to disk.

### D8. Git, read only

When the project folder is inside a git repository, the timeline shows the commits that touched the mod's files as **From Git** rows (message, author, date), interleaved by time, with **Compare** and **Go back to this point** working on them exactly as on MSM's points (a commit's tree read in memory as a point). MSM never writes into `.git`, never changes a branch, never runs `git` or any program or hook from the repository: it reads the repository with its own small reader in `@msm/interop` `git/` (refs and packed refs, loose objects, version 2 packs with their index and deltas, commits and trees; SHA-1 repositories). What it cannot read is said in one line: a SHA-256 repository, a shallow history's end, a Git LFS pointer (the picture is not in the repository), submodules. The commits shown are capped at the newest 500 touching the mod's files (settled at the close: 500 commits in 238 ms through main's adapter, B1276).

### D9. Keeping it small

- **Kept always:** named and published points.
- **Kept by age:** every automatic point of the last 24 hours, then the last point of each day for 30 days, then the last of each week; "before" points 30 days.
- **A cap:** 1 GB a project by default (Settings > **History**: 250 MB, 1 GB, 4 GB, no cap); over it, the oldest unnamed points go first; blobs no point names are deleted after.
- **Shown:** the timeline's header and Settings say what the history takes ("History takes 84 MB for 312 points"), with **Make it smaller** (prune now, and say what it would remove first) and **Turn history off for this mod** (keeps what is there, makes no new points; a setting in the project, `settings['msm.history']`).

Pruning runs after a save when the last run was more than an hour ago, and never removes the newest point or a point the timeline has open.

### D10. Where the code lives

- `@msm/core` `history/` (pure): the manifest format, what is in a point, the difference of two manifests mapped to element ids and assets, the pruning choice, the plan of going back (commands and asset effects) and of bringing one thing back.
- `@msm/interop` `git/` (pure over an injected file reader): the read-only git reader.
- Main `app/src/main/history/` (pure jobs: the store, hashing, gzip with Node's own zlib, the lock, pruning and sweeping) and `platform/project-history.ts` (channels `msm:v1:history:*`), so asset bytes are hashed and copied in main without crossing to the renderer.
- Renderer: `session/history-points.ts` (the save hook and `history` option, small and in first paint), `components/history/` (the lazy timeline and compare), `session/history-restore.ts` (going back).

No plugin API change. No new dependency.

### D11. Safety and failure

History never blocks save: a failure to make a point is one line in the status bar ("History could not save a point: <reason>"), and the save goes ahead. A damaged manifest is listed as damaged and skipped; nothing outside `.msm/history/` is ever deleted by history. Paths in a manifest are checked as project-relative (`assertProjectRelativePath`) before any read or restore. A read-only project folder disables history with one sentence.

### D12. Findable and explained

Search finds **History**, **Save a point**, **Go back**, **Compare** ("undo yesterday", "go back to before", "what did I change", "restore my mod", "older version of my mod"); the Settings page is in the catalogue. The AI helper knows the timeline in words (fitted into 110,300 characters by rewording) and points the user to it; it never goes back by itself. The guide gains `project-history.md`.

### D13. Budgets

- **First paint:** at most +1,500 bytes (the save hook and its option, the status bar's link, the palette lines); the timeline, compare and going back lazy. Stop line 5,767,168.
- **Renderer (lazy only):** at most +40 KB (see ADR 0152 D17 for the shared arithmetic). Stop line 22,858,956.
- **`app.asar`:** at most +70 KB (main's store and channels, the git reader, the renderer's chunks). Stop line 34,603,008.
- **Time:** a point of a 2,000-file project within 500 ms warm (no asset changed) and 3 s cold on CI; the timeline of 1,000 points within 1 s; going back to a point of 2,000 files within 3 s (B1276 and B1279 measure; a miss is a finding, not a stop).
- **The AI prompt:** 110,300 characters, by rewording.

### Vetoable defaults

1. A point on every save that changed something, plus points before big changes, without asking (D3).
2. History lives in the mod's own folder (`.msm/history/`), so it moves with the mod (D2).
3. Going back is one undo step and leaves the mod unsaved; nothing is saved for you (D6).
4. Kept: named points forever, the last day in full, then a point a day for 30 days, then one a week; 1 GB a mod (D9).
5. Git is read, never written; MSM shows commits beside its own points (D8).
6. Going back to a point on another Minecraft version moves the mod back to that version (D6).

## Consequences

- The mod's past survives restarts and big changes, can be named, compared with live views and gone back to in one undoable step, without git and without losing the present.
- Disk use grows with each changed file once (compressed), bounded by the pruning rules and the cap, and shown.
- Publishing gets an honest changelog (ADR 0152 D5); the version move's kept copies stay as they are.
- Left for later: history exported and opened on another computer as one file (reserve B1285), writing git commits from MSM (reserve B1286), history for a modpack (reserve B1287).

## Close (B1284)

Closed by the orchestrator on 2026-12-12 at `2bd2f7ee`, docs only. Waves H0 to H5 ran on 2026-12-10 and 2026-12-11 beside the other open plans; the files shared with them (`ipc.ts`, `ipc-channels.ts`, `project-session.ts`, `App.tsx`, `built-in-commands.ts`, `SettingsDialog.tsx`, the specs, the golden queries, the prompt, `CHANGELOG.md`) were held in turn as the plan's section 4 said, and File > **History…** waited for ADR 0154's B1294 to free `ipc-channels.ts`. The reserves **B1285** to **B1287** were not run.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `6afc8333` | This ADR proposed with ADRs 0152 and 0154, the plan, ROADMAP section, HANDOFF state line |
| B1275 | H0 | `4ea6169c` | `@msm/interop` `git/`: the read-only reader over an injected file reader and inflater (refs, packed refs, loose objects, version 2 packs and indexes with offset and ref deltas, commits, tags, trees, `log`, `readTreeFiles`, `readBlob`), one sentence for each refusal; 50 cases with hand-made objects and packs, and repositories made by `git` where it exists |
| B1274 | H0 | `4ee3e88f` | `@msm/core` `history/`: `paths.ts`, `manifest.ts` (format 1), `diff.ts` (`diffPoints`, `labelOf`), `prune.ts` (`choosePrune`, `unreferencedBlobs`), `restore-plan.ts` (`restorePlan`, `bringBackPlan`, `planCommand`, `projectOfPointFiles`); 62 cases |
| B1276 | H1 | `0eaef8c1` | Main's `history/` (store, blobs, points, lock, stat cache, sweep, git points, service) loaded on first use as the minified chunk `history-*.js`; channels `msm:v1:history:*` and the event `history:changed`; `PlatformAdapter.history?` |
| B1277 | H2 | `d7c0f12a` | Points made by themselves: `session/history-points.ts` (first paint) and `history-run.ts` (lazy), the save hook, the `history` option of `applyChangeset` at the AI helper's Apply, a plugin's changes and the Creator's Update, the version move's before point, the first point and Changed outside MCSuperMods on open, `savePoint`, `markPublished`, `setHistoryEnabled` |
| (fix) | | `2666511c` | Release 1.5.32: a point never leaves an unhandled rejection when the history service cannot follow changes (F2) |
| B1278 | H2 | `5aa246f8` | The timeline: `components/history/` (`HistoryView.tsx` over the editor area, rows by day with their marks, Only named points, Save a point…, Name it, Delete this point under More options, damaged points listed, the actions registry), the status bar's **History** link, palette `history`, `savePoint`, `compareWithPoint` |
| (follow-up) | | `a93fa963` | File > **History…** once B1294 had freed `ipc-channels.ts` |
| B1279 | H3 | `04d9cbb5` | `session/history-restore.ts`: **Go back to this point** (the present a point first, the point's files checked, one undo step with ADR 0045's asset effects, another Minecraft version said first) and **Bring back one thing** |
| B1280 | H3 | `db7a7827` | Compare: **Compare with now** and **Compare with…**, `compare/` (both sides in memory, what changed grouped as the element list, one pair at a time: the preview panel twice, `WorldgenPair` with its new `compareLabel`, pictures, Play for sounds, the file's text) |
| B1281 | H3 | `388e8cb7` | Git in the timeline: **From Git** rows by time, **Show Git's history**, **About this commit**, the one-line limits; commits read as points through `gitRead` |
| B1282 | H4 | `f47877f7` | Keeping it small: Settings > **History** (the size, **Most history a mod may keep**, **Make it smaller** with what would go first, **Turn history off for this mod**), the timeline header's size line, pruning after a save at most once an hour |
| B1283 | H5 | `2bd2f7ee` | e2e `project-history-path`, guide `project-history.md` and its pointers, D12's words with twelve golden queries, the AI helper's words, the changelog; History opens again in the real app (F1); the compare's Set up link speaks |
| B1284 | H6 | this commit | This close |

### Each decision as built

- **D1 What a point is** as written, with B1274's additions: a point's `project` also records the plugins and the settings (so the difference names settings by key and a Git or outside point needs no second read), and each element file may carry `bodySha256` (its document without the `id`), since a rename never keeps the file's own hash. `inPoint` holds `msm.project.json`, `content/**` and `assets/**` only.
- **D2 Where and how it is stored** as written: `.msm/history/` with `blobs/<two hex>/<sha256>.gz`, `points/<sequence>.json`, `index.json` (rebuilt when it does not name exactly the manifests on disk) and `stat-cache.json`; blobs before the manifest, atomic writes; the lock holds the process id, its start time and the computer, and is taken over when the process is gone, the file is damaged or another computer wrote it. Not emptied on open. The "(verify at implementation)" on `.gitignore` is settled: no starter writes one, so MSM writes none and the guide tells a Git user to add `.msm/` (F6).
- **D3 Points made by themselves** as written, with: a point only when something differs from the newest (main's `SKIP_WHEN_SAME`); a mod with no points gets "History starts here" on open, so the mod before its first edit can be gone back to; labels given whole by the caller ("Before the AI helper's changes", "Before <plugin>: <title>", "Before updating <flow>", "Before moving to Minecraft 26.3", "Before adding <pack>" at `bring-in/add-to-mod.ts`); bringing one thing back also makes a point first ("Before bringing back <name>", beyond D3's list); a save whose difference the window cannot see is labelled "Pictures or sounds changed". The outside check compares with the newest point that was on disk (a save or outside point), not the newest point, so a point made from memory and left unsaved does not give a false "Changed outside MCSuperMods" on every open (F10). The publish dialog calls `markPublished` after a send ("Published 1.2.0 to Modrinth").
- **D4 Named points** as written but for the shortcut: **Save a point…** is in the timeline and the palette; D4's Ctrl+Alt+S was not built and neither History nor Save a point has a key (F3).
- **D5 The timeline** as written, as a panel over the editor area (as What this mod does is), not a dialog, so compare and the confirmations open under a row with room. Marks: Named, Before a change, Published, Changed outside, From Git. File > **History…** (`a93fa963`), the palette's three commands, search and the status bar's **History** link open it; rows are one Tab stop with the arrow keys, Home and End; it reads the list again on each `history:changed`.
- **D6 Going back** as written: the present is recorded through `history.record` directly after the queued points settle, so its manifest gives the pictures' and sounds' hashes; the point's files are read in parts of at most 32 MB and checked against their SHA-256 in the window and in main; a point holding a thing the loader cannot read now, or on a Minecraft version the app does not know, is refused; the bytes of every file to write are read and checked before anything is written. Without the present's point (history off, read-only, failing) going back still runs and the status line says Undo still brings the mod back. **Bring back one thing** compares an element's data only (notes and times stay as they are now) and lists things gone or changed first.
- **D7 Compare** as written: both sides loaded in memory (a point's pictures and sounds read only when a pair opens), what changed grouped as the element list groups them, then **Pictures and sounds**, then the mod's own changes; one pair at a time through the before and after views' store; `WorldgenPair` gained one optional prop, `compareLabel`, so the map names the point. The picture pair draws its two pictures with the picture compare view's maths (`pictureFrames`, `commonScale`) rather than that view's component, whose sides say "Minecraft's" and "Yours" (F11); a thing on one side only shows its file's text.
- **D8 Git, read only** as built in part: the reader and **From Git** rows as written (the newest 500 commits that touched the mod's files, the message's first line, the author, the commit id under More options, **Show Git's history** on by default and remembered on this computer, **About this commit**); **Compare** works on commits, but **Go back to this point** and **Bring back one thing** do not offer themselves on Git rows (F7). The refusals are one sentence each (SHA-256 and reftable repositories, Git's history ending, packs over 2 GB, objects over 64 MB, delta chains over 4,095, an old pack index, unsafe paths, damaged bytes); LFS pointers are named; submodules are not (F9). The cap of 500 is settled by the timings below.
- **D9 Keeping it small** as written, with one change: the cap (250 MB, 1 GB by default, 4 GB, No limit) is this computer's choice for every mod (`msm.history.cap.v1`), not a project setting, so changing it never leaves a mod unsaved; turning history off stays the project's `settings['msm.history']`. Pruning runs after a save at most once an hour and never while the timeline is open; **Make it smaller** shows a dry run (how many points, the oldest three, what history would then take) before **Remove them**. An automatic pruning that fails says nothing (F4).
- **D10 Where the code lives** as written: `@msm/core` `history/`, `@msm/interop` `git/`, main's `history/` loaded on first use as the minified chunk `history-*.js` (core's `history/` and interop's `git/` marked side-effect free in `electron.vite.config.ts`, in main and in the renderer), `session/history-points.ts` in first paint, `history-run.ts`, `history-restore.ts` and `history-keep.ts` lazy, `components/history/` lazy. No plugin API change, no new dependency.
- **D11 Safety and failure** as written: one status line for a failure, each sentence once a mod; damaged manifests listed and skipped, never deleted; paths checked in the contract and again in the store; a folder that cannot be written turns history off for it with one sentence. History crashed in the real app once, before any release (F1).
- **D12 Findable and explained** as written: the palette's three commands carry D12's words and more; twelve golden queries ("what did i change" left out: all its words but "change" are stop words, and Change something in Minecraft ranks first, fairly; "checkpoint" and "snapshot" left to the parkour starter and the version move); Settings' three catalogue lines; the AI prompt's `HISTORY_LABELS` and one app-map line, with `ai-prompt-truth.history.test.ts` (no tool changes the history; only the user goes back); guide `project-history.md` with pointers from `targets.md`, `ai-helper.md` and `publish-to-modrinth.md`.
- **D13 Budgets**: below.

### Timings (ADR 0153 D13)

| What | Budget | Measured |
|---|---|---|
| A point of 2,000 files, warm | 500 ms | 43 ms (55 ms in a new window); one element changed 71 ms (B1276) |
| A point of 2,000 files, cold | 3 s | 1,368 ms (B1276) |
| The timeline of 1,000 points | 1 s | 7 ms (B1276) |
| Going back to a point of 2,000 files | 3 s | 2,055 ms on the shared machine (B1279) |
| 500 commits of a 600-commit pack | (D8's cap) | 238 ms through main's adapter, the newest as a point 25 ms (B1276); in memory 73 ms loose and 156 ms packed (B1275) |
| The e2e path | | 22 to 23 s, three runs in a row (B1283) |

### Budgets (ADR 0153 D13)

Each brief measured from an empty `app/out` on its own base (the briefs' own numbers; none measured again at this close).

| Brief | First paint (share) | Renderer (share) | Notes |
|---|---|---|---|
| B1275 with B1276 | 0 (0) | 0 | Main +69,529 bytes against 28 KB (`history-*.js` 57,113 minified, the zod contract +13,624 in `index.js`); preload +3,266 |
| B1277 | **+1,607** (1,000) | +11,526 (0) | The lazy `history-run` 9,919 bytes; core's `history/` kept out of first paint by the side-effect rule (+7,344 without it) |
| B1278 | **+1,414** (500) | **+16,662** (14 KB) | `HistoryView` 15,094 |
| B1279 | **+572** (0) | **+17,585** (6 KB) | `history-restore` 11,927, about 5,900 of it core's `restore-plan.ts` shipped here first |
| B1280 | 0 (0) | **about +18,800** (12 KB) | The `CompareView` chunk 18,777, about 3.9 KB of it `WorldgenPair`'s file list |
| B1281 | 0 (0) | **+7,572** (4 KB) | `HistoryView` to 22,666 |
| B1282 | **+906** (0) | **about +9,500** (3 KB) | The catalogue's words in first paint |
| B1283 | **+480** (0) | +645 (1 KB) | The palette's words; `app.asar` 35,561,162 |
| **The batch** | **+4,979** over D13's +1,500 (F8) | **about +82,300** over +40 KB (F8) | Main +69,529 against `app.asar`'s +70 KB with the renderer's chunks |

At B1283 (`2bd2f7ee`, with every open plan's merged briefs): first paint 5,690,626 bytes (stop line 5,767,168); renderer 23,265,172 (stop line 23,907,532 since ADR 0126's second amendment of 2026-12-11, `2c5d1406`); `app.asar` 35,561,162 (stop line 36,700,160). AI prompt 107,622 of 110,400 after the main session's trim pass. Golden first rates unchanged (99.2 % and 98.9 % on each target, with every new query first).

### Findings

- **F1 History crashed in the real app.** B1281's `withGitReads` (`components/history/git/git-rows.ts`) made an object over the preload's frozen `window.msm.history` and assigned it its own `read` (an `Object.assign` onto a frozen prototype's read-only property), so opening **History** left the window blank. The unit tests stubbed a plain object; B1283's e2e met it and the wrapper now returns a copy (`{ ...history, read }`), with a case in `git-rows.test.tsx` wrapping a frozen history. Fixed before any release: 1.5.35 carries the timeline without Git's rows.
- **F2 An unhandled rejection** when the history service could not follow changes, found while cutting 1.5.32 and fixed in it (`2666511c`, `history-run.ts`).
- **F3 No keyboard shortcut** for History or Save a point; D4's Ctrl+Alt+S was not built (the palette and the status bar's link are the quick ways).
- **F4 Pruning fails silently.** `pruneAfterSave` (`session/history-keep.ts`) answers `null` on any failure; D11's one status line is not given, so a history that cannot be pruned grows past its cap unseen until Settings > History shows the size.
- **F5 A point's label can repeat names** when two things share one ("Ruby sword added, En us added, Ruby sword added and 2 more": the item and its model); core's `labelOf` could name the kind or fold the repeats.
- **F6 MSM writes no `.gitignore`.** A mod kept in Git commits `.msm/` (history included) unless the user ignores it; the guide says to add `.msm/`.
- **F7 Git points have Compare but no Go back.** D8 said **Go back to this point** works on commits; `go-back.action.tsx` and `bring-back.action.tsx` show only on MSM's own points. B1279 noted `goBack` could read a commit through `gitRead`.
- **F8 Budgets over D13.** First paint +4,979 against +1,500 (the save hook's queue and file watch, the session's three methods, the timeline's opener, the catalogue's and palette's words); renderer about +82,300 against +40 KB (the timeline, going back with core's restore plan, compare); main +69,529 against 28 KB (the Git reader and the zod contract). All under the stop lines of the day (the renderer's raised to 23 MB by ADR 0126's second amendment).
- **F9 No submodule line**: main's `gitRead` does not pass on the reader's submodule list, so D8's one line for submodules is not shown.
- **F10 A picture changed outside MSM can be missed**: when the newest point was made from memory, the outside check on open compares files and the pictures' and sounds' paths, not their bytes (B1277's decision).
- **F11 Compare's picture pair repeats the picture compare view's maths**, since that view's component labels its sides "Minecraft's" and "Yours" (ADR 0151's F3 is the same caption on an add-on's picture); one component with the sides' names as props would serve both.

### Named follow-ups

In ROADMAP "Project history": F3's shortcut; F4's status line; F5's labels; F7's Go back on a commit; F9's submodule line; F10's bytes on open; F11's one picture pair; the reserves below.

### Reserves not run

On the user's word (none given at the close): **B1285** history as one file (**Save my history…** to `.msmhistory`, opened beside a mod); **B1286** Git writes (**Commit these changes**, with its own ADR); **B1287** history for a modpack in the Modpack Studio.

### Vetoable defaults as built

All six were built as written, none vetoed: (1) a point on every save that changed something and before big changes, without asking; (2) history in the mod's own `.msm/history/`; (3) going back is one undo step and leaves the mod unsaved; (4) named points kept for ever, the last day in full, a point a day for 30 days, then one a week, 1 GB (a cap for every mod on this computer, D9 as built); (5) Git read and shown, never written (Compare only on commits, F7); (6) going back to a point on another Minecraft version moves the mod back to it.

### The user's questions

The plan's six questions were never put to the user and are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 60). Built on their defaults (yes to each).

### From the plan

The plan (`docs/PLAN-project-history.md`, deleted at this close) held the facts P1 to P10, the six questions, the rules, the waves and owners and the briefs; what lasts is here.

- **P1 to P10 as they ended.** P1: a point's element files are the bytes `saveProject` writes (`projectFilesOf`, proven equal by B1274 and B1277). P2: `project-session.ts` gained `savePoint`, `markPublished`, `setHistoryEnabled`, `restoreFromPoint`, `bringBackChoices`, `bringBackFromPoint` and the `history` option of `applyChangeset`. P3: restore and bring back use their own element commands keyed by id and kind, so ADR 0156's `AmbiguousElementError` never reaches them. P4: `.msm/history/` joins `thumbnails/`, `undo/`, `trash/`, `upgrades/` and `pictures/`, and is not emptied on open as `undo/` and `trash/` are. P7: the before points are at the AI helper's Apply, a plugin's changes, the Creator's Update, Add to my open mod, the version move and going back. P8: no new dependency; Git is read by MSM's own reader. P10: the budgets above.
- **Rules that worked:** history never blocks save and never loses the present (a test for every path that replaces content); history writes only `.msm/history/` and Git is read only, proven by folder snapshots before and after and by the e2e's `git status`; one undo step for going back and for bringing back, proven by round trips with settings, targets and pictures; repositories made by hand from Git's documented formats, and by `git` only in a test's own temporary folder.
- **Notes from implementation:** a point made from memory needs no save, which is why the outside check compares with the newest disk point (F10); the frozen preload object (F1) is a trap for every wrapper of `window.msm.*`, and only an e2e in the built app meets it.

## Status

**Accepted with findings at close B1284 (2026-12-12)**: briefs B1274 to B1283; reserves B1285 to B1287 not run, on the user's word; findings F1 to F11 and each decision as built in "Close (B1284)" above. DESIGN section 28 "Project history". The plan `PLAN-project-history.md` is deleted; its facts, rules and notes are above. Released in part: 1.5.32 (published) makes points silently (B1274 to B1277); 1.5.35 (cut) adds the timeline, Save a point and File > History… (B1278); going back, compare, Git's rows, Settings > History, the guide, search and AI words and F1's fix ship in the next version.

**Points with authors (ADR 0162, close B1485, 2026-12-17):** while a mod is shared with others ([ADR 0162](0162-working-together.md)), points are made on the host only, as before; a save or named point made then ends its label with who changed things since the last point ("Ruby block changed by Ann and Ben", `session/history-points.ts`' `authors`, joined by `Intl.ListFormat('en-GB')`), and a guest's working folder keeps no history ("History is kept on the computer of the person who shares this mod."). Nothing else in the format, the store or the timeline changed.

Earlier: **Proposed (2026-12-10).** Waves H0 to H6 went ahead on the user's request of 2026-12-10 ("do all") and the standing words; the vetoable defaults were asked at the close with the checks.
