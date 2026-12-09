import { describe, expect, expectTypeOf, it } from 'vitest';
import type { BuildingSource } from '../../src';
import {
  BUILDING_PLAN_PROPOSAL_SCHEMA,
  BUILDING_PLAN_SCHEMA,
  type BuildingPlan,
  buildingPlanJsonSchema,
  buildingPlanProposalJsonSchema,
  checkBuildingPlan,
  checkBuildingPlanProposal,
  LEAN_DESCRIPTIONS,
  MAX_PLAN_ISSUES,
  MAX_PLAN_NOTE,
  PLAN_PROBLEM_CODE,
  PLAN_ROOF_SHAPES,
  type PlanIssue,
  type PlanSchemaNode,
  planProblems,
} from '../../src/plan';
import { REFERENCE_PLANS } from './reference-plans';

/** The most characters the lean form of the tool's schema may have (the brief's line). */
const LEAN_MOST = 7700;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** A plan that sets every member a rectangle's plan can have. */
const EVERYTHING: BuildingPlan = {
  version: 1,
  name: 'Everything',
  masses: [
    {
      name: 'house',
      at: { x: 0, y: 0, z: 0 },
      footprint: { shape: 'rectangle', width: 9, depth: 7 },
      floors: 2,
      floorHeight: 4,
      walls: { colour: '#e8e4da' },
      band: { colour: '#7e7e7e' },
      cornerPosts: { block: 'minecraft:oak_log' },
      roof: {
        shape: 'gable',
        pitch: 45,
        overhang: 1,
        ridge: 'across',
        parapet: 0,
        material: { colour: '#3a3d42' },
      },
      windows: [
        { sides: ['front', 'back'], floors: 'upper', count: 2, width: 1, height: 2, sill: 1 },
        { floors: [1], count: 1 },
      ],
      doors: [{ side: 'front', place: 'centre', width: 1, height: 2 }],
      extras: {
        chimneys: [{ x: 1, z: 1, above: 2, material: { block: 'minecraft:bricks' } }],
        porch: { side: 'front', width: 3, depth: 2, steps: 1, roofed: true },
        battlements: false,
        sails: { length: 6, face: 'back' },
      },
    },
  ],
};

const FOOTPRINTS: readonly BuildingPlan['masses'][number]['footprint'][] = [
  { shape: 'rectangle', width: 9, depth: 7 },
  { shape: 'l', width: 9, depth: 7, cutWidth: 4, cutDepth: 3, cutCorner: 'front_right' },
  { shape: 't', width: 9, depth: 7, barDepth: 3, stemWidth: 3 },
  { shape: 'u', width: 9, depth: 7, courtWidth: 3, courtDepth: 3 },
  { shape: 'circle', diameter: 9 },
  {
    shape: 'polygon',
    corners: [
      [0, 0],
      [8, 0],
      [8, 6],
      [0, 6],
    ],
  },
];

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A plan with one member of its first part changed. */
const withMass = (change: Record<string, unknown>): unknown => {
  const plan = copy(EVERYTHING) as unknown as { masses: Record<string, unknown>[] };
  plan.masses[0] = { ...plan.masses[0], ...change };
  return plan;
};

const issuesOf = (value: unknown): PlanIssue[] => {
  const checked = checkBuildingPlan(value);
  return checked.ok ? [] : checked.issues;
};

/** Every object inside a value, with the path the checker names it by. */
function objectsIn(value: Json, path = ''): [string, { [key: string]: Json }][] {
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => objectsIn(entry, `${path}[${index}]`));
  }
  if (typeof value !== 'object' || value === null) return [];
  return [
    [path, value],
    ...Object.entries(value).flatMap(([key, member]) =>
      objectsIn(member, path === '' ? key : `${path}.${key}`),
    ),
  ];
}

/** Sets a member of the object at a path of a copy of a value. */
function setAt(value: Json, path: string, key: string, member: Json): Json {
  const out = copy(value);
  let at = out as { [key: string]: Json };
  for (const step of path.split(/[.[\]]+/).filter((part) => part !== '')) {
    at = (at as unknown as Record<string, { [key: string]: Json }>)[step] as {
      [key: string]: Json;
    };
  }
  at[key] = member;
  return out;
}

/** Every node of a schema with the name of the property it is the value of, if any. */
function nodesOf(
  node: PlanSchemaNode,
  property: string | undefined = undefined,
): [PlanSchemaNode, string | undefined][] {
  const out: [PlanSchemaNode, string | undefined][] = [[node, property]];
  if ('anyOf' in node) {
    for (const variant of node.anyOf) out.push(...nodesOf(variant));
  } else if (node.type === 'object') {
    for (const [name, child] of Object.entries(node.properties)) out.push(...nodesOf(child, name));
  } else if (node.type === 'array') {
    out.push(...nodesOf(node.items));
  }
  return out;
}

const withoutDescriptions = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value, (key, member) => (key === 'description' ? undefined : member)));

describe('the building plan check', () => {
  it('passes a plan with every member set and answers it unchanged', () => {
    expect(checkBuildingPlan(EVERYTHING)).toEqual({ ok: true, value: EVERYTHING });
  });

  it('passes every outline shape', () => {
    for (const footprint of FOOTPRINTS) {
      expect(issuesOf(withMass({ footprint, extras: undefined }))).toEqual([]);
    }
  });

  it('refuses an unknown field in every object of a plan', () => {
    const plans: Json[] = [
      EVERYTHING as unknown as Json,
      ...FOOTPRINTS.map((footprint) => withMass({ footprint, extras: undefined }) as Json),
    ];
    let objects = 0;
    for (const plan of plans) {
      for (const [path] of objectsIn(plan)) {
        objects += 1;
        const issues = issuesOf(setAt(plan, path, 'turret', 1));
        expect(issues, path).toEqual([
          { path: path === '' ? 'turret' : `${path}.turret`, message: 'Unknown field "turret".' },
        ]);
      }
    }
    // The plan, its part, at, six outlines, five materials, the roof, two window rows, a door,
    // the extras, a chimney, the porch and the sails.
    expect(objects).toBeGreaterThanOrEqual(21);
  });

  it('refuses a material with a colour and a block, and one with neither', () => {
    const both = { colour: '#e8e4da', block: 'minecraft:bricks' };
    for (const member of ['walls', 'band', 'cornerPosts']) {
      expect(issuesOf(withMass({ [member]: both }))).toEqual([
        { path: `masses[0].${member}`, message: 'Give a colour or a block, not both.' },
      ]);
      expect(issuesOf(withMass({ [member]: {} }))).toEqual([
        { path: `masses[0].${member}`, message: 'Give a colour or a block.' },
      ]);
    }
    expect(issuesOf(withMass({ roof: { shape: 'hip', material: both } }))).toEqual([
      { path: 'masses[0].roof.material', message: 'Give a colour or a block, not both.' },
    ]);
    expect(
      issuesOf(withMass({ extras: { chimneys: [{ x: 0, z: 0, above: 1, material: both }] } })),
    ).toEqual([
      {
        path: 'masses[0].extras.chimneys[0].material',
        message: 'Give a colour or a block, not both.',
      },
    ]);
  });

  it('takes a block in place of a colour', () => {
    expect(issuesOf(withMass({ walls: { block: 'minecraft:bricks' } }))).toEqual([]);
    expect(issuesOf(withMass({ walls: { block: 'some_mod:marble/white' } }))).toEqual([]);
    expect(issuesOf(withMass({ walls: { block: 'bricks' } }))).toEqual([
      {
        path: 'masses[0].walls.block',
        message: 'Must be a block id, such as minecraft:stone_bricks.',
      },
    ]);
  });

  it('refuses a colour that is not #rrggbb in lower case', () => {
    for (const colour of ['red', '#E8E4DA', '#fff', 'e8e4da', '#e8e4da00']) {
      expect(issuesOf(withMass({ walls: { colour } })), colour).toEqual([
        {
          path: 'masses[0].walls.colour',
          message: 'Must be a colour as #rrggbb in lower case, such as #a2834f.',
        },
      ]);
    }
  });

  it('takes up to eight parts and refuses nine and none', () => {
    const mass = copy(EVERYTHING.masses[0]);
    const of = (count: number): unknown => ({
      ...EVERYTHING,
      masses: Array.from({ length: count }, () => mass),
    });
    expect(issuesOf(of(8))).toEqual([]);
    expect(issuesOf(of(9))).toEqual([
      { path: 'masses', message: 'Must have from 1 to 8 entries.' },
    ]);
    expect(issuesOf(of(0))).toEqual([
      { path: 'masses', message: 'Must have from 1 to 8 entries.' },
    ]);
  });

  it('takes a floor up to 12 blocks high and refuses 13', () => {
    expect(issuesOf(withMass({ floorHeight: 12 }))).toEqual([]);
    expect(issuesOf(withMass({ floorHeight: 13 }))).toEqual([
      { path: 'masses[0].floorHeight', message: 'Must be a whole number from 2 to 12.' },
    ]);
    expect(issuesOf(withMass({ floorHeight: 4.5 }))).toEqual([
      { path: 'masses[0].floorHeight', message: 'Must be a whole number.' },
    ]);
  });

  it('takes every roof shape of the plan, the spire among them, and no other', () => {
    expect(PLAN_ROOF_SHAPES).toEqual([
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
    ]);
    const material = { colour: '#3a3d42' };
    for (const shape of PLAN_ROOF_SHAPES) {
      expect(issuesOf(withMass({ roof: { shape, material } })), shape).toEqual([]);
    }
    expect(issuesOf(withMass({ roof: { shape: 'onion', material } }))).toEqual([
      { path: 'masses[0].roof.shape', message: `Must be one of ${PLAN_ROOF_SHAPES.join(', ')}.` },
    ]);
    expect(issuesOf(withMass({ roof: { shape: 'gable', pitch: 90, material } }))).toEqual([
      { path: 'masses[0].roof.pitch', message: 'Must be a whole number from 10 to 75.' },
    ]);
  });

  it('takes sails from 4 to 16 blocks long', () => {
    const sails = (length: number): unknown =>
      withMass({ extras: { sails: { length, face: 'front' } } });
    expect(issuesOf(sails(4))).toEqual([]);
    expect(issuesOf(sails(16))).toEqual([]);
    expect(issuesOf(sails(3))).toEqual([
      { path: 'masses[0].extras.sails.length', message: 'Must be a whole number from 4 to 16.' },
    ]);
    expect(issuesOf(sails(17))).toHaveLength(1);
    expect(issuesOf(withMass({ extras: { sails: { length: 8 } } }))).toEqual([
      { path: 'masses[0].extras.sails.face', message: 'Missing.' },
    ]);
  });

  it('names what is missing and what has the wrong type', () => {
    expect(issuesOf(withMass({ roof: undefined, walls: undefined }))).toEqual([
      { path: 'masses[0].walls', message: 'Missing.' },
      { path: 'masses[0].roof', message: 'Missing.' },
    ]);
    expect(issuesOf({ ...EVERYTHING, version: 2 })).toEqual([
      { path: 'version', message: 'Must be 1.' },
    ]);
    expect(issuesOf({ ...EVERYTHING, name: '' })).toEqual([
      { path: 'name', message: 'Must not be empty.' },
    ]);
    expect(issuesOf('a house')).toEqual([{ path: '', message: 'Must be an object.' }]);
    expect(issuesOf(null)).toEqual([{ path: '', message: 'Must be an object.' }]);
    expect(issuesOf(withMass({ floors: '2' }))).toEqual([
      { path: 'masses[0].floors', message: 'Must be a whole number.' },
    ]);
    expect(issuesOf(withMass({ windows: { count: 2 } }))).toEqual([
      { path: 'masses[0].windows', message: 'Must be a list.' },
    ]);
    expect(issuesOf(withMass({ footprint: { shape: 'star', points: 5 } }))).toEqual([
      {
        path: 'masses[0].footprint.shape',
        message: 'Must be one of rectangle, l, t, u, circle, polygon.',
      },
    ]);
    expect(issuesOf(withMass({ footprint: { shape: 'circle', diameter: 9, width: 9 } }))).toEqual([
      { path: 'masses[0].footprint.width', message: 'Unknown field "width".' },
    ]);
  });

  it('takes floors as a word or as a list of floor numbers', () => {
    for (const floors of ['all', 'ground', 'upper', [1, 2], []]) {
      expect(issuesOf(withMass({ windows: [{ count: 1, floors }] }))).toEqual([]);
    }
    expect(issuesOf(withMass({ windows: [{ count: 1, floors: 'top' }] }))).toEqual([
      { path: 'masses[0].windows[0].floors', message: 'Must be one of all, ground, upper.' },
    ]);
    expect(issuesOf(withMass({ windows: [{ count: 1, floors: [0] }] }))).toEqual([
      { path: 'masses[0].windows[0].floors[0]', message: 'Must be a whole number from 1 to 60.' },
    ]);
    expect(issuesOf(withMass({ windows: [{ count: 1, floors: 2 }] }))).toHaveLength(1);
  });

  it('refuses a cut as large as its outline, corners with no area and a chimney outside', () => {
    const l = { shape: 'l', width: 9, depth: 7, cutWidth: 9, cutDepth: 7, cutCorner: 'back_left' };
    expect(issuesOf(withMass({ footprint: l, extras: undefined }))).toEqual([
      { path: 'masses[0].footprint.cutWidth', message: 'Must be less than the width.' },
      { path: 'masses[0].footprint.cutDepth', message: 'Must be less than the depth.' },
    ]);
    const t = { shape: 't', width: 9, depth: 7, barDepth: 7, stemWidth: 9 };
    expect(issuesOf(withMass({ footprint: t, extras: undefined }))).toEqual([
      { path: 'masses[0].footprint.barDepth', message: 'Must be less than the depth.' },
      { path: 'masses[0].footprint.stemWidth', message: 'Must be less than the width.' },
    ]);
    const u = { shape: 'u', width: 9, depth: 7, courtWidth: 8, courtDepth: 7 };
    expect(issuesOf(withMass({ footprint: u, extras: undefined }))).toEqual([
      {
        path: 'masses[0].footprint.courtWidth',
        message: 'Must leave a wing of at least 1 block on each side.',
      },
      { path: 'masses[0].footprint.courtDepth', message: 'Must be less than the depth.' },
    ]);
    const line = {
      shape: 'polygon',
      corners: [
        [0, 0],
        [4, 4],
        [8, 8],
      ],
    };
    expect(issuesOf(withMass({ footprint: line, extras: undefined }))).toEqual([
      { path: 'masses[0].footprint.corners', message: 'The corners enclose no blocks.' },
    ]);
    expect(issuesOf(withMass({ extras: { chimneys: [{ x: 9, z: 0, above: 1 }] } }))).toEqual([
      {
        path: 'masses[0].extras.chimneys[0]',
        message: 'The chimney is outside the outline, which is 9 by 7 blocks.',
      },
    ]);
  });

  it('refuses walls past the tallest building', () => {
    expect(issuesOf(withMass({ floors: 32, floorHeight: 12, extras: undefined }))).toEqual([]);
    expect(issuesOf(withMass({ floors: 33, floorHeight: 12, extras: undefined }))).toEqual([
      {
        path: 'masses[0].floors',
        message:
          "This part's walls end 396 blocks up. A building can be at most 384 blocks tall: use fewer floors or a lower floor height.",
      },
    ]);
    expect(
      issuesOf(withMass({ at: { x: 0, y: 256, z: 0 }, floors: 33, extras: undefined })),
    ).toHaveLength(1);
  });

  it('stops at twenty issues', () => {
    const mass = { ...copy(EVERYTHING.masses[0]), floors: 0, floorHeight: 1, turret: 1, moat: 2 };
    const issues = issuesOf({ ...EVERYTHING, masses: Array.from({ length: 8 }, () => mass) });
    expect(issues).toHaveLength(MAX_PLAN_ISSUES);
  });

  it('answers a clean copy: members in the plan own order, undefined members left out', () => {
    const shuffled = {
      masses: [
        {
          roof: { material: { colour: '#3a3d42' }, shape: 'gable', pitch: 50 },
          band: undefined,
          walls: { colour: '#e8e4da' },
          floors: 1,
          footprint: { depth: 6, width: 9, shape: 'rectangle' },
        },
      ],
      name: 'Gabled cottage',
      version: 1,
    };
    const checked = checkBuildingPlan(shuffled);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.value).not.toBe(shuffled);
    expect(JSON.stringify(checked.value)).toBe(
      '{"version":1,"name":"Gabled cottage","masses":[{"footprint":{"shape":"rectangle","width":9,"depth":6},"floors":1,"walls":{"colour":"#e8e4da"},"roof":{"shape":"gable","pitch":50,"material":{"colour":"#3a3d42"}}}]}',
    );
  });

  it('turns issues into problems', () => {
    expect(
      planProblems([
        { path: 'masses[0].walls', message: 'Give a colour or a block, not both.' },
        { path: '', message: 'Must be an object.' },
      ]),
    ).toEqual([
      {
        severity: 'error',
        code: PLAN_PROBLEM_CODE,
        message: 'masses[0].walls: Give a colour or a block, not both.',
      },
      { severity: 'error', code: PLAN_PROBLEM_CODE, message: 'Must be an object.' },
    ]);
  });

  it('is a plan a copied building can keep as its source', () => {
    expectTypeOf<BuildingPlan>().toExtend<Extract<BuildingSource, { type: 'plan' }>['plan']>();
  });
});

describe('the proposal check', () => {
  // The scripted tool input of the B1114 spike: what a model reading two photos of a cottage
  // might send, its members in another order than the plan's own.
  const scripted =
    '{"note":"Two photos of the same cottage. I took the width as 9 m from the user\'s words and counted one floor; the roof pitch is a guess.","plan":{"masses":[{"roof":{"material":{"colour":"#3a3d42"},"shape":"gable","pitch":50,"overhang":1},"floors":1,"footprint":{"width":9,"depth":6,"shape":"rectangle"},"walls":{"colour":"#e8e4da"},"windows":[{"count":2,"sides":["front","back"]},{"count":1,"sides":["left","right"]}],"doors":[{"side":"front"}],"extras":{"chimneys":[{"x":0,"z":3,"above":2}]},"floorHeight":4}],"name":"Gabled cottage","version":1}}';

  it('passes the scripted tool input and answers the same plan', () => {
    const input = JSON.parse(scripted) as unknown;
    const checked = checkBuildingPlanProposal(input);
    expect(checked).toEqual({ ok: true, value: input });
    if (!checked.ok) return;
    // The editor's round trip: saved, read and checked again, nothing changes.
    const again = checkBuildingPlan(JSON.parse(JSON.stringify(checked.value.plan)));
    expect(again).toEqual({ ok: true, value: checked.value.plan });
    expect(JSON.stringify(again.ok ? again.value : undefined)).toBe(
      JSON.stringify(checked.value.plan),
    );
  });

  it('refuses an unknown field, a colour-and-block material and a missing note', () => {
    const input = JSON.parse(scripted) as { plan: { masses: Record<string, unknown>[] } };
    const check = (value: unknown): PlanIssue[] => {
      const checked = checkBuildingPlanProposal(value);
      return checked.ok ? [] : checked.issues;
    };
    expect(check({ ...input, confidence: 0.4 })).toEqual([
      { path: 'confidence', message: 'Unknown field "confidence".' },
    ]);
    expect(check({ plan: input.plan })).toEqual([{ path: 'note', message: 'Missing.' }]);
    expect(check({ ...input, note: 'x'.repeat(MAX_PLAN_NOTE + 1) })).toEqual([
      { path: 'note', message: `Must be at most ${MAX_PLAN_NOTE} characters.` },
    ]);
    const mass = input.plan.masses[0] as Record<string, unknown>;
    mass.walls = { colour: '#e8e4da', block: 'minecraft:bricks' };
    mass.garage = true;
    expect(check(input)).toEqual([
      { path: 'plan.masses[0].garage', message: 'Unknown field "garage".' },
      { path: 'plan.masses[0].walls', message: 'Give a colour or a block, not both.' },
    ]);
    const tall = JSON.parse(scripted) as { plan: { masses: Record<string, unknown>[] } };
    (tall.plan.masses[0] as Record<string, unknown>).floors = 60;
    (tall.plan.masses[0] as Record<string, unknown>).floorHeight = 12;
    expect(check(tall).map((issue) => issue.path)).toEqual(['plan.masses[0].floors']);
  });
});

describe('the JSON Schema', () => {
  it('closes every object', () => {
    let objects = 0;
    for (const [node] of nodesOf(BUILDING_PLAN_PROPOSAL_SCHEMA)) {
      if ('anyOf' in node || node.type !== 'object') continue;
      objects += 1;
      expect(node.additionalProperties).toBe(false);
      for (const required of node.required) expect(node.properties).toHaveProperty(required);
    }
    expect(objects).toBe(22);
  });

  it('says a material is a colour or a block, never both', () => {
    const materials = nodesOf(BUILDING_PLAN_SCHEMA).filter(
      ([node]) => !('anyOf' in node) && node.type === 'object' && 'colour' in node.properties,
    );
    expect(materials).toHaveLength(5);
    for (const [node] of materials) {
      expect(node).toMatchObject({ minProperties: 1, maxProperties: 1, required: [] });
      expect(Object.keys((node as { properties: object }).properties)).toEqual(['colour', 'block']);
    }
  });

  it('has a full form with every description and a lean form with nine', () => {
    const full = buildingPlanProposalJsonSchema('full');
    const lean = buildingPlanProposalJsonSchema('lean');
    expect(full).toEqual(BUILDING_PLAN_PROPOSAL_SCHEMA);
    expect(full).not.toBe(BUILDING_PLAN_PROPOSAL_SCHEMA);
    expect(buildingPlanProposalJsonSchema()).toEqual(full);
    expect(withoutDescriptions(lean)).toEqual(withoutDescriptions(full));

    const described = new Set<string>();
    for (const [node, property] of nodesOf(lean)) {
      if (node.description === undefined) continue;
      expect(property).toBeDefined();
      described.add(property as string);
    }
    expect([...described].sort()).toEqual([...LEAN_DESCRIPTIONS].sort());
    expect(LEAN_DESCRIPTIONS).toEqual([
      'at',
      'ridge',
      'floorHeight',
      'sill',
      'steps',
      'corners',
      'colour',
      'pitch',
      'note',
    ]);
    const fullDescribed = nodesOf(full).filter(([node]) => node.description !== undefined);
    expect(fullDescribed.length).toBeGreaterThan(30);
  });

  it('has a lean form of at most 7,700 characters', () => {
    const sizes = {
      leanTool: JSON.stringify(buildingPlanProposalJsonSchema('lean')).length,
      fullTool: JSON.stringify(buildingPlanProposalJsonSchema('full')).length,
      leanPlan: JSON.stringify(buildingPlanJsonSchema('lean')).length,
      fullPlan: JSON.stringify(buildingPlanJsonSchema('full')).length,
    };
    console.log(
      `B1120 JSON Schema: the tool's input lean ${sizes.leanTool} characters, full ${sizes.fullTool}; the plan alone lean ${sizes.leanPlan}, full ${sizes.fullPlan}`,
    );
    expect(sizes.leanTool).toBeLessThanOrEqual(LEAN_MOST);
    expect(sizes.leanPlan).toBeLessThan(sizes.leanTool);
    expect(sizes.fullTool).toBeGreaterThan(sizes.leanTool);
  });

  it('gives a fresh copy each time', () => {
    const one = buildingPlanJsonSchema('lean');
    (one.properties as Record<string, unknown>).extra = { type: 'boolean' };
    one.required.push('extra');
    expect(buildingPlanJsonSchema('lean').properties).not.toHaveProperty('extra');
    expect(buildingPlanJsonSchema('lean').required).toEqual(['version', 'name', 'masses']);
    expect(BUILDING_PLAN_SCHEMA.required).toEqual(['version', 'name', 'masses']);
    expect(buildingPlanJsonSchema()).toEqual(BUILDING_PLAN_SCHEMA);
  });

  it('passes every reference plan', () => {
    for (const reference of REFERENCE_PLANS) {
      expect(checkBuildingPlan(reference.plan), reference.id).toEqual({
        ok: true,
        value: reference.plan,
      });
    }
  });
});
