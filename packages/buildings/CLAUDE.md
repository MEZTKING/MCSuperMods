# packages/buildings — the pure half of Copy a building

`@msm/buildings` holds everything of Copy a building (ADR 0145, with its "Amendment after the spikes") that is plain computing: the model of a copied building on typed arrays, its pieces, the review step's replacements, block colours, and (from wave K2) the voxeliser, the plan generator and the mesher. It is pure and synchronous: no DOM, no Node API, no file access, no WebGL. It imports only `@msm/plugin-api` and `@msm/plugin-structures` (layer line in `tools/check-deps/layers.json`), and no third-party package of its own.

It is heavy and runs in the app's main process, in its worker (ADR 0145 D10). **The window imports types from it only**; a test of B1123 fails a value import under `app/src/renderer/`.

## Layout and owners

- `src/model/` (B1118): `types.ts` (`CopiedBlocks`, `BuildingData`, `Replaced`), `blocks.ts` (the order, a look-up by position, state strings, `canonicalBlocks` and `sameBlocks`), `limits.ts` (512 by 384 by 512, 500,000 blocks, 1,000 pieces of 32; `checkLimits` names the limit), `turn-state.ts` and `turn.ts` (Turn and Mirror), `trim.ts` (Trim empty edges, the origin), `split.ts` (`splitIntoPieces`, `joinPieceBlocks`, on typed arrays), `pieces.ts` (`makeBuilding`, `pieceTemplateData`, `joinBuilding`: the only place tuples and SNBT are written), `replace.ts` (`replaceBlocks`: D7's rule and A4's state check), `stats.ts`, `nbt.ts` (small compounds only).
- `src/colours/` (B1118): `lab.ts` (CIELAB, D65), `table.ts` (`BlockColourTable` from RGBA texels), `match.ts` (`createBlockMatcher`, `nearestBlock`).
- `src/models/` (B1119, export `./models`): `types.ts`, `codes.ts` (`MODEL_PROBLEM_CODES`), `read.ts` (`readModel`, `modelFileNeeds`), `gltf.ts`, `obj.ts`, `stl.ts`, `cubes.ts` (`meshFromCubes` for `.bbmodel`), `voxelise.ts`, `blocks.ts` (`modelBlockSet`), `pixels.ts` (`textureFromPremultipliedBgra`), with `scan.ts`, `grow.ts`, `matrix.ts`, `material.ts`. Pictures arrive decoded (RGBA, alpha divided out): nothing here decodes an image.
- `src/mesh/` (B1119b, `./mesh`): `types.ts`, `families.ts` (`MESH_FAMILIES`: a new shape goes in by the end of its name), `colours.ts`, `piece.ts` (`meshPiece`), `building.ts` (`meshBuilding`, `meshBuildingPiece`, `meshGround`, `meshBuffers`). Block colours only; glass and leaves are cubes.
- `src/plan/` (B1120, `./plan`): `types.ts`, `schema.ts` (the schema as plain data, `buildingPlanJsonSchema`, `buildingPlanProposalJsonSchema`), `check.ts`, `generate.ts` (`buildPlan`) with `footprint.ts`, `roof.ts`, `materials.ts`, `store.ts`. No zod.
- `package.json` is not edited after B1118. Status: ADR 0145 accepted with findings at B1132 (2026-12-09); the follow-ups for this package are in its "Close (B1132)" (`BuildingSource`'s open records, `nbt.ts`'s import of the structure plugin's root, the plan's panes, see-through blocks).

## Rules

- **One shape.** Everything reads, turns, splits, replaces and meshes `CopiedBlocks`: `blocks` is an `Int32Array` of `x, y, z, palette index`, sorted by y, then z, then x, air left out. Never a JavaScript array of numbers a block, and never deepslate's NBT tree over anything large (A5); the tree (through the structure plugin's `readNbt`, `printSnbt`, `parseSnbt`, `writeNbt`) is for block entities and entities only.
- **Project JSON is written once**, in `pieces.ts`, when the pieces are made (ADR 0021's tuples and SNBT).
- **Turns are the game's:** a quarter turn is `clockwise_90` ((x, z) to (-z, x), north to east); `left_right` mirrors north and south, `front_back` east and west. Block states turn by property name (`turn-state.ts`); a new directional property of the game needs a line there and a test.
- **Version facts stay in `packages/targets`.** `replaceBlocks` is handed the target's block states (the vendored `[properties, defaults]` table) and the facts' renames and building blocks; nothing here names a game version or holds a block table. The shape families and the turn rules go by the ends of names and by property names, not by a list of blocks.
- **Nothing is replaced silently:** every change is a `Replaced` line with its reason (`renamed`, `legacy`, `not_in_target`, `other_mod`, `bad_state`, `chosen`).
- Nothing throws on a copy it is given; a refusal is a `Problem` (`buildings.copy-*`). `joinBuilding` alone throws, on SNBT the project's own checks refuse first.
- Deterministic: the same input gives the same output, ties broken by name or by the caller's order.
- No colour table is ever stored in a project, an export or the AI's context: it is derived from the user's own jar.

## Commands

- `pnpm --filter @msm/buildings test` (`--maxWorkers=2` when other jobs run). The town test makes the B1113 spike's 500,000-block town and prints its numbers (`B1118 town: ...`).

## Read next

- [ADR 0145](../../docs/adr/0145-copy-a-building.md): D2, D5, D7, D9 and A2, A4, A5, A7, A8.
- [ADR 0021](../../docs/adr/0021-structure-templates-and-nbt.md) for the template layout the pieces are written in.
