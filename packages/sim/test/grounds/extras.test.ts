/**
 * A save's extras brought in (B1170, ADR 0147 D10): block entities kept at their blocks (a
 * chest's items open in B1165's screen), the project's own mobs spawned, Minecraft's own and the
 * armour stands counted in one line each, signs and banners said once.
 */
import type { JsonObject } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  applyGroundExtras,
  GROUND_SIZE,
  type GroundBlocks,
  type GroundExtras,
  type GroundMob,
  LocalWorldSource,
  NO_GROUND_EXTRAS,
  ScreenInventories,
  SimInventory,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles, testLog } from '../blocks/helpers.js';
import { mob, mobFiles } from '../entities/helpers.js';

const CHEST = 'minecraft:chest[facing=north,type=single,waterlogged=false]';
const SIGN = 'minecraft:oak_sign[rotation=0,waterlogged=false]';
const COMMAND = 'minecraft:command_block[conditional=false,facing=up]';

/** A ground of stone at y 0 with a chest, a sign and a command block on it. */
function worldGround(): GroundBlocks {
  const palette = ['minecraft:air', 'minecraft:stone', CHEST, SIGN, COMMAND];
  const { x: sx, y: sy, z: sz } = GROUND_SIZE;
  const blocks = new Uint16Array(sx * sy * sz);
  const set = (x: number, y: number, z: number, slot: number): void => {
    blocks[(y * sz + z) * sx + x] = slot;
  };
  for (let z = 0; z < sz; z += 1) for (let x = 0; x < sx; x += 1) set(x, 0, z, 1);
  set(10, 1, 10, 2);
  set(12, 1, 10, 3);
  set(14, 1, 10, 4);
  return { size: GROUND_SIZE, palette, blocks };
}

const chestData: JsonObject = {
  id: 'minecraft:chest',
  Items: [
    { Slot: 0, id: 'minecraft:diamond', count: 3 },
    { Slot: 13, id: 'minecraft:oak_planks', count: 64 },
  ],
};

function source() {
  const files = new Map<string, string>([...testFiles(), ...mobFiles()]);
  return new LocalWorldSource({ files, target: FAKE_TARGET, seed: 7 });
}

function extras(more: Partial<GroundExtras> = {}): GroundExtras {
  return {
    blockEntities: [
      { pos: { x: 10, y: 1, z: 10 }, data: chestData },
      {
        pos: { x: 12, y: 1, z: 10 },
        data: { id: 'minecraft:sign', front_text: { messages: ['"Hello"', '""', '""', '""'] } },
      },
      {
        pos: { x: 14, y: 1, z: 10 },
        data: { id: 'minecraft:command_block', Command: 'say hi', auto: 0 },
      },
    ],
    frames: [],
    mobs: [],
    ...more,
  };
}

describe("a save's extras (B1170)", () => {
  it("keeps a chest's items, and they open in the chest's screen", () => {
    const s = source();
    s.loadGround('world', worldGround(), extras());
    expect(s.world.blockEntity({ x: 10, y: 1, z: 10 })).toMatchObject({ Items: chestData.Items });
    expect(s.world.blockEntity({ x: 14, y: 1, z: 10 })).toMatchObject({ Command: 'say hi' });
    const screens = new ScreenInventories({
      log: s.log,
      now: () => 0,
      world: s.world,
      inventory: () => new SimInventory(),
    });
    screens.opened({ pos: { x: 10, y: 1, z: 10 }, block: 'minecraft:chest' });
    const view = screens.view();
    expect(view?.kind).toBe('container');
    expect(view?.slots).toHaveLength(27);
    expect(view?.slots[0]).toEqual({ id: 'minecraft:diamond', count: 3 });
    expect(view?.slots[13]).toEqual({ id: 'minecraft:oak_planks', count: 64 });
    expect(view?.slots[1]).toBeNull();
    const lines = s.lines.map((line) => line.text);
    expect(lines).toContain(
      'Brought in from your world: 3 block entities (chests, signs and the like).',
    );
    expect(
      s.lines.filter((line) => line.onlyInMinecraft && line.text.includes("signs' text")),
    ).toHaveLength(1);
  });

  it("spawns the project's own mobs and counts Minecraft's in one line", () => {
    const s = source();
    const mobs: GroundMob[] = [
      { type: mob('cow'), position: { x: 20.5, y: 1, z: 20.5 }, yaw: 90 },
      { type: 'minecraft:zombie', position: { x: 5, y: 1, z: 5 } },
      { type: 'minecraft:zombie', position: { x: 6, y: 1, z: 5 } },
      { type: 'minecraft:cow', position: { x: 7, y: 1, z: 5 } },
    ];
    s.loadGround('world', worldGround(), extras({ mobs, counted: { 'minecraft:armor_stand': 2 } }));
    expect(s.entities.count).toBe(1);
    const said = s.lines.filter((line) => line.onlyInMinecraft).map((line) => line.text);
    expect(said.some((text) => text.includes('2 zombies and 1 cow'))).toBe(true);
    expect(said.some((text) => text.includes('2 armor stands (counted, not placed)'))).toBe(true);
    expect(s.lines.map((line) => line.text)).toContain(
      "Brought in from your world: 3 block entities (chests, signs and the like) and 1 of your project's mob.",
    );
  });

  it('says nothing for no extras, and a block entity without its block is counted', () => {
    const log = testLog();
    const kept: string[] = [];
    const host = {
      log,
      setBlockEntity: (pos: { x: number }, _data: JsonObject) => {
        kept.push(String(pos.x));
        return pos.x !== 3;
      },
      spawnMob: () => false,
    };
    expect(applyGroundExtras(host, NO_GROUND_EXTRAS)).toEqual({
      blockEntities: 0,
      mobs: 0,
      mobsLeft: 0,
    });
    expect(log.lines).toEqual([]);
    const result = applyGroundExtras(host, {
      ...NO_GROUND_EXTRAS,
      blockEntities: [
        { pos: { x: 3, y: 1, z: 1 }, data: { id: 'othermod:crate' } },
        { pos: { x: 4, y: 1, z: 1 }, data: { id: 'minecraft:banner', patterns: [] } },
      ],
      mobs: [{ type: 'othermod:yak', position: { x: 1, y: 1, z: 1 } }],
    });
    expect(result).toEqual({ blockEntities: 1, mobs: 0, mobsLeft: 1 });
    expect(log.lines.join('\n')).toContain('1 block entity of your world had no block to go with');
    expect(log.only.join('\n')).toContain("banners' patterns");
    expect(log.only.join('\n')).toContain('1 othermod yak');
  });
});
