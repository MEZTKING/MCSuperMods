# Verify mc-1.21.11 (1.21.11)

Made by `tools/new-target --older` on 2026-12-16 from `mc-26.3`; worked through by B1375 the same day. Every hand-verified fact of the tool's list (sections 1 and 3 as it wrote them) is now read again for 1.21.11 and recorded in `CHANGES.md` with its date and source, or left out with its feature there, or marked "(verify at implementation)" where only a 1.21.11 server or client can read it. What remains is below, each with the brief or reserve that owns it. Delete this file when nothing is left (ADR 0136 D11). At the close B1385 (2026-12-16) two lines stay open: `worlds` on a 1.21.11 server and `controls` (ADR 0158 "Close (B1385)", F9 and F10).

## 0. Left out: measured on 26.x

The facts and hooks left out, with their features and the reserves that may bring them back, are listed in `CHANGES.md` ("Left out, with their features"). Four have no reserve named in ADR 0158 D9 yet: `client`, `placeTemplate`, `gameRules.defaults` and `loadConversionFacts` (a note for the plan).

## 1. Read on a 1.21.11 server or client (verify at implementation)

- [x] `commands.forms` and `commands.fragments`: the sample data pack's functions run on a vanilla 1.21.11 server (B1394) and the 19 sample games' 1.21.11 data packs load there together with no error (B1398); ticked at B1385.
- [ ] `worlds`: the void biome, floating islands, the fixed placement and the first-join criterion on a 1.21.11 server.
- [x] `dataForms`: measured on a vanilla 1.21.11 server on 2026-12-16 and put back (B1398; `CHANGES.md`).
- [x] Structure template palette keys at data version 4671: MSM's structures placed on a 1.21.11 GameTest server, structures parity 2 of 2 (B1383b); ticked at B1385.
- [x] `vehicles`: `MsmVehicleClientGameTest` passes on 1.21.11 after the interpolation fix (B1395b), sample vehicles parity 15 of 15 (B1383); ticked at B1385.
- [ ] `controls`: left out (`CHANGES.md`); a dump in a running 1.21.11 client with the runtime would bring it back (ADR 0158 "Close (B1385)", F9).
- [x] `entities.projectileItems`: the item classes read again by the overlay (B1376, `Projectiles`); the 783 required GameTests pass on 1.21.11 (B1395b); ticked at B1385.
- [x] The runtime's notes of mc-26.3's list (mob effects F1 to F9, R1 to R12, V4 to V6, P1, P3, A5): read by the overlay briefs as they ported each class (B1376, B1393, B1380, B1395b); ticked at B1385.

## 2. Facts from upstream services (B1382)

- [x] `fabric`: Loader `0.20.1`, Fabric API `0.141.7+1.21.11`, `fabric.apiModrinth`, `fabric.gradle` `9.8.2`, `fabric.minecraftDependency` `~1.21.11`, read again on 2026-12-16 and put in `src/target.ts` (B1382; `CHANGES.md`). Loom stays `1.19.3` as `engine-mod/versions/1.21.11.properties` pins it (B1374; the tool had drafted `1.20.2`); check 6 holds the two equal.

## 3. Formats, folders and the library on this target

- [x] The 26.x formats 1.21.11 reads differently: converters in `src/formats/` and `convertLowered` (B1377, B1377b, B1377c, B1377d, B1383b).
- [x] Kinds whose folder this target lacks refuse in words; templates offered only where the folder exists (B1394).
- [x] The plugins' and exporters' 1.21.11 golden cases, and the `examples/` mirror on this target (B1377, B1394; every example moved 26.4 to 1.21.11 and back equal, B1381).
- [x] `tools/coverage-check`: rows for the renamed `worldgen/configured_feature` and `configured_carver` (B1378: `dataRenamed` honoured, exit 0).
- [x] `@msm/terrain` on 1.21.11's names and the End's ground (B1378, `src/legacy.ts`).

## 4. The change set in mc-26.3 (B1381)

The tool wrote the generated half into `packages/targets/mc-26.3/` (2,041 changes, 1,252 needing a person; vanilla files 4,298 added, 422 removed, 110 moved, 4,989 changed). B1375 did not commit it; B1381 regenerates it (`node tools/diff-targets/index.ts --from packages/targets/mc-1.21.11 --to packages/targets/mc-26.3 ...`) and wires it:

- [x] `packages/targets/mc-26.3/src/changes/curated.ts`, `src/changes/index.ts`, `src/vendored.ts`, `src/migrate.ts`, `src/removed-ids.ts` (B1381; the set regenerated at 2,070 changes and vendored in `vendor/changes/`).
- [x] `previous: 'mc-1.21.11'` in mc-26.3's `src/target.ts`, and `loadChanges` answering the merged set (B1381).

## 5. The runtime and parity (B1376, B1393, B1380, B1395)

- [x] `cd engine-mod && ./gradlew build -Pmc=1.21.11` (783 of 783 required GameTests, 17 of 17 client GameTests; B1395b) and the parity build (B1383); `tools/run-fabric-server` with the 1.21.11 runtime jar and the sample mod's content jar (B1382).
