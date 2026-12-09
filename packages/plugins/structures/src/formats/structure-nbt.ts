/**
 * Vanilla structure files (`.nbt`, as a structure block, `/place template`'s data packs and
 * Create save them), of any size (ADR 0145 D3, A5). The file's `blocks` are a list of compounds,
 * one a block: they are walked where they lie in the unpacked bytes and written into an
 * `Int32Array`, never built into a tree. The plugin's importer (`src/importers.ts`) stays the
 * reader of small files in the app's window.
 *
 * A palette entry names its block and properties `Name` and `Properties` in files below data
 * version 5006 and `id` and `properties` from it on (ADR 0021's note); both are read whatever the
 * file's data version, and a bare name as well. A block of structure void or air is left out.
 */
import type { Problem } from '@msm/plugin-api';
import {
  BlockList,
  blockAt,
  CORRUPT,
  FormatError,
  newerDataVersion,
  normalState,
  ordered,
  orderedBlockEntities,
  Palette,
  problem,
  stateOf,
  usedPalette,
  WRONG_KIND,
} from './blocks';
import { blockEntityRoot, entityRoot, wholeShift } from './compounds';
import { unpack } from './compress';
import { reading } from './guard';
import {
  byName,
  compoundOf,
  isNumber,
  listOf,
  NbtCursor,
  numberOf,
  type RawEntry,
  stringOf,
  TAG,
  tripleOf,
} from './nbt-bytes';
import {
  type CopiedBlocks,
  type FormatReadOptions,
  type FormatReadResult,
  MAX_READ_BLOCKS,
} from './types';

/** Whether the name of `length` bytes at `at` is `text` (plain letters only). */
function nameIs(bytes: Uint8Array, at: number, length: number, text: string): boolean {
  if (length !== text.length) return false;
  for (let i = 0; i < length; i += 1) if (bytes[at + i] !== text.charCodeAt(i)) return false;
  return true;
}

/** The states of a palette list, one an entry. */
function paletteStates(cursor: NbtCursor, inner: number, count: number): string[] {
  const bytes = cursor.bytes;
  const states: string[] = [];
  for (let i = 0; i < count; i += 1) {
    if (inner === TAG.String) {
      states.push(normalState(cursor.string()));
      continue;
    }
    if (inner !== TAG.Compound) throw new FormatError(CORRUPT, 'The palette is no list of blocks.');
    const fields = byName(cursor.entries());
    // A mixed list wraps a bare name as a compound with one unnamed string.
    const bare = stringOf(bytes, fields.get(''));
    if (bare !== undefined && bare !== '') {
      states.push(normalState(bare));
      continue;
    }
    const name = stringOf(bytes, fields.get('Name')) ?? stringOf(bytes, fields.get('id'));
    if (name === undefined || name === '') {
      throw new FormatError(CORRUPT, `Palette entry ${i} names no block.`);
    }
    const properties: Record<string, string> = {};
    const given =
      compoundOf(bytes, fields.get('Properties')) ?? compoundOf(bytes, fields.get('properties'));
    for (const property of given ?? []) {
      const value = stringOf(bytes, property);
      if (value !== undefined) properties[property.name] = value;
    }
    states.push(stateOf(name, properties));
  }
  return states;
}

/** Reads the unpacked bytes of a vanilla structure file. */
export function readStructureNbtBytes(
  bytes: Uint8Array,
  options: FormatReadOptions,
): FormatReadResult {
  const cursor = new NbtCursor(bytes);
  cursor.root();
  const root = byName(cursor.entries());
  const size = tripleOf(bytes, root.get('size'));
  const blockList = listOf(bytes, root.get('blocks'));
  if (size === undefined || blockList === undefined) {
    throw new FormatError(
      WRONG_KIND,
      'The file is not a structure template: it has no size or no blocks.',
    );
  }
  if (size.some((axis) => !Number.isInteger(axis) || axis < 1)) {
    throw new FormatError(
      CORRUPT,
      `The size ${size.join(' by ')} must be at least 1 on every side.`,
    );
  }
  const problems: Problem[] = [];
  let paletteList = listOf(bytes, root.get('palette'));
  if (paletteList === undefined) {
    const several = listOf(bytes, root.get('palettes'));
    if (several === undefined || several.count < 1 || several.inner !== TAG.List) {
      throw new FormatError(WRONG_KIND, 'The file has no palette; it is not a structure template.');
    }
    if (several.count > 1) {
      problems.push(
        problem(
          'warning',
          'structures.format-random-palettes',
          `The file has ${several.count} palettes the game picks from at random; only the first is kept.`,
        ),
      );
    }
    const first = several.cursor;
    const inner = first.u8();
    paletteList = { cursor: first, inner, count: first.length() };
  }
  const palette = new Palette();
  const remap = paletteStates(paletteList.cursor, paletteList.inner, paletteList.count).map(
    (state) => palette.add(state),
  );

  const [sx, sy, sz] = size;
  const list = new BlockList(options.maxBlocks ?? MAX_READ_BLOCKS);
  const blockEntities: CopiedBlocks['blockEntities'] = [];
  if (blockList.count > 0 && blockList.inner !== TAG.Compound) {
    throw new FormatError(CORRUPT, 'The blocks are no list of compounds.');
  }
  const walk = blockList.cursor;
  const view = walk.view;
  for (let i = 0; i < blockList.count; i += 1) {
    let x = -1;
    let y = -1;
    let z = -1;
    let state = -1;
    let nbt: RawEntry[] | undefined;
    for (;;) {
      const type = walk.u8();
      if (type === TAG.End) break;
      const nameLength = walk.u16();
      const nameAt = walk.advance(nameLength);
      if (type === TAG.List && nameIs(bytes, nameAt, nameLength, 'pos')) {
        // A list of three ints: its item type, its length, then the ints.
        const at = walk.advance(17);
        if (bytes[at] !== TAG.Int || view.getInt32(at + 1) !== 3) {
          throw new FormatError(CORRUPT, `Block ${i} has no position of three whole numbers.`);
        }
        x = view.getInt32(at + 5);
        y = view.getInt32(at + 9);
        z = view.getInt32(at + 13);
      } else if (type === TAG.Int && nameIs(bytes, nameAt, nameLength, 'state')) {
        state = walk.i32();
      } else if (type === TAG.Compound && nameIs(bytes, nameAt, nameLength, 'nbt')) {
        nbt = walk.entries();
      } else {
        walk.skip(type, 2);
      }
    }
    if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) {
      throw new FormatError(CORRUPT, `Block ${i} at ${x}, ${y}, ${z} lies outside the size.`);
    }
    if (state < 0 || state >= remap.length) {
      throw new FormatError(
        CORRUPT,
        `Block ${i} uses palette index ${state}, but the palette has ${remap.length} entries.`,
      );
    }
    const index = remap[state] as number;
    if (index < 0) continue;
    list.push(x, y, z, index);
    if (nbt !== undefined) blockEntities.push({ pos: [x, y, z], nbt: blockEntityRoot(bytes, nbt) });
  }
  const blocks = ordered(list.data.subarray(0, list.count * 4), size);
  const exact = blocks.buffer === list.data.buffer ? blocks.slice() : blocks;
  const finalPalette = usedPalette(palette.states, exact);

  let lost = 0;
  const entities: CopiedBlocks['entities'] = [];
  const entityList = listOf(bytes, root.get('entities'));
  if (entityList !== undefined && entityList.inner === TAG.Compound) {
    for (let i = 0; i < entityList.count; i += 1) {
      const fields = byName(entityList.cursor.entries());
      const pos = tripleOf(bytes, fields.get('pos'));
      if (pos === undefined) {
        lost += 1;
        continue;
      }
      const entries = compoundOf(bytes, fields.get('nbt')) ?? [];
      // The compound keeps the place in the world the structure was saved at; a hanging
      // entity's block position is moved from there into the box.
      const saved = tripleOf(bytes, byName(entries).get('Pos'));
      const shift = saved === undefined ? undefined : wholeShift(pos, saved);
      entities.push({ pos, nbt: entityRoot(bytes, entries, shift === undefined ? {} : { shift }) });
    }
  }
  if (lost > 0) {
    problems.push(
      problem(
        'warning',
        'structures.format-entity-without-position',
        `${lost} entities have no position and were left out.`,
      ),
    );
  }
  const result: CopiedBlocks = {
    size,
    palette: finalPalette,
    blocks: exact,
    // A block entity whose block was written twice belongs to the block that stayed.
    blockEntities: orderedBlockEntities(blockEntities).filter(
      (entity) => blockAt(exact, entity.pos[0], entity.pos[1], entity.pos[2]) >= 0,
    ),
    entities,
  };
  const dataVersion = root.get('DataVersion');
  if (isNumber(dataVersion)) result.dataVersion = numberOf(bytes, dataVersion, 0);
  problems.push(...newerDataVersion(result.dataVersion, options.targetDataVersion));
  return { blocks: result, problems };
}

/**
 * Reads a vanilla structure file (`.nbt`) of any size. A file with several random palettes
 * keeps the first.
 *
 * @param file - The file's bytes (gzip, as the game writes it, or unpacked).
 * @param options - See {@link FormatReadOptions}; `legacyNamedStates` and `maxVolume` are not used
 *   (a structure file lists only its blocks, so an empty box costs nothing).
 * @returns The blocks and problems. Never throws.
 */
export function readStructureNbt(
  file: Uint8Array,
  options: FormatReadOptions = {},
): FormatReadResult {
  return reading(() => readStructureNbtBytes(unpack(file, options.gunzip), options));
}
