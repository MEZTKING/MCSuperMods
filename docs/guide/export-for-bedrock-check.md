# Checking Export for Bedrock

Every add-on MCSuperMods writes is checked by its tests without Bedrock: both packs' manifests, every file's folder and name, every picture, model, sound and word a file names, and every JSON file against a schema. What only Bedrock itself can show is whether the game takes the add-on as the tests expect: whether it imports, whether the blocks look and drop right, whether the mob walks. This page lists those checks. Each step says what to do and what you should see. If you see something else, note the step number and what was on the screen (a screenshot helps) and tell the developer.

You need Minecraft for Windows (Bedrock) 26.60 or newer, and MCSuperMods with the sample project `fixtures/sample-bedrock-addon` (open it with **File**, **Open project…**). Use a new world made for this check; Bedrock keeps an add-on's packs inside the world.

## 1. Export the sample and import it

1. With the sample open, **File**, **Export**, **Export for Bedrock…**.

You should see the list of what goes, what goes with changes and what is left out. Only one thing is left out: the function `java_only`, because Bedrock has no `/data` command.

2. Leave every **More options** closed (one `.mcaddon` file) and export to a folder of your choice.
3. Open the `.mcaddon` file (double-click it in File Explorer).

You should see Minecraft start and say that both packs were imported: **MSM Sample Bedrock Addon (behaviour)** and **MSM Sample Bedrock Addon (resources)**, each with the sample's icon. Write down if it says anything else, or if the icon is missing or stretched.

## 2. A world with both packs

1. **Play**, **Create New**, **Create New World**. Set the game mode to **Creative** and turn **Activate Cheats** on.
2. Under **Behaviour Packs**, activate the sample's behaviour pack. Minecraft should offer to activate its resource pack too; say yes. Check that the sample's resource pack is listed under **Resource Packs** as active.
3. Create the world.

You should see the world load with no message about a pack.

## 3. Each block, placed and broken

Open the creative menu and search for "ruby". For each of the seven blocks (Ruby Block, Ruby Log, Ruby Kiln, Ruby Slab, Ruby Flower, Ruby Table, Ruby Lamp):

1. Check it is in the menu with its own picture, not a pink and black square or a blank.
2. Place it, then switch to Survival (`/gamemode survival`), break it, and switch back (`/gamemode creative`).

You should see:

- **Ruby Block**: its picture changing colour in steps (the flipbook animating).
- **Ruby Log**: the end rings on the top and bottom; placed against the side of a block, it lies on its side.
- **Ruby Kiln**: its front facing you as you place it.
- **Ruby Slab**: half a block high. Two slabs do not join into a double slab (the report says so).
- **Ruby Flower**: two crossed pictures, like a flower, and it can be walked through.
- **Ruby Table**: a table top on legs, the right way up and turned as in MCSuperMods' preview. Walk into it: you should bump into the table, not a full block around it.
- **Ruby Lamp**: lighting up the ground around it at night (`/time set midnight`).
- Each one dropping itself when broken in Survival.

## 4. Each item with its icon

1. In the creative menu, find **Ruby**, **Ruby Sword** and **Ruby Apple**.

You should see each with its own picture, in the inventory and in your hand.

2. Hover over the Ruby Sword and write down the damage it shows. Switch to Survival and hit a mob with it: its durability bar should go down, and it should be offered at an enchanting table.
3. Switch to Survival, get a little hungry (`/effect @s hunger 10 50`) and eat a Ruby Apple.

You should see the hunger bar fill.

## 5. Crafting on Bedrock

1. In Survival, put nine Rubies in a crafting table, three by three.

You should see a Ruby Block offered. Also check the recipe book shows it once you hold a Ruby.

2. Put an Apple and a Ruby in the crafting grid in any places.

You should see a Ruby Apple offered.

3. Smelt Redstone Ore in a furnace.

You should see a Ruby come out.

## 6. The mob

1. In the creative menu, find the **Moss Boar Spawn Egg** and use it on the ground.

You should see the Moss Boar appear with its own body and picture, the right way up and facing the way it walks. Watch it walk for a while: its legs should move as it walks and stand still when it stops.

2. Make a second world from step 2 (both packs on, Creative) and look around the first plains or meadow you find.

You should see Moss Boars there in small herds of two to four. If none come after a few minutes of walking through plains, say so.

3. Kill a Moss Boar in Survival.

You should see it drop what its loot table says (MCSuperMods shows it in the mob's Studio).

4. Stand still near a Moss Boar.

You should hear its grunt (the sample's sound, a low tone) now and then.

## 7. The words in a second language

1. **Settings**, **Language**, **Deutsch**.

You should see **Rubin**, **Rubinschwert** and **Rubinblock** for the Ruby, the Ruby Sword and the Ruby Block, and the English name for the others (the sample leaves them untranslated). Switch back to English afterwards.

## 8. A function and a structure

1. Type `/function msm_sample_bedrock/greet`.

You should see "Hello from the MSM sample" in the chat and a diamond in your inventory.

2. Type `/tag @s add msm_sees` and wait a second.

You should see Night Vision on you (the sample's `tick` function, run every tick). `/tag @s remove msm_sees` stops it renewing.

3. Type `/function msm_sample_bedrock/java_only`.

You should see that the function is unknown: it was left out.

4. Type `/structure load msm_sample_bedrock:ruby_hut ~2 ~ ~`.

You should see a small hut of cobblestone, oak planks and glass appear beside you, three blocks each way.

## 9. Export again with a change

1. Close Minecraft. In MCSuperMods, change the Ruby's name in English (for example to "Shiny Ruby") and export for Bedrock again to the same folder.

You should see the report say the add-on's version went up by one.

2. Open the new `.mcaddon` file.

You should see Minecraft import both packs again without saying they are already there.

3. Open the world from step 2.

You should see the Ruby called by its new name. If it still shows the old name, check **Settings**, **Storage** for two copies of the packs and say how many you see.

## Things the developer could not check without Bedrock

These are noted "(verify at implementation)" in the plan. Write down what you see for each:

- The `.mcaddon` layout: whether Minecraft imports both packs from one file (step 1).
- The pack icon's size (step 1).
- The Ruby Table's collision box (step 3) and its model's way round (step 3).
- The Ruby Sword's damage (step 4).
- The Moss Boar's model and animations way round (step 6) and whether its spawn rule's biomes match (step 6).
- Whether the structure file loads (step 8).
