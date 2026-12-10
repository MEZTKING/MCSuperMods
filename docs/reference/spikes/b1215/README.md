# B1215: world, building, conversion and key facts on the 26.4 release

ADR 0149 D2 for world generation, the World designer, Copy a building, Convert a world and the controls: every fact of
those areas that was measured on 26.4-snapshot-7 measured again on Minecraft 26.4, the release of 2026-12-08, on
2026-12-10, on the cloud machine (4 shared cores, 15 GB, other workers' builds beside every run). JDK 25.0.5, Fabric
Loader 0.20.1, Fabric API `0.169.3+26.4`, the Loom cache's release client and server jars. Clean room: the GameTests,
tools and the throwaway client GameTest call public methods only; vanilla files were read in memory; nothing here is a
vanilla file (paths, ids, counts and hashes only).

## What was run

| What | Command | Result |
|---|---|---|
| Worldgen parity | `./gradlew -p parity worldgenParity -Pmc=26.4` | 29 dimensions the same as snapshot-7; carved cells differ in `caves_plains` and `nether_wastes`; rewritten with `-PupdateWorldgenParity`, then green |
| The vanilla step | `worldgenVanilla -Pmc=26.4`, then `@msm/terrain`'s `vanilla-parity.test.ts` | 11 of 11; all but the End: biomes 98.40 %, cells 99.15 %, height exact 98.63 % |
| The engine over the fixture | `@msm/terrain` `parity.test.ts`, `carvers-parity.test.ts` with the release jar | 99 of 99 |
| World designer parity | `./gradlew -p parity worldDesignerParity -Pmc=26.4` | the Nether designs differ; rewritten with `-PupdateWorldDesignerParity`, then green |
| The engine over the designs | `@msm/terrain` `design-parity.test.ts` | 148 passed, 2 skipped |
| Designer facts | `src/facts_release.py` (B920's S12 script on the release jar) | `results/facts-mc-26.4.json`: every value as on snapshot-7 |
| Building facts | `node tools/measure-building-facts/index.ts` | both targets' packed facts byte for byte as before |
| Bedrock block tables | `node tools/measure-bedrock-blocks/index.ts` | both targets' tables byte for byte as before (26.4's are derived from 26.3's) |
| Sample buildings | `./gradlew -p parity sampleBuildingsParity -Pmc=26.4`; `tools/run-fabric-server/vanilla-buildings.ts --target mc-26.4` | 13 of 13; the region writer green |
| World converter parity | `node tools/run-fabric-server/world-converter-parity.ts --write --keep` | the 26.4 routes green; the 26.3 `bedrock` route under one floor (load; see the fixture's README) |
| The handover facts | `save_check.ts` (scratch, the tools' own readers) over the kept worlds | data version 5136, status key `status`, biomes one entry a block |
| The key dump | a throwaway client GameTest (`src/KeyDumpClientGameTest.java.txt`), `./gradlew runClientGameTest -Pmc=26.4` under Xvfb | one new control, `key.repeatRecipeOrTrade` (R) |
| Chunker | `git ls-remote --tags`, a shallow fetch of its main branch | 1.21.0 is still the newest release; main has an unreleased Java 26.4 format |

## What moved

- **The data files.** `results/data-files-snapshot-7-to-release.json` (`src/data_files_diff.py`): 33 files added (the 27
  dispense behaviours, `block_sound_set/fire`, `block_transformer/honeycomb`, three block tags, one damage type tag),
  none removed, 11 changed. Of the changed, the seven vanilla noise settings differ only in their `debug_functions`
  labels (`src/noise_settings_diff.py`); no density function, noise, biome, parameter list, carver, feature or structure
  file changed. So the 26.4 jar holds 1,643 files under the terrain preview's folders (1,640 on snapshot-7).
- **Carving near a roof.** The release carves as 26.3 does where the land has a roof, and snapshot-7 carved 2.7 to 3.1 %
  more there (`src/carved_summary.py`): `caves_plains` 203,541 cells over ten seeds (snapshot-7 209,146, 26.3 203,563),
  `nether_wastes` 480,025 (495,211, 480,038); the open overworld sources within 20 cells of snapshot-7. The carvers'
  files did not change, so this is the game's code. The World designer's Nether designs follow (12 of them rewritten).
  The engine's long-run ratio for 26.4's `nether_wastes` is now 0.874, the default's, so the hold of 0.847 in
  `packages/terrain/test/parity.test.ts` is no longer needed (not this brief's file).
- **The controls.** `key.repeatRecipeOrTrade` (R, `minecraft:inventory`) is new: R is also the runtime's vehicle fire
  key, so the runtime keys are no longer free of vanilla's plain keys on 26.4 (named in `mc-26.4/test/target.test.ts`).
  `key.debug.environmentAttributeOptions` (F3+5) is registered but is in neither `Options.keyMappings` nor
  `Options.debugKeys`; `key.debug.fpsCharts` and `key.debug.improvedTransparency` keep their names (the release's
  vanilla-mcdoc `Keybind` enum swaps them for `key.debug.fps` and `key.debug.environmentAttributeOptions`).
- **The handover facts.** `save.dataVersion` 5127 to 5136 (the release's saves and client).

## What held

The fixture land and biome cells of `worldgen-parity` (29 dimensions) and `world-designer-parity` (every overworld and
End design); `terrainPreview.approximate` (`biome_layout` and `end`: the checkerboard's cells 90.33 % through the
engine, 89.83 % in the vanilla step); the designer facts; the building facts; the block tables; the conversion's status
key, biome storage and the route through 26.3; every key name and code table.
