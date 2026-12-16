/**
 * Dispense behaviours in the preview (ADR 0149 D4; plan brief B1212): the book of behaviours read
 * from the target's facts and a project's lowered files, the entry that happens with what stands in
 * front, and a powered dispenser or dropper playing it in the redstone engine on each target that
 * has the facts. The parity cases on the game are B1214's.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DISPENSE_TYPE_WORDS,
  type DispenseFront,
  type DispenseHost,
  decideDispense,
  itemMatches,
  MOB_DISPENSE_TYPES,
  PLAYED_DISPENSE_TYPES,
  RedstoneEngineImpl,
  readDispenseBook,
} from '../../src/redstone/index.js';
import type { BlockPos, BlockState, SimFiles } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

let targets: readonly Target[] = [];
beforeAll(async () => {
  targets = await targetsWith(redstoneOf);
});

/** The targets whose game has dispense behaviours. */
const withFacts = (): readonly Target[] =>
  targets.filter((target) => target.items?.dispenseBehaviours !== undefined);

const files = (entries: Record<string, unknown>): SimFiles =>
  new Map(Object.entries(entries).map(([path, json]) => [path, JSON.stringify(json)]));

const AIR: DispenseFront = { block: undefined, properties: {}, container: false, mob: false };
const front = (block: string, extra: Partial<DispenseFront> = {}): DispenseFront => ({
  ...AIR,
  block,
  ...extra,
});

describe('the book of dispense behaviours', () => {
  it('is there exactly where the target has the facts and the folder', () => {
    expect(withFacts().length).toBeGreaterThan(0);
    for (const target of targets) {
      const book = readDispenseBook(
        new Map(),
        target.items?.dispenseBehaviours,
        target.folders.dataSince?.dispense_behavior,
      );
      expect(book !== undefined, target.id).toBe(target.items?.dispenseBehaviours !== undefined);
    }
  });

  it('gives vanilla items their behaviour by the facts, and every other item the fallback', () => {
    for (const target of withFacts()) {
      const facts = target.items?.dispenseBehaviours;
      const book = readDispenseBook(new Map(), facts, target.folders.dataSince?.dispense_behavior);
      const id = (item: string) => book?.behaviourOf(item).id;
      expect(id('minecraft:bucket'), target.id).toBe('minecraft:empty_bucket');
      expect(id('minecraft:water_bucket')).toBe('minecraft:filled_bucket');
      expect(id('minecraft:milk_bucket')).toBe(`minecraft:${facts?.fallback}`);
      expect(id('minecraft:arrow')).toBe('minecraft:default_projectile');
      expect(id('minecraft:oak_chest_boat')).toBe('minecraft:boat');
      expect(id('minecraft:moss_carpet')).toBe(`minecraft:${facts?.fallback}`);
      expect(id('minecraft:red_carpet')).toBe('minecraft:equipment');
      expect(id('minecraft:stone')).toBe(`minecraft:${facts?.fallback}`);
      expect(book?.dropper()?.entries.map((entry) => entry.type)).toEqual([
        'insert_into_container',
        'drop_item',
      ]);
    }
  });

  it("reads a project's behaviours, its items' settings and its own vanilla ids", () => {
    for (const target of withFacts()) {
      const folder = target.folders.dataSince?.dispense_behavior ?? '';
      const book = readDispenseBook(
        files({
          [`data/demo/${folder}/shoot.json`]: [
            {
              type: 'minecraft:shoot_projectile',
              power: 2,
              scale: 1,
              offset: [0, 0, 0],
              uncertainty: 1,
            },
          ],
          // A project file of a vanilla id replaces vanilla's.
          [`data/minecraft/${folder}/default.json`]: [{ type: 'minecraft:drop_item' }],
          'msm/demo/item/gun.json': {
            components: { 'msm:components': { 'minecraft:dispense_behavior': 'demo:shoot' } },
          },
          'msm/demo/item/torch.json': {
            components: { 'msm:components': { dispense_behavior: [{ type: 'ignite' }] } },
          },
          'msm/demo/item/plain.json': { components: {} },
        }),
        target.items?.dispenseBehaviours,
        folder,
      );
      const gun = book?.behaviourOf('demo:gun');
      expect(gun?.id).toBe('demo:shoot');
      expect(gun?.own).toBe(true);
      expect(gun?.entries[0]?.settings.power).toBe(2);
      expect(book?.behaviourOf('demo:torch')).toEqual({
        own: true,
        entries: [{ type: 'ignite', settings: {} }],
      });
      expect(book?.behaviourOf('demo:plain').entries.map((entry) => entry.type)).toEqual([
        'drop_item',
      ]);
      expect(book?.behaviourOf('minecraft:stone').own).toBe(true);
    }
  });

  it('matches item patterns in order, with endings and exceptions', () => {
    expect(itemMatches(['*_carpet', '!moss_carpet'], 'red_carpet')).toBe(true);
    expect(itemMatches(['*_carpet', '!moss_carpet'], 'moss_carpet')).toBe(false);
    expect(itemMatches(['bucket'], 'water_bucket')).toBe(false);
  });

  it('has words for every type of every target, and names the played and mob types among them', () => {
    for (const target of withFacts()) {
      const types = target.items?.dispenseBehaviours?.types.map((type) => type.id) ?? [];
      expect(Object.keys(DISPENSE_TYPE_WORDS).sort()).toEqual([...types].sort());
      for (const type of [...PLAYED_DISPENSE_TYPES, ...MOB_DISPENSE_TYPES]) {
        expect(types, type).toContain(type);
      }
    }
  });
});

describe('the entry that happens', () => {
  const entries = (...types: string[]) => ({
    own: false,
    entries: types.map((type) => ({ type, settings: {} })),
  });

  it('tries each entry in order and takes the first that can happen', () => {
    const bucket = entries('fill_bucket', 'drop_item');
    expect(decideDispense(bucket, 'minecraft:bucket', front('minecraft:water'))).toMatchObject({
      kind: 'act',
      index: 0,
      act: 'fill_bucket',
    });
    // A flowing cell is no source: the bucket is dropped.
    expect(
      decideDispense(
        bucket,
        'minecraft:bucket',
        front('minecraft:water', { properties: { level: '3' } }),
      ),
    ).toMatchObject({ kind: 'act', index: 1, act: 'drop' });
    const pour = entries('empty_bucket', 'drop_item');
    expect(decideDispense(pour, 'minecraft:lava_bucket', AIR)).toMatchObject({
      act: 'empty_bucket',
    });
    expect(decideDispense(pour, 'minecraft:water_bucket', front('minecraft:stone'))).toMatchObject({
      act: 'drop',
    });
  });

  it('lights fire in air, TNT, and an unlit campfire, and nothing else', () => {
    const flint = entries('ignite');
    expect(decideDispense(flint, 'minecraft:flint_and_steel', AIR)).toMatchObject({ act: 'fire' });
    expect(decideDispense(flint, 'x', front('minecraft:tnt'))).toMatchObject({ act: 'prime_tnt' });
    expect(
      decideDispense(flint, 'x', front('minecraft:campfire', { properties: { lit: 'false' } })),
    ).toMatchObject({ act: 'light' });
    expect(decideDispense(flint, 'x', front('minecraft:stone'))).toEqual({ kind: 'nothing' });
  });

  it('skips a mob type with nothing in front and says it with a mob there', () => {
    const fallback = entries('equip_sulfur_cube', 'drop_item');
    expect(decideDispense(fallback, 'minecraft:stone', AIR)).toMatchObject({ act: 'drop' });
    expect(decideDispense(fallback, 'minecraft:stone', { ...AIR, mob: true })).toMatchObject({
      kind: 'said',
      index: 0,
    });
  });

  it('passes over placing for an item that places no block, and says the rest', () => {
    const place = entries('place_block', 'drop_item');
    expect(decideDispense(place, 'minecraft:stick', AIR, null)).toMatchObject({ act: 'drop' });
    expect(decideDispense(place, 'minecraft:stone', AIR, undefined)).toMatchObject({
      act: 'place',
    });
    expect(decideDispense(entries('grow_plant'), 'minecraft:bone_meal', AIR)).toMatchObject({
      kind: 'said',
    });
    expect(
      decideDispense(
        entries('insert_into_container', 'drop_item'),
        'x',
        front('minecraft:chest', { container: true }),
      ),
    ).toMatchObject({ act: 'insert' });
  });
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

/** A small area with a dispenser at (2, 1, 2) facing east and an engine with the project's book. */
function area(target: Target, projectFiles: SimFiles = new Map()) {
  const facts = target.redstone as RedstoneFacts;
  const world = new SimWorld(12, 8, 12);
  const lines: string[] = [];
  const said: string[] = [];
  const book = readDispenseBook(
    projectFiles,
    target.items?.dispenseBehaviours,
    target.folders.dataSince?.dispense_behavior,
  );
  const host: DispenseHost | undefined =
    book === undefined
      ? undefined
      : {
          book,
          blockOf: (item) =>
            item === 'minecraft:stone' || item === 'demo:brick'
              ? { name: item, properties: {} }
              : null,
        };
  const engine = new RedstoneEngineImpl({
    facts,
    world,
    log: { info: (text) => lines.push(text), onlyInMinecraft: (what) => said.push(what) },
    project: { dispense: () => host },
  });
  const put = (pos: BlockPos, name: string, properties: Record<string, string> = {}): void => {
    const state: BlockState = { name: name.includes(':') ? name : `minecraft:${name}`, properties };
    const before = world.get(pos);
    world.set(pos, state);
    engine.onBlockChanged(pos, before ?? undefined, state);
  };
  for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) put(at(x, 0, z), 'stone');
  const run = (ticks = 1): void => {
    for (let i = 0; i < ticks; i++) for (const phase of facts.phases) engine.tick(phase);
  };
  const dispenser = at(2, 1, 2);
  const front = at(3, 1, 2);
  const fire = (family: 'dispenser' | 'dropper', items: string[]): void => {
    put(dispenser, family, { facing: 'east', triggered: 'false' });
    world.setBlockEntity(dispenser, {
      Items: items.map((id, slot) => ({ Slot: slot, id, count: 1 })),
    });
    run();
    put(at(2, 1, 1), 'redstone_block');
    run(6);
  };
  const items = (pos: BlockPos = dispenser): string[] =>
    ((world.blockEntity(pos)?.Items as { id: string; count: number }[] | undefined) ?? [])
      .filter((one) => one.count > 0)
      .map((one) => one.id);
  return { world, engine, lines, said, put, run, fire, items, front, dispenser };
}

describe('a powered dispenser plays the behaviour (B1212)', () => {
  it('pours a water bucket and keeps the empty bucket', () => {
    for (const target of withFacts()) {
      const a = area(target);
      a.fire('dispenser', ['minecraft:water_bucket']);
      expect(a.world.get(a.front)?.name, target.id).toBe('minecraft:water');
      expect(a.items()).toEqual(['minecraft:bucket']);
    }
  });

  it('fills an empty bucket from a water source', () => {
    for (const target of withFacts()) {
      const a = area(target);
      a.put(a.front, 'water', { level: '0' });
      a.fire('dispenser', ['minecraft:bucket']);
      expect(a.world.get(a.front)?.name ?? null, target.id).not.toBe('minecraft:water');
      expect(a.items()).toEqual(['minecraft:water_bucket']);
    }
  });

  it('places a block and drops an item that places none', () => {
    for (const target of withFacts()) {
      const folder = target.folders.dataSince?.dispense_behavior ?? '';
      const a = area(
        target,
        files({
          [`data/demo/${folder}/builder.json`]: [
            { type: 'minecraft:place_block' },
            { type: 'minecraft:drop_item' },
          ],
          'msm/demo/item/brick.json': {
            components: { 'msm:components': { 'minecraft:dispense_behavior': 'demo:builder' } },
          },
        }),
      );
      a.fire('dispenser', ['demo:brick']);
      expect(a.world.get(a.front)?.name, target.id).toBe('demo:brick');
      expect(a.items()).toEqual([]);
      // Stone names the fallback: it is thrown out as an item, not placed.
      const b = area(target);
      b.fire('dispenser', ['minecraft:stone']);
      expect(b.world.get(b.front)?.name ?? null).not.toBe('minecraft:stone');
      expect(b.engine.thingViews?.().map((thing) => thing.kind)).toEqual(['item']);
      expect(b.lines.some((line) => line.includes('throws out one stone'))).toBe(true);
    }
  });

  it('lights TNT in front with flint and steel, and keeps the flint', () => {
    for (const target of withFacts()) {
      const a = area(target);
      a.put(a.front, 'tnt');
      a.fire('dispenser', ['minecraft:flint_and_steel']);
      expect(a.world.get(a.front), target.id).toBeNull();
      expect(a.engine.thingViews?.().map((thing) => thing.kind)).toEqual(['tnt']);
      expect(a.items()).toEqual(['minecraft:flint_and_steel']);
    }
  });

  it('shoots an arrow as a thing and says a snowball', () => {
    for (const target of withFacts()) {
      const a = area(target);
      a.fire('dispenser', ['minecraft:arrow']);
      expect(
        a.engine.thingViews?.().map((thing) => thing.kind),
        target.id,
      ).toEqual(['arrow']);
      expect(a.items()).toEqual([]);
      const b = area(target);
      b.fire('dispenser', ['minecraft:snowball']);
      expect(b.said.some((what) => what.includes('other than an arrow'))).toBe(true);
    }
  });

  it('says what it cannot play, once, and does nothing more', () => {
    for (const target of withFacts()) {
      const a = area(target);
      a.fire('dispenser', ['minecraft:bone_meal']);
      expect(
        a.said.filter((what) => what.includes('bone meal')),
        target.id,
      ).toHaveLength(1);
      expect(a.items()).toEqual(['minecraft:bone_meal']);
    }
  });

  it("puts a dropper's item into the chest in front, by the dropper's behaviour", () => {
    for (const target of withFacts()) {
      const a = area(target);
      a.put(a.front, 'chest', { facing: 'north' });
      a.fire('dropper', ['minecraft:stone']);
      expect(a.items(a.front), target.id).toEqual(['minecraft:stone']);
      expect(a.items()).toEqual([]);
    }
  });

  it('keeps the older preview on a target without dispense behaviours', () => {
    for (const target of targets.filter((one) => one.items?.dispenseBehaviours === undefined)) {
      const a = area(target);
      a.fire('dispenser', ['minecraft:water_bucket']);
      expect(a.world.get(a.front), target.id).toBeNull();
      expect(a.said.some((what) => what.includes('other than an arrow'))).toBe(true);
    }
  });
});
