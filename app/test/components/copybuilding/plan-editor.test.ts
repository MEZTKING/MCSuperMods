/**
 * The plan editor's model (B1127; ADR 0145 D6, A13): the plain house, the fields' ranges against
 * the plan's schema, and every change the editor makes answering a plan main's checker takes.
 */
import {
  BUILDING_PLAN_SCHEMA,
  type BuildingPlan,
  checkBuildingPlan,
  MAX_PLAN_MASSES,
  PLAN_ROOF_SHAPES,
  type PlanMass,
  type PlanSchemaNode,
  type PlanSchemaObject,
} from '@msm/buildings/plan';
import { describe, expect, it } from 'vitest';
import {
  addDoor,
  addMass,
  blockMaterial,
  changeMass,
  clampTo,
  firstChimney,
  firstPorch,
  hexOf,
  MOST,
  pickColour,
  plainHouse,
  planFile,
  RANGES,
  ROOF_SHAPES,
  readPlan,
  removeDoor,
  removeMass,
  SHAPES,
  sizeOf,
  windowsOf,
  withDoor,
  withExtra,
  withFootprintNumber,
  withRoof,
  withShape,
  withSize,
  withWindows,
} from '../../../src/renderer/src/copybuilding/plan/plan-model';

/** The schema node at a dotted path (`masses.footprint.0.width`: an array's items, an anyOf's branch). */
function node(path: string): PlanSchemaNode {
  let at: PlanSchemaNode = BUILDING_PLAN_SCHEMA;
  for (const step of path.split('.')) {
    const value = at as unknown as {
      type?: string;
      items?: PlanSchemaNode;
      anyOf?: PlanSchemaNode[];
      properties?: Record<string, PlanSchemaNode>;
    };
    if (value.anyOf !== undefined) at = value.anyOf[Number(step)] as PlanSchemaNode;
    else if (value.type === 'array')
      at = (value.items as PlanSchemaObject).properties?.[step] as PlanSchemaNode;
    else at = value.properties?.[step] as PlanSchemaNode;
    if (at === undefined) throw new Error(`No ${step} in ${path}`);
  }
  return at;
}

const range = (path: string) => {
  const value = node(path) as { minimum?: number; maximum?: number };
  return [value.minimum, value.maximum];
};

const ok = (plan: BuildingPlan) => {
  const checked = checkBuildingPlan(plan);
  expect(checked.ok ? [] : checked.issues).toEqual([]);
};

const first = (plan: BuildingPlan) => plan.masses[0] as PlanMass;

describe('the plan editor model', () => {
  it('holds the schema’s ranges', () => {
    expect(RANGES.side).toEqual(range('masses.footprint.0.width'));
    expect(RANGES.shapedSide).toEqual(range('masses.footprint.1.width'));
    expect(RANGES.diameter).toEqual(range('masses.footprint.4.diameter'));
    expect(RANGES.floors).toEqual(range('masses.floors'));
    expect(RANGES.floorHeight).toEqual(range('masses.floorHeight'));
    expect(RANGES.pitch).toEqual(range('masses.roof.pitch'));
    expect(RANGES.overhang).toEqual(range('masses.roof.overhang'));
    expect(RANGES.parapet).toEqual(range('masses.roof.parapet'));
    expect(RANGES.windowCount).toEqual(range('masses.windows.count'));
    expect(RANGES.windowSize).toEqual(range('masses.windows.width'));
    expect(RANGES.sill).toEqual(range('masses.windows.sill'));
    expect(RANGES.doorWidth).toEqual(range('masses.doors.width'));
    expect(RANGES.doorHeight).toEqual(range('masses.doors.height'));
    expect(RANGES.porchWidth).toEqual(range('masses.extras.porch.width'));
    expect(RANGES.porchDepth).toEqual(range('masses.extras.porch.depth'));
    expect(RANGES.porchSteps).toEqual(range('masses.extras.porch.steps'));
    expect(RANGES.sail).toEqual(range('masses.extras.sails.length'));
    expect(RANGES.atXZ).toEqual(range('masses.at.x'));
    expect(RANGES.atY).toEqual(range('masses.at.y'));
    expect(MOST.masses).toBe(MAX_PLAN_MASSES);
    expect([...ROOF_SHAPES].sort()).toEqual([...PLAN_ROOF_SHAPES].sort());
  });

  it('starts from the plain house of ADR 0145 D6', () => {
    const plan = plainHouse();
    ok(plan);
    const mass = first(plan);
    expect(mass.footprint).toEqual({ shape: 'rectangle', width: 9, depth: 7 });
    expect(mass.floors).toBe(2);
    expect(mass.roof.shape).toBe('gable');
    expect(windowsOf(mass).count).toBe(2);
    expect(mass.doors).toEqual([{ side: 'front' }]);
  });

  it('keeps every outline main takes, whatever its size', () => {
    for (const shape of SHAPES) {
      for (const [w, d] of [
        [1, 1],
        [3, 3],
        [9, 7],
        [200, 200],
      ] as const) {
        const plan = changeMass(plainHouse(), 0, (mass) => ({
          ...mass,
          footprint: withSize(withShape(mass.footprint, shape), w, d),
        }));
        expect(first(plan).footprint.shape).toBe(shape);
        ok(plan);
      }
    }
    const l = withShape({ shape: 'rectangle', width: 9, depth: 7 }, 'l');
    expect(withFootprintNumber(l, 'cutWidth', 50)).toMatchObject({ cutWidth: 8 });
    expect(sizeOf(withSize(withShape(l, 'polygon'), 18, 14))).toEqual({ width: 18, depth: 14 });
    expect(sizeOf(withShape(l, 'circle'))).toEqual({ width: 9, depth: 9 });
  });

  it('changes the roof, windows, doors and extras into plans main takes', () => {
    let plan = plainHouse();
    for (const shape of ROOF_SHAPES) {
      plan = changeMass(plan, 0, (mass) => withRoof(mass, { shape, pitch: 75, overhang: 3 }));
      ok(plan);
    }
    plan = changeMass(plan, 0, (mass) => withWindows(mass, { count: 40, width: 8, sill: 4 }));
    plan = changeMass(plan, 0, (mass) => addDoor(addDoor(addDoor(addDoor(addDoor(mass))))));
    expect(first(plan).doors?.map((door) => door.side)).toEqual(['front', 'back', 'left', 'right']);
    plan = changeMass(plan, 0, (mass) => withDoor(mass, 0, { place: 'left', width: 2 }));
    plan = changeMass(plan, 0, (mass) => withDoor(mass, 0, { place: undefined }));
    expect(first(plan).doors?.[0]).toEqual({ side: 'front', width: 2 });
    plan = changeMass(plan, 0, (mass) => withExtra(mass, 'porch', firstPorch(mass)));
    plan = changeMass(plan, 0, (mass) => withExtra(mass, 'chimneys', [firstChimney(mass)]));
    plan = changeMass(plan, 0, (mass) => withExtra(mass, 'sails', { length: 16, face: 'left' }));
    plan = changeMass(plan, 0, (mass) => withExtra(mass, 'battlements', true));
    plan = changeMass(plan, 0, (mass) => ({ ...mass, walls: blockMaterial('stone_bricks') }));
    ok(plan);
    expect(first(plan).walls).toEqual({ block: 'minecraft:stone_bricks' });
    let bare = first(plan);
    for (const key of ['porch', 'chimneys', 'sails', 'battlements'] as const) {
      bare = withExtra(bare, key, undefined);
    }
    expect('extras' in bare).toBe(false);
    for (let n = 0; n < 4; n += 1) bare = removeDoor(bare, 0);
    expect('doors' in bare).toBe(false);
  });

  it('adds parts up to eight and never takes the last out', () => {
    let plan = plainHouse();
    for (let n = 0; n < 10; n += 1) plan = addMass(plan);
    expect(plan.masses).toHaveLength(MAX_PLAN_MASSES);
    expect(plan.masses[1]?.at).toEqual({ x: 9, y: 0, z: 0 });
    ok(plan);
    for (let n = 0; n < 10; n += 1) plan = removeMass(plan, 0);
    expect(plan.masses).toHaveLength(1);
  });

  it('takes a colour from a photo’s pixels, leaving out see-through ones', () => {
    const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255, 9, 9, 9, 0, 0, 0, 0, 0]);
    expect(pickColour(data, 2, 2, 0, 0)).toBe(hexOf(127.5, 0, 127.5));
    expect(pickColour(new Uint8ClampedArray(16), 2, 2, 1, 1)).toBeNull();
    expect(hexOf(300, -5, 16)).toBe('#ff0010');
    expect(clampTo(Number.NaN, [2, 12])).toBe(2);
  });

  it('writes a plan’s file that opens again, and refuses what is not a plan', () => {
    const plan = addMass(plainHouse());
    const file = planFile(plan);
    expect(file.name).toBe('House.plan.json');
    expect(readPlan(new TextDecoder().decode(file.data))).toEqual(plan);
    expect(() => readPlan({ version: 2, masses: [] })).toThrow('not a building plan');
    expect(() => readPlan('{"version":1,"masses":[]}')).toThrow('not a building plan');
  });
});
