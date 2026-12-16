# Modpacks

A **modpack** groups your projects. Use it to keep related mods together ("my RPG pack"), to try all of them in Minecraft at once, and to hand them to players as one file that Prism Launcher or the Modrinth app installs in a few clicks.

Each project stays in its own folder and stays an ordinary project: you open and edit it as before. A modpack only lists the project folders, so one project can be in several modpacks, and a change to a project shows up in every modpack it is in.

## Open the Modpack Studio

The **Modpack Studio** takes the place of the editor, like the Game and map Studio. No mod needs to be open. To open it:

- choose **File → Modpacks…**, **More → Modpacks…** on the toolbar, or "Modpacks…" in the command palette (Ctrl+Shift+P; "modpack studio" and "my modpacks" find it too);
- or, on Home with no mod open, use **Your modpacks** under **Your mods**: each modpack has a card, and **Open** opens the Studio on it. **All modpacks** opens the Studio. When you have mods but no modpack yet, the row offers **Make a modpack**.

**Close** at the top right goes back to what you had open.

The left side lists the modpacks MCSuperMods knows about. Select one to see it on the right.

- **New modpack…** asks for a new, empty folder and makes the modpack there. The modpack's own file is `msm.modpack.json`; keep it next to your projects or anywhere you like.
- **Add existing modpack…** adds a modpack folder made earlier, for example one you copied from another computer.
- **Bring in a modpack…** opens a Modrinth modpack (`.mrpack`) made by someone else and makes it a modpack of yours ([below](#bring-in-a-modpack)).
- **Forget this modpack** removes it from the list. Its folder and the projects are not deleted.

With no modpack yet, the Studio says "No modpacks yet." with **Make a modpack** (it does what **New modpack…** does) and **Add existing modpack…** in the middle.

## Details

- **Name** is the modpack's name. **Version** and **Summary**, under **More options**, describe it further. The version is free text such as `1.0.0`; it becomes part of the exported file's name. **More options** also shows the modpack's folder, each mod's folder and the file name of every mod in it.
- **Mod loader** is **Fabric** or **NeoForge**: what the modpack runs on. A NeoForge modpack builds your mods as NeoForge files, asks Modrinth for NeoForge versions and refuses a mod of yours not made for NeoForge, by name ([NeoForge mods](neoforge.md#a-modpack-s-mod-loader)).
- **Minecraft version** is the version every project in the modpack must be made for. A project made for another version is marked "made for …"; open it and use **File → Move to another Minecraft version…** ([Moving to a newer Minecraft](targets.md)), or change the modpack's version.

Changes are saved when you leave a field.

## Your mods in it

Each mod in the modpack has a card, drawn as on Home's **Your mods**: its picture, its name, how many things it has and the Minecraft it is made for. A card says when the mod's folder is not there any more, or when the mod is made for another Minecraft version.

- **Add the open mod** adds the mod you have open.
- **Add a mod's folder…** adds any mod's folder.
- **Open** opens a project in the window (it asks first if your open project has unsaved changes).
- **Remove** takes a project out of the modpack; the project itself is not changed.

Every project becomes one mod. Two projects in one modpack must not use the same mod id (the id in their **Mod** element, or the one made from the project name).

## Mods from Modrinth

A modpack can include mods other people made, from [Modrinth](https://modrinth.com). Type the project's name as it appears in its Modrinth address (for example `sodium` from `modrinth.com/mod/sodium`), or paste the whole link, and choose **Add mod**. MCSuperMods picks the newest version made for Fabric and the modpack's Minecraft version and remembers that exact file.

To open a Modrinth mod or pack in MCSuperMods, see what it does and change it, bring it in instead ([Bring in a pack or mod](bring-in-a-pack-or-mod.md)): a mod in a modpack stays the author's file as it is.

If the mod needs other mods, the message names their Modrinth projects: add those too. Fabric API is always included, so you never need to add it. **Remove** takes a mod out again.

A mod is pinned to the file made for one Minecraft version. After you change the modpack's **Minecraft version**, choose **Update mods**: MCSuperMods looks each mod up again and pins the newest file for the new version. Mods that have no such file yet are named in the message and kept as they are; remove them or try again later. **Update mods** also picks up newer releases of your mods at any time.

### When one of your mods moves to a newer Minecraft

If your mod is in a modpack, the report of its move ([Moving to a newer Minecraft](targets.md#mods-in-a-modpack)) shows **Mods in this pack** (**Mods in your modpacks** when there are several). MCSuperMods asks Modrinth whether each mod has a build for the new Minecraft only when you press **Check my mods**, with one question for every pack. Mods with a build are updated in the same step as the move, so Undo puts them back. A mod without a build can wait in the pack (**Keep it and wait for a build**) or come out of it (**Take it out of the pack**), or the pack can stay on the old Minecraft. The report says which other mods of the pack are still made for the old version. The next time you press Play, MCSuperMods makes a new instance for the new Minecraft and leaves the old one as it is.

## What players get

**What players get** is the list of mods players see in their launcher when they play the modpack: each mod's name, its version and where it comes from (**Made with MCSuperMods** or **From Modrinth**). Fabric's mod library (Fabric API) is always in it. The list changes as soon as you add or remove a mod; nothing needs to be built first. The version of one of your mods comes from its **Mod** element (1.0.0 when it has none); a Modrinth mod's version is read from its file name.

## Its own instance

**Its own instance** says whether the modpack's own instance in your launcher, **MCSuperMods Pack** *name* **(26.3)**, has been made yet. **Test modpack in Minecraft** makes it the first time (see below). Once it is there:

- **Show in folder** opens its folder.
- **Remove** asks first, then moves it to the recycle bin with its worlds ("Move to the recycle bin" or "Keep it"). The next test makes it again.

Only the modpack's own instance is shown here. The test instance of Play, **MCSuperMods Test**, and your own instances are never changed from the Modpack Studio; all of them are listed in Settings ([Instances and servers](instances.md)).

## Export modpack (.mrpack)…

**Export modpack (.mrpack)…** builds every project's mod jar and saves `<name>-<version>.mrpack`. Nothing is written when a project has errors, is missing, is made for another Minecraft version, or clashes with another project's mod id: the problems are listed under the buttons.

To install the file:

- **Prism Launcher**: **Add Instance**, **Import**, then choose the `.mrpack` file.
- **Modrinth app**: drag the file onto the app, or use its import option.

Both download Fabric Loader, Fabric API and your Modrinth mods by themselves. They warn that some files do not come from Modrinth: those are your own mods, which are inside the file. Accept the warning to continue.

## Test modpack in Minecraft

**Test modpack in Minecraft** builds every project's jar and puts them, Fabric API and the Modrinth mods into the modpack's own instance in Prism Launcher, **MCSuperMods Pack** *name* **(26.3)** (the modpack's name and its Minecraft version), then starts Prism on it. **Its own instance** then shows it. Each modpack has its own instance, so the test instance of Play, **MCSuperMods Test**, and its mods stay as they are. Modrinth mods are downloaded once and checked against the file that was added; later tests reuse them.

The first time, a card says what will be made, for example "A Prism Launcher instance named MCSuperMods Pack My RPG Pack (26.3), with …". Press **Make it and test**, or Cancel; **Do this by itself next time** skips the question for later modpacks ([Instances and servers](instances.md#make-an-instance)). The message after the test says "Put N mod(s) and Fabric's mod library into MCSuperMods Pack … (26.3), the modpack's own instance." Mods an earlier test of this modpack put there and that are no longer in it are removed first, so the game runs exactly the modpack.

Without Prism Launcher, the modpack goes into the game location Test in Minecraft uses ([Blocks and items, Test in Minecraft](blocks-and-items.md#test-in-minecraft)), as before: mods an earlier test installed that are not in this modpack are removed first, and mods you put into the `mods` folder yourself are never touched. That location cannot be the test instance: the message says "A modpack is tested in its own instance, never in MCSuperMods Test, so Play's mods stay as they are." Install Prism Launcher and start it once, or choose one of your own Fabric instances in Settings.

## Bring in a modpack

**Bring in a modpack…** in the Modpack Studio, **File → Bring in a modpack…** or the palette ("mrpack", "import a modpack") asks for a `.mrpack` file. A `.mrpack` dropped on the window, or picked in [Bring in a pack or mod](bring-in-a-pack-or-mod.md) (**Open it in the Modpack Studio**), comes here too, and so does one found online: Find online's chip **Modpacks** searches Modrinth's Fabric modpacks, and its **Bring it in** downloads the file, checks it and opens it here.

A modpack made for a Minecraft MCSuperMods knows (26.3 or 26.4) with Fabric or NeoForge, or with no loader named, comes in; one for another Minecraft or for Quilt or Forge is refused, naming what it is made for. A NeoForge modpack comes in as a NeoForge one and keeps its own NeoForge build: "Made for Minecraft 26.3 with NeoForge <build>." ([NeoForge mods](neoforge.md#a-modpack-s-mod-loader)). Nothing is written before the review, **What this modpack is made of**:

- The modpack's name and summary, and what it was made for, for example "Made for Minecraft 26.4 with Fabric Loader <version>."
- **Mods from Modrinth**: the mods it downloads from Modrinth, found on Modrinth in one question with all their fingerprints and nothing else ("Looking them up on Modrinth…"), each with its version and its licence in words. They become the modpack's Modrinth mods, pinned to those exact files.
- **Files from other sites**: files the modpack downloads from GitHub. "MCSuperMods downloads these only when you press Download them, checks each one and keeps it with the modpack. Files not downloaded are left out." **Download them** downloads each into MCSuperMods' download folder and checks it against the fingerprint the modpack lists ("Downloaded and checked.").
- **Left out**, each with its reason: a file from any other site, a file that is also among the modpack's own files, one without a fingerprint MCSuperMods can check.
- **Kept as they are**: the modpack's own files (settings, extras, mods and packs it carries), counted for both, for players' games and for the server. "They go into the modpack’s own instance and back into the file when you export it." Nothing inside them is opened.
- **Packs inside**: the resource packs and data packs among them, by name.

**Bring it in** asks for an empty folder, writes the modpack there and opens it in the Studio: "Brought in <name>: 3 mods from Modrinth and 5 files kept as they are." **Cancel** leaves nothing behind.

The modpack then shows **Kept as they are** with each file: press a text file or a picture to see it. Beside each pack inside, **Bring this in** opens [Bring in a pack or mod](bring-in-a-pack-or-mod.md) on the kept copy; once that pack is a mod of yours, the Studio offers to make it one of the modpack's mods in place of the kept copy. The kept files go into the modpack's own instance on **Test modpack in Minecraft**, each to its side, and back into the `.mrpack` on **Export modpack (.mrpack)…**, so a modpack brought in and exported again holds the same files. A kept file you take out of the modpack comes out of its own instance at the next test, but only when MCSuperMods put it there and it is still as MCSuperMods wrote it: a file you or the game changed in the instance stays.

### CurseForge modpacks

**Bring in a modpack…** reads Modrinth's `.mrpack` files only, so a modpack from CurseForge does not come in this way. Many modpacks are on both sites: look for it on Modrinth with Find online's **Modpacks**. Why MCSuperMods does not download from CurseForge itself is in [Bring in a pack or mod](bring-in-a-pack-or-mod.md#why-mcsupermods-does-not-search-curseforge).

### The modpack's own Fabric Loader

The modpack keeps the Fabric Loader version it came with (a NeoForge modpack its NeoForge build). **Export modpack (.mrpack)…** names that loader when it is not older than the one MCSuperMods uses for the modpack's Minecraft; when it is older, the file asks for MCSuperMods' own and the message says so: "The modpack came with Fabric Loader <version>, older than the <version> MCSuperMods uses for Minecraft <version>, so the file asks for <version>." A modpack made in MCSuperMods names MCSuperMods' loader, as before.

## Troubleshooting

| Message | What to do |
|---|---|
| "… is made for … but the modpack is for …" | Upgrade the project, or change the modpack's **Minecraft version**. |
| "… has N error(s) …" | Open the project, fix the errors shown in **Problems**, save, and try again. |
| "… both use the mod id …" | Give one project another mod id in its **Mod** element. |
| "the project folder was not found" | The project was moved or deleted: **Remove** it and add it again from its new folder. |
| "… has no Fabric version for Minecraft …" (or "no NeoForge version") | That mod is not available for this Minecraft version and the modpack's loader yet. |
| "… is not made for NeoForge, and this modpack is a NeoForge one …" | Open that mod and choose **NeoForge** or **Both** in Pack settings, under **Which mod loader is it for?** |
| "A NeoForge modpack is tested in its own instance in Prism Launcher …" | Install Prism Launcher and start it once. |
| "… does not match its pinned checksum" | The download was damaged or changed: remove the mod and add it again. |
| "fabricLoader must be a Fabric Loader version: numbers separated by dots." | The modpack's `msm.modpack.json` was edited by hand: write the loader as a version, numbers separated by dots, or remove the line to use MCSuperMods' own. |
| "A modpack is tested in its own instance, never in MCSuperMods Test …" | Install Prism Launcher and start it once, or choose one of your own Fabric instances in Settings, Game locations. |
