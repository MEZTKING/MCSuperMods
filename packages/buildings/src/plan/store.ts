/**
 * Where the generator puts its blocks before they become a {@link CopiedBlocks}: a sparse store
 * by position, the slots (a block state with what it is there for), and the last pass that gives
 * stairs the shape and panes the arms the game itself would give them, so nothing changes when the
 * building is placed.
 */
import { BUILDING_LIMITS } from '../model/limits';
import type { CopiedBlocks } from '../model/types';
import { type Direction, LEFT_OF, OPPOSITE, STEP } from './footprint';

/** What a block is there for; the passes after placing go by it. */
export interface Slot {
  /** The block state as it is written when nothing changes it. */
  state: string;
  /** The part of the plan that put it, or -1. */
  mass: number;
  /** A full cube: panes join it. */
  solid: boolean;
  /** A wall block of a part (its windows and doors may replace it). */
  wall: boolean;
  /** Stairs: the block and where they rise to. Their shape is worked out last. */
  stairs?: { name: string; facing: Direction };
  /** A pane: the block. Its arms are worked out last. */
  pane?: string;
}

/** The store's reach on x and z, each side of the plan's origin, and its room above it. */
const REACH = 512;
const SPAN = REACH * 2;
/** One more block than a building may have: a plan past the limit stops there. */
const MOST = BUILDING_LIMITS.blocks + 1;

/** The blocks of a building under construction. */
export interface BlockStore {
  /** True once the store holds one block more than a building may have; nothing new is taken. */
  isFull(): boolean;
  /** The slot at a place, or `undefined` for air. */
  at(x: number, y: number, z: number): Slot | undefined;
  /** A slot's number, made on first use. */
  slot(slot: Slot): number;
  /** Puts a block, replacing what is there. */
  put(x: number, y: number, z: number, slot: number): void;
  /** Puts a block where there is none. */
  putIfEmpty(x: number, y: number, z: number, slot: number): void;
  /** Takes a block away. */
  clear(x: number, y: number, z: number): void;
  /**
   * The building: stairs shaped, panes joined, the box cut to the blocks, the blocks in order.
   *
   * @param state - Makes a block's state string from its name and properties.
   */
  finish(
    state: (name: string, properties: Readonly<Record<string, string>>) => string,
  ): Pick<CopiedBlocks, 'size' | 'palette' | 'blocks'>;
}

/** Makes an empty store. */
export function createBlockStore(): BlockStore {
  const blocks = new Map<number, number>();
  const slots: Slot[] = [];
  const slotIndex = new Map<string, number>();
  const keyOf = (x: number, y: number, z: number): number =>
    (y * SPAN + (z + REACH)) * SPAN + (x + REACH);
  const inReach = (x: number, y: number, z: number): boolean =>
    y >= 0 && x >= -REACH && x < REACH && z >= -REACH && z < REACH;

  const slot = (entry: Slot): number => {
    const id = [
      entry.state,
      entry.mass,
      entry.solid ? 1 : 0,
      entry.wall ? 1 : 0,
      entry.stairs === undefined ? '' : `${entry.stairs.name}>${entry.stairs.facing}`,
      entry.pane ?? '',
    ].join('|');
    let index = slotIndex.get(id);
    if (index === undefined) {
      index = slots.length;
      slots.push(entry);
      slotIndex.set(id, index);
    }
    return index;
  };

  const at = (x: number, y: number, z: number): Slot | undefined => {
    const index = blocks.get(keyOf(x, y, z));
    return index === undefined ? undefined : slots[index];
  };

  const put = (x: number, y: number, z: number, index: number): void => {
    if (!inReach(x, y, z)) return;
    const key = keyOf(x, y, z);
    if (blocks.size >= MOST && !blocks.has(key)) return;
    blocks.set(key, index);
  };

  /** The shape the game gives stairs from the stairs before and behind them. */
  const stairsShape = (x: number, y: number, z: number, facing: Direction): string => {
    const stairsAt = (direction: Direction): Direction | undefined => {
      const [dx, dz] = STEP[direction];
      return at(x + dx, y, z + dz)?.stairs?.facing;
    };
    const sideways = (other: Direction): boolean => other !== facing && other !== OPPOSITE[facing];
    const front = stairsAt(facing);
    if (front !== undefined && sideways(front) && stairsAt(OPPOSITE[front]) !== facing) {
      return front === LEFT_OF[facing] ? 'outer_left' : 'outer_right';
    }
    const back = stairsAt(OPPOSITE[facing]);
    if (back !== undefined && sideways(back) && stairsAt(back) !== facing) {
      return back === LEFT_OF[facing] ? 'inner_left' : 'inner_right';
    }
    return 'straight';
  };

  return {
    isFull: () => blocks.size >= MOST,
    at,
    slot,
    put,
    putIfEmpty: (x, y, z, index) => {
      if (inReach(x, y, z) && !blocks.has(keyOf(x, y, z))) put(x, y, z, index);
    },
    clear: (x, y, z) => {
      blocks.delete(keyOf(x, y, z));
    },
    finish: (state) => {
      const count = blocks.size;
      const keys = new Float64Array(count);
      let n = 0;
      for (const key of blocks.keys()) {
        keys[n] = key;
        n += 1;
      }
      keys.sort();
      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;
      const places = new Int32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        const key = keys[i] as number;
        const x = (key % SPAN) - REACH;
        const z = (Math.floor(key / SPAN) % SPAN) - REACH;
        const y = Math.floor(key / (SPAN * SPAN));
        places[i * 3] = x;
        places[i * 3 + 1] = y;
        places[i * 3 + 2] = z;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const palette: string[] = [];
      const paletteIndex = new Map<string, number>();
      const out = new Int32Array(count * 4);
      for (let i = 0; i < count; i += 1) {
        const x = places[i * 3] as number;
        const y = places[i * 3 + 1] as number;
        const z = places[i * 3 + 2] as number;
        const entry = slots[blocks.get(keys[i] as number) as number] as Slot;
        let text = entry.state;
        if (entry.stairs !== undefined) {
          text = state(entry.stairs.name, {
            facing: entry.stairs.facing,
            half: 'bottom',
            shape: stairsShape(x, y, z, entry.stairs.facing),
          });
        } else if (entry.pane !== undefined) {
          const arms: Record<string, string> = {};
          for (const direction of ['north', 'south', 'west', 'east'] as const) {
            const [dx, dz] = STEP[direction];
            const beside = at(x + dx, y, z + dz);
            arms[direction] = String(
              beside !== undefined && (beside.solid || beside.pane !== undefined),
            );
          }
          text = state(entry.pane, arms);
        }
        let index = paletteIndex.get(text);
        if (index === undefined) {
          index = palette.length;
          palette.push(text);
          paletteIndex.set(text, index);
        }
        out[i * 4] = x - minX;
        out[i * 4 + 1] = y - minY;
        out[i * 4 + 2] = z - minZ;
        out[i * 4 + 3] = index;
      }
      return {
        size: count === 0 ? [0, 0, 0] : [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1],
        palette,
        blocks: out,
      };
    },
  };
}
