# Project history

MCSuperMods keeps the past of your mod as **points**: your mod's own files at one moment. A point is made each time you save something new and before every big change, and you can name a point of your own at any time. Later, even after closing the app, you can see what changed between two points, compare them thing by thing with each thing's own live view, bring one thing back, or take your whole mod back to a point, as one step that Undo reverses.

History needs no account, no server and no Git. It lives in your mod's own folder, so it moves with the mod.

## Open it

- **File**, **History…**
- The **History** link in the status bar, beside "Saved" or "Not saved yet".
- The palette or search (Ctrl+K): type "history", "undo yesterday", "go back to before", "what did I change" or "restore my mod". **Save a point…** and **Compare with a point…** are in the palette too.

A mod must be open. The timeline covers the editor area, as **What this mod does** does; the cross at its top right, or Home, closes it.

## What a point holds

A point holds `msm.project.json`, every file under `content/` (each thing of your mod) and every file under `assets/` (your pictures and sounds). It does not hold MCSuperMods' own working folder (`.msm/`), the untouched copy of a mod you brought in (`original/`, which never changes), or anything else in the mod's folder, such as a `README` or a `.git` folder.

Each row of the timeline says how much the mod held then: "12 things, 3 pictures and 1 sound".

## Points made by themselves

- **When you save** and something differs from the newest point. Its words say what changed: "Ruby tiles changed, Ruby sword added". Saving again with nothing changed makes no point.
- **Before a big change**, made from your mod as it is in the app, before the change runs, without saving it for you:
  - moving to another Minecraft version, and moving back: "Before moving to Minecraft 26.3";
  - adding the AI helper's changes to your mod: "Before the AI helper's changes";
  - a plugin's changes: "Before <plugin>: <what it does>";
  - the Creator's **Update** of something it made: "Before updating <name>";
  - going back to a point, and bringing one thing back: "Before going back to <point>", "Before bringing back <name>".
- **When the mod's folder changed outside MCSuperMods**, for example after a `git pull` or a copy from another computer: when you open the mod and its files differ from the newest point saved to disk, a point "Changed outside MCSuperMods" is made of what is there.
- **The first time** a mod is opened with history: "History starts here", the mod as it was before your first change.
- **When you publish** to Modrinth: the point is marked "Published 1.2.0 to Modrinth" and kept like a named point ([Publish to Modrinth](publish-to-modrinth.md)).

A point that fails to be made never stops a save: the status bar says once "History could not save a point:" with the reason, and the save goes ahead.

## Named points

**Save a point…** (the timeline's button, or the palette) asks for a name, such as "Before the new mob", and makes a point of your mod as it is now, without saving the mod. **Name it** on any point names it, or renames it.

Named and published points stay until you delete them. **Delete this point**, under More options of a named point, removes it from the history; your mod does not change. Points made by themselves are never deleted by hand: they go only by the keeping rules below.

## Working together

While friends work on your mod with you ([Working together](working-together.md)), history is kept on your computer, the host's, as always: points made then name who changed what, for example "Ruby block changed by Ben", and the mod saves itself a minute after a change so everyone's work is in a point. A guest has no history of the shared mod; **Go back to this point** by the host is a big change everyone sees.

## The timeline

Points are listed newest first, under **Today**, **Yesterday** or the date, each with its time in your computer's format, its words (a named point's name over its words), its mark and what the mod held:

| Mark | The point |
|---|---|
| (none) | Made when you saved |
| **Named** | A point you named |
| **Before a change** | Made before a big change |
| **Published** | What you published |
| **Changed outside** | The folder changed outside MCSuperMods |
| **From Git** | A commit of the Git repository the mod's folder is in |

Open a row to see what changed since the point before it, in names: **Added**, **Changed**, **Removed**, **Renamed**, **Pictures and sounds added**, **changed** and **removed**, and **The mod** (renamed, Minecraft version changed, namespaces, settings or plugins changed). The first point says what the mod held when history started.

**Only named points** hides the rest. The rows take one Tab stop: the arrow keys move between them, Home and End go to the first and the last, and Enter or Space opens one.

The timeline follows your mod: when you save, the new point appears at the top without reopening it.

A point whose file cannot be read is listed at the end under **Points that could not be read (left as they are)**, with the reason; the other points still work.

## Compare

**Compare with now** sets a point beside your mod as it is in the app, saved or not. **Compare with…** sets it beside another point, or beside **Your mod now**, picked from a list. The older side is always first.

The compare lists the things **Added**, **Changed**, **Renamed** (the same content under a new name) and **Removed**, grouped as the element list groups them, with their counts, then **Pictures and sounds**, then **The mod**'s own changes. Open one thing to see it on both sides, each drawn from that side's own mod:

- **Blocks, items, mobs and anything with a picture in the preview panel:** the preview twice, side by side, or one over the other with a slider on a narrow window.
- **World generation:** the live world map, with the older side as the map's compare.
- **Pictures:** both pictures at the same pixel-sharp size.
- **Sounds:** **Play** on each side.
- **Anything else:** what changed in its file, line by line. For the things drawn twice, the file's changes are under More options.

A thing on one side only is drawn once and the compare says which side it is missing from. One thing is open at a time; opening another closes the first. Nothing is written to your mod or its history while you compare, and **Close the compare** closes it.

Parts of Minecraft's own (a block model's parent, a vanilla texture) need your Minecraft folder: set it up in **Settings**, **Game locations**, as for the preview panel.

## Go back to a point

**Go back to this point** asks first: "Go back to “<point>”? Your mod becomes as it was then. What you have now is kept as a point first, and Undo brings it back." Press **Go back**.

1. Your mod as it is now becomes a point, "Before going back to <point>", so it is in the history even after you close the app.
2. Every file of the point is checked against what was recorded when it was made. A damaged file stops everything, with nothing changed: "A file in that point is damaged, so nothing was changed."
3. Your mod becomes as it was at the point, as one step: things added, changed and removed, its pictures and sounds written back or taken away, its settings, namespaces, name and Minecraft version.

The status bar says "Go back to <point>. Your mod is not saved yet; Undo brings back what you had." Your mod is not saved for you: look around, then save when you are happy. **Undo** (Ctrl+Z) returns to what you had at once, and **Redo** goes back again.

A point made on another Minecraft version says so first, for example "This point is for Minecraft 26.3. Going back moves your mod back to 26.3." A point on a version MCSuperMods no longer has cannot be gone back to.

When your mod is already as it was at the point, the panel says "Your mod is already as it was at this point." and changes nothing.

## Bring back one thing

**Bring back one thing** lists what the point holds by name, with how each stands now: "Gone now", "Changed since" or "The same as now". Things gone or changed come first; the ones that are the same wait under **Show the things that are the same as now**. Press **Bring back** beside one: "Bring back Ruby sword? It is gone now; it comes back as it was at this point." Confirm with **Bring it back**.

A thing that is gone comes back; a thing that is there is set to the point's content. Only that thing changes, as one step that Undo reverses: "<name> is back as it was at this point. Undo puts it as it was." A picture or a sound comes back the same way. A point "Before bringing back <name>" is made first.

## Git

When your mod's folder is inside a Git repository, the timeline shows the commits that changed the mod's files as **From Git** rows among the points, by time: the commit message's first line, its author and its time. **Show Git's history** turns them off and on; it is on when a repository is found, and remembered on this computer. **Only named points** hides them.

**Compare with now** and **Compare with…** work on a commit as on a point. **About this commit** says when it was made; the commit's id is under More options. Going back and bringing back are for MCSuperMods' own points.

MCSuperMods reads the repository and never changes it: it writes nothing into `.git`, changes no branch, and runs no `git` program and no hook of the repository. It reads Git's files with its own reader. What it cannot read is said in one line:

- "Only the newest 500 commits that changed this mod are shown."
- A repository that names its objects with SHA-256, or keeps its branches in the reftable format, cannot be read yet.
- A history cut short (a shallow clone) ends where the copy ends.
- A picture kept by Git LFS is not in the repository, so the commit cannot show it.
- A folder that is a Git submodule holds files of another repository, which are not read.

MCSuperMods does not write a `.gitignore` for you. If you keep your mod in Git, add `.msm/` to your `.gitignore`: it is MCSuperMods' working folder, history included, and does not belong in commits.

## Keeping it small

Each file is stored once in a point, compressed; a file that did not change between points takes no more room, and a changed thing costs one small file. History is thinned out as it ages:

- **Kept always:** named points and published points.
- **Kept by age:** every point of the last 24 hours, then the last point of each day for 30 days, then the last of each week. Points made before a change are kept 30 days.
- **A limit for each mod**: when the history is bigger than **Most history a mod may keep** (250 MB, 1 GB by default, 4 GB, or No limit), the oldest points that are not named go first.

The newest point and the points the timeline has open are never removed. Thinning out runs after a save, at most once an hour, and not while the timeline is open.

The timeline's header and **Settings**, **History** say what the history takes, such as "History takes 84 MB for 312 points." The Settings page has:

- **Most history a mod may keep**: the limit, for every mod on this computer.
- **Make it smaller**: shows first which points would go (the oldest three by time and words, how many more, and what history would then take), then **Remove them** or **Keep them**.
- **Turn history off for this mod**: no new points are made for this mod; the points already made stay. It is a setting of the mod, so save the mod to keep the choice. The timeline then says "History is turned off for this mod, so no new points are made."

## Where it is kept

History is in your mod's folder, in `.msm/history/`: each file's content once (compressed), one small file a point, and a list of the points. It moves with the folder when you copy or move the mod. It is never put in an export, a jar or a pack, never sent to the AI helper and never uploaded.

History writes only inside `.msm/history/` and deletes nothing outside it. One MCSuperMods window keeps a mod's history at a time: a second window opening the same mod says "Another MCSuperMods window is keeping this mod's history, so points are made there." A folder that cannot be written to has no history: "This mod's folder cannot be written to, so history cannot make points for it."

## Limits

- **Worlds are not in it.** Your test worlds have their own backups ([Playing and testing](playing-and-testing.md)).
- **Modpacks** have no history yet.
- **One mod at a time.** History cannot be saved as one file and opened on another computer yet; copy the whole mod folder instead.
- **No Git commits.** MCSuperMods shows a repository's commits but never makes one.
- **Version moves** keep their own copies too ([Moving to a newer Minecraft](targets.md#move-my-mod)); history adds a point before each move.

## Asking the AI helper

The AI helper knows the timeline and can point you to **History…** and **Save a point…**. It never goes back to a point, brings anything back or deletes a point by itself. Before its changes go into your mod, a point "Before the AI helper's changes" is made, so you can always compare with it or go back.

## Where next

- [Moving to a newer Minecraft](targets.md): moving your mod between versions, with its own kept copy.
- [The AI helper](ai-helper.md): its changes, Undo and Put back.
- [Publish to Modrinth](publish-to-modrinth.md): **Fill it in for me** drafts the changelog from this history.
- [Working together](working-together.md): points that name who changed what.
- [Live views of your data](live-views.md): what each thing's preview shows.
