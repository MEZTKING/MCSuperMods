/**
 * The plan editor's pure part (ADR 0145 D6, A13; B1127): the plain house the editor starts from,
 * the fields' ranges, and every change the editor makes to a building plan, each answering a
 * new plan (nothing is changed in place). No DOM, no platform, so it runs in Node tests.
 *
 * The window may not import values from `@msm/buildings` (ADR 0145 D10), so the ranges below are
 * the schema's own, written out; a test holds them to `BUILDING_PLAN_SCHEMA`. Main checks every
 * plan again before it builds it, so a range here only keeps the fields from asking for a plan
 * main would refuse.
 *
 * @packageDocumentation
 */

import type {
  BuildingPlan,
  PlanDoor,
  PlanExtras,
  PlanFootprint,
  PlanMass,
  PlanMaterial,
  PlanRoof,
  PlanRoofShape,
  PlanSide,
  PlanWindows,
} from '@msm/buildings/plan';

/** A field's least and most. */
export type Range = readonly [number, number];

/** The schema's ranges (`@msm/buildings/plan`'s `BUILDING_PLAN_SCHEMA`). */
export const RANGES = {
  side: [1, 128],
  /** L, T and U outlines. */
  shapedSide: [3, 128],
  diameter: [3, 128],
  floors: [1, 60],
  floorHeight: [2, 12],
  pitch: [10, 75],
  overhang: [0, 3],
  parapet: [0, 3],
  windowCount: [0, 40],
  windowSize: [1, 8],
  sill: [0, 4],
  doorWidth: [1, 2],
  doorHeight: [2, 3],
  chimneyAbove: [1, 8],
  porchWidth: [2, 32],
  porchDepth: [1, 8],
  porchSteps: [0, 4],
  sail: [4, 16],
  atXZ: [-128, 128],
  atY: [0, 256],
} as const satisfies Record<string, Range>;

/** The most parts, doors and window patterns a plan's part may have. */
export const MOST = { masses: 8, doors: 4, windows: 6, chimneys: 4, name: 60 } as const;

export const SIDES: readonly PlanSide[] = ['front', 'back', 'left', 'right'];
export const SHAPES: readonly PlanFootprint['shape'][] = [
  'rectangle',
  'l',
  't',
  'u',
  'circle',
  'polygon',
];
export const ROOF_SHAPES: readonly PlanRoofShape[] = [
  'flat',
  'gable',
  'hip',
  'shed',
  'gambrel',
  'mansard',
  'pyramid',
  'cone',
  'dome',
  'spire',
];

/** The outlines in plain words. */
export const SHAPE_WORDS: Readonly<Record<PlanFootprint['shape'], string>> = {
  rectangle: 'Rectangle',
  l: 'L shape',
  t: 'T shape',
  u: 'U shape',
  circle: 'Round',
  polygon: 'Corners I list',
};

/** The roofs in plain words. */
export const ROOF_SHAPE_WORDS: Readonly<Record<PlanRoofShape, string>> = {
  flat: 'Flat',
  gable: 'Gable',
  hip: 'Hip',
  shed: 'Sloping one way',
  gambrel: 'Barn',
  mansard: 'Mansard',
  pyramid: 'Pyramid',
  cone: 'Cone',
  dome: 'Dome',
  spire: 'Spire',
};

/** The sides in plain words. */
export const SIDE_WORDS: Readonly<Record<PlanSide, string>> = {
  front: 'Front',
  back: 'Back',
  left: 'Left',
  right: 'Right',
};

/** Oak planks' colour, about: the plain house's walls. */
export const OAK_COLOUR = '#a2834f';
/** A dark brown: the plain house's roof. */
export const ROOF_COLOUR = '#5c4128';

/**
 * The plain house the editor starts from without a key (ADR 0145 D6): 9 by 7 blocks, two floors,
 * oak-coloured walls, a gable roof, two windows a side, a door at the front.
 */
export function plainHouse(): BuildingPlan {
  return {
    version: 1,
    name: 'House',
    masses: [
      {
        footprint: { shape: 'rectangle', width: 9, depth: 7 },
        floors: 2,
        walls: { colour: OAK_COLOUR },
        roof: { shape: 'gable', material: { colour: ROOF_COLOUR } },
        windows: [{ count: 2 }],
        doors: [{ side: 'front' }],
      },
    ],
  };
}

/** Members to change; one set to `undefined` is left out. */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined };

/** `value` rounded and kept inside `range`; the least for something that is not a number. */
export function clampTo(value: number, range: Range): number {
  if (!Number.isFinite(value)) return range[0];
  return Math.max(range[0], Math.min(range[1], Math.round(value)));
}

/** `target` with `key` set, or left out when `value` is `undefined` (no `undefined` members). */
function put<T extends object, K extends keyof T>(target: T, key: K, value: T[K] | undefined): T {
  const out = { ...target };
  if (value === undefined) delete out[key];
  else out[key] = value;
  return out;
}

/** The outline's width and depth in blocks. */
export function sizeOf(footprint: PlanFootprint): { width: number; depth: number } {
  switch (footprint.shape) {
    case 'circle':
      return { width: footprint.diameter, depth: footprint.diameter };
    case 'polygon': {
      const xs = footprint.corners.map((corner) => corner[0]);
      const zs = footprint.corners.map((corner) => corner[1]);
      return {
        width: Math.max(...xs) - Math.min(...xs),
        depth: Math.max(...zs) - Math.min(...zs),
      };
    }
    default:
      return { width: footprint.width, depth: footprint.depth };
  }
}

/** The cuts of an L, T or U kept inside a width and depth, as the checker asks. */
function fitCuts(footprint: PlanFootprint): PlanFootprint {
  switch (footprint.shape) {
    case 'l':
      return {
        ...footprint,
        cutWidth: Math.min(footprint.cutWidth, footprint.width - 1),
        cutDepth: Math.min(footprint.cutDepth, footprint.depth - 1),
      };
    case 't':
      return {
        ...footprint,
        barDepth: Math.min(footprint.barDepth, footprint.depth - 1),
        stemWidth: Math.min(footprint.stemWidth, footprint.width - 1),
      };
    case 'u':
      return {
        ...footprint,
        courtWidth: Math.max(1, Math.min(footprint.courtWidth, footprint.width - 2)),
        courtDepth: Math.min(footprint.courtDepth, footprint.depth - 1),
      };
    default:
      return footprint;
  }
}

/** The outline at a new width and depth: cuts kept inside it, a polygon's corners scaled. */
export function withSize(footprint: PlanFootprint, width: number, depth: number): PlanFootprint {
  switch (footprint.shape) {
    case 'rectangle':
      return {
        ...footprint,
        width: clampTo(width, RANGES.side),
        depth: clampTo(depth, RANGES.side),
      };
    case 'circle':
      return { ...footprint, diameter: clampTo(width, RANGES.diameter) };
    case 'polygon': {
      const now = sizeOf(footprint);
      const sx = now.width === 0 ? 1 : clampTo(width, RANGES.side) / now.width;
      const sz = now.depth === 0 ? 1 : clampTo(depth, RANGES.side) / now.depth;
      const minX = Math.min(...footprint.corners.map((corner) => corner[0]));
      const minZ = Math.min(...footprint.corners.map((corner) => corner[1]));
      return {
        ...footprint,
        corners: footprint.corners.map(([x, z]) => [
          Math.min(128, Math.round((x - minX) * sx)),
          Math.min(128, Math.round((z - minZ) * sz)),
        ]),
      };
    }
    default:
      return fitCuts({
        ...footprint,
        width: clampTo(width, RANGES.shapedSide),
        depth: clampTo(depth, RANGES.shapedSide),
      });
  }
}

/** The outline as another shape, about the same size. */
export function withShape(footprint: PlanFootprint, shape: PlanFootprint['shape']): PlanFootprint {
  if (shape === footprint.shape) return footprint;
  const { width: w0, depth: d0 } = sizeOf(footprint);
  const width = clampTo(Math.max(w0, 3), RANGES.shapedSide);
  const depth = clampTo(Math.max(d0, 3), RANGES.shapedSide);
  switch (shape) {
    case 'rectangle':
      return { shape, width: clampTo(w0, RANGES.side), depth: clampTo(d0, RANGES.side) };
    case 'circle':
      return { shape, diameter: clampTo(Math.max(w0, d0), RANGES.diameter) };
    case 'polygon':
      return {
        shape,
        corners: [
          [0, 0],
          [width, 0],
          [width, depth],
          [0, depth],
        ],
      };
    case 'l':
      return fitCuts({
        shape,
        width,
        depth,
        cutWidth: Math.floor(width / 2),
        cutDepth: Math.floor(depth / 2),
        cutCorner: 'front_right',
      });
    case 't':
      return fitCuts({
        shape,
        width,
        depth,
        barDepth: Math.ceil(depth / 2),
        stemWidth: Math.max(1, Math.ceil(width / 3)),
      });
    case 'u':
      return fitCuts({
        shape,
        width,
        depth,
        courtWidth: Math.max(1, width - 4),
        courtDepth: Math.floor(depth / 2),
      });
  }
}

/** A footprint's own number (a cut, a bar, a court), kept inside its outline. */
export function withFootprintNumber(
  footprint: PlanFootprint,
  key: 'cutWidth' | 'cutDepth' | 'barDepth' | 'stemWidth' | 'courtWidth' | 'courtDepth',
  value: number,
): PlanFootprint {
  return fitCuts({ ...footprint, [key]: clampTo(value, [1, 126]) } as PlanFootprint);
}

/** A material's colour, or `null` when it is a block. */
export function colourOf(material: PlanMaterial | undefined): string | null {
  return material?.colour ?? null;
}

/** Whether `text` is a colour the plan takes (`#rrggbb`, lower case once written). */
export function isColour(text: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(text);
}

/** A colour material, lower case. */
export function colourMaterial(hex: string): PlanMaterial {
  return { colour: hex.toLowerCase() };
}

/** A block material: `minecraft:` added to a bare name. */
export function blockMaterial(text: string): PlanMaterial {
  const word = text.trim().toLowerCase();
  return { block: word.includes(':') ? word : `minecraft:${word}` };
}

/** Red, green and blue (0 to 255) as `#rrggbb`. */
export function hexOf(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((value) =>
      Math.max(0, Math.min(255, Math.round(value)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/**
 * The average colour of the pixels within `radius` of (`x`, `y`) in RGBA `data` of `width` by
 * `height`; see-through pixels are left out. `null` when every pixel there is see-through.
 */
export function pickColour(
  data: ArrayLike<number>,
  width: number,
  height: number,
  x: number,
  y: number,
  radius = 2,
): string | null {
  let red = 0;
  let green = 0;
  let blue = 0;
  let n = 0;
  for (let py = Math.max(0, y - radius); py <= Math.min(height - 1, y + radius); py += 1) {
    for (let px = Math.max(0, x - radius); px <= Math.min(width - 1, x + radius); px += 1) {
      const at = (py * width + px) * 4;
      if ((data[at + 3] as number) < 128) continue;
      red += data[at] as number;
      green += data[at + 1] as number;
      blue += data[at + 2] as number;
      n += 1;
    }
  }
  return n === 0 ? null : hexOf(red / n, green / n, blue / n);
}

/** The plan with part `index` replaced by `change(part)`. */
export function changeMass(
  plan: BuildingPlan,
  index: number,
  change: (mass: PlanMass) => PlanMass,
): BuildingPlan {
  return {
    ...plan,
    masses: plan.masses.map((mass, at) => (at === index ? change(mass) : mass)),
  };
}

/** **Add a part**: a small tower beside the first part, in its colours; at most eight. */
export function addMass(plan: BuildingPlan): BuildingPlan {
  if (plan.masses.length >= MOST.masses) return plan;
  const first = plan.masses[0];
  const width = first === undefined ? 0 : sizeOf(first.footprint).width + (first.at?.x ?? 0);
  const mass: PlanMass = {
    name: `Part ${plan.masses.length + 1}`,
    at: { x: clampTo(width, RANGES.atXZ), y: 0, z: 0 },
    footprint: { shape: 'rectangle', width: 5, depth: 5 },
    floors: 1,
    walls: first?.walls ?? { colour: OAK_COLOUR },
    roof: { shape: 'hip', material: first?.roof.material ?? { colour: ROOF_COLOUR } },
    windows: [{ count: 1 }],
  };
  return { ...plan, masses: [...plan.masses, mass] };
}

/** The plan without part `index`; the last part is never taken out. */
export function removeMass(plan: BuildingPlan, index: number): BuildingPlan {
  if (plan.masses.length <= 1) return plan;
  return { ...plan, masses: plan.masses.filter((_, at) => at !== index) };
}

/** The part's roof with `patch`; members set to `undefined` are left out. */
export function withRoof(mass: PlanMass, patch: Patch<PlanRoof>): PlanMass {
  let roof = { ...mass.roof };
  for (const [key, value] of Object.entries(patch) as [keyof PlanRoof, never][]) {
    roof = put(roof, key, value);
  }
  return { ...mass, roof };
}

/** The part with `key` set or, with `undefined`, left out. */
export function withMember<K extends keyof PlanMass>(
  mass: PlanMass,
  key: K,
  value: PlanMass[K] | undefined,
): PlanMass {
  return put(mass, key, value);
}

/** The window pattern the editor shows: the part's first (none: no windows). */
export function windowsOf(mass: PlanMass): PlanWindows {
  return mass.windows?.[0] ?? { count: 0 };
}

/** The part with its first window pattern changed; the other patterns are kept as they are. */
export function withWindows(mass: PlanMass, patch: Patch<PlanWindows>): PlanMass {
  let first: PlanWindows = { ...windowsOf(mass) };
  for (const [key, value] of Object.entries(patch) as [keyof PlanWindows, never][]) {
    first = put(first, key, value);
  }
  return { ...mass, windows: [first, ...(mass.windows ?? []).slice(1)] };
}

/** The part with a door added on the first side that has none (at most four). */
export function addDoor(mass: PlanMass): PlanMass {
  const doors = mass.doors ?? [];
  if (doors.length >= MOST.doors) return mass;
  const side = SIDES.find((each) => !doors.some((door) => door.side === each)) ?? 'front';
  return { ...mass, doors: [...doors, { side }] };
}

/** The part with door `index` changed; members set to `undefined` are left out. */
export function withDoor(mass: PlanMass, index: number, patch: Patch<PlanDoor>): PlanMass {
  return {
    ...mass,
    doors: (mass.doors ?? []).map((door, at) => {
      if (at !== index) return door;
      let next = { ...door };
      for (const [key, value] of Object.entries(patch) as [keyof PlanDoor, never][]) {
        next = put(next, key, value);
      }
      return next;
    }),
  };
}

/** The part without door `index`. */
export function removeDoor(mass: PlanMass, index: number): PlanMass {
  const doors = (mass.doors ?? []).filter((_, at) => at !== index);
  return put(mass, 'doors', doors.length === 0 ? undefined : doors);
}

/** The part's extras with `key` set or left out; no `extras` at all when none is left. */
export function withExtra<K extends keyof PlanExtras>(
  mass: PlanMass,
  key: K,
  value: PlanExtras[K] | undefined,
): PlanMass {
  const extras = put({ ...(mass.extras ?? {}) }, key, value);
  return put(mass, 'extras', Object.keys(extras).length === 0 ? undefined : extras);
}

/** A porch the size of the part's side, for the **Porch** box. */
export function firstPorch(mass: PlanMass): NonNullable<PlanExtras['porch']> {
  return {
    side: 'front',
    width: clampTo(sizeOf(mass.footprint).width, RANGES.porchWidth),
    depth: 2,
    steps: 1,
  };
}

/** A chimney inside the outline, for the **Chimney** box. */
export function firstChimney(mass: PlanMass): NonNullable<PlanExtras['chimneys']>[number] {
  const { width, depth } = sizeOf(mass.footprint);
  return { x: Math.max(0, width - 2), z: Math.floor(depth / 2), above: 2 };
}

/** The plan as a plan's file: what **Make it again** hands the dialog (`<name>.plan.json`). */
export function planFile(plan: BuildingPlan): { name: string; data: Uint8Array } {
  return {
    name: `${plan.name.replace(/[^A-Za-z0-9 _-]+/g, '').trim() || 'building'}.plan.json`,
    data: new TextEncoder().encode(JSON.stringify(plan)),
  };
}

/** Whether a file the dialog was opened with is a plan (`.plan.json`, or any `.json`). */
export function isPlanFile(name: string): boolean {
  return /\.json$/i.test(name);
}

/**
 * A plan read from a plan's file or a building's `source.plan`, loosely: an object with
 * `version` 1 and at least one part. Main checks it properly when it is built.
 *
 * @throws Error When it is not a plan at all.
 */
export function readPlan(value: unknown): BuildingPlan {
  const plan = typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
  if (
    typeof plan !== 'object' ||
    plan === null ||
    (plan as { version?: unknown }).version !== 1 ||
    !Array.isArray((plan as { masses?: unknown }).masses) ||
    (plan as { masses: unknown[] }).masses.length === 0
  ) {
    throw new Error('This is not a building plan MCSuperMods can open.');
  }
  return plan as BuildingPlan;
}
