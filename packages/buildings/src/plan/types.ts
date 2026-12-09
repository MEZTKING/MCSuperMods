/**
 * The building plan (ADR 0145 D6, as amended by A13): what a building looks like from outside, in
 * plain numbers, small enough to be read from a photo and fixed by hand. It is plain JSON and is
 * kept in the building's `source.plan`.
 *
 * Directions: x runs from left to right as seen from the front, z from the back to the front (the
 * front faces south in the game), y up. One block is one metre.
 *
 * These are type aliases, not interfaces, so a plan is assignable to the open record
 * `BuildingSource` keeps it in.
 */

/** A side of a part, as seen from the front. */
export type PlanSide = 'front' | 'back' | 'left' | 'right';

/** What a surface is made of: a colour or a block, never both. */
export type PlanMaterial =
  | {
      /** A colour as `#rrggbb`, lower case; the generator picks the nearest block. */
      colour: string;
      block?: never;
    }
  | {
      /** A block id, used as it is. */
      block: string;
      colour?: never;
    };

/** The outline of a part seen from above, in blocks. */
export type PlanFootprint =
  | { shape: 'rectangle'; width: number; depth: number }
  | {
      shape: 'l';
      width: number;
      depth: number;
      /** Width of the corner left empty. */
      cutWidth: number;
      /** Depth of the corner left empty. */
      cutDepth: number;
      cutCorner: 'front_left' | 'front_right' | 'back_left' | 'back_right';
    }
  | {
      shape: 't';
      width: number;
      depth: number;
      /** Depth of the full-width bar at the back. */
      barDepth: number;
      /** Width of the stem running to the front, centred. */
      stemWidth: number;
    }
  | {
      shape: 'u';
      width: number;
      depth: number;
      /** Width of the open court cut from the front, centred. */
      courtWidth: number;
      courtDepth: number;
    }
  | { shape: 'circle'; diameter: number }
  | {
      shape: 'polygon';
      /** Corners as `[x, z]` in blocks, in order around the outline; 3 to 12 of them. */
      corners: [number, number][];
    };

/**
 * The shapes a roof can have. A pyramid is built as a hip: one peak on a square, a short ridge on
 * any other outline. A cone, a dome and a spire are round on a circle and follow any other
 * outline in rings.
 */
export type PlanRoofShape =
  | 'flat'
  | 'gable'
  | 'hip'
  | 'shed'
  | 'gambrel'
  | 'mansard'
  | 'pyramid'
  | 'cone'
  | 'dome'
  | 'spire';

/** The roof on top of a part. */
export type PlanRoof = {
  shape: PlanRoofShape;
  /** Slope in degrees, 10 to 75 (40 when left out); flat, dome and spire ignore it. */
  pitch?: number;
  /** Blocks the roof reaches past the walls, 0 to 3 (1 when left out; 0 under 5 blocks across). */
  overhang?: number;
  /** Gable, gambrel and shed: the ridge runs across the front (the default) or front to back. */
  ridge?: 'across' | 'front_to_back';
  /** Flat roof: the height of the low wall round its edge, 0 to 3. */
  parapet?: number;
  material: PlanMaterial;
};

/** One pattern of windows. */
export type PlanWindows = {
  /** The sides that have them; every side when left out. */
  sides?: PlanSide[];
  /** Which floors (1 is the ground floor); all when left out. */
  floors?: 'all' | 'ground' | 'upper' | number[];
  /** Windows on each chosen side of each chosen floor. */
  count: number;
  /** 1 when left out. */
  width?: number;
  /** 2 when left out. */
  height?: number;
  /** Blocks above the floor; 1 when left out. */
  sill?: number;
};

/** One door. */
export type PlanDoor = {
  side: PlanSide;
  /** Where along the side, seen from the front; the centre when left out. */
  place?: 'centre' | 'left' | 'right';
  /** 1 or 2 (1 when left out). */
  width?: number;
  /** 2 or 3 (2 when left out); the third block is a pane above the door. */
  height?: number;
};

/** One chimney. */
export type PlanChimney = {
  /** Its column in the part's outline, counted from the outline's left back corner. */
  x: number;
  z: number;
  /** Blocks it stands above the roof. */
  above: number;
  /** Brick-coloured when left out. */
  material?: PlanMaterial;
};

/** A porch in front of a side. */
export type PlanPorch = {
  side: PlanSide;
  width: number;
  depth: number;
  /** Blocks the ground floor is raised; stairs lead down from the porch to the ground. */
  steps: number;
  /** A roof on posts over it; true when left out. */
  roofed?: boolean;
};

/** A windmill's sails. */
export type PlanSails = {
  /** The length of one sail in blocks, 4 to 16. */
  length: number;
  /** The side they hang on. */
  face: PlanSide;
};

/** What a part has besides walls, a roof, windows and doors. */
export type PlanExtras = {
  chimneys?: PlanChimney[];
  porch?: PlanPorch;
  /** Crenellations round a flat roof or its parapet. */
  battlements?: boolean;
  sails?: PlanSails;
};

/** One part of a building: a box of floors with a roof. */
export type PlanMass = {
  /** A plain name, such as "nave" or "tower". It changes no block. */
  name?: string;
  /** Where the outline starts, in blocks from the plan's origin; y stands it on another part. */
  at?: { x: number; y: number; z: number };
  footprint: PlanFootprint;
  floors: number;
  /** Blocks a floor, its floor included: 2 to 12 (4 when left out). */
  floorHeight?: number;
  walls: PlanMaterial;
  /** A row of another material at every floor line. */
  band?: PlanMaterial;
  cornerPosts?: PlanMaterial;
  roof: PlanRoof;
  windows?: PlanWindows[];
  doors?: PlanDoor[];
  extras?: PlanExtras;
};

/** A building plan: up to eight parts. */
export type BuildingPlan = {
  version: 1;
  /** What the building is, in plain words. */
  name: string;
  masses: PlanMass[];
};

/** What the AI helper's tool `propose_building_plan` takes: a plan and a note. */
export type BuildingPlanProposal = {
  plan: BuildingPlan;
  /** What was read from the photos and what was unsure, in plain words. */
  note: string;
};
