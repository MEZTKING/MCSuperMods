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
import { changeEvent, lastFrequency } from '../../src/redstone/vibrations.js';
import { MobSteps } from '../../src/sounds/mobs.js';
import { StepSounds } from '../../src/sounds/steps.js';
import type { BlockPos, BlockState, EntitySnapshot } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { redstoneOf, targetsWith } from '../targets-with.js';
import { loadB1076Cases, playB1076Case } from './b1076.js';
import { VIBRATIONS_B1076_IGNORED } from './not-matched/vibrations.js';

let targets: { id: string; facts: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await targetsWith(redstoneOf)).map((one: Target) => ({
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

  it('maps a change onto the game event the game sends (R47)', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const kind = (
        before: BlockState | null,
        after: BlockState | null,
        cause?: RedstoneChangeCause,
      ) => changeEvent(a.engine, before, after, cause)?.name;
      const piston = (extended: string) => block('piston', { extended, facing: 'up' });
      expect(kind(piston('false'), piston('true')), id).toBe('block_activate');
      expect(
        kind(piston('true'), block('moving_piston', { facing: 'up', type: 'normal' }), 'piston'),
        id,
      ).toBe('block_deactivate');
      expect(kind(block('moving_piston'), block('stone'), 'piston'), id).toBeUndefined();
      // A sticky piston's head turning into a moving piston as it pulls back sends nothing: the
      // game sends the pull-back from the base only (parity case `vib_piston`, B1186b).
      expect(
        kind(
          block('piston_head', { facing: 'up', type: 'sticky' }),
          block('moving_piston', { facing: 'up', type: 'sticky' }),
          'piston',
        ),
        id,
      ).toBeUndefined();
      expect(kind(null, block('stone'), 'player'), id).toBe('block_place');
      expect(kind(block('stone'), null, 'player'), id).toBe('block_destroy');
      expect(kind(block('stone'), null, 'block_destroy'), id).toBe('block_destroy');
      expect(kind(block('stone'), null, 'command'), id).toBeUndefined();
      expect(kind(null, block('stone'), 'set_without_event'), id).toBeUndefined();
      expect(kind(block('note_block', { note: '0' }), block('note_block', { note: '1' })), id).toBe(
        'note_block_play',
      );
      const door = (open: string, half = 'lower') => block('oak_door', { half, open });
      expect(kind(door('false'), door('true')), id).toBe('block_open');
      expect(kind(door('true'), door('false')), id).toBe('block_close');
      expect(kind(door('false', 'upper'), door('true', 'upper')), id).toBeUndefined();
      const gate = (open: string) => block('oak_fence_gate', { open });
      expect(kind(gate('false'), gate('true')), id).toBe('block_open');
      expect(kind(gate('true'), gate('false')), id).toBe('block_close');
      const button = (powered: string) => block('stone_button', { powered });
      expect(kind(button('false'), button('true')), id).toBe('block_activate');
      expect(kind(button('true'), button('false')), id).toBe('block_deactivate');
      const plate = (powered: string) => block('oak_pressure_plate', { powered });
      expect(kind(plate('false'), plate('true')), id).toBe('block_activate');
      const weighted = (power: string) => block('light_weighted_pressure_plate', { power });
      expect(kind(weighted('0'), weighted('3')), id).toBe('block_activate');
      expect(kind(weighted('3'), weighted('5')), id).toBeUndefined();
      expect(kind(weighted('5'), weighted('0')), id).toBe('block_deactivate');
      expect(
        kind(block('redstone_lamp', { lit: 'false' }), block('redstone_lamp', { lit: 'true' })),
        id,
      ).toBeUndefined();
      expect(
        kind(block('redstone_wire', { power: '0' }), block('redstone_wire', { power: '15' })),
        id,
      ).toBeUndefined();
    }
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

describe("vibrations from game events (B1089, the B1184 probe's R51 to R55)", () => {
  /** Sends `name` at `at` in the player-actions phase of the next tick, then runs `ticks`. */
  const send = (
    a: ReturnType<typeof area>,
    facts: RedstoneFacts,
    name: string,
    at: { x: number; y: number; z: number },
    source?: Parameters<NonNullable<RedstoneEngineImpl['gameEvent']>>[2],
    affected?: BlockState | null,
  ): void => {
    for (const phase of facts.phases) {
      a.engine.tick(phase);
      if (phase === 'player_actions') a.engine.gameEvent(name, at, source, affected);
    }
  };

  it("hears a thing's event by its floored block and turns on at least a tick later (R51)", () => {
    for (const { id, facts } of targets) {
      // Half a block from the centre, inside the sensor's own block: a thing's event is heard
      // at 15 the next tick; the same event with no source is not heard.
      const a = area(facts);
      const sensor = at(5, 1, 5);
      a.put(sensor, 'sculk_sensor', SENSOR);
      a.run();
      send(a, facts, 'flap', { x: 5.9, y: 1.5, z: 5.5 }, { kind: 'player', sneaking: false });
      expect(a.phase(sensor), `${id} on`).toBe('active');
      expect(a.power(sensor), id).toBe('15');
      const b = area(facts);
      b.put(sensor, 'sculk_sensor', SENSOR);
      b.run();
      send(b, facts, 'flap', { x: 5.9, y: 1.5, z: 5.5 });
      b.run(3);
      expect(b.phase(sensor), `${id} no source`).toBe('inactive');
      // One whole block east of the centre: the block beside, strength 14, still one tick.
      const c = area(facts);
      c.put(sensor, 'sculk_sensor', SENSOR);
      c.run();
      send(c, facts, 'flap', { x: 6.0, y: 1.5, z: 5.5 }, { kind: 'mob' });
      expect(c.power(sensor), id).toBe('14');
    }
  });

  it('takes the nearest of one tick, and at equal distance the higher frequency (R51)', () => {
    for (const { id, facts } of targets) {
      for (const order of [0, 1]) {
        const a = area(facts);
        const sensor = at(8, 1, 5);
        a.put(sensor, 'sculk_sensor', SENSOR);
        a.run();
        const low = { x: 11.5, y: 1.5, z: 5.5 };
        const high = { x: 5.5, y: 1.5, z: 5.5 };
        for (const phase of facts.phases) {
          a.engine.tick(phase);
          if (phase !== 'player_actions') continue;
          const both: [string, typeof low][] = [
            ['entity_dismount', low],
            ['block_activate', high],
          ];
          for (const [name, where] of order === 0 ? both : [...both].reverse()) {
            a.engine.gameEvent(name, where);
          }
        }
        a.run(3);
        expect(a.phase(sensor), `${id} ${order}`).toBe('active');
        expect(lastFrequency(a.engine, sensor), `${id} ${order}`).toBe(10);
      }
    }
  });

  it('is stopped by a whole wool block on the exact line, not by one the line passes over (R52)', () => {
    for (const { id, facts } of targets) {
      for (const [y, heard] of [
        [0.5, false],
        [1.0, false],
        [2.0, true],
      ] as const) {
        const a = area(facts);
        const sensor = at(5, 1, 5);
        a.put(sensor, 'sculk_sensor', SENSOR);
        a.put(at(7, 1, 5), 'white_wool');
        a.run();
        send(a, facts, 'block_destroy', { x: 9.5, y: 1 + y, z: 5.5 });
        a.run(6);
        expect(a.phase(sensor), `${id} y ${y}`).toBe(heard ? 'active' : 'inactive');
      }
    }
  });

  it("does not hear a step on wool, a wool item landing or a sneaking player's step (R48, R52)", () => {
    for (const { id, facts } of targets) {
      const cases: [string, Parameters<typeof send>[4], BlockState | null][] = [
        ['step', { kind: 'player', sneaking: false }, block('white_carpet')],
        [
          'hit_ground',
          { kind: 'thing', thing: 'item', item: 'minecraft:white_wool' },
          block('stone'),
        ],
        ['step', { kind: 'player', sneaking: true }, block('stone')],
      ];
      for (const [name, source, under] of cases) {
        const a = area(facts);
        const sensor = at(5, 1, 5);
        a.put(sensor, 'sculk_sensor', SENSOR);
        a.run();
        send(a, facts, name, { x: 7.5, y: 1, z: 5.5 }, source, under);
        a.run(4);
        expect(a.phase(sensor), `${id} ${name}`).toBe('inactive');
      }
      const b = area(facts);
      b.put(at(5, 1, 5), 'sculk_sensor', SENSOR);
      b.run();
      send(
        b,
        facts,
        'step',
        { x: 7.5, y: 1, z: 5.5 },
        { kind: 'player', sneaking: false },
        block('stone'),
      );
      b.run(4);
      expect(b.phase(at(5, 1, 5)), `${id} a step on stone`).toBe('active');
    }
  });

  it("lets a comparator read the sensor's last frequency while it is on (R53)", () => {
    for (const { id, facts } of targets) {
      const v = facts.vibrations;
      if (v === undefined) continue;
      expect(v.comparatorReads, id).toEqual({
        from: facts.timing.comparator,
        until: facts.timing.comparator,
      });
      const a = area(facts);
      const sensor = at(5, 1, 5);
      const comparator = at(6, 1, 5);
      a.put(sensor, 'sculk_sensor', SENSOR);
      a.put(comparator, 'comparator', { facing: 'west', mode: 'compare', powered: 'false' });
      a.run();
      send(a, facts, 'entity_dismount', { x: 2.5, y: 1.5, z: 5.5 });
      // Three blocks: on three ticks after the event's tick (the step phase belongs to the
      // tick before); the comparator reads the frequency two ticks later, until two ticks
      // after the active phase ends.
      a.run(1);
      expect(a.phase(sensor), id).toBe('inactive');
      a.run(1);
      expect(a.phase(sensor), id).toBe('active');
      const reads: number[] = [];
      for (let i = 0; i < v.activeTicks + 4; i++) {
        a.run(1);
        reads.push(a.engine.strengthOf(comparator));
      }
      const frequency = lastFrequency(a.engine, sensor);
      expect(frequency, id).toBeGreaterThan(0);
      expect(reads.slice(0, 1), id).toEqual([0]);
      expect(new Set(reads.slice(1, v.activeTicks + 1)), id).toEqual(new Set([frequency]));
      expect(reads.slice(v.activeTicks + 1), id).toEqual([0, 0, 0]);
    }
  });

  it('makes a calibrated sensor hear only the frequency at its back (R54)', () => {
    for (const { id, facts } of targets) {
      // A redstone block at the back is an input of 15: an explosion (15) is heard, a block
      // switching on (10) is not; the same block at a side is ignored, so both are heard.
      for (const [where, name, heard] of [
        ['back', 'explode', true],
        ['back', 'block_activate', false],
        ['side', 'explode', true],
        ['side', 'block_activate', true],
      ] as const) {
        const a = area(facts);
        const sensor = at(5, 1, 5);
        a.put(sensor, 'calibrated_sculk_sensor', { facing: 'north', ...SENSOR });
        a.put(where === 'back' ? at(5, 1, 6) : at(6, 1, 5), 'redstone_block');
        a.run(2);
        send(a, facts, name, { x: 2.5, y: 1.5, z: 5.5 });
        a.run(4);
        expect(a.phase(sensor), `${id} ${where} ${name}`).toBe(heard ? 'active' : 'inactive');
      }
    }
  });

  it('lets an amethyst block beside a sensor that turns on send resonance to another (R55)', () => {
    for (const { id, facts } of targets) {
      for (const amethyst of [true, false]) {
        const a = area(facts);
        a.put(at(5, 1, 5), 'sculk_sensor', SENSOR);
        if (amethyst) a.put(at(5, 1, 6), 'amethyst_block');
        a.put(at(11, 1, 5), 'sculk_sensor', SENSOR);
        a.run();
        send(a, facts, 'flap', { x: 2.5, y: 1.5, z: 5.5 });
        a.run(2);
        expect(a.phase(at(5, 1, 5)), id).toBe('active');
        a.run(6);
        expect(a.phase(at(11, 1, 5)), `${id} amethyst ${amethyst}`).toBe(
          amethyst ? 'active' : 'inactive',
        );
        if (amethyst) expect(lastFrequency(a.engine, at(11, 1, 5)), id).toBe(1);
      }
    }
  });

  it("hears a button, a plate's item, a fence gate and an empty dispenser (R47)", () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const sensor = at(5, 1, 5);
      a.put(sensor, 'sculk_sensor', SENSOR);
      a.put(at(5, 1, 8), 'dispenser', { facing: 'up', triggered: 'false' });
      a.run();
      a.put(at(4, 1, 8), 'redstone_block');
      // It fires `timing.dropperDispenser` later, then the vibration travels three blocks.
      a.run(facts.timing.dropperDispenser + 2);
      expect(a.phase(sensor), `${id} not yet`).toBe('inactive');
      a.run(1);
      expect(a.phase(sensor), `${id} dispenser`).toBe('active');
      expect(lastFrequency(a.engine, sensor), id).toBe(10);
      const b = area(facts);
      b.put(sensor, 'sculk_sensor', SENSOR);
      b.put(at(5, 1, 8), 'oak_fence_gate', {
        facing: 'north',
        in_wall: 'false',
        open: 'false',
        powered: 'false',
      });
      b.run();
      b.engine.use(at(5, 1, 8), PLAYER);
      b.run(3);
      expect(b.phase(sensor), `${id} gate`).toBe('active');
      const c = area(facts);
      c.put(sensor, 'sculk_sensor', SENSOR);
      c.put(at(5, 1, 8), 'stone_button', { face: 'floor', facing: 'north', powered: 'false' });
      c.run();
      c.engine.use(at(5, 1, 8), PLAYER);
      c.run(3);
      expect(c.phase(sensor), `${id} button`).toBe('active');
    }
  });
});

describe("the movement events' sources (R48, R49)", () => {
  const stone = block('stone');
  it('sends a step every `stepCadence.walk` blocks, none sneaking or for a teleport, and a landing', () => {
    for (const { id, facts } of targets) {
      const cadence = facts.vibrations?.stepCadence;
      expect(cadence, id).toBeDefined();
      if (cadence === undefined) continue;
      const walk = (sneaking: boolean) => {
        const sent: string[] = [];
        const steps = new StepSounds();
        steps.setEvents((name) => sent.push(name), { walk: cadence.walk, swim: cadence.swim });
        // Twelve blocks at walking pace (0.21585 a tick), as the probe walked Pat.
        for (let t = 0; t <= 56; t++) {
          steps.tick({
            position: { x: 0.5 + 0.21585 * t, y: 1, z: 0.5 },
            onGround: true,
            under: stone,
            sneaking,
          });
        }
        return sent;
      };
      const walked = walk(false);
      expect(walked.length, id).toBe(Math.floor((0.21585 * 56) / cadence.walk));
      expect(new Set(walked), id).toEqual(new Set(['step']));
      expect(walk(true), `${id} sneaking`).toEqual([]);
      const sent: string[] = [];
      const steps = new StepSounds();
      steps.setEvents((name) => sent.push(name), { walk: cadence.walk, swim: cadence.swim });
      steps.tick({ position: { x: 0.5, y: 1, z: 0.5 }, onGround: true, under: stone });
      steps.tick({ position: { x: 6.5, y: 1, z: 0.5 }, onGround: true, under: stone });
      expect(sent, `${id} teleport`).toEqual([]);
      steps.tick({ position: { x: 6.5, y: 2, z: 0.5 }, onGround: false, under: null });
      steps.tick({ position: { x: 6.5, y: 1, z: 0.5 }, onGround: true, under: stone });
      expect(sent, `${id} landing`).toEqual(['hit_ground']);
    }
  });

  it("sends a mob's step every `stepCadence.mob` blocks it walks on level ground", () => {
    for (const { id, facts } of targets) {
      const cadence = facts.vibrations?.stepCadence;
      if (cadence === undefined) continue;
      const mobSteps = new MobSteps(cadence.mob);
      let count = 0;
      const at = (t: number) => ({ x: 0.5 + 0.13 * t, y: 1, z: 0.5 });
      for (let t = 1; t <= 100; t++) {
        const mob: EntitySnapshot = {
          id: 1,
          type: 'minecraft:pig',
          position: at(t),
          previousPosition: at(t - 1),
          yaw: 0,
          pitch: 0,
          walking: true,
        };
        mobSteps.tick([mob], () => {
          count += 1;
        });
      }
      expect(count, id).toBe(Math.floor((0.13 * 100) / cadence.mob));
    }
  });
});
