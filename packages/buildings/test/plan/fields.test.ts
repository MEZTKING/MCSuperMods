import { describe, expect, it } from 'vitest';
import { blockCount, type CopiedBlocks } from '../../src';
import {
  BUILDING_PLAN_SCHEMA,
  type BuildingPlan,
  buildPlan,
  checkBuildingPlan,
  type PlanMass,
  type PlanSchemaNode,
} from '../../src/plan';
import { BUILDING_BLOCKS, COLOURS, fingerprint, STATES } from './target';

/**
 * Every field of the plan's schema changes what is built: one test a field, and a guard that the
 * fields tested are the fields the schema has. Two fields change no block, and are pinned so:
 * a part's `name` (a label for the reader and the editor) and `version` (only 1 exists).
 */

const SLATE = { colour: '#363637' } as const;
const WHITE = { colour: '#ece6df' } as const;
const RED = { colour: '#8e2121' } as const;

const BASE: PlanMass = {
  footprint: { shape: 'rectangle', width: 9, depth: 7 },
  floors: 2,
  walls: WHITE,
  roof: { shape: 'gable', material: SLATE },
};

const plan = (...masses: Partial<PlanMass>[]): BuildingPlan => ({
  version: 1,
  name: 'House',
  masses: masses.map((mass) => ({ ...BASE, ...mass })),
});

const build = (value: BuildingPlan): CopiedBlocks => {
  expect(checkBuildingPlan(value)).toEqual({ ok: true, value });
  return buildPlan(value, STATES, COLOURS, BUILDING_BLOCKS);
};

const roof = (change: Partial<PlanMass['roof']>): Partial<PlanMass> => ({
  roof: { shape: 'gable', material: SLATE, ...change },
});
const windows = (change: Partial<NonNullable<PlanMass['windows']>[number]>): Partial<PlanMass> => ({
  windows: [{ count: 2, ...change }],
});
const door = (change: Partial<NonNullable<PlanMass['doors']>[number]>): Partial<PlanMass> => ({
  doors: [{ side: 'front', ...change }],
});
const chimney = (
  change: Partial<NonNullable<NonNullable<PlanMass['extras']>['chimneys']>[number]>,
): Partial<PlanMass> => ({ extras: { chimneys: [{ x: 2, z: 2, above: 2, ...change }] } });
const porch = (
  change: Partial<NonNullable<NonNullable<PlanMass['extras']>['porch']>>,
): Partial<PlanMass> => ({
  doors: [{ side: 'front' }, { side: 'left' }],
  extras: { porch: { side: 'front', width: 3, depth: 2, steps: 1, ...change } },
});
const tower: Partial<PlanMass> = {
  footprint: { shape: 'rectangle', width: 5, depth: 5 },
  walls: RED,
  roof: { shape: 'pyramid', material: SLATE },
};
const foot = (footprint: PlanMass['footprint']): Partial<PlanMass> => ({ footprint });
const L = {
  shape: 'l',
  width: 9,
  depth: 8,
  cutWidth: 4,
  cutDepth: 3,
  cutCorner: 'front_right',
} as const;
const T = { shape: 't', width: 9, depth: 8, barDepth: 3, stemWidth: 3 } as const;
const U = { shape: 'u', width: 9, depth: 8, courtWidth: 3, courtDepth: 3 } as const;
const CORNERS: [number, number][] = [
  [0, 0],
  [9, 0],
  [9, 7],
  [0, 7],
];

/** A field's test: two plans that differ in that field alone. */
type Pair = readonly [BuildingPlan, BuildingPlan];

const FIELDS: Record<string, Pair> = {
  'masses[].at.x': [
    plan({}, { ...tower, at: { x: 9, y: 0, z: 0 } }),
    plan({}, { ...tower, at: { x: 12, y: 0, z: 0 } }),
  ],
  'masses[].at.y': [
    plan({}, { ...tower, at: { x: 2, y: 0, z: 1 } }),
    plan({}, { ...tower, at: { x: 2, y: 8, z: 1 } }),
  ],
  'masses[].at.z': [
    plan({}, { ...tower, at: { x: 9, y: 0, z: 0 } }),
    plan({}, { ...tower, at: { x: 9, y: 0, z: 4 } }),
  ],
  'masses[].footprint{rectangle}.shape': [
    plan(foot({ shape: 'circle', diameter: 9 })),
    plan(foot({ shape: 'rectangle', width: 9, depth: 9 })),
  ],
  'masses[].footprint{rectangle}.width': [
    plan({}),
    plan(foot({ shape: 'rectangle', width: 10, depth: 7 })),
  ],
  'masses[].footprint{rectangle}.depth': [
    plan({}),
    plan(foot({ shape: 'rectangle', width: 9, depth: 8 })),
  ],
  'masses[].footprint{l}.shape': [
    plan(foot({ shape: 'rectangle', width: 9, depth: 8 })),
    plan(foot(L)),
  ],
  'masses[].footprint{l}.width': [plan(foot(L)), plan(foot({ ...L, width: 10 }))],
  'masses[].footprint{l}.depth': [plan(foot(L)), plan(foot({ ...L, depth: 9 }))],
  'masses[].footprint{l}.cutWidth': [plan(foot(L)), plan(foot({ ...L, cutWidth: 5 }))],
  'masses[].footprint{l}.cutDepth': [plan(foot(L)), plan(foot({ ...L, cutDepth: 4 }))],
  'masses[].footprint{l}.cutCorner': [plan(foot(L)), plan(foot({ ...L, cutCorner: 'back_left' }))],
  'masses[].footprint{t}.shape': [
    plan(foot({ shape: 'rectangle', width: 9, depth: 8 })),
    plan(foot(T)),
  ],
  'masses[].footprint{t}.width': [plan(foot(T)), plan(foot({ ...T, width: 11 }))],
  'masses[].footprint{t}.depth': [plan(foot(T)), plan(foot({ ...T, depth: 9 }))],
  'masses[].footprint{t}.barDepth': [plan(foot(T)), plan(foot({ ...T, barDepth: 4 }))],
  'masses[].footprint{t}.stemWidth': [plan(foot(T)), plan(foot({ ...T, stemWidth: 5 }))],
  'masses[].footprint{u}.shape': [
    plan(foot({ shape: 'rectangle', width: 9, depth: 8 })),
    plan(foot(U)),
  ],
  'masses[].footprint{u}.width': [plan(foot(U)), plan(foot({ ...U, width: 11 }))],
  'masses[].footprint{u}.depth': [plan(foot(U)), plan(foot({ ...U, depth: 9 }))],
  'masses[].footprint{u}.courtWidth': [plan(foot(U)), plan(foot({ ...U, courtWidth: 5 }))],
  'masses[].footprint{u}.courtDepth': [plan(foot(U)), plan(foot({ ...U, courtDepth: 4 }))],
  'masses[].footprint{circle}.shape': [
    plan(foot({ shape: 'rectangle', width: 9, depth: 9 })),
    plan(foot({ shape: 'circle', diameter: 9 })),
  ],
  'masses[].footprint{circle}.diameter': [
    plan(foot({ shape: 'circle', diameter: 9 })),
    plan(foot({ shape: 'circle', diameter: 10 })),
  ],
  'masses[].footprint{polygon}.shape': [
    plan(foot({ shape: 'circle', diameter: 9 })),
    plan(foot({ shape: 'polygon', corners: CORNERS })),
  ],
  'masses[].footprint{polygon}.corners': [
    plan(foot({ shape: 'polygon', corners: CORNERS })),
    plan(foot({ shape: 'polygon', corners: [[3, 0], ...CORNERS.slice(1)] as [number, number][] })),
  ],
  'masses[].floors': [plan({}), plan({ floors: 3 })],
  'masses[].floorHeight': [plan({}), plan({ floorHeight: 5 })],
  'masses[].walls.colour': [plan({}), plan({ walls: RED })],
  'masses[].walls.block': [plan({}), plan({ walls: { block: 'minecraft:bricks' } })],
  'masses[].band.colour': [plan({}), plan({ band: RED })],
  'masses[].band.block': [plan({ band: RED }), plan({ band: { block: 'minecraft:bricks' } })],
  'masses[].cornerPosts.colour': [plan({}), plan({ cornerPosts: RED })],
  'masses[].cornerPosts.block': [
    plan({ cornerPosts: RED }),
    plan({ cornerPosts: { block: 'minecraft:oak_log' } }),
  ],
  'masses[].roof.shape': [plan({}), plan(roof({ shape: 'hip' }))],
  'masses[].roof.pitch': [plan(roof({ pitch: 30 })), plan(roof({ pitch: 50 }))],
  'masses[].roof.overhang': [plan(roof({ overhang: 0 })), plan(roof({ overhang: 2 }))],
  'masses[].roof.ridge': [plan(roof({ ridge: 'across' })), plan(roof({ ridge: 'front_to_back' }))],
  'masses[].roof.parapet': [
    plan(roof({ shape: 'flat' })),
    plan(roof({ shape: 'flat', parapet: 2 })),
  ],
  'masses[].roof.material.colour': [plan({}), plan(roof({ material: RED }))],
  'masses[].roof.material.block': [
    plan({}),
    plan(roof({ material: { block: 'minecraft:bricks' } })),
  ],
  'masses[].windows[].sides': [
    plan(windows({ sides: ['front'] })),
    plan(windows({ sides: ['back'] })),
  ],
  'masses[].windows[].floors': [
    plan(windows({ floors: 'ground' })),
    plan(windows({ floors: [2] })),
  ],
  'masses[].windows[].count': [plan(windows({ count: 1 })), plan(windows({ count: 3 }))],
  'masses[].windows[].width': [plan(windows({})), plan(windows({ width: 2 }))],
  'masses[].windows[].height': [plan(windows({})), plan(windows({ height: 1 }))],
  'masses[].windows[].sill': [plan(windows({ height: 1 })), plan(windows({ height: 1, sill: 2 }))],
  'masses[].doors[].side': [plan(door({})), plan(door({ side: 'left' }))],
  'masses[].doors[].place': [plan(door({ place: 'left' })), plan(door({ place: 'right' }))],
  'masses[].doors[].width': [plan(door({})), plan(door({ width: 2 }))],
  'masses[].doors[].height': [plan(door({})), plan(door({ height: 3 }))],
  'masses[].extras.chimneys[].x': [plan(chimney({})), plan(chimney({ x: 5 }))],
  'masses[].extras.chimneys[].z': [plan(chimney({})), plan(chimney({ z: 4 }))],
  'masses[].extras.chimneys[].above': [plan(chimney({})), plan(chimney({ above: 4 }))],
  'masses[].extras.chimneys[].material.colour': [
    plan(chimney({})),
    plan(chimney({ material: WHITE })),
  ],
  'masses[].extras.chimneys[].material.block': [
    plan(chimney({})),
    plan(chimney({ material: { block: 'minecraft:stone' } })),
  ],
  'masses[].extras.porch.side': [plan(porch({})), plan(porch({ side: 'left' }))],
  'masses[].extras.porch.width': [plan(porch({})), plan(porch({ width: 5 }))],
  'masses[].extras.porch.depth': [plan(porch({})), plan(porch({ depth: 3 }))],
  'masses[].extras.porch.steps': [plan(porch({})), plan(porch({ steps: 3 }))],
  'masses[].extras.porch.roofed': [plan(porch({})), plan(porch({ roofed: false }))],
  'masses[].extras.battlements': [
    plan(roof({ shape: 'flat' })),
    plan({ ...roof({ shape: 'flat' }), extras: { battlements: true } }),
  ],
  'masses[].extras.sails.length': [
    plan({ extras: { sails: { length: 6, face: 'front' } } }),
    plan({ extras: { sails: { length: 8, face: 'front' } } }),
  ],
  'masses[].extras.sails.face': [
    plan({ extras: { sails: { length: 6, face: 'front' } } }),
    plan({ extras: { sails: { length: 6, face: 'right' } } }),
  ],
};

/** The fields that change no block, each with its own test below. */
const NO_BLOCKS = ['version', 'name', 'masses[].name'];

/** Every field of a schema: its scalars, and its lists of scalars. */
function fieldsOf(node: PlanSchemaNode, path: string): string[] {
  if ('anyOf' in node) {
    const variants = node.anyOf.map((variant) =>
      !('anyOf' in variant) && variant.type === 'object'
        ? (variant.properties.shape as { const?: string } | undefined)?.const
        : undefined,
    );
    if (variants.some((word) => word === undefined)) return [path];
    return node.anyOf.flatMap((variant, index) => fieldsOf(variant, `${path}{${variants[index]}}`));
  }
  if (node.type === 'object') {
    return Object.entries(node.properties).flatMap(([name, child]) =>
      fieldsOf(child, path === '' ? name : `${path}.${name}`),
    );
  }
  if (node.type === 'array' && !('anyOf' in node.items) && node.items.type === 'object') {
    return fieldsOf(node.items, `${path}[]`);
  }
  return [path];
}

describe('every field of the plan changes what is built', () => {
  it('tests the fields the schema has, all of them', () => {
    expect([...Object.keys(FIELDS), ...NO_BLOCKS].sort()).toEqual(
      fieldsOf(BUILDING_PLAN_SCHEMA, '').sort(),
    );
    expect(Object.keys(FIELDS)).toHaveLength(64);
  });

  for (const [field, [one, other]] of Object.entries(FIELDS)) {
    it(field, () => {
      const first = build(one);
      const second = build(other);
      expect(fingerprint(second)).not.toBe(fingerprint(first));
      expect(blockCount(first.blocks)).toBeGreaterThan(0);
    });
  }

  it('name: the building is called what the plan is called, its blocks the same', () => {
    const first = build(plan({}));
    const second = build({ ...plan({}), name: 'Cottage' });
    expect(first.name).toBe('House');
    expect(second.name).toBe('Cottage');
    expect(fingerprint(second)).toBe(fingerprint(first));
  });

  it('masses[].name: a label for the reader, it changes nothing', () => {
    const first = build(plan({}, { ...tower, at: { x: 9, y: 0, z: 0 } }));
    const second = build(
      plan({ name: 'hall' }, { ...tower, name: 'tower', at: { x: 9, y: 0, z: 0 } }),
    );
    expect(second).toEqual(first);
  });

  it('version: there is one version, and another is refused', () => {
    expect(checkBuildingPlan({ ...plan({}), version: 2 })).toEqual({
      ok: false,
      issues: [{ path: 'version', message: 'Must be 1.' }],
    });
  });

  it('masses[].at: one part alone is built the same wherever it stands', () => {
    expect(fingerprint(build(plan({ at: { x: 40, y: 0, z: -7 } })))).toBe(
      fingerprint(build(plan({}))),
    );
  });
});
