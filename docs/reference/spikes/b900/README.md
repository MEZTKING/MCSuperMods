# B900: the redstone spike (a signal engine measured on the real game)

Game and map Studio batch 4, wave D0 (the Game and map Studio plan section 6d, draft ADR 0138). Measured on 2026-12-06 on
**26.3** and **26.4-snapshot-7**. Behaviour by observation only: no Mojang code was read; Mojang names appear in the
throwaway Java only.

## What was run

- **Not a GameTest**, as in B720, B740 and B880: a production Fabric dedicated server (Fabric Loader 0.20.1, Fabric API
  0.165.2+26.3 and 0.165.4+26.4, the Loom-cached server jars B880 used) with a throwaway tracer mod
  (`spike-src/mod/`, built with `javac` alone by `spike-src/build_mod.sh`), driven over the console by `spike-src/run.py`.
  `engine-mod/` was not touched and no Gradle run was needed.
- **The tracer** records, by game tick and by phase, every block state change inside the case's box (`Level.setBlock`),
  the phase markers of one tick, every scheduled block tick (delay and priority), block events, comparator outputs,
  command block runs, container totals and entity counts. A **trace** (`spike-src/analyse.py`) is the last state of every
  changed block in each tick, from the first step to 100 quiet ticks after the last change.
- **A case** (`spike-src/cases.py`, 86 cases) is a build of vanilla block names, steps at fixed ticks (use a block as a
  stand-in player does, step on, stand, step off, place, break, a command, drop items, probe a signal) and a box. Each
  runs at two places ((8, 4, 8) and (-1013, 4, 523)) and in four turns (R22): 645 runs a target (seven cases with long lists, the phase markers or
  an explosion run once or twice), about five minutes of sprinting on each target. The stand-in player "Pat" is B880's; plates and trapped chests are pressed by him.
- **World:** flat (bedrock, two dirt, grass), random ticks off, time stopped at 1000, clear weather, peaceful.
- **R18** ran the same way with a hand-made content jar (`spike-src/r18/`: four project blocks around the released
  runtime 1.5.18 taken out of a content jar the batch 3 checks built), not as a GameTest in `engine-mod/src/gametest`;
  the brief's throwaway GameTest would have needed a Gradle run for the same four readings.
- **R23** is a TypeScript prototype (`spike-src/prototype/`, never imported) run with Node 22's type stripping.
- **R24** read the client jars' block state and model files (data, not code).

Results: `results/server-<target>.json` (each case's comparison of its eight runs and whether both targets agree),
`results/traces/<case>.json` (both targets' first-run trace, probes, scheduled ticks, block events and commands),
`results/builds/<contraption>.json` (25 showroom builds, the form B905 turns into templates), `facts.json` (R20).

**Timing rule used everywhere below.** A player action (using a lever, a button, a plate stepped on) happens at the start
of tick N, before the scheduled ticks; a part that schedules itself d ticks later then changes in tick N+d-1 as the trace
counts it. A change scheduled from inside the scheduled ticks with delay d shows d ticks later. Every delay below is the
scheduled delay in game ticks (gt); 2 gt is one "redstone tick".

## The answers

### R1 Tick phases (the list B902 implements)

Measured on both targets with the phase markers (`results/traces/phases.json`, `command_blocks.json`):

1. **Player actions** (packets: using a block, stepping on it): applied first, at the start of the tick.
2. **The server's functions**: `#minecraft:tick` (function tags) run before any dimension ticks.
3. **Per dimension, in this order:** world time; **scheduled block ticks** (all redstone delays, buttons and plates
   rechecking, command blocks); fluid ticks (no fluid case was run: placed here by the game's own phase marker order,
   verify at implementation); chunks (random ticks, off here); spawners; **block events** (a piston starts moving here and
   a note block plays here); **entities** (items, mobs, the TNT fuse, arrows on plates and buttons); **block entities**
   (a moving piston finishes here two ticks later; hoppers move items here).
4. The network (what the client is sent).

Ties among scheduled ticks due in the same tick: the lower **priority** first, then the order they were scheduled.
Priorities seen: repeater -1, -2 or -3, comparator 0 or -1, torch, observer and lamp 0 (`results/traces/*.json`
`scheduled`). Which repeater gets which value was not worked out (verify at implementation); no kept case's tick-level
trace depends on it. Command blocks run inside the scheduled ticks with delay 1: an impulse block powered by an action runs
in the same tick and its chain with it (K29 holds).

### R2 Dust

- Strength falls by 1 a block: the 16th dust from a lever is 0 (`wire_strength`, `dust_line16`). A whole line turns on
  and off **in the same tick** as its source.
- Dust powers (weakly) the block under it and the block it points into; a line does not power its sides. A dust dot (no
  connections) set by the build powers nothing beside it; using it makes a cross that powers all four sides
  (`dust_cross_dot`, `dust_powers`).
- Up a step: cut only by a conductor over the lower dust; glass, glowstone, slabs (top or bottom) and leaves over it do
  not cut. Dust stands on conductors, glass, glowstone, top slabs, top stairs and hoppers, not on a bottom slab.
  Down a step: power flows only when the upper dust stands on a conductor; from glass, glowstone, a top slab, top stairs,
  a hopper or an observer the shape joins but no power flows (`dust_up_step`, `dust_down_step`, `dust_up_transparent`).
- A lamp beside dust-powered stone or planks lights; beside glass or glowstone it does not (`conductors_lever`,
  `dust_through_block`).
- **Targets differ:** on 26.4 a honey block holds a lever, dust, torches, a button and a repeater; on 26.3 they all drop
  off (`honey_support`). Slime blocks hold them on both.

**Model it.**

### R3 Update order

The order of changes inside one tick differs by place and turn (`order_wire_fan`, `order_dust_loop` and
`order_two_pistons` agree on the order in only 1 or 2 of 8 runs), but the **tick-level trace was the same in all eight
runs of every redstone case**, including the known sensitive builds (two pistons on one dust line, a block update
detector, a dust loop). The differences left are entities (items flying from a piston or an explosion) and game time
(the daylight detector), not the update order. Neither target has a redstone experiment in its data reports.
**Imitating the update order: no-go (not needed).** The engine keeps F2's one fixed order and compares traces per tick.

### R4 Torches

Off and on 2 gt after the block they stand on changes; the block above a torch is strongly powered (`torch_basic`,
`torch_inverter`). Standing and wall torches behave alike. **Burning out:** a torch clocking itself turned off 8 times in
29 ticks and then stayed off; it lit again on the first neighbour change once the loop was broken (it reschedules a check
160 gt later) (`torch_burnout`). The exact window was not measured (verify at implementation). **Model it** (burnout: say it).

### R5 Repeaters

Delays 1 to 4 are 2, 4, 6 and 8 gt, on and off (`repeater_delays`). A pulse shorter than the delay is stretched to the
delay (a 1-tick pulse into a delay-4 repeater lights the lamp for 8 gt; `repeater_short_pulse`). Locked by a powered
repeater or comparator at its side: it keeps its output until unlocked, then follows its input after its delay
(`repeater_lock`, `memory_latch`). It strongly powers the block it points into and nothing at its sides
(`repeater_powers`). **Model it.**

### R6 Comparators

Compare passes the back's strength unless a side is stronger (then 0); subtract gives back minus the stronger side; 2 gt
(`comparator_modes`). Reads through one conductor (a chest behind stone reads 1) but not through glass. **Fill rule,
measured on chest, barrel, hopper, dropper, dispenser, shulker box and trapped chest with stacks of 64, 16 and 1**
(`comparator_fill`, 42 counts each): 0 when empty, else `floor(1 + 14 * sum(count / maxStack) / slots)`. Other blocks,
measured (`comparator_reads`, `statue_and_shelf`): cake 14 / 8 / 2 for 0 / 3 / 6 bites; composter = level; cauldron =
level (lava 3); end portal frame with an eye 15; beehive = honey level; respawn anchor 1 charge 3, 4 charges 15; copper
bulb lit 15; jukebox by disc (cat 2, 13 1); lectern page 2 of 4 gives 5; chiseled bookshelf = last slot used + 1;
crafter = filled slots; decorated pot 32 stone 8, 64 stone 15; command block = its success count; calibrated sculk sensor
11 (its last vibration); furnace and brewing stand by the fill rule; copper golem statue by pose (standing 1, sitting 2,
running 3, star 4). Read as 0: sculk sensor, ender chest, creaking heart, an oak shelf with items (verify at
implementation). **Item frame: not measured** (the summon was refused as a block-attached entity at an invalid position;
verify at implementation). **Model it.**

### R7 Observers

An observer sees a change of the block it faces: a note block's note, a block placed or broken, dust's strength, a
lamp lighting or going out (`observer_sees`). It pulses for 2 gt after a 2 gt delay. Observers also fire once when built.
Two observers facing each other clock with a period of 6 gt in the trace (`clock_observer`). **Model it.**

### R8 Pistons

A piston starts in the block events phase and finishes 2 ticks later in the block entities phase, out and back
(`piston_basic`). **Push limit 12** (13 will not move; `piston_limit`). Will not move: obsidian, crying obsidian,
bedrock, reinforced deepslate, every block entity tried (chest, trapped chest, barrel, furnace, hopper, jukebox, beacon,
enchanting table, ender chest, lectern, chiseled bookshelf, crafter, sculk sensor, spawner, command block, structure
block, jigsaw, vault, trial spawner), a respawn anchor, a sign, a grindstone and an anvil. Break when pushed: cobweb,
pumpkins, melon, flowers, dust, torches, levers, doors, the dragon egg, carpets, lanterns, a bell, scaffolding, a
decorated pot, bamboo, sugar cane, cactus, plates, tripwire hooks and a shulker box. Move: note block, observer, glazed
terracotta, end rod, redstone block, a piston, slime and honey, lamp, target, copper bulb, heavy core, composter, sand
(`piston_movers`, `facts.json` `pistons`). A sticky piston on a pulse shorter than 3 gt leaves its block behind
(`piston_short_pulse`). **Quasi-connectivity measured:** a piston powered from the block above its top acts only when a
neighbour changes, and stays out after the power goes until the next neighbour change (`piston_qc`, `order_bud`).
**Sticking measured** (`piston_sticking_air`): slime pulls every touching movable block but honey; honey pulls every touching
movable block but slime; an immovable neighbour is neither pulled nor stops the push; slime and honey on the grass pull
the ground too, which stops the push (`piston_sticking`). No flying machine was built. **Pistons: model it;
quasi-connectivity: later (B913); sticking: later (B913).**

### R9 Doors, trapdoors and fence gates

Open and shut in the same tick as the signal; iron doors and trapdoors ignore a hand; a double door opens both halves
(`doors`, `double_door`). A fence gate opened by hand faces away from the player (place and turn sensitive: the player's
side). **Model it.**

### R10 Lamps and the copper bulb

A lamp lights at once and goes out 4 gt after the signal goes (`lamp_and_bulb`). A copper bulb toggles `lit` on a rising
edge and keeps it (`toggle`, `xor_switch`). **Model it.**

### R11 Buttons and plates

Stone and polished blackstone buttons 20 gt, wooden buttons (oak, bamboo) 30 gt; an arrow holds a wooden button down
until it is gone, then it releases 1 tick later (`buttons`). Stone plates: players and mobs (armour stands too), not items
or arrows; wooden plates: every entity; light weighted: min(entities, 15); heavy weighted: min(ceil(entities / 10), 15)
(`plates_*`, `plates_weighted_count` with 1 to 151 items). Stone and wooden plates recheck every 20 gt and rise at the first check after the last
thing leaves; weighted plates recheck every 10 gt (in these cases they followed the count within one tick of an entity
leaving). **Model it** (entities as Try it's player and mobs; items and arrows: say it).

### R12 Other sources

Lever and redstone block: 15 at once. Target block: 15 at the centre, 6 at 0.3 from it, 1 at 0.47, for 20 gt (the rule
between the points: say it). Daylight detector: 10 at time 1000, 15 at 6000, inverted 11 at 18000; it updates only when
the game time is a multiple of 20 (place-sensitive in a trace by the absolute time). Trapped chest: on while a player has
it open, rechecked every 5 gt. Tripwire and hooks: both hooks power in the same tick as an entity enters and go off when it has left (the
string rechecks every 10 gt; the stand-in's teleport away turned them off in the same tick); breaking the string detaches the
hooks. Lightning rod: 15 for 8 gt (`sources`, `tripwire`). **Model it**
(lightning rod: say it).

### R13 Note blocks

A rising edge plays in the block events phase; the instrument comes from the block below (gold: bell) and a head above
(zombie); `note` steps by one on each use (`note_blocks`, `doorbell`). What the client hears is an in-game check. **Model it.**

### R14 Hoppers

A hopper moves one item every 8 gt, pulls from the container above, pushes where it faces, and is locked while powered
(`hopper_line`, `hopper_pull_item`, `item_sorter`). A comparator reading the chest it fills steps up as R6's rule says
(`hopper_meter`). **Model it.**

### R15 Droppers and dispensers

Fire on a rising edge after 4 gt; a dropper puts one item into the container it faces; a dispenser shoots an arrow
(`droppers`, `dropper_and_dispenser`). **Model it** (the dropper into a container, the dispenser's arrow); every other
dispenser behaviour: say it.

### R16 Everything else that takes a signal

Rails: a powered rail line powers together from a lever (9 rails), a detector rail powers for 20 gt with a minecart on
it. Crafter: crafts 4 gt after a rising edge (`crafting` for 5 gt). Bell: rings (no state change). TNT: primed by a
signal in the same tick, explodes 80 ticks later. Sculk sensor: active 30 gt at power 14 from a note block, then 10 gt
cooldown (`others`, `tnt`, `sources`). **Say it** for all of them (rails, crafter, bell, TNT, sculk sensors; TNT only
because exploding builds are out of the showroom).

### R17 Clocks and loops

Comparator subtract clock: period 4 gt (15 and 2 by turns); observer clock: period 6 gt; a repeater loop of four delay-2
repeaters with a 4 gt pulse: period 16 gt (`clock_comparator`, `clock_observer`, `clock_repeater_loop`). A loop that
changes every tick runs for ever; only torches burn out (R4). **Model it.**

### R18 Project blocks (runtime 1.5.18)

`msm:redstone` `emit: 7`: a weak signal of 7 on all six sides (a lamp beside and above lights; dust beside gets 7; dust
beyond a stone block beside gets 0, so it is not strong power). `on_powered` and `on_unpowered` fire in the same tick as
the neighbour change: with the lever beside, the lamp beside lights in the same tick and the event's gold block appears in
that tick; on off, the event's iron block appears at once while the lamp goes out 4 gt later; through a delay-2 repeater
both follow 4 gt later together. A machine with power `redstone` is `lit` in the same tick the lever turns on and stops at
once when it turns off. A 3-row project container reads by R6's rule (64 stone gives 1, 16 ender pearls give 1)
(`r18_*`). Same on both targets. **Model it.**

### R19 Command blocks on a travelling signal

An impulse block at the end of dust runs in the same tick as the lever; behind a comparator in tick 2 and behind a
delay-2 repeater in tick 4 (each one tick after the part turns on); a repeating block runs every tick while powered; a chain runs with its impulse (`command_blocks`).
K29's order holds (they run in the scheduled ticks). **Model it** (B902 drops "only the blocks right beside").

### R20 Facts

`facts.json`: per target, the parts by family with their block ids and block state properties from the game's data
reports (`--reports` `blocks.json`), every delay and duration above, priorities, the push limit and the lists of blocks
that move, break or will not move, the comparator's rule with its measured counts and the other blocks it reads, plate
rules, the tick phases and `updateOrder: "tick_state"` (the engine compares per tick, F2). **Differences 26.3 and 26.4:**
the jukebox gains `playlist_mode` on 26.4; a honey block holds redstone parts on 26.4 only. No other redstone property,
delay or trace differs (`results/server-*.json` `same_on_both_targets`; the other mismatches are items, the jukebox's
property and game time).

### R21 The showroom's builds

| Contraption | Works (26.3 / 26.4) | Trace ticks | Place or turn sensitive | Keep or drop |
| --- | --- | --- | --- | --- |
| lever_and_lamp | yes / yes | 23 | no | keep |
| wire_strength | yes / yes | 0 | no | keep |
| button_iron_door | yes / yes | 19 | no | keep |
| pressure_plate_door | yes / yes | 20 | no | keep |
| torch_inverter | yes / yes | 21 | no | keep |
| repeater_delay_line | yes / yes | 63 | no | keep |
| observer_clock | yes / yes (trace read) | 59 | no | keep |
| comparator_clock | yes / yes (trace read) | 65 | no | keep |
| pulse_lengthener | yes / yes | 39 | no | keep |
| rising_edge | yes / yes | 33 | no | keep |
| and_gate | yes / yes (the lamp at tick 13: two torch delays) | 37 | no | keep |
| or_gate | yes / yes | 33 | no | keep |
| xor_switch | yes / yes (the bulb starts lit: the observers fire once when built) | 63 | no | keep (B905 says the bulb starts lit) |
| memory_latch | yes / yes | 47 | no | keep |
| toggle | yes / yes | 99 | no | keep |
| piston_door_2x2 | yes / yes | 43 | no (intra-tick order only) | keep |
| sticky_piston | yes / yes | 22 | no | keep |
| hopper_meter | yes / yes (trace read) | 205 | no | keep |
| dropper_and_dispenser | yes / yes (trace read) | 40 | no (blocks); the arrow's flight is an entity | keep |
| doorbell | yes / yes (trace read) | 49 | no | keep |
| daylight_lamp | yes / yes | 74 / 71 | yes: by the absolute game time | keep, labelled; the engine uses Try it's clock |
| combination_lock | yes / yes | 33 | no | keep |
| tripwire_arrow_trap | yes / yes (trace read) | 60 | the string pieces only (the hooks and the dispenser agree) | keep; compare hooks and dispenser |
| start_button | yes / yes (trace read) | 59 | no | keep |
| item_sorter | yes / yes (6 iron down, 6 cobblestone on) | 82 | no | keep (go) |
| flying machine | not built | - | - | drop (sticking is "later"); the sticky piston teaches pushing |

"Trace read": the build has no expectations in the case file; its trace was read and does what its sentence says.

### R22 Place and turn

Every redstone case gave the same tick-level block trace at both places and in all four turns, except: item entities
(drops from pistons, droppers, an explosion), the daylight detector (absolute game time), a fence gate opened by hand (the
player's side), and which tripwire string pieces show `powered` (the entity's box; the hooks' outputs agree). These are
the cases F2 labels or compares without the sensitive part.

### R23 Cost

The prototype (`spike-src/prototype/engine.ts`: dust settled at once, torches, repeaters, levers, lamps, a sorted queue
by time, priority and order, waking only around changes) on Node v22, 4 CPUs (`bench.ts`):

| Build | Median ms | p95 ms | Max ms |
| --- | --- | --- | --- |
| F11 stress (48 by 48 dust, switched every 10 ticks), every tick | 0.0002 | 0.106 | 1.59 |
| F11 stress, the switching ticks only | 0.085 | - | 0.39 (least 0.011) |
| showroom wire, delay line, torch clock | 0.0001 to 0.0002 | - | 0.18 |

**Bars for B902:** keep F11's (at most 0.2 ms median a showroom contraption, at most 2 ms median for the stress build) and
add one: **the stress build's switching ticks at most 1 ms median**, since the median of all ticks hides them (the
prototype's is 0.085 ms; the full engine does more per change).

### R24 Drawing

From the client jars' block states (the same on both targets for every redstone block): the models give a lit lamp
(`redstone_lamp_on`), a torch on and off, a pressed button, plates down, a lever, a repeater by delay, lock and power, a
comparator by mode and power, an observer on, a piston base extended and its head, a copper bulb, a lightning rod on,
powered rails, doors open and crafters triggered. The app must draw itself: **dust's colour by strength** (one model,
`tintindex 0`, coloured by the client), **a moving piston** (`moving_piston` has no model: the head and the pushed blocks
are drawn moving between from and to), a target's, daylight detector's, note block's and trapped chest's state (no model
change), and a sculk sensor's phase beyond its two models.

## The parts table

| Part | Model / say / leave out | Why |
| --- | --- | --- |
| Dust, torches, repeaters, comparators (with every R6 reading measured), observers, lamps, copper bulbs, levers, redstone blocks | model | measured exactly; place and turn insensitive |
| Buttons, plates (players and mobs), tripwire hooks, trapped chests | model | measured; entities from Try it's player and mobs |
| Items or arrows on plates and buttons | say | item physics differ by place (R22) |
| Pistons (push, limit, will not move, break, short pulse) | model | measured, insensitive at tick level |
| Quasi-connectivity, slime and honey sticking, flying machines | later (B913) | measured, but each needs the update rules of pistons beyond F11's first batch |
| Doors, trapdoors, fence gates, note blocks, hoppers, droppers, a dispenser's arrow | model | measured |
| Daylight detector | model (by Try it's clock) | game-time sensitive |
| Target block, lightning rod | say | projectile distance rule and lightning |
| Rails, crafter, bell, TNT, sculk sensors, other dispenser behaviours | say | outside the showroom; entities or vibrations |
| Torch burnout | say | the window is not measured |
| Project blocks (`emit`, `on_powered`, machines, containers) | model | R18 |
| Command blocks on a signal | model | R19 |
| Item frames, shelves read by a comparator | leave out (verify at implementation) | not measured |

**Go, later or no-go:** quasi-connectivity **later** (B913); sticking **later** (B913); the item sorter **go** (works on
both targets, insensitive, built from modelled parts); imitating the update order **no-go** (not needed: R3).

## Limits (RL1 onward, for ADR 0138)

- **RL1** Item and arrow entities (drops, flight, items on plates) are not tick-exact across places and turns; traces
  compare blocks, and the engine says items in plain words.
- **RL2** The daylight detector updates on game time divisible by 20; its traces depend on the absolute time.
- **RL3** A fence gate opened by hand faces away from the player.
- **RL4** Which tripwire string pieces show `powered` depends on the entity's box; the hooks' outputs do not.
- **RL5** The order of changes inside one tick is not part of the trace; the engine follows one fixed order (F2).
- **RL6** Quasi-connectivity and slime or honey sticking are measured but left to B913; no flying machine was built.
- **RL7** Repeater and comparator priorities were seen (-1 to -3, 0 or -1) but not assigned to cases; no kept case
  depends on them (verify at implementation).
- **RL8** Torch burnout: 8 changes then off, the window not measured.
- **RL9** Not measured: the fluid tick phase, an item frame or a shelf read by a comparator, the target block's rule
  between its measured points, a full list of conductors from block data, every change an observer sees.
- **RL10** Honey holds redstone parts on 26.4 only.
- **RL11** R18 was measured on runtime 1.5.18 through a hand-made content jar, not a GameTest; B909's parity adds the
  GameTest.
- **RL12** Sounds, particles and what a player sees on the client are in-game checks.
- **RL13** Observers fire once when built, so a build placed at once can start in a state the steps did not cause (the
  XOR bulb starts lit).

## What this changes in batch 4's briefs

- **B901:** `TargetFacts.redstone` takes `facts.json` as is: `phases` (R1, eleven names), `updateOrder: "tick_state"`,
  `timing`, `priorities`, `torchBurnout`, `dust`, `strongPower`, `buttons`, `pistons` (with `moves`, `breaks`,
  `willNotMove`, `sticky`), `quasiConnectivity`, `comparator` (`fillRule`, `fillMeasured`, `otherBlocks`,
  `copperGolemStatue`, `notRead`), `plates`, `target`, `daylightDetector`, `parts` (34 families), `honeySupports`
  (`true` on 26.4 only). The jukebox's `playlist_mode` is the only property difference.
- **B902:** implement R1's list; the off delays are scheduled ticks, dust is settled in the same tick; compare traces per
  tick (no intra-tick order); command blocks run in the scheduled ticks (drop "only the blocks right beside"); project
  blocks as R18 (weak `emit` on six sides, events in the same tick); add the switching-tick bar (R23). Pistons without
  quasi-connectivity or sticking.
- **B903:** nothing from this spike.
- **B904:** dust's colour by strength and the moving piston are the app's own drawing (R24); say lines for items on plates,
  target blocks, lightning rods, rails, crafters, bells, TNT and sculk sensors.
- **B905:** 25 builds in `results/builds/` (24 of the plan's plus the item sorter); the flying machine dropped; XOR's
  sentence says the bulb starts lit (or the build sets it unlit after placing); the AND gate's lamp lights at tick 13;
  the daylight lamp labelled as following the clock.
- **B906:** **Run its redstone** settles a build the way the game does after placing (observers fire once; R7, RL13).
- **B907:** labels: "Works differently by place in Minecraft" is needed only for the daylight lamp (game time) and the
  tripwire string pieces; nothing else.
- **B908:** **How it starts** may use any modelled source; the clock every n seconds uses the comparator or repeater
  clock (R17 periods).
- **B909:** replay the kept traces on both versions; compare blocks only (RL1), the tripwire's hooks and dispenser only
  (RL4), the daylight lamp at a fixed time phase (RL2); add R18's four readings as a GameTest.
- **B910, B911:** nothing changes (the guide uses R21's sentences).
- **B912:** copy R1 to R24's answers and RL1 to RL13 into ADR 0138; B913 (reserve) takes quasi-connectivity and sticking.

## Files

- `spike-src/mod/` the tracer (Fabric mod, Mixins on `Level`, `ServerLevel`, `MinecraftServer`, the function manager,
  level ticks, comparators and command blocks), `build_mod.sh`, `run.py` (the server), `cases.py` (the cases;
  `python3 cases.py out.json [group or case ...]`, R18 only when asked), `analyse.py` (traces and comparisons),
  `collect.py` (this folder's results and `facts.json`), `r18/` (the project blocks' content jar), `prototype/` (R23).
- Re-running: `B900_SCRATCH`, `B880_CACHE` (B880's Loom cache), `B880_LIBS` and `B900_BUILD` set; `build_mod.sh`, then
  `python3 run.py <26.3|26.4> cases.json out/<target>`, then `B900_CASES=cases.json python3 analyse.py out/<target> res
  <target>` and `python3 collect.py cases.json <reports> <this folder> res`.
