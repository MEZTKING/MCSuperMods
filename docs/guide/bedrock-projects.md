# Bedrock projects: a mod made for Bedrock

A mod made with MCSuperMods can be **made for Bedrock**, the Minecraft on phones, tablets, consoles and Windows. Bedrock runs on Xbox, PlayStation and Switch too, and was once called Pocket Edition. You build it in the same Studios as a Java mod, and while you build, MCSuperMods says what Bedrock takes: which starters and templates work on Bedrock, which fields Bedrock leaves out or changes, and how many of your things go. When it is ready, **Test in Bedrock** puts it into Minecraft Bedrock on Windows, and [Export for Bedrock](export-for-bedrock.md) makes the add-on file for any device.

A mod made for Bedrock is still made with a Minecraft Java version, which pairs with a Bedrock version: everything the add-on holds is worked out by the same steps as Export for Bedrock, so what the editor says is what the files hold.

## Which Minecraft is it for?

New project asks **Which Minecraft is it for?** beside the Minecraft version. Each choice has one line:

- **Java**: "Java: Windows, Mac and Linux computers, with mods". Chosen unless you choose otherwise.
- **Bedrock**: "Bedrock: phones, tablets, consoles and Windows".
- **Both**: "Both: a mod for Java and an add-on for Bedrock".

Choose **Bedrock** for an add-on, and **Both** when your mod should be a Java mod and a Bedrock add-on at once: everything Java has stays in the mod, and the editor also says what Bedrock leaves out. Every mod made before, and every mod left on Java, stays a Java mod exactly as it was: nothing in it changes and nothing new is shown.

### Start one

- **New project** (File, or Home), then **Bedrock** or **Both** under **Which Minecraft is it for?**.
- **New project for Bedrock…** in the palette (Ctrl+K), or type "bedrock project" or "new bedrock mod" in Home's **What do you want to make?**: New project opens with **Bedrock** chosen. Words such as "bedrock add-on", "phone mod" or "console mod" find [Export for Bedrock](export-for-bedrock.md), which makes an add-on of any mod, with New project for Bedrock… beside it.

Bedrock and Both offer only the Minecraft versions that can make Bedrock add-ons (26.4 and 26.3; not the older 1.21.11), and the version picker says the Bedrock version first: "For Bedrock 26.60, made with Minecraft Java 26.4". On a version that cannot make add-ons, Test in Bedrock says "This version of Minecraft cannot make Bedrock add-ons yet."

Keep your mod's namespace to Bedrock's rule (lower case letters, digits and `_`, and not `minecraft`), so nothing is renamed when you export; Things to fix names a namespace that breaks it. New project refuses a Bedrock or Both mod whose short name is one of Minecraft's own: "“minecraft” is Minecraft's own; pick another short name." Home's card of the mod says "Made for Bedrock, with Minecraft Java 26.4" or "Made for Java and Bedrock, with Minecraft 26.4".

### Change it later

**Pack settings**, under **Made for**, has the same question. Turning a Java mod into a Bedrock one first lists what Bedrock will leave out ("Before your mod is made for Bedrock, this is what Bedrock will leave out:"), with **Make it for Bedrock** (or **Make it for both**) and **Keep it for Java**. "Nothing in your mod changes; this only says which Minecraft it is for." Going back to Java, or between Bedrock and Both, applies at once, and **Undo** (Ctrl+Z) puts it back. If the mod's namespace is Minecraft's own, the list says so in the same words and **Make it for Bedrock** cannot be pressed until you change it.

**Move to another Minecraft version…** moves a Bedrock or Both mod only to a version that makes Bedrock add-ons. Any other version is refused before the move is tried: "This version cannot make Bedrock add-ons, so a mod for Bedrock cannot move to it. Make it a Java mod first." (with **Which Minecraft is it for?** in Pack settings).

## Works on Bedrock

In a mod made for Bedrock or both, MCSuperMods marks what goes before you add it:

- **New project** lists the starters marked **Works on Bedrock** first: those whose add-on leaves nothing out. The others follow, still there for the Java side.
- **The Add dialog** marks each template **Goes to Bedrock**, **Goes with changes** (the changes in its tooltip) or **Java only**, with the reason. Templates that are Java only sit in a last group, **Java only**, and can still be added: for a mod made for both, or a Java part kept for later. The dialog opens on the first template that goes to Bedrock, unless you have already chosen one.
- **The Creator** shows the flows whose result goes to Bedrock with nothing left out in their groups, and the rest under **Java only**: "Bedrock leaves these out. You can still make them for the Java edition." Each card says why: "Bedrock add-ons have nothing like it." or "Bedrock leaves out some of what it makes."

The marks come from exporting every starter and example with the real exporter, so they cannot drift from what the add-on holds.

### Starters made for Bedrock

Five starters are made for Bedrock. Each has its example in the gallery's group **Made for Bedrock**:

| Starter | What it makes | On Bedrock |
|---|---|---|
| **Bedrock blocks** | Slate bricks, tiles, a pillar placed like a log and a carved block that faces you, with recipes | Goes whole |
| **Bedrock tools** | Jade with a pickaxe, axe, shovel, hoe and sword made of it, repaired with jade | Goes with changes: the diggers' mining speed |
| **Bedrock creature** | A meadow hopper with its own model, idle and walk animations and drops, spawning in plains and meadows | Goes whole |
| **Bedrock crafting** | Plant fibre, twine and rope with crafting and furnace recipes | Goes with changes: the furnace's cooking time and experience |
| **Bedrock structure** | A small stone hut of plain blocks | Goes whole |

Search finds them by words such as "bedrock blocks", "tools for bedrock", "bedrock mob" or "bedrock house".

## What Bedrock takes, as you build

In a mod made for Bedrock or both:

- **The status bar** counts the whole add-on: "Bedrock: 41 things go, 3 with changes, 2 left out". Press it to open Export for Bedrock, where **What Bedrock gets** lists them. It says "Bedrock: counting…" until the first count, and follows every edit within a moment.
- **The On Bedrock tab** is the first preview tab of every Studio in a mod made for Bedrock (the second in a mod made for both), showing what Bedrock gets of the thing you are editing.
- **Notes at the field**: a field whose value Bedrock leaves out or changes says so under it: "Bedrock leaves this out: …" or "Bedrock changes this: …". A section or list that is left out whole says it once at its head ("Bedrock leaves all of this out: …"). Anything without a field of its own is said in the Studio's head box, **On Bedrock**.
- **The element list** puts a small **Java only** beside each thing Bedrock leaves out whole, with the reason in its tooltip.
- **Try it** says "Try it shows Java's behaviour; Bedrock can look and act a little differently."

### Things to fix

**Things to fix** gains one warning for each part Bedrock leaves out. It reads like "Ruby golem: Bedrock leaves out its setting flying speed. …", with **Show me** to the field.

Names matter more: Bedrock names take only lower case letters, digits and `_`. A name Bedrock does not take, or one that would clash with another once changed, is an error in a mod made for Bedrock and a warning in a mod made for both. Where a free name exists, **Fix it: Give it a name Bedrock takes** renames the thing and everything that uses it in one step ("Its id becomes ruby_lamp; everything that uses it changes too."). A namespace that breaks the rule, or `minecraft`, is named on Pack settings.

### Names as you type

**Id on Bedrock** keeps a thing's id to what Bedrock takes as you type. It is under **More options** in the Name section, and takes only lower case letters, digits and `_`. Everything that uses the thing changes too, so nothing needs renaming at export.

## Bedrock only

Bedrock has settings Java has not. In a mod made for Bedrock or both, the block, item, mob, recipe, loot table and function Studios have **More options**, **Bedrock only**: "Bedrock components and values added to its Bedrock file. Java ignores them."

- **Add a component by its name** from the list of components of the Bedrock version your mod is made for. Each says what value it takes ("It takes …. Its fields: …"); write its value as Bedrock reads it. A name the list does not hold is a warning ("Bedrock's list of components does not name it, so it goes as you wrote it."), never a refusal.
- A mob chooses **Which Bedrock file**: **Mob file**, **Spawn rules** or **Look on Bedrock**.
- **Everything it changes, as JSON** opens the same values in the JSON editor.
- **Take these out** removes them.

Recipes, loot tables, spawn rules and functions:

- A **recipe** has **Where it is made**: a tick for each of Minecraft's stations (the crafting table, the stonecutter, the furnaces and the rest), starting from where the recipe is made now, and **A crafting table of your own (its tag)** for a table of your own. **Priority** is the whole number Bedrock picks by when two recipes take the same things. A station that is not Minecraft's is a warning ("Minecraft's own stations do not include it, so it goes as you wrote it, for a crafting table of your own with this tag."). A cooking station where Minecraft's own recipes already cook the same thing is never added back, and a recipe Bedrock leaves out takes nothing ("This recipe does not go to Bedrock (its own line under Left out says why), so nothing is added to it.").
- A **loot table** is written as the Bedrock loot table is laid out, for example a function in the first entry of the first pool. A list goes in item by item, so `{}` keeps MCSuperMods' own item at that place and the next one is added after it. Functions and conditions Java has too are checked by name; one only Bedrock has goes as you wrote it, with a warning.
- A mob's **Spawn rules** list **Conditions** (**Add a condition by its name**: `brightness_filter`, `biome_filter`, `density_limit`, `herd` and the rest), added to its own condition; a name Bedrock's list does not hold is a warning.
- A **function** has **Lines added at its end on Bedrock**: Bedrock commands, one a line, written after the function's own lines. A command Bedrock's list does not name is a warning.

They are kept beside the thing as **Bedrock only settings**, renamed with it and deleted with it. The On Bedrock tab shows the thing's Bedrock file with them added (**With your Bedrock only settings**). MCSuperMods writes the name and the format version of the file itself, so a change to those is not used.

You can also add **Bedrock only settings** from the Add dialog (category **Bedrock**) and choose what they add to.

A Java export (**Export as a mod…**, the data and resource packs) leaves them out and says so in its report, in one line with your Bedrock files and the Bedrock files kept from a pack you brought in, for example: "Bedrock only, so not in this export (Export for Bedrock takes them): 1 Bedrock only setting (…), 1 Bedrock file of your own (…), 1 kept Bedrock file."

## Bedrock files of your own

Add **A Bedrock file of your own** for any add-on file MCSuperMods has no Studio for. It is in the Add dialog (category **Bedrock**), for trades, feature rules, animation controllers, cameras and the rest, and has **Which pack** (**Behaviour pack** or **Resource pack**), **Its place in the pack** and **Its text**. It goes into your add-on exactly as you write it, and Java ignores it. The On Bedrock tab shows its text, and draws a block or item file.

The export checks each one as it checks its own files:

- Its place takes letters, digits, `_`, `-` and `.`, in parts separated by `/`, in a folder its pack takes (the Studio lists the behaviour pack's).
- It cannot take a file MCSuperMods writes (`manifest.json`, the pack icon, the words in `texts/`).
- `scripts/` is not taken yet: Bedrock's scripts need a module MCSuperMods does not write.
- A JSON file must be JSON Bedrock can read; at most 4 MB.
- A list of pictures or sounds of your own (`terrain_texture.json`, `item_texture.json`, `flipbook_textures.json`, `sound_definitions.json`, `sounds.json`) is merged with the add-on's own list; where both name an entry, the add-on's is kept and the clash is named.

## Test in Bedrock

On Windows, a mod made for Bedrock has **Test in Bedrock** in the toolbar. It stands where a Java mod has **Play**, with **Export for Bedrock…** before it. In a mod made for Bedrock alone, **Play** (File, F5 and the palette) and **Reload** go to Test in Bedrock and its Reload; where Test in Bedrock is not there they say "Your mod is made for Bedrock, and Test in Bedrock is not available here." In a mod made for both, **Play** stays for Java and **Test in Bedrock** is beside it; F5 and **Reload** in the game commands still go to Java.

**Test in Bedrock** puts your mod's two packs into Bedrock's **development pack** folders and opens Minecraft Bedrock: "Your mod’s packs are in Bedrock’s development folders, and Minecraft Bedrock is opening." Bedrock reads development packs each time a world is opened, without a new version number, so you can test again and again.

### Development packs

MCSuperMods finds Bedrock's development pack folders by itself. They are the folders of Minecraft for Windows 1.21.120 or newer: `development_behavior_packs` and `development_resource_packs` in `%appdata%\Minecraft Bedrock\Users\Shared\games\com.mojang` (or **Minecraft Bedrock Preview**'s, when only Preview is there). It replaces only its own earlier copy of your packs, never another pack. When only the old Microsoft Store game is found, MCSuperMods writes nothing and asks you to update Bedrock: that game cannot load packs made for Bedrock 26.60.

**Settings**, **Bedrock**, **Folder for Test in Bedrock** shows the folder found ("Where Test in Bedrock puts your mod's packs."), with **Choose a folder…** to choose Bedrock's `com.mojang` folder yourself and **Use the one found** to go back.

### Switch the packs on in a world

The first time, MCSuperMods says how: "Bedrock does not switch new packs on by itself. In Bedrock, open a world’s settings, then Behaviour packs and Resource packs, and activate your mod’s two packs there." From then on that world always has your mod's newest packs.

Or close Bedrock and use **Put it in a Bedrock world…** (Test in Bedrock's menu): choose a world, and MCSuperMods writes your packs and switches them on in it, keeping a copy of the world's two pack lists first. Close the world in Bedrock before you start. It changes only the world's lists of packs, never another entry in them.

### Reload

**Reload** (Test in Bedrock's menu) writes your packs again without opening anything. It says: "Leave the world and open it again in Bedrock." If it does not change, close Bedrock and open it again.

### On a Mac or Linux

On a Mac or Linux the toolbar has **Export for Bedrock…** in place of Test in Bedrock. Bedrock's development folders are on Windows only, so it (and **Play** in a mod made for Bedrock alone) says: "Test in Bedrock works on Windows. Export for Bedrock… makes an add-on that opens on any device where Bedrock can import it." See [Putting it in Bedrock](export-for-bedrock.md#putting-it-in-bedrock) for phones, consoles and servers.

## Bring in a Bedrock pack

**Bring in a pack or mod…** makes a Bedrock pack or add-on a new mod made for Bedrock. Its pictures, sounds and words come in as they do for any mod ([Bedrock packs](bring-in-a-pack-or-mod.md#bedrock-packs)), and every behaviour pack file and the resource pack's own models, looks, animations and lists come in whole as **Bedrock files of your own**: "They come in exactly as they are, as Bedrock files of your own, and go back out with your add-on." The mod keeps the pack's UUIDs and version, so its next export replaces the pack in Bedrock.

An add-on MCSuperMods exported itself comes back the same way, as Bedrock files of your own (a Bedrock file does not say which Studio made it); exported again, it gives the same files.

**Add to my open mod** into a Java mod lists those files and leaves them out ("Added to a Java mod, they are listed and not brought in."); into a mod made for Bedrock or both, they come in.

## What stays Java's, and why

- **Try it** runs Java's behaviour. Bedrock's own rules decide how a mob moves and how a block is lit there.
- **Rules, scripts, key binds, the HUD, screens and vehicles** need MCSuperMods' mod, which Bedrock cannot run.
- **Block types that need code on Bedrock** (doors, beds, stairs, crops and the rest), particles, world generation and the Java-only kinds stay Java's, each with its sentence ([What goes](export-for-bedrock.md#what-goes)).
- **Java only** things stay addable and stay in your mod: the Java side of a mod made for both, or a part kept for later.

Later versions may add components as forms, a Bedrock world's packs brought in, mods made for Bedrock on the older version, and Bedrock's scripts, particles and world generation.

## Asking the AI helper

The [AI helper](ai-helper.md) knows which Minecraft your mod is made for. It says what Bedrock gets of the mod or of one thing, field by field ("what will Bedrock leave out of my golem?"). In a mod made for Bedrock it gives new things names Bedrock takes. It never exports or tests in Bedrock: those are yours.

## Limits

- **Test in Bedrock** is on Windows only. It needs Minecraft for Windows 1.21.120 or newer, and MCSuperMods opens Bedrock but never plays it for you.
- **Reload** needs the world opened again, and sometimes Bedrock closed and opened again.
- **Put it in a Bedrock world…** needs the world closed.
- **Bedrock only** settings are checked by name against the paired Bedrock version's list; their values go as you write them, and only Bedrock itself says whether it takes them (your check: [Checking Bedrock projects](bedrock-projects-check.md)).
- **Bedrock files of your own** cannot hold scripts yet.
- A mod made for Bedrock is on Minecraft 26.3 or 26.4, not the older 1.21.11.

## Where next

- [Checking Bedrock projects](bedrock-projects-check.md): your own check in Bedrock on Windows.
- [Export for Bedrock](export-for-bedrock.md): the add-on file, what goes and why the rest stays on Java.
- [Bring in a pack or mod](bring-in-a-pack-or-mod.md#bedrock-packs): Bedrock packs.
- [Convert a world](convert-a-world.md): a whole world for Bedrock, or from it.
