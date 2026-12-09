# B1114 spike: the photo route's plans (CQ16 to CQ18)

Executor B1114, 2026-12-09, at `5c59434f`. ADR 0145 D6; the Copy a building plan's B1114 (the plan deleted at B1132; its notes are in ADR 0145 "Close (B1132)"). Throwaway code only, in `spike-src/`; nothing outside this folder changed (but the DEVLOG entry every executor writes). No model was called; no photo was looked at: each building is a plain description the spike wrote itself and a plan written by hand from it.

## Summary

| Question | Answer | Evidence |
|---|---|---|
| CQ16 Is D6's plan rich enough for twelve kinds of building? | **Go with a change** (pending the orchestrator's verdicts below): all twelve could be written in D6's schema once a floor may be 12 blocks high (was 8: a church nave did not fit); the windmill tower is only a round tower without sails, so the spike proposes a `sails` extra; the church's spire and the lighthouse's gallery come out rough | `results/pictures/`, `results/references.json`, `results/plans/` |
| CQ17 How large is the tool's schema, and does a scripted plan come through unchanged? | Schema **8,986 characters** (tool param with its description 9,553); **7,277** with descriptions only on the nine fields that need them; the scripted input passes zod and the JSON Schema, the editor's round trip leaves it unchanged and gives the same blocks; the prompt topic is **2,284 characters** | `results/propose_building_plan.schema.json`, `results/tool-check.json`, `results/buildings-topic.txt` |
| CQ18 Which settings are changed most by hand? | Wall colour (5 of 5), width and depth (4), roof colour (4), floors and window count (3), then roof shape, pitch, window sides and extras (2) | `results/session.json`, `results/pictures/s*` |

## How the spike works

- `spike-src/schema.ts`: D6's plan as a zod schema (zod is `@msm/ai`'s own dependency, loaded from its `package.json`; no dependency added). Masses (1 to 8): `footprint` (rectangle, l, t, u, circle, polygon of 3 to 12 corners), `at` (x, y, z), `floors`, `floorHeight`, `walls`, `band`, `cornerPosts` (each a colour `#rrggbb` or a block id, not both), `roof` (shape of the nine, `pitch` in degrees 10 to 75, `overhang` 0 to 3, `ridge` across or front to back, `parapet`, `material`), `windows` (up to six patterns: sides, floors, count, width, height, sill), `doors` (side, place, width, height), `extras` (chimneys, porch with steps, battlements). The tool's input is `{ plan, note }`.
- `spike-src/generate.ts`: a rough deterministic generator: outlines to cells (L, T and U kept as overlapping rectangles so each wing has its own gable), walls with bands and corner posts, a floor a storey and a ladder, windows spread evenly along each side (round towers split into four quarters), doors of the wall's nearest wood, roofs as a height a column (hip and mansard by distance to the edge, gable and gambrel by distance across each wing's ridge, cone and dome by distance from the centre), gable ends filled with wall, a lower roof cut flat under a mass standing on it (a skirt roof, found needed for the pagoda), chimneys, a porch and battlements. Blocks are full or a slab; the real generator (B1120) adds stairs by facing.
- `spike-src/palette.ts`: 41 blocks with the spike's own rough average colours (typed by hand, not measured or copied); nearest by CIELAB; walls and roofs only from families with stairs and slabs, as D6 says.
- `spike-src/render.ts`: an isometric software picture, 640 by 480 PNG, from the front-right and the back-left, written with node's zlib.
- Run from the repository root: `node docs/reference/spikes/b1114/spike-src/pictures.ts`, `.../tool.ts`, `.../session.ts` (node 22 or later strips the types).

## CQ16: the twelve buildings

Every plan passed the schema and gave the same blocks on a second run (`sameBlocksTwice`); a rerun of the scripts writes the same pictures and files byte for byte but for `generateMs` in `references.json` (0.9 to 13.7 ms a plan, the first one warming up). The verdict column is left for the orchestrator at the fold; the bar is ten of twelve recognisable.

| # | Building | Plan | Masses | Plan JSON (chars) | Blocks | Size (x, y, z) | Pictures | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | Gabled cottage | rectangle 9 by 6, one floor, gable 50 degrees, chimney | 1 | 402 | 318 | 11, 10, 8 | `01-gabled-cottage-*.png` | |
| 2 | L-shaped farmhouse | l 14 by 12, two floors, gable 38, porch one step | 1 | 445 | 1,040 | 16, 13, 14 | `02-l-farmhouse-*.png` | |
| 3 | Terrace of houses | four rectangles 6 by 9 side by side, three floors, bands, chimneys on party walls | 4 | 1,857 | 2,044 | 24, 18, 9 | `03-terrace-*.png` | |
| 4 | Round tower, cone roof | circle 9, four floors of 5, cone 65 | 1 | 278 | 895 | 11, 32, 11 | `04-round-tower-*.png` | |
| 5 | Church, nave and tower | nave 9 by 20 one floor of 9, gable front to back; tower 7 by 6 four floors, pyramid 72 | 2 | 662 | 1,760 | 11, 29, 27 | `05-church-*.png` | |
| 6 | Flat-roofed modern box | rectangle 14 by 10, two floors, flat with parapet, windows 4 wide | 1 | 379 | 734 | 14, 10, 10 | `06-modern-box-*.png` | |
| 7 | Barn, gambrel roof | rectangle 10 by 16, one floor of 6, gambrel front to back | 1 | 363 | 1,024 | 12, 13, 18 | `07-gambrel-barn-*.png` | |
| 8 | Lighthouse | circle 7, eight floors of 3 with red bands, flat with parapet; glass lantern circle 5 on top, dome | 2 | 555 | 727 | 7, 33, 7 | `08-lighthouse-*.png` | |
| 9 | Castle keep, battlements | rectangle 14 by 14, four floors of 5, darker corner posts, flat, battlements | 1 | 392 | 1,906 | 14, 23, 14 | `09-castle-keep-*.png` | |
| 10 | Three-roof pagoda | three rectangles 11, 9 and 7 stacked by `at.y`, hip 30 with overhang 2, pyramid on top | 3 | 845 | 1,463 | 15, 25, 15 | `10-pagoda-*.png` | |
| 11 | Tall office block | rectangle 16 by 12, fourteen floors, dark bands, windows 2 wide; plant room on top | 2 | 521 | 5,254 | 16, 62, 12 | `11-office-block-*.png` | |
| 12 | Windmill's tower | circle 9, four floors, cone 55 (no sails in D6) | 1 | 282 | 774 | 11, 24, 11 | `12-windmill-tower-*.png` | |
| 12b | Windmill with the proposed `sails` extra | as 12, sails 9 long facing the front | 1 | - | 868 | 19, 24, 12 | `12b-windmill-with-sails-*.png` | |

The descriptions the plans were written from are in `results/references.json`; the plans in `results/plans/`.

What the spike saw, for the verdicts:

- **Fit well:** cottage, farmhouse (both wings gabled, valleys where they meet), terrace, modern box, castle keep, office block, pagoda (once the generator cut a lower roof under the storey above; three roofs read clearly).
- **Rough:** the church's spire is a stepped cap, not a needle (a 7 by 6 tower at 72 degrees reaches about 8 blocks); the barn's gambrel reads as a broken roof from the side, less from the front; the lighthouse has no gallery wider than the tower (a flat roof has no overhang, and a mass cannot be wider than the one under it and still look like a balcony unless it is its own mass); the round tower's cone and the windmill's cap step coarsely at 9 blocks across.
- **Not expressible in D6:** a windmill's sails (12b shows the proposed extra); tapering walls (lighthouses, windmills), arches, dormers, balconies and spires as their own shapes. The plan says so in the prompt topic rather than pretend.

Schema changes the spike made or proposes (for the fold):

1. `floorHeight` up to **12** (was 8 in the spike's first cut; a nave, a barn or a hall is one tall floor). Made.
2. **Proposed:** `extras.sails` (`length` 4 to 16, `face`), so a windmill is recognisable; 12b. About 120 characters of schema.
3. **Proposed, optional:** a `spire` roof shape or `pitch` up to 85 for church spires; or accept the stepped cap.
4. **Generator rule (no schema change):** a mass standing on another cuts the lower roof flat under its floor (the skirt roof of a pagoda, a plant room, a lantern).
5. **Generator rule:** the default overhang should drop to 0 when the outline is under 5 blocks across (the garden shed of the session disappears under its own roof otherwise).
6. **Colour rule (D5 and D6):** with walls limited to families with stairs and slabs, saturated colours drift: the lighthouse's red bands came out as acacia planks, the barn's red as mangrove planks, white render as quartz. Walls do not need stairs; the spike suggests walls from every full block with a stairs family preferred within a small colour distance, roofs from stairs families only.

## CQ17: the tool and its prompt topic

- **Schema:** `results/propose_building_plan.schema.json`, produced as the catalogue does it (`z.toJSONSchema`, then the same normalising as `normaliseJsonSchema`, copied into `tool.ts` so no product code is imported). **8,986 characters**; without any description 6,157; with descriptions kept only on `at`, `ridge`, `floorHeight`, `sill`, `steps`, `corners`, `colour`, `pitch` and `note`, **7,277**. The tool param (name, a 473-character description, the schema) is **9,553 characters**.
- **For scale:** today's catalogue (`toolParams()` at `5c59434f`, measured once from a scratch test outside the repository) is 24 tools in **23,298 characters**; the largest is `create_texture` at 4,655. The new tool alone would add 41 % to the tools block (31 % if lean). The tool list is part of the cached prefix, so this is paid once a conversation, but it counts against context; B1124 should take the lean form and the orchestrator decide whether the tool is offered only on the photo route's run (as plugin tools are appended after the catalogue) rather than in every run.
- **Scripted model call:** a 548-character input written as a model would stream it (keys in another order) passed zod and Ajv 2020 against the JSON Schema; the editor's load (checked, keys sorted) and save gave the same plan, and the same blocks before and after. Six wrong inputs: nine masses, a colour by name, pitch 90 and a missing roof are refused by both; **colour and block both** is refused by zod only (a `refine` does not reach the JSON Schema; the loop's check catches it); **an unknown field** is refused by the JSON Schema but passes zod, which strips it silently. B1120 should build the schema with `z.strictObject` so the loop refuses it too. Details: `results/tool-check.json`.
- **Prompt topic:** `results/buildings-topic.txt`, **2,284 characters** (under 2,500): when to call the tool, what a plan is, sizes, roofs, colours, windows and doors, what it cannot do. Its quoted labels ("Read my photos", "Add to project") are proposals until B1127 names them; the truth test of B1124 pins them.

## CQ18: a by-hand session of five buildings

The spike opened each building from the plain house (rectangle 9 by 7, two floors, oak-coloured walls, a gable roof, two windows a side, a front door) and changed fields one at a time towards its own description: a seaside bungalow, a timber-framed house, a village shop, a narrow townhouse and a garden shed (`results/session.json`, pictures `results/pictures/s*-*.png`). It is the spike's own session and a weak signal, not a user study; B1131's check list can ask the user the same.

| Field | Buildings it was changed in (of 5) |
|---|---|
| Wall colour | 5 |
| Width, depth | 4 |
| Roof colour | 4 |
| Floors | 3 |
| Window count | 3 |
| Roof shape, roof pitch, window sides, extras (porch, chimney) | 2 |
| Band, corner posts, door place, door width, floor height, ridge, a second window pattern, window floors | 1 |

Edits a building: 6 to 9. Never changed: outline shape, `at`, overhang, sill, parapet, battlements; window width only inside a new pattern (the shop window).

**The editor's field order** (proposed for B1127), per mass:

1. Size: width and depth (or diameter), with the outline shape beside them.
2. Floors.
3. Walls: colour (picked from a photo).
4. Roof: shape, colour, pitch.
5. Windows: count, sides (then floors, width, height under the pattern).
6. Doors: side, place, width.
7. Extras: porch, chimneys, battlements.
8. Under **More options**: floor height, band, corner posts, overhang, ridge, sill, parapet, where the mass stands (`at`), a block id instead of a colour.

Masses as a list above the fields (Add a part), the first one open.

## What this changes in each brief

- **ADR 0145 D6 (the fold):** `floorHeight` to 12; decide on `sails` and a spire; the skirt-roof and small-overhang generator rules; the walls colour rule (item 6 above, touches D5); the tool offered in every run or only on the photo route.
- **B1120:** take the schema above as its starting point with `z.strictObject` throughout; the twelve plans in `results/plans/` are its reference plans (B1120 pins its own block counts; the spike's are for a rougher generator); the generator rules 4 and 5; a JSON Schema export that equals what the catalogue sends.
- **B1124:** the lean schema (about 7,300 characters) and the 2,284-character topic (raise the budget by about 2,300 in ADR 0125 D7); a test that an unknown field and a colour-and-block material are refused by the loop; the scripted call of `tool.ts` as its truth case.
- **B1127:** the field order above; the plain house as above; a picked colour goes to the wall or roof field last focused.
- **B1131:** a line in `copy-a-building-check.md` asking the user which fields they changed on their own building.

## Files

- `spike-src/schema.ts`, `generate.ts`, `palette.ts`, `render.ts`, `plans.ts`, `pictures.ts`, `tool.ts`, `session.ts`.
- `results/pictures/` (36 PNGs), `results/plans/` (twelve plans), `results/references.json`, `results/propose_building_plan.schema.json`, `results/tool-check.json`, `results/session.json`, `results/buildings-topic.txt`.
