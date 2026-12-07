# Screens and displays

A container or machine can open a **screen of its own** instead of a vanilla chest or furnace window: your own background picture, slots where you want them, progress and fuel bars, a title and words. A machine with its own screen can take up to four inputs and give up to four results, byproducts with a chance included. And any block can **show things on itself**: the items in its slots (a pedestal with its sword, a shelf with its row) or an animated model (a chest lid that opens, a wheel that turns while the machine works).

Both are part of the Fabric mod: export the **Fabric mod jar** or press **Play** ([Blocks and items](blocks-and-items.md#export-a-fabric-mod-jar)). A vanilla pack cannot add a screen or draw anything on a block, so the vanilla packs leave them out and say so (see [Vanilla packs](#vanilla-packs)). The screen and the block's look are drawn by the game on the player's computer, so the player needs the same mod jar as the server.

## Make a screen

- In the Creator, the **Storage crate** and **Machine** flows ask **Give it its own screen** (off by default). With it on, the crate or machine gets a screen drawn in MCSuperMods' own grey look, with its slots, the player's inventory and, for a machine, the arrow and flame bars. A double chest or a chest for every player keeps the vanilla screen.
- **Add from the full list…** (Ctrl+N) has three screens under **Screens**: **Crate screen**, **Alloy furnace screen** and **Crusher screen**, and two machines under **Blocks** that use them: **Alloy furnace** (two inputs) and **Crusher with a byproduct**.
- The example **A workshop** has a stone crusher with byproducts, an alloy furnace of two inputs and a pedestal that shows its item.

A screen is its own element, listed under **Screens** in the element list, so one screen can serve several blocks (a set of crates of different woods). A block uses it through **Opens** in the Block Studio's **Inventory** section, which shows a small copy of the screen beside the choice; **Vanilla's screen** keeps the vanilla window.

## The Screen Studio

Selecting a screen opens the **Screen Studio**. The drawing at the top is the screen as the game draws it at GUI scale 2, on both Minecraft versions: the background, the slots, the bars, the title and your words, with the player's inventory under them. It follows every edit at once, and the preview panel shows the same drawing.

- **Opened by** lists the blocks that open the screen, with **Open** beside each. "No block opens this screen yet" means it is not used: choose it in a block's **Inventory** section.
- **Picture**: the background picture, with **Choose picture…**, **Paint** and **Draw…**, and **Width** and **Height** (64 to 256 pixels each; a chest's screen is 176 by 166). The picture is drawn from its top left corner, one pixel for one.
- **Slots**: drag a slot in the drawing to move it on a one-pixel grid; the arrow keys move the chosen slot a pixel, with Shift a whole slot. Click a slot to choose it: **What it is for** is **Holds items**, **Takes what the block works on**, **Takes fuel** or **Gives out what is made**, and **Which of the block's slots (from 0)** says which of the block's own slots it shows. **Add a row of slots** adds a row under the lowest one, up to nine and up to the slots of the block that opens the screen; **Remove this slot** takes one away. A problem with a slot shows beside it in the drawing and under it.
- **Bars**: **Add a bar** adds a bar that **Shows** **How far the work is** or **Fuel left**, **Fills** **To the right**, **To the left**, **Upwards** or **Downwards**, from a **Full bar picture** that the game cuts as it fills. Up to four bars; only a machine has anything to show in them.
- **Words**: **Title colour** and the title's place (the title is the block's name, or its anvil name), and **Add words** for up to eight lines of your own words, each with its **Colour**.
- **Player inventory**: **Show the player's own items under the screen** (on by default). Drag the player's items in the drawing to move them; **Put it back in the usual place** puts them back.
- **Run it** tries the screen as a player would (see below).
- **More options** has the exact places in pixels and the picture's id.

### Run it

**Fill with sample items** gives the player's inventory sample items: the machine's own ingredients (raw iron when it has none), with coal and dirt. Click an item in the drawing, or its button under it, to move it as a shift-click does in the game: from the block to the player, or from the player into the first slot that takes it (an input before the fuel slot for something that both cooks and burns). For a machine, **Run the machine** runs it 20 ticks a second and **One second at once** jumps ahead: the fuel burns while something can be made, the bars fill, results come out with their chances, and the line under it says how many times it made something and how many extras were lost for want of room. **Run it as** picks the block when several open the screen. **Stop Run it** ends the run.

## Machines with more slots

The **Inventory** section of a machine has **Input slots** and **Output slots**, 1 to 4 each (one and one, with a fuel slot, is a furnace). More than one of either needs a screen of its own, because the furnace window has only three slots. The slots are numbered inputs first, then the fuel slot (for a machine that burns fuel), then the outputs; a screen's slots must match.

A recipe of such a machine takes several things and makes several things. Its picture beside the recipe table draws every input with its count and every result with its chance; **Add an input** and **Add a result** add one. The things a recipe takes can sit in any input slot, in any order. The first result is the main one: the machine waits while it has no room for it, as a furnace does. The others are byproducts with a chance (a crusher that sometimes gives flint): a byproduct that has no room is lost.

Hoppers work as for a furnace: from above into the inputs, in order; from the sides into the fuel slot; from below out of the outputs.

## What a block shows

The Block Studio's **What it shows** section, on a plain block, a pillar or a block that faces the player, makes a block show something on itself. Tick **Shows items or a model on the block**.

- **Items**: up to nine of the block's slots drawn on it, each at its place on the block, with **Size**, **Turns a second** (a spin) and **Drawn** (**As an item**, **As a block** or **Flat, like an item frame**). A pedestal shows its sword, a shelf its row, a cooking block its input. Items need the block to hold items: give it an inventory first.
- **Model**: tick **Has a moving model** and pick a **Model**, a **Texture** and an **Animation set**, then the animation to play **Always (idle)**, **While open** (a container), **While working** (a machine) and **While powered**. A chest lid swings open, a wheel turns while the machine works, a fan spins while powered.

The picture beside the section draws the block with its items and model; **Try the block as** **Open**, **Working** and **Powered** plays the matching animation. When a block shows many items, the section says "About N of these in view at once can slow the game": about 200 items in view at once is where a slower computer starts to notice (22 blocks showing nine items each). It is a warning, not a limit.

The templates **Pedestal** and **Chest with an opening lid** under **Blocks** are ready to use. Rules and scripts can play a block's animation once: the Rules step **Play the block's animation** and `world.playBlockAnimation(pos, name)` in a script ([Scripting](scripting.md#script-api-19)).

## In Try it

[Try it](try-it.md) opens your project's screen where a block opens one, drawn as the Screen Studio draws it, with the items the block holds. Blocks that show items or a model are in the preview's world, but they are not drawn there yet; check them in the Block Studio's picture or in the game.

## Vanilla packs

A vanilla pack cannot add a screen or draw items or a model on a block. The data and resource pack exports leave them out, and **Problems** says so once for each (`blocks-items.screen-needs-jar`, `blocks-items.display-needs-jar`): there, the block opens its vanilla window and looks like any block. The pictures stay in the resource pack. If you need something on a block in a vanilla pack, an `item_display` entity placed by a function is the vanilla way; MCSuperMods does not write it for you.

## Problems it reports

| Code | Level | Meaning |
|---|---|---|
| `blocks-items.screen-unknown` | Error | A block opens a screen that is not in the project. |
| `blocks-items.screen-on-holder` | Error | A holder (**No screen (holder)**) names a screen; it has no window to replace. |
| `blocks-items.machine-slots-need-screen` | Error | A machine has more than one input or output and no screen of its own. |
| `blocks-items.screen-outside` | Warning | A slot, bar, line of words, the title or the player's inventory lies outside the background picture. |
| `blocks-items.screen-slot-duplicate` | Error | Two slots show the same slot of the block. |
| `blocks-items.screen-slot-past-block` | Error | A slot shows a slot number the block does not have. |
| `blocks-items.screen-fuel-without-fuel` | Error | A fuel slot or fuel bar on a screen of a container, or of a machine that burns no fuel. |
| `blocks-items.screen-output-on-container` | Error | A slot that gives out what is made, on a container's screen. |
| `blocks-items.screen-slot-role-mismatch` | Warning | On a machine's screen, a slot's job is not the job of the machine's slot with that number. |
| `blocks-items.screen-bar-on-container` | Warning | A bar on a container's screen; it stays empty. |
| `blocks-items.screen-unused` | Warning | No block opens the screen. |
| `blocks-items.machine-recipe-too-many-inputs` | Error | A recipe takes more things than the machine has inputs, so it is never made. |
| `blocks-items.machine-recipe-more-results-than-outputs` | Info | A recipe makes more things than the machine has outputs; what does not fit is lost. |
| `blocks-items.display-not-for-type` | Error | **What it shows** on a kind of block other than a plain block, a pillar or one that faces the player. |
| `blocks-items.display-empty` | Error | **What it shows** with no items and no model. |
| `blocks-items.display-items-need-slots` | Error | Items on a block that holds none. |
| `blocks-items.display-slot-past-block` | Error | An item from a slot the block does not have. |
| `blocks-items.display-too-many-items` | Error | More than nine items on one block. |
| `blocks-items.display-unknown-model`, `blocks-items.display-unknown-animations` | Error | The model or animation set is not in the project. |
| `blocks-items.display-unknown-animation-name` | Warning | An animation the animation set does not have; nothing plays. |
| `blocks-items.display-state-unused` | Info | An animation for being open on a block that does not open, or for working on a block that is not a machine. |
| `blocks-items.screen-needs-jar`, `blocks-items.display-needs-jar` | Info | In a vanilla pack export: the screen or what the block shows is left out (above). |

They also show in plain words in **Things to fix**.

## Limits

- **Slots, pictures, words and bars only.** A screen has no buttons, text boxes or sliders: a button that does something would need a new way for players to send things to the server. For buttons and text input, use a dialog (the Rules step **Open a dialog**), which vanilla has in data.
- **At most 54 slots and four bars**, and one screen a block.
- **Bars show the work and the fuel.** A bar reads how far the machine's work is or how much fuel is left, as the furnace's arrow and flame do; times and burn times above 32767 ticks (about 27 minutes) draw a wrong bar, as in vanilla.
- **A byproduct with no room is lost**, and the machine waits while its main result has no room.
- **No recipe book.** A screen of your own has no recipe book button, and machine recipes are not in the recipe book or in recipe viewers such as JEI or REI.
- **A block shows its items and its model only.** No text, maps or mobs on a block.
- **Models on blocks move as mobs' built-in models do**: plain numbers and straight or smooth keyframes; no Molang and no other easings ([Mob behaviours](mob-behaviours.md#choose-how-the-mob-is-drawn)).
- **Everything here needs the Fabric mod jar.** Only the pictures and words go into the vanilla resource pack.
- **The Java project export** (Minecraft 26.3) carries screens of your own, machines with more slots and what blocks show. It is stricter than the game: a block naming a screen the project does not have, a holder with a screen, or a machine with more than one input or output and no screen stops the export ([Eject to a Java project](eject.md#what-it-covers)).
- **Fixed at start-up.** A new screen, or a block that starts opening one, needs a game restart; **Play** restarts it for you.

## In the game

Press **Play** (or export the Fabric mod jar). In a creative world:

1. Open each block with a screen of its own: the background, the slots, the title and the bars. Shift-click items into it and out of it.
2. Give a two-input machine both of a recipe's things and fuel: watch the arrow and the flame, and see a byproduct come out now and then.
3. Put an item on a pedestal and look at it; with a second player on a server, check they see it too.
4. Open a chest with an opening lid and watch the lid swing.
5. Fill a room with many showing blocks and see how the game runs.

The sample project `fixtures/sample-client` in the repository has every screen and display of this page, with a step-by-step checklist in its `README.md`.

## Troubleshooting

| Problem | What to do |
|---|---|
| The block opens the vanilla window | The block's **Opens** is **Vanilla's screen**, the screen has an error in **Problems**, or a vanilla pack was loaded instead of the mod jar. The game log's `[msm_runtime]` line names a screen it could not use and why. |
| A slot takes nothing, or takes the wrong items | Check **What it is for** against the machine's own slot numbers (inputs, then fuel, then outputs); **Problems** warns (`blocks-items.screen-slot-role-mismatch`). |
| The bar never moves | A container has no work or fuel; on a machine, check that the bar **Shows** the right thing and that its picture is the full bar. |
| Nothing shows on the block | Check that it holds an item in a shown slot, that the model and its texture are in the project, and that a second player has the same mod jar. |
