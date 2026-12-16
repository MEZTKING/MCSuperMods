/**
 * The area's edge line only where water flows out over it (B1094, after B1093): a real change in
 * a sea wakes the sea cells at the area's edge, but the water beyond the edge is the same sea in
 * the game, so nothing flows out and nothing is said; a source poured alone at the edge, and
 * flowing water that reaches the edge, still say "Keeps going in Minecraft".
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { GroundBuilder, LocalWorldSource } from '../../src/index.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { FAKE_TARGET } from '../blocks/helpers.js';
import { evFiles } from '../events/helpers.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

let targets: { id: string; redstone: RedstoneFacts }[] = [];

beforeAll(async () => {
  targets = (await targetsWith(redstoneOf)).map((one: Target) => ({
    id: one.id,
    redstone: one.redstone as RedstoneFacts,
  }));
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const STONE: BlockState = { name: 'minecraft:stone', properties: {} };
const SOURCE: BlockState = { name: 'minecraft:water', properties: { level: '0' } };
const EDGE = 'reach the edge of the area';
const SEA_TOP = 6;

function area(redstone: RedstoneFacts): LocalWorldSource {
  const target = { ...FAKE_TARGET, redstone } as never;
  return new LocalWorldSource({ files: evFiles({}), target, seed: 3, logLimit: 100_000 });
}

/** Stone to y 3 and a sea of sources to {@link SEA_TOP} over the whole area. */
function sea(): ReturnType<GroundBuilder['build']> {
  const ground = new GroundBuilder();
  const { size } = ground;
  for (let z = 0; z < size.z; z += 1) {
    for (let x = 0; x < size.x; x += 1) {
      for (let y = 0; y <= 3; y += 1) ground.set(x, y, z, 'minecraft:stone');
      for (let y = 4; y <= SEA_TOP; y += 1) ground.set(x, y, z, 'minecraft:water[level=0]');
    }
  }
  return ground.build();
}

/** Stone to y 3 and nothing above. */
function dry(): ReturnType<GroundBuilder['build']> {
  const ground = new GroundBuilder();
  const { size } = ground;
  for (let z = 0; z < size.z; z += 1) {
    for (let x = 0; x < size.x; x += 1) {
      for (let y = 0; y <= 3; y += 1) ground.set(x, y, z, 'minecraft:stone');
    }
  }
  return ground.build();
}

const said = (source: LocalWorldSource): boolean =>
  source.lines.some((line) => line.text.includes(EDGE));

describe('the edge line (B1094)', () => {
  it('is not said when a real change wakes a sea at the edge', () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.loadGround('generated', sea());
      source.tick();
      // A block put in the sea beside the west edge and taken out again, then one at a corner:
      // each wakes sea cells at the edge.
      source.world.set(at(1, SEA_TOP, 20), STONE);
      for (let i = 0; i < 10; i += 1) source.tick();
      source.world.set(at(1, SEA_TOP, 20), null);
      for (let i = 0; i < 20; i += 1) source.tick();
      source.world.set(at(0, SEA_TOP - 1, 0), STONE);
      for (let i = 0; i < 20; i += 1) source.tick();
      expect(source.world.get(at(1, SEA_TOP, 20))?.name, target.id).toBe('minecraft:water');
      expect(said(source), `${target.id} no edge line`).toBe(false);
    }
  });

  it('is said when a source poured alone at the edge flows out over it', () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.loadGround('generated', dry());
      source.tick();
      source.world.set(at(0, 4, 20), SOURCE);
      for (let i = 0; i < 10; i += 1) source.tick();
      expect(source.world.get(at(1, 4, 20))?.name, target.id).toBe('minecraft:water');
      expect(said(source), `${target.id} edge line`).toBe(true);
    }
  });

  it('is said when flowing water reaches the edge', () => {
    for (const target of targets) {
      const source = area(target.redstone);
      source.loadGround('generated', dry());
      source.tick();
      source.world.set(at(3, 4, 20), SOURCE);
      for (let i = 0; i < 30; i += 1) source.tick();
      expect(source.world.get(at(0, 4, 20))?.name, target.id).toBe('minecraft:water');
      expect(said(source), `${target.id} edge line`).toBe(true);
    }
  });
});
