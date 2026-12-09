/**
 * The shape families of the building mesher (ADR 0145 A8): how a block that the target's facts do
 * not call a full cube is drawn. A family is found from the end of the block's name and its
 * states; nothing here is a list of a game version's blocks, so a block of the project or of
 * another mod that is named like a slab is drawn like one.
 *
 * A family gives either a cube (glass, leaves and other blocks that fill their cube although
 * light passes them: the view has no see-through blocks, so they hide what is behind them), or
 * at most two boxes in sixteenths of a block, or nothing (a block nobody sees).
 */

/** How one block state is drawn. */
export interface BlockShape {
  /** Whether it is drawn as its whole cube and hides the faces of the cubes beside it. */
  cube: boolean;
  /**
   * Its boxes when it is not a cube: six numbers a box (`x0, y0, z0, x1, y1, z1` in sixteenths
   * of a block, 0 to 16), at most two boxes; empty for a block that is not drawn.
   */
  boxes: readonly number[];
}

/** The names of the shape families. */
export type MeshFamily =
  /** Not drawn: air of any kind and blocks no player sees. */
  | 'nothing'
  /** The whole cube. */
  | 'cube'
  /** The lower or the upper half by `type`; a double slab is a cube. */
  | 'slab'
  /** A half by `half` and half of the other half by `facing` (a quarter for an outer corner). */
  | 'stairs'
  /** A post 8 wide, with its arms by `north`, `east`, `south` and `west`. */
  | 'wall'
  /** A post 4 wide, with its arms. */
  | 'fence'
  /** A post 2 wide, with its arms: glass panes and bars. */
  | 'pane'
  /** A fence gate: a bar across by `facing`. */
  | 'gate'
  /** A door: a leaf 3 thick on the side `facing`, `open` and `hinge` say. */
  | 'door'
  /** A trapdoor: a leaf 3 thick, lying by `half` or standing by `facing` when open. */
  | 'trapdoor'
  /** A leaf 3 thick against the block behind it, by `facing`: a ladder. */
  | 'side'
  /** Snow by its `layers`; eight layers are a cube. */
  | 'snow'
  /** One box standing on the floor, drawn in from the sides by `inset` and `height` high. */
  | 'box'
  /** A bar 4 wide along `axis` or `facing`: chains and rods. */
  | 'rod'
  /** Anything else: a box half the size of a block, on the floor. */
  | 'small';

type Row = readonly [ending: string, family: MeshFamily, inset?: number, height?: number];

/**
 * The table: the end of a block's name (without its namespace) and its family. An ending that
 * starts with `_` also stands for the name without it (`_glass` for `glass` too); one that
 * starts with `=` is the whole name. The first row that fits decides.
 */
export const MESH_FAMILIES: readonly Row[] = Object.freeze([
  // The families of ADR 0145 A8.
  ['_slab', 'slab'],
  ['_stairs', 'stairs'],
  ['_wall', 'wall'],
  ['_fence', 'fence'],
  ['_fence_gate', 'gate'],
  ['_pane', 'pane'],
  ['_bars', 'pane'],
  ['_carpet', 'box', 0, 1],
  ['_door', 'door'],
  ['_trapdoor', 'trapdoor'],
  // Blocks that fill their cube though they are not full blocks to the game.
  ['_glass', 'cube'],
  ['_leaves', 'cube'],
  ['_ice', 'cube'],
  ['_grate', 'cube'],
  ['_shulker_box', 'cube'],
  ['_spawner', 'cube'],
  ['_cauldron', 'cube'],
  ['=slime_block', 'cube'],
  ['=honey_block', 'cube'],
  ['=mangrove_roots', 'cube'],
  ['=vault', 'cube'],
  ['=beacon', 'cube'],
  ['=scaffolding', 'cube'],
  ['=composter', 'cube'],
  ['=hopper', 'cube'],
  ['=farmland', 'cube'],
  ['=dirt_path', 'cube'],
  ['=powder_snow', 'cube'],
  ['=water', 'cube'],
  ['=lava', 'cube'],
  ['=bubble_column', 'cube'],
  // Blocks nobody sees.
  ['=air', 'nothing'],
  ['=cave_air', 'nothing'],
  ['=void_air', 'nothing'],
  ['=structure_void', 'nothing'],
  ['=barrier', 'nothing'],
  ['=light', 'nothing'],
  ['=moving_piston', 'nothing'],
  // One box on the floor: how far in from the sides, and how high.
  ['=snow', 'snow'],
  ['_pressure_plate', 'box', 1, 1],
  ['_rail', 'box', 0, 2],
  ['=repeater', 'box', 0, 2],
  ['=comparator', 'box', 0, 2],
  ['=daylight_detector', 'box', 0, 6],
  ['_campfire', 'box', 0, 7],
  ['_sculk_sensor', 'box', 0, 8],
  ['=sculk_shrieker', 'box', 0, 8],
  ['_cake', 'box', 1, 8],
  ['_bed', 'box', 0, 9],
  ['=stonecutter', 'box', 0, 9],
  ['=enchanting_table', 'box', 0, 12],
  ['=end_portal_frame', 'box', 0, 13],
  ['_chest', 'box', 1, 14],
  ['=lectern', 'box', 0, 14],
  ['=cactus', 'box', 1, 16],
  ['=decorated_pot', 'box', 1, 16],
  ['_anvil', 'box', 3, 16],
  // Thin things.
  ['=ladder', 'side'],
  ['_chain', 'rod'],
  ['_rod', 'rod'],
  ['=bamboo', 'rod'],
] as const satisfies readonly Row[]);

const NO_BOXES: readonly number[] = Object.freeze([]);
const CUBE: BlockShape = Object.freeze({ cube: true, boxes: NO_BOXES });
const NOTHING: BlockShape = Object.freeze({ cube: false, boxes: NO_BOXES });
const SMALL: BlockShape = Object.freeze({
  cube: false,
  boxes: Object.freeze([4, 0, 4, 12, 8, 12]),
});

const boxes = (...numbers: number[]): BlockShape => ({ cube: false, boxes: numbers });

const fits = (shortName: string, ending: string): boolean => {
  if (ending.startsWith('=')) return shortName === ending.slice(1);
  return shortName.endsWith(ending) || (ending.startsWith('_') && shortName === ending.slice(1));
};

const rowOf = (shortName: string): Row | undefined => {
  for (const row of MESH_FAMILIES) if (fits(shortName, row[0])) return row;
  return undefined;
};

/**
 * The family of a block.
 *
 * @param name - The block's name, with or without its namespace.
 * @returns The family; `small` for a name no row of {@link MESH_FAMILIES} fits.
 */
export function meshFamily(name: string): MeshFamily {
  return rowOf(name.slice(name.indexOf(':') + 1))?.[1] ?? 'small';
}

type Horizontal = 'north' | 'east' | 'south' | 'west';
const TURN: readonly Horizontal[] = ['north', 'east', 'south', 'west'];
const horizontal = (value: string | undefined): Horizontal =>
  value === 'east' || value === 'south' || value === 'west' ? value : 'north';
const clockwise = (side: Horizontal, quarters: number): Horizontal =>
  TURN[(TURN.indexOf(side) + quarters) % 4] as Horizontal;

/** The half of the block's floor plan on one side: `x0, z0, x1, z1`. */
const halfPlan = (side: Horizontal): [number, number, number, number] => {
  if (side === 'north') return [0, 0, 16, 8];
  if (side === 'south') return [0, 8, 16, 16];
  if (side === 'west') return [0, 0, 8, 16];
  return [8, 0, 16, 16];
};

/** A leaf `thick` wide standing on one side of the block. */
const leaf = (side: Horizontal, thick: number): BlockShape => {
  if (side === 'north') return boxes(0, 0, 0, 16, 16, thick);
  if (side === 'south') return boxes(0, 0, 16 - thick, 16, 16, 16);
  if (side === 'west') return boxes(0, 0, 0, thick, 16, 16);
  return boxes(16 - thick, 0, 0, 16, 16, 16);
};

const joins = (value: string | undefined): boolean =>
  value !== undefined && value !== 'none' && value !== 'false';

/** A post `2 * half` wide and its arms: one box along each axis that has an arm. */
const post = (properties: Readonly<Record<string, string>>, half: number): BlockShape => {
  const low = 8 - half;
  const high = 8 + half;
  const north = joins(properties.north);
  const south = joins(properties.south);
  const west = joins(properties.west);
  const east = joins(properties.east);
  const numbers: number[] = [];
  if (north || south) numbers.push(low, 0, north ? 0 : low, high, 16, south ? 16 : high);
  if (west || east) numbers.push(west ? 0 : low, 0, low, east ? 16 : high, 16, high);
  if (numbers.length === 0) numbers.push(low, 0, low, high, 16, high);
  return { cube: false, boxes: numbers };
};

const stairs = (properties: Readonly<Record<string, string>>): BlockShape => {
  const top = properties.half === 'top';
  const facing = horizontal(properties.facing);
  let [x0, z0, x1, z1] = halfPlan(facing);
  const shape = properties.shape;
  if (shape === 'outer_left' || shape === 'outer_right') {
    // An outer corner keeps only the quarter towards its facing and the side the corner turns to.
    const [a0, b0, a1, b1] = halfPlan(clockwise(facing, shape === 'outer_left' ? 3 : 1));
    x0 = Math.max(x0, a0);
    z0 = Math.max(z0, b0);
    x1 = Math.min(x1, a1);
    z1 = Math.min(z1, b1);
  }
  return top
    ? boxes(0, 8, 0, 16, 16, 16, x0, 0, z0, x1, 8, z1)
    : boxes(0, 0, 0, 16, 8, 16, x0, 8, z0, x1, 16, z1);
};

const door = (properties: Readonly<Record<string, string>>): BlockShape => {
  const facing = horizontal(properties.facing);
  if (properties.open !== 'true') return leaf(clockwise(facing, 2), 3);
  return leaf(clockwise(facing, properties.hinge === 'right' ? 1 : 3), 3);
};

const trapdoor = (properties: Readonly<Record<string, string>>): BlockShape => {
  if (properties.open === 'true') return leaf(clockwise(horizontal(properties.facing), 2), 3);
  return properties.half === 'top' ? boxes(0, 13, 0, 16, 16, 16) : boxes(0, 0, 0, 16, 3, 16);
};

const rod = (properties: Readonly<Record<string, string>>): BlockShape => {
  const facing = properties.facing;
  const axis =
    properties.axis ??
    (facing === 'east' || facing === 'west'
      ? 'x'
      : facing === 'north' || facing === 'south'
        ? 'z'
        : 'y');
  if (axis === 'x') return boxes(0, 6, 6, 16, 10, 10);
  if (axis === 'z') return boxes(6, 6, 0, 10, 10, 16);
  return boxes(6, 0, 6, 10, 16, 10);
};

/**
 * How a block state that is not a full cube to the target is drawn.
 *
 * @param name - The block's name, with or without its namespace.
 * @param properties - The state's properties; a missing one takes the block's usual value.
 */
export function blockShape(name: string, properties: Readonly<Record<string, string>>): BlockShape {
  const row = rowOf(name.slice(name.indexOf(':') + 1));
  if (row === undefined) return SMALL;
  switch (row[1]) {
    case 'nothing':
      return NOTHING;
    case 'cube':
      return CUBE;
    case 'slab':
      if (properties.type === 'double') return CUBE;
      return properties.type === 'top' ? boxes(0, 8, 0, 16, 16, 16) : boxes(0, 0, 0, 16, 8, 16);
    case 'stairs':
      return stairs(properties);
    case 'wall':
      return post(properties, 4);
    case 'fence':
      return post(properties, 2);
    case 'pane':
      return post(properties, 1);
    case 'gate': {
      const facing = horizontal(properties.facing);
      return facing === 'north' || facing === 'south'
        ? boxes(0, 0, 6, 16, 16, 10)
        : boxes(6, 0, 0, 10, 16, 16);
    }
    case 'door':
      return door(properties);
    case 'trapdoor':
      return trapdoor(properties);
    case 'side':
      return leaf(clockwise(horizontal(properties.facing), 2), 3);
    case 'snow': {
      const layers = Math.trunc(Number(properties.layers ?? 1));
      if (layers >= 8) return CUBE;
      return boxes(0, 0, 0, 16, 2 * Math.max(1, layers || 1), 16);
    }
    case 'box': {
      const inset = row[2] ?? 0;
      return boxes(inset, 0, inset, 16 - inset, row[3] ?? 16, 16 - inset);
    }
    case 'rod':
      return rod(properties);
    default:
      return SMALL;
  }
}
