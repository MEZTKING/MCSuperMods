/**
 * B1095 (after B1087): commands that land in one Try it tick go through the redstone engine one
 * at a time, in order. The game updates neighbours at each `setblock` and `fill`, so a piston set
 * beside a stone, with a redstone block set two above it afterwards, stays in: the stone's update
 * reached the piston before the redstone block was there, and the redstone block's own update does
 * not reach a piston two below it (R25, R39). Read together, the stone's update would find the
 * piston powered from the block above it and push.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalWorldSource } from '../../src/index.js';
import type { BlockPos } from '../../src/types.js';
import { FAKE_TARGET } from '../blocks/helpers.js';
import { evFiles } from '../events/helpers.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

let targets: { id: string; redstone: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await targetsWith(redstoneOf)).map((one: Target) => ({
    id: one.id,
    redstone: one.redstone as RedstoneFacts,
  }));
});

function area(redstone: RedstoneFacts): LocalWorldSource {
  const target = { ...FAKE_TARGET, redstone } as never;
  return new LocalWorldSource({ files: evFiles({}), target, seed: 3, logLimit: 100_000 });
}

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const ticks = (source: LocalWorldSource, count: number): void => {
  for (let i = 0; i < count; i++) source.tick();
};
const extended = (source: LocalWorldSource): string | undefined =>
  source.world.get(at(5, 0, 5))?.properties.extended;

describe('commands in one tick, one at a time', () => {
  it('a piston set, a stone beside it and a redstone block two above it in one tick stays in', () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.tick();
      expect(source.chat('/setblock 5 0 5 minecraft:piston[facing=south]').result).toBe('ran');
      expect(source.chat('/setblock 5 0 6 minecraft:stone').result).toBe('ran');
      expect(source.chat('/setblock 5 2 5 minecraft:redstone_block').result).toBe('ran');
      ticks(source, 10);
      expect(extended(source), target.id).toBe('false');
      expect(source.world.get(at(5, 0, 6))?.name, target.id).toBe('minecraft:stone');
      // A block put down beside it is a neighbour change: the piston pushes the stone.
      source.chat('/setblock 6 0 5 minecraft:stone');
      ticks(source, 4);
      expect(extended(source), target.id).toBe('true');
      expect(source.world.get(at(5, 0, 7))?.name, target.id).toBe('minecraft:stone');
    }
  });

  it('runs a function’s lines one at a time too', () => {
    for (const target of targets) {
      const files = evFiles();
      files.set(
        'data/fx/function/build.mcfunction',
        [
          'setblock 5 0 5 minecraft:piston[facing=south]',
          'setblock 5 0 6 minecraft:stone',
          'setblock 5 2 5 minecraft:redstone_block',
        ].join('\n'),
      );
      const source = new LocalWorldSource({
        files,
        target: {
          ...FAKE_TARGET,
          folders: { ...FAKE_TARGET.folders, data: { tags: 'tags', function: 'function' } },
          redstone: target.redstone,
        } as never,
        seed: 3,
        logLimit: 100_000,
      });
      source.tick();
      expect(source.runFunction('fx:build').commands, target.id).toBe(3);
      expect(source.world.get(at(5, 2, 5))?.name, target.id).toBe('minecraft:redstone_block');
      ticks(source, 10);
      expect(extended(source), target.id).toBe('false');
    }
  });

  it('a fill beside it is a neighbour change as a setblock is', () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.tick();
      // The piston and the stone first; then one fill puts a redstone block two above the piston
      // and a stone beside it: the fill's stone wakes the piston, now powered from above.
      source.chat('/setblock 5 0 5 minecraft:piston[facing=south]');
      source.chat('/setblock 5 0 6 minecraft:stone');
      source.chat('/fill 5 2 5 5 2 5 minecraft:redstone_block');
      source.chat('/fill 4 0 5 4 0 5 minecraft:stone');
      ticks(source, 4);
      expect(extended(source), target.id).toBe('true');
    }
  });
});
