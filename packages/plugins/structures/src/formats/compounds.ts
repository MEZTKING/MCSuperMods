/**
 * Block entities and entities as {@link CopiedBlocks} carries them: each compound as its own
 * little NBT file (an unnamed root), copied entry by entry from the file it came from, so no value
 * in it is decoded and written again.
 */
import {
  intEntry,
  intsEntry,
  NbtCursor,
  type RawEntry,
  rootOf,
  stringEntry,
  TAG,
} from './nbt-bytes';

const POSITION_KEYS: ReadonlySet<string> = new Set(['x', 'y', 'z']);
const ENTITY_KEYS: ReadonlySet<string> = new Set(['Pos', 'UUID', 'UUIDMost', 'UUIDLeast']);
const TILE_KEYS = ['TileX', 'TileY', 'TileZ'] as const;

/**
 * A block entity's compound without `x`, `y` and `z`.
 *
 * @param bytes - The bytes the entries lie in.
 * @param entries - The compound's entries.
 * @param options - `skip`: more names to leave out. `id`: the id to carry, written last in place
 *   of any `id` among the entries (a Sponge file keeps it beside the data).
 */
export function blockEntityRoot(
  bytes: Uint8Array,
  entries: readonly RawEntry[],
  options: { skip?: ReadonlySet<string>; id?: string } = {},
): Uint8Array {
  const pieces: Uint8Array[] = [];
  for (const entry of entries) {
    if (POSITION_KEYS.has(entry.name) || options.skip?.has(entry.name) === true) continue;
    if (options.id !== undefined && entry.name === 'id') continue;
    pieces.push(bytes.subarray(entry.start, entry.end));
  }
  if (options.id !== undefined && options.id !== '') pieces.push(stringEntry('id', options.id));
  return rootOf(pieces);
}

/**
 * An entity's compound without `Pos` and `UUID` (and the older `UUIDMost` and `UUIDLeast`). A
 * hanging entity's own block position (`block_pos`, or the older `TileX`, `TileY`, `TileZ`) moves
 * by `shift`, so it stays beside the entity when the entity's position is counted from another
 * corner.
 *
 * @param bytes - The bytes the entries lie in.
 * @param entries - The compound's entries.
 * @param options - `skip` and `id` as for {@link blockEntityRoot}; `shift`: whole blocks added to
 *   the block position.
 */
export function entityRoot(
  bytes: Uint8Array,
  entries: readonly RawEntry[],
  options: {
    skip?: ReadonlySet<string>;
    id?: string;
    shift?: readonly [number, number, number];
  } = {},
): Uint8Array {
  const shift: readonly [number, number, number] = options.shift ?? [0, 0, 0];
  const moves = shift.some((axis) => axis !== 0);
  const pieces: Uint8Array[] = [];
  for (const entry of entries) {
    if (ENTITY_KEYS.has(entry.name) || options.skip?.has(entry.name) === true) continue;
    if (options.id !== undefined && entry.name === 'id') continue;
    if (moves && entry.name === 'block_pos' && entry.type === TAG.IntArray) {
      const cursor = new NbtCursor(bytes, entry.payload);
      if (cursor.length() === 3) {
        pieces.push(
          intsEntry('block_pos', [
            cursor.i32() + shift[0],
            cursor.i32() + shift[1],
            cursor.i32() + shift[2],
          ]),
        );
        continue;
      }
    }
    const axis = TILE_KEYS.indexOf(entry.name as (typeof TILE_KEYS)[number]);
    if (moves && axis >= 0 && entry.type === TAG.Int) {
      const value = new NbtCursor(bytes, entry.payload).i32();
      pieces.push(intEntry(entry.name, value + (shift[axis] as number)));
      continue;
    }
    pieces.push(bytes.subarray(entry.start, entry.end));
  }
  if (options.id !== undefined && options.id !== '') pieces.push(stringEntry('id', options.id));
  return rootOf(pieces);
}

/** Whole blocks between two positions of one entity, or no shift when they are not whole blocks apart. */
export function wholeShift(
  to: readonly [number, number, number],
  from: readonly [number, number, number],
): [number, number, number] {
  const shift: [number, number, number] = [
    Math.round(to[0] - from[0]),
    Math.round(to[1] - from[1]),
    Math.round(to[2] - from[2]),
  ];
  const exact = shift.every(
    (axis, i) => Math.abs((to[i] as number) - (from[i] as number) - axis) < 1e-6,
  );
  return exact ? shift : [0, 0, 0];
}
