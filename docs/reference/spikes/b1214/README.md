# B1214: Try it and redstone facts on the 26.4 release

Plan brief B1214 (the 26.4 plan, folded into ADR 0149 "Close (B1217)"; ADR 0149 D2 and D4), 2026-12-10. Every Try it and
redstone fact measured on 26.4-snapshot-7 was measured again on the release (26.4, 2026-12-08,
Mojang's version manifest) by the GameTest or tool that made it, on a production Fabric server
(Loader 0.20.1, Fabric API 0.169.3+26.4, JDK 25), and B1212's dispense types were played on the
game. Only counts, ids and states are recorded here; no Mojang file is committed.

## What was run

| Run | Command (from `engine-mod/`) | Result |
| --- | --- | --- |
| Block state sweep, record | `./gradlew -p parity blockStateSweepParity -Pmc=26.4 -PupdateBlockStates`, then `node tools/measure-block-states/index.ts` | 3 lines of `measured.jsonl` moved (below); `measured.generated.ts` rewritten by the tool (3,276 bytes); 26.3's modules as committed |
| Block state sweep, check | the same without `-PupdateBlockStates`, on 26.4 and 26.3 | green on both |
| Push sweep | `./gradlew -p parity pistonSweepParity -Pmc=26.4` and `-Pmc=26.3` | green: 1,361 of 1,361 blocks on 26.4 (1,307 of the registry, 54 project blocks, 4,083 tries), 1,336 of 1,336 on 26.3; `redstone-sweep.ts` unchanged |
| Redstone parity, record | `./gradlew -p parity redstoneParity -Pmc=26.4 -PupdateRedstoneParity` | 176 cases (168 vanilla, 4 project blocks, 4 dispense) played twice, no case differing between the runs |
| Redstone parity, check | the same without the update, on 26.4 and 26.3 | 26.4: 168, 4 and 4 of 4 as recorded; 26.3: 168 and 4 as recorded, the dispense test played nothing (the game has no dispense behaviours) |
| Structures parity | `./gradlew -p parity structuresParity -Pmc=26.4` and `-Pmc=26.3` after `node fixtures/structures-parity/lower.ts` | green on both against the committed sections (36 assembly and 4 processor entries) |
| Sim parity | `./gradlew runGameTest -Pmc=26.4 -PupdateSimParity`; `./gradlew build -Pmc=26.4` | `scenarios.json` unchanged (163 scenarios); 971 of 971 required GameTests, 1,564 JUnit tests |
| Geo parity | `GeoParityTest` in `./gradlew build -Pmc=26.4` | green |

## What moved on the release

- **Preview facts:** one sound type more, `fire` (break `block.fire.extinguish`; step, place, hit
  and fall wool's; volume and pitch 1), and `minecraft:fire` and `minecraft:soul_fire` use it in
  place of `wool`. No shape, light, flag, fluid, item damage, speed or fuel changed. This is the
  138th sound set B1210 counted from the release's data, and it makes
  `packages/targets/all/test/preview-facts.test.ts` green again.
- **Redstone:** nothing. Against snapshot-7's recording, 170 of the 172 earlier cases kept their
  trace exactly; `tnt` and `things_tnt` differ only at crater blocks outside their `compareOnly`
  (2 and 13 states, random in the game as before). No case or decoded fact differed, so the B900
  facts (`redstone.ts`), the B1076 sweep (`redstone-sweep.ts`), the B1184 vibration facts
  (`redstone-vibrations.ts`) and the frame facts (`preview-facts/frames.ts`, `solid-flips.ts`)
  keep their values; each module's header now names the release.
- **Structures:** the lowered templates carry data version 5136; the game assembled and processed
  them exactly as before.
- **Sim and geo parity:** nothing.

## Dispense behaviours on the game (B1212's types)

`fixtures/redstone-parity/builds/dispense.json`, project items in
`fixtures/redstone-parity/targets/mc-26.4/` (one item a first-level type, the block
`b1214:placed`, the behaviour file `b1214:pack`), packed into the redstone fixture jar for 26.4
only. What the game did and the preview's three corrections are in
`fixtures/redstone-parity/README.md` ("B1214: dispense behaviours"). The parity case behind each
first-level type (ADR 0119 D1 for B1212's live view):

| Type | Case and lane |
| --- | --- |
| `drop_item` | `dispense_project_items` z 0; `dispense_dropper` z 4 (the dropper's fallback) |
| `shoot_projectile` | `dispense_project_items` z 4 (a plain project item is kept, so said) |
| `place_block` | `dispense_project_items` z 8, and z 12 passing over to `drop_item` |
| `ignite` | `dispense_fire_and_tnt` z 0 (fire), z 4 (TNT), z 8 (campfire) |
| `spawn_tnt` | `dispense_fire_and_tnt` z 12 |
| `fill_bucket` | `dispense_buckets_and_bottles` z 0 (project item), z 4 (bucket) |
| `empty_bucket` | `dispense_buckets_and_bottles` z 8 (project item, passing over to `drop_item`), z 12 (water bucket) |
| `fill_bottle` | `dispense_buckets_and_bottles` z 16 (project item), z 20 (glass bottle) |
| `insert_into_container` | `dispense_project_items` z 16 and z 20; `dispense_dropper` z 0 and z 8 |

## Counts

- Preview through the signal engine (`packages/sim/test/redstone-parity.test.ts`): 335 of 348
  runs tick for tick (166 of 172 on 26.3, 169 of 176 on 26.4; snapshot-7: 331 of 344, 165 of 172 on
  26.4); the same 13 named.
- First paint from an empty `app/out` on this brief's base and after: 5,623,631 bytes both;
  renderer 22,362,416 to 22,363,192 bytes (+776, the lazy preview facts and `@msm/sim`).

## Not measured here

The game's sounds, particles and the client's drawing of any of this (in-game checks, as in
`fixtures/redstone-parity/README.md`); dispense types the preview only says (equipping, shearing,
brushing, growing plants and the rest) were not cased, as ADR 0149 D4 asks only the first level.
