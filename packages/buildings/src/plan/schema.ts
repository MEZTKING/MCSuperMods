/**
 * The building plan's schema as plain data (ADR 0145 D6, A13): a small subset of JSON Schema that
 * is at once what the checker reads ({@link ./check}) and what the AI helper's tool sends as its
 * input schema. One source, so the loop refuses exactly what the schema says it refuses. Every
 * object is closed (`additionalProperties: false`), so an unknown field is refused.
 *
 * No schema library: this package takes no third-party dependency (ADR 0145 D14).
 */

/** A node of the plan's schema: the subset of JSON Schema the checker understands. */
export type PlanSchemaNode =
  | PlanSchemaObject
  | PlanSchemaInteger
  | PlanSchemaString
  | PlanSchemaBoolean
  | PlanSchemaArray
  | PlanSchemaAnyOf;

/** A closed object. */
export interface PlanSchemaObject {
  type: 'object';
  description?: string;
  properties: Record<string, PlanSchemaNode>;
  required: string[];
  additionalProperties: false;
  /** With {@link maxProperties} 1: exactly one of the properties (a material). */
  minProperties?: number;
  maxProperties?: number;
}

/** A whole number in a range, or exactly one number. */
export interface PlanSchemaInteger {
  type: 'integer';
  description?: string;
  minimum?: number;
  maximum?: number;
  const?: number;
}

/** Text: of a length, of a pattern, one of a list or exactly one word. */
export interface PlanSchemaString {
  type: 'string';
  description?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  enum?: string[];
  const?: string;
}

/** True or false. */
export interface PlanSchemaBoolean {
  type: 'boolean';
  description?: string;
}

/** A list. */
export interface PlanSchemaArray {
  type: 'array';
  description?: string;
  items: PlanSchemaNode;
  minItems?: number;
  maxItems?: number;
}

/** One of several forms. */
export interface PlanSchemaAnyOf {
  description?: string;
  anyOf: PlanSchemaNode[];
}

/** The most parts a plan has (ADR 0145 D6). */
export const MAX_PLAN_MASSES = 8;
/** The tallest floor (A13: a nave, a barn, a hall). */
export const MAX_PLAN_FLOOR_HEIGHT = 12;
/** The longest and shortest sail (A13). */
export const PLAN_SAIL_LENGTHS: readonly [number, number] = [4, 16];
/** The most characters of the note that comes with a proposed plan. */
export const MAX_PLAN_NOTE = 600;

/** The roof shapes of D6, with A13's `spire`. */
export const PLAN_ROOF_SHAPES = [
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
] as const;

/** The sides of a part. */
export const PLAN_SIDES = ['front', 'back', 'left', 'right'] as const;

/** The outline shapes of D6. */
export const PLAN_FOOTPRINT_SHAPES = ['rectangle', 'l', 't', 'u', 'circle', 'polygon'] as const;

/** The pattern of a colour: `#rrggbb`, lower case. */
export const PLAN_COLOUR_PATTERN = '^#[0-9a-f]{6}$';
/** The pattern of a block id. */
export const PLAN_BLOCK_PATTERN = '^[a-z0-9_.-]+:[a-z0-9_./-]+$';

const int = (minimum: number, maximum: number, description?: string): PlanSchemaInteger =>
  description === undefined
    ? { type: 'integer', minimum, maximum }
    : { type: 'integer', minimum, maximum, description };

const word = (value: string): PlanSchemaString => ({ type: 'string', const: value });

const oneOf = (values: readonly string[], description?: string): PlanSchemaString =>
  description === undefined
    ? { type: 'string', enum: [...values] }
    : { type: 'string', enum: [...values], description };

const object = (
  properties: Record<string, PlanSchemaNode>,
  required: string[],
  description?: string,
): PlanSchemaObject =>
  description === undefined
    ? { type: 'object', properties, required, additionalProperties: false }
    : { type: 'object', description, properties, required, additionalProperties: false };

const list = (
  items: PlanSchemaNode,
  minItems: number | undefined,
  maxItems: number,
  description?: string,
): PlanSchemaArray => ({
  type: 'array',
  ...(description === undefined ? {} : { description }),
  items,
  ...(minItems === undefined ? {} : { minItems }),
  maxItems,
});

const side = (): PlanSchemaString => oneOf(PLAN_SIDES);

/** A material: exactly one of a colour and a block. */
const material = (description?: string): PlanSchemaObject => ({
  ...object(
    {
      colour: {
        type: 'string',
        pattern: PLAN_COLOUR_PATTERN,
        description: 'A colour as #rrggbb, lower case; the app picks the nearest block.',
      },
      block: {
        type: 'string',
        pattern: PLAN_BLOCK_PATTERN,
        maxLength: 100,
        description: 'A block id, used as it is instead of a colour.',
      },
    },
    [],
    description ?? 'What a surface is made of: a colour or a block, never both.',
  ),
  minProperties: 1,
  maxProperties: 1,
});

const footprint: PlanSchemaAnyOf = {
  description: 'The outline seen from above, in blocks.',
  anyOf: [
    object({ shape: word('rectangle'), width: int(1, 128), depth: int(1, 128) }, [
      'shape',
      'width',
      'depth',
    ]),
    object(
      {
        shape: word('l'),
        width: int(3, 128),
        depth: int(3, 128),
        cutWidth: int(1, 126, 'Width of the corner left empty.'),
        cutDepth: int(1, 126, 'Depth of the corner left empty.'),
        cutCorner: oneOf(['front_left', 'front_right', 'back_left', 'back_right']),
      },
      ['shape', 'width', 'depth', 'cutWidth', 'cutDepth', 'cutCorner'],
    ),
    object(
      {
        shape: word('t'),
        width: int(3, 128),
        depth: int(3, 128),
        barDepth: int(1, 126, 'Depth of the full-width bar at the back.'),
        stemWidth: int(1, 126, 'Width of the stem running to the front, centred.'),
      },
      ['shape', 'width', 'depth', 'barDepth', 'stemWidth'],
    ),
    object(
      {
        shape: word('u'),
        width: int(3, 128),
        depth: int(3, 128),
        courtWidth: int(1, 126, 'Width of the open court cut from the front, centred.'),
        courtDepth: int(1, 126),
      },
      ['shape', 'width', 'depth', 'courtWidth', 'courtDepth'],
    ),
    object({ shape: word('circle'), diameter: int(3, 128) }, ['shape', 'diameter']),
    object(
      {
        shape: word('polygon'),
        corners: list(
          { type: 'array', items: int(0, 128), minItems: 2, maxItems: 2 },
          3,
          12,
          'Corners as [x, z] in blocks, in order around the outline.',
        ),
      },
      ['shape', 'corners'],
    ),
  ],
};

const roof = object(
  {
    shape: oneOf(PLAN_ROOF_SHAPES),
    pitch: int(10, 75, 'Slope in degrees (default 40); flat, dome and spire ignore it.'),
    overhang: int(0, 3, 'Blocks the roof reaches past the walls (default 1).'),
    ridge: oneOf(
      ['across', 'front_to_back'],
      'Gable, gambrel and shed: the ridge runs across the front (default) or from front to back.',
    ),
    parapet: int(0, 3, 'Flat roof: height of the low wall round its edge.'),
    material: material(),
  },
  ['shape', 'material'],
  'The roof on top of this part.',
);

const windows = object(
  {
    sides: list(side(), 1, 4, 'Default: every side.'),
    floors: {
      description: 'Which floors (1 is the ground floor); default all.',
      anyOf: [oneOf(['all', 'ground', 'upper']), list(int(1, 60), undefined, 60)],
    },
    count: int(0, 40, 'Windows on each chosen side of each chosen floor.'),
    width: int(1, 8, 'Default 1.'),
    height: int(1, 8, 'Default 2.'),
    sill: int(0, 4, 'Blocks above the floor; default 1.'),
  },
  ['count'],
);

const door = object(
  {
    side: side(),
    place: oneOf(['centre', 'left', 'right'], 'Seen from the front; default centre.'),
    width: int(1, 2),
    height: int(2, 3),
  },
  ['side'],
);

const extras = object(
  {
    chimneys: list(
      object(
        {
          x: int(0, 127),
          z: int(0, 127),
          above: int(1, 8, 'Blocks it stands above the roof.'),
          material: material(),
        },
        ['x', 'z', 'above'],
      ),
      undefined,
      4,
    ),
    porch: object(
      {
        side: side(),
        width: int(2, 32),
        depth: int(1, 8),
        steps: int(0, 4, 'Blocks the ground floor is raised; stairs lead down to the ground.'),
        roofed: { type: 'boolean' },
      },
      ['side', 'width', 'depth', 'steps'],
    ),
    battlements: {
      type: 'boolean',
      description: 'Crenellations round a flat roof or its parapet.',
    },
    sails: object(
      { length: int(PLAN_SAIL_LENGTHS[0], PLAN_SAIL_LENGTHS[1]), face: side() },
      ['length', 'face'],
      "A windmill's sails.",
    ),
  },
  [],
);

const mass = object(
  {
    name: {
      type: 'string',
      maxLength: 40,
      description: 'A plain name, such as "nave" or "tower".',
    },
    at: object(
      { x: int(-128, 128), y: int(0, 256), z: int(-128, 128) },
      ['x', 'y', 'z'],
      'Where the outline starts, in blocks from the plan origin; y stands it on another part.',
    ),
    footprint,
    floors: int(1, 60),
    floorHeight: int(2, MAX_PLAN_FLOOR_HEIGHT, 'Blocks a floor, floor included; default 4.'),
    walls: material(),
    band: material('A row of another material at every floor line.'),
    cornerPosts: material(),
    roof,
    windows: list(windows, undefined, 6),
    doors: list(door, undefined, 4),
    extras,
  },
  ['footprint', 'floors', 'walls', 'roof'],
);

/** The schema of a {@link BuildingPlan}, with every description. */
export const BUILDING_PLAN_SCHEMA: PlanSchemaObject = object(
  {
    version: { type: 'integer', const: 1 },
    name: {
      type: 'string',
      minLength: 1,
      maxLength: 60,
      description: 'What the building is, in plain words.',
    },
    masses: list(mass, 1, MAX_PLAN_MASSES, 'Up to eight parts, each a box of floors with a roof.'),
  },
  ['version', 'name', 'masses'],
);

/** The schema of what `propose_building_plan` takes: a plan and a note. */
export const BUILDING_PLAN_PROPOSAL_SCHEMA: PlanSchemaObject = object(
  {
    plan: BUILDING_PLAN_SCHEMA,
    note: {
      type: 'string',
      maxLength: MAX_PLAN_NOTE,
      description: 'What you read from the photos and what you were unsure of, in plain words.',
    },
  },
  ['plan', 'note'],
);

/**
 * The properties whose description the lean form keeps: the ones whose meaning is not plain from
 * the name (the B1114 spike's list).
 */
export const LEAN_DESCRIPTIONS: readonly string[] = [
  'at',
  'ridge',
  'floorHeight',
  'sill',
  'steps',
  'corners',
  'colour',
  'pitch',
  'note',
];

/** Which form of the JSON Schema: with every description, or with the few a reader needs. */
export type PlanSchemaForm = 'full' | 'lean';

function copyNode(
  node: PlanSchemaNode,
  lean: ReadonlySet<string> | undefined,
  keep: boolean,
): PlanSchemaNode {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === 'description') {
      if (lean === undefined || keep) out[key] = value;
    } else if (key === 'properties') {
      const properties: Record<string, PlanSchemaNode> = {};
      for (const [name, child] of Object.entries(value as Record<string, PlanSchemaNode>)) {
        properties[name] = copyNode(child, lean, lean?.has(name) ?? true);
      }
      out[key] = properties;
    } else if (key === 'items') {
      out[key] = copyNode(value as PlanSchemaNode, lean, false);
    } else if (key === 'anyOf') {
      out[key] = (value as PlanSchemaNode[]).map((child) => copyNode(child, lean, false));
    } else if (Array.isArray(value)) {
      out[key] = [...value];
    } else {
      out[key] = value;
    }
  }
  return out as unknown as PlanSchemaNode;
}

const LEAN: ReadonlySet<string> = new Set(LEAN_DESCRIPTIONS);

function formOf(schema: PlanSchemaObject, form: PlanSchemaForm): PlanSchemaObject {
  return copyNode(schema, form === 'lean' ? LEAN : undefined, false) as PlanSchemaObject;
}

/**
 * The plan's JSON Schema (draft 2020-12 subset), as a fresh copy the caller may keep or change.
 *
 * @param form - `full` with every description, or `lean` with descriptions only on
 *   {@link LEAN_DESCRIPTIONS}.
 */
export function buildingPlanJsonSchema(form: PlanSchemaForm = 'full'): PlanSchemaObject {
  return formOf(BUILDING_PLAN_SCHEMA, form);
}

/**
 * The JSON Schema of the tool input `{ plan, note }`, as the AI helper's tool sends it.
 *
 * @param form - `full`, or `lean` (what the tool sends: about a fifth smaller).
 */
export function buildingPlanProposalJsonSchema(form: PlanSchemaForm = 'full'): PlanSchemaObject {
  return formOf(BUILDING_PLAN_PROPOSAL_SCHEMA, form);
}
