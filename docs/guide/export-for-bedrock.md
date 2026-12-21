# Export for Bedrock

Export for Bedrock makes an add-on of your mod for Minecraft Bedrock Edition, the Minecraft that runs on phones and tablets, Xbox, PlayStation, Switch and Windows (once called Pocket Edition and Windows 10 Edition). Your mod stays a Java mod: MCSuperMods translates the part of it that the two editions share and tells you, thing by thing, what stays on Java and why. Nothing is left out, renamed or changed without a line saying so.

To make a mod for Bedrock from the start, and see what Bedrock takes while you build it, choose **Bedrock** or **Both** under **Which Minecraft is it for?** in New project: see [Bedrock projects](bedrock-projects.md). This page is the export itself, the same for every mod.

An add-on is two packs that go together: a **behaviour pack** (what things do: blocks, items, recipes, drops, mobs, functions, buildings) and a **resource pack** (how they look and sound: pictures, models, animations, sounds and words). Turning the behaviour pack on in a world brings the resource pack with it.

## Open it

- **File**, **Export**, **Export for Bedrock…**
- The toolbar's **More**, **Export**, **Export for Bedrock…**
- Home, under **Your mods**: the **…** menu of a mod's card, **Export for Bedrock…** (it opens the mod first).
- The palette or search (Ctrl+K): type "bedrock", "add-on", "mcaddon", "mcpack", "pocket edition", "export to bedrock" or "will my mod work on bedrock".

## What Bedrock gets

The dialog starts with the card **What Bedrock gets**: how many blocks, items, recipes, loot tables, pictures, sounds, languages of words, mobs, functions and structures the add-on holds, one line saying how many things go as they are, go with changes and are left out, and the add-on's version ("Add-on version 1.0.3, for Bedrock 26.60 or newer."). The card follows your edits while the dialog is open, and it is worked out by the same steps as the export itself, so what it says is what the files hold.

Under it, **Left out** lists every thing left out of the add-on and every part left out of a thing that goes with changes, each with its sentence, for example "Java only: A line of it has no Bedrock form, so the whole function is left out." **Show** beside a line closes the dialog and opens that thing in its Studio.

Then **Save as** says how it is saved, and **Export…** asks where. Afterwards the dialog lists the files written with **Show in folder**, **Open in Minecraft** on Windows, and **The report**: the same lines as `MSM Bedrock report.txt`, which is written beside the add-on.

## What goes

| Part | What goes | What stays on Java |
|---|---|---|
| Blocks | Plain cubes, columns and logs (they turn with how they are placed), blocks that face you, slabs (as half a block), and any block whose model is made of boxes, with its pictures, hardness, light, friction, how it burns, its map colour and its drops | Block types that need code on Bedrock: doors, beds, signs, crops and saplings that grow, containers, machines, redstone parts, portals and fluids; stairs, walls, fences and panes; your block events and scripts |
| Items | Plain items, tools and weapons, food, block items, and armour you can wear with its protection | Throwables, bags and bundles, how worn armour looks, item events |
| Recipes | Shaped, shapeless, smelting, blasting, smoking, campfire, stonecutting and smithing recipes | Armour trim recipes, special recipes, recipes naming something Bedrock lacks, and a furnace, blast furnace, smoker or campfire recipe for something Minecraft already cooks there |
| Loot tables | Pools, entries and every function and condition Bedrock has a twin for | A pool with a function or condition Bedrock lacks (Fortune, table bonus, block state and mob property checks) is left out pool by pool |
| Pictures | Every picture a thing that goes uses; a moving picture plays as a flipbook | Pictures nothing that goes uses |
| Sounds | Your own sound events and sound files, block and mob sounds | Sound events that only name Minecraft's own sound files |
| Words | Names of blocks, items, mobs and spawn eggs in every language Bedrock has | Languages Bedrock lacks; colours and styles beyond what Bedrock text shows |
| Mobs | Mobs with a geo model of your own: health, movement, size, attack, drops, families, the goals Bedrock has a twin for, breeding, taming and riding, the idle and walk animations, spawn egg colours and spawn rules | Mobs drawn with Minecraft's own bodies, scripts and events, traders, vehicles, shoulder riding, boss bars, goals with no twin |
| Functions | Functions whose every line has a Bedrock command; functions run every tick | A function with any line Bedrock lacks is left out whole; load functions; lines that fill in values as they run |
| Structures | Your buildings and structure templates as Bedrock structure files, every block Bedrock has | Mobs and things inside a building; a block Bedrock lacks becomes its nearest block or air, and is named |

Everything else in a mod is Java-only here, each kind with one sentence: world generation, dimensions and biomes, advancements, predicates and item modifiers, enchantments, trims, banners and paintings, villagers and trades, game rules and statistics, the Game and map Studio's games, rules and scripts, particles, keys, the screen, vehicles, fluids, portals, Paper settings and changes to Minecraft's own files.

### Why things are left out

Each line on **Left out** gives its reason in a sentence. The reasons are:

- **Only Minecraft Java has this.** The kind has no Bedrock form.
- **This needs the MCSuperMods mod, which Bedrock cannot run.** Rules, scripts, events, key binds, the HUD, screens and vehicles.
- **Bedrock makes this kind of block or item only with code, which the add-on has not.** Doors, beds, growing crops and the other block types above. They are left out rather than made plain, so nothing pretends to work.
- **Bedrock has no setting that does this**, or **nothing that works the same way**: a block value, a mob goal or a loot function without a twin.
- **A command in it is not on Bedrock, so the whole function is left out.** A function missing a line could do something different from what you meant, so it goes whole or not at all; the report names its first three lines that do not carry.
- **It names a block, item, picture or sound that Bedrock does not have**, or **MCSuperMods has not checked this name on Bedrock yet.**
- **Bedrock has this only in a newer version than the one the add-on is made for.**
- **It changes Minecraft's own things, which a Bedrock add-on cannot do**, or **It uses one of Minecraft's own mob bodies, which an add-on cannot borrow.**
- **Bedrock keeps one recipe for each thing a furnace cooks, and Minecraft's own recipes already cook this in a furnace, so yours is left out.** The same for a blast furnace, a smoker and a campfire: Bedrock keeps only one of two such recipes, so yours goes only where Minecraft does not cook the same thing (raw iron, redstone ore and raw beef, for example, are taken). Pick another thing to cook. A crafting recipe with the same ingredients as one of Minecraft's still goes, as Bedrock keeps both.
- **Its name on Bedrock is the same as another thing's or one of Bedrock's own. Give it another name.**
- **MCSuperMods cannot make this for Bedrock yet.** Parts that later versions of MCSuperMods may add.

## The On Bedrock tab

Every Studio whose thing can go to Bedrock has two tabs over its preview: **In Java** and **On Bedrock**. **On Bedrock** starts with one line, **Goes to Bedrock**, **Goes with changes** with each change, or **Left out** with the reason, and then shows what Bedrock gets in the kind's own view:

- a block drawn from its Bedrock shape and pictures, each side's picture named, its moving pictures playing;
- an item's icon and what it does on Bedrock, in words;
- a mob in the model view, playing its walk or idle animation;
- a recipe in the crafting grid, with Bedrock's name under each slot;
- a loot table's pools in words;
- a function's lines side by side, Java's and Bedrock's, each marked **Goes** or **Changed**; for a function left out, the lines that do not carry are marked with their reasons;
- a building in the building view, with the blocks that change named and counted;
- words in each Bedrock language, and sounds with **Play**.

The tab follows your edits within a moment. What it cannot show: how Bedrock lights and shades a block, Bedrock's own pictures and sounds that a thing only names, and how a mob behaves on Bedrock (Try it runs Java's rules, not Bedrock's).

The [AI helper](ai-helper.md) can also say what Bedrock gets of your mod or of one thing ("will my mod work on Bedrock?"). It reads the same card and never exports by itself.

## Save as

By default the add-on is **one `.mcaddon` file**, which Bedrock opens and imports with both packs. Under **More options**:

- **How to save it**: one `.mcaddon` file, **two `.mcpack` files** (a behaviour pack and a resource pack, opened one at a time), or **two folders** (to copy into Bedrock's pack folders yourself). Exporting to the same folder again replaces only an earlier export of this add-on.
- **Version**: see below.
- **New UUIDs**: see below.

## The version number

Bedrock takes an add-on only when its version is higher than the one it already has. The first export is version 1.0.0, and each export after it raises the last number by one (1.0.1, 1.0.2…), so exporting again and opening the new file replaces the old add-on in Bedrock. The version is kept in your mod, so it goes on counting after you close and open the mod. Under **More options** you can type a version of your own; the dialog says when it is not higher than the last export's.

## UUIDs

Bedrock knows an add-on by four long numbers called UUIDs, two for each pack. MCSuperMods makes them at your mod's first Bedrock export and keeps them in your mod, so every later export is the same add-on and replaces the one before. A copy of your mod keeps them too. **New UUIDs** under **More options** makes new ones for the next export: Bedrock then sees a different add-on, and both can be in Bedrock at once. The four UUIDs are listed under **More options**.

## Names on Bedrock

Every thing keeps its name: `ruby_mod:ruby_block` stays `ruby_mod:ruby_block`. Bedrock names take only lower case letters, digits and underscores, so a `/`, `-` or `.` in a name becomes `_` (`ruby_mod:blocks/ruby_lamp` becomes `ruby_mod:blocks_ruby_lamp`), and the change is listed. A thing in the `minecraft` namespace changes Minecraft's own content, which an add-on cannot do, so it is left out. Two things that come to the same Bedrock name, or a name Bedrock already uses, are both left out with the reason: rename one and export again.

Bringing the add-on back in ([Bring in a pack or mod](bring-in-a-pack-or-mod.md#bedrock-packs)) gives back its pictures, sounds and words under your mod's own names, except two that Bedrock cannot carry: a word's key with `/` comes back with `_`, and a sound's name with `/` comes back with `.`.

The packs are named after your mod, with "(behaviour)" and "(resources)" after it, and carry your pack picture as their icon (made square), or MCSuperMods' own icon when your mod has none. The description is your pack settings' description.

## Bedrock versions

The add-on is made for Bedrock 26.60 and loads in that version and every newer one, so an up-to-date Bedrock takes it. Older Bedrock versions are not offered. The names of Bedrock's own blocks and items come from the same measured tables as [Convert a world](convert-a-world.md), for the Bedrock version your mod's Minecraft version pairs with. On Minecraft 26.4, the 23 blocks and 24 items that Bedrock has only from 26.70 are left out by name while the add-on is for 26.60.

## Putting it in Bedrock

- **Windows**: press **Open in Minecraft** after the export, or double-click the `.mcaddon` file. Minecraft starts and says both packs were imported.
- **Phones and tablets (Android, iPhone, iPad)**: send yourself the `.mcaddon` file (by email, a cloud drive or a cable), then open it from the Files app or the message and choose Minecraft. Minecraft imports both packs.
- **Xbox, PlayStation and Switch**: consoles cannot open an add-on file. Make a world with the packs on, on Windows or a phone, and upload it to a Realm; players on consoles who join the Realm get the packs.
- **A Bedrock server**: choose **Two folders** under **More options**, copy the behaviour pack folder into the server's `behavior_packs` folder and the resource pack folder into `resource_packs`, and turn both on for the world.

Then, in Minecraft: **Create New World**, and under **Behaviour Packs** turn on your behaviour pack; Minecraft offers to turn on its resource pack too. Add-on packs live inside the world they are turned on in. To try every part of the sample add-on step by step, see [Checking Export for Bedrock](export-for-bedrock-check.md).

## Limits

- **No MCSuperMods mod on Bedrock** (EL1): rules, scripts, MCSuperMods' events on blocks, items and mobs, key binds, the HUD, screens and vehicles are left out.
- **Block types that need code** (EL2) are left out, not made plain.
- **Slabs** have no double form; stairs, walls, fences and panes are left out (EL3).
- **Armour** is wearable with its protection, but its worn look is left out (EL4).
- **Mobs drawn with Minecraft's own bodies** are left out until their Bedrock names are checked (EL5).
- **Mob goals** without a Bedrock twin are left out by name, and Bedrock's own behaviour decides the details: a mob will not move exactly as in Java (EL6).
- **Functions** with any line Bedrock lacks are left out whole; load functions have no twin (EL7).
- **World generation**, dimensions, biomes, advancements, predicates, item modifiers, enchantments, trims, banners, paintings, villagers and trades, game rules, statistics and the games are Java-only here (EL8).
- **Particles** are left out: Bedrock's particles are a different system (EL9).
- **Changes to Minecraft's own files** are left out (EL10).
- **Bedrock's own pictures, sounds and bodies** that a thing only names cannot be shown in MCSuperMods (EL11).
- **No Bedrock runs in MCSuperMods' checks**: every add-on is checked by MCSuperMods' own tests and then by your game (EL12).
- **Bedrock 26.60 or newer** only (EL13).
- **Structure files** carry what Convert a world carries: a block with no Bedrock form becomes its nearest block or air, and is named (EL14).
- **Blocks that weather** go as a plain block of each stage; ageing, waxing and scraping do not happen on Bedrock (EL15).
- **Names not yet checked** are left out by name: Minecraft's own pictures drawn on a block or item of yours, block sound types other than those checked (the block gets Bedrock's default sounds) and Java biome tags in spawn rules (EL16).
- **Newer Bedrock blocks and items**: on Minecraft 26.4, the 23 blocks and 24 items Bedrock has only from 26.70 are left out by name (EL17).
- **Loot pools** that use Fortune, table bonus, block state or mob property checks are left out pool by pool: Bedrock has no twin for them (EL18).

## Where next

- [Checking Export for Bedrock](export-for-bedrock-check.md): the steps to try the sample add-on in Bedrock yourself.
- [Bedrock projects](bedrock-projects.md): a mod made for Bedrock, with Works on Bedrock, notes at each field, Bedrock only settings and Test in Bedrock.
- [Convert a world](convert-a-world.md): a whole world for Bedrock, or from it.
- [Bring in a pack or mod](bring-in-a-pack-or-mod.md#bedrock-packs): a Bedrock resource pack's pictures, sounds and words into a Java mod.
- [Copy a building](copy-a-building.md): one building as a Bedrock structure file.
- [Paper servers](paper.md): a game for a Java server whose players have no mods.
