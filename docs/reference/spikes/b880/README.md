# B880 spike: the last types and several games on a data pack

Answers the sixteen questions of brief B880 in [`docs/PLAN-game-studio.md`](../../../PLAN-game-studio.md) section 6c ([ADR 0132](../../../adr/0132-game-and-map-studio.md)), numbered **K35 to K50** after B740's K22 to K34, with limits **GL27 to GL44**, the forms for B881, the lines for B882 and what this changes in batch 3's briefs B881 to B895. Measured on 2026-12-05 on this cloud machine (4 cores, 15 GB, load average 2 to 3 during the runs; every time below is an upper bound) for the targets 26.3 and 26.4-snapshot-7. Nothing here is built, linted or shipped; no code was left in `engine-mod/`, `packages/` or `app/`.

Clean room: Mojang classes were read with `javap` signatures only (no method body). Behaviour was learned by observation: the spike's own data packs and the exported packs of the twelve fixture games on a real dedicated server, with stand-in players acting through the game's own network handlers. No vanilla file was copied.

**In short.** All six types play as a plain data pack on both targets, and every new tick stays well under B720's bar of 1.0 ms with 16 to 24 players. Both targets answered every question the same way. What changes the plan:

1. **Prison plays without mods (E1 go).** Mines refill by `place template` with an integrity and a seed per ore (not `place jigsaw`, which places its start piece at a random rotation hung on its jigsaw block); a mine is at most 32,768 blocks a fill (`max_block_modifications`) and must be loaded; what was mined is counted by `fill ... cave_air replace air`; selling is `execute store result score ... run clear`; ranks are a score shown with `scoreboard players display numberformat ... fixed`. `msm:command` adds only real `/sell` and `/rankup` names; `msm:hud` only money drawn on the screen.
2. **Several games in one namespace collide in more than names** (K44): the world setup files and the start flag, the per-player score `<ns>.msm_game` (each game's "late" and "arrive" read it), the area ticks in the shared tick tag (they run even when the game is held) and, above all, the arenas: every starter builds at the origin, so Spleef and Parkour overlap. A held game is cheap (twelve guards cost 0.014 to 0.021 ms a tick) and E2 to E4 stand.
3. **Two games at once (K47) is no-go for B895.** It runs only when every `@a` and player `@e` of each game is narrowed to its own players (done by hand here: both played to the end), and even then game rules, the border (one a dimension), the world spawn and the difficulty are world-wide: Spleef's `block_drops false` and Parkour's `fall_damage false` reached the other game's players. E3 stays; a world per match stays Paper's.
4. **A series needs one engine change (K37):** with `after: next_round` the engine always starts the next round; a hook (or a holder) between `reset` and `start` must be able to end the match. Wins kept on a score, the arena put back (by the `starting` hook) and kits given again already work; the `winner` tag is still on the last round's winner in the next round's `starting` hook. The round engine picks players at random (`@a[sort=random,limit=<max>]`), so the two players of a duel cannot be kept for the match nor a line kept by join order: a "who plays" hook or a queue tag is the second change.
5. **Handing the world back (K46):** after a stop or an end, six of the twelve games leave something behind: the border's centre, damage, buffer and warning (Sky battles, Survival games, UHC; Bed wars' and Lifesteal's centre), the health display slots (UHC), spawn points (Bed wars, Parkour) and Bed wars' shop villagers. The game rules the games change during a round are already put back on both `ended` and `stopped`.
6. **A player who joins in the middle of a round is not left watching:** the world setup's first join (`gamemode adventure @s`) runs after the game's `late` (`gamemode spectator @s`), so the late joiner stands in the lobby's game mode with the `watching` tag. This is a batch 2 bug in every game with a world setup.
7. **26.x traps:** `forceload add` over more than 256 chunks fails (silently in a function); a `spawnpoint` inside a block is dropped at the respawn (the player goes to the world spawn); a worldgen block state in a processor is a string or `{id}`, and the older `{Name}` form fails the whole pack load; configured features are `worldgen/feature` with a flat config; two `place template` passes with the same seed nest their blocks; `max_minecart_speed` is listed but refused without its experiment.

## What was run

- **A Fabric dedicated server per target**, as in B720 and B740 (the Loom-cached server jars, loader 0.20.1, Fabric API 0.165.2+26.3 and 0.165.4+26.4), a flat world for the spike's pack and a void world for the games, one server at a time, driven over stdin by `spike-src/srv.py`. Four drivers: `run_q.py` (groups F, H, K, M, S, R, I, C, X on one world, then a restart for I), `run_games.py` (groups N, L, W, Q, each on a fresh world), `run_k46.py` (each of the twelve games on a fresh world) and `loadcheck.py`.
- **The new types are a plain data pack** (`spike-src/make_pack.py` writes `b880`: 113 functions, 3 dialogs, 1 advancement, 9 structure templates, a processor list, 4 template pools and 2 ore features). Vanilla commands only, besides the spike mod's log lines (`b880 log <text component>`), which sit on lines of their own and are left out of the offline check.
- **Several games:** the exported content packs of the twelve fixture games of `fixtures/sample-community-games` (written by `packages/exporters/test/sample-community-games.golden.test.ts` with `MSM_SAMPLE_COMMUNITY_GAMES_OUT`), read only. `spike-src/merge.py` lowers Lifesteal, Spleef and Parkour into one namespace `msm_night` (`night_naive`: as written; `night_held`: the collisions resolved by hand and every game held), moves Spleef's arena 200 blocks east, and writes each game alone (`sep_*`) and narrowed to its own players (`scoped_*`). `run_games.py` adds a Spleef best of three (`series_spleef`).
- **The stand-in players** are B740's (`spike-src/B880Spike.java`), with additions: they acknowledge chunk batches (without it a stand-in stops being sent entities once it moves away from where it joined), survival mining (`b880 mine <name> start|stop|abort <x> <y> <z>` through the player action packet), the selected hotbar slot (`b880 slot`), `b880 snap <label>` (the border, display slots, objectives, teams and members, forceloaded chunks, entities by type and tags, the world spawn, and per player the game mode, tags, team, attributes that differ from default, effects, respawn point, health and position) and `b880 count <box>` (blocks by type, "unloaded" for unloaded ones).
- **Costs:** `b880 every 100 <command>` times a tick function over 100 real ticks while players stand in place (median, mean, 95th percentile, most, least); `b880 time <n> <command>` a one-off n times (n = 100 for the cheap ones, 10 for a mine refill, 1 for placing an island: a refill rebuilds the mine, so every run measures the same work). The medians below; the least of each in the results.
- **Offline forms:** every game-logic line of the `b880` pack and every hand-written line of the games' packs (the held guards, the world setup by hand, the series, the scoped games) through `@msm/schemas/mcfunction` on both targets (`spike-src/check_forms.ts`, run by Vitest against the repository's source, read only): `results/spyglass-forms.json`.
- `results/server-26.3.json` and `results/server-26.4.json` hold every scenario's steps and console; `results/merge-<target>.json` the collisions of K44; `results/k46-<target>.json` each game's snapshots and differences.

## Answers

### K35 The flag (go)

- **Taking:** a banner block at each base (`setblock` with the team's banner); a player of the other team entering the base box (`execute as @a[team=..,x=..,dx=..]`) takes it: the block is removed, the carrier gets `item replace entity @s armor.head with <colour>_banner[minecraft:enchantments={"minecraft:vanishing_curse":1}]` and `effect give @s minecraft:glowing infinite 0 true`, and a tag. **What others are sent** (`b880 watch` on an opponent): the equipment packet with the banner in the head slot and the entity data with the glowing flag. How it is drawn (the team colour of the outline, the banner on the head) is an in-game check (GL41).
- **Dropping:** at the carrier's death the vanishing curse leaves no banner item (0 items on the ground on both targets); the flag is put down as a marker plus an `item_display` of the banner at the death spot (`execute at @s run summon`); the respawn clears glowing (effects are lost at death).
- **Going home:** a teammate within 1.5 blocks sends it home at once; nobody touching it sends it home after 300 ticks (E8's 15 seconds; seen between 150 and 310 ticks into the wait because the clock runs once a second); a player of the other team touching it takes it again.
- **Capturing:** refused while the own flag is away, counted when it comes home (captures `red = 1`).
- **A carrier who leaves:** `unless entity @a[tag=<carrier>]` sends the flag home the next tick. On rejoin the player still carries the tag, the banner on the head and glowing (all saved with the player), so the game must clean them on rejoin (the `minecraft.custom:minecraft.leave_game` statistic above 0, then reset); a rejoining player standing in the other base takes the flag again, as wanted.
- **Cost:** `f/tick` with 20 players walking: median 0.112 ms (26.3), 0.111 ms (26.4); one call 0.014 / 0.012 ms.

### K36 The hill (go)

- **Which teams stand in a box, in one pass:** `execute store result score #red ... if entity @a[team=red,x=..,dx=..]` and the same for blue; red alone, contested (both) and empty are told apart in one function a second.
- **A point a second:** red alone for 100 ticks scores 5 on the holder `Red` of the points objective; a contested hill scores nobody (E9).
- **One pass for all teams** (`h1p`: tag the players in the box, count by team) gives the same answer.
- **Three hills at once:** red on hill 0, blue on hill 1, both on hill 2 for 100 ticks: red 5, blue 5 (hill 2 contested) on both targets.
- **A hill that moves on a clock:** the hill's corner in storage, read by a macro (`function h/count with storage b880:hill`), moved every 5 seconds: scores 5, then moves.
- **Cost:** with 20 players: `h/tick` 0.044 / 0.057 ms, `h3/tick` 0.041 / 0.046 ms; per second `h/second` 0.018 / 0.028, `h3/second` 0.061 / 0.061, the moving hill's macro 0.009 / 0.018 ms.

### K37 A series (go with a change: one hook and a way to choose who plays)

Spleef of the fixture as exported, with its round engine edited by hand to `max 2` and `after: next_round`, three players (one watches), hooks `won` (a point to the winner on `<ns>.wins`) and `starting` (logs who still has the `winner` tag).

- **Wins kept across rounds:** yes, on a score; round 1 to Cid (1), round 2 to Cid (2): "Cid won the match!" on both targets.
- **The arena put back between rounds:** yes, by Spleef's `starting` hook (`floor/rebuild`): a hole of 121 blocks made during round 1 was snow again in round 2 (576 blocks).
- **Kits given again:** yes (`player_in` gives the shovel each round; both players had it in every round).
- **The match's winner told from a round's:** the `winner` tag survives `reset` and is removed only in `begin`, after the `starting` hook: in round 2's `starting` the last round's winner still carries it, so a series can read it there.
- **What is missing:** (1) with `after: next_round`, `finish` runs `reset` then `start` unconditionally; nothing a hook does can end the match (`ended` runs five seconds before). The spike replaced `start` by `execute unless score #<path>.match_over ... run start` plus a match end that sends everyone to the lobby: **a hook `between_rounds` (or a holder the engine reads) run by `finish` before `start`** is the change for B881 and B883. (2) `begin` takes `@a[sort=random,limit=<max>]`: in the run the watcher of round 1 played round 2 and a player of round 1 watched. A duel needs the same two players for the whole match, and "the winner stays on" needs a line by join order: **the engine must take its players from a queue tag when one is set** (`@a[tag=<path>.next,limit=<max>]`, the tag given by the series or the lobby in join order). The fifteen hooks are otherwise enough.
- **Two players with watchers:** the third player is tagged `watching` and put in spectator by `watch` each round.

### K38 Choosing a kit (go)

A dialog (`multi_action`, a button a kit, each `run_command` `trigger <ns>.kit set <n>`) shown by `dialog show`; the trigger must be enabled first (an unenabled trigger says "You cannot trigger this objective yet"); the choice is kept on the score; `player_in` gives the chosen kit or the default (a player who never chose got the default); choosing again between rounds works. `k/give` costs 0.203 / 0.751 ms once a player (`item replace` of a few slots).

### K39 Mines (go with `place template`)

A 16³ and a 32³ mine of stone with coal (10.5 %) and iron (5 %), refilled four ways:

| Way | 16³ median (least), 26.3 / 26.4 ms | 32³ median (least) | Mix found (16³, 26.3) | Verdict |
|---|---|---|---|---|
| `place jigsaw` of a one-piece pool with a processor list (`rule`, `random_block_match`) | 15.8 (11.9) / 14.2 (9.7) | 24.9 (22.3) / 37.6 (32.2) | the piece is placed at a random rotation hung on its jigsaw block: only 240 of 4,096 blocks landed in the box | **no**: the start piece needs a jigsaw block named as the target (`No starting jigsaw ... found` otherwise) and is rotated at random |
| `fill` stone, then `place feature` of two ore features on a grid | 4.5 (3.3) / 3.9 (2.8) | 12.8 (9.6) / 14.5 (12.7) | coal 362, iron 58 (8.8 %, 1.4 %) | yes, as veins, shares not exact |
| `fill` stone, then single blocks at random places (a macro a block) | 4.0 (2.9) / 4.0 (3.0) | 10.4 (9.5) / 9.1 (8.2) | coal 18, iron 8 (one call a block) | no: cost grows with every ore block |
| `fill` stone, then `place template` of a box of each ore with an integrity and a seed | 6.8 (5.9) / 6.2 (5.6) | 32.2 (30.5) / 19.6 (18.8) | coal 216, iron 210 with one seed for both (GL30) | **yes**: exact shares by weight; one seed an ore |

- **Loaded chunks:** every way fails in an unloaded chunk ("That position is not loaded"; the count reads `unloaded`), so a mine's area is forceloaded with the game (GL28 for the 256-chunk limit).
- **Players inside first:** `execute as @a[x=..,dx=..] run tp @s <exit>` before the fill; the player stood at the exit at full health.
- **How much is mined:** `execute store result score ... run fill <box> minecraft:cave_air replace minecraft:air` turns mined air into cave air and counts it (256, then 0, then 8 after 8 more blocks were taken). `execute if blocks` against a copy is all or nothing (4,096 on a full match, 0 once one block differs) and cannot count a share. The count costs 0.29 / 0.19 ms for 16³ and 1.8 / 1.6 ms for 32³, once a second.
- **Refill on a clock and at a share mined:** both fired (at 2,048 of 4,096 mined, and on the 60-second clock), each after moving players out.
- **Survival mining by a stand-in:** start then stop at once is refused; start, 8 ticks, stop with a diamond pickaxe breaks stone and the cobblestone is picked up (10 ticks after it drops); netherite with Efficiency V and Haste II breaks on start; adventure mode cannot break. The "Stone Age" advancement is told to everyone (a Prison sets `show_advancement_messages false` or accepts it).

### K40 Selling (go)

- **The count taken:** `execute store result score #n <ns>.t run clear @s minecraft:cobblestone` takes all and gives the number taken; multiplied by the price with `scoreboard players operation`. 64 cobblestone (1), 10 coal (4) and 5 raw iron (8) sold for 144 by every way: `/trigger <ns>.sell`, the macro over a price list in storage, walking into the sell area, using the trader's interaction box and hitting it (`execute on target` / `on attacker` from an interaction entity in front of a `NoAI` villager). A hit on the villager itself does nothing.
- **Where money shows live:** the sidebar and `below_name` are sent as score packets at every change; the action bar per player needs `execute as @a run title @s actionbar [{"score":{"name":"@s",...}}]` (run as each player; from the server's context `@s` is empty and the bar is blank).
- **Cost:** one line an item 0.089 / 0.052 ms on an empty inventory, the macro 0.123 / 0.079; a full sale costs about 0.9 / 0.6 ms more than giving the items back (one-off). The sell area checked every tick costs 0.75 / 0.67 ms with 20 players in it (0.084 / 0.120 ms with nobody), so the area sells once a second or on entering (GL31).

### K41 Ranks (go)

- `/trigger <ns>.rankup` with a price a rank: refused below the price ("not enough"), rank B at 150, then C and Free; the rank is a score.
- **Shown before the name:** a team prefix works but a player is on one team only, so joining a game's team drops the rank's (collides); `scoreboard players display name` changes the sidebar line only; a text display riding the player is impossible ("Players can't be ridden"); **`scoreboard players display numberformat @s <rank objective> fixed {"text":"Rank B"}` with the rank objective on `below_name`** shows the rank under the name without a team (the packet carries the fixed format; how it is drawn is an in-game check, GL41).
- **A mine closed to lower ranks:** a selector box and the score (`execute as @a[x=..,dx=..,scores={rank=..0}] run tp @s <outside>`): Bob (rank A) was moved out of mine B, Ann (rank B) stayed.
- **The last rank:** Free teleports to the free area with a title; ranking up again says "free already".
- **Cost:** `r/up` 0.030 / 0.079 ms; `r/tick` with 20 players 0.054 / 0.059 ms.

### K42 Prison's mark (go: plays without mods)

With K39 to K41 Prison plays as a plain data pack: mines by `place template` with integrity (forceloaded, at most 32³), selling by `clear` counts, ranks on a score with `/trigger`, money on the sidebar, under the name and on the action bar. `msm:command` adds real `/sell` and `/rankup` commands (names, nothing the data pack cannot do by `/trigger`); `msm:hud` adds money drawn on the screen without taking the sidebar. Both stay one starter question, off by default (E1).

### K43 An island each (go)

- **Placing in a chunk nobody loaded:** `forceload add <x> <z>` (one chunk), `place template <island> <x> 100 <z>`, `forceload remove <x> <z>` in the same function and the same tick: "not loaded before", "placed in the same tick" on both targets; the chunk is not kept afterwards. Without `forceload` the placement fails ("That position is not loaded") and `execute if block` and `unless block` there both fail (GL33).
- **The grid:** the island number from a counter, `x`, `z` and the spawn computed into storage by `execute store result storage ... run scoreboard players ...` (`i/coords`) and placed by a macro: eight islands in eight ticks.
- **Remembered:** the island number on a score survives leaving (I02 came back to island 2) and a restart (I01 kept 1, `#next` kept 10).
- **`spawnpoint`:** must stand in a free block. At y 103 (inside the island's tree log) the respawn went to the world spawn and the spawn point was cleared; at y 104 the respawn is on the island, also after a restart (GL32).
- **`/trigger home`** sends the player to their island; **an island a team** (the number on a team holder) put R01 and R02 on the same island.
- **Cost:** placing one island 5.1 / 2.2 ms once; `i/tick` with 8 islanders 0.058 / 0.059 ms.
- **`msm:one_block` for a block a player** (`packages/plugins/games/src/lowering/one-block.ts`, read only): a one block keeps its phase and breaks on holders `#<path>.phase` and `#<path>.breaks` and tests one fixed position a tick (limit M6: four a world). A block a player needs the phase and breaks on a per-island owner (a marker at each island's block carrying the island number, its scores the phase and breaks), the tick test as `execute as @e[type=marker,tag=<ob>] at @s if block ~ ~ ~ minecraft:air run function ...next`, and `setblock ~ ~ ~` relative in `fill_<n>`. Not measured; the tick should cost about `i/tick` (one selector over eight markers).

### K44 Two and three games in one namespace (go with changes)

Lifesteal, Spleef and Parkour renamed into `msm_night` (`results/merge-<target>.json`):

- **Files two games write (9):** `world_setup/first_join`, `world_start` and `start` (each game's own: Spleef's arena placement was lost to Parkour's), `world_setup/load`, the `first_join` advancement, `minecraft:load` and `tick`, `#msm_night:msm_games/load` and `tick` (tags: merged by value). Loaded as written, Spleef's arena was never placed.
- **Names shared:** the objectives `msm_night.msm_game`, `msm_deaths`, `msm_died`; the storage `msm_night:msm_games` (flags `world_setup` and `start`); no team, holder or game tag collides (holders and tags carry the game's path). Game rules and world-wide commands of more than one game: `respawn_radius` (three), `spawn_monsters` (two), `difficulty`, `defaultgamemode` (three), `setworldspawn` (two).
- **What the shared per-player score breaks:** each game writes the round number on `@s <ns>.msm_game` and compares it with its own `#<path>.round` (`late`) or with itself (`lobby/arrive`, "has a score at all"). After Spleef, Parkour's lobby never sent the players to its own lobby (they had a score), and one game's round number makes another's `late` fire. A game needs its own per-player objective (`<ns>.msm_game_<path>` or one a game listed on a main lobby) or the main lobby must reset the score when a game is chosen.
- **As written, nothing held:** with two players all three games started at the same time with the same players, every player tagged `in` in all three, the border at Lifesteal's 5,000 around Parkour's start.
- **Held by hand** (`night_held`: `execute unless score #<path>.chosen ... matches 1 run return 0` first in each game's `tick`, `night/choose/<path>` and `night/release/<path>`): nothing counted or started for 200 ticks; Spleef chosen played to its win and sent everyone to its lobby; Parkour chosen after it played. **Not held by that guard:** an area's own tick listed in the shared tick tag (`msm_games/area/spleef/floor/tick`), so the guard belongs to every function a game adds to the tag, and the game's triggers (handled in its tick, so held with it).
- **Cost:** twelve guards over twelve unchosen holders 0.021 / 0.014 ms (least 0.019 / 0.012); the whole shared tick with three games held and four players 0.184 / 0.190 ms.

### K45 Choosing a game (go)

- **Pads:** three boxes, the most players wins, a tie keeps the first; chosen in one function a second (0.011 / 0.015 ms).
- **A menu:** a carrot on a stick shown as a compass (`minecraft:item_model="minecraft:compass"`, a name and `custom_data`), kept in hotbar slot 8 by `execute as @a unless items entity @s hotbar.8 ...[minecraft:custom_data~{...}] run item replace ...`; its use is found by the `minecraft.used:minecraft.carrot_on_a_stick` statistic (K26's route) and opens a dialog of games whose buttons run `/trigger <ns>.pick set <n>`; emptied from the slot, it is given back the next tick (a dropped copy is killed by `kill @e[type=item,nbt=...]`). A real compass is found by nothing; a compass with a `consumable` component fires a `using_item` advancement every tick while held (150 times in one use), so the carrot on a stick it is (GL36). The menu tick costs 0.42 / 0.54 ms with the 50-odd players then online, mostly for `kill @e[type=item,nbt=...]`: run that part once a second.
- **A vote:** a dialog with a `single_option` input and a `dynamic/run_command` action (`trigger <ns>.vote set $(choice)`) shown to all; five votes counted with a tie keeping the first: 0.050 / 0.072 ms.
- **In order:** a holder stepping 1, 2, 3, 1.
- **A player who joins in the middle of another game's round:** with the games held, only the chosen game's `late` sees them (tagged `watching`); the held games do nothing. But see item 6 of the summary: the world setup's first join sets the joiner's game mode after `late`, so they are not in spectator.

### K46 Handing the world back

Each of the twelve games alone on a void world with four players: a snapshot before a round, during it, after `stop`, and after a second round ended by `end` and its finish (`results/k46-<target>.json`; the 59 game rules read one by one). Both targets gave the same answers.

| Game | Left behind after `stop` and after `end` (both the same unless said) |
|---|---|
| Bed wars | border centre 0 0 to 0.5 0.5; four shop villagers stay; every player's spawn point stays |
| Build battle | nothing (the `winner` tag after `end`, removed at the next `begin`) |
| Hide and seek | nothing (the disguises are removed) |
| Lifesteal | border centre 0 0 to 0.5 0.5 (its size is set back to 5,000 by `border/end` on purpose, a season keeps hearts) |
| Manhunt | nothing (the hunters' held jump strength is removed) |
| Murder mystery | nothing (`keep_inventory`, `show_advancement_messages`, `show_death_messages` put back) |
| Parkour | every player's spawn point stays |
| Sky battles | border damage 0.2 to 1.0, buffer 5 to 0, warning 5 blocks and 300 to 3 blocks and 200, centre |
| Spleef | nothing (`block_drops` put back by `floor/end`, which both hooks run) |
| Survival games | border damage 0.2 to 1.0, buffer 5 to 1, warning 5 and 300 to 4 and 200, centre (`pvp` put back) |
| TNT run | nothing (`block_drops` put back) |
| UHC | border damage, buffer and warning; the display slots `list` and `below_name` stay on `msm_health` (`natural_health_regeneration` put back) |

What a round must put back (B883): the border's size, centre, damage, buffer and warning distance and time; the display slots a game set; spawn points it set (`spawnpoint` back to the world spawn, or kept when the game says so); entities it summoned for the round. What must not be put back: Lifesteal's hearts (kept on purpose) and the `winner` tag until the next `begin` (a series reads it, K37). The world setup's changes (difficulty, `defaultgamemode`, the world spawn, rules set once) are the world's, not a round's. No game left forceloaded chunks, teams with members or effects.

### K47 Two games at once in one world (no-go for B895)

- **As written** (Spleef and Parkour in their own namespaces, arenas 200 blocks apart, five players): both lobbies counted every player, both rounds started with all five, every player was `in` both games and Parkour's start teleport won.
- **Narrowed by hand** (every `@a` and player `@e` of each game's functions given `tag=<ns>.q`; Ann and Bob queued for Spleef, Cid and Dan for Parkour, Eve for neither): both rounds started with their own players, Spleef ended with Ann's win and its players went back to its lobby while Parkour went on, Eve was untouched. **What still broke:** `block_drops false` from Spleef's round and `fall_damage false` from Parkour's world start held for every player; one border a dimension (Lifesteal, Bed wars, Sky battles, Survival games and UHC each set it); one world spawn; `pvp` (Survival games' grace sets it world-wide); `difficulty`.
- **Verdict:** no-go for B895 as a general feature; E3 stays. A pair of games that set no world-wide state could run at once if every selector were narrowed, which is a rewrite of every selector the engine and the mechanics write; not worth it before Paper's world per match (ADR 0134).

### K48 Forms and traps (both targets)

- **Offline:** 235 files and 1,417 lines (the spike's pack and the hand-written game lines) through `@msm/schemas/mcfunction`: no error and no warning on either target once the project's function tags, worldgen features, template pools and processor lists are declared (`results/spyglass-forms.json`). Blind spots: a macro line (`$...`) is not checked (`$tpp @s $(x) 104` passes); `ride <player> ...` passes offline and is refused at run time ("Players can't be ridden").
- **Traps found on the servers:** worldgen block states in a processor list are a string (`"minecraft:coal_ore"`) or `{"id":...}`; the older `{"Name":...}` form fails and stops the whole pack from loading; configured features live in `worldgen/feature` (not `configured_feature`) and an ore feature's config is flat (no `config` wrapper: "No key size"); `forceload add` over more than 256 chunks fails (in a function silently: the mines were all unloaded in the first run); `fill` is capped by the game rule `max_block_modifications` (32,768: "Too many blocks in the specified area (maximum 32768, but specified 33792)"); the same seed for two `place template` passes nests the second's blocks inside the first's (iron replaced half the coal); `max_minecart_speed` answers "Incorrect argument" unless its experiment is on; dropped items wait 10 ticks before they can be picked up.
- The forms list for B881 is below.

### K49 Each game's tick (go: all under 1.0 ms)

| Tick | Players | 26.3 median (p95) ms | 26.4 median (p95) ms |
|---|---|---|---|
| Capture the flag `f/tick` | 20 walking | 0.112 (0.211) | 0.111 (0.208) |
| King of the hill, three hills `h3/tick` | 20 | 0.041 (0.166) | 0.046 (0.152) |
| Prison: ranks `r/tick` | 20 | 0.054 (0.119) | 0.059 (0.117) |
| Prison: the sell area every tick | 20 in the area | 0.752 (1.408) | 0.668 (0.893) |
| Prison: the sell area every tick | nobody in it | 0.084 (0.155) | 0.120 (0.208) |
| An island each `i/tick` | 8 | 0.058 (0.135) | 0.059 (0.140) |
| Choosing: the menu tick `c/tick` | about 50 | 0.422 (0.627) | 0.540 (0.784) |
| Main lobby, three games held | 4 | 0.184 (0.271) | 0.190 (0.301) |
| Main lobby, Parkour played, two held | 20 | 0.165 (0.266) | 0.185 (0.348) |
| Main lobby, Spleef played (16 in, 4 watching), two held | 20 | 0.270 (0.412) | 0.217 (0.407) |

A Prison's tick is ranks plus a sell area run once a second plus a mine count once a second (0.3 ms for 16³, 1.8 ms for 32³, spread as one call a second): well under the bar.

### K50 Stand-ins (for B891's parity tests)

What the parity tests need that B740's stand-ins could not do: acknowledging chunk batches (`ClientboundChunkBatchFinishedPacket` answered with `ServerboundChunkBatchReceivedPacket`), or a stand-in stops being sent entities and their equipment once it walks away from where it joined; survival mining by the player action packet (start, the break time in ticks, stop; abort), with the 10-tick pickup delay; choosing the hotbar slot (`handleSetCarriedItem`); using the held item (B740's `use`). A second dimension works as it is (a stand-in teleported to the Nether and back); wearing a banner works by `item replace`.

## The six types

| Type | Plays without mods | Limit |
|---|---|---|
| Capture the flag | yes | the carrier's banner and outline are drawn by the client (in-game check); a carrier who leaves keeps banner and glow in their saved data until the rejoin clean-up (GL39) |
| King of the hill | yes | a hill is a box; a moving hill moves on a clock between set places |
| Duels | yes, once B883 adds the between-rounds hook and the queue | the two players are taken from a queue tag; watchers in spectator |
| Prison | yes (E1) | a mine at most 32³ and forceloaded; `/trigger sell` and `/trigger rankup`, not `/sell`; money on the sidebar, under the name or on the action bar (GL27 to GL31) |
| Skyblock | yes | an island each needs `forceload` for one tick a placement; the spawn point above the island's top (GL32, GL33) |
| One block | yes | a block a player needs markers (K43), not measured; one shared block stays four a world (M6) |

## Go or no-go

- **E1** Prison plays without mods: **go** (K42).
- **E2** Several games are one kind `msm:main_lobby`: **go** (K44, K45), with the changes of K44 in B881 and B883 and arenas placed apart (B886, B889).
- **E3** One game plays at a time: **go** (K44: a held game costs a guard; K47: two at once breaks).
- **E4** Pads by default, a menu, a vote, in order: **go** (K45), the menu as a carrot on a stick shown as a compass.
- **K47 / B895** two games at once: **no-go**.

## Limits (GL27 to GL44, for the guide or the Studios)

1. **GL27** A mine is at most 32,768 blocks (32 × 32 × 32), the game rule `max_block_modifications`; refilling a 32³ mine takes 20 to 32 ms once (a refill of a bigger mine would need slices over several ticks).
2. **GL28** A mine's area, an arena and an island are loaded when placed: `forceload` covers at most 256 chunks a command.
3. **GL29** A mine refills by `place template` with integrity; the shares are exact by weight but veins (ore features) are not offered.
4. **GL30** Each ore of a mine draws its own seed; the same seed nests the ores.
5. **GL31** Selling by area runs once a second (0.7 ms a tick with 20 players in the area otherwise).
6. **GL32** A spawn point set by `spawnpoint` stands in a free block, or the respawn silently goes to the world spawn and the point is cleared.
7. **GL33** Without forceload, `place template` in an unloaded chunk fails and `execute if/unless block` there both fail.
8. **GL34** What was mined is counted by `fill ... cave_air replace air`; `execute if blocks` is all or nothing.
9. **GL35** A rank shows under the name by a fixed number format, not before the name: a player is on one team only and players cannot be ridden.
10. **GL36** The game menu is a carrot on a stick shown as a compass (the `used` statistic); a compass is found by nothing, or by `using_item` every tick.
11. **GL37** One border a dimension, world-wide game rules, one world spawn and one difficulty: one game plays at a time in a world.
12. **GL38** `place jigsaw` places a pool's start piece at a random rotation, hung on its jigsaw block: not a way to fill a box.
13. **GL39** A flag carrier who leaves keeps the banner and glowing in their saved data; the game cleans them at the rejoin.
14. **GL40** The action bar shows a player's own score only when run as each player (`execute as @a run title @s actionbar`).
15. **GL41** In-game checks only (no client in the spike): the glowing outline's colour, the banner drawn on a carrier's head, the fixed number format under the name, the vote dialog's look, the action bar's money while other titles show.
16. **GL42** The offline checker does not check macro lines, and `ride` onto a player passes offline but is refused at run time.
17. **GL43** `max_minecart_speed` cannot be set without its experiment.
18. **GL44** Every starter builds its arena at the origin: two games of one mod need their arenas moved apart (the main lobby's expander or the Studio).

## The forms, fragments, data forms and game rules for B881

Each ran on both servers and passed the offline checker on both targets; add those `TargetFacts.commands.forms` lacks (names are B881's to choose):

- `place template <template> <x> <y> <z>` and `place template <template> <x> <y> <z> <rotation> <mirror> <integrity> <seed>` (islands, mines)
- `place feature <feature> <x> <y> <z>` (only if veins are offered later; not needed by GL29)
- `fill <x1> <y1> <z1> <x2> <y2> <z2> <block> replace <block_predicate>` and its count by `execute store result score <holder> <objective> run fill ... replace ...`
- `clear <players> <item>` without a count, with `execute store result score <holder> <objective> run clear @s <item>` (selling)
- `effect give <entities> <effect> infinite <amplifier> <hide_particles>` (the carrier's glow)
- `scoreboard players display numberformat <holders> <objective> fixed <text>` (ranks; also B740's)
- `return run <command>` and `return <value>` (held guards, early exits)
- `forceload add <x> <z>` and `forceload remove <x> <z>` (one chunk: islands)
- `execute store result storage <storage> <nbt_path> int <scale> run <command>` (the island grid, a mine's seed)
- `execute as <entities> unless items entity @s <item_slot> <item_predicate> run <command>` (the menu item kept)
- `data remove storage <storage> <nbt_path>` (the moving hill, the vote)
- `execute as <entities> at @s run summon <entity> ~ ~ ~ <nbt>` (the dropped flag: `as_at_run` with `summon_with_data` at `~ ~ ~`)
- Already in the list and used: `item_replace_entity` (head slot), `on_attacker_run`, `on_target_run`, `score_operation`, `function_with_storage`, `dialog_show`, `title` actionbar, `random_value`, `setblock`, `summon_with_data`, `score_enable`, `trigger_set`, `if_loaded_run`, `score_display_name`.

Fragments and data forms:

- the banner item with the vanishing curse: `<colour>_banner[minecraft:enchantments={"minecraft:vanishing_curse":1}]`
- the menu item: `minecraft:carrot_on_a_stick[minecraft:item_model="minecraft:compass",minecraft:item_name=<text>,minecraft:custom_data={<key>:1b}]` and its predicate `[minecraft:custom_data~{<key>:1b}]`
- a kits or games dialog: `multi_action` with buttons `run_command` `trigger <objective> set <n>` (K28's form)
- a vote dialog: `multi_action` (or `confirmation`) with an input `single_option` (`key`, `entries` of `id` and `display`) and the action `dynamic/run_command` with `template: "trigger <objective> set $(<key>)"`
- a structure template of a box of one block, the mine's size, a template an ore (written by MSM's structure NBT writer)
- statistics as criteria: `minecraft.custom:minecraft.leave_game` (rejoins), `minecraft.used:minecraft.carrot_on_a_stick` (the menu), `deathCount`, `trigger`
- not needed: processor lists, template pools and ore features (GL29, GL38)

Game rules (each read and set on both servers): `max_block_modifications` (read: mines must fit), `show_advancement_messages` (Prison's mining told to all), `pvp` and `natural_health_regeneration` (handed back, K46); none new beyond those `forGames` already lists but `max_block_modifications`.

## The lines `@msm/sim` must learn (B882)

Every line of `spike-src/make_pack.py`'s pack, and at least:

- `clear <players> <item>` taking all and its stored count; `item replace entity <e> armor.head with <item>` (the head slot, drawn on the carrier);
- `effect give ... infinite` (glowing until death or clear);
- `place template` with and without rotation, mirror, integrity and seed (a seeded mix by integrity; one seed an ore), in a loaded area only;
- `fill ... replace` with its count (`cave_air replace air` as the mined count); `execute if blocks` all or nothing;
- `forceload add` and `remove` of one chunk and a box (256 chunks at most), and "not loaded" for `place`, `if block` outside it;
- `spawnpoint` (dropped at the respawn when the block is not free) and the respawn there;
- `title @s actionbar` with a score (run as the player); `scoreboard players display name` and `numberformat fixed`;
- a macro over storage (`function ... with storage`), `execute store result storage ... int 1 run ...`, `data remove storage`;
- `return run` and `return 0` as a guard;
- `execute on attacker` and `on target` from an interaction entity;
- `trigger ... set` from a dialog button and from a `dynamic/run_command` template;
- the `used` statistic of a carrot on a stick and `leave_game`;
- `ride` onto a player refused.
- "Only in Minecraft": the ore features and `place jigsaw` (not used by the games).

## What this changes in batch 3's briefs

- **B881 Format, facts and shared points:** the forms and fragments above; `GAME_HOOKS` gains `between_rounds` (run by `finish` before `start` when `after` is `next_round`, written empty as the fifteen are) and a queue tag `<ns>.game.<path>.next` the engine's `begin` takes players from when any player carries it (names B881's); `GAME_RESERVED_OBJECTIVE_PATHS` gains the new mechanics' objectives (flag captures, hill points, series wins, kit choice, money, rank, island, the sell, rankup, kit, home, pick and vote triggers, the menu's `used` statistic, `leave_game`) and, for games behind a main lobby, a per-game player objective (K44); `kit_choice` keeps K38's dialog; `selling.ways` are trigger, area (once a second) and person (an interaction); `mines` blocks with weights lower to one template an ore; the `own_islands` field `home` and a spawn point above the island's top.
- **B882 Try it:** the lines above; practice players also break blocks in survival time, wear a banner and sell; the "Only in Minecraft" lines are ore veins and jigsaw.
- **B883 The round engine 3:** hand back K46's list (the border's size, centre, damage, buffer and warning; display slots; spawn points; summoned entities); `Game.keeps` covers Lifesteal's border; held games guard every function a game adds to the shared tick tag (areas included), not only `tick`; the per-player round score per game, or reset by `choose`; `between_rounds` and the queue tag (K37); the first join must not set a game mode while a round is played (summary item 6, all twelve built games; the fix may lie in `lowering/first-join.ts`, which B883 does not own).
- **B884 Capture the flag and King of the hill:** K35's lines (banner with the vanishing curse, glowing infinite, a marker and an item display for a dropped flag, 300 ticks home, the rejoin clean-up by `leave_game`); K36's one-pass hill and three hills; a moving hill by storage and a macro.
- **B885 Duels:** the series over `between_rounds`, wins on a score, the winner read from the `winner` tag in `starting`; the two players from the queue tag; the winner stays on by giving the queue tag in join order.
- **B886 `msm:main_lobby`:** the expander writes the held guards (twelve cost 0.014 to 0.021 ms), `choose` and `release`, resolves K44's file collisions (one world setup that runs each game's setup, each game's start flag of its own), gives each game its own per-player objective, and places each game's arena apart (GL44); the menu item and vote as K45; pads in one function a second.
- **B887 Skyblock and One block:** K43's forms; `spawnpoint` one block above the island's top; a block a player only by markers (report if attempted).
- **B888 Prison:** E1 go; mines by `place template` with integrity, one seed an ore, at most 32³, forceloaded, counted by `fill ... cave_air replace air`, refilled at the share and on the clock after moving players to the exit; selling by `clear` counts, the area once a second; ranks by `/trigger` with `numberformat fixed` under the name; `show_advancement_messages false` by default.
- **B889 The hub and the Main lobby Studio:** shows each game's arena where it will be built and refuses overlapping arenas; the main lobby's live view from above.
- **B891 Fixture, parity and CI:** stand-ins acknowledge chunk batches, mine in survival, choose the hotbar slot (K50); parity cases: a flag taken and captured, a hill scoring 5 in 100 ticks, a mine's count and refill, a sale of 144, a rank-up, an island placed and respawned on, a held game doing nothing for 200 ticks, a best of three to 2.
- **B895 two games at once:** stays in reserve, not run (K47).

## Deviations from the brief

- **Not a GameTest**, as in B720 and B740: a production Fabric dedicated server with the throwaway stand-in mod (`spike-src/B880Spike.java`, built with `javac` in the scratchpad by `build_mod.sh`); no Gradle run was needed.
- **Times of a mine refill are over 10 runs, an island's over 1:** each run rebuilds the same blocks (the least is given beside the median).
- **The games were taken from the fixture's exported packs**, not lowered again by hand: the namespace merge and the scoping are regular-expression rewrites of those files (`merge.py`), and the series is a hand edit of Spleef's `begin` and `finish` (`run_games.py`).
- **No client:** what a client draws is listed as in-game checks (GL41).

## Files

- `spike-src/B880Spike.java`, `fabric.mod.json`, `build_mod.sh`: the stand-in players and the timing, watching, mining, snapshot and count commands.
- `spike-src/srv.py`, `run_q.py`, `run_games.py`, `run_k46.py`, `make_pack.py`, `merge.py`, `nbtw.py`, `loadcheck.py`, `show.py`, `squash.py`, `rules.txt`: the driver, the scenarios, the data packs, the readers, the 59 game rules read.
- `spike-src/check_forms.ts`, `forms.test.ts`, `vitest.config.mjs`: the offline form check.
- `results/server-26.3.json`, `results/server-26.4.json`: every scenario of `run_q.py` and `run_games.py`, with a chat line every player got kept once with the names who got it (`squash.py`); `results/k46-26.3.json`, `results/k46-26.4.json`; `results/merge-26.3.json`, `results/merge-26.4.json`; `results/spyglass-forms.json`.

The scripts expect the scratch layout they ran in: the Java file under `src/mod/b880/`, the server jars and Fabric API extracted under `libs/<version>/` and `libs/fapi-<version>/`, the cached jars under `cache/`, the packs under `packs/<version>/`, the fixture games under `games/<version>/` (the golden test with `MSM_SAMPLE_COMMUNITY_GAMES_OUT`, `MSM_TARGET_ID` and `MSM_RUNTIME_JAR`); `B880_SCRATCH` names that folder, `B880_REPO` the repository (read only), `B880_JAVA` a Java 25 `java` and `B880_JDK_BIN` the JDK's `bin` folder. Run `build_mod.sh <version>`, `make_pack.py <version> <out>`, `merge.py <version>`, then `run_q.py`, `run_games.py` and `run_k46.py` with the version.
