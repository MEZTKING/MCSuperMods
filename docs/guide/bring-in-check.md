# Checking Bring in a pack or mod

Bringing in a pack or mod is checked by MCSuperMods' tests with packs and a mod MCSuperMods writes itself: the review, the new mod, the page **What this mod does**, an export that gives back every file, Modrinth's search against a stand-in, and an add-on over a made-up mod. What only you can check is how real packs and mods from Modrinth come in, and whether the game takes what MCSuperMods makes from them as the tests expect. This page lists those checks. Each step says what to do and what you should see. If you see something else, note the step number and what was on the screen (a screenshot helps) and tell the developer.

You need MCSuperMods with your Minecraft folder set up (Settings, **Game locations**), Play working ([Playing and testing](playing-and-testing.md)), and an internet connection for Modrinth. Use packs and mods you would play anyway; nothing you bring in leaves your computer.

## 1. A data pack from Modrinth

1. **File**, **Bring in a pack or mod…**, **Find online**, **Search online…**. Choose the chip **Data packs**, type a word such as "recipes" and press **Search**.
2. Pick a popular data pack whose licence line is an open licence, and press **Bring it in**.

You should see "Checked: this is the file Modrinth lists." and then the review: the pack's name, "Made for Minecraft …" and the version your mod comes in on, **What this pack is made of** with counts, and the licence in words. Write down anything listed under **Kept as is** with its reason, and any file the review counts as one MCSuperMods thinks is wrong.

3. Press **Bring it in**.

You should see your new mod open on **What this mod does**, with its recipes in sentences and its functions under **What runs when**.

## 2. Play it

1. Change one recipe the page lists (**Open**, then a number or an ingredient in the Recipe Studio).
2. **Play**. In the world, craft the recipe.

You should see your changed recipe in the game, and the pack's other recipes and functions working as they did in the pack itself.

## 3. A resource pack from your game

1. Put a resource pack you like in your game's `resourcepacks` folder (or use one that is there).
2. **File**, **Bring in a pack or mod…**, **From my game**, **Look in my game…**, and pick it.

You should see it listed under its instance or launcher, with its size. The review lists its pictures, sounds and words, and anything only OptiFine or another mod reads under **Kept as is** ("Read by OptiFine, not by Minecraft.").

3. Bring it in, change one block picture in it, and **Play**.

You should see your changed picture in the game, and the rest of the pack as it was.

## 4. A Fabric mod and an add-on

1. Bring in a Fabric mod for your Minecraft version, from Modrinth (**Mods**) or from a `mods` folder.

You should see **About this mod** with its name, version, authors and licence, **Its blocks, items and mobs**, and **Its code** with its Mixins in words and "What its code does is not shown: MSM does not read or decompile Java code."

2. Press **Change this mod**.

You should see your add-on open on its page, with **This changes <mod> itself** and the mod's files.

3. Search the mod's files for an item picture, press **Change this in <mod>**, then paint over the picture in your add-on.
4. **Play**.

You should see the mod in the game with your picture in place of its own, and the mod working as it did. Then **Put <mod>'s back** on the page and **Reload**: the mod's own picture is back.

## 5. What it registers

1. With the mod of step 4 open on its page, under **What it registers in the game**, press **Play to read them** (or Play once with it).
2. Come back to MCSuperMods.

You should see "Read from the game on …" and the mod's blocks with how hard they are to break, its items with how they stack, and its mobs with their size, matching what you see in the game.

## 6. A licence that asks before sharing

1. Bring in a pack whose licence line says **All rights reserved** or **No licence found**.
2. **File**, **Export**, **Export Fabric mod jar…** (or **Export as a map…**).

You should see "This mod holds files from <name> by <author> (<licence>)." and what the licence asks, and the export still works when you go on. In **Pack settings**, **Credit** names the pack, its authors, its version and the day you brought it in.

## 7. An older pack

1. Bring in a data pack made for an older Minecraft (1.20 or earlier).

You should see "Made for Minecraft 1.20.1" (or its version) in the review, and how many files may not work and are kept as they are.

2. Bring it in and **Play**.

Write down which of its parts work in the game and which do not.

## 8. A Modrinth modpack

1. Download a small Fabric modpack (`.mrpack`) for your Minecraft version from Modrinth in your browser, or use the chip **Modpacks** in **Find online**.
2. **File**, **Bring in a modpack…**, and choose the file.

You should see **What this modpack is made of**: the Minecraft and Fabric Loader it was made for, its mods under **Mods from Modrinth** with their licences, any **Files from other sites** with **Download them**, and **Kept as they are** with its settings files counted by side.

3. Press **Download them** if it is there, then **Bring it in** and choose an empty folder.
4. **Test modpack in Minecraft**.

You should see the modpack's own instance start with its mods, its settings files (for example its `config` files and `options.txt`) in place, and the game play as the modpack does in the Modrinth app. Then **Export modpack (.mrpack)…**, import that file into Prism Launcher and check that it starts the same.

## 9. Pictures from a Bedrock pack

1. Bring in a Bedrock resource pack (`.mcpack`) whose pictures change some of Minecraft's blocks or items, with **Choose a file…**.

You should see **What this Bedrock pack is made of** with **Pictures matched to Minecraft’s**, any **Pictures for your mod**, **Sounds**, **Words** and **Left out** with reasons.

2. **Bring it in**, then **Play**.

You should see Minecraft's blocks and items with the pack's pictures, as on Bedrock. Write down any picture that looks cut, turned or the wrong size, and any sound that does not play. If the pack's icon is a `.tga` file, open **Pack settings**: you should see it as your mod's pack picture.

## 10. A changed copy in your game

1. With the add-on of step 4 open on its page, under **A copy for my game**, press **Make a changed copy for my game**.

You should see "Your changed copy is ready: …", and **Save it as a file…** only if the mod's licence lets a changed copy be shared.

2. Press **Play with it**.

You should see the mod in the game with your picture inside it and nothing else changed.

3. Press **Put it in my game…**, choose one of your own Fabric instances and press **Put it in**, then start that instance from your launcher.

You should see the same picture, and in the instance's `mods` folder the changed copy, with the mod's own file in `mods/.msm-replaced/`. Close the game, press **Put the original back** and start it again: the mod's own picture is back.

4. If you can, repeat with a mod whose author signed it: the page says "This mod was signed by its author. Your changed copy is not." Write down whether the mod starts and works.
5. Press **Play with it** again, close the game, then press **Test in Minecraft**.

You should see the game start with the changed copy in its `mods` folder and not the mod's own file beside it. If the mod's own file is in that folder because you put it there, you should see "The mods folder holds …, the mod your add-on changes, so the changed copy cannot go in beside it." and nothing changed in the folder.

6. Press **Play**, open your test world, change the picture in your add-on again and press **Reload**.

You should see "You changed what your add-on changes in its mod. …" and the old picture still in the game. Press **Play** again: the new picture is in the game.
