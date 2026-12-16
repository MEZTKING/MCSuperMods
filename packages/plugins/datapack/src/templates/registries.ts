/**
 * Templates for the tier-B registries (ADR 0015): two enchantments, then one entry per other
 * registry. Asset ids name vanilla assets, so a new element loads before the user points it at
 * their own textures or sounds.
 */
import type { ElementTemplate, Json } from '@msm/plugin-api';
import { readsCurrentFormats } from './shared';

function entry(
  id: string,
  registry: string,
  category: string,
  title: string,
  description: string,
  data: Json,
): ElementTemplate {
  return {
    id,
    kind: `minecraft:${registry}`,
    category,
    title,
    description,
    data: () => structuredClone(data),
  };
}

const ENCHANTMENTS = 'Enchantments';
const OTHER = 'Other data';
const MOBS = 'Mobs';

export const enchantmentTemplates: readonly ElementTemplate[] = [
  entry(
    'enchantment_damage',
    'enchantment',
    ENCHANTMENTS,
    'Damage enchantment',
    'A weapon enchantment that adds attack damage per level.',
    {
      description: 'Ruby Edge',
      supported_items: '#minecraft:enchantable/sharp_weapon',
      primary_items: '#minecraft:swords',
      weight: 5,
      max_level: 3,
      min_cost: { base: 10, per_level_above_first: 10 },
      max_cost: { base: 60, per_level_above_first: 10 },
      anvil_cost: 2,
      slots: ['mainhand'],
      effects: {
        'minecraft:damage': [
          {
            effect: {
              type: 'minecraft:add',
              value: { type: 'minecraft:linear', base: 1, per_level_above_first: 0.5 },
            },
          },
        ],
      },
    },
  ),
  entry(
    'enchantment_protection',
    'enchantment',
    ENCHANTMENTS,
    'Protection enchantment',
    'An armour enchantment that reduces incoming damage per level.',
    {
      description: 'Ruby Guard',
      supported_items: '#minecraft:enchantable/armor',
      weight: 5,
      max_level: 4,
      min_cost: { base: 1, per_level_above_first: 11 },
      max_cost: { base: 12, per_level_above_first: 11 },
      anvil_cost: 2,
      slots: ['armor'],
      effects: {
        'minecraft:damage_protection': [
          {
            effect: {
              type: 'minecraft:add',
              value: { type: 'minecraft:linear', base: 1, per_level_above_first: 1 },
            },
          },
        ],
      },
    },
  ),
];

export const otherDataTemplates: readonly ElementTemplate[] = [
  entry(
    'damage_type',
    'damage_type',
    OTHER,
    'Damage type',
    'A source of damage with its own death message and hunger cost.',
    {
      message_id: 'generic',
      scaling: 'when_caused_by_living_non_player',
      exhaustion: 0.1,
      effects: 'hurt',
    },
  ),
  entry(
    'dimension_type',
    'dimension_type',
    OTHER,
    'Dimension type',
    'The rules of a dimension: height, light, sky and ceiling.',
    {
      has_skylight: true,
      has_ceiling: false,
      has_ender_dragon_fight: false,
      coordinate_scale: 1,
      ambient_light: 0,
      logical_height: 384,
      infiniburn: '#minecraft:infiniburn_overworld',
      min_y: -64,
      height: 384,
      monster_spawn_light_level: {
        type: 'minecraft:uniform',
        min_inclusive: 0,
        max_inclusive: 7,
      },
      monster_spawn_block_light_limit: 0,
    },
  ),
  entry(
    'chat_type',
    'chat_type',
    OTHER,
    'Chat type',
    'How a chat message is decorated, for example a gold announcement.',
    {
      chat: {
        translation_key: 'chat.type.announcement',
        parameters: ['sender', 'content'],
        style: { color: 'gold' },
      },
      narration: { translation_key: 'chat.type.text.narrate', parameters: ['sender', 'content'] },
    },
  ),
  entry(
    'jukebox_song',
    'jukebox_song',
    OTHER,
    'Jukebox song',
    'A song a music disc plays; points at a vanilla sound event until you add your own.',
    {
      sound_event: 'minecraft:music_disc.cat',
      description: { text: 'My Song' },
      length_in_seconds: 185,
      comparator_output: 2,
    },
  ),
  entry(
    'banner_pattern',
    'banner_pattern',
    OTHER,
    'Banner pattern',
    'A banner pattern; uses a vanilla texture until you add your own.',
    { asset_id: 'minecraft:creeper', translation_key: 'block.minecraft.banner.creeper' },
  ),
  entry(
    'painting_variant',
    'painting_variant',
    OTHER,
    'Painting variant',
    'A painting with its size in blocks; uses a vanilla texture until you add your own.',
    {
      asset_id: 'minecraft:kebab',
      width: 1,
      height: 1,
      title: { text: 'My Painting', color: 'yellow' },
      author: { text: 'Me', color: 'gray' },
    },
  ),
  entry(
    'trim_material',
    'trim_material',
    OTHER,
    'Armour trim material',
    'A trim material and its colour palette; uses a vanilla palette until you add your own.',
    { palette_id: 'minecraft:trim/quartz', description: { text: 'My Material', color: '#E3D4C4' } },
  ),
  entry(
    'trim_pattern',
    'trim_pattern',
    OTHER,
    'Armour trim pattern',
    'A trim pattern; uses a vanilla texture until you add your own.',
    { asset_id: 'minecraft:coast', description: { text: 'My Pattern' }, decal: false },
  ),
  entry(
    'dialog_notice',
    'dialog',
    OTHER,
    'Notice dialog',
    'A message screen with one button, shown with /dialog show.',
    {
      type: 'minecraft:notice',
      title: 'Welcome',
      body: { type: 'minecraft:plain_message', contents: 'Thanks for playing with this pack.' },
      action: { label: 'OK' },
    },
  ),
  entry(
    'dialog_confirmation',
    'dialog',
    OTHER,
    'Confirmation dialog',
    'A yes or no question; each button can run a command.',
    {
      type: 'minecraft:confirmation',
      title: 'Are you sure?',
      body: { type: 'minecraft:plain_message', contents: 'Start the challenge now?' },
      yes: { label: 'Yes', action: { type: 'minecraft:run_command', command: 'say Ready!' } },
      no: { label: 'No' },
    },
  ),
  entry(
    'wolf_variant',
    'wolf_variant',
    MOBS,
    'Wolf variant',
    'A wolf skin that appears in taiga biomes; uses vanilla textures until you add your own.',
    {
      assets: {
        wild: 'minecraft:entity/wolf/wolf',
        tame: 'minecraft:entity/wolf/wolf_tame',
        angry: 'minecraft:entity/wolf/wolf_angry',
      },
      baby_assets: {
        wild: 'minecraft:entity/wolf/wolf_baby',
        tame: 'minecraft:entity/wolf/wolf_tame_baby',
        angry: 'minecraft:entity/wolf/wolf_angry_baby',
      },
      spawn_conditions: [
        { priority: 1, condition: { type: 'minecraft:biome', biomes: '#minecraft:is_taiga' } },
      ],
    },
  ),
  // Back with ADR 0148 D5. Every sound is named: the game requires step_sound (ADR 0064 D5).
  entry(
    'wolf_sound_variant',
    'wolf_sound_variant',
    MOBS,
    'Wolf sounds',
    "The barks, growls and whines of a wolf: here a grown wolf has the big wolf's deeper voice and a pup the classic pup's. Uses vanilla sounds until you add your own.",
    {
      adult_sounds: {
        ambient_sound: 'minecraft:entity.wolf_big.ambient',
        death_sound: 'minecraft:entity.wolf_big.death',
        growl_sound: 'minecraft:entity.wolf_big.growl',
        hurt_sound: 'minecraft:entity.wolf_big.hurt',
        pant_sound: 'minecraft:entity.wolf_big.pant',
        step_sound: 'minecraft:entity.wolf.step',
        whine_sound: 'minecraft:entity.wolf_big.whine',
      },
      baby_sounds: {
        ambient_sound: 'minecraft:entity.baby_wolf.ambient',
        death_sound: 'minecraft:entity.baby_wolf.death',
        growl_sound: 'minecraft:entity.baby_wolf.growl',
        hurt_sound: 'minecraft:entity.baby_wolf.hurt',
        pant_sound: 'minecraft:entity.baby_wolf.pant',
        step_sound: 'minecraft:entity.baby_wolf.step',
        whine_sound: 'minecraft:entity.baby_wolf.whine',
      },
    },
  ),
  entry(
    'cat_variant',
    'cat_variant',
    MOBS,
    'Cat variant',
    'A cat skin that appears in swamps; uses vanilla textures until you add your own.',
    {
      asset_id: 'minecraft:entity/cat/cat_tabby',
      baby_asset_id: 'minecraft:entity/cat/cat_tabby_baby',
      spawn_conditions: [
        { priority: 1, condition: { type: 'minecraft:biome', biomes: 'minecraft:swamp' } },
      ],
    },
  ),
  entry(
    'instrument',
    'instrument',
    OTHER,
    'Goat horn instrument',
    'A goat horn call; uses a vanilla sound event, named by id. Give it to players with a goat horn recipe or loot.',
    {
      description: { text: 'My Horn' },
      sound_event: 'minecraft:item.goat_horn.sound.0',
      use_duration: 7,
      range: 256,
    },
  ),
  entry(
    'trial_spawner',
    'trial_spawner',
    MOBS,
    'Trial spawner',
    "A trial spawner wave of baby zombies, like the trial chambers' small melee spawner; place a trial spawner and point its block entity at this id.",
    {
      spawn_range: 4,
      total_mobs: 6,
      total_mobs_added_per_player: 2,
      simultaneous_mobs: 3,
      simultaneous_mobs_added_per_player: 0.5,
      ticks_between_spawn: 20,
      spawn_potentials: [
        {
          data: {
            entity: { id: 'minecraft:zombie', IsBaby: 1 },
            equipment: {
              loot_table: 'minecraft:equipment/trial_chamber_melee',
              slot_drop_chances: 0,
            },
          },
          weight: 1,
        },
      ],
      loot_tables_to_eject: [
        { data: 'minecraft:spawners/trial_chamber/consumables', weight: 1 },
        { data: 'minecraft:spawners/trial_chamber/key', weight: 1 },
      ],
      items_to_drop_when_ominous: 'minecraft:spawners/trial_chamber/items_to_drop_when_ominous',
    },
  ),
  // Data kinds sweep 2 (ADR 0106 D1).
  entry(
    'decorated_pot_pattern',
    'decorated_pot_pattern',
    OTHER,
    'Pot pattern',
    'A decorated pot face; uses the heart sherd picture until you add your own under entity/decorated_pot/. A sherd item names it through the decorated_pot_sherds tag and its pot pattern.',
    { asset_id: 'minecraft:heart_pottery_pattern' },
  ),
  entry(
    'block_transformer',
    'block_transformer',
    OTHER,
    'Block transformer',
    'What a tool does when used on a block, tried in order: here a moss block turns into dirt with the shovel sound. Name it minecraft:shovel to change what shovels do, or point your own item at it.',
    [
      {
        block_state_provider: {
          type: 'minecraft:rule_based',
          rules: [
            {
              if_true: { type: 'minecraft:matching_blocks', blocks: 'minecraft:moss_block' },
              // biome-ignore lint/suspicious/noThenProperty: the game's own key for what a rule gives
              then: { type: 'minecraft:simple', state: { id: 'minecraft:dirt' } },
            },
          ],
        },
        sound: 'minecraft:item.shovel.flatten',
        particle: 'scrape',
        disallowed_faces: ['down'],
      },
    ],
  ),
  {
    ...entry(
      'test_environment',
      'test_environment',
      OTHER,
      'Test environment',
      'Where map makers run game tests: clear weather and normal difficulty, for test instances that name it.',
      {
        type: 'minecraft:all_of',
        definitions: [
          { type: 'minecraft:weather', weather: 'clear' },
          { type: 'minecraft:difficulty', difficulty: 'normal' },
        ],
      },
    ),
    // The `difficulty` test environment is new in 26.x (ADR 0158 A5).
    supports: readsCurrentFormats,
  },
  entry(
    'test_instance',
    'test_instance',
    OTHER,
    'Test instance',
    'A game test for map makers: places a structure and waits for a test block to pass. Run it with /test run.',
    {
      type: 'minecraft:block_based',
      environment: 'minecraft:default',
      structure: 'minecraft:empty',
      max_ticks: 200,
      setup_ticks: 0,
      required: true,
    },
  ),
  entry(
    'sulfur_cube_archetype',
    'sulfur_cube_archetype',
    MOBS,
    'Sulfur cube kind',
    'A sulfur cube that turns bouncy and light when fed slime balls, with the bouncy sounds.',
    {
      items: ['minecraft:slime_ball'],
      buoyant: true,
      knockback_modifiers: { horizontal_power: 1.2, vertical_power: 1.5 },
      attribute_modifiers: [],
      sound_settings: {
        hit_sound: 'minecraft:entity.sulfur_cube.bouncy.hit',
        push_sound: 'minecraft:entity.sulfur_cube.bouncy.push',
        push_sound_impulse_threshold: 0.1,
        push_sound_cooldown: 0.5,
      },
    },
  ),
  entry(
    'context_int_provider',
    'context_int_provider',
    OTHER,
    'Whole-number provider',
    'A named whole number the game reads, such as a compost chance: a random number from 1 to 3. Name it after a vanilla one, such as minecraft:compostable/low, to change that value.',
    { type: 'minecraft:uniform', min: 1, max: 3 },
  ),
  entry(
    'context_float_provider',
    'context_float_provider',
    OTHER,
    'Decimal-number provider',
    'A named decimal number the game reads, such as a cooking speed: here twice as fast. Name it after a vanilla one, such as minecraft:cooking/speed_default, to change that value.',
    { type: 'minecraft:constant', value: 2 },
  ),
];
