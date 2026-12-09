# Checking Convert a world

Every part of [Convert a world](convert-a-world.md) has been tested against worlds made by the tests, worlds made by Minecraft's own Java server, and the converter itself, both ways and back. What no test here can do is open a world in a real Bedrock: there is no Bedrock server in the tests, and Bedrock runs on your devices. A few other things only show on your own computer too. This page lists them. Each step says what to do and what you should see. If you see something else, note the step number and what was on the screen (a screenshot helps) and tell the developer.

The Bedrock checks use **Bedrock on Windows** and **Bedrock on a phone** (Android or iPhone), each through a `.mcworld` file MCSuperMods packed. Consoles are not part of the check.

Use worlds you made for this, or copies of favourite ones. MCSuperMods backs a world up and never changes it, but a throwaway world is kinder. Leave every **More options** closed unless a step says otherwise. The first conversion downloads the converter (about 32 MB), so be online for it.

## 1. The Windows folders are found

On a Windows computer with Minecraft Bedrock installed (and, if you have it, Bedrock Preview):

1. Open **Convert a world** (Home's tile, or **File**, **Convert a world…**).
2. Open the **From** list.

You should see your Bedrock worlds by name in their own group, beside your Java worlds. Write down whether the worlds of Bedrock Preview are there too, and whether any world you know is missing (and where it is on disk, if you know).

3. Choose a Java world and **Bedrock 1.26.60** under **To**, then open **Where**.

You should see Bedrock's worlds as a place to put the new world, besides **A folder I choose…** and **A .mcworld file…**.

## 2. A converted world in Bedrock on Windows

1. Make a small Java world for this in Minecraft Java: build a house with a chest of items, a sign with words on it, a painting, an item frame with an item, a few torches and some redstone (a lever on a lamp). Hold a filled map in your hand and note what you carry. Quit the game.
2. In MCSuperMods, **Convert a world**: **From** that world, **To** Bedrock 1.26.60, **Where** **A .mcworld file…** Read **What will not come along**, press **Convert**, and wait for the report.
3. Double-click the `.mcworld` file (or open Bedrock and import it).

You should see the world in Bedrock's list with the name the dialog gave it. Open it and check:

- the house is where you built it, with the chest's items, the sign's words, the painting and the item frame;
- you stand where you stood, with your inventory, armour and off hand (not the ender chest, experience or effects);
- the lever turns the lamp on;
- the grass and water colours look like the Java world's.

Write down anything missing or wrong, and whether Bedrock said anything when it opened the world.

## 3. The same world on a phone

1. Send the same `.mcworld` file to your phone (by e-mail, a cloud drive or a cable) and open it with Minecraft.

You should see the same world as in step 2, imported into Bedrock's list. Open it and check the same things. Write down the phone and its system.

## 4. A world last played in Bedrock, to Java

1. In Bedrock on Windows (or on the phone, then **Export** it as a `.mcworld`), make a world, play in it for a few minutes: build something, fill a chest, walk a few hundred blocks so more land is made. Close the world.
2. In MCSuperMods, **Convert a world**: **From** that world (or **Choose a .mcworld file…**), **To** Java 26.3, **Where** your Minecraft folder's worlds, **Convert**.

You should see a report with counts on both sides that look right (the chunks the same, the chest counted under block entities). Then open the new world in Minecraft Java and check the build, the chest and that you stand where you stood in Bedrock.

## 5. The player and a carried map, back in Java

1. Convert the world from step 2 back to Java: **From** the `.mcworld` (**Choose a .mcworld file…**) or the world in Bedrock's folder, **To** Java 26.3, **Where** your Minecraft folder's worlds.
2. Open the new world in Minecraft Java, in single-player.

You should see yourself where you stood, **with your inventory**. Write down whether you have it: this is the main thing the developer needs, since the converter keeps the player under a player file the game may or may not give to whoever opens the world.

3. Hold the map you carried and walk.

Write down whether the map shows its picture, and whether it redraws at another zoom as you walk (its zoom is not carried; a map in a frame or one you made in Bedrock may differ).

## 6. A building file loaded in Bedrock

1. In MCSuperMods, open a building in the Building Studio (make one with [Copy a building](copy-a-building.md) if you have none), then **Export this building…**, **Bedrock structure (.mcstructure)**.
2. In Bedrock on Windows, copy the file into a world's `structures` folder (create it beside `db` if it is not there). Open the world with cheats on, place a structure block, set it to **Load**, type the file's name (without `.mcstructure`) and load it. (`/structure load <name> ~ ~ ~` does the same.)

You should see the building whole and the right way round, with banners and beds in their colours, chests' pairs joined and flower pots with their plants. Write down any block that looks wrong.

## 7. A 26.4 world, back to 26.3 and to Bedrock

You need a world made or opened in Minecraft 26.4-snapshot-7.

1. **Convert a world**: **From** that world, **To** Java 26.3, **Convert**. Read the lines about 26.4 in **What will not come along** and **Blocks it replaces** first.
2. Open the new world in Minecraft 26.3.

You should see the land as it was, with 26.4's newer blocks replaced by the blocks the report names. Look at a biome border (a desert beside a plain, or a river): write down whether it looks right or ragged.

3. Convert the same 26.4 world to **Bedrock 1.26.60** and open it in Bedrock on Windows.

Write down what the biomes look like: grass and water colours near borders, and whether any place has the wrong biome.

## 8. A Java world from an older version, forward

You need a world last played in an older Java version (1.12, 1.16 or 1.20, for example; an old backup or a world from a friend).

1. **Convert a world**: **From** that world. Under **To**, choose Java 26.3 (it says Minecraft's own server opens the world once), accept the Minecraft EULA when asked, and **Convert**.
2. Open the new world in Minecraft 26.3.

You should see the world as it was, **with its mobs, villagers and pets** (going forward is the game's own upgrade and keeps them). Write down how long it took and the world's size.

## What to send

For each step: the step number, what you saw, and for steps 2 to 5 and 7 the report (**Open the report**, or `MSM conversion report.txt` beside the new world). For step 1 the paths of any worlds that were not found.
