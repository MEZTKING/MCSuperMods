/**
 * Pistons in the redstone engine, part 2 (plan brief B1079; ADR 0138 D7, D8, D10): slime and honey
 * moving what they stick to, the push limit counted over the whole structure, quasi-connectivity
 * acting only on a neighbour update, parts dropping off a moved block, and the stubs the later
 * briefs fill called in their phases; and, after the B1076 spike (plan brief B1092), which changes
 * wake a quasi-connected part (R25, R26), what sticks and what stops a push (R28 to R30), parts by
 * `attached.outcomes` (R31), the torch's burnout and relight (R33), the priority rules (R34), a
 * block set by a command (R39), a carried observer landing, and the hooks for B1082 and B1084.
 * The game's own traces of these rules are played by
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
import { diodeTickPriority } from '../../src/redstone/parts/repeater.js';
import type { RedstoneChangeCause } from '../../src/redstone/types.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

let targets: { id: string; facts: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await targetsWith(redstoneOf)).map((one: Target) => ({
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
  const put = (
    pos: BlockPos,
    name: string,
    properties: Record<string, string> = {},
    cause?: RedstoneChangeCause,
  ): void => {
    const state: BlockState = { name: `minecraft:${name}`, properties };
    const before = world.get(pos);
    world.set(pos, state);
    engine.onBlockChanged(pos, before ?? undefined, state, cause);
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
      expect(plan, id).toEqual({ ok: false, why: 'will_not_move', at: at(3, 2, 2) });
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

  it('breaks both halves of a door whose lower half a push breaks (B1186b)', () => {
    for (const { id, facts } of targets) {
      const a = area(facts, [8, 6, 6]);
      a.put(at(1, 1, 2), 'piston', piston('east'));
      a.put(at(2, 1, 2), 'stone');
      a.put(at(3, 1, 2), 'oak_door', { half: 'lower', facing: 'north' });
      a.put(at(3, 2, 2), 'oak_door', { half: 'upper', facing: 'north' });
      const plan = resolveStructure(a.engine, at(1, 1, 2), 5, true);
      expect(plan.ok && plan.breaks, id).toEqual([at(3, 1, 2), at(3, 2, 2)]);
      a.put(at(0, 1, 2), 'redstone_block');
      a.run(4);
      expect(a.name(at(3, 1, 2)), id).toBe('stone');
      expect(a.name(at(3, 2, 2)), id).toBe('air');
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

describe('quasi-connectivity woken by what R25 names (B1092)', () => {
  it('wakes on a block placed beside, not on a lamp beside lighting or a diagonal block', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(5, 1, 5), 'piston', piston('east'));
      a.put(at(6, 1, 5), 'stone');
      // A lamp beside the piston, lit by a lever on its far side.
      a.put(at(5, 1, 4), 'redstone_lamp', { lit: 'false' });
      a.put(at(5, 1, 3), 'lever', { face: 'floor', facing: 'north', powered: 'false' });
      a.run(1);
      a.put(at(5, 3, 5), 'redstone_block');
      a.run(3);
      a.engine.use(at(5, 1, 3), PLAYER);
      a.run(3);
      expect(a.prop(at(5, 1, 4), 'lit'), id).toBe('true');
      expect(a.prop(at(5, 1, 5), 'extended'), `${id} lamp_beside`).toBe('false');
      a.put(at(4, 2, 4), 'stone');
      a.run(3);
      expect(a.prop(at(5, 1, 5), 'extended'), `${id} diagonal_block`).toBe('false');
      a.put(at(4, 1, 5), 'stone');
      a.run(3);
      expect(a.prop(at(5, 1, 5), 'extended'), `${id} beside`).toBe('true');
    }
  });
});

describe('sticking and structures after the spike (R28 to R30, B1092)', () => {
  it('leaves glazed terracotta and an extended piston beside slime, and carries a retracted one', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(2, 2, 5), 'sticky_piston', piston('east'));
      a.put(at(3, 2, 5), 'slime_block');
      a.put(at(3, 3, 5), 'white_glazed_terracotta', { facing: 'north' });
      a.put(at(3, 2, 6), 'piston', piston('south'));
      a.put(at(3, 2, 4), 'piston', { extended: 'true', facing: 'up' });
      a.put(at(3, 3, 4), 'piston_head', { facing: 'up', short: 'false', type: 'normal' });
      a.run(1);
      const plan = resolveStructure(a.engine, at(2, 2, 5), 5, true);
      expect(plan.ok, id).toBe(true);
      const moved = plan.ok ? plan.moves.map((one) => a.name(one.from)).sort() : [];
      expect(moved, id).toEqual(['piston', 'slime_block']);
    }
  });

  it('does not push into a block moving there, nor try again when it lands', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      // A piston pushes stone south into (4, 2, 6) while another pushes a slime block east into it.
      a.put(at(4, 2, 4), 'piston', piston('south'));
      a.put(at(4, 2, 5), 'stone');
      a.put(at(2, 2, 6), 'sticky_piston', piston('east'));
      a.put(at(3, 2, 6), 'slime_block');
      a.run(1);
      a.put(at(4, 3, 4), 'redstone_block');
      a.run(1);
      expect(a.name(at(4, 2, 6)), id).toBe('moving_piston');
      a.put(at(1, 2, 6), 'redstone_block');
      a.run(5);
      expect(a.name(at(4, 2, 6)), id).toBe('stone');
      expect(a.prop(at(2, 2, 6), 'extended'), id).toBe('false');
      // The next update that reaches it does.
      a.put(at(2, 2, 7), 'stone');
      a.run(3);
      expect(a.prop(at(2, 2, 6), 'extended'), id).toBe('true');
    }
  });

  it('takes a project block by its type, through the project’s `blockType`', () => {
    for (const { id, facts } of targets) {
      const sweep = facts.pistons.sweep?.project;
      if (sweep === undefined) continue;
      const stays = Object.entries(sweep).find(([, one]) => one.push === 'stays')?.[0];
      expect(stays, id).toBeDefined();
      const world = new SimWorld(8, 6, 8);
      const engine = new RedstoneEngineImpl({
        facts,
        world,
        project: { blockType: (state) => (state.name === 'demo:block' ? stays : undefined) },
      });
      world.set(at(2, 2, 2), { name: 'minecraft:piston', properties: piston('east') });
      world.set(at(3, 2, 2), { name: 'demo:block', properties: {} });
      expect(resolveStructure(engine, at(2, 2, 2), 5, true), id).toMatchObject({
        ok: false,
        why: 'will_not_move',
      });
    }
  });
});

describe('parts on a moved block by `attached.outcomes` (R31, B1092)', () => {
  it('drops a ceiling lever and a hanging lantern at once, keeps a sign and a carpet on top', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(2, 3, 5), 'piston', piston('east'));
      a.put(at(3, 3, 5), 'stone');
      a.put(at(3, 2, 5), 'lever', { face: 'ceiling', facing: 'north', powered: 'false' });
      a.put(at(2, 3, 2), 'piston', piston('east'));
      a.put(at(3, 3, 2), 'stone');
      a.put(at(3, 2, 2), 'lantern', { hanging: 'true', waterlogged: 'false' });
      a.put(at(2, 3, 8), 'piston', piston('east'));
      a.put(at(3, 3, 8), 'stone');
      a.put(at(3, 4, 8), 'oak_sign', { rotation: '0', waterlogged: 'false' });
      a.put(at(2, 3, 10), 'piston', piston('east'));
      a.put(at(3, 3, 10), 'stone');
      a.put(at(3, 4, 10), 'white_carpet');
      a.run(1);
      for (const z of [5, 2, 8, 10]) a.put(at(1, 3, z), 'redstone_block');
      a.run(1);
      expect(a.name(at(3, 2, 5)), id).toBe('air');
      expect(a.name(at(3, 2, 2)), id).toBe('air');
      a.run(2);
      expect(a.name(at(4, 3, 8)), id).toBe('stone');
      expect(a.name(at(3, 4, 8)), id).toBe('oak_sign');
      expect(a.name(at(3, 4, 10)), id).toBe('white_carpet');
    }
  });

  it('stops the push at a sign on the pushed face, and lets a rail ride slime', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(2, 3, 5), 'piston', piston('east'));
      a.put(at(3, 3, 5), 'stone');
      a.put(at(4, 3, 5), 'oak_wall_sign', { facing: 'east', waterlogged: 'false' });
      expect(resolveStructure(a.engine, at(2, 3, 5), 5, true), id).toMatchObject({ ok: false });
      a.put(at(2, 3, 2), 'sticky_piston', piston('east'));
      a.put(at(3, 3, 2), 'slime_block');
      a.put(at(3, 4, 2), 'rail', { shape: 'north_south', waterlogged: 'false' });
      const plan = resolveStructure(a.engine, at(2, 3, 2), 5, true);
      expect(plan.ok && plan.moves.map((one) => a.name(one.from)).sort(), id).toEqual([
        'rail',
        'slime_block',
      ]);
    }
  });
});

describe('the torch burning out (R33, B1092)', () => {
  it('burns out on the 8th off within the window and lights again by itself after the relight time', () => {
    for (const { id, facts } of targets) {
      const relight = facts.torchBurnout.relightCheckAfter;
      if (facts.torchBurnout.windowTicks === undefined || relight === undefined) continue;
      const a = area(facts);
      a.put(at(5, 0, 5), 'stone');
      a.put(at(5, 1, 5), 'redstone_torch', { lit: 'true' });
      a.run(3);
      let lastOff = 0;
      let tick = 0;
      for (let i = 0; i < facts.torchBurnout.offsBeforeBurnout; i++) {
        a.put(at(5, 0, 5), 'redstone_block');
        a.run(3);
        tick += 3;
        lastOff = tick;
        a.put(at(5, 0, 5), 'stone');
        a.run(3);
        tick += 3;
      }
      expect(a.prop(at(5, 1, 5), 'lit'), id).toBe('false');
      expect(
        a.lines.some((line) => line.includes('burns out')),
        id,
      ).toBe(true);
      expect(
        a.said.some((line) => line === 'a burnt-out redstone torch smoking is only in Minecraft'),
        id,
      ).toBe(true);
      // A neighbour changing does not light it sooner.
      a.put(at(6, 1, 5), 'stone');
      a.run(relight - (tick - lastOff) - 10);
      expect(a.prop(at(5, 1, 5), 'lit'), id).toBe('false');
      a.run(12);
      expect(a.prop(at(5, 1, 5), 'lit'), id).toBe('true');
    }
  });
});

describe('the priority rules (R34, B1092)', () => {
  it('gives a repeater facing a diode -3, one turning on -1, a comparator facing a diode -1', () => {
    for (const { id, facts } of targets) {
      const rules = facts.priorities.rules;
      if (rules === undefined) continue;
      const a = area(facts);
      const of = (part: 'repeater' | 'comparator', when: string) =>
        rules.find((rule) => (rule.part === part || rule.part === undefined) && rule.when === when)
          ?.priority;
      expect(diodeTickPriority(a.engine, 'repeater', true, true), id).toBe(
        of('repeater', 'facing_diode'),
      );
      expect(diodeTickPriority(a.engine, 'repeater', false, true), id).toBe(
        of('repeater', 'turning_on'),
      );
      expect(diodeTickPriority(a.engine, 'comparator', true, false), id).toBe(
        of('comparator', 'facing_diode'),
      );
      expect(diodeTickPriority(a.engine, 'comparator', false, true), id).toBe(
        of('comparator', 'otherwise'),
      );
      // R34 did not measure a repeater turning off: B900's value.
      expect(diodeTickPriority(a.engine, 'repeater', false, false), id).toBe(
        a.engine.facts.diodePriority('repeater', false, true),
      );
    }
  });
});

describe('a block set by a command (R39, B1092)', () => {
  it('updates only a lever’s own neighbours, not those of the block it is on', () => {
    for (const { id, facts } of targets) {
      for (const cause of ['command', 'player'] as const) {
        const a = area(facts);
        a.put(at(5, 1, 5), 'stone');
        a.put(at(6, 1, 5), 'redstone_lamp', { lit: 'false' });
        a.run(2);
        a.put(at(4, 1, 5), 'lever', { face: 'wall', facing: 'west', powered: 'true' }, cause);
        a.run(1);
        expect(a.prop(at(6, 1, 5), 'lit'), `${id} ${cause}`).toBe(String(cause === 'player'));
        // The next update that reaches the lamp lights it.
        a.put(at(6, 1, 4), 'stone');
        a.run(1);
        expect(a.prop(at(6, 1, 5), 'lit'), `${id} ${cause}`).toBe('true');
      }
    }
  });

  it('lights a lamp beside a redstone block, and a repeater set powered updates the block in front', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(5, 1, 5), 'redstone_lamp', { lit: 'false' });
      a.put(at(5, 1, 7), 'stone');
      a.put(at(5, 2, 7), 'redstone_torch', { lit: 'true' });
      a.run(2);
      a.put(at(4, 1, 5), 'redstone_block', {}, 'command');
      a.put(
        at(4, 1, 7),
        'repeater',
        { delay: '1', facing: 'west', locked: 'false', powered: 'true' },
        'command',
      );
      a.run(1);
      expect(a.prop(at(5, 1, 5), 'lit'), id).toBe('true');
      a.run(2);
      expect(a.prop(at(5, 2, 7), 'lit'), id).toBe('false');
    }
  });
});

describe('a carried observer landing (B1092)', () => {
  it('lands unpowered: a powered one turns off at once, an unpowered one fires after its delay', () => {
    for (const { id, facts } of targets) {
      const delay = facts.timing.observerDelay;
      const a = area(facts);
      a.put(at(2, 2, 5), 'sticky_piston', piston('east'));
      a.put(at(3, 2, 5), 'slime_block');
      a.put(at(3, 3, 5), 'observer', { facing: 'up', powered: 'true' });
      a.put(at(2, 2, 3), 'sticky_piston', piston('east'));
      a.put(at(3, 2, 3), 'slime_block');
      a.put(at(3, 3, 3), 'observer', { facing: 'up', powered: 'false' });
      a.run(1);
      a.put(at(1, 2, 5), 'redstone_block');
      a.put(at(1, 2, 3), 'redstone_block');
      a.run(1 + facts.timing.pistonMove);
      expect(a.name(at(4, 3, 5)), id).toBe('observer');
      expect(a.prop(at(4, 3, 5), 'powered'), id).toBe('false');
      expect(a.prop(at(4, 3, 3), 'powered'), id).toBe('false');
      a.run(delay);
      expect(a.prop(at(4, 3, 3), 'powered'), id).toBe('true');
    }
  });
});

describe('the hooks for water and vibrations (B1092)', () => {
  it('tells the flow of every block change and the vibrations of each with its cause', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const a = area(facts);
    const changed = vi.spyOn(RedstoneFlow.prototype, 'changed');
    const heard = vi.spyOn(Vibrations.prototype, 'heard');
    a.put(at(5, 1, 5), 'stone', {}, 'command');
    expect(changed).toHaveBeenCalledWith(a.engine, at(5, 1, 5));
    expect(heard.mock.calls.at(-1)?.[4]).toBe('command');
    a.put(at(2, 1, 2), 'piston', piston('east'));
    a.put(at(3, 1, 2), 'stone');
    a.run(1);
    heard.mockClear();
    a.put(at(1, 1, 2), 'redstone_block', {}, 'player');
    a.run(3);
    const causes = heard.mock.calls.map((call) => call[4]);
    expect(causes).toContain('player');
    expect(causes).toContain('piston');
  });
});
