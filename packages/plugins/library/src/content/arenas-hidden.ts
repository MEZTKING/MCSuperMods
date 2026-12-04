/**
 * The arenas of batch 2's game types Hide and seek and Build battle (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B748), drawn from vanilla blocks named by id as
 * `minecraft:structure_template` data, with the world positions their games name (the lobby, the
 * plots), so a starter and its game agree on every place. Both float high above the spawn, as
 * batch 1's arenas do, so the land under them does not matter, and each fits a world setup's start
 * (at most 48 by 48).
 *
 * - **Hide and seek**: a walled village green of grass, with four cottages, hedges and leafy
 *   bushes, hay and barrels to hide among, and a paved square with a lantern in the middle (the
 *   lobby). The hiders' disguise is oak leaves, so a hider can stand in a hedge.
 * - **Build battle**: a small railed platform of quartz (the lobby) beside the grid of plots; the
 *   plots themselves are built by the game's `plots` mechanic (barrier boxes with grass floors),
 *   not drawn here.
 *
 * Every block is MSM's own arrangement of vanilla blocks; no map of any server is copied.
 *
 * @packageDocumentation
 */
import type { Json } from '@msm/plugin-api';
import { BoxBuilder, type Pos } from './structures';

// ---------------------------------------------------------------------------------------------
// Hide and seek
// ---------------------------------------------------------------------------------------------

/** The height of the village green in the world; players stand one above. */
export const HIDE_GREEN_Y = 100;

/** The village's width and depth (a square), and its height (the floor, walls and roofs). */
const VILLAGE_SIZE: Pos = [40, 9, 40];

/** Oak leaves that never decay, as the hedges and the hiders' disguise are. */
export const HEDGE = 'minecraft:oak_leaves[distance=7,persistent=true,waterlogged=false]';

/** The disguise's block and state, matching the hedges. */
export const HIDE_DISGUISE = Object.freeze({
  block: 'minecraft:oak_leaves',
  state: Object.freeze({ persistent: 'true' }),
});

/** A Hide and seek village: the template's data and the places the game names. */
export interface HideAndSeekArena {
  readonly data: Json;
  readonly size: Pos;
  /** Where the template's corner goes. */
  readonly corner: Pos;
  /** Where players wait and a round starts: the square in the middle. */
  readonly lobby: Pos;
  /** The lobby relative to the corner (the world setup's spawn). */
  readonly lobbyInside: Pos;
  /** How far the village reaches from the middle, each way. */
  readonly reach: number;
  /** The cottages' doorways, in world positions (for the Studio and the round script). */
  readonly doors: readonly Pos[];
  /** The bushes' places, in world positions. */
  readonly bushes: readonly Pos[];
}

/** One cottage: walls of planks on log corners, a doorway, a flat roof, hay and a barrel in it. */
function cottage(builder: BoxBuilder, x0: number, z0: number, door: 'north' | 'south'): Pos {
  const width = 7;
  const floor = 2;
  for (let x = x0; x < x0 + width; x += 1) {
    for (let z = z0; z < z0 + width; z += 1) {
      const edge = x === x0 || x === x0 + width - 1 || z === z0 || z === z0 + width - 1;
      const corner = (x === x0 || x === x0 + width - 1) && (z === z0 || z === z0 + width - 1);
      builder.set([x, 1, z], 'minecraft:spruce_planks');
      for (let y = floor; y < floor + 3; y += 1) {
        if (corner) builder.set([x, y, z], 'minecraft:oak_log[axis=y]');
        else if (edge) builder.set([x, y, z], 'minecraft:oak_planks');
      }
      builder.set([x, floor + 3, z], 'minecraft:dark_oak_planks');
    }
  }
  const middle = x0 + 3;
  const doorZ = door === 'north' ? z0 : z0 + width - 1;
  builder.set([middle, floor, doorZ], 'minecraft:air');
  builder.set([middle, floor + 1, doorZ], 'minecraft:air');
  // Windows: one on each side wall.
  builder.set([x0, floor + 1, z0 + 3], 'minecraft:glass');
  builder.set([x0 + width - 1, floor + 1, z0 + 3], 'minecraft:glass');
  // Inside: hay in a corner, a barrel, a lantern on the floor.
  const back = door === 'north' ? z0 + width - 2 : z0 + 1;
  builder.set([x0 + 1, floor, back], 'minecraft:hay_block[axis=y]');
  builder.set([x0 + 1, floor + 1, back], 'minecraft:hay_block[axis=y]');
  builder.set([x0 + width - 2, floor, back], 'minecraft:barrel[facing=up,open=false]');
  builder.set(
    [x0 + width - 2, floor, z0 + 3],
    'minecraft:lantern[hanging=false,waterlogged=false]',
  );
  return [middle, floor, doorZ];
}

/**
 * The Hide and seek village: a green 40 blocks square on dirt, walled with mossy stone, four
 * cottages in its corners, hedges along its paths, bushes, hay and barrels about, and a paved
 * square with a lantern in the middle.
 */
export function hideAndSeekArena(): HideAndSeekArena {
  const size = VILLAGE_SIZE;
  const [width, , depth] = size;
  const builder = new BoxBuilder(size);
  builder.fill([0, 0, 0], [width - 1, 0, depth - 1], 'minecraft:dirt');
  builder.fill([0, 1, 0], [width - 1, 1, depth - 1], 'minecraft:grass_block[snowy=false]');
  // The wall round the green, two blocks high.
  for (let i = 0; i < width; i += 1) {
    for (const y of [2, 3]) {
      const block = (i + y) % 3 === 0 ? 'minecraft:cobblestone' : 'minecraft:mossy_cobblestone';
      builder.set([i, y, 0], block);
      builder.set([i, y, depth - 1], block);
      builder.set([0, y, i], block);
      builder.set([width - 1, y, i], block);
    }
  }
  // Paths of dirt path from the square to each side, with hedges beside them.
  const half = Math.floor(width / 2);
  for (let i = 1; i < width - 1; i += 1) {
    builder.set([half, 1, i], 'minecraft:dirt_path');
    builder.set([half - 1, 1, i], 'minecraft:dirt_path');
    builder.set([i, 1, half], 'minecraft:dirt_path');
    builder.set([i, 1, half - 1], 'minecraft:dirt_path');
  }
  for (let i = 2; i < width - 2; i += 1) {
    if (Math.abs(i - half) <= 4) continue;
    if (i % 5 === 0) continue;
    builder.set([half - 3, 2, i], HEDGE);
    builder.set([half + 2, 2, i], HEDGE);
    builder.set([i, 2, half - 3], HEDGE);
    builder.set([i, 2, half + 2], HEDGE);
  }
  // The square: cobblestone with a lantern on a post in the middle.
  builder.fill([half - 3, 1, half - 3], [half + 2, 1, half + 2], 'minecraft:cobblestone');
  builder.set(
    [half, 2, half],
    'minecraft:oak_fence[east=false,north=false,south=false,waterlogged=false,west=false]',
  );
  builder.set([half, 3, half], 'minecraft:lantern[hanging=false,waterlogged=false]');
  // Four cottages, one a corner, their doorways facing the middle.
  const doorsInside = [
    cottage(builder, 4, 4, 'south'),
    cottage(builder, width - 11, 4, 'south'),
    cottage(builder, 4, depth - 11, 'north'),
    cottage(builder, width - 11, depth - 11, 'north'),
  ];
  // Bushes, hay and barrels in the open, to hide among.
  const bushesInside: Pos[] = [
    [13, 2, 6],
    [26, 2, 6],
    [6, 2, 14],
    [33, 2, 14],
    [6, 2, 25],
    [33, 2, 25],
    [13, 2, 33],
    [26, 2, 33],
    [14, 2, 14],
    [25, 2, 25],
  ];
  for (const at of bushesInside) {
    builder.set(at, HEDGE);
    builder.set([at[0] + 1, at[1], at[2]], HEDGE);
  }
  for (const at of [
    [15, 2, 25],
    [24, 2, 14],
    [10, 2, 20],
  ] as const) {
    builder.set([...at] as Pos, 'minecraft:hay_block[axis=y]');
  }
  for (const at of [
    [29, 2, 20],
    [20, 2, 10],
    [20, 2, 29],
  ] as const) {
    builder.set([...at] as Pos, 'minecraft:barrel[facing=up,open=false]');
  }
  const corner: Pos = [-half, HIDE_GREEN_Y - 1, -half];
  const toWorld = (at: Pos): Pos => [at[0] + corner[0], at[1] + corner[1], at[2] + corner[2]];
  const lobbyInside: Pos = [half, 2, half + 2];
  return {
    data: builder.build(),
    size,
    corner,
    lobby: toWorld(lobbyInside),
    lobbyInside,
    reach: half,
    doors: doorsInside.map(toWorld),
    bushes: bushesInside.map(toWorld),
  };
}

// ---------------------------------------------------------------------------------------------
// Build battle
// ---------------------------------------------------------------------------------------------

/** The height of the plots' floors and the lobby in the world; players stand one above. */
export const BUILD_FLOOR_Y = 100;

/** The lobby platform's width (a square) and height. */
const LOBBY_SIZE: Pos = [15, 4, 15];

/** The plots of a Build battle: their places, as the `plots` mechanic takes them. */
export interface BuildBattlePlots {
  readonly origin: Pos;
  readonly size: number;
  readonly height: number;
  readonly count: number;
  readonly perRow: number;
  readonly gap: number;
}

/** A Build battle arena: the lobby's template, its places and the plots'. */
export interface BuildBattleArena {
  readonly data: Json;
  readonly size: Pos;
  readonly corner: Pos;
  readonly lobby: Pos;
  readonly lobbyInside: Pos;
  readonly plots: BuildBattlePlots;
}

/**
 * The Build battle arena: a railed platform of quartz with a lantern at each corner (the lobby),
 * and south of it a grid of `count` plots of 16 by 16, four to a row.
 */
export function buildBattleArena(count = 16): BuildBattleArena {
  const size = LOBBY_SIZE;
  const [width, , depth] = size;
  const builder = new BoxBuilder(size);
  builder.fill([0, 0, 0], [width - 1, 0, depth - 1], 'minecraft:smooth_quartz');
  for (let i = 0; i < width; i += 1) {
    for (const y of [1, 2]) {
      builder.set([i, y, 0], 'minecraft:glass');
      builder.set([i, y, depth - 1], 'minecraft:glass');
      builder.set([0, y, i], 'minecraft:glass');
      builder.set([width - 1, y, i], 'minecraft:glass');
    }
  }
  const colours = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'cyan'];
  for (let i = 2; i < width - 2; i += 1) {
    const colour = colours[i % colours.length] as string;
    builder.set([i, 0, 2], `minecraft:${colour}_concrete`);
    builder.set([i, 0, depth - 3], `minecraft:${colour}_concrete`);
  }
  for (const [x, z] of [
    [1, 1],
    [width - 2, 1],
    [1, depth - 2],
    [width - 2, depth - 2],
  ] as const) {
    builder.set([x, 1, z], 'minecraft:quartz_pillar[axis=y]');
    builder.set([x, 2, z], 'minecraft:lantern[hanging=false,waterlogged=false]');
  }
  const half = Math.floor(width / 2);
  const corner: Pos = [-half, BUILD_FLOOR_Y - 1, -half];
  const lobbyInside: Pos = [half, 1, half];
  const plotSize = 16;
  const gap = 3;
  const perRow = 4;
  const pitch = plotSize + 2 + gap;
  const across = perRow * pitch - gap - 2;
  return {
    data: builder.build(),
    size,
    corner,
    lobby: [lobbyInside[0] + corner[0], lobbyInside[1] + corner[1], lobbyInside[2] + corner[2]],
    lobbyInside,
    plots: {
      origin: [-Math.floor(across / 2), BUILD_FLOOR_Y, half + 6],
      size: plotSize,
      height: 24,
      count,
      perRow,
      gap,
    },
  };
}
