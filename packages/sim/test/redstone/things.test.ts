/**
 * Things in the redstone area (plan brief B1084, ADR 0138 D13, the B1076 spike's R37): items and
 * arrows falling onto plates, buttons and targets, a killed mob's body, a minecart on a detector
 * rail, lit TNT's fuse and lightning on a rod, pinned to each target's measured `things` facts,
 * and B1076's things cases played tick for tick on both targets (but the lanes that hang on a
 * mob's drops and lit TNT's crater, which stay said, not run: `not-matched/things.ts`).
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/events/actions.js';
import { RedstoneEngineImpl } from '../../src/redstone/index.js';
import { ARROW_DRAG, ITEM_DRAG, targetStrength } from '../../src/redstone/things.js';
import type { RedstoneThingSummon } from '../../src/redstone/types.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { redstoneOf, targetsWith } from '../targets-with.js';
import { loadB1076Cases, playB1076Case } from './b1076.js';
import { THINGS_B1076_IGNORED, THINGS_B1076_UNTIL } from './not-matched/things.js';

let targets: { id: string; facts: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await targetsWith(redstoneOf)).map((one: Target) => ({
    id: one.id,
    facts: one.redstone as RedstoneFacts,
  }));
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

/** A small area on a stone floor (y = 0) with an engine over it. */
function area(facts: RedstoneFacts) {
  const world = new SimWorld(12, 8, 12);
  const lines: string[] = [];
  const said: string[] = [];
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
  for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) put(at(x, 0, z), 'stone');
  const run = (ticks = 1): void => {
    for (let i = 0; i < ticks; i++) for (const phase of facts.phases) engine.tick(phase);
  };
  const prop = (pos: BlockPos, key: string): string | undefined => world.get(pos)?.properties[key];
  /** Summons between ticks (as a command in the next tick) and counts the ticks until `done`. */
  const ticksUntil = (summon: RedstoneThingSummon, done: () => boolean, most = 60): number => {
    engine.summon(summon);
    for (let tick = 0; tick < most; tick++) {
      run();
      if (done()) return tick;
    }
    return -1;
  };
  return { world, engine, lines, said, put, run, prop, ticksUntil };
}

describe('things in the redstone area (B1084)', () => {
  it("lands items and arrows after each target's measured ticks (R37)", () => {
    for (const { id, facts } of targets) {
      const things = facts.things;
      expect(things, id).toBeDefined();
      if (things === undefined) continue;
      const centre = (x: number, y: number, z: number) => ({ x: x + 0.5, y, z: z + 0.5 });
      const down = { x: 0, y: -0.5, z: 0 };

      let a = area(facts);
      a.put(at(2, 1, 2), 'oak_pressure_plate', { powered: 'false' });
      a.run();
      const item = a.ticksUntil(
        { kind: 'item', pos: centre(2, 3, 2) },
        () => a.prop(at(2, 1, 2), 'powered') === 'true',
      );
      expect(item, `${id} item onto a plate`).toBe(things.itemFallFrom2Ticks);

      a = area(facts);
      a.put(at(2, 1, 2), 'oak_pressure_plate', { powered: 'false' });
      a.run();
      const plate = a.ticksUntil(
        { kind: 'arrow', pos: centre(2, 3.5, 2), motion: down },
        () => a.prop(at(2, 1, 2), 'powered') === 'true',
      );
      expect(plate, `${id} arrow onto a plate`).toBe(things.arrowToPlateTicks);

      a = area(facts);
      a.put(at(2, 1, 2), 'oak_button', { face: 'floor', facing: 'north', powered: 'false' });
      a.run();
      const button = a.ticksUntil(
        { kind: 'arrow', pos: centre(2, 3.5, 2), motion: down },
        () => a.prop(at(2, 1, 2), 'powered') === 'true',
      );
      expect(button, `${id} arrow onto a wooden button`).toBe(things.arrowToButtonTicks);

      a = area(facts);
      a.put(at(2, 1, 2), 'target', { power: '0' });
      a.run();
      const target = a.ticksUntil(
        { kind: 'arrow', pos: centre(2, 3.5, 2), motion: down },
        () => a.prop(at(2, 1, 2), 'power') !== '0',
      );
      expect(target, `${id} arrow onto a target`).toBe(things.arrowToTargetTicks);
      expect(a.prop(at(2, 1, 2), 'power'), id).toBe(String(facts.target.centre));
      a.run(things.targetArrowTicks - 1);
      expect(a.prop(at(2, 1, 2), 'power'), `${id} the target holds`).toBe(
        String(facts.target.centre),
      );
      a.run();
      expect(a.prop(at(2, 1, 2), 'power'), `${id} the target lets go`).toBe('0');
    }
    // The drags are the game's (a falling thing slows a little each tick).
    expect(ITEM_DRAG).toBeLessThan(1);
    expect(ARROW_DRAG).toBeLessThan(1);
  });

  it("gives a target's measured strength by how far from its middle an arrow lands", () => {
    for (const { id, facts } of targets) {
      for (const [off, strength] of facts.target.measured) {
        expect(targetStrength(facts.target.centre, 0.5 + off, 0.5), `${id} ${off}`).toBe(strength);
        expect(targetStrength(facts.target.centre, 0.5, 0.5 - off), `${id} ${off}`).toBe(strength);
      }
    }
  });

  it('lets items press every plate but the stone ones, and not a button', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      a.put(at(2, 1, 2), 'stone_pressure_plate', { powered: 'false' });
      a.put(at(5, 1, 2), 'oak_button', { face: 'floor', facing: 'north', powered: 'false' });
      a.put(at(8, 1, 2), 'light_weighted_pressure_plate', { power: '0' });
      a.run();
      for (const x of [2, 5])
        a.engine.summon({ kind: 'item', pos: { x: x + 0.5, y: 1.3, z: 2.5 } });
      for (let i = 0; i < 3; i++)
        a.engine.summon({ kind: 'item', pos: { x: 8.5, y: 1.3, z: 2.5 } });
      a.run(3);
      expect(a.prop(at(2, 1, 2), 'powered'), `${id} stone plate`).toBe('false');
      expect(a.prop(at(5, 1, 2), 'powered'), `${id} button`).toBe('false');
      // The first item to land presses the light plate; it finds the others at its recheck.
      expect(a.prop(at(8, 1, 2), 'power'), `${id} light plate first`).toBe('1');
      a.run(facts.things?.plateRecheckTicks ?? 0);
      expect(a.prop(at(8, 1, 2), 'power'), `${id} light plate counts`).toBe('3');
      expect(a.engine.removeThings('item'), id).toBe(5);
      a.run(facts.things?.plateRecheckTicks ?? 0);
      expect(a.prop(at(8, 1, 2), 'power'), `${id} light plate let go`).toBe('0');
    }
  });

  it('holds a wooden button down while an arrow is in it and lets go at its next recheck', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const pos = at(2, 1, 2);
      a.put(pos, 'oak_button', { face: 'floor', facing: 'north', powered: 'false' });
      a.run();
      a.engine.summon({
        kind: 'arrow',
        pos: { x: 2.5, y: 1.2, z: 2.5 },
        motion: { x: 0, y: -0.5, z: 0 },
      });
      a.run(2);
      expect(a.prop(pos, 'powered'), id).toBe('true');
      a.run(facts.timing.buttonWood * 2);
      expect(a.prop(pos, 'powered'), `${id} held by the arrow`).toBe('true');
      a.engine.removeThings('arrow');
      let released = -1;
      for (let tick = 0; tick <= facts.timing.buttonWood; tick++) {
        a.run();
        if (a.prop(pos, 'powered') === 'false') {
          released = tick;
          break;
        }
      }
      expect(released, `${id} lets go at its recheck`).toBeGreaterThanOrEqual(0);
      // A stone button ignores arrows.
      const b = area(facts);
      b.put(pos, 'stone_button', { face: 'floor', facing: 'north', powered: 'false' });
      b.run();
      b.engine.summon({
        kind: 'arrow',
        pos: { x: 2.5, y: 1.2, z: 2.5 },
        motion: { x: 0, y: -0.5, z: 0 },
      });
      b.run(3);
      expect(b.prop(pos, 'powered'), `${id} stone button`).toBe('false');
      // A button used by hand still lets go after its time.
      b.engine.use(pos, PLAYER);
      expect(b.prop(pos, 'powered'), id).toBe('true');
    }
  });

  it("keeps a killed mob's body on a plate for its measured ticks and says its drops", () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const pos = at(2, 1, 2);
      a.put(pos, 'stone_pressure_plate', { powered: 'false' });
      a.run();
      a.engine.bodyLeft([2.05, 1, 2.05, 2.95, 1.9, 2.95]);
      a.run();
      expect(a.prop(pos, 'powered'), id).toBe('true');
      const body = facts.things?.mobBodyTicks ?? 0;
      a.run(body + (facts.things?.plateRecheckTicks ?? 0));
      expect(a.prop(pos, 'powered'), `${id} the body is gone`).toBe('false');
      expect(
        a.said.some((one) => one.includes('drops')),
        id,
      ).toBe(true);
    }
  });

  it('powers a detector rail under a minecart, reads 0 from an empty cart and lets go after', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const rail = at(2, 1, 2);
      a.put(rail, 'detector_rail', { powered: 'false', shape: 'east_west' });
      a.put(at(2, 1, 3), 'comparator', { facing: 'north', mode: 'compare', powered: 'false' });
      a.run();
      a.engine.summon({ kind: 'minecart', pos: { x: 2.5, y: 1, z: 2.5 } });
      a.run();
      expect(a.prop(rail, 'powered'), id).toBe('true');
      expect(a.engine.analog(rail), `${id} an empty cart reads 0`).toBe(0);
      a.run(facts.timing.detectorRail * 2);
      expect(a.prop(rail, 'powered'), `${id} still on the cart`).toBe('true');
      a.engine.removeThings('minecart');
      a.run(facts.timing.detectorRail);
      expect(a.prop(rail, 'powered'), `${id} let go`).toBe('false');
    }
  });

  it('lights TNT by redstone, explodes it after the fuse and says the crater', () => {
    for (const { id, facts } of targets) {
      const fuse = facts.things?.tntFuseTicks ?? 0;
      const a = area(facts);
      a.put(at(2, 1, 2), 'tnt', { unstable: 'false' });
      a.run();
      a.put(at(3, 1, 2), 'redstone_block');
      a.run();
      expect(a.world.get(at(2, 1, 2)), `${id} the block is lit`).toBeNull();
      expect(
        a.engine.thingViews().map((one) => one.kind),
        id,
      ).toEqual(['tnt']);
      a.run(fuse - 1);
      expect(a.lines.includes('The TNT explodes.'), `${id} not yet`).toBe(false);
      a.run();
      expect(a.lines.includes('The TNT explodes.'), `${id} explodes`).toBe(true);
      expect(a.engine.thingViews(), id).toEqual([]);
      expect(
        a.said.some((one) => one.includes('lit TNT breaks')),
        id,
      ).toBe(true);
      // A summoned fuse of 10 explodes 9 ticks on (the fuse counts down from its first tick).
      const b = area(facts);
      b.run();
      b.engine.summon({ kind: 'tnt', pos: { x: 2.5, y: 1, z: 2.5 }, fuse: 10 });
      b.run(9);
      expect(b.lines.includes('The TNT explodes.'), `${id} fuse 10`).toBe(false);
      b.run();
      expect(b.lines.includes('The TNT explodes.'), `${id} fuse 10`).toBe(true);
    }
  });

  it('strikes a lightning rod for its measured ticks', () => {
    for (const { id, facts } of targets) {
      const a = area(facts);
      const rod = at(2, 1, 2);
      a.put(rod, 'lightning_rod', { facing: 'up', powered: 'false', waterlogged: 'false' });
      a.run();
      a.engine.summon({ kind: 'lightning_bolt', pos: { x: 2.5, y: 2, z: 2.5 } });
      a.run();
      expect(a.prop(rod, 'powered'), id).toBe('true');
      a.run((facts.things?.lightningRodTicks ?? 0) - 1);
      expect(a.prop(rod, 'powered'), `${id} still struck`).toBe('true');
      a.run();
      expect(a.prop(rod, 'powered'), `${id} let go`).toBe('false');
      expect(a.engine.thingViews(), `${id} the bolt is gone`).toEqual([]);
    }
  });

  it('runs no things without the facts and says so', () => {
    const facts = targets[0]?.facts as RedstoneFacts;
    const { things: _things, ...without } = facts;
    const a = area(without as RedstoneFacts);
    expect(a.engine.summon({ kind: 'item', pos: { x: 2.5, y: 2, z: 2.5 } })).toBeUndefined();
    expect(
      a.said.some((one) => one.includes('only in Minecraft')),
      'said',
    ).toBe(true);
    a.put(at(2, 1, 2), 'tnt', { unstable: 'false' });
    a.put(at(3, 1, 2), 'redstone_block');
    a.run();
    expect(a.world.get(at(2, 1, 2))).toBeNull();
    expect(a.engine.thingViews()).toEqual([]);
  });
});

describe("B1076's things cases through the engine (B1084)", () => {
  it('plays each tick for tick on both targets, but the lanes said, not run', () => {
    const report: string[] = [];
    let played = 0;
    for (const { id, facts } of targets) {
      const cases = loadB1076Cases(id, 'things');
      expect(cases.map((one) => one.name).sort(), id).toEqual([
        'things_arrows',
        'things_items',
        'things_lightning',
        'things_minecart',
        'things_mob',
        'things_tnt',
      ]);
      for (const one of cases) {
        played += 1;
        const ignore = THINGS_B1076_IGNORED[one.name];
        const until = THINGS_B1076_UNTIL[one.name];
        const result = playB1076Case(one, id, facts, {
          ...(ignore === undefined ? {} : { ignore }),
          ...(until === undefined ? {} : { until }),
        });
        const first = result.mismatches[0];
        if (first !== undefined || result.unplayable.length > 0) {
          report.push(
            first === undefined
              ? `${id} ${one.name}: cannot play ${result.unplayable.join(', ')}`
              : `${id} ${one.name}: tick ${first.tick} at ${first.pos}: game ${first.game}, engine ${first.engine}`,
          );
        }
        // What is left out must still differ (so the lists stay true).
        if (ignore !== undefined || until !== undefined) {
          const whole = playB1076Case(one, id, facts);
          if (whole.mismatches.length === 0) report.push(`${id} ${one.name}: matches whole`);
        }
      }
    }
    expect(report).toEqual([]);
    expect(played).toBe(12);
  });
});
