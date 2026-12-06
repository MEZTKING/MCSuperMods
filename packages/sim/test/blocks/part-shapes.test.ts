/**
 * Vanilla redstone parts' shapes in Try it (B910's finding): a part is a prop, but it is pointed at,
 * outlined and walked into as the game shows it, by its state, not as a whole block. The player
 * walks over dust and onto a stone pressure plate, and the engine powers the plate.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalWorldSource } from '../../src/index.js';
import type { BlockPos, BlockState, Box } from '../../src/types.js';
import { evFiles } from '../events/helpers.js';
import { builtInTargets } from '../lower-fixture.js';
import { FAKE_TARGET } from './helpers.js';

let targets: { id: string; redstone: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await builtInTargets()).map((one: Target) => ({
    id: one.id,
    redstone: one.redstone as RedstoneFacts,
  }));
});

const EAST = -90;

function source(redstone: RedstoneFacts, start?: { x: number; y: number; z: number }) {
  const files = evFiles({});
  const target = { ...FAKE_TARGET, redstone } as never;
  return new LocalWorldSource({
    files,
    target,
    seed: 3,
    logLimit: 100_000,
    ...(start === undefined ? {} : { start }),
  });
}

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

/** A part's state with some properties set. */
function part(area: LocalWorldSource, id: string, changes: Record<string, string> = {}) {
  const block = area.catalogue.blockFor(`minecraft:${id}`);
  expect(block, id).toBeDefined();
  return area.catalogue.withProperties(block?.defaultState as BlockState, changes);
}

const px = (list: readonly Box[]): number[][] => list.map((b) => b.map((v) => v * 16));

describe('vanilla redstone part shapes', () => {
  it('lets the player walk through dust, wires, buttons, levers, torches, plates and rails', () => {
    for (const target of targets) {
      const area = source(target.redstone);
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
      const area = source(target.redstone);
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
      const area = source(target.redstone);
      // A wall lever facing north lies against the block to its south.
      expect(
        px(area.catalogue.outline(part(area, 'lever', { face: 'wall', facing: 'north' }))),
      ).toEqual([[5, 3, 10, 11, 13, 16]]);
      expect(
        px(area.catalogue.outline(part(area, 'lever', { face: 'wall', facing: 'east' }))),
      ).toEqual([[0, 3, 5, 6, 13, 11]]);
      expect(
        px(area.catalogue.outline(part(area, 'lever', { face: 'floor', facing: 'east' }))),
      ).toEqual([[4, 0, 5, 12, 6, 11]]);
      expect(
        px(area.catalogue.outline(part(area, 'lever', { face: 'ceiling', facing: 'north' }))),
      ).toEqual([[5, 10, 4, 11, 16, 12]]);
      expect(px(area.catalogue.outline(part(area, 'redstone_torch')))).toEqual([
        [6, 0, 6, 10, 10, 10],
      ]);
      // Dust: the dot, an arm east, and an arm north climbing the wall.
      const dust = px(
        area.catalogue.outline(part(area, 'redstone_wire', { east: 'side', north: 'up' })),
      );
      expect(dust).toContainEqual([3, 0, 3, 13, 1, 13]);
      expect(dust).toContainEqual([13, 0, 3, 16, 1, 13]);
      expect(dust).toContainEqual([3, 0, 0, 13, 1, 3]);
      expect(dust).toContainEqual([3, 0, 0, 13, 16, 1]);
      expect(dust).toHaveLength(4);
      // A pressed plate is lower.
      expect(
        px(area.catalogue.outline(part(area, 'stone_pressure_plate', { powered: 'true' }))),
      ).toEqual([[1, 0, 1, 15, 0.5, 15]]);
    }
  });

  it('gives doors, trapdoors and fence gates their shut or open panels', () => {
    for (const target of targets) {
      const area = source(target.redstone);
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
      const area = source(target.redstone);
      const c = area.catalogue;
      expect(px(c.outline(part(area, 'piston', { extended: 'true', facing: 'up' })))).toEqual([
        [0, 0, 0, 16, 12, 16],
      ]);
      expect(px(c.outline(part(area, 'piston', { extended: 'false' })))).toEqual([
        [0, 0, 0, 16, 16, 16],
      ]);
      expect(px(c.outline(part(area, 'piston_head', { facing: 'north' })))).toEqual([
        [0, 0, 0, 16, 16, 4],
        [6, 6, 4, 10, 10, 16],
      ]);
      // The hopper's bowl is hollow to stand in, its outline is not.
      const hopper = part(area, 'hopper', { facing: 'down' });
      expect(px(c.outline(hopper))).toContainEqual([0, 10, 0, 16, 16, 16]);
      expect(px(c.collision(hopper))).toContainEqual([0, 10, 0, 16, 11, 16]);
      expect(px(c.collision(hopper))).not.toContainEqual([0, 10, 0, 16, 16, 16]);
      expect(px(c.collision(part(area, 'lightning_rod', { facing: 'up' })))).toEqual([
        [6, 0, 6, 10, 16, 10],
      ]);
      expect(px(c.collision(part(area, 'sculk_sensor')))).toEqual([[0, 0, 0, 16, 8, 16]]);
      expect(px(c.collision(part(area, 'honey_block')))).toEqual([[1, 0, 1, 15, 15, 15]]);
      expect(px(c.outline(part(area, 'honey_block')))).toEqual([[0, 0, 0, 16, 16, 16]]);
    }
  });

  it('points past a wall lever at the block behind it', () => {
    for (const target of targets) {
      const area = source(target.redstone);
      // A wall lever facing west sits on the east side of its cell; the left part is open.
      const lever = part(area, 'lever', { face: 'wall', facing: 'west' });
      const outline = area.catalogue.outline(lever);
      expect(outline.every((b) => b[0] >= 10 / 16)).toBe(true);
    }
  });

  it('lets the Try it player walk over dust and onto a stone pressure plate, which the engine powers', () => {
    for (const target of targets) {
      const area = source(target.redstone, { x: 18.5, y: 0, z: 24.5 });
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
