# Picture quality report

Written by `node tools/art-quality/index.ts` (ADR 0140 D9). The block recipes MSM draws with Blockloom and the core's materials on side and top in the three finishes, each drawn in Ruby, Frost, Moss, Amber (and the materials in their own colours) with seeds 0, 1, 2, 3; each number is the worst over those pictures. Blockloom engine 2.0.0.

- Cases: 676 (100 Blockloom recipes, 576 material faces).
- Sheets: `recipes.png`, `materials.png`.
- Thresholds and goldens: `packages/plugins/library/test/fixtures/art-quality/`.

## Past a threshold

| Case | Group | Check | Value | Bound | Waived |
|---|---|---|---|---|---|
| blockloom/cobblestone | blockloom:stone | speckle.share | 0.0313 | 0.0234 | U26: core 1.17.0 (engine 2.0.0, B950) moved speckle.share past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/pillar_side | blockloom:stone | seam.score | 0.2187 | 0.3721 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/deepslate_ore | blockloom:ore | values.gap | 0.31 | 0.3 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/deepslate_ore | blockloom:ore | seam.score | 0.4006 | 0.5524 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/log_top | blockloom:wood | coherence.distance | 0.1627 | 0.1103 | U26: core 1.17.0 (engine 2.0.0, B950) moved coherence.distance past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/log_top | blockloom:wood | coherence.overlap | 0.2773 | 0.3945 | U26: core 1.17.0 (engine 2.0.0, B950) moved coherence.overlap past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/stripped_log | blockloom:wood | colours.fewest | 4 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/stripped_log | blockloom:wood | values.levels | 4 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/stripped_log | blockloom:wood | values.spread | 0.1 | 0.11 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/stripped_log_top | blockloom:wood | colours.fewest | 3 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/stripped_log_top | blockloom:wood | values.levels | 3 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/stripped_log_top | blockloom:wood | values.spread | 0.07 | 0.11 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/stripped_log_top | blockloom:wood | speckle.share | 0.043 | 0.0391 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/door_top | blockloom:wood | colours.fewest | 3 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/door_top | blockloom:wood | values.levels | 3 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/door_top | blockloom:wood | values.spread | 0.1 | 0.11 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/door_bottom | blockloom:wood | colours.fewest | 4 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/door_bottom | blockloom:wood | values.levels | 4 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/trapdoor | blockloom:wood | colours.fewest | 3 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/trapdoor | blockloom:wood | values.levels | 3 | 5 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/trapdoor | blockloom:wood | values.spread | 0.1 | 0.11 | U24: core 1.17.0 draws the stripped log, door and trapdoor variants (engine 2.0.0) in three or four shades of the planks, flatter than the wood group |
| blockloom/leaves | blockloom:plants | seam.score | 0.7489 | 0.7598 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/portal_frame | blockloom:other | colours.most | 8 | 7 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/portal_frame | blockloom:other | tint.error | 24.2669 | 3.1099 | U25: core 1.17.0 draws the portal frame variant in its obsidian colours, the tint hardly reaching it |
| blockloom/grass_side | blockloom:earth | colours.most | 13 | 11 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/grass_side | blockloom:earth | values.gap | 0.13 | 0.08 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/sand | blockloom:earth | seam.score | 0.5774 | 0.5954 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| blockloom/gravel | blockloom:earth | speckle.share | 0.043 | 0.0313 | U26: core 1.17.0 (engine 2.0.0, B950) moved speckle.share past the group bound from what core 1.1.0 drew; the bound is kept |
| material/grass_block/side/rugged | material:earth | colours.most | 14 | 13 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/grass_block/side/rugged | material:earth | values.gap | 0.19 | 0.09 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/grass_block/side/rugged | material:earth | tint.error | 174.421 | 10.4983 | B944: the tint colours the dirt of the grass side, not only the grass |
| material/grass_block/side/balanced | material:earth | values.gap | 0.21 | 0.09 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/grass_block/side/balanced | material:earth | tint.error | 174.4981 | 10.4983 | B944: the tint colours the dirt of the grass side, not only the grass |
| material/grass_block/side/smooth | material:earth | values.gap | 0.27 | 0.09 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/grass_block/side/smooth | material:earth | tint.error | 176.7136 | 10.4983 | B944: the tint colours the dirt of the grass side, not only the grass |
| material/oak_planks/side/rugged | material:wood | colours.most | 10 | 9 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oak_planks/top/rugged | material:wood | colours.most | 10 | 9 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oak_log/top/rugged | material:wood | coherence.distance | 0.184 | 0.1152 | U26: core 1.17.0 (engine 2.0.0, B950) moved coherence.distance past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oak_log/top/rugged | material:wood | coherence.overlap | 0.2578 | 0.375 | U26: core 1.17.0 (engine 2.0.0, B950) moved coherence.overlap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oak_log/top/balanced | material:wood | coherence.distance | 0.1621 | 0.1152 | U26: core 1.17.0 (engine 2.0.0, B950) moved coherence.distance past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oak_log/top/balanced | material:wood | coherence.overlap | 0.2695 | 0.375 | U26: core 1.17.0 (engine 2.0.0, B950) moved coherence.overlap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oak_log/top/smooth | material:wood | coherence.distance | 0.1376 | 0.1152 | U26: core 1.17.0 (engine 2.0.0, B950) moved coherence.distance past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oak_log/top/smooth | material:wood | coherence.overlap | 0.2266 | 0.375 | U26: core 1.17.0 (engine 2.0.0, B950) moved coherence.overlap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/gold_ore/side/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/gold_ore/side/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/gold_ore/top/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/gold_ore/top/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/diamond_ore/side/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/diamond_ore/side/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/diamond_ore/top/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/diamond_ore/top/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/side/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/side/rugged | material:ores | tint.error | 23.3079 | 22.5982 | U26: core 1.17.0 (engine 2.0.0, B950) moved tint.error past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/side/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/side/balanced | material:ores | seam.score | 0.3943 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/side/balanced | material:ores | tint.error | 23.0036 | 22.5982 | U26: core 1.17.0 (engine 2.0.0, B950) moved tint.error past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/side/smooth | material:ores | seam.score | 0.3737 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/side/smooth | material:ores | tint.error | 22.8086 | 22.5982 | U26: core 1.17.0 (engine 2.0.0, B950) moved tint.error past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/top/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/top/rugged | material:ores | tint.error | 23.3079 | 22.5982 | U26: core 1.17.0 (engine 2.0.0, B950) moved tint.error past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/top/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/top/balanced | material:ores | seam.score | 0.3943 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/top/balanced | material:ores | tint.error | 23.0036 | 22.5982 | U26: core 1.17.0 (engine 2.0.0, B950) moved tint.error past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/top/smooth | material:ores | seam.score | 0.3737 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/emerald_ore/top/smooth | material:ores | tint.error | 22.8086 | 22.5982 | U26: core 1.17.0 (engine 2.0.0, B950) moved tint.error past the group bound from what core 1.1.0 drew; the bound is kept |
| material/copper_ore/side/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/copper_ore/side/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/copper_ore/top/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/copper_ore/top/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/lapis_ore/side/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/lapis_ore/side/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/lapis_ore/top/rugged | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/lapis_ore/top/balanced | material:ores | colours.most | 13 | 12 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.most past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_gold_ore/side/balanced | material:ores | values.gap | 0.32 | 0.31 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_gold_ore/side/smooth | material:ores | values.gap | 0.32 | 0.31 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_gold_ore/top/balanced | material:ores | values.gap | 0.32 | 0.31 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_gold_ore/top/smooth | material:ores | values.gap | 0.32 | 0.31 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.gap past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_redstone_ore/side/rugged | material:ores | values.spread | 0.25 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_redstone_ore/side/balanced | material:ores | values.spread | 0.21 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_redstone_ore/side/smooth | material:ores | values.spread | 0.21 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_redstone_ore/top/rugged | material:ores | values.spread | 0.25 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_redstone_ore/top/balanced | material:ores | values.spread | 0.21 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_redstone_ore/top/smooth | material:ores | values.spread | 0.21 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_emerald_ore/side/rugged | material:ores | seam.score | 0.3869 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_emerald_ore/side/balanced | material:ores | seam.score | 0.3738 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_emerald_ore/side/smooth | material:ores | seam.score | 0.3667 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_emerald_ore/top/rugged | material:ores | seam.score | 0.3869 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_emerald_ore/top/balanced | material:ores | seam.score | 0.3738 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_emerald_ore/top/smooth | material:ores | seam.score | 0.3667 | 0.4084 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_lapis_ore/side/balanced | material:ores | values.spread | 0.26 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_lapis_ore/side/smooth | material:ores | values.spread | 0.26 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_lapis_ore/top/balanced | material:ores | values.spread | 0.26 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/deepslate_lapis_ore/top/smooth | material:ores | values.spread | 0.26 | 0.27 | U26: core 1.17.0 (engine 2.0.0, B950) moved values.spread past the group bound from what core 1.1.0 drew; the bound is kept |
| material/copper_block/side/rugged | material:metal | seam.score | 0.6861 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/balanced | material:metal | seam.score | 0.5381 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/side/smooth | material:metal | colours.fewest | 4 | 5 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.fewest past the group bound from what core 1.1.0 drew; the bound is kept |
| material/copper_block/side/smooth | material:metal | seam.score | 0.7503 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/rugged | material:metal | seam.score | 0.6861 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/balanced | material:metal | seam.score | 0.5381 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/copper_block/top/smooth | material:metal | colours.fewest | 4 | 5 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.fewest past the group bound from what core 1.1.0 drew; the bound is kept |
| material/copper_block/top/smooth | material:metal | seam.score | 0.7503 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/side/smooth | material:metal | seam.score | 0.6326 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/exposed_copper/top/smooth | material:metal | seam.score | 0.6326 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/rugged | material:metal | seam.score | 0.987 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/side/smooth | material:metal | seam.score | 0.8945 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/rugged | material:metal | seam.score | 0.987 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/weathered_copper/top/smooth | material:metal | seam.score | 0.8945 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/rugged | material:metal | seam.score | 0.6319 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/balanced | material:metal | seam.score | 0.7369 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/smooth | material:metal | colours.fewest | 4 | 5 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.fewest past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oxidized_copper/side/smooth | material:metal | values.levels | 3 | 4 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/side/smooth | material:metal | seam.score | 0.8091 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/rugged | material:metal | seam.score | 0.6319 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/balanced | material:metal | seam.score | 0.7369 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/smooth | material:metal | colours.fewest | 4 | 5 | U26: core 1.17.0 (engine 2.0.0, B950) moved colours.fewest past the group bound from what core 1.1.0 drew; the bound is kept |
| material/oxidized_copper/top/smooth | material:metal | values.levels | 3 | 4 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/oxidized_copper/top/smooth | material:metal | seam.score | 0.8091 | 1 | B944: the copper renderer draws soft gradients, not a pixel ramp (38 to 100 colours in its own colours and tinted, seams down to 0.37 when smooth); tinted, the patina keeps its own hue (up to 73 degrees off) |
| material/wool_orange/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_orange/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_magenta/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_magenta/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_light_blue/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_light_blue/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_yellow/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_yellow/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_lime/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_lime/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_pink/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_pink/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_gray/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_gray/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_light_gray/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_light_gray/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_cyan/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_cyan/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_purple/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_purple/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_blue/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_blue/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_brown/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_brown/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_green/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_green/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_red/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_red/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_black/side/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |
| material/wool_black/top/smooth | material:wool | seam.score | 0.6696 | 0.691 | U26: core 1.17.0 (engine 2.0.0, B950) moved seam.score past the group bound from what core 1.1.0 drew; the bound is kept |

## What moved since the goldens

Nothing: every number equals its golden.

## The worst ten per check

A bold number is past its group's threshold. "Higher is better" means a threshold is a floor.

### colours.fewest: fewest distinct colours

Check: colour count; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | banner_pattern 1 | concrete_black/side/smooth 1 |
| 2 | shield_pattern 1 | concrete_black/top/smooth 1 |
| 3 | crop_stage1 2 | concrete_blue/side/smooth 1 |
| 4 | crop_stage2 2 | concrete_blue/top/smooth 1 |
| 5 | pot 2 | concrete_brown/side/smooth 1 |
| 6 | strand 2 | concrete_brown/top/smooth 1 |
| 7 | trim_layer_1 2 | concrete_cyan/side/smooth 1 |
| 8 | trim_layer_2 2 | concrete_cyan/top/smooth 1 |
| 9 | crop_stage0 3 | concrete_gray/side/smooth 1 |
| 10 | crop_stage3 3 | concrete_gray/top/smooth 1 |

### colours.most: most distinct colours

Check: colour count; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | bricks 34 | bricks/side/balanced 34 |
| 2 | cobblestone 23 | bricks/side/rugged 34 |
| 3 | grass_side **13** | bricks/top/balanced 34 |
| 4 | ore 13 | bricks/top/rugged 34 |
| 5 | deepslate_ore 12 | mud_bricks/side/balanced 34 |
| 6 | axe 11 | mud_bricks/side/rugged 34 |
| 7 | ball 11 | mud_bricks/top/balanced 34 |
| 8 | crossbow_firework 11 | mud_bricks/top/rugged 34 |
| 9 | flag 11 | nether_bricks/side/balanced 34 |
| 10 | pickaxe 11 | nether_bricks/side/rugged 34 |

### values.levels: fewest lightness levels

Check: value range and ramp; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | banner_pattern 1 | concrete_black/side/smooth 1 |
| 2 | shield_pattern 1 | concrete_black/top/smooth 1 |
| 3 | crop_stage1 2 | concrete_blue/side/smooth 1 |
| 4 | crop_stage2 2 | concrete_blue/top/smooth 1 |
| 5 | pot 2 | concrete_brown/side/smooth 1 |
| 6 | strand 2 | concrete_brown/top/smooth 1 |
| 7 | trim_layer_1 2 | concrete_cyan/side/smooth 1 |
| 8 | trim_layer_2 2 | concrete_cyan/top/smooth 1 |
| 9 | crop_stage0 3 | concrete_gray/side/smooth 1 |
| 10 | crop_stage3 3 | concrete_gray/top/smooth 1 |

### values.gap: largest gap between lightness levels (OKLab L)

Check: value range and ramp; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | particle_spark 0.42 | bricks/side/smooth 0.39 |
| 2 | spear 0.42 | bricks/top/smooth 0.39 |
| 3 | bricks 0.38 | mud_bricks/side/smooth 0.39 |
| 4 | totem 0.37 | mud_bricks/top/smooth 0.39 |
| 5 | boat 0.35 | nether_bricks/side/smooth 0.39 |
| 6 | bow 0.33 | nether_bricks/top/smooth 0.39 |
| 7 | mace 0.33 | stone_bricks/side/smooth 0.39 |
| 8 | glider 0.32 | stone_bricks/top/smooth 0.39 |
| 9 | sapling 0.32 | bricks/side/balanced 0.38 |
| 10 | smithing_template 0.32 | bricks/side/rugged 0.38 |

### values.spread: narrowest darkest-to-lightest spread (OKLab L)

Check: value range and ramp; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | banner_pattern 0 | concrete_black/side/smooth 0 |
| 2 | shield_pattern 0 | concrete_black/top/smooth 0 |
| 3 | stripped_log_top **0.07** | concrete_blue/side/smooth 0 |
| 4 | door_top **0.1** | concrete_blue/top/smooth 0 |
| 5 | stripped_log **0.1** | concrete_brown/side/smooth 0 |
| 6 | trapdoor **0.1** | concrete_brown/top/smooth 0 |
| 7 | log_top 0.11 | concrete_cyan/side/smooth 0 |
| 8 | door_bottom 0.13 | concrete_cyan/top/smooth 0 |
| 9 | pillar_top 0.14 | concrete_gray/side/smooth 0 |
| 10 | crop_stage0 0.15 | concrete_gray/top/smooth 0 |

### seam.score: worst seam score (1 seamless)

Check: seam score; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | pillar_side **0.2187** | oak_planks/side/smooth 0.2631 |
| 2 | planks 0.335 | oak_planks/top/smooth 0.2631 |
| 3 | bark 0.364 | oak_planks/side/balanced 0.335 |
| 4 | deepslate_ore **0.4006** | oak_planks/top/balanced 0.335 |
| 5 | ore 0.5606 | oak_log/side/rugged 0.3644 |
| 6 | sand **0.5774** | deepslate_emerald_ore/side/smooth **0.3667** |
| 7 | grass_top 0.653 | deepslate_emerald_ore/top/smooth **0.3667** |
| 8 | grass_side 0.6688 | oak_log/side/balanced 0.367 |
| 9 | plain 0.7197 | oak_planks/side/rugged 0.3696 |
| 10 | leaves **0.7489** | oak_planks/top/rugged 0.3696 |

### speckle.share: largest share of speckled pixels

Check: speckle; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | spear 0.65 | stained_glass_orange/side/rugged 0.207 |
| 2 | hoe 0.6267 | stained_glass_orange/top/rugged 0.207 |
| 3 | knife 0.5614 | stained_glass_orange/side/balanced 0.1953 |
| 4 | boomerang 0.5256 | stained_glass_orange/top/balanced 0.1953 |
| 5 | lichen 0.5114 | diamond_block/side/rugged 0.1914 |
| 6 | shovel 0.4868 | diamond_block/top/rugged 0.1914 |
| 7 | particle_leaf 0.4737 | emerald_block/side/rugged 0.1914 |
| 8 | axe 0.4699 | emerald_block/top/rugged 0.1914 |
| 9 | sword 0.4615 | gold_block/side/rugged 0.1914 |
| 10 | crossbow 0.4535 | gold_block/top/rugged 0.1914 |

### coherence.distance: largest OKLab distance between top and side means

Check: top and side coherence; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | grass_top 0.2354 | grass_block/top/rugged 0.2832 |
| 2 | log_top **0.1627** | grass_block/top/balanced 0.2752 |
| 3 | stripped_log_top 0.0642 | grass_block/top/smooth 0.2724 |
| 4 | pillar_top 0.0117 | oak_log/top/rugged **0.184** |
| 5 |  | oak_log/top/balanced **0.1621** |
| 6 |  | oak_log/top/smooth **0.1376** |
| 7 |  | bricks/top/balanced 0 |
| 8 |  | bricks/top/rugged 0 |
| 9 |  | bricks/top/smooth 0 |
| 10 |  | cobblestone/top/balanced 0 |

### coherence.overlap: smallest lightness histogram overlap of top and side

Check: top and side coherence; higher is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | log_top **0.2773** | oak_log/top/smooth **0.2266** |
| 2 | grass_top 0.3477 | oak_log/top/rugged **0.2578** |
| 3 | stripped_log_top 0.5156 | oak_log/top/balanced **0.2695** |
| 4 | pillar_top 0.5234 | grass_block/top/balanced 0.3477 |
| 5 |  | grass_block/top/rugged 0.3477 |
| 6 |  | grass_block/top/smooth 0.3477 |
| 7 |  | bricks/top/balanced 1 |
| 8 |  | bricks/top/rugged 1 |
| 9 |  | bricks/top/smooth 1 |
| 10 |  | cobblestone/top/balanced 1 |

### tint.error: largest hue error from the colour asked (degrees)

Check: tint fidelity; lower is better.

| # | Blockloom recipes | Core materials |
|---|---|---|
| 1 | spear 178.4237 | grass_block/side/smooth **176.7136** |
| 2 | hoe 175.416 | grass_block/side/balanced **174.4981** |
| 3 | crossbow_pulling_1 174.9333 | grass_block/side/rugged **174.421** |
| 4 | crossbow_pulling_0 174.7664 | emerald_ore/side/rugged **23.3079** |
| 5 | crossbow 174.588 | emerald_ore/top/rugged **23.3079** |
| 6 | crossbow_pulling_2 174.4058 | emerald_ore/side/balanced **23.0036** |
| 7 | crossbow_firework 174.3101 | emerald_ore/top/balanced **23.0036** |
| 8 | pickaxe 174.0408 | emerald_ore/side/smooth **22.8086** |
| 9 | crossbow_arrow 173.8914 | emerald_ore/top/smooth **22.8086** |
| 10 | knife 173.8496 | deepslate_emerald_ore/side/smooth 21.7245 |
