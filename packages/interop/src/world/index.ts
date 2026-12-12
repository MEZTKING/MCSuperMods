/**
 * A save's worlds: read-only access to the Overworld for Try it (ADR 0087: Anvil region files,
 * 1.18+ chunk sections and palettes, `level.dat` facts, and {@link readWorldArea}; LZ4 chunks and
 * the single player's file, ADR 0147 A9 and A10: {@link decodeLz4BlockStream},
 * {@link readSinglePlayer}), and Copy a
 * building's box of any dimension, its top-down map, the region writer and the world lock check
 * (ADR 0145 D4, D11: {@link readWorldBox}, {@link readWorldHeights}, {@link writeWorldBox},
 * {@link isWorldOpen}).
 */
export {
  blockIdOf,
  DEFAULT_WORLD_HEIGHT,
  type ReadWorldAreaOptions,
  readWorldArea,
  WORLD_AREA_BELOW_TOP,
  WORLD_AREA_SIZE,
  type WorldArea,
  type WorldAreaCentre,
  type WorldFileReader,
  WorldReadError,
  type WorldReadErrorCode,
} from './area';
export {
  type DefaultStates,
  dimensionFolders,
  type ReadWorldBoxOptions,
  readWorldBox,
  WORLD_BOX_LIMITS,
  type WorldBox,
  WorldBoxError,
  type WorldBoxErrorCode,
  type WorldBoxRead,
  type WorldBoxReport,
  type WorldChunkState,
  type WorldDimensionFolders,
  type WorldFacts,
  type WorldFolderLayout,
  type WorldSaveFacts,
  type WorldWriteFacts,
  worldBoxFromNbt,
  worldBoxToNbt,
} from './box';
export {
  AIR_IDS,
  bitsForPalette,
  blockStateString,
  ChunkFormatError,
  type ChunkSection,
  FIRST_FLAT_CHUNK_DATA_VERSION,
  isFullChunk,
  longsForBits,
  type ParsedChunk,
  parseChunk,
  parseEntityChunk,
  sectionIndexAt,
} from './chunk';
export { type RandomBytes, WORLD_BOX_ENTITY_IDS } from './entities';
export {
  type ReadWorldHeightsOptions,
  readWorldHeights,
  WORLD_HEIGHT_NONE,
  WORLD_HEIGHTS_MAX_RADIUS,
  type WorldHeights,
} from './heights';
export { type LevelSummary, readLevelSummary } from './level';
export {
  isWorldOpen,
  lockedInodes,
  PROC_LOCKS_PATH,
  SESSION_LOCK_FILE,
  type WorldLockFileSystem,
  type WorldOpenState,
} from './lock';
export {
  decodeLz4Block,
  decodeLz4BlockStream,
  LZ4_BLOCK_MAGIC,
  LZ4_CHECKSUM_MASK,
  LZ4_CHECKSUM_SEED,
  LZ4_FRAME_HEADER_BYTES,
  LZ4_METHOD_LZ4,
  LZ4_METHOD_RAW,
  LZ4_STREAM_MAX_BYTES,
  Lz4FormatError,
  lz4FrameChecksum,
  xxh32,
} from './lz4';
export {
  isMapFolderName,
  isMapJarFileName,
  isMapPackFileName,
  MAP_ALWAYS_LEFT_OUT,
  MAP_DATAPACKS_FOLDER,
  MAP_DEV_PACK_PATH,
  MAP_MEASURE_PAUSE_PACK_PATH,
  MAP_PLAYER_DATA,
  MAP_RESOURCE_PACK_FILE,
  type MapEntryPlan,
  type MapExtraFile,
  type MapLeftOutReason,
  type MapPackage,
  type MapPlanOptions,
  type MapWorldEntry,
  MRPACK_SAVES_PREFIX,
  mapEntryLeftOut,
  mapEntryPrefix,
  mapExtraFiles,
  mapFileName,
  mapFolderName,
  planMapEntries,
} from './map-export';
export {
  PLAYER_DATA_FOLDER,
  PLAYER_FILE_MAX_BYTES,
  type PlayerPlace,
  playerFile,
  playerPlaceOf,
  readPlayerPlace,
  readSinglePlayer,
  type SinglePlayer,
  singlePlayerOf,
  uuidOfInts,
} from './player';
export {
  ChunkCompression,
  decompressChunk,
  EXTERNAL_CHUNK_FLAG,
  externalChunkFileName,
  fflateInflate,
  type Inflate,
  locateChunk,
  REGION_HEADER_BYTES,
  REGION_SECTOR_BYTES,
  RegionFormatError,
  regionFileName,
  type StoredChunk,
} from './region';
export {
  readWorldSeed,
  WORLD_GEN_SETTINGS_MAX_BYTES,
  WORLD_GEN_SETTINGS_PATH,
  worldSeedOf,
} from './worldgen-settings';
export {
  type Deflate,
  type WorldChunkRefusal,
  type WorldFileSystem,
  type WorldWriteRefusalReason,
  type WriteWorldBoxOptions,
  type WriteWorldBoxResult,
  writeWorldBox,
} from './write';
