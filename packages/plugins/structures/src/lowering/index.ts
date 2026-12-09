/**
 * Pure lowering functions (`lower(element, target) -> OutputFile[]`) for
 * `@msm/plugin-structures`. The building's lowering (`./building`) is not here on purpose: it
 * loads on demand through `../kinds/building`, and only its types are named.
 */
export type {
  BuildingColumns,
  BuildingPiece,
  BuildingShape,
  BuildingTurn,
  BuildingVec3,
  LoweredBuilding,
} from './building';
export { lowerWorldgenJson } from './json-data';
export { dataPath, StructuresLoweringError, splitResourceLocation } from './paths';
export { lowerStructureTemplate } from './structure-template';
