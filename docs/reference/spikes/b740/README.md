# B740 spike: batch 2's community games on a data pack

Answers the nine questions of brief B740 in [`docs/PLAN-game-studio.md`](../../../PLAN-game-studio.md) section 7 ([ADR 0132](../../../adr/0132-game-and-map-studio.md)), numbered **K22 to K30** after B720's K1 to K21, with four more findings (K31 to K34), limits **GL15 to GL26** and what this changes in batch 2's briefs B741 to B748. Measured on 2026-12-03 on this cloud machine (4 cores, 15 GB, load average 1 to 2 during the runs; every time below is still an upper bound) for the targets 26.3 and 26.4-snapshot-7. Nothing here is built, linted or shipped; no code was left in `engine-mod/` or `app/`.

Clean room: Mojang classes were read with `javap` signatures only (no `-c`, no method body). Behaviour was learned by observation: the spike's own data pack on a real dedicated server, with stand-in players acting through the game's own network handlers. No vanilla file was copied.

**In short.** All eight batch 2 types play as a plain data pack on both targets, and every game's tick function stays under B720's bar of 1.0 ms with 8 to 24 players. Both targets answered every question the same way. What changes the plan: (1) Hide and seek plays without mods in full (a block display and an interaction entity follow the hider in the same tick; a hit, a use, an arrow or a hit on the invisible body each say "found"), so its mark becomes "Plays without mods"; (2) a dialog does **not** resolve score text (the client gets the raw score component), so a shop's balance is written by a macro each time it opens; (3) every secret game must turn off `show_advancement_messages` and `show_death_messages`, give by `item replace` rather than `give`, and keep or clear inventories at a death, or the roles leak; (4) a command block's conditional looks at the block **behind** it (opposite its facing), not at the block that ran before it, all three blocks share the block entity id `minecraft:command_block`, and a `/give` of a filled block needs `id` and can only be placed by an operator in creative; (5) the advancements screen shows a story's step only once the step, its parent or its grandparent is done, and a parent does not gate its child: every step needs its own "parent done" condition; (6) `worldborder set <width> <time>` and `worldborder warning time` count **ticks** without the `s` suffix.

## What was run

- **A Fabric dedicated server per target**, as in B720 (the cached server jars, loader and Fabric API of `tools/run-fabric-server`, `~/.cache/msm-fabric-server`), a flat world, one server at a time, driven over stdin by `spike-src/srv.py` and `spike-src/run_q.py`. One fresh world per target, 56 stand-in players in all (at most 24 in one game), groups H (hide and seek), R (TNT run), M (murder mystery), P (build battle), C (parkour), L (loot chests), D (dialogs), K (command blocks), S (story) and U (UHC and the border).
- **The game logic is a plain data pack** (`spike-src/make_pack.py` writes `b740`: 97 functions, 11 advancements, 3 dialogs, 2 dialog tags, 2 loot tables, 2 structure templates). Vanilla commands only, besides the spike mod's log lines (`b740 log <text component>`), which sit on lines of their own and are left out of the offline check. The two command block structures (`cb_with_id`, `cb_no_id`) are written by MSM's own structure lowering (`structureTemplateToNbt` and `writeNbt` from `packages/plugins/structures/src/nbt/`, read only, `spike-src/structure_cb.ts`), so K29 tests what B743 will write.
- **The stand-in players** are B720's (`spike-src/B740Spike.java`: a real `ServerPlayer` on a vanilla `Connection` in a Netty `EmbeddedChannel`, ticked like a connection, answering keep-alives, teleports and the end of loading), with additions for this spike: walking (`b740 walk <name> <dx> <dz>`, a step a tick through `setPos` and `setOnGround`, with simple gravity under `b740 physics 1`); real arrows (`b740 shoot`, an `Arrow` shot by the player with a bow); `b740 ent` and `b740 pinfo` (an entity's box, whether it can be picked, collided with, attacked and hit by projectiles, and whether it is invisible to a given player; a player's block and entity reach); `b740 watch` (what a player is sent: entity data, equipment, entities added and removed, teams, scores, display slots, advancements with their visibility, player info, opened screens and their contents); `b740 pcount` (packets sent to a player, by class and by the moved entity's type); `b740 every <n> <command>` (a command run at the end of each tick and timed: median, mean, 95th percentile, most and least).
- **Costs:** `b740 every` times a game's tick function over 100 to 230 real ticks while the players move; `b740 time <n> <command>` times a one-off function n times; `b740 perf` records whole server ticks. The function times are the useful ones.
- **Offline forms:** every game-logic line through `@msm/schemas/mcfunction` on both targets (`spike-src/check_forms.ts`, run by Vitest from the scratchpad against the repository's source, read only): `results/spyglass-forms.json` (K34).
- `results/server-26.3.json` and `results/server-26.4.json` hold every scenario's steps and console.

Both targets behaved the same in every answer below; the differences seen were random picks (roles, loot) and timing noise.

## Answers

### K22 The display-entity disguise in full

**Go without mods, both targets. Verdict for the pill: "Plays without mods" (the mod's true disguise as the better form).** B720 K18's form, now measured end to end with a seeker (Sam) and 1 to 16 hiders.

The hider (run as the hider):

```mcfunction
scoreboard players add #next <ns>.id 1
scoreboard players operation @s <ns>.id = #next <ns>.id
team join <ns>.hide @s
clear @s
effect give @s minecraft:invisibility infinite 0 true
execute at @s run summon minecraft:block_display ~-0.5 ~ ~-0.5 {Tags:["<ns>.disg","<ns>.new"],block_state:{id:"minecraft:oak_leaves",properties:{persistent:"true"}},teleport_duration:1}
execute at @s run summon minecraft:interaction ~ ~ ~ {Tags:["<ns>.catch","<ns>.new"],width:1.0f,height:1.0f,response:1b}
scoreboard players operation @e[tag=<ns>.new] <ns>.id = @s <ns>.id
tag @e[tag=<ns>.new] remove <ns>.new
```

with the team `nametagVisibility never` and `seeFriendlyInvisibles true`, and each tick `execute as @a[team=<ns>.hide] at @s run function <ns>:follow`, which teleports the display (`~-0.5 ~ ~-0.5`) and the interaction (`~ ~ ~`) whose id score matches.

- **What a seeker is sent** (`b740 watch Sam`): the hider's entity flags with the invisible bit (`0=32`), the team with the name tag hidden, the display's block state, the interaction. **Armour and the held item are sent as equipment** (an iron helmet and a stick reached Sam; `clear` sent air): the game keeps hiders' hands and armour empty. Putting on armour also announced "H01 has made the advancement [Suit Up]" in everyone's chat (K24).
- **What the server thinks** (`b740 ent`, `b740 pinfo`): the display has a zero box, cannot be picked or collided with and is not hit by projectiles; the interaction is 1 x 1, can be picked (hit and used), is not collided with and is **not hit by projectiles**; the hider is invisible to the seeker and visible to a teammate (`seeFriendlyInvisibles`), and can still be picked.
- **Following:** a follow run right after a teleport put the display exactly at the hider's position minus 0.5 in the **same tick** (hider at 10.5, display at 10.0). The interpolation a seeker's client draws (`teleport_duration:1`) is an in-game check.
- **Being found**, each in the tick it happened:
  1. a hit on the interaction: its `attack` record; `execute on attacker` named Sam, and the id score named the hider;
  2. a use (right click) of the interaction: its `interaction` record; `execute on target` named Sam;
  3. a hit on the invisible hider's own body: an advancement `minecraft:entity_hurt_player` with `"damage": {"source_entity": {"minecraft:team": "<ns>.seek"}}` (the 26.x sub-predicate map) ran its reward as the hider;
  4. **an arrow** from 6 blocks: it passed through the interaction and hurt the hider (20 to 15 health), and the same advancement fired (the arrow's owner is the source entity).

  So "found" is (1) or (3); (2) is optional; (4) needs nothing more.
- **A mob disguise** (a pig with `NoAI`, `Silent`, `PersistenceRequired`, kept on the hider by `tp @s ~ ~ ~ ~ ~`): it follows and turns with the hider, has its own 0.9 box and is hit by projectiles. A hit on a plain pig fired `minecraft:player_hurt_entity` (health 10 to 9.15); a hit on an **`Invulnerable` pig fired nothing**. A mob disguise must stay hittable (give it a large `Health` or heal it) or carry an interaction as the block does.
- **Cost**, function time per tick while every hider walks, median (95th percentile), 26.3 / 26.4:

  | Tick function | 8 hiders | 16 hiders |
  |---|---|---|
  | follow, B720's scan of every display and interaction | 0.45 (1.17) / 0.55 (1.47) | 0.45 (0.66) / 0.49 (0.74) |
  | follow, scans limited by `distance=..8` | 0.40 (0.79) / 0.39 (0.74) | 0.58 (0.71) / 0.51 (0.63) |
  | found: both records checked on every interaction | 0.17 (0.40) / 0.14 (0.41) | 0.17 (0.38) / 0.20 (0.27) |
  | pig follow with `distance=..8` | 0.12 (0.21) / 0.15 (0.21) | 0.09 (0.16) / 0.13 (0.19) |

  Limiting the scans by distance does not pay; the cost is the per-hider `as @e` scan, as B720 said. All are under the bar.
- **Traffic:** with 8 hiders walking, the seeker was sent **14.4 packets a tick** (block displays 7.8, interactions 2.6, players 3.9) against 4.0 with the players alone: each moving display sends its position every tick. Fine on a LAN or a server; a figure for B748's help text, not a limit.

### K23 TNT run's cost

**Go, both targets.** Two floors of white wool (64 x 64, y -40 and -50), 4 to 24 runners walking at 0.28 blocks a tick with gravity.

The form that worked (`ra`):

```mcfunction
# tick: four corners of each runner, a hair under the feet
execute as @a[tag=<ns>.run] at @s positioned ~-0.3 ~-0.01 ~-0.3 if block ~ ~ ~ minecraft:white_wool align xyz positioned ~0.5 ~0.5 ~0.5 run function <ns>:step
# (the same for ~0.3 ~-0.01 ~-0.3, ~-0.3 ~-0.01 ~0.3, ~0.3 ~-0.01 ~0.3)
scoreboard players add @e[type=minecraft:marker,tag=<ns>.fall] <ns>.t 1
execute as @e[type=minecraft:marker,tag=<ns>.fall,scores={<ns>.t=6..}] at @s run function <ns>:drop
execute as @a[tag=<ns>.run,x=40,y=-62,z=0,dx=63,dy=6,dz=63] run function <ns>:out
# step: mark it at once (so it is taken once), drop it later
setblock ~ ~ ~ minecraft:red_wool
summon minecraft:marker ~ ~ ~ {Tags:["<ns>.fall"]}
# drop
setblock ~ ~ ~ minecraft:air
kill @s
```

- **Cost of the tick function**, median (95th percentile), 26.3 / 26.4: 4 runners 0.65 (1.03) / 0.60 (1.08); 8 runners 0.64 (1.19) / 0.55 (0.83); 16 runners 0.38 (0.98) / 0.42 (0.65); 24 runners 0.54 (0.81) / 0.47 (0.99). The parts, once each with 24 runners on the floor: one corner check for all 0.012 to 0.021 ms, the marker count 0.007 to 0.011 ms, a step 0.016 to 0.026 ms, a drop 0.018 to 0.031 ms. The count of runners hardly moves the figure: the time is in the four `as @a` scans and the markers (50 alive at once with 24 runners).
- **With falling blocks** (`rb`: the drop also summons `falling_block {BlockState:{id:"minecraft:red_wool"},Time:1,DropItem:0b,CancelDrop:1b}` half a block down): 1.10 / 0.83 ms median and a whole tick about twice as long (3.8 / 3.1 against 1.6 / 1.5 ms with 24 stand-ins), 160 to 182 falling entities at once. `CancelDrop` left no block and no item behind; all were gone after 50 ticks. A look only (in-game check), for twice the cost.
- **Without markers** (`rf`: the step only turns the block red; every 4 ticks one `fill ... air replace minecraft:red_wool` per floor): 0.21 / 0.24 ms median but 1.35 / 1.03 ms at the 95th percentile (each clear of two 64 x 64 fills costs 0.53 ms), and a delay of 0 to 3 ticks is too short: every runner fell through. Not used.
- **Timing:** a runner who stops falls 6 to 10 ticks after stepping on a block, lands on the lower floor and is out after the second (`R out`). Natural sand standing on TNT falls about one tick after the TNT is removed and lands as a block, which a game does not want.
- **Fall-out needs a full box:** a selector with only `y` and `dy` covers the 1 x 1 column at the command's position (`@a[y=-62,dy=6]` found 1 runner of 2; the full box found both). B726's `fall_out` already writes the full box; B747's must too.

### K24 Secret roles and titles to one player

**Go, both targets**, with the leaks below closed by the game.

- **Nothing is sent for tags or hidden scores:** a quiet tick sent Bob 2 or 3 packets, and a tag on Ann or a score on an objective that is not displayed added none.
- **Titles, subtitles and `tellraw` to a selector reach only that player**: "Murderer" with its subtitle and "Only you can read this line." reached the murderer alone; "Detective" and "Innocent" their players.
- **Who killed whom:** `minecraft:player_killed_entity` with an `entity` condition `{"minecraft:entity_type": "minecraft:player"}` and `"killing_blow": {"tags": [{"id": "#minecraft:is_projectile", "expected": true}]}` (the tag id with `#`; without it the pack does not load) told a bow kill from a knife kill (`expected: false`), each rewarding the killer in the kill's tick. A detective's real arrow killed the murderer, and the reward ran as the detective.
- **Leaks a murder mystery must close** (each seen by the other players):
  1. a **displayed objective** sends every holder's score to everyone (sidebar or `below_name`); keep role scores off display;
  2. **held items are sent as equipment**: the detective's bow in hand reached everyone (fine), and so would the knife;
  3. **`give`** drops an item entity that flies to the player, which others see (an item added at the player's feet, then removed): give by `item replace entity <t> hotbar.<n> with <item>`;
  4. **death messages** name the killer ("Dan was slain by Ann") to everyone; with `show_death_messages false` none is sent and the victim's death screen is blank;
  5. **vanilla advancements** announce in chat ("Cid has made the advancement [Take Aim]" after the bow kill): `show_advancement_messages false`;
  6. **a dead player's items drop** where they died (the knife lies on the floor): `keep_inventory true`, or `clear` at the death;
  7. the change to spectator is sent to everyone through the player list (fine: deaths are public).
- **Health under names for UHC:** `scoreboard objectives setdisplay below_name <health objective>` sent every player's health to everyone, as wanted.

### K25 Plot keeping

**Go with a limit, both targets.** Eight 16 x 16 plots, each in a box of barriers (`fill ... minecraft:barrier outline`: walls, floor and roof), builders in creative.

- **Reach:** a creative player's block and entity reach are 5.0. The server **does not ray-test** a use on a block: standing at x 135.5 (the wall at 136), stone was placed at 137, 139 and 140 past the wall; at 142 (6.5 away) it was not. A vanilla client's ray stops at the barrier (in-game check), so only a modified client builds past the wall, up to 5 blocks.
- **A creative builder breaks a barrier** like any block. Rebuilding all eight boxes costs 6 to 7 ms (the first call 27 to 31); resetting eight plots (air, floor, entities killed) 11 ms (the first 17 to 32).
- **Lava** poured at the edge stayed inside the wall.
- **Moving back** (one line a plot: `execute as @a[tag=<ns>.bb,scores={<ns>.plot=<k>}] unless entity @s[x=..,y=..,z=..,dx=15,dy=21,dz=15] run tp @s <centre>`) brought a builder outside his plot back to its centre; 0.05 ms a tick for 8 (0.12 at the 95th percentile).
- **Theme:** `execute store result score #theme <ns>.t run random value 1..10`, weights as score ranges, the title by a macro: 0.25 ms.
- **Votes:** `/trigger` with `enable` at the start of each plot's judging; votes from the plot's own builder are skipped by the tally (on 26.3, 6 of 7 counted, sum 17); out-of-range values are ignored; one tally 0.22 ms.

So Build battle keeps the mark "Yes, with a limit": the walls are a barrier box rebuilt now and then, builders who leave are moved back, and a modified client can still place a few blocks past the wall (GL19).

### K26 Checkpoints

**Go, both targets.** A strip with five checkpoints, 24 runners.

- **The tick** (one line a checkpoint): `execute as @a[tag=<ns>.runner,x=<x>,y=<y>,z=<z0>,dx=1,dy=2,dz=2,scores={<ns>.cp=..<k-1>}] run function <ns>:reach_<k>` with `reach_<k>` setting the score, `spawnpoint @s <pos>` and `title @s actionbar`; a clock score per runner; a finish box; a fall box that sends the runner back. 0.16 / 0.13 ms median for 24 runners (0.62 / 0.63 at the 95th percentile).
- **Going back to the last checkpoint:** one line a checkpoint (`execute if score @s <ns>.cp matches <k> run tp @s <pos>`) costs 0.016 to 0.018 ms; a list in storage read by a macro 0.05 to 0.09 ms. Use the lines (a course has tens of checkpoints, not thousands).
- **Three ways back, all worked:** falling into the box; dying (the `spawnpoint` brought the player back at the checkpoint, `immediate_respawn` on); a **carrot on a stick** (`minecraft.used:minecraft.carrot_on_a_stick` rose on use; reset it after); `/trigger <ns>.back`.
- **Best times:** a second, slower run kept the best (195 ticks run, 185 kept); the board holds minus the best, so the fastest has the highest score (the sidebar lists the highest first: in-game check); each player's line shows the time as text through `scoreboard players display numberformat <player> <objective> fixed {"text":"0:09.25"}` written by a macro from the ticks (minutes, two digits of seconds, two of hundredths). The packet carried the fixed text for each line; how the sidebar draws it is an in-game check.
- The action bar "Checkpoint k" reached the runner only.

### K27 Loot chest refills

**Go, both targets.** 256 chests in a loaded area, loot table `<ns>:chest` (3 to 6 rolls).

| Way | What happens | Cost, 64 / 128 / 256 chests, median ms, 26.3; 26.4 |
|---|---|---|
| `data merge block <pos> {Items:[],LootTable:"<table>"}` | the chest empties and rolls when first opened (or broken), items in scattered slots as in vanilla | 2.7 / 2.0 / 2.4; 2.8 / 1.9 / 2.2 |
| `loot replace block <pos> container.0 27 loot <table>` | filled at once, from slot 0 in order | 2.6 / 2.6 / 3.0; 3.8 / 3.1 / 4.4 |
| `loot insert <pos> loot <table>` | adds to what is there (twice gives more) | 0.9 / 1.5 / 2.1; 1.8 / 2.1 / 3.2 |

- About 0.01 to 0.02 ms a chest, once a refill: no limit worth stating. The first call of each is 2 to 6 times slower (warm-up).
- **Unloaded chunks:** `execute if loaded` was false for a chest 2,000 blocks away, and the merge answered "That position is not loaded" (inside a function the line fails silently). A refill needs the arena loaded: `forceload` the arena, or refill when players are in it.
- **On a timer:** `schedule function <ns>:refill 40t` refilled on time.
- `merge` looks like vanilla (scattered slots, rolled when seen); `loot replace` packs the items into the first slots. B746 uses `merge`.

### K28 Dialogs as shops and votes

**Go, both targets**, with one surprise.

- **A shop:** a `minecraft:multi_action` dialog with a body (`minecraft:plain_message`, `minecraft:item`) and buttons whose action is `minecraft:run_command` with `trigger <ns>.buy set <n>`; the tick acts on the trigger score, checks the price (coins in a score, or items counted by `execute store result score ... run clear @s <item> 0`) and resets and re-enables it. A dialog that stays open after a button (`"after_action": "none"`) must say `"pause": false`, or the server stops loading the whole pack: "Dialogs that pause the game must use after_action values that unpause it after user action!" (B720's rule: a registry error stops the server).
- **Score text is not resolved:** the dialog sent to the player carried `score{name='@s', objective='<ns>.coins'}` as it was written, both for a dialog by id and for an inline `dialog show`; `tellraw` resolves the same component, a dialog does not. A client knows only the scores of displayed objectives, so the balance would show blank or wrong (in-game check). **The form that works is a macro:** `execute store result storage <ns>:shop coins int 1 run scoreboard players get @s <ns>.coins` then `$dialog show @s {type:"minecraft:notice",...,contents:"You have $(coins) coins."}`; the player was sent "You have 3 coins".
- **Check before you act:** the first version bought and then, in the same function, found the coins too few and said so; test the price once (or act last).
- **Players cannot run `/function` or `/dialog`** ("Unknown or incomplete command" at a player's permission), so buttons use `/trigger`. What a client does with another command from a button (a confirmation screen) is an in-game check.
- **A vote:** a `minecraft:multi_action` dialog with a `minecraft:single_option` input (`key: "choice"`, options 1 to 5, one `initial`) and a button `minecraft:dynamic/run_command` with the template `trigger <ns>.vote set $(choice)`, shown with `dialog show @a <ns>:vote`. The client fills the template; the spike ran the line it sends as each player. **One vote each:** a second `/trigger` was refused ("You cannot trigger this objective yet") until the next `enable`. 25 votes tallied (most votes, a tie keeps the first: 6, 0, 10, 1, 8, winner 3) in 0.11 to 0.13 ms.
- The dialog tags `minecraft:quick_actions` and `minecraft:pause_screen_additions` loaded; what the client shows is an in-game check.

### K29 Command block block entities on 26.x

**Go, both targets.** What `data get block` showed for each block:

| Field | Type | Notes |
|---|---|---|
| `id` | string | `minecraft:command_block` for **all three** blocks (impulse, chain, repeating) |
| `Command` | string | the command, without a leading `/` |
| `auto` | byte | 1 = always active; 0 = needs redstone |
| `powered` | byte | the redstone state the game keeps |
| `conditionMet` | byte | the last condition check |
| `SuccessCount` | int | the last run's result; what a conditional block behind reads |
| `LastExecution` | long | game time of the last run; written after the first run |
| `TrackOutput` | byte | 1 by default |
| `UpdateLastExecution` | byte | 1 by default |
| `components` | compound | empty |

`LastOutput` and `CustomName` were not seen (the logged commands write no output; verify at implementation). The block states are `facing` (`north`, `east`, `south`, `west`, `up`, `down`) and `conditional` (`true`, `false`) on all three.

- **Chains** (`setblock <pos> minecraft:chain_command_block[facing=east,conditional=true]{Command:'...',auto:1b}`): an impulse block ran on a rising edge (a redstone block placed under it) and the chain ran in the same tick, block by block in the direction each block faces, turning where a block faces another way; a chain block with `auto:0b` did not run without redstone of its own. A second run needed a new rising edge.
- **Conditional:** a conditional chain block ran after a block that succeeded and was skipped after one that failed (`execute if entity @e[tag=<nobody>]`). It reads the block **behind it, opposite its own facing**: a conditional block facing up, reached from the side by a chain, ran only once the block **below** it had `SuccessCount` above 0, whatever the block that reached it had done.
- **Repeating** with `auto:1b` ran every tick, its chain after it. **Order in a tick:** the tick function first, then command blocks (the tick function logged at game time N, the repeating block and its chain at N+1, then the tick function at N+1).
- **Game rules:** `command_blocks_work` (true by default) stopped every command block when false; the 26.3 `server.properties` has no `enable-command-block` (the game rule replaces it). `max_command_sequence_length` (65536 by default) caps a chain: at 1 the server said "Command Block chain tried to execute more than 1 steps!" each tick.
- **`/give` of a filled command block** (exact syntax, both targets):

  ```mcfunction
  give @p minecraft:command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say hi",auto:1b}]
  give @p minecraft:chain_command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say hi",auto:1b},minecraft:block_state={conditional:"true"}]
  ```

  `id` is required ("Malformed 'minecraft:block_entity_data' component: 'Expected 'id' field'"), and is `minecraft:command_block` for chain and repeating blocks too; `conditional` goes in `minecraft:block_state`; the facing comes from how the player places it. **Only an operator in creative can place it:** a creative non-operator and a survival operator placed nothing. Placed with `auto:1b`, an impulse block ran once at once.
- **SNBT in structure files:** MSM's structure lowering wrote `block_entities: [{pos, nbt: '{id:"minecraft:command_block",Command:"...",auto:1b}'}]` and `place template` placed it: the always-active impulse block ran at placement and its chain followed (the conditional block after a success ran). A block entity written **without `id`** also loaded and ran from a structure (the block decides), but write it always (`/give` needs it). A structure saved by the game (a structure block in `SAVE` mode, powered) kept the runtime fields (`LastExecution`, `SuccessCount`, `conditionMet`, `powered`) and lived in memory: `place template` read it back, `save-all flush` wrote no file.
- **What `@msm/sim` would need for B744** (from reading `packages/sim`, not measured): `SimWorld` keeps a palette per position and no block entities; `setblock` with NBT and `place template` drop block data; the Power tool flips a `powered` or `lit` property and no signal travels (`tick/power.ts`). So: block entities per position (at least `Command`, `auto`, `SuccessCount`, `conditionMet`) kept by `setblock`, `fill`, `clone` and `place template`; a rising edge from the Power tool (or a placed redstone block) for impulse blocks; repeating blocks every tick after the tick function; chains along each block's facing with the conditional reading the block behind; `command_blocks_work` and the sequence cap; and the feedback "runs in the game only" for anything else.

### K30 Stories by advancements

**Go, both targets.** A tree of six steps: a root (`minecraft:impossible`, granted by the story's start function; a background texture; no toast, no chat), "talk to Anna" (`minecraft:player_interacted_with_entity` on an interaction entity with her tag), "climb the tower" (`minecraft:location`), a hidden "find the key" (`minecraft:inventory_changed`, a `custom_data` item), "beat the guard" (a challenge: `minecraft:player_killed_entity`, rewards: a function, 50 experience and a loot table), and an unguarded step.

- **A parent does not gate its child.** The unguarded step (a child of "talk") fired the first time the player stood on the tower, before the story had even started. Each guarded step carries the order in its own player condition, `{"type": "minecraft:entity_properties", "entity": "this", "predicate": {"minecraft:type_specific/player": {"advancements": {"<previous step>": true}}}}` (26.x: `type_specific/player`, not `minecraft:player`, which does not load); those did not fire out of order, and fired in order after.
- **What the player's advancements screen gets** (the advancement packet): another player with no step done got **nothing** of the story (no tab). The player got the root, "talk" and the unguarded step when the unguarded step was done; "climb the tower" when the root was done; the hidden "find the key" only when done, with "beat the guard" (its child) beside it. So a step is shown once it, its parent or its grandparent is done; hidden steps appear only when done; the tab appears with the first done step. The root's background texture is sent with it. How the screen draws it is an in-game check.
- **Chat and toasts:** a step with `"announce_to_chat": true` told **everyone** "Sky has completed the challenge [Beat the guard]"; the story's steps say `false` by default (or the game sets `show_advancement_messages false`).
- **Rewards** ran as the player in the same tick: a function (a dialog for Anna's lines, a title "The end"), experience and loot (an emerald).
- **Talking:** an interaction entity (`response:1b`) stood in front of a still villager (`NoAI`, no profession) took the right click; the villager itself opened nothing.
- **Starting again:** `advancement revoke @s from <ns>:story/root` revoked all six steps.

### K31 The section 2 marks for batch 2

| Type | Plan's mark | Evidence | Mark after B740 |
|---|---|---|---|
| Sky battles | Yes | islands by `place template` (B720), refills K27, the border (K32), last one standing (B720 K14) | **Yes** |
| Survival games | Yes | refills K27 (`merge`, forceloaded arena), grace by the `pvp` game rule and a timer (B720), the border K32 | **Yes** |
| UHC | Yes | `natural_health_regeneration false` (no healing in 200 ticks; 4.5 health back in 200 ticks with it on), health under names K24, the border K32 | **Yes** |
| TNT run | Yes | K23: 0.4 to 0.7 ms a tick for 4 to 24 runners | **Yes** |
| Parkour | Yes | K26 | **Yes** |
| Murder mystery | Yes | K24, with the leaks closed by game rules and `item replace` | **Yes** |
| Hide and seek | Needs the mod (mock-up) | K22: hidden, followed in the same tick, found by hit, use, arrow or body hit; 0.5 ms a tick for 16 | **Plays without mods** (the mod's true disguise as the better form), the plan's question 1 |
| Build battle | Yes, with a limit | K25 | **Yes, with a limit** (a barrier box rebuilt now and then, builders moved back; a modified client can place a few blocks past the wall) |

### K32 Forms and traps found on the way (both targets)

- **`worldborder` times are ticks:** `worldborder set 20 5` answered "Shrinking the world border to 20.0 block(s) wide over 0.25 second(s)"; `worldborder warning time 10` answered 0.50 seconds. The facts' form `worldborder set <width> <seconds>s` is right; a bare number is ticks. `worldborder damage buffer 0` and `worldborder damage amount 1` killed a player 10 blocks outside in under a second ("left the confines of this world").
- **`falling_block`:** `BlockState:{id:"minecraft:red_wool"}` or the string `"minecraft:red_wool"` works; `{Name:"minecraft:red_wool"}` fails to decode and the game makes **sand**, silently.
- **Advancement predicates on 26.x:** the player sub-predicate is `minecraft:type_specific/player` (`minecraft:player` is unknown and the pack does not load); damage type tags in `tags` take `#` (`"#minecraft:is_projectile"`).
- **`command_blocks_work`** is a game rule; there is no server property.
- **Dialogs:** `after_action: "none"` needs `pause: false` (K28).
- **Selector boxes** need all of `x`, `y`, `z` with `dx`, `dy`, `dz` (K23).
- **`give` versus `item replace`** (K24), and the vanilla announcements (K24, K30).
- **`max_entity_cramming`** applies to players: 25 stand-ins teleported to one spot died "squished too much". Real players push each other apart, so a lobby is safe; parity tests that put many stand-ins on one block set the game rule to 0.

### K33 Notes for stand-in players (B728, B736, B749)

- A stand-in moved by raw `ServerboundMovePlayerPacket`s was disconnected ("Invalid move player packet received") at 0.28 blocks a tick, even with a `ServerboundPlayerInputPacket` first; 0.01 a tick passed, and 0.1 passed only with the input packet. Walk stand-ins by `setPos` and `setOnGround` (no collision: they walk through walls, so a wall test needs the client's own checks), with a swept fall for gravity.
- A player's command (`b740 as <name> <command>`) runs at permission 0: `/function` and `/dialog` are unknown commands, as for a real player.

### K34 Offline forms

`@msm/schemas/mcfunction` checked all 1,970 game-logic lines (97 functions) on both targets (`results/spyglass-forms.json`). The only problems:

- **It checks the `Command` text inside a command block's SNBT as a command**: the spike's own `b740 log` lines inside the blocks were reported (unknown command). Good news for B743: the same service can check a command block's command.
- A warning "Cannot find advancement 'start'" for `advancement grant @s only <ns>:story/root start`: the checker reads the criterion as an advancement id. The game ran the line. A checker gap for B741 to excuse or fix (verify at implementation).

Macro lines (`$...`) are not checked, as B720 found.

## Limits (GL15 to GL26, for the guide or the Studios)

1. **GL15** Hide and seek: hiders' armour and held items are sent to seekers, so the game keeps them empty; a mob disguise must stay hittable (an `Invulnerable` mob reports no hit); the block's smoothing on a seeker's screen is an in-game check.
2. **GL16** Secret games turn off `show_advancement_messages` and `show_death_messages` and keep or clear inventories at a death, or roles leak; a held knife is seen by everyone.
3. **GL17** Items given with `give` are seen flying to the player; games give with `item replace`.
4. **GL18** TNT run removes the stepped block 6 ticks later; falling blocks for the look double the tick's cost and are off by default.
5. **GL19** Build battle's plots are a barrier box rebuilt now and then: a creative builder can break it, and a modified client can place a few blocks past it; builders who leave are moved back.
6. **GL20** A chest refill needs the arena loaded (forceloaded or with players in it); a refill by `merge` rolls when the chest is first opened.
7. **GL21** Dialogs show no live scores: numbers are written in when the dialog opens. Dialog buttons work for players only through `/trigger`. A dialog that stays open must not pause the game.
8. **GL22** Command blocks from "Give me this block" can only be placed by an operator in creative; command blocks need the game rule `command_blocks_work`; in Try it they run as B744 describes, not block by block as in the game.
9. **GL23** A story step shows in the advancements screen only once it, its parent or its grandparent is done; hidden steps only when done; each step checks its own order.
10. **GL24** `worldborder` times without `s` are ticks.
11. **GL25** In-game checks only (no client in the spike): the display's smoothing; that an invisible player's armour and held item are drawn; a dialog's score text; `quick_actions` and the pause screen additions; a client's confirmation for a dialog command; the fixed number format on the sidebar; the advancements screen's look and background; a barrier stopping a client's reach.
12. **GL26** Parity stand-ins walk without collision (K33) and crowd-kill each other unless `max_entity_cramming` is 0.

## What this changes in batch 2's briefs B741 to B748

- **B741 `msm:story`:** lower each step to one advancement whose criterion carries `minecraft:type_specific/player` `advancements: {<previous>: true}` (the parent link alone does not gate); the root is `minecraft:impossible`, granted by the story's start function, with a background; `announce_to_chat: false` and `show_toast` as the step says; hidden steps as `hidden: true`; "talks to someone" is `player_interacted_with_entity` on an interaction entity carrying the person's tag (the look beside it); rewards are a function (lines as a dialog or `tellraw`), experience and loot; "start again" is `advancement revoke @s from <root>`. Excuse or fix the checker's criterion warning (K34). The sim play-through follows the same rules (a step fires only with its guard).
- **B742 The Story tab:** the quest log's live view shows what the player's screen gets (K30's visibility rule: done, parent or grandparent done; hidden when not done; no tab before the first step); Play from here grants the steps before.
- **B743 The command builder and the Command blocks tab:** write `id:"minecraft:command_block"` for all three blocks, `Command`, `auto`, and leave the runtime fields out (strip `LastExecution`, `SuccessCount`, `conditionMet`, `powered` when reading a structure saved by the game); `facing` and `conditional` are block states; the conditional's sentence says "if the block behind it succeeded"; Give me this block writes K29's exact `/give` lines and says it needs an operator in creative; check each block's `Command` with the offline service (K34).
- **B744 Command blocks in Try it:** K29's list (block entities in `SimWorld`, rising edges, the order after the tick function, chains along facing, conditional from behind, the game rule and the cap).
- **B745 The Lobby tab 2:** walking into a team's area uses full selector boxes (K23); one vote each by `/trigger` and `enable` (K28); leaderboards on the sidebar with the fixed number format (K26; text displays were not measured).
- **B746 Sky battles, Survival games, UHC:** refills by `data merge ... LootTable` in a forceloaded arena on a `schedule` (K27); the border with the `s` suffix (K32); `natural_health_regeneration false` and health under names for UHC (K24, K31).
- **B747 TNT run, Parkour, Murder mystery:** K23's four-corner step with markers and a 6-tick drop, falling blocks as an option; K26's checkpoint lines, three ways back, best times with the fixed format; K24's leak list as the type's default game rules (`show_advancement_messages`, `show_death_messages`, `keep_inventory`) and `item replace` kits.
- **B748 Hide and seek, Build battle:** K22's disguise with the found records and the hurt advancement, empty hands and armour, a vulnerable mob disguise; the mark "Plays without mods" if the user agrees; K25's barrier boxes, the rewall on a timer, moving back, themes and `/trigger` votes.
- **Facts for whoever adds forms** (each ran on both servers; add those `TargetFacts.commands.forms` lacks): `scoreboard players display numberformat <holders> <objective> fixed <text>`; `data merge block <x> <y> <z> <nbt>`; `execute if loaded <x> <y> <z>`; `schedule function <function> <time>`; `advancement grant <players> only <advancement> [<criterion>]`; `advancement revoke <players> from <advancement>`; `worldborder damage amount <n>`, `worldborder damage buffer <n>`, `worldborder warning time <time>`; `execute on target`; `fill ... outline`; `place template <id> <pos>`; `title <players> title|subtitle <text>`; `dialog show <players> <inline dialog>`; `give <players> <item>[minecraft:block_entity_data={...}]`.

## Deviations from the brief

- **Not a GameTest**, as in B720: a production Fabric dedicated server with a throwaway mod that stands in players from the console, built with `javac` in the scratchpad. `engine-mod/` was not touched and no Gradle run was needed.
- **No client**: what a client draws (GL25) is listed as in-game checks.
- The brief names `docs/reference/spikes/b720/` as the model; the stand-in mod is B720's with additions (`spike-src/B740Spike.java`), not a shared library.

## Files

- `spike-src/B740Spike.java`, `fabric.mod.json`, `build_mod.sh`: the stand-in players and the timing and watching commands.
- `spike-src/srv.py`, `run_q.py`, `make_pack.py`, `build_packs.sh`, `nbtw.py`, `loadcheck.py`, `show.py`, `cmp.py`, `squash.py`, `mcdoc.py`: the driver, the scenarios, the data pack, the readers.
- `spike-src/structure_cb.ts`, `structure.test.ts`, `check_forms.ts`, `forms.test.ts`, `vitest.config.mjs`: the command block structures through MSM's own lowering, and the offline form check.
- `results/server-26.3.json`, `results/server-26.4.json`: every scenario, with a chat line every player got kept once with the names who got it (`squash.py`); `results/spyglass-forms.json`.

The scripts expect the scratch layout they ran in: the Java file under `src/mod/b740/`, the TypeScript under `ts/`, the server jars and Fabric API extracted under `libs/<version>/` and `libs/fapi-<version>/`, the packs under `packs/<version>/`; `B740_SCRATCH` names that folder and `B740_REPO` the repository (read only). Run `build_mod.sh <version>`, `build_packs.sh`, then `python3 run_q.py <26.3|26.4> [groups]`.
