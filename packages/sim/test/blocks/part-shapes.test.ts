/**
 * Vanilla redstone parts' shapes in Try it (B910's finding, measured since B1161): a part is a
 * prop, but it is pointed at, outlined and walked into as the game shows it, by its state, not as
 * a whole block. With the target's preview facts (ADR 0147 A1) every part takes the sweep's
 * shapes; B910's own boxes stay only for an area without them, and agree with the sweep for the
 * parts it once read wrong (piston heads, wall levers, the hopper's outline, hung bells). The
 * player walks over dust and onto a stone pressure plate, and the engine powers the plate.
 */

import type { PreviewFacts, RedstoneFacts } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalWorldSource } from '../../src/index.js';
import type { BlockPos, BlockState, Box } from '../../src/types.js';
import { evFiles } from '../events/helpers.js';
import { type TargetWithFacts, targetsWithFacts } from '../player/facts-world.js';
import { FAKE_TARGET } from './helpers.js';

let targets: readonly TargetWithFacts[] = [];

beforeAll(async () => {
  targets = await targetsWithFacts();
});

const EAST = -90;

function source(
  redstone: RedstoneFacts,
  start?: { x: number; y: number; z: number },
  facts?: PreviewFacts,
) {
  const files = evFiles({});
  const target = { ...FAKE_TARGET, redstone } as never;
  const area = new LocalWorldSource({
    files,
    target,
    seed: 3,
    logLimit: 100_000,
    ...(start === undefined ? {} : { start }),
  });
  if (facts !== undefined) area.setStateFacts(facts);
  return area;
}

/** An area with the target's measured facts. */
const measured = (target: TargetWithFacts, start?: { x: number; y: number; z: number }) =>
  source(target.redstone, start, target.facts);

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

/** A part's state with some properties set. */
function part(area: LocalWorldSource, id: string, changes: Record<string, string> = {}) {
  const block = area.catalogue.blockFor(`minecraft:${id}`);
  expect(block, id).toBeDefined();
  return area.catalogue.withProperties(block?.defaultState as BlockState, changes);
}

const px = (list: readonly Box[]): number[][] => list.map((b) => b.map((v) => v * 16));

/** Every state of a measured block, by its rows (the last property fastest). */
function everyState(facts: PreviewFacts, id: string): BlockState[] {
  const rows = facts.blockStates.blocks[`minecraft:${id}`];
  if (rows === undefined) throw new Error(`no ${id}`);
  const count = rows.properties.reduce((n, [, values]) => n * values.length, 1);
  const out: BlockState[] = [];
  for (let index = 0; index < count; index += 1) {
    const properties: Record<string, string> = {};
    let rest = index;
    for (let i = rows.properties.length - 1; i >= 0; i -= 1) {
      const [name, values] = rows.properties[i] as readonly [string, readonly string[]];
      properties[name] = values[rest % values.length] as string;
      rest = Math.floor(rest / values.length);
    }
    out.push({ name: `minecraft:${id}`, properties });
  }
  return out;
}

/**
 * The half-pixel cells a shape fills, as the spike compared shapes (B1156): the game joins boxes
 * its own way, so two right shapes can be different lists of boxes.
 */
function filled(list: readonly Box[]): string {
  const out: number[] = [];
  for (let x = 0; x < 32; x += 1) {
    for (let y = 0; y < 32; y += 1) {
      for (let z = 0; z < 32; z += 1) {
        const [cx, cy, cz] = [(x + 0.5) / 32, (y + 0.5) / 32, (z + 0.5) / 32];
        if (
          list.some(
            (b) => b[0] < cx && cx < b[3] && b[1] < cy && cy < b[4] && b[2] < cz && cz < b[5],
          )
        ) {
          out.push((x * 32 + y) * 32 + z);
        }
      }
    }
  }
  return out.join(',');
}

/** Whether a shape covers a point given in pixels. */
const covers = (list: readonly Box[], x: number, y: number, z: number): boolean =>
  list.some(
    (b) =>
      b[0] * 16 <= x &&
      x <= b[3] * 16 &&
      b[1] * 16 <= y &&
      y <= b[4] * 16 &&
      b[2] * 16 <= z &&
      z <= b[5] * 16,
  );

describe('vanilla redstone part shapes', () => {
  it('lets the player walk through dust, wires, buttons, levers, torches, plates and rails', () => {
    for (const target of targets) {
      const area = measured(target);
      const walkThrough: [string, Record<string, string>][] = [
        ['redstone_wire', { north: 'side', south: 'side' }],
        ['redstone_torch', {}],
        ['redstone_wall_torch', { facing: 'east' }],
        ['lever', { face: 'wall', facing: 'west' }],
        ['stone_button', { face: 'floor' }],
        ['oak_button', { face: 'wall', facing: 'north' }],
        ['stone_pressure_plate', {}],
        ['heavy_weighted_pressure_plate', {}],
        ['tripwire', { attached: 'true' }],
        ['tripwire_hook', { facing: 'south' }],
        ['powered_rail', { shape: 'east_west' }],
        ['detector_rail', { shape: 'ascending_north' }],
      ];
      for (const [id, changes] of walkThrough) {
        const state = part(area, id, changes);
        expect(area.catalogue.collision(state), `${target.id} ${id}`).toEqual([]);
        const outline = area.catalogue.outline(state);
        expect(outline.length, `${target.id} ${id} outline`).toBeGreaterThan(0);
        expect(
          outline.some((b) => b[0] <= 0 && b[1] <= 0 && b[2] <= 0 && b[3] >= 1 && b[4] >= 1),
          `${target.id} ${id} is not a whole block`,
        ).toBe(false);
      }
    }
  });

  it('gives repeaters, comparators and daylight detectors a thin wall to step onto', () => {
    for (const target of targets) {
      const area = measured(target);
      expect(px(area.catalogue.collision(part(area, 'repeater')))).toEqual([[0, 0, 0, 16, 2, 16]]);
      expect(px(area.catalogue.collision(part(area, 'comparator')))).toEqual([
        [0, 0, 0, 16, 2, 16],
      ]);
      expect(px(area.catalogue.collision(part(area, 'daylight_detector')))).toEqual([
        [0, 0, 0, 16, 6, 16],
      ]);
      // Full blocks stay full.
      expect(px(area.catalogue.collision(part(area, 'redstone_lamp')))).toEqual([
        [0, 0, 0, 16, 16, 16],
      ]);
      expect(px(area.catalogue.collision(part(area, 'observer')))).toEqual([[0, 0, 0, 16, 16, 16]]);
    }
  });

  it('turns levers, torches and dust by their state', () => {
    for (const target of targets) {
      const area = measured(target);
      // A wall lever facing north lies against the block to its south (the sweep's box, A1;
      // B910 read it two pixels taller).
      expect(
        px(area.catalogue.outline(part(area, 'lever', { face: 'wall', facing: 'north' }))),
      ).toEqual([[5, 4, 10, 11, 12, 16]]);
      expect(
        px(area.catalogue.outline(part(area, 'lever', { face: 'wall', facing: 'east' }))),
      ).toEqual([[0, 4, 5, 6, 12, 11]]);
      expect(
        px(area.catalogue.outline(part(area, 'lever', { face: 'floor', facing: 'east' }))),
      ).toEqual([[4, 0, 5, 12, 6, 11]]);
      expect(
        px(area.catalogue.outline(part(area, 'lever', { face: 'ceiling', facing: 'north' }))),
      ).toEqual([[5, 10, 4, 11, 16, 12]]);
      expect(px(area.catalogue.outline(part(area, 'redstone_torch')))).toEqual([
        [6, 0, 6, 10, 10, 10],
      ]);
      // Dust: the dot, an arm east, and an arm north climbing the wall (the game joins the boxes
      // its own way, so the points are checked).
      const dust = area.catalogue.outline(
        part(area, 'redstone_wire', { east: 'side', north: 'up' }),
      );
      expect(covers(dust, 8, 0.5, 8)).toBe(true);
      expect(covers(dust, 15, 0.5, 8)).toBe(true);
      expect(covers(dust, 8, 0.5, 1)).toBe(true);
      expect(covers(dust, 8, 12, 0.5)).toBe(true);
      expect(covers(dust, 1, 0.5, 8)).toBe(false);
      expect(covers(dust, 8, 12, 8)).toBe(false);
      // A pressed plate is lower.
      expect(
        px(area.catalogue.outline(part(area, 'stone_pressure_plate', { powered: 'true' }))),
      ).toEqual([[1, 0, 1, 15, 0.5, 15]]);
    }
  });

  it('gives doors, trapdoors and fence gates their shut or open panels', () => {
    for (const target of targets) {
      const area = measured(target);
      const c = area.catalogue;
      expect(px(c.collision(part(area, 'oak_door', { facing: 'north', open: 'false' })))).toEqual([
        [0, 0, 13, 16, 16, 16],
      ]);
      expect(
        px(c.collision(part(area, 'oak_door', { facing: 'north', open: 'true', hinge: 'left' }))),
      ).toEqual([[0, 0, 0, 3, 16, 16]]);
      expect(px(c.collision(part(area, 'iron_trapdoor', { half: 'bottom' })))).toEqual([
        [0, 0, 0, 16, 3, 16],
      ]);
      expect(px(c.collision(part(area, 'iron_trapdoor', { half: 'top' })))).toEqual([
        [0, 13, 0, 16, 16, 16],
      ]);
      expect(
        px(c.collision(part(area, 'oak_trapdoor', { facing: 'north', open: 'true' }))),
      ).toEqual([[0, 0, 13, 16, 16, 16]]);
      expect(px(c.collision(part(area, 'oak_fence_gate', { facing: 'north' })))).toEqual([
        [0, 0, 6, 16, 24, 10],
      ]);
      expect(c.collision(part(area, 'oak_fence_gate', { open: 'true' }))).toEqual([]);
    }
  });

  it('shapes pistons, hoppers and the rest by their state', () => {
    for (const target of targets) {
      const area = measured(target);
      const c = area.catalogue;
      expect(px(c.outline(part(area, 'piston', { extended: 'true', facing: 'up' })))).toEqual([
        [0, 0, 0, 16, 12, 16],
      ]);
      expect(px(c.outline(part(area, 'piston', { extended: 'false' })))).toEqual([
        [0, 0, 0, 16, 16, 16],
      ]);
      // The arm reaches four pixels into the piston's block, all of it only when not short (the
      // sweep's, A1; B910 had 16 and 12).
      expect(px(c.outline(part(area, 'piston_head', { facing: 'north', short: 'false' })))).toEqual(
        [
          [0, 0, 0, 16, 16, 4],
          [6, 6, 4, 10, 10, 20],
        ],
      );
      expect(px(c.outline(part(area, 'piston_head', { facing: 'north', short: 'true' })))).toEqual([
        [0, 0, 0, 16, 16, 4],
        [6, 6, 4, 10, 10, 16],
      ]);
      // The hopper's bowl is hollow to stand in and to point into (the sweep's outline is its
      // collision, A1; B910's outline was solid on top).
      const hopper = part(area, 'hopper', { facing: 'down' });
      expect(filled(c.outline(hopper))).toBe(filled(c.collision(hopper)));
      expect(px(c.outline(hopper))).not.toContainEqual([0, 10, 0, 16, 16, 16]);
      expect(px(c.collision(hopper))).toContainEqual([0, 10, 0, 4, 11, 16]);
      expect(px(c.collision(part(area, 'lightning_rod', { facing: 'up' })))).toEqual([
        [6, 0, 6, 10, 16, 10],
      ]);
      expect(px(c.collision(part(area, 'sculk_sensor')))).toEqual([[0, 0, 0, 16, 8, 16]]);
      expect(px(c.collision(part(area, 'honey_block')))).toEqual([[1, 0, 1, 15, 15, 15]]);
      expect(px(c.outline(part(area, 'honey_block')))).toEqual([[0, 0, 0, 16, 16, 16]]);
      // A hung bell: rim, body and the bar it hangs from (the sweep's three boxes, A1).
      expect(px(c.outline(part(area, 'bell', { attachment: 'ceiling', facing: 'north' })))).toEqual(
        [
          [4, 4, 4, 12, 6, 12],
          [5, 6, 5, 11, 13, 11],
          [7, 13, 7, 9, 16, 9],
        ],
      );
      // Shelves and copper golem statues are no whole blocks (B910 had full cubes).
      expect(
        px(c.collision({ name: 'minecraft:oak_shelf', properties: { facing: 'north' } })),
      ).toContainEqual([0, 4, 13, 16, 16, 16]);
      const statue = c.outline({ name: 'minecraft:copper_golem_statue', properties: {} });
      expect(px(statue)).not.toEqual([[0, 0, 0, 16, 16, 16]]);
    }
  });

  // One test a block, the differences gathered and checked once: one test of every state of all
  // four blocks on both targets, each with its own expect, outran the time limit under load.
  it.each(['piston_head', 'lever', 'hopper', 'bell'])(
    "keeps B910's own boxes for an area without facts, agreeing with the sweep where it was wrong: %s",
    (id) => {
      const differ: string[] = [];
      for (const target of targets) {
        const without = source(target.redstone);
        const withFacts = measured(target);
        for (const state of everyState(target.facts, id)) {
          if (
            filled(without.catalogue.outline(state)) !== filled(withFacts.catalogue.outline(state))
          ) {
            differ.push(`${target.id} ${id} ${JSON.stringify(state.properties)}`);
          }
        }
      }
      expect(differ).toEqual([]);
    },
  );

  it('keeps a shelf a whole block without the facts, as before', () => {
    for (const target of targets) {
      const without = source(target.redstone);
      expect(
        px(without.catalogue.collision({ name: 'minecraft:oak_shelf', properties: {} })),
      ).toEqual([[0, 0, 0, 16, 16, 16]]);
    }
  });

  it('points past a wall lever at the block behind it', () => {
    for (const target of targets) {
      const area = measured(target);
      // A wall lever facing west sits on the east side of its cell; the left part is open.
      const lever = part(area, 'lever', { face: 'wall', facing: 'west' });
      const outline = area.catalogue.outline(lever);
      expect(outline.every((b) => b[0] >= 10 / 16)).toBe(true);
    }
  });

  it('lets the Try it player walk over dust and onto a stone pressure plate, which the engine powers', () => {
    for (const target of targets) {
      const area = measured(target, { x: 18.5, y: 0, z: 24.5 });
      area.world.set(at(20, 0, 24), part(area, 'redstone_wire'));
      area.world.set(at(21, 0, 24), part(area, 'redstone_wire'));
      area.world.set(at(24, 0, 24), part(area, 'stone_pressure_plate'));
      area.world.set(at(24, 0, 25), part(area, 'redstone_lamp'));
      for (let i = 0; i < 3; i++) area.tick();
      expect(area.world.get(at(24, 0, 24))?.properties.powered).toBe('false');
      area.act({
        type: 'move',
        forward: 1,
        strafe: 0,
        jump: false,
        sneak: false,
        toggleFly: false,
        yaw: EAST,
        pitch: 0,
      });
      let pressed = false;
      for (let i = 0; i < 60 && !pressed; i++) {
        area.tick();
        const x = area.player.position.x;
        if (x >= 24.2 && x <= 24.8) {
          area.act({
            type: 'move',
            forward: 0,
            strafe: 0,
            jump: false,
            sneak: false,
            toggleFly: false,
            yaw: EAST,
            pitch: 0,
          });
        }
        pressed = area.world.get(at(24, 0, 24))?.properties.powered === 'true';
      }
      // The player walked over the dust (not stopped by it, not lifted onto it) and is on the floor.
      expect(area.player.position.x, target.id).toBeGreaterThan(23.5);
      expect(area.player.position.y, target.id).toBeLessThan(0.1);
      expect(pressed, `${target.id}: the plate is pressed`).toBe(true);
      for (let i = 0; i < 3; i++) area.tick();
      expect(area.world.get(at(24, 0, 25))?.properties.lit, target.id).toBe('true');
    }
  });
});
