/**
 * The arena of batch 3's game type Duels (ADR 0132; plan `docs/PLAN-game-studio.md` section 6c,
 * B885): a small walled pit for one on one, with a balcony at its north end where players wait and
 * watch, drawn from vanilla blocks named by id as `minecraft:structure_template` data with the
 * world positions its game names (the two start spots, the balcony), as `arenas.ts` does batch
 * 1's. It floats high above the spawn, as the other arenas do, so the land under it does not
 * matter, and fits a world setup's start (at most 48 by 48). Every block of the box is set, air
 * included, so placing the template again before a round puts the arena back as it was made:
 * blocks placed or broken in a round are gone, and arrows stuck in it with them.
 *
 * Every block is MSM's own arrangement of vanilla blocks; no map of any server is copied.
 *
 * @packageDocumentation
 */
import type { Json } from '@msm/plugin-api';
import { BoxBuilder, type Pos } from './structures';

/** The height of the pit's floor in the world; players stand one above. */
export const DUEL_FLOOR_Y = 100;

/** The template's size: 17 across, 7 high, 21 from the balcony's back wall to the pit's far one. */
export const DUEL_SIZE: Pos = [17, 7, 21];

/** The balcony's depth (z 0 to 3) and its floor's height in the template. */
const BALCONY_DEPTH = 4;
const BALCONY_FLOOR = 3;
/** The walls' height above the floor. */
const WALL_TOP = 3;

const FLOOR = 'minecraft:polished_andesite';
const EDGE = 'minecraft:chiseled_stone_bricks';
const WALL = 'minecraft:stone_bricks';
const BALCONY = 'minecraft:spruce_planks';
const RAIL = 'minecraft:glass';
const LANTERN = 'minecraft:lantern[hanging=false,waterlogged=false]';

/** The Duels arena: its template's data and the places its game names. */
export interface DuelArena {
  /** The arena's `minecraft:structure_template` data (the world setup's start). */
  readonly data: Json;
  readonly size: Pos;
  /** Where the template's corner goes in the world. */
  readonly corner: Pos;
  /** The two start spots in the pit, facing each other along its length. */
  readonly spots: readonly [Pos, Pos];
  /** Where players wait between matches: the balcony. */
  readonly balcony: Pos;
  /** The balcony relative to the corner (the world setup's spawn). */
  readonly balconyInside: Pos;
  /** The box the arena fills, in the world (items and arrows in it are cleared at each round). */
  readonly from: Pos;
  readonly to: Pos;
}

/**
 * Draws the arena: a floor of polished andesite edged with chiseled stone bricks, stone brick
 * walls three high with a lantern on each corner, and at the north end a spruce balcony level with
 * the walls' top behind a wall of glass two high, so players waiting there watch the round below.
 */
function drawArena(): { data: Json; balconyInside: Pos; spots: [Pos, Pos] } {
  const [sx, sy, sz] = DUEL_SIZE;
  const builder = new BoxBuilder(DUEL_SIZE);
  // Air everywhere first, so placing it again clears what a round left.
  builder.fill([0, 0, 0], [sx - 1, sy - 1, sz - 1], 'minecraft:air');
  // The pit's floor, edged.
  for (let x = 0; x < sx; x += 1) {
    for (let z = BALCONY_DEPTH; z < sz; z += 1) {
      const edge = x === 1 || x === sx - 2 || z === BALCONY_DEPTH + 1 || z === sz - 2;
      builder.set([x, 0, z], edge ? EDGE : FLOOR);
    }
  }
  // The pit's walls: east, west and south, and the balcony's front under its rail.
  for (let y = 1; y <= WALL_TOP; y += 1) {
    for (let z = BALCONY_DEPTH; z < sz; z += 1) {
      builder.set([0, y, z], WALL);
      builder.set([sx - 1, y, z], WALL);
    }
    for (let x = 0; x < sx; x += 1) {
      builder.set([x, y, sz - 1], WALL);
      builder.set([x, y, BALCONY_DEPTH], WALL);
    }
  }
  // The balcony: solid under its planks, walled behind and at the sides, a glass rail in front.
  builder.fill([0, 0, 0], [sx - 1, BALCONY_FLOOR - 1, BALCONY_DEPTH - 1], WALL);
  builder.fill([1, BALCONY_FLOOR, 0], [sx - 2, BALCONY_FLOOR, BALCONY_DEPTH - 1], BALCONY);
  for (let y = BALCONY_FLOOR; y <= BALCONY_FLOOR + 1; y += 1) {
    for (let z = 0; z < BALCONY_DEPTH; z += 1) {
      builder.set([0, y, z], WALL);
      builder.set([sx - 1, y, z], WALL);
    }
    for (let x = 0; x < sx; x += 1) builder.set([x, y, 0], WALL);
  }
  for (let x = 1; x < sx - 1; x += 1) {
    builder.set([x, BALCONY_FLOOR + 1, BALCONY_DEPTH], RAIL);
    builder.set([x, BALCONY_FLOOR + 2, BALCONY_DEPTH], RAIL);
  }
  // Lanterns on the pit's corners and the balcony's.
  for (const pos of [
    [0, WALL_TOP + 1, sz - 1],
    [sx - 1, WALL_TOP + 1, sz - 1],
    [0, BALCONY_FLOOR + 2, 0],
    [sx - 1, BALCONY_FLOOR + 2, 0],
  ] as const) {
    builder.set([...pos], LANTERN);
  }
  const middle = Math.floor(sx / 2);
  return {
    data: builder.build(),
    balconyInside: [middle, BALCONY_FLOOR + 1, 2],
    spots: [
      [middle, 1, BALCONY_DEPTH + 4],
      [middle, 1, sz - 5],
    ],
  };
}

/** The Duels arena, its pit centred on the spawn's column, high above it. */
export function duelArena(): DuelArena {
  const drawn = drawArena();
  const [sx, sy, sz] = DUEL_SIZE;
  const corner: Pos = [-Math.floor(sx / 2), DUEL_FLOOR_Y, -Math.floor(sz / 2)];
  const world = (inside: Pos): Pos => [
    corner[0] + inside[0],
    corner[1] + inside[1],
    corner[2] + inside[2],
  ];
  return {
    data: drawn.data,
    size: [...DUEL_SIZE],
    corner,
    spots: [world(drawn.spots[0]), world(drawn.spots[1])],
    balcony: world(drawn.balconyInside),
    balconyInside: drawn.balconyInside,
    from: corner,
    to: world([sx - 1, sy - 1, sz - 1]),
  };
}
