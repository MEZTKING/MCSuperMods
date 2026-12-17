# Checking Bedrock projects

MCSuperMods' tests check what a mod made for Bedrock says while you build it. They check the marks, the notes at each field, the status bar's count and the files Test in Bedrock writes, all against the same exporter as [Export for Bedrock](export-for-bedrock.md). What only Bedrock itself can show is whether the game takes the packs the way the tests expect: whether a world switches them on from its lists alone, whether a change shows after **Reload**, and what Bedrock's content log says. This page lists those checks. Each step says what to do and what you should see. If you see something else, note the step number and what was on the screen (a screenshot helps) and tell the developer.

You need Windows with Minecraft for Windows (Bedrock) 26.60 or newer, and MCSuperMods with the sample project `fixtures/sample-bedrock-addon` (open it with **File**, **Open project…**). Use a new world made for this check.

## 1. Turn on Bedrock's content log

1. In Minecraft Bedrock, **Settings**, **Creator**, turn on **Enable Content Log File**. Turn on **Content Log GUI** too to see errors on screen. The names can differ a little between Bedrock versions.
2. Close Minecraft Bedrock.

Bedrock now writes its content log into `%appdata%\Minecraft Bedrock\logs\`. Step 6 reads it.

## 2. Make the sample a mod for Bedrock

1. With the sample open, **Pack settings**, **Made for**, **Which Minecraft is it for?**: choose **Bedrock**.

You should see "Before your mod is made for Bedrock, this is what Bedrock will leave out:" with one line, the function `java_only`. Press **Make it for Bedrock**.

2. Look at the status bar.

You should see "Bedrock:" followed by how many things go, go with changes and are left out, the same numbers as **File**, **Export**, **Export for Bedrock…** shows.

3. Open the function `java_only`.

You should see **Java only** beside it in the element list, and the **On Bedrock** tab first over the preview.

## 3. Test in Bedrock

1. Press **Test in Bedrock** in the toolbar.

You should see "Your mod’s packs are in Bedrock’s development folders, and Minecraft Bedrock is opening." and Minecraft Bedrock start. If MCSuperMods says it found only the old Microsoft Store game, update Bedrock and try again.

2. In File Explorer, open `%appdata%\Minecraft Bedrock\Users\Shared\games\com.mojang`.

You should see a folder of the sample's behaviour pack in `development_behavior_packs` and one of its resource pack in `development_resource_packs`.

## 4. A world with the packs from its lists alone

1. In Bedrock, make a new world. Use **Play**, **Create New**, **Create New World**: Creative, **Activate Cheats** on, no packs. Create it, then leave it and close Bedrock.
2. In MCSuperMods, Test in Bedrock's menu, **Put it in a Bedrock world…**, choose the new world and press **Put it in this world**.

You should see "Your mod’s packs are switched on in “<world>”. A copy of its pack lists was kept first."

3. Open Bedrock and the world.

Question 1: does the world open with both packs on? In the world's settings, under **Behaviour Packs** and **Resource Packs**, are the sample's packs listed as **Active**? Can you find "ruby" in the creative menu?

Question 3: in File Explorer, open the world's folder (`minecraftWorlds\<the world's folder>`). Next to `world_behavior_packs.json` and `world_resource_packs.json`, has Bedrock written a file of its own (such as `world_behavior_pack_history.json`), and has it changed the two lists? Note each file's name and whether the lists still name the sample's packs.

## 5. Reload

1. Leave Bedrock running and the world open. In MCSuperMods, open the block `ruby_block` and change its light (or its picture).
2. Test in Bedrock's menu, **Reload**.

You should see "Leave the world and open it again in Bedrock." and "If it does not change, close Bedrock and open it again."

3. Leave the world and open it again.

Question 2: does the changed block show? If not, close Bedrock, open it again and the world: does it show now? Note which of the two it took.

## 6. The content log

1. Close Bedrock. Open the newest file in `%appdata%\Minecraft Bedrock\logs\`.

Question 4: does it show any error or warning that names the sample's packs, a block, an item or the mob? Copy each such line.

## 7. Bedrock only settings

1. Open the block `ruby_block`, then **More options**, **Bedrock only**. It already has a map colour. Under **Add a component by its name**, add `minecraft:destructible_by_mining` with the value `{ "seconds_to_destroy": 10 }`.

You should see the On Bedrock tab show the block's file with both added, under **With your Bedrock only settings**.

2. **Reload**, leave the world and open it again (close Bedrock too if step 5 needed it). Switch to Survival (`/gamemode survival`) and break a placed ruby block by hand.

You should see it take about ten seconds, and nothing new in the content log.

## 8. A Bedrock file of your own

The sample holds a trade table of its own, `trading/msm_sample_bedrock/ruby_trades.json`.

1. In File Explorer, open the behaviour pack's folder in `development_behavior_packs`.

You should see `trading\msm_sample_bedrock\ruby_trades.json` there, the same text as in MCSuperMods' Bedrock file Studio.

## 9. Back to Java

1. **Pack settings**, **Made for**: choose **Java**.

You should see the status bar's Bedrock count, the **Java only** marks and **Test in Bedrock** go, and **Play** back in the toolbar. Nothing else in the mod changed: **Undo** (Ctrl+Z) makes it a mod for Bedrock again.

## Where next

- [Bedrock projects](bedrock-projects.md): what each part does.
- [Checking Export for Bedrock](export-for-bedrock-check.md): every block, item, recipe and mob of the sample add-on in Bedrock.
