/**
 * A save's worlds: read-only access to the Overworld for Try it (ADR 0087: Anvil region files,
 * 1.18+ chunk sections and palettes, `level.dat` facts, and {@link readWorldArea}), and Copy a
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
  isMapFolderName,
  isMapJarFileName,
  isMapPackFileName,
  MAP_ALWAYS_LEFT_OUT,
  MAP_DATAPACKS_FOLDER,
  MAP_DEV_PACK_PATH,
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
