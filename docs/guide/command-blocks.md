# Command blocks

A command block runs one command in your world. MCSuperMods makes them in plain words: you pick what the command does and fill in each part, and the app writes the command, says what it does and checks it. Command blocks live in a building (a structure), as a row of blocks you place in your world.

> A function does everything a chain of command blocks does: try one first. Functions are easier to change and run the same way.

Command blocks are still the right choice when a map maker wants commands players can see and change in the world, such as a block behind a button.

## Where they are

- The [Game and map Studio](game-studio.md)'s **Command blocks** tab: **Make a chain**, your command chains, and your functions.
- The Structure Studio's **Command blocks** section, beside **Chests and containers**, for any building that has command blocks.
- **More → Add from the full list…** on the toolbar: the **Command chain** template ([Templates](templates-and-examples.md#element-templates)).
- In the command palette (Ctrl+K, or Cmd+K on a Mac), or search: "command blocks", "make a chain", "give me this block".

## The command builder

Each command is made with the command builder:

1. Pick what the command does: **Say something in the chat**, **Give items**, **Move players or mobs**, **Place a block**, **Fill a box with blocks**, **Make a mob appear**, **Change the weather**, **Run a function**, **Show a title on screen**, **Put players on a team** and more.
2. Fill in each part with its own picker: who, where, an item, block or mob (your mod's own first), a number, yes or no, a game mode or a text. **Add more (it can end here)** offers the parts a command may take but does not need.
3. Read the line, the sentence that says what it does, and whether Try it runs it ("Try it runs this in the app.").

Problems the function checker finds show under the line. **More options** has **Write it myself**, the command as text.

## Make a chain

**Make a chain** on the Command blocks tab asks for a name and a list of commands (**First command**, **Command 2** and so on, **Add a command**), and whether to **Run it every tick instead of once**. **Make it** adds a building of command blocks in a row, the first block starting the chain and each next block running after the one before it. Undo takes it back.

The chain is made as a building: place it in your world with a structure block, or turn it into a function.

## Your chains

Each chain is shown as a row of blocks in the order they run, each with its command's sentence and:

- **Always on** or **Needs redstone**;
- **Only if the block behind it succeeded**, for a block that runs only when the block behind it did;
- **Starts on its own**, or **Never starts: nothing leads into it**.

**Turn into a function** makes a function of the chain's commands. **Give me this block** shows the exact `/give` line of one filled block, with **Copy**: paste it in the chat in Minecraft to get the block. Only an operator in creative can place it.

## In the Structure Studio

The **Command blocks** section lists each command block of the building with:

- its kind: **Runs once**, **Runs after the block before it** or **Runs every tick**;
- its command, through the command builder;
- **Needs redstone** or **Always on**;
- **Only if the block behind it succeeded**;
- **Faces (the next block of the chain is in front)**.

A drawing of the chains follows every edit: each chain a row of blocks in running order, arrows between them, and a mark on the behind side of each block that runs only if the block behind it succeeded. Each chain has **Turn into a function** and each block **Give me this block**. Every change is one Undo step.

## Things to fix

Every command block's command is checked as you edit, on each Minecraft version of your mod, and its problems show in Things to fix at the block ("The command block at 1, 0, 0: …"). Things to fix also says when a command block has no command, when its command starts with a word that is not a command, when a block that runs only if the block behind it succeeded has no command block behind it, and when chain blocks have no first block that starts them.

## In Try it

Try it runs your command blocks as the game does: a block that runs once runs when it is powered, a repeating block runs every tick, a chain follows each block's facing, and a block that runs only if the block behind it succeeded checks it. The **Power** tool, levers, buttons, plates, torches and dust next to a block power it. Pointing at a command block shows its kind, its command and whether it ran this tick, and **What happened** says each run ([Try it](try-it.md#command-blocks)).

## Limits

| What | In plain words |
|---|---|
| Only an operator in creative places one | A command block from **Give me this block** can be placed only by an operator in creative mode. Command blocks never go into the test world's chests. |
| The game rule must be on | Command blocks run only while the game rule `command_blocks_work` is on. |
| Try it is close, not the game | A block's success count is 1 or 0, only a source next to a block powers it, and signals do not travel through blocks. A block's output and its custom name are only in the game. |
| Not in the Function editor yet | The command builder is in the Command blocks tab and the Structure Studio; functions are written as text. |
