/**
 * B1091: item frames by hand in Try it's area (ADR 0138 D20 as amended). The local source hangs
 * a frame from a frame item used on a face (R41's rule over Minecraft's measured facts), points
 * at a frame before the block behind it, uses and hits it through `useFrame` and `hitFrame`,
 * plays each action's sound, says the creative hand's limits once (RL18), and lets a frame fall
 * at its check with its sound (R43). One `it` a behaviour, on the first built-in target.
 */

import type { PreviewFacts, RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalWorldSource } from '../../src/index.js';
import type { BlockPos, BlockState, SimEffect, Vec3 } from '../../src/types.js';
import { FAKE_TARGET } from '../blocks/helpers.js';
import { evFiles } from '../events/helpers.js';
import { builtInTargets } from '../lower-fixture.js';

let redstone: RedstoneFacts;
let preview: PreviewFacts;

beforeAll(async () => {
  const [first] = (await builtInTargets()) as Target[];
  redstone = first?.redstone as RedstoneFacts;
  preview = (await first?.loadPreviewFacts?.()) as PreviewFacts;
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const HIT: Vec3 = { x: 0, y: 0.5, z: 0.5 };
const STONE: BlockState = { name: 'minecraft:stone', properties: {} };

/** An area with the target's redstone, Minecraft's measured facts unless `withFacts` is false. */
function area(withFacts = true) {
  const target = { ...FAKE_TARGET, redstone } as never;
  const source = new LocalWorldSource({ files: evFiles({}), target, seed: 3, logLimit: 10_000 });
  if (withFacts) source.setStateFacts(preview);
  const sounds: string[] = [];
  source.subscribe((event) => {
    if (event.type === 'effect' && (event.effect as SimEffect).kind === 'sound') {
      sounds.push(event.effect.id);
    }
  });
  const comparator = source.catalogue.withProperties(
    source.catalogue.blockFor('minecraft:comparator')?.defaultState as BlockState,
    { facing: 'west' },
  );
  // Stone at (4,0,4), a comparator behind it reading west; the frame hangs at (3,0,4).
  source.world.set(at(4, 0, 4), STONE);
  source.world.set(at(5, 0, 4), comparator);
  for (let i = 0; i < 3; i += 1) source.tick();
  const hang = (item = 'minecraft:item_frame') =>
    source.act({ type: 'use', pos: at(4, 0, 4), face: 'west', hit: HIT, item });
  const output = () => source.redstone.strengthOf(at(5, 0, 4));
  const said = () => source.lines.filter((line) => line.onlyInMinecraft).map((line) => line.text);
  return { source, sounds, hang, output, said };
}

describe('item frames by hand in the area (B1091)', () => {
  it('hangs, fills, turns, empties and takes down a frame with its sounds and readings', () => {
    const { source, sounds, hang, output, said } = area();
    hang();
    const frame = { pos: at(3, 0, 4), facing: 'west' as const };
    expect(source.redstone.frameAt?.(frame.pos, 'west')).toMatchObject({ rotation: 0 });
    // A click belongs to the tick that comes next (the game's step before it, R42): the reading
    // shows at the end of the tick after that one.
    source.act({ type: 'useFrame', ...frame, item: 'minecraft:stone' });
    source.tick();
    expect(output()).toBe(0);
    source.tick();
    expect(output()).toBe(1);
    source.act({ type: 'useFrame', ...frame });
    source.tick();
    source.tick();
    expect(output()).toBe(2);
    source.act({ type: 'hitFrame', ...frame });
    source.tick();
    source.tick();
    expect(output()).toBe(0);
    expect(source.redstone.frameAt?.(frame.pos, 'west')).toMatchObject({ rotation: 1 });
    source.act({ type: 'hitFrame', ...frame });
    expect(source.redstone.frameAt?.(frame.pos, 'west')).toBeUndefined();
    expect(sounds).toEqual([
      'minecraft:entity.item_frame.place',
      'minecraft:entity.item_frame.add_item',
      'minecraft:entity.item_frame.rotate_item',
      'minecraft:entity.item_frame.remove_item',
      'minecraft:entity.item_frame.break',
    ]);
    expect(said().filter((line) => line.includes('creative player'))).toHaveLength(1);
  });

  it("plays a glow item frame's own sounds and keeps it a glow frame", () => {
    const { source, sounds, hang } = area();
    hang('minecraft:glow_item_frame');
    source.act({ type: 'useFrame', pos: at(3, 0, 4), facing: 'west', item: 'minecraft:stone' });
    expect(source.redstone.frames?.()).toEqual([
      expect.objectContaining({ glow: true, item: 'minecraft:stone' }),
    ]);
    expect(sounds).toEqual([
      'minecraft:entity.glow_item_frame.place',
      'minecraft:entity.glow_item_frame.add_item',
    ]);
  });

  it('points at a hung frame before the block it hangs on', () => {
    const { source, hang } = area();
    source.world.set(at(24, 1, 27), STONE);
    source.player.teleport({ x: 24.5, y: 0, z: 24.5 });
    const look = { alpha: 1, yaw: 0, pitch: 0 };
    expect(source.pointedAt(look)?.kind).toBe('block');
    source.act({
      type: 'use',
      pos: at(24, 1, 27),
      face: 'north',
      hit: HIT,
      item: 'minecraft:item_frame',
    });
    const pointed = source.pointedAt(look);
    expect(pointed?.kind).toBe('frame');
    if (pointed?.kind === 'frame') {
      expect(pointed.frame).toMatchObject({ pos: at(24, 1, 26), facing: 'north' });
      expect(pointed.block.pos).toEqual(at(24, 1, 27));
    }
    hang();
  });

  it('refuses a second frame on the same face and a face a block stands in front of', () => {
    const { source, hang } = area();
    hang();
    hang();
    expect(source.redstone.frames?.()).toHaveLength(1);
    source.world.set(at(4, 0, 6), STONE);
    source.world.set(at(3, 0, 6), STONE);
    source.act({
      type: 'use',
      pos: at(4, 0, 6),
      face: 'west',
      hit: HIT,
      item: 'minecraft:item_frame',
    });
    expect(source.redstone.frames?.()).toHaveLength(1);
    expect(source.lines.at(-1)?.text).toContain('cannot hang there');
  });

  it("waits for Minecraft's measured facts, saying so once", () => {
    const { source, hang, said } = area(false);
    hang();
    hang();
    expect(source.redstone.frames?.() ?? []).toHaveLength(0);
    expect(said().filter((line) => line.includes('measured block facts'))).toHaveLength(1);
  });

  it('lets a frame fall at its check after its block is broken, with its sound', () => {
    const { source, sounds, hang, output } = area();
    hang();
    source.act({ type: 'useFrame', pos: at(3, 0, 4), facing: 'west', item: 'minecraft:stone' });
    source.tick();
    source.tick();
    expect(output()).toBe(1);
    source.act({ type: 'break', pos: at(4, 0, 4) });
    source.tick();
    source.tick();
    // The comparator follows the block at once; the frame hangs in the air until its check.
    expect(output()).toBe(0);
    expect(source.redstone.frames?.()).toHaveLength(1);
    // Hung for the tick labelled h, checked at h + firstCheck: four ticks have run since h began.
    const firstCheck = preview.frames?.firstCheck ?? 100;
    for (let i = 4; i < firstCheck; i += 1) source.tick();
    expect(source.redstone.frames?.()).toHaveLength(1);
    source.tick();
    expect(source.redstone.frames?.()).toHaveLength(0);
    expect(sounds.at(-1)).toBe('minecraft:entity.item_frame.break');
    expect(source.lines.some((line) => line.text.includes('so it falls'))).toBe(true);
  });

  it('uses a door first unless the player sneaks, then hangs the frame on it', () => {
    const { source } = area();
    const door = source.catalogue.blockFor('minecraft:oak_door')?.defaultState as BlockState;
    source.world.set(at(10, 0, 10), door);
    source.world.set(at(10, 1, 10), source.catalogue.withProperties(door, { half: 'upper' }));
    const use = () =>
      source.act({
        type: 'use',
        pos: at(10, 0, 10),
        face: 'west',
        hit: HIT,
        item: 'minecraft:item_frame',
      });
    use();
    expect(source.world.get(at(10, 0, 10))?.properties.open).toBe('true');
    expect(source.redstone.frames?.()).toHaveLength(0);
    source.act({
      type: 'move',
      forward: 0,
      strafe: 0,
      jump: false,
      sneak: true,
      toggleFly: false,
      yaw: 0,
      pitch: 0,
    });
    source.tick();
    use();
    expect(source.world.get(at(10, 0, 10))?.properties.open).toBe('true');
    expect(source.redstone.frames?.()).toHaveLength(1);
  });
});
