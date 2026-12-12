# B1300: Bedrock add-on formats, versions, names and the library's fit

The spike of [ADR 0155](../../../adr/0155-export-to-bedrock.md) (Export to Bedrock), wave X0 of
`docs/PLAN-export-bedrock.md` (deleted at its close B1319, folded into ADR 0155). It answers BQ1 to BQ21 before any code, run on
2026-12-10 in a worktree of the branch point, on the cloud machine. Nothing here is a file of Mojang's or Microsoft's:
names, format version strings, counts and dates only. [`counts.json`](counts.json) holds the counts and names.

## Sources and what could not be read

| Source | What it gave | How it was read |
|---|---|---|
| Microsoft's Creator documentation on learn.microsoft.com (CC BY 4.0) | Formats, components, fields, limits, examples' format versions | Pages fetched on 2026-12-10; each page's "updated" date is given where it is used below |
| `@minecraft/vanilla-data` 1.26.60 and 1.26.70 on npm (MIT, Mojang and Microsoft contributors) | Bedrock's own identifiers: 1,466 and 1,493 blocks, 1,627 and 1,651 items, 131 entities, 90 biomes, 38 effects, 42 enchantments | Tarballs into new empty scratch folders, read by a Node script kept outside them; deleted afterwards |
| `@minecraft/bedrock-schemas` 1.26.60 and 1.26.70 on npm (MIT, "Copyright (c) Microsoft Corporation") | JSON schemas for Bedrock pack files, a catalogue of 43 document types | The same way; counted, never copied |
| MSM's own library, targets and build | The classifier's input, the Java registries and command trees, the sizes | The worktree at the branch point |
| `Mojang/bedrock-samples` at `v1.26.60.5` and `v1.26.70.3` | **Not measured.** The session's rules allow no GitHub repository but `meztking/mcsupermods`. A later check needs a shallow clone of both tags in a scratch folder (ADR 0155 D14's method) | Not read |
| `Blockception/Minecraft-bedrock-json-schemas` (its `LICENSE` and README) | **Not measured**, for the same reason. It is not published on npm (Blockception's npm packages are its language server's, BSD-3-Clause) | Not read |

The two npm packages are a better source than `bedrock-samples` for names: they are published by Mojang and Microsoft
under MIT, versioned by Bedrock release, and fetched from a registry rather than a repository under the Minecraft
EULA. They change two decisions (D5, D14; below).

## The answers

### BQ1 Format versions of each file type

Microsoft's documentation does not publish a table of current format versions; each page shows examples and
minimum versions. What the pages say (dates are the pages' "updated" dates):

| File | Examples' `format_version` | Minimums named | Page |
|---|---|---|---|
| Block (BP `blocks/`) | 1.19.30 to 1.21.130 | `minecraft:geometry` 1.19.40; `destructible_by_mining` 1.21.50; geometry and material instances together from 1.21.80; `minecraft:geometry.full_block` turns its down face as Java does only at **1.26.0** and later; `ambient_occlusion` a number from 1.26.20; `culling_shape`, `n_way_visual_rotation` and `lava_flammable` 1.26.30 | geometry and material instances 2026-11-06; traits 2026-06-11; flammable 2026-08-25 |
| Item (BP `items/`) | 1.20.30, 1.20.60, 1.21.30 | Two item schemas documented, `v1.21.90` and **`v1.26.0`** | `minecraft:item` 2026-11-06; custom items 2026-03-31 |
| Entity (BP) | 1.12.0 | | entity tutorial 2025-07-31 |
| Client entity (RP) | 1.10.0 ("the latest at the time of writing") | | the same |
| Geometry (RP `models/`) | 1.12.0 and 1.16.0 | | custom items, oversized blocks 2026-02-03 |
| Animation, render controller | 1.8.0 | | entity tutorial |
| Animation controller | 1.10.0 | | the same |
| Spawn rules | 1.8.0 | | the same |
| Recipe | 1.12, 1.17, 1.19, 1.20 | ingredient `tag` from 1.19.40; `data` ignored from 1.20.0 | shapeless 2026-06-22 |
| Sound definitions | not shown | the npm schema's default is 1.14.0 | schema 1.26.60 |
| `blocks.json` | 1.19.30 | | custom die block 2026-01-28 |
| Terrain, item and flipbook texture lists | none (no `format_version` in the schemas) | | schema 1.26.60 |

The schemas type every `format_version` as a plain string, so they do not pin one either. MSM's stored documents are
geometry 1.12.0 and animation 1.8.0 (`GEOMETRY_FORMAT_VERSION`, `ANIMATION_FORMAT_VERSION`). The counts over
`bedrock-samples` that the brief asks for were **not measured** (source not reachable under the session's rules).

### BQ2 The manifest

Manifest `format_version` **2** for resource and behaviour packs; **3** is a preview since 1.21.110 (semver strings,
pack settings, `metadata.authors` required). `min_engine_version` is `[a, b, c]` in version 2 and "should be the
highest version currently available". `metadata.product_type` is documented with the one value `"addon"` (optional,
"does not change how the pack functions"). `generated_with` names are `[a-zA-Z0-9_-]`, 32 characters at most, versions
semver strings. Module types `resources`, `data`, `world_template`, `script` (an example also shows `client_data`).
Dependencies: every Microsoft example has the **behaviour pack depend on the resource pack**, never both ways; a
two-way dependency is not documented. (Manifest reference 2026-04-21; custom die block 2026-01-28.)

### BQ3 Identifiers

The entity tutorial (2025-07-31): an identifier is a namespace and a name joined by a colon, of **lower case letters,
digits and underscores**; do not use `minecraft` for custom content. The block description (2024-12-03): a block's
identifier must have a namespace and must not use `minecraft` unless overriding. A culling layer or shape name in a
custom namespace must start and end with a letter or digit. **No page allows `/`** in an identifier, so D10's `_` for a
Java path's `/` stands. Lengths: not found. Reserved namespaces: `minecraft` (documented); `minecon` was not found in
the pages read (keep it reserved, verify at implementation). Picture short names may carry a namespace: the custom
items tutorial names one `demo:goo`.

### BQ4 `.mcaddon`, `.mcpack` and `pack_icon.png`

Microsoft's pages say a pack is a zip of the pack folder's contents saved as `.mcpack`, opened to import (skin pack
guide), and list `pack_icon.png` as an optional file at each pack's root (pack contents 2025-08-19). The `.mcaddon`
layout (pack folders, or `.mcpack` files, inside one zip) and the icon's size are **not documented** in the pages
read; a third-party guide says `.mcpack` files inside the `.mcaddon`. Not measured: both need a Bedrock on Windows,
which is the user's check list (D14).

### BQ5 Blocks: components, formulas, traits, categories

39 block components are documented (6 more internal or deprecated; list 2026-08-25). The formulas from Java follow
from Microsoft's own examples, which mirror vanilla blocks:

- **Hardness**: `destructible_by_mining.seconds_to_destroy` equals Java's hardness (the documented black concrete and
  black wool double slabs carry 1.8 and 0.8, Java's values; 2026-11-06).
- **Blast resistance**: `destructible_by_explosion.explosion_resistance` carries Java's number for the same two blocks
  (1.8 and 0.8; 2026-08-25).
- **Friction**: Bedrock 0.0 to 0.9, default 0.4, ice 0.02; Java's slipperiness 0.6 and 0.98 for the same, so
  **Bedrock = 1 - Java** (2026-04-21).
- **Light**: `light_emission` and `light_dampening` 0 to 15, Java's scale.
- **Flammability**: `catch_chance_modifier` and `destroy_chance_modifier` default 5 and 20, "the same as planks": Java's
  fire numbers for planks, so the numbers pass through; `lava_flammable` from 1.26.30.
- **Traits**: `minecraft:placement_direction` (`cardinal_direction`, `facing_direction`, `y_rotation_offset`) for facing
  blocks; `minecraft:placement_position` (`block_face`, `vertical_half`) for slab halves and, by `block_face`, a log's
  axis; `minecraft:connection` (1.21.130 and an experimental toggle) and `minecraft:multi_block`; a permutation's
  condition may only use `query.block_state` (2025-03-05). A world warns over 65,536 permutations.
- **Menu categories**: `construction`, `nature`, `equipment`, `items`, `none`; a group is a language key.

### BQ6 Block geometry limits and the library

Oversized blocks (2026-02-03): at most **30 by 30 by 30 pixels**, within 30 pixels of the bottom centre in every
direction, with at least one pixel on each axis inside the base block. Material instances: at most 64. Bone and
rotation limits: not found. Built-in geometries `minecraft:geometry.full_block` (and `full_block_v1` for the old
orientation), `minecraft:geometry.cross`, and the reserved `minecraft:geometry.full_cube`.

The library: 57 block models use a cube parent (`cube_all` 53, `cube_bottom_top` 3, `cube_column` 1) and take the
full-block geometry; **3 of 3** models made of boxes (the cottage table, stool and lamp) fit, with no rotated box. The
library's stairs, walls, fences and other typed blocks draw from vanilla model templates MSM has only by name, so their
boxes are MSM's to write (D11).

### BQ7 Items

45 item components (50 rows with the two `minecraft:item` schemas and two sub-entries; 5 internal; list 2026-05-20),
among them `icon`, `food`, `use_modifiers`, `digger`, `wearable`, `enchantable`, `durability`, `damage`, `fuel`,
`glint`, `rarity`, `block_placer`, `hand_equipped`, `max_stack_size`, `repairable`, `tags`, `record`. The menu
categories are the blocks' five, with language-key groups (`itemGroup.name.chestplate` in an example). Tool tiers are
item tags (`minecraft:wooden_tier` to `netherite_tier`, recipe tag list 2024-08-15).

### BQ8 Entities

205 entity components and 181 AI goals are documented (2026-11-06 and 2026-10-15). MSM's goals in the library and a
Bedrock goal by name: `wander` (`behavior.random_stroll`), `look_around` (`random_look_around`), `look_at_player`,
`melee_attack`, `panic`, `flee` (`avoid_mob_type`), `ranged_attack`, `leap_at_target`, `tempt`, `play_dead`,
`collect_items` (`pickup_items`), `barter`; `roost` has none by name. Components for breedable, tameable and rideable
exist (`minecraft:breedable`, `tameable`, `rideable`). The client entity uses `controller.render.default` and the
materials `entity`, `entity_alphatest`, `entity_alphablend`. **MSM's stored documents load as they are, as far as can
be told without Bedrock**: all 51 library geo models are geometry 1.12.0 with box UVs only (292 cubes, none per-face,
at most 8 bones), and the 39 animations are 1.8.0, both formats Microsoft's own examples use. The in-game check stays
with the user (D14).

### BQ9 Spawn rules

Format 1.8.0; `population_control` `animal`, `water_animal` or `monster`; conditions such as `minecraft:biome_filter`
(by `has_biome_tag`), `brightness_filter`, `spawns_on_surface`, `weight`, `herd`, `density_limit`, `height_filter`,
`difficulty_filter` (14 parts in the npm schema). The library's 24 spawning mobs name 4 Java biomes (all 4 have a
Bedrock biome of the same name in `@minecraft/vanilla-data`), 1 project biome and 7 Java biome tags. Bedrock's biome
tags are **not measured** (they are in `bedrock-samples`' biome files); MSM's 41 of 67 (26.3) and 42 of 68 (26.4) Java
biomes have a Bedrock biome of the same name.

### BQ10 Recipes

Seven recipe definitions: `recipe_shaped`, `recipe_shapeless`, `recipe_furnace`, `recipe_brewing_container`,
`recipe_brewing_mix`, `recipe_smithing_transform`, `recipe_smithing_trim` (2023-09-20). The station `tags`:
`crafting_table`, `stonecutter` (a shapeless recipe), `furnace`, `blast_furnace`, `smoker`, `campfire`,
`soul_campfire`, `smithing_table`. `priority` is documented; `unlock` takes a `context` (`AlwaysUnlocked`,
`PlayerInWater`, `PlayerHasManyItems`, `None`) or an `item` (2026-06-22). Ingredient tags: 51 vanilla item tags (list
current "as of 1.19.50", 2024-08-15), plus any tag a custom item declares in `minecraft:tags`.

### BQ11 Loot

27 functions (`enchant_book_for_trading` trade only; `looting_enchant` and `furnace_smelt` loot only) and 10 conditions
documented (2026-03-05, 2025-04-30). Java twins: `set_count`, `set_damage`, `set_name`, `set_lore`, `enchant_randomly`,
`enchant_with_levels`, `explosion_decay`, `furnace_smelt`, `set_potion`; `looting_enchant` for Java's enchanted count
increase; conditions `random_chance`, `random_chance_with_looting`, `killed_by_player`, `killed_by_entity`,
`match_tool`. **No twin** for Java's `survives_explosion`, `apply_bonus` (Fortune), `table_bonus`,
`block_state_property`, `entity_properties`. In the library's 36 loot tables, `survives_explosion` appears 8 times and
`apply_bonus` 7; under D6 (a pool with a function or condition without a twin is left out) **9 of 36 tables lose every
pool**.

### BQ12 Languages

29 language codes (`en_US` to `uk_UA`, pack contents 2025-08-19), `texts/languages.json` a plain array. Java has 144
(26.3) and 146 (26.4) locales; 28 map by the same code and Norwegian by hand (`no_no` to `nb_NO`). Key forms
documented: `tile.<id>.name` (a block), `entity.<id>.name`, `item.spawn_egg.entity.<id>.name`. An item's key form
(`item.<id>.name` or `minecraft:display_name`) and the pack name and description keys were not found in the pages read
(verify at implementation).

### BQ13 Sounds

`sound_definitions.json` maps an event to `category`, `min_distance`, `max_distance` and `sounds` (`name`, `volume`,
`pitch`, `load_on_low_memory`, `stream`); files `.ogg`, `.wav` or `.fsb`; 32 sounds at once (2023-09-19).
`sounds.json` has `block_sounds`, `entity_sounds`, `individual_event_sounds`, `interactive_sounds`,
`individual_named_sounds` (the npm schema's form). The full list of categories was **not found** in the pages read
(`weather` under `ambient` is the example); it needs `bedrock-samples` or a later page.

### BQ14 Pictures

Folders `textures/blocks/`, `textures/items/`, `textures/entity/`; `terrain_texture.json` with `resource_pack_name`,
`texture_name` (`atlas.terrain`), `padding`, `num_mip_levels`, `texture_data` (short name to path without extension);
`item_texture.json` the same with `atlas.items`. A flipbook entry has `flipbook_texture`, `atlas_tile` and
`ticks_per_frame` in the npm schema; Java's `frametime` maps to `ticks_per_frame`, while Java's frame order and
`interpolate` have no field there (`frames` and `blend_frames` are not in the schema: verify). Size: 16 by 16 for the
full-block geometry (die block tutorial); no other limit found.

### BQ15 Commands

82 Bedrock commands are documented (2026-03-10), `/tp` an alias of `/teleport`. Of Java's 94 command roots (both
targets), **47** have a Bedrock root of the same name. Of MSM's 154 command forms (42 roots), **94** have a root of the
same name; the 13 roots with none are `advancement`, `attribute`, `bossbar`, `data`, `defaultgamemode`, `dialog`,
`forceload`, `item`, `random`, `return`, `team`, `trigger`, `worldborder`. A root of the same name is necessary, not
enough: `execute` lacks `store`, `on`, `summon`, `if data`, `if predicate`; item and block arguments take no
components or NBT; `tellraw` and `titleraw` take `rawtext`; `place` places features and jigsaws, not templates (Bedrock
loads templates with `/structure load`). `functions/tick.json` lists function names under `values`, runs each game tick
and adds up across packs (2023-09-19); there is **no load list**. One page names the folder `function` and every other
`functions` (verify at implementation).

### BQ16 Structures

`.mcstructure` files go in the behaviour pack's `structures/` folder; Microsoft's sample loads them by
`<namespace>:<name>` (`mystructure:house2`); `/structure load <name> <x y z> [rotation] [mirror] ...` with rotations
`0_degrees` to `270_degrees`; at most **64 by 384 by 64** blocks (2025-07-31). Whether the existing writer's files load
in Bedrock: **not measured** (needs a Bedrock; the user's check list).

### BQ17 Schemas MSM may vendor

Blockception's schemas: **not measured** (GitHub only; see Sources). Found instead: **`@minecraft/bedrock-schemas`**,
MIT, copyright Microsoft, published on npm by Bedrock release (1.26.60 on its own tag; 1.26.70 latest; 3,789 files in
1.26.60, 745 of them JSON schemas in draft-07, 43 document types in its catalogue). It covers the file types MSM writes
but these: **shaped, shapeless and furnace recipes** (its recipe schema has only `recipe_brewing_mix`, in 1.26.60 and
1.26.70), `sounds.json` (a form, no schema), `.lang` files and `.mcstructure` (binary). The covered subset is 580
schema files, about 2.0 MB. It does not pin `format_version`. MSM may vendor it under its MIT notice, keeping the
`LICENSE` file beside it.

### BQ18 The library's fit

A throwaway classifier (scratch only) built all 99 starters and 318 examples on mc-26.3 (one example,
`example_dispense_behaviour`, is not offered there) and 319 on mc-26.4, and judged each element under D6 as written
(pack metadata not counted). The same on both targets:

| Entries | Starters | Examples |
|---|---|---|
| Whole (every element goes unchanged) | 10 | 23 |
| Whole with changes (nothing left out) | 3 | 50 |
| Partly | 67 | 110 |
| Not at all | 18 | 133 (134 on 26.4) |
| Nothing but pack metadata | 1 | 2 |

Elements: 820 go, 224 go with changes, 980 (981) left out. By kind: blocks 62, 41, 196; items 46, 23, 12; recipes 272,
5, 14; loot tables 27, 0, 9; functions 68, 0, 23; mobs 19, 20, 0; structures 0, 90, 0; words 45 and geo models 51 all go.
The ten most common reasons (mc-26.3, per element):

1. A structure's blocks go through the measured table and its entities are left out (90, with changes).
2. A block that weathers is left out as D6 says (64).
3. Advancements are Java-only (58).
4. Game areas are Java-only (49).
5. An item tag goes only as a recipe ingredient (45, with changes).
6. World setups are Java-only (41).
7. A function tag other than `#minecraft:tick` has no twin (39).
8. Games are Java-only (38).
9. Villager trades and kits are Java-only (30 each).
10. Teams are Java-only (29); then worldgen features (26), placed features (25), and blocks with a container, machine,
    redstone or display part (25).

Functions left out: 10 for NBT or components in a line, 7 for an `execute` part, 5 for a root without a Bedrock form,
1 for a macro. The classifier matches command roots and a few shapes, not full syntax, so its function and recipe
counts are upper bounds. With weathering blocks going with changes and `survives_explosion` dropped, 25 fewer elements
would be left out; no entry's verdict changes, since those entries hold other Java-only parts.

### BQ19 Sizes and the facts' packed size

From an empty `app/out` at the branch point (`pnpm --filter @msm/app build`, then `dist:dir` for the archive):

| Measure | Bytes | Stop line | Room |
|---|---|---|---|
| First paint | 5,631,593 | 5,767,168 | 135,575 |
| Renderer | 22,437,889 | 22,858,956 | 421,067 |
| `app.asar` | 34,317,026 | 34,603,008 | 285,982 |
| Main output (reported only) | 11,670,411 | | |

Since ADR 0155's figures (renderer 22,271,869, `app.asar` 34,089,628) the other plans have spent about 166 KB and
227 KB of their shares (490 KB and 350 KB); if the rest is spent, this plan's room is about 97 KB and 163 KB, as the ADR
reckoned. The add-on facts: a catalogue of every component, goal and spawn condition name, the 29 languages and a
95-row command table is 15,625 bytes as compact JSON (4,237 gzipped) a target; the covered subset with parameter maps
and the command rewrites is likely 10 to 20 KB a target. The item tables: Java items whose Bedrock name differs are
97 of 1,658 (26.3) and 121 of 1,686 (26.4) by name, so a table of exceptions packed like the block tables (17,828
source bytes a target) is likely 3 to 6 KB. Both targets: about 25 to 50 KB in `app.asar` (the facts are bundled per
target), against D17's 15 KB.

### BQ20 Names of Bedrock's own content the covered parts need

| Table | Library uses | Answered now |
|---|---|---|
| Vanilla items in recipes | 65 distinct, 321 uses | 65 of 65 have a Bedrock item of the same name in `@minecraft/vanilla-data` 1.26.60 (the measured table of D7 decides) |
| Block sound groups (`blocks.json` `sound`) | 10 Java sound types on 287 blocks | **Not measured**: Bedrock's sound group names are in `bedrock-samples`' `blocks.json`; Microsoft's pages name `stone` only |
| Mob geometry names | 0 (every library mob has its own geo model) | Not needed for the library |
| Render controllers and materials | 39 mobs | `controller.render.default`, `entity`, `entity_alphatest`, `entity_alphablend` (documented) |
| Minecraft's pictures named by project blocks and items | 13 pictures, 16 uses | **Not measured**: Bedrock's picture names for Minecraft's blocks are short names in `bedrock-samples`' texture lists |
| Biomes for spawn rules | 4 vanilla names, 7 tags | 4 of 4 names; the tags not measured |

### BQ21 Names that differ between 1.26.60 and 1.26.70

Measured on `@minecraft/vanilla-data` (not `bedrock-samples`, see Sources): 1.26.70 adds 28 blocks and 24 items and
removes one block (`minecraft:disc_press`, not a Java name). For **mc-26.3, none** of the Java names MSM's covered
parts can name (items, blocks, entities, biomes, effects, enchantments) changes between the two. For **mc-26.4**, 23
blocks and 24 items exist by the same name **only in 1.26.70**: the brittle ice, calcite, packed ice brick, polished
calcite and snow brick sets, `chiseled_packed_ice`, `chiseled_soulshale` and the item `music_disc_flurry` (the names
are in `counts.json`). They are 23 of the 25 blocks ADR 0146 stands in for on 26.4; `ice_crystal` and `icicle` are in
neither. No Java name disappears.

## What it changes in ADR 0155

- **D3** stands: 1.26.60 for both targets. Amend: (a) on mc-26.4, a reference to one of the 23 blocks and 24 items is
  left out with "Bedrock 26.60 has no <thing> called <name>" (never stood in for silently), and the facts list them, so
  moving the pin to 1.26.70 adds them without other change; (b) block and item files declare at least **1.26.0**
  (full-block geometry turned as Java's, the v1.26.0 item schema); the facts give the version, the paired one or the
  highest the facts brief confirms.
- **D5**: add `@minecraft/vanilla-data` (MIT) as the first source for Bedrock's identifiers by release, ahead of
  `bedrock-samples`; the formulas of BQ5 (hardness and blast resistance pass through, friction is one minus Java's, light
  and fire numbers pass through); languages: 29 codes, `no_no` to `nb_NO` by hand; loot: `survives_explosion` and
  `apply_bonus` named as having no twin, with a decision needed (next point).
- **D6**: two questions for the user's vetoable defaults. (1) Weathering blocks: D6 leaves out 64 library blocks that
  age; each stage could go as a plain block with the ageing left out and named. (2) Loot: dropping a
  `survives_explosion` condition rather than the pool would keep 1 more of 9 tables; the others also need Fortune, which
  Bedrock's documented functions lack. Jukebox songs have a Bedrock item component (`minecraft:record`); D6 leaves them
  out, which can stay a reserve.
- **D9**: the behaviour pack depends on the resource pack, not both ways (Microsoft's examples); `product_type`
  `"addon"` is documented and optional; the icon's size is the user's check.
- **D10**: allowed characters lower case letters, digits and underscores; `/` becomes `_`; `minecon` kept reserved
  though not found.
- **D11**: the 30-pixel geometry limit with one pixel inside the base block; slabs by `placement_position` and
  `vertical_half`, logs by `block_face`, facing blocks by `placement_direction`; geometry and material instances always
  together.
- **D13**: no load list on Bedrock (confirmed); 47 of 94 Java roots and 94 of 154 MSM forms have a Bedrock root of the
  same name; a classifier at that level leaves out 23 of 91 library functions.
- **D14**: vendor **`@minecraft/bedrock-schemas`** (MIT, by Bedrock release, from npm) instead of Blockception's; MSM
  writes its own schemas only for shaped, shapeless and furnace recipes, `sounds.json` and `.lang` (from Microsoft's
  pages, credited). The pin is the npm version and its tarball's integrity hash. The library floor at first: 33 entries
  (10 starters, 23 examples) with nothing changed and nothing left out, 86 with nothing left out, on both targets.
- **D17**: the facts and item tables are likely 25 to 50 KB of `app.asar`, not 15 KB; the room is there (about
  163 KB if the other plans spend in full), so the share should be raised to 50 KB at the fold.

## Not measured, and what a later check needs

- Everything from `bedrock-samples` (BQ1's counts by file type and format version, BQ20's block sound groups and
  picture names, biome tags, sound categories): a shallow clone of `v1.26.60.5` and `v1.26.70.3` in a scratch folder in
  a session whose rules allow it.
- Blockception's licence and schema counts (BQ17): the same; now optional, since `@minecraft/bedrock-schemas` covers
  more under MIT.
- The `.mcaddon` layout, the icon's size, whether the `.mcstructure` writer's files and MSM's geo models load
  (BQ4, BQ8, BQ16): a Bedrock on Windows, the user's check list (ADR 0155 D14).
