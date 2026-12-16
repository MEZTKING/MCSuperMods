# The 1.21.11 formats

ADR 0158 A5, B1377. The 26.x formats 1.21.11 reads differently, converted in one place so the
plugins stay version-free. `convertLowered` (the target's hook, plugin API 1.54.0) takes lowered
files in the current formats, their paths already as 1.21.11 names them (`folders.dataRenamed`,
applied first by `@msm/core`'s lowering driver), and gives them in 1.21.11's formats with a problem
for every part left out. `convertRaised` is the inverse for the formats with an up converter
(B1381's move up). A file already in 1.21.11's shape comes back unchanged.

The shapes come from the pinned vanilla-mcdoc builds (`since` and `until` 26.1 to 26.3 in the
vendored `symbols.json`), never from Mojang's files. Missing folders (`trade_set`, `world_clock`
and the other twelve) are refused by folder, not here (B1394).

Every part left out is one of two problems, worded in `index.ts`:

- **Dropped** (`older-target.dropped`, a warning): "*What* is not on this older version of
  Minecraft (1.21.11), so it is left out." The rest of the file comes.
- **Refused** (`older-target.refused`, an error): "*What* is not on this older version of
  Minecraft (1.21.11), so this part cannot come and is left out of the mod." The file does not
  come.

| Format | Folder or file | Down (26.x to 1.21.11) | Up | Class |
|---|---|---|---|---|
| Loot functions | `loot_table`, `item_modifier`, `msm` loot additions | `type` to `function`, `condition` to `conditions` (a list), number providers by name | yes | converted |
| Loot entries and pools | `loot_table`, `msm` loot additions | `modifier` to `functions`; an item tag entry as `name` and `expand` | yes | converted |
| Predicates and conditions | `predicate`, inside loot, advancements and enchantments | `type` to `condition`; a string to `reference`; a list to `all_of`; `match_block` to `block_state_property`; `int_value_check` to `value_check` | yes | converted |
| Entity predicates | the same | the sub-predicate map to the fixed fields (`type_specific` by `type`, one tag as `#tag`) | yes | converted |
| Number providers | the same | the shared kinds by name | yes | converted |
| Advancement triggers | `advancement` | `blocks`, `recipes`, `loot_tables` to the singular fields; entity fields as predicates; a damage test's kind test and its `source_entity` and `direct_entity` in 1.21.11's fields (B1398's spike, B1377c); `rewards.loot` as a list | yes | converted |
| Configured features | `worldgen/configured_feature` | settings flattened beside `type` into `config`; block states as `Name` and `Properties`; block choosers' kinds by their older names; a tree's `below_trunk_provider` to `dirt_provider` (vanilla's soil chooser by id to dirt with `force_dirt` off) | yes | converted |
| Placed features | `worldgen/placed_feature` | `offset` to `random_offset`; `random_chance` to `rarity_filter` | yes | converted |
| Noises | `worldgen/noise` | `base_octave`, `octave_count` and `amplitude_modifiers` to `firstOctave` and `amplitudes` | yes | converted (a newer scaling dropped) |
| Density functions | `worldgen/density_function`, inline | `input`, `left`, `right` to `argument`, `argument1`, `argument2`; `cache` to `cache_once`; `reciprocal` to `invert`; `gradient` to `y_clamped_gradient`; noise with shifts to `shifted_noise` | yes | converted |
| Noise settings | `worldgen/noise_settings`, inline in dimensions | `aquifers` to `aquifers_enabled`; no ore veins; `material_rule` to `surface_rule`; `chunk_surface_level` to `preliminary_surface_level`; the noise size from the cell sizes; no `default_block` (26.4) as stone (B1377c) | no | converted |
| Biomes | `worldgen/biome` | the mob spawns attribute to `spawners` and `spawn_costs`, a group size to `minCount` and `maxCount` | no | converted |
| Processor lists, pools | `worldgen/processor_list`, `worldgen/template_pool` | block states as `Name` and `Properties` | yes | converted |
| Trim materials | `trim_material` | `palette_id` `minecraft:trim/<name>` to `asset_name` `<name>` | yes | converted |
| Enchantments | `enchantment` | effect requirements as conditions; a `replace_block` or `replace_disk` effect's block chooser by its older name, its block state as `Name` and `Properties` (B1377c) | no | converted |
| Recipes | `recipe` | special recipes to `type` and `category`; `recipe_unlocked` | no | converted |
| Inline data in commands | `function` (`.mcfunction`, any layer; `functions.ts`, B1377b) | an inline predicate (`execute if\|unless predicate {…}`), an inline item modifier (`item modify … {…}`), a block display's `block_state` and an item stack's components (`give … <item>[…]`, `item replace … with <item>[…]`, B1377c) by the converters of their formats; a line already in 1.21.11's shape, a macro line and a comment as they are | no | converted (each format's drops and refusals as its own; a refusal keeps the function out) |
| Mob look pictures | `cat_variant`, `chicken_variant`, `cow_variant`, `frog_variant`, `pig_variant`, `wolf_variant` | the pictures 26.x renamed (`entity/cat/cat_tabby` to `entity/cat/tabby`), by `textures.ts` from `mc-26.3`'s change set (B1396) | yes | converted |
| Item components | every file with components | `attack_animation` to `swing_animation`; a single tag where 1.21.11 takes one; item stacks by `id`; pot decorations as a list | no | converted |
| Item components 26.x added | the same | the extra trade cost, block change, brewing fuel, cat, chicken, cow and pig sounds, compost chance, burn time, cushion colour, dye colour, arm swing, how well a mob sees the wearer, pottery pattern, sign words, what a sulfur cube holds, wax | no | dropped |
| Recipe notification | `recipe` | `show_notification` off on a recipe other than a shaped one | no | dropped |
| Noise scaling, aquifer parts, debug functions, 3D surface noise | `worldgen/noise`, `worldgen/noise_settings` | | no | dropped |
| Dimension types | `dimension_type` | `has_ender_dragon_fight`, `default_clock`, a bed's `destroy_on_use`, environment attributes 26.x added | no | dropped |
| Mob looks and sounds | `*_variant`, `wolf_sound_variant` | baby looks; a puppy's sounds; a wolf's step sound | no | dropped |
| Timelines, time checks | `timeline`, predicates | the clock; `time_markers` | no | dropped |
| Item model definitions | `assets/<ns>/items/` | `transformation` | no | dropped |
| Texture metadata | `*.png.mcmeta`, lowered, or the project's own read as bytes with their schema (the export, B1377c; a kept file stays byte for byte) | `palette` | no | dropped |
| Loot details | `loot_table`, `item_modifier` | an enchanted book's extra trade cost; a score or storage number's fallback | no | dropped |
| Brewing recipes | `recipe` | brewing as data | | refused |
| Recipes 1.21.11 cannot hold | `recipe` | a cooking recipe giving more than one item; a transmute recipe with more than one material or keeping the input | | refused |
| Placements | `worldgen/placed_feature` | `cuboid`, `randomly_selected`; a chance that is not one in a whole number; different east and south offsets; the int provider `trapezoid` | | refused |
| Item components in commands | `function` | a component list the reader cannot read (a macro's `$(name)`) that names a component 1.21.11 lacks or reads differently | | refused |
| Features | `worldgen/configured_feature` | the feature kinds 26.x added; a sculk patch in the newer settings; a block chooser given by its id or of a kind 1.21.11 lacks; heights from the sea level | | refused |
| Carvers | `worldgen/configured_carver` | a 26.x cave or canyon carver (count, thickness and room size; 1.21.11 needs `yScale` and `lava_level`) | | refused |
| Surface rules | `worldgen/noise_settings` | a rule or condition given by its id; ore veins by a rule | | refused |
| Density functions | `worldgen/density_function` | the kinds 26.x added; a slope along another axis or repeating | | refused |
| Number providers | loot and predicates | `sum` and the other kinds 26.x added | | refused |
| Conditions | predicates | `float_value_check`, `environment_attribute_check`; entity tests on lists of kinds or tags; block tests on several blocks; brewed potion tests on effects; damage tests on kinds | | refused |
| Loot | `loot_table`, `item_modifier` | entries of lists of items or several tables; random dyes or potions; a container's loot table by an item change; explorer maps to one structure; a horn from a list; slot sources by id | | refused |
| Trim materials | `trim_material` | a palette of the mod's own | | refused |
| Test environments | `test_environment` | `difficulty` and the other kinds 26.x added | | refused |
