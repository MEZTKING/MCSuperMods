# Verify mc-1.21.11 (1.21.11)

Made by `tools/new-target --older` on 2026-12-16 from `mc-26.3`; worked through by B1375 the same day. Every hand-verified fact of the tool's list (sections 1 and 3 as it wrote them) is now read again for 1.21.11 and recorded in `CHANGES.md` with its date and source, or left out with its feature there, or marked "(verify at implementation)" where only a 1.21.11 server or client can read it. What remains is below, each with the brief or reserve that owns it. Delete this file when nothing is left (ADR 0136 D11).

## 0. Left out: measured on 26.x

The facts and hooks left out, with their features and the reserves that may bring them back, are listed in `CHANGES.md` ("Left out, with their features"). Four have no reserve named in ADR 0158 D9 yet: `client`, `placeTemplate`, `gameRules.defaults` and `loadConversionFacts` (a note for the plan).

## 1. Read on a 1.21.11 server or client (verify at implementation)

- [ ] `commands.forms` and `commands.fragments`: run on a 1.21.11 server (B1394's server check); today checked by the offline checker in 1.21.11's shapes only.
- [ ] `worlds`: the void biome, floating islands, the fixed placement and the first-join criterion on a 1.21.11 server.
- [x] `dataForms`: measured on a vanilla 1.21.11 server on 2026-12-16 and put back (B1398; `CHANGES.md`).
- [ ] Structure template palette keys at data version 4671 on a 1.21.11 server.
- [ ] `vehicles`: the move-vehicle check with the runtime on 1.21.11 (B1393).
- [ ] `controls`: a dump in a running 1.21.11 client with the runtime (B1380).
- [ ] `entities.projectileItems`: the item classes, read again with the runtime's overlay (B1376).
- [ ] The runtime's notes of mc-26.3's list (mob effects F1 to F9, R1 to R12, V4 to V6, P1, P3, A5): read by the overlay briefs as they port each class (B1376, B1393, B1380).

## 2. Facts from upstream services (B1382)

- [x] `fabric`: Loader `0.20.1`, Fabric API `0.141.7+1.21.11`, `fabric.apiModrinth`, `fabric.gradle` `9.8.2`, `fabric.minecraftDependency` `~1.21.11`, read again on 2026-12-16 and put in `src/target.ts` (B1382; `CHANGES.md`). Loom stays `1.19.3` as `engine-mod/versions/1.21.11.properties` pins it (B1374; the tool had drafted `1.20.2`); check 6 holds the two equal.

## 3. Formats, folders and the library on this target

- [ ] The 26.x formats 1.21.11 reads differently: converters in `src/formats/` and `convertLowered` (B1377).
- [ ] Kinds whose folder this target lacks refuse in words; templates offered only where the folder exists (B1394).
- [ ] The plugins' and exporters' 1.21.11 golden cases, and the `examples/` mirror on this target (B1377, B1394).
- [ ] `tools/coverage-check`: rows for the renamed `worldgen/configured_feature` and `configured_carver` (B1378).
- [ ] `@msm/terrain` on 1.21.11's names and the End's ground (B1378).

## 4. The change set in mc-26.3 (B1381)

The tool wrote the generated half into `packages/targets/mc-26.3/` (2,041 changes, 1,252 needing a person; vanilla files 4,298 added, 422 removed, 110 moved, 4,989 changed). B1375 did not commit it; B1381 regenerates it (`node tools/diff-targets/index.ts --from packages/targets/mc-1.21.11 --to packages/targets/mc-26.3 ...`) and wires it:

- [ ] `packages/targets/mc-26.3/src/changes/curated.ts`, `src/changes/index.ts`, `src/vendored.ts`, `src/migrate.ts`, `src/removed-ids.ts`.
- [ ] `previous: 'mc-1.21.11'` in mc-26.3's `src/target.ts`, and `loadChanges` answering the merged set.

## 5. The runtime and parity (B1376, B1393, B1380, B1395)

- [ ] `cd engine-mod && ./gradlew build -Pmc=1.21.11` and the parity build; `tools/run-fabric-server` with the 1.21.11 runtime jar.
