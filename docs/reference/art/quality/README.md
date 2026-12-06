# Picture quality sheets

The measured contact sheets of [ADR 0140](../../../adr/0140-block-picture-taste-loop-and-quality-report.md) D9: the 16 block slots MSM draws with Blockloom (the 15 of ADR 0135 D3 and the storage block, B945), and the 89 materials of `@blockloom/core`, with numbers. Everything here is drawn by the vendored core through MSM's adapter; no Minecraft texture is read (ADR 0092 D12). Blockloom only: MSM's own Classic drawer was removed (the user, 2026-12-06; [ADR 0141](../../../adr/0141-blockloom-is-the-only-drawer.md)), and its sheet `../sheet.png` went with it (B960). Last regenerated at the close B949 (2026-12-06): 550 cases, 116 numbers past a bound, all waived.

- `recipes.png`: a row per Blockloom recipe in Ruby, Frost, Moss and Amber, then a 2 by 2 repeat in Moss to judge the seams.
- `materials.png`: each material in its own colours on the side (S) and top (T) in the rugged, balanced and smooth finishes, the balanced side in the four theme colours, and its 2 by 2 repeat.
- `report.md`: the cases past their threshold (each waived until a named brief fixes it), what moved since the goldens, and the worst ten per check.

All pictures are seed 0 at 4x; the numbers are the worst over seeds 0 to 3 and every colour. How each check works and which cases it applies to: [`tools/art-quality/README.md`](../../../../tools/art-quality/README.md).

## Reading the report

A number is the worst a recipe does in any colour and seed. Higher is better for `colours.fewest`, `values.levels`, `values.spread`, `seam.score` (1 is seamless) and `coherence.overlap`; lower is better for `colours.most`, `values.gap`, `speckle.share`, `coherence.distance` and `tint.error` (degrees). The checks measure, they do not judge beauty (ADR 0140 L5): flat concrete, plain glass and near-white snow are flat on purpose, and a plank or brick face has its dark joint on the edge, which the seam score reads as a seam. The thresholds were set per group to the worst value of the cases judged acceptable by eye (B941).

## Regenerating

Only the main session regenerates the sheets here, after a wave has merged:

```
node tools/art-quality/index.ts
```

The tool also writes `metrics.json` here (ignored by Git: the goldens are `packages/plugins/library/test/fixtures/art-quality/metrics.json`, accepted with `UPDATE_GOLDENS=1 pnpm --filter @msm/plugin-library test`).
