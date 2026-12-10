# ADR 0153: Project history: save points across sessions, named points, going back as one undoable step, comparing any two points with live views, stored in the project's own folder without git

Drafted by the orchestrator on 2026-12-10, beside [ADR 0152](0152-publish-to-modrinth.md) (publishing, whose changelog is drafted from this history) and [ADR 0154](0154-datapack-performance-check.md), while the plans of ADRs 0149, 0150 and 0151 are open and another planner plans [ADR 0155](0155-export-to-bedrock.md) (Export to Bedrock). The user asked the same day to "do all" of a list that included a timeline of the user's mod across sessions. The plan is [`docs/PLAN-project-history.md`](../PLAN-project-history.md) (briefs B1274 to B1284; reserves B1285 to B1287).

**Status: Proposed (2026-12-10).**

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

Main writes everything atomically (a temporary file, then a rename); a blob is written before the manifest that names it. One MSM window holds a project's history at a time (a lock file with the process id, released on close, taken over when stale). The history is never exported, never read by the loader or the exporters, never sent to the AI helper, never uploaded, and is not emptied on open (unlike `.msm/undo/` and `.msm/trash/`). A project's `.gitignore` written by MSM's starters (where any) lists `.msm/` (verify at implementation; else the guide says so).

### D3. Points made by themselves

- **On every save**, when anything differs from the newest point (else no point). Label: what changed, in words ("Ruby block changed, Ruby sword added").
- **Before a big change**, from the state in memory, before it runs: a version move and moving back ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md)), **Apply** of the AI helper's changes ([ADR 0125](0125-ai-helper-clarity.md)), a plugin's changes ([ADR 0137](0137-app-plugins-extension-points-permissions-and-the-catalogue.md)), **Add to my open mod** from Bring in a pack or mod ([ADR 0151](0151-bring-in-a-pack-or-mod.md) D7), the Creator's **Update** of an existing set, and going back (D6). Label: "Before <the action's undo label>". The list lives in one module with each caller named; an action joins it with one line where it calls `applyChangeset` (its `history: { before: '<label>' }` option).
- **When the folder changed outside MSM** (for example a `git pull` or a copy from another computer): on open, when the files differ from the newest point, a point "Changed outside MCSuperMods" is made of what is on disk.
- **Published** ([ADR 0152](0152-publish-to-modrinth.md) D10): a publish marks the point it published from "Published <version> to Modrinth", kept as a named point.

A point "before" an action is made from the project in memory: the elements serialised exactly as save would write them (core's own writer into a memory file system), the assets as they are on disk (assets are written at once, so disk is the present). It does not save the project.

### D4. Named points

**Save a point…** (the timeline, the palette, Ctrl+Alt+S (verify at implementation against the app's shortcuts)) asks for a name ("Before the new mob") and makes a point now, from memory, without saving the project. Any point can be named or renamed later. Named points and Published points are kept until the user deletes them (D9).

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

When the project folder is inside a git repository, the timeline shows the commits that touched the mod's files as **From Git** rows (message, author, date), interleaved by time, with **Compare** and **Go back to this point** working on them exactly as on MSM's points (a commit's tree read in memory as a point). MSM never writes into `.git`, never changes a branch, never runs `git` or any program or hook from the repository: it reads the repository with its own small reader in `@msm/interop` `git/` (refs and packed refs, loose objects, version 2 packs with their index and deltas, commits and trees; SHA-1 repositories). What it cannot read is said in one line: a SHA-256 repository, a shallow history's end, a Git LFS pointer (the picture is not in the repository), submodules. The commits shown are capped at the newest 500 touching the mod's files (verify at implementation against B1275's timings).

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

## Status

Proposed (2026-12-10). Waves H0 to H6 go ahead on the user's request of 2026-12-10 ("do all") and the standing words; the vetoable defaults are asked at the close with the checks. DESIGN gets its own section at the close (the next free number).
