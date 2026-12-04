/**
 * The arenas of batch 2's game types Sky battles, Survival games and UHC (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B746), drawn from vanilla blocks named by id as
 * `minecraft:structure_template` data, with the world positions their games name (the start
 * spots, the chests, the lobby), so a starter and its game agree on every place. Both arenas
 * float high above the spawn, as batch 1's do, so the land under them does not matter, and each
 * fits a world setup's start (at most 48 by 48).
 *
 * - **Sky battles**: a middle island with four chests (the lobby) and a ring of four, eight or
 *   twelve small islands round it, one a player. The middle is the world setup's start; each
 *   player island is its own small template, placed again at every round by `start_spots`.
 * - **Survival games**: a round field of grass, a ring of stone pedestals (one a player) and a
 *   centre of chests on a paved circle, with a few chests and low ruins for cover between them.
 * - **UHC** plays in the player's own survival world and has no arena.
 *
 * Every block is MSM's own arrangement of vanilla blocks; no map of any server is copied.
 *
 * @packageDocumentation
 */
import type { Json } from '@msm/plugin-api';
import { BoxBuilder, type Pos } from './structures';

/** A chest facing `facing` in a structure template. */
const chest = (facing: 'north' | 'south' | 'east' | 'west'): string =>
  `minecraft:chest[facing=${facing},type=single,waterlogged=false]`;

/** A size a starter offers: its answer, how many start spots, and its label. */
export interface ArenaSize {
  readonly value: string;
  readonly spots: number;
  readonly label: string;
}

/** The places of a ring of `count` spots `radius` from the middle, the first to the east. */
function ring(count: number, radius: number): [number, number][] {
  return Array.from({ length: count }, (_unused, k) => {
    const angle = (2 * Math.PI * k) / count;
    return [Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)];
  });
}

/** The way a chest at `dx`, `dz` from a middle faces: towards the middle. */
function facingIn(dx: number, dz: number): 'north' | 'south' | 'east' | 'west' {
  if (Math.abs(dx) >= Math.abs(dz)) return dx > 0 ? 'west' : 'east';
  return dz > 0 ? 'north' : 'south';
}

// ---------------------------------------------------------------------------------------------
// Sky battles
// ---------------------------------------------------------------------------------------------

/** The Sky battles sizes: how many player islands round the middle. */
export const SKY_BATTLES_SIZES: readonly ArenaSize[] = Object.freeze([
  { value: 'small', spots: 4, label: 'Small (4 islands)' },
  { value: 'medium', spots: 8, label: 'Medium (8 islands)' },
  { value: 'large', spots: 12, label: 'Large (12 islands)' },
]);

/** The height of the islands' tops in the world; players stand one above. */
export const SKY_TOP_Y = 100;

/** How far each player island's middle is from the middle island's, by the number of islands. */
const SKY_RADIUS: Readonly<Record<number, number>> = Object.freeze({ 4: 14, 8: 16, 12: 19 });

/** Half the middle template's width: it spans this far each way, so it is 11 blocks across. */
const MIDDLE_HALF = 5;

/** The player island's template: five by five, three layers, and four layers of air above. */
const ISLAND_SIZE: Pos = [5, 7, 5];

/** One player island of a Sky battles arena, in world positions. */
export interface SkyIsland {
  /** Where the player starts: the middle of the island's top, one block up. */
  readonly spot: Pos;
  /** Where the island template's corner goes. */
  readonly corner: Pos;
  /** The island's chest. */
  readonly chest: Pos;
}

/** A Sky battles arena: the templates' data and the places the game names. */
export interface SkyBattlesArena {
  /** The middle island's `minecraft:structure_template` data (the world setup's start). */
  readonly middle: Json;
  readonly middleCorner: Pos;
  readonly middleSize: Pos;
  /** The player island's `minecraft:structure_template` data, one template for every island. */
  readonly island: Json;
  readonly islandSize: Pos;
  readonly islands: readonly SkyIsland[];
  /** The middle island's chests. */
  readonly middleChests: readonly Pos[];
  /** Where players wait: the middle island. */
  readonly lobby: Pos;
  /** The lobby relative to the middle's corner (the world setup's spawn). */
  readonly lobbyInside: Pos;
  /** A player below this height has fallen off the islands. */
  readonly fallOutBelow: number;
  /** The box cleared between rounds: every island and the air above them (one `fill`). */
  readonly clearFrom: Pos;
  readonly clearTo: Pos;
  /** How far the islands reach from the middle, each way. */
  readonly reach: number;
}

/**
 * The middle island: eleven blocks across at its top of grass, tapering down in dirt and stone,
 * with a chest at each of its four corners facing in and a lantern on a post by each chest.
 */
function middleIsland(): { data: Json; size: Pos; chests: Pos[]; lobbyInside: Pos } {
  const width = MIDDLE_HALF * 2 + 1;
  const size: Pos = [width, 5, width];
  const builder = new BoxBuilder(size);
  const layers = [
    { reach: 2, block: 'minecraft:stone' },
    { reach: 4, block: 'minecraft:dirt' },
    { reach: 5, block: 'minecraft:grass_block[snowy=false]' },
  ];
  layers.forEach((layer, y) => {
    for (let dx = -layer.reach; dx <= layer.reach; dx += 1) {
      for (let dz = -layer.reach; dz <= layer.reach; dz += 1) {
        // Round the top's corners off.
        if (Math.abs(dx) === layer.reach && Math.abs(dz) === layer.reach && layer.reach > 2)
          continue;
        builder.set([dx + MIDDLE_HALF, y, dz + MIDDLE_HALF], layer.block);
      }
    }
  });
  const top = layers.length - 1;
  const chests: Pos[] = [];
  for (const [dx, dz] of [
    [3, 3],
    [-3, 3],
    [-3, -3],
    [3, -3],
  ] as const) {
    builder.set([dx + MIDDLE_HALF, top + 1, dz + MIDDLE_HALF], chest(facingIn(dx, 0)));
    builder.set(
      [dx + MIDDLE_HALF, top + 1, dz - Math.sign(dz) + MIDDLE_HALF],
      'minecraft:oak_fence[east=false,north=false,south=false,waterlogged=false,west=false]',
    );
    builder.set(
      [dx + MIDDLE_HALF, top + 2, dz - Math.sign(dz) + MIDDLE_HALF],
      'minecraft:lantern[hanging=false,waterlogged=false]',
    );
    chests.push([dx, SKY_TOP_Y + 1, dz]);
  }
  return { data: builder.build(), size, chests, lobbyInside: [MIDDLE_HALF, top + 1, MIDDLE_HALF] };
}

/**
 * A player island: a cross of stone under three by three of dirt under five by five of grass with
 * its corners cut, a chest on one side of the top, and four layers of air above, so placing it
 * again clears what was built on it.
 */
function playerIsland(): { data: Json; chest: Pos } {
  const builder = new BoxBuilder(ISLAND_SIZE);
  builder.set([2, 0, 2], 'minecraft:stone');
  for (const [x, z] of [
    [1, 2],
    [3, 2],
    [2, 1],
    [2, 3],
  ] as const) {
    builder.set([x, 0, z], 'minecraft:cobblestone');
  }
  builder.fill([1, 1, 1], [3, 1, 3], 'minecraft:dirt');
  for (let x = 0; x < 5; x += 1) {
    for (let z = 0; z < 5; z += 1) {
      const corner = (x === 0 || x === 4) && (z === 0 || z === 4);
      if (!corner) builder.set([x, 2, z], 'minecraft:grass_block[snowy=false]');
      for (let y = 3; y < ISLAND_SIZE[1]; y += 1) builder.set([x, y, z], 'minecraft:air');
    }
  }
  const at: Pos = [2, 3, 0];
  builder.set(at, chest('south'));
  return { data: builder.build(), chest: at };
}

/**
 * The Sky battles arena for `count` player islands (four, eight or twelve): the middle island at
 * the spawn and the player islands evenly round it, 14 to 19 blocks out, the first to the east.
 */
export function skyBattlesArena(count: number): SkyBattlesArena {
  const radius = SKY_RADIUS[count] ?? 16;
  const middle = middleIsland();
  const island = playerIsland();
  const topIn = 2;
  const middleCorner: Pos = [-MIDDLE_HALF, SKY_TOP_Y - topIn, -MIDDLE_HALF];
  const islands = ring(count, radius).map(([cx, cz]): SkyIsland => {
    const corner: Pos = [cx - 2, SKY_TOP_Y - topIn, cz - 2];
    return {
      spot: [cx, SKY_TOP_Y + 1, cz],
      corner,
      chest: [
        corner[0] + island.chest[0],
        corner[1] + island.chest[1],
        corner[2] + island.chest[2],
      ],
    };
  });
  const reach = radius + 3;
  return {
    middle: middle.data,
    middleCorner,
    middleSize: middle.size,
    island: island.data,
    islandSize: [...ISLAND_SIZE],
    islands,
    middleChests: middle.chests,
    lobby: [0, SKY_TOP_Y + 1, 0],
    lobbyInside: middle.lobbyInside,
    fallOutBelow: SKY_TOP_Y - 20,
    clearFrom: [-reach, SKY_TOP_Y - topIn, -reach],
    clearTo: [reach, SKY_TOP_Y + 8, reach],
    reach,
  };
}

// ---------------------------------------------------------------------------------------------
// Survival games
// ---------------------------------------------------------------------------------------------

/** The Survival games sizes: how many start spots round the centre. */
export const SURVIVAL_GAMES_SIZES: readonly ArenaSize[] = Object.freeze([
  { value: 'small', spots: 8, label: 'Small (8 players)' },
  { value: 'medium', spots: 16, label: 'Medium (16 players)' },
  { value: 'large', spots: 24, label: 'Large (24 players)' },
]);

/** The height of the field in the world; players stand one above. */
export const FIELD_Y = 100;

/** Half the field's template: 47 blocks across. */
const FIELD_HALF = 23;

/** How far the field reaches from the middle (a disc). */
const FIELD_RADIUS = 22;

/** How far the start spots are from the middle. */
const SPOT_RADIUS = 12;

/** How far the centre's chests are from the middle. */
const CENTRE_CHEST_RADIUS = 3;

/** How far the outer chests are from the middle. */
const OUTER_CHEST_RADIUS = 18;

/** How tall the field's template is: three layers of ground, and air above for the ruins. */
const FIELD_HEIGHT = 6;

/** A Survival games arena: the template's data and the places the game names. */
export interface SurvivalGamesArena {
  readonly data: Json;
  readonly corner: Pos;
  readonly size: Pos;
  /** The start spots, on their pedestals, in order round the ring. */
  readonly spots: readonly Pos[];
  /** The centre's chests. */
  readonly centreChests: readonly Pos[];
  /** The chests out in the field. */
  readonly outerChests: readonly Pos[];
  /** Where players wait: the middle of the centre. */
  readonly lobby: Pos;
  /** The lobby relative to the corner (the world setup's spawn). */
  readonly lobbyInside: Pos;
  /** The box cleared and built again between rounds (at most 32,768 blocks, one `fill`). */
  readonly clearFrom: Pos;
  readonly clearTo: Pos;
  /** How far the field reaches from the middle, each way. */
  readonly reach: number;
}

/**
 * The Survival games arena for `count` start spots (8, 16 or 24): a disc of grass 45 blocks
 * across on dirt and stone, a paved circle in the middle with eight chests facing out round a
 * lantern, the start spots on polished andesite pedestals in a ring twelve blocks out, and four
 * chests out in the field, each by a low ruin of mossy cobblestone to hide behind.
 */
export function survivalGamesArena(count: number): SurvivalGamesArena {
  const width = FIELD_HALF * 2 + 1;
  const size: Pos = [width, FIELD_HEIGHT, width];
  const builder = new BoxBuilder(size);
  const top = 2;
  const inside = (dx: number, y: number, dz: number): Pos => [dx + FIELD_HALF, y, dz + FIELD_HALF];
  const corner: Pos = [-FIELD_HALF, FIELD_Y - top, -FIELD_HALF];
  const world = (dx: number, dz: number): Pos => [dx, FIELD_Y + 1, dz];
  for (let dx = -FIELD_HALF; dx <= FIELD_HALF; dx += 1) {
    for (let dz = -FIELD_HALF; dz <= FIELD_HALF; dz += 1) {
      const distance = Math.hypot(dx, dz);
      if (distance > FIELD_RADIUS + 0.5) continue;
      builder.set(inside(dx, 0, dz), 'minecraft:stone');
      builder.set(inside(dx, 1, dz), 'minecraft:dirt');
      const paved = distance <= CENTRE_CHEST_RADIUS + 1.5;
      builder.set(
        inside(dx, top, dz),
        paved ? 'minecraft:stone_bricks' : 'minecraft:grass_block[snowy=false]',
      );
      for (let y = top + 1; y < FIELD_HEIGHT; y += 1)
        builder.set(inside(dx, y, dz), 'minecraft:air');
    }
  }
  // The centre: eight chests facing out round a lantern on a post.
  const centreChests = ring(8, CENTRE_CHEST_RADIUS).map(([dx, dz]) => {
    const facing = facingIn(-dx, -dz);
    builder.set(inside(dx, top + 1, dz), chest(facing));
    return world(dx, dz);
  });
  builder.set(
    inside(0, top + 1, 0),
    'minecraft:oak_fence[east=false,north=false,south=false,waterlogged=false,west=false]',
  );
  builder.set(inside(0, top + 2, 0), 'minecraft:lantern[hanging=false,waterlogged=false]');
  // The start spots, each on a pedestal.
  const spots = ring(count, SPOT_RADIUS).map(([dx, dz]) => {
    builder.set(inside(dx, top, dz), 'minecraft:polished_andesite');
    return world(dx, dz);
  });
  // Four chests out in the field between the spots' ring and the edge, each with a low ruin
  // on its outer side.
  const outerChests = ring(4, OUTER_CHEST_RADIUS)
    .map(([dx, dz]) => {
      // Turned by half a quarter, so they sit between the spots.
      const angle = Math.atan2(dz, dx) + Math.PI / 4;
      return [
        Math.round(Math.cos(angle) * OUTER_CHEST_RADIUS),
        Math.round(Math.sin(angle) * OUTER_CHEST_RADIUS),
      ] as const;
    })
    .map(([dx, dz]) => {
      builder.set(inside(dx, top + 1, dz), chest(facingIn(dx, dz)));
      const ox = Math.sign(dx);
      const oz = Math.sign(dz);
      for (const [rx, rz, height] of [
        [ox, 0, 2],
        [ox, oz, 1],
        [0, oz, 2],
      ] as const) {
        for (let y = 1; y <= height; y += 1) {
          builder.set(inside(dx + rx, top + y, dz + rz), 'minecraft:mossy_cobblestone');
        }
      }
      return world(dx, dz);
    });
  const lobbyInside: Pos = [FIELD_HALF, top + 1, FIELD_HALF + 1];
  return {
    data: builder.build(),
    corner,
    size,
    spots,
    centreChests,
    outerChests,
    lobby: [0, FIELD_Y + 1, 1],
    lobbyInside,
    clearFrom: [-FIELD_HALF, FIELD_Y - top, -FIELD_HALF],
    clearTo: [FIELD_HALF, FIELD_Y - top + FIELD_HEIGHT + 6, FIELD_HALF],
    reach: FIELD_HALF,
  };
}

// ---------------------------------------------------------------------------------------------
// The chests' loot
// ---------------------------------------------------------------------------------------------

/** One prize of a chest: an item, how likely it is, and how many (one, or from `min` to `max`). */
export interface Prize {
  readonly item: string;
  readonly weight: number;
  readonly min?: number;
  readonly max?: number;
}

/** A pool of `rolls` (from `min` to `max`) prizes. */
export interface PrizePool {
  readonly rolls: readonly [number, number];
  readonly prizes: readonly Prize[];
}

/** A chest loot table of `pools`, in the format the library's other chests use. */
export function chestLoot(pools: readonly PrizePool[]): Json {
  return {
    type: 'minecraft:chest',
    pools: pools.map((pool) => ({
      rolls:
        pool.rolls[0] === pool.rolls[1]
          ? pool.rolls[0]
          : { type: 'minecraft:uniform', min: pool.rolls[0], max: pool.rolls[1] },
      entries: pool.prizes.map((prize) => {
        const min = prize.min ?? 1;
        const max = prize.max ?? min;
        return {
          type: 'minecraft:item',
          name: prize.item,
          weight: prize.weight,
          ...(max === 1
            ? {}
            : {
                modifier: {
                  type: 'minecraft:set_count',
                  count: min === max ? min : { type: 'minecraft:uniform', min, max },
                },
              }),
        };
      }),
    })),
  };
}

/** A player island's or a field chest's loot: blocks to build with, a weapon, armour and food. */
export const PLAIN_CHEST: readonly PrizePool[] = Object.freeze([
  {
    rolls: [1, 2],
    prizes: [
      { item: 'minecraft:cobblestone', weight: 4, min: 12, max: 24 },
      { item: 'minecraft:oak_planks', weight: 3, min: 8, max: 16 },
    ],
  },
  {
    rolls: [1, 1],
    prizes: [
      { item: 'minecraft:stone_sword', weight: 4 },
      { item: 'minecraft:iron_sword', weight: 1 },
      { item: 'minecraft:stone_axe', weight: 2 },
      { item: 'minecraft:bow', weight: 1 },
    ],
  },
  {
    rolls: [1, 2],
    prizes: [
      { item: 'minecraft:leather_helmet', weight: 3 },
      { item: 'minecraft:chainmail_chestplate', weight: 2 },
      { item: 'minecraft:iron_leggings', weight: 1 },
      { item: 'minecraft:leather_boots', weight: 3 },
    ],
  },
  {
    rolls: [1, 2],
    prizes: [
      { item: 'minecraft:cooked_beef', weight: 3, min: 2, max: 5 },
      { item: 'minecraft:bread', weight: 3, min: 2, max: 4 },
      { item: 'minecraft:snowball', weight: 2, min: 4, max: 8 },
      { item: 'minecraft:arrow', weight: 2, min: 4, max: 10 },
    ],
  },
]);

/** The middle's loot: better weapons and armour, pearls and golden apples. */
export const RICH_CHEST: readonly PrizePool[] = Object.freeze([
  {
    rolls: [1, 2],
    prizes: [
      { item: 'minecraft:iron_sword', weight: 4 },
      { item: 'minecraft:diamond_sword', weight: 1 },
      { item: 'minecraft:bow', weight: 2 },
      { item: 'minecraft:arrow', weight: 3, min: 8, max: 16 },
    ],
  },
  {
    rolls: [1, 2],
    prizes: [
      { item: 'minecraft:iron_helmet', weight: 3 },
      { item: 'minecraft:iron_chestplate', weight: 2 },
      { item: 'minecraft:diamond_chestplate', weight: 1 },
      { item: 'minecraft:iron_boots', weight: 3 },
    ],
  },
  {
    rolls: [1, 2],
    prizes: [
      { item: 'minecraft:golden_apple', weight: 2 },
      { item: 'minecraft:ender_pearl', weight: 2, min: 1, max: 2 },
      { item: 'minecraft:cooked_porkchop', weight: 3, min: 3, max: 6 },
      { item: 'minecraft:cobblestone', weight: 3, min: 16, max: 32 },
    ],
  },
]);
