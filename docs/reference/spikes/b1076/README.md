# B1076: what the game does, measured (redstone part 2)

Redstone part 2, wave R0 (`PLAN-redstone-2.md` section 5, folded into ADR 0138 "Part 2" and deleted at its close B1088; questions R25 to R40). Measured on
2026-12-08 on **26.3** and **26.4-snapshot-7**. Behaviour by observation only: no Mojang code was read; Mojang names
appear in the throwaway Java only. Every answer below is **measured** on both targets unless it says otherwise.

## What was run

- **B900's tracer**, copied into `spike-src/` (`mod/`, `build_mod.sh`, `run.py`, `analyse.py`) with B1076's additions:
  the registry sweep (`mod/b900/B1076Sweep.java`, the console command `b900 sweep <file>`), item frames as a step
  (`frame`, the parity fixture's step), and fluid ticks in the scheduled-tick record (`LevelTicksMixin`). It runs on
  production Fabric dedicated servers (Fabric Loader 0.20.1, Fabric API 0.165.2+26.3 and 0.165.4+26.4, the server jars
  in the Loom cache), JDK 25.0.5, built with `javac` alone. Same world as B900: flat, random ticks off, time stopped,
  clear, peaceful; the stand-in player "Pat".
- **The cases** (`spike-src/cases.py`, 50 cases, 388 runs a target): every case at two places ((8, 4, 8) and
  (-1013, 4, 523)) and in four turns, except `frames_template` and `command_lever` (turn 0 and 90 only at both places:
  a structure template and a `setblock` state are not turned with the run). A case whose tick-level block trace differs
  between its runs is **place-sensitive**. All 388 runs took about three minutes a target.
- **The traces** (`spike-src/results.py`) are written in `expectations.json`'s format from the first run; the cases in
  the parity fixture's case format 1 (group `B1076`, plus `subject`, `meta`, `variants` and `measured`).
  **Deviation:** the traces were recorded by the tracer, not through `RedstoneParityTest`'s record path; B1086
  re-records them on the parity server (see "What this changes in each brief").
- **The registry sweep** (R30) ran in the tracer on the same servers, not on a GameTest server (deviation): every block
  of `BuiltInRegistries.BLOCK` in its default state, one at a time, three ways (below).

## Files

| File | What it holds |
| --- | --- |
| `spike-src/` | The tracer with B1076's additions, `cases.py`, `run.py` (`run.py <version> sweep:<out.json> <log> [extra mod jars]` runs the sweep), `analyse.py`, `results.py` (cases and traces), `sweep_post.py` (the sweep), `contraptions.py` (R32), `r18-types/` (the 43 block type definitions added to the fixture's content jar under `msm/b1076/block/`). Throwaway. |
| `results/<target>/cases-<subject>.json` | The cases, subjects `qc`, `sticking`, `attached`, `frames`, `fluids`, `things`, `vibrations`, `contraptions`, and two more the brief did not name: `timing` (R33, R34) and `commands` (R39). Each case carries `measured`: runs, runs with the same block trace, `placeSensitive`. |
| `results/<target>/traces-<subject>.json` | Each case's block trace (expectations format: positions from the case's origin, ids without `minecraft:`, properties sorted, from the build at tick -20; `end` is the last tick with a change). |
| `results/<target>/push-sweep.json` | R30: every block id with `push`, `pull` and `slimePull` as `moves`, `breaks` or `stays`, the counts, the `pops`, and the exception lists for D16. |
| `results/<target>/push-sweep-project.json` | R30: the project blocks (the R18 jar and the 43 block types) with the runtime loaded. |
| `results/contraptions.json` | R32: the four contraptions in the library's contraption shape. |

## Answers

| Question | Verdict | Evidence |
| --- | --- | --- |
| R25 quasi-connectivity of pistons | **go** | `cases-qc.json` `qc_sources`, `qc_wakes` |
| R26 droppers, dispensers, the crafter | **go with a change**: droppers and dispensers have it, the crafter does not | `qc_others` |
| R27 sticking | **go** | `stick_faces`, `stick_pairs`, `stick_kinds`, `stick_ground`; `push-sweep.json` |
| R28 the push limit with sticking | **go** | `limit_column`, `limit_mixed`, `limit_in_the_way` |
| R29 pistons in structures, structures meeting | **go with a change** (two rules below) | `pistons_in_structure`, `structures_meet` |
| R30 the registry sweep | **go** on both targets (count = registry); the 43 project block types match vanilla | `push-sweep.json`, `push-sweep-project.json` |
| R31 attached parts | **go with a change** (signs, carpets and honey) | `attached_stone`, `attached_slime`, `attached_honey` |
| R32 the four contraptions | **go** (flying machine design a) | `contraptions.json`, `cases-contraptions.json` |
| R33 torch burnout | **go with a change** (the recovery words of B900 were wrong) | `cases-timing.json` `burnout_window`, `burnout_recovery` |
| R34 priorities | **go**: a case found where they change the trace | `priority_race` |
| R35 item frames | **go**: a template's frame is not read until an update | `cases-frames.json` |
| R36 water and lava (D12) | **go** | `cases-fluids.json` |
| R37 things (D13) | **go** for items, arrows, the mob's body, the minecart, the lightning bolt and the TNT fuse; **no-go** for the blocks TNT breaks and a mob's drops (random) | `cases-things.json` |
| R38 vibrations (D14) | **go with a change**: the rule plays; the sculk rows of `comparator_reads` and `piston_movers` are heard from the stand-in player, not from blocks | `cases-vibrations.json` |
| R39 a part set by a command | **go** | `cases-commands.json` `command_lever` |
| R40 differences between the targets | Honey holds parts on 26.4 only; the 25 new blocks of 26.4; nothing else | below |

Ticks below count from the case's first step (tick 0) as the parity fixture does; "a wake" is a neighbour update that
reaches the part.

### R25 Quasi-connectivity of pistons

Lanes in `qc_sources` (a piston facing east, the source made at 0, a stone placed beside the piston at 20, the source
taken away at 40, the stone broken at 60):

| Source | Result |
| --- | --- |
| A redstone block two above the piston | QC: nothing at 0, extends at 20 (the wake), retracts at 60 (the next wake), not at 40 |
| A redstone block above and behind (beside the space above) | QC, the same |
| A wall lever beside the space above | QC, the same |
| The block two above strongly powered (a lever on it) | QC, the same |
| The block two above with dust on it (weak power) | QC, the same |
| A sticky piston with a redstone block two above | QC, the same |
| A piston facing up, a redstone block beside its front block | QC: extends at the wake at 20; retracts at 40 at once (the head passes the update to its base) |
| Dust pointing into the space above | Extends at 0 at once and retracts at 40 (the dust's own update reaches the piston) |
| A repeater into the space above | Extends at 1 (the repeater turns on at 1), retracts at 41 |
| A redstone torch placed beside the space above | Extends at 0, retracts at 40 |
| A redstone block three above (control) | Nothing |
| A redstone block right above (control, direct power) | Extends at 0, retracts at 40 |

What wakes a QC-powered piston (`qc_wakes`, a redstone block two above at 0, gone at 40): a block placed or broken
beside the piston, a block placed or broken **in** the space above, dust beside the piston changing strength, and a
note block beside it played, all wake it in the same tick. A block placed or broken beside the block above (not beside
the piston), an observer beside it firing with its output elsewhere, a lamp beside it lighting and a block placed
diagonally do **not**. Delay: the piston starts in the tick of the wake (block events phase) and finishes two ticks
later, the same as when directly powered; retracting the same way.

### R26 Droppers, dispensers, the crafter

`qc_others` (a redstone block two above at 0, a stone beside at 20, the power gone at 40, the stone broken at 60 and
placed at 80): the **dropper** and the **dispenser** have QC: `triggered=true` at the wake at 20, the dropper moves an
item into the chest beside it 4 ticks later (23 in the trace), `triggered=false` at the wake at 60. The **crafter**,
the lamp, the note block, the hopper and the iron trapdoor do not react; an iron door with the block two above its
upper half does not either.

### R27 Sticking

- Slime and honey carry a stone on every free face, pushed east, up and down, and pull them all back (`stick_faces`).
- Slime does not stick to honey and honey not to slime, in either order; slime chains and honey chains move whole; a
  stone touching the slime moves, a stone touching only that stone does not (`stick_pairs`).
- What a slime block drags from its side (`stick_kinds`): stone, glass, an observer (which fires once after the move),
  a piston, a redstone block, a note block, a lamp, a target, a log and slime. It leaves behind, without stopping the
  push: glazed terracotta (push-only), obsidian, a chest, a furnace, a dropper, a sculk sensor (block entities or
  immovable), cobweb, a pumpkin and leaves (they break when pushed, but are not dragged), and honey.
- A slime or honey block on the ground (`stick_ground`): it sticks to the grass under it, which sticks to the rest of the
  floor, so the push is too big and the piston does not move. On obsidian it moves; pulled back after moving over grass,
  the sticky piston retracts without it (the grass under it would have to come too).

### R28 The push limit with sticking

- A column of slime: 11 and 12 move, 13 do not; a sticky piston holding 12 pulls them back, holding 13 retracts
  without them (`limit_column`).
- Every block of the structure counts: a slime block with two side stones and 9 stones in front (12) moves, with 10 in
  front (13) does not; with one side stone and 10 stones in front of that stone (12) moves, 11 (13) does not
  (`limit_mixed`). A cobweb after 12 counted blocks is broken and does not count.
- In the way (`limit_in_the_way`): obsidian or a chest in front of the slime stops the push; obsidian in front of a
  stone the slime carries stops it too. Obsidian or a chest at the slime's side is left behind and does not stop it;
  obsidian beside a carried stone neither. A cobweb or pumpkin in front breaks; a cobweb at the side stays; a cobweb in
  front of a carried stone breaks.

### R29 Pistons inside a moved structure, structures meeting

- A retracted piston beside the slime is carried; an extended piston beside it is left (it will not move); an
  extended piston in front stops the push (`pistons_in_structure`).
- A carried sticky piston powered after the move extends 2 ticks after the power and retracts the same way; it did
  not fire on arrival (it was not powered).
- **Structures meeting** (`structures_meet`): with a gap of 1, the first piston (by step order) pushes its slime into
  the gap; the other's push is blocked by the moving block and does not retry. When the first pulls back, its slime
  drags the other slime and **the other (retracted) piston with it**, one block. With a gap of 2 both extend and the
  slimes meet; pulled back in the same tick, the first piston's pull takes both slime blocks.
- A structure pushed into a block that is moving there (in the tick it starts, one tick later or two ticks later, when
  it has landed): the piston does not extend, stays powered and unextended, and nothing wakes it.
- None of these is place-sensitive (eight runs alike on both targets).

### R30 The registry sweep

At (150, 4, 150) in the tracer world, one block and one mode at a time (the double blocks' other half and the bed's
head placed with them), read 8 ticks after the trigger from the tracer's block changes:

- **push**: a piston pushes the block (a redstone block placed behind the piston): moves if it reaches the next block,
  breaks if the piston extended without it, stays if the piston did not extend.
- **pull**: an extended sticky piston holding the block retracts.
- **slimePull**: a piston pushes a slime block (on obsidian) with the block beside it (also on obsidian).

| | 26.3 | 26.4 |
| --- | --- | --- |
| Blocks tried (= the vendored `registries.json`) | 1286 of 1286 | 1311 of 1311 |
| push: moves, breaks, stays | 754, 366, 162 | 776, 369, 162 |
| pull: moves, stays | 738, 544 | 760, 547 |
| slimePull: moves, stays | 737, 545 | 759, 548 |
| Not tried | air, cave_air, void_air, soul_fire (not placeable on grass) | the same |

The 1282 blocks both targets share behave the same on both. The 25 new 26.4 blocks: 22 move (calcite, packed ice
brick, snow brick and soulshale sets) and `brittle_ice`, `ice_crystal` and `icicle` break. **Exceptions** (the D16
lists): `notPulled` = the 16 glazed terracottas (push-only); `notSticky` = the same 16 and `honey_block`. A block that
popped off the moved block (a wall button on its face) is counted as `stays` and listed under `pops`.

**Project block types** (`results/<target>/push-sweep-project.json`): the sweep run again with `msm_runtime`
1.5.27 (built from this checkout) and a content jar: the parity fixture's jar (`fixtures/redstone-parity/r18/`: crate,
press, emitter, listener) plus one minimal block of each of the runtime's 43 block types (`spike-src/r18-types/`,
namespace `b1076`; 54 project blocks with the types' own extra blocks). Every vanilla block gave the same result with
the runtime loaded, and a second vanilla run gave the same result as the first. Both targets alike:

| push, pull, slimePull | Project blocks |
| --- | --- |
| moves, moves, moves | block, pillar, horizontal, directional, slab, stairs, wall, fence, fence gate, trapdoor, pane, carpet, chain, rod; the emitter and listener |
| breaks, stays, stays | bed, cake, candle, cocoa, door, dripleaf (and its stem), flower pot (and its potted plant), potted plant, growing plant (head and body), lantern, layers, leaves, pressure plate, scaffolding, sea pickle, torch |
| breaks; pops when the block it stands on moves | berry bush, button, ladder, sapling, tall plant, wall torch, column plant, crop, multiface, stem (and attached stem), vine |
| stays, stays, stays | sign, wall sign, hanging sign, wall hanging sign; the crate (container) and the press (machine) |
| stays; pops when pulled | portal |

Each matches its vanilla counterpart in `push-sweep.json` (a carpet, a trapdoor, a fence gate and a chain move; a
door, leaves and a pressure plate break; signs and containers stay).

### R31 Attached parts

`attached_*`: one lane a part, the carrier pushed east at 0 (and pulled back at 10 for slime and honey).

| Part, place | On stone (piston) | On slime | On honey: 26.3 | On honey: 26.4 |
| --- | --- | --- | --- | --- |
| lever, button: top, side, bottom | drops at 0 | drops at 0 | cannot stand there | drops at 0 |
| lever, button, wall torch, ladder, tripwire hook: front (on the pushed face) | breaks (pushed into) | breaks | cannot stand there | breaks |
| redstone torch: top, side | drops at 0 | drops at 0 | cannot stand there | drops at 0 |
| dust, repeater, comparator, plate, door: top | drops at 0 | drops at 0 | cannot stand there | drops at 0 |
| rail: top | drops at 0 | **moves** with it, and back | cannot stand there | drops at 0 |
| carpet: top | **stays** (it stands on the piston head) | **moves**, and back | **moves**, and back | **moves**, and back |
| ladder, tripwire hook: side | drops at 0 | drops at 0 | cannot stand there | drops at 0 |
| sign: top, side | **stays** (block entity; it stands on the piston head) | stays | stays | stays |
| sign: hanging below | drops at 0 | drops at 0 | drops at 0 | drops at 0 |
| sign: front | **stops the push** | stops the push | stops the push | stops the push |
| lantern: standing | drops at 0 | drops at 0 | cannot stand there | drops at 0 |
| lantern: hanging below | drops at 0 | drops at 0 | drops at 0 | drops at 0 |

"Drops at 0": the part becomes air in the tick the piston starts (the block under it becomes a moving block). A
redstone torch on top of the carrier powers the space above the piston (QC), so its lane pushes through a stone spacer.

### R32 The four contraptions

Built the showroom's way (a smooth stone floor at y -1, steps by `use` only), all eight runs alike on both targets:

- **Flying machine**: four designs started by a note block, plus two built mid-cycle. **a** (two sticky pistons, two
  slime blocks, an observer on top and one watching the note block) and **d** (the observers at the side) fly: one
  block every 10 ticks, towards the side piston B faces (west in the case), carrying the note block, and stop at the
  obsidian wall (a: last change at 99). The observers' firing when built (RL13) makes one push during the settle, so
  the machine rests one step on before tick 0. **b** (a normal piston for A) and **c** (honey) do not fly. **e** and
  **f** (built mid-cycle) start by themselves during the settle (e flies west, f east), which the showroom's fixed
  20-tick settle cannot show. **Kept: a.**
- **Slime door**: the piston pushes two slime blocks and two planks into the doorway at 0 (done at 2), pulls them back
  at 30, pushes again at 60; the obsidian set in the floor under the slime keeps it from sticking to the floor.
- **Twelve and no more**: one lever, two pistons: the row of 12 moves at 0 and back at 30; the row of 13 never moves.
- **Powered from above**: the lever beside the space above at 0 does nothing; playing the note block beside the piston
  at 20 extends it; the lever off at 40 leaves it out; the note block at 60 retracts it.

`results/contraptions.json` holds each one's template blocks (template coordinates: x and z from the case's `lo`, the
floor at y 0), size, parts (draft words), steps (`use` and `wait`), expectations (read from the trace and the same on
both targets) and source.

### R33 Torch burnout

`burnout_window`: the torch's own block switched between a redstone block and stone, for `on` ticks every `period`
ticks, 12 times. The torch turns off one tick after its block is powered. It burns out (stays off) on its 8th turn-off
when the first of those 8 was at most 56 ticks before (periods 4, 6, 7 and 8: offs over 28, 42, 49 and 56 ticks); with
8 offs over 63 ticks (period 9) it never burns out. So the window is more than 56 and less than 63 ticks (`windowTicks`
60 fits; verify at implementation if a case falls between). **Recovery** (`burnout_recovery`): a burnt-out torch with
its block unpowered lights again **by itself exactly 160 ticks after the off that burnt it out** (189 for an 8th off at
29), whether or not a neighbour changed in between: blocks placed beside it at +20, +60, +100 and +150 did not light it
earlier. B900's words "lights again on the next neighbour change once the clock is broken" are wrong.

### R34 Priorities

`priority_race`: repeater B (delay 2) and the lock repeater L (delay 1) are due in the same game tick (5).

- L faces into B's side (a diode): L is scheduled with priority -3, B (facing a lamp, turning on) with -1. L runs first
  and B ends **locked and unpowered**. The priority changes the trace.
- L is a comparator (facing a diode: -1, the same as B): B, scheduled earlier, runs first and ends powered, then locked.
- B also faces a diode (-3, like L): B, scheduled earlier, runs first: powered, then locked.
- Rule seen: a repeater facing a repeater or comparator -3; a repeater turning on -1 (B900 also saw -2); a comparator
  facing a diode -1, otherwise 0; equal priorities run in the order they were scheduled.

### R35 Item frames

`frames_template`, `frames_turned`: a frame hung by the step (an entity added to the world) is read by the comparator
behind its block **one tick later** (output = rotation + 1 for an item: rotation 3 gives 4). A frame placed with its
block by `place template` is **not** read until a neighbour update reaches the comparator (a stone placed beside it
at 30, output at 31). A template holding the comparator too comes with the comparator's saved state and output (the
lamp lit at once). Turning the frame is read one tick later each time; a comparator in subtract mode with 15 at its
side gives 0.

### R36 Water and lava (D12: go)

- Water placed at 0 spreads one block every 5 ticks (at 4, 9, 14, ... in the tracer's counting), level 1 to 7, reaching
  7 blocks on flat ground (`fluid_spread`). Lava every 30 ticks, levels 2, 4, 6, 3 blocks (`lava_spread`).
- Falling: a column falls one block every 5 ticks as level 8 (falling) and spreads from the bottom (`fluid_fall`).
- Receding: the source removed at 60, all water gone by 94 (`fluid_recede`); lava removed at 150, gone by 239.
- Two sources with a gap of one make a third at the next fluid tick (`fluid_infinite`).
- **The fluid tick phase** (`fluid_phase`): in a game tick with both, scheduled block ticks run first, then fluid
  ticks; both targets.
- Washed away or burnt (`water_parts`, `lava_parts`, the same list for both): dust, a redstone torch, a lever, a
  button, a repeater, a comparator, a carpet, tripwire, a tripwire hook and a flower are replaced by the fluid when it
  reaches them. A rail, a detector rail, a pressure plate, a ladder, a lantern, a sign, a lightning rod, a trapdoor, a
  door, scaffolding, a chain, a sculk sensor and an observer stop it and stay.
- Waterlogged parts (rail, ladder, lantern, sign, lightning rod) are sources: water flows out of them from the build on
  (`fluid_waterlogged`).

### R37 Things (D13)

- Items dropped from 2 above (`things_items`): the stone plate and the wooden button ignore them; the wooden plate and
  both weighted plates are pressed 9 ticks later; plates recheck every 20 ticks and let go 9 ticks after the items are
  killed. The light weighted plate counts entities (1, then 3 when the rest land).
- Arrows (`things_arrows`): a plate pressed 3 ticks later, the wooden button 4, the target 2 (power 15 for 20 ticks);
  the button lets go 4 ticks after the arrow is gone.
- A killed pig on plates (`things_mob`): its body stays 20 ticks; the stone plate lets go at the next recheck after
  it is gone (40); **its drops are random** (`things_mob` is place-sensitive), so the light plate's count and the
  wooden plate's hold differ between runs: no-go for drops, go for the body time.
- A minecart on a detector rail (`things_minecart`): powered while it stands there, off at the kill; a comparator
  reading the empty cart stays 0.
- TNT (`things_tnt`): primed in the tick the lever powers it, explodes 79 ticks later in every run; **which blocks it
  breaks differs between runs** (place-sensitive): go for the fuse, no-go for the crater.
- A lightning bolt on a rod (`things_lightning`): the rod is powered for 8 ticks (dust 15), both times.

### R38 Vibrations (D14: go with a change)

- **Heard** (`vib_events`, a sensor 3 blocks away): a block broken, a block the player places, a lever used, a piston
  moving (one tick later than the rest), a note block played, a door and a trapdoor opening. **Not heard:** a block set
  without an event (the case's `place` step, `setblock`), dust changing, a lamp, a repeater, a dispenser firing; the
  item the dispenser throws is heard when it lands, at a different tick in every run (31 to 41): place-sensitive.
- **Distance** (`vib_distance`): the sensor turns active `distance - 1` ticks after the event (the tracer's counting:
  1 block: the same tick; 8 blocks: 7 later) with power 14, 12, 10, 8, 6, 4, 2, 1 for 1 to 8 blocks
  (`max(1, 15 - floor(distance * 15 / 8))`); 9 blocks is out of range.
- **Wool** (`vib_wool`): a wool block on the line stops it; beside the line it does not; a wall of wool stops it.
- **Cooldown** (`vib_cooldown`): active 30 ticks, cooldown 10, then it hears again; changes during those 40 ticks are
  lost (a stone broken every 4 ticks is heard at 22, 66 and 110).
- **The calibrated sensor** (`vib_calibrated`): active 10 ticks, cooldown 10, range 16 (power 13 at 3 blocks). Its
  input is read from its back only: with 12 at the back it hears a block broken (12) and not a block placed (13); with
  13 the opposite; with 15 only a frequency-15 event (the stand-in player teleporting for a step, far away). Input at
  its sides is ignored.
- **`comparator_reads` and `piston_movers`**: their sensors turn active during the settle with power 2 (calibrated,
  about 14 blocks) and 4 (about 6 blocks) from events at the build tick that are not block changes in the trace; the
  frequency-15 finding above says the stand-in player's teleport is heard. The engine cannot play those two rows from
  blocks; they stay named (or B1086 moves those sensors where the player's teleports do not reach).
- `vib_events`' observer-over-a-lamp lane fired at different ticks in every run with the sensor silent:
  place-sensitive, cause not found.

### R39 A part set by a command

`command_lever`: `setblock` and `fill` of a powered wall lever update the lever's own neighbours (the dust beside it
turns 15, the lamp beside that lights at once) but **not** the neighbours of the block it is attached to: the lamp
behind that block and the torch on it change only at the next update that reaches them (a stone placed beside at 20,
above at 30). Used by the player, everything changes at 0 and 1. `setblock` back to unpowered: the same, the other way.
`setblock` of a redstone block updates its neighbours (the lamp lights at 0); `setblock` of a powered repeater updates
the block in front (the torch on it turns off at 1), then the repeater turns off at 3 with no input.

### R40 Differences between the targets

Every case's first-run block trace is the same on 26.3 and 26.4 except:

- **Honey holds parts on 26.4 only**: on 26.3 a lever, button, torch, dust, repeater, comparator, plate, door, ladder,
  tripwire hook, rail and standing lantern cannot stand on honey (they drop when built); on 26.4 they stand and drop
  when it moves (R20's known difference, now measured part by part).
- The 25 blocks new in 26.4 (R30).
- `things_tnt`, `things_mob`'s drops and `vib_events`' dispenser and observer lanes differ between any two runs, on
  either target (random), so their first runs differ between the targets too.

## Drafted additions to `RedstoneFacts` (D16)

The same values on both targets unless marked. Ids without `minecraft:`.

```ts
pistons: {
  sticking: {
    blocks: ['slime_block', 'honey_block'],
    notTogether: [['slime_block', 'honey_block']],
    immovableNeighbourStopsPush: false,   // left behind when it only touches the side (R27, R28)
    immovableInTheWayStopsPush: true,
    pullsGroundBelow: true,               // a slime or honey block on grass holds the whole floor: no push (R27)
    structureCountsTowardLimit: true,     // 12 move, 13 do not, counted over the structure (R28)
    breakingBlocksCount: false,           // a cobweb after 12 counted blocks breaks (R28)
    blockedByMovingBlockRetries: false,   // R29
  },
  sweep: {                                // push-sweep.json `exceptions`
    tried: 1286,                          // 26.4: 1311
    breaks: [/* 366 ids; 26.4: 369 */],
    stays: [/* 162 ids */],
    notPulled: [/* the 16 glazed terracottas */],
    notSticky: [/* the 16 glazed terracottas, 'honey_block' */],
  },
},
quasiConnectivity: {
  measured: true,
  pistonsPoweredFromAbove: true,
  actsOnlyOnANeighbourUpdate: true,
  parts: ['piston', 'sticky_piston', 'dropper', 'dispenser'],      // not 'crafter' (R26)
  wokenBy: ['block_placed_or_broken_beside', 'block_placed_or_broken_above', 'dust_beside_changes', 'note_block_beside_played'],
  notWokenBy: ['block_beside_the_block_above', 'observer_beside_firing_elsewhere', 'lamp_beside', 'diagonal_block'],
  pistonHeadPassesUpdates: true,       // an upward piston's head (R25)
},
attached: {                            // by part family and face: 'drops' (at tick 0) | 'moves' | 'stays' | 'stops_push'
  onMovedBlock: { lever: { top: 'drops', side: 'drops', bottom: 'drops', front: 'breaks' }, /* button, redstone_torch,
    dust, repeater, comparator, plate, door, ladder, tripwire_hook, lantern as R31 */ carpet: { top: 'stays' },
    sign: { top: 'stays', side: 'stays', bottom: 'drops', front: 'stops_push' } },
  onSlime: { /* as onMovedBlock, but */ rail: { top: 'moves' }, carpet: { top: 'moves' } },
  honeyHoldsParts: false,              // 26.4: true
},
torchBurnout: { offsBeforeBurnout: 8, windowTicks: 60, relightCheckAfter: 160,
  recovery: 'lights again by itself 160 ticks after burning out, if its block is unpowered; neighbour changes do not' },
priorities: { repeater: [-3, -2, -1], comparator: [-1, 0], /* repeater facing a diode -3, turning on -1;
  comparator facing a diode -1; equal ones in scheduled order */ },
fluidFlow: { water: { delay: 5, levels: 7, fallsAs: 8 }, lava: { delay: 30, levelStep: 2, reach: 3 },
  phase: 'fluid_ticks', after: 'block_ticks', infiniteWater: true,
  washesAway: ['redstone_wire', 'redstone_torch', 'lever', 'button', 'repeater', 'comparator', 'carpet', 'tripwire',
    'tripwire_hook', 'flower'],
  stops: ['rail', 'detector_rail', 'pressure_plate', 'ladder', 'lantern', 'sign', 'lightning_rod', 'trapdoor', 'door',
    'scaffolding', 'iron_chain', 'sculk_sensor', 'observer'] },
things: { itemFallFrom2Ticks: 9, arrowToPlateTicks: 3, arrowToButtonTicks: 4, arrowToTargetTicks: 2, targetArrowTicks: 20,
  plateRecheckTicks: 20, buttonArrowRecheckTicks: 30, mobBodyTicks: 20, tntFuseTicks: 79, lightningRodTicks: 8,
  itemsPress: ['oak_pressure_plate', 'light_weighted_pressure_plate', 'heavy_weighted_pressure_plate'] },
vibrations: { range: 8, calibratedRange: 16, delay: 'distance - 1 (tracer ticks)', power: 'max(1, 15 - floor(d * 15 / range))',
  activeTicks: 30, calibratedActiveTicks: 10, cooldownTicks: 10, woolOnLineBlocks: true,
  heard: ['block_destroy', 'block_place_by_player', 'lever', 'piston', 'note_block', 'door', 'trapdoor'],
  notHeard: ['set_without_event', 'dust', 'lamp', 'repeater', 'dispenser'], calibratedInputFrom: 'back' },
```

The full lists are in `results/<target>/push-sweep.json`. The tick numbers are as the tracer counts them (the parity
fixture's counting, as B909 reconciled it).

## What this changes in each brief

- **B1079 (engine core):** QC as R25 (the wake list, the upward piston's head passing updates); sticking and the limit
  as R27 to R29, including "blocked by a moving block, no retry" and a pull dragging a retracted piston; parts dropping
  at tick 0 by R31's table, signs staying and a front sign stopping the push; honey's parts behind `honeyHoldsParts`.
  The torch burnout recovery is the 160-tick self-relight (R33), not a neighbour change; the priorities rule of R34 (a
  repeater facing a diode -3) is needed: `priority_race` lane 0 depends on it.
- **B1080 (frames):** a frame from `place template` is not read until an update (R35); a stepped frame is read one tick
  later; output rotation + 1.
- **B1081 (contraptions):** take `results/contraptions.json`; the flying machine is design a, started by `use` on the
  note block, with the settle's one push (RL13) part of its expectations; no `place` step is needed.
- **B1082 (fluids):** D12 is a go; delays, levels, the phase after block ticks, the wash list and waterlogged sources as
  R36.
- **B1083 (facts):** the drafted additions above, the sweep from `push-sweep.json`; correct `torchBurnout.recovery`
  and `priorities.note`; `honeyHoldsParts` per target.
- **B1084 (things, vibrations):** D13 a go for items, arrows, the body time, the minecart, the fuse and the lightning
  rod; TNT's crater and a mob's drops stay "Only in Minecraft". D14 a go with the rule of R38; the two settle-time sculk
  rows stay named with the cause "heard from the stand-in player".
- **B1085 (live views):** words for QC ("Powered from the block above it"), honey on 26.3, the sign that stops a push.
- **B1086 (parity on the game):** re-record these cases through `RedstoneParityTest` (it supports every step used:
  `use`, `place`, `break`, `cmd`, `items`, `frame`); the push sweep GameTest should count pops as stays, skip air and
  `soul_fire` (or place it on soul soil), and can take `push-sweep-project.json` for the project block types.

## Not measured

- The flying machine's last ticks against the area's edge (RL14) are the engine's, not the game's.
- Vibrations from entities (other than the stand-in player's teleport) and from items landing.
