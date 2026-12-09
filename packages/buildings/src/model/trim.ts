/**
 * **Trim empty edges** and the building's origin (ADR 0145 D2, D7).
 */
import type { CopiedBlocks, Vec3 } from './types';

/** What {@link trim} answers. */
export interface Trimmed {
  blocks: CopiedBlocks;
  /** The old position of the new box's lowest corner; take it from a point to move it along. */
  moved: Vec3;
}

/**
 * Cuts the box down to what it holds: its blocks, block entities and the blocks its entities
 * stand in. An empty copy keeps its box.
 *
 * @param blocks - The copy; not changed.
 */
export function trim(blocks: CopiedBlocks): Trimmed {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  const take = (x: number, y: number, z: number): void => {
    if (x < min[0]) min[0] = x;
    if (y < min[1]) min[1] = y;
    if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x;
    if (y > max[1]) max[1] = y;
    if (z > max[2]) max[2] = z;
  };
  const data = blocks.blocks;
  for (let at = 0; at + 3 < data.length; at += 4) {
    take(data[at] as number, data[at + 1] as number, data[at + 2] as number);
  }
  for (const entity of blocks.blockEntities) take(entity.pos[0], entity.pos[1], entity.pos[2]);
  for (const entity of blocks.entities) {
    take(
      Math.min(blocks.size[0] - 1, Math.max(0, Math.floor(entity.pos[0]))),
      Math.min(blocks.size[1] - 1, Math.max(0, Math.floor(entity.pos[1]))),
      Math.min(blocks.size[2] - 1, Math.max(0, Math.floor(entity.pos[2]))),
    );
  }
  if (min[0] === Infinity) return { blocks, moved: [0, 0, 0] };
  const size: Vec3 = [max[0] - min[0] + 1, max[1] - min[1] + 1, max[2] - min[2] + 1];
  if (
    min[0] === 0 &&
    min[1] === 0 &&
    min[2] === 0 &&
    size[0] === blocks.size[0] &&
    size[1] === blocks.size[1] &&
    size[2] === blocks.size[2]
  ) {
    return { blocks, moved: [0, 0, 0] };
  }
  const moved = new Int32Array(data.length);
  for (let at = 0; at + 3 < data.length; at += 4) {
    moved[at] = (data[at] as number) - min[0];
    moved[at + 1] = (data[at + 1] as number) - min[1];
    moved[at + 2] = (data[at + 2] as number) - min[2];
    moved[at + 3] = data[at + 3] as number;
  }
  const shift = (pos: Readonly<Vec3>): Vec3 => [pos[0] - min[0], pos[1] - min[1], pos[2] - min[2]];
  const result: CopiedBlocks = {
    size,
    palette: [...blocks.palette],
    blocks: moved,
    blockEntities: blocks.blockEntities.map((entity) => ({
      pos: shift(entity.pos),
      nbt: entity.nbt,
    })),
    entities: blocks.entities.map((entity) => ({ pos: shift(entity.pos), nbt: entity.nbt })),
  };
  if (blocks.dataVersion !== undefined) result.dataVersion = blocks.dataVersion;
  if (blocks.name !== undefined) result.name = blocks.name;
  if (blocks.author !== undefined) result.author = blocks.author;
  return { blocks: result, moved: [min[0], min[1], min[2]] };
}

/** The origin a copy starts with: the middle of its bottom layer (ADR 0145 D2). */
export function defaultOrigin(size: Readonly<Vec3>): Vec3 {
  return [Math.floor(size[0] / 2), 0, Math.floor(size[2] / 2)];
}

/** An origin kept inside the box. */
export function clampOrigin(origin: Readonly<Vec3>, size: Readonly<Vec3>): Vec3 {
  const inside = (value: number, side: number): number =>
    Math.min(Math.max(0, side - 1), Math.max(0, Math.trunc(value)));
  return [inside(origin[0], size[0]), inside(origin[1], size[1]), inside(origin[2], size[2])];
}
