/**
 * Which vanilla blocks open a working screen in Try it (B1165), and their shapes.
 */
import { describe, expect, it } from 'vitest';
import { vanillaScreenOf } from '../../src/index.js';

describe('vanillaScreenOf (B1165)', () => {
  it('opens chests, barrels, shulker boxes, hoppers, dispensers and droppers as containers', () => {
    expect(vanillaScreenOf('minecraft:chest')).toMatchObject({ layout: 'chest', rows: 3 });
    expect(vanillaScreenOf('minecraft:barrel')).toMatchObject({ layout: 'chest', rows: 3 });
    expect(vanillaScreenOf('minecraft:shulker_box')).toMatchObject({ keepContents: true });
    expect(vanillaScreenOf('minecraft:light_blue_shulker_box')).toMatchObject({
      keepContents: true,
    });
    expect(vanillaScreenOf('minecraft:hopper')).toMatchObject({ rows: 1, columns: 5 });
    expect(vanillaScreenOf('minecraft:dropper')).toMatchObject({ layout: 'dispenser' });
    expect(vanillaScreenOf('minecraft:dispenser')).toMatchObject({ rows: 3, columns: 3 });
  });

  it('opens the three furnaces and the crafting table', () => {
    for (const menu of ['furnace', 'smoker', 'blast_furnace']) {
      expect(vanillaScreenOf(`minecraft:${menu}`)).toEqual({
        kind: 'machine',
        menu,
        power: 'fuel',
      });
    }
    expect(vanillaScreenOf('minecraft:crafting_table')).toEqual({ kind: 'crafting' });
  });

  it('leaves out the trapped chest, other screens and project blocks', () => {
    for (const block of [
      'minecraft:trapped_chest',
      'minecraft:ender_chest',
      'minecraft:brewing_stand',
      'minecraft:stonecutter',
      'minecraft:smithing_table',
      'minecraft:stone',
      'demo:chest',
      'chest',
    ]) {
      expect(vanillaScreenOf(block), block).toBeUndefined();
    }
  });
});
