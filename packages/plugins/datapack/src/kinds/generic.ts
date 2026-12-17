/**
 * Tier-B generic data kinds (ADR 0015): `minecraft:<name>` for each registry below, schema
 * `resource:<name>`, one JSON file at `data/<ns>/<target.folders.data[name]>/<path>.json`.
 * They have no studios; the schema form is their editor. Their templates live in
 * `templates/registries.ts`.
 */
import type { DataFolderKey, ElementKind, Json, VersionedDataFolderKey } from '@msm/plugin-api';
import { BEDROCK_DATA } from '../bedrock-hook';
import { lowerJsonData } from '../lowering/json-data';

/** The registries with a generic kind, in a stable order. Each is also a `DataFolderKey`. */
export const GENERIC_DATA_REGISTRIES = Object.freeze([
  'enchantment',
  'damage_type',
  'dimension_type',
  'chat_type',
  'jukebox_song',
  'banner_pattern',
  'painting_variant',
  'trim_material',
  'trim_pattern',
  'dialog',
  'villager_trade',
  'trade_set',
  'wolf_variant',
  'cat_variant',
  'pig_variant',
  'cow_variant',
  'chicken_variant',
  'frog_variant',
  'zombie_nautilus_variant',
  // Back with ADR 0148 D5: `@msm/schemas` corrects vanilla-mcdoc's missing `step_sound`.
  'wolf_sound_variant',
  'cat_sound_variant',
  'pig_sound_variant',
  'cow_sound_variant',
  'chicken_sound_variant',
  'instrument',
  'enchantment_provider',
  'trial_spawner',
  'timeline',
  'world_clock',
  // Data kinds sweep 2 (ADR 0106 D1).
  'decorated_pot_pattern',
  'block_transformer',
  'test_environment',
  'test_instance',
  'sulfur_cube_archetype',
  'context_int_provider',
  'context_float_provider',
] as const satisfies readonly DataFolderKey[]);

/** A registry with a generic kind. */
export type GenericDataRegistry = (typeof GENERIC_DATA_REGISTRIES)[number];

/**
 * The registries with a generic kind whose folder only some targets have (`folders.dataSince`,
 * plugin API 1.49.0, ADR 0149 D4): on a target without the folder the kind lowers to no file and
 * the validator `datapack.not-in-this-version` says why. Each is a `VersionedDataFolderKey`.
 */
export const VERSIONED_DATA_REGISTRIES = Object.freeze([
  'dispense_behavior',
] as const satisfies readonly VersionedDataFolderKey[]);

/** A registry with a generic kind on some targets only. */
export type VersionedDataRegistry = (typeof VERSIONED_DATA_REGISTRIES)[number];

/**
 * The generic kinds that Live views 2 (ADR 0120 D1) and 3 (ADR 0121) give a view in the panel; the
 * batch 3 registries are listed after the batch 2 ones.
 */
const LIVE_VIEW_REGISTRIES: readonly (GenericDataRegistry | VersionedDataRegistry)[] = [
  'enchantment',
  'damage_type',
  'chat_type',
  'dialog',
  'enchantment_provider',
  'trial_spawner',
  'block_transformer',
  // Live views 3 (ADR 0121): looks and sounds.
  'jukebox_song',
  'banner_pattern',
  'painting_variant',
  'trim_material',
  'trim_pattern',
  'wolf_variant',
  'cat_variant',
  'pig_variant',
  'cow_variant',
  'chicken_variant',
  'frog_variant',
  'zombie_nautilus_variant',
  'wolf_sound_variant',
  'cat_sound_variant',
  'pig_sound_variant',
  'cow_sound_variant',
  'chicken_sound_variant',
  'instrument',
  'timeline',
  'world_clock',
  'decorated_pot_pattern',
  'sulfur_cube_archetype',
  // ADR 0149 D4: the dispense behaviour Studio's preview and Try it's dispenser (B1212).
  'dispense_behavior',
];

/** A mob variant that applies everywhere: one spawn condition with the lowest priority. */
const EVERYWHERE = [{ priority: 0 }];

/** The vanilla animal sound ids (adult and baby) for one animal, named by suffix. */
const sounds = (prefix: string, names: readonly string[]): Json =>
  Object.fromEntries(names.map((name) => [`${name}_sound`, `minecraft:entity.${prefix}.${name}`]));

/** The wolf's sound event names, the same for adults and babies. */
const WOLF_SOUNDS = ['ambient', 'death', 'growl', 'hurt', 'pant', 'step', 'whine'] as const;

/**
 * Minimal valid data per kind. Only `minecraft:` ids; asset ids name vanilla assets, so a new
 * element loads before the user points it at their own textures or sounds.
 */
const DEFAULTS: Readonly<Record<GenericDataRegistry, Json>> = {
  enchantment: {
    description: 'Custom enchantment',
    supported_items: '#minecraft:enchantable/sharp_weapon',
    weight: 10,
    max_level: 1,
    min_cost: { base: 1, per_level_above_first: 11 },
    max_cost: { base: 21, per_level_above_first: 11 },
    anvil_cost: 1,
    slots: ['mainhand'],
  },
  damage_type: {
    message_id: 'generic',
    scaling: 'when_caused_by_living_non_player',
    exhaustion: 0.1,
  },
  dimension_type: {
    has_skylight: true,
    has_ceiling: false,
    has_ender_dragon_fight: false,
    coordinate_scale: 1,
    ambient_light: 0,
    logical_height: 384,
    infiniburn: '#minecraft:infiniburn_overworld',
    min_y: -64,
    height: 384,
    monster_spawn_light_level: { type: 'minecraft:uniform', min_inclusive: 0, max_inclusive: 7 },
    monster_spawn_block_light_limit: 0,
  },
  chat_type: {
    chat: { translation_key: 'chat.type.text', parameters: ['sender', 'content'] },
    narration: { translation_key: 'chat.type.text.narrate', parameters: ['sender', 'content'] },
  },
  jukebox_song: {
    sound_event: 'minecraft:music_disc.cat',
    description: 'Custom song',
    length_in_seconds: 185,
    comparator_output: 2,
  },
  banner_pattern: {
    asset_id: 'minecraft:creeper',
    translation_key: 'block.minecraft.banner.creeper',
  },
  painting_variant: {
    asset_id: 'minecraft:kebab',
    width: 1,
    height: 1,
    title: 'Custom painting',
  },
  trim_material: {
    palette_id: 'minecraft:trim/quartz',
    description: 'Custom material',
  },
  trim_pattern: {
    asset_id: 'minecraft:coast',
    description: 'Custom pattern',
    decal: false,
  },
  dialog: {
    type: 'minecraft:notice',
    title: 'Notice',
  },
  villager_trade: {
    wants: { id: 'minecraft:emerald', count: 1 },
    gives: { id: 'minecraft:paper', count: 1 },
    max_uses: 12,
    xp: 1,
    reputation_discount: 0.05,
  },
  trade_set: {
    trades: '#minecraft:fletcher/level_1',
    amount: 2,
  },
  wolf_variant: {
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
    spawn_conditions: EVERYWHERE,
  },
  cat_variant: {
    asset_id: 'minecraft:entity/cat/cat_tabby',
    baby_asset_id: 'minecraft:entity/cat/cat_tabby_baby',
    spawn_conditions: EVERYWHERE,
  },
  pig_variant: {
    asset_id: 'minecraft:entity/pig/pig_temperate',
    baby_asset_id: 'minecraft:entity/pig/pig_temperate_baby',
    spawn_conditions: EVERYWHERE,
  },
  cow_variant: {
    asset_id: 'minecraft:entity/cow/cow_temperate',
    baby_asset_id: 'minecraft:entity/cow/cow_temperate_baby',
    spawn_conditions: EVERYWHERE,
  },
  chicken_variant: {
    asset_id: 'minecraft:entity/chicken/chicken_temperate',
    baby_asset_id: 'minecraft:entity/chicken/chicken_temperate_baby',
    spawn_conditions: EVERYWHERE,
  },
  frog_variant: {
    asset_id: 'minecraft:entity/frog/frog_temperate',
    spawn_conditions: EVERYWHERE,
  },
  zombie_nautilus_variant: {
    asset_id: 'minecraft:entity/nautilus/zombie_nautilus',
    spawn_conditions: EVERYWHERE,
  },
  // Sound events are named by id; the inline `{ sound_id }` form is not used in defaults.
  // The wolf's: the game requires `step_sound` (ADR 0148 D5), so every sound is given.
  wolf_sound_variant: {
    adult_sounds: sounds('wolf', WOLF_SOUNDS),
    baby_sounds: sounds('baby_wolf', WOLF_SOUNDS),
  },
  cat_sound_variant: {
    adult_sounds: sounds('cat', [
      'ambient',
      'beg_for_food',
      'death',
      'eat',
      'hiss',
      'hurt',
      'purr',
      'purreow',
      'stray_ambient',
    ]),
    baby_sounds: sounds('baby_cat', [
      'ambient',
      'beg_for_food',
      'death',
      'eat',
      'hiss',
      'hurt',
      'purr',
      'purreow',
      'stray_ambient',
    ]),
  },
  pig_sound_variant: {
    adult_sounds: sounds('pig', ['ambient', 'death', 'eat', 'hurt', 'step']),
    baby_sounds: sounds('baby_pig', ['ambient', 'death', 'eat', 'hurt', 'step']),
  },
  cow_sound_variant: sounds('cow', ['ambient', 'death', 'hurt', 'step']),
  chicken_sound_variant: {
    adult_sounds: sounds('chicken', ['ambient', 'death', 'hurt', 'step']),
    baby_sounds: sounds('baby_chicken', ['ambient', 'death', 'hurt', 'step']),
  },
  instrument: {
    description: 'Custom horn',
    sound_event: 'minecraft:item.goat_horn.sound.0',
    use_duration: 7,
    range: 256,
  },
  enchantment_provider: {
    type: 'minecraft:single',
    enchantment: 'minecraft:silk_touch',
    level: 1,
  },
  // One zombie at a time, the vanilla consumables when beaten (ADR 0064 Findings, continued).
  trial_spawner: {
    spawn_potentials: [{ data: { entity: { id: 'minecraft:zombie' } }, weight: 1 }],
    loot_tables_to_eject: [{ data: 'minecraft:spawners/trial_chamber/consumables', weight: 1 }],
  },
  timeline: {
    clock: 'minecraft:overworld',
    period_ticks: 24000,
  },
  world_clock: {},
  // The face picture names a vanilla sherd's texture under `entity/decorated_pot/`.
  decorated_pot_pattern: { asset_id: 'minecraft:angler_pottery_pattern' },
  // One rule, as a shovel flattens grass into a path: the first provider that gives a block wins.
  block_transformer: [
    {
      block_state_provider: {
        type: 'minecraft:rule_based',
        rules: [
          {
            if_true: { type: 'minecraft:matching_blocks', blocks: 'minecraft:grass_block' },
            // biome-ignore lint/suspicious/noThenProperty: the game's own key for what a rule gives
            then: { type: 'minecraft:simple', state: { id: 'minecraft:dirt_path' } },
          },
        ],
      },
      sound: 'minecraft:item.shovel.flatten',
    },
  ],
  test_environment: { type: 'minecraft:weather', weather: 'clear' },
  test_instance: {
    type: 'minecraft:block_based',
    environment: 'minecraft:default',
    structure: 'minecraft:empty',
    max_ticks: 100,
  },
  // Both sounds are given: one supported target requires them, the other makes them optional.
  sulfur_cube_archetype: {
    items: ['minecraft:slime_ball'],
    knockback_modifiers: { horizontal_power: 1, vertical_power: 1 },
    attribute_modifiers: [],
    sound_settings: {
      hit_sound: 'minecraft:entity.sulfur_cube.regular.hit',
      push_sound: 'minecraft:entity.sulfur_cube.regular.push',
      push_sound_impulse_threshold: 0.1,
      push_sound_cooldown: 0.5,
    },
  },
  context_int_provider: { type: 'minecraft:constant', value: 1 },
  context_float_provider: { type: 'minecraft:constant', value: 1 },
};

/**
 * Minimal valid data of the registries some targets have: a dispense behaviour that drops the item,
 * as vanilla's `minecraft:default` does when nothing else happens.
 */
const VERSIONED_DEFAULTS: Readonly<Record<VersionedDataRegistry, Json>> = {
  dispense_behavior: [{ type: 'minecraft:drop_item' }],
};

/**
 * Creates the generic kind of one registry: id `minecraft:<registry>`, schema
 * `resource:<registry>`, kind-folder `<registry>`, output folder
 * `target.folders.data[<registry>]`.
 *
 * @param registry - One of {@link GENERIC_DATA_REGISTRIES} or {@link VERSIONED_DATA_REGISTRIES}.
 * @returns The element kind.
 */
export function genericKind(registry: GenericDataRegistry | VersionedDataRegistry): ElementKind {
  const schema = `resource:${registry}`;
  const data = (VERSIONED_DATA_REGISTRIES as readonly string[]).includes(registry)
    ? VERSIONED_DEFAULTS[registry as VersionedDataRegistry]
    : DEFAULTS[registry as GenericDataRegistry];
  return {
    id: `minecraft:${registry}`,
    // ADR 0156 D2: ids unique within the kind's registry, not across the project.
    idSpaces: [registry],
    schema,
    folder: registry,
    defaultData: structuredClone(data),
    // Live views 2 and 3 (ADR 0120 D2, ADR 0121): the kinds that have a view in the registry of the app.
    ...((LIVE_VIEW_REGISTRIES as readonly string[]).includes(registry)
      ? { previewKind: 'live_view' }
      : {}),
    bedrockLeftOut: BEDROCK_DATA,
    bedrockSupport: 'none',
    lower: (element, target) => lowerJsonData(element, target, registry, schema),
  };
}

/** The generic kinds of {@link GENERIC_DATA_REGISTRIES}, in the same order. */
export const genericKinds: readonly ElementKind[] = Object.freeze(
  GENERIC_DATA_REGISTRIES.map(genericKind),
);

/**
 * The generic kinds of {@link VERSIONED_DATA_REGISTRIES}, in the same order: written only on a
 * target whose `folders.dataSince` names the folder.
 */
export const versionedGenericKinds: readonly ElementKind[] = Object.freeze(
  VERSIONED_DATA_REGISTRIES.map(genericKind),
);
