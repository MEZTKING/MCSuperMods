# Older versions: the open 1.21.11 test cases

B1375b, 2026-12-16 (ADR 0158; its plan folded into the ADR at the close B1385, which records this list at All 0). B1375 added `mc-1.21.11` to `builtInTargets`, so every test that runs on each built-in target runs on 1.21.11 too. B1375b scoped the tests of a feature built on a fact 1.21.11 leaves out by design (`packages/targets/mc-1.21.11/CHANGES.md`, "Left out, with their features") to the targets that have the fact, by the fact's presence, with a test of what 1.21.11 does instead. The tests below are the rest: each 1.21.11 case is expected to pass once the brief named lands, so each list is that brief's exit criteria. A test leaves the list when it passes; none is skipped, filtered or loosened meanwhile, and the 26.3 and 26.4 cases are unchanged.

Run each package with `pnpm --filter <package> test -- --maxWorkers=2`. A test named "(the whole file)" fails while the file loads.

## Totals

| Brief | Open tests | By package |
|---|---:|---|
| All | 0 | |

The sections "Added by B1375c (sim, interop)" and "Moved by B1382" at the end hold no more rows (B1383c, 2026-12-16).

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

None left (B1384, 2026-12-16): the vanilla layer's count is the target's own registries' (an older version has fewer ids); the other nine already passed at B1384's base.

## B1381, the change set (moved by B1394)

None left (B1396, 2026-12-16).

## B1396, the move in the app and the library (moved by B1394)

None left (B1396, 2026-12-16).

## B1394, vanilla packs on 1.21.11 and the library

None left (B1398, 2026-12-16): the five community games data pack rows pass with the games' data forms measured on a 1.21.11 server.

## B1377c, the converters' and the app's leftovers

Decision (orchestrator, 2026-12-16): a Showcase card whose example does not lower whole on the target is not shown there.

## Added by B1375c (sim, interop)

B1375c, 2026-12-16, ran `@msm/sim` and `@msm/interop` against 1.21.11, which B1375b had not. The tests of a fact 1.21.11 leaves out by design (redstone, preview facts, data forms, game rule defaults) now run on the targets that have it, chosen with `packages/sim/test/targets-with.ts`. The cases below stay failing until the brief named lands. A "suite" row is a `describe` whose `beforeAll` fails: its tests are reported as skipped, and the suite fails.

| Brief | Open | By package |
|---|---:|---|
| All | 0 | |

None left (B1383c, 2026-12-16): the loot and predicate schema walks of an older target read the registries of the target its elements are written for (`elementFormatsTarget`, the orchestrator's decision of B1377b: element data and what Try it reads are in the current formats), not 1.21.11's own lists, with a test that an older target is walked with a current target's lists.

## Moved by B1382

B1382, 2026-12-16: the cases of B1382's lists (and of its rows in "Added by B1375c") that still fail once 1.21.11 has its `fabric` facts, each for a fact or format another brief or a reserve owns. Their briefs' totals above are the orchestrator's to update.

| Brief | Open | By package |
|---|---:|---|
| All | 0 | |

None left (B1383c, 2026-12-16). The 32 sim parity scenarios stand on facts 1.21.11 leaves out by design (ADR 0158 D9): played on mc-1.21.11 with 26.3's facts lent to it, all 163 scenarios match; with the preview facts alone 15 differ (`redstone`), with the redstone facts alone 18 (`previewFacts`; `light_lamp_switched_on_and_off` stands on both). `sim-parity.test.ts` names them in `STANDS_ON` and compares them with the game only on the targets that have the fact (`packages/sim/test/targets-with.ts`); on a target without it the scenario still plays and must differ, so one that stops needing the fact fails until it leaves the table. Every other scenario matches on 1.21.11. Reserve B1390 (Try it on 1.21.11) measures `redstone` and the preview facts on 1.21.11; the scenarios are then compared there with no change to the test.
