/** What the tests ask of every `CopiedBlocks`, and ways to look at one. */
import { expect } from 'vitest';
import type { CopiedBlocks } from '../../../src/formats/index';
import { printSnbt, readNbt } from '../../../src/nbt/binary';

/** A block entity's or entity's NBT as SNBT, read by deepslate. */
export function snbt(nbt: Uint8Array): string {
  expect(Array.from(nbt.subarray(0, 3))).toEqual([10, 0, 0]);
  const { root, compression } = readNbt(nbt);
  expect(compression).toBe('none');
  return printSnbt(root);
}

/** Every block by its position: `x,y,z` to its state. */
export function cells(blocks: CopiedBlocks): Map<string, string> {
  const out = new Map<string, string>();
  const data = blocks.blocks;
  for (let at = 0; at < data.length; at += 4) {
    out.set(
      `${data[at]},${data[at + 1]},${data[at + 2]}`,
      blocks.palette[data[at + 3] as number] as string,
    );
  }
  return out;
}

/** The state at a position, or `undefined` for none. */
export function stateAt(blocks: CopiedBlocks, x: number, y: number, z: number): string | undefined {
  return cells(blocks).get(`${x},${y},${z}`);
}

/**
 * The shape's own rules (plan section 3): blocks in the box, sorted by y, then z, then x with no
 * position twice; no air in the palette, every entry used and none twice; properties sorted.
 */
export function expectWellFormed(blocks: CopiedBlocks): void {
  const [sx, sy, sz] = blocks.size;
  const data = blocks.blocks;
  expect(data).toBeInstanceOf(Int32Array);
  expect(data.length % 4).toBe(0);
  const used = new Set<number>();
  let previous = -1;
  let wrong = 0;
  for (let at = 0; at < data.length; at += 4) {
    const x = data[at] as number;
    const y = data[at + 1] as number;
    const z = data[at + 2] as number;
    const state = data[at + 3] as number;
    if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) wrong += 1;
    if (state < 0 || state >= blocks.palette.length) wrong += 1;
    const index = (y * sz + z) * sx + x;
    if (index <= previous) wrong += 1;
    previous = index;
    used.add(state);
  }
  expect(wrong).toBe(0);
  expect(used.size).toBe(blocks.palette.length);
  expect(new Set(blocks.palette).size).toBe(blocks.palette.length);
  for (const state of blocks.palette) {
    expect(state).not.toMatch(/^minecraft:(air|cave_air|void_air|structure_void)$/);
    const properties = /\[(.*)\]$/.exec(state)?.[1];
    if (properties === undefined) continue;
    const keys = properties.split(',').map((pair) => pair.split('=')[0] as string);
    expect(keys).toEqual([...keys].sort());
  }
  const all = cells(blocks);
  for (const entity of blocks.blockEntities) {
    expect(all.has(entity.pos.join(','))).toBe(true);
    expect(snbt(entity.nbt)).not.toMatch(/(^\{|,)[xyz]:/);
  }
  for (const entity of blocks.entities) expect(snbt(entity.nbt)).not.toMatch(/(^\{|,)(Pos|UUID):/);
}

/** `CopiedBlocks` as plain values, for `toEqual`. */
export function plain(blocks: CopiedBlocks): unknown {
  return {
    ...blocks,
    blocks: Array.from(blocks.blocks),
    blockEntities: blocks.blockEntities.map((entity) => ({
      pos: entity.pos,
      nbt: snbt(entity.nbt),
    })),
    entities: blocks.entities.map((entity) => ({ pos: entity.pos, nbt: snbt(entity.nbt) })),
  };
}
