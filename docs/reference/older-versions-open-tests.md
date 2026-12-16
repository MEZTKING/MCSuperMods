# Older versions: the open 1.21.11 test cases

B1375b, 2026-12-16 (ADR 0158, `docs/PLAN-older-versions.md`). B1375 added `mc-1.21.11` to `builtInTargets`, so every test that runs on each built-in target runs on 1.21.11 too. B1375b scoped the tests of a feature built on a fact 1.21.11 leaves out by design (`packages/targets/mc-1.21.11/CHANGES.md`, "Left out, with their features") to the targets that have the fact, by the fact's presence, with a test of what 1.21.11 does instead. The tests below are the rest: each 1.21.11 case is expected to pass once the brief named lands, so each list is that brief's exit criteria. A test leaves the list when it passes; none is skipped, filtered or loosened meanwhile, and the 26.3 and 26.4 cases are unchanged.

Run each package with `pnpm --filter <package> test -- --maxWorkers=2`. A test named "(the whole file)" fails while the file loads.

## Totals

| Brief | Open tests | By package |
|---|---:|---|
| B1377 | 684 | `@msm/app` 22, `@msm/exporters` 67, `@msm/plugin-blocks-items` 328, `@msm/plugin-controls` 7, `@msm/plugin-datapack` 83, `@msm/plugin-entities` 54, `@msm/plugin-games` 42, `@msm/plugin-models-anim` 5, `@msm/plugin-resourcepack` 14, `@msm/plugin-scripting` 13, `@msm/plugin-structures` 7, `@msm/plugin-worldgen` 42 |
| B1379 | 21 | `@msm/app` 21 |
| B1382 | 105 | `@msm/app` 7, `@msm/exporters` 76, `@msm/plugin-blocks-items` 5, `@msm/plugin-rules` 17 |
| B1384 | 7 | `@msm/app` 7 |
| B1394 | 513 | `@msm/app` 6, `@msm/exporters` 478, `@msm/plugin-blocks-items` 1, `@msm/plugin-datapack` 16, `@msm/plugin-entities` 2, `@msm/plugin-library` 1, `@msm/plugin-worldgen` 9 |
| All | 1330 | |

## B1377, the 1.21.11 formats and the lowered files

### `@msm/app`, `app/test/components/ai-schema-summary.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| kind_schema for batch 2 (ADRs 0098 to 0100, B484) renders every environment attribute of minecraft:dimension_type on mc-1.21.11 | the test reads 26.x's dimension type fields (`default_clock`); 1.21.11's dimension type differs |

### `@msm/app`, `app/test/components/form-coverage.test.tsx` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| SchemaForm worldgen coverage (mc-1.21.11) keeps minecraft:worldgen/biome within 0 JSON fallbacks | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| SchemaForm worldgen coverage (mc-1.21.11) keeps minecraft:worldgen/feature within 0 JSON fallbacks | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| SchemaForm worldgen coverage (mc-1.21.11) keeps minecraft:worldgen/placed_feature within 0 JSON fallbacks | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/app`, `app/test/components/showcase/example-files.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| exampleFiles lowers the wood set for the showcase namespace with no problem on both targets | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence |

### `@msm/app`, `app/test/components/showcase/flow-clips.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every flow clip flow-custom_ore validates and plays to its end on mc-1.21.11 | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence |
| every flow clip flow-tree validates and plays to its end on mc-1.21.11 | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence |

### `@msm/app`, `app/test/components/showcase/showcases.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every clip crop plays to its end on mc-1.21.11 | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence |
| every clip wood-set plays to its end on mc-1.21.11 | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence |

### `@msm/app`, `app/test/components/studios/blocks-items/addition-studios.test.tsx` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| additions model finds the simple pool shape in every built-in target | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/app`, `app/test/components/studios/worldgen/plain-split.test.tsx` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| B1193: no field lost with every More options open Tree on 1.21.11 | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| B1193: the default view is plain Tree on 1.21.11 | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |

### `@msm/app`, `app/test/components/studios/worldgen/tree-feature-studio.test.tsx` (9)

| Test | Why it fails on 1.21.11 today |
|---|---|
| Tree Feature Studio for mc-1.21.11 adds a decorator of a vendored type | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| Tree Feature Studio for mc-1.21.11 edits and removes an existing decorator | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| Tree Feature Studio for mc-1.21.11 fills in the leaf state when the leaves block is project leaves | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| Tree Feature Studio for mc-1.21.11 offers See it on the map and Walk in it (B587) | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| Tree Feature Studio for mc-1.21.11 offers exactly the vendored placer types | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| Tree Feature Studio for mc-1.21.11 offers to fill in a missing leaf state | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| Tree Feature Studio for mc-1.21.11 replaces the trunk placer with the new type and its required settings | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| Tree Feature Studio for mc-1.21.11 shows the below-trunk reference and switches it to one block | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| Tree Feature Studio for mc-1.21.11 switches a block provider to a registered provider from the registry | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |

### `@msm/app`, `app/test/surprise.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| Home tiles: the library starters they add (ADR 0086 D8) adds each tile starter to a mod with no errors on mc-1.21.11, one undo step each | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/block-item-id.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| block item ids in the vanilla data pack leaves out files naming the seeds and makes tag entries optional (mc-1.21.11) | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/games-skyblock.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| a void Skyblock on mc-1.21.11 validates and exports its vanilla packs with zero problems | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/live-views-fixture.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| live views parity fixture mc-1.21.11 exports exactly the committed lowered data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/particle-vanilla-pack.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| particles in the vanilla packs exports a project without particles byte for byte as before (mc-1.21.11) | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| particles in the vanilla packs leaves out what names the particle and keeps the function (mc-1.21.11) | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/portal-vanilla-pack.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| portals in the vanilla data pack keeps the dimension and the way in, makes the tag entry optional (mc-1.21.11) | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-client.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample client export (mc-1.21.11) holds the definitions, screens, models and the script, all valid | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample client export (mc-1.21.11) validates every element with zero problems | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-community-games.golden.test.ts` (17)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample community games export (mc-1.21.11) capture-the-flag exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) duels exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) game-night exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) hide-and-seek exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) king-of-the-hill exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) lifesteal exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) murder-mystery exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) one-block exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) prison exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) sky-battles exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) sky-battles validates every element with zero problems | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) skyblock exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) skyblock validates every element with zero problems | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) spleef exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) survival-games exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) survival-games validates every element with zero problems | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample community games export (mc-1.21.11) tnt-run exports the vanilla data pack with no problem above info | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-creatures.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample creatures export (mc-1.21.11) holds the definitions, models, functions and the saddle tag, all valid | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-machines.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample machines export (mc-1.21.11) holds the definitions, recipes, loot tables, models and functions, all valid | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample machines export (mc-1.21.11) leaves the machine recipes and block loot out of the vanilla data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample machines export (mc-1.21.11) validates every element with zero problems | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-mob.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mob export (mc-1.21.11) validates every element with zero problems | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-mobs-and-commands.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mobs and commands export (mc-1.21.11) holds the definitions (valid), the script and the companions of the fluids, mobs and boat | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample mobs and commands export (mc-1.21.11) keeps the pictures in the vanilla resource pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample mobs and commands export (mc-1.21.11) keeps the trades, the dialog and the vanilla tags in the vanilla data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-mod.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mod export (mc-1.21.11) holds the expected files, and every msm definition validates | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample mod export (mc-1.21.11) validates every element with zero problems | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |

### `@msm/exporters`, `packages/exporters/test/sample-particles.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample particles export (mc-1.21.11) holds the definitions (valid), the descriptions, the frames and the script | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample particles export (mc-1.21.11) keeps the descriptions and frames in the vanilla resource pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample particles export (mc-1.21.11) keeps the function with a warning and leaves out the loot tables in the vanilla data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-plants-and-storage.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample plants and storage export (mc-1.21.11) holds the definitions (valid), the companions and the pictures | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample plants and storage export (mc-1.21.11) keeps the pictures in the vanilla resource pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample plants and storage export (mc-1.21.11) leaves out the loot tables and the runtime layer in the vanilla data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-portals.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample portals export (mc-1.21.11) holds the definitions, portal states and models, tags and the dimension, all valid | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample portals export (mc-1.21.11) keeps the dimension and the functions in the vanilla data pack, portals optional | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-rules.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample rules export (mc-1.21.11) compiles plain rules to actions and the others to three type-checked scripts | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample rules export (mc-1.21.11) expands with no problems and passes every project validator with no problems at all | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample rules export (mc-1.21.11) holds the definitions (valid) with the rules events and the generated scripts | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample rules export (mc-1.21.11) leaves the rules and the loot tables out of the vanilla data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample rules export (mc-1.21.11) leaves the rules out of the vanilla resource pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-script.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample script export (mc-1.21.11) holds the definitions and every script as ES5 JavaScript | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-vanilla-blocks.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample vanilla blocks export (mc-1.21.11) compiles the rules (the /greet one into its event) and type-checks both scripts | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample vanilla blocks export (mc-1.21.11) expands with no problems and passes every project validator with no problems at all | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample vanilla blocks export (mc-1.21.11) holds the definitions (valid), the companions, the pictures and the tab | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample vanilla blocks export (mc-1.21.11) keeps the pictures and the writing-screen pictures in the vanilla resource pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample vanilla blocks export (mc-1.21.11) leaves out the loot tables and keeps the macro function in the vanilla data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-vehicles.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample vehicles export (mc-1.21.11) carries no vehicle, key or HUD definition in the vanilla resource pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample vehicles export (mc-1.21.11) holds the definitions (valid), the models, the pictures, the keys and the script | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample vehicles export (mc-1.21.11) leaves the mod items out of the vanilla data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-villagers-and-fluids.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample villagers and fluids export (mc-1.21.11) expands with no problems and passes every project validator with no problems at all | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample villagers and fluids export (mc-1.21.11) holds the definitions (valid), the profession pictures, the liquid models and the fluid tags | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample villagers and fluids export (mc-1.21.11) keeps the pictures in the vanilla resource pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample villagers and fluids export (mc-1.21.11) keeps the trades, sets, tags and the Glow Moon in the vanilla data pack | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/exporters`, `packages/exporters/test/sample-worldgen.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample worldgen export (mc-1.21.11) data zip has the recorded SHA-256 in two time zones | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample worldgen export (mc-1.21.11) exports structure templates that read back with the same block counts | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample worldgen export (mc-1.21.11) fails the chain walk on a copy with a pool removed | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample worldgen export (mc-1.21.11) resolves every link of the worldgen chain | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| sample worldgen export (mc-1.21.11) validates every element with zero problems | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |

### `@msm/exporters`, `packages/exporters/test/vanilla-parity-3.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| vanilla parity 3, batch 1, in the vanilla data pack leaves out what names the new blocks and keeps the rest (mc-1.21.11) | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/boats-cauldrons.golden.test.ts` (6)

| Test | Why it fails on 1.21.11 today |
|---|---|
| boat and cauldron lowering for mc-1.21.11 boat-chest | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| boat and cauldron lowering for mc-1.21.11 boat-plain | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| boat and cauldron lowering for mc-1.21.11 bottle-only | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| boat and cauldron lowering for mc-1.21.11 cauldron-lava-full | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| boat and cauldron lowering for mc-1.21.11 cauldron-levels-bottle | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| boat and cauldron lowering for mc-1.21.11 raft-chest | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/client-batch.golden.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the client batch for mc-1.21.11 client-container-shelf | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| the client batch for mc-1.21.11 client-display-model | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| the client batch for mc-1.21.11 client-fluid-fog | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the client batch for mc-1.21.11 client-item-held-particles | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the client batch for mc-1.21.11 client-item-trail | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the client batch for mc-1.21.11 client-machine-press | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| the client batch for mc-1.21.11 client-portal-overlay | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the client batch for mc-1.21.11 client-screen-crate | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the client batch for mc-1.21.11 client-screen-no-inventory | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the client batch for mc-1.21.11 client-screen-press | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/creative-tabs.test.ts` (6)

| Test | Why it fails on 1.21.11 today |
|---|---|
| creative tabs on mc-1.21.11 by_hand lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| creative tabs on mc-1.21.11 by_name lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| creative tabs on mc-1.21.11 items_unused lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| creative tabs on mc-1.21.11 my_mod lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| creative tabs on mc-1.21.11 no_name lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| creative tabs on mc-1.21.11 own_title lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/fluids.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| fluid lowering for mc-1.21.11 lava-like | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| fluid lowering for mc-1.21.11 minimal | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| fluid lowering for mc-1.21.11 no-tag | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| fluid lowering for mc-1.21.11 water-like | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/furniture.golden.test.ts` (23)

| Test | Why it fails on 1.21.11 today |
|---|---|
| furniture lowering for mc-1.21.11 furniture-bed | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-bed-item-picture | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-chain | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-hanging-sign | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-ladder | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-lantern | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-rod | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-scaffolding | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-sign | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-sign-models | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| furniture lowering for mc-1.21.11 furniture-stem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 furniture-torch | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of bed with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of chain with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of hanging_sign with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of ladder with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of lantern with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of rod with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of scaffolding with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of sign with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of stem with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of torch with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| furniture lowering for mc-1.21.11 parents every generated block model on a template the target lists | 1.21.11 draws beds and signs as block entities, with no bed or sign model template (`blocks.modelTemplates`) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/lowering.golden.test.ts` (75)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 msm:biome_addition default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:biome_addition ruby_ore_overworld | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block ambient_particles | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block chime_block | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block container-crate-keep | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block container-directional-hopper | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block container-holder-models | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block container-pillar-no-open | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block default | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block glow_stone_no_item | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block loot_id_no_model | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block machine-block-lit-model | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block machine-directional-lit | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block machine-fuel-recipes | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block ruby_glass | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block ruby_log_fuel_compost | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence |
| golden lowering for mc-1.21.11 msm:block ruby_ore | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block ruby_post_custom | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block ruby_slab | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block ruby_sprout | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block trigger_block | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-block-item-id | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-button | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-button-wood | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-directional | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-directional-model | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-door | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-door-iron-models | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-fence | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-fence-gate | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-fence-not-wooden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-horizontal | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-pane | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-pillar | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-pillar-model | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-pressure-plate | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-pressure-plate-stone | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-pressure-plate-weighted | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-slab | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-slab-item-id | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-stairs | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-stairs-models | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:block type-trapdoor | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:block type-wall | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:creative_tab default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:effect default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:effect frost | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:effect withering_no_name | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:fluid default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item adventure_pick | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item fuel_only | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:item ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item ruby_charm | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item ruby_coal_fuel_compost | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence |
| golden lowering for mc-1.21.11 msm:item ruby_crossbow | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item ruby_dart | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item ruby_helmet | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item ruby_horse_armor | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item ruby_mace | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item ruby_pickaxe | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item trigger_item | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:item wand | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:loot_addition default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:loot_addition zombie_ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:particle default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:particle default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:particle ember_range | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:particle spark_full | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:potion brews_haste_no_splash | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:potion default | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:potion drinkable_only | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:potion frost_potion | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 msm:screen default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:vanilla_block_rules default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plants-2.golden.test.ts` (25)

| Test | Why it fails on 1.21.11 today |
|---|---|
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of berry_bush with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of cake with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of candle with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of carpet with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of cocoa with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of layers with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of potted_plant with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of sea_pickle with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of tall_plant with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 lowers and validates the defaults of vine with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-berry-bush | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-berry-bush-two-stages | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-cake | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-cake-models | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| plant and food lowering for mc-1.21.11 plant2-candle | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-candle-models | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| plant and food lowering for mc-1.21.11 plant2-carpet | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-cocoa | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-crop-soil | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-layers | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-potted-plant | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-potted-plant-vanilla | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-sea-pickle | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-tall-plant | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant and food lowering for mc-1.21.11 plant2-vine | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plants-3.golden.test.ts` (15)

| Test | Why it fails on 1.21.11 today |
|---|---|
| growing plant lowering for mc-1.21.11 lowers and validates the defaults of column_plant with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 lowers and validates the defaults of dripleaf with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 lowers and validates the defaults of growing_plant with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 lowers and validates the defaults of multiface with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-column-bamboo | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-column-bamboo-stalk | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| growing plant lowering for mc-1.21.11 plant3-column-cactus | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-column-cane | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-dripleaf-big | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-dripleaf-small | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-growing-berries | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-growing-kelp | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-growing-models | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| growing plant lowering for mc-1.21.11 plant3-growing-vine | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| growing plant lowering for mc-1.21.11 plant3-multiface | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plants.golden.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| plant lowering for mc-1.21.11 plant-crop | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant lowering for mc-1.21.11 plant-crop-models | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant lowering for mc-1.21.11 plant-crop-no-item | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant lowering for mc-1.21.11 plant-crop-produce | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant lowering for mc-1.21.11 plant-leaves | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant lowering for mc-1.21.11 plant-leaves-colour | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant lowering for mc-1.21.11 plant-leaves-grass | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| plant lowering for mc-1.21.11 plant-leaves-untinted | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant lowering for mc-1.21.11 plant-sapling | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| plant lowering for mc-1.21.11 plant-sapling-models | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plugin.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| vanilla facts for mc-1.21.11 has every vanilla data component the conflict check names | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| vanilla facts for mc-1.21.11 has loot addition pools in the default and the template that the vanilla pool schema accepts | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| vanilla facts for mc-1.21.11 msm:block default data validates | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| vanilla facts for mc-1.21.11 msm:potion default data validates | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/portals.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| portal lowering for mc-1.21.11 portal-full | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| portal lowering for mc-1.21.11 portal-minimal | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| portal lowering for mc-1.21.11 portal-quiet | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| portal lowering for mc-1.21.11 portal-textured | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/potion.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| msm:potion recipes on mc-1.21.11 accepts a tag as the ingredient and rejects an unknown potion | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| msm:potion recipes on mc-1.21.11 validates every recipe of every combination as resource:recipe | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/pots-weathering-2.golden.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| pots and weathering 2 lowering for mc-1.21.11 pot-clay | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| pots and weathering 2 lowering for mc-1.21.11 pot-defaults | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| pots and weathering 2 lowering for mc-1.21.11 potted-plant-project-pot | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| pots and weathering 2 lowering for mc-1.21.11 weathering2-button | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| pots and weathering 2 lowering for mc-1.21.11 weathering2-fence | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| pots and weathering 2 lowering for mc-1.21.11 weathering2-fence-gate | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| pots and weathering 2 lowering for mc-1.21.11 weathering2-pressure-plate | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| pots and weathering 2 lowering for mc-1.21.11 weathering2-rod | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| pots and weathering 2 lowering for mc-1.21.11 weathering2-wall | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| pots and weathering 2 lowering for mc-1.21.11 writes valid companion block states and loot tables | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/storage-sounds.golden.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| storage 2, own sounds and vanilla block rules for mc-1.21.11 rules-every-kind | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 sounds-own | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 sounds-own-door | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 sounds-own-plate | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 sounds-partial-high | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 storage2-ageing-chest | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 storage2-double-chest | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 storage2-double-chest-wet | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 storage2-per-player | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| storage 2, own sounds and vanilla block rules for mc-1.21.11 storage2-wet-machine | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/templates.test.ts` (115)

| Test | Why it fails on 1.21.11 today |
|---|---|
| templates for mc-1.21.11 msm_biome_addition_overworld_ore validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_block_alloy_furnace validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_ambient_particles validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_bamboo_stalk validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_berry_bush validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_berry_vine validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_bounce_pad validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_button validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_cactus validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_candle validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_cane validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_chain validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_cocoa_pod validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_copper_block validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_copper_rod validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_crop validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_crusher validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_dispenser_box validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_door validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_door_own_sounds validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_double_chest validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_facing validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_fast_furnace validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_fence validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_fence_gate validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_flower_pot validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_glass_like validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_block_glow_rod validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_glowing_lichen validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_glowing_ore validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_grinder_machine validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_half validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_hanging_sign validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_hanging_strand validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_hopper_box validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_interactive validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_item_holder validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_lantern validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_leaves validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_lid_chest validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_log validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_melon_stem validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_observer_like validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_own_sounds validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_pane validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_block_pedestal validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_pie validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_plant validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_player_chest validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_portal_end validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_block_portal_nether validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_block_portal_own_overlay validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_block_portal_trigger_lit validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_block_potted_sapling validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_pressure_plate validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_redstone_machine validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_rope_ladder validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_rug validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_sapling validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_scaffold validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_sea_pickle validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_simple validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_slab validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_sleeping_bag validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_small_crate validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_snow_layers validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_stairs validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_storage_crate validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_tall_flower validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_tipping_leaf validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_torch validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_trapdoor validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_vine validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_wall validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_water_strand validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_waterlogged_lamp validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_weighted_pressure_plate validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_block_wooden_sign validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_effect_damage_over_time validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_effect_stat_boost validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_effect_status validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_fluid_cauldron_bottle validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_fluid_foggy validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_fluid_lava_like validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_fluid_mixing validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_fluid_water_like validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_armor_helmet validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_boat validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_bow validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_drink validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_food validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_fuel validates, passes the validators and lowers cleanly | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence |
| templates for mc-1.21.11 msm_item_life_steal_sword validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_pouch validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_quiver_bundle validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_satchel validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_shield validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_sparkling_wand validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_spear validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_throwable validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_tool validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_tool_custom_material validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_totem validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_trail_throwable validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_item_wand validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_loot_addition_mob_drop validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_particle_falling_petal validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_particle_glowing_spark validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_particle_smoke_puff validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_potion_custom_effect validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_potion_long_strong validates, passes the validators and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| templates for mc-1.21.11 msm_screen_alloy_furnace validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_screen_crate validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_screen_crusher validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_vanilla_block_rules validates, passes the validators and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/waterlog-weathering-inventory.golden.test.ts` (9)

| Test | Why it fails on 1.21.11 today |
|---|---|
| waterlogging, weathering, bags and bundles for mc-1.21.11 bag-chest | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| waterlogging, weathering, bags and bundles for mc-1.21.11 bag-hopper | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| waterlogging, weathering, bags and bundles for mc-1.21.11 bundle | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| waterlogging, weathering, bags and bundles for mc-1.21.11 bundle-model-only | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| waterlogging, weathering, bags and bundles for mc-1.21.11 waterlog-block | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| waterlogging, weathering, bags and bundles for mc-1.21.11 waterlog-container | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| waterlogging, weathering, bags and bundles for mc-1.21.11 waterlog-horizontal | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| waterlogging, weathering, bags and bundles for mc-1.21.11 weathering-stairs-bare-next | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| waterlogging, weathering, bags and bundles for mc-1.21.11 weathering-tin-set | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-controls`, `packages/plugins/controls/test/lowering.golden.test.ts` (7)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 msm:hud bar_sprites | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:hud default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:hud icons | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:hud text_score | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:key_bind dash_full | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:key_bind default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:key_bind named_unbound | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/lowering.golden.test.ts` (55)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 minecraft:advancement root | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:banner_pattern ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:cat_variant ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:chat_type ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:chicken_variant ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:cow_variant ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:damage_type ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:dialog ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:dimension_type ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:enchantment ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:enchantment_provider ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:frog_variant ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:function greet | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:instrument ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:item_modifier random_count | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:jukebox_song ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:loot_table block | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:painting_variant ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:pig_variant ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:predicate sneaking | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:recipe shaped | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:recipe shapeless | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:recipe smelting | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:sulfur_cube_archetype ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:tag/banner_pattern mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/block mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/damage_type mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/dialog mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/enchantment mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/entity_type mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/fluid mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/function mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/game_event mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/instrument mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/item mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/painting_variant mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/point_of_interest_type mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/potion mixed | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:tag/timeline mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/villager_trade mixed | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:tag/worldgen/biome mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/worldgen/feature mixed | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| golden lowering for mc-1.21.11 minecraft:tag/worldgen/flat_level_generator_preset mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/worldgen/structure mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:tag/worldgen/world_preset mixed | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:test_environment ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:test_instance ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:timeline ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:trial_spawner ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:trim_material ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:trim_pattern ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:villager_trade ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:wolf_sound_variant ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:wolf_variant ruby | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:zombie_nautilus_variant ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/plugin.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| target mc-1.21.11 accepts NBT booleans as 0 and 1 in trial spawner entities, as vanilla writes them | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| target mc-1.21.11 has defaults that validate with no errors and no unknown ids | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| target mc-1.21.11 lowers every default to a valid file | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| target mc-1.21.11 tag:worldgen/feature accepts a vanilla id and flags an unknown one (ADR 0064 D3) | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/templates.test.ts` (24)

| Test | Why it fails on 1.21.11 today |
|---|---|
| data pack templates for mc-1.21.11 advancement_killed_entity validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 advancement_location validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 advancement_recipe_crafted validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 cat_variant validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 dimension_type validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 item_modifier validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 item_modifier_set_enchantments validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 item_modifier_set_lore validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 item_modifier_set_name validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 loot_table_block validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 loot_table_chest validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 loot_table_entity validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 predicate validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 predicate_in_biome validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 predicate_night validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 predicate_raining validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 predicate_sneaking validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 recipe_brewing validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 recipe_brewing_splash validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 sulfur_cube_archetype validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 test_environment validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 trim_material validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 wolf_sound_variant validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| data pack templates for mc-1.21.11 wolf_variant validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-entities`, `packages/plugins/entities/test/client-templates.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| client batch mob templates for mc-1.21.11 msm_entity_bow_archer validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| client batch mob templates for mc-1.21.11 msm_entity_model_variants validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-entities`, `packages/plugins/entities/test/lowering.golden.test.ts` (7)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 client-knight | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 moth_no_egg | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 mx-saddled_mount | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 mx-unsaddled_swimmer | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 ruby_golem | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 shade_egg_without_texture | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-entities`, `packages/plugins/entities/test/mobs-2-templates.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_barterer validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_bucket_fish validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_collector validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_dash_mount validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_digger validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_hovering validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_phasing validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_roosting validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_entity_swooping validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| ADR 0109 and villager look templates for mc-1.21.11 msm_villager_type validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-entities`, `packages/plugins/entities/test/mobs-2.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering of ADR 0107 and 0109 for mc-1.21.11 bucket_dry matches the golden and validates | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering of ADR 0107 and 0109 for mc-1.21.11 bucket_fish matches the golden and validates | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering of ADR 0107 and 0109 for mc-1.21.11 habits matches the golden and validates | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering of ADR 0107 and 0109 for mc-1.21.11 villager_type matches the golden and validates | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering of ADR 0107 and 0109 for mc-1.21.11 villager_type_plain matches the golden and validates | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-entities`, `packages/plugins/entities/test/templates.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| templates for mc-1.21.11 msm_entity_ambient validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_archer validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_boss validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_creature validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_farm_animal validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_fish validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_flying validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_monster validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_mount validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| templates for mc-1.21.11 msm_entity_pet validates, lowers to a valid definition and reports only the missing model files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-entities`, `packages/plugins/entities/test/vehicle-templates.test.ts` (8)

| Test | Why it fails on 1.21.11 today |
|---|---|
| vehicle templates for mc-1.21.11 msm_vehicle_biplane has zero problems with its geometry and pictures, and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| vehicle templates for mc-1.21.11 msm_vehicle_car has zero problems with its geometry and pictures, and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| vehicle templates for mc-1.21.11 msm_vehicle_go_kart has zero problems with its geometry and pictures, and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| vehicle templates for mc-1.21.11 msm_vehicle_helicopter has zero problems with its geometry and pictures, and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| vehicle templates for mc-1.21.11 msm_vehicle_hovercraft has zero problems with its geometry and pictures, and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| vehicle templates for mc-1.21.11 msm_vehicle_motorboat has zero problems with its geometry and pictures, and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| vehicle templates for mc-1.21.11 msm_vehicle_raft has zero problems with its geometry and pictures, and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| vehicle templates for mc-1.21.11 msm_vehicle_tank has zero problems with its geometry and pictures, and lowers cleanly | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-entities`, `packages/plugins/entities/test/vehicles.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden vehicle lowering for mc-1.21.11 car | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden vehicle lowering for mc-1.21.11 default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden vehicle lowering for mc-1.21.11 tank | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-entities`, `packages/plugins/entities/test/villager-templates.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| villager templates for mc-1.21.11 msm_entity_fair_trader validates, reports no problems and lowers to valid files | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| villager templates for mc-1.21.11 msm_entity_pack_mule validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| villager templates for mc-1.21.11 msm_entity_shoulder_pet validates, reports no problems and lowers to valid files | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| villager templates for mc-1.21.11 msm_entity_wandering_merchant validates, reports no problems and lowers to valid files | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-entities`, `packages/plugins/entities/test/villagers.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden villager lowering for mc-1.21.11 pack_mule | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden villager lowering for mc-1.21.11 profession_own_sets | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden villager lowering for mc-1.21.11 shoulder_pet | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden villager lowering for mc-1.21.11 trader | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden villager lowering for mc-1.21.11 trader_own_sound | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-games`, `packages/plugins/games/test/game/held.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the lines of a held game in a series (B883) every function line passes the checker on mc-1.21.11 | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-games`, `packages/plugins/games/test/game/lobby-lowering.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the lobby 2 lowered for mc-1.21.11 duel matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the lobby 2 lowered for mc-1.21.11 race matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-games`, `packages/plugins/games/test/game/mechanics/batch3-team.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the mechanics of B884 lowered for mc-1.21.11 every JSON file passes its schema with no error and no unknown id | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-games`, `packages/plugins/games/test/game/mechanics/lowering-b726.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the mechanics of B726 lowered for mc-1.21.11 bases matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the mechanics of B726 lowered for mc-1.21.11 beds matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the mechanics of B726 lowered for mc-1.21.11 layers matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the mechanics of B726 lowered for mc-1.21.11 pattern matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the mechanics of B726 lowered for mc-1.21.11 spleef matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-games`, `packages/plugins/games/test/game/mechanics/lowering.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the mechanics hearts, tracker and head start lowered for mc-1.21.11 hunt matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the mechanics hearts, tracker and head start lowered for mc-1.21.11 spin matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-games`, `packages/plugins/games/test/game/round-lowering.test.ts` (8)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the round engine and kits lowered for mc-1.21.11 battle matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the round engine and kits lowered for mc-1.21.11 captain matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the round engine and kits lowered for mc-1.21.11 endless matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the round engine and kits lowered for mc-1.21.11 every JSON file passes its schema with no error and no unknown id | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| the round engine and kits lowered for mc-1.21.11 floor matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the round engine and kits lowered for mc-1.21.11 hunt matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the round engine and kits lowered for mc-1.21.11 hunter matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| the round engine and kits lowered for mc-1.21.11 runner matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-games`, `packages/plugins/games/test/pieces-lowering.test.ts` (18)

| Test | Why it fails on 1.21.11 today |
|---|---|
| game pieces lowered for mc-1.21.11 area/arena_reset matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 area/default matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 area/nether matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 every JSON file passes its schema with no error and no unknown id | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| game pieces lowered for mc-1.21.11 objective/default matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 objective/hearts_blank_hidden matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 objective/kills matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 objective/mined_fixed_team_sidebar matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 objective/points matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 one_block/always_chest_no_loop matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 one_block/classic matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 one_block/default matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 team/default matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 team/red matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 timer/default matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 timer/hidden matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 timer/repeat_world_start matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game pieces lowered for mc-1.21.11 timer/stopwatch matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-games`, `packages/plugins/games/test/world-setup.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| world setup on mc-1.21.11 flat equals its golden, validates and passes the checker | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| world setup on mc-1.21.11 offers templates that validate and lower with no problem | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| world setup on mc-1.21.11 preset equals its golden, validates and passes the checker | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| world setup on mc-1.21.11 skyblock equals its golden, validates and passes the checker | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| world setup on mc-1.21.11 vanilla equals its golden, validates and passes the checker | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-models-anim`, `packages/plugins/models-anim/test/lowering.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 msm:animation default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:animation golem_animations | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:geo_model default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:geo_model golem | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 msm:geo_model numeric_format_version | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-resourcepack`, `packages/plugins/resourcepack/test/lowering.golden.test.ts` (14)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 minecraft:atlas blocks | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:block_definition ruby_ore | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:equipment ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:font icons | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:item_definition ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:lang en_us | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:model block_model | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:model item_model | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:pack_mcmeta pack | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:particle flame | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:post_effect spider | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:shader glow | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:sounds sounds | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:waypoint_style ruby | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-scripting`, `packages/plugins/scripting/test/commands.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| commands on mc-1.21.11 default lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| commands on mc-1.21.11 every_argument lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| commands on mc-1.21.11 new_arguments lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| commands on mc-1.21.11 places_and_things lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-scripting`, `packages/plugins/scripting/test/game-rules.test.ts` (6)

| Test | Why it fails on 1.21.11 today |
|---|---|
| game rules and statistics on mc-1.21.11 game_rule/default lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game rules and statistics on mc-1.21.11 game_rule/integer lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game rules and statistics on mc-1.21.11 game_rule/no_texts lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game rules and statistics on mc-1.21.11 stat/default lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game rules and statistics on mc-1.21.11 stat/no_name lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| game rules and statistics on mc-1.21.11 stat/time lowers to the golden, valid against the schemas | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-scripting`, `packages/plugins/scripting/test/lowering.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| script lowering for mc-1.21.11 default matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| script lowering for mc-1.21.11 empty matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| script lowering for mc-1.21.11 ore_glow matches the golden | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-structures`, `packages/plugins/structures/test/lowering.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 minecraft:structure_template hut | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:worldgen/processor_list weathered | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:worldgen/structure village | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:worldgen/structure_set village | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:worldgen/template_pool streets | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-structures`, `packages/plugins/structures/test/templates.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| structures templates for mc-1.21.11 processor_list_block_ignore validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| structures templates for mc-1.21.11 processor_list_mossify_rot validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/lowering.golden.test.ts` (16)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 minecraft:dimension default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:dimension ruby_realm | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:worldgen/biome default | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:worldgen/biome ruby_grove | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:worldgen/carver default | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| golden lowering for mc-1.21.11 minecraft:worldgen/density_function default | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:worldgen/density_function ruby_hills | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:worldgen/feature default | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| golden lowering for mc-1.21.11 minecraft:worldgen/feature ruby_ore | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| golden lowering for mc-1.21.11 minecraft:worldgen/flat_level_generator_preset default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:worldgen/multi_noise_biome_source_parameter_list default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:worldgen/noise default | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:worldgen/noise_settings default | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:worldgen/placed_feature default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |
| golden lowering for mc-1.21.11 minecraft:worldgen/placed_feature ruby_ore | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| golden lowering for mc-1.21.11 minecraft:worldgen/world_preset default | no 1.21.11 golden yet: the lowered files on 1.21.11, recorded once the formats are converted |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/plugin.test.ts` (6)

| Test | Why it fails on 1.21.11 today |
|---|---|
| default data for mc-1.21.11 minecraft:worldgen/biome lowers to its folder and validates | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| default data for mc-1.21.11 minecraft:worldgen/carver lowers to its folder and validates | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| default data for mc-1.21.11 minecraft:worldgen/density_function lowers to its folder and validates | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| default data for mc-1.21.11 minecraft:worldgen/feature lowers to its folder and validates | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| default data for mc-1.21.11 minecraft:worldgen/noise lowers to its folder and validates | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| default data for mc-1.21.11 minecraft:worldgen/noise_settings lowers to its folder and validates | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/templates.test.ts` (20)

| Test | Why it fails on 1.21.11 today |
|---|---|
| worldgen templates for mc-1.21.11 biome_desert validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 biome_temperate_forest validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 carver validates and lowers cleanly | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| worldgen templates for mc-1.21.11 dimension_type_moon validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 dimension_type_nether_like validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 feature_flower_patch validates and lowers cleanly | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| worldgen templates for mc-1.21.11 feature_ore_vein validates and lowers cleanly | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| worldgen templates for mc-1.21.11 feature_sapling_tree validates and lowers cleanly | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| worldgen templates for mc-1.21.11 feature_single_block validates and lowers cleanly | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| worldgen templates for mc-1.21.11 feature_tree validates and lowers cleanly | `worldgen/feature` and `worldgen/carver` are `configured_feature` and `configured_carver` on 1.21.11 (`folders.dataRenamed`; the driver renames the paths) |
| worldgen templates for mc-1.21.11 noise settings default data and template carry default_block exactly where the schema has it | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 noise validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 noise_settings validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 noise_settings_caves validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 noise_settings_empty validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 noise_settings_islands validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 noise_settings_mountains validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 placed_feature_ore validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 placed_feature_patch validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |
| worldgen templates for mc-1.21.11 placed_feature_tree validates and lowers cleanly | the lowered or checked files have schema or checker problems on 1.21.11: a 26.x format 1.21.11 reads differently |

## B1379, the app on an older target

### `@msm/app`, `app/test/components/studios/structures/plain-split.test.tsx` (7)

| Test | Why it fails on 1.21.11 today |
|---|---|
| B1197: no field lost with every More options open Pool (crypt) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1197: no field lost with every More options open Pool (garden) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1197: no field lost with every More options open Pool (streets) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1197: no field lost with every More options open Structure (command blocks) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1197: no field lost with every More options open Structure (containers) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1197: no field lost with every More options open Structure (jigsaw) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1197: no field lost with every More options open Structure (redstone) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |

### `@msm/app`, `app/test/components/studios/worldgen/plain-split.test.tsx` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| B1193: no field lost with every More options open Biome on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1193: no field lost with every More options open Dimension type (frost realm) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1193: no field lost with every More options open Dimension type on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1193: no field lost with every More options open Placed feature (ore) on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |
| B1193: no field lost with every More options open Placed feature on 1.21.11 | the record of each Studio's fields before the plain split (`BEFORE`) has no 1.21.11 row; record it once the Studios open on an older target |

### `@msm/app`, `app/test/main/try-it-worlds.test.ts` (8)

| Test | Why it fails on 1.21.11 today |
|---|---|
| Try it worlds includes the managed Play instance once | Try it reads a world with the building facts of the target nearest its data version, now 1.21.11, which has none (`defaultReadFacts` in `app/src/main/platform/try-it-worlds.ts`): see the report's follow-ups |
| Try it worlds never reads outside saves/ | Try it reads a world with the building facts of the target nearest its data version, now 1.21.11, which has none (`defaultReadFacts` in `app/src/main/platform/try-it-worlds.ts`): see the report's follow-ups |
| Try it worlds reads the area around the spawn from level.dat | Try it reads a world with the building facts of the target nearest its data version, now 1.21.11, which has none (`defaultReadFacts` in `app/src/main/platform/try-it-worlds.ts`): see the report's follow-ups |
| Try it worlds serves both channels through the IPC handlers | Try it reads a world with the building facts of the target nearest its data version, now 1.21.11, which has none (`defaultReadFacts` in `app/src/main/platform/try-it-worlds.ts`): see the report's follow-ups |
| Try it worlds: dimensions, the single player and what the area holds (B1170) brings the block entities, frames, stands and mobs of the area | Try it reads a world with the building facts of the target nearest its data version, now 1.21.11, which has none (`defaultReadFacts` in `app/src/main/platform/try-it-worlds.ts`): see the report's follow-ups |
| Try it worlds: dimensions, the single player and what the area holds (B1170) centres on where the single player last stood, in their dimension | Try it reads a world with the building facts of the target nearest its data version, now 1.21.11, which has none (`defaultReadFacts` in `app/src/main/platform/try-it-worlds.ts`): see the report's follow-ups |
| Try it worlds: dimensions, the single player and what the area holds (B1170) lists and reads the Nether and a data pack dimension, never a server folder beside | Try it reads a world with the building facts of the target nearest its data version, now 1.21.11, which has none (`defaultReadFacts` in `app/src/main/platform/try-it-worlds.ts`): see the report's follow-ups |
| Try it worlds: dimensions, the single player and what the area holds (B1170) passes the dimension and Where I last stood through the IPC contract | Try it reads a world with the building facts of the target nearest its data version, now 1.21.11, which has none (`defaultReadFacts` in `app/src/main/platform/try-it-worlds.ts`): see the report's follow-ups |

### `@msm/app`, `app/test/session-java-project.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| ProjectSession.exportJavaProject (ADR 0033) says a release without the Java project in plain words, with the version to move back to (ADR 0149 D5) | the export dialog does not yet name the version that has the Java project for an older target (`version-words.ts`) |

## B1382, Fabric mods on 1.21.11

### `@msm/app`, `app/test/ai-scenario.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| AI helper scenario: a cave garden (build mode) builds the Cave plants and Flower pot flows, a private chest and vanilla block rules with no errors on mc-1.21.11 | the flow or the mod needs the Fabric mod jar (`supports: hasFabric`; `msm:mod` lowers to `fabric.mod.json`), so it waits for 1.21.11's `fabric` facts |
| AI helper scenario: a merchant who sells copper (build mode) builds the Wandering merchant flow and a level of trades with zero problems on mc-1.21.11 | the flow or the mod needs the Fabric mod jar (`supports: hasFabric`; `msm:mod` lowers to `fabric.mod.json`), so it waits for 1.21.11's `fabric` facts |

### `@msm/app`, `app/test/components/gamehub/catalogue-model.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| catalogue model on the real library builds the catalogue on mc-1.21.11 | Lucky block, one of the six older game flows, needs Fabric (`supports: hasFabric`) |

### `@msm/app`, `app/test/components/showcase/flow-clips.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every flow clip flow-lucky-block validates and plays to its end on mc-1.21.11 | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| every flow clip flow-scripted_ore validates and plays to its end on mc-1.21.11 | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

### `@msm/app`, `app/test/components/showcase/showcases.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every clip rules plays to its end on mc-1.21.11 | the clip's example is a mod: its lowering needs the `fabric` facts or Fabric-only kinds on 1.21.11 |

### `@msm/app`, `app/test/surprise.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| Surprise me: the mod validates with no errors and lowers to a content jar on mc-1.21.11 (50 seeds) | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/fabric-content-jar.test.ts` (15)

| Test | Why it fails on 1.21.11 today |
|---|---|
| fabric content jar (mc-1.21.11) GeckoLib for entities exports auto and vanilla entities without GeckoLib on a target without it | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) GeckoLib for entities stops geckolib entities on a target without GeckoLib facts | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) carries effect definitions, lists them in the manifest and does not need GeckoLib | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) falls back to the namespace when the project name gives no mod id | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) lays out assets/, data/, msm/, fabric.mod.json and the nested runtime | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) omits the runtime and the jars field with separateRuntime | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) rejects lowered files at reserved paths | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) reports export.runtime-missing when nesting without runtime bytes | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) scripts (ADR 0031 D5) keeps a later runtime version as the floor and ignores it without scripts | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) scripts (ADR 0031 D5) reports a throwing transpiler as export.script-transpile-failed | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) scripts (ADR 0031 D5) reports export.transpiler-missing without a transpiler and writes nothing | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) scripts (ADR 0031 D5) reports transpile problems with the script path and blocks the jar | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) scripts (ADR 0031 D5) transpiles each script to ES5 CommonJS .js and leaves the .ts out | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) synthesises fabric.mod.json from the project name and the target | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| fabric content jar (mc-1.21.11) takes fabric.mod.json from the msm layer and adds the jars entry | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/exporters`, `packages/exporters/test/id-spaces.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| core’s clash fixture with an msm:block, a recipe and a loot table of one name on mc-1.21.11 loads every element and exports the mod jar and the vanilla packs with no conflict | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/exporters`, `packages/exporters/test/java-project.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| java project without a generator (mc-1.21.11 stripped of it) reports export.no-java-project-target and writes nothing | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/exporters`, `packages/exporters/test/kept-files.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| kept files in runExport (mc-1.21.11) carries the kept files below assets/ and data/ inside the Fabric mod jar | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/exporters`, `packages/exporters/test/mob-vanilla-pack.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| rideable mob, vanilla data pack (mc-1.21.11) keeps the plain entry in the Fabric mod jar | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/exporters`, `packages/exporters/test/sample-client.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample client export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-community-games.golden.test.ts` (38)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample community games export (mc-1.21.11) bed-wars content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) bed-wars exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) build-battle content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) build-battle exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) capture-the-flag content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) capture-the-flag exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) duels content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) duels exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) game-night content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) game-night exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) hide-and-seek content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) hide-and-seek exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) king-of-the-hill content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) king-of-the-hill exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) lifesteal content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) lifesteal exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) manhunt content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) manhunt exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) murder-mystery content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) murder-mystery exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) one-block content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) one-block exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) parkour content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) parkour exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) prison content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) prison exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) sky-battles content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) sky-battles exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) skyblock content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) skyblock exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) spleef content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) spleef exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) survival-games content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) survival-games exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) tnt-run content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) tnt-run exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) uhc content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample community games export (mc-1.21.11) uhc exports the content jar with the round functions and no msm definitions | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-creatures.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample creatures export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-machines.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample machines export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-mob.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mob export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample mob export (mc-1.21.11) exports the content jar without GeckoLib, drawn by the vanilla renderer (ADR 0072 D5) | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-mobs-and-commands.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mobs and commands export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-mod.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mod export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-particles.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample particles export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-plants-and-storage.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample plants and storage export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-portals.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample portals export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-rules.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample rules export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-script.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample script export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-vanilla-blocks.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample vanilla blocks export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-vehicles.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample vehicles export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-villagers-and-fluids.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample villagers and fluids export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/take-out-filter.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| a filter in the exports (mc-1.21.11) gives a jar holding only the filter one empty tag, so Fabric reads its pack.mcmeta | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| a filter in the exports (mc-1.21.11) leaves pack.mcmeta out of a jar without a filter, as before | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| a filter in the exports (mc-1.21.11) re-anchors 1.5.32’s rules in the jar too | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| a filter in the exports (mc-1.21.11) writes the filter into the Fabric mod jar’s pack.mcmeta | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/lowering.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 msm:mod default | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| golden lowering for mc-1.21.11 msm:mod full | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plugin.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| vanilla facts for mc-1.21.11 has the folders lowering uses | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| vanilla facts for mc-1.21.11 msm:mod default data validates | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/templates.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| templates for mc-1.21.11 msm_mod validates, passes the validators and lowers cleanly | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/plugin-rules`, `packages/plugins/rules/test/copy.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| copyRuleBookAsScript keeps the mod doing the same on mc-1.21.11 | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

### `@msm/plugin-rules`, `packages/plugins/rules/test/end-to-end.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| rules end to end through @msm/core lowers the expanded project on mc-1.21.11 | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

### `@msm/plugin-rules`, `packages/plugins/rules/test/games.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| game commands on mc-1.21.11 accepts every literal command of the generated sample scripts | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

### `@msm/plugin-rules`, `packages/plugins/rules/test/lowering.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| rule book lowering mc-1.21.11 has a golden only for the expected script | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| rule book lowering mc-1.21.11 lowers the generated script of an expanded book | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

### `@msm/plugin-rules`, `packages/plugins/rules/test/overlay.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the function route on mc-1.21.11 writes every function-table entry as text the offline checker passes | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

### `@msm/plugin-rules`, `packages/plugins/rules/test/player-hooks.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the four player triggers on mc-1.21.11 writes player_died as functions the offline checker passes | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| the four player triggers on mc-1.21.11 writes player_every as functions the offline checker passes | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| the four player triggers on mc-1.21.11 writes player_joined as functions the offline checker passes | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| the four player triggers on mc-1.21.11 writes player_respawned as functions the offline checker passes | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

### `@msm/plugin-rules`, `packages/plugins/rules/test/search.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| rules behaviours (B655) every rule validates against rules.mcdoc and compiles on mc-1.21.11 | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

### `@msm/plugin-rules`, `packages/plugins/rules/test/templates.test.ts` (6)

| Test | Why it fails on 1.21.11 today |
|---|---|
| rules templates mc-1.21.11 msm_rules_click_counter validates and compiles alone | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| rules templates mc-1.21.11 msm_rules_healing_spring validates and compiles alone | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| rules templates mc-1.21.11 msm_rules_jump_pad validates and compiles alone | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| rules templates mc-1.21.11 msm_rules_lucky_block validates and compiles alone | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| rules templates mc-1.21.11 msm_rules_mob_reward validates and compiles alone | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |
| rules templates mc-1.21.11 msm_rules_welcome_message validates and compiles alone | a rule needs a script, and the script runtime comes with Fabric (`rules.no-scripts` until 1.21.11 has `fabric`) |

## B1384, search words and the AI helper

### `@msm/app`, `app/test/search/answer-regressions.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| answers from the words reads no taming food from a fox | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |

### `@msm/app`, `app/test/search/golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the fixed query set names only results the search has, on every target | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |
| the fixed query set reads the expected answers and behaviours for most queries that have them | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |

### `@msm/app`, `app/test/search/misspellings.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| flow titles with one wrong letter finds every flow in the top three in easy, on every target | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |
| flow titles with one wrong letter finds every flow in the top three in very-easy, on every target | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |

### `@msm/app`, `app/test/search/sources.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the static layer on mc-1.21.11 folds one-flow tiles and cards into their flows and keeps choosers apart | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |

### `@msm/app`, `app/test/search/vanilla.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the vanilla layer on mc-1.21.11 names things from the jar, else from the ids, a block and its item as one | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |

## B1394, vanilla packs on 1.21.11 and the library

### `@msm/app`, `app/test/components/ai-schema-summary.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| kind_schema for batch 2 (ADRs 0098 to 0100, B484) renders the trade data kinds within the defaults on mc-1.21.11 | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/app`, `app/test/components/showcase/showcases.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every clip world-caves plays to its end on mc-1.21.11 | the showcase lists what the library offers on 1.21.11: examples needing Fabric or the World designer are offered, or missing, by the library's supports |
| every clip world-designer plays to its end on mc-1.21.11 | the showcase lists what the library offers on 1.21.11: examples needing Fabric or the World designer are offered, or missing, by the library's supports |
| every clip world-islands plays to its end on mc-1.21.11 | the showcase lists what the library offers on 1.21.11: examples needing Fabric or the World designer are offered, or missing, by the library's supports |
| every clip world-mountains plays to its end on mc-1.21.11 | the showcase lists what the library offers on 1.21.11: examples needing Fabric or the World designer are offered, or missing, by the library's supports |
| the showcase list finds every example and flow in the library on mc-1.21.11 | the showcase lists what the library offers on 1.21.11: examples needing Fabric or the World designer are offered, or missing, by the library's supports |

### `@msm/exporters`, `packages/exporters/test/golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| vanilla-packs golden (mc-1.21.11) matches the expected files | the 1.21.11 goldens of the vanilla packs and the sample data and resource packs |

### `@msm/exporters`, `packages/exporters/test/library.test.ts` (471)

| Test | Why it fails on 1.21.11 today |
|---|---|
| library content (mc-1.21.11) dimension with {"own_sky":true,"sky":"end","time":"as_sky","beds":"as_sky"}: its own dimension type, no problems at all, kept in the vanilla data pack (ADR 0100 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) dimension with {"own_sky":true,"sky":"nether","time":"day","beds":"work","travel":"command"}: its own dimension type, no problems at all, kept in the vanilla data pack (ADR 0100 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) dimension with {"own_sky":true,"travel":"command"}: its own dimension type, no problems at all, kept in the vanilla data pack (ADR 0100 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) dimension with {"travel":"portal"} creates with no problems at all, and its vanilla data pack keeps the dimension and travel function (ADR 0078 D2, D4) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example bed-wars loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example build-battle loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example capture-the-flag loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example duels loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_biome loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_block_state_provider loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_block_transformer loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_carver loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_cat_sound_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_cat_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_chicken_sound_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_chicken_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_context_float_provider loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_context_int_provider loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_cow_sound_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_cow_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_decorated_pot_pattern loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_dimension_type loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_feature loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_amethyst_lights loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_camp_sleeping_bag loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_chocolate_pie loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_ember_totem loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_explorer_pack loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_feather_fall loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_fish_tale loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_frost_blade loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_frost_realm loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_frost_skin loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_frost_studs loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_golden_pear loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_moss_bricks loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_night_drive loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_skeleton_bones loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_sky_tonic loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_snow_coat_cat loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_storm_mace loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_flow_storm_staff loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_game_blossom_isles loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_game_canyon_dash loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_game_cloud_farm loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_game_crystal_road loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_game_deep_block loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_game_explorer loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_game_four_kingdoms loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_item_modifier loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_loot_table loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_material_condition loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_material_rule loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_area loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_biome_addition loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_block loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_boss_fight_bar loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_brewed_with_own_item loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_bronze_fittings loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_clay_planter loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_crop loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_dune_reed loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_effect loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_ember_vines loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_event_chain loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_frost_boots loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_fuel_log loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_full_set_bonus loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_glow_moss loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_iron_door loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_item loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_kill_counter loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_life_steal_sword loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_loot_addition loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_loot_crate loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_machine_block loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_main_lobby loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_mod loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_night_vision_helmet loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_objective loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_one_block loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_ore_crusher loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_potion loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_private_crate loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_reed_bamboo loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_script loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_script_action loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_script_schedule loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_scripted_effect loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_sea_ribbon loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_shulker_crate loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_spine_cactus loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_stone_set loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_story loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_team loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_teleport_staff loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_timer loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_tool loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_tree loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_twin_crate loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_vanilla_block_rules loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_wide_leaf loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_wood_set loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_msm_world_setup loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_noise loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_noise_settings loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_pig_sound_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_pig_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_placed_feature loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_predicate loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_processor_list loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_snowy_wolf_skin loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_sulfur_cube_archetype loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_tag_worldgen_feature loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_test_environment loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_timeline loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_trade_set loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_trim_material loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_wolf_sound_variant loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_world_clock loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_world_cloud_realm loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_world_coral_isles loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_world_crimson_isles loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_world_ember_caverns loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_world_endless_blossom loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_world_four_climes loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example example_world_frost_peaks loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example hide-and-seek loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example king-of-the-hill loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example lifesteal loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example manhunt loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example murder-mystery loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example parkour loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example prison loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example sky-battles loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example spleef loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example starter_custom_biome loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example starter_custom_ore loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example starter_jigsaw_structure loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example starter_recipe_pack loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example starter_scripted_ore loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example starter_worldgen_pack loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example survival-games loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example tnt-run loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example uhc loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example_msm_firefly_jar with {} creates with no problems at all; the particle only in the jar, its vanilla data pack leaves out only the block loot table (ADR 0081 D3, D5) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) example_msm_sky_portal with {} creates with no problems at all, and its vanilla data pack keeps the dimension and travel function (ADR 0078 D2, D4) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) particle with {"show":"item"} creates with no problems at all; the particle only in the jar, its vanilla data pack leaves out only the block loot table (ADR 0081 D3, D5) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) particle with {} creates with no problems at all; the particle only in the jar, its vanilla data pack leaves out only the block loot table (ADR 0081 D3, D5) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) portal with {} creates with no problems at all, and its vanilla data pack keeps the dimension and travel function (ADR 0078 D2, D4) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter adventure-map loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter arena-game loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter armour-trim loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter backpack loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter bed loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter bed-wars loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter build-battle loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter cake loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter capture-the-flag loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter cave-plants loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter consumable loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter copper-set loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter crop loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter custom-sword loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter custom_biome loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter custom_ore loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter desert-plants loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter dimension loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter duels loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter extra-drop loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter flower-pot loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter food loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter gear-set loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter goals loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter hide-and-seek loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter jigsaw_structure loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter king-of-the-hill loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter lifesteal loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter lights loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter machine loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter manhunt loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter mob-skin loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter murder-mystery loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter music-disc-item loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter one-block loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter parkour loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter pot-pattern loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter potion loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter prison loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter race loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter recipe_pack loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter scripted-item loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter scripted_ore loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter simple-block loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter sky-battles loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter sky-islands loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter skyblock loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter spleef loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter status-effect loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter stone-set loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter storage-crate loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter survival-games loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter throwable loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter tnt-run loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter totem loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter tree loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter uhc loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter weapon loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter wood-set loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter world-caves loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter world-empty-sky loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter world-islands loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter world-mountains loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter world-one-biome loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter world_designer loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) starter worldgen_pack loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) template msm_command_help loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) template msm_command_hop loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) template msm_creative_tab loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) template msm_creative_tab_by_hand loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Custom ore starter adds a real ruby ore, ruby and block of ruby (ADR 0025) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Custom ore starter with generate off exports nothing of world generation (ADR 0060 D6) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Custom sword starter exports a sword in the Fabric mod jar (ADR 0040) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Extra drop flow names only loot tables the target has and exports to the jar only (ADR 0060 D6) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Gear set exports tools, armour and the equipment asset in the Fabric mod jar (ADR 0043 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Make a world flows offer only biomes and blocks the target has (ADR 0119 D11) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Mob skin and Goat horn flows are data only and export to vanilla packs (ADR 0064 D6) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Music disc and Weapon flows export real items in the Fabric mod jar (ADR 0044 D6) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Potion flow and the brewed potion of the Status effect flow export to the Fabric mod jar (ADR 0063) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Scripted ore starter exports its scripts in the Fabric mod jar only (ADRs 0031, 0032) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Status effect flow exports the effect, its icon and its drink or flask in the Fabric mod jar (ADR 0055) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) the Throwable flow exports each style as an item with msm:throwable (ADR 0056) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow backpack {} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow bed {} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow cake {} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow copper-set {} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow crop {"plant":"berry_bush"} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow crop {"soil":"dirt"} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow lights {} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow stone-set {"ages":true} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) vanilla parity flow wood-set {} gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2) | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard adventure-map alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard adventure-map alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard adventure-map alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard adventure-map minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard arena-game alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard arena-game alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard arena-game minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard armour-trim alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard armour-trim alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard armour-trim minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard backpack alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard backpack alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard backpack minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard bed alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard bed alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard bed minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard bed-wars alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard bed-wars alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard bed-wars minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard build-battle alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard build-battle minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cake alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cake alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cake minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard capture-the-flag alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard capture-the-flag alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard capture-the-flag minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cave-plants alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cave-plants alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cave-plants alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cave-plants alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cave-plants alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard cave-plants minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard consumable alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard consumable alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard consumable alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard consumable minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard copper-set alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard copper-set alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard copper-set alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard copper-set alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard copper-set minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard crop alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard crop alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard crop alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard crop alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard crop alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard crop alternative 6 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard crop minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard custom-sword alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard custom-sword minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard custom_ore alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard custom_ore alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard custom_ore alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard custom_ore alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard custom_ore minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard desert-plants alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard desert-plants alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard desert-plants alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard desert-plants alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard desert-plants alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard desert-plants minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard dimension alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard dimension alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard dimension alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard dimension alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard dimension minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard duels alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard duels minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard enchantment alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard enchantment minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard extra-drop alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard extra-drop alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard extra-drop alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard extra-drop minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard flower-pot alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard flower-pot alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard flower-pot minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard food alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard food minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard gear-set alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard gear-set alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard gear-set alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard gear-set alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard gear-set minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard goals alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard goals alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard hide-and-seek alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard hide-and-seek minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard king-of-the-hill alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard king-of-the-hill minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard lifesteal alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard lifesteal minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard lights alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard lights alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard lights minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard machine alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard machine alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard machine alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard machine alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard machine alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard machine minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard manhunt alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard manhunt minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard mob-skin alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard mob-skin alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard mob-skin alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard mob-skin alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard mob-skin alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard murder-mystery alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard murder-mystery minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard music-disc-item alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard music-disc-item alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard one-block alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard one-block alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard one-block minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard parkour alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard parkour minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard pot-pattern alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard pot-pattern alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard pot-pattern minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard potion alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard potion alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard potion alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard potion minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard prison alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard prison minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard race alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard race alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard race minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard scripted-item alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard scripted-item alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard scripted-item minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard simple-block alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard simple-block alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard simple-block alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard simple-block minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard sky-battles alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard sky-battles alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard sky-battles minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard sky-islands alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard sky-islands alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard sky-islands minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard skyblock alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard skyblock alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard skyblock alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard skyblock minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard spleef alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard spleef alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard spleef minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard status-effect alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard status-effect alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard status-effect alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard status-effect alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard status-effect alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard status-effect alternative 6 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard status-effect minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard stone-set alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard stone-set alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard stone-set alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard stone-set alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard stone-set minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate alternative 6 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate alternative 7 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate alternative 8 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard storage-crate minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard survival-games alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard survival-games alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard survival-games minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard throwable alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard throwable alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard throwable alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard throwable alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard throwable alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard throwable minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard tnt-run alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard tnt-run minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard totem alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard totem minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard tree alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard tree alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard tree alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard tree alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard tree minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard uhc alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard uhc minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard weapon alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard weapon alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard weapon alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard weapon alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard weapon alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard weapon minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 10 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 11 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 12 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 13 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 5 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 6 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 7 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 8 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set alternative 9 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard wood-set minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-caves alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-caves alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-caves minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-empty-sky alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-empty-sky minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-islands alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-islands alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-islands minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-mountains alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-mountains alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-mountains minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-one-biome alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-one-biome alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world-one-biome minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world_designer alternative 1 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world_designer alternative 2 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world_designer alternative 3 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world_designer alternative 4 loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |
| library content (mc-1.21.11) wizard world_designer minimums loads, validates and exports with zero problems | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |

### `@msm/exporters`, `packages/exporters/test/sample-datapack.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample data pack export (mc-1.21.11) data zip has the recorded SHA-256 in two time zones | the 1.21.11 goldens of the vanilla packs and the sample data and resource packs |
| sample data pack export (mc-1.21.11) exports every data pack file the in-game check needs | the 1.21.11 goldens of the vanilla packs and the sample data and resource packs |
| sample data pack export (mc-1.21.11) resources zip has the recorded SHA-256 in two time zones | the 1.21.11 goldens of the vanilla packs and the sample data and resource packs |

### `@msm/exporters`, `packages/exporters/test/sample-mobs-and-commands.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mobs and commands export (mc-1.21.11) validates every element with zero problems | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/exporters`, `packages/exporters/test/sample-project.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample resource pack export (mc-1.21.11) produces a zip whose SHA-256 matches the recorded golden | the 1.21.11 goldens of the vanilla packs and the sample data and resource packs |

### `@msm/exporters`, `packages/exporters/test/sample-villagers-and-fluids.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample villagers and fluids export (mc-1.21.11) validates every element with zero problems | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plants-3.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| growing plant lowering for mc-1.21.11 names only tags the target has, the soils as its plant facts | `blocks.stemTags` and `plantSoils` wait for B1394 (1.21.11 has no such tags; a soil is the block's code) |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/lowering.golden.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 minecraft:block_transformer ruby | writes `block_transformer`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:cat_sound_variant ruby | writes `cat_sound_variant`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:chicken_sound_variant ruby | writes `chicken_sound_variant`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:context_float_provider ruby | writes `context_float_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:context_int_provider ruby | writes `context_int_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:cow_sound_variant ruby | writes `cow_sound_variant`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:decorated_pot_pattern ruby | writes `decorated_pot_pattern`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:pig_sound_variant ruby | writes `pig_sound_variant`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:trade_set ruby | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:world_clock ruby | writes `world_clock`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/plugin.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| target mc-1.21.11 resolves every kind schema | kinds whose folder 1.21.11 lacks (`trade_set` and others) have no schema there: refused through `dataSince` |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/templates.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| data pack templates for mc-1.21.11 block_transformer validates and lowers cleanly | writes `block_transformer`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| data pack templates for mc-1.21.11 context_float_provider validates and lowers cleanly | writes `context_float_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| data pack templates for mc-1.21.11 context_int_provider validates and lowers cleanly | writes `context_int_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| data pack templates for mc-1.21.11 decorated_pot_pattern validates and lowers cleanly | writes `decorated_pot_pattern`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| data pack templates for mc-1.21.11 trade_set validates and lowers cleanly | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-entities`, `packages/plugins/entities/test/villager-templates.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| villager templates for mc-1.21.11 msm_villager_profession validates, reports no problems and lowers to valid files | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-entities`, `packages/plugins/entities/test/villagers.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden villager lowering for mc-1.21.11 profession | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-library`, `packages/plugins/library/test/flow-examples.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| an example for every flow names examples that are in the gallery and offered wherever their flow is | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/lowering.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 minecraft:worldgen/block_state_provider default | writes `block_state_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:worldgen/material_condition default | writes `material_condition`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:worldgen/material_rule default | writes `material_rule`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/plugin.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| default data for mc-1.21.11 minecraft:worldgen/block_state_provider lowers to its folder and validates | writes `block_state_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| default data for mc-1.21.11 minecraft:worldgen/material_condition lowers to its folder and validates | writes `material_condition`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| default data for mc-1.21.11 minecraft:worldgen/material_rule lowers to its folder and validates | writes `material_rule`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/templates.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| worldgen templates for mc-1.21.11 block_state_provider validates and lowers cleanly | writes `block_state_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| worldgen templates for mc-1.21.11 material_condition validates and lowers cleanly | writes `material_condition`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| worldgen templates for mc-1.21.11 material_rule validates and lowers cleanly | writes `material_rule`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

## Added by B1375c (sim, interop)

B1375c, 2026-12-16, ran `@msm/sim` and `@msm/interop` against 1.21.11, which B1375b had not. The tests of a fact 1.21.11 leaves out by design (redstone, preview facts, data forms, game rule defaults) now run on the targets that have it, chosen with `packages/sim/test/targets-with.ts`. The cases below stay failing until the brief named lands. A "suite" row is a `describe` whose `beforeAll` fails: its tests are reported as skipped, and the suite fails.

| Brief | Open | By package |
|---|---:|---|
| B1377 | 2 | `@msm/sim` 2 |
| B1382 | 8 | `@msm/sim` 3 tests and 4 suites, `@msm/interop` 1 |
| B1383 | 1 | `@msm/sim` 1 |
| reserve B1390 | 6 | `@msm/sim` 6 |
| All | 17 | |

### B1377, the 1.21.11 formats and the lowered files

#### `@msm/sim`, `packages/sim/test/blocks/sample-mod.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample-mod on mc-1.21.11 reads every block definition, none as a prop, saying nothing | five sample-mod blocks with a compost chance fail to lower (`items.compostProviders` left out): the lowering throws instead of dropping it or refusing it with a sentence, so 28 of the 30 definitions are read |
| sample-mod on mc-1.21.11 knows the types of the Wood, Stone and Crop sets | the same: the maple sapling and leaves are not lowered, so their types are unknown |

### B1382, Fabric mods on 1.21.11

#### `@msm/sim`, `fixtures/sim-parity/lower.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| mod/<target> holds the lowered fixture project | `fabric` left out: `sim_parity:mod` cannot become `fabric.mod.json` |

#### `@msm/sim`, `packages/sim/test/blocks/sample-mod.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample-mod on mc-1.21.11 lowers without errors | `fabric` left out (`msm_sample_mod:mod`); also five compost chances (B1377) |

#### `@msm/sim`, `packages/sim/test/entities/sample-creatures.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample-creatures on mc-1.21.11 lowers without errors and reads every mob, saying nothing | `fabric` left out: `msm_sample_creatures:mod` cannot become `fabric.mod.json` |

#### `@msm/sim`, suites (4)

| Suite | Why it fails on 1.21.11 today |
|---|---|
| `packages/sim/test/sim-parity.test.ts` > sim parity on mc-1.21.11 (163 tests skipped) | `fabric` left out: the `sim-parity` fixture's mod does not lower |
| `packages/sim/test/blocks/types2.test.ts` > sample-vanilla-blocks on mc-1.21.11 (20 tests skipped) | `fabric` left out, and `rules.no-scripts`: some rules need a script, and 1.21.11 has no script runtime in MSM until the runtime is there |
| `packages/sim/test/blocks/types3.test.ts` > vanilla parity 3 on mc-1.21.11 (13 tests skipped) | `fabric` left out: the `sim-parity` fixture's mod does not lower |
| `packages/sim/test/blocks/vanilla-rules.test.ts` > block rules in Try it on mc-1.21.11 (10 tests skipped) | `fabric` left out: the `sim-parity` fixture's mod does not lower |

#### `@msm/interop`, `packages/interop/test/modrinth/publish.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| modrinthProjectOfUrl reads the project of each target’s Fabric API and GeckoLib addresses | `fabric` left out: 1.21.11 has no `fabric.apiModrinth` address yet |

### B1383, parity on 1.21.11

#### `@msm/sim`, `packages/sim/test/live-views-parity.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| has expectations for every built-in target | `fixtures/live-views/expectations.json` has no 1.21.11 section: the parity GameTest `LiveViewsDataParityTest` has not been run on 1.21.11 |

### Reserve B1390, Try it on 1.21.11

#### `@msm/sim`, `packages/sim/test/loot/schema-walk.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the loot type lists of mc-1.21.11 has a fidelity for every loot function type, and no other | the loot engine knows 26.x's function types; 1.21.11 lists `reference` and lacks `set_random_dyes` and `set_random_potion` |
| the loot type lists of mc-1.21.11 has a fidelity for every enchantment provider and number type | 1.21.11 has `loot_number_provider_type`, not 26.x's `context_int_provider_type` and `context_float_provider_type` |
| the loot type lists of mc-1.21.11 runs every function type, or names it | the 1.21 function `reference` is neither run nor named |

#### `@msm/sim`, `packages/sim/test/predicates/schema-walk.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the type lists of mc-1.21.11 has every condition type handled or said | the test asks for at least 20 condition types, 26.x's count; 1.21.11 lists 19, with `block_state_property`, `reference` and `value_check` where 26.x has others |
| the type lists of mc-1.21.11 has every whole and decimal number type handled or said | 1.21.11 has no `context_int_provider_type` or `context_float_provider_type` list |
| the type lists of mc-1.21.11 handles no condition type the target does not list | the engine handles `match_block`, `int_value_check` and `float_value_check`, which 1.21.11 lacks |
