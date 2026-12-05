/**
 * An assembled jigsaw structure as Try it's ground (ADR 0122 D8; B642; spike B634's answer for
 * B642: flatten, crop a window around the start piece, say how many pieces are shown).
 *
 * The assembly itself is `@msm/terrain`'s (the app's structures worker runs it, works out each
 * piece's blocks where they stand and applies each member's own processors); this package never
 * imports the engine, so it takes the pieces as plain blocks:
 *
 * - **A piece** is its box and its parts: one part for a single element, one part per member for a
 *   list element (J18; B712), each part already turned, placed at its own origin and processed.
 *   The parts are laid member after member in the element's order, a later member's block over an
 *   earlier one's in a shared cell (the game's order there was not measured; verify at
 *   implementation), and pieces in placing order, later over earlier, as the assembly view's
 *   `flattenPieces` lays them.
 * - **On a flat floor** ({@link assembledGround}): the area is a window of {@link GROUND_SIZE}
 *   around the start piece: centred on it in x and z, its floor at the start piece's lowest block
 *   unless pieces reach lower and there is room under the area's top for them (limit 4L5: terrain
 *   matching and terrain adaptation do nothing on this floor). Whatever lies outside is cut (4L8),
 *   and the ground says how many pieces it shows.
 * - **On generated land** ({@link piecesOnLand}): the pieces laid over a window of "My world
 *   generation" at their world positions, every block of a template (air too) replacing the land,
 *   terrain-matched pieces level (4L5; reserve B648).
 * - **Listed, not placed** (4L7): containers are placed empty (their loot is the game's) and mobs
 *   in pieces are counted, not spawned.
 *
 * Pure and deterministic: no `Date`, no `Math.random`.
 */

import type { BlockPos } from '../types.js';
import { blockIdOf, GROUND_AIR, GROUND_SIZE, type GroundBlocks, GroundBuilder } from './ground.js';
import type { GamesGround } from './structure.js';

/** A box of whole blocks, both corners inclusive (the engine's `PieceBox`). */
export interface AssembledBox {
  readonly minX: number;
  readonly minY: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly maxZ: number;
}

/**
 * One template of a piece where it stands: a palette of block states and its blocks as runs of
 * four numbers `x, y, z, palette index`, in the assembly's (or the world's) coordinates (the
 * structures worker's `PieceCells`).
 */
export interface AssembledPart {
  readonly palette: readonly string[];
  readonly blocks: readonly number[];
}

/** One placed piece of an assembly, as the ground reads it. */
export interface AssembledPieceBlocks {
  /** The piece's number in placing order; the start piece is 0. */
  readonly index: number;
  readonly box: AssembledBox;
  /** One part per member (a list element), else one; later parts over earlier ones. */
  readonly parts: readonly AssembledPart[];
  /** Mobs the piece's templates hold (listed, not placed: 4L7). */
  readonly mobs?: number;
}

/** How many of an assembly's pieces a window shows. */
export interface PiecesShown {
  /** Pieces with any part of their box inside the window. */
  readonly shown: number;
  /** Of those, pieces only partly inside (cut at the window's edge). */
  readonly partly: number;
  /** Every piece of the assembly. */
  readonly total: number;
}

/** What {@link assembledGround} makes: a games ground with the pieces' counts. */
export interface AssembledGround extends GamesGround, PiecesShown {
  /** Containers placed (empty: their loot is the game's, 4L7). */
  readonly containers: number;
  /** Mobs in the shown pieces, not placed (4L7). */
  readonly mobs: number;
}

/** What {@link piecesOnLand} makes. */
export interface PiecesOnLand extends PiecesShown {
  /** The land with the pieces laid over it. */
  readonly ground: GroundBlocks;
  readonly containers: number;
  readonly mobs: number;
  /** True when some piece lies partly or wholly outside the window. */
  readonly cut: boolean;
}

/** Block ids whose blocks hold loot or items in the game; placed empty here (4L7). */
const CONTAINER_IDS: ReadonlySet<string> = new Set([
  'minecraft:chest',
  'minecraft:trapped_chest',
  'minecraft:barrel',
  'minecraft:dispenser',
  'minecraft:dropper',
  'minecraft:hopper',
  'minecraft:decorated_pot',
  'minecraft:suspicious_sand',
  'minecraft:suspicious_gravel',
]);

/** Whether a block id is a container whose contents are listed, not placed (4L7). */
export function isContainerBlock(id: string): boolean {
  return CONTAINER_IDS.has(id) || id.endsWith('shulker_box');
}

/** The window of the area in the assembly's coordinates: its lowest corner. */
type Corner = BlockPos;

/** Whether two boxes share a block. */
function overlaps(box: AssembledBox, corner: Corner, size: GroundBlocks['size']): boolean {
  return (
    box.maxX >= corner.x &&
    box.minX < corner.x + size.x &&
    box.maxY >= corner.y &&
    box.minY < corner.y + size.y &&
    box.maxZ >= corner.z &&
    box.minZ < corner.z + size.z
  );
}

/** Whether a box lies wholly inside the window. */
function inside(box: AssembledBox, corner: Corner, size: GroundBlocks['size']): boolean {
  return (
    box.minX >= corner.x &&
    box.maxX < corner.x + size.x &&
    box.minY >= corner.y &&
    box.maxY < corner.y + size.y &&
    box.minZ >= corner.z &&
    box.maxZ < corner.z + size.z
  );
}

/** How many pieces a window at `corner` of `size` shows (by their boxes). */
export function piecesShown(
  pieces: readonly AssembledPieceBlocks[],
  corner: Corner,
  size: GroundBlocks['size'] = GROUND_SIZE,
): PiecesShown {
  let shown = 0;
  let partly = 0;
  for (const piece of pieces) {
    if (!overlaps(piece.box, corner, size)) continue;
    shown += 1;
    if (!inside(piece.box, corner, size)) partly += 1;
  }
  return { shown, partly, total: pieces.length };
}

/**
 * The window around the start piece (see the module comment): centred on the start piece in x
 * and z; its floor at the start piece's lowest block, lowered to take in pieces below the start as
 * far as the area's height leaves room above the whole start piece.
 */
export function assembledWindow(
  pieces: readonly AssembledPieceBlocks[],
  size: GroundBlocks['size'] = GROUND_SIZE,
): Corner {
  const start = pieces.find((piece) => piece.index === 0) ?? pieces[0];
  if (start === undefined) return { x: 0, y: 0, z: 0 };
  const { box } = start;
  const x = Math.floor((box.minX + box.maxX + 1) / 2) - Math.floor(size.x / 2);
  const z = Math.floor((box.minZ + box.maxZ + 1) / 2) - Math.floor(size.z / 2);
  const startHeight = box.maxY - box.minY + 1;
  const room = Math.max(0, size.y - startHeight);
  let lowest = box.minY;
  for (const piece of pieces) {
    // Only pieces that stand in the window's columns can pull its floor down.
    const columns =
      piece.box.maxX >= x &&
      piece.box.minX < x + size.x &&
      piece.box.maxZ >= z &&
      piece.box.minZ < z + size.z;
    if (columns) lowest = Math.min(lowest, piece.box.minY);
  }
  return { x, y: Math.max(lowest, box.minY - room), z };
}

/** Lays the pieces' parts into `set`, in order; counts containers placed inside the window. */
function layPieces(
  pieces: readonly AssembledPieceBlocks[],
  corner: Corner,
  size: GroundBlocks['size'],
  set: (x: number, y: number, z: number, state: string) => void,
): { containers: number; mobs: number } {
  const containerAt = new Set<number>();
  let mobs = 0;
  const ordered = [...pieces].sort((a, b) => a.index - b.index);
  for (const piece of ordered) {
    if (!overlaps(piece.box, corner, size)) continue;
    mobs += piece.mobs ?? 0;
    for (const part of piece.parts) {
      const containerSlots = part.palette.map((state) => isContainerBlock(blockIdOf(state)));
      for (let i = 0; i + 3 < part.blocks.length; i += 4) {
        const state = part.palette[part.blocks[i + 3] as number];
        if (state === undefined) continue;
        const x = (part.blocks[i] as number) - corner.x;
        const y = (part.blocks[i + 1] as number) - corner.y;
        const z = (part.blocks[i + 2] as number) - corner.z;
        if (x < 0 || y < 0 || z < 0 || x >= size.x || y >= size.y || z >= size.z) continue;
        set(x, y, z, state);
        const cell = (y * size.z + z) * size.x + x;
        if (containerSlots[part.blocks[i + 3] as number] === true) containerAt.add(cell);
        else containerAt.delete(cell);
      }
    }
  }
  return { containers: containerAt.size, mobs };
}

/**
 * An assembly as the ground on a flat floor (see the module comment). `worldOrigin` is where the
 * assembly's 0, 0, 0 stands in the world (the corner the function engine sees); `keep` lists
 * block ids to hold in the palette.
 */
export function assembledGround(
  pieces: readonly AssembledPieceBlocks[],
  worldOrigin: BlockPos = { x: 0, y: 0, z: 0 },
  keep: readonly string[] = [],
): AssembledGround {
  const builder = new GroundBuilder();
  const corner = assembledWindow(pieces, builder.size);
  const laid = layPieces(pieces, corner, builder.size, (x, y, z, state) =>
    builder.set(x, y, z, state),
  );
  for (const id of keep) builder.keep(id);
  const shown = piecesShown(pieces, corner, builder.size);
  const start = pieces.find((piece) => piece.index === 0) ?? pieces[0];
  return {
    ground: builder.build(),
    corner: {
      x: worldOrigin.x + corner.x,
      y: worldOrigin.y + corner.y,
      z: worldOrigin.z + corner.z,
    },
    placedAt:
      start === undefined
        ? null
        : {
            x: start.box.minX - corner.x,
            y: start.box.minY - corner.y,
            z: start.box.minZ - corner.z,
          },
    cut: shown.shown < shown.total || shown.partly > 0,
    ...shown,
    ...laid,
  };
}

/**
 * The pieces laid over land made for a window whose lowest corner is `corner` (world blocks):
 * every block of a piece's templates replaces the land's, air too (as a rigid piece is placed).
 * Pieces outside the window are counted, not drawn.
 */
export function piecesOnLand(
  land: GroundBlocks,
  corner: BlockPos,
  pieces: readonly AssembledPieceBlocks[],
): PiecesOnLand {
  const { size } = land;
  const palette = [...land.palette];
  const slots = new Map<string, number>();
  palette.forEach((state, slot) => {
    if (!slots.has(state)) slots.set(state, slot);
  });
  if (palette[0] !== GROUND_AIR) throw new Error('A ground palette starts with air.');
  const blocks = land.blocks.slice();
  const laid = layPieces(pieces, corner, size, (x, y, z, state) => {
    let slot = slots.get(state);
    if (slot === undefined) {
      slot = palette.length;
      palette.push(state);
      slots.set(state, slot);
    }
    blocks[(y * size.z + z) * size.x + x] = slot;
  });
  const shown = piecesShown(pieces, corner, size);
  return {
    ground: { size: { ...size }, palette, blocks },
    cut: shown.shown < shown.total || shown.partly > 0,
    ...shown,
    ...laid,
  };
}

/** "N of M pieces shown" (with how many are cut at the edge), or `null` when all are whole. */
export function piecesShownLine(counts: PiecesShown): string | null {
  if (counts.shown === counts.total && counts.partly === 0) return null;
  const pieces = counts.total === 1 ? 'piece' : 'pieces';
  const base = `${counts.shown} of ${counts.total} ${pieces} shown`;
  if (counts.partly === 0) return `${base}.`;
  return `${base} (${counts.partly} cut at the edge).`;
}
