/**
 * The arena of batch 3's game type Prison (ADR 0132; plan `docs/PLAN-game-studio.md` B888): a
 * walled yard with three mines of rising worth sunk into its floor, a sell pad and, outside the
 * wall, the gold pad where a free player is sent, drawn from vanilla blocks named by id as
 * `minecraft:structure_template` data with the world positions its game names (each mine's box
 * and exit, the sell area, the waiting spot and the free spot), so the starter and its game agree
 * on every place. It floats high above the spawn, as the other arenas do, so the land under it
 * does not matter, and it fits a world setup's start (at most 48 by 48).
 *
 * Each mine is a pit eight by eight and five deep whose top is level with the yard: the pit's
 * inside is left out of the template (structure void), so placing the yard never touches what is
 * in a mine and the game fills each one itself. A ladder in a notch of each pit's west wall leads
 * out; a strip of concrete in the rank's colour in front of each pit is where the game moves
 * players before it fills the mine up again.
 *
 * Every block is MSM's own arrangement of vanilla blocks; no map of any server is copied.
 *
 * @packageDocumentation
 */
import type { Json } from '@msm/plugin-api';
import type { ArenaBox } from './arenas-run';
import { BoxBuilder, type Pos } from './structures';

/** The height of the yard's floor in the world; players stand one above. */
export const PRISON_FLOOR_Y = 105;

/** The yard inside its wall, and the strip outside it with the free pad. */
const YARD_WIDTH = 40;
const WIDTH = 46;
const DEPTH = 28;
const HEIGHT = 9;
/** The floor's height inside the template: the pits go five below it, to 1. */
const FLOOR = 5;
/** Each mine's side and depth. */
export const PRISON_MINE_SIDE = 8;
export const PRISON_MINE_DEPTH = 5;
/** The pits' low corners, west to east. */
const PIT_X = [3, 16, 29] as const;
const PIT_Z = 12;

/** One mine's place: its box, its exit and the colour of the strip in front of it. */
export interface PrisonMinePlace {
  readonly box: ArenaBox;
  readonly exit: Pos;
}

/** The Prison yard: its template's data and the places the game names, in world positions. */
export interface PrisonYard {
  readonly data: Json;
  readonly corner: Pos;
  readonly size: Pos;
  /** The three mines, west to east (A, B, C). */
  readonly mines: readonly PrisonMinePlace[];
  /** The sell area: the room above the emerald pad. */
  readonly sell: ArenaBox;
  /** Where players wait: by the north wall, looking at the mines. */
  readonly lobby: Pos;
  readonly lobbyInside: Pos;
  /** Where a free player is sent: the gold pad outside the wall. */
  readonly free: Pos;
}

const add = (a: Pos, b: Pos): Pos => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** The strips' concrete, one a mine, in its rank's colour (A grey, B aqua, C green). */
const STRIPS = [
  'minecraft:light_gray_concrete',
  'minecraft:light_blue_concrete',
  'minecraft:lime_concrete',
] as const;

/**
 * The yard: a floor of polished andesite forty by twenty-eight with a stone brick wall three high
 * round it and a lantern in each corner; three pits of stone bricks sunk into it, each with a
 * ladder in a notch of its west wall and a strip of concrete before it; an emerald pad by the
 * south wall to sell on; and outside the east wall a pad of gold blocks.
 */
export function prisonYard(): PrisonYard {
  const builder = new BoxBuilder([WIDTH, HEIGHT, DEPTH]);
  const inPit = (x: number, z: number): boolean =>
    PIT_X.some((x0) => x >= x0 && x < x0 + PRISON_MINE_SIDE) &&
    z >= PIT_Z &&
    z < PIT_Z + PRISON_MINE_SIDE;
  // The floor, round the pits' tops.
  for (let x = 0; x < YARD_WIDTH; x += 1) {
    for (let z = 0; z < DEPTH; z += 1) {
      if (!inPit(x, z)) builder.set([x, FLOOR, z], 'minecraft:polished_andesite');
    }
  }
  // The pits: a bottom and a ring of stone bricks, a ladder out in a notch of the west wall.
  const pitBottom = FLOOR - PRISON_MINE_DEPTH;
  for (const x0 of PIT_X) {
    const x1 = x0 + PRISON_MINE_SIDE - 1;
    const z1 = PIT_Z + PRISON_MINE_SIDE - 1;
    builder.fill(
      [x0 - 1, pitBottom, PIT_Z - 1],
      [x1 + 1, pitBottom, z1 + 1],
      'minecraft:stone_bricks',
    );
    for (let y = pitBottom + 1; y < FLOOR; y += 1) {
      for (let x = x0 - 1; x <= x1 + 1; x += 1) {
        builder.set([x, y, PIT_Z - 1], 'minecraft:stone_bricks');
        builder.set([x, y, z1 + 1], 'minecraft:stone_bricks');
      }
      for (let z = PIT_Z; z <= z1; z += 1) {
        builder.set([x0 - 1, y, z], 'minecraft:stone_bricks');
        builder.set([x1 + 1, y, z], 'minecraft:stone_bricks');
      }
    }
    const ladderZ = PIT_Z + PRISON_MINE_SIDE / 2;
    for (let y = pitBottom + 1; y <= FLOOR; y += 1) {
      builder.set([x0 - 2, y, ladderZ], 'minecraft:stone_bricks');
      builder.set([x0 - 1, y, ladderZ], 'minecraft:ladder[facing=east,waterlogged=false]');
    }
  }
  PIT_X.forEach((x0, i) => {
    builder.fill(
      [x0, FLOOR, PIT_Z - 3],
      [x0 + PRISON_MINE_SIDE - 1, FLOOR, PIT_Z - 3],
      STRIPS[i] as string,
    );
  });
  // The sell pad.
  builder.fill([16, FLOOR, 23], [23, FLOOR, 26], 'minecraft:emerald_block');
  // The wall, and a lantern in each corner of the yard.
  for (let y = FLOOR + 1; y <= FLOOR + 3; y += 1) {
    for (let x = 0; x < YARD_WIDTH; x += 1) {
      builder.set([x, y, 0], 'minecraft:stone_bricks');
      builder.set([x, y, DEPTH - 1], 'minecraft:stone_bricks');
    }
    for (let z = 1; z < DEPTH - 1; z += 1) {
      builder.set([0, y, z], 'minecraft:stone_bricks');
      builder.set([YARD_WIDTH - 1, y, z], 'minecraft:stone_bricks');
    }
  }
  for (const [x, z] of [
    [1, 1],
    [YARD_WIDTH - 2, 1],
    [1, DEPTH - 2],
    [YARD_WIDTH - 2, DEPTH - 2],
  ] as const) {
    builder.set([x, FLOOR + 1, z], 'minecraft:lantern[hanging=false,waterlogged=false]');
  }
  // Outside the east wall: the gold pad of the free.
  builder.fill([41, FLOOR, 2], [44, FLOOR, 5], 'minecraft:gold_block');
  builder.set([44, FLOOR + 1, 5], 'minecraft:lantern[hanging=false,waterlogged=false]');

  const corner: Pos = [-20, PRISON_FLOOR_Y - FLOOR, -14];
  const lobbyInside: Pos = [20, FLOOR + 1, 4];
  return {
    data: builder.build(),
    corner,
    size: [WIDTH, HEIGHT, DEPTH],
    mines: PIT_X.map((x0) => ({
      box: {
        from: add(corner, [x0, pitBottom + 1, PIT_Z]),
        to: add(corner, [x0 + PRISON_MINE_SIDE - 1, FLOOR, PIT_Z + PRISON_MINE_SIDE - 1]),
      },
      exit: add(corner, [x0 + PRISON_MINE_SIDE / 2, FLOOR + 1, PIT_Z - 3]),
    })),
    sell: { from: add(corner, [16, FLOOR + 1, 23]), to: add(corner, [23, FLOOR + 3, 26]) },
    lobby: add(corner, lobbyInside),
    lobbyInside,
    free: add(corner, [42, FLOOR + 1, 3]),
  };
}
