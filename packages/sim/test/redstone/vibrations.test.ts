/**
 * Vibrations a sculk sensor hears (plan brief B1084, ADR 0138 D14, the B1076 spike's R38): what
 * is heard and what is not, when and how strongly by distance, wool on the line, the time on and
 * cooling down with the changes in it lost, and the calibrated sensor's range and back input; and
 * B1076's vibrations cases played tick for tick on both targets (but the lanes that hear the
 * stand-in player or thrown things: `not-matched/vibrations.ts`).
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/events/actions.js';
import { RedstoneEngineImpl } from '../../src/redstone/index.js';
import type { RedstoneChangeCause } from '../../src/redstone/types.js';
import { vibrationKind } from '../../src/redstone/vibrations.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { builtInTargets } from '../lower-fixture.js';
import { loadB1076Cases, playB1076Case } from './b1076.js';
import { VIBRATIONS_B1076_IGNORED } from './not-matched/vibrations.js';

let targets: { id: string; facts: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await builtInTargets()).map((one: Target) => ({
    id: one.id,
    facts: one.redstone as RedstoneFacts,
  }));
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const block = (name: string, properties: Record<string, string> = {}): BlockState => ({
  name: `minecraft:${name}`,
  properties,
});
const SENSOR = { power: '0', sculk_sensor_phase: 'inactive', waterlogged: 'false' };

/** A small area with an engine over it. */
function area(facts: RedstoneFacts) {
  const world = new SimWorld(24, 6, 24);
  const lines: string[] = [];
  const said: string[] = [];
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
    const state = block(name, properties);
    const before = world.get(pos);
    world.set(pos, state);
    engine.onBlockChanged(pos, before ?? undefined, state, cause);
  };
  const breakAt = (pos: BlockPos, cause: RedstoneChangeCause = 'block_destroy'): void => {
    const before = world.get(pos);
    world.set(pos, null);
    engine.onBlockChanged(pos, before ?? undefined, undefined, cause);
  };
  const run = (ticks = 1): void => {
    for (let i = 0; i < ticks; i++) for (const phase of facts.phases) engine.tick(phase);
  };
  const phase = (pos: BlockPos) => world.get(pos)?.properties.sculk_sensor_phase;
  const power = (pos: BlockPos) => world.get(pos)?.properties.power;
  return { world, engine, lines, said, put, breakAt, run, phase, power };
}

describe('vibrations a sculk sensor hears (B1084)', () => {
  it("is on `distance - 1` ticks after a block is broken, with each target's power by distance", () => {
    for (const { id, facts } of targets) {
      const v = facts.vibrations;
      expect(v, id).toBeDefined();
      if (v === undefined) continue;
      for (let d = 1; d <= v.range + 1; d++) {
        const a = area(facts);
        const sensor = at(1, 1, 2);
        a.put(sensor, 'sculk_sensor', SENSOR);
        a.put(at(1 + d, 1, 2), 'stone');
        a.run();
        a.breakAt(at(1 + d, 1, 2));
        if (d > v.range) {
          a.run(d + 2);
          expect(a.phase(sensor), `${id} out of range at ${d}`).toBe('inactive');
          continue;
        }
        a.run(d - 1);
        expect(a.phase(sensor), `${id} not yet at ${d}`).toBe('inactive');
        a.run();
        expect(a.phase(sensor), `${id} on at ${d}`).toBe('active');
        expect(a.power(sensor), `${id} power at ${d}`).toBe(String(v.powerByDistance[d - 1]));
      }
    }
  });

  it('gives the power of the distance between centres (a step aside and along: 13)', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const sensor = at(1, 1, 2);
      a.put(sensor, 'sculk_sensor', SENSOR);
      a.put(at(2, 1, 3), 'stone');
      a.run();
      a.breakAt(at(2, 1, 3));
      a.run();
      expect(a.power(sensor), id).toBe('13');
    }
  });

  it('is stopped by wool on the line between the centres', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const sensor = at(5, 1, 2);
      a.put(sensor, 'sculk_sensor', SENSOR);
      a.put(at(1, 1, 2), 'stone');
      a.put(at(3, 1, 2), 'white_wool');
      a.put(at(5, 1, 8), 'sculk_sensor', SENSOR);
      a.put(at(1, 1, 8), 'stone');
      a.put(at(3, 1, 9), 'white_wool');
      a.run();
      a.breakAt(at(1, 1, 2));
      a.breakAt(at(1, 1, 8));
      a.run(6);
      expect(a.phase(sensor), `${id} wool on the line`).toBe('inactive');
      expect(a.phase(at(5, 1, 8)), `${id} wool beside the line`).toBe('active');
    }
  });

  it('stays on, cools down and loses what it hears meanwhile', () => {
    for (const { id, facts } of targets) {
      const v = facts.vibrations;
      if (v === undefined) continue;
      const a = area(facts);
      const sensor = at(1, 1, 2);
      a.put(sensor, 'sculk_sensor', SENSOR);
      a.put(at(2, 1, 2), 'stone');
      a.run();
      a.breakAt(at(2, 1, 2));
      a.run();
      expect(a.phase(sensor), id).toBe('active');
      // Changes while it is on are lost.
      a.put(at(2, 1, 2), 'stone', {}, 'block_place_by_player');
      a.run(v.activeTicks - 1);
      expect(a.phase(sensor), `${id} on`).toBe('active');
      a.run();
      expect(a.phase(sensor), `${id} cooling down`).toBe('cooldown');
      expect(a.power(sensor), id).toBe('0');
      a.breakAt(at(2, 1, 2));
      a.run(v.cooldownTicks - 1);
      expect(a.phase(sensor), `${id} cooling down`).toBe('cooldown');
      a.run();
      expect(a.phase(sensor), `${id} listening`).toBe('inactive');
      a.run(3);
      expect(a.phase(sensor), `${id} the lost change stays lost`).toBe('inactive');
    }
  });

  it('hears levers, doors and note blocks but not dust, lamps or a block set by a command', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const sensor = at(5, 1, 5);
      a.put(sensor, 'sculk_sensor', SENSOR);
      a.put(at(7, 1, 5), 'lever', { face: 'floor', facing: 'north', powered: 'false' });
      a.run();
      a.engine.use(at(7, 1, 5), PLAYER);
      a.run(2);
      expect(a.phase(sensor), `${id} lever`).toBe('active');

      const b = area(facts);
      b.put(sensor, 'sculk_sensor', SENSOR);
      b.put(at(7, 1, 5), 'stone');
      b.run();
      b.put(at(7, 1, 5), 'redstone_block', {}, 'command');
      b.put(at(7, 1, 6), 'redstone_lamp', { lit: 'false' });
      b.put(at(8, 1, 5), 'stone', {}, 'set_without_event');
      b.run(4);
      expect(b.phase(sensor), `${id} not heard`).toBe('inactive');
    }
  });

  it('classifies a change as the game hears it', () => {
    const { facts } = targets[0] as { facts: RedstoneFacts };
    const a = area(facts);
    const kind = (
      before: BlockState | null,
      after: BlockState | null,
      cause?: RedstoneChangeCause,
    ) => vibrationKind(a.engine, before, after, cause);
    const piston = (extended: string) => block('piston', { extended, facing: 'up' });
    expect(kind(piston('false'), piston('true'))).toBe('piston');
    expect(
      kind(piston('true'), block('moving_piston', { facing: 'up', type: 'normal' }), 'piston'),
    ).toBe('piston');
    expect(kind(block('moving_piston'), block('stone'), 'piston')).toBeUndefined();
    expect(kind(null, block('stone'), 'player')).toBe('block_place_by_player');
    expect(kind(block('stone'), null, 'player')).toBe('block_destroy');
    expect(kind(block('stone'), null, 'command')).toBeUndefined();
    expect(kind(block('note_block', { note: '0' }), block('note_block', { note: '1' }))).toBe(
      'note_block',
    );
    expect(kind(block('oak_door', { open: 'false' }), block('oak_door', { open: 'true' }))).toBe(
      'door',
    );
    expect(
      kind(block('redstone_lamp', { lit: 'false' }), block('redstone_lamp', { lit: 'true' })),
    ).toBeUndefined();
  });

  it('gives a calibrated sensor twice the range and hears only the frequency at its back', () => {
    for (const { id, facts } of targets) {
      const v = facts.vibrations;
      if (v === undefined) continue;
      const calibrated = { facing: 'north', ...SENSOR };
      // Range: a block broken 12 away.
      const a = area(facts);
      a.put(at(1, 1, 2), 'calibrated_sculk_sensor', calibrated);
      a.put(at(13, 1, 2), 'stone');
      a.run();
      a.breakAt(at(13, 1, 2));
      a.run(12);
      expect(a.phase(at(1, 1, 2)), `${id} calibrated range`).toBe('active');
      expect(a.power(at(1, 1, 2)), id).toBe(
        String(Math.max(1, 15 - Math.floor((12 * 15) / v.calibratedRange))),
      );

      // A signal of 13 at its back (south): a block placed is heard, one broken is not.
      const b = area(facts);
      const sensor = at(5, 1, 5);
      b.put(sensor, 'calibrated_sculk_sensor', calibrated);
      b.put(at(5, 1, 6), 'redstone_wire', {
        east: 'none',
        north: 'side',
        power: '0',
        south: 'side',
        west: 'none',
      });
      b.put(at(5, 1, 7), 'redstone_wire', {
        east: 'none',
        north: 'side',
        power: '0',
        south: 'side',
        west: 'none',
      });
      b.put(at(5, 1, 8), 'redstone_wire', {
        east: 'none',
        north: 'side',
        power: '0',
        south: 'side',
        west: 'none',
      });
      b.put(at(5, 1, 9), 'redstone_block');
      b.put(at(8, 1, 5), 'stone');
      b.run(2);
      expect(b.power(at(5, 1, 6)), `${id} input`).toBe('13');
      b.breakAt(at(8, 1, 5));
      b.run(4);
      expect(b.phase(sensor), `${id} a break (12) is not 13`).toBe('inactive');
      b.put(at(8, 1, 5), 'stone', {}, 'block_place_by_player');
      b.run(3);
      expect(b.phase(sensor), `${id} a place (13) is heard`).toBe('active');
      // No signal goes into its back.
      expect(b.engine.signalFrom(sensor, 3), id).toBe(0);
    }
  });

  it('hears nothing without the facts and says so', () => {
    const facts = targets[0]?.facts as RedstoneFacts;
    const { vibrations: _vibrations, ...without } = facts;
    const a = area(without as RedstoneFacts);
    const sensor = at(1, 1, 2);
    a.put(sensor, 'sculk_sensor', SENSOR);
    a.put(at(2, 1, 2), 'stone');
    a.run();
    a.breakAt(at(2, 1, 2));
    a.run(3);
    expect(a.phase(sensor)).toBe('inactive');
    expect(a.said.some((one) => one.includes('sculk sensor'))).toBe(true);
  });
});

describe("B1076's vibrations cases through the engine (B1084)", () => {
  it('plays each tick for tick on both targets, but the lanes heard from players or things', () => {
    const report: string[] = [];
    let played = 0;
    for (const { id, facts } of targets) {
      const cases = loadB1076Cases(id, 'vibrations');
      expect(cases.map((one) => one.name).sort(), id).toEqual([
        'vib_calibrated',
        'vib_cooldown',
        'vib_distance',
        'vib_events',
        'vib_wool',
      ]);
      for (const one of cases) {
        played += 1;
        const ignore = VIBRATIONS_B1076_IGNORED[one.name];
        const result = playB1076Case(one, id, facts, ignore === undefined ? {} : { ignore });
        const first = result.mismatches[0];
        if (first !== undefined || result.unplayable.length > 0) {
          report.push(
            first === undefined
              ? `${id} ${one.name}: cannot play ${result.unplayable.join(', ')}`
              : `${id} ${one.name}: tick ${first.tick} at ${first.pos}: game ${first.game}, engine ${first.engine}`,
          );
        }
        // Each block left out must still differ on its own (so the list stays true).
        for (const left of ignore ?? []) {
          const rest = (ignore ?? []).filter((one2) => one2 !== left);
          if (playB1076Case(one, id, facts, { ignore: rest }).mismatches.length === 0) {
            report.push(`${id} ${one.name}: ${left} matches`);
          }
        }
      }
    }
    expect(report).toEqual([]);
    expect(played).toBe(10);
  });
});
