/**
 * The arenas of the Game and map Studio's game types (ADR 0132; plan `docs/PLAN-game-studio.md`
 * B733), drawn here from vanilla blocks named by id as `minecraft:structure_template` data, with
 * the world positions the game names (the floor's box, the beds, the spawns, the generators and
 * the shops), so a starter and its game agree on every place. Both arenas float high above the
 * spawn (as the Arena game's does), so the land under them does not matter.
 *
 * - **Spleef**: a square snow floor over a pit with water at the bottom, walls two blocks above
 *   the floor, and a waiting balcony on the north side where the lobby is.
 * - **Bed Wars-style**: two to four team islands round a middle island, each with its team's bed,
 *   an iron and a gold block under the generators and a place for the team's trader; the middle
 *   has diamond and emerald blocks under its generators and is the lobby.
 *
 * Every block is MSM's own arrangement of vanilla blocks; no map of any server is copied.
 *
 * @packageDocumentation
 */
import type { Json } from '@msm/plugin-api';
import { BoxBuilder, type Pos } from './structures';

// ---------------------------------------------------------------------------------------------
// Spleef
// ---------------------------------------------------------------------------------------------

/** The Spleef floor sizes: the side of the square floor. */
export const SPLEEF_SIZES: readonly { value: string; side: number; label: string }[] =
  Object.freeze([
    { value: 'small', side: 16, label: 'Small (16 by 16)' },
    { value: 'medium', side: 24, label: 'Medium (24 by 24)' },
    { value: 'large', side: 32, label: 'Large (32 by 32)' },
  ]);

/** The height of the Spleef floor in the world. */
export const SPLEEF_FLOOR_Y = 100;

/** The floor's height inside the arena template (the pit and its water below it). */
const SPLEEF_FLOOR_IN = 5;

/** How deep the waiting balcony is, north of the pit. */
const BALCONY = 4;

/** A Spleef arena: the template's data and the places the game names, in world positions. */
export interface SpleefArena {
  /** The `minecraft:structure_template` data. */
  readonly data: Json;
  /** Where the template's corner goes. */
  readonly corner: Pos;
  /** The template's size. */
  readonly size: Pos;
  /** The floor's two corners (one block thick). */
  readonly floorFrom: Pos;
  readonly floorTo: Pos;
  /** The middle of the floor, `[x, z]`, for spreading players over it. */
  readonly floorMiddle: readonly [number, number];
  /** How far from the middle a player may be put on the floor. */
  readonly spreadRange: number;
  /** Where players wait: on the balcony, looking over the floor. */
  readonly lobby: Pos;
  /** The lobby relative to the corner (the world spawn of the world setup). */
  readonly lobbyInside: Pos;
  /** A player below this height has fallen through the floor. */
  readonly fallOutBelow: number;
}

/**
 * The Spleef arena for a floor `side` blocks across: stone brick walls round a pit, water at the
 * bottom of the pit, the snow floor three blocks above the water and two below the wall tops,
 * air between them (placing it clears the pit), a stone brick balcony four blocks deep on the
 * north side level with the wall tops, and a lantern on each of its outer corners.
 */
export function spleefArena(side: number): SpleefArena {
  const width = side + 2;
  const depth = side + 2 + BALCONY;
  const height = SPLEEF_FLOOR_IN + 4;
  const floor = SPLEEF_FLOOR_IN;
  const top = floor + 2;
  const builder = new BoxBuilder([width, height, depth]);
  const pitZ0 = BALCONY;
  const pitZ1 = depth - 1;
  // The pit: a stone brick bottom, water on it, walls round it up to two above the floor.
  builder.fill([0, 0, pitZ0], [width - 1, 0, pitZ1], 'minecraft:stone_bricks');
  for (let y = 1; y <= top; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let z = pitZ0; z <= pitZ1; z += 1) {
        const wall = x === 0 || x === width - 1 || z === pitZ0 || z === pitZ1;
        if (wall) {
          builder.set(
            [x, y, z],
            y === top ? 'minecraft:chiseled_stone_bricks' : 'minecraft:stone_bricks',
          );
        } else if (y === 1) {
          builder.set([x, y, z], 'minecraft:water[level=0]');
        } else if (y < floor) {
          builder.set([x, y, z], 'minecraft:air');
        } else if (y === floor) {
          builder.set([x, y, z], 'minecraft:snow_block');
        }
      }
    }
  }
  // The balcony, level with the wall tops, and its lanterns.
  builder.fill([0, top, 0], [width - 1, top, pitZ0 - 1], 'minecraft:polished_andesite');
  for (const x of [0, width - 1]) {
    builder.set([x, top + 1, 0], 'minecraft:lantern[hanging=false,waterlogged=false]');
  }
  const corner: Pos = [-(side / 2) - 1, SPLEEF_FLOOR_Y - floor, -(side / 2) - 1 - BALCONY];
  const floorFrom: Pos = [corner[0] + 1, SPLEEF_FLOOR_Y, corner[2] + pitZ0 + 1];
  const floorTo: Pos = [corner[0] + side, SPLEEF_FLOOR_Y, corner[2] + pitZ0 + side];
  const lobbyInside: Pos = [1 + side / 2, top + 1, 1];
  return {
    data: builder.build(),
    corner,
    size: [width, height, depth],
    floorFrom,
    floorTo,
    floorMiddle: [floorFrom[0] + side / 2, floorFrom[2] + side / 2],
    spreadRange: side / 2 - 2,
    lobby: [corner[0] + lobbyInside[0], corner[1] + lobbyInside[1], corner[2] + lobbyInside[2]],
    lobbyInside,
    fallOutBelow: SPLEEF_FLOOR_Y - 2,
  };
}

// ---------------------------------------------------------------------------------------------
// Bed Wars-style
// ---------------------------------------------------------------------------------------------

/** One team of a Bed Wars-style arena, in the order the islands are placed. */
export interface ArenaTeam {
  /** The team's id path word (`red`). */
  readonly word: string;
  /** The team's name, as players see it. */
  readonly name: string;
  /** The team's chat colour, also the colour of its bed and island (a dye colour). */
  readonly colour: string;
}

/** The four teams: the first two face each other across the middle, then the other two. */
export const ARENA_TEAM_COLOURS: readonly ArenaTeam[] = Object.freeze([
  { word: 'red', name: 'Red', colour: 'red' },
  { word: 'blue', name: 'Blue', colour: 'blue' },
  { word: 'green', name: 'Green', colour: 'green' },
  { word: 'yellow', name: 'Yellow', colour: 'yellow' },
]);

/** The height of the islands' tops in the world; players stand one above. */
export const ISLANDS_TOP_Y = 100;

/** How far each team island's middle is from the middle island's. */
const ISLAND_DISTANCE = 19;

/**
 * Half the arena's width: the template spans this far each way from the middle, so it is 47
 * blocks across (a world setup's start is at most 48 by 48).
 */
const ARENA_HALF = 23;

/**
 * The islands' layers, bottom first: how far each reaches from an island's middle and its block
 * (the top's is the island's own).
 */
const ISLAND_LAYERS: readonly { reach: number; block: string }[] = [
  { reach: 1, block: 'minecraft:stone' },
  { reach: 2, block: 'minecraft:cobblestone' },
  { reach: 3, block: '' },
];

/** One team's base in the arena, in world positions. */
export interface ArenaBase {
  readonly team: ArenaTeam;
  /** The foot of the bed. */
  readonly bed: Pos;
  /** Where the team's players start and come back. */
  readonly spawn: Pos;
  /** Where the iron and the gold drop. */
  readonly iron: Pos;
  readonly gold: Pos;
  /** Where the team's trader stands. */
  readonly shop: Pos;
}

/** A Bed Wars-style arena: the template's data and the places the game names. */
export interface IslandsArena {
  readonly data: Json;
  readonly corner: Pos;
  readonly size: Pos;
  readonly bases: readonly ArenaBase[];
  /** Where the diamonds and the emeralds drop on the middle island. */
  readonly diamonds: readonly Pos[];
  readonly emeralds: readonly Pos[];
  /** Where players wait: the middle island. */
  readonly lobby: Pos;
  /** The lobby relative to the corner (the world spawn of the world setup). */
  readonly lobbyInside: Pos;
  /** A player below this height has fallen off the islands. */
  readonly fallOutBelow: number;
  /** The box cleared and built again between rounds (at most 32,768 blocks, one `fill`). */
  readonly clearFrom: Pos;
  readonly clearTo: Pos;
}

/** The outward direction of each island in order, and the bed's facing that way. */
const DIRECTIONS: readonly { dx: number; dz: number; facing: string }[] = [
  { dx: 1, dz: 0, facing: 'east' },
  { dx: -1, dz: 0, facing: 'west' },
  { dx: 0, dz: 1, facing: 'south' },
  { dx: 0, dz: -1, facing: 'north' },
];

/**
 * The Bed Wars-style arena for `teams` (two to four, in {@link ARENA_TEAM_COLOURS}' order): a
 * middle island of nine by nine and a team island of seven by seven nineteen blocks out on each
 * side used, each tapering down in stone and cobblestone under a top of the team's concrete. On
 * each team island: the team's bed at the back (its head outward), an iron block and a gold block
 * set into the top on either side for the generators, and a spot at the front for the trader. On
 * the middle: two diamond blocks and an emerald block for its generators. The gaps between the
 * islands are for players to bridge with blocks they buy.
 */
export function islandsArena(teams: readonly ArenaTeam[]): IslandsArena {
  // The layers and a layer above them for the beds.
  const size: Pos = [ARENA_HALF * 2 + 1, ISLAND_LAYERS.length + 1, ARENA_HALF * 2 + 1];
  const builder = new BoxBuilder(size);
  const top = ISLAND_LAYERS.length - 1;
  const baseY = ISLANDS_TOP_Y - top;
  const corner: Pos = [-ARENA_HALF, baseY, -ARENA_HALF];
  const inside = (x: number, z: number): [number, number] => [x + ARENA_HALF, z + ARENA_HALF];
  /** One island centred on world `x`, `z`, its top of `topBlock`, `grow` more each way. */
  const island = (cx: number, cz: number, topBlock: string, grow: number): void => {
    ISLAND_LAYERS.forEach((layer, y) => {
      const reach = layer.reach + grow;
      const block = y === top ? topBlock : layer.block;
      for (let dx = -reach; dx <= reach; dx += 1) {
        for (let dz = -reach; dz <= reach; dz += 1) {
          const [x, z] = inside(cx + dx, cz + dz);
          builder.set([x, y, z], block);
        }
      }
    });
  };
  const setTop = (x: number, z: number, block: string): void => {
    const [ix, iz] = inside(x, z);
    builder.set([ix, top, iz], block);
  };
  const setAbove = (x: number, z: number, block: string): void => {
    const [ix, iz] = inside(x, z);
    builder.set([ix, top + 1, iz], block);
  };
  const stand = ISLANDS_TOP_Y + 1;

  // The middle island: smooth stone, two diamond blocks and an emerald block.
  island(0, 0, 'minecraft:smooth_stone', 1);
  const diamonds: Pos[] = [
    [3, stand, 3],
    [-3, stand, -3],
  ];
  const emeralds: Pos[] = [[3, stand, -3]];
  for (const [x, , z] of diamonds) setTop(x, z, 'minecraft:diamond_block');
  for (const [x, , z] of emeralds) setTop(x, z, 'minecraft:emerald_block');

  const bases = teams.map((team, j): ArenaBase => {
    const { dx, dz, facing } = DIRECTIONS[j] as (typeof DIRECTIONS)[number];
    // The perpendicular: to the island's left as you look outward.
    const px = -dz;
    const pz = dx;
    const cx = dx * ISLAND_DISTANCE;
    const cz = dz * ISLAND_DISTANCE;
    island(cx, cz, `minecraft:${team.colour}_concrete`, 0);
    const foot: Pos = [cx + dx, stand, cz + dz];
    const head: [number, number] = [cx + 2 * dx, cz + 2 * dz];
    setAbove(
      foot[0],
      foot[2],
      `minecraft:${team.colour}_bed[facing=${facing},occupied=false,part=foot]`,
    );
    setAbove(
      head[0],
      head[1],
      `minecraft:${team.colour}_bed[facing=${facing},occupied=false,part=head]`,
    );
    const iron: Pos = [cx + 2 * px, stand, cz + 2 * pz];
    const gold: Pos = [cx - 2 * px, stand, cz - 2 * pz];
    setTop(iron[0], iron[2], 'minecraft:iron_block');
    setTop(gold[0], gold[2], 'minecraft:gold_block');
    return {
      team,
      bed: foot,
      spawn: [cx - dx, stand, cz - dz],
      iron,
      gold,
      shop: [cx - 2 * dx + 2 * px, stand, cz - 2 * dz + 2 * pz],
    };
  });

  const lobbyInside: Pos = [ARENA_HALF, top + 1, ARENA_HALF];
  return {
    data: builder.build(),
    corner,
    size,
    bases,
    diamonds,
    emeralds,
    lobby: [0, stand, 0],
    lobbyInside,
    fallOutBelow: ISLANDS_TOP_Y - 20,
    clearFrom: [-ARENA_HALF, baseY, -ARENA_HALF],
    clearTo: [ARENA_HALF, baseY + 11, ARENA_HALF],
  };
}
