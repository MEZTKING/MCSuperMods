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
- **Asked:** to be filled in from the report (B944): every material seamless on every face, and a golden case that checks it.
- **Status:** waiting for B941.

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

## From the quality report

(Filled in by B944 from `docs/reference/art/quality/report.md`.)
