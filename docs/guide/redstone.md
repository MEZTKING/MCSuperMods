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
- type "Redstone showroom" in the command palette (Ctrl+Shift+P), or search for "redstone", "piston door", "t flip flop" or the name of any contraption.

The close button at the top right goes back to what you had open.

The first time, a **New here?** note says what redstone is. **Got it** hides it.

### The contraptions

The contraptions are grouped: **Basics**, **Timing**, **Logic**, **Movement**, **Items**, **Sound and light** and **Map makers' parts**. Each card shows a short clip of the contraption working and one sentence on what it does. One clip plays at a time: the one you point at, or the first one on screen. **Pause clips** stops them. If your computer is set to reduce motion, a clip plays only when you press its card. The setting **Play showcase clips** turns the clips off everywhere.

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

[Try it](try-it.md) has a **Redstone** group in its picker: levers, buttons, pressure plates, dust, torches, repeaters, comparators, observers, pistons, lamps, doors, hoppers, droppers, chests, detectors, tripwire hooks, rails, TNT and the bell, by their names in the game.

Parts go down as they do in the game: a repeater or comparator faces away from you, a piston or observer points the way you look, a lever or button sits on the face you click, a torch on a wall becomes a wall torch, and dust joins up by itself. Dust, plates, rails, torches, repeaters and comparators need a block under them.

The side panel's **Redstone** box:

- **Signal strength** (on at first) shows each piece of dust's number, 15 to 1, and a red mark on each block that gets a signal.
- Point at a part to read it in words, for example "Redstone Repeater, set to 2, waits 4 game ticks, locked, on".
- **Step one tick**, beside **Pause** in the time controls, moves time on by one tick while it is paused.

A trapped chest you open by hand opens Try it's own **Trapped Chest** screen and gives its signal while it is open.

Some parts only work fully in Minecraft. The first time you put one down (a pressure plate, a button, a target, a lightning rod, a rail, a crafter, a bell, TNT or a sculk sensor), **What happened** says once what Try it leaves out.

## Run its redstone

A building that holds a redstone part has **Run its redstone** in its preview. Press it to run the building's redstone on its own, without Try it. **Stop its redstone** ends the run.

- **Pause** and **Play**, **Step one tick** and **Start again** control the run.
- Click a lever, button or plate in the picture to use it, or use **Things you can use** with the keyboard.
- The signal strength is written over each piece of dust and each comparator.
- **Show what powers what** draws a line from each source to what it reaches.
- **What happened** and **Only in Minecraft** show under the picture.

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

Other limits you may meet:

- Items and arrows (drops, arrows from a dispenser, items on a plate) do not move tick for tick as in the game.
- A daylight detector updates once a second by the world's clock, so its timing depends on the time of day.
- Which pieces of tripwire string show as pressed depends on the player's size; the hooks' signal does not.
- Slime and honey blocks do not stick blocks to pistons yet, so there are no flying machines, and the quasi-connectivity of pistons, droppers and dispensers is not copied.
- A redstone torch that switches too fast burns out after 8 changes; how long it stays out is not measured.
- An observer fires once when a build is placed all at once, so a build can start with a pulse nobody pressed for.
- Sounds, particles and how things look in the game are checked in Minecraft only.

Try **Play** in Minecraft to check a build for good.
