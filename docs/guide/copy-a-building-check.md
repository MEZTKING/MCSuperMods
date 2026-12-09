# Checking Copy a building

Every part of [Copy a building](copy-a-building.md) has been tested against files, worlds and a dedicated server made by the tests, and a scripted stand-in for the AI helper. A few things only you can see on your own computer: what a real AI model makes of real photos, whether Litematica and WorldEdit open what MCSuperMods writes, and whether Windows' lock on an open world is honoured. This page lists them. Each step says what to do and what you should see. If you see something else, note the step number and what was on the screen (a screenshot helps) and tell the developer.

Use a mod you do not mind changing and a world you made for this (a copy of a favourite world is fine; MCSuperMods backs a world up before it writes, but a throwaway world is kinder). Leave every **More options** closed unless a step says otherwise.

## 1. Three photos with your own key

You need the AI helper set up with your own key ([Checking the AI helper](ai-helper-check.md), step 1). Reading three photos costs a few cents.

1. Take or find three photos of one real building you know: a house, a church, a barn. One from the front, one from a corner, one from further away.
2. **File**, **Copy a building…**, **From photos**. Add the three photos and, in **What you know about it**, write what you know ("two floors, about 10 metres wide").
3. Press **Read my photos**.

You should see "The AI helper is reading your photos…", then the plan editor filled in, with "The helper says: …" and the building drawn beside it.

4. Write down, before changing anything: the number of parts, each part's **Shape**, **Wide**, **Deep**, **Floors**, **Roof**, **Wall colour** and **Roof colour**, and **Windows a side**.
5. Fix the plan until it looks like the building. Write down **which fields you changed and from what to what**. This is the main thing the developer needs: how close the helper came.
6. Press **Next: check it**, then **Add to project**.

You should see the building in My things with its pieces folded under it.

## 2. Litematica opens our `.litematic`

You need Litematica in a Minecraft instance.

1. Open the building from step 1 (or any building) in the Building Studio. Under **Export this building…** press **Litematica schematic (.litematic)** and choose a folder.
2. Copy the file into that instance's `schematics` folder, start the game and load the schematic in Litematica.

You should see the building whole and the right way round, every block in place, with the same size the Building Studio shows.

## 3. A Litematica file with an armour stand, drawn backwards

1. In the game with Litematica, build something small with an armour stand and a chest with items in it.
2. Make an area selection by putting the **second** corner first (drag from the far top corner to the near bottom one), so the region is drawn backwards, and save it as a schematic.
3. In MCSuperMods, **Copy a building…**, **From a file**, **Choose a file…** and pick that `.litematic`.

You should see the build the same way round as in the game, the armour stand in its place in the view's count, and no warning about the region. Add it, then put it into a world (step 6) and check the chest still holds its items and the armour stand stands where it stood.

## 4. WorldEdit opens our `.schem`

You need WorldEdit (or FAWE) in a Minecraft instance or on a server.

1. In the Building Studio, under **Export this building…**, press **WorldEdit schematic (.schem)** and choose a folder.
2. Copy the file into WorldEdit's `schematics` folder (`config/worldedit/schematics` on Fabric), then in the game: `//schem load <name>` and `//paste`.

You should see the building pasted whole and the right way round. Also try `//schem load` on a `.schem` saved by WorldEdit itself and bring it into MCSuperMods with **From a file**: it should come in with no blocks listed under **Blocks that change** unless the game version differs.

## 5. The lock on Windows, with the game open and closed

1. Start Minecraft (not through Play) and open the world you made for this.
2. In MCSuperMods, open a building, **Put it in my world…**, pick that world.

You should see that **Straight into the save** is not offered and **In the game** is chosen, with the sentence "MCSuperMods puts your mod’s data pack into the world and gives you the line to type. The game has it open: type /reload first."

3. Quit to the title screen in Minecraft (the world closes) and wait a few seconds; then pick the world again in the dialog.

You should see **Straight into the save** offered. Quit Minecraft entirely and pick it again: still offered.

4. Also try **From one of my worlds** with the world open in the game: the step should say "Minecraft has this world open: it is read as the game last saved it."

## 6. A building put into a world, both ways

**In the game:**

1. Press **Play** in MCSuperMods and wait until you are in the test world. Note where you stand.
2. Open a building, **Put it in my world…**, choose the test world and **Where I am standing now**, then **Put it in** with **In the game**.

You should see "Building at x y z: it appears in a moment." (or "Building at x y z: about N seconds." for a large one), and the building should appear in the game around that spot a moment later. If it does not, see "When placing in the game seems to do nothing" in [Put it in my world](copy-a-building.md#put-it-in-my-world).

3. In a world outside Play (cheats on), choose **In the game** again: copy the line it gives, type `/reload` in the game, then paste the line into chat. The building should appear.

**Straight into the save:**

4. Quit Minecraft. Choose the world, a spot on open ground and **Show what it replaces**: write down the count.
5. Choose **Straight into the save** and **Put it in**.

You should see "Put in: N blocks written. The world was backed up first as …".

6. Open the world in Minecraft and walk to the spot: the building should be there, lit properly (no black blocks), with grass and water around it as before. Quit Minecraft.
7. In MCSuperMods, **Take it back out**. Open the world again: the land should be as it was.

Tell the developer how long steps 2, 5 and 7 took for your building, and its size from the Building Studio.
