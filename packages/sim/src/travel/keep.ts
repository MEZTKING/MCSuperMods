/**
 * The one area kept to come back to from a portal (ADR 0147 D9): its blocks as a ground, its
 * blocks' own data, and the corner of the world it was a window of. Putting it back sets only
 * the cells that differ, by world position, so a window of generated land made again at the same
 * place takes back exactly what was left.
 */
import type { JsonObject } from '@msm/plugin-api';
import { type GroundBlocks, GroundBuilder, groundState } from '../grounds/ground.js';
import type { BlockPos, BlockState } from '../types.js';
import { type SimWorld, stateKey } from '../world/sim-world.js';

/** A corner of the world: where the area's (0, 0, 0) lies in it. */
export interface WorldCorner {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The world's corner of an area that is no window (the grid, a flat world). */
export const NO_CORNER: WorldCorner = Object.freeze({ x: 0, y: 0, z: 0 });

/** An area kept as it was left. */
export interface KeptBlocks {
  readonly ground: GroundBlocks;
  readonly blockEntities: readonly { readonly pos: BlockPos; readonly data: JsonObject }[];
  readonly corner: WorldCorner;
}

/** The area's blocks and their own data now, as a ground. */
export function keepBlocks(world: SimWorld, corner: WorldCorner = NO_CORNER): KeptBlocks {
  const builder = new GroundBuilder({ x: world.sizeX, y: world.sizeY, z: world.sizeZ });
  for (const { pos, state } of world.blocks()) builder.set(pos.x, pos.y, pos.z, stateKey(state));
  return Object.freeze({
    ground: builder.build(),
    blockEntities: world
      .blockEntities()
      .map(({ pos, data }) =>
        Object.freeze({ pos, data: JSON.parse(JSON.stringify(data)) as JsonObject }),
      ),
    corner,
  });
}

/**
 * Lays a kept area back over the area now in, a window whose corner is `corner`: every cell whose
 * world position lies in the kept area and differs from it is set (a state the catalogue cannot
 * make through `normalise` is set as it was), then the kept blocks' own data. Returns how many
 * cells were set.
 */
export function restoreBlocks(
  world: SimWorld,
  kept: KeptBlocks,
  corner: WorldCorner,
  normalise: (state: BlockState) => BlockState | null,
): number {
  const { ground } = kept;
  const states = ground.palette.map((text, slot): BlockState | null => {
    if (slot === 0) return null;
    const parsed = groundState(text);
    return parsed.name === 'minecraft:air' ? null : (normalise(parsed) ?? parsed);
  });
  const keys = states.map((state) => (state === null ? '' : stateKey(state)));
  const shift = {
    x: corner.x - kept.corner.x,
    y: corner.y - kept.corner.y,
    z: corner.z - kept.corner.z,
  };
  let changed = 0;
  for (let y = 0; y < world.sizeY; y += 1) {
    const ky = y + shift.y;
    if (ky < 0 || ky >= ground.size.y) continue;
    for (let z = 0; z < world.sizeZ; z += 1) {
      const kz = z + shift.z;
      if (kz < 0 || kz >= ground.size.z) continue;
      for (let x = 0; x < world.sizeX; x += 1) {
        const kx = x + shift.x;
        if (kx < 0 || kx >= ground.size.x) continue;
        const slot = ground.blocks[(ky * ground.size.z + kz) * ground.size.x + kx] ?? 0;
        const pos = { x, y, z };
        const have = world.get(pos);
        if ((have === null ? '' : stateKey(have)) === keys[slot]) continue;
        world.set(pos, states[slot] ?? null);
        changed += 1;
      }
    }
  }
  for (const { pos, data } of kept.blockEntities) {
    world.setBlockEntity(
      { x: pos.x - shift.x, y: pos.y - shift.y, z: pos.z - shift.z },
      JSON.parse(JSON.stringify(data)) as JsonObject,
    );
  }
  return changed;
}
