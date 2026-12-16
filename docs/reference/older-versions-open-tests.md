# Older versions: the open 1.21.11 test cases

B1375b, 2026-12-16 (ADR 0158, `docs/PLAN-older-versions.md`). B1375 added `mc-1.21.11` to `builtInTargets`, so every test that runs on each built-in target runs on 1.21.11 too. B1375b scoped the tests of a feature built on a fact 1.21.11 leaves out by design (`packages/targets/mc-1.21.11/CHANGES.md`, "Left out, with their features") to the targets that have the fact, by the fact's presence, with a test of what 1.21.11 does instead. The tests below are the rest: each 1.21.11 case is expected to pass once the brief named lands, so each list is that brief's exit criteria. A test leaves the list when it passes; none is skipped, filtered or loosened meanwhile, and the 26.3 and 26.4 cases are unchanged.

Run each package with `pnpm --filter <package> test -- --maxWorkers=2`. A test named "(the whole file)" fails while the file loads.

## Totals

| Brief | Open tests | By package |
|---|---:|---|
| B1377c | 1 | `@msm/app` 1 |
| B1384 | 10 | `@msm/app` 10 |
| B1394 | 5 | `@msm/exporters` 5 |
| All | 16 | |

The sections "Added by B1375c (sim, interop)" and "Moved by B1382" at the end hold 59 more rows (a suite row counts once): B1377c 8, B1383 1, B1390 40, B1398 10.

## B1377, the 1.21.11 formats and the lowered files

None left (B1377, 2026-12-16): each case passes, or was moved to the brief that owns what still fails, with the reason in its row.

## B1378, coverage and the live views on 1.21.11

None left (B1378, 2026-12-16).

## B1379, the app on an older target

None left (B1379, 2026-12-16): 19 pass; the rest moved to B1377b.

## B1377b, an older target's elements in the app, the lowering's leftovers and the sizes

None left (B1377b, 2026-12-16): the app and `tools/check-project` read an older target's elements with the schema of the target they are converted from (`elementFormatsTarget`), and the lowered files with the older target's own; every row passes.

## B1382, Fabric mods on 1.21.11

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

None left (B1396, 2026-12-16).

## B1396, the move in the app and the library (moved by B1394)

None left (B1396, 2026-12-16).

## B1394, vanilla packs on 1.21.11 and the library

The rows left here wait for the games' data forms measured on a 1.21.11 server: brief B1398 owns them.

5 left (B1394, 2026-12-16): the rest pass, or moved to the brief that owns what still fails, with the reason in their rows.

### `@msm/exporters`, `packages/exporters/test/sample-community-games.golden.test.ts` (5)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample community games export (mc-1.21.11) duels exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |
| sample community games export (mc-1.21.11) game-night exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |
| sample community games export (mc-1.21.11) hide-and-seek exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |
| sample community games export (mc-1.21.11) lifesteal exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |
| sample community games export (mc-1.21.11) murder-mystery exports the vanilla data pack with no problem above info | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): a fact measured on a 1.21.11 server for `packages/targets/mc-1.21.11/`, outside B1394's rows, so no B1394 change makes them pass; the plan names the brief (moved from B1377) |

## B1377c, the converters' and the app's leftovers

Decision (orchestrator, 2026-12-16): a Showcase card whose example does not lower whole on the target is not shown there.

### `@msm/app`, `app/test/components/showcase/showcases.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| every clip crop plays to its end on mc-1.21.11 | the clip's example spreads its wild patch with the int provider `trapezoid`, which 1.21.11 has not got: refused in words by B1377, and since B1396 listed under "What cannot come" when the example is made on 1.21.11 (made as on the newest version and moved down, ADR 0158 A6), so the example's lowering on 1.21.11 keeps that refusal. Two ways, each the orchestrator's: offer the card only where its example lowers whole (a field on the showcase card; `app/src/renderer/src/showcase/`, no brief's owner file), or convert `trapezoid` exactly into 1.21.11's `weighted_list` (a triangle of weights) once its spread is measured on a 26.x server (B1377's converters; it was refused because the mcdoc alone gives no 1.21.11 form) |

## Added by B1375c (sim, interop)

B1375c, 2026-12-16, ran `@msm/sim` and `@msm/interop` against 1.21.11, which B1375b had not. The tests of a fact 1.21.11 leaves out by design (redstone, preview facts, data forms, game rule defaults) now run on the targets that have it, chosen with `packages/sim/test/targets-with.ts`. The cases below stay failing until the brief named lands. A "suite" row is a `describe` whose `beforeAll` fails: its tests are reported as skipped, and the suite fails.

| Brief | Open | By package |
|---|---:|---|
| B1377b | 2 | `@msm/sim` 2 |
| B1382 | 8 | `@msm/sim` 3 tests and 4 suites, `@msm/interop` 1 |
| B1383 | 1 | `@msm/sim` 1 |
| reserve B1390 | 6 | `@msm/sim` 6 |
| All | 17 | |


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

## Moved by B1382

B1382, 2026-12-16: the cases of B1382's lists (and of its rows in "Added by B1375c") that still fail once 1.21.11 has its `fabric` facts, each for a fact or format another brief or a reserve owns. Their briefs' totals above are the orchestrator's to update.

| Brief | Moved | By package |
|---|---:|---|
| B1377b | 8 | `@msm/app` 1, `@msm/exporters` 2, `@msm/plugin-rules` 5 |
| The games' data forms on 1.21.11 (no brief named) | 10 | `@msm/exporters` 10 |
| Reserve B1390 | 32 | `@msm/sim` 32 |
| All | 50 | |

### B1377c, the lowering's leftovers and the app's element schemas

#### `@msm/app`, `app/test/surprise.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| Surprise me: the mod validates with no errors and lowers to a content jar on mc-1.21.11 (50 seeds) | seeds that make a tree or an ore are checked with 1.21.11's schema while their elements are in the current formats (`schema.unknown-field` on the loot table and the tree feature, `schema.no-union-match` on its placed feature); the app's element schemas on an older target, as the Home tiles row above (moved from B1382: the content jar is there now) |

#### `@msm/exporters`, `packages/exporters/test/sample-villagers-and-fluids.golden.test.ts` (2)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample villagers and fluids export (mc-1.21.11) content jar has the recorded SHA-256 in two time zones | the pedlar names vanilla trade sets (`minecraft:wandering_trader/common`) that 1.21.11 has not got (its trades are code, traders left out, ADR 0158 A7), so the trader's definition in the content jar warns `schema.unknown-id`; a trader's vanilla trade sets left out in words, the lowering's leftovers, as the row above under B1377b (moved from B1382, which gives 1.21.11 the content jar) |
| sample villagers and fluids export (mc-1.21.11) holds the definitions (valid), the profession pictures, the liquid models and the fluid tags | the pedlar names vanilla trade sets (`minecraft:wandering_trader/common`) that 1.21.11 has not got (its trades are code, traders left out, ADR 0158 A7), so the trader's definition in the content jar warns `schema.unknown-id`; a trader's vanilla trade sets left out in words, the lowering's leftovers, as the row above under B1377b (moved from B1382, which gives 1.21.11 the content jar) |

#### `@msm/plugin-rules`, `packages/plugins/rules/test/overlay.test.ts` (1)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the function route on mc-1.21.11 writes every function-table entry as text the offline checker passes | the Paper rules overlay's functions (`msm/<ns>/paper/rules/datapack/`) write inline predicates in 26.x's shape (`{type:...}`), where 1.21.11 keys them by `condition`; a format of the lowered functions converted (moved from B1382: the script runtime is there now, so only this is left) |

#### `@msm/plugin-rules`, `packages/plugins/rules/test/player-hooks.test.ts` (4)

| Test | Why it fails on 1.21.11 today |
|---|---|
| the four player triggers on mc-1.21.11 writes player_died as functions the offline checker passes | the Paper rules overlay's functions (`msm/<ns>/paper/rules/datapack/`) write inline predicates in 26.x's shape (`{type:...}`), where 1.21.11 keys them by `condition`; a format of the lowered functions converted (moved from B1382: the script runtime is there now, so only this is left) |
| the four player triggers on mc-1.21.11 writes player_every as functions the offline checker passes | the Paper rules overlay's functions (`msm/<ns>/paper/rules/datapack/`) write inline predicates in 26.x's shape (`{type:...}`), where 1.21.11 keys them by `condition`; a format of the lowered functions converted (moved from B1382: the script runtime is there now, so only this is left) |
| the four player triggers on mc-1.21.11 writes player_joined as functions the offline checker passes | the Paper rules overlay's functions (`msm/<ns>/paper/rules/datapack/`) write inline predicates in 26.x's shape (`{type:...}`), where 1.21.11 keys them by `condition`; a format of the lowered functions converted (moved from B1382: the script runtime is there now, so only this is left) |
| the four player triggers on mc-1.21.11 writes player_respawned as functions the offline checker passes | the Paper rules overlay's functions (`msm/<ns>/paper/rules/datapack/`) write inline predicates in 26.x's shape (`{type:...}`), where 1.21.11 keys them by `condition`; a format of the lowered functions converted (moved from B1382: the script runtime is there now, so only this is left) |

### B1398, the games' data forms measured on 1.21.11

#### `@msm/exporters`, `packages/exporters/test/sample-community-games.golden.test.ts` (10)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sample community games export (mc-1.21.11) duels content jar has the recorded SHA-256 in two time zones | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) duels exports the content jar with the round functions and no msm definitions | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) game-night content jar has the recorded SHA-256 in two time zones | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) game-night exports the content jar with the round functions and no msm definitions | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) hide-and-seek content jar has the recorded SHA-256 in two time zones | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) hide-and-seek exports the content jar with the round functions and no msm definitions | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) lifesteal content jar has the recorded SHA-256 in two time zones | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) lifesteal exports the content jar with the round functions and no msm definitions | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) murder-mystery content jar has the recorded SHA-256 in two time zones | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |
| sample community games export (mc-1.21.11) murder-mystery exports the content jar with the round functions and no msm definitions | the games need the target's `dataForms` (`entity_is_type`, `dialog_command_button`, `player_hurt_by_team`, `player_has_advancement`), left out of 1.21.11's facts (B1375): the content jar now exports on 1.21.11 (B1382), but its round functions name these forms; a fact measured on a 1.21.11 server, as the five vanilla data pack rows under B1394 (moved from B1382) |

### Reserve B1390, Try it on 1.21.11

#### `@msm/sim`, `packages/sim/test/sim-parity.test.ts` (32)

| Test | Why it fails on 1.21.11 today |
|---|---|
| sim parity on mc-1.21.11 furnace_smelts_raw_iron_with_coal | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_flows_out_of_a_broken_wall | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_from_the_light_block | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_goes_when_the_torch_is_broken | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_lamp_switched_on_and_off | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_sky_through_a_glass_roof | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_sky_through_thin_blocks | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_sky_under_leaves | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_through_a_bottom_slab_in_a_wall | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_through_stairs_in_a_tunnel | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_torch_in_a_closed_room | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_torch_in_the_open | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 light_two_sources_meet | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 machine_grinds_cobblestone_with_coal | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 mob_dies_and_is_removed_twenty_ticks_later | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 mob_hand_hits_inside_and_after_the_hurt_window | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 mob_project_blade_and_the_attack_cooldown | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 mob_stronger_hit_while_hurt_deals_the_difference | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_comparator_reads_a_container | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_comparator_subtracts_its_side | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_dropper_fires_into_a_chest | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_dust_loses_one_a_block | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_hopper_locked_while_powered | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_lamp_goes_out_after_its_off_delay | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_observer_gives_a_short_pulse | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_piston_powered_from_above_moves_on_a_neighbour_change | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_piston_pushes_and_pulls_back | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_plate_lets_go_after_its_time | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_repeater_locked_from_the_side | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_repeater_waits_its_delay | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_sticky_piston_moves_a_slime_structure | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
| sim parity on mc-1.21.11 redstone_torch_turns_off_two_ticks_after_its_block_is_powered | Try it on 1.21.11 runs without the facts 1.21.11 leaves out (ADR 0158 D9): `redstone` and `loadPreviewFacts`, which its signals, light, block states, working screens and mobs with health read, so the 26.3 expectations are not met (moved from B1382: the fixture lowers there now) |
