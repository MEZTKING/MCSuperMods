/**
 * The colours the mesher draws a block in (ADR 0145 A8): its average side and top colour from the
 * block colour table, or a grey when the table does not have it (or there is no table, because
 * Minecraft's files are not in the cache yet).
 */
import { type BlockColourTable, blockColourIndex } from '../colours/table';
import { MESH_SHADES } from './types';

/** A block's two colours, each packed as `red << 16 | green << 8 | blue`. */
export interface PackedColours {
  side: number;
  top: number;
}

/**
 * The ends of names whose blocks are made of another block, and what to put in their place to
 * find it: a slab of stone bricks has the colour of stone bricks. Tried only when the table lacks
 * the block itself.
 */
const MADE_OF: readonly (readonly [ending: string, instead: readonly string[]])[] = [
  ['_fence_gate', ['', 's', '_planks', '_block']],
  ['_pressure_plate', ['', 's', '_planks', '_block']],
  ['_trapdoor', ['', 's', '_planks', '_block']],
  ['_stairs', ['', 's', '_planks', '_block']],
  ['_button', ['', 's', '_planks', '_block']],
  ['_carpet', ['_wool', '_block', '']],
  ['_fence', ['', 's', '_planks', '_block']],
  ['_slab', ['', 's', '_planks', '_block']],
  ['_wall', ['', 's', '_block']],
  ['_door', ['', 's', '_planks', '_block']],
  ['_pane', ['', '_block']],
];

const tableColours = (table: BlockColourTable, name: string): PackedColours | undefined => {
  const at = blockColourIndex(table, name) * 3;
  if (at < 0) return undefined;
  return {
    side:
      ((table.side[at] as number) << 16) |
      ((table.side[at + 1] as number) << 8) |
      (table.side[at + 2] as number),
    top:
      ((table.top[at] as number) << 16) |
      ((table.top[at + 1] as number) << 8) |
      (table.top[at + 2] as number),
  };
};

/**
 * The grey of a block without a colour: the same for the same name every time, and a little
 * different from one block to the next, so a building's materials can still be told apart.
 *
 * @param name - The block's name.
 * @returns The grey's level, 96 to 191.
 */
export function greyOf(name: string): number {
  // FNV-1a over the name's UTF-16 units.
  let hash = 0x811c9dc5;
  for (let at = 0; at < name.length; at += 1) {
    hash ^= name.charCodeAt(at);
    hash = Math.imul(hash, 0x01000193);
  }
  return 96 + ((hash >>> 0) % 96);
}

/**
 * A block's side and top colour.
 *
 * @param name - The block's name with its namespace.
 * @param table - The block colour table, when there is one.
 * @returns The table's colours for the block, or for the block it is made of; a grey otherwise.
 */
export function blockColours(name: string, table: BlockColourTable | undefined): PackedColours {
  if (table !== undefined) {
    const own = tableColours(table, name);
    if (own !== undefined) return own;
    for (const [ending, instead] of MADE_OF) {
      if (!name.endsWith(ending)) continue;
      const base = name.slice(0, name.length - ending.length);
      for (const end of instead) {
        const found = tableColours(table, base + end);
        if (found !== undefined) return found;
      }
      break;
    }
  }
  const grey = greyOf(name);
  const packed = (grey << 16) | (grey << 8) | grey;
  return { side: packed, top: packed };
}

/**
 * The colour of a face: the top colour for a face that looks up, the side colour for any other,
 * times the direction's shade.
 *
 * @param colours - The block's two colours.
 * @param direction - The direction's number (the order of `MESH_DIRECTIONS`).
 * @returns The colour, packed.
 */
export function faceColour(colours: PackedColours, direction: number): number {
  const colour = direction === 3 ? colours.top : colours.side;
  const shade = MESH_SHADES[direction] as number;
  return (
    (Math.round(((colour >> 16) & 255) * shade) << 16) |
    (Math.round(((colour >> 8) & 255) * shade) << 8) |
    Math.round((colour & 255) * shade)
  );
}
