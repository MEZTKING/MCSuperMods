# Blockloom: wishlist for upstream

What MSM would like changed in Blockloom itself (https://github.com/MEZTKING/blockloom, the user's own project). MSM vendors `@blockloom/core` unchanged in `vendor/blockloom-core/` and updates it only by tag ([ADR 0135](../adr/0135-blockloom-block-pictures.md) D1), so anything that needs the core changed is written here, with its evidence, for the user to take upstream ([ADR 0140](../adr/0140-block-picture-taste-loop-and-quality-report.md) D12). When a tag carries a fix, reserve B950 picks it up and the entry is marked done with the tag.

Each entry: what is wrong, the evidence (material, face, finish, seed, the numbers from `tools/art-quality`, a crop under `docs/reference/art/quality/crops/`), the change asked for, and its status.

Core at the time of writing: `core-v1.1.0` (commit 31abd25), engine 1.0.0.

## Known before the report (2026-12-06)

### U1 `tint` gives black pixels

- **What:** `generate({ tint })` hands `{ h, s, l }` to a palette function that reads `{ hue, sat, light }`, so every pixel comes out black (found at B800, ADR 0135 D3). MSM uses `promptColor` instead.
- **Asked:** read the same field names in both places, and a golden case with a tint.
- **Status:** open.

### U2 A palette as input

- **What:** the core takes one tint (`promptColor`); a person's own colours cannot be given. MSM's **Match my picture** maps colours after the core has drawn (ADR 0140 D6), which loses the core's own ramp shaping.
- **Asked:** an option `palette: string[]` (two to eight colours, darkest first) that the material renderers use as their ramp.
- **Status:** open.

### U3 A deepslate ore

- **What:** there is no deepslate ore material; MSM draws deepslate with crystals and flecks in the ore's colour (ADR 0135 D3).
- **Asked:** a `deepslate_ore` recipe per ore, or an `ore` option on the deepslate material.
- **Status:** open.

### U4 The finish's parts as options

- **What:** `FINISH_CONFIG` ties grain, depth, dither and clutter together per finish; only `grain` can be set on its own. The pick-the-best loop (ADR 0140 D2) would like to vary depth, dither and clutter too.
- **Asked:** accept `depth`, `dither` and `clutter` in `GenerateOptions`, each overriding the finish's value.
- **Status:** open.

### U5 Tinted greys

- **What:** every tint is lifted to at least 0.24 saturation, so a grey look cannot tint (MSM keeps the material's own colours for greys, ADR 0135 D3).
- **Asked:** let a low-saturation `promptColor` darken or lighten without adding colour.
- **Status:** open.

### U6 Tiling guarantee

- **What:** not yet measured. ADR 0140's seam score (B941) will say which materials, faces and finishes do not tile.
- **Asked:** every material flagged to tile seamless on every face and finish, with a golden case; the measured findings and the ask are under "U6 (filled in)" below.
- **Status:** open (measured by B941, filled in by B944).

## Pictures MSM no longer draws itself (2026-12-06, ADR 0141)

The user chose on 2026-12-06: "Remove your style, only use Blockloom's". MSM's own drawer is removed ([ADR 0141](../adr/0141-blockloom-is-the-only-drawer.md)), so every slot below shows a plain placeholder and has no **Draw** until Blockloom can draw it. Each entry says what MSM needs; the slot ids are MSM's recipe ids (`ART_RECIPE_IDS` in `@msm/plugin-library`). Suggested order, by how often the library's flows use them: U7, U8, U9, U13, U10, U11, U12, U14, U15, U16. When a tag adds one, reserve B950 (with B966) gives the slots **Draw** back.

### U7 Item sprites

- **What:** 16 by 16 items with see-through backgrounds and a one-pixel dark outline, lit from the top left, in a chosen colour: tools (`sword`, `pickaxe`, `axe`, `shovel`, `hoe`, `spear`, `mace`, `knife`, `boomerang`), gems and metal (`gem`, `ingot`), `disc`, `spawn_egg` (two colours), `ball`, `bottle`, `flask`, `totem`, `smithing_template`, `pattern_sheet`, `pottery_sherd`, `fruit`, `pie`, `seeds`, `produce`, `boat`, `flag`, `timer`, `glider`; armour items (`helmet`, `chestplate`, `leggings`, `boots`, `horse_armor`, `wolf_armor`).
- **Asked:** an item mode in `generate` (`kind: 'item'`, a silhouette id or a named item shape, `promptColor`, an optional second colour), with golden cases.
- **Status:** open.

### U8 Animated item states

- **What:** `bow`, `bow_pulling_0` to `_2`, `crossbow`, `crossbow_pulling_0` to `_2`, `crossbow_arrow`, `crossbow_firework`, `shield` (item): the same item in several drawn states that must line up pixel for pixel.
- **Asked:** U7 plus a `state` option that keeps the frame's outline fixed between states.
- **Status:** open (after U7).

### U9 Mob skins on box layouts

- **What:** a skin painted onto a model's box-UV layout: each box's six faces (top, bottom, east, front, west, back) at given `u`, `v`, `w`, `h`, `d` on a 64 by 64 (or other) sheet, with a coat (fur, scales, smooth, stone, slime), a main colour and a belly or spot colour; pixels outside the faces see-through. Also an even coat over a whole sheet for vanilla mob variants (any width and height).
- **Asked:** `generateSkin({ boxes, width, height, coat, colour, accent, seed })` or a face-by-face `generate` call MSM can lay onto the boxes.
- **Status:** open.

### U10 Worn layers

- **What:** armour layers (`armor_layer_1` 64 by 32, `armor_layer_2` 64 by 32), `horse_armor_layer` (64 by 64), `wolf_armor_layer` (64 by 32) on vanilla's layouts.
- **Asked:** a worn-layer mode with the layout named, or U9's box painting with vanilla's armour boxes.
- **Status:** open.

### U11 Pattern masks

- **What:** `banner_pattern` and `shield_pattern` (white-on-clear masks the game dyes, `PATTERN_MASK_GREY`), `trim_layer_1` and `trim_layer_2` (in the trim key greys the game recolours, `TRIM_KEY_GREY`), `pot_pattern`, `glider_wings`. The greys are fixed by the game; only shapes vary.
- **Asked:** a mask mode that draws a shape (diamond, ring, chevrons, star and more) in given grey levels only.
- **Status:** open.

### U12 Boat and villager layers

- **What:** `boat_layer`, `chest_boat_layer` (vanilla's boat layout, wood-coloured), `villager_robe` (64 by 64 villager clothing over the villager layout).
- **Asked:** U9's box painting with these layouts, or named layouts.
- **Status:** open (after U9).

### U13 Plant and crop sprites

- **What:** cut-out block pictures that are not whole faces: `sapling`, `crop_stage0` to `crop_stage3` (the same plant growing), `strand`, `stalk`, `lichen` (two colours), `dripleaf`, `pot`, and the vanilla parity shapes (berry bush ages, torch, lantern, chain, candle).
- **Asked:** a sprite mode for cut-out plants with a `stage` option.
- **Status:** open.

### U14 Shaped block faces

- **What:** faces with a drawn structure, not a material: `polished_stone`, `pillar_side` and `pillar_top`, `block_front` (a furnace-like front), `stripped_log` and `stripped_log_top`, `door_top` and `door_bottom`, `trapdoor`, `portal` (see-through, animated) and `portal_frame`, and the vanilla parity bed, cake, sign screens and job site faces. Some may be near Blockloom's materials (stripped logs from `oak_log` without bark, pillars from `stone_bricks`); the quality report (B941) will say.
- **Asked:** `polished`, `pillar` and `stripped` variants of the stone and wood materials, and a door and trapdoor face per wood.
- **Status:** open.

### U15 Effect icon and particles

- **What:** `effect_icon` (18 by 18, finishes drop, heart, star, flame, swirl) and the particles `particle_spark`, `particle_orb`, `particle_puff`, `particle_leaf` (8 by 8, four frames each that animate).
- **Asked:** an icon mode at 18 by 18 and a particle mode with `frames: 4`.
- **Status:** open.

### U16 Paintings and other pictures

- **What:** paintings (any size in 16-pixel steps; MSM shows a placeholder landscape today), and the pictures of the community game types (a heart, a revive beacon, a generator mark, catalogue cards).
- **Asked:** a scene mode for paintings; the game pictures as items under U7.
- **Status:** open.

## From the quality report (B944, 2026-12-06)

Measured by `node tools/art-quality/index.ts` ([`report.md`](art/quality/report.md): 549 cases, core 1.1.0, engine 1.0.0). In every entry a "colour" is one of MSM's four theme colours (Ruby `#c41c34`, Frost `#8fd3ff`, Moss `#4c8a2c`, Amber `#de9420`), turned into the core's `promptColor` by MSM's `colourTint` (materials) or `blockloomOptions` (recipes); a "seed" is MSM's seed, the core's is one more; "own colours" means no tint. Numbers are the worst over the four colours and seeds 0 to 3 unless a colour or seed is named. The crops are 3x, seed 0, in `docs/reference/art/quality/crops/`; each row or column is named in its entry. The checks and what they mean: `tools/art-quality/README.md`. Reproduce a material with `generate({ seed, size: 16, face, finish, recipe: { materialId, promptColor } })`.

### U17 The four coppers draw gradients, not a pixel ramp, and ignore the tint

- **Material, face, finish:** `copper_block`, `exposed_copper`, `weathered_copper`, `oxidized_copper`; side and top (the same pictures); rugged, balanced and smooth; seeds 0 to 3. 24 of the 534 material cases, every one of them past a threshold on four checks.
- **What is wrong (numbers):**
  - `colours.most`: 82 to 100 distinct colours in a 16 by 16 face for `copper_block`, `exposed_copper` and `weathered_copper` (94 to 100 for the last two when rugged or balanced), 47 to 57 for `oxidized_copper`; the group's bound is 7 (every other metal draws a ramp of a few shades). The renderer blends instead of stepping, so the face looks smooth and airbrushed next to the rest of the set.
  - `values.spread`: 0.03 to 0.08 in OKLab L (bound 0.15): little light to dark inside the face; smooth finish is 0.03 to 0.04, with `values.levels` down to 3 on `exposed_copper`, `weathered_copper` and `oxidized_copper` (bound 4).
  - `seam.score`: 0.37 to 0.70 (1 is seamless; bound 1). Worst when smooth: `copper_block` 0.3736, `exposed_copper` 0.3929, `weathered_copper` 0.4017, `oxidized_copper` 0.4091; rugged is 0.60 to 0.70. The gradient does not wrap, so a 2 by 2 repeat shows a cross (`copper-seam.png`: `copper_block` smooth, `copper_block` rugged and `oxidized_copper` smooth, each repeated 2 by 2, own colours, seed 0).
  - `tint.error`: the tint is ignored by the patina. Hue error from the colour asked: `copper_block` 8.5 to 8.7 degrees, `exposed_copper` 22.6 to 22.8, `weathered_copper` 41.3 to 41.5, `oxidized_copper` 72.2 to 73.3 (bound 3.1, the worst of every other metal). `copper-ramp-tint.png`: rows `copper_block`, `exposed_copper`, `weathered_copper`, `oxidized_copper` (balanced side, seed 0), columns own colours, Ruby, Frost, Moss, Amber; from the second row down the tint barely moves the face, and the oxidised row is the same green teal in all five columns.
- **Asked:**
  1. Draw the coppers as the other metals are drawn: a ramp of at most 6 or 7 shades chosen by the material's palette, with the pixel noise stepped on to it (U2's `palette` would fix this too).
  2. Make the face wrap on both axes (a toroidal gradient or a blend that matches at the edges), with a golden case that repeats it 2 by 2 and checks the seam (U6).
  3. Apply `promptColor` to the patina layer as well; if the patina is meant to be fixed, say so in the material's description and expose `tintable: false` in `listMaterials()` so MSM can hide the colour picker for it instead of showing a wrong picture.
- **MSM side:** none in this brief; what MSM offers for coppers until then is for the main session to decide.
- **Status:** open.

### U18 `oak_log` side goes flat when tinted

- **Material, face, finish:** `oak_log`, side, rugged and balanced (every colour) and, less, smooth. The same picture is MSM's `bark` recipe (`blockloom/bark`), which the report also flags.
- **Numbers:** in Frost, seed 0: 3 distinct colours (the material's bound is 4), 3 lightness levels (bound 4), lightness spread 0.04 in OKLab L (bound 0.07). `blockloom/bark` over the four colours: 3 colours (bound 5), 3 levels (bound 5), spread 0.04 (bound 0.11), and the worst tint error of the recipes, 8.2 degrees. Smooth: spread 0.06. In its own colours the log is fine (`oak-log-side.png`: rows rugged, balanced, smooth; columns own colours, Ruby, Frost, Moss, Amber; the Ruby, Frost, Moss and Amber columns lose the grain lines).
- **What is wrong:** `promptColor` takes the lightness of the log's ramp toward one mid value, so the grain (dark furrows against light ridges) disappears; a tinted bark looks like a flat block with a few dots.
- **Asked:** keep the material's own lightness ramp when a tint is given (apply the tint's hue and saturation, scale the lightness around the material's own mean), so that a tinted `oak_log` side keeps the 5 or more shades of the untinted one; a golden case: `oak_log` side with a Frost tint, at least 5 colours and a spread of at least 0.09.
- **MSM side:** B945 also looks at the adapter's choice (the tint MSM passes for bark).
- **Status:** open.

### U19 `grass_block` side: the tint colours the dirt

- **Material, face, finish:** `grass_block`, side, rugged, balanced and smooth, in Ruby, Frost, Moss and Amber; top is fine.
- **Numbers:** `tint.error` 31.7 (rugged), 31.0 (balanced), 29.6 (smooth) degrees against a bound of 10.5. `grass-block-side.png`: top row the balanced side, bottom row the balanced top, columns own colours, Ruby, Frost, Moss, Amber (seed 0): in Ruby the dirt below the fringe goes pink-brown, in Frost grey-blue, and the top and side no longer belong to one block.
- **What is wrong:** the tint is applied to the whole face; only the green fringe should take it. MSM's own `grass_side` recipe works around this by not tinting the side at all, which then does not match a tinted `grass_top` (`coherence.distance` 0.3691 against 0.3199, bound exceeded; fixed in B945 on MSM's side, listed below).
- **Asked:** for `grass_block` side (and any material that has a "dirt" part, such as a mycelium or podzol side) tint only the pixels of the grass part, selected by the material's own mask, and keep the dirt in its own ramp; a golden case with a Frost tint on the side checking the lower six rows keep their own hue within 5 degrees.
- **Status:** open.

### U20 `leaves_cutout` is not a leafy face

- **Material, face, finish:** `leaves_cutout`, side and top, rugged (balanced and smooth are within bounds); MSM's `leaves` recipe (`blockloom/leaves`) draws it and shows the same picture in four colours.
- **Numbers:** `speckle.share` 0.0909 against 0.082 in the `material:wood` group; `blockloom/leaves` `tint.error` 3.7123 against a bound of 3.6869. The face is mostly clear: 93 of 256 pixels are opaque (the count is B941's note; the report has no check for an opaque share), as one stray shape at the left (`leaves-cutout.png`: row one `leaves_cutout` rugged side in own colours, Ruby, Frost, Moss, Amber; row two the `leaves` material rugged side, which is a proper leafy face; row three `blockloom/leaves` in Ruby, Frost, Moss, Amber, the same stray shape).
- **What is wrong:** a "cutout" leaf block should be a full face of leaf-shaped clusters with see-through gaps scattered over it, tiling on both axes; this one is a single blob, so a block of it shows a hole and a stub.
- **Asked:** draw `leaves_cutout` as a tiling cut-out of leaf clusters (at least 60 percent opaque and no cluster cut by the edge), or, if the shape is intended as a sprite, rename it and say so in its description. A golden case with the opaque share and the seam.
- **MSM side:** MSM maps its `leaves` recipe to the opaque `leaves` material (B945). Listed here because the core's material is also at fault.
- **Status:** open.

### U6 (filled in) Tiling guarantee

- **Measured:** 534 material faces and 15 recipes against `seam.score` (1 seamless, bound 1 for most groups). Past the bound: the four coppers (U17). Low but waived, because a face with an edge joint reads as a seam by design: `oak_planks` side and top 0.2319 smooth, 0.2692 balanced, 0.3393 rugged; `cobblestone` 0.3721 balanced; MSM's `planks` 0.2692, `cobblestone` 0.3721, `bricks` 0.4887, `ore` 0.5524 (the worst ten per check is in the report). `joints-seam.png`: `oak_planks` smooth, `cobblestone` balanced (both own colours, seed 0) and MSM's `bricks` in Frost (seed 0), each repeated 2 by 2: the dark joint on the edge makes a cross when repeated.
- **Asked:** a flag per material in `listMaterials()` saying whether the face is meant to tile seamlessly and which axes (`tiles: 'both' | 'horizontal' | 'none'`), so that tools do not have to guess; planks and brick faces should carry their joints inside the face, not on the first row and column, or say `tiles: 'none'`. Then every material flagged `'both'` is seamless on every face and finish (seam score of at least 0.85), and a golden case checks all of them (cheap: the report already does it in under 10 s).
- **Status:** open; the coppers are U17.

### U21 Recipes that look alike in a theme colour

- **What:** the report has no check for it yet (listed as a miss in B941); by eye in Frost, seed 0, MSM's `plain`, `stone`, `dirt`, `sand`, `grass_top` and `gravel` are one blue-grey speckle with different noise (`alike-frost.png`, left to right in that order). `plain` is 4 colours, `sand` 4, `stone` 5, `grass_top` 5 (the fewest of the recipes after `bark`).
- **Asked:** that a tint changes the ramp's hue but keeps what makes each material itself: sand's pale-to-ochre warm shift and stone's cool shift (a hue offset per material around the tint, as the core does for its untinted materials), or a `tintStrength` option (0 to 1) so that MSM can ask for a milder tint on materials that otherwise lose their identity. Related to U5.
- **MSM side:** the distance check between recipes (a follow-up for the report tool) and what the dialog offers belong to MSM.
- **Status:** open, low priority.

### U3 (measured) Deepslate ore

- **Numbers:** `blockloom/deepslate_ore` has 27 colours in the worst case (the second most of the recipes after `bricks` 35; bound is not exceeded), yet in Frost the flecks barely show against the body: `deepslate-ore.png`, row one `deepslate_ore` and row two `ore`, columns Ruby, Frost, Moss, Amber (seed 0). No check failed; this is by eye.
- **Asked (adds to U3):** if a `deepslate_ore` recipe or option is added, give the flecks at least 0.15 OKLab L of difference from the deepslate body in every theme colour.

### Mentions: findings MSM fixes itself (B945)

Listed so that nothing from the report is missing here; none needs the core changed.

- **`bark`** (MSM recipe, tinted `oak_log` side flat): the cause is in the material (U18); B945 chooses what MSM passes.
- **`leaves`** (MSM recipe, `leaves_cutout`): B945 changes the recipe to the `leaves` material; the core's side is U20.
- **`grass_top` against `grass_side`** (`coherence.distance` 0.3691, bound 0.3199): the top takes the colour, the side stays green. This is MSM's adapter choice (it leaves the side untinted because of U19); B945 fixes the pairing, U19 would make it clean.
- **Past no bound:** the other nine Blockloom recipes (`stone`, `cobblestone`, `bricks`, `planks`, `dirt`, `sand`, `gravel`, `plain`, `log_top`, and the ores) are within their groups' bounds and need no entry; `ore` and `bricks` have the low seam scores waived above (U6).

### Measured lines for U7 to U16 (the report says only this)

- **U13 plant sprites:** the report shows nothing that would serve a slot: `leaves_cutout` (U20) is not a plant sprite.
- **U14 shaped faces:** `oak_log` side and top exist as materials with a bark and a cut end, so a stripped log could be derived from `oak_log` top on the side, but only once the tint keeps the grain (U18); the stone brick and plank materials have joints on the face edge (U6), which a `polished` or `pillar` variant would have to avoid.
- **U7, U8, U9, U10, U11, U12, U15, U16:** nothing in the report; no measurement.

### U22 A training system for item pictures (the user's request, 2026-12-06)

- **What:** the user judged the tools and items "not good" and asked for a system to train Blockloom on example pictures they will add later. Asked of the Blockloom session: `training/items/<shape>/*.png` (16 by 16, see-through background) with a `SOURCE.md` per folder (only pictures the user drew or may use; never Mojang's textures), `npm run train` learning a small deterministic model per shape (silhouette map, shading ramp, outline, light, highlights) into `core/trained/<shape>.json`, `generate({ kind: 'item' })` drawing from a trained model when one exists (`trained: false` for the old drawing), and a report sheet and score per shape in `docs/training/`. Later: blocks, plants, skins and MSM's My style picks in the same model format.
- **Status:** asked 2026-12-06, to become core 1.17.0; MSM re-vendors after the user tags core-v1.16.0 (38f7de2).
