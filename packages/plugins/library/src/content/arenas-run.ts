/**
 * The arenas of batch 2's game types TNT run, Parkour and Murder mystery (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B747), drawn from vanilla blocks named by id as
 * `minecraft:structure_template` data, with the world positions their games name (the floors and
 * their box, the checkpoints, the finish and the fall box, the rooms and the lobby), so a starter
 * and its game agree on every place. All three float high above the spawn, as batch 1's do, so
 * the land under them does not matter, and each fits a world setup's start (at most 48 by 48).
 *
 * - **TNT run**: two or three square floors of TNT, five blocks apart, inside glass walls over a
 *   pit with water at the bottom, and a waiting balcony on the north side level with the wall
 *   tops. A second template holds the floors alone: the game places it again before every round.
 * - **Parkour**: a course of single blocks and small pads in the air, from a waiting pad over
 *   three checkpoints (lime pads) to the finish (an emerald pad), climbing as it goes.
 * - **Murder mystery**: a house of sixteen rooms in four rows, doorways between them, bookshelves
 *   and lanterns, and a porch on the north side where players wait.
 *
 * Every block is MSM's own arrangement of vanilla blocks; no map of any server is copied.
 *
 * @packageDocumentation
 */
import type { Json } from '@msm/plugin-api';
import { BoxBuilder, type Pos } from './structures';

/** A box of world positions, both corners inside. */
export interface ArenaBox {
  readonly from: Pos;
  readonly to: Pos;
}

const add = (a: Pos, b: Pos): Pos => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// ---------------------------------------------------------------------------------------------
// TNT run
// ---------------------------------------------------------------------------------------------

/** The TNT run choices: how many floors. */
export const TNT_RUN_FLOORS: readonly { value: string; floors: number; label: string }[] =
  Object.freeze([
    { value: 'two', floors: 2, label: 'Two floors' },
    { value: 'three', floors: 3, label: 'Three floors' },
  ]);

/** The side of each square floor. */
export const TNT_RUN_SIDE = 24;

/** The floors' block: the one that disappears under the runners. */
export const TNT_RUN_BLOCK = 'minecraft:tnt';

/** The height of the lowest floor in the world. */
export const TNT_RUN_BOTTOM_Y = 90;

/** How far apart the floors are: a fall of five blocks costs a heart. */
const TNT_RUN_GAP = 5;

/** The lowest floor's height inside the arena (the pit and its water below it). */
const TNT_RUN_BOTTOM_IN = 4;

/** How deep the waiting balcony is, north of the floors. */
const TNT_RUN_BALCONY = 4;

/** A TNT run arena: the templates' data and the places the game names, in world positions. */
export interface TntRunArena {
  /** The arena's `minecraft:structure_template` data (walls, pit, balcony and floors). */
  readonly data: Json;
  /** The floors' template: the floors alone, placed again before every round. */
  readonly floorsData: Json;
  /** Where the arena's corner goes. */
  readonly corner: Pos;
  readonly size: Pos;
  /** Each floor's box (one block thick), top to bottom. */
  readonly floors: readonly ArenaBox[];
  /** The box round every floor, whose low corner the floors' template is placed at. */
  readonly allFloors: ArenaBox;
  /** The middle of the floors, `[x, z]`, for spreading players over the top one. */
  readonly middle: readonly [number, number];
  /** How far from the middle a player may be put on the top floor. */
  readonly spreadRange: number;
  /** Where players wait: on the balcony, looking over the floors. */
  readonly lobby: Pos;
  /** The lobby relative to the corner (the world spawn of the world setup). */
  readonly lobbyInside: Pos;
  /** A player below this height has fallen through the lowest floor. */
  readonly fallOutBelow: number;
}

/**
 * The TNT run arena with `count` floors: a stone brick pit with water at its bottom, glass walls
 * up to three blocks above the top floor (stone bricks at the bottom and the top), the floors of
 * TNT five blocks apart, and a polished andesite balcony four blocks deep on the north side,
 * level with the wall tops, with a lantern on each outer corner.
 */
export function tntRunArena(count: number): TntRunArena {
  const side = TNT_RUN_SIDE;
  const width = side + 2;
  const depth = side + 2 + TNT_RUN_BALCONY;
  const topIn = TNT_RUN_BOTTOM_IN + TNT_RUN_GAP * (count - 1);
  const wallTop = topIn + 3;
  const height = wallTop + 2;
  const pitZ0 = TNT_RUN_BALCONY;
  const pitZ1 = depth - 1;
  const builder = new BoxBuilder([width, height, depth]);
  builder.fill([0, 0, pitZ0], [width - 1, 0, pitZ1], 'minecraft:stone_bricks');
  for (let y = 1; y <= wallTop; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let z = pitZ0; z <= pitZ1; z += 1) {
        const wall = x === 0 || x === width - 1 || z === pitZ0 || z === pitZ1;
        if (wall) {
          const stone = y === 1 || y === wallTop;
          builder.set([x, y, z], stone ? 'minecraft:stone_bricks' : 'minecraft:glass');
        } else if (y === 1) {
          builder.set([x, y, z], 'minecraft:water[level=0]');
        }
      }
    }
  }
  const floorsIn = Array.from({ length: count }, (_unused, k) => topIn - TNT_RUN_GAP * k);
  for (const y of floorsIn) {
    builder.fill([1, y, pitZ0 + 1], [side, y, pitZ0 + side], TNT_RUN_BLOCK);
  }
  builder.fill([0, wallTop, 0], [width - 1, wallTop, pitZ0 - 1], 'minecraft:polished_andesite');
  for (const x of [0, width - 1]) {
    builder.set([x, wallTop + 1, 0], 'minecraft:lantern[hanging=false,waterlogged=false]');
  }
  // The floors alone, from the lowest: what the game places again before every round.
  const floorsHeight = topIn - TNT_RUN_BOTTOM_IN + 1;
  const floorsBuilder = new BoxBuilder([side, floorsHeight, side]);
  for (const y of floorsIn) {
    floorsBuilder.fill(
      [0, y - TNT_RUN_BOTTOM_IN, 0],
      [side - 1, y - TNT_RUN_BOTTOM_IN, side - 1],
      TNT_RUN_BLOCK,
    );
  }
  const corner: Pos = [
    -(side / 2) - 1,
    TNT_RUN_BOTTOM_Y - TNT_RUN_BOTTOM_IN,
    -(side / 2) - 1 - pitZ0,
  ];
  const floors = floorsIn.map((y) => ({
    from: add(corner, [1, y, pitZ0 + 1]),
    to: add(corner, [side, y, pitZ0 + side]),
  }));
  const lowest = floors[floors.length - 1] as ArenaBox;
  const highest = floors[0] as ArenaBox;
  const lobbyInside: Pos = [1 + side / 2, wallTop + 1, 1];
  return {
    data: builder.build(),
    floorsData: floorsBuilder.build(),
    corner,
    size: [width, height, depth],
    floors,
    allFloors: { from: lowest.from, to: highest.to },
    middle: [highest.from[0] + side / 2, highest.from[2] + side / 2],
    spreadRange: side / 2 - 2,
    lobby: add(corner, lobbyInside),
    lobbyInside,
    fallOutBelow: TNT_RUN_BOTTOM_Y - 1,
  };
}

// ---------------------------------------------------------------------------------------------
// Parkour
// ---------------------------------------------------------------------------------------------

/** The height of the course's waiting pad in the world; players stand one above. */
export const PARKOUR_BASE_Y = 100;

/** One step of the course inside the template: a pad from `from` to `to`, of `block`. */
interface CourseStep {
  readonly from: Pos;
  readonly to: Pos;
  readonly block: string;
}

const STONE = 'minecraft:stone_bricks';
const JUMP = 'minecraft:quartz_block';
const CHECKPOINT = 'minecraft:lime_concrete';
const FINISH = 'minecraft:emerald_block';

const pad = (x: number, y: number, z: number, block: string, half = 1): CourseStep => ({
  from: [x - half, y, z - half],
  to: [x + half, y, z + half],
  block,
});
const jump = (x: number, y: number, z: number): CourseStep => ({
  from: [x, y, z],
  to: [x, y, z],
  block: JUMP,
});

/**
 * The course, inside a template of 46 by 12 by 20: the waiting pad, the first checkpoint (the
 * start), jumps of one and two blocks climbing east, the second and third checkpoints, a turn at
 * the east end and the finish coming back west. Each pad's middle is listed apart, so the game's
 * checkpoints stand on them.
 */
const COURSE_SIZE: Pos = [46, 12, 20];
const LOBBY_PAD: CourseStep = { from: [0, 2, 7], to: [4, 2, 11], block: STONE };
const CHECKPOINT_PADS: readonly Pos[] = [
  [7, 2, 9],
  [23, 4, 9],
  [39, 6, 9],
];
const FINISH_PAD: Pos = [31, 9, 14];
const COURSE_STEPS: readonly CourseStep[] = [
  LOBBY_PAD,
  ...CHECKPOINT_PADS.map(([x, y, z]) => pad(x, y, z, CHECKPOINT)),
  jump(10, 2, 9),
  jump(13, 2, 9),
  jump(15, 3, 9),
  jump(17, 4, 9),
  jump(20, 4, 9),
  jump(26, 4, 8),
  jump(28, 5, 10),
  jump(31, 5, 10),
  jump(33, 6, 9),
  jump(36, 6, 8),
  jump(42, 7, 9),
  jump(43, 7, 12),
  jump(41, 8, 14),
  jump(38, 8, 14),
  jump(35, 9, 14),
  pad(...FINISH_PAD, FINISH),
];

/** The Parkour course: its template's data and the places the game names, in world positions. */
export interface ParkourCourse {
  readonly data: Json;
  readonly corner: Pos;
  readonly size: Pos;
  /** Each checkpoint's box (the three blocks above its pad) and where a runner sent back stands. */
  readonly checkpoints: readonly (ArenaBox & { readonly spawn: Pos })[];
  /** The finish's box. */
  readonly finish: ArenaBox;
  /** The box under the course a runner who misses a jump falls into. */
  readonly fall: ArenaBox;
  /** Where players wait: on the waiting pad, by the start. */
  readonly lobby: Pos;
  readonly lobbyInside: Pos;
}

/** The box of the three blocks above a 3 by 3 pad whose middle is `middle`, in world positions. */
const aboveCourse = (corner: Pos, middle: Pos): ArenaBox => ({
  from: add(corner, [middle[0] - 1, middle[1] + 1, middle[2] - 1]),
  to: add(corner, [middle[0] + 1, middle[1] + 3, middle[2] + 1]),
});

/** The Parkour course, with its waiting pad at {@link PARKOUR_BASE_Y}. */
export function parkourCourse(): ParkourCourse {
  const builder = new BoxBuilder(COURSE_SIZE);
  for (const step of COURSE_STEPS) builder.fill(step.from, step.to, step.block);
  // A lantern on each corner of the waiting pad, and one by the finish.
  for (const [x, z] of [
    [0, 7],
    [0, 11],
    [4, 7],
    [4, 11],
  ] as const) {
    builder.set([x, 3, z], 'minecraft:lantern[hanging=false,waterlogged=false]');
  }
  const corner: Pos = [-23, PARKOUR_BASE_Y - 2, -10];
  const lobbyInside: Pos = [2, 3, 9];
  return {
    data: builder.build(),
    corner,
    size: [...COURSE_SIZE],
    checkpoints: CHECKPOINT_PADS.map((middle) => ({
      ...aboveCourse(corner, middle),
      spawn: add(corner, [middle[0], middle[1] + 1, middle[2]]),
    })),
    finish: aboveCourse(corner, FINISH_PAD),
    fall: {
      from: add(corner, [-2, -8, -2]),
      to: add(corner, [COURSE_SIZE[0] + 1, -2, COURSE_SIZE[2] + 1]),
    },
    lobby: add(corner, lobbyInside),
    lobbyInside,
  };
}

// ---------------------------------------------------------------------------------------------
// Murder mystery
// ---------------------------------------------------------------------------------------------

/** The height of the house's floor in the world; players stand one above. */
export const MANSION_FLOOR_Y = 100;

/** The rooms in each row and column, and each room's side (walls shared). */
const ROOMS = 4;
const ROOM = 10;

/** How deep the waiting porch is, north of the house. */
const PORCH = 4;

/** The Murder mystery house: its template's data and the places the game names. */
export interface MansionArena {
  readonly data: Json;
  readonly corner: Pos;
  readonly size: Pos;
  /** The middle of each room, where a player is put at the start of a round, row by row. */
  readonly rooms: readonly Pos[];
  /** The inside of the house. */
  readonly inside: ArenaBox;
  /** Where players wait: on the porch. */
  readonly lobby: Pos;
  readonly lobbyInside: Pos;
}

/**
 * The house: sixteen rooms of nine by nine in four rows, stone brick outer walls, spruce walls
 * between rooms with a doorway in each, an oak floor and a spruce roof four blocks up, bookshelves
 * along each room's west wall and a lantern hanging in each room; north of it a porch of polished
 * andesite four blocks deep with an oak fence round it.
 */
export function mansionArena(): MansionArena {
  const side = ROOMS * ROOM + 1;
  const width = side;
  const depth = side + PORCH;
  const wallTop = 4;
  const builder = new BoxBuilder([width, wallTop + 2, depth]);
  const z0 = PORCH;
  // The floor, the roof and the outer walls.
  builder.fill([0, 0, z0], [width - 1, 0, depth - 1], 'minecraft:oak_planks');
  builder.fill(
    [0, wallTop + 1, z0],
    [width - 1, wallTop + 1, depth - 1],
    'minecraft:spruce_planks',
  );
  for (let y = 1; y <= wallTop; y += 1) {
    for (let k = 0; k < side; k += 1) {
      for (const [x, z] of [
        [k, z0],
        [k, depth - 1],
        [0, z0 + k],
        [width - 1, z0 + k],
      ] as const) {
        builder.set([x, y, z], 'minecraft:stone_bricks');
      }
    }
  }
  // The walls between rooms, each with a doorway two blocks high in the middle of every room's side.
  for (let line = 1; line < ROOMS; line += 1) {
    const at = line * ROOM;
    for (let k = 1; k < side - 1; k += 1) {
      const doorway = k % ROOM === ROOM / 2;
      for (let y = 1; y <= wallTop; y += 1) {
        if (doorway && y <= 2) continue;
        builder.set([at, y, z0 + k], 'minecraft:spruce_planks');
        builder.set([k, y, z0 + at], 'minecraft:spruce_planks');
      }
    }
  }
  // Each room: bookshelves along its west wall, a lantern under the roof.
  const rooms: Pos[] = [];
  for (let row = 0; row < ROOMS; row += 1) {
    for (let column = 0; column < ROOMS; column += 1) {
      const x0 = column * ROOM;
      const zr = z0 + row * ROOM;
      for (const dz of [2, 3, 7, 8]) builder.set([x0 + 1, 1, zr + dz], 'minecraft:bookshelf');
      builder.set(
        [x0 + ROOM / 2, wallTop, zr + ROOM / 2],
        'minecraft:lantern[hanging=true,waterlogged=false]',
      );
      rooms.push([x0 + ROOM / 2, 1, zr + ROOM / 2]);
    }
  }
  // The porch and its fence.
  builder.fill([0, 0, 0], [width - 1, 0, z0 - 1], 'minecraft:polished_andesite');
  for (let x = 0; x < width; x += 1) builder.set([x, 1, 0], 'minecraft:oak_fence');
  for (let z = 1; z < z0; z += 1) {
    builder.set([0, 1, z], 'minecraft:oak_fence');
    builder.set([width - 1, 1, z], 'minecraft:oak_fence');
  }
  const corner: Pos = [-Math.floor(side / 2), MANSION_FLOOR_Y, -Math.floor(depth / 2)];
  const lobbyInside: Pos = [Math.floor(width / 2), 1, 2];
  return {
    data: builder.build(),
    corner,
    size: [width, wallTop + 2, depth],
    rooms: rooms.map((room) => add(corner, room)),
    inside: { from: add(corner, [1, 1, z0 + 1]), to: add(corner, [width - 2, wallTop, depth - 2]) },
    lobby: add(corner, lobbyInside),
    lobbyInside,
  };
}
