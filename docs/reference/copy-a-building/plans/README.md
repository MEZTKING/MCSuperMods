# The reference plans as the generator builds them (B1120)

Two pictures of each reference plan of the building plan generator (`packages/buildings/src/plan/`, ADR 0145 D6 as amended by A13): one from the front right, one from the back left. The plans are the twelve of the B1114 spike (`docs/reference/spikes/b1114/results/plans/`), the church with a `spire` on its tower (05b) and the windmill with `extras.sails` (12b). They live as typed data in `packages/buildings/test/plan/reference-plans.ts`.

## How the pictures are made

- `packages/buildings/test/plan/reference.test.ts` builds every plan with `buildPlan` and pins its number of blocks, its box and a fingerprint of its blocks and palette. The pictures are drawn by the same test when asked to:

  ```
  UPDATE_PLAN_PICTURES=1 pnpm --filter @msm/buildings exec vitest run test/plan/reference.test.ts
  ```

- The drawing is a small software renderer in the tests (`test/plan/picture.ts`): blocks as cubes seen from a corner, stairs as a half block with their upper quarters, slabs as half blocks, panes and doors thin. It is for checking shapes, not for showing the game's look.
- **The colours and the blocks are not the game's.** The tests use a made-up target (`test/plan/target.ts`): a few dozen blocks with rough colours typed by hand, so the pictures can be drawn again on any machine without Minecraft's files. With the real block colour table, made from the user's own Minecraft files, the same plans give the same shapes and the same number of blocks, in the blocks nearest to the plan's colours on that target.
- A change of the generator changes the pinned values on purpose; draw the pictures again in the same commit.

## The plans

| Plan | Blocks | Box (x by y by z) | Fingerprint |
| --- | ---: | --- | --- |
| 01-gabled-cottage | 260 | 11 by 10 by 8 | 83da3191 |
| 02-l-farmhouse | 907 | 16 by 13 by 17 | 0107c85c |
| 03-terrace | 1,952 | 24 by 18 by 9 | dcc7fdff |
| 04-round-tower | 903 | 11 by 32 by 11 | 12c6b009 |
| 05-church | 1,589 | 11 by 29 by 27 | ffc5b5e5 |
| 05b-church-with-spire | 1,673 | 11 by 35 by 27 | ebc2d5e7 |
| 06-modern-box | 731 | 14 by 10 by 10 | 511ad39f |
| 07-gambrel-barn | 828 | 12 by 12 by 18 | c17b2943 |
| 08-lighthouse | 713 | 7 by 32 by 7 | 880c485e |
| 09-castle-keep | 1,902 | 14 by 23 by 14 | ed0fcec6 |
| 10-pagoda | 1,278 | 15 by 24 by 15 | f5fecec2 |
| 11-office-block | 5,251 | 16 by 62 by 12 | f5f7f280 |
| 12-windmill-tower | 719 | 11 by 24 by 11 | 6752209f |
| 12b-windmill-with-sails | 813 | 19 by 24 by 12 | 737a667d |

The largest, the office block, is rebuilt in about 8 ms on the build machine (the limit is 300 ms).

## What to look for

- **Roofs are closed shells of stairs and slabs**, placed by the way the roof rises; the stairs of a hip turn at its corners and in its valleys as the game turns them. Shallow roofs (the terrace, the pagoda) step by half blocks, with slabs.
- **The skirt roof:** the pagoda's lower roofs, the lighthouse's gallery and the office block's roof are cut flat under the part standing on them.
- **No default overhang under 5 blocks across** (the church tower's cap, the lighthouse's lantern).
- **The church's nave** has a floor 10 blocks high; 05b shows the `spire`, two and a half times as tall as the tower is wide.
- **The windmill's sails** (12b): a hub in front of the wall, four arms, cloth along each.
- **Known limits of the pictures' buildings:** with a floor of 4 blocks and windows 2 high above a sill of 1, the top row of windows sits right under the eaves (the cottage). A chimney runs from the ground through the roof, so one on an end wall shows on that wall (the terrace).
