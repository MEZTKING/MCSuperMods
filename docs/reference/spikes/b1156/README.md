# B1156: spike on the game (ADR 0147 TQ1 to TQ10)

Answers TQ1 to TQ10 of ADR 0147 from the real game on both targets (26.3 and 26.4-snapshot-7), for the orchestrator's
fold ("Amendment after the spikes"). Every answer is "go", "go with a change" or "no-go", with its evidence; the
numbers are in `results/mc-26.3/` and `results/mc-26.4/`. Measured 2026-12-09. Clean room: the probes call the game's
methods and read what comes back; no game method body was read, decompiled or copied (javap signatures only). MSM's
own runtime (`engine-mod/`) was read freely.

## The answers

| TQ | Answer | In one line |
| --- | --- | --- |
| TQ1 Shapes | **go with a change** | 35,723 states (26.3) and 37,840 (26.4) share 966 shapes; a packed table is 40.6 KB deflated for 26.3 and 4.3 KB more for 26.4; shapes depend on the state alone except 39 offset plants (by x and z) and scaffolding (by the entity); B910's eyeballed redstone sizes are right for 86.8 % of their states, wrong for piston heads, wall levers, hopper outlines, bells, shelves and copper golem statues. |
| TQ2 Sound types | **go** | 131 `SoundType` constants on 26.3, 137 `block_sound_set` entries on 26.4, both equal to what `packages/targets` already holds; one block (the decorated pot) changes its type by state. |
| TQ3 Light | **go with a change** | Emission and blocking per state measured; blocking is 0, 1 or 15 only, plus face shapes for 9,598 states; the twelve layouts behave as vanilla's flood fill with a face rule; a light change shows one or two ticks after the block changes, not at a fixed tick. |
| TQ4 Surfaces | **go with a change** | Friction, speed and jump are a block's, not a state's (8 blocks differ from 0.6, 1, 1); 30 blocks are replaceable in every state, and placing into snow, vines, rails and sculk veins depends on the placement, not only the state. |
| TQ5 Mobs | **go** | A hit while the mob is hurt (10 ticks) does nothing unless it is stronger, then it deals the difference; the attack cooldown scales a mock player's damage (`0.2 + 0.8 s²` of the full damage); removal 20 ticks after 0 health; the 42 vanilla weapons' damage and speed listed. |
| TQ6 Screens | **go** | Recipe lookup measured for 32 grids (a project recipe with vanilla's 2 by 2 stone pattern wins over stone bricks); furnace 200 ticks an item, smoker and blast furnace 100, coal 1600 ticks; project machines at their own times; shift-click order measured through real menus. |
| TQ7 Portals | **go** | Frames fill from 2 by 3 to 21 by 21 inside, corners optional, fire allowed inside; anything else is refused and the igniter's own use happens instead (fire); travel after delay + 2 ticks (82 in survival, 2 in creative); exit portals built as `ExitPortals` says. |
| TQ8 LZ4 | **go** | Type 4 chunks are lz4-java block streams: 21-byte frames (`LZ4Block`, token, two lengths, a 28-bit XXH32 checksum), 64 KiB blocks, an empty end frame; a 120-line decoder of our own decodes every chunk of 84 region files, all 26,996 frame checksums match. |
| TQ9 `level.dat` | **go with a change** | `Data.spawn` is `{pos: int[3], dimension, yaw, pitch}`; a 26.x single-player save has **no** `Data.Player`: the player is `players/data/<uuid>.dat` with `Data.singleplayer_uuid` naming it, and holds `Pos`, `Dimension`, `Rotation` and `respawn`. The same on both targets. |
| TQ10 Held and worn | **go** | `while_held` fires in the main hand and the off hand, never elsewhere in the inventory; `while_worn` in the head slot only; both on the ticks where `(gameTime + entity id) mod interval == 0`, measured on both targets. |

## How it was run

- A throwaway Fabric mod (`spike-src/`, built with `javac` only against the server jar, its libraries and Fabric API,
  as B1076 did) on real Fabric dedicated servers (Loader 0.20.1; Fabric API 0.165.2+26.3 and 0.165.4+26.4) in a flat
  world, with a stand-in player "Pat" joined through an embedded channel, `tick sprint`, random ticks, time and weather
  frozen. `spike-src/run.py <26.3|26.4> <out> <tasks> [jars]` starts the server and runs the console command
  `b1156 <task> <file>` for each task.
- Run A: vanilla only (the state sweep, light, crafting, cooking, menus). Run B: with the content jars of
  `fixtures/sample-mod`, `sample-creatures`, `sample-machines` and `sample-portals` exported by the exporters' golden
  tests for each target (`spike-src/export.sh`), runtime 1.5.27 nested (the last runtime change since, B1122, is in
  dev mode only). Run C (26.3): TQ5 again after a fix to the death trace.
- TQ8: two more servers a target on a normal world of seed 1156, one with `region-file-compression=lz4`, one with
  `deflate`.
- TQ9: a client GameTest (`spike-src/client-gametest/B1156SaveClientGameTest.java`) in a scratch copy of `engine-mod`
  with only that test listed, `runClientGameTest -Pmc=26.3` and `-Pmc=26.4` under xvfb and Mesa EGL.
- Analysis: `spike-src/py/analyse_states.py` (summary, packed encoding, round trip, 26.4 differences),
  `spike-src/py/region_lz4.py` (TQ8), `spike-src/ts/compare-b910.ts` and `compare-sound-sets.ts` (bundled with esbuild
  from the worktree's own sources, run with node; their imports point at a scratch layout).

## TQ1 Shapes: go with a change

**Counts** (`results/*/states-summary.json`):

| | 26.3 | 26.4 |
| --- | --- | --- |
| Blocks | 1,286 | 1,311 |
| States | 35,723 | 37,840 |
| Distinct shapes (outline, collision, face and occlusion shapes together) | 966 | 966 |
| Used as a collision shape / as an outline | 336 / 872 | |
| States whose collision differs from their outline | 16,721 | 18,331 |
| Most boxes in one shape | 15 | 15 |
| Shapes not on a sixteenth of a block | 33 | 33 |

The shapes off the sixteenths belong to 83 blocks (pressure plates, wall signs, wall banners, wall torches, chains,
tripwire, the dragon head, lily pad, lectern, frogspawn and the offset plants); they are kept as decimals in pixels.

**Encoding.** A shape table in pixels (de-duplicated, sorted boxes), a sound table, and for each block its properties,
default state and, per field, either one value or a table over only the properties that field depends on (the last
property fastest, as the game counts states). Fields: collision, outline, emission, light blocking, flags (sky light
passes down, can occlude, solid render, replaceable, replaceable when clicked, replaceable beside, sturdy top, air),
sound, fluid, face occlusion (six shapes), occlusion, collision by entity, block entity. The round trip gives back every
state of both sweeps (0 mismatches). Sizes:

| | Plain | Deflated |
| --- | --- | --- |
| Raw sweep, 26.3 (`states.json`, not committed) | 10,363,413 B | 243,780 B |
| Packed, 26.3 (`results/mc-26.3/states-packed.json`) | 639,911 B | 40,560 B |
| of which the shape table | 46,894 B | 5,053 B |
| Packed, 26.4 alone | 679,766 B | 41,038 B |
| 26.4 as differences from 26.3 (`results/mc-26.4/states-diff.json`) | 40,841 B | 4,324 B |

The 26.4 differences: 25 new blocks (calcite and packed ice building sets, snow bricks, icicle, ice crystal, brittle
ice, chiseled soulshale), 24 changed blocks (sound sets of the ice family, resin, cactus flower, dried ghast, red shrub,
shelf mushroom, large amethyst bud; water, lava and bubble column without a sound set; wall heads' occlusion; the
jukebox's new `playlist_mode`; honey block sturdy on top), no new shape. Sound sets are matched by their content, so a
26.4 set equal to a 26.3 constant keeps the 26.3 name in the differences.

**Neighbours and position.** Every shape is a function of the state alone (fences, walls, panes and stairs included:
their connections are state properties), except:

- *Offset plants*, 39 blocks on both targets (`offsetBlocks`): the flowers, grasses, ferns, roots, sprouts, bamboo,
  pointed dripstone, sulfur spike, small dripleaf, tall seagrass and the like. The offset depends on x and z only (the
  same at y 0, 1 and 7), takes one of 16 steps on each axis (x and z from -0.25 to 0.25 in steps of 1/30; -0.125 to
  0.125 for pointed dripstone and sulfur spike), and y from -0.2 to 0 for short and tall dry grass, short grass and fern
  (-0.1 for small dripleaf). Bamboo, pointed dripstone and sulfur spike also move their collision. A 16 by 16 grid of
  offsets is in the raw sweep; how the game hashes x and z into the steps is not observable from one tile, so Try it
  should draw offset plants with a hash of MSM's own over the same 16 steps (it looks right; it is not the same plant
  at the same spot) and offset the three solid ones' collision with it. Exact positions would need the game's formula,
  which a clean room does not take.
- *Collision by entity*: only scaffolding (`collisionByEntity`: standing above it, its top; sneaking above, nothing or
  its two-pixel floor for a bottom piece; below or inside, nothing). Powder snow showed no difference with these three
  probes (verify at implementation with a player wearing leather boots).
- 1,768 states changed when placed (redstone dust's connections, rails, sculk sensors, observers, targets, hoppers,
  copper bulbs): the shapes were read from the state asked for, not the placed one.

**B910's sizes** (`results/*/b910-shapes.json`, the sim's `outlineBoxes` and `collisionBoxes` for every state of every
redstone part in `redstoneFacts.parts`, compared as filled 1/32 cells): 8,725 states on 26.3; outline right for 7,571
(86.8 %), collision for 7,589. Wrong:

- Piston head: the arm reaches 20 pixels (4 into the next block) when `short=false` and 16 when `short=true`; the sim
  has 16 and 12.
- Lever on a wall: `[5, 4, 10, 11, 12, 16]` (floor `[5, 0, 4, 11, 6, 12]`, ceiling `[5, 10, 4, 11, 16, 12]`); the
  sim's wall box is 3 to 13 high.
- Hopper outline: the hollow bowl, the same boxes as its collision; the sim's outline is solid.
- Bell: hung (ceiling, single and double wall) it is three boxes, `[4, 4, 4, 12, 6, 12]`, `[5, 6, 5, 11, 13, 11]` and
  the rod (`[7, 13, 7, 9, 16, 9]` from a ceiling, `[7, 13, 0, 9, 15, 13]` single wall, `[7, 13, 0, 9, 15, 16]` double
  wall); on the floor `[0, 0, 4, 16, 16, 12]` (the sim is right there).
- Shelves (`[0, 0, 11, 16, 4, 16]`, `[0, 4, 13, 16, 16, 16]`, `[0, 12, 11, 16, 16, 13]` facing north) and copper golem
  statues (`[3, 0, 3, 13, 14, 13]`): the sim has no shape for them and uses a full cube.

**Change for the fold:** take every vanilla shape from the committed sweep (B1158) and drop the eyeballed ones; offset
plants with MSM's own hash; scaffolding the only collision that asks who is colliding.

## TQ2 Sound types: go

- 26.3: 131 public static `SoundType` constants, matched by identity, 130 used by some state; the names equal
  `packages/targets/mc-26.3/src/sound-types.ts` exactly. Volume or pitch other than 1: `anvil` 0.3 volume, `metal` 1.5
  pitch, `twisting_vines` 0.5 pitch.
- 26.4: there is no `SoundType` class; block sounds are the data registry `minecraft:block_sound_set` and a state names
  its set by key (`BlockState.getSounds()`, an optional key). The 137 entries equal
  `packages/targets/mc-26.4/src/sound-sets.ts` in every event, volume and pitch (`results/mc-26.4/sound-sets-vs-target.json`).
  An event a set leaves out is absent (26.3 names `minecraft:intentionally_empty`); water, lava and bubble column have
  no set (26.3: `empty`).
- A state's type differs from its block's only for `decorated_pot` (cracked).
- Quirk: on 26.3 the large amethyst bud uses the medium bud's type; 26.4 gives it its own set.

## TQ3 Light: go with a change

**Per state** (`states-summary.json`): 109 blocks emit light on 26.3 (110 on 26.4), 60 of them by state (candles and
candle cakes, furnaces, smokers, blast furnaces, campfires, copper bulbs, redstone lamp, ore and torches, cave vines,
glow lichen, sea pickles, respawn anchor, the light block, trial spawner, vault). Light blocking takes only the values
0 (19,148 states), 1 (13,712: water and waterlogged states, leaves, ice, cobweb and the like) and 15 (2,863). For the
9,598 states that use their shape for light, the six face shapes are recorded (`faceOcclusion`).

**The layouts** (`results/*/light.json`, block/sky light in slices; tunnels and shafts at their named positions):

- A torch in the open: 14 at the torch, one less a block by Manhattan distance, sky 15 around it.
- A torch in a closed stone room: 14 inside, 0 outside, sky 0 inside.
- After a wall block is broken (`broken_wall_after`): block light flows out through the hole and sky light comes in
  (9 to 13 inside).
- Under glass: sky 15 straight below (glass blocks nothing and passes sky down). A layer of leaves holds sky 14 and
  below it the sky falls by one a block (13, 12...), the edges fed sideways from the open sky; with two layers the
  lower one holds 13.
- Water: a deep water column loses one sky level a block (14, 13, 12...).
- A column under a stone roof: sky 15 minus the distance to the roof's edge.
- A glowing project block (`msm_sample_mod:glow_stone`, light 15): the same values as glowstone.
- The light block at 7 and at 15; two sources meeting: each cell takes the higher of the two.
- Beside slabs and stairs (1 by 1 tunnels with glowstone at one end and the block tried in the middle; shafts open to
  the sky with the block on top): block light passes a bottom or top slab sideways and is stopped by a double slab;
  a bottom slab stops sky light going down (15 in it, 0 below); bottom stairs stop light through their full face only
  (facing east they let it in and not out, facing west not in, facing north through); carpets, fences, panes, bars,
  chests, farmland, dirt paths and one snow layer pass block light; farmland, dirt paths and one snow layer stop sky
  light downwards; eight snow layers, soul sand and tinted glass stop both; leaves, water, ice and cobweb take one
  level off each.
- A redstone lamp switched on with a redstone block beneath: `lit` at once, its light seen one tick later on 26.3 run
  A and 26.4, two ticks later on 26.3 run B; off: `lit` false 4 ticks later and its light gone at the same read (26.3
  run A, 26.4) or one tick later (26.3 run B).

**Change for the fold:** light is vanilla's flood fill (level minus one a block, minus the block's blocking) with the
face rule (light does not cross between two cells when their touching face shapes cover the face together), sky
light 15 straight down through cells that pass it; the engine shows a change within one or two ticks, so Try it
applies a light change at the end of the tick it happens and the scenarios compare light only after a settle tick,
never at an exact tick.

## TQ4 Surfaces: go with a change

- Friction, speed factor and jump factor are the block's (the game has them on the block, not the state). Not 0.6, 1,
  1: ice, packed ice and frosted ice friction 0.98 (and 26.4's brittle ice), blue ice 0.989, slime block 0.8, honey
  block speed 0.4 and jump 0.5, soul sand speed 0.4.
- "Can be replaced" with no placement: 30 blocks, every state (air, cave and void air, water, lava, bubble column, fire,
  soul fire, light, structure void, short and tall grass, ferns, dry grass, bush, dead bush, red shrub, roots, nether
  sprouts, seagrass, tall seagrass, vine, glow lichen, hanging roots, leaf litter, resin clump, snow).
- Placing stone by clicking the block (`replaceClicked`) or the one beneath (`replaceAdjacent`): the same as the plain
  answer except snow (only one layer is replaced), vines (all but the state with every face), sculk veins (always
  replaced) and rails (16 of 24 states; read on the placed state, which the game reshapes, so verify at
  implementation).

**Change for the fold:** a block-level surface table, not per state; replacement uses the placement answers.

## TQ5 Mobs: go

`results/*/mobs.json`; a 20-health `msm_sample_creatures:archer` and a vanilla zombie (armour 2) for reference, no AI.

- Damage: hand 1, `ruby_sword` 6, iron sword 6 (the zombie takes 0.94 and 5.904 through its armour).
- A hit at 1, 5 or 9 ticks after the first does nothing; at 10, 11 and 20 it lands. The mob's `hurtTime` is 10 after a
  hit and counts down to 0 at 10 ticks. A stronger hit while hurt deals the difference (hand then iron sword at 5
  ticks: 1.576 - 1 = 0.576); a weaker one nothing. The `invulnerableTime` read back stays 0 on both targets
  (the window is visible only as above).
- The cooldown changes a mock player's damage: hitting a second mob 2, 5, 10 and 13 ticks after a sword hit dealt 1.392,
  2.129, 4.587 and 6, which is `damage * (0.2 + 0.8 * s * s)` with `s = min(1, (ticks + 0.5) / (20 / attack speed))`;
  the hand (speed 4) is charged after 5 ticks.
- 0 health to removal: `deathTime` counts 1 to 20, the mob is removed (`KILLED`) at the 20th tick after the killing hit,
  on both targets; drops appear at once.
- Every item's damage and attack speed: 42 vanilla items (swords, axes, pickaxes, shovels, hoes, spears, mace, trident)
  and three project items differ from the hand's 1 and 4 (`items.json`).

## TQ6 Screens: go

- Crafting through the game's recipe lookup (`craft.json`, 32 grids): shaped recipes match anywhere in the grid and
  mirrored, tags match mixed planks, shapeless in any order and place, an extra item gives nothing, remainders come
  back (cake: 3 buckets; honey block: 4 bottles), special recipes work (firework rocket 3, dyed leather, repair 100 and
  200 damage into one sword at 38 damage, map cloning). Project recipes: `maple_planks` from the project log tag,
  `maple_fence`, and **2 by 2 stone gives `ruby_bricks`**, not stone bricks: a project recipe with the same pattern as
  vanilla's wins in the lookup (the reason is not observable; Try it should take the first match in the game's order,
  verify at implementation). Recipe counts by type and class on each target are in `craft.json`.
- Furnace with 8 raw iron and one coal: lit and the coal taken at tick 1, an ingot every 200 ticks, unlit at 1,601.
  Planks as fuel: 300 ticks, one item. A lava bucket leaves the bucket in the fuel slot. Smoker and blast furnace: 100
  ticks an item, the same coal lasting 1,600 ticks (8 items). Beef in a blast furnace: never lit, the fuel kept.
- Project machines (ADR 0075): `fast_furnace` (smelting speed 2) 100 ticks an item, 9 of 9 iron with one coal (the coal
  still lasts 1,600 ticks); `grinder` with coal: cobblestone to gravel every 40 ticks, gravel to flint every 20, 2 wool to
  4 string every 40 (1 wool left), bone without fuel never starts; a machine stays lit until its fuel is spent even with
  nothing to do.
- Clicks through real menus (`menus.json`, `ContainerInput` on a chest, a furnace and a crafting table): shift-click
  from a chest into an empty inventory goes to the hotbar's last slot, and when the inventory has room for 4 only 4
  move (the rest stays); from the inventory into the chest's first empty slot; right-click takes half rounded up (7 gives 4, leaves 3),
  right-click on an empty slot places one; furnace shift-click sends ore to the input, coal to the fuel, and leaves an
  item whose slot is taken; the crafting result: a left click takes one craft (one of each ingredient), again adds to
  the carried stack, shift-click crafts until the ingredients run out (62 tables).
- 26.3 and 26.4 give the same results; only the recipe counts differ.

## TQ7 Portals: go

`results/*/portals.json` (identical on both targets), with `fixtures/sample-portals` and the runtime's own code
(`PortalFrame`, `PortalLighting`, `PortalTravel`, `ExitPortals`):

- Fill (flint and steel on the bottom of `sky_portal`'s frame of `sky_stone`): inside 2 by 3, 3 by 3 (axis z), 4 by 5 and
  21 by 21; without corners; with fire inside. Refused (the igniter's own use happens, a fire on the block): 1 by 3,
  2 by 2, 22 by 3, 2 by 22, stone inside, a stone frame, a gold frame with flint and steel. `ember_portal` with its
  `ember_key` fills both a gold and a copper frame (its tag); the key on a sky frame does nothing. Each use costs the
  igniter one durability.
- `light_portal`: `drift_beacon`'s use beside a drift frame fills it; two blocks away nothing.
- Travel: the gamerules `players_nether_portal_default_delay` 80 and `players_nether_portal_creative_delay` 0; a player
  standing in a portal moved after 82 ticks in survival and 2 in creative (delay + 2), with a portal cooldown of 10 on
  arrival and the same yaw. Exit: `sky_portal` to `sky_realm` built a 2 by 3 portal of `sky_stone` on the ground
  (6 portal, 14 frame blocks) and back into the portal it came from; `drift_portal` (`arrival: surface`) put the player on
  the surface with no portal; `ember_portal` from (5000, 120, 5560) to the Nether built a gold frame at (641, 107,
  700), near an eighth of the position; vanilla's nether portal from (5000, 120, 5480) for comparison arrived at (639,
  100, 686).

## TQ8 LZ4: go

`results/*/lz4.json`. A region file is unchanged: a 4 KiB table of 1,024 big-endian entries (3 bytes sector offset, 1
byte sector count), a 4 KiB table of timestamps, and at `offset * 4096` a chunk: 4 bytes big-endian length (the payload
plus 1), 1 byte compression type, the payload. Type 4 is LZ4, written as an lz4-java block stream of frames:

| Offset in frame | Bytes | Field |
| --- | --- | --- |
| 0 | 8 | magic `LZ4Block` |
| 8 | 1 | token: method in the high nibble (`0x10` raw, `0x20` LZ4), block size in the low (6: 2^(10 + 6) = 64 KiB) |
| 9 | 4 | compressed length, little-endian |
| 13 | 4 | decompressed length, little-endian |
| 17 | 4 | checksum, little-endian: XXH32 of the decompressed bytes, seed `0x9747B28C`, masked to 28 bits |
| 21 | compressed length | an LZ4 block (raw LZ4 block format) |

The stream ends with an empty frame (token `0x16`, lengths and checksum 0). Example (26.3, `r.1.1.mca`, chunk 16, 16):
at byte 8,192 the length 500 and type 4; frame at payload offset 0, token `0x26`, 457 bytes to 2,703; end frame at
offset 478. Chunks above 64 KiB have two data frames (535 of 12,850 on 26.3, the largest 131,119 bytes).

Decoded with `spike-src/py/region_lz4.py` (no library): 42 region files a target, 12,850 chunks on 26.3 and 12,903 on
26.4, **every frame checksum matches** (13,386 and 13,610), so the decoded bytes are the game's. Against the zlib world
of the same seed, 9,876 of 11,605 common chunks (26.3) and 10,845 of 12,903 (26.4) have equal NBT apart from
`LastUpdate` and `InhabitedTime`; the rest differ in pending ticks, generation status and light, because the two
worlds were made by two separate runs. LZ4 chunks are 1.68 times the size of zlib's (36.8 MB against 21.9 MB on
26.3). Type 4 + 128 (an external `.mcc` file) was not seen.

## TQ9 `level.dat`: go with a change

`results/*/level-dat.json`. A single-player world written by a client GameTest after `setworldspawn 5 100 7`,
`spawnpoint @a 1 101 2` and a teleport into the Nether, then closed; the same on 26.3 (DataVersion 5023) and 26.4
(5127, "26.4 Snapshot 7"):

- `level.dat` `Data.spawn = {pos: int[5, 100, 7], dimension: "minecraft:overworld", yaw: 0.0, pitch: 0.0}`; no
  `SpawnX`, `SpawnY`, `SpawnZ`.
- **No `Data.Player`.** `Data.singleplayer_uuid` (an int array of four) names the player's file,
  `players/data/<uuid>.dat` (with `players/advancements/` and `players/stats/`). That file holds `Pos` (doubles),
  `Dimension` (`"minecraft:the_nether"`), `Rotation` (yaw, pitch), `playerGameType` and
  `respawn = {pos: int[1, 101, 2], dimension, yaw, pitch, forced}`.
- The rest of the 26.x layout, the same on both: every dimension under `dimensions/<namespace>/<path>/` with its own
  `region/` and `data/` (the Overworld too), world settings in `data/minecraft/` (`world_gen_settings.dat`,
  `game_rules.dat`, `weather.dat`, `world_clocks.dat` and others). A dedicated server writes the same `players/data/`
  and no `singleplayer_uuid`.

**Change for the fold:** ADR 0147's "Where I last stood from the single-player player in `level.dat`" reads
`players/data/<singleplayer_uuid>.dat` instead (`@msm/interop`'s convert code already knows this pair; the area
reader already knows `dimensions/`).

## TQ10 Held and worn: go

`results/*/held.json`: `msm_sample_mod:ruby_purse` (`while_held`, either hand, every 10 ticks, gives a ruby) and
`ruby_crown` (`while_worn`, every 10 ticks, night vision 300 ticks), 45 ticks each case.

- Fires: purse in the main hand, in the off hand, crown on the head, purse and crown together (both). Never: purse in a
  hotbar slot not selected, in the main inventory, crown held in the hand.
- Ticks: every firing on both targets was on a tick with `(gameTime + player id) mod 10 == 0`, five times in 45 ticks,
  as the runtime's `MsmItem` says; the first firing comes up to 10 ticks after the item is put there, by that phase.

## Deviations from the brief

- Dedicated servers with a `javac`-built probe mod (B1076's way) instead of GameTest classes in a scratch
  `engine-mod`, for TQ1 to TQ8 and TQ10: the real `ServerPlayer`, menus, portals and region writing, and no Gradle build
  for the server side. TQ9 is a client GameTest as the brief asks.
- TQ5: the mob is `msm_sample_creatures:archer` (20 health) rather than `fixtures/sample-mob`, with a vanilla zombie
  beside it; the hits are `ServerPlayer.attack`, so the cooldown and the hurt window are the game's own.
- TQ8: the zlib copy is a second world of the same seed, not the same world converted; the frame checksums prove the
  decoding instead.
- The raw sweeps (10 MB a target) are not committed; their packed encoding and summaries are.

## Files

- `results/mc-26.3/`, `results/mc-26.4/`: `states-summary.json`, `states-packed.json` (26.3) and `states-diff.json`
  (26.4), `b910-shapes.json`, `light.json`, `items.json`, `mobs.json`, `craft.json`, `cook.json`, `menus.json`,
  `portals.json`, `lz4.json`, `level-dat.json`, `held.json`, and on 26.4 `sound-sets-vs-target.json`.
- `spike-src/`: the probe mod (`mod/`, the per-version seam `mc/<version>/Sounds.java`, `fabric.mod.json`,
  `build_mod.sh`), `run.py`, `export.sh`, the client GameTest, the Python and TypeScript analysis. Kept as text; never
  built into the mod.
