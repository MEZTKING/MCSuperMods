/**
 * B1161 (ADR 0147 D2, A1, A5): Minecraft's blocks on their measured shapes and surfaces, through
 * the real player path of the Try it area on both built-in targets: steps and slabs walked up,
 * flowers, rails and carpets walked over, fences not; ice and blue ice slide, soul sand and
 * honey slow, honey jumps lower; scaffolding holds the player on top and lets it drop through
 * while sneaking; water and lava are swum in; placing replaces what the game replaces; offset
 * plants sit at a position's own offset, inside the game's range.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { movementOf } from '../../src/blocks/shapes.js';
import type { LocalWorldSource } from '../../src/index.js';
import { pick } from '../../src/player/index.js';
import {
  at,
  factsArea,
  floorOf,
  type TargetWithFacts,
  targetsWithFacts,
  ticks,
  vanilla,
  walk,
} from './facts-world.js';

let targets: readonly TargetWithFacts[] = [];

beforeAll(async () => {
  targets = await targetsWithFacts();
});

/** Walks east for `n` ticks. */
function walkEast(area: LocalWorldSource, n: number, input: Parameters<typeof walk>[1] = {}) {
  for (let i = 0; i < n; i += 1) {
    walk(area, { forward: 1, ...input });
    area.tick();
  }
}

/** How far the player slides after walking 40 ticks east over a floor of `ground` and stopping. */
function slide(target: TargetWithFacts, ground: string): number {
  const area = factsArea(target, { x: 3.5, y: 1, z: 4.5 });
  floorOf(area, vanilla(ground));
  ticks(area, 3);
  walkEast(area, 40);
  walk(area);
  const from = area.player.position.x;
  ticks(area, 60);
  return area.player.position.x - from;
}

/** Blocks a second the player settles at walking east over a floor of `ground`. */
function speedOn(target: TargetWithFacts, ground: string): number {
  const area = factsArea(target, { x: 3.5, y: 1, z: 4.5 });
  floorOf(area, vanilla(ground));
  ticks(area, 3);
  walkEast(area, 40);
  const from = area.player.position.x;
  walkEast(area, 20);
  return area.player.position.x - from;
}

/** How high the player jumps from a floor of `ground`. */
function jumpOn(target: TargetWithFacts, ground: string): number {
  const area = factsArea(target, { x: 4.5, y: 1, z: 4.5 });
  floorOf(area, vanilla(ground));
  ticks(area, 5);
  const from = area.player.position.y;
  walk(area, { jump: true });
  let top = from;
  for (let i = 0; i < 30; i += 1) {
    area.tick();
    walk(area);
    top = Math.max(top, area.player.position.y);
  }
  return top - from;
}

describe('real shapes, surfaces and movement (B1161)', () => {
  it('walks up a slab and stairs onto a block, through flowers and rails and over a carpet', () => {
    for (const target of targets) {
      const area = factsArea(target);
      area.world.set(at(7, 0, 4), vanilla('oak_slab', { type: 'bottom' }));
      area.world.set(at(8, 0, 4), vanilla('oak_stairs', { facing: 'east', half: 'bottom' }));
      area.world.set(at(9, 0, 4), vanilla('stone'));
      walkEast(area, 30);
      expect(area.player.position.x, target.id).toBeGreaterThan(9.5);
      expect(area.player.position.y, target.id).toBeCloseTo(1, 9);

      const through = factsArea(target);
      through.world.set(at(6, 0, 4), vanilla('poppy'));
      through.world.set(at(7, 0, 4), vanilla('rail', { shape: 'east_west' }));
      through.world.set(at(8, 0, 4), vanilla('short_grass'));
      through.world.set(at(9, 0, 4), vanilla('torch'));
      for (let x = 11; x < 20; x += 1) through.world.set(at(x, 0, 4), vanilla('white_carpet'));
      walkEast(through, 50);
      expect(through.player.position.x, target.id).toBeGreaterThan(14);
      expect(through.player.position.y, target.id).toBeCloseTo(1 / 16, 6);
    }
  });

  it('does not walk or jump over a fence, which stops the player a block and a half high', () => {
    for (const target of targets) {
      const area = factsArea(target);
      area.world.set(at(7, 0, 4), vanilla('oak_fence'));
      walkEast(area, 20);
      for (let i = 0; i < 20; i += 1) {
        walk(area, { forward: 1, jump: true });
        area.tick();
      }
      expect(area.player.position.x, target.id).toBeLessThan(7 + 6 / 16 - 0.29);
      expect(area.catalogue.collision(vanilla('oak_fence'))[0]?.[4], target.id).toBe(1.5);
    }
  });

  it('slides on ice (0.98) and further on blue ice (0.989)', () => {
    for (const target of targets) {
      const area = factsArea(target);
      expect(movementOf(area.catalogue.collision(vanilla('ice')))?.surface?.friction).toBe(0.98);
      expect(movementOf(area.catalogue.collision(vanilla('blue_ice')))?.surface?.friction).toBe(
        0.989,
      );
      const stone = slide(target, 'stone');
      const ice = slide(target, 'ice');
      const blue = slide(target, 'blue_ice');
      expect(stone, target.id).toBeLessThan(0.5);
      expect(ice, target.id).toBeGreaterThan(stone * 4);
      expect(blue, target.id).toBeGreaterThan(ice);
    }
  });

  it('slows on soul sand and honey (speed 0.4) and jumps lower from honey (0.5)', () => {
    for (const target of targets) {
      const stone = speedOn(target, 'stone');
      expect(stone, target.id).toBeCloseTo(0.2158 * 20, 0);
      for (const slow of ['soul_sand', 'honey_block']) {
        const ratio = speedOn(target, slow) / stone;
        // Settled speed with the factor kept each tick: 0.098 / (1 - 0.546 * 0.4) of 0.2158.
        expect(ratio, `${target.id} ${slow}`).toBeGreaterThan(0.5);
        expect(ratio, `${target.id} ${slow}`).toBeLessThan(0.65);
      }
      expect(jumpOn(target, 'stone'), target.id).toBeGreaterThan(1.1);
      expect(jumpOn(target, 'honey_block'), target.id).toBeLessThan(0.4);
      expect(jumpOn(target, 'soul_sand'), target.id).toBeGreaterThan(1.1);
    }
  });

  it('stands on scaffolding and drops through it while sneaking; a bottom piece holds it on its floor', () => {
    for (const target of targets) {
      const area = factsArea(target, { x: 10.5, y: 3, z: 4.5 });
      for (let y = 0; y < 3; y += 1) {
        area.world.set(at(10, y, 4), vanilla('scaffolding', { bottom: 'false', distance: '0' }));
      }
      ticks(area, 10);
      expect(area.player.position.y, target.id).toBe(3);
      walk(area, { sneak: true });
      ticks(area, 40);
      expect(area.player.position.y, target.id).toBe(0);

      const bottom = factsArea(target, { x: 20.5, y: 1, z: 4.5 });
      bottom.world.set(at(20, 0, 4), vanilla('scaffolding', { bottom: 'true', distance: '1' }));
      ticks(bottom, 10);
      expect(bottom.player.position.y, target.id).toBe(1);
      walk(bottom, { sneak: true });
      ticks(bottom, 20);
      expect(bottom.player.position.y, target.id).toBeCloseTo(2 / 16, 6);
    }
  });

  it('stops at an edge while sneaking', () => {
    for (const target of targets) {
      const area = factsArea(target, { x: 4.5, y: 1, z: 4.5 });
      for (let x = 3; x < 7; x += 1) area.world.set(at(x, 0, 4), vanilla('stone'));
      ticks(area, 3);
      walkEast(area, 60, { sneak: true });
      expect(area.player.position.y, target.id).toBe(1);
      expect(area.player.position.x, target.id).toBeGreaterThan(7);
      expect(area.player.position.x, target.id).toBeLessThan(7.3);
    }
  });

  it('sinks and rises in water, and swims slowly in lava', () => {
    for (const target of targets) {
      const area = factsArea(target, { x: 4.5, y: 3, z: 4.5 });
      for (let y = 0; y < 8; y += 1) area.world.set(at(4, y, 4), vanilla('water', { level: '0' }));
      ticks(area, 20);
      const sunk = area.player.position.y;
      expect(sunk, target.id).toBeLessThan(3);
      expect(sunk, target.id).toBeGreaterThan(2);
      expect(area.player.inFluid, target.id).toBe('water');
      for (let i = 0; i < 20; i += 1) {
        walk(area, { jump: true });
        area.tick();
      }
      expect(area.player.position.y, target.id).toBeGreaterThan(sunk + 1);

      const lava = factsArea(target, { x: 4.5, y: 1, z: 4.5 });
      floorOf(lava, vanilla('lava', { level: '0' }));
      ticks(lava, 5);
      expect(lava.player.inFluid, target.id).toBe('lava');
      const from = lava.player.position.x;
      walkEast(lava, 20);
      expect(lava.player.position.x - from, target.id).toBeLessThan(1.5);
    }
  });

  it('places stone into grass and one snow layer, but not into two', () => {
    for (const target of targets) {
      const area = factsArea(target);
      const place = (x: number, y: number, z: number) =>
        area.act({
          type: 'place',
          pos: at(x, y, z),
          face: 'up',
          hit: { x: 0.5, y: 1, z: 0.5 },
          block: 'minecraft:stone',
        });
      // Clicked: grass and one snow layer take the stone in their place.
      area.world.set(at(10, 0, 4), vanilla('short_grass'));
      place(10, 0, 4);
      expect(area.world.get(at(10, 0, 4))?.name, target.id).toBe('minecraft:stone');
      expect(area.world.get(at(10, 1, 4)), target.id).toBeNull();
      area.world.set(at(12, 0, 4), vanilla('snow', { layers: '1' }));
      place(12, 0, 4);
      expect(area.world.get(at(12, 0, 4))?.name, target.id).toBe('minecraft:stone');
      // Beside: grass where the stone goes gives way.
      area.world.set(at(14, 0, 4), vanilla('fern'));
      place(14, -1, 4);
      expect(area.world.get(at(14, 0, 4))?.name, target.id).toBe('minecraft:stone');
      // Two layers of snow are kept: clicked, the stone goes on top; beside, nothing is placed.
      area.world.set(at(16, 0, 4), vanilla('snow', { layers: '2' }));
      place(16, 0, 4);
      expect(area.world.get(at(16, 0, 4))?.name, target.id).toBe('minecraft:snow');
      expect(area.world.get(at(16, 1, 4))?.name, target.id).toBe('minecraft:stone');
      area.world.set(at(18, 0, 4), vanilla('snow', { layers: '2' }));
      place(18, -1, 4);
      expect(area.world.get(at(18, 0, 4))?.name, target.id).toBe('minecraft:snow');
      // A flower is not replaced: the stone goes on it only where there is room.
      area.world.set(at(20, 0, 4), vanilla('poppy'));
      place(20, -1, 4);
      expect(area.world.get(at(20, 0, 4))?.name, target.id).toBe('minecraft:poppy');
    }
  });

  it("offsets a flower by its position, the same each time and inside the game's range", () => {
    for (const target of targets) {
      const area = factsArea(target);
      const xs = new Set<number>();
      for (const [id, xz, y] of [
        ['poppy', 0.25, 0],
        ['fern', 0.25, 0.2],
        ['pointed_dripstone', 0.125, 0],
      ] as const) {
        const offset = (x: number, y: number, z: number) =>
          area.stateFacts.offset(vanilla(id), { x, y, z });
        for (let x = 0; x < 16; x += 1) {
          for (let z = 0; z < 16; z += 1) {
            const moved = offset(x, 0, z);
            expect(offset(x, 5, z)).toEqual(moved);
            expect(Math.abs(moved.x)).toBeLessThanOrEqual(xz + 1e-9);
            expect(Math.abs(moved.z)).toBeLessThanOrEqual(xz + 1e-9);
            expect(moved.y).toBeLessThanOrEqual(0);
            expect(moved.y).toBeGreaterThanOrEqual(-y - 1e-9);
            // One of the sixteen steps of the range.
            const step = (moved.x + xz) / ((2 * xz) / 15);
            expect(Math.abs(step - Math.round(step))).toBeLessThan(1e-9);
            if (id === 'poppy') xs.add(Math.round(step));
          }
        }
      }
      expect(xs.size, target.id).toBe(16);
      // Bamboo's collision moves with it, a fern's outline does not (B1158's flags); a poppy is
      // pointed at where it stands.
      expect(movementOf(area.catalogue.collision(vanilla('bamboo')))?.offset).toBeDefined();
      expect(movementOf(area.catalogue.outline(vanilla('fern')))).toBeUndefined();
      area.world.set(at(10, 0, 4), vanilla('poppy'));
      const shift = movementOf(area.catalogue.outline(vanilla('poppy')))?.offset?.(10, 0, 4);
      const lookup = (x: number, y: number, z: number) => area.world.get(at(x, y, z));
      const hit = pick(
        lookup,
        area.catalogue,
        { x: 10.5 + (shift?.x ?? 0), y: 2, z: 4.5 + (shift?.z ?? 0) },
        { x: 0, y: -1, z: 0 },
      );
      expect(hit?.pos, target.id).toEqual(at(10, 0, 4));
      expect(hit?.point.y, target.id).toBeCloseTo(10 / 16, 6);
    }
  });

  it('keeps full cubes without facts', () => {
    for (const target of targets) {
      const area = factsArea(target);
      area.setStateFacts(undefined);
      expect(area.catalogue.collision(vanilla('oak_fence'))).toEqual([[0, 0, 0, 1, 1, 1]]);
      area.setStateFacts(target.facts);
      expect(area.catalogue.collision(vanilla('oak_fence'))).not.toEqual([[0, 0, 0, 1, 1, 1]]);
    }
  });
});
