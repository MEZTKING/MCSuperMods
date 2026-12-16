# Older versions: the open 1.21.11 test cases

B1375b, 2026-12-16 (ADR 0158, `docs/PLAN-older-versions.md`). B1375 added `mc-1.21.11` to `builtInTargets`, so every test that runs on each built-in target runs on 1.21.11 too. B1375b scoped the tests of a feature built on a fact 1.21.11 leaves out by design (`packages/targets/mc-1.21.11/CHANGES.md`, "Left out, with their features") to the targets that have the fact, by the fact's presence, with a test of what 1.21.11 does instead. The tests below are the rest: each 1.21.11 case is expected to pass once the brief named lands, so each list is that brief's exit criteria. A test leaves the list when it passes; none is skipped, filtered or loosened meanwhile, and the 26.3 and 26.4 cases are unchanged.

Run each package with `pnpm --filter <package> test -- --maxWorkers=2`. A test named "(the whole file)" fails while the file loads.

## Totals

| Brief | Open tests | By package |
|---|---:|---|
| B1377b | 21 | `@msm/app` 19, `@msm/exporters` 2 |
| B1381 | 2 | `@msm/plugin-datapack` 2 |
| B1382 | 164 | `@msm/app` 7, `@msm/exporters` 116, `@msm/plugin-blocks-items` 24, `@msm/plugin-rules` 17 |
| B1384 | 10 | `@msm/app` 10 |
| B1394 | 5 | `@msm/exporters` 5 |
| B1396 | 1 | `@msm/app` 1 |
| All | 203 | |

The section "Added by B1375c (sim, interop)" at the end holds 17 more: B1377b 2, B1382 8, B1383 1, reserve B1390 6.

## B1377, the 1.21.11 formats and the lowered files

None left (B1377, 2026-12-16): each case passes, or was moved to the brief that owns what still fails, with the reason in its row.

## B1378, coverage and the live views on 1.21.11

None left (B1378, 2026-12-16).

## B1379, the app on an older target

None left (B1379, 2026-12-16): 19 pass; the rest moved to B1377b.

## B1377b, an older target's elements in the app, the lowering's leftovers and the sizes

The app checks and shows an element's data with the target's schema, while element data is always in the current formats (the plugins are version-free; B1377 converts the lowered files). B1377b makes the app and `tools/check-project` read an older target's elements with the schema of the target it is converted from, and the lowered files with the older target's own.

### `@msm/app`, `app/test/components/ai-schema-summary.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| kind_schema for batch 2 (ADRs 0098 to 0100, B484) renders every environment attribute of minecraft:dimension_type on mc-1.21.11 | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |

### `@msm/app`, `app/test/components/form-coverage.test.tsx` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| SchemaForm worldgen coverage (mc-1.21.11) keeps minecraft:worldgen/biome within 0 JSON fallbacks | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| SchemaForm worldgen coverage (mc-1.21.11) keeps minecraft:worldgen/feature within 0 JSON fallbacks | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| SchemaForm worldgen coverage (mc-1.21.11) keeps minecraft:worldgen/placed_feature within 0 JSON fallbacks | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |

### `@msm/app`, `app/test/components/studios/blocks-items/addition-studios.test.tsx` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| additions model finds the simple pool shape in every built-in target | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |

### `@msm/app`, `app/test/components/studios/worldgen/plain-split.test.tsx` (7)

| Test | Why it fails on 1.21.11 today |
|---|---|
| B1193: no field lost with every More options open Tree on 1.21.11 | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| B1193: the default view is plain Tree on 1.21.11 | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |

### `@msm/app`, `app/test/components/studios/worldgen/tree-feature-studio.test.tsx` (9)

| Test | Why it fails on 1.21.11 today |
|---|---|
| Tree Feature Studio for mc-1.21.11 adds a decorator of a vendored type | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| Tree Feature Studio for mc-1.21.11 edits and removes an existing decorator | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| Tree Feature Studio for mc-1.21.11 fills in the leaf state when the leaves block is project leaves | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| Tree Feature Studio for mc-1.21.11 offers See it on the map and Walk in it (B587) | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| Tree Feature Studio for mc-1.21.11 offers exactly the vendored placer types | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| Tree Feature Studio for mc-1.21.11 offers to fill in a missing leaf state | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| Tree Feature Studio for mc-1.21.11 replaces the trunk placer with the new type and its required settings | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| Tree Feature Studio for mc-1.21.11 shows the below-trunk reference and switches it to one block | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |
| Tree Feature Studio for mc-1.21.11 switches a block provider to a registered provider from the registry | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |

### `@msm/app`, `app/test/surprise.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| Home tiles: the library starters they add (ADR 0086 D8) adds each tile starter to a mod with no errors on mc-1.21.11, one undo step each | the app checks and shows element data with 1.21.11's gated schema (ADR 0158 D6), but an element made from a template, a starter or a default is in the current formats; B1377 converts the lowered files (the exported files pass), so which shape an older target's elements take in the app (converted when made, or the current schema in the Studio) is the app's (moved from B1377) |


### `@msm/app`, `app/test/components/studios/worldgen/plain-split.test.tsx` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| B1193: no field lost with every More options open Biome on 1.21.11 | moved from B1379 (2026-12-16): the Biome Studio reads its Spawns and Colours sections from the target's schema, where 1.21.11 keeps spawns and colours in other places (`spawners`, `effects`) than 26.x's `attributes`; the element stays in 26.x's shape (A5), so the 26.3 record's spawn and colour fields are missing on 1.21.11 |
| B1193: no field lost with every More options open Placed feature on 1.21.11 | moved from B1379 (2026-12-16): the block state provider's `state` field falls back to JSON on 1.21.11 (`label:state (JSON)` for `label:state` and `label:state variant`), as `form-coverage`'s placed feature case above |

### `@msm/exporters`, `packages/exporters/test/sample-game-modes.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample game modes export (mc-1.21.11) validates every element with zero problems | found by B1394: the sample's elements are checked with 1.21.11's schema while they are in the current formats (loot entries with `modifier`, the advancement's `recipes` condition); the app's element schemas on an older target |

### `@msm/exporters`, `packages/exporters/test/sample-villagers-and-fluids.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample villagers and fluids export (mc-1.21.11) validates every element with zero problems | the sample's elements are checked with 1.21.11's schema while they are in the current formats (moved from B1394, which refuses the trades by folder): the Glow Moon dimension type has `has_ender_dragon_fight` and the pedlar names vanilla trade sets (`minecraft:wandering_trader/common`), data 1.21.11 has not got; the app's element schemas on an older target (B1377b) |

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

### `@msm/exporters`, `packages/exporters/test/sample-client.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample client export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample client export (mc-1.21.11) holds the definitions, screens, models and the script, all valid | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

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

### `@msm/exporters`, `packages/exporters/test/sample-creatures.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample creatures export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample creatures export (mc-1.21.11) holds the definitions, models, functions and the saddle tag, all valid | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-machines.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample machines export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample machines export (mc-1.21.11) holds the definitions, recipes, loot tables, models and functions, all valid | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample machines export (mc-1.21.11) leaves the machine recipes and block loot out of the vanilla data pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-mob.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mob export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample mob export (mc-1.21.11) exports the content jar without GeckoLib, drawn by the vanilla renderer (ADR 0072 D5) | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |

### `@msm/exporters`, `packages/exporters/test/sample-mobs-and-commands.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mobs and commands export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample mobs and commands export (mc-1.21.11) holds the definitions (valid), the script and the companions of the fluids, mobs and boat | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample mobs and commands export (mc-1.21.11) keeps the pictures in the vanilla resource pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample mobs and commands export (mc-1.21.11) keeps the trades, the dialog and the vanilla tags in the vanilla data pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-mod.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample mod export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample mod export (mc-1.21.11) holds the expected files, and every msm definition validates | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-particles.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample particles export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample particles export (mc-1.21.11) holds the definitions (valid), the descriptions, the frames and the script | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample particles export (mc-1.21.11) keeps the descriptions and frames in the vanilla resource pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample particles export (mc-1.21.11) keeps the function with a warning and leaves out the loot tables in the vanilla data pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-plants-and-storage.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample plants and storage export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample plants and storage export (mc-1.21.11) holds the definitions (valid), the companions and the pictures | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample plants and storage export (mc-1.21.11) keeps the pictures in the vanilla resource pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample plants and storage export (mc-1.21.11) leaves out the loot tables and the runtime layer in the vanilla data pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-portals.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample portals export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample portals export (mc-1.21.11) holds the definitions, portal states and models, tags and the dimension, all valid | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample portals export (mc-1.21.11) keeps the dimension and the functions in the vanilla data pack, portals optional | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-rules.golden.test.ts` (6)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample rules export (mc-1.21.11) compiles plain rules to actions and the others to three type-checked scripts | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |
| sample rules export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample rules export (mc-1.21.11) expands with no problems and passes every project validator with no problems at all | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |
| sample rules export (mc-1.21.11) holds the definitions (valid) with the rules events and the generated scripts | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |
| sample rules export (mc-1.21.11) leaves the rules and the loot tables out of the vanilla data pack | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |
| sample rules export (mc-1.21.11) leaves the rules out of the vanilla resource pack | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-script.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample script export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample script export (mc-1.21.11) holds the definitions and every script as ES5 JavaScript | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-vanilla-blocks.golden.test.ts` (6)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample vanilla blocks export (mc-1.21.11) compiles the rules (the /greet one into its event) and type-checks both scripts | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |
| sample vanilla blocks export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample vanilla blocks export (mc-1.21.11) expands with no problems and passes every project validator with no problems at all | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |
| sample vanilla blocks export (mc-1.21.11) holds the definitions (valid), the companions, the pictures and the tab | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |
| sample vanilla blocks export (mc-1.21.11) keeps the pictures and the writing-screen pictures in the vanilla resource pack | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |
| sample vanilla blocks export (mc-1.21.11) leaves out the loot tables and keeps the macro function in the vanilla data pack | some rules need a script, and 1.21.11 has no script runtime in MSM yet (the runtime on 1.21.11); the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-vehicles.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample vehicles export (mc-1.21.11) carries no vehicle, key or HUD definition in the vanilla resource pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample vehicles export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample vehicles export (mc-1.21.11) holds the definitions (valid), the models, the pictures, the keys and the script | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample vehicles export (mc-1.21.11) leaves the mod items out of the vanilla data pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-villagers-and-fluids.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample villagers and fluids export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the content jar on 1.21.11: the `fabric` facts and a 1.21.11 golden; its lowered files first need B1377 |
| sample villagers and fluids export (mc-1.21.11) holds the definitions (valid), the profession pictures, the liquid models and the fluid tags | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample villagers and fluids export (mc-1.21.11) keeps the pictures in the vanilla resource pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |
| sample villagers and fluids export (mc-1.21.11) keeps the trades, sets, tags and the Glow Moon in the vanilla data pack | the export builds the mod (`msm:mod` to `fabric.mod.json`, the content jar), which needs the Fabric facts and versions 1.21.11 has not got yet; the files converted by B1377 pass (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/take-out-filter.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| a filter in the exports (mc-1.21.11) gives a jar holding only the filter one empty tag, so Fabric reads its pack.mcmeta | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| a filter in the exports (mc-1.21.11) leaves pack.mcmeta out of a jar without a filter, as before | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| a filter in the exports (mc-1.21.11) re-anchors 1.5.32’s rules in the jar too | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| a filter in the exports (mc-1.21.11) writes the filter into the Fabric mod jar’s pack.mcmeta | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/lowering.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 msm:mod default | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| golden lowering for mc-1.21.11 msm:mod full | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| golden lowering for mc-1.21.11 msm:potion brews_haste_no_splash | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |
| golden lowering for mc-1.21.11 msm:potion default | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |
| golden lowering for mc-1.21.11 msm:potion frost_potion | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plugin.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| vanilla facts for mc-1.21.11 has the folders lowering uses | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| vanilla facts for mc-1.21.11 msm:mod default data validates | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| vanilla facts for mc-1.21.11 msm:potion default data validates | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/potion.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| msm:potion recipes on mc-1.21.11 accepts a tag as the ingredient and rejects an unknown potion | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |
| msm:potion recipes on mc-1.21.11 validates every recipe of every combination as resource:recipe | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/templates.test.ts` (6)

| Test | Why it fails on 1.21.11 today |
|---|---|
| templates for mc-1.21.11 msm_mod validates, passes the validators and lowers cleanly | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| templates for mc-1.21.11 msm_potion_custom_effect validates, passes the validators and lowers cleanly | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |
| templates for mc-1.21.11 msm_potion_long_strong validates, passes the validators and lowers cleanly | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |
| templates for mc-1.21.11 msm_block_hanging_sign validates, passes the validators and lowers cleanly | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| templates for mc-1.21.11 msm_block_sleeping_bag validates, passes the validators and lowers cleanly | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| templates for mc-1.21.11 msm_block_wooden_sign validates, passes the validators and lowers cleanly | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |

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

### `@msm/exporters`, `packages/exporters/test/sample-game-modes.golden.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample game modes export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | found by B1394, whose rules overlay now plays the arena rules from 1.21.11's data pack: the content jar on 1.21.11 needs the `fabric` facts, and the lucky block's hand-written script names the runtime's events (`scripting.unknown-handler`), the script runtime coming with Fabric |
| sample game modes export (mc-1.21.11) expands with no problems and passes every validator with nothing above info | found by B1394, whose rules overlay now plays the arena rules from 1.21.11's data pack: the content jar on 1.21.11 needs the `fabric` facts, and the lucky block's hand-written script names the runtime's events (`scripting.unknown-handler`), the script runtime coming with Fabric |
| sample game modes export (mc-1.21.11) exports the content jar with the games functions, the bridge and both scripts | found by B1394, whose rules overlay now plays the arena rules from 1.21.11's data pack: the content jar on 1.21.11 needs the `fabric` facts, and the lucky block's hand-written script names the runtime's events (`scripting.unknown-handler`), the script runtime coming with Fabric |

### `@msm/exporters`, `packages/exporters/test/sample-rules-paper.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample rules for Paper export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | found by B1394: the content jar on 1.21.11 needs the `fabric` facts, and the sample's hand-written scripts name the runtime's events (`scripting.unknown-handler`), the script runtime coming with Fabric; its vanilla data pack passes on 1.21.11 (ADR 0144 A2) |
| sample rules for Paper export (mc-1.21.11) expands with no problems and passes every validator with nothing above info | found by B1394: the content jar on 1.21.11 needs the `fabric` facts, and the sample's hand-written scripts name the runtime's events (`scripting.unknown-handler`), the script runtime coming with Fabric; its vanilla data pack passes on 1.21.11 (ADR 0144 A2) |
| sample rules for Paper export (mc-1.21.11) exports the content jar with the four rule scripts and the signal command | found by B1394: the content jar on 1.21.11 needs the `fabric` facts, and the sample's hand-written scripts name the runtime's events (`scripting.unknown-handler`), the script runtime coming with Fabric; its vanilla data pack passes on 1.21.11 (ADR 0144 A2) |
| sample rules for Paper export (mc-1.21.11) reaches every rule of the one hook tag two listeners share (B1105b) | found by B1394: the content jar on 1.21.11 needs the `fabric` facts, and the sample's hand-written scripts name the runtime's events (`scripting.unknown-handler`), the script runtime coming with Fabric; its vanilla data pack passes on 1.21.11 (ADR 0144 A2) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/furniture.golden.test.ts` (8)

| Test | Why it fails on 1.21.11 today |
|---|---|
| furniture lowering for mc-1.21.11 furniture-bed | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| furniture lowering for mc-1.21.11 furniture-bed-item-picture | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| furniture lowering for mc-1.21.11 furniture-hanging-sign | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| furniture lowering for mc-1.21.11 furniture-sign | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of bed with no problem | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of hanging_sign with no problem | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of sign with no problem | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |
| furniture lowering for mc-1.21.11 parents every generated block model on a template the target lists | stands on 26.x-only vanilla content, not a format (moved from B1377, then from B1394): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers, which on 1.21.11 MSM's runtime would draw; B1394 found no vanilla model to stand in, so the furniture waits for the Fabric mod on 1.21.11 or says so in words |

## B1384, search words and the AI helper

### `@msm/app`, `app/test/search/answer-regressions.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| answers from the words reads no taming food from a fox | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |

### `@msm/app`, `app/test/search/golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the fixed query set names only results the search has, on every target | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |
| the fixed query set reads the expected answers and behaviours for most queries that have them | the search on 1.21.11 finds fewer flows and things (Fabric flows not offered, fewer vanilla names): its golden rates and thresholds on an older version |
| the fixed query set meets the bars: mc-1.21.11, names file, sample mod | found by B1394: the library offers the Gear set and Throwable flows only with Fabric and the Make a world flows only with the World designer on 1.21.11 (ADR 0158 D9), so the search there finds fewer flows (`armour` no longer finds Gear set): its golden rates and thresholds on an older version |
| the fixed query set meets the bars: mc-1.21.11, no names, empty mod | found by B1394: the library offers the Gear set and Throwable flows only with Fabric and the Make a world flows only with the World designer on 1.21.11 (ADR 0158 D9), so the search there finds fewer flows (`armour` no longer finds Gear set): its golden rates and thresholds on an older version |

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

### `@msm/app`, `app/test/search/host.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the search host finds a flow through the plugins’ words in either spelling | found by B1394: the library offers the Gear set and Throwable flows only with Fabric and the Make a world flows only with the World designer on 1.21.11 (ADR 0158 D9), so the search there finds fewer flows (`armour` no longer finds Gear set): its golden rates and thresholds on an older version |

## B1381, the change set (moved by B1394)

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/plugin.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| target mc-1.21.11 lowers every default to a valid file | refers to vanilla content 1.21.11 names differently, not a format (moved from B1377, then from B1394): the cat, pig, cow and chicken looks name 26.x textures (`entity/cat/cat_tabby`, `entity/pig/pig_temperate` and others) 1.21.11 calls by older names (warnings); the change set's renames (B1381) give the old names, which B1394's folder refusals do not |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/templates.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| data pack templates for mc-1.21.11 cat_variant validates and lowers cleanly | refers to vanilla content 1.21.11 names differently, not a format (moved from B1377, then from B1394): the cat, pig, cow and chicken looks name 26.x textures (`entity/cat/cat_tabby`, `entity/pig/pig_temperate` and others) 1.21.11 calls by older names (warnings); the change set's renames (B1381) give the old names, which B1394's folder refusals do not |

## B1396, the move in the app and the library (moved by B1394)

### `@msm/app`, `app/test/components/showcase/showcases.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every clip crop plays to its end on mc-1.21.11 | the clip's example spreads its patch with the int provider `trapezoid`, which 1.21.11 has not got: refused in words by B1377 (moved from B1394, whose library counts pin it under "refused in words: cannot come"); the example is to move down or be offered only where it can be made |

## B1394, vanilla packs on 1.21.11 and the library

5 left (B1394, 2026-12-16): the rest pass, or moved to the brief that owns what still fails, with the reason in their rows.

### `@msm/exporters`, `packages/exporters/test/sample-community-games.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample community games export (mc-1.21.11) duels exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |
| sample community games export (mc-1.21.11) game-night exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |
| sample community games export (mc-1.21.11) hide-and-seek exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |
| sample community games export (mc-1.21.11) lifesteal exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |
| sample community games export (mc-1.21.11) murder-mystery exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |

## Added by B1375c (sim, interop)

B1375c, 2026-12-16, ran `@msm/sim` and `@msm/interop` against 1.21.11, which B1375b had not. The tests of a fact 1.21.11 leaves out by design (redstone, preview facts, data forms, game rule defaults) now run on the targets that have it, chosen with `packages/sim/test/targets-with.ts`. The cases below stay failing until the brief named lands. A "suite" row is a `describe` whose `beforeAll` fails: its tests are reported as skipped, and the suite fails.

| Brief | Open | By package |
|---|---:|---|
| B1377b | 2 | `@msm/sim` 2 |
| B1382 | 8 | `@msm/sim` 3 tests and 4 suites, `@msm/interop` 1 |
| B1383 | 1 | `@msm/sim` 1 |
| reserve B1390 | 6 | `@msm/sim` 6 |
| All | 17 | |

### B1377b, the lowering's leftovers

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

