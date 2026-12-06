# The World designer

The World designer makes a World Type of your own on one screen: plain controls on the left (how much land, how big the continents, how tall the mountains, which biomes and how much of each, caves, ore veins and more) and the [live world map](live-world.md) on the right, which draws the world again as you drag. The result is one element, a **world design**, that writes every file the World Type needs. Players choose it under **More > World Type** when they create a world in Minecraft. It is an infinite world made from Minecraft's own data only: it works in the Fabric mod jar and in a plain data pack.

## Open it

- **Home**: **Make a world** > **Design my own world** (the first choice). Two clicks: a new design starts from **Blank** and opens in the World designer.
- **The Creator**: under **Worlds**, the flow **World designer** asks for a **Name** and where to **Start from** (Blank, one of the Make a world worlds, or Like Minecraft), then opens the design.
- **The palette** (Ctrl+Shift+P, Cmd+Shift+P on a Mac): **Open the World designer** starts a new design from Blank.
- **Search**: "design a world", "world designer", "bigger continents", "more caves" or "no structures" find it.
- **The sidebar**: your designs are listed under **World designs**; select one to open it.
- **A world made by Make a world before**: see [Worlds made before the World designer](#worlds-made-before-the-world-designer).

A new design is called "My World" (then "My World 2" and so on). Change the **Name** at the top: it is the World Type's name on the Create New World screen.

## The screen

- **Name**: the World Type's name.
- **Start from**: **Blank** (continents and seas, four biomes), **Islands**, **Tall mountains**, **One biome everywhere**, **Caves only**, **Empty sky** and **Like Minecraft**. A preset sets every control at once; you can change any of them afterwards.
- **What the land is made of**: **MCSuperMods land** (every control works), **Minecraft's land, reshaped** (the game's own land with a few controls), **Caves only** (caves under a roof of rock) and **Empty** (air everywhere, for a sky island game). Each shows only the controls it can honour, and says why the rest are hidden.
- **Find a control**: type a word such as "sea", "mountains" or "caves" to show only the controls that match.
- **The controls**, in groups. Each control shows its value, the words at both ends ("Mostly sea", "Mostly land") and **Where it goes**: the file and field it changes. The rarer settings of each group are under **More options** at the bottom of the group.
- **The map**, with **Biomes**, **Height** and **Side cut**, the seed and the place, **Walk in it** and **Compare with vanilla** (see [The map](#the-map)).
- **Hand off to the detailed Studios**: **See the files** and **Make them my own files** (see [See the files, and making them your own](#see-the-files-and-making-them-your-own)).

While you drag a control, only the design you see changes; when you let go, it is saved as one step, so **Undo** takes back a whole drag.

## The controls

| Group | Controls | More options |
|---|---|---|
| **Land and sea** | **Seas and continents** (off: one land everywhere), **How much land** (Mostly sea to Mostly land), **How big are the continents**, **Coastline** (Smooth to Ragged), **Sea level** | The land's base height, how many blocks one step of the slope is, how far the land rises inland |
| **Hills and mountains** | **How tall are the mountains**, **How jagged**, **How flat are the lowlands** (hills up to 40 blocks high), **Rivers** (None, A few, Many) | Cliffs and overhangs, valley depth between mountains, river width, snow line |
| **Biomes** | **Which biomes and how much of each**, **How big are the biomes** (Small to Huge), **Warmer or colder**, **Wetter or drier**, **Land kinds of my own** | Deep ocean, ocean and beach by the sea |
| **Underground** | **How many caves**, **Underground water and lava** (**None**: caves below the sea fill with water, **Normal**, **Wet**), **Big ore veins**, **How deep the deepslate starts** | Cave scale (-5 small to -7 big): the shape and spacing of the caves, not how many |
| **The caves** (Caves only) | **A roof of rock over everything**, **Lakes at the bottom** (Water, Lava, No lakes), **What glows** (Glowstone, Shroomlight, Nothing) | |
| **Surface** | **The rock** | |
| **World height** | **Lowest block**, **Highest block** (within what the Minecraft version allows) | |
| **The world type** | | The noises' octaves and amplitudes, the game's legacy random source, the seed the map starts with |

Every control has been measured in the real game on both Minecraft versions: each one moves the world the way its words say.

### Which biomes, and how much of each

The biome list names Minecraft's biomes, each with a share. MCSuperMods works out where each biome goes from its climate, so a biome with twice the share covers about twice the land. **Add a biome** adds one. Shares that do not add up to 100 % are scaled to make 100 %, and **Problems** notes it. **How they are laid out** can also put the biomes in bands from cold to warm, or one biome everywhere.

### Land kinds of my own

Minecraft's biomes keep their own ores and structures in every world: a World Type cannot change them without changing every world that loads your mod. To change ores or structures, add a **land kind of my own**: a biome this world type makes itself, with its own look. **Add a land kind of my own** adds one to the list, or **Make it a land kind of my own** turns a Minecraft biome of the list into one with that biome's look. For each land kind:

- **Ores**: **None**, **Fewer**, **Normal** or **More** for each ore.
- **Structures that may start here**: tick the villages, temples and other structures allowed in it.
- **Caves and canyons carved into it (vanilla's carvers)**: carvers belong to biomes, so they are a switch of a land kind of my own; Minecraft's biomes keep theirs.
- Its look (Plains, Forest, Taiga, Snowy, Desert, Savanna, Jungle, Swamp, Badlands or Cherry: MCSuperMods' own colours and plants, never a copied biome) and its **Top block**.

These changes act in this world type only.

## Minecraft's land, reshaped

**Minecraft's land, reshaped** uses the game's own land and changes only what can be changed soundly: the **Land shape** (Minecraft's own, Large biomes or Amplified), the **Sea level**, **Fewer caves**, **How big are the biomes**, **Warmer or colder**, **Wetter or drier** and the biome mix. The other controls (Coastline, How jagged, How flat are the lowlands, Rivers, more caves, cave scale, underground water, How deep the deepslate starts and the world's height) are hidden for it: on Minecraft's own land they would move the biomes off their land (ocean biomes over land) or fill the world to the top, and its land is built for the overworld's height. The screen says this beside the kinds of land.

Its map needs your Minecraft folder (Settings, Game locations), and its biomes show once you have pressed **Play** once for that version, as with **Like Minecraft**. While you drag, the map draws the biomes and follows with the height when you let go.

## The map

The map is the [live world map](live-world.md): **Biomes**, **Height** and **Side cut**, the **Seed** (type one or **Roll a new seed**), **X**, **Z** and zoom. While you drag a control the map draws a coarse picture about ten times a second; when you let go, the full map follows. Hover the map to see the biome and height at a place.

- **Walk in it** opens [Try it](try-it.md#my-world-generation) on the ground **My world generation** with this world type, at the map's seed and place (as saved). Without your Minecraft folder a design of your own (Blank included) is walked in with the same stand-ins as the map (see below), and Try it shows the same note.
- **Compare with vanilla** puts Minecraft's own overworld beside it. It needs your Minecraft folder.
- The notes under the map say what the picture leaves out.

Without your Minecraft folder, a world made only of MCSuperMods land draws in full: the presets **Islands**, **Tall mountains**, **One biome everywhere**, **Caves only** and **Empty sky**, and the worlds the Make a world flows write. **Blank**, and any design once a control makes it a world of your own, name a few of Minecraft's own land files by id (the bedrock floor, the big ore veins and the underground water's noises); until your Minecraft folder is set up, the map draws them with MCSuperMods' own stand-ins and says so in a note under the map ("Approximate without your Minecraft folder: ..."), so the bedrock, the ore veins and the water underground are approximate there. The same goes for **Walk in it** (Try it's **My world generation**) and the preview panel's world map: both draw such a design without the folder, approximately, with the same note. Your world in the game uses Minecraft's own files either way. **Like Minecraft** and **Minecraft's land, reshaped** need the folder.

## See the files, and making them your own

A design writes ordinary world generation files: the World Type, its land settings, density functions, noises, the World Type list entry and its English name, and a dimension type only when the height differs from the overworld's.

- **See the files** lists them by kind. Open one to read it as the game reads it, read only, under "Made by the world design <name>". It cannot be edited there: change the design's controls instead. **Open the World designer** on that banner goes back to the controls.
- **Make them my own files** turns the design into ordinary elements of those kinds, which the detailed Studios (the Biome Studio, the Dimension Type Studio and the forms) edit one by one, and removes the design. It is one way: changes to those files cannot be read back as slider positions, so the World designer cannot open them again. The button says so first, with **Make them my own files** and **Keep the design**. **Undo** puts the design back.

## Worlds made before the World designer

The Make a world flows (**Islands**, **Tall mountains**, **One biome everywhere**, **Caves only**, **Empty sky with a start island**) now write a world design. It writes exactly the same files as the flow wrote before, byte for byte, so worlds already made in Minecraft from them stay the same.

A world a flow made before this version is a set of loose files. When you open its World Type, land settings, density functions, noises or dimension type, a banner says "<name> was made by Make a world > <flow>. Open it in the World designer to change it with its controls: it becomes one world design that writes the same files." **Open in the World designer** makes that one design and opens it, as one step: **Undo** brings the old files back. A world whose files you have edited since gets no banner and stays with the detailed Studios.

## In the game

- Choose the World Type under **More > World Type** when you create a world. It applies to new worlds only: a world made before keeps its land.
- The Nether and the End of a designed World Type are Minecraft's own.
- A world type of your own generates somewhat more slowly in the game than Minecraft's own land, because its land is worked out from MCSuperMods' own recipe exactly as the map draws it. Measured on the game, a chunk of it took about 1.4 times as long as Minecraft's on average and about 3 times as long at the median: on 26.3, 73.4 ms against 53.1 ms on average and 67.0 ms against 20.8 ms at the median; on 26.4-snapshot-7, 71.2 ms against 54.9 ms and 59.9 ms against 20.1 ms. The worlds the Make a world flows write keep the files they always had and generate as fast as before.
- On Minecraft 26.4-snapshot-7 the same design gives slightly different biomes than on 26.3, over the same land: the game itself places them a little differently there.
- A world with its own height (another **Lowest block** or **Highest block**) gets a dimension type of its own, which follows the overworld's day and night, sky and beds, and has the overworld's sky, fog and clouds. Checked on the game on 26.3 and 26.4-snapshot-7 in a world 512 blocks high from y -128: beds let you sleep at night, not by day, and Nether portals built at y -110 and at y 330 light and lead to the Nether and back.

## Limits

| What | In plain words |
|---|---|
| **The map is about right** | Trees, plants, ores and structure markers are about where the game puts them; carved caves and buildings are not drawn ([The live world map](live-world.md#limits)). |
| **Biomes on 26.4-snapshot-7** | Biome borders are about right only, and the game gives the same design slightly different biomes there. |
| **Minecraft's biomes keep their ores and structures** | Change them in a land kind of my own; the change acts in this world type only. |
| **Make them my own files is one way** | Undo brings the design back; afterwards the World designer cannot open those files. |
| **New worlds only** | A World Type is chosen when a world is created; existing worlds keep their land. |
| **The Nether and the End are Minecraft's** | A design shapes the overworld only. |
| **Some maps need your Minecraft folder** | Like Minecraft and Minecraft's land, reshaped need it, and their full biome layout one Play first; a design of your own draws without it, its bedrock, ore veins and underground water approximate until it is set up. |
| **A design is not a game's world** | A game picks a design as **My own world type** in its world setup ([Game modes](game-modes.md#how-my-world-starts)). |
| **Minecraft's land honours only some controls** | The land shape, the sea level, fewer caves, the biome size, warmer or colder, wetter or drier and the biome mix; the rest are hidden for it. |

## Where next

- [The live world map](live-world.md): the map, Seen in, Compare with vanilla and Walk in it.
- [Worldgen](worldgen.md): biomes, features and dimension types in the detailed Studios.
- [The Creator](creator.md#make-a-world): the Make a world flows.
- [Try it](try-it.md#my-world-generation): walking in your world.
