# Structures

This guide shows how to bring a structure you built in Minecraft into MCSuperMods, wire its jigsaw blocks into template pools, make it generate in the world and export it again as `.nbt` or `.schem`. It assumes you know the basics from [Getting started](getting-started.md).

A data pack structure has four parts, each an element in your project:

| Part | Element kind | Sidebar group | What it does |
|---|---|---|---|
| Structure template | structure template | **Structures** | The blocks of one piece, saved as `data/<namespace>/structure/<path>.nbt` |
| Template pool | `template_pool` | **Worldgen** | A weighted list of pieces a jigsaw block can pick from |
| Structure | `structure` | **Worldgen** | The jigsaw structure: its start pool, size, biomes and terrain fitting |
| Structure set | `structure_set` | **Worldgen** | How often and how far apart the structure generates |

A biome tag (in the **Tags** group) says which biomes the structure may start in.

The quickest way to see all of this working is the **Jigsaw village-style structure** starter: choose **More → Start from a ready-made mod…** on the toolbar, then pick it under Themed content. It makes a small hamlet of a hut, streets and lamp posts that generates in every vanilla forest. **Custom biome with a jigsaw structure** adds the same hamlet to a custom biome (see [Worldgen](worldgen.md)).

## Ids are unique across kinds

Every element in a project has its own id, whatever its kind. In Minecraft a structure and its structure set may share a name, because they live in different folders, but in MCSuperMods they cannot. The starters therefore give linked elements different ids: the structure `hamlet` and its structure set `hamlets`, the configured feature `amber_tree` and its placed feature `amber_tree_placed`.

Some templates start a link pointing at the new element's own id (a structure set's structure, for example). Their description says so: after creating the element, point that field at the real element.

## Import a structure

1. Build the piece in a Minecraft world and save it with a structure block (see [Jigsaw blocks in the game](#jigsaw-blocks-in-the-game) below). The game writes it to `saves/<world>/generated/<namespace>/structure/<name>.nbt`.
2. In MCSuperMods choose **File → Bring in a building…**. Its **More options** in the **Import structure** dialog lists the **Supported files**: structure templates (`.nbt`) and Sponge schematics (`.schem`, as written by WorldEdit and other tools).
3. With more than one part of your mod, choose the **Namespace** under **More options**. Then **Choose files…** and pick one or more files.

Each file becomes a structure template named after the file (lower case, spaces as `_`), listed under **Structures**. A file whose element already exists is skipped; one undo removes the whole import. A file saved by a newer game than the project's target gets the `structures.newer-data-version` note in **Problems**.

Builds you saved in a world of Play or Play my game need no file picking: the dialog's tab **From my test worlds** lists them under **Bring builds from my test worlds**, and **Bring builds** imports the ones you tick ([Maps](maps.md#bring-builds-from-my-test-worlds)).

To update a template after rebuilding it in the game, select it and choose **Replace from file…** in the Structure Studio. The element keeps its id, so pools that use it keep working; one undo restores the old blocks.

## The Structure Studio

Select a structure template to open the Structure Studio. The **Preview** tab of the dock shows the template in 3D (with your vanilla assets extracted; blocks without a model are drawn with a checker texture).

The main part holds what most people change: **Chests and containers**, **Command blocks**, **Redstone in this building** and **Try a processor list on it**. Two parts show their title and what they are for, with the rest under their **More options**:

- **What it is made of** ("Its size and the blocks it is built from, with how many of each."): the **Size**, the number of **Blocks**, the **Palette entries** and the **Jigsaw blocks**, then every block by name with how many times it is used; the blocks' ids are under its More options.
- **Jigsaw blocks** has one card per jigsaw block: **Pool** (with whether the pool is In project, Vanilla or Missing), **Name**, **Target**, **Final state**, **Joint**, **Placement priority** and **Selection priority**.
- **Export structures (.nbt)…** and **Export structures (.schem)…** export every structure template in the project, as described in [Export structures](#export-structures).
- **Redstone in this building** (when the template holds a redstone part) lists the parts in plain words and lets you change their settings; the preview's **Run its redstone** runs them ([Redstone](redstone.md#run-its-redstone)). The **Redstone showroom**'s **Put it in a building** copies a working contraption into a building.
- **Try a processor list on it** opens the processor list view under the button, on this building, with your mod's processor lists to pick from (see [Try a processor list on a building](#try-a-processor-list-on-a-building)).
- **Every setting**, below the parts, shows the whole element as a form.

Blocks themselves cannot be edited in MCSuperMods: change them in the game and use **Replace from file…**. Only the first palette is read when a file has several random palettes.

## Chests and containers

In the Structure Studio's main part, **Chests and containers** lists every chest, barrel, shulker box and other block with an inventory in the template, by name and place. For each:

- **Loot table** fills it from a loot table, yours or Minecraft's (**None: only the items below** for none). The loot is rolled when a player first opens it; the items below are there as well. **Loot seed (empty: a new roll each world)** makes the roll the same every time.
- The items: an **Item**, **How many** and the **Slot** for each, **Add an item** for another.

Each change is one undo step, and everything else the block holds is kept. A start island's chest in a Skyblock is set here ([Game modes](game-modes.md)). To add a chest, place it in the game, save with a structure block and use **Replace from file…**.

## Jigsaw blocks in the game

A jigsaw structure is made of pieces joined at jigsaw blocks. A jigsaw block in one piece (the opening) asks a template pool for a piece, and joins it at a jigsaw block of that piece whose name matches.

1. In a creative world with cheats, run `/give @s minecraft:jigsaw` and `/give @s minecraft:structure_block`.
2. Build the piece. Place a jigsaw block where another piece should attach, its front facing out of the piece.
3. In the jigsaw block's screen set the target pool (`<namespace>:<pool>`), its name, the target name (the name of the jigsaw block in the next piece that it should join), what it turns into once placed (often air or the block around it) and the joint type (rollable or aligned, for upward or downward facing jigsaws).
4. Put a structure block in Save mode at a corner, give the structure a name such as `<namespace>:village/hut`, size it around the piece (at most 48 blocks per axis; Detect helps) and save.

You can also leave these fields blank in the game and fill them in the Structure Studio's **Jigsaw blocks** cards after importing: **Pool** is the target pool, **Name** this jigsaw's name, **Target** the name it asks for, **Final state** what it turns into, and **Joint** the joint type.

## Pools and connections

Select a template pool to open the Template Pool Studio. Its main part is **See it assembled**, with **Assemble from here** ([See it assembled](#see-it-assembled)). The other parts show their title and what they are for, with everything in them under their **More options**:

- **When nothing fits** ("The pool tried at the edge of the structure, or when no piece here fits.") holds the **Fallback pool**, which is used when a piece does not fit or the structure has reached its size limit. Terminator pools (small pieces that open no further jigsaws) make good fallbacks.
- **Pieces** ("The buildings this pool picks from, each with how often it is picked.") lists the pool's elements. Each has a **Weight** (how likely it is picked), an **Element type** (a single structure template, a list, a feature or the empty element), the **Location** of the structure template, its **Processors** (a processor list, for example one that mosses some cobblestone) and its **Projection** (`rigid` keeps the piece's shape, `terrain_matching` follows the ground, as paths do). Use **Add piece**, the move buttons and remove to change the list.
- **Connections** ("How the jigsaw blocks of this pool's buildings join on to other pools.") shows, for every jigsaw block in the pool's pieces from your project, the pool it asks for (In project, Vanilla or Missing) and whether that pool has a piece with a jigsaw of the right name: "<target> found", "No jigsaw named <target>", or "Not checked" when the pool is a vanilla one.
- **Used by** ("The structures and pools in the mod that start from or join on to this pool.") lists the structures that start with this pool and the pools whose pieces point their jigsaws at it; select an id to go there.
- **Every setting**, below the parts, shows the whole element as a form.

The **Problems** tab warns about the same things: `structures.jigsaw-target-missing` when no piece of the target pool has a jigsaw of that name, and `structures.pool-empty` when a pool has no pieces and no fallback.

## See it assembled

A template pool, a jigsaw structure and a processor list each have a live view: MCSuperMods puts the pieces together, or runs the processors, from your project's files and draws the result in 3D. The view is drawn again a moment after every edit. These views are **About right**: the game puts its pieces together in its own random order, so they show a building your pools can make, not the one in your world. See [Limits of the assembly views](#limits-of-the-assembly-views).

### Assemble from here

Select a template pool and open the **Preview** tab, or press **See it assembled** in the Template Pool Studio to open the same view under the button. **Assemble from here** takes a start piece from this pool and joins on everything its jigsaw blocks reach, pool by pool.

- **How deep** says how many joins away from the start piece it goes, from 1 to 20 (4 at first), like a structure's size. The pieces stay within 80 blocks of the start, the distance most of Minecraft's own jigsaw structures use.
- **Seed** is the number the random picks start from; **New seed** picks another. The same seed always gives the same building, and the seed is shared with the other live views.
- **Play** puts the pieces on one after another (**Pause** stops it), and **Step** adds one more piece. The newest piece's two jigsaw blocks that met are lit. **Start over** goes back to the start piece. Beside them, "12 of 30 pieces" counts how far it has gone.
- **The list of steps** names every piece as it is placed ("Piece 2: Hut, joined to piece 1") and every piece that was tried and did not fit, with the reason in plain words: no jigsaw block on it has the name the other jigsaw asks for, it would overlap a piece already placed, it would reach too far from the start, it would be too high or too low, the depth limit was reached, or its building file or pool could not be found. A jigsaw block whose pool gave the empty piece is listed as left empty.
- **A piece of several parts** (a list element in the pool) draws every part in the same place and turn.

A structure shows the same view titled **Assembled**: its whole building from its start pool, at its own size and distance limit. Only jigsaw structures are put together here; any other kind of structure says "This kind of structure is built by the game itself."

When a pool names Minecraft's own pieces or pools (a village street, for example), they are read from your own Minecraft, never copied into your project; without your Minecraft folder set up the view asks you to set it up. Without 3D drawing on your computer, only the list of steps shows.

### Try a processor list on a building

A processor list changes blocks as a piece is placed: it mosses some cobblestone, ages stone or leaves blocks out. Select a processor list and open the **Preview** tab, or press **Try a processor list on it** in the Structure Studio.

- **Building** picks the building to try the list on: first the ones a pool of your mod places with this list (marked "placed with this list"), then Minecraft's own (with your Minecraft folder set up), then your mod's other buildings. From the Structure Studio, the building is the one you are editing and the picker lists your processor lists instead.
- **Swipe line** moves a line through the building: left of it is the building **Before** the list, right of it **After**.
- "18 of 240 blocks changed" counts the changes, and each processor has a row in plain words ("Swaps blocks by rules", "Ages stone blocks", "Keeps protected blocks") with how many blocks it changed and how close it is to the game.
- Processors that pick blocks at random use the **Seed**; the game draws its own, so the blocks picked in your world will differ.
- **More options** sets what is around the building (air, water, lava or stone) and the height of its floor.

A block a processor leaves out shows as empty: the world's own block stays there in the game.

### Walk in it

A jigsaw structure's view has **Walk in it**: it opens [Try it](try-it.md) with that building, at the view's seed, as the ground, so you can walk through it. If you have changed the test area, Try it opens its ground picker on the building first, so nothing is replaced without your say. The building is also on Try it's ground picker: **One of my buildings** lists your jigsaw structures under "Put together from your pools:".

In Try it the building stands on a flat floor. A building larger than the test area is cut to a window around its start piece: the notes say how many pieces are shown ("3 of 4 pieces shown (1 cut at the edge).") and the preview panel shows it whole. Chests and other containers are placed empty (the game fills them from their loot tables), and mobs in the pieces are only in the game.

On the ground **My world generation** ([Live world generation](live-world.md)), your jigsaw structures stand on the land where the map's markers are: up to four buildings nearest the middle, each at its start height (about right where the structure sets a range). They stand level, as on the flat floor.

### Limits of the assembly views

The views are previews, not the game. **Play** is the real check.

| Limit | In plain words |
|---|---|
| **A building your pools can make, not your world's** | The game picks its pieces in its own random order, so the same seed gives another building in your world. Every join the view makes is one the game also accepts, and the number and depth of pieces over many seeds were checked against the real game on MSM's own test pools. The view says "A building your pools can make. The one in your world will differ." |
| **Only jigsaw structures are put together** | Other kinds of structure (strongholds, mineshafts, temples and the like) are built by the game's own code. Their view says "This kind of structure is built by the game itself." |
| **Minecraft's own pieces need your Minecraft folder** | They are never shipped. Without your Minecraft folder set up, a pool that names them asks you to set it up. |
| **Some processors are only in the game** | Each processor's row says how close it is. A processor marked **Only in the game** leaves the building unchanged in the view. |
| **The floor is flat** | There is no land under the building, so pieces that follow the ground and the land the game shapes around a building do nothing here: every piece sits level. On My world generation buildings stand level on the land too. |
| **Plants and features in pieces are left to the game** | A pool piece that is a feature (a tree or a plant) keeps its place in the assembly and is listed as "A plant or feature (placed by the game)", but it is not drawn. |
| **Mobs and chest contents are not placed** | Containers are placed empty and mobs are only in the game; Try it's notes count them. Roll a chest's loot table in its own live view ([Live views](live-views.md#loot-tables)). |
| **Big buildings are cut in Try it** | Try it's test area is 48 by 48 blocks and 32 high, so a larger building shows a window of it; the preview panel shows it whole. |
| **Very large buildings stop at 500 pieces** | Putting together stops at "Stopped at 500 pieces." **Raise the limit** adds 500 more, up to 5,000. |

Pieces grow in the order of the jigsaw that placed them: its placement priority, highest first.

## Make a structure generate

A structure generates only when all of these are in place:

1. A **structure** whose start pool is your first pool. Use the **Jigsaw structure** template under **Add from the full list…** (category Structures) and set its start pool, its biomes (a biome tag such as `#<namespace>:has_structure/<name>`), its size (how many jigsaw steps away pieces may be) and the terrain adaptation (`beard_thin` blends the ground under it).
2. A **structure set** that lists the structure. Use **Structure set (random spread)**: `spacing` is the size of the grid cell in chunks with one attempt per cell, and `separation` the minimum distance in chunks; separation must be less than spacing (`structures.set-spacing`). A structure in no set reports `structures.unplaced-structure`.
3. A **biome tag** listing the biomes, from the **Biome tag (has_structure)** template. Listing `#minecraft:is_forest`, for example, covers every vanilla forest.

**Existing worlds and new worlds.** Structure sets are read when a world opens. Install the data pack, close the world and open it again (`/reload` is not enough): new chunks then get your structure, chunks already generated do not. In a new world the structure appears everywhere from the start. Find one with `/locate structure <namespace>:<name>`; `/place structure <namespace>:<name>` places one where you stand.

## Export structures

Two exports write the project's structure templates as files for other tools or for structure blocks:

- **File → Export → Structures (.nbt) into a folder…**, or **More → Export → Structures (.nbt) into a folder…** on the toolbar, writes each structure template as `<namespace>/<path>.nbt`.
- **File → Export → Structures as Sponge schematics (.schem)…**, or the same entry in the toolbar's **More → Export**, writes `<namespace>/<path>.schem` (Sponge schematic version 3), for WorldEdit and similar tools.

Both ask for a folder, and both are disabled while the data pack has errors. The **Export structures** buttons in the Structure Studio run the same exports. The ordinary data pack export already contains every structure as `.nbt`, so you need these only outside a data pack.

## Check it in the game

The full in-game check of the sample hamlet and biome, with the exact commands and what to expect, is in the [sample worldgen README](https://github.com/MEZTKING/MCSuperMods/blob/main/fixtures/sample-worldgen/README.md#in-game-check-windows-minecraft-java-263).

## Where next

- [Worldgen](worldgen.md): custom biomes, features and World Types.
- [Templates, starters and examples](templates-and-examples.md).
- [Known limitations](https://github.com/MEZTKING/MCSuperMods/blob/main/README.md#known-limitations).
