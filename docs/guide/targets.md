# Moving to a newer Minecraft

Every mod you make in MCSuperMods is made for one Minecraft version. When a newer Minecraft comes out, MCSuperMods notices it, tries the move on a copy of your mod first, and tells you in plain words what changed in Minecraft, what it changes for you, what you need to change yourself, what your players need and what to check in the game. One button moves the mod; **Undo** puts it back. Nothing is moved until you press that button.

This page also says which Minecraft versions MCSuperMods knows and what differs between them.

## The versions MCSuperMods knows

| Minecraft | Kind | Id (under More options) |
|---|---|---|
| 26.4 | Release. New mods use it unless you choose otherwise. | `mc-26.4` |
| 26.3 | Release, the one before. Paper server plugins need it until 26.4 has them. | `mc-26.3` |
| 1.21.11 | Older version, the last of the 1.21 line. Listed last as "(older version)" and never chosen for you; it has fewer features ([Older versions of Minecraft](older-versions.md)). | `mc-1.21.11` |

A **test version** (a snapshot or pre-release) is a Minecraft version Mojang has not released yet. When MCSuperMods knows one, it follows one particular build of it, and a later MCSuperMods release can move to a newer build or to the release. A test version of Minecraft can change every week, so a mod moved to one may need moving again when MCSuperMods follows the next one. Use a test version to try your content on the coming Minecraft; use a release for mods and packs you share. MCSuperMods knows no test version of the next Minecraft yet.

MCSuperMods supports the newest Minecraft release, the release before it and the next version's test builds, and one older version, 1.21.11, with fewer features ([Older versions of Minecraft](older-versions.md)). Another older release stays supported by the MCSuperMods release that was current with it.

### Choose the version of a new mod

The **New project** dialog has a **Minecraft version** select. For a starter without questions it is under the starter list; for a starter with the **Wizard** badge it is on the last step, beside the summary of your answers. It starts on the newest release, 26.4. Under it, one line each says what the chosen version does not have yet; for 26.4:

- "Paper server plugins: not yet for this version"

Choose 26.3 for that; the line then goes. On 26.4 the select also says "NeoForge mods: made with NeoForge's test build" ([NeoForge mods](neoforge.md)), and beside it **Which mod loader is it for?** asks Fabric, NeoForge or Both. Choosing a test version shows a **snapshot** badge and the note "A snapshot target follows a Minecraft version that is not released yet; its facts may change when it is re-pinned."

A wizard lists only the versions its starter can be made for. Every mob starter, including **Custom mob**, **Pet** and **Boss**, offers both, with the mobs drawn by GeckoLib on each. **New mod…** makes a blank mod on the newest release.

### See which version a mod is made for

The status bar at the bottom of the window says "For Minecraft 26.4", with a **snapshot** badge for a test version. Home's **Your mods** says on each card which Minecraft the mod is made for.

The **Install** menu (under **More** on the toolbar) and its **Change target** submenu are something else: they choose which game folder or launcher instance installs go into (see [Getting started](getting-started.md#2-first-launch-tell-mcsupermods-where-minecraft-is)). They do not change the Minecraft version of your mod.

## When a newer Minecraft is ready

When a newer Minecraft is ready for your mod, the status bar shows a small mark beside its version and Things to fix says what would change by itself and what needs you, for example "Minecraft 26.4 is ready for this mod: 3 things change by themselves, 1 needs you." **See what changes** opens the report; **Not now** puts the note off for that mod and that version (the mark in the status bar stays, as a quiet way back to the report). Home's Your mods says which Minecraft each mod is made for and where it can move.

Only real releases are announced unless **Tell me about test versions of Minecraft** is on in Settings (under Updates). Test versions can always be chosen by hand: choose **File → Move to another Minecraft version…** (or type "new Minecraft version" or a version number such as "26.4" in search or the command palette, Ctrl+Shift+P).

## The report

The **Move to another Minecraft version** dialog says which version your mod is made for now and lists the other versions; test versions carry a **snapshot** badge. Choose one. MCSuperMods moves a copy of your mod, checks it on that version and shows the report. Nothing in your mod has changed yet. The summary at the top says how much changes, for example "1 thing changes by itself, 4 need you."

The report follows your edits: if you change your mod while it is open, it says "Checking again…" and shows the new report when it is ready, so what you move is always your mod as it is now. Empty parts are left out. The parts are:

- **What changed in Minecraft for this mod**: each change in the new Minecraft that touches your mod, said once, with the things it touches.
- **What MCSuperMods changes for you**: each thing MCSuperMods changes by itself (a renamed id, a setting the new version no longer has), with **Show me**. Under each one, **See it before and after** draws the thing's own view twice: as it is now and as it will be on the new version. World generation things show the live world map of the moved copy with **Before the move** to compare. When MCSuperMods makes the same files of the thing on both versions, it says "Looks the same: what MCSuperMods makes of it is the same on both versions."
- **What you need to change**: what MCSuperMods cannot change for you, each with **Show me** (opens the thing at the field), **Ask the helper** and, where the new version's notes say how, a line starting "How:".
- **What your players need**: the Minecraft, Java, pack format, Fabric Loader, Fabric's shared library mod, MCSuperMods runtime mod and GeckoLib versions before and after, and whether the mod can still be exported as a Java project.
- **New in this version**: how many new things Minecraft adds that your mod could use.
- **What to check in the game**: what to try once in the new Minecraft, always listed.
- **Minecraft changed these too**: Minecraft's own files that your mod replaces or adds to and that the new version changed, with **Show me**: your things, and your changed pictures and their `.png.mcmeta` files (named for example "Stone (picture)"). For a change of a whole file, **Start again from the new one** makes Minecraft's newer file your change, with your old change beside it, as one undo step ([Change anything in Minecraft](change-minecraft.md#moving-to-another-minecraft-version)). Buildings are not compared: "Minecraft remakes its buildings’ files in every version, so your changes to its buildings are not compared here: check them in the game."
- **If you exported a Java project** and **Mods in this pack**: see [Eject to a Java project](eject.md#after-moving-to-a-newer-minecraft) and [below](#mods-in-a-modpack).
- **Check on other versions**: see [below](#check-on-other-versions).

A last line says how many other changes in the new Minecraft do not touch your mod. A mod nothing touches gets one sentence instead ("Nothing in your mod needs changing for Minecraft X: none of the n changes MCSuperMods knows about touches it."), with what your players need and what to check in the game. A project made from the **Custom ore** starter, for example, moves from 26.3 to 26.4 with nothing to change. For a mod moving to 26.4, **What your players need** shows the data pack format 129 and the resource pack format 104.

**More options** at the bottom of the dialog shows the version ids, the ids and paths of the things, each step's before and after, and the counts of the changes by kind.

## Move my mod

**Move my mod to Minecraft X** moves the mod as one step (**Not now** closes the dialog and leaves it). A note says "Your mod now uses Minecraft X." and **Undo** (Ctrl+Z) moves it back with every change the move made. Before moving, MCSuperMods keeps a copy of your mod as it was, and the report, in the mod's own hidden `.msm/upgrades/` folder (the three newest are kept), so the copy is still there after the app is closed. Your mod's [history](project-history.md) also gets a point "Before moving to Minecraft X", which you can compare with or go back to later.

### After moving

What you still need to change goes to Things to fix, under **After moving to Minecraft X (n)**, with Show me, Fix it, Ask the helper and the "How:" line. Each item leaves by itself once you fix it; an item MCSuperMods cannot check (something to try in the game) has **Done** to tick it off.

**What changed when I moved**, in that group and in the move dialog, opens the report of each move you made, with the items fixed since marked done.

**Ask the helper** on an item opens the [AI helper](ai-helper.md) with it. The helper reads the report of the move, the same one you see, to explain or fix what it lists; it never tells you about a change in Minecraft the report does not list, and it cannot move your mod itself.

A pack you bring in for an older Minecraft is moved to a version MCSuperMods knows as it comes in; one made for 26.3 comes in on 26.3, and **Move my mod** moves it on ([Bring in a pack or mod](bring-in-a-pack-or-mod.md#packs-for-other-versions)).

## Check on other versions

**Check on other versions**, at the end of the report and under More options when you save the mod as a file or export a Java project, says for each Minecraft version whether your mod works as it is, works after a move, or how many things would break. **See the report** opens that version's report.

## Moving back

Moving back to an older version puts back what the move up took away, from the record MCSuperMods kept, even over more than one move. Choose the older version in the same dialog. Before you press, the report lists first **What cannot be put back** and why, and **Changed since the move**: the things you changed after the move, which keep your changes. When nothing has to be put back, the report says "Nothing in your mod needs putting back for Minecraft X: it moves back as it is."

A move made before MCSuperMods kept records cannot be undone in full: the report lists what that move changed by itself, so you can check those things.

A world you opened in a newer Minecraft cannot go back to the older one; your mod can.

Moving a mod down to the older version 1.21.11 lists first **What cannot come to Minecraft 1.21.11**: see [Older versions of Minecraft](older-versions.md#down-to-1-21-11-and-back-up).

## Mods in a modpack

If your mod is in a modpack, the report shows **Mods in this pack**. MCSuperMods asks Modrinth whether each mod has a build for the new Minecraft only when you press **Check my mods**. Mods with a build are updated in the same step as the move, so Undo puts them back. A mod without a build can wait in the pack or come out of it, or the pack can stay on the old Minecraft. The next time you press Play, MCSuperMods makes a new instance for the new Minecraft and leaves the old one as it is. See [Modpacks](modpacks.md).

## What the report cannot know

- The report is about files and formats. It cannot know that a mob walks differently or a recipe book looks different in the new version: play it once.
- "Does not touch your mod" means none of the data MCSuperMods holds about the new version touches it.
- Scripts are searched for ids that went away and are not rewritten.
- A Java project you exported is yours: MCSuperMods writes notes for it and changes nothing.
- The pictures and sounds of Minecraft's own in the before and after views need that version installed. When it is not, the report says "Minecraft X is not set up on this computer, so the before (after) side uses stand-ins where it needs Minecraft's own pictures or files." Start that version once in any launcher.

## What differs per version

| What | How it follows the version |
|---|---|
| Ids and forms | Pickers, drop-downs and checks use the version's registries and data definitions. |
| Pack formats | `pack.mcmeta` gets the version's resource or data pack format; you never type a pack format. |
| File names | Pack zips are named `<project>-<target id>.zip` (and `-data.zip` for the data pack), so exports for different versions do not overwrite each other. |
| Fabric mod jar | `fabric.mod.json` names the version's Minecraft and Fabric API versions, and the nested `msm_runtime` is the build for that Minecraft version. |
| Mobs | Mobs work on both versions, drawn by GeckoLib on each: 26.3 on a GeckoLib release, 26.4 on GeckoLib's own test build (5.6-alpha-1) until GeckoLib releases one. A mob set to **Built-in renderer** is drawn by the runtime's built-in renderer on both (no Molang, easings or sound and particle keyframes; see [Mob behaviours](mob-behaviours.md#choose-how-the-mob-is-drawn)). On a version without GeckoLib, a mob set to **GeckoLib only** cannot be exported (`export.no-geckolib-target`), and **Problems** says so. |
| Java project export | **File → Export → Fabric Java project (eject)…** works on both versions, from one generator, so a 26.3 project comes out exactly as before. On 26.4, mobs in a Java project without a mob set to **GeckoLib only** are drawn by a copy of the runtime's built-in renderer; with one, every mob is drawn by GeckoLib as on 26.3 ([Eject to a Java project](eject.md#mobs-without-geckolib)). |
| Preview textures | The preview uses the vanilla assets of the version's Minecraft, extracted from your own copy of the game (**Settings → Vanilla assets**). Start that version once in any launcher if they are missing. |
| Test in Minecraft | The managed test instance is named after the version, for example `MCSuperMods Test (26.3)`. |
| Paper plugin | **Export as a Paper plugin…** and a Paper server work on 26.3. PaperMC has no stable Paper for 26.4 yet, so on 26.4 the card says "Minecraft 26.4 does not have Paper server plugins yet: move your mod back to Minecraft 26.3 with File, Move to another Minecraft version… to make one." ([Paper servers](paper.md#versions)). |
| NeoForge | A mod can be made for NeoForge as well as Fabric ([NeoForge mods](neoforge.md)): 26.3 on NeoForge 26.3.0.119, 26.4 on NeoForge's test build (26.4.0.34-beta), 1.21.11 on NeoForge 21.11.48. On a version without a NeoForge build, **NeoForge** and **Both** under **Which mod loader is it for?** are greyed with "NeoForge has no build for Minecraft <version> yet". |
| Dispense behaviours | New in 26.4: what a dispenser does with an item ([Dispense behaviours](adding-to-vanilla.md#dispense-behaviours)). On 26.3 a behaviour is left out of the mod and says so. |

## Minecraft 26.4

Mojang released Minecraft 26.4 on 8 December 2026, and MCSuperMods' 26.4 now follows the release instead of its test version (26.4-snapshot-7). The id stays `mc-26.4`, so a mod made on the test version follows without a move: the status bar drops the **snapshot** badge, and the next check shows in Things to fix anything the release removed or renamed. New mods start on 26.4, and every mod on 26.3 is told that 26.4 is ready. Everything MCSuperMods measured on the test version's game (Try it's blocks and redstone, the world generation, the World designer, Copy a building, Convert a world and the controls) was measured again on the release.

What the release brings over the test version that MCSuperMods uses:

- [Dispense behaviours](adding-to-vanilla.md#dispense-behaviours): what a dispenser does with an item, as data.
- The data pack format 129 and the resource pack format 104; command arguments under new names, which MCSuperMods handles for you.
- A new key on R, to repeat a recipe or trade; the vehicles' **Fire** key is now B on both versions ([Vehicles](vehicles.md)).

What waits, and why:

- **Paper server plugins** wait for PaperMC's first stable Paper build for 26.4; a later MCSuperMods adds it that day.

**GeckoLib models** work on 26.4 on GeckoLib's own test build for it (5.6-alpha-1), until GeckoLib releases one; mobs set to **Automatic** are drawn by it in **Test in Minecraft** and the Fabric mod jar, as on 26.3. **Export as a Java project** works on 26.4 too ([Eject to a Java project](eject.md#mobs-without-geckolib)).

Until Paper comes, move a mod that needs a Paper plugin back to 26.3 ([Moving back](#moving-back)).

The design behind this is in [ADR 0136](https://github.com/MEZTKING/MCSuperMods/blob/main/docs/adr/0136-version-upgrades-noticed-moved-and-explained.md) (noticing, moving and explaining a newer Minecraft), [ADR 0037](https://github.com/MEZTKING/MCSuperMods/blob/main/docs/adr/0037-second-target-mc-26.4-and-target-upgrade.md) (the second version and the first move command) and [ADR 0038](https://github.com/MEZTKING/MCSuperMods/blob/main/docs/adr/0038-per-version-runtime-builds.md) (one `msm_runtime` build per Minecraft version).
