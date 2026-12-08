/**
 * B1085: redstone part 2 in a building (ADR 0138 D17): the parts' defaults from `@msm/sim`'s own
 * `partProperties`, what powers what naming power from above, what a slime block carries, the
 * template's item frames hung in **Run its redstone**, and the edge said as "Keeps going in
 * Minecraft".
 */
import { partProperties } from '@msm/sim';
import { describe, expect, it } from 'vitest';
import {
  carrySentence,
  completeState,
  FROM_ABOVE_SENTENCE,
  KEEPS_GOING,
  linkSentence,
  partSentence,
  RedstoneRun,
  redstonePartsOf,
  saidLine,
  stickyCarries,
  whatPowersWhat,
} from '../../../../../src/renderer/src/studios/structures/redstone-model';
import { facts, template } from './builds';

/** A piston powered only from the block above it: a lever on stone sends dust over its head. */
function poweredFromAbove() {
  return template(
    [3, 3, 1],
    [
      [1, 0, 0, 'minecraft:piston[extended=false,facing=east]'],
      [2, 0, 0, 'minecraft:stone'],
      [0, 1, 0, 'minecraft:stone'],
      [0, 2, 0, 'minecraft:lever[face=floor,facing=east,powered=false]'],
      [1, 2, 0, 'minecraft:redstone_wire[east=none,north=none,power=0,south=none,west=side]'],
    ],
  );
}

/** A piston pushing a slime block with stone on top and planks in front. */
function slimePush() {
  return template(
    [3, 2, 1],
    [
      [0, 0, 0, 'minecraft:piston[extended=false,facing=east]'],
      [1, 0, 0, 'minecraft:slime_block'],
      [1, 1, 0, 'minecraft:stone'],
      [2, 0, 0, 'minecraft:oak_planks'],
    ],
  );
}

describe('redstone part 2 in a building', () => {
  it('fills a part’s missing properties with @msm/sim’s own defaults', () => {
    for (const name of [
      'minecraft:redstone_torch',
      'minecraft:observer',
      'minecraft:sticky_piston',
      'minecraft:light_weighted_pressure_plate',
      'minecraft:sculk_sensor',
    ]) {
      const family = redstonePartsOf(template([1, 1, 1], [[0, 0, 0, name]]), facts)[0]?.family;
      const state = completeState({ name, properties: {} }, family, facts);
      expect(state.properties).toEqual(partProperties(facts, name)?.defaults);
    }
    expect(
      completeState({ name: 'minecraft:observer', properties: { facing: 'up' } }, 'observer', facts)
        .properties.facing,
    ).toBe('up');
    expect(completeState({ name: 'minecraft:stone', properties: {} }, undefined, facts)).toEqual({
      name: 'minecraft:stone',
      properties: {},
    });
  });

  it('says a piston is also powered from the block above it, and names it in what powers what', () => {
    const parts = redstonePartsOf(poweredFromAbove(), facts);
    const piston = parts.find((part) => part.family === 'piston');
    if (piston === undefined) throw new Error('No piston');
    expect(partSentence(piston, facts)).toContain(FROM_ABOVE_SENTENCE);
    expect(partSentence(piston)).not.toContain(FROM_ABOVE_SENTENCE);
    const links = whatPowersWhat(poweredFromAbove(), facts);
    expect(links).toHaveLength(1);
    expect(links[0]?.fromAbove?.has('1,0,0')).toBe(true);
    expect(linkSentence(links[0] as (typeof links)[number])).toBe(
      'The lever at 0, 2, 0 reaches the piston at 1, 0, 0 (powered from the block above it).',
    );
  });

  it('lists what a slime block carries when a piston pushes it', () => {
    const [carry] = stickyCarries(slimePush(), facts);
    expect(carry?.piston?.pos).toEqual([0, 0, 0]);
    expect(carry?.carries.map((one) => one.name)).toEqual(['stone', 'oak planks']);
    expect(carrySentence(carry as NonNullable<typeof carry>)).toBe(
      'Carries the stone at 1, 1, 0 and the oak planks at 2, 0, 0 when the piston at 0, 0, 0 pushes it.',
    );
    const alone = stickyCarries(template([1, 1, 1], [[0, 0, 0, 'minecraft:honey_block']]), facts);
    expect(alone).toHaveLength(1);
    expect(carrySentence(alone[0] as NonNullable<(typeof alone)[number]>)).toContain(
      'No piston of this building moves it',
    );
  });

  it('hangs the template’s item frames in the run', () => {
    const data = {
      ...(template(
        [3, 1, 1],
        [
          [0, 0, 0, 'minecraft:comparator[facing=east,mode=compare,powered=false]'],
          [1, 0, 0, 'minecraft:stone'],
        ],
      ) as object),
      entities: [
        {
          blockPos: [2, 0, 0],
          pos: [2.97, 0.5, 0.5],
          nbt: { id: 'minecraft:item_frame', Facing: 5, Item: { id: 'minecraft:stone' } },
        },
      ],
    };
    const run = new RedstoneRun({ facts, data });
    const frames = run.engine.frames?.() ?? [];
    expect(frames).toHaveLength(1);
    expect(frames[0]?.pos).toEqual(run.toArea([2, 0, 0]));
    expect(frames[0]?.item).toBe('minecraft:stone');
  });

  it('says what reaches the edge as "Keeps going in Minecraft"', () => {
    expect(
      saidLine(
        'blocks a piston would move past the edge of the area: the push stops at the edge here, in Minecraft it may keep going (RL14)',
      ),
    ).toBe(
      `${KEEPS_GOING}: blocks a piston would move past the edge of the area: the push stops at the edge here, in Minecraft it may keep going.`,
    );
    expect(saidLine('A bell rung (RL12)')).toBe('Only in Minecraft: a bell rung.');
  });
});
