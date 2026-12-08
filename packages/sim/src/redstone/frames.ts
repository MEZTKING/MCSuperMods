/**
 * Item frames in the redstone area (ADR 0138 D11; plan brief B1080). An item frame is a fixed
 * thing of the area: the cell it hangs in, the way it faces (away from the block it hangs on),
 * its item and the item's rotation (0 to 7). The engine holds them beside the blocks; a
 * comparator reads one through a solid block by `comparator.itemFrame` (plugin API 1.36.0): only
 * a frame facing the comparator's own way, hung on the far side of the block behind it, gives
 * `byRotation[rotation]` with an item and `empty` without one.
 *
 * When a comparator sees a change (B1076 R35, measured on both targets): a frame hung, given an
 * item or turned by a step tells the comparators by the block it hangs on, so the reading shows
 * one tick later (a comparator's delay from an action, R1); a frame placed with its block by
 * `place template` tells nobody, and is read only when a neighbour update next reaches the
 * comparator ({@link RedstoneEngine.hangFrame} with `quiet`).
 *
 * {@link framesFromTemplate} reads a structure template's item frame entities (pure), for the
 * hosts that place a template into the area (Run its redstone, the showroom, Try it's building
 * ground: B1085 wires them).
 *
 * @packageDocumentation
 */

import type { RedstoneFacts } from '@msm/plugin-api';
import type { BlockPos } from '../types.js';
import { DIR_NAMES, type Dir, dirOf, opposite, type PartContext, step } from './parts/part.js';
import type { RedstoneFrameFacing, RedstoneItemFrame } from './types.js';

function cellKey(pos: BlockPos): string {
  return `${pos.x},${pos.y},${pos.z}`;
}

/** The frame's facing as a direction (north when it names none). */
export function frameDir(frame: RedstoneItemFrame): Dir {
  return dirOf(frame.facing) ?? 2;
}

/** The block an item frame hangs on (the cell behind it). */
export function frameSupport(frame: RedstoneItemFrame): BlockPos {
  return step(frame.pos, opposite(frameDir(frame)));
}

/** The signal a frame gives a comparator by the facts (`undefined` without the facts). */
export function frameSignal(
  facts: RedstoneFacts['comparator'],
  frame: RedstoneItemFrame,
): number | undefined {
  const reading = facts.itemFrame;
  if (reading === undefined) return undefined;
  if (frame.item === undefined) return reading.empty;
  const turns = reading.byRotation.length;
  if (turns === 0) return reading.empty;
  const rotation = ((Math.trunc(frame.rotation) % turns) + turns) % turns;
  return reading.byRotation[rotation] ?? reading.empty;
}

/** The item frames of one engine's area. */
export class ItemFrames {
  /** By cell, then by facing (a cell may hold one frame on each of its faces). */
  private readonly byCell = new Map<string, Map<RedstoneFrameFacing, RedstoneItemFrame>>();

  /**
   * What a comparator reads from an item frame hanging in the cell `pos`, read from the side
   * `towards` (the side of the cell the comparator is on), or `undefined` when no frame there
   * faces the comparator's way. A target whose facts carry no `comparator.itemFrame` reads none
   * and says so.
   */
  reading(ctx: PartContext, pos: BlockPos, towards: Dir | undefined): number | undefined {
    if (towards === undefined) return undefined;
    const frame = this.byCell.get(cellKey(pos))?.get(DIR_NAMES[opposite(towards)]);
    if (frame === undefined) return undefined;
    const signal = frameSignal(ctx.facts.facts.comparator, frame);
    if (signal === undefined) {
      ctx.say(
        'comparator.item_frame',
        'a comparator reading an item frame through a block happens only in Minecraft',
      );
    }
    return signal;
  }

  /** The frame on `facing` in the cell `pos`, or the first frame there when `facing` is left out. */
  at(pos: BlockPos, facing?: RedstoneFrameFacing): RedstoneItemFrame | undefined {
    const cell = this.byCell.get(cellKey(pos));
    if (cell === undefined) return undefined;
    if (facing !== undefined) return cell.get(facing);
    return cell.values().next().value;
  }

  /** Hangs a frame, or replaces the one on the same face of the same cell. */
  put(frame: RedstoneItemFrame): void {
    const key = cellKey(frame.pos);
    let cell = this.byCell.get(key);
    if (cell === undefined) {
      cell = new Map();
      this.byCell.set(key, cell);
    }
    cell.set(frame.facing, {
      pos: { x: frame.pos.x, y: frame.pos.y, z: frame.pos.z },
      facing: frame.facing,
      ...(frame.item === undefined ? {} : { item: frame.item }),
      rotation: frame.rotation,
    });
  }

  /** Takes a frame down; returns it, or `undefined` when none hung there. */
  take(pos: BlockPos, facing?: RedstoneFrameFacing): RedstoneItemFrame | undefined {
    const key = cellKey(pos);
    const cell = this.byCell.get(key);
    const frame = this.at(pos, facing);
    if (cell === undefined || frame === undefined) return undefined;
    cell.delete(frame.facing);
    if (cell.size === 0) this.byCell.delete(key);
    return frame;
  }

  /** Every frame, in the order they were first hung. */
  list(): readonly RedstoneItemFrame[] {
    const out: RedstoneItemFrame[] = [];
    for (const cell of this.byCell.values()) out.push(...cell.values());
    return out;
  }

  /** How many frames hang in the area. */
  get size(): number {
    let n = 0;
    for (const cell of this.byCell.values()) n += cell.size;
    return n;
  }

  /** Forgets every frame (the engine is reset). */
  clear(): void {
    this.byCell.clear();
  }
}

/** Minecraft's `Facing` byte of a hanging thing (0 down, 1 up, 2 north, 3 south, 4 west, 5 east). */
const FACING_BYTE: readonly RedstoneFrameFacing[] = DIR_NAMES;

function numberOf(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    // SNBT kept as text: `3b`, `5`.
    const m = /^(-?\d+)[bBsSlL]?$/.exec(value.trim());
    if (m !== null) return Number(m[1]);
  }
  return undefined;
}

function triple(value: unknown): [number, number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 3) return undefined;
  const out = value.map(numberOf);
  if (out.some((n) => n === undefined)) return undefined;
  return out as [number, number, number];
}

function itemOf(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const id = (value as Record<string, unknown>).id;
  if (typeof id !== 'string' || id === '' || id === 'minecraft:air') return undefined;
  return id.includes(':') ? id : `minecraft:${id}`;
}

/**
 * The item frames among a structure template's entities (the game's template layout: each entity
 * with `blockPos` and `nbt`, `nbt.id` `minecraft:item_frame` or `minecraft:glow_item_frame`,
 * `Facing`, `Item` and `ItemRotation`), placed at `corner` (the template's own 0, 0, 0 in the
 * area). Pure: anything that is not a frame, or a frame without a readable cell or facing, is
 * left out. The frames are read by a comparator only after a neighbour update reaches it (R35):
 * a host hangs them with {@link RedstoneEngine.hangFrame} and `quiet`.
 */
export function framesFromTemplate(
  template: unknown,
  corner: BlockPos = { x: 0, y: 0, z: 0 },
): RedstoneItemFrame[] {
  if (typeof template !== 'object' || template === null || Array.isArray(template)) return [];
  const entities = (template as Record<string, unknown>).entities;
  if (!Array.isArray(entities)) return [];
  const out: RedstoneItemFrame[] = [];
  for (const entity of entities) {
    if (typeof entity !== 'object' || entity === null || Array.isArray(entity)) continue;
    const one = entity as Record<string, unknown>;
    const nbt = one.nbt;
    if (typeof nbt !== 'object' || nbt === null || Array.isArray(nbt)) continue;
    const data = nbt as Record<string, unknown>;
    const id = typeof data.id === 'string' ? data.id.replace(/^minecraft:/, '') : '';
    if (id !== 'item_frame' && id !== 'glow_item_frame') continue;
    const cell =
      triple(one.blockPos) ??
      triple((one.pos as unknown[] | undefined)?.map((n) => Math.floor(Number(n))));
    const facingByte = numberOf(data.Facing);
    const facing = facingByte === undefined ? undefined : FACING_BYTE[facingByte];
    if (cell === undefined || facing === undefined) continue;
    const item = itemOf(data.Item);
    const rotation = numberOf(data.ItemRotation) ?? 0;
    out.push({
      pos: { x: corner.x + cell[0], y: corner.y + cell[1], z: corner.z + cell[2] },
      facing,
      ...(item === undefined ? {} : { item }),
      rotation,
    });
  }
  return out;
}
