# Change anything in Minecraft

MCSuperMods can open any of Minecraft's own files that a resource pack or a data pack can change: its pictures, sounds and music, words in every language, block and item looks, particles, fonts, recipes, drops, advancements, tags, trades, dimensions, world generation, buildings and the rest. You can **start your own thing from one**, or **change Minecraft's own**, so the game uses yours. The files come from your own game, at the moment you ask; MCSuperMods ships none of them.

## Open the picker

**Change something in Minecraft** opens one picker of Minecraft's files. It is:

- a Home tile under **Looks and sounds**: **Change something in Minecraft** ("Pictures, sounds, words, recipes, drops: the game uses yours.");
- two actions of the command palette (Ctrl+Shift+P): **Change something in Minecraft…** and **Start from something in Minecraft…**;
- **Change a Minecraft texture…** in the palette, which opens the same picker on **Pictures**;
- a result of the search, which also finds Minecraft's own pictures, sounds, words, recipes, drops, tags and buildings by name once your Minecraft folder is set up, for example **Stone bricks (recipe)** or **Cow moos (sound)**; choosing one opens the picker on it ([Search everything](search.md));
- **Start from Minecraft's sound…** in the Sounds Studio, **Change another language…** under Minecraft's lines, and **Start from a Minecraft texture…** wherever you pick a picture ([Drawing pictures](pictures.md#start-from-a-minecraft-texture)).

The picker lists the files in groups of plain words: **Pictures** (with its folders: Blocks, Items, Mobs, Armour, Particles, Screens and icons, Paintings, Sky and weather, Screen effects, Maps, Grass and leaf colours, Letters, Effect icons, Armour trims, Palettes and Title screen), **Sounds and music**, **Words**, **Block and item looks**, **Particles**, **Fonts**, **Screen effects**, **Crafting and smelting**, **Drops and chests**, **Advancements**, **Lists of things (tags)**, **Mobs' looks and sounds**, **Enchantments**, **Damage**, **Paintings, banners, trims, pots, horns and songs**, **Trades**, **Dialogs**, **Dimensions**, **World generation**, **Buildings** and **Other files**. Only the groups your game has are shown, each with how many files it holds.

Each file has a name in words: from your own Minecraft's language file where the file names a block, item, mob, biome, enchantment or effect (Stone bricks, Cow), else from the file name; a language by its name (German); a sound event by its subtitle (Cow moos). Pictures show small, pixel-sharp. The search box finds files by name; ids such as `minecraft:stone_bricks` show, and are searched, only while **More options** is open.

Pick a file and it shows on the right before anything is written: its live view (a recipe's crafting picture, a loot table's Roll it, a building, a dimension), a picture at its size, a language file's first lines, a sound event with **Play**.

Without the Minecraft folder set up, the picker says "Minecraft's files come from your own Minecraft: set up the Minecraft folder first." with **Set up Minecraft folder**, which opens Settings; once the game is found, the picker lists its files.

## Two ways in

- **Start from this…** copies the file into your own mod as a new thing under a name you give (the id is made from the name, as **Add to your mod** makes it; under More options you can see it). It opens in its Studio, as one undo step. The copy still names Minecraft's own things where Minecraft's file does (a model's parent and pictures, a biome's features), which the game has; only a mention of the copied file itself is changed to your copy. Nothing marks it as Minecraft's afterwards: it is yours.
- **Change this in Minecraft** writes the file at Minecraft's own place, in your mod's `minecraft` namespace, as one undo step, and opens it in its Studio. The line under the button says "This changes Minecraft itself, in every world that uses your pack or mod." If your mod already changes that file, the button reads **Open my change** and opens it.

A language file, the title screen's splash lines and a shader's program files can only be changed: "Minecraft reads this file only at its own place, so it can only be changed." Starting your own thing needs a mod open.

## What each group opens

- **Pictures** open in the texture painter, titled with the picture's name. **Save** writes the picture at Minecraft's own place. Minecraft's own `.png.mcmeta` is copied beside it whole (an animation's frames and timing, a screen picture's way of stretching and its border), so the game treats yours as it treats Minecraft's; a strip you change to another size or number of frames gets MCSuperMods' own instead ([Drawing pictures](pictures.md#change-a-minecraft-texture)).
- **Sounds and music** open the Sounds Studio on one sound event ([Sounds and music of Minecraft](#sounds-and-music-of-minecraft)).
- **Words** open the Language Studio on **Minecraft's lines** ([Words](#words)). The title screen's splash lines open as a list in the picker ([The splash lines](#the-splash-lines)).
- **Crafting and smelting** open the Recipe Studio; **Lists of things (tags)** the Tag Studio with Minecraft's entries ([Tags](#tags)); **Drops and chests** the loot table form with **Roll it**; **Advancements** the form with the advancement tree.
- **Buildings** open in the Structure Studio. Minecraft's building file is read through the same importer as a structure you bring in yourself, at your Minecraft version's data version; a file saved by another version is refused in plain words.
- **World generation** and **Dimensions** open in their Studios with the live world map; on a change the map opens at once with **Compare with vanilla** on ([The live world map](live-world.md)).
- Everything else opens in its Studio, or in the form in plain words, with its live view.

## How a change reaches the game

Minecraft takes a pack's file at its own place in one of a few ways, and MCSuperMods writes each change the way the game reads it (measured on the game for both Minecraft versions):

- **Replaced whole.** Most files: your change is the whole file, starting as a copy of Minecraft's.
- **Words, line by line.** A language change holds only the lines you changed; every other line stays Minecraft's.
- **Sounds, event by event.** A sound change holds only the events you changed. When you replace Minecraft's sounds of an event, or change its subtitle, the event says `replace` and names its subtitle, so the game keeps a subtitle; when you only add a sound, the game picks among Minecraft's and yours.
- **Tags add.** A tag change holds what you add, and Minecraft's entries stay, with what other mods add to the list. Only when you take one of Minecraft's entries out does your list take the place of Minecraft's.
- **Fonts and atlases add.** Your letters or picture sources are added to Minecraft's.

## Words

**Minecraft's lines** lists every line of Minecraft's in the chosen language: English from the game itself, the other languages from the game's asset store. Search by what a line says (Minecraft's words or yours) or by what it names; **Only my changes** shows the lines you changed. Each line shows Minecraft's text and a box for yours; type in it and the game shows yours. **Put Minecraft's back** on a line takes your words out again. A line typed back to Minecraft's text, or emptied, leaves your change. Lines show 100 at a time with **Show more**; **Change another language…** opens the picker on Words.

Above the lines, **How it looks** draws the line you last touched in Minecraft's own font from your game, Minecraft's beside yours, with both widths in pixels; while the font cannot be read the text shows in the app's letters.

## The splash lines

The title screen's splash lines (**Words**, `texts/splashes.txt`) open as a list in the picker: change a line, take it out, **Add a line**, **Start again from Minecraft's**, and a find box. The splash you are on is drawn as the title screen draws it: yellow, turned and pulsing. **Save my lines** writes the whole list at Minecraft's place, as one undo step. To change it again, open it from the picker (**Open my change**).

## Sounds and music of Minecraft

**Change this in Minecraft** on a sound event opens the Sounds Studio on it. Each event shows its subtitle in words, **Play Minecraft's** and **Play yours**, and:

- **Minecraft's sounds**: each of Minecraft's files for the event, with a small Play, and **Leave it out** or **Keep Minecraft's**;
- **Your sounds**: each with a small Play and **Take it out**;
- **Replace with my sound…** (Minecraft's sounds of this event stop playing; yours plays instead), **Add my sound…** (the game picks one of Minecraft's or yours each time) and, once replaced, **Keep Minecraft's**;
- **Subtitle**: what players read when subtitles are on, in English. It changes Minecraft's words.

**Change another of Minecraft's sounds** searches Minecraft's events by words and subtitles. Music and music discs are sound events like any other.

MCSuperMods never copies one of Minecraft's sound files into your mod: Minecraft's sounds play in place from your game, and your own sounds come from your own files. **Start from Minecraft's sound…** makes a sound event of your own that plays Minecraft's sound files by name.

## Tags

A change of one of Minecraft's tags shows **Minecraft's entries**, each with **Take out** or **Put back**, and **Added by you** with Add. While every entry of Minecraft's stays, the line reads "Your entries are added to Minecraft’s list, and what other mods add to it stays." Take one out and it reads "You took some of Minecraft’s entries out, so your list takes the place of Minecraft’s: what other mods add to it goes too." In the element list a tag that only adds is under **Adds to Minecraft's**.

## A change is shown as one

- The element list puts your changes first in the `minecraft` namespace, under **Changes to Minecraft** (and **Adds to Minecraft's** for a tag that only adds). A changed picture says **Changes Minecraft** in the list of pictures and sounds; My things says **Changes Minecraft** on its card.
- Above the Studio of a change, **This changes Minecraft itself** ("Every world that uses your pack or mod gets yours in place of Minecraft’s.") or **This adds to Minecraft's list**, with **Compare with Minecraft's** and **Put Minecraft's back**.
- The Fabric mod jar's dialog says how many of Minecraft's own files the mod changes, for example "Changes 6 of Minecraft's own files."
- Things to fix says, in plain words, when a change is the same as Minecraft's own (so it changes nothing: **Put Minecraft's back** takes it out), when your Minecraft has no file at that place (so it adds a new file rather than changing one), when a change of world generation or a dimension shapes only land made from now on, and when a tag change takes some of Minecraft's entries out.

## Compare and Put back

**Compare with Minecraft's** shows Minecraft's file and yours side by side in the kind's own view where it can: two pictures at one scale (a moving picture's frames in step), two crafting pictures with what each makes, **Roll it** and **The odds** on both loot tables, two advancement trees, both lists of a tag with what you took out and added, two buildings that turn together, and the live world map with **Compare with vanilla** on. Everything else, and every kind under **More options**, shows the two files' text side by side. Without your Minecraft folder set up, Compare says so.

**Put Minecraft's back** takes your change out, so the game uses its own file again: one undo step, and **Undo** brings your change back. For a picture its sidecar goes with it. In Minecraft's lines **Put Minecraft's back** works on one line; in the Sounds Studio **Keep Minecraft's** gives one event Minecraft's sounds back.

A mod or pack you brought in has the same Compare and Put back through an add-on, with the mod in Minecraft's place: **Compare with <mod>'s** and **Put <mod>'s back** ([Bring in a pack or mod](bring-in-a-pack-or-mod.md#change-a-mod-without-changing-its-file)).

## Taking things out of the game

A recipe, an advancement or a loot table of Minecraft's can be taken out of the game: pick it in the picker (or choose **Take it out of the game…** above its change) and **Take it out of the game…**. The step says what happens and what goes with it:

- a recipe: "Crafting and the recipe book no longer have it. The advancement that unlocks it goes too, as the game needs.";
- an advancement: "It leaves the advancements screen, and so does everything after it on its tree.", with the advancements that leave with it named;
- a loot table: "The game then finds the table empty: the block drops nothing, the chest holds nothing."

**Take it out** writes it into your mod's pack settings (the data pack's filter), as one undo step; your change of the file goes in the same step. The picker then says "Taken out of the game by your pack." with **Put it back in the game**. "Your data pack, a Map, a Paper server and the Fabric mod all take it out."

## Asking the AI helper

The [AI helper](ai-helper.md) can start from or change one of Minecraft's own files when you ask it to: a picture, a recipe, a tag, words or a sound. Its change waits in the tray like anything else it proposes, and Undo takes it back. It cannot draw over Minecraft's picture: it copies the picture into your mod for you to paint.

## Moving to another Minecraft version

When you move your mod to another version, the report's **Minecraft changed these too** lists your changed things, pictures and their sidecars whose Minecraft file the newer version changed, with both of Minecraft's versions side by side when both are set up ([Moving to a newer Minecraft](targets.md#the-report)). For a change of a whole file, **Start again from the new one** makes Minecraft's newer file your change, with your old change shown beside it: "Minecraft’s new one is now your change, with your old change beside it. Undo brings your old change back." It is not offered for words, sounds or tags, which hold only your lines, events and entries.

Buildings are not compared on a move: "Minecraft remakes its buildings’ files in every version, so your changes to its buildings are not compared here: check them in the game."

## Exports

Your changes go wherever your mod goes: the resource pack, the data pack, the combined export, the Fabric mod jar (a mod's own files sit above Minecraft's), a Map, and the data half of a Paper plugin, whose card says "Changes to Minecraft’s looks and sounds need the resource pack." A change that names something only the Fabric mod jar adds is left out of the vanilla data pack, as everything of the kind is ([Adding to vanilla](adding-to-vanilla.md)); its warning ends "Minecraft's own file stays in a vanilla data pack; export the Fabric mod jar to use it."

## Sharing

Your copies of Minecraft's files are copies of Mojang's work. They are fine in your own worlds, servers and packs. Before you publish a pack or mod that holds them, read Minecraft's usage guidelines, which apply to them. MCSuperMods writes a copy only into your own mod, only when you pick a file, one file at a time; its templates, examples and the docs hold none.

## Limits

- **One file at a time.** There is no "copy all of Minecraft's recipes": you pick each file.
- **Your own game.** The picker, Compare, Minecraft's lines, the Sounds Studio's files and the Tag Studio's entries need your Minecraft folder set up for the mod's version.
- **Only what a pack can change.** Hardness, tools, how a mob behaves and anything else only code can change are not in Minecraft's files; Minecraft's built-in feature packs and its own resource packs are not offered.
- **New land only.** A change of world generation or a dimension shapes only land made from now on; land already made stays as it is.
- **Try it** uses your changed pictures, recipes (and the recipes you took out) and the names you changed in English. It does not read Minecraft's loot tables, so a loot table you took out shows nothing different there, and it shows no advancements.
- **A changed building's piece** is still called Minecraft's in the assembly's step list, though its blocks are yours.
- **The splash lines** open from the picker, not from the banner above the change.
- **Buildings are not compared** when you move to another version.
