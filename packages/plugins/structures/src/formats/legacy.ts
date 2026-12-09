/**
 * MCEdit and WorldEdit 6 schematics (`.schematic`), read only (ADR 0145 D3, A4): numeric block
 * ids in `Blocks` (with the high bits of ids over 255 in `AddBlocks` or `Add`), a data value a
 * block in `Data`, in the order y, z, x, and the block entities of the time in `TileEntities`.
 *
 * Nothing about the old game is written here. Which block an id and data value are today, which
 * blocks took their look from their block entity (a bed's colour, a skull's type) and what an old
 * block entity id is called now all come from the target's building facts, measured on the
 * target's own game. An id the facts do not hold (every id over 255 among them: those were other
 * mods' blocks) is kept under the made-up name `msm:legacy/<id>_<data>`, for the review step to
 * replace by ADR 0145 D7's rule.
 */
import type { Problem } from '@msm/plugin-api';
import { parseBlockState, printBlockState } from '../nbt/block-state';
import {
  BlockList,
  blockAt,
  CORRUPT,
  FormatError,
  normalState,
  orderedBlockEntities,
  Palette,
  problem,
  TOO_LARGE,
  usedPalette,
  WRONG_KIND,
} from './blocks';
import { unpack } from './compress';
import { reading } from './guard';
import {
  byName,
  isNumber,
  listOf,
  NbtCursor,
  numberOf,
  type RawEntry,
  renamedEntry,
  rootOf,
  stringEntry,
  stringOf,
  TAG,
} from './nbt-bytes';
import {
  type CopiedBlocks,
  type FormatReadOptions,
  type FormatReadResult,
  type LegacyBlockEntityCase,
  type LegacyBlockFacts,
  MAX_READ_BLOCKS,
  MAX_READ_VOLUME,
} from './types';

/** The made-up name of a legacy block the facts do not hold. */
export function unknownLegacyName(id: number, data: number): string {
  return `msm:legacy/${id}_${data}`;
}

interface Tile {
  entries: RawEntry[];
  fields: Map<string, RawEntry>;
}

function byteArray(entry: RawEntry | undefined): { start: number; length: number } | undefined {
  if (entry === undefined || entry.type !== TAG.ByteArray) return undefined;
  return { start: entry.payload + 4, length: entry.end - entry.payload - 4 };
}

/** A field of a block entity as the text a case's keys use. */
function fieldText(bytes: Uint8Array, entry: RawEntry | undefined): string {
  if (isNumber(entry)) return String(numberOf(bytes, entry, 0));
  return stringOf(bytes, entry) ?? '';
}

/** The state a case gives a block from its block entity, or `undefined` to keep the table's. */
function caseState(
  bytes: Uint8Array,
  rule: LegacyBlockEntityCase,
  data: number,
  tile: Tile,
  fallback: string | undefined,
): string | undefined {
  const values = rule.fields.map((field) => fieldText(bytes, tile.fields.get(field))).join(',');
  let state = rule.states[`${data}|${values}`] ?? rule.states[`*|${values}`] ?? fallback;
  if (state === undefined || rule.properties === undefined) return state;
  const parsed = parseBlockState(state);
  for (const [field, property] of Object.entries(rule.properties)) {
    const entry = tile.fields.get(field);
    if (isNumber(entry) && Object.hasOwn(parsed.properties, property)) {
      parsed.properties[property] = String(numberOf(bytes, entry, 0));
    }
  }
  state = printBlockState(parsed);
  return state;
}

/** Reads the unpacked bytes of a legacy schematic. */
export function readLegacySchematicBytes(
  bytes: Uint8Array,
  legacyBlocks: LegacyBlockFacts,
  options: FormatReadOptions,
): FormatReadResult {
  const cursor = new NbtCursor(bytes);
  cursor.root();
  const root = byName(cursor.entries());
  const ids = byteArray(root.get('Blocks'));
  const datas = byteArray(root.get('Data'));
  if (ids === undefined || datas === undefined) {
    throw new FormatError(
      WRONG_KIND,
      root.has('Version') || root.has('Schematic')
        ? 'The file is a Sponge schematic, not an older MCEdit schematic.'
        : 'The file is not an MCEdit schematic: it has no Blocks and Data.',
    );
  }
  const materials = stringOf(bytes, root.get('Materials'));
  if (materials !== undefined && materials !== 'Alpha') {
    throw new FormatError(
      WRONG_KIND,
      `The schematic was made for another edition of the game (${materials}), whose block numbers differ.`,
    );
  }
  const width = numberOf(bytes, root.get('Width'), 0) & 0xffff;
  const height = numberOf(bytes, root.get('Height'), 0) & 0xffff;
  const length = numberOf(bytes, root.get('Length'), 0) & 0xffff;
  if (width < 1 || height < 1 || length < 1) {
    throw new FormatError(
      CORRUPT,
      `The schematic's size is ${width} by ${height} by ${length}; every side must be at least 1.`,
    );
  }
  const volume = width * height * length;
  const maxVolume = options.maxVolume ?? MAX_READ_VOLUME;
  if (volume > maxVolume) {
    throw new FormatError(
      TOO_LARGE,
      `The schematic is ${width} by ${height} by ${length} blocks, more positions than the ${maxVolume.toLocaleString('en-GB')} read.`,
    );
  }
  if (ids.length < volume || datas.length < volume) {
    throw new FormatError(CORRUPT, 'The block ids or data values end before the last position.');
  }
  // High bits of ids over 255: `AddBlocks` holds two positions a byte, the even one in the high
  // half (the format's own description; unlike a chunk's half-byte arrays); `Add` a byte each.
  const nibbles = byteArray(root.get('AddBlocks'));
  const wide = nibbles === undefined ? byteArray(root.get('Add')) : undefined;
  if (nibbles !== undefined && nibbles.length < Math.ceil(volume / 2)) {
    throw new FormatError(CORRUPT, 'The high bits of the block ids end before the last position.');
  }
  if (wide !== undefined && wide.length < volume) {
    throw new FormatError(CORRUPT, 'The high bits of the block ids end before the last position.');
  }

  // Block entities by their place in the arrays.
  const tiles = new Map<number, Tile>();
  let misplaced = 0;
  const tileList = listOf(bytes, root.get('TileEntities'));
  if (tileList !== undefined && tileList.inner === TAG.Compound) {
    for (let i = 0; i < tileList.count; i += 1) {
      const entries = tileList.cursor.entries();
      const fields = byName(entries);
      const x = numberOf(bytes, fields.get('x'), -1);
      const y = numberOf(bytes, fields.get('y'), -1);
      const z = numberOf(bytes, fields.get('z'), -1);
      if (x < 0 || y < 0 || z < 0 || x >= width || y >= height || z >= length) {
        misplaced += 1;
        continue;
      }
      tiles.set((y * length + z) * width + x, { entries, fields });
    }
  }

  const cases = new Map<number, LegacyBlockEntityCase>();
  const hasCase = new Uint8Array(256);
  for (const rule of legacyBlocks.blockEntityCases) {
    for (const id of rule.ids) {
      if (!Number.isInteger(id) || id < 1 || id > 255) continue;
      cases.set(id, rule);
      hasCase[id] = 1;
    }
  }
  const palette = new Palette();
  // Id and data to our palette index: -1 for air, -3 for a pair not looked up yet.
  const known = new Int32Array(256 * 16).fill(-3);
  const others = new Map<number, number>();
  const unknownPairs = new Set<number>();
  // The unknown pairs that stayed unknown: a block entity case may still decide a block.
  const keptUnknown = new Set<number>();
  const lookUp = (id: number, data: number): number => {
    const text = id < 256 ? legacyBlocks.table[`${id}:${data}`] : undefined;
    if (text === undefined) unknownPairs.add(id * 16 + data);
    return palette.add(normalState(text ?? unknownLegacyName(id, data)));
  };

  const list = new BlockList(options.maxBlocks ?? MAX_READ_BLOCKS);
  let unknownBlocks = 0;
  let at = 0;
  for (let y = 0; y < height; y += 1) {
    for (let z = 0; z < length; z += 1) {
      for (let x = 0; x < width; x += 1, at += 1) {
        let id = bytes[ids.start + at] as number;
        if (nibbles !== undefined) {
          const pair = bytes[nibbles.start + (at >> 1)] as number;
          id |= ((at & 1) === 0 ? pair >> 4 : pair & 0x0f) << 8;
        } else if (wide !== undefined) {
          id |= (bytes[wide.start + at] as number) << 8;
        }
        if (id === 0) continue;
        const data = (bytes[datas.start + at] as number) & 0x0f;
        const pair = id * 16 + data;
        let state: number;
        let decided: string | undefined;
        if (id < 256) {
          state = known[pair] as number;
          if (state === -3) {
            state = lookUp(id, data);
            known[pair] = state;
          }
          if (hasCase[id] === 1) {
            const tile = tiles.get(at);
            if (tile !== undefined) {
              const rule = cases.get(id) as LegacyBlockEntityCase;
              decided = caseState(bytes, rule, data, tile, legacyBlocks.table[`${id}:${data}`]);
              if (decided !== undefined) state = palette.add(normalState(decided));
            }
          }
        } else {
          const found = others.get(pair);
          state = found ?? lookUp(id, data);
          if (found === undefined) others.set(pair, state);
        }
        if (state < 0) continue;
        if (decided === undefined && unknownPairs.size > 0 && unknownPairs.has(pair)) {
          unknownBlocks += 1;
          keptUnknown.add(pair);
        }
        list.push(x, y, z, state);
      }
    }
  }
  const blocks = list.data.slice(0, list.count * 4);
  const finalPalette = usedPalette(palette.states, blocks);

  const problems: Problem[] = [];
  if (unknownBlocks > 0) {
    problems.push(
      problem(
        'warning',
        'structures.format-legacy-unknown-block',
        `${unknownBlocks.toLocaleString('en-GB')} blocks of ${keptUnknown.size} kinds have numbers Minecraft itself never used (blocks of other mods); they are kept under made-up names until they are replaced.`,
      ),
    );
  }

  let carried = 0;
  const blockEntities: CopiedBlocks['blockEntities'] = [];
  for (const [index, tile] of tiles) {
    const x = index % width;
    const z = Math.floor(index / width) % length;
    const y = Math.floor(index / (width * length));
    if (blockAt(blocks, x, y, z) < 0) {
      misplaced += 1;
      continue;
    }
    const oldId = stringOf(bytes, tile.fields.get('id'));
    const today = oldId === undefined ? undefined : legacyBlocks.blockEntityIds[oldId];
    // The block has no block entity today: what the old one said is in the block's state.
    if (today !== undefined && today.id === null) continue;
    const pieces: Uint8Array[] = [];
    for (const entry of tile.entries) {
      if (entry.name === 'x' || entry.name === 'y' || entry.name === 'z') continue;
      if (today !== undefined && entry.name === 'id') continue;
      const renamed = today?.fields?.[entry.name];
      if (renamed === null) continue;
      pieces.push(
        renamed === undefined
          ? bytes.subarray(entry.start, entry.end)
          : renamedEntry(bytes, entry, renamed),
      );
    }
    if (today !== undefined && today.id !== null) pieces.push(stringEntry('id', today.id));
    blockEntities.push({ pos: [x, y, z], nbt: rootOf(pieces) });
    carried += 1;
  }
  if (carried > 0) {
    problems.push(
      problem(
        'info',
        'structures.format-legacy-block-entities',
        `${carried} block entities (chests, signs and the like) came along as this old file wrote them; some of what they hold may not show in today's game.`,
      ),
    );
  }
  if (misplaced > 0) {
    problems.push(
      problem(
        'warning',
        'structures.format-block-entity-without-block',
        `${misplaced} block entities have no block at their place and were left out.`,
      ),
    );
  }
  const entityList = listOf(bytes, root.get('Entities'));
  if (entityList !== undefined && entityList.count > 0) {
    problems.push(
      problem(
        'info',
        'structures.format-legacy-entities-left-out',
        `${entityList.count} entities (item frames, paintings, mobs) of this old file were left out: their old form is not read.`,
      ),
    );
  }
  return {
    blocks: {
      size: [width, height, length],
      palette: finalPalette,
      blocks,
      blockEntities: orderedBlockEntities(blockEntities),
      entities: [],
    },
    problems,
  };
}

/**
 * Reads an MCEdit or WorldEdit 6 schematic (`.schematic`) through the target's legacy block
 * facts.
 *
 * @param file - The file's bytes (gzip, as tools write it, or unpacked).
 * @param legacyBlocks - `BuildingFacts.legacyBlocks` of the target.
 * @param options - See {@link FormatReadOptions}; `legacyNamedStates` is not used.
 * @returns The blocks and problems. Never throws.
 */
export function readLegacySchematic(
  file: Uint8Array,
  legacyBlocks: LegacyBlockFacts,
  options: FormatReadOptions = {},
): FormatReadResult {
  return reading(() =>
    readLegacySchematicBytes(unpack(file, options.gunzip), legacyBlocks, options),
  );
}
