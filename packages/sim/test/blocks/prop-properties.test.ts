/**
 * A vanilla prop takes its properties and default state from the measured rows when the area has
 * the facts (B1179), so a state set by a command keeps what the block state file does not list: a
 * light block's level, a stair's facing, a furnace's `lit` (`sim-parity`'s light and furnace
 * scenarios).
 */
import type { PreviewFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalWorldSource, rowProperties } from '../../src/index.js';
import { builtInTargets } from '../lower-fixture.js';

const targets = await builtInTargets();

describe.each(targets.map((target) => [target.id, target] as const))('on %s', (_id, target) => {
  let facts: PreviewFacts;

  beforeAll(async () => {
    facts = (await (target as Target).loadPreviewFacts?.()) as PreviewFacts;
  });

  const area = (withFacts: boolean) => {
    const s = new LocalWorldSource({
      files: new Map(),
      target: target as never,
      seed: 1,
      logLimit: 100,
    });
    if (withFacts) s.setStateFacts(facts);
    return s;
  };

  const run = (s: LocalWorldSource, line: string) =>
    s.functions.runLine(line, { as: null, at: { x: 0, y: 0, z: 0 }, quiet: true });

  it('reads the default state of a row', () => {
    const rows = facts.blockStates.blocks['minecraft:furnace'];
    expect(rows).toBeDefined();
    const furnace = rowProperties(rows as NonNullable<typeof rows>);
    expect(furnace.defaults).toMatchObject({ facing: 'north', lit: 'false' });
    expect([...(furnace.properties.lit ?? [])].sort()).toEqual(['false', 'true']);
  });

  it('keeps the properties a command sets on a prop', () => {
    const s = area(true);
    run(s, 'setblock ~1 ~1 ~1 minecraft:light[level=7]');
    run(s, 'setblock ~3 ~1 ~3 minecraft:stone_stairs[facing=east,half=bottom]');
    run(s, 'setblock ~2 ~0 ~2 minecraft:furnace[facing=south]');
    expect(s.world.get({ x: 1, y: 1, z: 1 })?.properties.level).toBe('7');
    expect(s.catalogue.lightOf(s.world.get({ x: 1, y: 1, z: 1 }) as never)).toBe(7);
    expect(s.world.get({ x: 3, y: 1, z: 3 })?.properties).toMatchObject({
      facing: 'east',
      half: 'bottom',
    });
    expect(s.world.get({ x: 2, y: 0, z: 2 })?.properties).toMatchObject({
      facing: 'south',
      lit: 'false',
    });
  });

  it('makes a prop met before the facts again with its measured properties', () => {
    const s = area(false);
    run(s, 'setblock ~1 ~1 ~1 minecraft:light[level=7]');
    expect(s.world.get({ x: 1, y: 1, z: 1 })?.properties.level).toBeUndefined();
    s.setStateFacts(facts);
    run(s, 'setblock ~1 ~1 ~1 minecraft:light[level=7]');
    expect(s.world.get({ x: 1, y: 1, z: 1 })?.properties.level).toBe('7');
  });
});
