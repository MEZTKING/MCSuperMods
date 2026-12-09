/**
 * `@msm/buildings/plan`: the building plan and its generator (ADR 0145 D6, A13). The plan is
 * plain JSON a person can read: up to eight parts, each an outline, floors, walls, a roof,
 * windows, doors and extras. {@link checkBuildingPlan} refuses what the schema refuses;
 * {@link buildPlan} turns a checked plan into blocks, the same blocks every time.
 *
 * @packageDocumentation
 */
export {
  checkBuildingPlan,
  checkBuildingPlanProposal,
  footprintBox,
  MAX_PLAN_ISSUES,
  PLAN_PROBLEM_CODE,
  type PlanCheck,
  type PlanIssue,
  planProblems,
} from './check';
export { buildPlan, DEFAULT_FLOOR_HEIGHT, LADDER_BLOCK, WINDOW_BLOCK } from './generate';
export {
  type BlockFamily,
  blockFamilies,
  CHIMNEY_COLOUR,
  SAIL_COLOUR,
  WALL_FAMILY_DISTANCE,
  type Wood,
  woodsOf,
} from './materials';
export {
  DEFAULT_PITCH,
  OVERHANG_FROM,
  SPIRE_MOST,
  SPIRE_RATIO,
  STAIRS_FROM_SLOPE,
} from './roof';
export {
  BUILDING_PLAN_PROPOSAL_SCHEMA,
  BUILDING_PLAN_SCHEMA,
  buildingPlanJsonSchema,
  buildingPlanProposalJsonSchema,
  LEAN_DESCRIPTIONS,
  MAX_PLAN_FLOOR_HEIGHT,
  MAX_PLAN_MASSES,
  MAX_PLAN_NOTE,
  PLAN_BLOCK_PATTERN,
  PLAN_COLOUR_PATTERN,
  PLAN_FOOTPRINT_SHAPES,
  PLAN_ROOF_SHAPES,
  PLAN_SAIL_LENGTHS,
  PLAN_SIDES,
  type PlanSchemaAnyOf,
  type PlanSchemaArray,
  type PlanSchemaBoolean,
  type PlanSchemaForm,
  type PlanSchemaInteger,
  type PlanSchemaNode,
  type PlanSchemaObject,
  type PlanSchemaString,
} from './schema';
export type {
  BuildingPlan,
  BuildingPlanProposal,
  PlanChimney,
  PlanDoor,
  PlanExtras,
  PlanFootprint,
  PlanMass,
  PlanMaterial,
  PlanPorch,
  PlanRoof,
  PlanRoofShape,
  PlanSails,
  PlanSide,
  PlanWindows,
} from './types';
