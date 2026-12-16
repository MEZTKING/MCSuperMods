/**
 * Water and lava in the redstone engine (plan brief B1082, ADR 0138 D12): the B1076 spike's nine
 * fluids cases (R36) play tick for tick on both targets, as recorded, at another place and turned
 * a quarter (the spike ran each at two places and in four turns, all the same); the rules the
 * cases do not reach (a drop nearby, part families, the other fluid, the area's edge, a project
 * fluid, no facts) hold; and the vanilla bucket's pour (`fluids/pour.ts`). B909's
 * `fluid_tick_phase` is played by `../redstone-parity.test.ts`.
 */

import type { RedstoneFacts, RedstoneFluidFlowFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { pourVanillaSource } from '../../src/fluids/pour.js';
import { fluidCellOf, holeSearch } from '../../src/redstone/flow.js';
import { createRedstoneEngine, RedstoneFactsIndex } from '../../src/redstone/index.js';
import type { RedstoneEngine } from '../../src/redstone/types.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { redstoneOf, targetsWith } from '../targets-with.js';
import { type B1076Case, loadB1076Cases, playB1076Case } from './b1076.js';
import { type PlayResult, turnCase } from './harness.js';

const NINE = [
  'fluid_spread',
  'fluid_fall',
  'fluid_recede',
  'fluid_infinite',
  'lava_spread',
  'water_parts',
  'lava_parts',
  'fluid_phase',
  'fluid_waterlogged',
];

let targets: readonly { id: string; facts: RedstoneFacts }[] = [];
beforeAll(async () => {
  targets = ((await targetsWith(redstoneOf)) as Target[]).map((target) => ({
    id: target.id,
    facts: target.redstone as RedstoneFacts,
  }));
});

function firstDifference(result: PlayResult): string | undefined {
  const first = result.mismatches[0];
  if (first !== undefined)
    return `tick ${first.tick} at ${first.pos}: game ${first.game}, engine ${first.engine}`;
  if (result.unplayable.length > 0) return `cannot play ${result.unplayable.join(', ')}`;
  return undefined;
}

const block = (name: string, properties: Record<string, string> = {}): BlockState => ({
  name: name.includes(':') ? name : `minecraft:${name}`,
  properties,
});

const water = (level = 0) => block('water', { level: String(level) });

/** A small area with a stone floor at y 0 and an engine over it. */
function area(facts: RedstoneFacts, size = 21) {
  const world = new SimWorld(size, 6, size);
  const lines: string[] = [];
  const said: string[] = [];
  const engine = createRedstoneEngine({
    facts,
    world,
    log: { info: (text) => lines.push(text), onlyInMinecraft: (what) => said.push(what) },
  });
  for (let x = 0; x < size; x++) {
    for (let z = 0; z < size; z++) world.set({ x, y: 0, z }, block('stone'));
  }
  engine.reset?.();
  const put = (pos: BlockPos, state: BlockState | null): void => {
    const before = world.get(pos);
    world.set(pos, state);
    engine.onBlockChanged(pos, before ?? undefined, state ?? undefined, 'player');
  };
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) for (const phase of facts.phases) engine.tick(phase);
  };
  return { world, engine, put, run, lines, said };
}

const at = (world: SimWorld, x: number, y: number, z: number) => world.get({ x, y, z });

describe('water and lava in the redstone engine (B1082)', () => {
  // Some seconds alone, more beside the other test files on a busy machine (5 s timed out).
  it('plays the B1076 spike’s nine fluids cases tick for tick on both targets', {
    timeout: 30_000,
  }, () => {
    const report: string[] = [];
    let played = 0;
    for (const { id, facts } of targets) {
      const cases = loadB1076Cases(id, 'fluids');
      expect(cases.map((one) => one.name).sort()).toEqual([...NINE].sort());
      for (const one of cases) {
        const turned = turnCase(one, { commands: true });
        expect(turned, one.name).toBeDefined();
        const runs: [string, B1076Case, { shift?: BlockPos }][] = [
          ['as recorded', one, {}],
          ['at another place', one, { shift: { x: 3, y: 0, z: 5 } }],
          ['turned 90', { ...one, ...turned } as B1076Case, {}],
        ];
        for (const [how, run, placement] of runs) {
          played++;
          const difference = firstDifference(playB1076Case(run, id, facts, placement));
          if (difference !== undefined) report.push(`${id} ${one.name} ${how}: ${difference}`);
        }
      }
    }
    console.log(`B1076 fluids cases: ${played - report.length} of ${played} runs match`);
    expect(report).toEqual([]);
  });

  it('runs the fluid ticks after the scheduled block ticks, in the facts’ own phases', () => {
    for (const { id, facts } of targets) {
      const flow = facts.fluidFlow as RedstoneFluidFlowFacts;
      expect(flow, id).toBeDefined();
      expect(facts.phases.indexOf(flow.phase), id).toBeGreaterThan(
        facts.phases.indexOf(flow.after),
      );
      expect(flow.phase).toBe('fluid_ticks');
    }
  });

  it('flows only towards a drop within its search, and every way when none is near', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const search = holeSearch('water');
    // A drop `search` blocks east of the source: only east.
    const near = area(facts);
    near.put({ x: 10 + search, y: 0, z: 10 }, null);
    near.put({ x: 10, y: 1, z: 10 }, water());
    near.run(5);
    expect(at(near.world, 11, 1, 10)?.properties.level).toBe('1');
    expect(at(near.world, 9, 1, 10)).toBeNull();
    expect(at(near.world, 10, 1, 9)).toBeNull();
    expect(at(near.world, 10, 1, 11)).toBeNull();
    // The water reaches the drop and falls into it.
    near.run(5 * search);
    expect(at(near.world, 10 + search, 0, 10)?.name).toBe('minecraft:water');
    // A drop two blocks further than the search finds: every way.
    const far = area(facts);
    far.put({ x: 10 + search + 2, y: 0, z: 10 }, null);
    far.put({ x: 10, y: 1, z: 10 }, water());
    far.run(5);
    for (const [x, z] of [
      [11, 10],
      [9, 10],
      [10, 9],
      [10, 11],
    ] as const) {
      expect(at(far.world, x, 1, z)?.properties.level, `${x},${z}`).toBe('1');
    }
  });

  it('a source in the air falls first, then spreads round itself, and a column falls on', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const falling = String(facts.fluidFlow?.water.fallingLevel);
    const { world, put, run } = area(facts);
    put({ x: 10, y: 4, z: 10 }, water());
    run(5);
    expect(at(world, 10, 3, 10)?.properties.level).toBe(falling);
    expect(at(world, 11, 4, 10)).toBeNull();
    // Over its own falling water a source spreads to its sides; flowing water over water does not.
    run(5);
    expect(at(world, 11, 4, 10)?.properties.level).toBe('1');
    expect(at(world, 10, 2, 10)?.properties.level).toBe(falling);
    expect(at(world, 11, 3, 10)).toBeNull();
    run(10);
    expect(at(world, 10, 1, 10)?.properties.level).toBe(falling);
    expect(at(world, 12, 4, 10)).toBeNull();
  });

  it('washes away the other blocks of a washed part’s family and stops at a stopping family', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const index = new RedstoneFactsIndex(facts);
    expect(index.familyOf('minecraft:oak_button')).toBe(index.familyOf('minecraft:stone_button'));
    expect(index.familyOf('minecraft:oak_pressure_plate')).toBe(
      index.familyOf('minecraft:stone_pressure_plate'),
    );
    const { world, put, run, lines } = area(facts);
    put(
      { x: 11, y: 1, z: 10 },
      block('oak_button', { face: 'floor', facing: 'north', powered: 'false' }),
    );
    put({ x: 9, y: 1, z: 10 }, block('oak_pressure_plate', { powered: 'false' }));
    put({ x: 10, y: 1, z: 10 }, water());
    run(5);
    expect(at(world, 11, 1, 10)?.name).toBe('minecraft:water');
    expect(at(world, 9, 1, 10)?.name).toBe('minecraft:oak_pressure_plate');
    expect(lines).toContain('The water washes the oak button away.');
  });

  it('says a block neither list names, and stops at it', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const { world, put, run, said } = area(facts);
    put({ x: 11, y: 1, z: 10 }, block('poppy'));
    put({ x: 10, y: 1, z: 10 }, water());
    run(5);
    expect(at(world, 11, 1, 10)?.name).toBe('minecraft:poppy');
    expect(said).toContain(
      'Water and lava may wash the poppy away; in the preview they stop at it',
    );
  });

  it('stops a block short of the other fluid, and says so', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const { world, put, run, said } = area(facts);
    put({ x: 8, y: 1, z: 10 }, block('lava', { level: '0' }));
    put({ x: 10, y: 1, z: 10 }, water());
    run(5);
    expect(at(world, 9, 1, 10)).toBeNull();
    expect(at(world, 11, 1, 10)?.properties.level).toBe('1');
    expect(said.some((line) => line.startsWith('Where water and lava meet'))).toBe(true);
  });

  it('says the area’s edge, recedes when the source goes and forgets everything on reset', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const { world, engine, put, run, said } = area(facts, 9);
    put({ x: 4, y: 1, z: 4 }, water());
    run(30);
    expect(at(world, 0, 1, 4)?.properties.level).toBe('4');
    expect(said).toContain(
      'Water and lava that reach the edge of the area keep flowing in Minecraft',
    );
    put({ x: 4, y: 1, z: 4 }, null);
    run(60);
    for (let x = 0; x < 9; x++) {
      for (let z = 0; z < 9; z++) expect(at(world, x, 1, z), `${x},${z}`).toBeNull();
    }
    put({ x: 4, y: 1, z: 4 }, water());
    engine.reset?.();
    run(10);
    expect(at(world, 5, 1, 4)).toBeNull();
  });

  it('does not run a project fluid, and says it without the facts', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const { world, put, run } = area(facts);
    put({ x: 10, y: 1, z: 10 }, block('test:goo', { level: '0' }));
    run(40);
    expect(at(world, 11, 1, 10)).toBeNull();
    const { fluidFlow: _gone, ...without } = facts;
    const bare = area(without as RedstoneFacts);
    bare.put({ x: 10, y: 1, z: 10 }, water());
    bare.run(10);
    expect(at(bare.world, 11, 1, 10)).toBeNull();
    expect(bare.said.some((line) => line.startsWith('Water and lava flow; the facts'))).toBe(true);
  });

  it('reads waterlogged blocks as water sources', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const flow = facts.fluidFlow as RedstoneFluidFlowFacts;
    expect(
      fluidCellOf(flow, block('ladder', { facing: 'east', waterlogged: 'true' })),
    ).toMatchObject({
      fluid: 'water',
      source: true,
    });
    expect(
      fluidCellOf(flow, block('ladder', { facing: 'east', waterlogged: 'false' })),
    ).toBeUndefined();
    expect(fluidCellOf(flow, water(3))).toMatchObject({ source: false, falling: false, level: 3 });
    expect(fluidCellOf(flow, water(8))).toMatchObject({ falling: true });
  });

  it('is the same twice', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const once = (): string => {
      const { world, put, run, engine } = area(facts);
      put({ x: 13, y: 0, z: 10 }, null);
      put({ x: 10, y: 1, z: 10 }, water());
      put({ x: 6, y: 1, z: 6 }, block('lava', { level: '0' }));
      run(120);
      return (
        JSON.stringify((engine as RedstoneEngine).trace()) +
        JSON.stringify(world.get({ x: 11, y: 1, z: 10 }))
      );
    };
    expect(once()).toBe(once());
  });
});

describe('the vanilla bucket’s pour (B1082)', () => {
  const grid = (cells: Record<string, BlockState>) => ({
    get: (pos: BlockPos) => cells[`${pos.x},${pos.y},${pos.z}`] ?? null,
    inBounds: (pos: BlockPos) =>
      pos.x >= 0 && pos.y >= 0 && pos.z >= 0 && pos.x < 8 && pos.y < 8 && pos.z < 8,
  });

  it('pours a source across the face, into air or a fluid', () => {
    const world = grid({ '1,1,1': block('stone'), '1,2,2': water(4) });
    expect(pourVanillaSource(world, 'minecraft:water_bucket', { x: 1, y: 1, z: 1 }, 'up')).toEqual({
      pos: { x: 1, y: 2, z: 1 },
      state: water(0),
      waterlogged: false,
      line: 'You poured water at 1, 2, 1.',
    });
    expect(
      pourVanillaSource(world, 'minecraft:lava_bucket', { x: 1, y: 2, z: 1 }, 'south')?.state,
    ).toEqual(block('lava', { level: '0' }));
  });

  it('fills a block that holds water, and never with lava', () => {
    const ladder = block('ladder', { facing: 'east', waterlogged: 'false' });
    const world = grid({ '2,1,2': ladder, '3,1,2': block('stone') });
    expect(pourVanillaSource(world, 'minecraft:water_bucket', { x: 2, y: 1, z: 2 }, 'up')).toEqual({
      pos: { x: 2, y: 1, z: 2 },
      state: block('ladder', { facing: 'east', waterlogged: 'true' }),
      waterlogged: true,
      line: 'You filled the ladder with water at 2, 1, 2.',
    });
    expect(
      pourVanillaSource(world, 'minecraft:water_bucket', { x: 3, y: 1, z: 2 }, 'west')?.pos,
    ).toEqual({
      x: 2,
      y: 1,
      z: 2,
    });
    expect(
      pourVanillaSource(world, 'minecraft:lava_bucket', { x: 3, y: 1, z: 2 }, 'west'),
    ).toBeUndefined();
  });

  it('pours nothing into a block, out of the area or from another item', () => {
    const world = grid({ '1,1,1': block('stone'), '1,2,1': block('stone') });
    expect(
      pourVanillaSource(world, 'minecraft:water_bucket', { x: 1, y: 1, z: 1 }, 'up'),
    ).toBeUndefined();
    expect(
      pourVanillaSource(world, 'minecraft:water_bucket', { x: 1, y: 1, z: 1 }, 'down'),
    ).toEqual(expect.objectContaining({ pos: { x: 1, y: 0, z: 1 } }));
    expect(
      pourVanillaSource(world, 'minecraft:water_bucket', { x: 0, y: 0, z: 0 }, 'down'),
    ).toBeUndefined();
    expect(
      pourVanillaSource(world, 'minecraft:bucket', { x: 1, y: 1, z: 1 }, 'down'),
    ).toBeUndefined();
  });
});
