/**
 * Where vanilla's water and lava buckets pour in Try it (plan brief B1082, ADR 0138 D12). Pure:
 * it says what to set, and the host sets it as the player's change (`LocalWorldSource`, wired by
 * plan brief B1084), so the redstone engine's flow (`redstone/flow.ts`) wakes the new source and
 * it flows as in the game. A project fluid's bucket is not this one: it pours a source that does
 * not flow (limit Q29, `area.ts`).
 *
 * @packageDocumentation
 */

import { adjacentPos } from '../player/pick.js';
import type { BlockPos, BlockState, Face } from '../types.js';
import { LAVA_BLOCK, LAVA_BUCKET, WATER_BLOCK, WATER_BUCKET } from './cauldrons.js';

/** What a vanilla bucket's pour sets. */
export interface VanillaPour {
  /** The cell that changes. */
  readonly pos: BlockPos;
  /** Its new state: a source (`level=0`), or the block used with `waterlogged=true`. */
  readonly state: BlockState;
  /** Whether a block was filled with water rather than a source poured. */
  readonly waterlogged: boolean;
  /** The line for What happened ("You poured water at 3, 1, 4."). */
  readonly line: string;
}

/** The blocks a pour reads. */
export interface PourWorld {
  get(pos: BlockPos): BlockState | null;
  inBounds(pos: BlockPos): boolean;
}

const words = (id: string) =>
  (id.includes(':') ? id.slice(id.indexOf(':') + 1) : id).replace(/_/g, ' ');

const at = (pos: BlockPos) => `${pos.x}, ${pos.y}, ${pos.z}`;

/**
 * Where `item` (vanilla's water or lava bucket) pours when the player uses it on `face` of the
 * block at `used`, or `undefined` when it is no such bucket or cannot pour there. Water fills a
 * block that can hold it (`waterlogged=false`), the one used first, then the one across the face;
 * otherwise a source goes into the cell across the face when it is air or water or lava (which it
 * replaces). Anything else stops the pour.
 */
export function pourVanillaSource(
  world: PourWorld,
  item: string,
  used: BlockPos,
  face: Face,
): VanillaPour | undefined {
  const liquid =
    item === WATER_BUCKET ? WATER_BLOCK : item === LAVA_BUCKET ? LAVA_BLOCK : undefined;
  if (liquid === undefined) return undefined;
  const fill = (pos: BlockPos, state: BlockState): VanillaPour => ({
    pos,
    state: { name: state.name, properties: { ...state.properties, waterlogged: 'true' } },
    waterlogged: true,
    line: `You filled the ${words(state.name)} with water at ${at(pos)}.`,
  });
  const usedState = world.inBounds(used) ? world.get(used) : null;
  if (liquid === WATER_BLOCK && usedState?.properties.waterlogged === 'false') {
    return fill(used, usedState);
  }
  const into = adjacentPos(used, face);
  if (!world.inBounds(into)) return undefined;
  const there = world.get(into);
  if (there === null || there.name === WATER_BLOCK || there.name === LAVA_BLOCK) {
    return {
      pos: into,
      state: { name: liquid, properties: { level: '0' } },
      waterlogged: false,
      line: `You poured ${words(liquid)} at ${at(into)}.`,
    };
  }
  if (liquid === WATER_BLOCK && there.properties.waterlogged === 'false') return fill(into, there);
  return undefined;
}
