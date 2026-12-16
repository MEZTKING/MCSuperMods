/**
 * The redstone engine in Try it (plan brief B902): the local source runs the target's facts in
 * the game's phases, tells the engine of every change it did not make, hands vanilla parts used by
 * hand and the Power tool to it, powers command blocks with a travelling signal, and fires a
 * project block's `on_powered` and `on_unpowered` on a real signal. Vanilla parts work without
 * the client jar (their properties from the facts, F7).
 */

import type { Json, RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { LocalWorldSource, RedstoneFlow, RedstoneThings, Vibrations } from '../../src/index.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { FAKE_TARGET } from '../blocks/helpers.js';
import { EV, evFiles } from '../events/helpers.js';
import { redstoneOf, targetsWith, targetsWithout } from '../targets-with.js';

let targets: { id: string; redstone: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await targetsWith(redstoneOf)).map((one: Target) => ({
    id: one.id,
    redstone: one.redstone as RedstoneFacts,
  }));
});

const EMITTER: Json = { format: 1, components: { 'msm:redstone': { emit: 15 } } };

function source(redstone: RedstoneFacts | undefined, extra: Record<string, Json> = {}) {
  const files = evFiles({ [`msm/${EV}/block/emitter.json`]: EMITTER, ...extra });
  const target = { ...FAKE_TARGET, ...(redstone === undefined ? {} : { redstone }) } as never;
  const area = new LocalWorldSource({ files, target, seed: 3, logLimit: 100_000 });
  return area;
}

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const ticks = (area: LocalWorldSource, count: number): void => {
  for (let i = 0; i < count; i++) area.tick();
};
const state = (name: string, properties: Record<string, string> = {}): BlockState => ({
  name,
  properties,
});
const lit = (area: LocalWorldSource, pos: BlockPos): string | undefined =>
  area.world.get(pos)?.properties.lit;

/** A lever at (2,0,4), dust from x=3 to x=7 and a lamp at x=8, on the floor. */
function leverLine(area: LocalWorldSource): void {
  const { catalogue } = area;
  area.world.set(
    at(2, 0, 4),
    catalogue.withProperties(catalogue.blockFor('minecraft:lever')?.defaultState as BlockState, {
      face: 'floor',
    }),
  );
  for (let x = 3; x <= 7; x++) {
    area.world.set(
      at(x, 0, 4),
      catalogue.blockFor('minecraft:redstone_wire')?.defaultState as BlockState,
    );
  }
  area.world.set(
    at(8, 0, 4),
    catalogue.blockFor('minecraft:redstone_lamp')?.defaultState as BlockState,
  );
}

describe('redstone in Try it', () => {
  it('gives a vanilla part its properties and the game defaults from the facts without a jar (F7)', () => {
    for (const target of targets) {
      const area = source(target.redstone);
      const repeater = area.catalogue.blockFor('minecraft:repeater');
      expect(repeater?.properties.delay).toEqual(['1', '2', '3', '4']);
      expect(repeater?.defaultState.properties).toMatchObject({
        delay: '1',
        locked: 'false',
        powered: 'false',
      });
      expect(area.catalogue.blockFor('minecraft:redstone_torch')?.defaultState.properties).toEqual({
        lit: 'true',
      });
      expect(area.catalogue.blockFor('minecraft:hopper')?.defaultState.properties).toMatchObject({
        enabled: 'true',
        facing: 'down',
      });
      expect(
        area.catalogue.blockFor('minecraft:redstone_wire')?.defaultState.properties,
      ).toMatchObject({
        north: 'none',
        power: '0',
      });
    }
  });

  it('carries a lever by hand along dust to a lamp, and the lamp goes out after its off delay', () => {
    for (const target of targets) {
      const area = source(target.redstone);
      leverLine(area);
      area.tick();
      area.act({ type: 'use', pos: at(2, 0, 4), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
      expect(area.world.get(at(2, 0, 4))?.properties.powered).toBe('true');
      area.tick();
      expect(lit(area, at(8, 0, 4))).toBe('true');
      expect([3, 4, 5, 6, 7].map((x) => area.redstone.strengthOf(at(x, 0, 4)))).toEqual([
        15, 14, 13, 12, 11,
      ]);
      area.act({ type: 'use', pos: at(2, 0, 4), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
      const off = target.redstone.timing.lampOff;
      ticks(area, off - 1);
      expect(lit(area, at(8, 0, 4))).toBe('true');
      area.tick();
      expect(lit(area, at(8, 0, 4))).toBe('false');
      expect(area.lines.some((line) => line.text.includes('lever'))).toBe(true);
    }
  });

  it('runs nothing without redstone facts (the parts stay props)', () => {
    const area = source(undefined);
    leverLine(area);
    area.tick();
    area.act({ type: 'use', pos: at(2, 0, 4), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
    ticks(area, 3);
    expect(lit(area, at(8, 0, 4))).not.toBe('true');
  });

  it('runs nothing on a built-in target that leaves the redstone facts out (B1375c)', async () => {
    for (const target of await targetsWithout(redstoneOf)) {
      const files = evFiles({ [`msm/${EV}/block/emitter.json`]: EMITTER });
      const area = new LocalWorldSource({ files, target, seed: 3, logLimit: 100_000 });
      leverLine(area);
      area.tick();
      area.act({ type: 'use', pos: at(2, 0, 4), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
      ticks(area, 3);
      expect(lit(area, at(8, 0, 4)), target.id).not.toBe('true');
    }
  });

  it('lights a lamp with the Power tool through the engine', () => {
    for (const target of targets) {
      const area = source(target.redstone);
      area.world.set(
        at(5, 0, 5),
        area.catalogue.blockFor('minecraft:redstone_lamp')?.defaultState as BlockState,
      );
      area.tick();
      area.act({ type: 'tool', tool: 'power', pos: at(5, 0, 5) });
      expect(lit(area, at(5, 0, 5))).toBe('true');
      area.act({ type: 'tool', tool: 'power', pos: at(5, 0, 5) });
      ticks(area, target.redstone.timing.lampOff);
      expect(lit(area, at(5, 0, 5))).toBe('false');
    }
  });

  it("powers a lamp from a project block's emit and fires a project block's on_powered on a real signal (F10)", () => {
    for (const target of targets) {
      const area = source(target.redstone);
      area.world.set(
        at(5, 0, 5),
        area.catalogue.blockFor('minecraft:redstone_lamp')?.defaultState as BlockState,
      );
      area.world.set(
        at(9, 0, 5),
        area.catalogue.blockFor(`${EV}:lamp`)?.defaultState as BlockState,
      );
      area.tick();
      area.world.set(at(6, 0, 5), state(`${EV}:emitter`));
      area.tick();
      expect(lit(area, at(5, 0, 5))).toBe('true');
      const fired = () =>
        area.trace.filter((entry) => entry.trigger === 'block:msm:redstone.on_powered').length;
      expect(fired()).toBe(0);
      area.world.set(at(8, 0, 5), state(`${EV}:emitter`));
      area.tick();
      expect(area.world.get(at(9, 0, 5))?.properties.powered).toBe('true');
      expect(fired()).toBe(1);
      area.world.set(at(8, 0, 5), null);
      area.tick();
      expect(area.world.get(at(9, 0, 5))?.properties.powered).toBe('false');
      expect(area.trace.some((entry) => entry.trigger === 'block:msm:redstone.on_unpowered')).toBe(
        true,
      );
    }
  });

  it('runs a command block on a signal that travels along dust (R19)', () => {
    for (const target of targets) {
      const area = source(target.redstone);
      area.chat('/scoreboard objectives add n dummy');
      area.chat('/setblock 9 0 4 minecraft:command_block{Command:"scoreboard players add #t n 1"}');
      const { catalogue } = area;
      area.world.set(
        at(2, 0, 4),
        catalogue.withProperties(
          catalogue.blockFor('minecraft:lever')?.defaultState as BlockState,
          { face: 'floor' },
        ),
      );
      for (let x = 3; x <= 8; x++) {
        area.world.set(
          at(x, 0, 4),
          catalogue.blockFor('minecraft:redstone_wire')?.defaultState as BlockState,
        );
      }
      area.tick();
      area.act({ type: 'use', pos: at(2, 0, 4), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
      ticks(area, 3);
      expect(area.functions.state.score('#t', 'n')).toBe(1);
    }
  });

  it('forgets everything waiting when the area is cleared', () => {
    for (const target of targets) {
      const area = source(target.redstone);
      leverLine(area);
      area.tick();
      area.act({ type: 'use', pos: at(2, 0, 4), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
      area.tick();
      area.act({ type: 'clear' });
      expect(area.redstone.partCount?.()).toBe(0);
      expect(area.redstone.trace()).toEqual([]);
      ticks(area, 5);
      expect([...area.world.blocks()]).toEqual([]);
    }
  });

  it('reaches the stubs of the later engine work in the fluid tick and entities phases (B1079)', () => {
    const target = targets[0] as { redstone: RedstoneFacts };
    const area = source(target.redstone);
    const flow = vi.spyOn(RedstoneFlow.prototype, 'tick');
    const things = vi.spyOn(RedstoneThings.prototype, 'tick');
    const heard = vi.spyOn(Vibrations.prototype, 'heard');
    try {
      leverLine(area);
      ticks(area, 3);
      expect(flow).toHaveBeenCalledTimes(3);
      expect(things).toHaveBeenCalledTimes(3);
      area.act({ type: 'use', pos: at(2, 0, 4), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
      area.tick();
      expect(heard).toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('runs summoned things in the engine: an item onto a plate, lightning on a rod (B1084)', () => {
    for (const target of targets) {
      const area = source(target.redstone);
      const { catalogue } = area;
      area.world.set(
        at(5, 0, 5),
        catalogue.blockFor('minecraft:oak_pressure_plate')?.defaultState as BlockState,
      );
      area.world.set(
        at(8, 0, 5),
        catalogue.withProperties(
          catalogue.blockFor('minecraft:lightning_rod')?.defaultState as BlockState,
          { facing: 'up' },
        ),
      );
      area.tick();
      area.chat('/summon minecraft:item 5.5 2 5.5 {Item:{id:"minecraft:stone",count:1}}');
      const things = area.functions.state.games.things;
      const item = [...things.values()].find((one) => one.type === 'minecraft:item');
      expect(item, target.id).toBeDefined();
      ticks(area, target.redstone.things?.itemFallFrom2Ticks ?? 0);
      expect(area.world.get(at(5, 0, 5))?.properties.powered, `${target.id} plate`).toBe('false');
      area.tick();
      expect(area.world.get(at(5, 0, 5))?.properties.powered, `${target.id} plate`).toBe('true');
      // The item lies on the ground where it fell.
      expect(item?.pos.y, target.id).toBe(0);
      area.chat('/summon minecraft:lightning_bolt 8.5 1 8.5');
      area.chat('/summon minecraft:lightning_bolt 8.5 1 5.5');
      area.tick();
      expect(area.world.get(at(8, 0, 5))?.properties.powered, `${target.id} rod`).toBe('true');
      ticks(area, 2);
      expect(
        [...things.values()].some((one) => one.type === 'minecraft:lightning_bolt'),
        `${target.id} the bolts are gone`,
      ).toBe(false);
      area.chat('/kill @e[type=minecraft:item]');
      ticks(area, target.redstone.things?.plateRecheckTicks ?? 0);
      expect(area.world.get(at(5, 0, 5))?.properties.powered, `${target.id} let go`).toBe('false');
    }
  });

  it('piles dropped items on a floor and lets them fall over air (B1084, the B726 generator)', () => {
    for (const target of targets) {
      const area = source(target.redstone);
      area.world.set(at(5, 3, 5), state('minecraft:stone'));
      area.tick();
      const items = () =>
        [...area.functions.state.games.things.values()].filter(
          (one) => one.type === 'minecraft:item',
        );
      const drop = (x: number) =>
        area.chat(`/summon minecraft:item ${x}.5 4 5.5 {Item:{id:"minecraft:stone",count:1}}`);
      // On the floor: each drop lies where it was summoned and the next one joins its pile.
      for (let i = 0; i < 3; i++) {
        drop(5);
        ticks(area, 20);
      }
      const pile = items().filter((one) => one.pos.x === 5.5);
      expect(
        pile.map((one) => [one.pos.y, one.data.Item]),
        target.id,
      ).toEqual([[4, { id: 'minecraft:stone', count: 3 }]]);
      // Over air: each drop falls away before the next, so none piles where it was summoned.
      for (let i = 0; i < 3; i++) {
        drop(9);
        ticks(area, 20);
      }
      const fallen = items().filter((one) => one.pos.x === 9.5);
      expect(fallen.length, target.id).toBe(3);
      expect(
        fallen.every((one) => one.pos.y < 3),
        target.id,
      ).toBe(true);
    }
  });

  it('pours a vanilla source from a bucket with its line (B1082 pour)', () => {
    const target = targets[0] as { redstone: RedstoneFacts };
    const area = source(target.redstone);
    area.tick();
    area.act({
      type: 'use',
      pos: at(4, 0, 4),
      face: 'up',
      hit: { x: 0.5, y: 1, z: 0.5 },
      item: 'minecraft:water_bucket',
    });
    expect(area.world.get(at(4, 1, 4))?.name).toBe('minecraft:water');
    const texts = area.lines.map((line) => line.text);
    expect(texts).toContain('You poured water at 4, 1, 4.');
    expect(texts.some((text) => text.includes('stay where you pour'))).toBe(false);
  });
});
