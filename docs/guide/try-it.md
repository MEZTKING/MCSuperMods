# Try it

**Try it** is a small test area inside MCSuperMods. You walk or fly around in it, put down and break your blocks, see how they look in every state, open your doors, grow your crops, hatch your mobs and watch your particles. It opens at once, needs no Minecraft, no launcher and no account, and it changes as you edit.

It is a preview, not the game. A strip across the top always says **Preview, not the real game.**, with a **Play in Minecraft** button for the real check ([Playing and testing](playing-and-testing.md)). Walking is roughly right, mobs only wander, commands are checked and logged but not carried out in the world, your scripts run in a closed-off sandbox with the game's own parts left out, redstone runs about right ([Redstone](redstone.md)), survival is not there, and your own world generation shows only on its own ground, about right. The full list is under [Limits](#limits).

## What it is

- An area of 48 by 48 blocks, 32 high. It starts on a plain grid floor; you can start on a flat world, a quick landscape, an area of one of your own worlds, the land your own world generation makes, or, for a game, your start island in empty sky or one of your buildings instead ([Grounds](#grounds)). You stand in the middle.
- Your project's blocks and spawn eggs are in the hotbar. Minecraft's own blocks can be placed too, for looks only.
- A clock runs the area 20 times a second, as the game does: buttons let go, pressure plates spring back, mobs wander and particles fly. You can pause it and step it.
- **What happened** lists what the area did, and what it could not do ("Only in Minecraft: …").
- Nothing is saved. The area stays while the project is open, also when you switch to a Studio and back; closing or changing the project clears it.

## Open it

- **Try it** in the toolbar, before **Play** (in a narrow window only its icon shows). 
- **View > Try it**, or **F6**.
- **File > Try it**.
- The command palette: "Try it: walk around your blocks and mobs in the app".

The first time, a card says what is real, rough and missing here, with a link to this page. **Got it** closes it for good. Choosing a thing in the sidebar or **Home** leaves Try it; the area is kept.

Try it needs WebGL. Without it the view says "Preview unavailable: WebGL is disabled." and offers **Play in Minecraft** instead.

## Keys

Click the picture first, so it takes the keys. Every mouse action also has a key, so the area works without a mouse.

| Keys | What they do |
|---|---|
| W A S D | Walk |
| Space | Jump; while flying, go up |
| Space twice, or F | Fly, or stop flying |
| Shift | Sneak; while flying, go down |
| Mouse or arrow keys | Look around (click the picture first; Esc frees the mouse) |
| Left click or X | Break a block or hit a mob |
| Right click or C | Place, open a door, press a button or hatch a spawn egg |
| 1 to 9 | Choose a hotbar slot |
| E | Choose what is in the slot |
| G | Grow the block you point at |
| P | Power the block you point at |
| Z | Pause the clock, or start it again |
| N | Move the paused clock on by one twentieth of a second |
| T or / | Open the chat box (/ starts a command) |
| F6 | Open Try it |

The same list is under **Keys** beside the picture.

Right click or C uses a door, trapdoor, fence gate or button you point at, even while you hold a block; sneak (hold Shift) to place against it instead. With a spawn egg in the hand it hatches the mob; with a block it places the block. A block is not placed where it would be inside you or a mob ("… was not placed: you or a mob stand where it would go.").

There is no sprinting. Sneaking is slower walking and does not stop you at an edge. Flying stops when you land. Invisible walls stand at the edge of the area, and a ceiling 8 blocks above it.

## The hotbar and the picker

The hotbar holds your project's blocks first, then the spawn eggs of your mobs, then your vehicles and the buckets of your fluids, in the order of their ids. **Choose…** (or E) opens the picker for the selected slot, a sheet over the left edge of the scene with one thing a line (the whole name shows when you point at a cut one): **Your blocks, spawn eggs and vehicles** (a fluid's bucket is listed there, not its liquid block), and **Minecraft blocks, for looks only**, with a **Find** box. Minecraft's blocks need your Minecraft folder ([Getting started](getting-started.md#2-first-launch-tell-mcsupermods-where-minecraft-is)); without it the picker says "Set up your Minecraft folder to place Minecraft's own blocks as props." with **Set it up**.

When you change a block in its Studio, Try it picks the change up a moment later: a new name, picture, shape or model shows in the hotbar and in the placed blocks, and the blocks stay where they are. A block you delete from the project is taken out of the area ("<Name> is no longer in the project; it was taken out of the preview.").

## The tools and the clock

Beside the picture:

- **Grow** (or G) moves the crop, sapling, berry bush, pod or stem you point at up one stage ("<Name> grew to stage N of M", then "<Name> is fully grown"). A sapling never becomes a tree here. On the plants that grow in strands and stalks ([Block types, families and plants](block-types-and-plants.md#growing-and-climbing-plants)) **Grow** is one bone meal: a strand grows longer ("<Name> grew 2 blocks longer") or ripens its berries, bamboo and a big dripleaf grow taller, a small dripleaf grows into its big one, and a lichen spreads. Sugar cane and cactus, which bone meal does not grow, grow one block per **Grow** up to their height.
- **Lightning** strikes the block you point at: a block that ages like copper goes back to its first stage and a few blocks around it one stage back, as lightning scrapes copper in the game. A lightning rod it strikes gives a redstone signal for a moment ([Redstone](#redstone)). Nothing else happens.
- **Power** (or P) turns the `powered` picture of the block you point at on or off, or its `lit` picture when it has no `powered` one ("<Name> is now powered"). It changes that block's own picture only: nothing travels to other blocks. For a real signal, place a lever, button or plate from the picker's **Redstone** group ([Redstone](#redstone)).
- **Water** puts water into the block you point at, or takes it out, when that block can hold water ([Waterlogging](#climbing-and-water)).
- **Explode** sets off an explosion at the block you point at. It breaks the blocks within 2.5 blocks. Your place and explosion rules hear it when they have no condition, or only "caused by".
- **Time and commands**, a small panel beside the picture, has **Time-lapse a day**, **Chat** and the list of your project's commands. **Time-lapse a day** lets one whole in-game day of ageing go by at once, so blocks that weather change stage ([Climbing and water](#climbing-and-water)). The panel also says how many blocks here can age.
- **Clear the area** removes every block and mob and says "You cleared the area."
- The **Clock**: **Pause** and **Go on**, **Step** (one twentieth of a second while paused) and **Speed** (from a quarter of normal speed to 8 times).
- **Smaller picture (faster)** draws at half the size. It is on by default when your computer draws without a graphics card.

Doors, trapdoors and fence gates open and close with C. Iron and gold doors and trapdoors do not open by hand ("Iron Door does not open by hand; it needs a redstone signal"). Buttons let go after 1.5 seconds (wooden ones) or 1 second, or after their own press time. Pressure plates stay pressed while you or a mob stand on them and let go 1 second after (weighted plates half a second).

Slabs, stairs, walls, fences, panes, doors and the other block types place and join as their type says ([Block types, families and plants](block-types-and-plants.md)): a slab becomes a double slab, stairs turn their corners and fences join their neighbours.

## Grounds

What the area stands on. Choose it in the first-run card (**Start on:**) or with **Change ground…** under **Ground** in the side panel. Changing the ground replaces the whole area, so when you have placed blocks or hatched mobs, Try it asks first (**Replace the area** or **Keep my area**). **Clear the area** takes away what you placed and brings the ground back as it was loaded.

- **Grid**: MCSuperMods' own floor, with nothing in the way of your blocks. The default.
- **Flat world**: bedrock, two layers of dirt and grass, like a superflat world.
- **Quick world**: a small landscape you set up:
  - **Shape**: Flat, Gentle hills, Island in water or Valley.
  - **Layers, top to bottom**: a block (chosen in the picker) and a thickness for each. The thickest layer stretches with hills and valleys (it says "(stretches)"); on flat land the layers stack exactly.
  - **Water**: on or off, and its **Level**. Grass and dirt by the water turn to sand.
  - **Trees**: None, A few or Many. Simple oak trees of MCSuperMods' own shape, only on grass, dirt and similar soil above the water.
  - **Seed**: the same seed always makes the same world; **New seed** picks another.
  - **Presets**: Classic flat, Island, Hills and Sandbox. **Save as my preset** keeps your settings under a name, on this computer for you, not in the project.
- **From my world**: an area copied from one of your own saves. Pick a world from the list (its picture, name, game folder and when it was last played; worlds that cannot be read are greyed out with the reason), then the centre: **The world spawn**, or **Here:** with a block X and Z. The area is 48 by 48 around the centre and 32 high, from 8 blocks below the ground there. Your save is only read, never changed, and a world that is open in Minecraft can still be read. What was left out (chests' contents, signs, mobs, chunks not generated yet) is listed in **What happened**.
- **My world generation**: "The land your own world makes, around where you stand." See [My world generation](#my-world-generation).
- **Empty sky**: "Your game’s start island in empty sky, holding what new players get." For a project with a game ([Game modes](game-modes.md)); see [Games](#games).
- **One of my buildings**: "One of your project’s structures as the ground, where your game puts it." Pick the building in the list; a project without any says "Your project has no buildings yet. Make one in Minecraft, save it with a structure block and bring it in."

Minecraft's blocks in a ground are props (see [Limits](#limits)). With your Minecraft folder set up they show their real pictures; without it the terrain (stone, dirt, grass, sand, gravel, cobblestone) and the wood (planks, logs, leaves) show as Blockloom's drawings and other blocks (stripped logs and wood too) are plain coloured cubes, and the panel says so with a **Set it up** link. Water and lava are always drawn as plain see-through blocks.

### My world generation

This ground is a window of the world one of your dimensions, World Types or world designs makes, worked out from your files as the [live world map](live-world.md) is. Make a world first (**Make a world** on Home, **Design my own world**, a world flow or the Dimension flow in the Creator); until then the tab says "Your project has no dimension or world type yet. Make one (Make a world, or the Dimension flow) and it shows here."

- **Choose the ground**: pick the world from the list (a dimension, a world design by its name and, where the design has its own, its Nether and its End, or one of the dimensions a World Type names, shown as "Overworld of" and its name), then the **Seed** (type one, **Roll a new seed** or **Seed of one of my worlds**) and the place (**X**, **Z**, **Go to spawn**). The seed and place are the world map's too. The window is 48 by 48 blocks and 32 high (3 by 3 chunks), placed so that the land at the middle sits a third of the way up; tall land is cut at the top. **Use this ground** makes it.
- **Walk in it** on the map, in [the World designer](world-designer.md) or in the Biome, Placed Feature, Tree and Dimension Type Studios opens Try it straight on this ground, at the map's seed and place; in the World designer, in the Nether or End its map shows when that one is the design's own ([The Nether and the End](world-designer.md#the-nether-and-the-end)).
- The land comes in stages, each shown as soon as it is ready: "Making the land…" (stone, water and air), "Carving caves and ravines…" (the surface, grass, sand, snow and the rest, with the carvers' caves cut into it, about right; **Carved caves** under the world map's Side cut turns them off here too) and "Placing trees, plants and ores…" (with your biome additions).
- **Edit while you stand in it.** Change the world (its noise settings, a biome, a feature) and the land is made again in place, a moment later, with you still standing where you were (lifted onto the land if it grew over you). Blocks you placed stay where they still fit; the rest are counted in **What happened**, for example "2 blocks you placed are gone: the new land fills their places".
- In the side panel under the **Preview** tag: **Move up** and **Move down** move the window 16 blocks, **Make the land around me** makes a new window around where you stand, and **Show on the map** opens the world in the editor with its map on your place. The window's place is shown: "X -16 to 31, Z 0 to 47, heights 40 to 71."
- **What this ground leaves out** lists what the land cannot show: "Trees, plants and ores are about right here; the game places them exactly.", "Carved caves and ravines are about right here: the right amount and size, but the game carves them in other places.", "Buildings show only in the game.", "Land the game shapes around buildings is not drawn either.", and when it applies "The land goes higher than this window: Move up to see the top.", "The End is about right here.", "Biome borders are about right on this version." and every part the preview cannot work out yet.
- The strip at the top adds "The land is a preview worked out from your files."
- A World designer design of your own names a few of Minecraft's own land files by id (the bedrock floor, the big ore veins and the underground water's noises). Without your Minecraft folder they are made with MCSuperMods' own stand-ins, and **What this ground leaves out** starts with "Approximate without your Minecraft folder: the bedrock floor, the ore veins and the water underground are MCSuperMods' stand-ins for Minecraft's own. ..." ([The World designer](world-designer.md#the-map)).
- When the world names any other of Minecraft's own land files and your Minecraft folder is not set up, the panel says "This world uses Minecraft's own land files. Set up your Minecraft folder to see it here." with **Set up Minecraft folder**.
- **Clear the area** gives the land back as it was made, without your changes.

## Signs, beds and the new blocks

The block types added with the vanilla parity batch ([Block types, families and plants](block-types-and-plants.md)) work in Try it like this:

- **Cakes.** Each use eats one slice, until the cake is gone. **Candles** are lit by hand, and sea pickles and layers stack as you place more of them on the same block.
- **Berry bushes.** Using one picks the berries.
- **Tall plants and beds** are placed as two halves, and you can lie in a bed.
- **Vines, cocoa pods and stems.** A stem grows its fruit next to it, one stage at a time with **Grow**.
- **Torches and signs on walls**, **hanging signs** (sneak while placing for the attached look), **lanterns**, **chains** and **rods** place and turn as their type says.
- **Scaffolding** places in rows and columns, at most six blocks out from its support.
- **Strands, stalks, lichens and dripleaves** ([Growing and climbing plants](block-types-and-plants.md#growing-and-climbing-plants)) are drawn with the game's own states: the tip and its strand, berries that light up, bamboo's stalks, leaves and shoot, every face of a lichen. A big dripleaf tips under you after its tilt times and lets you fall through. They grow only with **Grow**.
- **Flower pots of your own** take only the plants they list (and potted plants that name them): use the pot with the plant in hand. Using a full pot gives the plant back to your hands.
- **Double chests**: two chests of the same kind side by side join and open one 54-slot mock-up; breaking one half splits them. A chest for every player shows one store, since Try it has one player. Both halves of an ageing double chest change together.
- **Own sounds** show as captions when you place, break and open things.
- **Signs.** Using a sign opens the sign writing screen, marked **Mock-up**: **Line 1** to **Line 4**, **Colour**, **Glowing**, **Wax it** and **Done**. **Done** writes the text onto the sign, and a plaque shows how it reads. It is a mock-up of the game's own screen.

## Climbing and water

- You climb **ladders**, **vines**, **scaffolding** and every block in `#minecraft:climbable`: walk into one and hold Space to go up, sneak to hold on.
- **Waterlogging.** Placing a block that can hold water into water gives a waterlogged block, the **Water** tool puts water into such a block or takes it out, and breaking leaves still leaves the water.
- **Weathering.** A block that ages changes stage on its random ticks, which is slow (about half an hour of real time for a stage), or at once with **Time-lapse a day**. A block at a lower stage within 4 blocks stops it. Waxed blocks never age.

## Bags

An item with an inventory opens a mock-up bag screen when you use it: rows of slots, or the hopper shape (one row of five) or the dispenser shape (three by three). The bag's own hotbar slot is locked while it is open. A bag that **opens only while you sneak** says so when you use it without sneaking. Items do not move in the preview. Bundles are said out loud in **What happened**; they are not opened.

## The chat box

Press **T**, or **/** to start a command, or use **Chat** in the **Time and commands** panel. The player is named Player and counts as an operator.

Your project's commands are checked the way the game checks them, with its messages and the `<--[HERE]` pointer where a line goes wrong. A command that reads runs in the game's order:

1. its function, with the command's values as its macro values,
2. the command's event,
3. scripts that listen for it (in the sandbox, see [Scripts and logic rules](#scripts-and-logic-rules)),
4. the feedback.

A Rules command trigger runs its own event first, then says the event it calls, for example "Ran /greet's event "wave" too.". Each command and its answer are logged in **What happened**.

**The game's own commands and your functions.** The chat box also runs these of the game's own commands: `clear`, `clone`, `data`, `dialog`, `effect`, `execute`, `fill`, `function`, `give`, `kill`, `particle`, `playsound`, `return`, `say`, `schedule`, `scoreboard`, `setblock`, `summon`, `tag`, `teleport`, `tellraw`, `time`, `title` and `tp`. Any other command, or a form of one Try it does not know, is said in **What happened** as "Only in Minecraft". `/function` runs your project's functions, macro lines included. Your functions in `#minecraft:load` run when the area starts, after an edit and after **Clear the area**; those in `#minecraft:tick` run every tick, and `schedule` works. At most 10,000 commands run in one tick: a function that goes past that stops with a line. To see which lines of a function run here, or to run one from its editor with **Run in Try it**, see [Live views of your data: Functions](live-views.md#functions).

## Mobs, particles and portals

- **Mobs.** Hatch a mob from its spawn egg. It wanders: it stands for 2 to 6 seconds, walks for 1 to 4 seconds in a random direction (about 2.5 blocks a second at a speed of 0.25) and stops at walls. Flyers hover 1.5 to 4 blocks above the ground; a mob that **Hovers** keeps its hover height (4 blocks unless set) over the ground below it, without bobbing; one that flies through walls flies; swimmers stand still; amphibians walk. A plate over each nearby mob shows its name and "wanders only in the preview". A hit removes it at once. At most 24 mobs fit in the area. Mobs play their walk animation (fly for flyers) while they move and their idle animation otherwise, as in the Entity Studio's preview. A mob without a model is drawn as a box of its size.
- **Particles.** A block's **Ambient particles** play near it (within 32 blocks of you), and your own particles look as in the Particle Studio. Minecraft's particles are small dots (dust in its colour). Particles pass through blocks. At most 500 are shown at once.
- **Portals.** A portal block shows its picture and particles, but does not take you anywhere, and is placed as a plain block, without a frame ("<Name> is lit in its frame and takes you to another dimension; the preview places it as a plain block").

## Traders, fluids and skies

- **Traders.** Use a mob that has **Trades with players** and a **Merchant** screen opens, marked as a mock-up, with its level and an experience bar, each offer's price, second price and product, and **Out of stock** with a cross when an offer is used up. Click an offer to trade once; Shift and click trades until it runs out; **Esc** or **E** closes. The trader levels up at the villager's thresholds (or your own **Trading XP to reach the next level**), draws the next level's offers, restocks once per half day of the area's clock (**Time-lapse a day** moves it) unless **Restocks** is **Never**, and runs **On trade** after each trade. A monster refuses to trade at night, by the area's own time of day, which starts at 1000 and moves with the clock. A trader that **Remembers how you treat it** keeps your standing with Minecraft's numbers: each trade and each gift (using it with its **Gift item**; at the cap the screen opens instead) raises it, each hit lowers it, and the screen shows a changed price with the old one crossed out and your standing. A hit on such a trader counts and keeps it; Shift and hit removes it. With **Prices rise with demand**, an offer traded a lot costs more after the next restock, and a restock comes only after half a day with a used offer. A trader with **Restocks at** restocks only when such a block is within 16 blocks. Prices stop at 64. **In the preview nothing is paid and nothing is given.** Babies, angry and ridden mobs, the game's own lead, name tag and egg uses, trades borrowed from vanilla villagers that the preview cannot read, villagers taking your job at its workbench, villager looks and mob storage are said once in **What happened**, not shown.
- **Shoulder pets.** Use a shoulder pet with an empty hand and it sits on a free shoulder its **Shoulder** allows (the right first), two at most; sneaking takes them off, and a pet waits 100 ticks before it rides again. There is no taming in the preview.
- **Fish buckets.** A water bucket (an empty one when **Bucket holds water** is off) used on a swimming mob that can be caught takes it into its bucket in your inventory; using the bucket against a block lets a new one out with a water source. In the game the same mob comes out, with its name, health and look.
- **Fluids.** A fluid's bucket is in the hotbar and the picker. Using it pours **one source block** of the fluid where a block would go: drawn with its still picture on top, the flowing picture's quarter on the sides and its colour (a coloured see-through pane when it has no pictures). **The fluid does not flow in the preview**; the log says how it flows in the game, in words ("spreading a block every 0.25 seconds, up to 7 blocks out, finding a way down 4 blocks away, and two sources side by side make a new one"), and says that the bucket empties and fills again, and the light it gives. You walk through a fluid as through air; each thing standing in it runs **While a mob or player is in it** at most every 10 ticks, and the log says how it would swim, drown or burn in the game.
- **Cauldrons and bottles.** When your project has a use for them, the picker holds Minecraft's cauldron, glass bottle, bucket and water and lava buckets, and your fluids' bottles. Your bucket fills Minecraft's empty cauldron, any bucket replaces what a cauldron holds, an empty bucket takes only a full one, a glass bottle takes a level and a bottle of the fluid adds one; a lava-like fluid's cauldron is full or empty. A glass bottle fills from a source you look at. A bottle is drunk at once and runs its **When drunk**. The hotbar is creative-like: buckets and bottles are not used up, and what is filled goes into the inventory.
- **Mixing.** A fluid's mixing rules run after every action and tick (rules naming a fluid before **water** and **lava**, on the five sides but the one below), and each change is a line in **What happened** with the block it made. Minecraft's water and lava buckets pour water and lava that flow ([Redstone](#redstone)).
- **Boats.** Your boats and chest boats are the preview's water vehicles: placed on water, ridden with two seats, picked up by a hit, and drawn as wood-coloured boxes the size of an oak boat. They float on your water-like fluids too.
- **Skies.** When your project has a dimension type of its own that a dimension uses, the side panel has **Sky**: **The preview's own**, or "<Name>'s sky". It shows that dimension's **sky colour** behind the area. There is no sun, moon, clouds, stars or night in the preview, and the other settings of the type (fog, light, time, beds) are only in the game.

## Vehicles

Your vehicles are in the hotbar after your mobs. Use a vehicle item to place it where the floor allows its `places_on` (ground, water or anywhere) and a free box. Then:

| Keys | What they do |
|---|---|
| C or right click on it | Get in (always the driver's seat) |
| Shift | Get out |
| W A S D | Drive |
| Space and Left Alt | Climb and descend (hovering vehicles) |
| X or left click | Hit it (1 damage) |
| Shift + X | Pick it up |

A panel **Vehicle** shows **Speed**, **Health** and **Fuel**, with **Get in**, **Get out**, **Fill the tank** and **Repair** for the game's fuel and repair items, which are rarely in the hotbar. Driving follows the same numbers as the game's physics (a test pins both against one file). The camera sits in the driver's seat, or at the vehicle's third-person distance. A surface vehicle without a turret turns your look with it.

What only the game does is said once per vehicle type in **What happened**: weapons and firing, storage, paints, explosions, immunity, ram damage, engine and horn sounds, the dashboard, and vehicles being solid. Firing is logged, not shown.

## Keys and the screen

A key of your own does its events when you press it in Try it: the key bind's **When it works**, cooldown and repeat interval apply. The list under **Keys** adds "<Name> (your key)". A key on one of Try it's own keys (Z, X, C and so on) wins, and a line says so. Presses are ignored while a screen is open, and a refused press writes a "skipped" line saying why. The game's R, V and H in a vehicle say "Only in Minecraft".

Your on-screen elements are drawn over the picture at the game's automatic GUI scale, laid out by the same rules as the HUD Studio. **Set by rules** values, the player's x, y and z, and a vehicle's fuel, health and speed are real. The player's health, food and air show 20, armour and level 0, and a vehicle's ammunition and reload, scores and saved data are said once and show only what a step sets. The vehicle dashboard shows weapons always ready.

## Scripts and logic rules

**Scripts.** Your project's scripts run in Try it, in a sandboxed worker that has no network, no files and no timers of its own. They hear the events the preview fires: a right click on a block, breaking, placing, using an item, using a mob, an explosion from the **Explode** tool, a mob's death (after a hit), commands and chat from the chat box, the server and player ticks, and the start of the area. A script that cancels a click, a break or a place decides it, as in the game.

- What the script does shows in **What happened** under the script's name: blocks it sets, particles, sounds, items it gives you, and what it stores.
- A script's message shows as `The script <id> says to you: "..."` in **What happened**, and as a chip above the hotbar. It does not go in the chat box.
- A member that needs the game is said once as "Only in Minecraft: <Member>, used by the script <id>" and does nothing.
- Events the preview never fires are said once per script, with the reason: a mob's hurt and damage (mobs have no health here), respawn, leaving, dimension changes, keys and vehicles.
- The effects of `run_script` and of events you cannot cancel show a moment after the event's other actions, a few milliseconds later. This is an approximation.
- A call that runs for more than 2 seconds is stopped. **What happened** says "... ran for more than 2 seconds (an endless loop?), so the preview stopped the scripts and started them again; their waiting msm.schedule calls were dropped."
- What a script stores is kept while the project is open, also when the scripts start again.

**Logic rules.** A rule with checks, chances, repeats, waits or "for each player" runs in the same sandbox and says its steps in **What happened** under the rule's name, for example `Rule "Try your luck" checked its "if": true, so its "then" steps ran.`

- The steps are named by what they are, not by a number: "only if", "if" (then or otherwise), chance, repeat, "for each player", wait. A step after a wait says so ("waits 2 seconds (40 ticks of the preview's clock)", "waited 2 seconds and goes on").
- A chance follows **Run every time**: with it on, a chance always comes up; otherwise it is decided by a seeded roll, the same each time you open Try it, not the game's own random.
- "For each player" only ever finds you, so it runs for 1 player.
- A tick rule whose "only if" is false says so once, not every tick.
- An error stops only that rule and names it and the step it reached: `Rule "<name>" failed after its wait of 2 seconds: ...`
- What the rule did is said under its name: "gave you 1 Ruby", "played sound ...", "says to you", "set ... at x, y, z", "showed 4 ... particles", "set its counter ... to ...". A rule step the preview cannot do is said as "Only in Minecraft: <Member>, used by rule "<name>"".
- The "Mob drops a reward" template cannot be seen running here, because Minecraft's own zombies cannot be spawned in Try it. Use **Play**.

## Games

For a project with a game ([Game modes](game-modes.md)), Try it has the grounds **Empty sky** and **One of my buildings**, and a panel **Your game**.

- **Empty sky** puts your world setup's start island in the middle of empty sky, with you standing where new players start, in the game mode they start in and holding what they get. Without a world setup it says "Your project has no world setup yet ("How my world starts"): the sky will be empty."
- **One of my buildings** stands one of your structures on the floor, where your game places it (an arena where its area rebuilds it, an island where the world setup starts on it).
- Your game's own functions run, as in the game: the magic block turns into the next block phase after phase, timers count, areas notice you walking in and out, and scores count. Each area is outlined in the area.
- **Your game** shows the boss bar and the text above the hotbar of your timers, the sidebar of your scores (with your team's colour), **Play as** (the game mode; in Adventure blocks do not break), **Your team** (pick one, since `/team join` runs only in the game), each magic block's phase and breaks, and each area ("you are in it") with **Rebuild now**.
- **Practice players** in **Your game** stand in for other players: **Add a practice player** (at most seven) adds one with a name, hearts and a team, and **What Alex does…** has them walk to you or into an area, hit, knock out, break the block under someone, leave or join again; **Remove** takes one away. Commands and your game's functions see them as players (`@a`, `@r`, a name, `execute as`), so a kill moves a heart, a fall drops a player out and the last one up wins.
- **What Alex does…** and **More for Alex** also have a practice player stop, use or hit the nearest thing, shoot at someone, say ready with `/trigger`, pick a button in a dialog, use an item or place a block, so lobbies, votes, shops and secret roles can be played through.
- **Watch a round** has the practice players play a round of your game, as its type's script says ("Alex took a heart from Sam.", "Sam is ready.", "Ann voted 4 for Bob’s plot."), while you watch from outside; **Done** brings you back. A game whose lobby has team areas or a ready rule starts in the lobby: the players walk into their teams' areas and say ready first. The [Game and map Studio](game-studio.md#test-and-share)'s **Watch a round** opens Try it and starts the round.
- The catalogue's **Try it** on a game type's card plays that type's finished example here in place of your mod, without adding anything to it: a bar says "This is the example. **Make this** to change it." and **Back to my mod** puts your mod back.
- Capture the flag, King of the hill and Prison show what matters as it happens: who carries each flag, who holds each hill and how full each mine is, and **What happened** says "Ann took the red flag.", "Blue holds Hill.", "Mine A is 75 % full." or "Sam sold 64 stone for 128.". **Game steps for …** in the panel has a practice player carry a flag, hold a hill, mine, sell, rank up, choose a kit, go home or choose a game. A Duels game's **Watch a round** plays its whole match.
- A main lobby's **Watch a round** (in the Main lobby Studio) has the practice players arrive, choose a game the main lobby's way (by pad, menu or vote), play its round and come back ([Several games in one mod](game-studio.md#several-games-in-one-mod)).
- A story's **Play from here** in the Story Studio opens Try it with the story started and every step before that one done ([Stories](game-studio.md#stories)). Talking to someone, walking into an area, having an item and defeating mobs by hand finish a step.
- Water and lava are props, so the cobblestone generator is simplified: a block you break between water and lava turns into cobblestone a second later, and **What happened** says so once.
- What the functions do that Try it cannot (boss bars and teams made by commands, the game mode, loading chunks, the world spawn, chest loot, Minecraft's mobs and others) is said as "Only in Minecraft". Scores that count by themselves (kills, blocks mined) count only in the game.

## Redstone

The picker's **Redstone** group holds levers, buttons, plates, dust, torches, repeaters, comparators, observers, pistons, slime and honey blocks, lamps, doors, hoppers, sculk sensors and more. They work together as in the game, about right: the side panel's **Redstone** box has **Signal strength** (the numbers on the dust), says what the part you point at is doing (a piston says what its push would carry, or that it is "powered from the block above it"), and the clock's **Step one tick** moves time on by one tick. A trapped chest opens Try it's own **Trapped Chest** screen. Sticky pistons move slime and honey blocks with what sticks to them, up to 12 blocks; water and lava poured from Minecraft's buckets flow; items, arrows, minecarts, lit TNT and lightning bolts are drawn and press, power and explode as in the game, about right ([Sticky pistons and slime blocks](redstone.md#sticky-pistons-and-slime-blocks), [Water, lava, things and sculk sensors](redstone.md#water-lava-things-and-sculk-sensors)). The [Redstone](redstone.md) page has the whole story, with the **Redstone showroom**'s contraptions you can open here with **Open in Try it** or **See it in Try it**.

## Command blocks

Command blocks in your buildings run as in the game ([Command blocks](command-blocks.md)). A block that runs once runs when it is powered, a repeating block runs every tick after your tick functions, a chain follows each block's facing, and a block that runs only if the block behind it succeeded checks it. The game rule `command_blocks_work` and the game's longest chain are obeyed. The **Power** tool, and levers, buttons, plates, torches, dust and other sources right next to a block, power it.

- Pointing at a command block shows a chip with its kind, its command and whether it ran or was skipped this tick.
- **What happened** says each run (repeating and chain blocks not every tick).
- Block displays, interactions and falling blocks made by commands are drawn as outlines; hitting or using an interaction counts as in the game.

## What happened

**What happened** lists the newest lines first: what you placed, broke, spawned and hit, what grew or was powered, and what was refused. Lines in the warning colour start with **Only in Minecraft:**. They name something your project has that Try it does not run, for example:

- "Only in Minecraft: Glow Golem's health, hurting, death and drops; a hit in the preview removes it"
- "Only in Minecraft: how the vanilla particle minecraft:dust looks; the preview shows a small dot"
- "Only in Minecraft: Maple Sapling grows into a tree"

Each is said once. Press **Play in Minecraft** to see those parts in the game. The list keeps the last 200 lines.

## Limits

Try it runs MCSuperMods' own simulation, not Minecraft. What it cannot show:

| What | In plain words |
|---|---|
| **A pass here is not a pass in the game** | Try it is our own approximation. Always check in Minecraft with **Play** before you share a mod. |
| **Walking is approximate** | Walking, jumping and flying feel close, not identical. There is no sprinting, no flowing water, no ice and no slime. Ladders, vines and scaffolding can be climbed. |
| **Mobs only wander** | No attacks, targets, taming, breeding, riding or boss fights. A hit removes a mob; there is no health or death. |
| **Commands and explosions are logged** | The chat box checks your commands and runs their functions, events and the scripts that listen for them, and runs the game's own commands it knows ([The chat box](#the-chat-box)); what they do in the area is drawn, and everything else is a line in **What happened**. A function runs only as far as Try it understands its lines: each other line is said. An explosion breaks blocks; its damage, pushing, drops, fire, sound and smoke are only in the game. |
| **Vehicles and keys are rough** | Vehicles drive by our own simulation and fire nothing you can see; keys and on-screen elements follow the rules above, with the exceptions listed there. |
| **Scripts and rules run in a sandbox** | Your scripts and your rules run (see [Scripts and logic rules](#scripts-and-logic-rules)), but what needs the game (health, other worlds, anything outside the area) is said as "Only in Minecraft" and does nothing. A call that runs for more than 2 seconds is stopped. Events the preview never fires (hurt, damage, respawn, leaving, dimension changes, keys on vehicles) do not reach your scripts. Their effects can show a moment after the event's other actions. A chance in a rule follows **Run every time**, or a seeded roll, not the game's random. Use **Play** for the real check. |
| **Redstone is close, not exact** | Redstone follows one fixed order of updates, so a build whose result in the game depends on where it stands or how it faces can differ; things flying sideways, the blocks TNT breaks, a mob's drops, sounds and particles are only in the game, and a push or flow stops at the area's edge ("Keeps going in Minecraft") ([What works differently in Minecraft](redstone.md#what-works-differently-in-minecraft)). The **Power** tool still changes one block's own picture only. |
| **Command blocks are close, not exact** | A block's success count is 1 or 0, its output and custom name are only in the game, and a container rolls its loot into its slots in order. How block displays and falling blocks look, an interaction's own answer to a click, and dialog screens are only in the game ([Command blocks](command-blocks.md#limits)). |
| **No light, shadows or liquids that flow** | A glowing block looks the same lit or unlit around it: light is not drawn, its level is only said. Water and lava in a ground are drawn as plain see-through blocks and stay still; water and lava poured from Minecraft's buckets flow ([Redstone](#redstone)). You walk through them as through air. A fluid of your own pours as one block and stays where you pour it; how it flows, swims, drowns and burns are said, not shown. |
| **Traders pay nothing** | The merchant screen is a mock-up: no emeralds are taken and nothing is given; prices follow reputation and demand by Minecraft's rules but stop at 64. Villagers taking a job, villager looks and mob storage are only said. |
| **Buckets, cauldrons, bottles and boats** | The hotbar is creative-like: nothing is used up. A fish bucket lets out a new mob (the game's keeps the caught one). Boats are boxes of the preview's own vehicles, not Minecraft's boat physics. Mixing and drinking are lines in **What happened**. Dispensers do nothing with them. |
| **Most habits are only in the game** | Hovering and flying through walls move; swooping, roosting, collecting, digging, bartering, playing dead and the dash are only in the game. |
| **The six player moments never fire** | Crafting, picking up, eating, sleeping, waking and advancements do not happen in the preview: rules and scripts on them are said as "Only in Minecraft". |
| **Only the sky colour** | The **Sky** choice shows a dimension type's sky colour, not its sun, moon, clouds, fog, light, time or rules. |
| **Nothing checks support** | Torches, vines and pods can float, and you cannot stand on scaffolding, which does not fall when what holds it is broken. |
| **Ageing and waxing** | Doors age half by half. Honeycomb waxing and axe scraping are only in the game. **Lightning** scrapes blocks that age and powers a lightning rod it strikes: no fire, damage, thunder or charged creepers, and vanilla copper is a prop. Project rods do not attract it. |
| **Signs and bags** | Glowing ink is drawn as a box. Bundles are not opened, and bags move no items. |
| **Other rule parts** | Rule conditions and steps Try it does not know are said as "Only in Minecraft" and run only in the game. Local `^` coordinates count from the feet. |
| **No survival** | No health, hunger, damage, armour, mining speed, tool wear, drops or loot. Blocks break at once and drop nothing. |
| **Growth only with Grow** | Crops, saplings and the new plants grow only when you use **Grow**. Saplings never become trees, leaves never fall and crops plant on anything. Grow is one bone meal; sugar cane and cactus, which bone meal does not grow, grow one block per Grow up to their height. A strand without a bone meal count grows 1 to 4 blocks per Grow; the game picks its own number. New tips start at age 0 when the game would pick one at random. |
| **Plants grow anywhere** | Soil, water beside cane, living in water, light levels and cactus damage are only in the game: Try it plants anywhere, draws no light and has no health. Each column's stop height is picked by Try it's own rule; the game picks its own, so a column may stop at a different height in the game. Dripleaves tilt under you but a redstone signal does not reset them. |
| **Pots** | A plant taken from a pot goes to your hands, but planting uses up nothing, and "flowers potted" is not counted. Breaking a potted plant gives no drops (in the game the pot and the plant drop). |
| **Double chests and private chests** | A double chest opens one 54-slot mock-up; no items move, so contents kept through ageing are not shown. A per-player chest shows one store: Try it has one player. |
| **Own sounds are captions** | Own sounds show as captions when placing, breaking and opening; step, mining and landing sounds are only in the game. |
| **Rules for vanilla blocks** | Rules for vanilla blocks and own flatten and till components work only in the game. A button or plate that only mobs press cannot be tested with items. |
| **Patterns, trims and gliders** | Banner patterns on the loom, trims recoloured on armour, the glider's wings and gliding, and sherd faces on decorated pots are only in the game. |
| **Minecraft's blocks are props** | They are drawn and solid, nothing more: chests do not open. The **Redstone** group's parts are the exception: they work ([Redstone](#redstone)). |
| **Containers and machines are mock-ups** | Using one opens a plain window marked **Mock-up** with its title and slots (chest rows, the hopper's five, the dispenser's three by three, a machine's input, fuel and output), not Minecraft's own menu. No items move and nothing is smelted; the close button, Esc or E closes it. |
| **Portals do not take you anywhere** | There are no other dimensions here, and frames are not checked. |
| **Minecraft's looks need your Minecraft folder; its sounds are captions** | Minecraft's pictures are never shipped with MCSuperMods. Without your Minecraft folder, project blocks that build on Minecraft's models use MCSuperMods' own simple shapes, Minecraft's blocks cannot be placed, and the Minecraft blocks of a ground show the terrain and wood as Blockloom's drawings (not Minecraft's) and the rest as plain coloured cubes. Your project's own sounds play; Minecraft's sounds show only as a caption marked "(plays in the game only)". |
| **Needs WebGL** | Without it, Try it says so and offers **Play in Minecraft**. |
| **A small area that is not saved** | 48 by 48 blocks, 32 high, so it stays fast on any computer. Placing stops at the edge, and the area is cleared when you close the project. |
| **Animations as in the preview** | Mobs move as in the Entity Studio's preview: smooth steps are straight lines and Molang counts as 0. GeckoLib plays more in the game. |
| **Pictures** | Animated pictures show their first frame; pictures larger than 16 by 16 are cut down to 16 by 16. |
| **Other plugins' blocks** | A block from a third-party plugin is drawn from its files, but its own behaviour does not run. |
| **Grounds from your worlds** | Only the Overworld, and only saves from Minecraft 1.18 on (open an older world once in 1.18 or later). Chests' contents, signs and other block entities, and mobs and items, are not copied. Another mod's blocks are left out. Its Minecraft blocks are props like any other. |
| **Your own world is a window** | **My world generation** shows 48 by 48 blocks, 32 high; taller land is cut. Trees, plants and ores are about right, and so are carved caves, cut only inside the window; buildings and the land shaped around them are not there, and the End and biome borders on 26.4-snapshot-7 are about right. Vanilla's overworld and Nether show one biome. Old chunks are not blended, and mobs, light and weather do not come from the biome. See [The live world map](live-world.md#limits). |
| **Games have one real player** | Up to seven practice players stand in for the others; they follow the panel and the round's script, not a person, and scripts know only you as a player. Teams and scores are shown for you alone, your team is picked in the panel, and a start island or building larger than the area is cut at its edge. Your game's functions run as far as Try it understands their commands ([Games](#games)). |
| **Quick worlds are not Minecraft's world generation** | Their hills, islands, valleys and trees are MCSuperMods' own simple shapes, made to look natural around your blocks, not to match a real seed. |

The tests check what Try it does (counts, states, what you point at), and that it draws something, not exactly how it looks. If a picture looks wrong in Try it but right in the game, the game is right.
