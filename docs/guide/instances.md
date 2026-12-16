# Instances and servers

An **instance** is a launcher's own copy of Minecraft: one Minecraft version, one mod loader (or none), its own mods and its own worlds. Whenever you play, test or open something, MCSuperMods makes the instance it needs, or a server for playing with friends, with the right Minecraft version, mod loader and mods. It never changes your own instances.

This page says what MCSuperMods makes, when it asks first, and what it cannot do. Playing and Reload are on [Playing and testing](playing-and-testing.md).

## What MCSuperMods makes

| Name | What it is for | What is in it |
|---|---|---|
| **MCSuperMods Test (26.3)** | **Play**, **Play my game** and **Test in Minecraft** run your mod here. | Fabric, Fabric's mod library (Fabric API) and your mod. |
| **MCSuperMods Plain (26.3)** | **Play without mods** and maps without mods: your game as players without mods have it. | Minecraft and nothing else. |
| **MCSuperMods Pack** *name* **(26.3)** | **Test modpack in Minecraft**: one per modpack, so a modpack is tested on its own. | Fabric, Fabric's mod library, the modpack's mods. |
| **MCSuperMods Map** *name* **(26.3)** | **Open in my launcher** for a map that needs its mod. | Fabric, Fabric's mod library, your mod and the map's world. |
| **MCSuperMods Server** *namespace* **(26.3)** | **Play with friends**: a server on this computer. | Fabric, Fabric's mod library and your mod. |

The number is the Minecraft version; a mod for the other version (see [Moving to a newer Minecraft](targets.md)) gets its own instances beside these. When a name is already taken by a folder MCSuperMods did not make, the new one gets `-2`, `-3` and so on.

## Make an instance

When something needs an instance that is not there yet, MCSuperMods first shows a card with what it will make, before anything is written. Its heading says which one ("Make the test instance", "Make an instance without mods", "Make the modpack's instance", "Make the map's instance" or "Make a server"), then in plain words what goes in it, for example: "A Prism Launcher instance named MCSuperMods Plain (26.3), with Minecraft 26.3 and nothing else. Your other instances are not touched."

- **Make it and play** makes it and starts the game (**Make it and test** for a modpack, **Make the server** for a server). When the instance is there but out of date, the button says **Bring it up to date and play**.
- **Use one of mine instead…** lists your own instances, each with how ready it is ("Ready.", "Made for Minecraft 26.2, not 26.3.", "It has no mod loader, and your mod needs Fabric."). **Use this one** puts what is needed into the one you choose; nothing is made. Play's test world and a modpack's test always use their own instance, so their cards do not offer this.
- **Do this by itself next time**: MCSuperMods will make this kind of instance without asking.
- **Cancel** makes nothing.

While it works the card says "Making MCSuperMods Plain (26.3)…" and then "MCSuperMods Plain (26.3) is ready." Under **More options** the card shows the instance name, the Minecraft version, the mod loader, the Java version, the mod files, the resource packs and the world folder.

If you already had the test instance before this version, Play does not ask about it: it goes on as before.

## Test without mods

A game made only of data packs plays without any mods. **Play without mods** in the Play menu opens a copy of your game's world in **MCSuperMods Plain (26.3)**, which has Minecraft and nothing else, so you see it the way players without mods do. The copy is made again from your game world each time. See [Play without mods](playing-and-testing.md#play-without-mods).

## A modpack's own instance

**Test modpack in Minecraft** (File → Modpacks…) makes and uses **MCSuperMods Pack** *name* **(26.3)**, one instance per modpack, with the modpack's mods and Fabric's mod library. The test instance and its mods stay as they are. The first time, the card says what will be made. See [Modpacks](modpacks.md#test-modpack-in-minecraft).

## A map's own instance

After **Export as a map…**, the status line has **Open in my launcher**. A map that plays without mods opens in **MCSuperMods Plain (26.3)** on a copy of the world you exported; a map that needs its mod gets its own instance, **MCSuperMods Map** *name* **(26.3)**, with your mod and that world. See [Maps](maps.md#open-in-my-launcher).

## Play with friends

**Play with friends** in the Play menu starts a server on this computer that friends can join, with your mod in it.

1. The card says what will be made: "A server on this computer named MCSuperMods Server …, with …". It runs only while MCSuperMods is open. Press **Make the server**.
2. Minecraft servers only start once you have read and accepted the Minecraft End User Licence Agreement (EULA). Use **Read the Minecraft EULA**, then tick **I have read the Minecraft EULA and I accept it**. MCSuperMods never accepts it for you; it remembers your answer for this server. The card also says whether Java was found on this computer.
3. Press **Start the server**. The first start downloads Minecraft's server files, which takes a while.

The panel then shows the server's state (**Running**, **Stopped**, **Needs the Minecraft EULA**, **Port in use**, **Stopped with an error**) and has:

- **Copy the address for friends**: friends on the same network as you (the same Wi-Fi at home) join from Multiplayer, then Direct Connection, with that address.
- **Join**: opens Minecraft with your mod and joins your server. Press Play once first: Join uses the test instance.
- **Restart the server**: changes to your mod reach the server when it restarts. Reload does not work on a server.
- **Stop**.

Under **More options** are the server's name, ports, addresses, folder, Java and its log.

### A Paper server

For a game that exports as a Paper plugin, on a Minecraft that has Paper, the card offers two kinds of server: **Fabric server** (players need your mod and Fabric) and **Paper server** (players join without any mods). A Paper server has your game as a plugin and no mods; it has its own folder ending in `-paper`, so the mod keeps its Fabric server too. Before the first download the card says "MCSuperMods will download the Paper server from papermc.io. Paper then downloads Minecraft's server from Mojang." (about 220 MB in the download cache in all, once). Paper's statistics service, bStats, is off by default. **Join** opens Minecraft without mods through **MCSuperMods Plain**, which **Play without mods** makes: press **Play without mods** once first. The whole story is in [Paper servers](paper.md#a-paper-server-on-this-computer).

### A NeoForge server

For a mod made for NeoForge, the card offers **NeoForge server** (players need your mod and NeoForge); a mod made for NeoForge alone gets only that one. MCSuperMods downloads NeoForge's server installer once, checks it, and installs NeoForge's server files in the server's folder, which ends in `-neoforge`. A start that fails or takes over five minutes is stopped and said in words. **Join** opens the NeoForge test instance. More in [NeoForge mods](neoforge.md#a-neoforge-server).

Good to know:

- Your friends need the same mods as the server: your mod and Fabric. A modpack of your mod gives them both ([Modpacks](modpacks.md)).
- Friends outside your home network can only join if you set up your own router for it; MCSuperMods does not change your router.
- The server runs only while MCSuperMods is open. Closing MCSuperMods stops it. It is not hosting.
- A server needs Java. MCSuperMods looks for the Java your launcher already downloaded and never downloads one itself. With none, it says: start your test instance once in Prism Launcher, which downloads the Java the game needs, then try again.
- Only one server runs at a time. When another mod's server is running, the panel names it with Stop.

## Which launchers

Prism Launcher is found by itself and comes first: every kind of instance on this page is made there, and Play, Play my game and the test instance need it for now. The others:

### MultiMC and PolyMC

MultiMC and PolyMC instances are made only in a folder you added in Settings, Game locations, **Add MultiMC folder…**. With no Prism Launcher, **Play without mods** and **Open in my launcher** make their instances in the first MultiMC or PolyMC folder you added. **Test in Minecraft…** can also put your mod into their Fabric instances and start them. Whether MultiMC brings the Java that 26.3 needs, and how PolyMC opens a world, are still to be checked on Windows (verify at implementation); with PolyMC, choose the copied world yourself from the world list.

### CurseForge

A CurseForge profile is made by the CurseForge app itself: MCSuperMods cannot start that app or make a profile in it. **Test in Minecraft…** can put your mod into a CurseForge Fabric profile you already have; you start it from the CurseForge app. A CurseForge profile file made by MCSuperMods, for the app's Import, comes in a later version.

### The official launcher

MCSuperMods only installs into the official launcher's game folder (**Test in Minecraft…** and Install); it never makes a profile there, and you start the game yourself.

## Instances MSM made

Settings, Game locations, **Instances MSM made** lists every instance and server MCSuperMods made, with what each is for and where it lives. **Show in folder** opens it. **Remove** asks first ("Move … to the recycle bin? Its worlds and settings go with it.") and then moves it to the recycle bin with its worlds. Stop a server before removing it. Your own instances are never listed.

**Ask before making an instance** chooses when the card shows: **The first time for each kind** (the default), **Every time** or **Never**. **Ask again** brings the question back for the kinds made without asking.

## Your own instances are safe

MCSuperMods writes only inside the folders it made (each holds a small marker file `.msm-managed.json`) and, in your own instances, only the mod files it put there itself. A folder with the same name that MCSuperMods did not make is never touched. Minecraft, the mod loader and a server's own files are downloaded by your launcher and by Fabric's server launcher on your computer, never bundled with MCSuperMods.

## Limits

| What | In plain words |
|---|---|
| Launchers | Instances are made in Prism Launcher, and in MultiMC or PolyMC in a folder you added. CurseForge and the official launcher are install-only. |
| A local server | It runs on your own computer while MCSuperMods is open; it is not hosting. Friends outside your network need your own router set up. |
| A Paper server | Only for a game that exports as a Paper plugin, and only on a released Minecraft (26.3; 26.4 has no stable Paper yet). |
| Reload | Works in the single-player test world and your game's world only; a server needs **Restart the server**. |
| Worlds | A world is always made by the game. MCSuperMods copies worlds; it does not write them. |
| Snapshots | When a launcher does not offer a snapshot version, it says so when the game starts. |
