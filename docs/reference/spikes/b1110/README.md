# B1110: four player triggers on the function route, measured

Brief B1110 of the Rules on Paper batch (ADR 0144 A9), 2026-12-09. Rules on a player joining, dying, respawning and
"every few seconds for each player" whose steps are all commands become data pack functions on a Paper server and in a
vanilla data pack or Map. Nothing in the game calls a function at those moments, so the overlay's tick function reads
them from scores. This folder holds the measurement that the scores fire each trigger **once, and not more**, and on
which tick, on three servers with **no plugin and no mod**:

| Server | Jar | Result file |
| --- | --- | --- |
| Paper 26.3 build 273 | `tools/run-paper-server`'s cache (sha-256 `2279e4e0…2f041364`), no plugin | `results/paper-26.3.json` |
| Vanilla 26.3 | `tools/run-fabric-server`'s cache (`minecraft-server-26.3.jar`) | `results/vanilla-26.3.json` |
| Vanilla 26.4-snapshot-7 | the same cache (`minecraft-server-26.4-snapshot-7.jar`) | `results/vanilla-26.4.json` |

`results/summary.txt` is `spike-src/check.py` over the three files. Everything here is throwaway: nothing under
`spike-src/` is built, linted as product code or run by a test.

## How it was measured

- **The pack** is the real export: `spike-src/zz-b1110-spike.test.ts` (run once from `packages/exporters/test/`, then
  moved here) builds a project with two rule books in the namespace `b1110` and exports its **vanilla data pack** for
  each target through `runExport` with `dataPackExporter`, as the app does. Book `b1110:rules` has a rule on each of
  the four triggers ("every 3 seconds"); book `b1110:more/second` has a second rule on joining and one "every 5
  seconds". Each rule's only step is **Run a command**: `function b1110p:log {what:"rule_…"}`.
- **The probe pack** (`spike-src/probe/`, hand-written, namespace `b1110p`) is the witness. Its tick function keeps
  its own counter of server ticks (`#tick`) and its own sight of each event, by means other than the rules' scores:
  the first tick a player is in the player list (`seen_listed`), a player whose `Health` is 0 (`seen_dead`) and one
  whose `Health` is above 0 again (`seen_alive`). `b1110p:kill`, run from the console as a player, writes the tick
  down and then kills them, so the tick of a death is on record. `b1110p:log` appends who, the counter and
  `time query gametime` to the storage `b1110p:log`, read once at the end. The probe pack is enabled **first**, so
  its counter has moved before the rules' tick function runs in the same tick.
- **The driver** (`spike-src/run.ts`, after B1096's `pr6.ts`) starts the server in a scratch folder (flat world,
  offline, `eula.txt` only there), joins the stand-in players of `tools/run-paper-server` (`Pat`, `Sam`) and plays
  the scenario below. On Paper `plugins/bStats/config.yml` says `enabled: false`.
- **26.4-snapshot-7 with a real stand-in.** The stand-ins have packet layouts for 26.3 only, and B1096 used an armour
  stand on the snapshot. The snapshot differs in the login phase alone (`login_compression` is now
  `setup_compression`, with a new `apply_options` and `options_applied` pair; the packet ids of configuration and play
  are the same in both data generator reports). With `network-compression-threshold=-1` in the scratch
  `server.properties` the snapshot's server never sets compression up, and the 26.3 layouts join, die, respawn and
  leave on it. No file of the tool was changed; the driver reads the snapshot's own packet report
  (`java -DbundlerMainClass=net.minecraft.data.Main -jar <server jar> --reports`, in a scratch folder).

The scenario, the same on each server:

1. Pat joins for the first time; eleven seconds pass (the two periods).
2. Pat is killed (tick on record), stays three seconds on the death screen, then presses Respawn.
3. Pat is killed and presses Respawn the moment the death screen shows (what the game rule for immediate respawn,
   and the Paper runtime's `no_death_screen`, come to).
4. Pat leaves; the leaving score and the death score are read with nobody online.
5. Sam joins for the first time; Pat comes back.
6. `reload` with both online.
7. Pat is killed and leaves on the death screen, comes back still dead, then presses Respawn.
8. Both are killed by one command and both press Respawn at once.

## What the overlay writes

For the two books, on both targets (the host book is the first in id order; its tick function is the only entry the
overlay adds to `minecraft:tick`):

```mcfunction
# data/b1110/function/msm_rules/load/more/second.mcfunction (in minecraft:load)
scoreboard objectives add b1110.msm_rules_left minecraft.custom:minecraft.leave_game
tag @a add b1110.msm_rules_seen
scoreboard objectives add b1110.msm_rules_died deathCount
scoreboard objectives add b1110.msm_rules_respawn dummy
scoreboard objectives add b1110.msm_rules dummy

# data/b1110/function/msm_rules/tick/more/second.mcfunction (in minecraft:tick)
execute as @a[tag=!b1110.msm_rules_seen] at @s run function b1110:msm_rules/tick/more/second.joined
execute as @a[scores={b1110.msm_rules_left=1..}] at @s run function b1110:msm_rules/tick/more/second.joined
execute as @a[scores={b1110.msm_rules_died=1..}] at @s run function b1110:msm_rules/tick/more/second.died
execute if entity @a[scores={b1110.msm_rules_respawn=1..},limit=1] run execute as @e[type=minecraft:player,scores={b1110.msm_rules_respawn=1..}] at @s run function b1110:msm_rules/tick/more/second.respawned
scoreboard players add #b1110.more.second.every b1110.msm_rules 1
execute if score #b1110.more.second.every b1110.msm_rules matches 100.. run execute as @a at @s run function b1110:msm_rules/run/more/second/player/every/pulse
execute if score #b1110.more.second.every b1110.msm_rules matches 100.. run scoreboard players set #b1110.more.second.every b1110.msm_rules 0
scoreboard players add #b1110.rules.every b1110.msm_rules 1
execute if score #b1110.rules.every b1110.msm_rules matches 60.. run execute as @a at @s run function b1110:msm_rules/run/rules/player/every/pulse
execute if score #b1110.rules.every b1110.msm_rules matches 60.. run scoreboard players set #b1110.rules.every b1110.msm_rules 0
```

`….joined` tags the player, sets the leaving score to 0 and calls both books' run functions; `….died` sets the death
score to 0, marks the respawn pending and calls the run function; `….respawned` clears the mark and calls the run
function. Each pack loaded with no function or tag refused; the one error line of every run (`No key layers in
MapLike[{}]`) is the flat world's empty generator settings, as in B1096.

## Results

"Tick" is the probe's counter of server ticks. A tick's functions run at its start, before the world's own tick moves
the game time; a console command and a player's packets are handled later in the tick or between two ticks. So "the
tick after" below is the start of the next server tick: at most 50 ms later, with no game tick in between (the game
time read by the rule equals the one read at the event).

| Trigger | Fires on | Paper 26.3 | Vanilla 26.3 | Vanilla 26.4-snapshot-7 | Once, not more |
| --- | --- | --- | --- | --- | --- |
| A player joins | the first tick the player is in the player list (the probe's own first sight, the same tick) | first listed 82, 500 (Sam), 534, 662: fired 82, 500, 534, 662 | 107, 533, 567, 716: the same ticks | 71, 495, 529, 678: the same ticks | 4 joinings, 4 firings a book on each server; none in the two seconds after `reload` |
| A player dies | the server tick after the death | killed 310, 413, 608, 736 (both): fired 311, 414, 609, 737 | 339, 442, 662, 789: fired 340, 443, 663, 790 | 302, 403, 623, 754: fired 303, 404, 624, 755 | 5 deaths, 5 firings on each server |
| A player respawns | the first tick the player is alive again (the probe's own sight by `Health`, the same tick); never while on the death screen | Respawn pressed after tick 371 and 693: fired 372 and 695; at once: 414 and 737, after that tick's death firing | 400 and 747: fired 401 and 748; at once: 443 and 790 | 363 and 712: fired 364 and 713; at once: 405 (the tick after the death's 404) and 755 | 5 deaths, 5 firings on each server; none in the three seconds on the death screen |
| Every 3 seconds, every 5 seconds | every 60th and every 100th tick counted from the pack's load, for each player online on that tick | 3 s: 120, 180, … 720 but 480; 5 s: 100, 200, … 700 | 3 s: 120, 180, … 780; 5 s: 200, 300, … 800 but 500 | 3 s: 120, 180, … 780 but 480; 5 s: 100, 200, … 700 | one firing a player a period; nothing on a period with nobody online (480 on Paper and the snapshot; 100 and 500 on vanilla 26.3) |

Other readings, equal on the three servers:

- **The leaving score moves with nobody online.** After Pat left, `scoreboard players get Pat b1110.msm_rules_left`
  answered 1 and `b1110.msm_rules_died` 0. The joining of a player who comes back is read from that score; a first
  joining from the missing tag `b1110.msm_rules_seen`.
- **A reload is no joining.** The load function tags the players online, and no rule fired after `reload`.
- **A player who left on the death screen** comes back dead: joining fires (the player's `Health` is 0), respawning
  fires once they press Respawn, dying does not fire again.
- **A death answered at once** (step 3 and step 8): by the next tick the player is alive at the place they came back
  to. Dying fires, then respawning, on the same tick and in that order, each once, for each player. Once, on the
  snapshot, the answer came a tick later (step 3): dying fired on tick 404 with the player still dead, respawning on
  405.
- **"Every few seconds" runs for a player on the death screen too** (tick 360 on each server: `Health` 0), as the
  script's `player.tick` does.
- **The names are the rules' own.** A first run of the same scenario with the scores named as the plan had them
  (`<ns>.msm_left`, `<ns>.msm_died`, a tag `<ns>.msm_seen`) gave the same counts on the three servers. Those are names
  the games kinds already use for a round's deaths, its respawn wait and a flag carrier's leaving, so the overlay
  writes `<ns>.msm_rules_left`, `<ns>.msm_rules_died`, `<ns>.msm_rules_respawn` and the tag `<ns>.msm_rules_seen`; the
  results kept here are the second run's, with those names.

## Against the events of the script route

| Trigger | The Fabric runtime's event | The function route |
| --- | --- | --- |
| A player joins | when the player is placed in the world, while the connection is handled | the start of the next server tick |
| A player dies | inside the death, the player still at the place they died | the start of the next server tick. The player is still at the place they died, unless they are alive again by then: with the game rule for immediate respawn, or the Paper runtime's `no_death_screen`, the rule runs at the place they came back to |
| A player respawns | after the respawn; also after leaving the End through its exit portal | the start of the next server tick. Leaving the End is no respawn here: the player never died |
| Every few seconds | every period for each player, each player on a tick of their own (the tick plus the player's entity id) | every period counted from the pack's load, every player on the same tick; the first one comes less than a period after joining on both |

Not measured: a death and the leaving on the same tick (the player is gone before the next tick's functions). By
the scores, the death is then told when the player next joins, on the tick of the joining. A server that stops
without the players leaving (a crash) moves no leaving score, so the next joining of those players is not told.

## Advancements

The brief allowed advancements "only where the measurement shows them sounder". The scores fired every trigger once
on every server, so the overlay uses none. An advancement would not see what the scores see: nothing in the
advancement triggers fires at every death (`entity_killed_player` needs a killer), at a joining or at a respawn, and
`tick` with a reward function is the tick function by another road, with a revoke each time.

## Running it again

```sh
# 1. The packs (copy the test into packages/exporters/test/ first, delete it after).
B1110_OUT=<scratch>/packs pnpm --filter @msm/exporters exec vitest run test/zz-b1110-spike.test.ts
# 2. One server a run. <packets.json>: the tool's cached report for 26.3, the snapshot's own for 26.4.
node docs/reference/spikes/b1110/spike-src/run.ts paper <paper cache folder> <scratch>/run <scratch>/packs/b1110-mc-26.3.zip <out>.json <java 25> <packets.json> 26.3
node docs/reference/spikes/b1110/spike-src/run.ts vanilla <server jar> <scratch>/run <scratch>/packs/b1110-mc-26.4.zip <out>.json <java 25> <packets.json> 26.4
# 3. The counts.
python3 docs/reference/spikes/b1110/spike-src/check.py docs/reference/spikes/b1110/results/*.json
```
