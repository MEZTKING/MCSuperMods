# Drawing pictures

MCSuperMods draws pictures for you with **Blockloom**, a texture maker made alongside MCSuperMods and built into it, so it works offline, without a key and without Blockloom itself. Blockloom draws block faces (stone, cobblestone, polished stone, bricks, pillars, ores, storage blocks, machine fronts, dirt, grass, sand, gravel, planks, logs and stripped logs, doors, trapdoors, leaves and portals), plants (saplings, crops, vines, cane, lichen, dripleaf, flower pots), items (tools, weapons, gems, ingots, food, armour, bows and crossbows in each state, shields, boats and the rest), worn pictures (armour and horse and wolf armour layers, trims, banner and shield patterns, glider wings, pot faces, boat bodies and the villager's robe), the effect icon, particles and mob skins (a coat on the mob's own model). Only the lucky block and a few kinds of plant (cave vine tips and berries, cactus, bamboo, the dripleaf's top and stem), the chest boat, the robe's sash and a rough storage block get a plain placeholder in your colour, which you replace with a picture of your own, your painting, **Picture to texture**, **Start from a Minecraft texture** or **Make with AI** ([When Blockloom can't draw it](#blockloom-cant-draw-this-yet)).

The pictures are Blockloom's own drawings. They are never copied, traced, recoloured or learned from Minecraft's textures, and no Minecraft picture is read to make them. See [Limits](#limits) for what drawing does not do.

## Draw a picture

**Draw it for me** sits beside **Make it with AI** on a picture field that Blockloom can draw: a block face, a plant, an item, a worn layer, the effect icon or a particle, at its own size. You find it on:

- the **Creator's** picture fields (a stone, an ore, planks, a sword, a gem and so on);
- the **Block Studio**'s and **Item Studio**'s picture rows and texture slots;
- the **Particle Studio**, where the four drawn frames become the particle's frames in one undo step;
- the **Villager look Studio**, for the villager's and the zombie villager's clothes (a robe);
- the **texture painter**, where a pick replaces the picture on the canvas as one painter step;
- **New texture…** for a block, an item, an armour layer, leggings or an effect icon, under **Start from** ([New texture from a drawn picture](#new-texture-from-a-drawn-picture)).

Once a key for AI pictures is set, the **Draw it for me** window also offers **Make it with AI instead**.

The window says "Blockloom draws it here, without a key or the internet. You can paint over it afterwards." and asks for a **Colour**, then shows **eight variations**. **Describe it** and **Match my picture** sit between the two. Its **More options** asks the rest:

- **What is it?** Tiles with a small picture and a name for each picture Blockloom draws at the field's size: for a block, the block faces and the plants; for an item, the items; for a particle, the four particles. The tile that matches the field's name is chosen to begin with.
- **Colour.** A colour well, ten theme swatches (Ruby, Frost, Ember, Moss, Sky, Void, Sun, Coral, Amber and Storm, the same ones Surprise me uses) and, where the field knows it, **The thing's colour**. In the Creator the field knows the colour you gave the thing, and the window starts on it.
- **Finish**, for a storage block: **Gem** or **Metal**.
- **Detail**: **Smooth**, **Normal** or **Rough**, Blockloom's finish from smooth to rugged.

Click a variation, then **Use this picture**. **New looks** shows eight more; **Cancel** closes the window and changes nothing. Each pick is one undo step: **Edit > Undo** puts the old picture back, or removes a new one. A picture drawn for an empty slot becomes a new texture and the slot names it. **More options** also says where the picture is saved.

### Describe it

**Describe it** is a box for a few words about a block face (it is not offered for items, plants, worn pictures, icons or particles, which Blockloom draws from their shape and colours). The variations follow your words as you type:

- **Name a block** to draw that block instead: stone, cobblestone, deepslate, gravel, bricks, stone bricks, nether bricks, mud bricks, obsidian, dirt, grass, sand, snow, ice, moss, planks, log, leaves, netherrack, end stone, prismarine, terracotta, glass or stained glass, wool and concrete in the sixteen colours, iron, gold, diamond, emerald, redstone, lapis, netherite or copper blocks (copper also exposed, weathered or oxidized), or a gold, diamond, redstone, emerald, copper or lapis ore. A named block brings its own colours.
- **Add effects**: mossy (or overgrown), cracked, glowing, frosted (or icy), ancient (or weathered), charred (or burnt), gilded, flecks (or veins), crystals (or gems), wet and flowers. Several can go together.
- **Name a colour**: a colour next to crystals, gems, veins, flecks or glow colours them ("tiny cyan crystals"); any other colour tints the whole block ("blue stone").

For example "mossy cobblestone with cyan crystals", "cracked deepslate with glowing amber veins" or "frosted oak planks". Words that name nothing leave the picture as it is. **Colour** tints the picture; a grey keeps a block's own colours, a grass side keeps its own dirt, an ore's colour chooses which ore is drawn (cyan a diamond-like ore, red a redstone-like one, on stone or on deepslate). Banner and shield patterns and armour trims are drawn in the fixed greys the game dyes, whatever the colour.

Each picture keeps a note inside its PNG file of the words, block, seed, Blockloom's version and the colours it was drawn with, so it can be drawn again the same way, even in someone else's copy of your mod. Minecraft ignores the note.

## Eight variations and My style

The eight variations are not eight random seeds. The first is **As described**: the look you set. When **My style** is on, four are **Near my style** and three are **Something different**, so your style never shrinks to one look. With My style off you see the plain variations, as before.

### I like this

Under each variation is **I like this**. Press it on every picture you like, as many as you want; press it again to take it back. It is not the same as **Use this picture**: that puts one picture in the field, while I like this teaches **My style** your taste. Only what was liked is kept: which kind of block it was (stone, earth, wood, ore, leaves, or other), Blockloom's settings for it and its colours. Nothing about you or your mod is kept.

**More like these** draws the next page around the pictures you liked here ("Near what you liked"). It needs at least one I like this first.

### My style

**Settings > Pictures > My style** holds what your likes have taught MCSuperMods:

- **Use my style**: on or off. Until you choose, it turns on by itself once you have liked three pictures.
- How many picks it has learned from ("Learned from 5 picks.").
- **Forget my style** forgets every picture you liked, after asking.
- **Save my style as a file…** saves it as a `.msmstyle.json` file, to keep it or give it to a friend.
- **Use a style file…** takes on a style from such a file. It replaces your own.

My style is yours, not your mod's: it is kept on this computer for every mod and never inside one. A shared mod still draws the same pictures again, because each picture's own note holds what it was drawn with.

My style is used only in the **Draw it for me** window and by **Draw again with my style**. In the Creator's picture fields and the texture painter, when the picture is one Blockloom drew, the button reads **Draw again with my style**: it opens the window on that picture's block, words and colours and leans the new variations towards your style. Creator flows, starters, examples, Surprise me, Try it and the AI helper never use it, so they always draw the same pictures.

### Match my picture

**Match my picture** draws the block in the colours of a picture of your own. **Choose picture…**, or drop or paste a picture on the window: MCSuperMods takes up to eight colours from it, shows them darkest first as small swatches, and every variation is drawn in those colours, darkest shade to darkest colour. A picture with two colours gives a drawing in those two colours. It works on items, plants, worn pictures, the effect icon, particles and mob skins as well as block faces (a tool's handle keeps its own brown). **Its own colours** goes back to the block's own colours.

The picture itself is not kept, only its colours. **Keep these colours in my style** adds them to My style. A picture that is see-through all over has no colours to take, and the window says so.

## Blockloom can't draw this yet

Blockloom cannot draw the lucky block yet, nor a few kinds of plant (see the list below). Where it cannot draw a picture, the field has no **Draw it for me** and says "Blockloom can't draw this yet." with the ways that remain:

- **Make it with AI** with your own key ([AI pictures](ai-pictures.md)). It starts from the slot's placeholder, which gives the shape but no shading.
- **Choose picture…**, or paint it yourself in the texture painter.
- **Picture to texture** turns a picture of your own into a texture ([Picture to texture](creator.md#picture-to-texture)).
- **Start from a Minecraft texture** begins from one of the textures of your own Minecraft ([Start from a Minecraft texture](#start-from-a-minecraft-texture)).

This is the case for the lucky block, the cave vine's tip and berries, cactus, bamboo, the dripleaf's top and stem, the chest boat, the villager robe's sash and a rough storage block. Flows, starters, examples and Surprise me give those slots a plain placeholder in your colours.

## Where the pictures come from

The Creator, starters, examples, Surprise me, Try it's ground (when your Minecraft folder is not set up) and the AI helper draw every picture Blockloom draws (block faces, plants, items, worn pictures, the effect icon, particles and, in the Painting flow, the painting's landscape) and put a placeholder everywhere else, in the same way as the fields above. Each picture is decided by what it is, its colours, finish, detail and a number called the seed. The same choices always give the same picture, and a different seed gives another.

## Removed on 2026-12-06

MCSuperMods used to have its own, simpler drawing style beside Blockloom. It was removed on 2026-12-06 so that Blockloom is the only one that draws. Pictures already in your mods are your own files: they are never redrawn, recoloured or deleted.

### Draw a skin

**Draw its skin** in the Mob Studio was removed on 2026-12-06 and came back the same day, drawn by Blockloom: **Draw…** beside the skin opens the same window as every other picture (eight variations, **I like this**, **More like these**, **Match my picture**, **My style**) and paints a coat (fur, scales, smooth, stone, slime, metal, cloth or planks, picked under **Finish**) on the mob's own model, with a face on its head and the saddle in leather. A mob shaped like a player gets Blockloom's own player-skin layout; every other model is painted box by box. The Creator's mob flows have **Draw it for me** on their skin field too. **Make a skin with AI**, **Start from a Minecraft texture** and a picture of your own still work ([Entities and models](entities-and-models.md#the-entity-studio)).

### Particle frames

**Draw frames…** in the Particle Studio was removed on 2026-12-06 for the same reason. Since Blockloom draws particles, the Particle Studio has **Draw it for me** again: the four drawn frames become the particle's frames in one undo step. You can still add your own frames with **New picture**, start from a Minecraft texture or make them with AI ([Particles](particles.md#pictures)).

### Block picture style

**Settings > Pictures > Block picture style**, which chose between Blockloom and the earlier **Classic** look, was removed on 2026-12-06, with the same choice in the Draw window. Blockloom draws every block now. **My style**, in the same place, is what remains: it leans Blockloom's pictures towards the ones you liked.

## New texture from a drawn picture

**New texture…** (the brush beside the namespace's assets heading) asks **Start from**: **Blank**, or **Drawn picture** for a block, an item, an armour layer, leggings or an effect icon. With a drawn picture the button reads **Draw…**; you pick the look in the same window, and the picture opens in the texture painter to change before you **Save**. A mob skin or a painting larger than one block says "Blockloom can't draw this yet." and starts blank, from a Minecraft texture or from AI.

## Start from a Minecraft texture

You can also start from one of Minecraft's own textures and draw on it. **Start from a Minecraft texture…** sits in the texture painter, in the Block and Item Studios' picture rows and texture slots, in the Mob Studio beside the skin and on each frame of the Particle Studio; **New texture…** offers it under **Start from** as **A Minecraft texture** (the button then reads **Pick…**).

It opens a picker of the textures in your own Minecraft. They are listed by name, made from the file names (Stone, Stone bricks, Full (heart)), in the folders your game has (**Blocks**, **Items**, **Mobs**, **Armour**, **Particles**, **Screens and icons**, **Paintings**, **Sky and weather**, **Screen effects**, **Maps**, **Grass and leaf colours**, **Letters**, **Effect icons**, **Armour trims**, **Palettes** and **Title screen**), with a search box and small pictures drawn pixel-sharp as they come into view. Ids such as `minecraft:block/stone` show only inside a **More options**. A moving texture (water, lava, fire) says **Moving**. Pick one and it becomes the start of your own picture: in the painter it replaces the canvas at its own size as one painter step (**Undo** in the painter takes it back), and elsewhere it is written as one undo step.

A moving texture is a strip of frames, one under another. It opens as the whole strip, as the painter shows any strip. When you save it while it is still a strip, MCSuperMods writes its own `.png.mcmeta` beside it with the same frame timing, so it moves in the game too.

The pictures come from your own Minecraft: MCSuperMods reads them from the game you set up in **Settings** (the same files the previews use) at the moment you pick, and ships none. Without the Minecraft folder set up, the picker says "Minecraft's textures come from your own Minecraft: set up the Minecraft folder first." with **Set up Minecraft folder**, which opens Settings. What you save is your own picture in your own project.

## Change a Minecraft texture

To paint over one of Minecraft's own pictures for the whole game, a resource pack override, use the picker of Minecraft's files: Home's tile **Change something in Minecraft** under **Looks and sounds**, or **Change a Minecraft texture…** in the command palette (Ctrl+Shift+P), which opens it on **Pictures**; the search finds it too. The picker also changes sounds, words, recipes, drops and the rest of Minecraft's files ([Change anything in Minecraft](change-minecraft.md)).

Pick a picture (stone, dirt, a sword, a mob, the sky, a button) and choose **Change this in Minecraft**: it opens in the painter, titled for example "Change how Stone looks in Minecraft". Paint it and **Save**: MCSuperMods saves it in your project at the same place as the game's own (`assets/minecraft/textures/block/stone.png`), in one undo step, so the resource pack replaces the game's picture with yours. **Undo** removes it again. If your project already changes that texture, the button reads **Open my change** and the painter opens on your version.

Minecraft's own `.png.mcmeta` beside a picture is copied with it: a moving picture keeps its frames and timing, and a screen picture keeps how it stretches and its border (without it the game would stretch your button). If you change a strip to another size or number of frames, MCSuperMods writes its own sidecar instead.

The resource pack export and **Install** carry your picture; turn the pack on in Minecraft's **Resource Packs** screen to see it. Previews of your own blocks and items that use the texture show your version. Above a changed picture in the list of pictures and sounds, **Changes Minecraft** opens **Compare with Minecraft's** (the two pictures side by side) and **Put Minecraft's back**.

## Draw it for me

On a picture Blockloom draws, **Draw it for me** draws it: pick the **Colour**, pick one of the eight variations and **Use this picture**. The mod's own things are already drawn when you make them ([Plain words and More options](more-options.md)); this is for choosing another look afterwards.

## Drawing, painting, Picture to texture and Make with AI

Five ways to get a picture, which you can mix:

- **Draw it for me** makes a block face, plant, item, worn picture, icon or particle with Blockloom. It works offline and costs nothing.
- **Paint this texture** (the texture editor) changes any picture pixel by pixel. Paint over a drawn picture or a placeholder to make it yours ([Replacing the placeholders](creator.md#replacing-the-placeholders)).
- **Start from a Minecraft texture** begins from one of the textures of your own Minecraft ([Start from a Minecraft texture](#start-from-a-minecraft-texture)).
- **Picture to texture** turns a picture of your own into a texture ([Picture to texture](creator.md#picture-to-texture)). It does not make the picture look like Minecraft.
- **Make with AI** makes a picture from a description with your own key, Retro Diffusion by default ([AI pictures](ai-pictures.md)). It starts from Blockloom's drawing of a block it draws, or from the slot's placeholder for anything else, checks each result's outline and colour against that start, and falls back to it when the service gets it wrong. It is on offer for every picture, including the ones Blockloom cannot draw.

## Limits

- **Not everything yet.** 100 of the 101 kinds of picture are drawn, and mob skins; the lucky block and a few finishes (see [Blockloom can't draw this yet](#blockloom-cant-draw-this-yet)) get a plain placeholder until Blockloom supports them.
- **Armour covers the face.** Blockloom's armour layer paints the whole helmet front and the whole leg for boots, so a worn helmet hides the player's face; paint the face opening clear if you need it.
- **Make with AI starts from a placeholder** for the pictures Blockloom cannot draw, so it gets the shape but not the shading to start from.
- **My style learns by simple counting.** It leans towards the settings and colours you liked; it does not invent new kinds of block.
- **Match my picture takes colours, not shapes.** The block keeps its own pattern; only its colours come from your picture.
- **Blockloom takes one colour at a time.** Richer colour control waits on Blockloom itself.
- **Describe it is only for block faces.** My style and Match my picture work on everything Blockloom draws; words steer only block faces.
- **The checks measure, they do not judge.** MCSuperMods measures each Blockloom picture (colours, light and dark, seams, speckle) to catch a picture that gets worse; whether it looks good is still for your eyes.
- **Vanilla-like, not vanilla.** Drawn pictures are in a similar style, not the same pixels: the drawing never copies, recolours or learns from Minecraft's textures. To start from Minecraft's own picture, use [Start from a Minecraft texture](#start-from-a-minecraft-texture), which reads it from your own game when you ask.
- **Nothing is redrawn by itself.** Projects you made before keep their pictures. Only what flows make from now on is drawn, and **Draw it for me** or **Edit in Creator** redraws one on request.
- **Minecraft's sizes only.** Blockloom draws each picture at the size Minecraft uses for it (16 by 16 blocks and items, 64 by 32 armour, 8 by 8 particles and so on). There are no high-resolution drawn pictures.

## Where next

- [The Creator](creator.md): the flows that draw their pictures.
- [Blocks and items](blocks-and-items.md): the Block and Item Studios.
- [AI pictures](ai-pictures.md): pictures from a description.
