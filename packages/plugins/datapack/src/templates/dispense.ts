/**
 * Templates for dispense behaviours (ADR 0149 D4): one for each common thing a dispenser does with
 * an item. A behaviour is a list the dispenser tries in order, the first that can happen doing so;
 * most end with dropping the item, as vanilla's own do. Shown only on a target whose game has the
 * folder (`folders.dataSince.dispense_behavior`). An item uses one by naming it in its
 * **When a dispenser uses it** setting (the Item Studio).
 */
import type { ElementTemplate, Json, TargetFacts } from '@msm/plugin-api';

const DISPENSERS = 'Dispensers';
const KIND = 'minecraft:dispense_behavior';

/** Whether the target's game reads dispense behaviours. */
const hasDispenseBehaviours = (target: TargetFacts): boolean =>
  target.folders.dataSince?.dispense_behavior !== undefined;

const DROP: Json = { type: 'minecraft:drop_item' };

function entry(id: string, title: string, description: string, data: Json): ElementTemplate {
  return {
    id,
    kind: KIND,
    category: DISPENSERS,
    title,
    description,
    supports: hasDispenseBehaviours,
    data: () => structuredClone(data),
  };
}

export const dispenseTemplates: readonly ElementTemplate[] = [
  entry(
    'dispense_place_block',
    'Dispenser places the block',
    'A dispenser holding the item places its block in front, as a shulker box does; if it cannot, it drops the item.',
    [{ type: 'minecraft:place_block' }, DROP],
  ),
  entry(
    'dispense_shoot_projectile',
    'Dispenser shoots it',
    'A dispenser shoots the item out as a projectile, at the speed and spread of an arrow, with a sound.',
    [
      {
        type: 'minecraft:shoot_projectile',
        scale: 0.7,
        offset: [0, 0.1, 0],
        uncertainty: 6,
        power: 1.1,
        sound: { sound: 'minecraft:entity.arrow.shoot', volume: 1, pitch: 1.2 },
      },
    ],
  ),
  entry(
    'dispense_drop_item',
    'Dispenser drops it',
    'A dispenser throws the item out in front, as it does with most items.',
    [DROP],
  ),
  entry(
    'dispense_fill_bucket',
    'Dispenser fills a bucket',
    'A dispenser holding the item scoops up the water or lava in front, as an empty bucket does; else it drops the item.',
    [{ type: 'minecraft:fill_bucket' }, DROP],
  ),
  entry(
    'dispense_empty_bucket',
    'Dispenser pours a bucket',
    'A dispenser pours out what the bucket holds in front, as a water bucket does; else it drops the item.',
    [{ type: 'minecraft:empty_bucket' }, DROP],
  ),
  entry(
    'dispense_spawn_mob',
    'Dispenser spawns a mob',
    'A dispenser holding a spawn egg makes its mob appear in front.',
    [{ type: 'minecraft:spawn_mob' }],
  ),
  entry(
    'dispense_ignite',
    'Dispenser lights a fire',
    'A dispenser sets fire to the block in front or lights TNT, a campfire or a candle there, as flint and steel does.',
    [{ type: 'minecraft:ignite' }],
  ),
];
