# Redstone parity fixture

Plan brief B909 (ADR 0138 D2), grown by B1086 (ADR 0138 Part 2) and B1186 (Part 3). The redstone
builds of the B900 spike, three cases the spike did not measure (RL9), the B1076 spike's kept
cases, nine cases of frames by hand and vibrations (B1186) and the Redstone showroom's 29
contraptions, with what the real game does with each of them, tick by tick, on both targets. The same file is played on the real server by a GameTest and through MSM's signal engine
(`@msm/sim`) by a unit test, so the preview's redstone is checked against the game on every CI run.
A second GameTest pushes, pulls and slime-pulls every block of the registry and checks the targets'
push sweep (`pistons.sweep`, below).

## What is here

| File | What it holds |
| --- | --- |
| `builds/cases.json` | 134 cases: the B900 spike's 86 (`spike-src/cases.py`, through B902's copy in `packages/sim/test/fixtures/redstone-spike-cases.json`, without its traces), the four R18 cases of project blocks among them; the three RL9 cases (group `RL9`); and 45 of the B1076 spike's cases (`docs/reference/spikes/b1076/results/mc-26.3/cases-<subject>.json`, the subject as the group): every case of its ten subjects but the flying machine designs b to f, with the random lanes cut (`things_mob`'s two weighted plate lanes, `vib_events`' dispenser and observer lanes, and `things_tnt` ended at its explosion, tick 79, and compared at the TNT and the dust beside it); and B1186's nine (group `B1186`, ADR 0138 D24 as amended, below). 143 cases in all. |
| `builds/contraptions.json` | The showroom's 29 contraptions (`@msm/plugin-library` `redstone/`, B905, B1081, B1092), built from each example's own template for target 26.3 in the template's order, its containers filled by setup lines, its steps from the showroom entry. |
| `r18/` | Project blocks in the runtime's definition format. Namespace `b900`: the R18 cases' emitter, listener, crate, press and the press recipe, copied from the B900 spike (`docs/reference/spikes/b900/spike-src/r18/`). Namespace `b1076`: one block of each runtime block type (`t_<type>`, 43), copied from the B1076 spike (`spike-src/r18-types/`) for the push sweep, with three references to the spike's own test namespace taken out (a pressure plate's waxing and weathering, a trapdoor's set sounds, a sapling's trees, now `minecraft:oak` and `minecraft:mega_spruce`). The parity build packs them into a fixture jar beside `msm_runtime`. |
| `builds/dispense.json` | B1214's four cases of dispense behaviours (group `B1214`, ADR 0149 D4, below), played only on a target whose game has them. |
| `targets/<target id>/` | Content only that version's game loads, packed into the fixture jar beside `r18/` for that version alone: for `mc-26.4` the B1214 project items (namespace `b1214`), one a first-level dispense type, the block `b1214:placed` whose item places it, and the behaviour file `b1214:pack`. |
| `expectations.json` | The game's trace of every case on `mc-26.3` and `mc-26.4`: for each tick from the build (tick -20) to the end, the last state of every block that changed in that tick. Written only by the record run. |
| `make_builds.ts` | Writes `builds/` (`node fixtures/redstone-parity/make_builds.ts` from the repository root). |
| `record.sh` | Rewrites `builds/` and records `expectations.json` on both versions. |
| `write_sweep.ts` | Writes what a target's `pistons.sweep` says a piston does to every block of its registry and to the `r18/` project blocks (`node fixtures/redstone-parity/write_sweep.ts <target id> <out.json>`), for the push sweep. The parity build's `pistonSweepFacts` task runs it into its build folder; never committed. |

### The case format

The spike's, unchanged (format 1): `build` (positions and block states, placed in order with
every update), `steps` (`at` a tick: `use`, `close`, `place`, `break`, `cmd`, `step_on`,
`step_off`, `items`, `frame`, `probe`; since B1186 also `hang_frame`, `use_frame`, `hit_frame`,
`drop` and `attack`, below), the box `lo`/`hi` that is compared, optional `setup`
lines (`$(x,y,z)` is a position in the world, `$c(...)` its coordinates as integers), `settle`
(ticks between the build and tick 0; 20 by default), `quiet` (ticks without a change that end a
case; 100), `cap` (the last tick; 400) and, for a few cases, `compareOnly`: the blocks compared,
where the rest of the box is random in the game (below).

A trace names blocks without `minecraft:`, properties sorted, `air` for nothing. The build tick
names every block the build placed (also those that dropped at once).

B1186's steps, as the B1184 probe drove the stand-in (R41 to R55):

- `hang_frame`: `pos` a block, `face` its face, `item` `minecraft:item_frame` or
  `minecraft:glow_item_frame`: the stand-in, sneaking, places the frame against that face (it
  hangs in the cell in front, facing away), then holds what it held before.
- `use_frame` and `hit_frame`: `pos` the frame's cell, `facing` its facing; `use_frame` holds
  `hand` (an empty hand when absent) and uses the frame, `hit_frame` hits it; `sneak: true` sneaks.
- `drop`: `pos` a point, `thing` `item` (a stone item, no motion, no pick-up) or `arrow` (moving
  0.1 a tick down, no pick-up).
- `attack`: `pos` a point; the stand-in hits the mob nearest it, or with `kill: true` attacks it
  for 100 (a kill).

## How the game is played

`engine-mod/parity/src/main/java/dev/mcsupermods/parity/RedstoneParityTest.java` (two GameTests:
`redstone_parity_test_plays_vanilla_cases` and `..._plays_project_blocks`). It plays each case
the spike's way: in a place of its own, one row eastwards from x 4096 at y 100 with 48 blocks
between places, on cleared ground (grass over dirt, under the box and one block round it; the
world beyond is air, which the run logs once: "beyond the cleared ground ...: air"), its chunks forced and ticking (every
forced chunk ticking with its entities loaded, as the game asks before it ticks a block entity, a scheduled tick or an
entity there; the run logs the ticks a case waited for that past its tickets), the world
at time 1000, clear weather, no random ticks, peaceful; steps at the start of a server tick,
the snapshot at its end; a stand-in player (Pat, creative, given redstone dust before each case as the spike's
did, or what a case's setup line gives it) uses and places, looking into the face it uses (straight down on a top face) and parked
looking south before each case, never with the random look a new player gets. The build starts when `(game time + settle) % 20 == 19`, so tick 0's
level tick falls on a multiple of 20 (the daylight detector's phase; the signal engine looks on
`now % 20` the same way). Contraptions are placed block by block in their template's order.

- **Check** (CI): every case to its recorded end, compared exactly with `expectations.json`.
- **Record** (`-PupdateRedstoneParity`): every case twice; the first run is written, and the run
  fails naming any case whose two runs differ.

Run it from `engine-mod/` with JDK 25:

```
./gradlew jar -Pmc=26.3                          # the msm_runtime jar the R18 cases need
./gradlew -p parity redstoneParity -Pmc=26.3     # check; -PupdateRedstoneParity to record
bash fixtures/redstone-parity/record.sh          # builds/ and both versions, from the root
```

`-PruntimeJar=<path>` points the task at another runtime jar (CI passes the one it built). A run
takes about two minutes to check and three and a half to record, a version.

## The push sweep

`engine-mod/parity/src/main/java/dev/mcsupermods/parity/PistonSweepParityTest.java` (one GameTest,
`piston_sweep_parity_test_checks_every_block_against_the_facts`, task `pistonSweepParity`), as the
B1076 spike's sweep (R30): every block of the registry, in its default state, is pushed by a piston,
pulled by an extended sticky piston and dragged by a slime block on obsidian, each try in a place
of its own on the spike's short floor (x -4 to 6, z -4 to 4, air beyond), side by side in 36 places
from x -4096, z -4096 at y 100. The block is placed without updates, the piston triggered two ticks
later and the outcome read over the next eight: `moves` (seen where it was moved to, standing or
carried by a moving block), `breaks` (the piston extended and the block is gone) or `stays`; a part
that pops off counts as staying. Air, cave air, void air and soul fire are not tried (`notTried`).
Before each try the place's ring (eight blocks out) is set back to air and the ticks scheduled in it
are cleared, so water a waterlogged block left does not reach the next try. The outcomes are
compared with the file `write_sweep.ts` writes from the target (`vanilla`, and `project` for the
`r18/` blocks through the fixture jar, as `push-sweep-project.json` did); any difference fails and
is named. A slime or honey block moves here only because the grass under it is a short row: on a
longer floor the row is past the push limit and it stays (the facts are this floor's).

```
./gradlew jar -Pmc=26.3
./gradlew -p parity pistonSweepParity -Pmc=26.3   # about 25 s
```

## How the preview is played

`packages/sim/test/redstone-parity.test.ts` plays every case on both built-in targets' facts
through B902's harness (`packages/sim/test/redstone/harness.ts`) and compares the box at the end
of every tick (blocks only, RL1; not the order inside a tick, RL5). Cases the engine does not play
the same are named there with their cause; a new difference fails, and so does a named case that
starts to match.

Since B1186 the harness also: tells the engine each command one at a time (`commandDone`, as Try
it does; Part 2's F12); hands it the target's preview facts, which frames by hand and their check
read; plays the stand-in's hand on frames through Try it's own `hangFrameByHand`,
`useFrameByHand` and `hitFrameByHand`; and gives it **the builds' own game events before tick 0**
(ADR 0138 D22 as replaced, the B1184 probe's R56) through `Vibrations.preTick`: `block_change`
(no source, before the world's tick) for a setup line on a jukebox or a chiseled bookshelf, nothing
for one on a chest, crafter, decorated pot, furnace, brewing stand, lectern or command block, and
`block_destroy` (no source, in the world's tick) for a cactus the build breaks, nothing for a
tripwire hook; any other setup line or broken block in a case with a sensor is not guessed but
makes the case unplayable, so it is named.

## B1186: frames by hand and vibrations (2026-12-10)

Nine cases (group `B1186`), each lasting past what it checks; sensors stand more than 8 blocks
from another lane's events, and a comparator beside a sensor (or behind a frame's block) shows
the reading through the dust it feeds.

| Case | What it checks |
| --- | --- |
| `frames_hand` | A frame and a glow frame hung by hand, filled, turned through all eight steps (with an item, an empty hand, sneaking), emptied by a hit with the rotation kept, an empty hand on an empty frame, filled again, emptied sneaking, taken down, hung again and given a compass (R42, R45): the comparator behind reads rotation + 1 one tick after each action. |
| `frames_hand_heard` | A sensor 4 blocks off hears each hand action 50 ticks apart: hung, filled, turned, emptied, taken down, a glow frame hung (R44). |
| `frames_down` | Frames whose block is broken, set to air (put back at 110), pulled away by a sticky piston, turned to glass, set to air and put back at 95, or pushed away and back at 45 (R43): the comparator follows the block at the change; a frame its block no longer holds falls at its check (100 ticks after hanging), which its sensor hears at 103; glass and a block back before the check keep it. Ends at 140. |
| `vib_piston` | A sticky piston pushing out and pulling back, a sensor nearer its head than its base (R47: both events from the base). |
| `vib_comparator` | A comparator beside a plain sensor, beside a calibrated one and through a stone (R53), a lever on and off. |
| `vib_calibrated_inputs` | Calibrated sensors with back inputs 0, 5 (a comparator reading a chest of eight stacks) and 15 against a lever on and off, the stand-in placing stone, the level breaking it, a frame hung and taken down (R54): input 0 hears all six, input 5 none, input 15 the frame's take-down only. |
| `vib_things` | A stone item and an arrow landing on stone and on white wool (R50, R52): heard on stone, not on wool, arrows too; the arrow's shot out of the sensor's reach. Ends at 58, before the first cooldown ends (RL21). |
| `vib_mob` | A pig with no AI hurt by the stand-in and killed by its attack (R49). Ends at 100, before the death's cooldown ends (its drops are random). |
| `vib_resonance` | An amethyst block beside a sensor resonating to a second sensor out of the lever's reach (R55). |

Every B1186 case recorded the same trace on both versions.

## B1214: dispense behaviours (2026-12-10)

ADR 0149 D4's first-level types on the game, each through a project item whose **When a
dispenser uses it** is that type (B1212's live view is Try it's dispenser). Each lane: a dispenser
(or dropper) facing east holding one item, a floor lever north of it used at tick 0, a comparator
west of it reading its slots into dust (an item leaving or changing shows), and what stands in
front: air, a water source held by stone on three sides, a chest read by a comparator, TNT or an
unlit campfire. `RedstoneParityTest`'s third test, `plays_dispense_behaviours`, plays them on a
game with the item component `dispense_behavior` and says it plays nothing on another.

| Case | Lanes (the parity case behind each type) |
| --- | --- |
| `dispense_project_items` | `drop_item` (`b1214:dropping`), `shoot_projectile` with no spread (`b1214:shooting`), `place_block` (`b1214:placed`), `place_block` then `drop_item` for an item that is no block (`b1214:not_a_block`), `insert_into_container` named by the file `b1214:pack` before a chest and before air (`b1214:packer`) |
| `dispense_fire_and_tnt` | `ignite` before air, TNT and an unlit campfire (`b1214:lighter`), `spawn_tnt` (`b1214:tnt_maker`); ended at tick 30, the lit TNT killed at 29 |
| `dispense_buckets_and_bottles` | `fill_bucket` (`b1214:scoop`) and vanilla's bucket before water; `empty_bucket` then `drop_item` (`b1214:pour`) and vanilla's water bucket before air; `fill_bottle` (`b1214:bottler`) and vanilla's glass bottle before water |
| `dispense_dropper` | the dropper's own behaviour (read from the data, `insert_into_container` then `drop_item`): a project item into a chest and before air, a stone into a chest |

What the game did (the same on every run): the project items drop, place, light (fire as
`fire[age=0,…]` on the floor, TNT primed, the campfire lit), spawn TNT, fill a bucket from the
source (the item becoming a water bucket), fill a bottle (a potion) and go into the chest as their
types say; an item that is no block passes over `place_block` to `drop_item`; one that is no
bucket passes over `empty_bucket` to `drop_item`; a plain project item is **not** shot by
`shoot_projectile` and stays in the dispenser; `insert_into_container` before air does nothing.
The dropper puts the item into the chest, else drops it, as the facts read it from the data.

The preview plays all four cases tick for tick after three changes to `@msm/sim`'s
`redstone/dispense.ts` and `parts/dropper.ts` (B1214): a project block's item reads its setting from
the block's `item` (as the runtime does), `empty_bucket` passes over an item that is no bucket,
`shoot_projectile` with a project item is said (the preview cannot tell a project throwable from
a plain item; the game keeps a plain one), and a lit fire has the game's placed state. Every
first-level type is played; none went back to "said".

## Measured on the 26.4 release (2026-12-10, B1214)

- **Game:** 176 cases on 26.4 (168 vanilla, 4 project blocks, 4 dispense), recorded twice with no
  case differing between the runs, then checked, green; 172 on 26.3, checked, green, and the
  dispense test played nothing there. Against snapshot-7's recording every one of the 172 earlier
  cases kept its trace but the random craters of `tnt` and `things_tnt` outside their
  `compareOnly`, so no redstone, vibration or frame fact went back to measurement. One earlier
  record of the dispense cases differed once at a build tick (comparators powered a tick later in
  the second run) while the fire case's lit TNT was still alive beside the next case's place; the
  TNT is now killed at the end of its case. The dispense test recorded alone twice and two full
  records since showed no difference between runs.
- **Preview:** 335 of 348 runs match tick for tick (166 of 172 on 26.3, 169 of 176 on 26.4); the
  same 13 named.
- **The push sweep:** green on both: 1336 blocks on 26.3 and 1361 on 26.4 (1307 of the registry,
  54 project blocks, 4083 tries), every outcome as `pistons.sweep` says.

## Measured (2026-12-10, B1186)

- **Game:** 172 cases on each version (168 vanilla, 4 project blocks), recorded twice on each with
  no case differing between runs, then checked twice on each, green. Of the 163 earlier cases
  only the random craters of `tnt` and `things_tnt` changed outside their `compareOnly`.
- **Preview:** 331 of 344 runs match tick for tick (166 of 172 on 26.3, 165 of 172 on 26.4); 13
  named. `comparator_reads` now matches on both by the builds' own events (R56). `piston_movers`'
  sensor and oak door match (B1186b: a push breaking a door's lower half breaks both halves), but
  the case differs at tick 0: the vault beside the lever turns active as the stand-in stands by it
  (not run). `vib_piston` matches since B1186b (a sticky piston's pull-back is heard from its base
  only). Every other B1186 case matches on both targets.

## Measured (2026-12-08, B1086)

- **Game:** 163 cases on each version (159 vanilla, 4 project blocks), green on both; recorded
  twice on each with no case differing between runs, and checked once more. The 114 earlier cases
  kept their traces but `tnt`'s, which changed at crater blocks outside its `compareOnly` (random,
  below). Of the B1076 cases, 43 of 45 recorded the spike's own trace on each version (blocks at
  the end of each tick, where both traced); the two that differ stand on this fixture's floor:
  `stick_ground`'s slime and honey blocks on grass pull a grass row of five, which goes, where the
  spike's long ground was past the push limit, and `fluid_waterlogged`'s water heads for the drop
  past the cleared ground instead of spreading every way. The engine plays both as the game does
  here (the harness's `cleared` floor).
- **Preview:** 311 of 326 runs match tick for tick: 156 of 163 on 26.3 and 155 of 163 on 26.4. The
  15 named, with their cause in `packages/sim/test/redstone/not-matched/`: `comparator_reads` and
  `piston_movers` (sensors hearing the stand-in player, R38), `plates_pig` (a drop), `tnt` and
  `things_tnt` (the explosion, R37), `others` (the crafter's look, RL1), on both;
  `redstone_powered_from_above` (the template's note block is a `basedrum`, the game makes it a
  harp on grass: the instrument is said, RL12), on both; and 26.4's `attached_honey` (a rail on
  honey rides the move and drops where it lands, where the facts' outcome drops it at once). The
  B1076 cases alone: 44 of 45 on 26.3, 43 of 45 on 26.4.
- **The push sweep:** green on both: 1336 blocks on 26.3 (1282 of the registry and 54 project
  blocks, 4008 tries, 3.9 s of play) and 1361 on 26.4 (1307 and 54, 4083 tries, 4.1 s), every
  outcome as `pistons.sweep` says; the whole task about 25 s a version.
- **The two versions differ** in five traces: 26.4's jukebox has `playlist_mode`
  (`comparator_reads`, `piston_movers`), parts that drop on 26.3 stay on 26.4
  (`conductors_lever`, `honey_support`), and honey carries a rail on 26.4 (`attached_honey`). The
  engine plays each through its target's facts.

### Random in the game

No recorded case differs between two runs. Three did before they were narrowed: lit TNT's
explosion (`tnt`, compared at its build only; `things_tnt` at its TNT and dust), the point where an arrow hits a target block
(`sources`, compared but for the target lanes), and the tripwire trap's arrow landing on its string
(`compareOnly` at the hooks and dispenser, RL4). An early record also differed in
`comparator_fill` while places shared chunks that were still loading; that was the test's own
layout, fixed by one row of places with a wait for ticking chunks.

The two runs of a record share one server and one stand-in, so they cannot see what changes from
one server to the next. One thing did (2026-12-06, the 1.5.21 release's 26.4 check): a new
player's look is random (`LivingEntity`'s constructor) and `tp` without a rotation keeps it, and a
fence gate opened by someone looking against its facing turns to face the way they look, so
`doors`' oak gate, used through its west face, opened facing west whenever Pat happened to look
west (about one server in four). The test now sets Pat's look for every use; the recorded
traces were right (a player using the west face looks east) and are unchanged.

### What the RL9 cases found (the same on both versions)

- **Item frames:** a comparator reads a frame only through a solid block behind it, and only a
  frame facing the comparator's own way (hung on the far side of that block); a frame in the block
  right behind it, or facing the other way, gives nothing (the spike's `comparator_item_frame`
  frames face away, and the game reads none of them). Rotation 0 to 7 gives 1 to 8; an empty
  frame 0, a frame given an item 1.
- **Shelves:** read from the back only (not the side or the front). One stone in slot 0 gives 1,
  slots 0 and 1 give 3, all three 7; a stack of 64 instead of one stone changes nothing: one bit a
  filled slot, as far as this shows.
- **Fluid ticks:** water placed in a tick first flows four ticks later, like any five-tick
  scheduled tick. In the lane where the water reaches the dust in the tick the repeater turns it
  on, the lamp lights (and goes out four ticks later): scheduled block ticks run before fluid
  ticks in the same tick.

## In-game checks a GameTest cannot make

For HANDOFF's list, on both versions, with the showroom's contraptions and the sample cases:

1. Sounds: piston push and pull, the click of levers, buttons and plates, the repeater and
   comparator clicks, the note block's pitch for each instrument, the dispenser and the bell.
2. The colour of redstone dust at each power from 0 to 15, and the particles of powered dust and
   a lit torch.
3. Pistons moving smoothly on the client (the extension animation and moving blocks), with no
   flicker of the moved blocks.
4. Lamps, observers' faces, the daylight detector and the target block drawn in their on and off
   looks; the comparator's front torch in subtract mode.
5. The project blocks of R18 (`b900:emitter`, `listener`, `crate`, `press`): their pictures and
   names, and the press's recipe in the hand.
