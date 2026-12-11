# Copy a building

Copy a building brings a real build into your mod: a schematic from another tool, a box of blocks out of one of your worlds, a 3D model, or photos of a real building. You see it whole, check what changes, and add it in one step. Big buildings are split into pieces for you, and every building can be put into a world, in the game or straight into the save.

## Open it

- **File**, **Copy a building…**
- Home, under **Worlds**: the tile **Copy a building** (it needs a mod open).
- The palette or search (Ctrl+K): type "copy a building", "schematic", "litematica", "worldedit" or "import a build".
- **Import Structure…**: a `.litematic`, `.schematic` or Bedrock `.mcstructure` file, or a `.nbt` or `.schem` file over 1 MB or larger than one piece, opens Copy a building on that file. Small structure files still come in as before ([Structures](structures.md)).
- The Structure Studio's **Replace from…** on a structure template: a copy of one piece replaces the template's blocks; a larger one is added as a building.

The dialog shows four cards: **From a file**, **From one of my worlds**, **From a 3D model** and **From photos**. Each ends in the same review step and adds the same thing: one building and its pieces.

## From a file

Press **Choose a file…** and pick one file. MCSuperMods reads:

| Tool | File |
|---|---|
| Litematica | `.litematic` (every region, as one building) |
| WorldEdit, FAWE, Amulet | `.schem` (Sponge schematic versions 1, 2 and 3) |
| MCEdit and old WorldEdit | `.schematic` (numbers for blocks, turned into today's blocks) |
| Minecraft's structure block, Create | `.nbt` |
| Minecraft Bedrock | `.mcstructure` (Bedrock blocks turned into Java ones; what changes is named) |

A file can be up to 256 MB. Copy a building takes one file at a time: if you pick more in Import Structure…, it says which to bring in after this one.

## From one of my worlds

1. **World**: the worlds of every Minecraft folder MCSuperMods knows (Settings, Minecraft), grouped by folder, or **Choose a world folder…** for any world folder, a server's world included (choose the folder named in its `level-name`; its `_nether` and `_the_end` folders are read with it).
2. **Dimension**: the Overworld, the Nether, the End, or a dimension of your mod if the save has one.
3. **The box to copy**: **Around a spot** (the spot's X, Y and Z, then Wide, High, Deep and Below the spot) or **Two corners**. **Where I stood when the game last saved** puts the spot where your player was; while Play has that world open, **Where I am standing now** puts it where you stand.
4. The map shows the land from above around the box. North is up, and the yellow box is what is copied: drag it, use the arrow keys (Shift moves 16 blocks), or click somewhere else to move it there. Chunks that were never made, are not finished, or were saved by another Minecraft are marked, and the sentence under the map says what happens to them.
5. **Copy this box**.

A world the game has open is read as it was last saved, and the dialog says so. Worlds last saved before Minecraft 1.18 are shown **(too old)**: open the world in Minecraft 1.18 or newer once, then copy from it.

What comes along: blocks, chests with what is in them, signs, banners, command blocks with their commands, item frames, armour stands and paintings. Mobs, villagers, dropped items and players stay behind, and the report says how many.

## From a 3D model

Set the size and blocks first, then press **Choose a model…**:

- **Longest side in blocks**: 32 by default, 8 to 256. One block is one metre.
- **Which way is up**.
- **Inside**: **Hollow** (walls two blocks thick, the default) or **Solid**.
- **Blocks to use**: **Building blocks** (full blocks that do not fall, glow, burn or need a tool), **Wool and concrete**, **Terracotta**, or **Blocks I list** (type at least one, such as `stone` or `oak_planks`).

MCSuperMods reads glTF (`.gltf` with its files, `.glb`), `.obj` with its `.mtl` and pictures, `.stl` and Blockbench's `.bbmodel`. Each block takes the colour of the model's surface inside it, matched to the nearest block by its colour in Minecraft's own textures (from your own copy of the game, so colours need Minecraft's files in Settings).

Change any setting beside the review step and the building is made again within a moment. A model up to 16 MB is kept in your mod (never exported), so **Make it again** in the Building Studio works later.

## From photos

Give MCSuperMods one to four photos of a real building (choose, paste or drop them) and, if you like, what you know about it ("about 12 metres wide, three floors").

**What this gives, honestly:** the building's shape, size, roof and colours roughly, as a builder would sketch it from a photo. Not its details, ornaments or inside, and not exact windows. There is no 3D scan and nothing is measured from the pictures.

- **Read my photos** asks the [AI helper](ai-helper.md) to read them and fill in a plan. It needs your own key (Settings, AI helper), it costs a little on your Anthropic account, and the photos are sent only when you press it, re-encoded first so no location or camera data goes with them.
- **Without a key** the plan starts as a plain house, and you make it by hand while looking at the photos.

**The plan editor** sits beside the building view and the view follows every field. A plan has up to eight parts (**Add a part**, **Take this part out**). Each part has its **Shape** (a rectangle, L, T, U, circle or a shape of corners) and size, **Floors**, **Wall colour**, **Roof** (flat, gable, hip, shed, gambrel, mansard, pyramid, cone or dome), **Roof colour** and **Pitch (degrees)**, **Windows a side**, doors (**Add a door**), and extras: **Chimney**, **Porch** with **Steps**, **Battlements** and **Windmill sails**. Click a photo to take its colour for the walls or the roof. Floor height, overhang, the outline's own numbers, a band, corner posts and a block instead of a colour are under **More options**. Press **Next: check it** when it looks right.

## The review step

Every source ends here, before anything is added:

- The building drawn whole in block colours, with its size and how many blocks and pieces it has.
- **Turn** (a quarter at a time), **Mirror**, **Trim empty edges**, and **Move the spot**: the block that lands where you put the building, marked in yellow (the middle of the bottom by default).
- **Blocks that change**: every block this Minecraft does not have, what MCSuperMods uses instead and why ("Has a new name in this Minecraft", "An old number the game no longer knows", "Not in this Minecraft", "From another mod", "A setting this block does not have"). **Use instead…** picks another block; **Back to MSM’s choice** undoes that. Nothing is replaced without being listed here.
- **Name**, and under **More options** the id and the names of the pieces.
- **Add to project** adds the building and its pieces in one step. Undo takes it all back.

How MCSuperMods chooses a replacement: the name the game itself gives the block today; for an old file's numbers, the block that number became; then a block of the same shape (stairs for stairs, a slab for a slab) with the nearest colour; then the nearest full block by colour.

## The building in your mod

A building is one thing in My things with its pieces folded under it (**Show its pieces**). Each piece is an ordinary structure of at most 32 blocks a side, so the Structure Studio, jigsaw pools, redstone, Try it and the structure exports work on it as on any structure; a piece's Studio says **Part of a building** with **Open the building**.

The **Building Studio** shows the whole building, its size and pieces, and:

- **Where it came from**, with **Make it again** (a model or a plan is made again at once; a file or a world opens Copy a building at that source).
- **Blocks that change**, with **Use instead…** for every piece at once.
- **Export this building…**: one WorldEdit schematic (`.schem`), one Litematica schematic (`.litematic`), its pieces as structure files (`.nbt`), or a Bedrock structure (`.mcstructure`). Each asks for a folder or file; the schematic exports write every building of your mod. [Export for Bedrock](export-for-bedrock.md) also puts every building of your mod into its add-on as a Bedrock structure file, loaded with `/structure load`.
- **Walk in it**: opens [Try it](try-it.md) on the building. Try it's ground **One of my buildings** lists buildings too; a building larger than Try it's area plays the part around its spot, with "Keeps going in Minecraft" at the edge.
- **Put it in my world…** (below).

Exported mods carry four functions a building, `build/<name>` and its turned versions `build/<name>/turned_90`, `_180` and `_270`, so a building can be placed in any world with one command, with or without MCSuperMods' mod.

## Put it in my world

From the Building Studio, **Put it in my world…**:

1. **World** and **Dimension**, as in From one of my worlds.
2. **The spot**: X, Y and Z, **Where I stood when the game last saved**, **Where I am standing now** (while Play has the world open), or a click on the map. **Turn**: as it is, a quarter turn, half a turn or three quarters.
3. The view shows the land around the spot with the building see-through in it. **Show what it replaces** counts the world's blocks that would change, and warns about containers with items in them (it needs Minecraft closed).
4. **How it goes in** is chosen for you by the world's state:
   - **In the game**: when Play has the world open, MCSuperMods asks the game to build it (press Reload first if the building is new). In any other world, MCSuperMods puts your mod's data pack into the world and gives you the line to type, with **Copy**: `/execute in <dimension> positioned <x> <y> <z> run function <name>:build/<building>`. Type `/reload` first if the game has the world open. It needs cheats on (or Open to LAN with cheats); on a server an operator types it, or it is typed in the server console.
   - **Straight into the save**: only when Minecraft is closed and every chunk the building touches is finished and was saved by this Minecraft. MCSuperMods always backs the world up first (this cannot be switched off), writes the building in, and keeps what was there before, so **Take it back out** puts it back. A world MCSuperMods cannot tell is closed (macOS today) is offered only In the game.
5. **Put it in**.

**When placing in the game seems to do nothing:** a function that fails in the game is silent. Check that cheats are on (or Open to LAN with cheats), that you typed `/reload` after the data pack went in, that the spot's chunks are loaded (stand near them), and that the line names the right dimension. In Play, a building added since Play started needs **Reload** first.

## Whose builds you may share

A build you made yourself, or copied from your own world, is yours. A schematic or model someone else made is theirs: check its licence or ask its maker before you share a mod or map with it inside. A photo of a building gives you only a rough sketch, but the photo itself belongs to whoever took it. MCSuperMods fetches nothing from the web: it reads only the files and saves you choose.

## Limits

- **Photos** give a building's shape, size, roof and colours roughly, not a copy: no ornaments, no inside, no exact windows; no photogrammetry and no 3D scan. Reading them needs your own AI helper key (CL1).
- **Only your own files.** MCSuperMods does not fetch pictures, models or schematics from the web or any map service (CL2).
- **Old worlds.** Saves older than the Minecraft 1.18 layout are not read; a world of another Minecraft version than your mod's gets a building only **In the game** (CL3).
- **Straight into the save** only with the game closed, over land that is finished and was last saved by your mod's Minecraft version, and not on macOS yet (CL4).
- **Formats.** Axiom's `.bp` is not read. Bedrock `.mcstructure` is read and written, but chests' and signs' contents and creatures do not cross between the editions, and a Bedrock-only block is replaced and named (CL5).
- **Models.** No Draco or meshopt compression, no animated poses; colours by the nearest block, no textures of their own (CL6).
- **Out of worlds**, mobs and dropped items are not copied; command blocks' commands are copied as they are and named in the report (CL7).
- **Other mods' blocks** are replaced by Minecraft's own blocks, and named (CL8).
- **Size.** A copy is at most 512 by 384 by 512 blocks, 500,000 blocks that are not air, and 1,000 pieces; copy a larger build in several boxes (CL9).
- **In the game** in a world without cheats needs Open to LAN with cheats, or an operator on a server (CL10).
- **A placed building does not clear the space inside its box:** where the building has no block, the world's block stays. Put it on open ground, or clear the space first (CL11).
- **Placing in the game takes a moment.** The line you type, or Play's request, only marks the spot: the building appears from the next game tick, part by part (a large building takes a few seconds; MCSuperMods says about how long). If the land at the spot is not loaded yet, the game waits up to a minute for it. While it builds, the game forceloads the building's chunks and then lets go of the ones it forceloaded; a chunk your map already keeps forceloaded stays forceloaded. If the wait for the land is given up, the spot's chunk stays forceloaded: `/forceload remove <x> <z>` lets it go (CL12).
- **Plans** have no tapering walls, arches, dormers, balconies, or a gallery wider than its tower (CL13).
- **Pictures.** A whole building is drawn in block colours; Minecraft's textures are shown a piece at a time, in the Structure Studio, Walk in it and Try it (CL14).

## Where next

- [Structures](structures.md): the Structure Studio, jigsaw pools and making a structure generate.
- [Try it](try-it.md): One of my buildings and Walk in it.
- [Checking Copy a building](copy-a-building-check.md): the steps to try on your own computer.
- [Maps](maps.md): sharing a world with your building in it.
- [Export for Bedrock](export-for-bedrock.md): your buildings, with the rest of your mod, as a Bedrock add-on.
