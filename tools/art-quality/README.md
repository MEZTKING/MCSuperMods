# art-quality

The picture quality report of [ADR 0140](../../docs/adr/0140-block-picture-taste-loop-and-quality-report.md) D9 and D11 (B941): draws every picture Blockloom makes for MSM (block faces and, since core 1.17.0, B950, items, plants, worn layers, masks, the effect icon and particles), measures each with the library's checks (`packages/plugins/library/src/art/quality/`, ADR 0140 D10) and writes contact sheets, a report and the numbers.

```sh
node tools/art-quality/index.ts [--out <dir>] [--recipe <id>]
```

- `--out` defaults to `docs/reference/art/quality/`, where the sheets and the report are kept (only the main session regenerates them there, after a wave).
- `--recipe` narrows to one MSM recipe (`planks`) or core material (`oak_planks`).

Blockloom only (the user, 2026-12-06): MSM's own Classic drawer is being removed, so the tool draws and measures none of it; the brief's `--only blockloom|classic` was dropped with it. Classic's own tests and its sheet (`docs/reference/art/sheet.png`) are left to the brief that removes Classic.

It takes 8 to 10 s for everything (682 cases) on the cloud machine and prints what it measured. It never fails on a threshold: `packages/plugins/library/test/art-quality.test.ts` does that.

## What it draws and measures

| What | Cases | Colours | Case id |
|---|---|---|---|
| Blockloom recipes | the 100 slots Blockloom draws in MSM (every slot but the lucky block, each in its first finish; the storage block in gem, metal draws the same) (`BLOCKLOOM_RECIPE_IDS`), through MSM's adapter (`blockloomDrawing`); a particle's first frame | Ruby, Frost, Moss, Amber | `blockloom/<recipe>` |
| Core materials | the 96 materials of `@blockloom/core` 1.17.0 on side and top in the rugged, balanced and smooth finishes (576) | their own colours, then the four tinted by `colourTint` | `material/<id>/<face>/<finish>` |

Every case is drawn with seeds 0 to 3 (the core's 1 to 4); each number is the worst over its colours and seeds. The checks per case:

- `colours.fewest`, `colours.most`: the colour count; `values.levels`, `values.gap`, `values.spread`: the value range and ramp (OKLab L).
- `seam.score`: for a face that tiles (the recipe's `tiles` in `ART_RECIPE_INFO`, every core material); a grass side reads only side by side.
- `speckle.share`: every case (clear pixels count as absent).
- `coherence.distance`, `coherence.overlap`: on a top against its side (`grass_top` and `grass_side`, `log_top` and `bark`, `pillar_top` and `pillar_side`, `stripped_log_top` and `stripped_log`, a material's top and side of the same finish), in the same colour and seed.
- `tint.error`: where a hue is asked and MSM passes it on as Blockloom's tint: not for the ores (the colour picks the ore), the grass side (left untinted), the banner, shield and trim masks (fixed greys) or a material's own colours.

The threshold groups are `blockloom:<family>` for MSM's recipes (the families of ADR 0140 D3: `stone`, `earth`, `wood`, `ore`, `plants`, `other`; since B950 one per kind of shape: `item`, `plant`, `worn`, `mask`, `icon`, `particle`, their bounds set at B950 to the worst measured; since B955 `skin`, six mob skins on the presets' models, bounds set to the worst measured; `recipeFamily` in the measure module) and `material:<core group>` for the materials (`material:glass`, `material:wool` and so on).

## What it writes

- `recipes.png`: a row per Blockloom recipe, its four colours and a 2 by 2 repeat in Moss (a seam shows as a cross); 4x, seed 0 (a picture larger than 16 by 16 shrunk to the tile), labelled in the tool's own 3 by 5 pixel font (`font.ts`).
- `materials.png`: two columns of materials, each row its own colours on the side (S) and top (T) in the three finishes, the balanced side in the four theme colours, and the balanced side's 2 by 2 repeat.
- `report.md`: every case past its group's threshold (with its waiver), what moved since the goldens, and the worst ten per check for the recipes and the materials.
- `metrics.json`: the numbers, in the goldens' shape.

## Goldens and thresholds

`packages/plugins/library/test/fixtures/art-quality/`:

- `metrics.json`: every case's numbers. `UPDATE_GOLDENS=1 pnpm --filter @msm/plugin-library test` accepts a measured change; run the tool first to see what moved.
- `thresholds.json`: per group and check, the bound (a floor where higher is better, a ceiling where lower is better), set at B941 to the worst value of the cases judged acceptable by eye on the sheets; `tolerance`, how far a case may get worse than its golden; `waivers`, the cases judged bad and allowed past a bound until the named brief fixes them. A waiver whose case is back within its bound fails the test, so it is removed with the fix.

A Blockloom tag update (ADR 0135 D1) runs the tool before and after. B950 (core 1.17.0, engine 2.0.0) kept every bound of the block and material groups and waived what the new engine moved, each waiver naming its wishlist entry (U24 to U26 in `docs/reference/blockloom-upstream.md`).

## Files

| File | What it holds |
|---|---|
| `index.ts` | The entry: registers the workspace hooks and runs `run.ts`. |
| `run.ts` | The command line, measuring, comparing, writing. |
| `sheet.ts` | The two sheets and their PNG encoder (Node's zlib). |
| `report.ts` | `report.md`. |
| `font.ts` | The 3 by 5 pixel font of the labels. |
| `art-quality.test.ts` | The arguments, the font, the PNG round trip, a small sheet and the report. |

The cases, the drawing and the comparisons live in `packages/plugins/library/test/art-quality-measure.ts`, shared with the golden test, so the tool and the test always measure the same way.
