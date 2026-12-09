/**
 * One way in for a file whose name may lie about what it is (a Sponge schematic saved as
 * `.schematic`, any NBT file called `.nbt`): the format is told from the file's own contents.
 */
import { FormatError, problem, WRONG_KIND } from './blocks';
import { unpack } from './compress';
import { reading } from './guard';
import { readLegacySchematicBytes } from './legacy';
import { readLitematicBytes } from './litematic';
import { byName, NbtCursor, type RawEntry, TAG } from './nbt-bytes';
import { readSchemBytes } from './sponge';
import { readStructureNbtBytes } from './structure-nbt';
import type { FormatReadOptions, FormatReadResult, LegacyBlockFacts } from './types';

/** The building file formats this folder reads, by their usual extension. */
export type BuildingFileFormat = 'litematic' | 'schem' | 'schematic' | 'nbt';

function formatOfRoot(root: Map<string, RawEntry>): BuildingFileFormat | undefined {
  if (root.has('Regions') && root.has('Version')) return 'litematic';
  if (root.get('Schematic')?.type === TAG.Compound) return 'schem';
  if (root.has('Version') && root.has('Palette')) return 'schem';
  if (root.get('Blocks')?.type === TAG.ByteArray && root.get('Data')?.type === TAG.ByteArray) {
    return 'schematic';
  }
  if (root.has('size') && root.get('blocks')?.type === TAG.List) return 'nbt';
  return undefined;
}

/**
 * Which format unpacked NBT bytes are, from the names at their root; `undefined` for anything
 * else.
 *
 * @throws If the bytes are not NBT.
 */
export function formatOfBuildingFile(bytes: Uint8Array): BuildingFileFormat | undefined {
  const cursor = new NbtCursor(bytes);
  cursor.root();
  return formatOfRoot(byName(cursor.entries()));
}

/**
 * Reads a building file of any format this folder knows, told apart by its contents.
 *
 * @param file - The file's bytes (gzip or unpacked).
 * @param options - See {@link FormatReadOptions}; `legacyBlocks` is the target's
 *   `BuildingFacts.legacyBlocks`, needed for a legacy `.schematic`.
 * @returns The blocks, the format found and problems. Never throws.
 */
export function readBuildingFile(
  file: Uint8Array,
  options: FormatReadOptions & { legacyBlocks?: LegacyBlockFacts } = {},
): FormatReadResult & { format?: BuildingFileFormat } {
  return reading(() => {
    const bytes = unpack(file, options.gunzip);
    const format = formatOfBuildingFile(bytes);
    switch (format) {
      case 'litematic':
        return { ...readLitematicBytes(bytes, options), format };
      case 'schem':
        return { ...readSchemBytes(bytes, options), format };
      case 'nbt':
        return { ...readStructureNbtBytes(bytes, options), format };
      case 'schematic':
        if (options.legacyBlocks === undefined) {
          return {
            format,
            problems: [
              problem(
                'error',
                'structures.format-needs-legacy-facts',
                'The file is an older MCEdit schematic; reading it needs the table of old block numbers.',
              ),
            ],
          };
        }
        return { ...readLegacySchematicBytes(bytes, options.legacyBlocks, options), format };
      default:
        throw new FormatError(
          WRONG_KIND,
          'The file is not a Litematica schematic, a Sponge or MCEdit schematic or a structure file.',
        );
    }
  });
}
