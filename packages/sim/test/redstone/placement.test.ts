/**
 * Vanilla redstone parts placed by hand (plan brief B904): the picker places a part as a prop,
 * and it takes the state the game gives it: facing the player, on the face clicked, a door with
 * both halves, a wall torch on a side, dust joining its neighbours, and nothing in the air.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalWorldSource } from '../../src/index.js';
import { partPlacement } from '../../src/redstone/placement.js';
import type { BlockPos, Face } from '../../src/types.js';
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

function area(redstone: RedstoneFacts): LocalWorldSource {
  const target = { ...FAKE_TARGET, redstone } as never;
  return new LocalWorldSource({ files: evFiles({}), target, seed: 3, logLimit: 10_000 });
}

/** Places `block` on the face of `pos`, looking along `yaw` and `pitch`. */
function place(
  world: LocalWorldSource,
  block: string,
  pos: BlockPos,
  face: Face,
  look: { yaw: number; pitch?: number } = { yaw: 180 },
): void {
  world.act({
    type: 'move',
    forward: 0,
    strafe: 0,
    jump: false,
    sneak: false,
    toggleFly: false,
    yaw: look.yaw,
    pitch: look.pitch ?? 0,
  });
  world.tick();
  world.act({ type: 'place', pos, face, hit: { x: 0.5, y: 0.5, z: 0.5 }, block });
}

describe('placing vanilla redstone parts by hand', () => {
  it('names a rule for every family the facts list', () => {
    for (const target of targets) {
      for (const part of Object.values(target.redstone.parts)) {
        for (const block of part.blocks) {
          expect(partPlacement(target.redstone, `minecraft:${block}`)).toBeDefined();
        }
      }
      expect(partPlacement(target.redstone, 'minecraft:stone')).toBeUndefined();
    }
  });

  it('turns a repeater and a comparator to face the player, their signal going away', () => {
    for (const target of targets) {
      const world = area(target.redstone);
      // Yaw 180 looks north: the input is on the south side, the player's.
      place(world, 'minecraft:repeater', at(4, -1, 4), 'up');
      expect(world.world.get(at(4, 0, 4))?.properties.facing).toBe('south');
      place(world, 'minecraft:comparator', at(6, -1, 4), 'up', { yaw: 90 });
      expect(world.world.get(at(6, 0, 4))?.properties.facing).toBe('east');
    }
  });

  it('points pistons at the player, observers away and hoppers into the block clicked', () => {
    for (const target of targets) {
      const world = area(target.redstone);
      place(world, 'minecraft:sticky_piston', at(4, -1, 4), 'up');
      expect(world.world.get(at(4, 0, 4))?.properties.facing).toBe('south');
      place(world, 'minecraft:piston', at(6, -1, 4), 'up', { yaw: 0, pitch: 80 });
      expect(world.world.get(at(6, 0, 4))?.properties.facing).toBe('up');
      place(world, 'minecraft:observer', at(8, -1, 4), 'up');
      expect(world.world.get(at(8, 0, 4))?.properties.facing).toBe('north');
      place(world, 'minecraft:stone', at(10, -1, 4), 'up');
      place(world, 'minecraft:hopper', at(10, 0, 4), 'east');
      expect(world.world.get(at(11, 0, 4))?.properties.facing).toBe('west');
      place(world, 'minecraft:hopper', at(10, 0, 4), 'up');
      expect(world.world.get(at(10, 1, 4))?.properties.facing).toBe('down');
    }
  });

  it('sets levers and buttons on the face clicked, and hangs a torch on a side', () => {
    for (const target of targets) {
      const world = area(target.redstone);
      place(world, 'minecraft:stone', at(4, -1, 4), 'up');
      place(world, 'minecraft:lever', at(4, 0, 4), 'east');
      expect(world.world.get(at(5, 0, 4))?.properties).toMatchObject({
        face: 'wall',
        facing: 'east',
      });
      place(world, 'minecraft:stone_button', at(4, 0, 4), 'up');
      expect(world.world.get(at(4, 1, 4))?.properties.face).toBe('floor');
      place(world, 'minecraft:redstone_torch', at(4, 0, 4), 'west');
      expect(world.world.get(at(3, 0, 4))).toEqual({
        name: 'minecraft:redstone_wall_torch',
        properties: { facing: 'west', lit: 'true' },
      });
      // A shelf of stone with air under it.
      place(world, 'minecraft:stone', at(10, -1, 4), 'up');
      place(world, 'minecraft:stone', at(10, 0, 4), 'up');
      place(world, 'minecraft:stone', at(10, 1, 4), 'east');
      place(world, 'minecraft:redstone_torch', at(11, 1, 4), 'down');
      expect(world.world.get(at(11, 0, 4))).toBeNull();
      expect(world.lines.at(-1)?.text).toContain('does not hang under a block');
    }
  });

  it('places an iron door with both halves and breaks both', () => {
    for (const target of targets) {
      const world = area(target.redstone);
      place(world, 'minecraft:iron_door', at(4, -1, 4), 'up');
      expect(world.world.get(at(4, 0, 4))?.properties).toMatchObject({
        half: 'lower',
        facing: 'north',
      });
      expect(world.world.get(at(4, 1, 4))?.properties.half).toBe('upper');
      world.act({ type: 'break', pos: at(4, 1, 4) });
      expect(world.world.get(at(4, 0, 4))).toBeNull();
    }
  });

  it('joins dust by itself and keeps dust, plates and repeaters off the air', () => {
    for (const target of targets) {
      const world = area(target.redstone);
      for (const x of [3, 4, 5]) place(world, 'minecraft:redstone_wire', at(x, -1, 4), 'up');
      world.tick();
      expect(world.world.get(at(4, 0, 4))?.properties).toMatchObject({
        east: 'side',
        west: 'side',
      });
      place(world, 'minecraft:stone', at(8, -1, 4), 'up');
      place(world, 'minecraft:stone', at(8, 0, 4), 'up');
      place(world, 'minecraft:redstone_wire', at(8, 1, 4), 'east');
      expect(world.world.get(at(9, 1, 4))).toBeNull();
      expect(world.lines.at(-1)?.text).toContain('needs a block under it');
    }
  });

  it('places a lone dust as a cross, as the game does, and keeps it one by itself', () => {
    for (const target of targets) {
      const world = area(target.redstone);
      place(world, 'minecraft:redstone_wire', at(4, -1, 4), 'up');
      const cross = { north: 'side', east: 'side', south: 'side', west: 'side' };
      expect(world.world.get(at(4, 0, 4))?.properties, target.id).toMatchObject(cross);
      world.tick();
      expect(world.world.get(at(4, 0, 4))?.properties, target.id).toMatchObject(cross);
      // Joined on one side, it runs straight through.
      place(world, 'minecraft:redstone_wire', at(5, -1, 4), 'up');
      world.tick();
      expect(world.world.get(at(4, 0, 4))?.properties, target.id).toMatchObject({
        east: 'side',
        west: 'side',
        north: 'none',
        south: 'none',
      });
    }
  });
});
