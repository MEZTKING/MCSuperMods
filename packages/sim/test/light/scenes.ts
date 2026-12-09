/**
 * Scenes for the light engine's tests: the measured facts of a target, a seeded mix of blocks
 * that block light every way the facts know (full, one level, by face shape, sources), and a
 * Try it sized hills ground with caves and torches for the cost.
 */
import type { PreviewFacts } from '@msm/plugin-api';
import {
  type BlockPos,
  type BlockState,
  fromPreviewFacts,
  groundState,
  quickWorld,
  SimWorld,
  type VanillaStateFacts,
} from '../../src/index.js';
import { builtInTargets } from '../lower-fixture.js';

/** Each target's measured facts, by target id. */
export async function measuredFacts(): Promise<Map<string, VanillaStateFacts>> {
  const out = new Map<string, VanillaStateFacts>();
  for (const target of await builtInTargets()) {
    const load = (target as { loadPreviewFacts?: () => Promise<PreviewFacts> }).loadPreviewFacts;
    if (load !== undefined) out.set(target.id, fromPreviewFacts(await load.call(target)));
  }
  return out;
}

/** A seeded number generator (a linear congruential one; the tests' own, deterministic). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Blocks of every kind of light rule, and air several times so the mix stays open. */
export const MIX: readonly (string | null)[] = [
  null,
  null,
  null,
  null,
  null,
  'minecraft:stone',
  'minecraft:glass',
  'minecraft:oak_leaves[persistent=true]',
  'minecraft:water',
  'minecraft:stone_slab[type=bottom]',
  'minecraft:stone_slab[type=top]',
  'minecraft:stone_stairs[facing=east,half=bottom]',
  'minecraft:stone_stairs[facing=north,half=top,shape=outer_left]',
  'minecraft:snow[layers=1]',
  'minecraft:snow[layers=8]',
  'minecraft:farmland',
  'minecraft:oak_fence',
  'minecraft:torch',
  'minecraft:glowstone',
  'minecraft:light[level=9]',
  'minecraft:tinted_glass',
  'minecraft:redstone_lamp[lit=true]',
  'minecraft:cobweb',
];

export function mixState(text: string | null): BlockState | null {
  return text === null ? null : groundState(text);
}

/** A seeded world of the mix, sparse enough that light reaches far. */
export function mixedWorld(random: () => number, sx = 20, sy = 16, sz = 20): SimWorld {
  const world = new SimWorld(sx, sy, sz);
  for (let y = 0; y < sy; y += 1) {
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        if (random() < 0.45) continue;
        world.set({ x, y, z }, mixState(MIX[Math.floor(random() * MIX.length)] ?? null));
      }
    }
  }
  return world;
}

/** A random cell of a world. */
export function randomCell(world: SimWorld, random: () => number): BlockPos {
  return {
    x: Math.floor(random() * world.sizeX),
    y: Math.floor(random() * world.sizeY),
    z: Math.floor(random() * world.sizeZ),
  };
}

/**
 * The Hills Quick world in a full Try it area (48 by 32 by 48), with tunnels dug through its land
 * and torches along them and on the surface: the scene the cost is read on.
 */
export function hillsWithCaves(): SimWorld {
  const ground = quickWorld({ shape: 'hills', water: true, waterLevel: 9, trees: 'many', seed: 3 });
  const world = new SimWorld(ground.size.x, ground.size.y, ground.size.z);
  const states = ground.palette.map((text, i) => (i === 0 ? null : groundState(text)));
  let i = 0;
  for (let y = 0; y < ground.size.y; y += 1) {
    for (let z = 0; z < ground.size.z; z += 1) {
      for (let x = 0; x < ground.size.x; x += 1) {
        const state = states[ground.blocks[i] as number] ?? null;
        if (state !== null) world.set({ x, y, z }, state);
        i += 1;
      }
    }
  }
  const random = seeded(1162);
  const torch = groundState('minecraft:torch');
  for (let tunnel = 0; tunnel < 12; tunnel += 1) {
    let x = Math.floor(random() * world.sizeX);
    let y = 2 + Math.floor(random() * 8);
    let z = Math.floor(random() * world.sizeZ);
    for (let step = 0; step < 60; step += 1) {
      for (const [dx, dy, dz] of [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ] as const) {
        world.set({ x: x + dx, y: y + dy, z: z + dz }, null);
      }
      if (step % 8 === 0) world.set({ x, y, z }, torch);
      const turn = random();
      if (turn < 0.4) x += random() < 0.5 ? 1 : -1;
      else if (turn < 0.8) z += random() < 0.5 ? 1 : -1;
      else y = Math.max(1, Math.min(14, y + (random() < 0.5 ? 1 : -1)));
      x = Math.max(0, Math.min(world.sizeX - 2, x));
      z = Math.max(0, Math.min(world.sizeZ - 2, z));
    }
  }
  for (let n = 0; n < 40; n += 1) {
    const x = Math.floor(random() * world.sizeX);
    const z = Math.floor(random() * world.sizeZ);
    let y = world.sizeY - 1;
    while (y > 0 && world.get({ x, y: y - 1, z }) === null) y -= 1;
    world.set({ x, y, z }, torch);
  }
  return world;
}
