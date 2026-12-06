# Redstone parity fixture

Plan brief B909 (ADR 0138 D2). The redstone builds of the B900 spike, three cases the spike did not
measure (RL9) and the Redstone showroom's 25 contraptions, with what the real game does with each
of them, tick by tick, on both targets. The same file is played on the real server by a GameTest
and through MSM's signal engine (`@msm/sim`) by a unit test, so the preview's redstone is checked
against the game on every CI run.

## What is here

| File | What it holds |
| --- | --- |
| `builds/cases.json` | 89 cases: the spike's 86 (`spike-src/cases.py`, through B902's copy in `packages/sim/test/fixtures/redstone-spike-cases.json`, without its traces), the four R18 cases of project blocks among them, and the three RL9 cases (group `RL9`). |
| `builds/contraptions.json` | The showroom's 25 contraptions (`@msm/plugin-library` `redstone/`, B905), built from each example's own template for target 26.3 in the template's order, its containers filled by setup lines, its steps from the showroom entry. |
| `r18/` | The project blocks of the R18 cases (namespace `b900`: emitter, listener, crate, press and the press recipe), in the runtime's definition format, copied from the spike (`docs/reference/spikes/b900/spike-src/r18/`). The parity build packs them into a fixture jar beside `msm_runtime`. |
| `expectations.json` | The game's trace of every case on `mc-26.3` and `mc-26.4`: for each tick from the build (tick -20) to the end, the last state of every block that changed in that tick. Written only by the record run. |
| `make_builds.ts` | Writes `builds/` (`node fixtures/redstone-parity/make_builds.ts` from the repository root). |
| `record.sh` | Rewrites `builds/` and records `expectations.json` on both versions. |

### The case format

The spike's, unchanged (format 1): `build` (positions and block states, placed in order with
every update), `steps` (`at` a tick: `use`, `close`, `place`, `break`, `cmd`, `step_on`,
`step_off`, `items`, `frame`, `probe`), the box `lo`/`hi` that is compared, optional `setup`
lines (`$(x,y,z)` is a position in the world, `$c(...)` its coordinates as integers), `settle`
(ticks between the build and tick 0; 20 by default), `quiet` (ticks without a change that end a
case; 100), `cap` (the last tick; 400) and, for a few cases, `compareOnly`: the blocks compared,
where the rest of the box is random in the game (below).

A trace names blocks without `minecraft:`, properties sorted, `air` for nothing. The build tick
names every block the build placed (also those that dropped at once).

## How the game is played

`engine-mod/parity/src/main/java/dev/mcsupermods/parity/RedstoneParityTest.java` (two GameTests:
`redstone_parity_test_plays_vanilla_cases` and `..._plays_project_blocks`). It plays each case
the spike's way: in a place of its own, one row eastwards from x 4096 at y 100 with 48 blocks
between places, on cleared ground (grass over dirt), its chunks forced and ticking, the world
at time 1000, clear weather, no random ticks, peaceful; steps at the start of a server tick,
the snapshot at its end; a stand-in player (Pat, creative, holding redstone dust as the spike's
did) uses and places, looking into the face it uses (straight down on a top face) and parked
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
takes about a minute and a half to check and two and a half to record, a version.

## How the preview is played

`packages/sim/test/redstone-parity.test.ts` plays every case on both built-in targets' facts
through B902's harness (`packages/sim/test/redstone/harness.ts`) and compares the box at the end
of every tick (blocks only, RL1; not the order inside a tick, RL5). Cases the engine does not play
the same are named there with their cause; a new difference fails, and so does a named case that
starts to match.

## Measured (2026-12-06)

- **Game:** 114 cases on each version (110 vanilla, 4 project blocks), green on both; recorded
  twice on each with no case differing between runs.
- **Preview:** 98 of 114 on each version match tick for tick (196 of 228 runs) since B909's
  findings were fixed: all 25 contraptions (the daylight lamp at the fixed phase, the tripwire trap
  at its hooks and dispenser), the four R18 cases, `comparator_item_frame`, `shelf_reading` and
  67 of the spike's other vanilla cases. The 16 named: quasi-connectivity and sticky blocks (B913:
  `order_bud`, `piston_qc`, `piston_sticking`, `piston_sticking_air`), a lever dropping off a moved
  piston (`conductors_lever`), things and weather (RL1, RL2: `comparator_reads`, `piston_movers`,
  `buttons`, `plates_pig`, `plates_item`, `plates_arrow`, `sources`, `tnt`, `others`,
  `item_frame_reading`) and flowing water (`fluid_tick_phase`).
- **The two versions differ** in four traces: 26.4's jukebox has `playlist_mode`
  (`comparator_reads`, `piston_movers`), and parts that drop on 26.3 stay on 26.4
  (`conductors_lever`, `honey_support`). The engine plays each through its target's facts.

### Random in the game

No recorded case differs between two runs. Three did before they were narrowed: lit TNT's
explosion (`tnt`, compared at its build only), the point where an arrow hits a target block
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
