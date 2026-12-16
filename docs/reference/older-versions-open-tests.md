# Older versions: the open 1.21.11 test cases

B1375b, 2026-12-16 (ADR 0158, `docs/PLAN-older-versions.md`). B1375 added `mc-1.21.11` to `builtInTargets`, so every test that runs on each built-in target runs on 1.21.11 too. B1375b scoped the tests of a feature built on a fact 1.21.11 leaves out by design (`packages/targets/mc-1.21.11/CHANGES.md`, "Left out, with their features") to the targets that have the fact, by the fact's presence, with a test of what 1.21.11 does instead. The tests below are the rest: each 1.21.11 case is expected to pass once the brief named lands, so each list is that brief's exit criteria. A test leaves the list when it passes; none is skipped, filtered or loosened meanwhile, and the 26.3 and 26.4 cases are unchanged.

Run each package with `pnpm --filter <package> test -- --maxWorkers=2`. A test named "(the whole file)" fails while the file loads.

## Totals

| Brief | Open tests | By package |
|---|---:|---|
| B1377b | 19 | `@msm/app` 19 |
| B1382 | 146 | `@msm/app` 7, `@msm/exporters` 109, `@msm/plugin-blocks-items` 13, `@msm/plugin-rules` 17 |
| B1384 | 7 | `@msm/app` 7 |
| B1394 | 560 | `@msm/app` 11, `@msm/exporters` 487, `@msm/plugin-blocks-items` 17, `@msm/plugin-datapack` 27, `@msm/plugin-entities` 4, `@msm/plugin-library` 1, `@msm/plugin-worldgen` 13 |
| All | 732 | |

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

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/templates.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| templates for mc-1.21.11 msm_mod validates, passes the validators and lowers cleanly | the Fabric mod jar on 1.21.11 needs the target's `fabric` facts (`export.no-fabric-target` today) |
| templates for mc-1.21.11 msm_potion_custom_effect validates, passes the validators and lowers cleanly | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |
| templates for mc-1.21.11 msm_potion_long_strong validates, passes the validators and lowers cleanly | a potion brews by brewing recipes as data, 26.x only: on 1.21.11 the format is refused with a sentence (B1377), so brewing a mod potion there is registered in code by the runtime (Fabric) or refused by the kind; moved from B1377 |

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

### `@msm/app`, `app/test/components/showcase/example-files.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| exampleFiles lowers the wood set for the showcase namespace with no problem on both targets | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the kind lowering throws for want of the fact (`lowering/fuel.ts`) before any file is converted; refused in words or left to the runtime by the plugin, not a format (moved from B1377) |

### `@msm/app`, `app/test/components/showcase/flow-clips.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every flow clip flow-custom_ore validates and plays to its end on mc-1.21.11 | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the kind lowering throws for want of the fact (`lowering/fuel.ts`) before any file is converted; refused in words or left to the runtime by the plugin, not a format (moved from B1377) |
| every flow clip flow-tree validates and plays to its end on mc-1.21.11 | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the kind lowering throws for want of the fact (`lowering/fuel.ts`) before any file is converted; refused in words or left to the runtime by the plugin, not a format (moved from B1377) |

### `@msm/app`, `app/test/components/showcase/showcases.test.ts` (7)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every clip crop plays to its end on mc-1.21.11 | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the kind lowering throws for want of the fact (`lowering/fuel.ts`) before any file is converted; refused in words or left to the runtime by the plugin, not a format (moved from B1377) |
| every clip wood-set plays to its end on mc-1.21.11 | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the kind lowering throws for want of the fact (`lowering/fuel.ts`) before any file is converted; refused in words or left to the runtime by the plugin, not a format (moved from B1377) |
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

### `@msm/exporters`, `packages/exporters/test/live-views-fixture.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| live views parity fixture mc-1.21.11 exports exactly the committed lowered data pack | the fixture writes `block_transformer`, a folder 1.21.11 lacks, and two loot tables that count with the 26.x number provider `sum` (refused with a sentence by B1377); refused or left out where the target cannot take them (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-community-games.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample community games export (mc-1.21.11) duels exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button` and others), left out of 1.21.11's facts (B1375): a fact for 1.21.11, not a format (moved from B1377) |
| sample community games export (mc-1.21.11) game-night exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button` and others), left out of 1.21.11's facts (B1375): a fact for 1.21.11, not a format (moved from B1377) |
| sample community games export (mc-1.21.11) hide-and-seek exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button` and others), left out of 1.21.11's facts (B1375): a fact for 1.21.11, not a format (moved from B1377) |
| sample community games export (mc-1.21.11) lifesteal exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button` and others), left out of 1.21.11's facts (B1375): a fact for 1.21.11, not a format (moved from B1377) |
| sample community games export (mc-1.21.11) murder-mystery exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button` and others), left out of 1.21.11's facts (B1375): a fact for 1.21.11, not a format (moved from B1377) |

### `@msm/exporters`, `packages/exporters/test/sample-datapack.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample data pack export (mc-1.21.11) data zip has the recorded SHA-256 in two time zones | the 1.21.11 goldens of the vanilla packs and the sample data and resource packs |
| sample data pack export (mc-1.21.11) exports a resource pack holding only its pack.mcmeta and manifest | the sample has a brewing recipe as data (refused with a sentence on 1.21.11 by B1377) and a wolf look with a baby look (dropped with a sentence); every export lowers the whole project, so the resource pack export carries those problems too: the sample on 1.21.11, with the other sample data pack rows (found by B1377) |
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

### `@msm/exporters`, `packages/exporters/test/sample-villagers-and-fluids.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample villagers and fluids export (mc-1.21.11) expands with no problems and passes every project validator with no problems at all | the sample's traders and trade sets are 26.x data (`trade_set`, `villager_trade`), refused on 1.21.11 by folder (ADR 0158 A7), not a format (moved from B1377) |
| sample villagers and fluids export (mc-1.21.11) validates every element with zero problems | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/exporters`, `packages/exporters/test/vanilla-parity-3.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| vanilla parity 3, batch 1, in the vanilla data pack leaves out what names the new blocks and keeps the rest (mc-1.21.11) | the fixture writes `block_transformer`, a folder 1.21.11 lacks, and two loot tables that count with the 26.x number provider `sum` (refused with a sentence by B1377); refused or left out where the target cannot take them (moved from B1377) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/furniture.golden.test.ts` (8)

| Test | Why it fails on 1.21.11 today |
|---|---|
| furniture lowering for mc-1.21.11 furniture-bed | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| furniture lowering for mc-1.21.11 furniture-bed-item-picture | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| furniture lowering for mc-1.21.11 furniture-hanging-sign | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| furniture lowering for mc-1.21.11 furniture-sign | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of bed with no problem | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of hanging_sign with no problem | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| furniture lowering for mc-1.21.11 lowers and validates the defaults of sign with no problem | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| furniture lowering for mc-1.21.11 parents every generated block model on a template the target lists | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/lowering.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 msm:block ruby_log_fuel_compost | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the kind lowering throws for want of the fact (`lowering/fuel.ts`) before any file is converted; refused in words or left to the runtime by the plugin, not a format (moved from B1377) |
| golden lowering for mc-1.21.11 msm:item ruby_coal_fuel_compost | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the kind lowering throws for want of the fact (`lowering/fuel.ts`) before any file is converted; refused in words or left to the runtime by the plugin, not a format (moved from B1377) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plants-3.golden.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| growing plant lowering for mc-1.21.11 names only tags the target has, the soils as its plant facts | `blocks.stemTags` and `plantSoils` wait for B1394 (1.21.11 has no such tags; a soil is the block's code) |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/plugin.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| vanilla facts for mc-1.21.11 has every vanilla data component the conflict check names | refers to vanilla content 1.21.11 lacks, not a format (moved from B1377): the conflict check names `cooking_fuel` and other 26.x-only data components; the cocoa template names the block tag `#minecraft:supports_cocoa` |

### `@msm/plugin-blocks-items`, `packages/plugins/blocks-items/test/templates.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| templates for mc-1.21.11 msm_block_cocoa_pod validates, passes the validators and lowers cleanly | refers to vanilla content 1.21.11 lacks, not a format (moved from B1377): the conflict check names `cooking_fuel` and other 26.x-only data components; the cocoa template names the block tag `#minecraft:supports_cocoa` |
| templates for mc-1.21.11 msm_block_hanging_sign validates, passes the validators and lowers cleanly | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| templates for mc-1.21.11 msm_block_sleeping_bag validates, passes the validators and lowers cleanly | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| templates for mc-1.21.11 msm_block_wooden_sign validates, passes the validators and lowers cleanly | stands on 26.x-only vanilla content, not a format (moved from B1377): beds and signs are parented on 26.x block model templates (`template_bed_head`, `template_sign_rot_0`, `template_hanging_sign_rot_0`) and textures (`green_bed_head_up`) 1.21.11 lacks, where its beds and signs are drawn by block entity renderers; the lowering says so in words or draws them another way |
| templates for mc-1.21.11 msm_item_fuel validates, passes the validators and lowers cleanly | a compost chance is a context provider on 26.x and code on 1.21.11 (`items.compostProviders` left out): the kind lowering throws for want of the fact (`lowering/fuel.ts`) before any file is converted; refused in words or left to the runtime by the plugin, not a format (moved from B1377) |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/lowering.golden.test.ts` (15)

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
| golden lowering for mc-1.21.11 minecraft:sulfur_cube_archetype ruby | refers to vanilla content 1.21.11 lacks, not a format (moved from B1377): the sulfur cube and its item tags are 26.x only; the kind or its sample is offered only where the target has them |
| golden lowering for mc-1.21.11 minecraft:tag/potion mixed | refers to vanilla content 1.21.11 lacks, not a format (moved from B1377): the sample names the potion tag `#minecraft:douses_fire`, which 1.21.11 has not got (a warning) |
| golden lowering for mc-1.21.11 minecraft:tag/villager_trade mixed | refers to vanilla content 1.21.11 lacks, not a format (moved from B1377): the villager trades are data on 26.x only, so the tag names ids 1.21.11 has not got |
| golden lowering for mc-1.21.11 minecraft:tag/worldgen/feature mixed | refers to vanilla content 1.21.11 lacks, not a format (found by B1377, whose registry index now knows the feature tag registry under both names): the sample names the feature tag `#minecraft:can_spawn_from_bone_meal`, and 1.21.11 has no feature tags |
| golden lowering for mc-1.21.11 minecraft:trade_set ruby | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:trim_material ruby | refused with a sentence on 1.21.11 by B1377: the sample's trim material has a palette of its own (`example:trim/ruby`), and 1.21.11 finds trim palettes by name in vanilla's armour trim pictures; offered only where the target can take it |
| golden lowering for mc-1.21.11 minecraft:world_clock ruby | writes `world_clock`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/plugin.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| target mc-1.21.11 lowers every default to a valid file | `trade_set` and the other kinds whose folder 1.21.11 lacks still lower there (moved from B1377, every other kind converts cleanly): refused through `dataSince` |
| target mc-1.21.11 resolves every kind schema | kinds whose folder 1.21.11 lacks (`trade_set` and others) have no schema there: refused through `dataSince` |

### `@msm/plugin-datapack`, `packages/plugins/datapack/test/templates.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| data pack templates for mc-1.21.11 block_transformer validates and lowers cleanly | writes `block_transformer`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| data pack templates for mc-1.21.11 cat_variant validates and lowers cleanly | refers to vanilla content 1.21.11 names differently, not a format (moved from B1377): the template names the cat texture `entity/cat/cat_tabby`, which 1.21.11 calls by its older name (a warning) |
| data pack templates for mc-1.21.11 context_float_provider validates and lowers cleanly | writes `context_float_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| data pack templates for mc-1.21.11 context_int_provider validates and lowers cleanly | writes `context_int_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| data pack templates for mc-1.21.11 decorated_pot_pattern validates and lowers cleanly | writes `decorated_pot_pattern`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| data pack templates for mc-1.21.11 recipe_brewing validates and lowers cleanly | refused with a sentence on 1.21.11 by B1377 (brewing recipes as data are 26.x only; moved from B1377): the template is to be offered only where the target can take it |
| data pack templates for mc-1.21.11 recipe_brewing_splash validates and lowers cleanly | refused with a sentence on 1.21.11 by B1377 (brewing recipes as data are 26.x only; moved from B1377): the template is to be offered only where the target can take it |
| data pack templates for mc-1.21.11 sulfur_cube_archetype validates and lowers cleanly | refers to vanilla content 1.21.11 lacks, not a format (moved from B1377): the sulfur cube and its item tags are 26.x only; the kind or its sample is offered only where the target has them |
| data pack templates for mc-1.21.11 test_environment validates and lowers cleanly | refused with a sentence on 1.21.11 by B1377 (the `difficulty` test environment is 26.x only; moved from B1377): the template is to be offered only where the target can take it |
| data pack templates for mc-1.21.11 trade_set validates and lowers cleanly | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-entities`, `packages/plugins/entities/test/villager-templates.test.ts` (3)

| Test | Why it fails on 1.21.11 today |
|---|---|
| villager templates for mc-1.21.11 msm_entity_fair_trader validates, reports no problems and lowers to valid files | the trader templates name vanilla trade sets (`minecraft:wandering_trader/common`), data 1.21.11 has not got (the data-driven traders are left out there, ADR 0158 A7), not a format (moved from B1377) |
| villager templates for mc-1.21.11 msm_entity_wandering_merchant validates, reports no problems and lowers to valid files | the trader templates name vanilla trade sets (`minecraft:wandering_trader/common`), data 1.21.11 has not got (the data-driven traders are left out there, ADR 0158 A7), not a format (moved from B1377) |
| villager templates for mc-1.21.11 msm_villager_profession validates, reports no problems and lowers to valid files | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-entities`, `packages/plugins/entities/test/villagers.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden villager lowering for mc-1.21.11 profession | writes `trade_set`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-library`, `packages/plugins/library/test/flow-examples.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| an example for every flow names examples that are in the gallery and offered wherever their flow is | a library starter or example on 1.21.11: offered where it cannot be made, or its files fail there (the library's 1.21.11 counts; the move down is B1396) |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/lowering.golden.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| golden lowering for mc-1.21.11 minecraft:worldgen/block_state_provider default | writes `block_state_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:worldgen/carver default | refused with a sentence on 1.21.11 by B1377: a 26.x cave carver (count, thickness, room size) has no 1.21.11 form, whose carvers need `yScale` and `lava_level` that 26.x has not got; the kind and its template are to be offered only where the target can take them (moved from B1377) |
| golden lowering for mc-1.21.11 minecraft:worldgen/material_condition default | writes `material_condition`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| golden lowering for mc-1.21.11 minecraft:worldgen/material_rule default | writes `material_rule`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/plugin.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| default data for mc-1.21.11 minecraft:worldgen/block_state_provider lowers to its folder and validates | writes `block_state_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| default data for mc-1.21.11 minecraft:worldgen/carver lowers to its folder and validates | refused with a sentence on 1.21.11 by B1377: a 26.x cave carver (count, thickness, room size) has no 1.21.11 form, whose carvers need `yScale` and `lava_level` that 26.x has not got; the kind and its template are to be offered only where the target can take them (moved from B1377) |
| default data for mc-1.21.11 minecraft:worldgen/material_condition lowers to its folder and validates | writes `material_condition`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| default data for mc-1.21.11 minecraft:worldgen/material_rule lowers to its folder and validates | writes `material_rule`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |

### `@msm/plugin-worldgen`, `packages/plugins/worldgen/test/templates.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| worldgen templates for mc-1.21.11 block_state_provider validates and lowers cleanly | writes `block_state_provider`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| worldgen templates for mc-1.21.11 carver validates and lowers cleanly | refused with a sentence on 1.21.11 by B1377: a 26.x cave carver (count, thickness, room size) has no 1.21.11 form, whose carvers need `yScale` and `lava_level` that 26.x has not got; the kind and its template are to be offered only where the target can take them (moved from B1377) |
| worldgen templates for mc-1.21.11 material_condition validates and lowers cleanly | writes `material_condition`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| worldgen templates for mc-1.21.11 material_rule validates and lowers cleanly | writes `material_rule`, a folder 1.21.11 lacks: refused in words through `dataSince`, and its template offered only where the folder exists |
| worldgen templates for mc-1.21.11 placed_feature_patch validates and lowers cleanly | refused with a sentence on 1.21.11 by B1377: the template spreads its patch with the int provider `trapezoid`, which 1.21.11 has not got; the template is to be offered only where the target can take it (moved from B1377) |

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

