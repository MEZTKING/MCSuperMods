# Will it slow the game?

A data pack's functions can make Minecraft slow: a function in `#minecraft:tick` runs 20 times a second, and one line that checks every mob against every other mob, changes a huge area of blocks or calls itself with nothing to stop it is enough to make a world lag. Players find out the hard way. **Will it slow the game?** reads your mod's functions before anyone plays it, says which run every tick and which are heavy, why, and what to change, and can measure the real game when you want real times.

It works on every mod: one you made here, one you brought in ([Bring in a pack or mod](bring-in-a-pack-or-mod.md)), and the functions MCSuperMods makes for you from your [Rules](rules.md), games and buildings.

## Open it

- The palette or search (Ctrl+K): type "will it slow the game", "lag", "is my data pack slow", "performance" or "measure lag". **Run it for ten seconds** is in the palette too, and opens the page with the run started.
- Under every function in the Function editor, the line **How heavy it is** and its **See all**.
- **What this mod does** ([Bring in a pack or mod](bring-in-a-pack-or-mod.md)), its part **Will it slow the game?**.
- **Things to fix**: a performance warning opens the function on its line.

A mod must be open. The page covers the editor area; the cross at its top right, or Home, closes it.

## What runs every tick

MCSuperMods reads the files your mod exports, as Minecraft and Try it see them, and works out what starts each function and so how often it can run:

- **Every tick (20 times a second)**: in `#minecraft:tick`, and everything such a function runs.
- **Often**: scheduled again by itself, or scheduled from a function that runs every tick.
- **Once**: in `#minecraft:load`, an advancement's reward, an enchantment's or a dialog's run, or a player's action.
- **Nothing starts this**: no tag, reward, schedule or other function runs it.

The page lists **What runs every tick**, each with its level and how many commands it can run each time through the functions it calls (a loop counted once), then **The heaviest**, the functions with the most commands and the line that gives most of them.

## Findings, and what to do

Each line is read the way the game would read it. A finding names the function, the line and its command as you wrote it, says what it means and suggests a change. **Open the line** opens the function in the Function editor on that line; a function your Rules made has **Open its rule** instead, since it is changed in the Rule book, not by hand.

| What it finds | What to do |
|---|---|
| `@e` with no `type=`, `distance=`, `tag=`, `limit=` or box, in a function that runs often: every mob and thing in the world is looked at | Name the kind (`type=`), a distance or a tag |
| A selector over many mobs inside `execute as @e` or `at @e`: every one checked against every one, which gets slow fast as mobs gather | Check from one side only, or tag the few that matter |
| `execute as @e` or `at @e` with no limit, every tick: the rest of the line runs for every mob and thing | Run it less often, or narrow it |
| `fill`, `clone`, `place` or `setblock` changing many blocks at once, or more than the game allows (it refuses the whole command) | Split it over several ticks, or make it smaller |
| A function that runs itself again, directly or round a loop, with no `execute if`, `unless` or `return` before the call | Add a check that stops it, or use `schedule` |
| `schedule function` a tick later from a function that runs every tick, or from itself | Put the function in `#minecraft:tick`, or wait longer |
| Reading the data of mobs or players (`data get entity`, `nbt=`) every tick | Use a score or a tag instead |
| A function with `$` lines called with values every tick: each new set of values costs more | Pass the values once, or use scores |
| A tick function that can run more than 1,000 commands each time | Look at its biggest lines, or run them less often |
| A call that can run more commands than the game allows in one go (it stops part way) | Split it into smaller parts |
| A load function that changes many blocks or keeps many chunks loaded | Do it once, when a player asks for it |

The game's own limits (how many commands one call may run, how many blocks one command may change) come from the Minecraft version your mod is for. When a version does not say, the page says the limit is known only in Minecraft.

Under **More options** each finding shows its id (such as `perf.entities-squared`), the same as in Things to fix.

## Light, Busy and Heavy

Each function, and the whole mod, gets a level:

- **Light**: little work a tick. Nothing to do.
- **Busy**: noticeable work. Fine for one function; worth a look if many are busy together.
- **Heavy**: enough to slow a world, or something the game refuses or stops.

A level is MCSuperMods' estimate, a rule of thumb from reading and running your functions in the preview, measured once against the real game on both Minecraft versions. It is never a time: the preview does not say milliseconds. Real times come only from **Measure in Minecraft**, below.

## Run it for ten seconds

**Run it for ten seconds** runs your mod's load functions, then 200 ticks (ten seconds of the game) of its tick functions and schedules, in Try it's own engine, and counts per function and per tick: commands run, mobs and things each selector looked at, blocks changed, functions scheduled, and ticks that reached the game's limit. Choose where it runs:

- **An empty world**.
- **A busy world (40 mobs around you)**: your mod's mobs and Minecraft's, around the player.
- **My Try it area as it is**: the blocks, mobs and player of your [Try it](try-it.md) area.

The result says the run's level, how many commands the mod ran in how many ticks, a small chart of commands per tick, and the functions with the most commands and the most mobs and things looked at. Commands only Minecraft runs are counted from their line and listed as **Counted, not run**. A run that takes the preview too long stops early and says after how many ticks.

**Keep it up to date** runs it again one second after each edit while the page is open. It is on by default for mods with fewer than 200 functions.

## Fix it

Three findings can be fixed for you. **Fix it…** shows the lines before and after first; **Fix it** then changes them as one step, which Undo takes back:

- **Add type=…**: a line's `@e` that looks at everything, in a function that already names one kind elsewhere, gets `type=` that kind.
- **Run it every tick instead**: a function that schedules a function a tick later, again and again, puts that function in `#minecraft:tick` and loses the schedule line.
- **Run it every second instead**: a heavy line of a function in `#minecraft:tick` moves into a new function, `<function>_every_second`, which the tick function runs when its counter reaches 20 ticks. The counter's scoreboard is made in your load function (made for you, and put in `#minecraft:load`, when there is none).

Functions your Rules or another part of MCSuperMods made are never changed by Fix it. Everything else is a suggestion in words.

## In the Function editor and Things to fix

Under each function, **How heavy it is** gives the function's level, how often it runs, and its top finding with the suggestion. It follows your edits: change a line and the line under the editor changes with it a moment later.

Heavy findings, and every function that calls itself with nothing to stop it or runs more commands than the game allows, are warnings in **Things to fix**, with the function's name and the line. They are warnings only: they never stop an export, Play or a publish.

## Measure in Minecraft

The preview estimates; the game measures. **Measure in Minecraft** asks the running game, through Play ([Playing and testing your mod](playing-and-testing.md)), to time its own ticks for ten seconds with your tick functions and ten seconds without them:

1. Press **Play** and open your test world.
2. On the page, press **Measure in Minecraft**. Keep the game running and not paused until it says it is done: about 25 seconds. A game that pauses when it loses focus pauses when you click the app, so click back into the game, or turn off Pause on lost focus in Minecraft's settings.
3. The page says the result in words, beside the preview's level, for example: "Your tick functions take about 1.8 ms of each tick (50 ms is the limit before the game slows)", then the average, the slowest in twenty and the slowest tick with your mod, and the average without your tick functions.

**Also count the commands of** a function counts, line by line, the commands that function runs. Counting runs the function once more in your world, so the page asks first.

Without Play, the page lists the commands to type yourself in a world with cheats on, and where their files appear: `/tick query` (how long the last ticks took), `/debug function <your function>` (runs it once and writes every command it ran to `debug/` in the game folder) and `/perf start` (on a server only: a ten-second profile in `debug/profiling/`).

Measuring works only in Play's test world on your own computer, never on a server, and only for your mod's own functions. While it measures without your tick functions, the game holds a small pack of MCSuperMods' in the world; it goes when the measure ends, and [Export as a Map](maps.md) never carries it, even when the game crashed and left it behind.

## The AI helper

The [AI helper](ai-helper.md) can read the page's findings and levels, with their lines, to explain them or propose lighter functions for you to look at first. It never runs the check or the game, never gives milliseconds, and never presses Fix it or Measure in Minecraft: those are yours.

## Limits

- The preview is MCSuperMods' reading of the game: it counts what it runs, estimates the rest from the line, and its levels are a rule of thumb.
- Command blocks and redstone clocks are not part of this check.
- Paper servers' own timings are not part of it.
- Per-function shares of a tick are not measured: `/perf` names functions only on a server, and measuring runs in single player.
- A function that reads its values only when it runs (`$` lines) is read from its lines alone.
