# Convert a world

Convert a world makes a copy of one of your worlds for another edition or another version of Minecraft: a Java world for Bedrock, a Bedrock world for Java, or a Java world for an older or newer Java version. Your world is never changed: MCSuperMods backs it up, works on a copy, and puts the new world beside it. Before you press **Convert** it tells you what will not come along, and afterwards a report says what was carried, what became another block and what was left out.

It needs no mod open.

## Open it

- **File**, **Convert a world…**
- Home, under **Worlds**: the tile **Convert a world**.
- Play's menu: **Convert a world…**
- The palette or search (Ctrl+K): type "convert a world", "java to bedrock", "bedrock to java", "world converter", "mcworld", "downgrade world" or "old world".

## Choose the world, where it goes and what it becomes

1. **From**: the worlds of every Minecraft folder MCSuperMods knows (Settings, Minecraft), the Play instance's worlds, and on Windows the worlds of Minecraft Bedrock (its own folders and those of the Preview). Or press **Choose a world folder…** for any Java world folder, a server's world included, or a Bedrock world folder, or **Choose a .mcworld file…** for a Bedrock world someone sent you. MCSuperMods first counts what the world holds; a large world takes a little while.
2. **To**: the choices for that world. A Java world can go to **Bedrock 1.26.60** (the default), to **Java 26.4**, or, under **More options**, to an older Bedrock or Java version (back to Java 1.8.8 and Bedrock 1.12.0). A Bedrock world goes to **Java 26.3** by default, or to Java 26.4 or an older Java version. Each choice has a sentence under it when it works differently (for example "Minecraft's own server opens the new world once").
3. **Where**: for a Java world, a Minecraft folder's worlds or **A folder I choose…**; for a Bedrock world, Bedrock's worlds on Windows, a folder, or **A .mcworld file…**, the one file a phone, a tablet or another computer can open. The line under it gives the new world's name, for example "Castle (Bedrock 1.26.60)". A world is never written over: a folder name already taken gets a number.
4. **Which player is you?** is asked for a server's world (one with player files and no single-player player). Only one player comes along: the one you choose keeps their place and their inventory. If the world has one player file, that one is used and the dialog says so.
5. Under the choices: how much space the conversion needs and how much is free (about three times the world's size, for a moment), and, for a very large world on a computer with less than 8 GB of memory, "This world may be too large to convert on this computer". You can still try.
6. **What will not come along**: the lines that apply to this world, with counts, for example the mobs and other things in it, the other players, the ender chest, maps' zoom, data packs and scoreboards. Read it before you press **Convert**.
7. **Blocks it replaces** (under More options, when there are any): blocks of your mod or of other mods, and the newer blocks of 26.4, each with the block it becomes.

**Convert** starts it. When the result is Java 26.4, Minecraft's own server opens the new world once, and it starts only after you have read and accepted the Minecraft End User Licence Agreement: the dialog has the link and the box to tick.

## While it runs

The dialog lists the steps as they happen: Checking the world, Downloading the world converter (the first time only), Backing up the world, Copying the world, Converting, Counting what the new world holds, Writing the report, Putting the new world in place. The converter's own figure is shown as it gives it; it is not time. On the way to Bedrock it jumps to about 62 % and then stands still while the Bedrock world is packed ("Packing the Bedrock world. This can take several minutes, and the figure may stand still while it does."). The **Still working** sign moves for as long as the converter is running, so a figure that stands still is not a stuck run. When the converter has printed nothing for half a minute, the dialog says so.

A world of 100 MB takes about a minute to Bedrock and half a minute back; a world of 1 GB about eight minutes to Bedrock and four back.

**Cancel** stops the run. The copy and anything half made are deleted; your world was never touched. The dialog cannot be closed while a run goes on: Cancel first.

## The report

When the run ends the dialog shows the report: "Made Castle (Bedrock 1.26.60): Java 26.3 to Bedrock 1.26.60. Your world was backed up first.", with **Open the new world's folder** (or **Show the .mcworld file**) and **Open the report**. Then, for each dimension and the whole world, the counts before and after (chunks, blocks, biomes, block entities, things), and the lines in groups:

- **The same block under Bedrock's name**: blocks the editions spell differently, which is not a loss.
- **Became another block**: the blocks MCSuperMods replaced, and blocks the other edition keeps as one where Java has several.
- **Left out**: the mobs and other things by kind with their counts, the players who did not come along, and the rest of what will not come along.
- **Good to know**: redstone, structures, map zoom, data packs and 26.4's biomes, when they apply.

The report is also saved as `MSM conversion report.txt`: inside the new world's folder, or beside the `.mcworld` file. If you converted into a Minecraft folder's worlds, the report shows a map of the new world from above.

A world of more than about 100,000 chunks (about 1 GB) is compared over 100,000 chunks spread across it, and the report says so; chunk, thing, player and map counts always cover the whole world.

If a run did not finish, the report says why in a sentence and keeps the converter's last lines under **What the converter said last** (for example when the computer ran out of memory for it). No half-made world is left behind.

## What converts

Carried, in every direction:

- the land: every finished chunk with its blocks, their states, biomes and block entities (chests and what is in them, signs, banners, command blocks with their text, and so on);
- the world's settings: its name, seed and kind of land, the world spawn, game mode, difficulty, time, weather, the world border and the game rules both editions have;
- paintings and item frames (in Bedrock, frames are blocks);
- one player, with their place, rotation, dimension, game mode, inventory, armour and off hand;
- maps' pictures.

**Mobs are left behind.** Animals, monsters, villagers and their trades, pets, armour stands, minecarts, boats, displays and dropped items do not come along in any run through the converter, **also when a Java world goes back to an older Java version**. Only a Java world going forward (to a newer Java version, by the game's own upgrade) keeps them. The panel before the run gives the count.

Going forward from an older Java version to your Java version is Minecraft's own upgrade, not the converter, so it keeps everything the game keeps. Going from 26.3 to 26.4 works the same way.

## Java 26.4

The converter knows Java up to 26.3. MCSuperMods still converts 26.4 worlds, through 26.3, and says what that costs before the run:

- **From a 26.4 world**, MCSuperMods leaves out of its copy the chunks the game had not finished, so they do not come out as holes. The 25 blocks that 26.3 does not have become named stand-ins, listed under **Blocks it replaces**. Biome borders come out approximate.
- **To 26.4**, the converter writes a 26.3 world and Minecraft 26.4's own server opens it once. When the game later loads each chunk it works its biomes out again from the world's seed, so a Bedrock or edited world's biomes are not kept (grass and water colours, weather and which mobs spawn may change). For a Java world going forward this is what the game does anyway.

## Chunker, the converter

The conversion itself is done by [Chunker](https://github.com/HiveGamesOSS/Chunker), a free converter made by Hive Games under the MIT licence; MCSuperMods runs version 1.21.0 and adds the copy, the backup, the counts, the report, the player and the mapping of blocks it does not know. Chunker's README states that it receives funding from Mojang Studios.

Chunker is not part of MCSuperMods' download. The first time you convert a world, MCSuperMods downloads it once from its GitHub release (about 32 MB), checks it against the fingerprint it expects, and keeps it in its own folder (`.msm` in your user folder) for next time; a file that does not match is never run. It runs on your computer only, with Java 17 or newer: MCSuperMods uses the Java of your launchers (Prism Launcher, the official launcher) or the one on your computer, and says so if it finds none. Its name, version, licence and copyright are at the bottom of the dialog. Nothing about your world is sent anywhere.

## Backups

Every conversion backs the world up first, whatever Settings says, as a zip in MCSuperMods' backups (**Settings → World backups**, where **Restore** puts it back beside the world; see [World backups](playing-and-testing.md#world-backups)). A `.mcworld` file is only read, so it is not backed up. A world Minecraft has open is refused: close it in the game, or quit the game, and try again.

## A building for Bedrock

To take one building rather than a whole world to Bedrock, use [Copy a building](copy-a-building.md): add the building to your mod, then **Export this building…**, **Bedrock structure (.mcstructure)**. In Bedrock, put the file in the world's `structures` folder (or a behaviour pack's), and load it with a structure block or `/structure load`. A `.mcstructure` from Bedrock comes into your mod the same way, through **Copy a building…**, **From a file**. It covers the blocks Java has; a state only Bedrock has becomes the block's default state or the nearest block, and is named.

A converted world carries blocks, not your mod. To take your mod's own blocks, items, recipes, mobs and functions to Bedrock, use [Export for Bedrock](export-for-bedrock.md): it makes an add-on of your mod with the same block and item names this page's converter uses, and says what stays on Java.

## Limits

- **Mobs and other things** but paintings and item frames are not carried, in any run through the converter, a Java world going back a version included. Only a Java world going forward keeps them (WL2).
- **One player** comes along: the single-player player, or the one you choose on a server's world. Other players' inventories are left out (WL11).
- **The player** keeps their place, inventory, armour and off hand; not the ender chest, spawn point, experience, effects, health or hunger (WL12).
- **Maps** keep their picture, not the marks of frames on them; a filled map held in the inventory loses its picture. A map that went to Bedrock comes back at the widest zoom, so it draws again at that zoom as you walk unless it is locked; between Java versions a map keeps its zoom (WL13).
- **Inside blocks**: bees in hives, a vault's key, a spawner's list of mobs, a loaded crossbow's arrow, a loot table's seed and a furnace's stored experience are lost (WL14).
- **Data packs, scoreboards**, boss bars, advancements, statistics and forceloaded chunks are not carried; data packs are copied on a Java to Java run, and an older game may refuse a newer pack. A game made with MCSuperMods' games is not a game any more after a conversion (WL15).
- **Game rules**: only the 22 that both editions have come along (WL16).
- **Blocks one edition lacks** become the nearest block the other has, and are named; a block's state may be simplified (WL1).
- **Structures** (where villages, strongholds and other buildings are, so their mobs and loot keep coming) are forgotten: the buildings are there as blocks (WL3).
- **Redstone** works differently between the editions (quasi-connectivity is Java's only, timings and pistons differ), so a contraption may not work after a conversion; the report says so when the world has redstone (WL4).
- **Mods and packs**: blocks from a mod MCSuperMods does not know become one stand-in block and their items one stand-in item, named in the report (WL20); mods' own data, behaviour packs and command blocks' commands are not translated (command blocks keep their text) (WL5). Resource and behaviour packs (`.mcpack`) are not converted (WL10).
- **Old worlds**: worlds older than Java 1.8.8 or Bedrock 1.12.0 are not read (WL6).
- **Bedrock worlds** are written by the converter and checked by MCSuperMods' own reader; they are opened in a real Bedrock only on your device (WL7).
- **Realms**, marketplace and encrypted worlds are not read (WL8).
- **26.4**: a 26.4 world is read as 26.3; its 25 newer blocks become named stand-ins and its biome borders are approximate (WL9, WL17). To 26.4, the game works every biome out again from the world's seed (WL18).
- **Five biomes** (End barrens, End highlands, End midlands, small End islands and the void) have no Bedrock biome and come back as plains (WL19).
- **`.mcstructure`** covers the blocks Java has (WL21).

## Where next

- [Checking Convert a world](convert-a-world-check.md): the steps to try on your own computer and devices.
- [Copy a building](copy-a-building.md): one building, to Bedrock or from it.
- [Export for Bedrock](export-for-bedrock.md): your mod as a Bedrock add-on.
- [Playing and testing](playing-and-testing.md#world-backups): World backups and Restore.
