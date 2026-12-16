/**
 * Item frames in the redstone engine (ADR 0138 D11, plan brief B1080): a comparator reads a frame
 * through the block behind it by `comparator.itemFrame`; a frame hung or turned is read one tick
 * later; a frame placed with a template is read only after a neighbour update reaches the
 * comparator, and a template holding the comparator keeps its saved output (B1076 R35). B1076's
 * `frames_template` and `frames_turned` are played on both targets, and its shared reader loads
 * every subject.
 */

import type { RedstoneFacts, RedstonePhaseName, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  createRedstoneEngine,
  framesFromTemplate,
  type RedstoneEngine,
} from '../../src/redstone/index.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { redstoneOf, targetsWith } from '../targets-with.js';
import {
  B1076_SUBJECTS,
  B1076_TARGETS,
  loadAllB1076Cases,
  loadB1076Cases,
  playB1076Case,
} from './b1076.js';
import { turnCase } from './harness.js';

let targets: readonly { id: string; facts: RedstoneFacts }[] = [];
beforeAll(async () => {
  targets = ((await targetsWith(redstoneOf)) as Target[]).map((target) => ({
    id: target.id,
    facts: target.redstone as RedstoneFacts,
  }));
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

function state(name: string, properties: Record<string, string> = {}): BlockState {
  return { name: `minecraft:${name}`, properties };
}

/**
 * A small area on a stone floor: stone at x 4, a comparator at x 5 facing west (reading west),
 * dust at x 6 and a lamp at x 7, all at y 1 and z 4; a frame hangs at x 3.
 */
function lane(facts: RedstoneFacts) {
  const world = new SimWorld(12, 6, 10);
  for (let x = 0; x < 12; x++) for (let z = 0; z < 10; z++) world.set(at(x, 0, z), state('stone'));
  const lines: string[] = [];
  const said: string[] = [];
  const engine = createRedstoneEngine({
    facts,
    world,
    log: { info: (text) => lines.push(text), onlyInMinecraft: (what) => said.push(what) },
  }) as RedstoneEngine & Required<Pick<RedstoneEngine, 'hangFrame' | 'frames' | 'takeFrame'>>;
  let phase: RedstonePhaseName = 'player_actions';
  const put = (pos: BlockPos, block: BlockState | null) => {
    const before = world.get(pos);
    if (world.set(pos, block)) engine.onBlockChanged(pos, before ?? undefined, block ?? undefined);
  };
  /** Runs `n` whole ticks; `during` runs in the first one's player actions. */
  const run = (n: number, during?: () => void) => {
    for (let i = 0; i < n; i++) {
      for (const one of facts.phases) {
        phase = one;
        engine.tick(one);
        if (one === 'player_actions' && i === 0) during?.();
      }
    }
  };
  const comparator = at(5, 1, 4);
  const build = () => {
    put(at(4, 1, 4), state('stone'));
    put(comparator, state('comparator', { facing: 'west', mode: 'compare', powered: 'false' }));
    put(
      at(6, 1, 4),
      state('redstone_wire', {
        east: 'side',
        north: 'none',
        power: '0',
        south: 'none',
        west: 'side',
      }),
    );
    put(at(7, 1, 4), state('redstone_lamp', { lit: 'false' }));
    engine.settle?.([at(4, 1, 4), comparator, at(6, 1, 4), at(7, 1, 4)]);
  };
  const output = () => engine.strengthOf(comparator);
  return { world, engine, put, run, build, output, lines, said, phase: () => phase };
}

describe('item frames read by a comparator (B1080)', () => {
  it('reads a hung frame one tick later, rotation + 1, and an empty one as 0', () => {
    for (const { id, facts } of targets) {
      const reading = facts.comparator.itemFrame;
      expect(reading, id).toBeDefined();
      if (reading === undefined) continue;
      const a = lane(facts);
      a.build();
      a.run(3);
      a.run(1, () =>
        a.engine.hangFrame({
          pos: at(3, 1, 4),
          facing: 'west',
          item: 'minecraft:stone',
          rotation: 3,
        }),
      );
      // Hung in this tick's player actions: not read yet.
      expect(a.output(), id).toBe(0);
      a.run(1);
      expect(a.output(), id).toBe(reading.byRotation[3]);
      expect(a.world.get(at(7, 1, 4))?.properties.lit, id).toBe('true');
      // Turned: one tick later again.
      a.run(1, () =>
        a.engine.hangFrame({
          pos: at(3, 1, 4),
          facing: 'west',
          item: 'minecraft:stone',
          rotation: 6,
        }),
      );
      expect(a.output(), id).toBe(reading.byRotation[3]);
      a.run(1);
      expect(a.output(), id).toBe(reading.byRotation[6]);
      // Emptied, then taken down.
      a.run(2, () => a.engine.hangFrame({ pos: at(3, 1, 4), facing: 'west', rotation: 6 }));
      expect(a.output(), id).toBe(reading.empty);
      a.run(2, () =>
        a.engine.hangFrame({
          pos: at(3, 1, 4),
          facing: 'west',
          item: 'minecraft:stone',
          rotation: 0,
        }),
      );
      expect(a.output(), id).toBe(reading.byRotation[0]);
      a.run(2, () => a.engine.takeFrame(at(3, 1, 4)));
      expect(a.output(), id).toBe(0);
      expect(a.engine.frames(), id).toEqual([]);
      expect(a.said, id).toEqual([]);
      expect(
        a.lines.some((line) => /item frame/i.test(line)),
        id,
      ).toBe(true);
    }
  });

  it('reads only a frame facing the comparator’s way, and only through a block', () => {
    for (const { id, facts } of targets) {
      const a = lane(facts);
      a.build();
      a.run(2);
      // Facing the other way (east, towards the stone): nothing.
      a.run(3, () =>
        a.engine.hangFrame({
          pos: at(3, 1, 4),
          facing: 'east',
          item: 'minecraft:stone',
          rotation: 2,
        }),
      );
      expect(a.output(), id).toBe(0);
      // Right behind the comparator with no block between (B909's `comparator_item_frame`).
      const b = lane(facts);
      b.build();
      b.put(at(4, 1, 4), null);
      b.run(3, () =>
        b.engine.hangFrame({
          pos: at(4, 1, 4),
          facing: 'west',
          item: 'minecraft:stone',
          rotation: 2,
        }),
      );
      expect(b.output(), id).toBe(0);
    }
  });

  it('reads a frame placed quietly with a template only after a neighbour update', () => {
    for (const { id, facts } of targets) {
      const reading = facts.comparator.itemFrame;
      if (reading === undefined) continue;
      const a = lane(facts);
      // The comparator and dust stand, the stone and frame come with a template (no update).
      a.build();
      a.put(at(4, 1, 4), null);
      a.run(3);
      a.run(1, () => {
        const pos = at(4, 1, 4);
        const stone = state('stone');
        a.world.set(pos, stone);
        a.engine.placedQuietly?.(pos, undefined, stone);
        a.engine.hangFrame(
          { pos: at(3, 1, 4), facing: 'west', item: 'minecraft:stone', rotation: 3 },
          { quiet: true },
        );
      });
      a.run(10);
      expect(a.output(), id).toBe(0);
      // A block set beside the comparator updates it: read one tick later.
      a.run(1, () => a.put(at(5, 1, 5), state('stone')));
      expect(a.output(), id).toBe(0);
      a.run(1);
      expect(a.output(), id).toBe(reading.byRotation[3]);
    }
  });

  it('keeps a template comparator’s saved output', () => {
    for (const { id, facts } of targets) {
      const a = lane(facts);
      a.run(1, () => {
        const blocks: [BlockPos, BlockState][] = [
          [at(4, 1, 4), state('stone')],
          [at(5, 1, 4), state('comparator', { facing: 'west', mode: 'compare', powered: 'true' })],
          [
            at(6, 1, 4),
            state('redstone_wire', {
              east: 'side',
              north: 'none',
              power: '4',
              south: 'none',
              west: 'side',
            }),
          ],
          [at(7, 1, 4), state('redstone_lamp', { lit: 'true' })],
        ];
        for (const [pos, block] of blocks) {
          a.world.set(pos, block);
          if (block.name === 'minecraft:comparator')
            a.world.setBlockEntity(pos, { OutputSignal: 4 });
          a.engine.placedQuietly?.(pos, undefined, block);
        }
        a.engine.hangFrame(
          { pos: at(3, 1, 4), facing: 'west', item: 'minecraft:stone', rotation: 3 },
          { quiet: true },
        );
      });
      a.run(10);
      expect(a.output(), id).toBe(4);
      expect(a.world.get(at(7, 1, 4))?.properties.lit, id).toBe('true');
      // An update finds the same reading: nothing changes.
      a.run(3, () => a.put(at(5, 1, 5), state('stone')));
      expect(a.output(), id).toBe(4);
      expect(a.world.get(at(6, 1, 4))?.properties.power, id).toBe('4');
    }
  });
});

describe('framesFromTemplate', () => {
  it('reads the item frames of a structure template at its corner', () => {
    const template = {
      size: [2, 1, 3],
      palette: ['minecraft:stone'],
      blocks: [[1, 0, 1, 0]],
      entities: [
        {
          blockPos: [0, 0, 1],
          pos: [0.03125, 0.5, 1.5],
          nbt: {
            id: 'minecraft:item_frame',
            Facing: 4,
            Item: { id: 'minecraft:stone', count: 1 },
            ItemRotation: 3,
          },
        },
        { blockPos: [0, 0, 0], nbt: { id: 'minecraft:glow_item_frame', Facing: '5b' } },
        { blockPos: [1, 0, 0], nbt: { id: 'minecraft:armor_stand' } },
        { pos: [1.2, 0, 2.7], nbt: { id: 'item_frame', Facing: 2, ItemRotation: '7b' } },
      ],
    };
    expect(framesFromTemplate(template, at(10, 2, 20))).toEqual([
      { pos: at(10, 2, 21), facing: 'west', item: 'minecraft:stone', rotation: 3 },
      { pos: at(10, 2, 20), facing: 'east', rotation: 0 },
      { pos: at(11, 2, 22), facing: 'north', rotation: 7 },
    ]);
    expect(framesFromTemplate({ size: [1, 1, 1], palette: [], blocks: [] })).toEqual([]);
    expect(framesFromTemplate(undefined)).toEqual([]);
  });
});

describe('B1076 frames cases (R35)', () => {
  it('plays frames_template and frames_turned tick for tick on both targets', () => {
    const report: string[] = [];
    for (const { id, facts } of targets) {
      for (const one of loadB1076Cases(id, 'frames')) {
        const plays = [
          ['as recorded', playB1076Case(one, id, facts)],
          ['at another place', playB1076Case(one, id, facts, { shift: { x: 3, y: 2, z: 5 } })],
        ] as const;
        const turned = turnCase(one, { commands: true });
        expect(turned, one.name).toBeDefined();
        const all = [
          ...plays,
          ['turned 90', playB1076Case({ ...one, ...turned } as typeof one, id, facts)] as const,
        ];
        for (const [how, result] of all) {
          const first = result.mismatches[0];
          if (first !== undefined) {
            report.push(
              `${id} ${one.name} ${how}: tick ${first.tick} at ${first.pos}: game ${first.game}, engine ${first.engine}`,
            );
          }
          if (result.unplayable.length > 0) {
            report.push(`${id} ${one.name} ${how}: cannot play ${result.unplayable.join(', ')}`);
          }
        }
      }
    }
    expect(report).toEqual([]);
  });
});

describe('the B1076 reader (shared)', () => {
  it('loads all ten subjects of both targets, 50 cases a target', () => {
    expect(B1076_SUBJECTS.length).toBe(10);
    expect(B1076_TARGETS.length).toBe(2);
    for (const target of B1076_TARGETS) {
      const cases = loadAllB1076Cases(target);
      expect(cases.length, target).toBe(50);
      expect(new Set(cases.map((one) => one.subject)).size, target).toBe(10);
      for (const one of cases) {
        const recorded = one.targets[target.slice(3)];
        expect(recorded, `${target} ${one.name}`).toBeDefined();
        expect(Object.keys(recorded?.trace ?? {}).length, `${target} ${one.name}`).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it('uses only the step kinds the preview plays', () => {
    const kinds = new Set<string>();
    for (const target of B1076_TARGETS) {
      for (const one of loadAllB1076Cases(target)) for (const step of one.steps) kinds.add(step.do);
    }
    expect([...kinds].sort()).toEqual(['break', 'cmd', 'frame', 'items', 'place', 'use']);
  });

  // One test a case: every case of both targets in one test outran the time limit under load.
  it.each(
    B1076_TARGETS.flatMap((id) =>
      loadAllB1076Cases(id).map((one) => [`${id} ${one.name}`, id, one] as const),
    ),
  )('plays every step of %s', (_name, id, one) => {
    const facts = targets.find((t) => t.id === id)?.facts;
    if (facts === undefined) return;
    const unplayable = playB1076Case(one, id, facts).unplayable.filter(
      // Only summoned things wait for the things brief (B1084); no step kind is left.
      (what) => !/^summon (arrow|minecart|lightning_bolt) /.test(what),
    );
    expect(unplayable).toEqual([]);
  });
});
