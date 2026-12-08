/**
 * Pistons in the redstone engine, part 2 (plan brief B1079; ADR 0138 D7, D8, D10): slime and honey
 * moving what they stick to, the push limit counted over the whole structure, quasi-connectivity
 * acting only on a neighbour update, parts dropping off a moved block, and the stubs the later
 * briefs fill called in their phases. The game's own traces of these rules are played by
 * `spike-traces.test.ts` and `../redstone-parity.test.ts`; these tests pin each rule alone, on both
 * targets' facts.
 */

import type { RedstoneFacts, RedstonePhaseName, Target } from '@msm/plugin-api';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PLAYER } from '../../src/events/actions.js';
import {
  ItemFrames,
  RedstoneEngineImpl,
  RedstoneFlow,
  RedstoneThings,
  resolveStructure,
  Vibrations,
} from '../../src/redstone/index.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { builtInTargets } from '../lower-fixture.js';

let targets: { id: string; facts: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await builtInTargets()).map((one: Target) => ({
    id: one.id,
    facts: one.redstone as RedstoneFacts,
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

/** A small area with an engine over it, and plain helpers to build and run it. */
function area(facts: RedstoneFacts, size: readonly [number, number, number] = [24, 8, 12]) {
  const world = new SimWorld(size[0], size[1], size[2]);
  const lines: string[] = [];
  const said: string[] = [];
  let phaseNow: RedstonePhaseName | 'outside' = 'outside';
  const engine = new RedstoneEngineImpl({
    facts,
    world,
    log: { info: (text) => lines.push(text), onlyInMinecraft: (what) => said.push(what) },
  });
  const put = (pos: BlockPos, name: string, properties: Record<string, string> = {}): void => {
    const state: BlockState = { name: `minecraft:${name}`, properties };
    const before = world.get(pos);
    world.set(pos, state);
    engine.onBlockChanged(pos, before ?? undefined, state);
  };
  const remove = (pos: BlockPos): void => {
    const before = world.get(pos);
    world.set(pos, null);
    engine.onBlockChanged(pos, before ?? undefined, undefined);
  };
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      for (const phase of facts.phases) {
        phaseNow = phase;
        engine.tick(phase);
      }
      phaseNow = 'outside';
    }
  };
  const name = (pos: BlockPos): string => world.get(pos)?.name.replace('minecraft:', '') ?? 'air';
  const prop = (pos: BlockPos, key: string): string | undefined => world.get(pos)?.properties[key];
  return { world, engine, lines, said, put, remove, run, name, prop, phase: () => phaseNow };
}

const piston = (facing: string) => ({ extended: 'false', facing });

describe('slime and honey sticking with the push limit (D8)', () => {
  it('moves what a slime block sticks to, but honey and an immovable neighbour, and pulls it back', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(2, 2, 5), 'sticky_piston', piston('east'));
      a.put(at(3, 2, 5), 'slime_block');
      a.put(at(3, 3, 5), 'stone');
      a.put(at(3, 2, 6), 'glass');
      a.put(at(3, 2, 4), 'honey_block');
      a.put(at(3, 1, 5), 'obsidian');
      a.put(at(4, 2, 5), 'stone');
      a.run(1);
      a.put(at(1, 2, 5), 'redstone_block');
      a.run(1);
      for (const pos of [at(4, 2, 5), at(4, 3, 5), at(4, 2, 6), at(5, 2, 5)]) {
        expect(a.name(pos), `${id} ${JSON.stringify(pos)}`).toBe('moving_piston');
      }
      a.run(2);
      expect(a.name(at(3, 2, 5)), id).toBe('piston_head');
      expect(a.name(at(4, 2, 5)), id).toBe('slime_block');
      expect(a.name(at(4, 3, 5)), id).toBe('stone');
      expect(a.name(at(4, 2, 6)), id).toBe('glass');
      expect(a.name(at(5, 2, 5)), id).toBe('stone');
      // Slime and honey do not stick; an immovable neighbour is left behind.
      expect(a.name(at(3, 2, 4)), id).toBe('honey_block');
      expect(a.name(at(3, 1, 5)), id).toBe('obsidian');
      expect(
        a.lines.some((line) => line.includes('slime and honey taking their neighbours')),
        id,
      ).toBe(true);
      a.remove(at(1, 2, 5));
      a.run(3);
      expect(a.prop(at(2, 2, 5), 'extended'), id).toBe('false');
      expect(a.name(at(3, 2, 5)), id).toBe('slime_block');
      expect(a.name(at(3, 3, 5)), id).toBe('stone');
      expect(a.name(at(3, 2, 6)), id).toBe('glass');
      expect(a.name(at(4, 2, 5)), id).toBe('stone');
      expect(a.name(at(5, 2, 5)), id).toBe('air');
      expect(
        a.said.some((line) => line.includes('slime')),
        id,
      ).toBe(false);
    }
  });

  it('counts the whole structure toward the push limit: 12 move, a 13th stops the push', () => {
    for (const { id, facts } of targets) {
      const limit = facts.pistons.pushLimit;
      for (const total of [limit, limit + 1]) {
        const a = area(facts, [limit + 8, 8, 8]);
        a.put(at(1, 2, 3), 'piston', piston('east'));
        // A slime block with one stone on top and a line in front: total blocks in all.
        a.put(at(2, 2, 3), 'slime_block');
        a.put(at(2, 3, 3), 'stone');
        for (let i = 0; i < total - 2; i++) a.put(at(3 + i, 2, 3), 'stone');
        a.run(1);
        const plan = resolveStructure(a.engine, at(1, 2, 3), 5, true);
        if (total <= limit) {
          expect(plan.ok && plan.moves.length, `${id} ${total}`).toBe(total);
        } else {
          expect(plan, `${id} ${total}`).toEqual({ ok: false, why: 'too_many' });
        }
        a.put(at(0, 2, 3), 'redstone_block');
        a.run(3);
        expect(a.prop(at(1, 2, 3), 'extended'), `${id} ${total}`).toBe(String(total <= limit));
        expect(a.name(at(2, 3, 3)), `${id} ${total}`).toBe(total <= limit ? 'air' : 'stone');
      }
    }
  });

  it('breaks what breaks in the way, stops at a block that will not move and at the edge', () => {
    for (const { id, facts } of targets) {
      const a = area(facts, [8, 6, 6]);
      a.put(at(1, 2, 2), 'piston', piston('east'));
      a.put(at(2, 2, 2), 'slime_block');
      a.put(at(3, 2, 2), 'cobweb');
      let plan = resolveStructure(a.engine, at(1, 2, 2), 5, true);
      expect(plan.ok && plan.breaks.length, id).toBe(1);
      a.put(at(3, 2, 2), 'obsidian');
      plan = resolveStructure(a.engine, at(1, 2, 2), 5, true);
      expect(plan, id).toEqual({ ok: false, why: 'will_not_move' });
      a.remove(at(3, 2, 2));
      for (let x = 3; x < 8; x++) a.put(at(x, 2, 2), 'stone');
      plan = resolveStructure(a.engine, at(1, 2, 2), 5, true);
      expect(plan, id).toEqual({ ok: false, why: 'edge' });
      a.put(at(0, 2, 2), 'redstone_block');
      a.run(2);
      expect(a.prop(at(1, 2, 2), 'extended'), id).toBe('false');
      expect(
        a.said.some((line) => line.includes('edge of the area')),
        id,
      ).toBe(true);
    }
  });

  it('moves slime and honey like any block, and says so, on a target without the sticking facts', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const { sticking: _gone, ...pistons } = facts.pistons;
    const a = area({ ...facts, pistons });
    a.put(at(2, 2, 5), 'piston', piston('east'));
    a.put(at(3, 2, 5), 'slime_block');
    a.put(at(3, 3, 5), 'stone');
    a.put(at(1, 2, 5), 'redstone_block');
    a.run(3);
    expect(a.name(at(4, 2, 5))).toBe('slime_block');
    expect(a.name(at(3, 3, 5))).toBe('stone');
    expect(a.said.some((line) => line.includes('slime and honey'))).toBe(true);
  });
});

describe('quasi-connectivity (D7)', () => {
  it('acts on power from above only on a neighbour update, then holds until the next one', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(5, 1, 5), 'piston', piston('east'));
      a.put(at(6, 1, 5), 'stone');
      a.run(1);
      // Power two blocks up: the space above is powered, but no block next to the piston changed.
      a.put(at(5, 3, 5), 'redstone_block');
      a.run(5);
      expect(a.prop(at(5, 1, 5), 'extended'), id).toBe('false');
      // A block placed beside it is the update.
      a.put(at(4, 1, 5), 'stone');
      a.run(3);
      expect(a.prop(at(5, 1, 5), 'extended'), id).toBe('true');
      expect(a.name(at(7, 1, 5)), id).toBe('stone');
      expect(
        a.lines.some((line) =>
          line.includes('powered from the block above it (quasi-connectivity)'),
        ),
        id,
      ).toBe(true);
      // The power goes: still out until a block next to it changes.
      a.remove(at(5, 3, 5));
      a.run(5);
      expect(a.prop(at(5, 1, 5), 'extended'), id).toBe('true');
      a.put(at(5, 1, 4), 'stone');
      a.run(3);
      expect(a.prop(at(5, 1, 5), 'extended'), id).toBe('false');
      expect(
        a.said.some((line) => line.includes('quasi')),
        id,
      ).toBe(false);
    }
  });

  it('pulls back at once when its own power goes, whatever woke it', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(5, 1, 5), 'piston', piston('east'));
      // A lever on a stone two blocks behind it powers it through the stone (strongly).
      a.put(at(4, 1, 5), 'stone');
      a.put(at(3, 1, 5), 'lever', { face: 'wall', facing: 'west', powered: 'false' });
      a.run(1);
      a.engine.use(at(3, 1, 5), PLAYER);
      a.run(3);
      expect(a.prop(at(5, 1, 5), 'extended'), id).toBe('true');
      a.engine.use(at(3, 1, 5), PLAYER);
      a.run(3);
      expect(a.prop(at(5, 1, 5), 'extended'), id).toBe('false');
    }
  });

  it('runs droppers from above only where the facts name them', () => {
    for (const { id, facts } of targets) {
      for (const named of [false, true]) {
        const quasi = {
          ...facts.quasiConnectivity,
          // Since plugin API 1.42.0 the targets name droppers (R26); without them here for `false`.
          parts: [
            ...(facts.quasiConnectivity.parts ?? []).filter((part) => part !== 'dropper'),
            ...(named ? ['dropper' as const] : []),
          ],
        };
        const a = area({ ...facts, quasiConnectivity: quasi });
        a.put(at(5, 1, 5), 'dropper', { facing: 'east', triggered: 'false' });
        a.run(1);
        a.put(at(5, 3, 5), 'redstone_block');
        a.put(at(4, 1, 5), 'stone');
        a.run(1);
        expect(a.prop(at(5, 1, 5), 'triggered'), `${id} ${named}`).toBe(String(named));
      }
    }
  });
});

describe('parts dropping off a moved block (D10)', () => {
  it('drops a lever on the side of a pushed block and on the side of a base that extends', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(2, 1, 5), 'piston', piston('east'));
      a.put(at(3, 1, 5), 'stone');
      // A lever hanging on the stone's north side, and one on the piston's south side.
      a.put(at(3, 1, 4), 'lever', { face: 'wall', facing: 'north', powered: 'false' });
      a.put(at(2, 1, 6), 'lever', { face: 'wall', facing: 'south', powered: 'false' });
      a.run(1);
      a.put(at(1, 1, 5), 'redstone_block');
      a.run(1);
      expect(a.name(at(3, 1, 4)), id).toBe('air');
      expect(a.name(at(2, 1, 6)), id).toBe('air');
      expect(
        a.lines.some((line) => line === 'The lever drops off the block it was on.'),
        id,
      ).toBe(true);
      a.run(2);
      expect(a.name(at(4, 1, 5)), id).toBe('stone');
    }
  });

  it('keeps the parts where the facts say nothing of them', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const { attached: _gone, ...rest } = facts;
    const a = area(rest as RedstoneFacts);
    a.put(at(2, 1, 5), 'piston', piston('east'));
    a.put(at(3, 1, 5), 'stone');
    a.put(at(3, 1, 4), 'lever', { face: 'wall', facing: 'north', powered: 'false' });
    a.put(at(1, 1, 5), 'redstone_block');
    a.run(3);
    expect(a.name(at(3, 1, 4))).toBe('lever');
  });

  it('drops a part later when the facts say so', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const later = {
      ...facts,
      attached: { parts: { lever: { faces: ['side'] as const, drops: true, dropsAfterTicks: 2 } } },
    } as RedstoneFacts;
    const a = area(later);
    a.put(at(2, 1, 5), 'piston', piston('east'));
    a.put(at(3, 1, 5), 'stone');
    a.put(at(3, 1, 4), 'lever', { face: 'wall', facing: 'north', powered: 'false' });
    a.run(1);
    a.put(at(1, 1, 5), 'redstone_block');
    a.run(1);
    expect(a.name(at(3, 1, 4))).toBe('lever');
    a.run(2);
    expect(a.name(at(3, 1, 4))).toBe('air');
  });
});

describe('the stubs later briefs fill', () => {
  it('calls frames, flow, things and vibrations in their phases, doing nothing yet', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const a = area(facts);
    const flowIn: string[] = [];
    const thingsIn: string[] = [];
    vi.spyOn(RedstoneFlow.prototype, 'tick').mockImplementation(() => {
      flowIn.push(a.phase());
    });
    vi.spyOn(RedstoneThings.prototype, 'tick').mockImplementation(() => {
      thingsIn.push(a.phase());
    });
    const heard = vi.spyOn(Vibrations.prototype, 'heard');
    const frames = vi.spyOn(ItemFrames.prototype, 'reading');
    a.run(2);
    expect(flowIn).toEqual(['fluid_ticks', 'fluid_ticks']);
    expect(thingsIn).toEqual(['entities', 'entities']);
    // A comparator reading through stone into an empty cell asks the frames.
    a.put(at(5, 1, 4), 'stone');
    a.put(at(5, 1, 5), 'comparator', { facing: 'north', mode: 'compare', powered: 'false' });
    a.run(2);
    expect(heard).toHaveBeenCalled();
    expect(frames).toHaveBeenCalled();
    const framePos = frames.mock.calls[0]?.[1];
    expect(framePos).toEqual(at(5, 1, 3));
    expect(a.prop(at(5, 1, 5), 'powered')).toBe('false');
  });
});

describe('the shelf read by a comparator (B909, `comparator.shelf`)', () => {
  it('gives the measured 1, 3 and 7 from its back, and nothing from its front', () => {
    for (const { id, facts } of targets) {
      const shelf = facts.comparator.shelf;
      if (shelf === undefined) continue;
      const block = facts.parts.shelf.blocks[0] as string;
      for (const one of shelf.measured) {
        const a = area(facts);
        const pos = at(5, 1, 5);
        a.put(pos, block, { facing: 'north', powered: 'false', side_chain: 'unconnected' });
        a.world.setBlockEntity(pos, {
          Items: one.slots.map((slot) => ({ Slot: slot, id: 'minecraft:stone', count: 1 })),
        });
        // North-facing: its back is south (3), its front north (2).
        expect(a.engine.analog(pos, 3), `${id} ${one.slots.join(',')}`).toBe(one.signal);
        expect(a.engine.analog(pos, 2), `${id} front`).toBe(0);
      }
      expect(
        shelf.measured.map((one) => one.signal),
        id,
      ).toEqual([1, 3, 7]);
    }
  });
});
