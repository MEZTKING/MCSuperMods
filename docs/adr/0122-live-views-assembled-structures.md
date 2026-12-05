# ADR 0122: Live views 4, assembled structures

## Context

The third follow-up batch of "Everything visible live" ([ADR 0119](0119-live-worldgen-preview.md) D1). The audit [`docs/LIVE-VIEW-AUDIT.md`](../LIVE-VIEW-AUDIT.md) gives it three kinds: `minecraft:worldgen/template_pool`, `minecraft:worldgen/structure` and `minecraft:worldgen/processor_list`. A single template draws in 3D today; a pool, a jigsaw structure and a processor list show no building.

Live world generation draws markers where a structure may start (its B585) and keeps "structures in the ground" as reserve B595. The game modes plan adds chests to the Structure Studio (B555) and a structure as a Try it ground (B558). deepslate has structure placement and a structure renderer but no jigsaw assembly and no processors (fact 4F4 below). How jigsaw assembly behaves in the game is learned only by observation: the spike B634 (questions 4S1–4S10).

The machinery (the `live_view` route, the registry, the frame, the fidelity levels) is [ADR 0120](0120-live-views-data.md)'s.

## Decision

### D1 Scope

The three kinds get a live view. Only jigsaw structures assemble; every other structure type shows a line saying it is built by the game itself.

### D2 The assembler lives in `@msm/terrain`

`@msm/terrain` gains `structures/` (assembly and processors), because the generated ground needs the same code and the package already holds live worldgen's structure markers. This takes over live worldgen's reserve B595; if B595 has run, this batch builds on it.

### D3 Clean room, by observation

The jigsaw rules are written from the data's own fields (name, target, pool, joint, priorities, weights, fallback, size, distance limit) and from structures the real server places from MSM's own fixture pools with the game's own commands, read back from the world. No Mojang method body is read. A rule that cannot be confirmed that way is not guessed: it is reported and listed as a limit.

### D4 Fidelity: a building your pools can make

- **Checked:** every join the assembler makes is one the game also accepts (matching names, the joint, no overlap, depth and distance kept), and over many seeds the piece counts, depths and pool use fall within the range the game's do (tolerance set by the spike).
- **About right:** which pieces a seed picks. The game's order of random draws is its code. The view says: "A building your pools can make. The one in your world will differ."
- **Only in the game:** non-jigsaw structure types, processor types the spike could not learn, mobs and block entity contents in pieces (listed, not placed).

### D5 Seeded and stepwise

The assembler is a generator of steps: a piece tried, placed, or refused with its reason. The view has a seed box and dice, **Play**, **Step** and a list of steps; each step lights the two jigsaw blocks that met. A pool edit reassembles after 150 ms and arrives piece by piece. An assembly stops at a piece limit the user can raise.

### D6 Processors

Applied by type id from the target's registry to a template the user picks, shown before and after with a swipe line and a seed, with the count of blocks each rule changed. Unsupported types are named and leave the template unchanged for that rule.

### D7 Vanilla pieces from the user's jar

A pool that names vanilla templates or pools reads them from the jar's structure files through the cache ([ADR 0011](0011-client-jar-asset-extraction.md)), never shipped or exported. Without the jar such a piece is a labelled box of its size where the size is known, else the set-up banner.

### D8 In Try it and on generated land

**Walk in it** loads an assembly as Try it's ground through the structure ground of the game modes plan, cut at the area's edge with a line. On the ground "My world generation" the pieces stand where the markers stood, on the generated land; terrain-matched pieces are flat unless reserve B648 runs.

### D9 Keeping it honest

A fixture `fixtures/structures-parity/` of self-written templates, pools, structures and processor lists; a parity GameTest places them on the real server on both versions and records statistics and before-and-after blocks in `expectations.json`; a Vitest test plays the same file through `@msm/terrain`. A schema-walk test fails on a processor type neither handled nor reported.

### D10 Order and budgets

Last of the three batches, after batch 3 and after the game modes plan closes (B562): it edits `StructureStudio.tsx` after B555 and uses B558's ground. Draft budgets (B634 sets them): a 100-piece assembly within 2 s in the worker, its first pieces within 250 ms; code 0.2 MB of renderer output.

## Alternatives considered

- **Place the structure on a local server and read the world back.** Exact, but needs Java and tens of seconds; not live. Kept as what the parity fixture does.
- **Show only the pool graph** (which pool leads to which). Cheap, and the Template Pool Studio's table already says most of it; it is not the building the rule asks to see.
- **Exact assembly at a seed.** Rejected: it needs the game's random order.
- **The assembler in the app or in `@msm/sim`.** Rejected: the generated ground is `@msm/terrain`'s, and `@msm/sim` stays free of deepslate.

## Consequences

- A jigsaw structure can be understood without starting the game, including why a piece never appears.
- `@msm/terrain` grows a structures area; live worldgen's markers become pieces.
- The cache holds the jar's structure files; a new fixture, a parity class and a CI step; an e2e spec.
- A third place, after terrain and loot, where MSM's result is "like the game's" rather than the game's; D4's line says so on every view.


## Findings at the close (B645, 2026-12-05)

Reviewed against the merged work of B634–B644 and B712 and their DEVLOG entries: `packages/terrain/src/structures/` (`api.ts`, `assemble.ts`, `jigsaw.ts`, `boxes.ts`, `processors.ts` and `processors/`), `packages/interop/src/minecraft-install/extract.ts` and `cache.ts` (schema 7), the channel `msm:v1:minecraft:structureTemplates`, `app/src/renderer/src/liveviews/structures/` (`index.ts`, `vanilla-pieces.ts`, `assembly/`, `processors/`), the Template Pool Studio's **See it assembled** and the Structure Studio's **Try a processor list on it**, `packages/sim/src/grounds/assembled.ts`, `app/src/renderer/src/tryit/grounds.ts`, `app/src/renderer/src/terrain/markers.ts`, `fixtures/structures-parity/` with `StructuresParityTest` and its CI step, `packages/terrain/test/structures-parity.test.ts`, `app/e2e/live-views-structures-path.spec.ts`, the AI helper's topic `packages/ai/src/prompt/structures.ts` and the guide pages `structures.md` and `live-views.md`. Evidence of the spike in [`docs/reference/spikes/b634/`](../reference/spikes/b634/README.md) (rules J1–J20, the processor table, the tolerance).

### Each decision's outcome

| Decision | Outcome |
|---|---|
| D1 Scope | Met: the template pool, the jigsaw structure and the processor list have a live view (B640, B641), and `docs/LIVE-VIEW-AUDIT.md` had no *needs one* row left after B641 (124 kinds then). At this close it counts 127 kinds: 118 with a live view, 0 needing one, 9 exempt. Any other structure type says "This kind of structure is built by the game itself." (4L2); 28 of the jar's 52 structures are jigsaw (4S9). |
| D2 In `@msm/terrain` | Built as decided: `structures/` holds the assembler and the processors, and took over live worldgen's reserve B595 (B642). **Changed:** the app runs them in a **structures worker** of its own, not a lane of the terrain worker (the terrain worker holds one world at a time); the app imports `@msm/terrain` only in its two workers (`components/terrain/imports.test.ts`), and `@msm/sim` takes an assembly as plain blocks (`AssembledPart` runs), never the engine. |
| D3 Clean room | Kept: `javap` signatures of `JigsawStructure` and `JigsawStructure$MaxDistance` only; the rules J1–J20 and the processor table come from MSM's own fixture pack on the real server, read back from saved structure starts and blocks. What was not confirmed is listed below (Follow-ups, "Not measured") and is "only in the game". |
| D4 Fidelity | Met. **Checked:** every exact counter of `expectations.json` is 0 on both versions (no illegal join, partial overlap, depth or distance breach), the deterministic fixtures' piece counts and the priority winners equal the game's, shares within \|z\| ≤ 4 and means within 4 standard errors over at least 200 assemblies (135 tests, about 9 s). **About right:** which pieces a seed picks (`BUILDING_LINE`). Three known processor differences are pinned in the test's `KNOWN` list with their cause and fail when fixed (Follow-ups). 26.3 and 26.4 assemble identically at the same world seed (J20), so one expectation set serves both, recorded per version. |
| D5 Seeded and stepwise | Built (B640): seed box and dice, **Play**/**Pause**, **Step** (the two jigsaw blocks that met drawn and named as lit), **Start over**, "N of M pieces", the step list with every placed piece and every refusal in plain words (`REFUSAL_WORDS`), ids under More options; an edit assembles again 150 ms after it, the steps arriving in batches every 16 ms or 64 steps. "Stopped at 500 pieces." with **Raise the limit** (500 more, up to 5,000). **Changed:** the step list draws only the newest 300 steps (`STEPS_DRAWN`), so a long assembly's early steps are not in the list (B643). |
| D6 Processors | Built (B638, B641): 11 processor types on both targets; 18 rows exact, 4 about right (`block_age`, `linear_pos`, `axis_aligned_linear_pos`, `lava_submerged_block`), 3 named (`clear`, `passthrough`, 26.4's `corner_constraint`); a building to try the list on (first those a pool places with this list), a **Swipe line** through one 3D view, "N of M blocks changed", one row per processor with its count and level; refreshed 100 ms after an edit (134 ms with the work). Jigsaw blocks become their final state first, shown as their own row. `processors-schema-walk.test.ts` fails on a type of either target neither handled nor named. |
| D7 Vanilla pieces | Built (B636): one binary pattern `^data/minecraft/structure/.+\.nbt$` in the bulk extraction (1,511 templates, kept gzipped as the jar stores them), cache schema 6 to 7; read by id over `msm:v1:minecraft:structureTemplates` (at most 256 ids, 2 MB a template, 32 MB an answer) and parsed in the renderer by `liveviews/structures/vanilla-pieces.ts` only; without the Minecraft folder the set-up banner when a pool names a Minecraft piece. Main never parses Mojang data. |
| D8 Try it and generated land | Built (B642): **Walk in it** loads the assembly at the view's seed as Try it's ground (flattened, later over earlier, every list member placed with its own processors, cropped around the start piece, "N of M pieces shown (K cut at the edge)."); One of my buildings lists jigsaw structures under "Put together from your pools:"; on **My world generation** the pieces stand at the markers' start corners on the land, at most the 4 starts nearest the window, seeded `<world seed>:<chunk x>:<chunk z>`. **About right:** the start height on land is sampled at the start chunk's corner, where the game reads the start piece's middle. Terrain-matched pieces and terrain adaptation stay flat (4L5); reserve B648 not run. |
| D9 Keeping it honest | Built (B639, B641): `fixtures/structures-parity/` (306 elements: 60 templates, 83 pools, 28 processor lists, 66 jigsaw structures, 66 sets of one structure each, a feature, an empty biome tag), `StructuresParityTest` with the version seam `StructureStarts`, the CI step "Structures parity GameTest" on both matrix versions, `expectations.json` (450 starts a structure over two world seeds, every processor list placed 32 times), and the Vitest parity test. **Found:** the fixture's `grid` piece holds only jigsaw blocks, so the e2e adds a floor, a post and a light in a temporary copy. |
| D10 Order and budgets | Ran last, after batch 3 and the game modes plan. **Budgets met by about a hundred times:** 100 pieces in 1.7 to 2.3 ms median (first piece 0.1 ms) against 2 s and 250 ms. **Size:** no first-paint code; the structures worker chunk is about 220 kB, a little over the 0.2 MB draft, all lazy; at B749 (2026-12-04, with B640 and B641 merged) the renderer was 18.5 MB of 21 (stop line 20.8), first paint 5.2 of 6 (stop line 5.5) and `app.asar` 27.9 of 32. B642's and B643's additions were not measured with `dist:dir`. |

### Measured

- **Assembler (B637, Node):** 100 pieces 1.7 to 2.3 ms median (worst 23 ms); the 113-piece lattice 1.1 to 1.4 ms; a town of about 121 pieces 1.3 ms; the 341-piece cube 11 to 13 ms; 841 pieces 10 to 11 ms.
- **The view (B640, B712):** the 841-piece lattice gathers in 2 to 4 ms, its first batch in 0.5 to 9 ms, the whole with each piece's blocks in 53 to 110 ms and flattened (7,569 blocks) in 13 to 22 ms; as lists of three members 41 and 53 ms median (members cost no measurable time). Drawing was not measured without WebGL.
- **Jar files (B634, B636):** 1,511 templates, +4.24 MB and +1,511 files in the cache (26.3: 16,229 files and 9.36 MB at schema 6 to 17,740 and 13.60 MB at schema 7; 26.4-snapshot-7: 16,694 and 9.60 MB to 18,205 and 13.84 MB); extraction 284 to 507 ms on a busy machine; parsing all templates 2.9 to 3.7 s on one thread, the 104 plains village templates 122 to 156 ms.
- **Parity (B639, B641):** a GameTest run about 50 s warm (assembly 12 to 19 s, processors 5 to 11 s); 26.3 and 26.4 each updated then checked twice, green; a deliberately broken copy failed on each broken field.
- **Walk in it (B642, SwiftShader under xvfb, noisy):** a 500-piece lattice laid into a ground in 20.5 ms; `grid_s20` (121 of 500 pieces shown, 3,185 blocks) 24 to 53 frames a second standing and 20 to 37 walking, loaded in 0.4 to 1.2 s; `grid_s7` (97 of 113 shown) 26 to 49 and 24 to 35; the flat floor 28 to 43 on the same machine.
- **e2e (B643):** `live-views-structures-path`, five tests (a pool stepped, seeded and edited; a list element; a processor list; the Jigsaw structure flow's Live tab; Walk in it), green three runs in a row at 1.1 to 1.2 min.
- **The AI helper (B644):** the topic `structures.ts` is 983 characters after a 242-character trim elsewhere; the prompt budget moved from 109,000 to 109,725 ([ADR 0125](0125-ai-helper-clarity.md) D7), confirmed at this close.

### What moved

- **Interfaces, all additively:** `AssembledPiece.members` (`PieceMember`: a list element's templates with their own processors and boxes, B712); `ProcessOptions` and `ProcessorListResult` beside `api.ts` rather than in it (B638); the ground `assembledGround`, `piecesOnLand` and `piecesShownLine` in `@msm/sim` `grounds/assembled.ts`; Try it's `GroundRequest` `{ kind: 'assembled', structure, seed }`; cache `schemaVersion` 7 and `AssetCacheInfoView.schemaVersion` 7. No plugin API or Script API change: the `rule_test`/`rule_test_type` rename does not change the JSON, so the engine reads ids only, and `corner_constraint` is named through `ProcessInput.facts.readsCornerConstraint`.
- **The Jigsaw structure flow:** the library's `jigsaw_structure` starter gained `creator` (group `worlds`), so the Creator has 71 flows; Home's **Make a building** opens it. It asks no questions, and the Live tab shows the hamlet's assembly once clicked (B643's follow-up).
- **Tests:** B636's jar test moved under `test/components/liveviews/structures/` (the renderer file broke the node project's typecheck); the starter snapshot, `flow-examples.test.ts` and `parameters.test.ts` follow the new flow.
- **The guide:** `structures.md` "See it assembled" (with 4L1–4L9 as a table) and `live-views.md` "Buildings put together"; 4L6 is worded as the view behaves: a feature piece is listed as "A plant or feature (placed by the game)" and not drawn; the seed's button is "New seed".

### Rules that stay

ADR 0120's and ADR 0121's rules, and for any later brief that touches structures: Minecraft's structure templates come only from the user's jar through the cache and the one channel, read in the renderer only by `vanilla-pieces.ts`, never exported, committed or sent to the AI helper; the app imports `@msm/terrain` only in the terrain and structures workers, and `@msm/sim` never imports it; a jigsaw rule or processor type is "checked" only with a case in `fixtures/structures-parity/` measured by `StructuresParityTest` on both versions and run by CI; a rule or type that cannot be measured is named, never guessed; the schema walk stays red for an unhandled processor type, rule test, position test, block entity modifier or pool element field of either target.

### Follow-ups

Kept in `docs/ROADMAP.md` "Live views 2 to 4" and `docs/HANDOFF.md` "Open follow-ups":

- **Terrain-matched pieces on generated land, reserve B648** (owner file `packages/terrain/src/structures/projection.ts`): `terrain_matching` per column and the five terrain adaptations (`beard_thin`, `beard_box`, `bury`, `encapsulate`), which B634 measured on generated land (4S4); only on the user's word.
- **The step list's 300-step window** (`STEPS_DRAWN`): a long assembly's early steps leave the list; a way to page back, or to keep every placed piece and drop only old refusals.
- **The start height on generated land** is sampled at the start chunk's corner, not the start piece's middle (about right, said in the notes).
- **List members' overwrite order** was not measured: the view draws a later member over an earlier one where they share a cell (`PARTS_LINE`); a fixture with two members sharing a cell in the next `StructuresParityTest` run would settle it.
- **The parity fixture's `grid` piece holds only jigsaw blocks**, so it draws nothing by itself; a floor and a post in the fixture (and a new expectations run) would let the e2e use it as it is.
- **A validator for a pool `size` of 0** (J11: the structure makes nothing and `place structure` fails), in the structures plugin's checks.
- **The Jigsaw structure flow** asks no questions and does not open on its Live tab (its main thing is not the structure).
- **Processors:** the three `KNOWN` differences of `structures-parity.test.ts`: block state tests against a template state that leaves `waterlogged` out (`rule_state`, `rule_rstate`) and `isFullBlock` for air and the sea lantern (`lava`), in `packages/terrain/src/structures/processors/`.
- **Speed and size:** parsing a whole vanilla village's templates (122 to 156 ms) still runs on the page's thread on first read; move it into the structures worker if it is felt. The structures worker chunk is about 220 kB; a side-effect-free `@msm/terrain/structures` export would shrink it.
- **Unowned housekeeping:** `engine-mod/CLAUDE.md`'s `parity/` line names neither `StructuresParityTest`, `StructureStarts` nor the `structuresParity` task; an exporters test that the fixture's lowering equals `lowered/<target>/data/` (as `live-views-fixture.test.ts` does for batch 2).
- **Not measured** (only in the game until measured): two children inside one parent overlapping each other; the boxes of feature pieces; pool aliases, `dimension_padding`, `liquid_settings` and `corner_constraint`; `clear` and `passthrough`, `gravity` and the position tests on uneven land, `lava_submerged_block` over water.
- **The AI helper:** the trim pass of ADR 0125 D7 before the next raise; `PROMPT_PREFIX_CHARS` (133,335, B738) measured again.
- **Not run at this close:** a full e2e run and a clean-worktree run of the whole repository; `dist:dir` for `app.asar` after B642 and B643.

### The spike's answers (4S1 to 4S10)

The questions were the plan's; the full answers, the rules J1–J20 and the processor table are in [`docs/reference/spikes/b634/README.md`](../reference/spikes/b634/README.md).

| # | Question | Answer |
|---|---|---|
| 4S1 | The jigsaw block's fields and the pool element types per target; which rules the game's own `place` commands confirm | `orientation` with 12 values; `name`, `target`, `pool`, `final_state`, `joint`, `selection_priority`, `placement_priority` (defaults `minecraft:empty` three times, `minecraft:air`, `rollable`, 0, 0). Elements `single_pool_element`, `legacy_single_pool_element`, `list_pool_element`, `feature_pool_element`, `empty_pool_element`; projection required (`rigid`, `terrain_matching`); weight 1 to 150. `corner_constraint` parsed on 26.4 only. `size` 0 to 20; `max_distance_from_center` an int 1 to 128 or `{horizontal, vertical?}`. `place jigsaw` and `place structure` apply the natural rules but draw fresh randomness each call; `place jigsaw` puts the named jigsaw one block below the position; `place template` runs no processors. |
| 4S2 | Overlap, the distance limit and depth | No box may intersect a placed one, except a child wholly inside its parent; horizontal limit from the start box's centre by truncating division, vertical from the start height (`{horizontal}` alone does not limit upward); a piece at depth `size` fills its jigsaws from the fallback pool only; `size` 0 makes nothing. |
| 4S3 | Priorities and weights | Weighted picks without putting back, an empty element a valid pick with no fallback after it; jigsaws shuffled then sorted by selection priority; expansion breadth first by the **parent** jigsaw's placement priority (the child's is unused); start turn uniform; a set's structure and start turn come from one draw, so one structure per set for statistics. |
| 4S4 | Projection, start height, terrain adaptation | Start piece at the start chunk's minimum corner, turned about it, bottom at start height − 1 (or a named start jigsaw at the start position). On a flat floor `terrain_matching` equals `rigid` and all five terrain adaptations do nothing; on generated land matching follows the surface per column and adaptation is real (reserve B648 would need both). |
| 4S5 | Processor types per target | 11 types on both; rule tests (registry `rule_test` on 26.3, `rule_test_type` on 26.4, the same ids), position tests and block entity modifiers listed; 18 rows applied exactly, 4 about right, `clear`, `passthrough` and `corner_constraint` named; `{Name, Properties}` states refused. |
| 4S6 | The jar's structure files | 1,511 `.nbt` files, 4.2 MB as stored (each gzipped), no template wider than 48; extracted in bulk in 67 to 326 ms; one binary pattern, cache schema 6 to 7; parse on demand. |
| 4S7 | Speed | The game: a plains village 0.19 to 0.51 s warm. A throwaway JavaScript assembler: the 113-piece lattice 7 ms, 841 pieces 81 ms, the plains village 4.7 to 14 ms median; the cost is parsing templates (72 to 246 ms a village folder), so cache them. Vanilla stress: plains village about 102 pieces, trial chambers 181 to 340. |
| 4S8 | The tolerance | Exact for joins, overlaps, depth, distance, the deterministic fixtures' counts and the priority winners; statistical for the rest (\|z\| ≤ 4, means within 4 standard errors, at least 200 assemblies against the game's 841 starts on seeds 634 and 635); processors cell for cell or by share per input block. |
| 4S9 | Which structure types are jigsaw | 16 structure types; only `jigsaw` assembles from pools; 28 of the jar's structures use it (villages, pillager outpost, bastion remnant, ancient city, trail ruins, trial chambers, 18 abandoned camps). |
| 4S10 | Bigger than Try it's area; the structure ground | Most vanilla jigsaw structures are cut (a plains village reaches 80 blocks from its centre); B558's `structureGround` takes one template and says only `cut`, so B642 flattens, crops a window around the start piece and counts "N of M pieces shown". |

## Fact table (4F1 to 4F8)

Moved here from the plan at its close. The facts are as at 505d7c3, when the plan was written; what changed by the close is in the findings above (4F1: the Template Pool Studio links to the assembly view; 4F3: B595 is done by B642, pieces stand on the generated land; 4F4: the assembler and processors are MSM's own in `@msm/terrain`; 4F6: the flow is a Creator flow since B643's follow-up; 4F7: the cache holds the jar's structure templates at schema 7).

| # | Fact | Source |
|---|---|---|
| 4F1 | The Template Pool Studio shows pieces and connections (`connections.ts`), no picture; one template draws in 3D (`preview/structure.ts`) | `app/src/renderer/src/studios/structures/`; the audit |
| 4F2 | Kinds: `structure_template` (JSON lowered to `.nbt`; over 48 a side is a warning), `template_pool`, `structure`, `structure_set`, `processor_list` | the game modes plan's G5 ([ADR 0117](0117-game-modes-flows-studios-try-it-and-tests.md)); `packages/plugins/structures/src/kinds/` |
| 4F3 | Live worldgen draws start markers (B585, limit WL5; `app/src/renderer/src/terrain/markers.ts`) and left structures in the ground as reserve B595, not run, with owner folder `packages/terrain/src/structures/` | [ADR 0119](0119-live-worldgen-preview.md) findings and limits |
| 4F4 | deepslate has structure placement (where a structure may start) and a structure renderer; no jigsaw assembly and no processors | ADR 0119 context |
| 4F5 | The game modes plan adds chests and loot tables to the Structure Studio (B555) and a structure as a Try it ground (B558) | [ADR 0116](0116-play-my-game-map-export-and-builds-from-the-game.md), [ADR 0117](0117-game-modes-flows-studios-try-it-and-tests.md) |
| 4F6 | The Jigsaw structure flow makes a village of huts placed by `random_spread` | the game modes plan's G22 (ADR 0117) |
| 4F7 | The jar extraction holds no structure files | `packages/interop/src/minecraft-install/extract.ts` |
| 4F8 | Try it's area is 48 by 48 by 32 blocks | `packages/sim/CLAUDE.md` |

## Limits (4L1 to 4L9) and their outcome

Moved here from the plan at its close; the guide's page `structures.md` (Limits of the assembly views) and the AI helper's topic file `structures.ts` say them in plain words.

| # | Limit | Why | What users see | Outcome at the close |
|---|---|---|---|---|
| 4L1 | **A building your pools can make, not your world's.** | The game's random order is its code. | "A building your pools can make. The one in your world will differ."; a seed for MSM's own picks. | Stands; the joins, depths, limits and counts are checked by the parity test. |
| 4L2 | **Only jigsaw structures assemble.** | Other types are code. | "This kind of structure is built by the game itself." | Stands; 24 of the jar's 52 structures are of other types. |
| 4L3 | **Vanilla pieces need your Minecraft jar.** | Never shipped. | The set-up banner. | Stands: the banner when a pool names a Minecraft piece and the folder is not set up. |
| 4L4 | **Some processors are only in the game.** | 4S5. | Named; the template shown unchanged for that rule. | Stands: `clear`, `passthrough` and `corner_constraint` named; four types about right; three known differences in the test. |
| 4L5 | **On a flat floor, terrain matching is flat.** | No land under it. | A line; pieces sit level. | Widened by B634 to cover all five terrain adaptations. On My world generation the pieces stand level at the start's height (sampled at the chunk corner, about right). Reserve B648 not run. |
| 4L6 | **Feature pieces are about right.** | Features are live worldgen's approximate level. | A tree stands about there. | Changed: the view does not draw a feature; it lists the one-block piece as "A plant or feature (placed by the game)" (B644's guide and prompt say so). |
| 4L7 | **Mobs and chest contents in pieces are listed, not placed.** | Try it's limits. | A count; containers placed empty. | Stands: Walk in it places containers empty and lists them and the mobs (`listedLine`). |
| 4L8 | **Big structures are cut in Try it.** | The area's size. | "N of M pieces shown (K cut at the edge)."; the panel shows the whole. | Stands: a 48 by 48 by 32 window around the start piece. |
| 4L9 | **Very large assemblies stop at a piece limit.** | Time. | "Stopped at 500 pieces." | Stands: **Raise the limit** adds 500, up to 5,000; the largest vanilla structure measured has 340 pieces. |

## Status

Accepted with findings (B645, 2026-12-05; briefs B634–B644 and B712; reserve B648 not run, and B646 and B647, batches 3 and 2's reserves, not run either, all three kept in `docs/ROADMAP.md`). The plan `docs/PLAN-live-views.md` is deleted; its fact table, spike answers and limits for this batch are above, batches 2 and 3's in [ADR 0120](0120-live-views-data.md) and [ADR 0121](0121-live-views-looks-and-sounds.md), and its shared decisions in ADR 0120. Decided by the orchestrator under the user's rule and open to the user's veto, as vetoable defaults: the assembler in `@msm/terrain`, taking over reserve B595 (D2); "a building your pools can make", not the world's (D4); only jigsaw structures assemble (D1); running last (D10). Taken during the batch and open to the same veto: a structures worker of its own (D2); one expectation set for both versions, recorded per version (D4, D9); the step list's newest 300 steps (D5); list members drawn later over earlier (D5, D8); the 4 starts nearest the window on My world generation, and the start height at the chunk corner (D8); the Jigsaw structure flow as a Creator flow without questions (B643).
