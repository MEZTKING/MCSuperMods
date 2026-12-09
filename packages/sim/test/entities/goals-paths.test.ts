/**
 * MSM's own path search for the mobs (B1168, ADR 0147 D5, TL4): nodes only where the mob's box
 * fits on the real shapes, steps up of one block, falls of three, no water or lava, diagonals
 * that cut no corner, partial paths when the goal cannot be reached, and a mob climbing a step
 * by jumping.
 */
import { describe, expect, it } from 'vitest';
import { findPath, PATH_MAX_FALL, StandingCache } from '../../src/entities/paths.js';
import { type BlockState, buildCatalogue, SimWorld, type Vec3 } from '../../src/index.js';
import { FAKE_TARGET, testFiles, testLog } from '../blocks/helpers.js';
import { flatDistance, goalArea, play, spawnAt } from './goals-helpers.js';

const shapes = buildCatalogue(testFiles(), FAKE_TARGET, testLog());
const cube: BlockState = { name: 'test:cube', properties: {} };
const slab: BlockState = {
  name: 'test:slab',
  properties: { type: 'bottom', waterlogged: 'false' },
};
const water: BlockState = { name: 'minecraft:water', properties: { level: '0' } };

function grid(world: SimWorld, size = { width: 0.6, height: 1.8 }) {
  return new StandingCache({ lookup: (x, y, z) => world.get({ x, y, z }), shapes }, size);
}

/** Every node fits the mob, and each follows the one before by one column, one up or three down. */
function checkPath(cache: StandingCache, from: Vec3, nodes: readonly Vec3[]): void {
  let before = from;
  for (const node of nodes) {
    const x = Math.floor(node.x);
    const z = Math.floor(node.z);
    expect(cache.clear(x, z, node.y, cache.mobHeight)).toBe(true);
    expect(Math.abs(x - Math.floor(before.x))).toBeLessThanOrEqual(1);
    expect(Math.abs(z - Math.floor(before.z))).toBeLessThanOrEqual(1);
    expect(node.y - before.y).toBeLessThanOrEqual(1 + 1e-9);
    expect(before.y - node.y).toBeLessThanOrEqual(PATH_MAX_FALL + 1e-9);
    before = node;
  }
}

describe('findPath', () => {
  it('goes round a wall and never through a block', () => {
    const world = new SimWorld();
    for (let x = 5; x <= 30; x++) for (let y = 0; y < 3; y++) world.set({ x, y, z: 20 }, cube);
    const cache = grid(world);
    const from = { x: 15.5, y: 0, z: 15.5 };
    const path = findPath(cache, from, { x: 15.5, y: 0, z: 25.5 }, 4000);
    expect(path.reached).toBe(true);
    checkPath(cache, from, path.nodes);
    expect(path.nodes.some((n) => n.x < 5 || n.x > 31)).toBe(true);
  });

  it('steps up one block, stands on a slab and drops three, but not four', () => {
    const world = new SimWorld();
    // A slab, then a one-block step, then a tower of four with a three-block ledge beside it.
    world.set({ x: 11, y: 0, z: 10 }, slab);
    world.set({ x: 12, y: 0, z: 10 }, cube);
    const cache = grid(world);
    const from = { x: 10.5, y: 0, z: 10.5 };
    const path = findPath(cache, from, { x: 12.5, y: 1, z: 10.5 }, 4000);
    expect(path.reached).toBe(true);
    expect(path.nodes.map((n) => n.y)).toEqual([0.5, 1]);

    const tall = new SimWorld();
    for (let y = 0; y < 4; y++) tall.set({ x: 20, y, z: 20 }, cube);
    const tallCache = grid(tall);
    const top = { x: 20.5, y: 4, z: 20.5 };
    // Four down is too far: no way off the tower.
    expect(findPath(tallCache, top, { x: 25.5, y: 0, z: 20.5 }, 4000).reached).toBe(false);
    tall.set({ x: 21, y: 0, z: 20 }, cube);
    const off = findPath(grid(tall), top, { x: 25.5, y: 0, z: 20.5 }, 4000);
    expect(off.reached).toBe(true);
    expect(off.nodes[0]).toEqual({ x: 21.5, y: 1, z: 20.5 });
  });

  it('keeps out of water and does not climb two blocks', () => {
    const world = new SimWorld();
    for (let z = 0; z < 48; z++) world.set({ x: 20, y: 0, z }, water);
    const cache = grid(world);
    const across = findPath(cache, { x: 15.5, y: 0, z: 20.5 }, { x: 25.5, y: 0, z: 20.5 }, 4000);
    expect(across.reached).toBe(false);
    expect(across.nodes.every((n) => Math.floor(n.x) !== 20)).toBe(true);

    const wall = new SimWorld();
    for (let z = 0; z < 48; z++) for (let y = 0; y < 2; y++) wall.set({ x: 20, y, z }, cube);
    expect(
      findPath(grid(wall), { x: 15.5, y: 0, z: 20.5 }, { x: 25.5, y: 0, z: 20.5 }, 4000).reached,
    ).toBe(false);
  });

  it('fits a wide mob only where it has room, and cuts no corner', () => {
    const world = new SimWorld();
    // A one-block gap in a wall: a thin mob passes, a wide one does not.
    for (let x = 0; x < 48; x++)
      if (x !== 24) for (let y = 0; y < 3; y++) world.set({ x, y, z: 20 }, cube);
    const thin = findPath(
      grid(world),
      { x: 24.5, y: 0, z: 15.5 },
      { x: 24.5, y: 0, z: 25.5 },
      4000,
    );
    expect(thin.reached).toBe(true);
    const wide = grid(world, { width: 1.4, height: 0.9 });
    const blocked = findPath(wide, { x: 24.5, y: 0, z: 15.5 }, { x: 24.5, y: 0, z: 25.5 }, 4000);
    expect(blocked.reached).toBe(false);
    // Low ceiling: a tall mob cannot stand under a block 1.5 up.
    const low = new SimWorld();
    low.set({ x: 10, y: 1, z: 10 }, slab);
    expect(Number.isNaN(grid(low).standAt(10, 0, 10))).toBe(true);
    expect(grid(low, { width: 0.4, height: 0.5 }).standAt(10, 0, 10)).toBe(0);

    const corner = new SimWorld();
    corner.set({ x: 11, y: 0, z: 10 }, cube);
    const diag = findPath(
      grid(corner),
      { x: 10.5, y: 0, z: 10.5 },
      { x: 11.5, y: 0, z: 11.5 },
      4000,
    );
    checkPath(grid(corner), { x: 10.5, y: 0, z: 10.5 }, diag.nodes);
    expect(diag.nodes[0]).toEqual({ x: 10.5, y: 0, z: 11.5 });
  });

  it('gives the way to the nearest node when the goal cannot be reached, inside its budget', () => {
    const world = new SimWorld();
    for (let x = 0; x < 48; x++) for (let y = 0; y < 3; y++) world.set({ x, y, z: 30 }, cube);
    const cache = grid(world);
    const path = findPath(cache, { x: 20.5, y: 0, z: 20.5 }, { x: 20.5, y: 0, z: 40.5 }, 4000);
    expect(path.reached).toBe(false);
    expect(path.nodes.at(-1)).toEqual({ x: 20.5, y: 0, z: 29.5 });
    expect(
      findPath(cache, { x: 20.5, y: 0, z: 20.5 }, { x: 20.5, y: 0, z: 40.5 }, 25).visited,
    ).toBe(25);
  });
});

describe('a mob on its path', () => {
  it('jumps up a one-block step to reach the player', () => {
    const { entities, wall } = goalArea();
    // A platform one block high, all across the area.
    wall({ x: 0, y: 0, z: 26 }, { x: 47, y: 0, z: 47 });
    const zombie = spawnAt(entities, 'zombie', 22, 20);
    const player = { x: 22.5, y: 1, z: 30.5 };
    play(entities, 200, player);
    expect(zombie.position.y).toBeCloseTo(1, 5);
    expect(flatDistance(zombie.position, player)).toBeLessThan(2.2);
  });
});
