# ADR 0138: Redstone in the preview: a signal engine in `@msm/sim`, measured against the game

Filed as Proposed with batch 4 of `docs/PLAN-game-studio.md` (section 6d, briefs B900 to B912) on 2026-12-06; amended from the spike B900's report before wave D1; accepted with findings at the close B912 (2026-12-06). The spike's answers R1 to R24, the limits RL1 to RL13 as found, what each brief delivered and the open follow-ups are below; the evidence is in `docs/reference/spikes/b900/` and `fixtures/redstone-parity/`.

## Context

The user (2026-11-23): "redstone contraption guide and showroom". ADR 0132 D8 and the Game Studio plan's D15 put the showroom last, after a signal engine in `@msm/sim` with its own spike. Batch 4 of `docs/PLAN-game-studio.md` (section 6d, briefs B900 to B912) is that work.

What existed (checked 2026-12-06 at commit `ae3203a1`):

- Try it's Power tool (B391, `packages/sim/src/tick/power.ts`) toggled one block's `powered` or `lit` property; "No signal travels": dust, doors and lamps nearby did not react (ADR 0085 limit L6).
- Command blocks ran in Try it as the game runs them (B744, K29), powered only by a redstone block, lever, button or plate right beside them (`command-blocks/engine.ts`); comparators and dust carrying power were said as "Only in Minecraft".
- Project buttons and plates had timers (`tick/timers.ts`); a project block's `msm:redstone` `on_powered` and `on_unpowered` fired only from the Power tool (`events/triggers.ts`).
- Vanilla blocks in Try it were props for looks only; their properties came from the user's client jar when it is set up (`blocks/catalogue.ts`, `vanillaBlockstates`).
- Structure templates could hold any vanilla redstone part, but nothing in the app ran or explained them.

A signal engine is a subsystem of its own: it needs observed timing, an update order, version facts and limits, and it drives four places (Try it, the showroom, the building views, command blocks). That is why it has its own record rather than a line in ADR 0132.

## Decision (as amended by B900, accepted at B912)

- *D1 One engine.* `packages/sim/src/redstone/` holds one signal engine, pure and deterministic like the rest of `@msm/sim`, run on Try it's area (48 by 48 by 32). It drives Try it, the Redstone showroom (ADR 0132 D13), the Structure Studio's **Run its redstone** and command blocks; the Power tool becomes a lever's signal into it.
- *D2 Measured, not guessed.* Every behaviour the engine models has a trace recorded on the real game on both targets (block state changes by game tick), and the engine plays it tick for tick the same: first in the spike's results (B900), then in `fixtures/redstone-parity/` played by `RedstoneParityTest` on the game and by a vitest in the sim (B909), and as sim-parity scenarios for the first-level behaviours (ADR 0085 D10). What it does not model is said once as "Only in Minecraft" (ADR 0085 D5). Clean room: behaviour by observation only.
- *D3 Facts in the targets.* Every number (delays, durations, the push limit, plate rules, what a comparator reads) and every block state property the engine reads is `TargetFacts.redstone` (plugin API 1.35.0, `@experimental`; 1.36.0 adds the shelf and item frame readings), per target. The engine holds none, and it runs without the client jar; only drawing needs the jar (ADR 0011).
- *D4 One fixed update order.* The engine follows one written-down order inside a tick (R1's phases) and compares traces per tick (`updateOrder` `tick_state`). Imitating the game's order inside a tick is not needed (R3: the tick-level trace was the same at every place and turn); a build whose outcome depends on where it stands is labelled "Works differently by place in Minecraft" (the daylight lamp and the tripwire's string pieces, R22).
- *D5 Cost.* The engine wakes only around changes. Bars: at most 0.2 ms median a tick for each showroom contraption, 2 ms median for a 48 by 48 layer of dust, and (added by B900, R23) 1 ms median for that layer's switching ticks, in Node; first paint unchanged (the engine sits in lazy chunks).
- *D6 Project blocks join.* `msm:redstone` `emit` is a weak source on all six sides, `on_powered` and `on_unpowered` fire in the same tick as a real signal, machines with power `redstone` run on one, and comparators read project containers by the fill rule, as the runtime does (R18).

As built: D1 by B902 (the engine), B904 (Try it), B906 (**Run its redstone**), B907 (the showroom) and B908 (command blocks and the lobby); D2 by B900, B902 and B909; D3 by B901 and the facts fix of B912; D4 by B902; D5 by B902 (`packages/sim/test/redstone/cost.test.ts`); D6 by B902 (`project-blocks.ts`) and B909 (R18's cases as a GameTest).

## Alternatives considered

- **Keep the Power tool and draw signals by hand** in the showroom (pre-recorded clips): no build of the user's own would run, and Try it would stay unable to show a contraption; refused.
- **Port the game's own redstone code:** refused (clean room; no Mojang code is read).
- **Imitate the game's place-dependent update order** everywhere: not needed (R3, R22); refused.

## Consequences

- Try it, the showroom and the building views show signals that travel; ADR 0085's limit L6 ("No signal travels") ends for every part the engine models.
- A new fixture and parity test on the game, run in CI's `engine-mod` job on both versions; the sim-parity scenarios grew to 108 (877 GameTests a version).
- Plugin API 1.35.0 (`TargetFacts.redstone`, `ExampleProject.showroom`, and `GameRuleFacts.defaults` from batch 3's follow-ups) and 1.36.0 (`RedstoneComparatorFacts.shelf` and `itemFrame`).
- No new kind (128 stay): the showroom's 25 contraptions are library examples of `minecraft:structure_template` (308 examples).

## Findings at the close (B912, 2026-12-06)

What each brief delivered:

- **B900** the spike, `docs/reference/spikes/b900/`: a throwaway tracer mod on Fabric dedicated servers of 26.3 and 26.4-snapshot-7, 86 cases each at two places and in four turns (645 runs a target); R1 to R24 answered, 25 showroom builds with their traces, `facts.json`; imitating the update order a no-go (not needed), quasi-connectivity and sticking "later" (B913), the item sorter a go, the flying machine dropped. Not a GameTest (as B880): `engine-mod/` untouched.
- **B901** plugin API 1.35.0: `TargetFacts.redstone` from `facts.json` (34 part families; the two targets differ only in the jukebox's `playlist_mode` and `honeySupports`), `GameRuleFacts.defaults` for all 59 vanilla rules read on fresh servers, `ExampleProject.showroom` (with a `set_time` step for the daylight lamp); every shared point of the batch behind flags; first paint up about 44 KB (the facts are in its chunk).
- **B902** the engine in `packages/sim/src/redstone/`: R1's phases, scheduled ticks by due, priority and order, block events, dust settled at once within 15 links of a change, observers, pistons over their move ticks with the short pulse's drop, the 34 families with `PART_COVERAGE`, project blocks (D6), the trace and What happened's lines; `LocalWorldSource.redstone` with command blocks on a travelling signal (the "only the blocks right beside" line went), hand use of vanilla parts and the Power tool through it; a schema walk failing on any fact neither handled nor said; twelve sim-parity scenarios (108 in all), 877 GameTests green on each version; cost: showroom worst median 0.018 ms, stress 0.080 ms, switching ticks 0.54 ms.
- **B903** batch 3's small follow-ups: held games read through the expander (`gamesGeneratedIds`), the warning `games.round.never-back`, an endless game's display slots handed back, **Make this** asking a starter's yes-or-no questions, `GameRuleFacts.defaults` in place of the sim's `VANILLA_RULE_DEFAULTS`, the Structure Studio's **Turn into a function** keeping "only if the one before worked", **An island each** naming a real island, and Try it's main lobby visit placing the lobby's building.
- **B904** redstone in Try it: the picker's **Redstone** group (36 parts, with or without the jar), parts placed as the game places them, the **Redstone** box with **Signal strength** and the part pointed at in words, **Step one tick**, MSM's own looks for every part without the jar, dust tinted by strength, pistons drawn sliding, a trapped chest screen, the "say it" parts said once when first put down.
- **B905** the showroom's 25 contraptions as library examples (`packages/plugins/library/src/redstone/`, seven groups) with their showroom entries, mirrors in `examples/redstone/`, `tools/check-project` clean on both targets; every contraption plays its steps to every expectation in the engine on both targets, 24 of 25 match the spike's trace tick for tick (the daylight lamp by RL2).
- **B906** the structure preview's **Run its redstone** (off by default) and the Structure Studio's **Redstone in this building** (parts in words, settings as plain pickers, **What powers what**).
- **B907** the Redstone showroom view (`app/src/renderer/src/redstone/`): cards by group with one clip at a time, the detail running a contraption on the engine with each part explained, **Put it in a building** (one undo step) and **Start a new mod with it**; `REDSTONE_SHOWROOM_LISTED` set (308 examples). The pictures are plain-colour isometric drawings, not WebGL.
- **B908** **How it starts** for **Make a chain** (always on, a button, a lever, a pressure plate, a comparator, observer or repeater clock of R17's periods) with **Try how it starts**, the Lobby tab's **A button that starts the round**, the Map tab's **Redstone in your map**; `msm:game`'s lowering unchanged.
- **B909** `fixtures/redstone-parity/` (the spike's 86 cases, three RL9 cases and the 25 contraptions, 114 cases a version) with `RedstoneParityTest` (two GameTests) and CI on both versions: the game plays 114 of 114 on each, twice with no case differing; the preview matched 96 of 114 at first. RL9 measured: item frames, shelves and the fluid tick phase.
- **B909's findings in the engine** (merged after B910): a comparator behind a solid block no longer lights with nothing to read; the shelf read from its back, one bit a filled slot; the daylight lamp and the tripwire trap compared as the fixture plays them; 98 of 114 a version (196 of 228 runs), spike traces 144 of 172.
- **Part shapes** (B910's finding, merged before B911): vanilla redstone parts in Try it have the game's outlines and collisions by state (no collision for dust, torches, levers, buttons, plates, tripwire, hooks and rails), so the player walks over dust and onto a plate.
- **B910** e2e `redstone-path` (Try it's parts, **Run its redstone** on the Wire strength contraption, a chain started from a pressure plate) and `redstone-showroom-path` (written against B911's labels; still `test.fixme` behind `WAITS_FOR_B911`); 73 spec files.
- **B911** the wiring (Help > **Redstone showroom…**, Home's row **Learn**, the palette, search's **See the example**, the Map tab's **Add a contraption**), Try it's building ground for **See it in Try it** and **Open in Try it**, 25 golden queries (418 in all; 97.7 % first), the AI prompt trimmed then taught redstone (110,216 of 110,300 characters, no raise), guide page `redstone.md`.
- **B912** this close: the comparator facts from B909 (plugin API 1.36.0: `comparator.shelf` and `comparator.itemFrame`, the spike's `stone` line dropped), the docs, the audits and the figures below.

### Measured at the close

- **The goal (F13): MEASURE_F13.** From an open mod to a showroom contraption working in one of the mod's buildings in Try it; B739's method (the built app under `xvfb-run -a`, a throwaway Playwright script outside the repository, three runs); the bar is 5 clicks and no key presses. The path B911 wired: Help, **Redstone showroom…**, the card's **Put it in a building**, **Put it here**, **See it in Try it**.
- **Parity (F13's second line):** `fixtures/redstone-parity/` plays 114 cases a version green on the game on both targets; the preview matches 98 of 114 on each (all 25 contraptions, the four R18 cases, `comparator_item_frame`, `shelf_reading` and 67 of the spike's other cases); the 16 others are named with their cause (quasi-connectivity and sticking, a lever dropping off a moved piston, things and weather, flowing water). The bar was every case the spike kept: every contraption the showroom shows is met.
- **Size:** `app.asar` MEASURE_ASAR of 32 (stop line 31), B700's method; first paint MEASURE_PAINT of 6 (stop line 5.5; 5,683,621 bytes, 5.4 MB, at B911); renderer 19.2 MB of 21 (stop line 20.8) at B911.
- **Cost** (B902, Node on the CI runner, median a tick): the showroom's worst contraption 0.018 ms (bar 0.2), the 48 by 48 dust stress 0.080 ms (bar 2), its switching ticks 0.54 ms (bar 1).

### The spike's answers (R1 to R24)

Measured on 2026-12-06 on dedicated servers of 26.3 and 26.4-snapshot-7 with a throwaway tracer mod (details and traces in `docs/reference/spikes/b900/README.md`). Timing rule: a player action happens at the start of tick N; a part that schedules itself d game ticks (gt) later changes in tick N+d-1 as the trace counts it; a change scheduled from inside the scheduled ticks shows d ticks later. 2 gt is one "redstone tick".

- **R1 Tick phases.** (1) Player actions first; (2) the server's functions (`#minecraft:tick`); (3) per dimension: world time, **scheduled block ticks** (every redstone delay, buttons and plates rechecking, command blocks), fluid ticks, chunks, spawners, **block events** (a piston starts moving, a note block plays), **entities** (items, mobs, the TNT fuse, arrows on plates and buttons), **block entities** (a moving piston finishes two ticks later, hoppers move items); (4) the network. Ties among scheduled ticks: lower priority first, then the order scheduled (repeater -1 to -3, comparator 0 or -1, torch, observer and lamp 0). Command blocks run inside the scheduled ticks with delay 1; K29 holds.
- **R2 Dust.** Strength falls by 1 a block (the 16th dust from a lever is 0); a line turns on and off in the same tick as its source. Dust weakly powers the block under it and the block it points into, not its sides; a dot powers nothing beside it, a cross all four sides. Up a step it is cut only by a conductor over the lower dust; it stands on conductors, glass, glowstone, top slabs, top stairs and hoppers; down a step power flows only from dust on a conductor. On 26.4 a honey block holds redstone parts, on 26.3 they drop off. Model it.
- **R3 Update order.** The order inside a tick differs by place and turn, but the tick-level trace was the same in all eight runs of every redstone case, the known sensitive builds included; neither target has a redstone experiment. Imitating the update order: no-go (not needed).
- **R4 Torches.** Off and on 2 gt after their block changes; the block above is strongly powered; standing and wall alike. Burnout: 8 changes in 29 ticks, then off until a neighbour change (a check 160 gt later); the window not measured. Model it; burnout said.
- **R5 Repeaters.** Delays 1 to 4 are 2, 4, 6 and 8 gt; a shorter pulse is stretched to the delay; locked by a powered repeater or comparator at its side; strongly powers the block it points into only. Model it.
- **R6 Comparators.** Compare and subtract, 2 gt; reads through one conductor, not glass. Fill rule (chest, barrel, hopper, dropper, dispenser, shulker box, trapped chest; stacks of 64, 16 and 1): 0 when empty, else `floor(1 + 14 * sum(count / maxStack) / slots)`. Other readings measured: cake 14, 8, 2; composter and cauldron by level (lava 3); end portal frame with an eye 15; beehive by honey; respawn anchor 3 to 15; copper bulb lit 15; jukebox by disc; lectern by page; chiseled bookshelf last slot + 1; crafter filled slots; decorated pot by count; command block by success count; calibrated sculk sensor its last vibration; furnace and brewing stand by the fill rule; copper golem statue by pose 1 to 4. Read as 0: sculk sensor, ender chest, creaking heart. Item frames and shelves were not measured here (RL9; measured by B909). Model it.
- **R7 Observers.** See a change of the block faced (a note, a block placed or broken, dust's strength, a lamp); a 2 gt pulse after 2 gt; fire once when built; two facing each other clock at 6 gt. Model it.
- **R8 Pistons.** Start in the block events phase and finish 2 ticks later in the block entities phase; push limit 12; the lists of blocks that will not move (obsidian, bedrock, every block entity tried, and more), break (cobweb, flowers, dust, torches, doors, plates and more) and move are in the facts. A sticky piston on a pulse under 3 gt leaves its block. Quasi-connectivity and slime and honey sticking measured; both "later" (B913); no flying machine built. Model pistons.
- **R9 Doors, trapdoors and fence gates.** Open and shut in the same tick as the signal; iron ones ignore a hand; a double door opens both halves; a gate opened by hand faces away from the player. Model it.
- **R10 Lamps and the copper bulb.** A lamp lights at once and goes out 4 gt after the signal; a copper bulb toggles `lit` on a rising edge. Model it.
- **R11 Buttons and plates.** Stone and polished blackstone buttons 20 gt, wooden 30 gt; an arrow holds a wooden button until it is gone. Stone plates count players and mobs; wooden plates every entity; light weighted min(entities, 15); heavy weighted min(ceil(entities / 10), 15). Stone and wooden plates recheck every 20 gt, weighted every 10 gt. Model it (items and arrows said).
- **R12 Other sources.** Lever and redstone block 15 at once; target block 15 at the centre, 6 at 0.3, 1 at 0.47, for 20 gt; daylight detector 10 at time 1000, 15 at 6000, inverted 11 at 18000, updating only on game time divisible by 20; trapped chest on while open, rechecked every 5 gt; tripwire hooks on in the same tick as an entity enters; lightning rod 15 for 8 gt. Model it (the lightning rod and the target's rule between points said).
- **R13 Note blocks.** A rising edge plays in the block events phase; the instrument from the block below and a head above; `note` steps by one a use. Model it; what the client hears is an in-game check.
- **R14 Hoppers.** One item every 8 gt, pulling from above and pushing where they face; locked while powered; a comparator on the filled chest steps by R6's rule. Model it.
- **R15 Droppers and dispensers.** Fire on a rising edge after 4 gt; a dropper puts one item into the container it faces; a dispenser shoots an arrow. Model those; every other dispenser behaviour said.
- **R16 Everything else.** Powered and detector rails, the crafter (4 gt), the bell, TNT (80 ticks), sculk sensors (30 gt active, 10 gt cooldown): said.
- **R17 Clocks and loops.** Comparator subtract clock 4 gt; observer clock 6 gt; a loop of four delay-2 repeaters with a 4 gt pulse 16 gt; a loop changing every tick runs for ever, only torches burn out. Model it.
- **R18 Project blocks** (runtime 1.5.18, through a hand-made content jar). `emit: 7` is a weak 7 on all six sides; `on_powered` and `on_unpowered` fire in the same tick as the neighbour change; a machine with power `redstone` is lit in the same tick; a project container reads by R6's rule. Same on both targets. Model it.
- **R19 Command blocks on a travelling signal.** At the end of dust in the same tick as the lever; behind a comparator in tick 2 and a delay-2 repeater in tick 4; a repeating block every tick while powered; a chain with its impulse; K29's order holds. Model it.
- **R20 Facts.** `facts.json` per target from the game's data reports and the measurements above. The targets differ only in the jukebox's `playlist_mode` (26.4) and honey holding redstone parts (26.4).
- **R21 The showroom's builds.** 25 kept, each working as its sentence says on both targets: Lever and lamp, Wire strength, Button and iron door, Pressure plate door, The torch that says no, Repeater delay line, Observer clock, Comparator clock, Pulse lengthener, Rising edge, AND (the lamp at tick 13), OR, XOR (the bulb starts lit: observers fire once when built), Memory, Toggle, the 2 by 2 piston door, Sticky piston block swap, Hopper meter, Dropper and dispenser, Doorbell, Daylight lamp (place-sensitive by game time; labelled), Combination lock, Tripwire arrow trap (compared at its hooks and dispenser), Start button and Item sorter (a go). The flying machine dropped (sticking is B913's).
- **R22 Place and turn.** Every redstone case gave the same tick-level block trace at both places and in all four turns, except item entities, the daylight detector (absolute game time), a fence gate opened by hand and which tripwire string pieces show `powered`.
- **R23 Cost.** A throwaway TypeScript prototype on Node 22: the 48 by 48 dust stress 0.0002 ms median a tick, its switching ticks 0.085 ms; showroom builds 0.0001 to 0.0002 ms. F11's bars kept, with the switching-tick bar of 1 ms added.
- **R24 Drawing.** The jar's models give a lit lamp, torches, pressed buttons, plates down, levers, repeaters and comparators by state, observers, piston bases and heads, copper bulbs, lightning rods, rails, doors and crafters. The app draws dust's colour by strength (one tinted model), a moving piston (`moving_piston` has no model), and the target's, daylight detector's, note block's and trapped chest's state.

### Limits RL1 to RL13 as found

1. **RL1** Item and arrow entities (drops, flight, items on plates) are not tick-exact across places and turns; traces compare blocks, and the engine says things in plain words. As built: items, arrows, minecarts, vibrations, lit TNT and a killed mob's body are not run in the preview; item frames are not things in the sim, so a comparator reading one through a block is said (`item_frame_reading` stays named in the parity test).
2. **RL2** The daylight detector updates on game time divisible by 20; its traces depend on the absolute time. As built: the engine follows Try it's clock; the daylight lamp carries "Works differently by place in Minecraft"; rain, thunder and lightning are not run.
3. **RL3** A fence gate opened by hand faces away from the player.
4. **RL4** Which tripwire string pieces show `powered` depends on the entity's box; the hooks do not. As built: the tripwire trap is compared at its hooks and dispenser only, and labelled.
5. **RL5** The order of changes inside one tick is not part of the trace; the engine follows one fixed order.
6. **RL6** Quasi-connectivity and slime or honey sticking are measured but left to B913 (said, not run); no flying machine.
7. **RL7** Repeater and comparator priorities were seen (-1 to -3, 0 or -1) but not assigned to cases; no kept case depends on them (verify at implementation).
8. **RL8** Torch burnout: 8 changes then off, the window not measured; in the preview a burnt-out torch stays dark until something beside it changes.
9. **RL9** Not measured by the spike: the fluid tick phase, an item frame or a shelf read by a comparator, the target block's rule between its points, a full list of conductors, every change an observer sees. As found by B909: a comparator reads an item frame only through a solid block and only a frame facing its way (rotation 0 to 7 gives 1 to 8, empty 0); a shelf from its back only, one bit a filled slot (1, 3, 7); scheduled block ticks run before fluid ticks. The first two are facts since plugin API 1.36.0.
10. **RL10** Honey holds redstone parts on 26.4 only (`honeySupports`).
11. **RL11** R18 was measured through a hand-made content jar, not a GameTest. As built: B909's `RedstoneParityTest` plays the four R18 cases on the real runtime in CI.
12. **RL12** Sounds, particles and what a player sees on the client are in-game checks (`fixtures/redstone-parity/README.md`, `docs/HANDOFF.md` "Waiting on the user").
13. **RL13** Observers fire once when built, so a build placed at once can start in a state its steps did not cause (the XOR bulb starts lit). As built: the showroom, **Run its redstone** and Try it's grounds settle a build once after placing; a template placed by `place template` in Try it is told block by block, so an observer in it may fire more than once.

Further limits found while building (in `packages/sim/CLAUDE.md`): a lever on a piston's side stays when the piston moves (the game drops it, `conductors_lever`); a part set by a command wakes the parts around the block it powers, where the game updates only the blocks right beside it; vanilla items stack to 64 in a comparator's reading; the push limit's 13-block line does not fit the 8 by 8 GameTest area (the spike's trace covers it).

### Open follow-ups

- **B913** (reserve): quasi-connectivity and slime or honey sticking in the engine, then the flying machine (RL6; `order_bud`, `piston_qc`, `piston_sticking`, `piston_sticking_air` named in the parity test).
- Item frames as things in the sim, so a comparator reads one (`item_frame_reading` unmatched; RL1).
- Plain rails and thin vanilla blocks (carpets, snow layers, flowers) still collide as whole blocks in Try it: they need a shape source in `TargetFacts` first.
- A sim unit test asserting the shelf's measured 1, 3 and 7 from `comparator.shelf` (today the parity fixture's `shelf_reading` covers it).
- A 3D textured detail view for the showroom (its pictures are plain-colour isometric drawings).
- Export B906's `RunScene` (private to `RedstoneRunView`) so the showroom and the hub can share it; `RedstoneRun` gains a time of day and standing on string.
- `partProperties` is copied in `studios/structures/redstone-model.ts`: export it from `@msm/sim` instead.
- An import cycle through the hub's `command-blocks-model.ts` (seen in review; untangle it when the file is next touched).
- The yaw of `/tp` in Try it (seen in review; check the facing a `/tp` with a rotation leaves).
- First paint is near its stop line (MEASURE_PAINT of 6, stop line 5.5): the target facts are in the first-paint chunk.
- The lobby's start button and the Map tab's **Redstone in your map** have no e2e; `redstone-showroom-path` is still `test.fixme` (`WAITS_FOR_B911` in `app/e2e/redstone-showroom-path.spec.ts`): set it to `false`, check the two selectors marked "B911" and run it three times.
- The search words "one on one" and "skyblock game" still put the right game second (`needs` in `app/test/search/golden-queries.json`); "and gate" misses with the sample mod open.
- The `search-path` case "Ctrl+K with > and @" fails on main without batch 4 (a setting row among the `>` command rows; B911's note).
- The fixture's in-game checks (sounds, dust's colour and particles, pistons moving smoothly, the on and off looks, the R18 blocks' pictures and names) wait for the user.

## Status

Accepted with findings (2026-12-06, close B912; briefs B900 to B911; reserves B913 to B919 not run, B913 kept as a named follow-up). D1 to D6 stay vetoable defaults, and so do the plan's F1 to F15 (`docs/PLAN-game-studio.md` section 6d), above all: the showroom's list of 25, F2's labelling of place-dependent builds rather than imitating them, and F8's **Run its redstone** off by default. The in-game and in-app checks are in `docs/HANDOFF.md` "Waiting on the user", item 41.
