/**
 * What B1214's dispense cases on the game (`fixtures/redstone-parity/builds/dispense.json`, ADR
 * 0149 D4) changed in the preview's dispense behaviours: a project block's item reads **When a
 * dispenser uses it** from the block's `item` settings, as the runtime does; an item that is no
 * bucket passes over `empty_bucket`; the fire a dispenser lights is the game's placed state. The
 * cases themselves are played by `../redstone-parity.test.ts`.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type DispenseFront,
  decideDispense,
  RedstoneEngineImpl,
  readDispenseBook,
} from '../../src/redstone/index.js';
import type { BlockPos, BlockState, SimFiles } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { builtInTargets } from '../lower-fixture.js';

let targets: readonly Target[] = [];
beforeAll(async () => {
  targets = await builtInTargets();
});

const withFacts = (): readonly Target[] =>
  targets.filter((target) => target.items?.dispenseBehaviours !== undefined);

const files = (entries: Record<string, unknown>): SimFiles =>
  new Map(Object.entries(entries).map(([path, json]) => [path, JSON.stringify(json)]));

const AIR: DispenseFront = { block: undefined, properties: {}, container: false, mob: false };
const PLACE = { 'msm:components': { 'minecraft:dispense_behavior': [{ type: 'place_block' }] } };

describe('dispense behaviours after the game (B1214)', () => {
  it("reads a project block's item settings, by the block's id or the item's own", () => {
    for (const target of withFacts()) {
      const book = readDispenseBook(
        files({
          'msm/demo/block/placed.json': { format: 1, item: { components: PLACE } },
          'msm/demo/block/vine.json': { format: 1, item: { components: PLACE, id: 'demo:seeds' } },
          'msm/demo/block/plain.json': { format: 1 },
        }),
        target.items?.dispenseBehaviours,
        target.folders.dataSince?.dispense_behavior,
      );
      const types = (item: string) => book?.behaviourOf(item).entries.map((entry) => entry.type);
      expect(types('demo:placed'), target.id).toEqual(['place_block']);
      expect(types('demo:seeds')).toEqual(['place_block']);
      // The block whose item has another id keeps no setting under its own id.
      expect(types('demo:vine')).toEqual(types('minecraft:stone'));
      expect(types('demo:plain')).toEqual(types('minecraft:stone'));
    }
  });

  it('passes over emptying a bucket for an item that is no bucket, and says other buckets', () => {
    const pour = {
      own: true,
      entries: [
        { type: 'empty_bucket', settings: {} },
        { type: 'drop_item', settings: {} },
      ],
    };
    expect(decideDispense(pour, 'demo:pour', AIR)).toMatchObject({ act: 'drop' });
    expect(decideDispense(pour, 'minecraft:powder_snow_bucket', AIR)).toMatchObject({
      kind: 'said',
    });
    expect(decideDispense(pour, 'minecraft:water_bucket', AIR)).toMatchObject({
      act: 'empty_bucket',
    });
  });

  it('says shooting a project item, which the game keeps when it is no projectile', () => {
    const shoot = { own: true, entries: [{ type: 'shoot_projectile', settings: {} }] };
    expect(decideDispense(shoot, 'demo:shooting', AIR)).toMatchObject({ kind: 'said' });
    expect(decideDispense(shoot, 'minecraft:arrow', AIR)).toMatchObject({ act: 'shoot_arrow' });
    expect(decideDispense(shoot, 'minecraft:snowball', AIR)).toMatchObject({ act: 'shoot_other' });
  });

  it('lights the fire as the game places it on a floor', () => {
    for (const target of withFacts()) {
      const facts = target.redstone as RedstoneFacts;
      const world = new SimWorld(6, 4, 6);
      const book = readDispenseBook(
        files({
          'msm/demo/item/lighter.json': {
            components: {
              'msm:components': { 'minecraft:dispense_behavior': [{ type: 'ignite' }] },
            },
          },
        }),
        target.items?.dispenseBehaviours,
        target.folders.dataSince?.dispense_behavior,
      );
      const engine = new RedstoneEngineImpl({
        facts,
        world,
        project: {
          dispense: () => (book === undefined ? undefined : { book, blockOf: () => null }),
        },
      });
      const put = (pos: BlockPos, name: string, properties: Record<string, string> = {}) => {
        const state: BlockState = { name, properties };
        const before = world.get(pos);
        world.set(pos, state);
        engine.onBlockChanged(pos, before ?? undefined, state);
      };
      const run = (ticks: number) => {
        for (let i = 0; i < ticks; i++) for (const phase of facts.phases) engine.tick(phase);
      };
      for (let x = 0; x < 6; x++)
        for (let z = 0; z < 6; z++) put({ x, y: 0, z }, 'minecraft:stone');
      put({ x: 2, y: 1, z: 2 }, 'minecraft:dispenser', { facing: 'east', triggered: 'false' });
      world.setBlockEntity(
        { x: 2, y: 1, z: 2 },
        {
          Items: [{ Slot: 0, id: 'demo:lighter', count: 1 }],
        },
      );
      run(1);
      put({ x: 2, y: 1, z: 1 }, 'minecraft:redstone_block');
      run(6);
      expect(world.get({ x: 3, y: 1, z: 2 }), target.id).toEqual({
        name: 'minecraft:fire',
        properties: {
          age: '0',
          east: 'false',
          north: 'false',
          south: 'false',
          up: 'false',
          west: 'false',
        },
      });
    }
  });
});
