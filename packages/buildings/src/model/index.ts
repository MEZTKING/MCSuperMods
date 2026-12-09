/**
 * The model of a copied building (ADR 0145 D2, D7, D9): turn, mirror, trim, the origin, the
 * limits, the split into pieces and the join back, the elements, the replacements, the stats.
 */
export {
  blockCount,
  blockIndexAt,
  canonicalBlocks,
  formatState,
  nameOfState,
  parseState,
  type StateParts,
  sameBlocks,
  sortBlocks,
  stateAt,
} from './blocks';
export {
  BUILDING_LIMITS,
  type BuildingLimit,
  checkLimits,
  countPieces,
  LIMIT_PROBLEM_CODES,
  type LimitRefusal,
  PIECE_SIZE,
} from './limits';
export {
  BAD_COMPOUND_PROBLEM_CODE,
  BUILDING_KIND,
  type BuildingElement,
  EMPTY_PROBLEM_CODE,
  type JoinedBuilding,
  joinBuilding,
  type MadeBuilding,
  type MakeBuildingOptions,
  makeBuilding,
  PIECE_KIND,
  pieceBlocksOfTemplate,
  pieceTemplateData,
} from './pieces';
export {
  type BlockRename,
  NOTHING,
  type ReplaceFacts,
  type ReplaceOptions,
  type ReplaceResult,
  replaceBlocks,
  SHAPE_FAMILIES,
  shapeFamily,
  type TargetBlockStates,
  UNKNOWN_LEGACY_PREFIX,
} from './replace';
export { joinPieceBlocks, type PieceBlocks, pieceName, splitIntoPieces } from './split';
export { type BuildingStats, buildingStats } from './stats';
export { clampOrigin, defaultOrigin, type Trimmed, trim } from './trim';
export {
  mirror,
  turn,
  turnBlockPos,
  turnBlocks,
  turnedSize,
  turnPoint,
} from './turn';
export {
  type MirrorKind,
  type QuarterTurns,
  type Turning,
  turnDirection,
  turnRotation16,
  turnState,
} from './turn-state';
export type {
  BuildingData,
  BuildingPieceRef,
  BuildingSource,
  CopiedBlocks,
  Replaced,
  ReplacedReason,
  Vec3,
} from './types';
