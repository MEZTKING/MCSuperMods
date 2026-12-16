# Paper servers

Many game servers run Paper, and their players have no mods at all. A game made in the [Game and map Studio](game-studio.md) already plays there as a data pack. MCSuperMods can also turn it into one Paper plugin file, which carries the data pack and adds what a data pack cannot do: a real timed ban, blocks that cannot be broken, chest menus players click, no death screen and the world put back after each round.

## What works where

| Where | What it carries |
|---|---|
| Any server, as a data pack | A game made of the Game tab's own pieces: rounds, scores, teams, timers, kits, shops as dialogs, functions, advancements, loot and recipes. **Export as a data pack** on Test and share ([Test and share](game-studio.md#test-and-share)). |
| A Paper server, as a plugin | All of the above, your mod's commands as real server commands, your rules about players, the world, any block, item or mob, your commands and your games, scripts of your own that use only what a Paper server has, and the five Paper settings below. Players need no mods. |
| MSM's mod on Fabric | Everything, including blocks, items and mobs of your own, fluids, particles, vehicles, keys, the screen, every script and every rule. Players need your mod and Fabric. Rules play there as they always did. |

Rules made only of commands on a game's moments and on a player joining, dying, respawning or every few seconds also play from the data pack alone: on any server, in a Map, and on a Paper server even without the plugin ([Rules](rules.md#where-rules-run)).

## Export as a Paper plugin

Find it in three places:

- **More > Export > Paper server plugin (.jar)…** in the toolbar;
- the palette (Ctrl+K) and search: type "paper plugin", "server plugin", "paper" or "spigot" and choose **Export as a Paper plugin…**;
- the row **Export as a Paper plugin** on the Game and map Studio's **Test and share** tab, which says "Works on Paper servers.", the first reason it does not, or, when a rule is left out, "Works on Paper servers, but one rule is left out:" and the rule.

It opens the card **What your server gets** before anything is written. The card follows your edits while it is open:

- **Commands**: the commands players can type, and who may use each one.
- **What the plugin does beyond the data pack**: the Paper settings that will act, one line each.
- **Your rules**: every rule that is turned on, with what your server does with it ([Rules on a Paper server](#rules-on-a-paper-server)).
- **What stays as the data pack does it**: rounds, scores, teams and timers, and how many data pack files the plugin carries.
- **Good to know**: the sentences below about resource pack files and plain arguments.
- **Why this mod cannot be a Paper plugin yet**: what only MSM's Fabric mod can carry, each thing by its name, when there is any.

Press **Export…** and choose where to save the file. It is named `<mod id>-<version>-paper.jar`. Put this file in your server's `plugins` folder, then start the server again.

A Paper plugin is never made with something quietly left out: a mod with things only the Fabric mod can carry is refused with the list, and you choose what to take out. A rule that cannot run on a server is the one exception: it is left out with a warning, named on the card, and the plugin is still made.

### What is refused

- Blocks, items and mobs of a mod's own refuse the export, and so do fluids, particles, vehicles, keys and things on the screen. Take them out of the mod, or share it as a Fabric mod instead.
- A script of your own that uses something a Paper server does not have ([Your own scripts on Paper](#your-own-scripts-on-paper)).
- A command that runs a script, or whose event has an action a Paper server cannot do. A command whose event only does what a rule step on Paper can do goes in.
- A data pack file that uses something only MSM's mod adds, such as a block or item of your own.

### What exports with a sentence

- **Resource pack files** (pictures, sounds and words) are left out of the plugin: a plugin cannot carry them. Export the resource pack too and set it as your server's resource pack.
- **Plain arguments.** For 11 kinds of words after a command (objectives, score holders, teams, slots, NBT, biomes, structures, loot tables, advancements and recipes among them), the player's Minecraft shows plain text with no suggestions; the server checks them when the command runs.

## Rules on a Paper server

Your rules run on a Paper server. On a Fabric world nothing changes: rules play there as they always did. Each rule on the card's **Your rules** says what your server does with it:

- **Plays from the data pack, even without the plugin**: a rule made only of commands on one of your game's moments, or on a player joining, dying, respawning or every few seconds. It becomes a data pack function.
- **Runs on your server**: the plugin runs it, as its script or as its command's event. A plugin that runs a script also carries the script engine (Rhino, with its licence, MPL 2.0), which makes the file larger.
- **Left out on your server**, with the reason, such as "This rule needs MSM's Fabric mod." The export still goes ahead: the rule is in neither the data pack nor the plugin.

Above the list the card counts them, for example "2 rules run on your server: 1 from the data pack and 1 by the plugin. 1 rule is left out, named below." In the Rule book, **More options** > **What this becomes** says the same for each rule after "On a Paper server:" and "In a data pack or a Map:".

What is left out on a Paper server:

- rules about your own blocks, items, mobs, effects, keys and vehicles: the things themselves need MSM's mod;
- steps that show or hide something on the screen, play an animation, change how a mob looks, play a block's animation or light a portal;
- rules about your own statistics.

Rules about players, the world, any block, item or mob of Minecraft's, your commands and your games run.

Good to know:

- **Counters** kept by rules on a Paper server stay on that server; they are not the counters of a world played with MSM's mod.
- **Order.** In a rule fired by a function or a command, a step that acts through the server takes effect at once, and a step written as a command once the rule has finished, before the function goes on.
- **Chat.** A rule on a chat message runs as the message is sent and can stop it; the message waits about a tick.
- **Crafting** counts only the crafting grid and the crafting table, not the furnace, smithing table or stonecutter.
- **Explosions.** "Stop the explosion" and "Keep blocks safe" see only an explosion that would break a block: a gust of wind that breaks nothing is not seen.
- **Placing.** A rule about a block being placed happens once the new block is already in place.
- **A new export needs a restart.** A Paper server cannot reload a plugin: put the new file in and start the server again.

### The four player moments from the data pack

A player joining, dying, respawning or every few seconds, in a rule made only of commands, is watched by the data pack itself, so it acts at the start of the server tick after the moment (a twentieth of a second later). Also:

- "Every few seconds" comes on the same tick for every player, and also while a player looks at the death screen.
- Leaving the End is not a respawn.
- With immediate respawn on, the dying rule already sees the player at the respawn place.
- A player who dies and leaves before respawning is told about at their next joining.
- A server that stops without its players leaving first tells no joining for them when it starts again.

## Your own scripts on Paper

A script of your own goes into the plugin when everything it uses is something a Paper server has. The Script Studio says so under **More options**, after "On a Paper server:": "runs.", "checking…", or the reason, such as "The script my_mod:greeter uses Entity.setVariant, which needs MSM's Fabric mod." The card then says "Take that out of the script to make a Paper plugin." A script that asks for another script which cannot go is refused the same way ("uses another script").

**Copy as my own script** in the Rule book says what the copy costs: "A script of your own runs with MSM's Fabric mod, and on a Paper server only when it uses nothing but what a Paper server has: the script's More options say so. It never plays from a data pack or a Map, where rules made only of commands do."

Limits:

- The check reads the names your script writes. A name reached through a value of type `any` is not seen; on the server that script is then stopped, with a line in the server's log.
- A Paper server has the part of the Script API that rules need, not all of it: `msm.log.info` and some other members are outside it.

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

PaperMC makes Paper only for released Minecraft versions, never for test versions (snapshots), and MCSuperMods uses only its stable builds. MCSuperMods has Paper for 26.3. Minecraft 26.4 is released, but PaperMC has no stable Paper for it yet, so a mod on 26.4 cannot be a Paper plugin and the card says why: "Minecraft 26.4 does not have Paper server plugins yet: move your mod back to Minecraft 26.3 with File, Move to another Minecraft version… to make one." A later MCSuperMods adds Paper for 26.4 when PaperMC has a stable build ([Moving to a newer Minecraft](targets.md#minecraft-26-4)). The older version 1.21.11 has no Paper in MCSuperMods: "Minecraft 1.21.11 is an older version, and MCSuperMods makes Paper server plugins only for newer ones: move your mod to Minecraft 26.3 with File, Move to another Minecraft version… to make one." ([Older versions of Minecraft](older-versions.md)).

## Limits

| What | In plain words |
|---|---|
| What a plugin carries | Games, commands and data. Blocks, items and mobs of a mod's own need MSM's mod on Fabric. |
| Which servers | Paper and the servers built on it. Not Spigot and not Folia. |
| A World Type of your own | Never start a world made from the plugin's World Type without the plugin: its land turns to plains for good, even after the plugin is put back. |
| Versions | Paper exists only for released Minecraft versions, not snapshots. |
| Command names | A command whose name another plugin also uses may be taken by that plugin. The form `<mod id>:<command>` always works. |
| Plain arguments | 11 kinds of words after a command appear as plain text in the player's Minecraft; the server checks them when the command runs. |
| Rules about your own things | Rules about your own blocks, items, mobs, effects, keys and vehicles need MSM's mod on Fabric; on Paper, rules about players, the world, any block, item or mob, your commands and your games run. |
| Scripts you write yourself | They run on a Paper server only when they use what a Paper server has ([Your own scripts on Paper](#your-own-scripts-on-paper)). |
| Rules from the data pack alone | Rules made only of commands on a game's moments and on a player joining, dying, respawning or every few seconds also play from the data pack alone, in a Map and on any server. |
| Resource packs | A plugin cannot carry a resource pack: export it too and set it as the server's. |
| A fresh world each round | Not offered with islands players own, kept changes or a main lobby. Mobs killed in a round are not brought back, and mobs that appeared during it are removed. |
| A ban for real time | It outlasts the plugin: a player banned by it stays banned until the time is up or an operator pardons them. |
