/**
 * Wave T3 wired into the source (B1169b): a project mob takes its definition's health and a
 * project sword its damage through the mob hooks (B1167), a mob with `tempt` follows the held
 * item once the goals are connected (B1168), flint and steel lights an obsidian frame from the
 * hand (B1169), and a save's chest is in before the redstone settles, so a comparator beside it
 * reads it (B1170's extras).
 */
import type { PreviewFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { GROUND_SIZE, type GroundBlocks, LocalWorldSource, type SimFiles } from '../src/index.js';
import { goalFiles, goalMob } from './entities/goals-helpers.js';
import { builtInTargets, lowerFixture } from './lower-fixture.js';

const UP = { x: 0.5, y: 1, z: 0.5 };
const PET = 'msm_sample_creatures:pet';
const RUBY_SWORD = 'msm_sample_mod:ruby_sword';

let target: Target;
let facts: PreviewFacts;
let creatures: SimFiles;

beforeAll(async () => {
  target = (await builtInTargets())[0] as Target;
  facts = await (target.loadPreviewFacts?.() as Promise<PreviewFacts>);
  const mod = (await lowerFixture('sample-mod', target)).files;
  creatures = new Map([
    ...(await lowerFixture('sample-creatures', target)).files,
    ...[...mod].filter(([path]) => path.startsWith('msm/msm_sample_mod/item/')),
  ]);
}, 120_000);

function area(files: SimFiles): LocalWorldSource {
  const s = new LocalWorldSource({ files, target, seed: 9, logLimit: 10_000 });
  s.setStateFacts(facts);
  return s;
}

describe('wave T3 in the source (B1169b)', () => {
  it("gives a project mob its definition's health and a project sword its damage", () => {
    const s = area(creatures);
    const made = s.entities.spawn(PET, { pos: { x: 20, y: -1, z: 20 }, face: 'up' });
    if (!made.spawned) throw new Error(made.reason);
    const id = made.entity.id;
    for (let i = 0; i < 30; i += 1) s.tick();
    s.act({ type: 'hit', entity: id, item: RUBY_SWORD });
    // The pet has 10 health (`msm:health`), the ruby sword deals 6 (B1156 TQ5): 20 and 1 without
    // the hooks' files.
    expect(s.entities.entity(id)?.health).toBe(4);
    expect(s.lines.map((line) => line.text)).toContain(
      'You hit Sample Pet for 6; it has 4 of 10 health.',
    );
    const [snapshot] = s.entities.snapshots();
    expect(snapshot).toMatchObject({ id, health: 4, plate: '4 of 10', hurt: true });
    for (let i = 0; i < 10; i += 1) s.tick();
    expect(s.entities.snapshots()[0]?.hurt).toBeUndefined();
  });

  it('lets a mob with tempt follow the item in the hand (the goals connected)', () => {
    const s = area(goalFiles());
    s.player.teleport({ x: 10.5, y: 0, z: 10.5 });
    const made = s.entities.spawn(goalMob('pig'), { pos: { x: 17, y: -1, z: 10 }, face: 'up' });
    if (!made.spawned) throw new Error(made.reason);
    const start = made.entity.position;
    const distance = (): number => {
      const at = s.entities.entity(made.entity.id)?.position ?? start;
      return Math.hypot(at.x - 10.5, at.z - 10.5);
    };
    const before = distance();
    // A treat by its item tag, resolved through the source's own tags.
    s.useItem('gz:apple');
    for (let i = 0; i < 100; i += 1) s.tick();
    expect(before).toBeGreaterThan(6);
    expect(distance()).toBeLessThan(3);
    expect(s.entities.entity(made.entity.id)?.goal).toContain('follows your');
  });

  it('lights an obsidian frame with flint and steel from the hand', () => {
    const s = area(new Map());
    s.travel.attach({
      world: s.world,
      catalogue: () => s.catalogue,
      player: s.player,
      log: s.log,
      defaultDelay: () => 80,
      coordinateScale: () => 1,
    });
    const obsidian = { name: 'minecraft:obsidian', properties: {} };
    const min = { x: 10, y: 1, z: 10 };
    for (let i = -1; i <= 2; i += 1) {
      s.world.set({ x: min.x + i, y: 0, z: min.z }, obsidian);
      s.world.set({ x: min.x + i, y: 4, z: min.z }, obsidian);
    }
    for (let up = 1; up <= 3; up += 1) {
      s.world.set({ x: min.x - 1, y: up, z: min.z }, obsidian);
      s.world.set({ x: min.x + 2, y: up, z: min.z }, obsidian);
    }
    s.act({
      type: 'use',
      pos: { x: min.x, y: 0, z: min.z },
      face: 'up',
      hit: UP,
      item: 'minecraft:flint_and_steel',
    });
    for (let up = 1; up <= 3; up += 1) {
      for (let i = 0; i < 2; i += 1) {
        expect(s.world.get({ x: min.x + i, y: up, z: min.z })?.name).toBe(
          'minecraft:nether_portal',
        );
      }
    }
    expect(s.lines.map((line) => line.text)).toContain('You lit Nether Portal (2 by 3).');
  });

  it("brings a save's chest in so a comparator beside it reads it, with nothing else changing", () => {
    const s = area(new Map());
    const palette = [
      'minecraft:air',
      'minecraft:stone',
      'minecraft:chest[facing=south,type=single,waterlogged=false]',
      // Saved before the chest was filled: its output is out of date.
      'minecraft:comparator[facing=north,mode=compare,powered=false]',
    ];
    const { x: sx, y: sy, z: sz } = GROUND_SIZE;
    const blocks = new Uint16Array(sx * sy * sz);
    const set = (x: number, y: number, z: number, slot: number): void => {
      blocks[(y * sz + z) * sx + x] = slot;
    };
    for (let z = 0; z < sz; z += 1) for (let x = 0; x < sx; x += 1) set(x, 0, z, 1);
    set(10, 1, 10, 2);
    set(10, 1, 11, 3);
    const ground: GroundBlocks = { size: GROUND_SIZE, palette, blocks };
    const comparator = { x: 10, y: 1, z: 11 };
    s.loadGround('world', ground, {
      blockEntities: [
        {
          pos: { x: 10, y: 1, z: 10 },
          data: { id: 'minecraft:chest', Items: [{ Slot: 0, id: 'minecraft:stone', count: 64 }] },
        },
      ],
      frames: [],
      mobs: [],
    });
    const delay = target.redstone?.timing.comparator ?? 2;
    for (let i = 0; i < delay; i += 1) s.tick();
    expect(s.redstone.strengthOf?.(comparator)).toBeGreaterThan(0);
    expect(s.world.get(comparator)?.properties.powered).toBe('true');
  });

  it("keeps a comparator's saved output from the save, read as the redstone settles", () => {
    const s = area(new Map());
    const palette = [
      'minecraft:air',
      'minecraft:stone',
      'minecraft:chest[facing=south,type=single,waterlogged=false]',
      'minecraft:comparator[facing=north,mode=compare,powered=true]',
    ];
    const { x: sx, y: sy, z: sz } = GROUND_SIZE;
    const blocks = new Uint16Array(sx * sy * sz);
    const set = (x: number, y: number, z: number, slot: number): void => {
      blocks[(y * sz + z) * sx + x] = slot;
    };
    for (let z = 0; z < sz; z += 1) for (let x = 0; x < sx; x += 1) set(x, 0, z, 1);
    set(10, 1, 10, 2);
    set(10, 1, 11, 3);
    const comparator = { x: 10, y: 1, z: 11 };
    s.loadGround(
      'world',
      { size: GROUND_SIZE, palette, blocks },
      {
        blockEntities: [
          {
            pos: { x: 10, y: 1, z: 10 },
            data: {
              id: 'minecraft:chest',
              Items: [{ Slot: 0, id: 'minecraft:stone', count: 64 }],
            },
          },
          { pos: comparator, data: { id: 'minecraft:comparator', OutputSignal: 1 } },
        ],
        frames: [],
        mobs: [],
      },
    );
    expect(s.redstone.strengthOf?.(comparator)).toBe(1);
    for (let i = 0; i < 6; i += 1) s.tick();
    expect(s.redstone.strengthOf?.(comparator)).toBe(1);
    expect(s.world.get(comparator)?.properties.powered).toBe('true');
  });
});
