# Paper servers

Many game servers run Paper, and their players have no mods at all. A game made in the [Game and map Studio](game-studio.md) already plays there as a data pack. MCSuperMods can also turn it into one Paper plugin file, which carries the data pack and adds what a data pack cannot do: a real timed ban, blocks that cannot be broken, chest menus players click, no death screen and the world put back after each round.

## What works where

| Where | What it carries |
|---|---|
| Any server, as a data pack | A game made of the Game tab's own pieces: rounds, scores, teams, timers, kits, shops as dialogs, functions, advancements, loot and recipes. **Export as a data pack** on Test and share ([Test and share](game-studio.md#test-and-share)). |
| A Paper server, as a plugin | All of the above, your mod's commands as real server commands, and the five Paper settings below. Players need no mods. |
| MSM's mod on Fabric | Everything, including blocks, items and mobs of your own, fluids, particles, vehicles, keys, the screen, scripts and Rules. Players need your mod and Fabric. |

## Export as a Paper plugin

Find it in three places:

- **More > Export > Paper server plugin (.jar)…** in the toolbar;
- the palette (Ctrl+K) and search: type "paper plugin", "server plugin", "paper" or "spigot" and choose **Export as a Paper plugin…**;
- the row **Export as a Paper plugin** on the Game and map Studio's **Test and share** tab, which says "Works on Paper servers." or the first reason it does not.

It opens the card **What your server gets** before anything is written. The card follows your edits while it is open:

- **Commands**: the commands players can type, and who may use each one.
- **What the plugin does beyond the data pack**: the Paper settings that will act, one line each.
- **What stays as the data pack does it**: rounds, scores, teams and timers, and how many data pack files the plugin carries.
- **Good to know**: the sentences below about Rules, resource pack files and plain arguments.
- **Why this mod cannot be a Paper plugin yet**: what only MSM's Fabric mod can carry, each thing by its name, when there is any.

Press **Export…** and choose where to save the file. It is named `<mod id>-<version>-paper.jar`. Put this file in your server's `plugins` folder, then start the server again.

A Paper plugin is never made with something quietly left out: a mod with things only the Fabric mod can carry is refused with the list, and you choose what to take out.

### What is refused

- Blocks, items and mobs of a mod's own refuse the export, and so do fluids, particles, vehicles, keys, things on the screen and scripts. Take them out of the mod, or share it as a Fabric mod instead.
- A command that starts an event or runs a script. Make it run commands instead.
- A data pack file that uses something only MSM's mod adds, such as a block or item of your own.

### What exports with a sentence

- **Rules** do not run on a Paper server yet. The game plays from its data pack, but nothing acts on its Rules until a later version of MCSuperMods. Until then a game for Paper is made of the Game tab's own pieces.
- **Resource pack files** (pictures, sounds and words) are left out of the plugin: a plugin cannot carry them. Export the resource pack too and set it as your server's resource pack.
- **Plain arguments.** For 11 kinds of words after a command (objectives, score holders, teams, slots, NBT, biomes, structures, loot tables, advancements and recipes among them), the player's Minecraft shows plain text with no suggestions; the server checks them when the command runs.

## The five Paper settings

Each setting is off until you turn it on, sits under **More options** of its section in the Game Studio under the heading **On a Paper server**, and says "Only on a Paper server with this game's plugin." Without the plugin the game plays as it always did.

| Setting | Where | What it does |
|---|---|---|
| **Keep blocks safe** | Players and rounds | Players break and place blocks only where the game allows it. Blocks placed this round may be broken again, a team does not break its own bed and a plot is its builder's. Without the plugin, the game keeps blocks safe with adventure mode and the tools it gives. |
| **No death screen** | Players and rounds | A player who dies in a round goes straight on, with no death screen to click through, and comes back at their respawn point. |
| **A fresh world each round** | Players and rounds | Puts the game's world back in place at a round's end: blocks the round changed, chests and things left lying about. It does not make a new world. |
| **Ban for real time** | When someone has no hearts left | A player kept out is banned from the server for that long, counted in real time, even while the server is off. Offered when players are kept out when they have no hearts left. |
| **A chest menu** | Shops (each shop) and Choosing a kit | Players click items in a chest menu in place of the buttons the game shows. A trader has its own trading screen, so it has no chest menu: show the shop as a menu to use one. |

**A fresh world each round** is not offered with islands players own, with a round that keeps some of its changes, or with a main lobby; the box says why in its place.

## A Paper server on this computer

**Play with friends** ([Instances and servers](instances.md#play-with-friends)) can start a Paper server for your game, so you and your friends join it without any mods. It offers the choice **Fabric server** or **Paper server** only for a game that exports as a Paper plugin, on a Minecraft that has Paper.

1. Choose **Paper server** and press **Make the Paper server**. The card says "MCSuperMods will download the Paper server from papermc.io. Paper then downloads Minecraft's server from Mojang."
2. Accept the Minecraft EULA, as for any server.
3. Press **Start the server**.

What is downloaded, once, on the first start, and only after you accept the EULA:

- Paper 26.3, build 273, from papermc.io: about 55 MB. MCSuperMods checks the file against the checksum it knows before it starts it, and refuses a file that differs.
- Minecraft's server jar, from Mojang, through Paper's own launcher.

Both are kept in MCSuperMods' download cache, about 220 MB in all, so a second start downloads nothing. MCSuperMods always uses the same Paper build; it never updates it by itself.

Good to know:

- The Paper server has its own folder, ending in `-paper`, named **MCSuperMods Paper Server** with your mod's namespace and Minecraft version, so the mod keeps its Fabric server too. Your game is in its `plugins` folder and there is no `mods` folder.
- Paper's own statistics service (bStats) is off by default. If you turn it on yourself in the server's `plugins/bStats/config.yml`, MCSuperMods keeps your choice.
- **Join** opens Minecraft without mods and joins your server. It uses the Plain instance, which **Play without mods** makes: press **Play without mods** once first ([Playing and testing](playing-and-testing.md#play-without-mods)).
- **Restart the server** builds the plugin again, so changes to your game reach the server.
- Under **More options** the details name the server software (**Paper, build 273**) and the plugin file.

## Versions

PaperMC makes Paper only for released Minecraft versions, never for test versions (snapshots). MCSuperMods has Paper for 26.3; the 26.4 test version has none yet, so a mod on it cannot be a Paper plugin and the card says why. When 26.4 is released and PaperMC has a build for it, a later MCSuperMods adds it ([Moving to a newer Minecraft](targets.md)).

## Limits

| What | In plain words |
|---|---|
| What a plugin carries | Games, commands and data. Blocks, items and mobs of a mod's own need MSM's mod on Fabric. |
| Which servers | Paper and the servers built on it. Not Spigot and not Folia. |
| A World Type of your own | Never start a world made from the plugin's World Type without the plugin: its land turns to plains for good, even after the plugin is put back. |
| Versions | Paper exists only for released Minecraft versions, not snapshots. |
| Command names | A command whose name another plugin also uses may be taken by that plugin. The form `<mod id>:<command>` always works. |
| Plain arguments | 11 kinds of words after a command appear as plain text in the player's Minecraft; the server checks them when the command runs. |
| Rules | Rules run with MSM's mod; on Paper they come in a later version. |
| Resource packs | A plugin cannot carry a resource pack: export it too and set it as the server's. |
| A fresh world each round | Not offered with islands players own, kept changes or a main lobby. Mobs killed in a round are not brought back, and mobs that appeared during it are removed. |
| A ban for real time | It outlasts the plugin: a player banned by it stays banned until the time is up or an operator pardons them. |
