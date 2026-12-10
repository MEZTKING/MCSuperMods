# Sample buildings

One building from every format Copy a building reads, made into a project and checked on the game (B1130; ADR 0145 A1, A3, A4, A16). Everything here but this file and `make_fixture.ts` is generated:

```sh
node fixtures/sample-buildings/make_fixture.ts
```

The script prints the counts and what each reader said. It is deterministic: run twice, it writes the same bytes.

## The buildings

| Building | From | Size | Blocks | Pieces |
|---|---|---|---|---|
| `regions` | `sources/regions-roundtrip.litematic`: three Litematica regions (one of negative size with a chest and an armour stand, one of 300 states at 9 bits an entry), the CQ1 round trip of `sources/regions.litematic` through `writeLitematic` | 31×19×26 | 2,811 | 1 |
| `cottage` | `sources/cottage.schem`, Sponge 3 by `writeSchem`: a floor, walls, windows, a door, a chest of bread and iron, a sign, a red bed, a bell, a lantern, two glowstones, a roof | 12×9×12 | 604 | 1 |
| `tower` | `sources/tower.schem`, Sponge 2 written by hand, with a chest | 5×9×5 | 162 | 1 |
| `named` | `sources/named.schem`, Sponge 1 with 36 named states as 1.12 wrote them | 11×1×11 | 36 | 1 |
| `legacy` | `sources/legacy.schematic`, MCEdit: 40 id and data pairs and the facts' block entity cases (a bed, a skull, a pot, a banner, a note block, a chest) | 16×3×16 | 48 | 1 |
| `well` | `sources/well.nbt`, a vanilla structure file of logs and slabs | 5×5×5 | 60 | 1 |
| `keep` | made in memory only (51,200 blocks of every stable state), never in `content/` | 40×32×40 | 51,200 | 4 (two parts) |
| `hut` | `sources/hut.obj` and `hut.mtl`, voxelised with a small made-up colour table (the real one needs the user's jar) | 12×11×9 | 716 | 1 |
| `plan` | `sources/cottage-plan.json`, a gable plan | 11×7×8 | 232 | 1 |
| `shed` | a box of a made-up save (a chest, an item frame, an armour stand), written into a temporary folder and read by the `readWorldBox` job | 9×7×8 | 201 | 1 |

Every source is read through the app's own copy-building jobs (`app/src/main/copy-building/jobs.ts`), as the Copy a building dialog reads it, and made into elements by `makePieces`. The script checks each building against its source block for block, and the legacy pairs (47 checks) and named states (36) against the facts of both targets. Only states the same on both targets and stable in the game are used: no lit states (lit redstone ore goes out on a random tick), and none of the blocks that change by themselves or by their neighbours (pistons, observers, grass, nylium and the like).

## What is generated

- `content/` and `msm.project.json`: the project (`keep` left out).
- `lowered/<target id>/`: the project lowered for each target as a data pack (`pack.mcmeta`, the pieces, every building's function, its three turned ones and their parts), 137 files a target (each building's entry, its parts and its last step, plain and turned three ways).
- `sources/`: the files above.
- `expectations.json`: for every building and turn, the box `place template` of its pieces must give: `from` (the box's lowest corner from where the function runs), `size`, `palette` and `cells` (raw deflate of little-endian 16-bit numbers, `x + sx * (z + sz * y)`: 0 not checked, 1 air, then the palette), the block entities with their items, the entities, and `known`: game states that differ from the building's for a reason written beside them.

`known` holds one entry today (B1130's finding F3): the plan's four glass panes under the eaves are joined to the roof by the game (a `place template` that is not strict updates their shapes), so the game's state is expected there, on every turn.

`legacyChestItems` in the script's output is `same: false` (finding F4): the MCEdit reader keeps a chest's 1.12 items (`Count`, `Damage`, `minecraft:wool`) and the game does not convert them, so those items are not checked.

## Where it is checked

- `engine-mod/parity`'s `SampleBuildingsParityTest` (`./gradlew -p parity sampleBuildingsParity -Pmc=<mc>`): every building's four functions on loaded land, every block, block entity and entity; `keep` twice at once; the cottage's and `keep`'s four functions over land not loaded, built whole with no marker or forceloaded chunk left (B1130's F1 and F2, required since B1130b); `keep` plain and turned with chunks forceloaded before it ran, still forceloaded after (F5).
- `tools/run-fabric-server/vanilla-buildings.ts`: the cottage written into a closed save by the region writer, against the same cottage built by the game (its spot's chunk, forceloaded before, still forceloaded after); the villagers; Take it back out, the light of the chunks beside the box included (F6, B1130b).
- `tools/run-paper-server`'s `sample-buildings` suite: the well read back out of each dimension of a world a Paper server saved.

## On the 26.4 release (B1215, 2026-12-10)

`make_fixture.ts` run again on the release target: `lowered/mc-26.4/` moved only in `pack.mcmeta` (data pack 129) and the pieces' `DataVersion` (5136); `expectations.json` and both targets' checks the same. `SampleBuildingsParityTest` on Minecraft 26.4, the release: 13 of 13 green (3 min 1 s beside other builds). `vanilla-buildings.ts --target mc-26.4` on the release's vanilla server: green (the cottage written, a write into an unfinished chunk refused, the villagers' beds and bells, light and height maps of 16 chunks the same, Take it back out). `tools/measure-building-facts` on the release's server gave the same packed facts as on snapshot-7, byte for byte.
