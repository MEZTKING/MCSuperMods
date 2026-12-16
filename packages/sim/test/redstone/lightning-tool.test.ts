/**
 * Try it's Lightning tool powers a lightning rod (B1094, after B1084): its bolt goes to the
 * redstone engine as a summoned `lightning_bolt`, which strikes the block under it, powers a rod
 * for `things.lightningRodTicks` and is drawn for its tick; without the engine's things the tool
 * scrapes as before.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalWorldSource } from '../../src/index.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { FAKE_TARGET, testFiles } from '../blocks/helpers.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

let targets: { id: string; redstone: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await targetsWith(redstoneOf)).map((one: Target) => ({
    id: one.id,
    redstone: one.redstone as RedstoneFacts,
  }));
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

function withRod(redstone: RedstoneFacts | undefined): LocalWorldSource {
  const target = { ...FAKE_TARGET, ...(redstone === undefined ? {} : { redstone }) } as never;
  const area = new LocalWorldSource({ files: new Map(testFiles()), target, logLimit: 100_000 });
  const { catalogue } = area;
  area.world.set(
    at(8, 0, 5),
    catalogue.withProperties(
      catalogue.blockFor('minecraft:lightning_rod')?.defaultState as BlockState,
      { facing: 'up' },
    ),
  );
  area.tick();
  return area;
}

const strike = (area: LocalWorldSource, pos: BlockPos): void =>
  area.act({ type: 'tool', tool: 'lightning', pos });

describe("Try it's Lightning tool", () => {
  it('powers a lightning rod through the engine, for as long as a summoned bolt does', () => {
    for (const target of targets) {
      const area = withRod(target.redstone);
      expect(area.world.get(at(8, 0, 5))?.properties.powered, target.id).toBe('false');
      strike(area, at(8, 0, 5));
      // The bolt stands on the rod until the engine's entities phase strikes.
      const bolt = (area.redstone.thingViews?.() ?? []).find(
        (one) => one.kind === 'lightning_bolt',
      );
      expect(bolt?.pos, target.id).toEqual({ x: 8.5, y: 1, z: 5.5 });
      area.tick();
      const rod = area.world.get(at(8, 0, 5));
      expect(rod?.name.endsWith('lightning_rod'), target.id).toBe(true);
      expect(rod?.properties.powered, `${target.id} rod`).toBe('true');
      expect(area.lines.map((line) => line.text)).toContain('Lightning strikes the lightning rod.');
      const lasts =
        target.redstone.things?.lightningRodTicks ?? target.redstone.timing.lightningRod;
      for (let i = 0; i < lasts + 2; i++) area.tick();
      expect(area.world.get(at(8, 0, 5))?.properties.powered, `${target.id} off`).toBe('false');
      expect(area.redstone.thingViews?.() ?? [], `${target.id} the bolt is gone`).toEqual([]);
    }
  });

  it('strikes a block that is no rod without powering anything', () => {
    const target = targets[0] as { redstone: RedstoneFacts };
    const area = withRod(target.redstone);
    area.world.set(at(3, 0, 3), { name: 'minecraft:stone', properties: {} });
    strike(area, at(3, 0, 3));
    area.tick();
    expect(area.world.get(at(8, 0, 5))?.properties.powered).toBe('false');
    expect(area.lines.map((line) => line.text)).toContain('Lightning struck Stone.');
  });

  it('sends no bolt to an engine that runs no things', () => {
    const area = withRod(undefined);
    strike(area, at(8, 0, 5));
    expect(area.redstone.thingViews?.() ?? []).toEqual([]);
  });
});
