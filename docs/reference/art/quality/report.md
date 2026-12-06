# Picture quality report

Written by `node tools/art-quality/index.ts` (ADR 0140 D9). The block recipes MSM draws with Blockloom and the core's materials on side and top in the three finishes, each drawn in Ruby, Frost, Moss, Amber (and the materials in their own colours) with seeds 0, 1, 2, 3; each number is the worst over those pictures. Blockloom engine 1.0.0.

- Cases: 549 (15 Blockloom recipes, 534 material faces).
- Sheets: `recipes.png`, `materials.png`.
- Thresholds and goldens: `packages/plugins/library/test/fixtures/art-quality/`.

## Past a threshold

| Case | Group | Check | Value | Bound | Waived |
|---|---|---|---|---|---|
| blockloom/grass_top | blockloom:earth | coherence.distance | 0.3691 | 0.3199 | B945: the top takes the colour but the side is left untinted (a red top over a green fringe) |
| blockloom/bark | blockloom:wood | colours.fewest | 3 | 5 | B945: the tinted oak_log side goes flat (Frost: 3 colours, lightness spread 0.04); B944: the tint flattens the log side |
| blockloom/bark | blockloom:wood | values.levels | 3 | 5 | B945: the tinted oak_log side goes flat (Frost: 3 colours, lightness spread 0.04); B944: the tint flattens the log side |
| blockloom/bark | blockloom:wood | values.spread | 0.04 | 0.11 | B945: the tinted oak_log side goes flat (Frost: 3 colours, lightness spread 0.04); B944: the tint flattens the log side |
| blockloom/leaves | blockloom:plants | tint.error | 3.7123 | 3.6869 | B945: leaves_cutout draws one stray shape, not a leafy face; use the leaves material; B944: leaves_cutout |
| material/grass_block/side/rugged | material:earth | tint.error | 31.7178 | 10.4983 | B944: the tint colours the dirt of the grass side, not only the grass |
| material/grass_block/side/balanced | material:earth | tint.error | 30.9717 | 10.4983 | B944: the tint colours the dirt of the grass side, not only the grass |
| material/grass_block/side/smooth | material:earth | tint.error | 29.5944 | 10.4983 | B944: the tint colours the dirt of the grass side, not only the grass |
| material/oak_log/side/rugged | material:wood | colours.fewest | 3 | 4 | B944: a tinted oak_log side goes flat (3 colours, spread 0.04) |
| material/oak_log/side/rugged | material:wood | values.levels | 3 | 4 | B944: a tinted oak_log side goes flat (3 colours, spread 0.04) |
| material/oak_log/side/rugged | material:wood | values.spread | 0.04 | 0.07 | B944: a tinted oak_log side goes flat (3 colours, spread 0.04) |
| material/oak_log/side/balanced | material:wood | colours.fewest | 3 | 4 | B944: a tinted oak_log side goes flat (3 colours, spread 0.04) |
| material/oak_log/side/balanced | material:wood | values.levels | 3 | 4 | B944: a tinted oak_log side goes flat (3 colours, spread 0.04) |
| material/oak_log/side/balanced | material:wood | values.spread | 0.04 | 0.07 | B944: a tinted oak_log side goes flat (3 colours, spread 0.04) |
| material/oak_log/side/smooth | material:wood | values.spread | 0.06 | 0.07 | B944: a tinted oak_log side goes flat (3 colours, spread 0.04) |
| material/copper_block/side/rugged | material:metal | colours.most | 96 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/rugged | material:metal | values.spread | 0.08 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/rugged | material:metal | seam.score | 0.6992 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/rugged | material:metal | tint.error | 8.6862 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/balanced | material:metal | colours.most | 93 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/balanced | material:metal | values.spread | 0.08 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/balanced | material:metal | seam.score | 0.6016 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/balanced | material:metal | tint.error | 8.4768 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/smooth | material:metal | colours.most | 82 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/smooth | material:metal | values.spread | 0.04 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/smooth | material:metal | seam.score | 0.3736 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/smooth | material:metal | tint.error | 8.5965 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/rugged | material:metal | colours.most | 96 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/rugged | material:metal | values.spread | 0.08 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/rugged | material:metal | seam.score | 0.6992 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/rugged | material:metal | tint.error | 8.6862 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/balanced | material:metal | colours.most | 93 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/balanced | material:metal | values.spread | 0.08 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/balanced | material:metal | seam.score | 0.6016 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/balanced | material:metal | tint.error | 8.4768 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/smooth | material:metal | colours.most | 82 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/smooth | material:metal | values.spread | 0.04 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/smooth | material:metal | seam.score | 0.3736 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/smooth | material:metal | tint.error | 8.5965 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/rugged | material:metal | colours.most | 100 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/rugged | material:metal | values.spread | 0.06 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/rugged | material:metal | seam.score | 0.6754 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/rugged | material:metal | tint.error | 22.8094 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/balanced | material:metal | colours.most | 98 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/balanced | material:metal | values.spread | 0.06 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/balanced | material:metal | seam.score | 0.6325 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/balanced | material:metal | tint.error | 22.6157 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/smooth | material:metal | colours.most | 85 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/smooth | material:metal | values.levels | 3 | 4 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/smooth | material:metal | values.spread | 0.03 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/smooth | material:metal | seam.score | 0.3929 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/smooth | material:metal | tint.error | 22.6791 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/rugged | material:metal | colours.most | 100 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/rugged | material:metal | values.spread | 0.06 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/rugged | material:metal | seam.score | 0.6754 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/rugged | material:metal | tint.error | 22.8094 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/balanced | material:metal | colours.most | 98 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/balanced | material:metal | values.spread | 0.06 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/balanced | material:metal | seam.score | 0.6325 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/balanced | material:metal | tint.error | 22.6157 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/smooth | material:metal | colours.most | 85 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/smooth | material:metal | values.levels | 3 | 4 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/smooth | material:metal | values.spread | 0.03 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/smooth | material:metal | seam.score | 0.3929 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/smooth | material:metal | tint.error | 22.6791 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/rugged | material:metal | colours.most | 98 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/rugged | material:metal | values.spread | 0.06 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/rugged | material:metal | seam.score | 0.6376 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/rugged | material:metal | tint.error | 41.4733 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/balanced | material:metal | colours.most | 94 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/balanced | material:metal | values.spread | 0.06 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/balanced | material:metal | seam.score | 0.6225 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/balanced | material:metal | tint.error | 41.2905 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/smooth | material:metal | colours.most | 82 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/smooth | material:metal | values.levels | 3 | 4 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/smooth | material:metal | values.spread | 0.03 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/smooth | material:metal | seam.score | 0.4017 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/smooth | material:metal | tint.error | 41.2844 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/rugged | material:metal | colours.most | 98 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/rugged | material:metal | values.spread | 0.06 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/rugged | material:metal | seam.score | 0.6376 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/rugged | material:metal | tint.error | 41.4733 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/balanced | material:metal | colours.most | 94 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/balanced | material:metal | values.spread | 0.06 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/balanced | material:metal | seam.score | 0.6225 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/balanced | material:metal | tint.error | 41.2905 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/smooth | material:metal | colours.most | 82 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/smooth | material:metal | values.levels | 3 | 4 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/smooth | material:metal | values.spread | 0.03 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/smooth | material:metal | seam.score | 0.4017 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/smooth | material:metal | tint.error | 41.2844 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/rugged | material:metal | colours.most | 57 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/rugged | material:metal | values.spread | 0.04 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/rugged | material:metal | seam.score | 0.607 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/rugged | material:metal | tint.error | 73.0101 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/balanced | material:metal | colours.most | 51 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/balanced | material:metal | values.spread | 0.04 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/balanced | material:metal | seam.score | 0.5882 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/balanced | material:metal | tint.error | 73.2515 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/smooth | material:metal | colours.most | 47 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/smooth | material:metal | values.levels | 3 | 4 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/smooth | material:metal | values.spread | 0.03 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/smooth | material:metal | seam.score | 0.4091 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/smooth | material:metal | tint.error | 72.1868 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/rugged | material:metal | colours.most | 57 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/rugged | material:metal | values.spread | 0.04 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/rugged | material:metal | seam.score | 0.607 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/rugged | material:metal | tint.error | 73.0101 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/balanced | material:metal | colours.most | 51 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/balanced | material:metal | values.spread | 0.04 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/balanced | material:metal | seam.score | 0.5882 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/balanced | material:metal | tint.error | 73.2515 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/smooth | material:metal | colours.most | 47 | 7 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/smooth | material:metal | values.levels | 3 | 4 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/smooth | material:metal | values.spread | 0.03 | 0.15 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/smooth | material:metal | seam.score | 0.4091 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/smooth | material:metal | tint.error | 72.1868 | 3.1099 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/leaves_cutout/side/rugged | material:wood | speckle.share | 0.0909 | 0.082 | B944: leaves_cutout draws one stray shape, not a leafy face |
| material/leaves_cutout/top/rugged | material:wood | speckle.share | 0.0909 | 0.082 | B944: leaves_cutout draws one stray shape, not a leafy face |

## What moved since the goldens

Nothing: every number equals its golden.

## The worst ten per check

A bold number is past its group's threshold. "Higher is better" means a threshold is a floor.

### colours.fewest: fewest distinct colours

Check: colour count; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | bark **3** | concrete_black/side/smooth 1 |
| 2 | plain 4 | concrete_black/top/smooth 1 |
| 3 | sand 4 | concrete_blue/side/smooth 1 |
| 4 | grass_top 5 | concrete_blue/top/smooth 1 |
| 5 | log_top 5 | concrete_brown/side/smooth 1 |
| 6 | stone 5 | concrete_brown/top/smooth 1 |
| 7 | dirt 6 | concrete_cyan/side/smooth 1 |
| 8 | leaves 6 | concrete_cyan/top/smooth 1 |
| 9 | gravel 7 | concrete_gray/side/smooth 1 |
| 10 | ore 7 | concrete_gray/top/smooth 1 |

### colours.most: most distinct colours

Check: colour count; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | bricks 35 | exposed_copper/side/rugged **100** |
| 2 | deepslate_ore 27 | exposed_copper/top/rugged **100** |
| 3 | cobblestone 22 | exposed_copper/side/balanced **98** |
| 4 | grass_side 11 | exposed_copper/top/balanced **98** |
| 5 | ore 11 | weathered_copper/side/rugged **98** |
| 6 | planks 9 | weathered_copper/top/rugged **98** |
| 7 | dirt 8 | copper_block/side/rugged **96** |
| 8 | gravel 8 | copper_block/top/rugged **96** |
| 9 | leaves 8 | weathered_copper/side/balanced **94** |
| 10 | grass_top 6 | weathered_copper/top/balanced **94** |

### values.levels: fewest lightness levels

Check: value range and ramp; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | bark **3** | concrete_black/side/smooth 1 |
| 2 | plain 4 | concrete_black/top/smooth 1 |
| 3 | sand 4 | concrete_blue/side/smooth 1 |
| 4 | grass_top 5 | concrete_blue/top/smooth 1 |
| 5 | log_top 5 | concrete_brown/side/smooth 1 |
| 6 | stone 5 | concrete_brown/top/smooth 1 |
| 7 | dirt 6 | concrete_cyan/side/smooth 1 |
| 8 | leaves 6 | concrete_cyan/top/smooth 1 |
| 9 | gravel 7 | concrete_gray/side/smooth 1 |
| 10 | ore 7 | concrete_gray/top/smooth 1 |

### values.gap: largest gap between lightness levels (OKLab L)

Check: value range and ramp; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | bricks 0.38 | bricks/side/smooth 0.4 |
| 2 | deepslate_ore 0.3 | bricks/top/smooth 0.4 |
| 3 | cobblestone 0.19 | mud_bricks/side/smooth 0.4 |
| 4 | planks 0.17 | mud_bricks/top/smooth 0.4 |
| 5 | ore 0.14 | nether_bricks/side/smooth 0.4 |
| 6 | bark 0.08 | nether_bricks/top/smooth 0.4 |
| 7 | dirt 0.08 | stone_bricks/side/smooth 0.4 |
| 8 | grass_top 0.08 | stone_bricks/top/smooth 0.4 |
| 9 | gravel 0.08 | bricks/side/balanced 0.38 |
| 10 | leaves 0.08 | bricks/side/rugged 0.38 |

### values.spread: narrowest darkest-to-lightest spread (OKLab L)

Check: value range and ramp; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | bark **0.04** | concrete_black/side/smooth 0 |
| 2 | plain 0.09 | concrete_black/top/smooth 0 |
| 3 | grass_top 0.11 | concrete_blue/side/smooth 0 |
| 4 | log_top 0.11 | concrete_blue/top/smooth 0 |
| 5 | stone 0.11 | concrete_brown/side/smooth 0 |
| 6 | sand 0.12 | concrete_brown/top/smooth 0 |
| 7 | dirt 0.13 | concrete_cyan/side/smooth 0 |
| 8 | leaves 0.13 | concrete_cyan/top/smooth 0 |
| 9 | planks 0.16 | concrete_gray/side/smooth 0 |
| 10 | gravel 0.18 | concrete_gray/top/smooth 0 |

### seam.score: worst seam score (1 seamless)

Check: seam score; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | planks 0.2692 | oak_planks/side/smooth 0.2319 |
| 2 | cobblestone 0.3721 | oak_planks/top/smooth 0.2319 |
| 3 | bricks 0.4887 | oak_planks/side/balanced 0.2692 |
| 4 | ore 0.5524 | oak_planks/top/balanced 0.2692 |
| 5 | gravel 0.5954 | oak_planks/side/rugged 0.3393 |
| 6 | stone 0.6377 | oak_planks/top/rugged 0.3393 |
| 7 | deepslate_ore 0.643 | cobblestone/side/balanced 0.3721 |
| 8 | sand 0.6464 | cobblestone/top/balanced 0.3721 |
| 9 | grass_top 0.6627 | copper_block/side/smooth **0.3736** |
| 10 | dirt 0.6656 | copper_block/top/smooth **0.3736** |

### speckle.share: largest share of speckled pixels

Check: speckle; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | ore 0.1523 | wool_orange/side/rugged 0.2773 |
| 2 | deepslate_ore 0.1055 | wool_orange/top/rugged 0.2773 |
| 3 | leaves 0.0682 | wool_yellow/side/rugged 0.2773 |
| 4 | log_top 0.0391 | wool_yellow/top/rugged 0.2773 |
| 5 | grass_side 0.0313 | wool_orange/side/balanced 0.2617 |
| 6 | cobblestone 0.0234 | wool_orange/top/balanced 0.2617 |
| 7 | dirt 0.0195 | wool_yellow/side/balanced 0.2617 |
| 8 | gravel 0.0195 | wool_yellow/top/balanced 0.2617 |
| 9 | stone 0.0195 | wool_orange/side/smooth 0.2109 |
| 10 | grass_top 0.0156 | wool_orange/top/smooth 0.2109 |

### coherence.distance: largest OKLab distance between top and side means

Check: top and side coherence; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | grass_top **0.3691** | grass_block/top/rugged 0.3199 |
| 2 | log_top 0.1103 | grass_block/top/balanced 0.3128 |
| 3 |  | grass_block/top/smooth 0.3076 |
| 4 |  | oak_log/top/rugged 0.1152 |
| 5 |  | oak_log/top/balanced 0.1103 |
| 6 |  | oak_log/top/smooth 0.0932 |
| 7 |  | bricks/top/balanced 0 |
| 8 |  | bricks/top/rugged 0 |
| 9 |  | bricks/top/smooth 0 |
| 10 |  | cobblestone/top/balanced 0 |

### coherence.overlap: smallest lightness histogram overlap of top and side

Check: top and side coherence; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | grass_top 0 | grass_block/top/balanced 0 |
| 2 | log_top 0.3945 | grass_block/top/smooth 0 |
| 3 |  | grass_block/top/rugged 0.0078 |
| 4 |  | oak_log/top/smooth 0.375 |
| 5 |  | oak_log/top/balanced 0.3945 |
| 6 |  | oak_log/top/rugged 0.4766 |
| 7 |  | bricks/top/balanced 1 |
| 8 |  | bricks/top/rugged 1 |
| 9 |  | bricks/top/smooth 1 |
| 10 |  | cobblestone/top/balanced 1 |

### tint.error: largest hue error from the colour asked (degrees)

Check: tint fidelity; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | bark 8.2039 | oxidized_copper/side/balanced **73.2515** |
| 2 | cobblestone 5.843 | oxidized_copper/top/balanced **73.2515** |
| 3 | sand 4.7923 | oxidized_copper/side/rugged **73.0101** |
| 4 | stone 4.2218 | oxidized_copper/top/rugged **73.0101** |
| 5 | plain 3.8354 | oxidized_copper/side/smooth **72.1868** |
| 6 | leaves **3.7123** | oxidized_copper/top/smooth **72.1868** |
| 7 | log_top 3.2531 | weathered_copper/side/rugged **41.4733** |
| 8 | planks 2.5846 | weathered_copper/top/rugged **41.4733** |
| 9 | bricks 2.377 | weathered_copper/side/balanced **41.2905** |
| 10 | gravel 1.8287 | weathered_copper/top/balanced **41.2905** |
