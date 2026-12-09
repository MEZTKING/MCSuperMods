/**
 * **Turn** and **Mirror** of the review step (ADR 0145 D7) over a whole copy: positions, block
 * states, block entities' places, and entities with the way they look.
 */
import { sortBlocks } from './blocks';
import { bytesOf, compoundOf, setFromSnbt } from './nbt';
import { type Turning, turnDirection, turnState } from './turn-state';
import type { CopiedBlocks, Vec3 } from './types';

/** The box's size after a turning. */
export function turnedSize(size: Readonly<Vec3>, turning: Turning): Vec3 {
  return turning.turns % 2 === 1 ? [size[2], size[1], size[0]] : [size[0], size[1], size[2]];
}

/**
 * Where a block of the box is after a turning.
 *
 * @param pos - The block's position.
 * @param size - The box's size before the turning.
 * @param turning - The turn and the mirror.
 */
export function turnBlockPos(pos: Readonly<Vec3>, size: Readonly<Vec3>, turning: Turning): Vec3 {
  const moved = turnPoint([pos[0] + 0.5, pos[1], pos[2] + 0.5], size, turning);
  return [Math.floor(moved[0]), moved[1], Math.floor(moved[2])];
}

/**
 * Where an exact point of the box (an entity) is after a turning.
 *
 * @param pos - The point, fractions kept.
 * @param size - The box's size before the turning.
 * @param turning - The turn and the mirror.
 */
export function turnPoint(pos: Readonly<Vec3>, size: Readonly<Vec3>, turning: Turning): Vec3 {
  let x = pos[0];
  let z = pos[2];
  if (turning.turns === 1) [x, z] = [size[2] - z, x];
  else if (turning.turns === 2) [x, z] = [size[0] - x, size[2] - z];
  else if (turning.turns === 3) [x, z] = [z, size[0] - x];
  const after = turnedSize(size, turning);
  if (turning.mirror === 'left_right') z = after[2] - z;
  else if (turning.mirror === 'front_back') x = after[0] - x;
  return [x, pos[1], z];
}

/** The game's numbers for a hanging entity's side: an item frame's `Facing` (all six). */
const FACING_3D = ['down', 'up', 'north', 'south', 'west', 'east'];
/** A painting's `facing` (the four sides). */
const FACING_2D = ['south', 'west', 'north', 'east'];

function turnYaw(yaw: number, turning: Turning): number {
  let value = yaw + 90 * turning.turns;
  if (turning.mirror === 'left_right') value = 180 - value;
  else if (turning.mirror === 'front_back') value = -value;
  value %= 360;
  if (value > 180) value -= 360;
  if (value <= -180) value += 360;
  return value;
}

/**
 * An entity's compound after a turning: the way it looks (`Rotation`), a hanging entity's side
 * (`Facing`, `facing`) and its own block position (`block_pos`). Anything it cannot read comes
 * back as it was.
 */
function turnEntity(nbt: Uint8Array, size: Readonly<Vec3>, turning: Turning): Uint8Array {
  try {
    const root = compoundOf(nbt);
    let changed = false;
    const rotation = root.get('Rotation');
    if (rotation?.isList() && rotation.length === 2) {
      const yaw = rotation.get(0);
      const pitch = rotation.get(1);
      if (yaw?.isNumber() && pitch?.isNumber()) {
        const turned = Math.fround(turnYaw(yaw.getAsNumber(), turning));
        setFromSnbt(root, 'Rotation', `[${turned}f,${Math.fround(pitch.getAsNumber())}f]`);
        changed = true;
      }
    }
    for (const [key, names] of [
      ['Facing', FACING_3D],
      ['facing', FACING_2D],
    ] as const) {
      const tag = root.get(key);
      if (tag === undefined || !tag.isByte()) continue;
      const name = names[tag.getAsNumber()];
      if (name === undefined) continue;
      setFromSnbt(root, key, `${names.indexOf(turnDirection(name, turning))}b`);
      changed = true;
    }
    const blockPos = root.get('block_pos');
    if (blockPos?.isIntArray() && blockPos.length === 3) {
      const at: Vec3 = [0, 0, 0];
      blockPos.forEach((item, index) => {
        at[index] = item.getAsNumber();
      });
      const moved = turnBlockPos(at, size, turning);
      setFromSnbt(root, 'block_pos', `[I;${moved[0]},${moved[1]},${moved[2]}]`);
      changed = true;
    }
    return changed ? bytesOf(root) : nbt;
  } catch {
    return nbt;
  }
}

/**
 * Turns a copy by quarter turns clockwise (seen from above) and then mirrors it, as the game's
 * `clockwise_90` and its two mirrors do: positions, block states, block entities and entities.
 *
 * @param blocks - The copy; not changed.
 * @param turning - The turn and the mirror.
 * @returns The turned copy, its blocks in order again.
 */
export function turnBlocks(blocks: CopiedBlocks, turning: Turning): CopiedBlocks {
  if (turning.turns === 0 && turning.mirror === undefined) return blocks;
  const size = blocks.size;
  const after = turnedSize(size, turning);
  const data = blocks.blocks;
  const moved = new Int32Array(data.length);
  const [sx, , sz] = size;
  const flipX = turning.mirror === 'front_back';
  const flipZ = turning.mirror === 'left_right';
  for (let at = 0; at + 3 < data.length; at += 4) {
    const x = data[at] as number;
    const z = data[at + 2] as number;
    let nx = x;
    let nz = z;
    if (turning.turns === 1) {
      nx = sz - 1 - z;
      nz = x;
    } else if (turning.turns === 2) {
      nx = sx - 1 - x;
      nz = sz - 1 - z;
    } else if (turning.turns === 3) {
      nx = z;
      nz = sx - 1 - x;
    }
    if (flipX) nx = after[0] - 1 - nx;
    if (flipZ) nz = after[2] - 1 - nz;
    moved[at] = nx;
    moved[at + 1] = data[at + 1] as number;
    moved[at + 2] = nz;
    moved[at + 3] = data[at + 3] as number;
  }
  // Two states may turn into one; the palette keeps one entry for both.
  const palette: string[] = [];
  const index = new Map<string, number>();
  const remap = new Int32Array(blocks.palette.length);
  blocks.palette.forEach((state, at) => {
    const turned = turnState(state, turning);
    let to = index.get(turned);
    if (to === undefined) {
      to = palette.length;
      palette.push(turned);
      index.set(turned, to);
    }
    remap[at] = to;
  });
  for (let at = 3; at < moved.length; at += 4) moved[at] = remap[moved[at] as number] as number;
  const result: CopiedBlocks = {
    size: after,
    palette,
    blocks: sortBlocks(moved, after),
    blockEntities: blocks.blockEntities.map((entity) => ({
      pos: turnBlockPos(entity.pos, size, turning),
      nbt: entity.nbt,
    })),
    entities: blocks.entities.map((entity) => ({
      pos: turnPoint(entity.pos, size, turning),
      nbt: turnEntity(entity.nbt, size, turning),
    })),
  };
  if (blocks.dataVersion !== undefined) result.dataVersion = blocks.dataVersion;
  if (blocks.name !== undefined) result.name = blocks.name;
  if (blocks.author !== undefined) result.author = blocks.author;
  return result;
}

/** A copy turned by quarter turns clockwise, seen from above. */
export function turn(blocks: CopiedBlocks, turns: 0 | 1 | 2 | 3): CopiedBlocks {
  return turnBlocks(blocks, { turns });
}

/** A copy mirrored: `left_right` swaps north and south, `front_back` east and west. */
export function mirror(blocks: CopiedBlocks, kind: 'left_right' | 'front_back'): CopiedBlocks {
  return turnBlocks(blocks, { turns: 0, mirror: kind });
}
