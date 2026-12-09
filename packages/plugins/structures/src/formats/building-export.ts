/**
 * The building-level export glue (ADR 0145 D3, D12; B1121): a building's pieces, as the vanilla
 * structure files lowering wrote, joined into one box and written as one file by this folder's
 * writers. Reached only by `import()` from the plugin's building exporters, so it is a chunk of
 * its own that loads when a building is exported.
 */
import { gunzipSync } from 'fflate';
import { problem, UNREADABLE } from './blocks';
import { reading } from './guard';
import { writeLitematic } from './litematic';
import { writeSchem } from './sponge';
import { readStructureNbtBytes } from './structure-nbt';
import type {
  CopiedBlocks,
  FormatReadResult,
  FormatWriteOptions,
  FormatWriteResult,
} from './types';

/**
 * Reads one piece. A piece is a structure file this plugin lowered a moment ago, at most 32 a
 * side, so it is unpacked here in one go and read from its bytes: `readStructureNbt` would bring
 * the folder's unpacker for files of any origin (its size guard and the zlib stream) into the
 * window's first paint with the zip library, for nothing a piece needs.
 */
function readPiece(file: Uint8Array): FormatReadResult {
  return reading(() =>
    readStructureNbtBytes(file[0] === 0x1f && file[1] === 0x8b ? gunzipSync(file) : file, {}),
  );
}

/** One piece to join: its blocks and its lowest corner in the building's box. */
export interface JoinedPiece {
  offset: readonly [number, number, number];
  blocks: CopiedBlocks;
}

/**
 * Joins pieces into one box: every block, block entity and entity moved by its piece's offset,
 * the palette in the order the pieces first name each state. The blocks are in the pieces' order;
 * the writers put them in theirs.
 *
 * @param size - The building's box.
 * @param pieces - The pieces.
 * @returns The whole building.
 */
export function joinPieces(
  size: readonly [number, number, number],
  pieces: readonly JoinedPiece[],
): CopiedBlocks {
  let total = 0;
  for (const piece of pieces) total += piece.blocks.blocks.length;
  const blocks = new Int32Array(total);
  const palette: string[] = [];
  const index = new Map<string, number>();
  const joined: CopiedBlocks = {
    size: [size[0], size[1], size[2]],
    palette,
    blocks,
    blockEntities: [],
    entities: [],
  };
  let to = 0;
  for (const piece of pieces) {
    const remap = piece.blocks.palette.map((state) => {
      let at = index.get(state);
      if (at === undefined) {
        at = palette.length;
        palette.push(state);
        index.set(state, at);
      }
      return at;
    });
    const data = piece.blocks.blocks;
    const [ox, oy, oz] = piece.offset;
    for (let at = 0; at + 3 < data.length; at += 4) {
      blocks[to] = (data[at] as number) + ox;
      blocks[to + 1] = (data[at + 1] as number) + oy;
      blocks[to + 2] = (data[at + 2] as number) + oz;
      blocks[to + 3] = remap[data[at + 3] as number] as number;
      to += 4;
    }
    for (const list of ['blockEntities', 'entities'] as const) {
      for (const entity of piece.blocks[list]) {
        joined[list].push({
          pos: [entity.pos[0] + ox, entity.pos[1] + oy, entity.pos[2] + oz],
          nbt: entity.nbt,
        });
      }
    }
  }
  return joined;
}

/**
 * Writes a whole building as one file from its pieces' vanilla structure files.
 *
 * @param format - `schem` (Sponge version 3) or `litematic` (one region).
 * @param size - The building's box.
 * @param pieces - Each piece's structure file (gzip or unpacked), its offset in the box and a
 *   name for problems.
 * @param options - The target's data version, and the building's name for the file.
 * @returns The file's bytes and problems. Never throws: a piece that cannot be read gives an
 *   error problem and no bytes.
 */
export function writeBuildingFile(
  format: 'schem' | 'litematic',
  size: readonly [number, number, number],
  pieces: readonly { name: string; offset: readonly [number, number, number]; file: Uint8Array }[],
  options: FormatWriteOptions & { name?: string },
): FormatWriteResult {
  const read: JoinedPiece[] = [];
  for (const piece of pieces) {
    const result = readPiece(piece.file);
    const failed = result.problems.find((entry) => entry.severity === 'error');
    if (result.blocks === undefined || failed !== undefined) {
      return {
        problems: [
          problem(
            'error',
            failed?.code ?? UNREADABLE,
            `The piece ${piece.name} could not be read: ${failed?.message ?? 'it has no blocks.'}`,
          ),
        ],
      };
    }
    read.push({ offset: piece.offset, blocks: result.blocks });
  }
  const joined = joinPieces(size, read);
  joined.dataVersion = options.dataVersion;
  if (options.name !== undefined) joined.name = options.name;
  return format === 'schem' ? writeSchem(joined, options) : writeLitematic(joined, options);
}
