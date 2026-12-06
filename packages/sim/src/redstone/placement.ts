/**
 * How a vanilla redstone part is placed by hand (plan brief B904, F7): the picker places a part
 * as a prop, so without this every part would take its default state. The game's own placing,
 * as seen in the game: a repeater, comparator or trapped chest faces the player (its input on the
 * player's side, its signal going away); a piston, sticky piston, dropper, dispenser or command
 * block faces the player in all six directions; an observer looks the way the player looks (its
 * output towards the player); a hopper points into the block clicked; a lever or button sits on
 * the face clicked; a redstone torch stands on a top or hangs on a side as a wall torch; a door
 * takes both halves; a trapdoor and fence gate as the game's own; a tripwire hook and lightning
 * rod on the face clicked. Dust, plates, repeaters, comparators and rails need a block (or the
 * floor) under them. Dust is placed as a cross, as the game places it, and joins its neighbours
 * by itself (the engine shapes it, R2).
 *
 * @packageDocumentation
 */

import type { RedstoneFacts, RedstonePartFamily } from '@msm/plugin-api';

/**
 * How a part is placed: one of the block types `blocks/placement.ts` already places (`door`,
 * `trapdoor`, `fence_gate`, `button`, `horizontal`, `directional`) or a rule of its own.
 */
export type PartPlacement =
  | 'door'
  | 'trapdoor'
  | 'fence_gate'
  | 'button'
  | 'horizontal'
  | 'directional'
  | 'observer'
  | 'hopper'
  | 'torch'
  | 'on_face'
  | 'on_ground'
  | 'plain';

/** The placing rule of each family (see the file's comment). */
const BY_FAMILY: Readonly<Partial<Record<RedstonePartFamily, PartPlacement>>> = {
  dust: 'on_ground',
  torch: 'torch',
  repeater: 'horizontal',
  comparator: 'horizontal',
  observer: 'observer',
  piston: 'directional',
  lever: 'button',
  button: 'button',
  plate: 'on_ground',
  door: 'door',
  trapdoor: 'trapdoor',
  fence_gate: 'fence_gate',
  hopper: 'hopper',
  dropper: 'directional',
  dispenser: 'directional',
  trapped_chest: 'horizontal',
  tripwire: 'on_face',
  lightning_rod: 'on_face',
  rail: 'on_ground',
  command_block: 'directional',
  shelf: 'horizontal',
  copper_golem_statue: 'horizontal',
};

/** Blocks whose rule is not their family's (ids without `minecraft:`). */
const BY_BLOCK: Readonly<Record<string, PartPlacement>> = {
  // A string is laid on the ground; a hook hangs on a side.
  tripwire: 'on_ground',
  calibrated_sculk_sensor: 'horizontal',
  // The head and the moving piston are never placed by hand as a piston is.
  piston_head: 'plain',
  moving_piston: 'plain',
};

/** The family of a vanilla block in the facts, or `undefined`. */
export function partFamilyOf(
  facts: RedstoneFacts | undefined,
  id: string,
): RedstonePartFamily | undefined {
  if (facts === undefined || !id.startsWith('minecraft:')) return undefined;
  const bare = id.slice('minecraft:'.length);
  for (const [family, part] of Object.entries(facts.parts) as [
    RedstonePartFamily,
    RedstoneFacts['parts'][RedstonePartFamily],
  ][]) {
    if (part.blocks.includes(bare)) return family;
  }
  return undefined;
}

/**
 * How the vanilla part `id` is placed by hand, or `undefined` for a block that is no part (it
 * keeps its own type's placing).
 */
export function partPlacement(
  facts: RedstoneFacts | undefined,
  id: string,
): PartPlacement | undefined {
  const family = partFamilyOf(facts, id);
  if (family === undefined) return undefined;
  return BY_BLOCK[id.slice('minecraft:'.length)] ?? BY_FAMILY[family] ?? 'plain';
}

/** The wall torch a standing redstone torch becomes on a side. */
export const WALL_TORCH: Readonly<Record<string, string>> = {
  'minecraft:redstone_torch': 'minecraft:redstone_wall_torch',
};
