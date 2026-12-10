/**
 * Project history (ADR 0153): what a point is, the difference of two, what to prune, and the
 * plans of going back and bringing back, as pure code. The store and its I/O are the host's.
 *
 * @packageDocumentation
 */

export type { ChangedValue, HistoryDiff, LabelOptions, PointSide, RenamedElement } from './diff';
export { defaultAssetName, defaultElementName, diffPoints, labelOf } from './diff';
export type {
  CreatePointInput,
  HistoryPoint,
  HistoryPointKind,
  PointCounts,
  PointFile,
  PointProject,
} from './manifest';
export {
  countsOf,
  createPoint,
  elementBodyBytes,
  HISTORY_POINT_FORMAT_VERSION,
  HISTORY_POINT_KINDS,
  HistoryPointFormatError,
  isKeptPoint,
  isPointTime,
  parsePoint,
  projectFilesOf,
  serialisePoint,
  summaryOf,
  summaryOfProjectFile,
} from './manifest';
export type { PointAssetRef, PointElementRef } from './paths';
export {
  assetOfPath,
  blobPath,
  elementOfPath,
  HISTORY_BLOBS_DIR,
  HISTORY_DIR,
  HISTORY_INDEX_FILE,
  HISTORY_LOCK_FILE,
  HISTORY_POINTS_DIR,
  HISTORY_STAT_CACHE_FILE,
  inPoint,
  isSha256,
  pointPath,
  sequenceOfPointFile,
} from './paths';
export type { PruneChoice, PrunedPoint, PruneOptions, PrunePoint, PruneReason } from './prune';
export {
  choosePrune,
  DEFAULT_HISTORY_CAP_BYTES,
  KEEP_ALL_MS,
  KEEP_DAILY_MS,
  unreferencedBlobs,
} from './prune';
export type {
  AssetRemoval,
  AssetWrite,
  BringBackOptions,
  BringBackThing,
  PlannedElement,
  RestorePlan,
  RestoreSide,
} from './restore-plan';
export {
  BringBackClashError,
  bringBackPlan,
  historyCommands,
  NotInPointError,
  planCommand,
  projectOfPointFiles,
  restorePlan,
} from './restore-plan';
