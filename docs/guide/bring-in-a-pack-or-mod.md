# Bring in a pack or mod

MCSuperMods can open any data pack, resource pack or Fabric mod, and a Bedrock pack (its pictures, sounds and words, and in a mod made for Bedrock all of it), from a file on your computer, from your own game or from Modrinth, show you in plain words everything it adds and changes, and make it a mod of your own that you change in the Studios like anything you made yourself. The original file is never changed, and nothing in it is ever run.

Three things come out of it:

- **A mod of your own** made from the pack, with every file it holds in a Studio that shows it live (see [What becomes what](#what-becomes-what)).
- **What this mod does**, a page that says what any mod adds, changes and runs, yours too (see [What this mod does](#what-this-mod-does)).
- **An add-on** for a mod you want to tweak without copying it: your changes sit above the mod in the game, and the mod's own file stays as its author made it (see [Change a mod without changing its file](#change-a-mod-without-changing-its-file)), with **a changed copy** of the mod's jar for your own game when you want one (see [A changed copy for my game](#a-changed-copy-for-my-game)).

A Modrinth modpack (`.mrpack`) comes in as a modpack, in the Modpack Studio ([Bring in a modpack](modpacks.md#bring-in-a-modpack)).

## Open it

- **File**, **Bring in a pack or mod…**
- Home, under **Start here**: the tile **Bring in a pack or mod**.
- The palette or search (Ctrl+K): type "bring in", "import a data pack", "open a resource pack", "edit a mod", "change a mod's texture" or "modrinth". **Bring in a pack or mod from a file…** goes straight to the file picker.
- Drop a `.zip`, `.jar`, `.mcpack` or `.mcaddon` on the window. A dropped `.mrpack` opens in the Modpack Studio.

No mod needs to be open. The dialog shows four ways to bring one in, and nothing is listed, read or sent anywhere before you choose one.

## From a file or folder

"A .zip, a .jar or a Bedrock pack on your computer, or a pack’s folder. You can drop a file on this window too." **Choose a file…** takes a `.zip` (a data pack or a resource pack, or both in one), a `.jar` (a mod), or a Bedrock `.mcpack` or `.mcaddon` ([Bedrock packs](#bedrock-packs)); **Choose a folder…** takes a pack's folder, or a folder that holds one. A zip that holds one folder with the pack inside is fine: MCSuperMods finds the pack in it.

A Modrinth modpack (`.mrpack`) is not one pack or mod: "This is a Modrinth modpack, not one pack or mod. Bring it in with Bring in a modpack… in the Modpack Studio." **Open it in the Modpack Studio** takes it there, to its review ([Bring in a modpack](modpacks.md#bring-in-a-modpack)). A world is not a pack either: see [Convert a world](convert-a-world.md) and [Copy a building](copy-a-building.md).

## From my game

**Look in my game…** lists every resource pack, every world's data pack and every mod of the game folders MCSuperMods finds: the official launcher's, each Prism Launcher, MultiMC, PolyMC and CurseForge instance, and MCSuperMods' own instances. They are grouped by instance, then by resource packs, data packs (each with the world it is in) and mods, with a filter for names, worlds and instances. Nothing is opened until you pick one, and the pack in your game stays where it is.

When it finds nothing it says "MCSuperMods found no resource packs, data packs or mods in your game folders." Set up your game folders in Settings, under **Game locations**.

## Find online

**Search online…** searches Modrinth, the site where most Minecraft packs and mods are shared, from inside the app. Type what you are looking for and press **Search** or Enter: nothing is sent to Modrinth until you do. Then:

- The chips **Data packs**, **Resource packs**, **Mods** (mods for Fabric, the loader MCSuperMods makes mods for) and **Modpacks** (Fabric modpacks: "A modpack opens in the Modpack Studio, where you see what it is made of before it comes in.").
- "For Minecraft <version>": the open mod's version, or the newest MCSuperMods knows when none is open. **Any version** is under **More options**.
- The order: **Best match**, **Most downloaded** or **Newest**, and pages of 20.

Each card shows the name, who made it, its downloads, when it was last updated and its licence in words, with **Open on Modrinth** (in your browser) and **Bring it in**. **Bring it in** downloads the newest file for your Minecraft version into MCSuperMods' download folder and checks it against the fingerprint Modrinth lists ("Checked: this is the file Modrinth lists."). A file that does not match is refused and deleted.

Only the words you typed, the filters and the file you asked for are sent, with MCSuperMods' own name and no word about your mod.

## From another site

"Download it in your browser, then bring it in From a file." **Open CurseForge** and **Open Planet Minecraft** open those sites in your browser. Under them: "CurseForge's rules for apps don't allow keeping files downloaded through them, and bringing a mod in keeps it. Download the file on CurseForge's site, then bring it in From a file."

### Why MCSuperMods does not search CurseForge

CurseForge's **3rd Party API Terms and Conditions** (its rules for apps, read on 12 December 2026) give a key only to a developer who applies for one, and say the key may not be shared with anyone else, nothing got through CurseForge's API may be saved or kept, and an app may not compete with CurseForge's own. Each author can also switch off downloads of their project through other apps. Bringing a mod in keeps it: its files become your mod's, and a copy of the original stays with your mod. So MCSuperMods does not use CurseForge's API with any key, its own or yours, and never asks you for one. What works: press **Open CurseForge**, download the file in your browser, then bring it in **From a file or folder**; a file you downloaded yourself is yours to bring in like any other. If CurseForge changes its rules, this is read again.

## The review

Before anything is written, the review says what you picked:

- **What it is**: a data pack, a resource pack, both, or a mod, with its version, its size and how many files it holds; for a mod, who made it and its own description.
- **The version line**: which Minecraft it was made for and which version your new mod comes in on, for example "Made for Minecraft 26.3. It comes in on Minecraft 26.3." (see [Packs for other versions](#packs-for-other-versions)).
- **What this pack is made of**: its files in groups (pictures, sounds, words, block and item looks, recipes, drops, advancements, lists of things, world generation, buildings, functions and the rest) with counts; **Changes for other mods** (a recipe for another mod's machine, a tag another mod reads); **Kept as is** with each reason (see [Kept as is](#kept-as-is)); **Left out**, the junk a computer's file browser leaves behind ("Left behind by a computer’s file browser: not part of the pack.").
- **The licence** in words (see [Licences and credit](#licences-and-credit)), with **Where did this come from?** for a file from your computer or your game: on your press, MCSuperMods asks Modrinth whether it knows the file (by its fingerprint only) and, when it does, names the project, its authors and its licence.
- **Keep a copy of the original**, ticked: "It goes in your mod’s own folder, so you can compare each file with it and put it back. It is never exported." A folder has no single file to keep, and a file over 256 MB is not copied.
- **Name of your new mod** and where it goes, with **Change folder**.

**Bring it in** makes the new mod and opens it on **What this mod does**. "Bring it in makes a new mod of your own from it. The original file is not changed." **Choose something else** goes back to the sources, and Escape closes the dialog at any step.

## Bedrock packs

A Bedrock resource pack (`.mcpack`), an add-on of several packs (`.mcaddon`) or a pack's folder with its `manifest.json` comes in like a Java pack, with its own card in the review: **What this Bedrock pack is made of** (or **What this Bedrock add-on is made of**), one sentence of what comes in ("3 pictures, 1 sound and words in 2 languages come in; 1 thing is left out."), then each group:

- **Pictures matched to Minecraft’s**: a Bedrock picture with the name of one of Minecraft's own changes that picture in your game. MCSuperMods matches them against your own Minecraft, so set up Minecraft first; without it every picture is one of **Pictures for your mod**, with "Set up Minecraft so MCSuperMods can match these to Java’s pictures."
- **Pictures for your mod**: the rest, at the same names in your mod. A TGA picture becomes a PNG, and a picture that moves (a flipbook) gets the same frame time in Java's form.
- **Sounds**: each sound with its Ogg files. Java plays Ogg Vorbis only, so WAV and FSB sounds are named under **Left out**.
- **Words**: each language Java has, by its name; the pack's own name and description become your mod's pack settings, and its icon the pack picture (a TGA icon as a PNG; **Add to my open mod** keeps your mod's own picture).
- **Left out**, each with its reason, such as "Java plays Ogg Vorbis only." or "Java has no language paired with this one."
- **Bedrock files of your own**: a new mod brought in from a Bedrock pack is a mod made for Bedrock ([Bedrock projects](bedrock-projects.md#bring-in-a-bedrock-pack)), so every behaviour pack file and the resource pack's own models, looks, animations and lists come in whole: "They come in exactly as they are, as Bedrock files of your own, and go back out with your add-on. Added to a Java mod, they are listed and not brought in." A file the add-on would refuse (a script, for one) is named under **Left out**. The mod keeps the pack's UUIDs and version, so its next export replaces the pack in Bedrock.

The review shows the pack's version and authors from its manifest, and no **Where did this come from?** (Modrinth has no Bedrock packs). A Bedrock pack comes in on the newest Minecraft MCSuperMods knows, with your mod's namespace made from its name. Pictures open in the picture Studio, sounds in the Sounds Studio with Play, and words in the words view, like your own. Your mod's credit names it as a Bedrock pack, with its UUID and version.

A pack MCSuperMods exported itself ([Export for Bedrock](export-for-bedrock.md)) comes back to the mod's own names: its pictures at their own places, its sounds under their own names and every line of its words. Its behaviour pack's files come back as Bedrock files of your own, and exported again they give the same files.

## What becomes what

Every file goes where MCSuperMods puts the same kind of file of your own:

- **A JSON file in a kind's folder** (a recipe, a loot table, an advancement, a tag, a biome, a dimension, a model, a block state, an item definition, a font, a language file and every other kind) becomes a thing of that kind with its own name, opened in its Studio with its live view. Two files of different kinds with one name (a block state and an item definition of the same block, a block tag and an item tag) are both kept, each opening its own Studio.
- **A function** becomes a function, **a structure template** becomes a building (read the first time you open it).
- **Pictures with their sidecars, sounds, font files and shader sources** become your mod's files at the same paths; `pack.mcmeta` becomes the pack settings, `pack.png` the pack picture.
- **Files in the `minecraft` folder** are changes to Minecraft, shown as changes with **Compare with Minecraft's** and **Put Minecraft's back** ([Change anything in Minecraft](change-minecraft.md)). Files in another mod's folder are listed as **Changes for other mods**.

Namespaces (the first part of every name, such as `my_pack:` in `my_pack:ruby`) stay as they are. JSON with comments, trailing commas or a byte order mark is read too; the comments are not kept.

## Kept as is

A file MCSuperMods has no kind for is **kept as is**: it comes along unchanged and goes back into the pack when you export it, at its own path. The review and the page give each one a reason, such as "Read by OptiFine, not by Minecraft.", "Read by the mod that owns “lostcities”.", "A file Minecraft does not read.", "For another version of Minecraft: kept so the pack still works there." or "Kept at the top of the pack, so its notice goes wherever the pack goes." (a `LICENSE`, `README` or `CREDITS` file).

A file MCSuperMods thinks is wrong, though the game may well read it (an older form, a field the game skips), is kept as is too, so it never stops an export. On the page, **Show it** shows its text or picture and **Make it editable** makes it a thing of its kind as one undo step; any problems it has then show in Things to fix. A file whose only problem is a field MCSuperMods does not know comes in editable, with that field kept and written back on export.

## Packs for other versions

A pack says which Minecraft it is for. MCSuperMods names that version in words and chooses yours:

- **Made for a version MCSuperMods knows** (26.3 or 26.4): it comes in on that version. Move it to a newer one afterwards with [Move my mod](targets.md#move-my-mod) and its report.
- **Made for an older Minecraft**: it comes in on the newest version, with the folders Minecraft renamed in 1.21 renamed for it (`functions` to `function`, `loot_tables` to `loot_table` and the rest). Files that do not fit are kept as they are: "Made for Minecraft 1.20.1: 12 files may not work on 26.4 and are kept as they are."
- **A pack with copies for several versions** (overlays): the copy for your version is used, and the others are kept so the exported pack still works where it did.
- **A mod, or a pack that does not say**, comes in on the newest version MCSuperMods knows.

## Add to my open mod

With a mod open, **More options** in the review has **Add to my open mod**: the pack's files go into the mod you have open instead of a new one, as one undo step, so **Undo** takes them all back out. Your mod keeps its own pack settings; the pack's are not copied over them. A Bedrock pack can be added the same way. A NeoForge mod added to a mod made for Fabric only offers **Add NeoForge to <mod> first** (ticked), so your mod is made for both. When something in the pack has the same name as something in your mod, the review asks for each: **Keep mine**, **Use the pack’s** or **Keep both** (the pack's one is renamed, with its own references following it).

## What this mod does

Every mod has this page, the one you made too. Open it from the top of the element list, Home's mod card, the palette or search ("what does this mod do"). It starts with one sentence that sums the mod up, then:

- **Adds**: blocks, items, mobs, biomes, buildings, dimensions, enchantments, paintings, songs and the rest, each by its name and with its picture.
- **Changes Minecraft’s** and **Changes for other mods**, with **Compare with Minecraft's** when your game is set up.
- **What runs when** (below).
- **Will it slow the game?**: how heavy its functions are, with the page of its own.
- **Recipes and drops** in words, such as "4 Amber Planks from 1 Amber Log, at a crafting table." or "A zombie drops 0 to 2 Rotten flesh.", with **See it** for the recipe's picture or the loot table's **Roll it**.
- **World generation**: "The game uses this for a new world, or for a world the next time it starts, and only for land not made yet.", the live world map of its first biome with **Walk in it** ([Live world generation](live-world.md)).
- **Pictures, sounds and words**, with Play.
- **Kept as is**, with **Show it** and **Make it editable**.
- For a mod: **About this mod**, **Its blocks, items and mobs**, **Its code** and **What it registers in the game** (below).
- **Credit and licence**.

Every line opens its thing in its Studio, where its live view follows your edits, and the page follows them too. **Try it** opens the mod in the preview as it is.

## What runs when

A pack's functions are shown by what starts them, not as a list of files: **When the world loads** and **Every tick** (20 times a second), **When a player earns** an advancement, what an enchantment, a dialog or another function runs, **Later** (a scheduled function), and **Nothing starts this** for the rest. A function that calls itself round in a loop says so. Each one opens in the Function editor, and **Run in Try it** runs it in the preview. Search finds it as "what runs every tick".

## Mods and their code

A Fabric mod brought in shows **About this mod**: its name, version, authors, licence and links, the Minecraft and loader versions it needs, the mods it needs and suggests with **Find on Modrinth** (in your browser), and whether it runs on players' computers, servers or both. Its files come in as a pack's do: its blocks, items and mobs as its files name them, its recipes, tags, advancements and world generation.

Its code is named, never read. **Its code** lists its entry points, each Mixin file and what its Mixins change in Minecraft, in words where MCSuperMods knows the class ("Changes how zombies work"), its access widener and the mods packed inside it, by name only. "What its code does is not shown: MSM does not read or decompile Java code." **See its source code** opens the mod's own source link in your browser when it names one. A block's hardness or an item's behaviour set in code is not in any file; **What it registers in the game** fills that in from the game itself: after one **Play** with the mod in the game, MCSuperMods reads what the game registered (how hard its blocks are to break, how its items stack, how big its mobs are and which sounds it adds), with the day it was read. "Play once with this mod to see what it registers in the game."

NeoForge mods show their files and their code's names the same way, come in as mods made for NeoForge, and play in a NeoForge game, with **Play with it**, **What it registers in the game** and **Make a changed copy for my game** as for Fabric ([NeoForge mods](neoforge.md#brought-in-neoforge-mods)). Forge and Quilt mods show their files and names too: "Play runs Fabric and NeoForge mods only".

## Change a mod without changing its file

On a brought-in mod's page, **Change this mod** makes an **add-on**: a mod of your own beside it, whose changes sit above the mod in the game. "MCSuperMods makes an add-on, a mod of your own beside this one, whose changes sit above <mod> in the game." The mod's own file is never changed.

The add-on opens on its page with **Your add-on**:

- **This changes <mod> itself**, with the mod and its version.
- The mods the mod needs, with **Find on Modrinth**: add them to your game yourself.
- **<mod>'s files**, with a search: **Change this in <mod>** copies a picture, recipe, tag, loot table, block state or language line into your add-on, as one undo step, and opens it in its Studio.
- **Changes to <mod>**, each with **Compare with <mod>'s** and **Put <mod>'s back** (one undo step).
- "A change to how land is made reaches only a world made with your add-on, or the next start of a world already made."

An add-on whose mod is pinned to a file on Modrinth, with no copy of its own, lists the mod's files only when you ask: "Your add-on changes <mod> as it is on Modrinth. MCSuperMods downloads that file to list <mod>'s files here." Press **List <mod>'s files from Modrinth**; nothing is downloaded before. While it downloads, the page says "Downloading <mod> from Modrinth…". The file goes into MCSuperMods' download folder (or is taken from it when it is already there) and is checked against the fingerprint the pin names before it is listed. When it cannot be downloaded: "<mod> could not be downloaded from Modrinth, so its files are not listed.", with Modrinth's own reason after it. When the file is not the pinned one: "The file downloaded from Modrinth is not the one your add-on changes, so its files are not listed."

**Play** puts the mod in MCSuperMods' own game with your add-on's changes above it. **Export** writes the add-on as a data pack and a resource pack for that mod and version; the mod itself is never part of anything you export.

## A changed copy for my game

An add-on changes a mod from above. When you would rather have one jar with your changes inside, the add-on's page has **A copy for my game** with **Make a changed copy for my game** (the palette finds it too: "changed copy", "change a mod's jar", "patch a jar"). "Make a jar of <mod> with your changes inside, for your own game. <mod>'s code and description stay exactly as they are; only the file's name says it is changed." The copy is made from the copy of the original kept with your add-on, or [from Modrinth](#a-changed-copy-from-modrinth); the mod's file in your game is never changed.

When it is ready, the page says what it holds ("Your changed copy is ready: …"), then:

- **Play with it**: Play puts the changed copy in MCSuperMods' own game in place of the mod, made again from your add-on at every Play, without the add-on's changes above it. **Play with your add-on instead** goes back.
- **Put it in my game…**: choose one of your game folders under **Which game?** and press **Put it in**. "<mod>'s own file is moved aside in that game, so the game never loads both. Put the original back undoes it."
- **Put the original back**, beside each game that has your changed copy: the copy comes out and the mod's own file goes back. Nothing is deleted.
- **Save it as a file…**, only when the mod's licence lets a changed copy be shared (an open licence, a same-licence one, one that asks for credit, or public domain), with what the licence asks. Otherwise: "Your changed copy of <mod> goes only into your own games: its licence does not let a changed copy be saved or shared as a file. Ask its author if you want to share it."

Only pictures, models, words and data change; a change to a mod's code is never possible. A recipe you take out goes with the advancements that unlock it ("The advancements that unlock the recipes taken out go too, as the game needs."), since Minecraft does not start with an advancement whose recipe is gone. A mod signed by its author gets the line "This mod was signed by its author. Your changed copy is not.": Minecraft never checks a signature, but a mod that checks its own would notice.

### A changed copy from Modrinth

An add-on whose mod is pinned to a file on Modrinth, with no copy of its own, makes its changed copy from that file: "MCSuperMods downloads <mod> from Modrinth first, and checks it is the file your add-on changes." The file goes into MCSuperMods' download folder (or is taken from it when it is already there) and is checked against the fingerprint the pin names before anything is written. When it cannot be downloaded: "<mod> could not be downloaded from Modrinth, so no changed copy was made.", with Modrinth's own reason after it. When the file is not the pinned one: "The file downloaded from Modrinth is not the one your add-on changes, so no changed copy was made." Nothing is written, and nothing is kept in your project, in either case. **Put it in my game…** and **Put the original back** find the mod in a game by the pinned file's name and fingerprint.

### Test in Minecraft and Reload with a changed copy

While your add-on plays with its changed copy, **Test in Minecraft** does as Play does in the game it uses: it makes the copy again and installs it in place of the mod, never beside it. When that game's `mods` folder already holds the mod's own file, put there by you rather than by MCSuperMods, nothing is written: "The mods folder holds <file>, the mod your add-on changes, so the changed copy cannot go in beside it. Take <file> out of the mods folder, or use Put it in my game… on the add-on's page, then press Test in Minecraft again."

**Reload**, while the game runs with the changed copy, sends everything else as usual, but not your add-on's changes to the mod: Minecraft keeps the copy's file open. "You changed what your add-on changes in its mod. Minecraft keeps the changed copy open while it runs, so these changes go into the copy the next time you press Play."

## Licences and credit

Every pack and mod is someone's work, and its licence says what you may do with it. MCSuperMods shows it in words on every card, in the review and on the page:

- **Open licences** by name, each with what it lets you do: MIT, Apache, GPL, LGPL, AGPL, MPL, CC0, CC BY, BY-SA, BY-NC, BY-ND and the Unlicense, for example "You may change and share it, keeping its licence notice."
- **All rights reserved**: "You may change it for your own game. Ask <author> before you share what you made from it."
- **The author's own terms**, with **Read the licence**.
- **No licence found**, treated as all rights reserved.

The licence comes from Modrinth, the mod's own description, or a `LICENSE` file in the pack. Your mod keeps a **credit** for each source: its name, authors, link, version, licence and the day you brought it in. It is in **Pack settings**, under **Credit**, with **Read the licence** and **Where it came from**; it stays when you rename or move the mod, and only **Remove this credit** takes it away.

## Exports and sharing

A brought-in mod exports like any other: resource pack, data pack, the Fabric mod jar, a Map, a Paper plugin, a modpack. Files kept as is go back at their own paths, unchanged. A pack you bring in and export without changing gives back every file with the same content; only comments, the order of keys and the junk left out differ.

When your mod holds files whose licence does not let you share them freely, the export dialogs say so, naming the source, its author and its licence and what the licence asks: "This mod holds files from <name> by <author> (<licence>)." followed by, for example, "Ask <author> before you share what you made from it." It is a warning only: your own game is yours, and nothing is stopped. MCSuperMods uploads nothing but through [Publish to Modrinth](publish-to-modrinth.md), only when you press **Publish**, with your own token, and only your mod's built files and the pictures and words you chose; there, files you may not share need your tick "I have <author>’s permission to share this" first. Its own examples and templates never hold brought-in files.

## Asking the AI helper

The AI helper reads **What this mod does** for the open mod when you ask it about the mod ("what does this mod do?", "what runs every tick?"), and changes brought-in things like the rest of your mod, only when you ask. It never brings anything in, searches or downloads by itself, and never reads the copy of the original.

## Limits

- **Read, never run.** Nothing in a pack or mod is run while it is brought in; a mod's classes are only named. A mod packed inside another mod is listed, never opened.
- **Sizes.** A file of up to 1 GB, 100,000 files, 64 MB a file unpacked and 4 GB in all. A copy of the original is kept up to 256 MB.
- **No copy of a folder.** A pack brought in from a folder has no single original to keep.
- **The copy of the original** is kept in your mod's `original/` folder, but nothing on the page compares a file with it or puts it back yet.
- **Names with `/`.** A Bedrock name cannot hold `/`, so a pack MCSuperMods exported for Bedrock comes back with `_` in a word's key (`block.ns.gems.ruby` as `block.ns.gems_ruby`) and `.` in a sound's name (`ns:a/b` as `ns:a.b`), the same files under a name that differs.
- **Bedrock packs.** Into a Java mod, only a resource pack's pictures, sounds and words come in, with its name, description and icon; a behaviour pack is named, not brought in. A mod made for Bedrock takes the rest whole, as Bedrock files of your own (never into a Java mod). WAV and FSB sounds are left out. A TGA pack icon becomes your mod's pack picture as a PNG. Words that name Bedrock's own blocks and items are left out until MCSuperMods knows Bedrock's own names.
- **Add to my open mod** keeps your mod's own pack settings: the pack's own are not added.
- **Code.** What a mod's code does (hardness, behaviour, drops set in code) is not shown until a Play reads what the game registered; MCSuperMods never decompiles a mod.
- **A mod's language file** may open empty in the add-on, and the add-on's changes have no group of their own in the element list yet (use its page).
- **Play and add-ons.** **What it registers in the game** needs the brought-in mod in MCSuperMods' own game; **Test in Minecraft** does not install an add-on's mod, only its changed copy when the add-on plays with one. After **Play with it**, a change to what your add-on changes in its mod waits for the next Play.
- **The changed copy.** It is made from the copy of the original kept with the add-on, or from the Modrinth file its mod is pinned to, downloaded and checked first. A copy you put in a game under another file name yourself is not recognised as the mod. A taken-out recipe always takes out every advancement that unlocks it. A signed mod's copy is unsigned. A large-format (Zip64) jar is refused: "This mod’s file is a large-format (Zip64) jar, which MSM does not make changed copies of. Your add-on still changes it from above." A copy holds no code change and no pack filter.
- **Not in an add-on yet:** a mod's buildings, taking a mod's recipe out with its advancements, and an add-on that takes its mod from Modrinth rather than from its own copy.
- **Find on Modrinth** for a needed mod opens Modrinth's search in your browser, not in the app.
- **The licence warning** shows in the Fabric mod jar, Java project, Map, Paper and modpack exports; the packs' exports and **Share my mod** do not show it yet, nor does Things to fix.
- **World generation** changes reach only land not made yet.
- **Not offered:** CurseForge in the app ([why](#why-mcsupermods-does-not-search-curseforge)) and playing Forge, NeoForge or Quilt mods.

## Where next

- [Checking Bring in a pack or mod](bring-in-check.md): what to check in the game yourself.
- [Change anything in Minecraft](change-minecraft.md): the same Compare and Put back for Minecraft's own files.
- [Modpacks](modpacks.md): grouping mods, mods from Modrinth in a modpack, and [bringing in a Modrinth modpack](modpacks.md#bring-in-a-modpack).
- [Export for Bedrock](export-for-bedrock.md): the other way, a mod of yours as a Bedrock add-on.
- [Publish to Modrinth](publish-to-modrinth.md): putting what you made on Modrinth, with the licence check for brought-in files.
- [Live views of your data](live-views.md): what each Studio shows live.
