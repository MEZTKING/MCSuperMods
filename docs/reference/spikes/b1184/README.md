# B1184: the Redstone follow-ups probe on the game (ADR 0138 R41 to R57)

Answers R41 to R57 of ADR 0138 "Part 3: the Redstone follow-ups" from the real game on both targets (26.3 and
26.4-snapshot-7), for the orchestrator's fold before wave F1. Every answer is "go", "go with a change" or "no-go", with
its evidence; the numbers are in `results/mc-26.3/` and `results/mc-26.4/` (minified JSON, sorted keys). Measured
2026-12-09. Clean room: the probe calls the game's public methods and records what comes back (game event listeners,
block states, entities, sound packets, the comparator's output); no game method body was read, decompiled or copied
(javap of signatures only, to find a method's name on 26.4). MSM's own `RedstoneParityTest` was read freely.

## The answers

| R | Answer | In one line |
| --- | --- | --- |
| R41 Hanging a frame | **go with a change** | 1,286 blocks (26.3) and 1,311 (26.4) on six faces at two places: 6,116 and 6,255 faces take a frame. No `PreviewFacts` flag or face shape alone predicts it (best: 884 and 890 exceptions over 148 and 149 blocks); a rule over the collision shape plus a measured list of 146 (147) blocks predicts every face (0 exceptions), 792 (799) characters in the push sweep's family encoding. The frame's box is 1 pixel thick and 12 by 12. |
| R42 Using and hitting | **go** | Use with an item puts it in (creative keeps the hand's stack); each further use turns it one step of 8 and wraps; an empty hand on an empty frame does nothing; sneaking still turns; a hit empties a filled frame, a second hit takes the empty frame down; the rotation stays after emptying. The comparator reads rotation + 1 (0 when empty), 1 tick after each action. Glow frame identical. |
| R43 Coming down | **go with a change** | The comparator changes at the change; the frame itself goes only at a periodic check, 100 ticks after it was hung and every 101 after that. A piston pushing the block away and back before the check leaves the frame up. |
| R44 Events and sounds | **go** | `entity_place` hung, `block_change` put in, turned and taken out, `entity_die` plus `block_change` taken down, all at the frame's position; the five `entity.item_frame.*` sounds and their `glow_item_frame` twins. The source of `entity_die` differs: the player on 26.3, the frame on 26.4. |
| R45 Items with their own turns | **go** | Ten items, a filled map, an empty map, a compass, a clock and a recovery compass among them: every one turns through 8 steps, comparator 1 to 8. No item differs. |
| R46 The registry | **go** | 61 events on both targets with frequency, radius and tags (table below); 56 in `vibrations`, 6 silenced by sneaking; 16 occluding blocks (the wools); 64 dampening blocks and 64 items (wool, carpets, wool slabs and stairs). Identical on both targets. |
| R47 The engine's changes | **go** | A table of change to event (below): a break is `block_destroy`, a player's placement `block_place`, a `setBlock` or command and dust, lamps, repeaters, comparators, observers, torches and daylight detectors send nothing; levers, pistons, dispensers, buttons and plates `block_activate`/`block_deactivate`, doors and gates `block_open`/`block_close`, note blocks `note_block_play`. Same in every run, same on both targets. |
| R48 The player | **go with a change** | Steps every about 1.67 blocks at the feet, walking and sprinting, with a phase that differs between runs ("about right"); sneaking sends nothing at all; landing `hit_ground`; falls; swimming; eating, drinking, the bow, buckets, spawn eggs, containers measured; `/tp` sends nothing. |
| R49 Mobs | **go** | Steps every about 1.65 blocks along paths that differ between runs (about right); hurt `entity_damage`, killed `entity_damage` plus `entity_die` at one tick, the drops' `hit_ground`. |
| R50 Things | **go with a change** | Items and arrows land with `hit_ground` and `projectile_land`; TNT `prime_fuse` and `explode`; lightning `lightning_strike`; the minecart sends steps. On 26.4 a resting item repeats `hit_ground` 1 to 4 times (the first at the 26.3 tick). The landing tick and the TNT fuse are the same in every run; positions of things that bounce are not. |
| R51 Distance and choice | **go with a change** | Strength by the distance between block positions (`max(1, 15 - floor(15 b / range))`, range 8 or 16 for a calibrated sensor); delay by the exact distance from the event's point to the sensor's centre (`max(1, floor(d))` ticks after the event's tick); the nearest event wins and at equal distance the higher frequency; nothing else is heard while one travels, while active and during cooldown. |
| R52 Occluding and dampening | **go** | The exact line from the event's point to the sensor's centre is blocked by a whole wool cube on it (carpet, glass, stone do not block); steps on wool or a carpet and an item landing on wool, or a wool item landing anywhere, are not heard. |
| R53 The comparator and a sensor | **go** | It reads the last frequency from 2 ticks after the sensor turns active until 2 ticks after the active phase ends (0 in cooldown and after); it reads through a solid block; the same for a calibrated sensor. |
| R54 The calibrated sensor | **go** | Back input k (1 to 15) hears frequency k only; input 0 hears every frequency; a side input is ignored; a repeater or comparator facing away gives no input. 21 cases, the same in every run. |
| R55 Resonance and chains | **go** | An amethyst block beside a sensor sends `resonate_<f>` from its own centre at the tick the sensor turns active, heard by a second sensor by the usual rules; a sensor never hears another sensor turning on. Same in every run. |
| R56 The stand-in's arrival | **no-go for D22 as written; go with a change** | Pat sends nothing: he is parked 40 blocks up and, in `piston_movers`, moved at tick 0 38 blocks from the sensor. What the sensors hear are the builds' own events before tick 0 (`block_change` from the setup's `item replace` on a chiseled bookshelf; `block_destroy` of a cactus breaking at the build). Same at every place and on both targets. |
| R57 Differences | answered | `entity_die`'s source when a frame is taken down; a resting item's repeated `hit_ground` on 26.4; the splash's phase; one more flip (icicle) and the 26.4 blocks in R41; one item tag. Everything a sensor hears or a comparator reads is identical. |

## How it was run

- **The probe:** seven GameTest classes (`spike-src/java/`) added to a scratch copy of `engine-mod/parity`, run by a
  Gradle task `b1184Probe` (`spike-src/patches/build.gradle.kts.diff`) through the repository's
  `tools/run-fabric-server` on a production GameTest server, `-Pmc=26.3` and `-Pmc=26.4`, the empty fixture jar as the
  mod under test. The scratch copy also made `RedstoneParityTest`'s driver and its stand-in package-private so the
  probe could reuse them (`spike-src/patches/RedstoneParityTest.java.diff`), and listed the seven entrypoints
  (`fabric.mod.json.diff`). Nothing in the repository's `engine-mod/`, `packages/` or `fixtures/` changed.
- **What is recorded:** every game event at a listener (name, tick, phase, exact position, source, affected state),
  every sound packet sent to a second stand-in "Ears", the states and outputs of watched blocks (sensors,
  comparators), entities near the case, and the stand-in "Pat"'s position, hand, food and health.
- **Ticks:** from the case's tick 0. An event sent while the probe acts (the "step" phase, before the world's tick)
  belongs to the tick before; events in the world's tick are "tick" phase. The difference matters for R51's delay.
- **Places and turns:** every case at two places (A and B, far apart) and four turns (0, 90, 180, 270 degrees), the
  results grouped: a case is "same in every run" when all eight runs agree after positions are turned back. Pat in
  creative and, where it differs, survival (frames by hand, the player's cases).
- **Pat moves on the server:** position set, on-ground flag set with the movement and the fall check called, the
  way the server handles a client's move (no packets). The fall check is reached by reflection: its name differs on
  26.4 (implementation only).
- **Readiness:** before a case starts the probe lights a lamp in every chunk column the case spans, tells it of a
  change and waits until all go out, so scheduled ticks run everywhere in the case (on 26.4 a middle chunk had none
  until about tick 62 in one run without it).
- **R41's sweep** is one GameTest: every block's default state at two places, a frame placed by Pat on each of the
  six faces while sneaking (and a glow frame, and once without sneaking), the result read back from the world.
- **R56** reuses `RedstoneParityTest`'s own driver: `comparator_reads` and `piston_movers` at four places each; the
  driver has no turns, so these are four runs each.
- **Analysis:** `spike-src/py/` (`r41.py` against `packages/targets/mc-26.x/src/preview-facts/measured.jsonl`,
  `families.py` for the encoding, `summary.py`, `cmp_targets.py`, `down.py`, `cadence.py`, `diffvar.py`).
- **Time:** the final pass took about 6.6 minutes a target (26.3: 16 + 41 + 56 + 86 + 44 + 134 + 21 s; 26.4: 16 + 40
  + 58 + 84 + 50 + 133 + 22 s). With the earlier passes (fixes to readiness, the stand-in and the 26.4 fall check) the
  probe's runs took 4,111 s, about 69 minutes, by `times.txt`.
- **The report line:** `run-fabric-server` prints "the GameTest report lists no test" and exits 1 for runs whose
  tests finish through a server-tick listener; every server log says all required tests passed. Cosmetic.

## R41 Hanging a frame: go with a change

**The sweep** (`results/*/frames-sweep.json`, analysed in `results/*/r41.json`). Faces in the game's order down, up,
north, south, west, east; a face is the block's face the frame is placed against (the frame hangs in the cell in
front of it).

| | 26.3 | 26.4 |
| --- | --- | --- |
| Blocks (default state) | 1,286 | 1,311 |
| Faces tried | 7,716 | 7,866 |
| Faces that take a frame | 6,116 | 6,255 |
| Blocks taking a frame on all six faces | 968 | 987 |
| Blocks taking none | 256 | 257 |
| Blocks taking some faces | 62 | 67 |
| Not placed by the sweep (no default state to stand alone) | 8 | 8 |
| Differs between the two places | `dragon_egg` (it teleports when used) | `dragon_egg` |

The mixed blocks: every fence, fence gate and wall `YNYYYY` (no frame on top, faces in the order above; 59 on 26.3,
64 on 26.4 with its five new walls); repeater and comparator `NNYYYY` (sides only); `piston_head` `YYYNYY`. Not
placed: `activator_rail`, `cave_air`, `detector_rail`, `fire`, `powered_rail`, `redstone_wire`, `soul_fire`,
`void_air`. The glow frame hangs exactly where the frame does (1,286 of 1,286; 1,311 of 1,311). Placed without
sneaking, 215 blocks give another result because the use goes to the block (153 of them changed the block: doors,
buttons, gates, cakes, barrels), so Try it's hand must sneak-place, or check the block's own use first.

**Predicting it from `PreviewFacts`.** Every flag and face shape, alone and in pairs (and, or, and not), was scored
over all faces. None is good enough:

| Predicate | Exceptions 26.3 | 26.4 |
| --- | --- | --- |
| Best over `PreviewFacts` alone: collision bounds "solid" (below) and the frame's box clear of the collision shape | 884 faces, 148 blocks | 890 faces, 149 blocks |
| The game's own `isSolid` of the state (recorded by the probe, not in `PreviewFacts`) and the box clear | 8 (the repeater's and comparator's sides) | 8 |
| **The rule below** | **0** | **0** |

**The rule (0 exceptions on both targets):** a frame hangs on a face when

1. the block counts as solid: its collision shape's bounds average at least 0.7291666 of a block an edge, or the
   bounds are a whole block tall, with the answer flipped for the blocks of the flip list; or the block is a
   repeater or comparator and the face is a side; and
2. the frame's box, placed in the cell in front, does not cut into the block's own collision shape; and
3. no frame already hangs on that face (a frame on another face of the same cell is fine), and the cell in front has
   no collision overlapping the frame's box (refused in front of glass, stone, a bottom slab, a north ladder; hung in
   front of cobweb, a fence, plates, a rail, dust, grass, snow, a torch, water, a carpet; an armour stand in the cell
   does not stop it).

The flip list is the blocks whose `isSolid` disagrees with the bounds test: 146 on 26.3, 147 on 26.4 (26.4 adds
`icicle`); nothing leaves. Sizes:

| | 26.3 | 26.4 |
| --- | --- | --- |
| Flip list, plain names joined by spaces | 2,685 characters | 2,692 |
| Flip list in the push sweep's family encoding (`{W}` wood, `{C}` colour, `{K}` copper and brace sets) | 792 characters | 799 |
| Alternative: the blocks hung on all six faces, plain / encoded | 16,882 / 6,180 | 17,238 / 6,482 |
| Alternative: the blocks hung on none, plain / encoded | 3,766 / 1,802 | 3,778 / 1,814 |

The encoded 26.3 list: `amethyst_cluster azalea bamboo_sapling big_dripleaf chorus_flower cobweb conduit
dead_{brain,bubble,fire,horn,tube}_coral{,_fan,_wall_fan} dried_ghast end_rod flowering_azalea ladder lantern
moving_piston pointed_dripstone polished_blackstone_pressure_plate scaffolding sculk_vein soul_lantern
stone_pressure_plate sulfur_spike turtle_egg {C}_banner {C}_wall_banner {K}copper_lantern {W}_hanging_sign
{W}_pressure_plate {W}_sign {W}_wall_hanging_sign {W}_wall_sign {heavy,light}_weighted_pressure_plate
{large,medium,small}_amethyst_bud ...` (in full in `results/mc-26.3/r41.json`, `solidFlipsSizes.patterns`).

A cheaper alternative for B1185: a measured `solid` bit per state in `PreviewFacts` would make the rule "solid, or a
diode's side, and the box clear" with the 8 diode faces as its only exceptions, and no flip list.

**The frame's box and facing.** The frame faces away from the block (`facing` the clicked face). Its box is 1 pixel
thick and 12 by 12: for a frame hung under a block (facing down) it is `[2, 15, 2, 14, 16, 14]` in pixels of its own
cell, turned for the other faces. Its position (and every event's position) is the face's plane minus 0.031 (half
the thickness) along the facing, the box's centre.

## R42 Using and hitting: go

`results/*/cases-frames-hand.json`, creative and survival, frame and glow frame, same in every run in creative (in
survival only the dropped items' bounces differ):

| Tick | Action by Pat | Frame | Comparator behind the block | Survival |
| --- | --- | --- | --- | --- |
| 0 | Place the frame on the block's west face | empty, rotation 0 | 0 | frame item used up |
| 2 | Use with an item | holds it, rotation 0 | 1 at tick 3 | stack less one |
| 4, 6, ... | Use again (empty hand or the same item) | rotation + 1, 7 wraps to 0 | rotation + 1, one tick after | |
| | Use while sneaking | turns too | | |
| | Use with an empty hand on an empty frame | nothing | | |
| | Hit the filled frame | empty, rotation kept | 0 | the item drops |
| | Hit the empty frame | gone | 0 | the frame drops |
| | Place a second frame on the same face | refused | | |

Creative keeps the hand's stack and drops nothing. The comparator reads `rotation + 1` while filled and 0 when empty,
one tick after each action, as R35's step route (the action happens in the step phase). The glow frame behaves the
same in every row.

## R43 Coming down: go with a change

`results/*/cases-frames-down.json`: a frame on the west face of a block in each lane, a comparator reading the frame
through the block, the block changed at tick 7 or later by the means below. The frame's going and the comparator's
readings are the same in all eight runs on both targets (`down.py`); only the bounce of dropped items differs.

- **The frame goes only at a periodic check:** 100 ticks after it was hung, then every 101 ticks (at 100, then 201,
  ...). A frame hung at tick 7 went at 107. Between the change and the check it hangs in the air.
- **The comparator changes at the change:** one tick after the step that changes the block; with a piston, at the end
  of its move (tick 22 for a push at 20).
- **It stays** when the block becomes glass, an oak fence or an oak slab (the rule of R41 still holds for the side).
- **It goes** when the block becomes air (set by a command, broken by Pat, broken by the level), cobweb, water or short
  grass, and when a sticky piston pulls the block away.
- **A piston pushing the block away and back before the check** leaves the frame hanging: the check only looks at
  what is behind it then.

The change for D20: "a frame comes down at the next check after the block behind stops holding it" with the period
as a fact (`firstCheck` 100, `period` 101), not at the change.

## R44 Events and sounds of a frame: go

All at the frame's position (the face minus 0.031), in the step phase (the tick before the action's label):

| Action | Game events (source) | Sound events |
| --- | --- | --- |
| Hang | `entity_place` (Pat) | `entity.item_frame.place` |
| Put an item in | `block_change` (Pat) | `entity.item_frame.add_item` |
| Turn | `block_change` (Pat) | `entity.item_frame.rotate_item` |
| Take the item out | `block_change` (Pat) | `entity.item_frame.remove_item` |
| Take the frame down | `entity_die` (26.3: Pat; 26.4: the frame itself) and `block_change` (Pat) | `entity.item_frame.break` |
| Falls at the check | `entity_die` and `block_change` (no player) | `entity.item_frame.break` |

The glow frame plays `entity.glow_item_frame.place`, `add_item`, `rotate_item`, `remove_item` and `break`. The
sounds arrive at the frame's position to within 0.125 (packet precision).

## R45 Items with their own turns: go

`results/*/cases-frames-items.json`: stone, `filled_map`, `map`, `compass`, `clock`, `player_head`, `shield`,
`white_banner`, `item_frame` and `recovery_compass` side by side, turned 9 times: every one goes 0 to 7 and wraps,
the comparator reading 1 to 8 and back to 1. No item has its own number of steps on either target; one fact (8) is
enough.

## R46 The game event registry: go

`results/*/registry.json`, read through the registry and the public frequency lookup. Identical on both targets
(the only difference in the tags read is an item tag `sheep_wool_dyes` new on 26.4, unrelated). The 15
`resonate_<f>` events have frequency f, radius 16, are in `vibrations` and not silenced by sneaking; the other 46:

| Event | Frequency | Radius | Heard (vibrations tag) | Silenced by sneaking |
| --- | --- | --- | --- | --- |
| `block_activate` | 10 | 16 | yes |  |
| `block_attach` | 10 | 16 | yes |  |
| `block_change` | 11 | 16 | yes |  |
| `block_close` | 9 | 16 | yes |  |
| `block_deactivate` | 9 | 16 | yes |  |
| `block_destroy` | 12 | 16 | yes |  |
| `block_detach` | 9 | 16 | yes |  |
| `block_open` | 10 | 16 | yes |  |
| `block_place` | 13 | 16 | yes |  |
| `bounce` | 2 | 16 | yes |  |
| `container_close` | 9 | 16 | yes |  |
| `container_open` | 10 | 16 | yes |  |
| `drink` | 8 | 16 | yes |  |
| `eat` | 8 | 16 | yes |  |
| `elytra_glide` | 4 | 16 | yes |  |
| `entity_action` | 4 | 16 | yes |  |
| `entity_damage` | 7 | 16 | yes |  |
| `entity_die` | 15 | 16 | yes |  |
| `entity_dismount` | 5 | 16 | yes |  |
| `entity_interact` | 6 | 16 | yes |  |
| `entity_mount` | 6 | 16 | yes |  |
| `entity_place` | 14 | 16 | yes |  |
| `equip` | 5 | 16 | yes |  |
| `explode` | 15 | 16 | yes |  |
| `flap` | 1 | 16 | yes |  |
| `fluid_pickup` | 12 | 16 | yes |  |
| `fluid_place` | 13 | 16 | yes |  |
| `hit_ground` | 2 | 16 | yes | yes |
| `instrument_play` | 3 | 16 | yes |  |
| `item_interact_finish` | 3 | 16 | yes | yes |
| `item_interact_start` | 0 | 16 | no | yes |
| `jukebox_play` | 0 | 10 | no |  |
| `jukebox_stop_play` | 0 | 10 | no |  |
| `lightning_strike` | 14 | 16 | yes |  |
| `note_block_play` | 10 | 16 | yes |  |
| `prime_fuse` | 10 | 16 | yes |  |
| `projectile_land` | 2 | 16 | yes |  |
| `projectile_shoot` | 3 | 16 | yes | yes |
| `sculk_sensor_tendrils_clicking` | 0 | 16 | no |  |
| `shear` | 6 | 16 | yes |  |
| `shriek` | 0 | 32 | no |  |
| `splash` | 2 | 16 | yes |  |
| `step` | 1 | 16 | yes | yes |
| `swim` | 1 | 16 | yes | yes |
| `teleport` | 14 | 16 | yes |  |
| `unequip` | 4 | 16 | yes |  |

Tags: `vibrations` 56 events (all but `item_interact_start`, `jukebox_play`, `jukebox_stop_play`,
`sculk_sensor_tendrils_clicking`, `shriek`); `ignore_vibrations_sneaking` 6 (`hit_ground`, `item_interact_finish`,
`item_interact_start`, `projectile_shoot`, `step`, `swim`); `occludes_vibration_signals` the 16 wools;
`dampens_vibrations` 64 blocks and 64 items (wool, carpets, wool slabs, wool stairs); `vibration_resonators`
amethyst block only. The registry's strength by distance (radius 8 and 16, by quarter blocks) matches
`max(1, 15 - floor(15 d / r))`.

## R47 The engine's changes as events: go

`results/*/cases-events-changes.json`; a sensor 3 blocks away records what is heard. Same in every run (the dropper's
item and, on 26.4, the plate's resting item excepted) and on both targets:

| Change | Event (source) |
| --- | --- |
| Block broken by Pat / by the level | `block_destroy` (Pat / none) |
| Block placed by Pat | `block_place` (Pat) |
| `setBlock`, `/setblock`, a block set by the engine | none |
| Dust changing power, a lamp, a repeater, a comparator, an observer, a daylight detector, a redstone torch | none |
| Lever on / off | `block_activate` / `block_deactivate` (no source; step phase) |
| Piston and sticky piston, out / in | `block_activate` / `block_deactivate` (tick phase, 1 tick later than the lever) |
| A block a piston moves | nothing more than the piston's own event |
| Note block, used or powered | `note_block_play` |
| Door, iron door, trapdoor, fence gate | `block_open` / `block_close` |
| Empty dispenser fired | `block_activate` |
| Dropper fired | its item's `hit_ground` where it lands (random) |
| Button pressed / released | `block_activate` (Pat) / `block_deactivate` 19 ticks later (stone button) |
| Plate with an item on it | `block_activate` (the item), then the item's `hit_ground`, its `entity_die` when it despawns or is cleared, then `block_deactivate` |
| Chest opened / closed | `container_open` / `container_close` (Pat) |
| A minecart rolling over a detector rail | the minecart's `step` events; the rail itself none |

So `RedstoneChangeCause`'s heard kinds map onto `block_destroy`, `block_place`, `block_activate`,
`block_deactivate`, `block_open`, `block_close`, `note_block_play`; the quiet ones stay quiet.

## R48 The player: go with a change

`results/*/cases-player.json`, Pat in creative and survival. Positions are Pat's feet unless said; "same" means all
eight runs agree.

| Action | Events (tick) | Same in every run |
| --- | --- | --- |
| Walk / sprint on stone | `step` at the feet, affected state the block below; every 1.51 to 1.73 blocks walking, 1.40 to 1.68 sprinting (nominal 1/0.6 = 1.67) | differs: the first step's phase |
| Walk on a white carpet / on white wool | `step` sent (affected state the carpet at y 0.063, or wool) but not heard (dampened) | differs as above; never heard: same |
| Sneak-walk | nothing at all (no `step`) | same |
| Jump at 10 | no take-off event; `hit_ground` on landing at 21 | same |
| Fall 1, 2, 3, 4 blocks | `hit_ground` at 15, 17, 19, 20 | same |
| Fall 4 blocks in survival | `hit_ground` and `entity_damage` at one tick (heard as frequency 7) | same |
| Swim | `splash` at entry (26.3 step phase, 26.4 tick phase), then `swim` every about 1.65 blocks | differs: the swim phase |
| Eat / drink | `item_interact_start` at 10; `eat` or `drink` and `item_interact_finish` at 41 (survival drinking: no `item_interact_finish`) | same |
| Bow | `item_interact_start` at the draw; at release `item_interact_finish`, `projectile_shoot` (at the arrow, about 2.8 ahead) and later `projectile_land` | differs: the arrow's points |
| Water bucket poured / filled | `fluid_place` (frequency 13) at the target block, `splash` at Pat, `fluid_pickup` (12) | the bucket's events same; Pat's steps around it differ |
| Spawn egg | `entity_place` (14) at the mob | same; the mob's own steps differ |
| Chest opened / closed | `container_open` (10) / `container_close` (9) | same |
| `/tp` | nothing | same |

Sneaking silences everything for a player who moves while sneaking (no event is sent), not only the six tagged
events; the six tagged ones are silenced when sent by a sneaking entity. Steps are first level for "is one sent" and
"about right" for when.

## R49 Mobs: go

`results/*/cases-mobs.json`: a pig and a zombie led along a lane, then hurt and killed by Pat.

- Walking: `step` at the mob's feet every about 1.65 blocks; the path, so the steps' positions and ticks, differ
  between runs (about right).
- Hurt: `entity_damage` at the mob (source Pat). Killed: `entity_damage` and `entity_die` at the same tick, then the
  drops' `hit_ground`. Same in every run but the drops' bounce.
- The kill's events were not heard in that case because the sensor was still in cooldown from the hurt; the choice
  rule of R51 explains it.

## R50 Things of D13: go with a change

`results/*/cases-things.json`:

| Thing | Events | Same in every run |
| --- | --- | --- |
| Item dropped on stone | `hit_ground` at 19 (heard, frequency 2) | 26.3 same; 26.4 repeats `hit_ground` 1 to 4 times while it rests, the first at 19 |
| Item dropped on white wool, wool item on stone or wool | `hit_ground` sent, never heard (dampened) | as above |
| Arrow summoned falling | `projectile_shoot` at the summon (heard), `projectile_land` at 17 | same |
| TNT lit by Pat | `prime_fuse` (Pat), `explode` at 89 (heard as 15) | the crater's drops differ |
| TNT summoned | `explode` at 49 | the drops differ |
| Lightning summoned | `lightning_strike` (heard as 14) | the fire it lights differs |
| Minecart on a detector rail | the minecart's `step` events (R47) | |

An arrow landing on wool was not measured: the sensor was busy with the shot. The engine can take it from R52's
dampening rule (the landing block is not wool-tagged for arrows: verify at implementation).

## R51 Distance and choice: go with a change

`results/*/cases-sensors-distance.json` (block and entity events at 0 to 16 blocks along a lane, eight runs) and the
`choice` case:

- **The point:** a block event from the block's centre, an entity's event from its exact position (feet for steps
  and landing, the frame's centre for a frame). The strength uses the event's position floored to a block against
  the sensor's block: `b` = the distance between the two block positions, `power = max(1, 15 - floor(15 b / range))`,
  range 8 (a plain sensor) or 16 (a calibrated one). The delay uses the exact distance `d` from the event's point to
  the sensor's centre: the sensor turns active at `E + max(1, floor(d))`, where `E` is the event's tick (a step-phase
  event belongs to the tick before its label). For block events (centre to centre, so `b = d` and `d >= 1`) this is
  B1084's rule exactly (`g + floor(d) + 1 + delayAfterDistance` with -1, power by `d`); for an entity's event two
  things are new: the strength by the floored block distance, and at least one tick of delay when `d < 1`.
- The distance cases differ between turns (the floored block of a point off the grid changes when the case turns),
  and the rule predicts every reading in every run; they are the same at both places.
- **An event at the sensor's own block:** a block event with no source is not heard; an entity's event there is heard
  at 15.
- **Choice:** of events of one tick, the nearest wins; at equal distance the higher frequency wins, in every order
  and from either side (10 over 5; `entity_damage` 7 over `hit_ground` 2 at one point). Once a vibration is chosen
  the sensor ignores everything else while it travels, while active and during cooldown.
- **Phases:** a plain sensor is active 30 ticks then in cooldown 10; a calibrated one active 10, cooldown 10.

## R52 Occluding and dampening: go

- **Occluding:** the exact straight line from the event's point to the sensor's centre, tested against whole wool
  cubes on it: any of the 16 wools blocks it; a carpet, glass, stone or air on the line does not. Same in every run.
- **Dampening:** a step on wool or a carpet is sent but not heard; an item landing on wool, and a wool-tagged item
  landing on stone, is sent but not heard. The 64 blocks and 64 items of `dampens_vibrations`.

## R53 The comparator and a sensor: go

`results/*/cases-sensors-comparator.json`: plain and calibrated sensors with a comparator beside them, and the same
with a stone between (reading through a block), events of frequency 1, 5, 10, 13, 15, 3 at 60-tick intervals. Same
in every run, identical for all four lanes:

- The comparator reads the last vibration's frequency from 2 ticks after the sensor turns active until 2 ticks after
  its active phase ends (plain: 30 ticks; calibrated: 10), then 0 through the cooldown and after. It does not hold
  until the next vibration.
- It reads through a solid block the same way.

## R54 The calibrated sensor's frequencies: go

`results/*/cases-sensors-calibrated.json`: an event of each frequency 1 to 15, 30 ticks apart, against back inputs
0 to 15 (a redstone block and dust at the strength), a repeater and a comparator facing into the back or away, and a
side input of 15. Same in every run and on both targets:

| Back input | Heard |
| --- | --- |
| 0 (none) | every frequency 1 to 15 |
| k = 1 to 15 | frequency k only |
| A repeater facing into the back (15) | 15 only |
| A comparator facing into the back (here 5) | its output only |
| A repeater or comparator facing away | every frequency (no input) |
| A side input of 15 | every frequency (ignored) |

## R55 Resonance and chains: go

`results/*/cases-sensors-resonance.json`, frequencies 1, 4, 8, 11, 15 and a calibrated sensor: an amethyst block
beside a sensor sends `resonate_<f>` (f the vibration's frequency) from the amethyst's centre at the tick the sensor
turns active; a second sensor 6 blocks away hears it by the usual rules (strength 4, 6 ticks later). Without the
amethyst the second sensor hears nothing: a sensor turning on sends no event another sensor hears (its tendrils'
clicking is not a vibration). Same in every run and on both targets.

## R56 The stand-in's arrival: no-go for D22 as written; go with a change

`results/*/stand-in.json`, `RedstoneParityTest`'s own driver, four places a case, events recorded from the case's
preparation (the build is at tick -20). Identical at every place and on both targets for everything a sensor hears.

- **Where Pat is:** parked at (0.5, 40, 0.5) from the case's origin, looking level, from before the build (the tick
  depends on when the driver reached the case; he sends nothing there). In `piston_movers` the driver moves him at
  tick 0 to (0.5, 2, 122.5) looking down, about 38 blocks from the sensor. No event of Pat's reaches any sensor in
  either case: there is no "arrival" to play.
- **What `comparator_reads`' calibrated sensor at (0, 0, 66) hears:** the setup's `item replace` on the chiseled
  bookshelf at (0, 0, 52) sends `block_change` (frequency 11, no source) at -20 in the step phase; b = 14, so strength
  2; the sensor is active at -7, cooldown at 3, inactive at 13. The jukeboxes at 44 and 46 and the bookshelf at 50
  send `block_change` too (and the jukeboxes `jukebox_play`, not a vibration), farther away. The plain sensor at
  (0, 0, 64) is out of its range of 8 from all of them.
- **What `piston_movers`' sensor at (2, 0, 84) hears:** the cactus at (2, 0, 78) breaks at the build (it stands
  beside a block), `block_destroy` (frequency 12) at -20 in the tick phase; b = 6, strength 4; active at -14, cooldown
  at 16, inactive at 26. Its sand and the moved blocks' drops land later with `hit_ground` (positions differ between
  places; the sensor is busy and hears none of them).
- Every number follows R51's rules, so the engine can match both cases if it hears the build's own events: the
  harness lowers the setup commands' changes (an `item replace` on a block with a container, a block that cannot stay
  breaking at the build) to their game events before tick 0, and the engine starts the sensors' phases from them.
  The builds need no change (D14).

## R57 Differences between the targets

Everything a sensor hears, a comparator reads or a calibrated sensor accepts is identical: the registry (61 events,
tags), the sensors, calibrated, comparator and resonance cases, the stand-in's sensors, the frames' hand and items
cases (but for the source below). What differs:

| What | 26.3 | 26.4 |
| --- | --- | --- |
| R41 blocks | 1,286 | 1,311 (the 26.4 blocks; five new walls `YNYYYY`) |
| R41 flip list | 146 | 147 (`icicle` added) |
| `entity_die`'s source when Pat takes a frame down | Pat | the frame |
| A resting item's `hit_ground` | once | 1 to 4 times (count depends on the turn), the first at the 26.3 tick |
| A player's `splash` entering water | step phase | tick phase (the same tick for a sensor) |
| Item tag `sheep_wool_dyes` | absent | present |
| The fall check's method name (the probe only) | one name | another |
| A jukebox's state | `has_record` | `has_record`, `playlist_mode` |

## What this changes for the later briefs

- **B1185 (facts):** `events?` is one table of 61 entries, identical on both targets; `occluders?` the 16 wools;
  `dampeners?` 64 blocks and 64 items; `comparatorReads?` "the last frequency from active + 2 to the end of active + 2"
  with the active lengths 30 and 10; `resonance?` a go; `stepCadence?` about 1.67 blocks walking and sprinting (the
  game's 1/0.6). For frames: the rule of R41 with a flip list of 792 (799) characters encoded, or a `solid` bit per
  state in `PreviewFacts` and only the diode sides as exceptions; the box `[2, 15, 2, 14, 16, 14]`; 8 rotation steps
  for every item; `firstCheck` 100 and `period` 101 for coming down; each action's event and sound names, and the
  `entity_die` source by target.
- **B1091 (frames by hand):** sneak-place (a plain use goes to the block for 215 blocks); a frame hangs in the air
  until the next check; the rotation stays after emptying; sneaking still turns; the comparator follows one tick
  after each action and at the change, not at the check.
- **B1089 (vibrations):** strength by block distance and delay by exact distance (R51), the tie to the higher
  frequency, nothing heard while busy, the comparator holding only while active plus 2, the calibrated table, the
  phases 30/10 and 10/10, sneaking sending nothing, dampened steps sent but unheard. Steps, mob paths, bounces and TNT
  drops are "about right".
- **B1186 (the parity harness):** D22's arrival does not exist. The harness must emit the builds' own events before
  tick 0 (setup commands' `block_change`, blocks breaking at the build) and the engine start from them; then
  `comparator_reads` and `piston_movers` can match on both targets.

## Deviations

- Pat moves on the server (position, on-ground flag, fall check) instead of through client packets.
- Readiness by a lamp per chunk column the case spans, added after a 26.4 run in which a middle chunk had no scheduled
  ticks; every case was then run again on both targets (the results here are that final pass).
- Cases that wait through a server-tick listener make `run-fabric-server` report "lists no test" and exit 1 although
  the server logs say all tests passed.
- `RedstoneParityTest`'s driver and stand-in made package-private in the scratch copy only.
- The fall check reached by reflection (its name differs on 26.4).
- R56 at four places and one turn: the driver has no turns.
- An arrow landing on wool not measured (the sensor was busy with the shot).

## Files

- `results/mc-26.3/`, `results/mc-26.4/`: `registry.json`, `frames-sweep.json`, `r41.json`, `cases-frames-hand.json`,
  `cases-frames-items.json`, `cases-frames-down.json`, `cases-events-changes.json`, `cases-player.json`,
  `cases-mobs.json`, `cases-things.json`, `cases-sensors-distance.json`, `cases-sensors-comparator.json`,
  `cases-sensors-calibrated.json`, `cases-sensors-resonance.json`, `stand-in.json`. Each case file lists its cases,
  each with its variants (the runs that agree grouped, `runs` naming place and turn) and its data (`events`,
  `sounds`, `watch`, `entities`, `pat`, `notes`).
- `spike-src/java/`: the probe (`B1184Probe` the shared context and driver, `B1184Registry`, `B1184Frames`,
  `B1184Events`, `B1184Player`, `B1184Mobs`, `B1184Sensors`, `B1184StandIn`).
- `spike-src/patches/`: the scratch copy's changes to `engine-mod/parity`.
- `spike-src/scripts/`: `b1184-run.sh` and `b1184-chain.sh` (set `SCRATCH`).
- `spike-src/py/`: the analysis.
