/**
 * The arenas of batch 3's game types Capture the flag and King of the hill (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B884), drawn from vanilla blocks named by id as
 * `minecraft:structure_template` data with the world positions their games name (the flags, the
 * bases, the hill, the spawns, the lobby), so a starter and its game agree on every place. Both
 * float high above the spawn, as batch 1's do, so the land under them does not matter, and each
 * fits a world setup's start (at most 48 by 48).
 *
 * Both are a square field of grass, 41 blocks across, three layers deep, with low walls of stone
 * bricks and log posts for cover, and a base of nine by nine of each team's concrete with a
 * concrete post at each corner:
 *
 * - **Capture the flag**: two to four bases, west and east first, then north and south, each with
 *   its team's banner standing in the middle;
 * - **King of the hill**: two bases, west and east, and the hill in the middle: a raised square of
 *   polished andesite with a gold block in its centre.
 *
 * Each team's bed lies at the back of its base in a vault of bedrock, sealed on every side (Team
 * bases bring a team's players back while their bed stands, and this one can never be reached),
 * and its players come back on the spawn pad beside it.
 *
 * Every block is MSM's own arrangement of vanilla blocks; no map of any server is copied.
 *
 * @packageDocumentation
 */
import type { Json } from '@msm/plugin-api';
import { BoxBuilder, type Pos } from './structures';

/** A team of a team arena: its id's last word, its name and its chat colour and dye. */
export interface TeamArenaTeam {
  /** The word in the team's id; it names the flag's dye (`red` gives a red banner). */
  readonly word: string;
  readonly name: string;
  /** The team's chat colour (a scoreboard team colour). */
  readonly colour: string;
  /** The dye of its concrete and banner. */
  readonly dye: string;
}

/**
 * The teams of the team arenas, in order. Each chat colour is the one whose banner is the team's
 * dye (green names are `dark_green`: a `green` name would be a lime banner), so the flag a player
 * carries is the colour of the team's names.
 */
export const TEAM_ARENA_TEAMS: readonly TeamArenaTeam[] = Object.freeze([
  { word: 'red', name: 'Red', colour: 'red', dye: 'red' },
  { word: 'blue', name: 'Blue', colour: 'blue', dye: 'blue' },
  { word: 'yellow', name: 'Yellow', colour: 'yellow', dye: 'yellow' },
  { word: 'green', name: 'Green', colour: 'dark_green', dye: 'green' },
]);

/** The height of the field's top in the world; players stand one above. */
export const TEAM_ARENA_TOP_Y = 100;

/** Half the field's width: it spans this far each way from the middle, so it is 41 across. */
const HALF = 20;

/** How far each base's middle is from the field's. */
const BASE_DISTANCE = 15;

/** Half a base's width: a base is nine by nine. */
const BASE_HALF = 4;

/** The template's height: three layers of ground and five above for the walls and the hill. */
const HEIGHT = 8;

/** One team's base, in world positions. */
export interface TeamArenaBase {
  readonly team: TeamArenaTeam;
  /** Where the team's banner stands at home (its flag). */
  readonly flag: Pos;
  /** The foot of the team's sealed bed. */
  readonly bed: Pos;
  /** Where the team's players start and come back. */
  readonly spawn: Pos;
  /** The base's box: a player of another team who walks in takes the flag. */
  readonly from: Pos;
  readonly to: Pos;
}

/** A team arena: the template's data and the places the games name. */
export interface TeamArena {
  readonly data: Json;
  readonly corner: Pos;
  readonly size: Pos;
  readonly bases: readonly TeamArenaBase[];
  /** The hill's box (King of the hill only). */
  readonly hill?: { readonly from: Pos; readonly to: Pos };
  /** Where players wait: the middle of the field. */
  readonly lobby: Pos;
  /** The lobby relative to the corner (the world spawn of the world setup). */
  readonly lobbyInside: Pos;
  /** A player below this height has fallen off the field. */
  readonly fallOutBelow: number;
  /** The box cleared and built again between rounds (one `fill`). */
  readonly clearFrom: Pos;
  readonly clearTo: Pos;
}

/** The outward direction of each base in order. */
const DIRECTIONS: readonly { dx: number; dz: number }[] = [
  { dx: -1, dz: 0 },
  { dx: 1, dz: 0 },
  { dx: 0, dz: -1 },
  { dx: 0, dz: 1 },
];

/** A bed's `facing` (from its foot to its head) by that step in x and z. */
const FACINGS: Readonly<Record<string, string>> = Object.freeze({
  '0,-1': 'north',
  '0,1': 'south',
  '1,0': 'east',
  '-1,0': 'west',
});

/** The field and its bases, with or without the hill. */
function teamArena(teams: readonly TeamArenaTeam[], withHill: boolean): TeamArena {
  const size: Pos = [HALF * 2 + 1, HEIGHT, HALF * 2 + 1];
  const builder = new BoxBuilder(size);
  const ground = 2;
  const baseY = TEAM_ARENA_TOP_Y - ground;
  const stand = TEAM_ARENA_TOP_Y + 1;
  const corner: Pos = [-HALF, baseY, -HALF];
  /** Sets the block at world `x`, `z` on the template's layer `y`. */
  const put = (x: number, y: number, z: number, block: string): void => {
    builder.set([x + HALF, y, z + HALF], block);
  };

  // The field: stone, dirt, grass.
  for (let x = -HALF; x <= HALF; x += 1) {
    for (let z = -HALF; z <= HALF; z += 1) {
      put(x, 0, z, 'minecraft:stone');
      put(x, 1, z, 'minecraft:dirt');
      put(x, ground, z, 'minecraft:grass_block[snowy=false]');
    }
  }
  // Cover: low walls of stone bricks either side of the middle, and log posts.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let k = 3; k <= 6; k += 1) {
        for (const y of [ground + 1, ground + 2]) {
          put(sx * 8, y, sz * k, 'minecraft:stone_bricks');
          put(sx * k, y, sz * 8, 'minecraft:stone_bricks');
        }
      }
      for (const y of [ground + 1, ground + 2, ground + 3]) {
        put(sx * 5, y, sz * 11, 'minecraft:oak_log[axis=y]');
        put(sx * 11, y, sz * 5, 'minecraft:oak_log[axis=y]');
      }
    }
  }

  const bases = teams.map((team, j): TeamArenaBase => {
    const { dx, dz } = DIRECTIONS[j] as (typeof DIRECTIONS)[number];
    const cx = dx * BASE_DISTANCE;
    const cz = dz * BASE_DISTANCE;
    for (let x = cx - BASE_HALF; x <= cx + BASE_HALF; x += 1) {
      for (let z = cz - BASE_HALF; z <= cz + BASE_HALF; z += 1) {
        put(x, ground, z, `minecraft:${team.dye}_concrete`);
      }
    }
    // A post of the team's concrete at each corner.
    for (const px of [-BASE_HALF, BASE_HALF]) {
      for (const pz of [-BASE_HALF, BASE_HALF]) {
        for (let y = ground + 1; y <= ground + 3; y += 1) {
          put(cx + px, y, cz + pz, `minecraft:${team.dye}_concrete`);
        }
      }
    }
    // The bed at the back, to one side of the spawn pad, in a vault of bedrock: bedrock under it,
    // round it and over it, so nobody can reach it and it never breaks.
    const [px, pz] = [-dz, dx];
    const backX = cx + 3 * dx;
    const backZ = cz + 3 * dz;
    const foot: Pos = [backX + 2 * px, stand, backZ + 2 * pz];
    const head: [number, number] = [backX + 3 * px, backZ + 3 * pz];
    for (let a = -1; a <= 1; a += 1) {
      for (let b = 1; b <= 4; b += 1) {
        const x = backX + a * dx + b * px;
        const z = backZ + a * dz + b * pz;
        for (const y of [ground, ground + 1, ground + 2]) put(x, y, z, 'minecraft:bedrock');
      }
    }
    const facing = FACINGS[`${px},${pz}`] as string;
    put(
      foot[0],
      ground + 1,
      foot[2],
      `minecraft:${team.dye}_bed[facing=${facing},occupied=false,part=foot]`,
    );
    put(
      head[0],
      ground + 1,
      head[1],
      `minecraft:${team.dye}_bed[facing=${facing},occupied=false,part=head]`,
    );
    if (!withHill) put(cx, ground + 1, cz, `minecraft:${team.dye}_banner[rotation=0]`);
    return {
      team,
      flag: [cx, stand, cz],
      bed: foot,
      spawn: [cx + 3 * dx, stand, cz + 3 * dz],
      from: [cx - BASE_HALF, stand, cz - BASE_HALF],
      to: [cx + BASE_HALF, stand + 3, cz + BASE_HALF],
    };
  });

  let hill: TeamArena['hill'];
  if (withHill) {
    for (let x = -3; x <= 3; x += 1) {
      for (let z = -3; z <= 3; z += 1) put(x, ground + 1, z, 'minecraft:polished_andesite');
    }
    put(0, ground + 1, 0, 'minecraft:gold_block');
    // From the field's own height, so a player beside the raised square's edge is not on it but
    // one standing on it (a block up) is.
    hill = { from: [-3, stand, -3], to: [3, stand + 3, 3] };
  }

  return {
    data: builder.build(),
    corner,
    size,
    bases,
    ...(hill === undefined ? {} : { hill }),
    lobby: [0, withHill ? stand + 1 : stand, 0],
    lobbyInside: [HALF, withHill ? ground + 2 : ground + 1, HALF],
    fallOutBelow: TEAM_ARENA_TOP_Y - 10,
    clearFrom: [-HALF, baseY, -HALF],
    clearTo: [HALF, baseY + HEIGHT - 1, HALF],
  };
}

/** The Capture the flag arena for two to four teams, in {@link TEAM_ARENA_TEAMS}' order. */
export function flagArena(count: number): TeamArena {
  const teams = TEAM_ARENA_TEAMS.slice(0, Math.min(4, Math.max(2, count)));
  return teamArena(teams, false);
}

/** The King of the hill arena: two bases, west and east, and the hill in the middle. */
export function hillArena(): TeamArena {
  return teamArena(TEAM_ARENA_TEAMS.slice(0, 2), true);
}
