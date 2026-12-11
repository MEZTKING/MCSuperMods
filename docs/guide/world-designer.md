# The World designer

The World designer makes a World Type of your own on one screen: plain controls on the left (how much land, how big the continents, how tall the mountains, which biomes and how much of each, caves, ore veins, its Nether and its End and more) and the [live world map](live-world.md) on the right, which draws the world again as you drag. The result is one element, a **world design**, that writes every file the World Type needs. Players choose it under **More > World Type** when they create a world in Minecraft. It is an infinite world made from Minecraft's own data only: it works in the Fabric mod jar and in a plain data pack.

## Open it

- **Home**: **Make a world** > **Design my own world** (the first choice). Two clicks: a new design starts from **Blank** and opens in the World designer.
- **The Creator**: under **Worlds**, the flow **World designer** asks for a **Name** and where to **Start from** (Blank, one of the Make a world worlds, or Like Minecraft), then opens the design.
- **The palette** (Ctrl+Shift+P, Cmd+Shift+P on a Mac): **Open the World designer** starts a new design from Blank.
- **Search**: "design a world", "world designer", "bigger continents", "more caves", "no structures", "design the nether" or "carved caves" find it.
- **Home's Featured row**: the card **Design your own world** ([See what you can make](showcase.md)) and its **Make this**.
- **The sidebar**: your designs are listed under **World designs**; select one to open it.
- **A world made by Make a world before**: see [Worlds made before the World designer](#worlds-made-before-the-world-designer).
- **A World Type you made by hand, or brought in**: see [A World Type the flows did not make](#a-world-type-the-flows-did-not-make).

A new design is called "My World" (then "My World 2" and so on). Its name is the World Type's name on the Create New World screen: change it with **Rename…** in the **Name** section at the top, as for any other thing.

## The screen

- **Name**: the shared Name section at the top, with **Rename…**; the design has no name field of its own.
- **Start from**: **Blank** (continents and seas, four biomes), **Islands**, **Tall mountains**, **One biome everywhere**, **Caves only**, **Empty sky** and **Like Minecraft**. A preset sets every control at once; you can change any of them afterwards.
- **What the land is made of**: **MCSuperMods land** (every control works), **Minecraft's land, reshaped** (the game's own land with a few controls), **Caves only** (caves under a roof of rock) and **Empty** (air everywhere, for a sky island game). Each shows only the controls it can honour, and says why the rest are hidden.
- **Find a control**: type a word such as "sea", "mountains" or "caves" to show only the controls that match.
- **The controls**, in groups. Each control shows its value and the words at both ends ("Mostly sea", "Mostly land"). The rarer settings of each group are under **More options** at the bottom of the group, with **Where it goes**: one line a control, the file and field it changes. **Find a control** has a **More options** of its own with the same lines.
- **The map**, with **Overworld**, **The Nether** and **The End** above **Biomes**, **Height** and **Side cut**, the seed and the place, **Walk in it** and **Compare with vanilla** (see [The map](#the-map)). Choosing **The Nether** or **The End** shows that dimension's group of controls on the left. This map is the design's only map: a design has no preview pane beside it, no **Hide preview** and no **Preview** tab on the right. On a wide window the controls and the presets sit in a column beside the map, which stays in view as you scroll; on a narrow one the map is under them.
- **Hand off to the detailed Studios**: **See the files** and **Make them my own files** (see [See the files, and making them your own](#see-the-files-and-making-them-your-own)).

While you drag a control, only the design you see changes; when you let go, it is saved as one step, so **Undo** takes back a whole drag.

## The controls

| Group | Controls | More options |
|---|---|---|
| **Land and sea** | **Seas and continents** (off: one land everywhere), **How much land** (Mostly sea to Mostly land), **How big are the continents**, **Coastline** (Smooth to Ragged), **Sea level** | The land's base height, how many blocks one step of the slope is, how far the land rises inland |
| **Hills and mountains** | **How tall are the mountains** (60 to 290), **How jagged** (0 to 16), **How flat are the lowlands** (hills up to 40 blocks high), **Rivers** (None, A few, Many) | Cliffs and overhangs, valley depth between mountains, river width, snow line |
| **Biomes** | **Which biomes and how much of each**, **How big are the biomes** (Small to Huge), **Warmer or colder**, **Wetter or drier**, **Land kinds of my own** | Deep ocean, ocean and beach by the sea |
| **Underground** | **How many caves**, **Underground water and lava** (**None**: caves below the sea fill with water, **Normal**, **Wet**), **Big ore veins**, **How deep the deepslate starts** | Cave scale (-5 small to -7 big): the shape and spacing of the caves, not how many |
| **The caves** (Caves only) | **A roof of rock over everything**, **Lakes at the bottom** (Water, Lava, No lakes), **What glows** (Glowstone, Shroomlight, Nothing) | |
| **Surface** | **The rock** | |
| **World height** | **Lowest block**, **Highest block** (within what the Minecraft version allows) | |
| **The world type** | | The noises' octaves and amplitudes, the game's legacy random source, the seed the map starts with |
| **The Nether** (on **The Nether**) | **What the Nether is**; for **MCSuperMods Nether**: **How open**, **The lava sea**, **The roof**, **The rock**, **How big are the biomes**; **Which Nether biomes and how much of each** | |
| **The End** (on **The End**) | **What the End is**; for **An End of my own**: **How much outer island land** and **The outer biomes** | |

Every control has been measured in the real game on both Minecraft versions: each one moves the world the way its words say. **How tall are the mountains** reaches down to 60 and **How jagged** up to 16, so both move the land a long way; a world with a lot of land and mountains above 200 may reach the top of the world, and **Problems** says so as a suggestion.

### Which biomes, and how much of each

The biome list names Minecraft's biomes, each with a share. MCSuperMods works out where each biome goes from its climate, so a biome with twice the share covers about twice the land. **Add a biome** adds one. Shares that do not add up to 100 % are scaled to make 100 %, and **Problems** notes it. **How they are laid out** can also put the biomes in bands from cold to warm, or one biome everywhere.

### Land kinds of my own

Minecraft's biomes keep their own ores and structures in every world: a World Type cannot change them without changing every world that loads your mod. To change ores or structures, add a **land kind of my own**: a biome this world type makes itself, with its own look. **Add a land kind of my own** adds one to the list, or **Make it a land kind of my own** turns a Minecraft biome of the list into one with that biome's look. For each land kind:

- **Ores**: **None**, **Fewer**, **Normal** or **More** for each ore.
- **Structures that may start here**: tick the villages, temples and other structures allowed in it.
- **Caves and canyons carved into it (vanilla's carvers)**: carvers belong to biomes, so they are a switch of a land kind of my own; Minecraft's biomes keep theirs.
- Its look (Plains, Forest, Taiga, Snowy, Desert, Savanna, Jungle, Swamp, Badlands or Cherry: MCSuperMods' own colours and plants, never a copied biome) and its **Top block**.

These changes act in this world type only.

## The Nether and the End

A design also says what its World Type's Nether and End are. Choose **The Nether** or **The End** above the map: the map draws that dimension of your world type, and the controls on the left show its group. A design made before has Minecraft's own Nether and End, and keeps them until you change them.

**What the Nether is**:

- **Minecraft's Nether** (at first): the game's own Nether, as in every world.
- **Minecraft's Nether, my own biomes**: the game's own Nether land with your choice of its five biomes (Nether wastes, Soul sand valley, Crimson forest, Warped forest, Basalt deltas), mixed with shares or one biome everywhere, under **Which Nether biomes and how much of each**.
- **MCSuperMods Nether**: a Nether of its own, made from its controls: **How open** (More rock to More open: how much of it is open caverns), **The lava sea** (the height of the lava sea, y 16 to 48), **The roof** (how high the bedrock roof is, y 96 to 320), **The rock** (Netherrack, Blackstone or Basalt), **How big are the biomes** (Small to Huge) and the biome mix.

Whatever you choose, portals link as in any world (one block in the Nether is eight in the overworld), and the Nether's rules stay: beds explode, water dries up, piglins stay piglins. The Nether's biomes keep their own plants, fortresses and bastions; a world type cannot change them. A roof above 256 gives the Nether a dimension type of its own, which states every one of the Nether's rules itself; up to 256 it is Minecraft's.

**What the End is**:

- **Minecraft's End** (at first): the game's own End, as in every world.
- **An End of my own**: Minecraft's islands with **How much outer island land** (Less land to More land: the islands far out, from about 1,100 blocks from the middle) and **The outer biomes** (one or a mix of End highlands, End midlands, Small End islands and End barrens, or where Minecraft's End lays them).

The middle island, its pillars and crystals, the dragon fight, the exit portal and the gateways stay Minecraft's: checked in the game on both versions, the dragon, the ten pillars with their crystals, the exit portal after the fight, the gateways and End cities all work in an End of your own.

What the map needs: **MCSuperMods Nether** draws without your Minecraft folder. **Minecraft's Nether**, **Minecraft's Nether, my own biomes** and every End need it, since they are made from Minecraft's own files. **Walk in it** on **The Nether** or **The End** walks in a Nether or End of the design's own; on Minecraft's own it is greyed out, with the line "Walk in it is for a Nether of this world type's own; this one is Minecraft's, the same in every world."

An MCSuperMods Nether gives each biome its floor as Minecraft does: crimson or warped nylium in the forests, soul sand and soul soil in the soul sand valley, basalt and blackstone in the basalt deltas, and **The rock** in the nether wastes, with soul sand and gravel along the lava sea. **The rock** lies under every floor and makes up the walls.

The example **Crimson Isles** (**Help → Examples…**, under Worlds) is the Islands world with an MCSuperMods Nether of crimson forest, soul sand valley and basalt deltas; its End is Minecraft's.

## Minecraft's land, reshaped

**Minecraft's land, reshaped** uses the game's own land and changes only what can be changed soundly: the **Land shape** (Minecraft's own, Large biomes or Amplified), the **Sea level**, **Fewer caves**, **How big are the biomes**, **Warmer or colder**, **Wetter or drier** and the biome mix. The other controls (Coastline, How jagged, How flat are the lowlands, Rivers, more caves, cave scale, underground water, How deep the deepslate starts and the world's height) are hidden for it: on Minecraft's own land they would move the biomes off their land (ocean biomes over land) or fill the world to the top, and its land is built for the overworld's height. The screen says this beside the kinds of land.

Its map needs your Minecraft folder (Settings, Game locations), and its biomes show once you have pressed **Play** once for that version, as with **Like Minecraft**. While you drag, the map draws the biomes and follows with the height when you let go.

## The map

The map is the [live world map](live-world.md): **Overworld**, **The Nether** and **The End**, then **Biomes**, **Height** and **Side cut**, the **Seed** (type one or **Roll a new seed**), **X**, **Z** and zoom. While you drag a control the map draws a coarse picture about ten times a second; when you let go, the full map follows. Hover the map to see the biome and height at a place.

- **Walk in it** opens [Try it](try-it.md#my-world-generation) on the ground **My world generation** with this world type, at the map's seed and place (as saved), in the dimension the map shows (a Nether or End of the design's own). Without your Minecraft folder a design of your own (Blank included) is walked in with the same stand-ins as the map (see below), and Try it shows the same note.
- **Compare with vanilla** puts Minecraft's own overworld beside it. It needs your Minecraft folder.
- **Carved caves**: the **Side cut** draws the caves and ravines that carvers cut, about right: the right amount and size, but the game carves them in other places. **Carved caves**, a switch under the cut, turns them off and on; Try it's ground carves them too. The maps from above (**Biomes**, **Height**) do not, and say "Carved caves are not drawn on this map: the Side cut and Try it draw them." Carvers belong to biomes: a land kind of my own's switch **Caves and canyons carved into it** changes the Side cut and Try it. The carvers your biomes name are Minecraft's, read from your Minecraft folder, or your project's own carver files, which the designer's cut lays in too. When nothing can be carved, the line under the switch says why and names the missing files (without your Minecraft folder, that can include Minecraft's river biome).
- The notes under the map say what the picture leaves out.

Without your Minecraft folder, a world made only of MCSuperMods land draws in full: the presets **Islands**, **Tall mountains**, **One biome everywhere**, **Caves only** and **Empty sky**, and the worlds the Make a world flows write. **Blank**, and any design once a control makes it a world of your own, name a few of Minecraft's own land files by id (the bedrock floor, the big ore veins and the underground water's noises); until your Minecraft folder is set up, the map draws them with MCSuperMods' own stand-ins and says so in a note under the map ("Approximate without your Minecraft folder: ..."), so the bedrock, the ore veins and the water underground are approximate there. The same goes for **Walk in it** (Try it's **My world generation**) and the preview panel's world map: both draw such a design without the folder, approximately, with the same note. Your world in the game uses Minecraft's own files either way. **Like Minecraft** and **Minecraft's land, reshaped** need the folder.

## See the files, and making them your own

A design writes ordinary world generation files: the World Type, its land settings, density functions, noises, the World Type list entry and its English name, and a dimension type only when the height differs from the overworld's.

- **See the files** lists them by kind. Open one to read it as the game reads it, read only, under "Made by the world design <name>". It cannot be edited there: change the design's controls instead. **Open the World designer** on that banner goes back to the controls.
- **Make them my own files** turns the design into ordinary elements of those kinds, which the detailed Studios (the Biome Studio, the Dimension Type Studio and the forms) edit one by one, and removes the design. It is one way: changes to those files cannot be read back as slider positions, so the World designer cannot open them again. The button says so first, with **Make them my own files** and **Keep the design**. **Undo** puts the design back.

## Worlds made before the World designer

The Make a world flows (**Islands**, **Tall mountains**, **One biome everywhere**, **Caves only**, **Empty sky with a start island**) now write a world design. It writes exactly the same files as the flow wrote before, byte for byte, so worlds already made in Minecraft from them stay the same.

A world a flow made before this version is a set of loose files. When you open its World Type, land settings, density functions, noises or dimension type, a banner says "<name> was made by Make a world > <flow>. Open it in the World designer to change it with its controls: it becomes one world design that writes the same files." **Open in the World designer** makes that one design and opens it, as one step: **Undo** brings the old files back. A world whose files you have edited since gets no banner and stays with the detailed Studios.

### A World Type the flows did not make

A World Type you made by hand, one a flow made whose files you have edited since, or one brought in from a data pack, cannot open in the World designer exactly. Its banner says "<name> was not made by Make a world, so it cannot open in the World designer exactly. It can open at the nearest preset: a card shows your map beside the design's and what changes before anything does." **Open in the World designer (nearest)** opens a card:

- MCSuperMods reads what it can from your files (the kind of land, the sea level, the height, the biomes and how much of the map each covers), lays it over each preset (Blank, Islands, Tall mountains, One biome everywhere, Caves only, Empty sky and Like Minecraft) and draws them all at three seeds. The preset whose map is most like yours is the nearest.
- The card says "The nearest preset is <preset>. About N % of the map stays the same." and shows your map and the design's side by side, with **Biomes** and **Height**. Below half, it first says "This will look quite different."
- **What changes** lists what the design does differently in plain words (for example that your own land settings are replaced by the design's, that the world height becomes the overworld's, or that biomes the designer does not offer are left out), and **What it replaces** lists the files the design takes the place of.
- **Open as a design** puts one design in their place and opens it, as one step: **Undo** puts your files back as they were. **Keep my files** changes nothing.

Without your Minecraft folder, a world on Minecraft's own land cannot be drawn: the nearest preset is picked from its settings alone and the card says so. A World Type that lists no Nether or no End gets Minecraft's own in the design.

Some World Types are not offered, and the banner says why in a sentence: a flat world ("... is a flat world. The World designer makes land from noise, not flat layers, so it stays with its files."), a debug world, one whose overworld is not made from noise, one with a Nether or End of its own ("... has a Nether of its own, which a world design cannot hold yet, so it stays with its files.") and one with a dimension of its own beside the three.

## In the game

- Choose the World Type under **More > World Type** when you create a world. It applies to new worlds only: a world made before keeps its land.
- The Nether and the End of a designed World Type are Minecraft's own unless the design gives it its own ([The Nether and the End](#the-nether-and-the-end)). Portals link both ways, fortresses and bastions start where the design's Nether biomes allow, and the dragon fight works in an End of your own.
- A world type of your own generates somewhat more slowly in the game than Minecraft's own land, because its land is worked out from MCSuperMods' own recipe exactly as the map draws it. Measured on the game, a chunk of it took about 1.4 times as long as Minecraft's on average and about 3 times as long at the median: on 26.3, 73.4 ms against 53.1 ms on average and 67.0 ms against 20.8 ms at the median; on 26.4 (measured on its test version, 26.4-snapshot-7), 71.2 ms against 54.9 ms and 59.9 ms against 20.1 ms. The worlds the Make a world flows write keep the files they always had and generate as fast as before.
- On Minecraft 26.4 the same design gives slightly different biomes than on 26.3, over the same land: the game itself places them a little differently there.
- A world with its own height (another **Lowest block** or **Highest block**) gets a dimension type of its own, which follows the overworld's day and night, sky and beds, and has the overworld's sky, fog and clouds. Checked on the game on 26.3 and 26.4 (its test version, 26.4-snapshot-7) in a world 512 blocks high from y -128: beds let you sleep at night, not by day, and Nether portals built at y -110 and at y 330 light and lead to the Nether and back.

## Limits

| What | In plain words |
|---|---|
| **The map is about right** | Trees, plants, ores and structure markers are about where the game puts them; buildings are not drawn ([The live world map](live-world.md#limits)). |
| **Carved caves are about right** | Caves and ravines that carvers cut are drawn on the **Side cut** and in Try it with the right amount and size, but not in the game's places; the maps from above and the rough first picture never draw them, and Try it carves only its window. |
| **Biomes on 26.4** | Biome borders are about right only, and the game gives the same design slightly different biomes there. |
| **Minecraft's biomes keep their ores and structures** | Change them in a land kind of my own; the change acts in this world type only. |
| **Make them my own files is one way** | Undo brings the design back; afterwards the World designer cannot open those files. |
| **New worlds only** | A World Type is chosen when a world is created; existing worlds keep their land. |
| **The Nether's biomes are Minecraft's five** | They keep their own plants, fortresses and bastions; there are no Nether land kinds of my own, and the End's biomes are Minecraft's. |
| **The End's middle stays Minecraft's** | An End of my own changes the outer islands and their biomes; the middle island, its pillars and crystals, the exit portal and the gateways are Minecraft's. |
| **The outer End biomes on 26.4** | There an End of my own lays its outer biomes only about 80 % as the map draws them (on 26.3 all but exactly); the land is the same, and the map says so. |
| **Some Nethers and Ends need your Minecraft folder** | **Minecraft's Nether, my own biomes** and every End are drawn from Minecraft's own files; **MCSuperMods Nether** draws without them. |
| **A World Type the flows did not make opens at the nearest preset** | Not exactly: the card shows how much stays the same and what changes before anything does. Flat and debug World Types, and those with a Nether, End or other dimension of their own, are not offered. |
| **Some maps need your Minecraft folder** | Like Minecraft and Minecraft's land, reshaped need it, and their full biome layout one Play first; a design of your own draws without it, its bedrock, ore veins and underground water approximate until it is set up. The Showcase card **Design your own world** draws Four Climes the same way; none of those can be seen from above. |
| **A design is not a game's world** | A game picks a design as **My own world type** in its world setup ([Game modes](game-modes.md#how-my-world-starts)). |
| **Minecraft's land honours only some controls** | The land shape, the sea level, fewer caves, the biome size, warmer or colder, wetter or drier and the biome mix; the rest are hidden for it. |

## Where next

- [The live world map](live-world.md): the map, Seen in, Compare with vanilla and Walk in it.
- [Worldgen](worldgen.md): biomes, features and dimension types in the detailed Studios.
- [The Creator](creator.md#make-a-world): the Make a world flows.
- [Try it](try-it.md#my-world-generation): walking in your world.
