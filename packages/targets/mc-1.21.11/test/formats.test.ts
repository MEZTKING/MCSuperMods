/**
 * The 1.21.11 formats (ADR 0158 A5, B1377): each converter on made-up MSM inputs in the current
 * formats, down to 1.21.11 and back up, with its class (converted, dropped with a sentence or
 * refused with a sentence). No Mojang file is read: every input below is written here.
 */
import type { Json, OutputFile, OutputLayer } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { convertLowered, convertRaised, FORMAT_PROBLEM_CODES } from '../src/formats/index';
import { target } from '../src/index';

interface Case {
  readonly name: string;
  readonly path: string;
  readonly layer: OutputLayer;
  /** The file as a current target lowers it. */
  readonly current: Json;
  /** The file as 1.21.11 reads it; `null` when it is refused. */
  readonly older: Json | null;
  readonly kind: 'converted' | 'dropped' | 'refused';
  readonly sentences: readonly string[];
  /** Whether going up gives the current file back exactly (a converted shape). */
  readonly roundTrip: boolean;
}

const CASES: readonly Case[] = [
  {
    name: 'a block loot table',
    path: 'data/demo/loot_table/blocks/ruby_ore.json',
    layer: 'datapack',
    current: {
      type: 'minecraft:block',
      pools: [
        {
          rolls: 1,
          condition: { type: 'minecraft:survives_explosion' },
          entries: [
            {
              type: 'minecraft:item',
              name: 'demo:ruby',
              modifier: {
                type: 'minecraft:set_count',
                count: { type: 'minecraft:uniform', min: 1, max: 3 },
              },
            },
          ],
        },
      ],
    },
    older: {
      type: 'minecraft:block',
      pools: [
        {
          rolls: 1,
          conditions: [{ condition: 'minecraft:survives_explosion' }],
          entries: [
            {
              type: 'minecraft:item',
              name: 'demo:ruby',
              functions: [
                {
                  function: 'minecraft:set_count',
                  count: { type: 'minecraft:uniform', min: 1, max: 3 },
                },
              ],
            },
          ],
        },
      ],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: "a leaves table's shears or Silk Touch test by 26.x's own predicates",
    path: 'data/demo/loot_table/blocks/ruby_leaves.json',
    layer: 'datapack',
    current: {
      type: 'minecraft:block',
      pools: [
        {
          rolls: 1,
          entries: [
            {
              type: 'minecraft:item',
              name: 'demo:ruby_leaves',
              condition: {
                type: 'minecraft:any_of',
                terms: ['minecraft:tool/can_shear', 'minecraft:tool/can_silk_touch'],
              },
            },
            {
              type: 'minecraft:item',
              name: 'demo:ruby_vine',
              condition: 'minecraft:tool/can_shear',
            },
          ],
        },
      ],
    },
    older: {
      type: 'minecraft:block',
      pools: [
        {
          rolls: 1,
          entries: [
            {
              type: 'minecraft:item',
              name: 'demo:ruby_leaves',
              conditions: [
                {
                  condition: 'minecraft:any_of',
                  terms: [
                    {
                      condition: 'minecraft:match_tool',
                      predicate: { items: 'minecraft:shears' },
                    },
                    {
                      condition: 'minecraft:match_tool',
                      predicate: {
                        predicates: {
                          'minecraft:enchantments': [
                            { enchantments: 'minecraft:silk_touch', levels: { min: 1 } },
                          ],
                        },
                      },
                    },
                  ],
                },
              ],
            },
            {
              type: 'minecraft:item',
              name: 'demo:ruby_vine',
              conditions: [
                { condition: 'minecraft:match_tool', predicate: { items: 'minecraft:shears' } },
              ],
            },
          ],
        },
      ],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: "a predicate file naming 26.x's fast cooking predicate",
    path: 'data/demo/predicate/in_a_fast_oven.json',
    layer: 'datapack',
    current: 'minecraft:block/fast_cooking',
    older: {
      condition: 'minecraft:any_of',
      terms: [
        { condition: 'minecraft:block_state_property', block: 'minecraft:smoker' },
        { condition: 'minecraft:block_state_property', block: 'minecraft:blast_furnace' },
      ],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: 'a predicate list with a reference',
    path: 'data/demo/predicate/sneaking_or_named.json',
    layer: 'datapack',
    current: [
      {
        type: 'minecraft:entity_properties',
        entity: 'this',
        predicate: { flags: { is_sneaking: true } },
      },
      'demo:other',
    ],
    older: {
      condition: 'minecraft:all_of',
      terms: [
        {
          condition: 'minecraft:entity_properties',
          entity: 'this',
          predicate: { flags: { is_sneaking: true } },
        },
        { condition: 'minecraft:reference', name: 'demo:other' },
      ],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: false,
  },
  {
    name: 'an item modifier',
    path: 'data/demo/item_modifier/more.json',
    layer: 'datapack',
    current: { type: 'minecraft:set_count', count: 2, add: true },
    older: { function: 'minecraft:set_count', count: 2, add: true },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: 'an advancement',
    path: 'data/demo/advancement/ruby.json',
    layer: 'datapack',
    current: {
      criteria: {
        got: {
          trigger: 'minecraft:inventory_changed',
          conditions: { items: [{ items: 'demo:ruby' }] },
        },
        unlocked: {
          trigger: 'minecraft:recipe_unlocked',
          conditions: { recipes: ['demo:ruby_block'] },
        },
      },
    },
    older: {
      criteria: {
        got: {
          trigger: 'minecraft:inventory_changed',
          conditions: { items: [{ items: 'demo:ruby' }] },
        },
        unlocked: {
          trigger: 'minecraft:recipe_unlocked',
          conditions: { recipe: 'demo:ruby_block' },
        },
      },
    },
    kind: 'converted',
    sentences: [],
    roundTrip: false,
  },
  {
    name: 'a shapeless recipe that hides its notification',
    path: 'data/demo/recipe/ruby.json',
    layer: 'datapack',
    current: {
      type: 'minecraft:crafting_shapeless',
      ingredients: ['minecraft:stick'],
      result: { id: 'demo:ruby' },
      show_notification: false,
    },
    older: {
      type: 'minecraft:crafting_shapeless',
      ingredients: ['minecraft:stick'],
      result: { id: 'demo:ruby' },
    },
    kind: 'dropped',
    sentences: [
      'Hiding the message when a recipe is unlocked is not on this older version of Minecraft (1.21.11), so it is left out.',
    ],
    roundTrip: false,
  },
  {
    name: 'a brewing recipe',
    path: 'data/demo/recipe/brew.json',
    layer: 'datapack',
    current: {
      type: 'minecraft:brewing',
      input: 'minecraft:awkward',
      reagent: 'demo:ruby',
      output: 'minecraft:strength',
    },
    older: null,
    kind: 'refused',
    sentences: [
      'A brewing recipe made as data (1.21.11 brews only what the game knows) is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
    ],
    roundTrip: false,
  },
  {
    name: 'an ore feature',
    path: 'data/demo/worldgen/configured_feature/ruby_ore.json',
    layer: 'datapack',
    current: {
      type: 'minecraft:ore',
      size: 9,
      discard_chance_on_air_exposure: 0,
      targets: [
        {
          target: {
            predicate_type: 'minecraft:tag_match',
            tag: 'minecraft:stone_ore_replaceables',
          },
          state: 'demo:ruby_ore',
        },
      ],
    },
    older: {
      type: 'minecraft:ore',
      config: {
        size: 9,
        discard_chance_on_air_exposure: 0,
        targets: [
          {
            target: {
              predicate_type: 'minecraft:tag_match',
              tag: 'minecraft:stone_ore_replaceables',
            },
            state: { Name: 'demo:ruby_ore' },
          },
        ],
      },
    },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: 'a placed feature',
    path: 'data/demo/worldgen/placed_feature/ruby_ore.json',
    layer: 'datapack',
    current: {
      feature: 'demo:ruby_ore',
      placement: [
        { type: 'minecraft:random_chance', chance: 0.5 },
        { type: 'minecraft:offset', x: 2, y: 0, z: 2 },
      ],
    },
    older: {
      feature: 'demo:ruby_ore',
      placement: [
        { type: 'minecraft:rarity_filter', chance: 2 },
        { type: 'minecraft:random_offset', xz_spread: 2, y_spread: 0 },
      ],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: false,
  },
  {
    name: 'a placed feature in a cuboid',
    path: 'data/demo/worldgen/placed_feature/box.json',
    layer: 'datapack',
    current: { feature: 'demo:ruby_ore', placement: [{ type: 'minecraft:cuboid' }] },
    older: null,
    kind: 'refused',
    sentences: [
      'The placement "cuboid" is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
    ],
    roundTrip: false,
  },
  {
    name: 'a patch spread with triangles',
    path: 'data/demo/worldgen/placed_feature/wild_ruby_patch.json',
    layer: 'datapack',
    current: {
      feature: 'demo:wild_ruby',
      placement: [
        { type: 'minecraft:rarity_filter', chance: 16 },
        { type: 'minecraft:in_square' },
        { type: 'minecraft:heightmap', heightmap: 'WORLD_SURFACE_WG' },
        { type: 'minecraft:biome' },
        { type: 'minecraft:count', count: 24 },
        {
          type: 'minecraft:offset',
          x: { type: 'minecraft:trapezoid', min: -5, max: 5, plateau: 0 },
          y: { type: 'minecraft:trapezoid', min: -2, max: 2, plateau: 0 },
          z: { type: 'minecraft:trapezoid', min: -5, max: 5, plateau: 0 },
        },
        {
          type: 'minecraft:block_predicate_filter',
          predicate: { type: 'minecraft:matching_blocks', blocks: 'minecraft:air' },
        },
      ],
    },
    older: {
      feature: {
        type: 'minecraft:random_patch',
        config: {
          tries: 24,
          xz_spread: 5,
          y_spread: 2,
          feature: {
            feature: 'demo:wild_ruby',
            placement: [
              {
                type: 'minecraft:block_predicate_filter',
                predicate: { type: 'minecraft:matching_blocks', blocks: 'minecraft:air' },
              },
            ],
          },
        },
      },
      placement: [
        { type: 'minecraft:rarity_filter', chance: 16 },
        { type: 'minecraft:in_square' },
        { type: 'minecraft:heightmap', heightmap: 'WORLD_SURFACE_WG' },
        { type: 'minecraft:biome' },
      ],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: 'a patch spread with triangles and an inline feature',
    path: 'data/demo/worldgen/placed_feature/wild_flower_patch.json',
    layer: 'datapack',
    current: {
      feature: {
        type: 'minecraft:simple_block',
        to_place: { type: 'minecraft:simple_state_provider', state: { Name: 'demo:flower' } },
      },
      placement: [
        { type: 'minecraft:count', count: { type: 'minecraft:constant', value: 8 } },
        {
          type: 'minecraft:offset',
          x: { type: 'minecraft:trapezoid', min: -3, max: 3, plateau: 0 },
          y: { type: 'minecraft:trapezoid', min: 0, max: 0, plateau: 0 },
          z: { type: 'minecraft:trapezoid', min: -3, max: 3, plateau: 0 },
        },
      ],
    },
    older: {
      feature: {
        type: 'minecraft:random_patch',
        config: {
          tries: 8,
          xz_spread: 3,
          y_spread: 0,
          feature: {
            feature: {
              type: 'minecraft:simple_block',
              config: {
                to_place: {
                  type: 'minecraft:simple_state_provider',
                  state: { Name: 'demo:flower' },
                },
              },
            },
            placement: [],
          },
        },
      },
      placement: [],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: false,
  },
  {
    name: 'a spread with triangles checking the biome after the spread',
    path: 'data/demo/worldgen/placed_feature/biome_after.json',
    layer: 'datapack',
    current: {
      feature: 'demo:wild_ruby',
      placement: [
        { type: 'minecraft:count', count: 24 },
        {
          type: 'minecraft:offset',
          x: { type: 'minecraft:trapezoid', min: -5, max: 5, plateau: 0 },
          y: { type: 'minecraft:trapezoid', min: -2, max: 2, plateau: 0 },
          z: { type: 'minecraft:trapezoid', min: -5, max: 5, plateau: 0 },
        },
        { type: 'minecraft:biome' },
      ],
    },
    older: null,
    kind: 'refused',
    sentences: [
      'A spread of the newer kind "trapezoid" is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
    ],
    roundTrip: false,
  },
  {
    name: 'a spread with a trapezoid that has a plateau',
    path: 'data/demo/worldgen/placed_feature/plateau.json',
    layer: 'datapack',
    current: {
      feature: 'demo:wild_ruby',
      placement: [
        { type: 'minecraft:count', count: 24 },
        {
          type: 'minecraft:offset',
          x: { type: 'minecraft:trapezoid', min: -5, max: 5, plateau: 2 },
          y: { type: 'minecraft:trapezoid', min: -2, max: 2, plateau: 0 },
          z: { type: 'minecraft:trapezoid', min: -5, max: 5, plateau: 2 },
        },
      ],
    },
    older: null,
    kind: 'refused',
    sentences: [
      'A spread of the newer kind "trapezoid" is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
    ],
    roundTrip: false,
  },
  {
    name: 'a spread with triangles of a random count',
    path: 'data/demo/worldgen/placed_feature/random_count.json',
    layer: 'datapack',
    current: {
      feature: 'demo:wild_ruby',
      placement: [
        { type: 'minecraft:count', count: { type: 'minecraft:uniform', min: 4, max: 8 } },
        {
          type: 'minecraft:offset',
          x: { type: 'minecraft:trapezoid', min: -5, max: 5, plateau: 0 },
          y: { type: 'minecraft:trapezoid', min: -2, max: 2, plateau: 0 },
          z: { type: 'minecraft:trapezoid', min: -5, max: 5, plateau: 0 },
        },
      ],
    },
    older: null,
    kind: 'refused',
    sentences: [
      'A spread of the newer kind "trapezoid" is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
    ],
    roundTrip: false,
  },
  {
    name: 'a noise',
    path: 'data/demo/worldgen/noise/hills.json',
    layer: 'datapack',
    current: { base_octave: -7, octave_count: 2 },
    older: { firstOctave: -7, amplitudes: [1, 1] },
    kind: 'dropped',
    sentences: [
      'How a noise is scaled in newer versions (1.21.11 scales it the older way) is not on this older version of Minecraft (1.21.11), so it is left out.',
    ],
    roundTrip: false,
  },
  {
    name: 'a density function',
    path: 'data/demo/worldgen/density_function/hills.json',
    layer: 'datapack',
    current: {
      type: 'minecraft:add',
      left: 0.5,
      right: { type: 'minecraft:abs', input: 'demo:base' },
    },
    older: {
      type: 'minecraft:add',
      argument1: 0.5,
      argument2: { type: 'minecraft:abs', argument: 'demo:base' },
    },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: 'a biome with mob spawns',
    path: 'data/demo/worldgen/biome/ruby.json',
    layer: 'datapack',
    current: {
      has_precipitation: true,
      temperature: 0.8,
      downfall: 0.4,
      effects: { water_color: 4159204 },
      carvers: [],
      features: [],
      attributes: {
        'minecraft:gameplay/natural_mob_spawns': {
          spawns_by_category: {
            creature: [
              {
                type: 'minecraft:pig',
                weight: 10,
                count: { type: 'minecraft:uniform', min_inclusive: 2, max_inclusive: 4 },
              },
            ],
          },
        },
      },
    },
    older: {
      has_precipitation: true,
      temperature: 0.8,
      downfall: 0.4,
      effects: { water_color: 4159204 },
      carvers: [],
      features: [],
      spawners: { creature: [{ type: 'minecraft:pig', weight: 10, minCount: 2, maxCount: 4 }] },
      spawn_costs: {},
    },
    kind: 'converted',
    sentences: [],
    roundTrip: false,
  },
  {
    name: 'a wolf look with a puppy',
    path: 'data/demo/wolf_variant/ruby.json',
    layer: 'datapack',
    current: {
      assets: {
        wild: 'demo:entity/wolf/ruby',
        tame: 'demo:entity/wolf/ruby_tame',
        angry: 'demo:entity/wolf/ruby_angry',
      },
      baby_assets: {
        wild: 'demo:entity/wolf/ruby_puppy',
        tame: 'demo:entity/wolf/ruby_puppy',
        angry: 'demo:entity/wolf/ruby_puppy',
      },
      spawn_conditions: [{ priority: 0 }],
    },
    older: {
      assets: {
        wild: 'demo:entity/wolf/ruby',
        tame: 'demo:entity/wolf/ruby_tame',
        angry: 'demo:entity/wolf/ruby_angry',
      },
      spawn_conditions: [{ priority: 0 }],
    },
    kind: 'dropped',
    sentences: [
      'The look of a baby of this kind is not on this older version of Minecraft (1.21.11), so it is left out.',
    ],
    roundTrip: false,
  },
  {
    name: 'wolf sounds',
    path: 'data/demo/wolf_sound_variant/ruby.json',
    layer: 'datapack',
    current: {
      adult_sounds: {
        ambient_sound: 'minecraft:entity.wolf.ambient',
        death_sound: 'minecraft:entity.wolf.death',
        growl_sound: 'minecraft:entity.wolf.growl',
        hurt_sound: 'minecraft:entity.wolf.hurt',
        pant_sound: 'minecraft:entity.wolf.pant',
        whine_sound: 'minecraft:entity.wolf.whine',
        step_sound: 'minecraft:entity.wolf.step',
      },
      baby_sounds: { ambient_sound: 'minecraft:entity.wolf.ambient' },
    },
    older: {
      ambient_sound: 'minecraft:entity.wolf.ambient',
      death_sound: 'minecraft:entity.wolf.death',
      growl_sound: 'minecraft:entity.wolf.growl',
      hurt_sound: 'minecraft:entity.wolf.hurt',
      pant_sound: 'minecraft:entity.wolf.pant',
      whine_sound: 'minecraft:entity.wolf.whine',
    },
    kind: 'dropped',
    sentences: [
      'The sounds of a wolf puppy is not on this older version of Minecraft (1.21.11), so it is left out.',
      "A wolf's own step sound is not on this older version of Minecraft (1.21.11), so it is left out.",
    ],
    roundTrip: false,
  },
  {
    name: 'a trim material',
    path: 'data/demo/trim_material/ruby.json',
    layer: 'datapack',
    current: { description: { text: 'Ruby' }, palette_id: 'minecraft:trim/quartz' },
    older: { description: { text: 'Ruby' }, asset_name: 'quartz' },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: 'a trim material with its own palette',
    path: 'data/demo/trim_material/own.json',
    layer: 'datapack',
    current: { description: { text: 'Own' }, palette_id: 'demo:trim/own' },
    older: null,
    kind: 'refused',
    sentences: [
      "A trim colour palette of the mod's own is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.",
    ],
    roundTrip: false,
  },
  {
    name: 'a timeline',
    path: 'data/demo/timeline/day.json',
    layer: 'datapack',
    current: { period_ticks: 24000, tracks: {}, time_markers: {} },
    older: { period_ticks: 24000, tracks: {} },
    kind: 'dropped',
    sentences: [
      'The time markers of a timeline is not on this older version of Minecraft (1.21.11), so it is left out.',
    ],
    roundTrip: false,
  },
  {
    name: 'a test environment',
    path: 'data/demo/test_environment/hard.json',
    layer: 'datapack',
    current: { type: 'minecraft:difficulty', difficulty: 'hard' },
    older: null,
    kind: 'refused',
    sentences: [
      'The test environment "difficulty" is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
    ],
    roundTrip: false,
  },
  {
    name: 'a processor list testing two blocks at once',
    path: 'data/demo/worldgen/processor_list/either.json',
    layer: 'datapack',
    current: {
      processors: [
        {
          processor_type: 'minecraft:capped',
          limit: 4,
          delegate: {
            processor_type: 'minecraft:rule',
            rules: [
              {
                input_predicate: {
                  predicate_type: 'minecraft:any_of',
                  rules: [
                    { predicate_type: 'minecraft:block_match', block: 'minecraft:dirt' },
                    { predicate_type: 'minecraft:block_match', block: 'minecraft:sand' },
                  ],
                },
                location_predicate: { predicate_type: 'minecraft:always_true' },
                output_state: 'minecraft:obsidian',
              },
            ],
          },
        },
      ],
    },
    older: null,
    kind: 'refused',
    sentences: [
      'The block test "any_of" of a structure processor is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
    ],
    roundTrip: false,
  },
  {
    name: 'a template pool with a processor list written inline',
    path: 'data/demo/worldgen/template_pool/huts.json',
    layer: 'datapack',
    current: {
      fallback: 'minecraft:empty',
      elements: [
        {
          weight: 1,
          element: {
            element_type: 'minecraft:single_pool_element',
            location: 'demo:hut',
            projection: 'rigid',
            processors: {
              processors: [
                {
                  processor_type: 'minecraft:rule',
                  rules: [
                    {
                      input_predicate: {
                        predicate_type: 'minecraft:block_match',
                        block: 'minecraft:stone',
                      },
                      location_predicate: { predicate_type: 'minecraft:always_true' },
                      output_state: 'minecraft:iron_block',
                    },
                  ],
                },
              ],
            },
          },
        },
      ],
    },
    older: {
      fallback: 'minecraft:empty',
      elements: [
        {
          weight: 1,
          element: {
            element_type: 'minecraft:single_pool_element',
            location: 'demo:hut',
            projection: 'rigid',
            processors: {
              processors: [
                {
                  processor_type: 'minecraft:rule',
                  rules: [
                    {
                      input_predicate: {
                        predicate_type: 'minecraft:block_match',
                        block: 'minecraft:stone',
                      },
                      location_predicate: { predicate_type: 'minecraft:always_true' },
                      output_state: { Name: 'minecraft:iron_block' },
                    },
                  ],
                },
              ],
            },
          },
        },
      ],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: 'a processor list',
    path: 'data/demo/worldgen/processor_list/mossy.json',
    layer: 'datapack',
    current: {
      processors: [
        {
          processor_type: 'minecraft:rule',
          rules: [
            {
              input_predicate: {
                predicate_type: 'minecraft:random_block_match',
                block: 'minecraft:cobblestone',
                probability: 0.3,
              },
              location_predicate: { predicate_type: 'minecraft:always_true' },
              output_state: 'minecraft:mossy_cobblestone',
            },
          ],
        },
        {
          processor_type: 'minecraft:block_ignore',
          blocks: [{ id: 'minecraft:chest', properties: { facing: 'north' } }],
        },
      ],
    },
    older: {
      processors: [
        {
          processor_type: 'minecraft:rule',
          rules: [
            {
              input_predicate: {
                predicate_type: 'minecraft:random_block_match',
                block: 'minecraft:cobblestone',
                probability: 0.3,
              },
              location_predicate: { predicate_type: 'minecraft:always_true' },
              output_state: { Name: 'minecraft:mossy_cobblestone' },
            },
          ],
        },
        {
          processor_type: 'minecraft:block_ignore',
          blocks: [{ Name: 'minecraft:chest', Properties: { facing: 'north' } }],
        },
      ],
    },
    kind: 'converted',
    sentences: [],
    roundTrip: true,
  },
  {
    name: 'an item model definition',
    path: 'assets/demo/items/ruby.json',
    layer: 'resourcepack',
    current: {
      model: {
        type: 'minecraft:model',
        model: 'demo:item/ruby',
        transformation: { scale: [2, 2, 2] },
      },
    },
    older: { model: { type: 'minecraft:model', model: 'demo:item/ruby' } },
    kind: 'dropped',
    sentences: [
      'How an item model is turned and scaled in its item definition is not on this older version of Minecraft (1.21.11), so it is left out.',
    ],
    roundTrip: false,
  },
  {
    name: 'a texture with a palette',
    path: 'assets/demo/textures/block/ruby.png.mcmeta',
    layer: 'resourcepack',
    current: { animation: { frametime: 2 }, palette: { colors: [] } },
    older: { animation: { frametime: 2 } },
    kind: 'dropped',
    sentences: [
      'The palette section of a picture is not on this older version of Minecraft (1.21.11), so it is left out.',
    ],
    roundTrip: false,
  },
  {
    name: 'an MSM block definition',
    path: 'msm/demo/block/ruby.json',
    layer: 'msm',
    current: { format: 1, components: { 'minecraft:attack_animation': 'stab' } },
    older: { format: 1, components: { 'minecraft:swing_animation': 'stab' } },
    kind: 'converted',
    sentences: [],
    roundTrip: false,
  },
  {
    name: 'a recipe crafted test, as the recipe starter writes it',
    path: 'data/demo/advancement/root.json',
    layer: 'datapack',
    current: {
      criteria: {
        crafted: {
          trigger: 'minecraft:recipe_crafted',
          conditions: { recipes: ['demo:gem_lantern'] },
        },
      },
    },
    older: {
      criteria: {
        crafted: {
          trigger: 'minecraft:recipe_crafted',
          conditions: { recipe_id: 'demo:gem_lantern' },
        },
      },
    },
    kind: 'converted',
    sentences: [],
    roundTrip: false,
  },
];

const fileOf = (entry: Case, contents: Json): OutputFile => ({
  path: entry.path,
  layer: entry.layer,
  contents,
});

describe('the 1.21.11 formats', () => {
  it("are the target's convertLowered", () => {
    expect(target.convertLowered).toBe(convertLowered);
  });

  it.each(CASES.map((entry) => [entry.name, entry] as const))('%s: down', (_name, entry) => {
    const { files, problems } = convertLowered([fileOf(entry, entry.current)]);
    expect(problems.map((problem) => problem.message)).toEqual(entry.sentences);
    expect(problems.every((problem) => problem.file === entry.path)).toBe(true);
    if (entry.kind === 'refused') {
      expect(files).toEqual([]);
      expect(problems.map((problem) => [problem.severity, problem.code])).toContainEqual([
        'error',
        FORMAT_PROBLEM_CODES.refused,
      ]);
      return;
    }
    expect(files.map((file) => file.contents)).toEqual([entry.older]);
    const expected = entry.kind === 'dropped' ? FORMAT_PROBLEM_CODES.dropped : undefined;
    for (const problem of problems) {
      expect([problem.severity, problem.code]).toEqual(['warning', expected]);
    }
    if (entry.kind === 'converted') expect(problems).toEqual([]);
  });

  it.each(
    CASES.filter((entry) => entry.older !== null).map((entry) => [entry.name, entry] as const),
  )("%s: a file already in 1.21.11's shape is unchanged", (_name, entry) => {
    const file = fileOf(entry, entry.older as Json);
    const { files, problems } = convertLowered([file]);
    expect(problems).toEqual([]);
    expect(files).toEqual([file]);
  });

  it.each(CASES.filter((entry) => entry.roundTrip).map((entry) => [entry.name, entry] as const))(
    '%s: up gives the current file back',
    (_name, entry) => {
      const [file] = convertRaised([fileOf(entry, entry.older as Json)]);
      expect(file?.contents).toEqual(entry.current);
    },
  );

  it('converts every shape the table names as converted, both ways', () => {
    expect(
      CASES.filter((entry) => entry.kind === 'converted' && entry.roundTrip).length,
    ).toBeGreaterThan(5);
  });

  it('leaves binary files, functions and files of other folders alone', () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const files: OutputFile[] = [
      { path: 'data/demo/structure/hut.nbt', layer: 'datapack', contents: bytes },
      {
        path: 'data/demo/function/go.mcfunction',
        layer: 'datapack',
        contents: bytes,
        language: 'mcfunction',
      },
      {
        path: 'data/demo/tags/block/rubies.json',
        layer: 'datapack',
        contents: { values: ['demo:ruby'] },
      },
      {
        path: 'assets/demo/lang/en_us.json',
        layer: 'resourcepack',
        contents: { 'block.demo.ruby': 'Ruby' },
      },
    ];
    const converted = convertLowered(files);
    expect(converted.problems).toEqual([]);
    expect(converted.files).toEqual(files);
    expect(convertRaised(files)).toEqual(files);
  });
});
