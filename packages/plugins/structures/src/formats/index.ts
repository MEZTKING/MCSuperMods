/**
 * `@msm/plugin-structures/formats`: other tools' building files, read into and written from one
 * shape on typed arrays (ADR 0145 D3, A5, A16).
 *
 * - `.litematic`: {@link readLitematic} (versions 1 to 7, every region into one box) and
 *   {@link writeLitematic} (version 7, sub-version 1, one region);
 * - `.schem`: {@link readSchem} (Sponge versions 1, 2 and 3) and {@link writeSchem} (version 3);
 * - `.schematic`: {@link readLegacySchematic} (numeric ids, through the target's facts);
 * - `.nbt`: {@link readStructureNbt} (a vanilla structure file of any size).
 *
 * Everything is pure and synchronous over bytes, and nothing throws: a failure is a problem with
 * a `structures.format-*` code. This subpath is heavy and is for the app's main process (its
 * worker); the window imports types from it only. The plugin's own entry never imports it, so
 * first paint does not carry it.
 *
 * @packageDocumentation
 */
export { FLATTENING_DATA_VERSION, STRUCTURE_VOID } from './blocks';
export { FORMAT_PROBLEM_CODES, type FormatProblemCode } from './codes';
export { MAX_UNPACKED_BYTES } from './compress';
export { type BuildingFileFormat, formatOfBuildingFile, readBuildingFile } from './detect';
export { readLegacySchematic, unknownLegacyName } from './legacy';
export {
  LITEMATIC_SUB_VERSION,
  LITEMATIC_VERSION,
  type LitematicWriteOptions,
  litematicBits,
  packLitematicStates,
  readLitematic,
  unpackLitematicStates,
  writeLitematic,
} from './litematic';
export { readSchem, SCHEM_WRITE_VERSION, writeSchem } from './sponge';
export { readStructureNbt } from './structure-nbt';
export {
  type CopiedBlocks,
  type FormatReadOptions,
  type FormatReadResult,
  type FormatWriteOptions,
  type FormatWriteResult,
  type Gunzip,
  type Gzip,
  type LegacyBlockEntityCase,
  type LegacyBlockEntityId,
  type LegacyBlockFacts,
  MAX_READ_BLOCKS,
  MAX_READ_VOLUME,
} from './types';
