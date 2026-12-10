/**
 * `items.dispenseBehaviours` of 26.4 (ADR 0149 D4; plugin API 1.49.0): what a dispenser does with
 * an item, data since the release (2026-12-08) made it the data pack registry `dispense_behavior`
 * that an item names in its `dispense_behavior` component. Read from the release's data on
 * 2026-12-10 (B1212): the type ids from mcmeta `26.4-summary` `registries/data.json`
 * (`dispense_behavior_type`, 24, in the registry's order); each type's settings from the vendored
 * vanilla-mcdoc (`::java::data::dispense_behavior`: only `shoot_projectile` and `transform_block`
 * take any); the 27 vanilla behaviours' entries from mcmeta `26.4-data`
 * `data/minecraft/dispense_behavior/*.json` (types only, in order); which items name which from
 * mcmeta `26.4-summary` `item_components/data.json` (every one of the 1,686 items names one; 1,432
 * name `default`). Ids, counts and the order of types only, no Mojang file. Tied to the vendored
 * registries, mcdoc and files list by `all/test/dispense.test.ts`; the item patterns there expand
 * over the vendored item registry to each `itemCount`.
 *
 * `dropper` is read from the data: `minecraft:dropper` is the one behaviour no item names, and its
 * entries are what a dropper does (put the item into the container in front, else drop it),
 * confirmed on the release's game by B1214 (2026-12-10, `fixtures/redstone-parity`
 * `dispense_dropper`: a project item and a stone into a chest, a project item dropped before air).
 */
import type { DispenseBehaviourFacts, VanillaDispenseBehaviourFacts } from '@msm/plugin-api';

/** A behaviour named by the listed items (patterns as `VanillaDispenseBehaviourFacts.items`). */
const one = (
  id: string,
  types: readonly string[],
  items: readonly string[],
  itemCount: number,
): VanillaDispenseBehaviourFacts => ({ id, types, items, itemCount });

/** A behaviour whose one item has the behaviour's own id. */
const own = (id: string, types: readonly string[]): VanillaDispenseBehaviourFacts =>
  one(id, types, [id], 1);

const DROP = 'drop_item';
const SULFUR = 'equip_sulfur_cube';

export const dispenseBehaviours: DispenseBehaviourFacts = {
  component: 'dispense_behavior',
  types: [
    'brush_armadillo',
    'charge_respawn_anchor',
    'convert_to_mud',
    DROP,
    'empty_bucket',
    'equip',
    'equip_chest',
    SULFUR,
    'fill_bottle',
    'fill_bucket',
    'grow_plant',
    'ignite',
    'insert_into_container',
    'place_armor_stand',
    'place_block',
    'place_boat',
    'place_minecart',
    'shear',
    'shoot_projectile',
    'spawn_golem_from_carved_pumpkin',
    'spawn_mob',
    'spawn_tnt',
    'spawn_wither_from_wither_skeleton_skull',
    'transform_block',
  ].map((id) =>
    id === 'shoot_projectile'
      ? {
          id,
          settings: ['scale', 'offset', 'uncertainty', 'power', 'sound'],
          optional: ['sound'],
        }
      : id === 'transform_block'
        ? { id, settings: ['transformer'] }
        : { id, settings: [] },
  ),
  vanilla: [
    own('armor_stand', ['place_armor_stand']),
    one('boat', ['place_boat', DROP], ['*_boat', '*_raft'], 22),
    one('bone_meal', ['grow_plant'], ['bone_meal'], 1),
    one('brush', ['brush_armadillo'], ['brush'], 1),
    own('carved_pumpkin', ['spawn_golem_from_carved_pumpkin', SULFUR, 'equip']),
    own('chest', ['equip_chest', DROP]),
    one('default', [SULFUR, DROP], [], 1432),
    one(
      'default_projectile',
      ['shoot_projectile'],
      [
        'arrow',
        'spectral_arrow',
        'tipped_arrow',
        'snowball',
        'egg',
        'blue_egg',
        'brown_egg',
        'ice_ball',
      ],
      8,
    ),
    one('dropper', ['insert_into_container', DROP], [], 0),
    one('empty_bucket', ['fill_bucket', DROP], ['bucket'], 1),
    one(
      'equipment',
      ['equip', DROP],
      [
        '*_boots',
        '*_chestplate',
        '*_helmet',
        '*_leggings',
        '*_horse_armor',
        '*_nautilus_armor',
        '*_carpet',
        '!moss_carpet',
        '!pale_moss_carpet',
        '*_harness',
        '*_head',
        'elytra',
        'saddle',
        'shield',
        'skeleton_skull',
        'wolf_armor',
      ],
      82,
    ),
    one('filled_bucket', ['empty_bucket', DROP], ['*_bucket', '!milk_bucket'], 10),
    own('fire_charge', ['shoot_projectile']),
    own('firework_rocket', ['shoot_projectile']),
    own('flint_and_steel', ['ignite']),
    own('glass_bottle', ['fill_bottle', DROP]),
    own('glowstone', ['charge_respawn_anchor', SULFUR, DROP]),
    own('honeycomb', ['transform_block', DROP]),
    one('minecart', ['place_minecart', DROP], ['*minecart'], 6),
    own('potion', ['convert_to_mud', DROP]),
    own('shears', ['shear']),
    one('shulker_box', ['place_block'], ['*shulker_box'], 17),
    one('spawn_egg', ['spawn_mob'], ['*_spawn_egg'], 89),
    one(
      'thrown_potion',
      ['shoot_projectile'],
      ['experience_bottle', 'lingering_potion', 'splash_potion'],
      3,
    ),
    own('tnt', [SULFUR, 'spawn_tnt']),
    own('wind_charge', ['shoot_projectile']),
    own('wither_skeleton_skull', ['spawn_wither_from_wither_skeleton_skull', 'equip']),
  ],
  fallback: 'default',
  dropper: 'dropper',
};
