# Sample Rules on Paper project

The project the Rules are measured with on every host (ADR 0144 D11; plan B1105), namespace `msm_sample_rules_paper`: a small arena game, ten project commands and four rule books that together use each of the 32 triggers, 63 steps, 26 conditions and 14 readings that run on a Paper server at least once (ADR 0144 D6), and nothing that only MSM's Fabric mod carries. It has no block, item or mob of its own. One file, `scenarios.json`, says what a player does and what must then be true, and is played on three hosts, its **columns**:

| Column | Host | Read by |
|---|---|---|
| `fabric` | the Fabric mod jar on a Fabric server | `SampleRulesPaperParityTest` (the parity GameTests) |
| `datapack` | the vanilla data pack alone, with no mod and no plugin | `SampleRulesPaperParityTest`, the pack loaded as a mod of its own with no runtime |
| `paper` | the Paper plugin on a Paper server | `tools/run-paper-server` (B1106) |

Nothing in the folder is a Mojang file. `msm.project.json` and `content/` are written by `packages/exporters/test/sample-rules-paper.golden.test.ts`, which builds the project in code (no flow makes a project for every trigger); `UPDATE_GOLDENS=1` rewrites them. `scenarios.json` and this README are written by hand.

`node tools/check-project/index.ts fixtures/sample-rules-paper` passes the project on both targets (resource pack, data pack and Fabric mod jar) and reports one file, `scenarios.json`: the checker lets only the project file, `content/`, `assets/` and the sharing files stand at the top of a project folder, and the scenarios are a parity file beside the project (B1105 found this; where the file should live, or whether the checker should know it, is the plan's to decide).

The golden test checks on every run: the folder equals the project built in code; it loads with zero problems; the books use every trigger, step, condition and reading of the Paper catalogue and none outside it; `scenarios.json` is format 1, names real rules, keeps a `datapack` scenario to rules on the function route, gives every stand-in a name of its own and plays every rule or names it under `not_played`; and for each target: every element validates with zero problems, the expansion has none and the validators report nothing above info, the rules' routes are counted for each host, the content jar exports with zero problems and its SHA-256 is pinned (in two time zones), the Paper plugin exports with nothing above info and its SHA-256 is pinned (where the target has Paper facts), and the vanilla data pack exports with exactly one warning (below).

CI (`.github/workflows/ci.yml`, job `engine-mod`, step **Parity GameTests (sample rules for Paper)**): the export with the real runtime, the `fabric` column on the content jar of every version and the `datapack` column on the pack as a mod (`--no-runtime`) on the default version. The step fails unless the log carries the count line `[msm_parity] sample rules paper <column>: N of N scenarios green`.

## Contents

| Element | Kind | What it is |
|---|---|---|
| `skirmish` | game | a custom game in rounds; its lobby at 4 100 -12 (a waiting game sends each new player there once, in Adventure mode, on the tick after joining) |
| `red` | team | the one team |
| `points`, `checks`, `joins`, `deaths`, `respawns`, `beats`, `jumps` | objectives | `points` is the game's score; `checks` holds the scenarios' own marks (`#name` holders); `joins`, `deaths`, `respawns` and `beats` are counted by the player rules; `jumps` is the criterion `minecraft.custom:minecraft.jump`, written by the statistic step |
| `round` | timer | two seconds |
| `arena` | area | 0 100 0 to 8 104 8; its reset places `floor` at 3 100 3 |
| `pad/items`, `pad/state`, `pad/show`, `pad/world`, `pad/logic`, `pad/checks`, `pad/game`, `pad/porch` | areas | eight pads, each three blocks square and four high, ten blocks apart along x at z 20 to 22: the first at 0 100 20, the porch at 70 100 20 |
| `magic_block` | one block | at 0 100 40: stone for two breaks, then a gold block for two, and round again |
| `starter` | kit | two bread |
| `prize`, `bonus` | loot tables | one emerald; one lapis lazuli |
| `reward` | function | adds one to `#reward` on `checks` |
| `floor`, `marker` | structure templates | the arena's floor; one emerald block |
| `rp_items`, `rp_state`, `rp_show`, `rp_world`, `rp_logic`, `rp_check`, `rp_script`, `rp_order`, `rp_gift`, `rp_report` | commands | each has a rule behind it; `rp_report` takes a whole number. Every command's word is its element's path, so the Paper runtime's command id is the one a `command_used` rule listens for (B1101 noted that a command whose label differs from its path is not heard until the index carries the command id) |

## The rule books and their routes

58 rules in four books. A rule's route depends on the host (ADR 0144 A1): with the Fabric mod every book is a script, the games triggers reach it through the signal command `msm_signal_msm_sample_rules_paper`, and a command's rule made only of plain steps is the command's own event. On a Paper server and in a data pack, a rule made only of things a command can do is a function. The golden test pins these counts.

| Book | Rules | With the Fabric mod | On a Paper server | In a data pack |
|---|---|---|---|---|
| `rules/players` | 4: joining, dying, respawning, every two seconds for each player | script | functions (B1110's tick function `msm_rules/tick/rules/players`) | the same functions |
| `rules/games` | 15: six pads, the arena entered and left, the game pad entered and left, the round started and ended, the timer ended, the one block broken in any phase and in its second | script through the signal command | functions in the games kinds' hook tags (`msm_rules/run/rules/games/...`) | the same functions |
| `rules/commands` | 11: the pads' twins behind a command, the conditions and steps only a script has, the order of a command and a read, the plain gift, the report of every reading | script; the gift is its command's event | script; the gift is its command's event | left out |
| `rules/events` | 28: the other player triggers, the world's, the explosion, the "any" triggers, and the porch (a games trigger whose rule needs the script) | script | script | left out |
| | 58 | 1 event, 57 script | 1 event, 19 function, 38 script | 19 function, 39 left out |

The vanilla data pack exports with one warning, `export.mod-only-function`, for `msm_rules/signal/area/pad/porch/entered.mcfunction`: the porch's rule needs the script, so its signal function calls a command only the mod has, and the pack leaves that file out. The golden test asserts exactly that warning.

## The world

Every scenario runs in the one world, one after another in the file's order. `world.setup` runs once: the chunks from -16 -16 to 95 47 are kept loaded, the world spawn is 4 100 -12 (the lobby), the difficulty is easy, health does not come back by itself, no mobs spawn, the time stands at 1000 and the weather is clear. The world counts as ready when each read of `world.ready` has held (the chunks loaded and the one block placed by its own load function).

The GameTest server's world is empty air at this height, so a scenario builds the floor it needs and takes it away in its `cleanup`. The pads are at z 20 to 22, the commands' spots ten blocks apart at z 30.5 (the twin of a pad is typed straight south of it), the events' spots at z 44, and the one block at 0 100 40.

## `scenarios.json`, format 1

```json
{
  "format": 1,
  "namespace": "msm_sample_rules_paper",
  "world": { "setup": ["<command>"], "ready": [<read>] },
  "scenarios": [
    {
      "id": "pad-items",
      "name": "<a sentence>",
      "columns": ["fabric", "paper", "datapack"],
      "rules": ["games/pad_items"],
      "players": ["RpItems"],
      "actions": [<action>],
      "cleanup": ["<command>"]
    }
  ],
  "not_played": [{ "rule": "<book without rules/>/<rule key>", "why": "<the cause>" }]
}
```

- **`columns`** on a scenario names the hosts that play it. An action or a read may carry `columns` of its own: it is then skipped on the other hosts. A scenario of the `datapack` column names only rules on the function route.
- **`rules`** names the rules the scenario plays, as `<book without rules/>/<rule key>`. Every rule is in some scenario's list or under `not_played` with its cause; the list is empty since B1105b.
- **`players`** names the scenario's stand-ins: 3 to 16 letters, digits or underscores, and no name in two scenarios, so a score or a tag never passes from one scenario to the next. At the scenario's end the cleanup commands run and its players leave.
- **An action** has exactly one of four keys:
  - `{ "console": "<command>" }`: a command run by the server's console at the world spawn.
  - `{ "player": "<name>", "does": "<what>" }`: a thing a stand-in does (the table below).
  - `{ "wait": <ticks> }`.
  - `{ "expect": [<read>], "within": <ticks> }`: the reads are asked again each tick until each has held once; the scenario fails when one has not held within the ticks (40 when `within` is absent).
- **A read** is one of:
  - `{ "test": "<execute sub-commands>" }`: holds when `execute <text>` succeeds, for example `if score RpJoin msm_sample_rules_paper.joins matches 1`, `if entity @a[name=RpState,team=msm_sample_rules_paper.red]` or `if block 0 100 40 minecraft:stone`. Scores, tags, blocks, mobs and a player's data are all read this way.
  - `{ "items": "<item>", "of": "<player>", "is": <n> }`: `clear <player> <item> 0` counts exactly n.
  - `{ "count": "<selector>", "is": <n> }`: the selector finds exactly n.
  - `{ "heard": "<text>", "by": "<player>" }`: a chat or system line the player got since joining contains the text; `{ "not_heard": ... }` is its opposite.
  - `{ "title": "<text>", "by": "<player>" }`: a title the player was shown contains the text.
  - `{ "dialogs": <n>, "by": "<player>" }`: the player was shown at least n dialogs.

| `does` | More keys | What the stand-in does |
|---|---|---|
| `join` | | joins at the world spawn |
| `leave` | | leaves the server |
| `respawn` | | presses Respawn on the death screen |
| `chat` | `text` | says a chat line |
| `command` | `text` | types a command (no slash) |
| `break` | `at` (x y z) | starts breaking the block from above, as a click does (in Creative mode, as in the scenarios, that breaks it) |
| `use_on` | `at` | uses the held item on the block's top face |
| `use_item` | | uses the held item in the air |
| `interact` | `entity` (a tag) | uses the nearest mob with the tag |
| `click` | `slot` | clicks a slot of the open inventory |

A stand-in is a real player without a client: it does not walk or fall, so a scenario moves it with `tp`; a player who has just joined cannot be hurt for 60 ticks, so a scenario that hurts one waits 70 first.

## The scenarios

41 scenarios: 41 in the `fabric` column, 41 in `paper` (with `event-eat` again since B1106b), 13 in `datapack`.

| Scenarios | Columns | What they play |
|---|---|---|
| `players-join-and-every`, `players-die-and-respawn`, `players-every-on-the-death-screen`, `players-die-and-leave` | all three | B1110's four player triggers: a welcome and a count at joining and again at joining again, a count at dying, the kit after a respawn, a count every two seconds that also runs on the death screen, and a death together with leaving counted once |
| `pad-items`, `pad-state`, `pad-show`, `pad-world`, `pad-logic`, `pad-checks` | all three | a player walks onto a pad; its rule runs every step and condition a function can do, in six packs: items, the player's state, what a player sees, the world, the logic steps, the conditions |
| `arena-in-and-out`, `game-round`, `one-block` | all three | the area entered and left; a round started by a pad, its timer, its end and the arena put back; the one block counted at every break and heard in its second phase |
| `porch-order` | `fabric`, `paper` | a games trigger whose rule needs the script: a counter, and the order of a command and a read |
| `command-items`, `-state`, `-show`, `-world`, `-logic`, `-check` | `fabric`, `paper` | the pads' twins typed as commands, run by the script; `command-check` also asks the seven conditions only a script can ask |
| `command-script`, `command-order`, `command-gift`, `command-report` | `fabric`, `paper` | heal, feed, launch, a statistic, an explosion and a wait; the order of a command and a read; the plain gift (the command's own event); all fourteen readings said back |
| `event-leave`, `-chat`, `-dimension`, `-mount`, `-craft`, `-pick-up`, `-sleep`, `-advancement` | `fabric`, `paper` | the player triggers of the script host |
| `event-eat` | `fabric`, `paper` | eating a golden apple; back in `paper` since B1106b gave the Paper script host the eaten item (see Measured on Paper) |
| `world-start-and-every`, `explosions` | `fabric`, `paper` | the world started and every two seconds; TNT that breaks nothing, a creeper stopped, every explosion counted |
| `event-use-block`, `-break`, `-place`, `-use-item`, `-pig-hurt-and-die`, `-use-mobs` | `fabric`, `paper` | the "any" triggers, with the stopped break and the refused placing |

## Measured on Fabric (B1105, 2026-12-09)

`SampleRulesPaperParityTest` (one GameTest, `sample_rules_paper_parity_test_scenarios`) reads the copy of `scenarios.json` the parity build puts into its jar. The run's column is the `fabric` one when the project's commands are registered and the `datapack` one when only its functions are; with neither the test passes at once and logs `skipped` (its name also matches the older filter `sample_rules_*`, which runs against `fixtures/sample-rules`).

| Column | Default version | Test version |
|---|---|---|
| `fabric` (content jar) | 41 of 41 in each of four runs, 723 to 746 ticks | 41 of 41 in each of four runs, 736 to 747 ticks |
| `datapack` (the pack as a mod, no runtime) | 13 of 13 in each of four runs, 339 to 374 ticks | 13 of 13 in one run, 373 ticks |

With `games/any_break` played (B1105b, 2026-12-09), on the default version: `fabric` 41 of 41 in 757 ticks, `datapack` 13 of 13 in 387 ticks. The same scenarios on the jars built without the fix stop at `one-block` in both columns, on the first read of `#one_block`.

The ticks differ from run to run because the rain and "every two seconds" come when they come. The same parity jar keeps `fixtures/sample-game-modes` at 7 of 7 on its content jar.

The hosts differ in what a rule sees, and the file says so read by read (a read with `columns`):

- **A command inside a rule a command fired (ADR 0144 PR4).** With the Fabric mod, a rule fired by a command (a games signal, or a project command a player typed) has each command it runs held back until the rule has returned, and gets 0 as the answer. `porch-order` and `command-order` measure it: a block set by a command step and asked for by the rule on the next line is **not there yet** (`..._command_then_read_not_yet`), and a block set by the rule itself and asked for by a command on the next line **is seen** (`..._step_then_command_seen`). It follows that, on Fabric in such a rule:
  - the three conditions a script asks by a command, `on_team`, `score_at_least` and `in_area`, read "no" (`pad-checks` and `command-check` expect their marks absent on Fabric, present in a function);
  - the readings `score`, `timer_left` and `team_size` read 0 (`Points: 0, seconds left: 0.` on Fabric against `Points: 4, seconds left: ` in a function, where a timer that is not running prints nothing; `Points 0.`, `Left 0.` and `Team 0.` in `command-report`);
  - "set the most hearts to 12", then "one more heart" ends at 22 health points on Fabric (the added heart is added to the 20 the rule still reads, and the held-back 24 is then overwritten) and at 26 in a function.
- **The boss bar** of a function is `msm_sample_rules_paper:rules_alert` with 1000 steps (3 of 10 reads 300), read in the function columns only; the script's bar has no id a command can ask for.
- **`players-die-and-leave`**: the GameTest's stand-in reads no saved player, so the one who comes back is a new, living player and has nothing to respawn from. The death and the second joining are read in every column; the respawn after coming back is an action and a read of the `paper` column alone.

Every rule is played (B1105b, 2026-12-09). `games/any_break` was not until then: a one block's rule for every phase and its rule for one phase share one hook tag (`msm_games/one_block/magic_block/broken`), and the Rules' compile kept one signal a tag, so the bridge wrote only the second phase's signal function into the tag and the rule for every phase never ran, with the mod or without. The compile now keeps one signal a signal function: the tag names both functions in rule order (`msm_rules/signal/one_block/magic_block/broken`, then `.../broken/2`), and the function route puts each one's run functions in its place. `one-block` reads `#one_block` on `checks` at 1, 2, 3 and 4 after the four breaks in all three columns, and the golden test checks that a tag or a function names every run function of the pack.

Done by the rules but not read, because a command has no reading of it: the action bar line, the sound, the particles, the script's boss bar, the launch, the food given and the chat line that was stopped (its mark is read). In a function, "set on fire" and "ride" on a player do nothing (a function has no command for either on a player); neither is read on any host.

## Measured on Paper (B1106, 2026-12-09)

`tools/run-paper-server --checks sample-rules-paper` (`checks/sample-rules-paper.ts`) reads this file and plays its `paper` column with the project's Paper plugin, or its `datapack` column with `--datapack` and the vanilla data pack alone, on Paper 26.3 build 273 with headless stand-ins (the chat line, the inventory click and the other `does` kinds are the tool's `bot/`). A scenario's expect asks its console reads in one batch a tick and its players' reads from what their client was sent; the rows are one a scenario.

| Column | Run 1 | Run 2 |
|---|---|---|
| `paper` (the plugin: the function route and the script host) | 40 of 40, 1040 ticks, 42 of 42 checks | 40 of 40, 1077 ticks, 42 of 42 checks |
| `datapack` (the data pack alone) | 13 of 13, 493 ticks, 14 of 14 checks | 13 of 13, 493 ticks, 14 of 14 checks |
| `paper` with `event-eat` (B1106b) | 40 of 41 (`players-die-and-respawn`: the kill landed on a stand-in still loading in, which takes no damage; fixed at its cause in B1108, `Round.join` waits for the marker command's answer after `player_loaded`), then 44 of 44 rows in each of two runs | 41 of 41, 43 of 43 checks |

- **The values of the script-routed rules equal Fabric's.** Every `paper` read set equal to Fabric's by B1105 held as written: the order tags of `porch-order` and `command-order`, the 22 health points of `command-state`, the zeros of `command-show` and `command-report`, the three absent marks of `command-check`. Paper's script host holds a rule's commands back until it returns, as the Fabric mod does (ADR 0144 PR4 holds on Paper too), so no read needs a `paper` value of its own.
- **The script host's cost (ADR 0144 D13)**, from the line the host logs when the plugin is disabled, over the whole run (the 40 scenarios, then sixteen stand-ins for 200 ticks): 0.444 and 0.573 ms a tick on average, 21.1 and 23.9 ms at most, over 1339 and 1459 ticks with work. The limit is 1 ms on average. The server's own tick time with the sixteen stand-ins: mean 9.1 and 12.3 ms.
- **The console's answers (PR11).** A rule's commands run as the console; an operator hears their answers as `chat.type.admin(Server, ...)` lines (a placed template, the world spawn, the world border) and the answers to commands run as the operator as `chat.type.admin(<name>, ...)` lines (a scheduled function, an added tag); a player who is not an operator hears none of them. The run reads this with two stand-ins, one an operator, around one typed command (`rp_world`).
- **`event-eat` was left to the `fabric` column until B1106b**, by its measured cause: the events book reads `e.item.id` in its eating rule, and the Paper script host's profile (`packages/plugins/rules/api/rules-script-profile.json`) gives `PlayerAteEvent` only `player`. At the first golden apple eaten the host logs at ERROR `rule book msm_sample_rules_paper:rules/rules/events uses PlayerAteEvent.item, which a Paper server's script host does not have ...; the book is not run`, and from then on every rule of that book stops: in the first run `event-sleep`, `event-advancement`, `world-start-and-every`, `explosions` and the six "any" scenarios failed after it (25 of 41). The fix is the host's: the eaten item in the profile and in `PlayerAteEvent` on Paper, or the compile refusing the rule for Paper with a named problem. The scenario goes back into `paper` with that fix. **Fixed by B1106b (2026-12-09):** the host has `PlayerAteEvent.item`, the profile is generated whole, and the export leaves out one rule (not the book) whose script reads a member the profile lacks; measured 41 of 41 in the `paper` column.
- The flat world's `No key layers in MapLike[{}]` error line at start-up is Paper's own reading of the generator settings and harmless.

Kept from B1105's notes:

- B1110's limits hold for the four player triggers: they act at the start of the server tick after the event; "every few seconds" falls on the same tick for every player, counted from the pack's load, and also runs on the death screen; leaving the End by its portal is no respawn; under immediate respawn the dying rule sees the respawn place; a death together with leaving is told at the next joining at the latest. Its scores are `msm_sample_rules_paper.msm_rules_left`, `_died` and `_respawn`, its tag `msm_sample_rules_paper.msm_rules_seen`.

## Checking it by hand

The in-game check waiting on the user (`docs/HANDOFF.md`, Waiting item 51) plays the scenarios of "The scenarios" above by hand, three ways: on a Paper server with the exported plugin (**Export as a Paper plugin…**), on a server or single-player world with the data pack alone, and with MSM's mod through **Play**. In each, note any scenario whose rule does nothing or does something else, with the column it belongs to; a scenario outside a column is expected not to run there.

## Parity on Minecraft 1.21.11 (B1383)

The `fabric` column: 41 of 41 scenarios pass on 1.21.11, as on 26.4. 1.21.11 keys an inline predicate by `condition`, not `type`, so the parity test runs a scenario's `test` command through the version seam `ParityCalls.command`. The `paper` and `datapack` columns stay on the versions that have them.

## Parity on NeoForge (B1413)

The fixture's parity GameTests on its NeoForge content jar (`@msm/exporters/neoforge-content-jar` with the NeoForge runtime nested), run by `engine-mod/parity/neoforge` on ModDevGradle's GameTest server; Fabric's column is the same filter on the Fabric content jar through `tools/run-fabric-server`, measured the same day on 26.4.

| Filter | Fabric 26.4 | NeoForge 26.4 | NeoForge 26.3 |
| --- | --- | --- | --- |
| `sample_rules_paper_parity_test_*` | 1 (41 of 41 scenarios) | 1 (41 of 41 scenarios) | 1 (41 of 41 scenarios) |

Every test run passed. Left out on NeoForge: None in the `fabric` column, which is the column a content jar plays on either loader; the `datapack` column (the vanilla data pack, no runtime) stays Fabric's. Not on NeoForge yet: the ejected jar (reserve B1420) and 1.21.11 (B1417).
