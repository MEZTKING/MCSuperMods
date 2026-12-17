# Older versions of Minecraft

Besides the newest releases, MCSuperMods knows one older version of Minecraft: **Minecraft 1.21.11**, the last release of the 1.21 line (December 2025). An older version is there for players and servers that have not moved on yet: you can make a mod for it, move a mod down to it and back up again, and play it. It has fewer of MCSuperMods' features than 26.3 and 26.4, and MCSuperMods says which wherever you choose it.

This page says what an older version is, what 1.21.11 has and lacks, how a mod moves between 1.21.11 and 26.x and what "cannot come" means, and how to play it. For the newer versions and moving up, see [Moving to a newer Minecraft](targets.md).

## What an older version is

An older version is a Minecraft release from before the versions MCSuperMods follows week by week. It is never chosen for you: new mods start on the newest release (26.4), and a mod on 26.x is never told about 1.21.11. Wherever a version is listed, the older one comes last as "Minecraft 1.21.11 (older version)", and the status bar of a mod made for it says "For Minecraft 1.21.11 (older version)".

MCSuperMods loads an older version only when you choose it, so the app starts as fast as before. While it loads, the version picker says "Loading Minecraft 1.21.11 (older version)…". If it cannot be loaded, it says so and goes back to the version you had: "Minecraft 1.21.11 (older version) could not be loaded: <reason>. Choose another version." Opening a mod made for 1.21.11 loads it first, and a failure says what could not happen, for example "Minecraft 1.21.11 (older version) could not be loaded, so this project cannot open: <reason>."

Everything you make is kept in today's formats inside your mod. MCSuperMods writes the files Minecraft 1.21.11 reads only when it exports or plays the mod, and reads them back the same way when the mod moves up again.

## Start on Minecraft 1.21.11

Choose **New project from starter…** and pick **Minecraft 1.21.11 (older version)** in the **Minecraft version** select (on the last step of a starter with the **Wizard** badge). Under it, one line names each thing 1.21.11 does not have, in the form "<thing>: not on this older version":

- "Paper server plugins: not on this older version"
- "Export as a Java project: not on this older version"
- "GeckoLib models: not on this older version"
- "Export for Bedrock: not on this older version"
- "Try it's measured blocks and redstone: not on this older version"
- "Put a building in my world: not on this older version"
- "The World designer: not on this older version"

A starter that 1.21.11 cannot make says "“<starter>” cannot be made for Minecraft 1.21.11 (older version). Choose another version." The library shows only what the version can take: the **Make a world** flows and their examples need the World designer, and the traders' and village jobs' templates need trades made as data, so they are not offered on 1.21.11. **New mod…** makes a blank mod on the newest release; move it down afterwards if you want it on 1.21.11.

## What Minecraft 1.21.11 has

- **Data packs and resource packs**, with the data pack format 94.1 and the resource pack format 75.0 written for you. MCSuperMods writes the folder names and file formats 1.21.11 reads (its loot tables, recipes, item components, world generation and the rest), and a data pack exported for it loads on a 1.21.11 server with no error.
- **Fabric mods**: blocks, items, mobs drawn by MCSuperMods' own renderer, potions, scripts and Rules, on Fabric Loader 0.20.1 and Fabric API 0.141.7+1.21.11. **Export as a mod…**, **Play** and **Test in Minecraft** work as on 26.x.
- **NeoForge mods** on NeoForge 21.11.48: **Which mod loader is it for?** offers **NeoForge** and **Both** on 1.21.11 as on 26.x ([NeoForge mods](neoforge.md)). A water- or lava-like fluid of yours is drawn with Minecraft's water or lava pictures there on NeoForge; a fluid that is neither keeps its own.
- **Play without mods**, for a mod made of packs only.
- **Games and maps**: every game type, with the advancements and conditions 1.21.11 reads.
- **Try it** shows the mod's blocks, items and mobs, with one line: "Minecraft 1.21.11 is an older version: Try it shows its blocks, items and mobs, but not the block shapes, light and redstone it measures on the newer versions."

## What Minecraft 1.21.11 has not got

| What | What MCSuperMods does on 1.21.11 |
|---|---|
| Paper server plugins | **Export as a Paper plugin…** says "Minecraft 1.21.11 is an older version, and MCSuperMods makes Paper server plugins only for newer ones: move your mod to Minecraft 26.3 with File, Move to another Minecraft version… to make one." |
| Export as a Java project | The export says "Minecraft 1.21.11 is an older version, and MCSuperMods makes Java projects only for newer ones: move your mod to Minecraft 26.4 with File, Move to another Minecraft version… to export one." |
| GeckoLib models | A mob set to **Automatic** is drawn by MCSuperMods' built-in renderer; a mob set to **GeckoLib only** cannot be exported. |
| Export for Bedrock | Move the mod to 26.3 or 26.4 to make a Bedrock add-on of it ([Export for Bedrock](export-for-bedrock.md)). |
| Try it's measured blocks and redstone | Try it shows blocks, items and mobs without the measured shapes, light and redstone. |
| Put a building in my world | Putting a copied building straight into a world needs facts measured on a 26.x game; move the mod to 26.x for it ([Put it in my world](copy-a-building.md#put-it-in-my-world)). |
| The World designer | Not on 1.21.11, nor the **Make a world** flows built on it; the world generation Studios work as on 26.x. |
| Villager trades made as data | Traders and village jobs keep their trades in your mod, but they are left out: "Minecraft 1.21.11 has no trades made as data: they are new in a later version, so this mob's trades are left out of the mod. Move your mod to a newer Minecraft with File, Move to another Minecraft version… to use them." |
| Brewing recipes as data | A potion is in the mod, but no brewing stand makes it: "This potion cannot be brewed on Minecraft 1.21.11, an older version that brews only its own potions: it is in the mod, but no brewing stand makes it." |
| Newer kinds of files | Dispense behaviours, trade sets, the sets of cat, pig, cow and chicken sounds, world clocks, pot patterns made as data, block transformers, sulfur cubes, number providers made as data, and block state providers and surface rules as files of their own are new in a later version. Each says "Minecraft 1.21.11 has no <what>: they are new in a later version, so this one is left out of the mod. Move your mod to a newer Minecraft with File, Move to another Minecraft version… to use it.", and its Studio says "Minecraft 1.21.11 does not have this: it is new in a later version, so it has no settings here and is left out of the mod." |

**Measured only on the newer versions.** Some of what MCSuperMods knows about 26.3 and 26.4 was measured in the game itself, and has not been measured on 1.21.11 yet. Your mod still works there; only these checks and helps are missing:

- **Key names for key binds.** Your key binds work, but MCSuperMods has not read 1.21.11's key names, so it does not check that a key is one the game knows or one Minecraft already uses, and Try it does not name the keys.
- **Putting a building in a world.** **Put it in my world** needs facts measured on a 26.x game (above).
- **Game rules' values on a new world.** Try it and [Will it slow the game?](performance.md) do not know each game rule's starting value, so the game's limits on commands and changed blocks are not counted there.
- **Convert a world to 1.21.11.** [Convert a world](convert-a-world.md) makes a 1.21.11 world only as one of the older Java versions under **More options**, through the converter, so mobs are left behind; a mod on 1.21.11 cannot be the version a world is made for.
- **The client side's limits.** Screens of your own, block displays, held items and particle emitters are made, but not checked against the limits measured in a 26.x game (such as how many items a display shows), and Try it draws them without those limits.
- **Compost chances.** An item's compost chance is left out on 1.21.11, with the warning below: composting is the game's code there, not data.
- **Stem and plant soils.** 1.21.11 has no block tags for the soils stems and plants grow on (a soil is the game's code), so a plant of yours that grows like bamboo, cave vines, dripleaf or a stem does not join them, and a cocoa-like pod grows on jungle logs.
- **Minecraft's own trade sets.** 1.21.11 has no trade sets at all, so a trader's levels are left out with its trades (the table above).

Move your mod to 26.3 or 26.4 for any of these.

A setting inside a file that 1.21.11 does not know is left out of that file with a warning, and the rest of the file comes: "<setting> is not on this older version of Minecraft (1.21.11), so it is left out." A part that cannot be written the 1.21.11 way at all is left out of the mod with an error: "<part> is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod." Both are in Things to fix with **Show me**.

## Down to 1.21.11 and back up

**File → Move to another Minecraft version…** lists "Minecraft 1.21.11 (older version)" last. Choose it, and MCSuperMods tries the move on a copy of your mod first, as for a newer version ([The report](targets.md#the-report)). Before the report, the dialog shows **What cannot come to Minecraft 1.21.11 (n)**: each part of your mod the older version has not got, the parts that cannot come at all first, each with **Show me**. "Minecraft 1.21.11 is an older version that has not got these parts of your mod. They stay in your mod but are left out of what you export and play; moving back to a newer version puts them back." The summary starts "3 parts of your mod cannot come to Minecraft 1.21.11." (or "1 part …").

### What cannot come

**Cannot come** never deletes anything: the part stays in your mod as it was, and only the files written for 1.21.11 leave it out. **Move my mod** moves it as one step, and **Undo** (Ctrl+Z) moves it back.

### An older version of your mod

To keep your mod on 26.4 and also give players on 1.21.11 an older version of it, save a point first (**Save a point…**, [Project history](project-history.md)), take the mod down to 1.21.11 as above, export it, then press **Undo** to bring it back up. Or copy the mod's folder and take the copy down, so each version stays a mod of its own. To go back to an earlier state of your mod on the same Minecraft, use [History](project-history.md) instead.

### Back up to 26.x

A mod on 1.21.11 is told when a newer version is ready, as any mod is ([When a newer Minecraft is ready](targets.md#when-a-newer-minecraft-is-ready)). Moving up reads the mod's files the 1.21.11 way and writes them the 26.x way, through 26.3; whatever was left out on 1.21.11 comes back.

The move reads what changed between the versions from MCSuperMods' own records first. If it cannot, the dialog says so in place of the report, for example "MCSuperMods could not read what changed between Minecraft 1.21.11 and 26.4: <reason>".

## Play on Minecraft 1.21.11 with Java 21

Minecraft 1.21.11 runs on **Java 21** (26.x needs Java 25). **Play**, **Test in Minecraft** and **Play without mods** make an instance for 1.21.11 that asks for Java 21. Prism Launcher fetches it by itself; a launcher that does not download Java is told, for example "Minecraft 1.21.11 needs Java 21. MultiMC does not download it, so if the game does not start, choose a Java 21 in the instance's settings there." See [Instances and servers](instances.md).

A world opened in a newer Minecraft cannot go back to 1.21.11; your mod can. Keep a copy of a world before you open it in a newer version.

The design behind this is in [ADR 0158](https://github.com/MEZTKING/MCSuperMods/blob/main/docs/adr/0158-older-minecraft-versions.md) (older versions of Minecraft).
