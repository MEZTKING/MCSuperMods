/**
 * B1160's scaffold: every seam the later waves fill exists and keeps today's behaviour exactly
 * (full light, silent footsteps, screens (working since B1165), a hit removing a mob, the wander, no travel, a
 * save's extras said, a tree said), and the block sounds go out where blocks are placed, broken
 * and used.
 */
import { describe, expect, it } from 'vitest';
import {
  FULL_LIGHT,
  GROW_TOOL,
  LocalWorldSource,
  NO_GROUND_EXTRAS,
  NO_STATE_FACTS,
  type WorldEvent,
} from '../src/index.js';
import { HAND_FACTS } from './blocks/hand-facts.js';
import { FAKE_TARGET, testFiles } from './blocks/helpers.js';
import { mobFiles } from './entities/helpers.js';

function source(extra: Record<string, string> = {}) {
  const files = new Map<string, string>([...testFiles(), ...mobFiles()]);
  for (const [path, text] of Object.entries(extra)) files.set(path, text);
  const made = new LocalWorldSource({ files, target: FAKE_TARGET, seed: 7 });
  const events: WorldEvent[] = [];
  made.subscribe((event) => events.push(event));
  return { s: made, events };
}

const floor = (x: number, z: number) => ({ x, y: -1, z });
const up = { x: 0.5, y: 1, z: 0.5 };

describe('the scaffold (B1160)', () => {
  it("lights the area by the game's rules once B1162's engine is wired in", () => {
    const { s } = source();
    s.tick();
    // Open sky over the area reads full sky light; a placed cube shades the cell under it.
    expect(s.light.skyLight({ x: 10, y: 1, z: 10 })).toBe(FULL_LIGHT);
    const before = s.light.version;
    s.act({ type: 'place', pos: floor(10, 10), face: 'up', hit: up, block: 'test:cube' });
    s.tick();
    expect(s.light.version).toBeGreaterThan(before);
    expect(s.light.changedSince(before)).not.toEqual([]);
  });

  it('sends a block sound on place, break and a door used, and nothing else changes', () => {
    const { s, events } = source();
    s.act({ type: 'place', pos: floor(10, 10), face: 'up', hit: up, block: 'test:cube' });
    s.act({ type: 'break', pos: { x: 10, y: 0, z: 10 } });
    s.act({ type: 'use', pos: floor(5, 5), face: 'up', hit: up, item: 'test:door' });
    s.act({ type: 'use', pos: { x: 5, y: 0, z: 5 }, face: 'north', hit: up });
    const sounds = events.flatMap((e) =>
      e.type === 'blockSound' ? [`${e.action} ${e.state.name}`] : [],
    );
    expect(sounds).toEqual([
      'place test:cube',
      'break test:cube',
      'place test:door',
      'open test:door',
    ]);
    // Footsteps stay silent.
    s.act({
      type: 'move',
      forward: 1,
      strafe: 0,
      jump: false,
      sneak: false,
      toggleFly: false,
      yaw: 0,
      pitch: 0,
    });
    const before = events.filter((e) => e.type === 'effect').length;
    for (let i = 0; i < 20; i += 1) s.tick();
    expect(events.filter((e) => e.type === 'effect').length).toBe(before);
  });

  it('removes a hit mob at once, with its death, as before', () => {
    const { s } = source();
    s.act({ type: 'use', pos: floor(30, 30), face: 'up', hit: up, item: 'zoo:cow_spawn_egg' });
    const id = s.entities.entities()[0]?.id ?? 0;
    s.act({ type: 'hit', entity: id, item: 'minecraft:iron_sword' });
    expect(s.entities.count).toBe(0);
    expect(s.lines.some((line) => line.text.includes('it is gone from the preview'))).toBe(true);
  });

  it('lets mobs wander when their goals want nothing, the same walk as before', () => {
    const a = source().s;
    const b = source().s;
    for (const one of [a, b]) {
      one.act({ type: 'use', pos: floor(30, 30), face: 'up', hit: up, item: 'zoo:bee_spawn_egg' });
    }
    for (let i = 0; i < 200; i += 1) {
      a.tick();
      b.entities.step();
    }
    expect(a.entities.snapshots()).toEqual(b.entities.snapshots());
    expect(a.entities.snapshots()[0]?.plate).toBeUndefined();
  });

  it('moves items in an open screen (B1165), says nothing without one, and travels nowhere', () => {
    const { s } = source({
      'msm/test/block/chest.json': JSON.stringify({
        format: 1,
        components: { 'msm:container': { rows: 3 } },
      }),
    });
    const click = { where: 'screen', slot: 0, button: 'left', shift: false } as const;
    const lines = s.lines.length;
    s.act({ type: 'screen', click });
    expect(s.lines).toHaveLength(lines);
    s.act({ type: 'place', pos: floor(20, 20), face: 'up', hit: up, block: 'test:chest' });
    s.act({ type: 'use', pos: { x: 20, y: 0, z: 20 }, face: 'up', hit: up });
    expect(s.screenItems.open?.block).toBe('test:chest');
    expect(s.screenItems.works).toBe(true);
    s.inventory.give('test:cube', 5);
    s.act({ type: 'screen', click: { ...click, where: 'hotbar' } });
    s.act({ type: 'screen', click });
    expect(s.lines.filter((line) => line.text.includes('moving items'))).toHaveLength(0);
    expect(s.world.blockEntity({ x: 20, y: 0, z: 20 })?.Items).toEqual([
      { Slot: 0, count: 5, id: 'test:cube' },
    ]);
    s.closeScreen();
    let travelled = 0;
    s.onTravel(() => {
      travelled += 1;
    });
    for (let i = 0; i < 100; i += 1) s.tick();
    expect(travelled).toBe(0);
    expect(s.screenItems.open).toBeNull();
  });

  it("brings a save's own mobs in, counts Minecraft's, and says nothing for none (B1170)", () => {
    const { s } = source();
    s.loadGround('flat', undefined, NO_GROUND_EXTRAS);
    expect(s.lines.some((line) => line.onlyInMinecraft && line.text.includes('mobs'))).toBe(false);
    s.loadGround('flat', undefined, {
      ...NO_GROUND_EXTRAS,
      mobs: [
        { type: 'zoo:cow', position: { x: 4, y: 1, z: 4 } },
        { type: 'minecraft:zombie', position: { x: 8, y: 1, z: 8 } },
      ],
    });
    expect(s.lines.some((line) => line.onlyInMinecraft && line.text.includes('mobs'))).toBe(true);
    expect(s.entities.count).toBe(1);
  });

  it('asks the tree grower at a sapling’s last stage, and says it without one', () => {
    const { s } = source();
    s.act({ type: 'place', pos: floor(12, 12), face: 'up', hit: up, block: 'test:sapling' });
    const at = { x: 12, y: 0, z: 12 };
    s.act({ type: 'tool', tool: GROW_TOOL, pos: at });
    s.act({ type: 'tool', tool: GROW_TOOL, pos: at });
    expect(s.lines.at(-1)?.text).toContain('grows into a tree');
    const asked: (string | undefined)[] = [];
    s.setTreeGrower((_pos, feature) => {
      asked.push(feature);
      return true;
    });
    const lines = s.lines.length;
    s.act({ type: 'tool', tool: GROW_TOOL, pos: at });
    expect(asked).toEqual(['minecraft:oak']);
    expect(s.lines).toHaveLength(lines);
  });

  it('takes the measured shapes and light from the facts (B1161)', () => {
    const { s } = source({
      'msm/test/block/lamp.json': JSON.stringify({
        format: 1,
        components: { 'msm:light_emitter': { level: 12 } },
      }),
    });
    expect(s.stateFacts).toBe(NO_STATE_FACTS);
    const stairs = {
      name: 'minecraft:oak_stairs',
      properties: { facing: 'north', half: 'bottom', waterlogged: 'false' },
    };
    const before = s.catalogue.collision(stairs);
    s.setStateFacts(HAND_FACTS);
    expect(s.stateFacts.has('minecraft:oak_stairs')).toBe(true);
    // Measured since B1161: the stairs' own shape from the facts, no longer the full cube of before.
    expect(s.catalogue.collision(stairs)).not.toEqual(before);
    expect(s.catalogue.lightOf({ name: 'test:lamp', properties: {} })).toBe(12);
    expect(s.catalogue.lightOf({ name: 'minecraft:glowstone', properties: {} })).toBe(15);
    expect(s.catalogue.lightOf({ name: 'test:cube', properties: {} })).toBe(0);
    s.setStateFacts(undefined);
    expect(s.catalogue.lightOf({ name: 'minecraft:glowstone', properties: {} })).toBe(0);
  });
});
