# Redstone

Redstone carries a signal from a lever, button or pressure plate to lamps, doors, pistons and command blocks. The signal has a strength from 15 down to nothing: it drops by one for each piece of redstone dust it passes along.

MCSuperMods runs redstone in the app, so you can see a build work before you play it. It runs in four places:

- the **Redstone showroom**, a set of working contraptions to learn from and copy;
- **Try it**, where you place redstone parts yourself;
- a building's preview, with **Run its redstone**;
- the Game and map Studio, where a button, lever, pressure plate or clock starts your command blocks.

Redstone in the app runs on MCSuperMods' own engine, built from the game's own numbers. It is close to Minecraft, but not the same in every case (see [What works differently in Minecraft](#what-works-differently-in-minecraft)). Check the finished build with **Play** in Minecraft.

## The Redstone showroom

The showroom takes the place of the editor, like the Modpack Studio. You do not need a mod open. To open it:

- choose **Help → Redstone showroom…** on the toolbar;
- on Home, use **Open the showroom** on the **Redstone showroom** card in the row **Learn**;
- type "Redstone showroom" in the command palette (Ctrl+Shift+P), or search for "redstone", "piston door", "t flip flop", "flying machine", "push limit", "quasi connectivity" or the name of any contraption.

The close button at the top right goes back to what you had open.

The first time, a **New here?** note says what redstone is. **Got it** hides it.

### The contraptions

The 29 contraptions are grouped: **Basics**, **Timing**, **Logic**, **Movement**, **Items**, **Sound and light** and **Map makers' parts**. Each card shows a short clip of the contraption working and one sentence on what it does. One clip plays at a time: the one you point at, or the first one on screen. **Pause clips** stops them. If your computer is set to reduce motion, a clip plays only when you press its card. The setting **Play showcase clips** turns the clips off everywhere.

Each card has two buttons:

- **See how it works** opens the contraption large, running.
- **Put it in a building** copies it into your mod (see below).

### See how it works

The contraption runs by itself first, as if someone pressed its parts. Point at any part to read what it does there ("This repeater waits 2 ticks.").

- **Things you can use** lists its levers, buttons, plates and tripwires. Press one to use it yourself; from then on the contraption waits for you.
- **Pause** and **Play** stop and start it. **Step one tick** moves it on by one game tick (a twentieth of a second).
- **Run it again** starts it from the beginning.
- **Slower** runs it at a quarter of the speed, so you can follow the signal.
- **Signal strength** shows the strength on each piece of dust.
- **What happened** lists what each part did, and **Only in Minecraft** lists what the app does not show.
- **All contraptions** goes back to the cards.

Four of them show how pistons work with slime and power (see [Sticky pistons and slime blocks](#sticky-pistons-and-slime-blocks)):

- **Flying machine** (Movement): two sticky pistons, two slime blocks and two observers push and pull each other along. Play its note block and it flies, carrying the note block, until it meets the obsidian wall.
- **Slime door** (Movement): a sticky piston pushes slime blocks, and the planks stuck to them close the doorway; pull the lever again and the whole wall comes back.
- **Twelve and no more** (Movement): one lever powers two pistons; the row of 12 blocks moves, the row of 13 does not.
- **Powered from above** (Logic): a piston powered only through the space above it stays in until a block next to it changes.

One contraption, the lamp with a daylight detector, carries the words "Works differently by place in Minecraft". In the game, a daylight detector reads the time only once a second, and which tick that is depends on the world's clock, so the lamp can switch a little earlier or later than in the app.

### Put it in a building

**Put it in a building** copies the contraption into your mod, as Minecraft's own blocks.

1. Under **Which building**, pick one of your mod's buildings, or **A new building**.
2. For an existing building, pick where it goes: click on the view **From above** or **From the side** to move the contraption (drawn in red), or type **X**, **Y** and **Z** under **Where its corner goes**. What stands in its box is replaced, and the building grows if the contraption reaches past it.
3. Press **Put it here** (or **Add it as a building** for a new one).

The whole change is one step: **Undo** takes it back. If the contraption is the start button, the function it runs comes with it when your mod has none.

When it is done, **See it in Try it** opens Try it with that building as the ground, so you can press the parts yourself.

With no mod open, the panel offers **Start a new mod with it**: a new mod that holds the contraption.

### Use this in my map and Open in Try it

In a contraption's large view, with a mod open:

- **Use this in my map** adds the contraption to your mod as a building of its own. If your mod has a game, the Game and map Studio then opens on its **Map** tab; otherwise the new building opens in its Studio.
- **Open in Try it** plays the contraption in Try it without adding anything to your mod. A bar says that it is the showroom's contraption, not part of your mod. **Back to my mod** puts your mod's own things back in the test area.

## Redstone in Try it

[Try it](try-it.md) has a **Redstone** group in its picker: levers, buttons, pressure plates, dust, torches, repeaters, comparators, observers, pistons, slime and honey blocks, obsidian, lamps, doors, hoppers, droppers, chests, detectors, tripwire hooks, rails, TNT, lightning rods, sculk sensors, the bell, and the item frame and glow item frame, by their names in the game.

Parts go down as they do in the game: a repeater or comparator faces away from you, a piston or observer points the way you look, a lever or button sits on the face you click, a torch on a wall becomes a wall torch, and dust joins up by itself. Dust, plates, rails, torches, repeaters and comparators need a block under them.

The side panel's **Redstone** box:

- **Signal strength** (on at first) shows each piece of dust's number, 15 to 1, and a red mark on each block that gets a signal. A teal number on a sculk sensor is the frequency of the last vibration it heard, which a comparator beside it reads while it is on.
- Point at a part to read it in words, for example "Redstone Repeater, set to 2, waits 4 game ticks, locked, on". A piston says what its push would move ("carries 3 blocks") or why it cannot move ("cannot move: more than 12 blocks to push"), and a piston, dropper or dispenser that only the space above it powers says "powered from the block above it".
- **Step one tick**, beside **Pause** in the time controls, moves time on by one tick while it is paused.

A trapped chest you open by hand opens Try it's own **Trapped Chest** screen and gives its signal while it is open.

Some parts only work fully in Minecraft. The first time you put one down (a pressure plate, a button, a target, a lightning rod, a rail, a crafter, a bell, TNT or a sculk sensor), **What happened** says once what Try it leaves out, for example "the blocks lit TNT breaks and the things it throws happen only in Minecraft (it is lit and explodes here)".

## Sticky pistons and slime blocks

In the app, a piston moves blocks as it does in the game:

- **Sticky pistons** pull the block in front of them back when they lose their signal.
- **Slime and honey blocks** take the blocks touching them along when a piston moves them. Slime and honey do not stick to each other, so a wall of one next to the other can come apart.
- **The push limit**: a piston pushes at most 12 blocks, the blocks stuck to slime and honey included. With more, it does not move at all ("cannot move: more than 12 blocks to push").
- **Blocks that will not move**: obsidian, bedrock and other blocks the game will not push stop the push ("cannot move: the obsidian in the way will not move"). A sign, banner or other part on the face the piston pushes stops it too ("cannot move: the oak sign on the face it pushes stops it").
- **Parts drop off**: a lever, button, torch or dust on a block that moves away drops off, as in the game. Blocks that break when pushed (flowers, torches) break.
- **Honey and parts**: on Minecraft 26.4 a lever, button or other part can stand on a honey block and rides along with it. On 26.3 it cannot: Try it says "Lever cannot stand on a honey block in this version of Minecraft: it drops off there."
- **Dispensers and droppers** on Minecraft 26.4 play the [dispense behaviour](adding-to-vanilla.md#dispense-behaviours) of the item they hold: a dispenser drops it, shoots an arrow, places its block, lights a fire or TNT, fills or empties a water or lava bucket, fills a bottle or puts it into the container in front, and says the rest once; a dropper puts the item into the container in front, or else drops it. On 26.3 a dispenser shoots arrows and says what it would do with anything else.
- **Power from above** (quasi-connectivity): a piston, dropper or dispenser also counts as powered when the space above it would be powered, for example by a redstone block two blocks above. It acts on that only when a block next to it changes, so a build can wait with a piston "powered from the block above it" until something nearby moves. The showroom's **Powered from above** shows it.

## Water, lava, things and sculk sensors

- **Water and lava flow**, poured in Try it from Minecraft's buckets or standing in a building under **Run its redstone**: water spreads up to 7 blocks and lava 3, at the game's speed, falls, and goes again when its source goes. Two water sources a block apart make a third. Dust, torches, rails and other parts in the way are washed away (or burnt, by lava), with a line in **What happened**. Seas and lakes of a ground stay still, as loaded land does in the game.
- **Things**: items and arrows fall onto pressure plates and press them, an arrow in a wooden button holds it down and one on a target block gives a signal by how near the middle it lands, a minecart on a detector rail powers it, lit TNT explodes when its fuse runs out, a lightning bolt (the **Lightning** tool, or one summoned) powers a lightning rod, and a killed mob's body presses a plate for a moment. Try it draws them.
- **Item frames** saved in your buildings hang where the building goes, in **Run its redstone**, on Try it's building ground and with `/place template`. A comparator reading one through a block gives the item's turn plus one (1 to 8), and nothing for an empty frame. As in the game, a frame placed with its building tells nobody: the comparator reads it once something next to it changes, such as a lever beside it switched. In Try it you can also hang and turn frames by hand ([Item frames by hand](#item-frames-by-hand)).
- **Sculk sensors** hear you, mobs, things and blocks, with the game's delay for the distance ([What a sculk sensor hears](#what-a-sculk-sensor-hears)).

## Item frames by hand

In Try it you hang an item frame or a glow item frame by hand, put an item in it and turn the item, and a comparator reads it. Both are in the picker's **Redstone** group, as **Item Frame** and **Glow Item Frame**. Hold one and point at a block:

- **Right click or C** hangs it on the face you point at, if the game would let it hang there. A block with a use of its own (a barrel, a cake, a note block) is used instead unless you sneak (hold Shift), as in the game.
- With a frame hung, **Right click or C** puts the item you hold in it, and each click after that turns the item an eighth of a turn.
- **Left click or X** takes the item out; on an empty frame it takes the frame down.

A comparator reading the frame through the block it hangs on gives the item's turn plus one (1 to 8), and nothing for an empty frame. Hanging, filling, turning, emptying and taking down show at once, with their sounds, and the comparator follows at the end of the next game tick. A glow item frame is drawn lighter.

When the block behind a frame goes, the frame stays up in the air for a moment: a frame falls at its next check, up to five seconds after its block goes, with the sound of it breaking. **What happened** then says "Nothing holds it up any more, so it falls."

Your hand is a creative player's: nothing is used up or dropped. If a frame cannot go where you point, **What happened** says why: "An item frame hangs on a block; there is none to hang it on there.", "An item frame already hangs there." or "An item frame cannot hang there: the game would not let it."

Where a frame may hang comes from Minecraft's measured block facts for both versions. A block of your own, which they do not measure, takes a frame on any face where the space in front is clear, and keeps it.

## What a sculk sensor hears

Every sound a sculk sensor hears is a vibration with a frequency from 1 to 15: footsteps, a block placed, an amethyst block's resonance. A sculk sensor in Try it hears:

- **You**: walking, landing, splashing and swimming, but not while you sneak, and not when a command moves you.
- **Mobs** walking, being hurt and dying.
- **Blocks** placed and broken by hand, levers, buttons and plates, pistons, doors, trapdoors and fence gates, note blocks and empty dispensers firing. A block set by a command or a building sends nothing.
- **Your hand**: a chest, barrel or shulker box opened and closed, a bottle drunk (about one and a half seconds after you use it), a slice of cake eaten, a bucket poured and a spawn egg used.
- **Things**: items and arrows landing, lit TNT and its explosion, and lightning.
- **Item frames** hung, filled, turned, emptied and falling.

**What happened** says what each sensor heard, for example "The sculk sensor hears footsteps (strength 9)." The strength is by the distance, and the sensor turns on a little later the further away the sound is. Of the sounds in one game tick the nearest wins, and at the same distance the one with the higher frequency.

As in the game:

- A sensor that is on, or cooling down after, hears nothing else.
- Wool on the straight line between the sound and the sensor stops it, and walking on wool or carpet is not heard.
- An amethyst block beside a sensor that turns on rings, and another sensor can hear that.
- A calibrated sculk sensor hears only the frequency fed into its back (1 to 15), and every frequency with nothing at its back. A side input is ignored.

Each kind of sound has its frequency, 1 to 15, and a comparator beside an active sensor reads it. With **Signal strength** on, the sensor shows that number in teal.

When a step falls is about right: the distance between steps is the game's, the exact tick is not. Whether a step is sent, and that sneaking sends none, is as in the game. Sculk shriekers, catalysts and the warden hear nothing in Try it.

## Where it stops: the edge of the area

Try it's area and **Run its redstone** end at their edges. A push or a flow that would go past the edge stops there, and **What happened** says so as "Keeps going in Minecraft: …", because in the game the world goes on.

## Run its redstone

A building that holds a redstone part has **Run its redstone** in its preview. Press it to run the building's redstone on its own, without Try it. **Stop its redstone** ends the run.

- **Pause** and **Play**, **Step one tick** and **Start again** control the run.
- Click a lever, button or plate in the picture to use it, or use **Things you can use** with the keyboard.
- The signal strength is written over each piece of dust and each comparator.
- **Show what powers what** draws a line from each source to what it reaches.
- **What happened** and **Only in Minecraft** show under the picture, with "Keeps going in Minecraft" for a push or flow that reaches the edge.

After you change the building, the run starts again with your change. Levers you switched and plates you stood on stay as they were where the same block still stands.

A building bigger than Try it's area shows a sentence instead of the button.

## Redstone in this building

In the [Structure Studio](structures.md), a building that holds redstone has the section **Redstone in this building**. It lists the parts in plain words, with a sentence each, and lets you change their settings with plain choices:

- a repeater waits from "Waits 2 ticks" to "Waits 8 ticks";
- a comparator either sends its signal or takes away the side signal;
- a lever starts off or on;
- a daylight detector works by day or at night;
- a note block plays a note from 1 to 25;
- observers, pistons, droppers, dispensers and hoppers face a way you choose.

A piston, dropper or dispenser also says when the block above it powers it, and a slime or honey block says which of the building's blocks it carries. **What powers what** marks a link through the space above a part "(powered from the block above it)".

Each change is one step that **Undo** takes back. **What powers what** says, in sentences, which part powers which. Under **More options** you can see each part's block state.

## How a chain of command blocks starts

In the Game and map Studio's **Command blocks** tab ([Command blocks](command-blocks.md)), **Make a chain** asks **How it starts**:

- **Always on**: the chain runs once as soon as it is placed, with nothing to press.
- **A button**, **A lever** or **A pressure plate**: the chain's building gets that part in front of its first command block.
- **A clock**: the chain runs again and again. **Which clock** picks a **Comparator clock**, an **Observer clock** or a **Repeater loop**, each with how often it runs the chain.

Each chain in the list says how it starts, for example "Starts from a pressure plate". **Try how it starts** runs the chain's building on the redstone engine: use its button, lever or plate and watch the first command block light up.

## A button that starts the round

In the **Lobby** tab, **A button that starts the round** adds the showroom's start button to your lobby's building. It runs your game's start function.

- **Put the button here** adds it to the lobby's building. The button needs a free floor four blocks long; if there is none, a sentence says so.
- **Make a lobby building with the button** makes a new lobby building that has it.
- **Try the button** runs it, so you can see the round start.

## Redstone in your map

The **Map** tab has **Redstone in your map**: how many of your buildings hold a contraption, and a line for each with its parts. **Open it** opens the building in its Studio, where **Run its redstone** runs it. **Add a contraption** opens the Redstone showroom.

## What works differently in Minecraft

The app's redstone follows one fixed order of updates. Minecraft's own order can depend on where a build stands and which way it faces, so a few builds behave a little differently in the game. The showroom leaves out contraptions where that matters, and marks the daylight lamp "Works differently by place in Minecraft".

Other limits you may meet (each is said in **What happened** as "Only in Minecraft"):

- The blocks lit TNT breaks and the things it throws, and the items a killed mob drops: these are random in the game.
- Things thrown or flying sideways (arrows from a dispenser, items pushed onto a plate): only falling things move here.
- Sculk shriekers, catalysts and the warden do not hear or answer here; sensors hear you, mobs, things and blocks.
- Item frames are filled and taken down as by a creative player: nothing is used up and nothing drops. Frames on mobs, invisible and fixed frames and a map in a frame are only in the game.
- On 26.4 a resting item is heard landing again a few times; here only its first landing is sent.
- Where water meets lava, the game makes stone, cobblestone or obsidian; here the two stop a block apart. Lava setting fire to things is only in the game.
- A note block's instrument comes from the block under it in the game; here it plays its note only.
- On 26.4, a rail standing on a honey block drops off as soon as a piston moves it here; in the game it rides along first.
- A daylight detector updates once a second by the world's clock, so its timing depends on the time of day.
- Which pieces of tripwire string show as pressed depends on the player's size; the hooks' signal does not.
- An observer fires once when a build is placed all at once, so a build can start with a pulse nobody pressed for.
- Sounds, particles and how things look in the game are checked in Minecraft only.

Try **Play** in Minecraft to check a build for good.
