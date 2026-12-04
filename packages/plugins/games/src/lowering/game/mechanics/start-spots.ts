/**
 * The mechanic `start_spots` of `msm:game` (ADR 0132 D2; B746): each player or team starts a
 * round at a spot of its own, and a spot may have an island (a structure template) placed for it
 * by `place template` when the round starts, so every round starts on whole islands (B720 ran
 * `place template`; the chunks must be loaded, as for the floor: the islands are near the lobby,
 * or the game keeps them loaded with `loot_refill`'s `keep_loaded`).
 *
 * Spots are given out in order. With `per: player` the game counts the players it has sent on
 * `#<path>.spot` (set back to 0 as the round starts) and sends the next player to the next spot,
 * starting again at the first when there are more players than spots (the check warns). With
 * `per: team` the teams the lobby splits players into (or else the roles' teams), in order, each
 * get the spot of the same number; a player on no team, or on a team past the last spot, stays
 * where the round put them.
 *
 * Functions under `<ns>:msm_games/game/<path>/start_spots/`:
 *
 * - `islands` (hook `starting`, before players are dealt): each spot's island placed in the
 *   game's dimension, and the count set back to 0;
 * - `send` (hook `player_in`, as the player): picks the player's spot;
 * - `to/<k>`: teleports the player to spot `<k>` (the middle of its block), in the game's
 *   dimension.
 */
import type { Element, Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { blockPos, isRecord } from '../../shared-functions';
import { gameBuild } from '../build';
import { readGame } from '../names';
import type { MechanicLowering } from './index';
import { addGameIds, IdList, type MechanicIds, namesOf } from './kill-pair';

/**
 * Whether the Game Studio offers `start_spots` and its lowering is real (B746). While it was
 * `false`, a game that had it lowered nothing for it and its check reported one info problem.
 */
export const START_SPOTS_LISTED = true;

/** The most spots a `start_spots` mechanic has (the schema's `@ 1..64`). */
export const MAX_START_SPOTS = 64;

const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

const isPos = (value: Json | undefined): boolean =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n));

/** One start spot. */
export interface StartSpot {
  readonly at: readonly [number, number, number];
  /** The island's structure template id, when the spot has one. */
  readonly island?: string;
  /** Where the island's corner goes (the spot itself unless set). */
  readonly islandAt: readonly [number, number, number];
}

/** The settings of a `start_spots` mechanic. */
export interface StartSpotsSettings {
  readonly spots: readonly StartSpot[];
  readonly per: 'player' | 'team';
}

/** Reads a `start_spots` mechanic (a spot without a place is left out; the schema says so). */
export function readStartSpots(mechanic: JsonObject): StartSpotsSettings {
  const list: Json[] = Array.isArray(mechanic.spots) ? mechanic.spots : [];
  const spots = list
    .filter(isRecord)
    .filter((spot) => isPos(spot.at))
    .slice(0, MAX_START_SPOTS)
    .map((spot): StartSpot => {
      const at = blockPos(spot.at);
      const island =
        typeof spot.island === 'string' && ID.test(spot.island) ? spot.island : undefined;
      return {
        at,
        ...(island === undefined ? {} : { island }),
        islandAt: isPos(spot.island_at) ? blockPos(spot.island_at) : at,
      };
    });
  return { spots, per: mechanic.per === 'team' ? 'team' : 'player' };
}

/** The teams a `per: team` game gives spots to, in order: the lobby's split, else every team. */
export function startSpotTeams(element: Element): readonly string[] {
  const game = readGame(element);
  return game.splitTeams.length > 0 ? game.splitTeams : game.teams;
}

/** Lowers the `start_spots` mechanic. */
export const lowerStartSpots: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = gameBuild(context);
  const { game, names } = build;
  const { spots, per } = readStartSpots(mechanic);
  if (spots.length === 0) return [];
  const inGame = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });
  const islands: string[] = [];
  for (const spot of spots) {
    if (spot.island === undefined) continue;
    const [x, y, z] = spot.islandAt;
    islands.push(inGame(build.form('place_template', { template: spot.island, x, y, z })));
  }
  const send: string[] = [];
  if (per === 'player') {
    islands.push(build.setHolder('spot', 0));
    spots.forEach((_spot, k) => {
      send.push(
        build.form('if_score_run', {
          holder: names.holder('spot'),
          objective: names.objective,
          range: String(k),
          command: build.run(`start_spots/to/${k}`),
        }),
      );
    });
    send.push(
      build.form('score_add', {
        holders: names.holder('spot'),
        objective: names.objective,
        score: 1,
      }),
      build.form('if_score_run', {
        holder: names.holder('spot'),
        objective: names.objective,
        range: `${spots.length}..`,
        command: build.setHolder('spot', 0),
      }),
    );
  } else {
    startSpotTeams(context.element)
      .slice(0, spots.length)
      .forEach((team, k) => {
        send.push(
          build.form('if_entity_run', {
            entities: `@s[team=${names.team(team)}]`,
            command: build.run(`start_spots/to/${k}`),
          }),
        );
      });
  }
  const files: OutputFile[] = spots.map((spot, k) => {
    const [x, y, z] = spot.at;
    return build.file(`start_spots/to/${k}`, [
      inGame(build.form('teleport', { entities: '@s', x: x + 0.5, y, z: z + 0.5 })),
    ]);
  });
  files.push(
    build.file('start_spots/send', send),
    build.hookFile('player_in', [names.fn('start_spots/send')]),
  );
  if (islands.length > 0) {
    files.push(
      build.file('start_spots/islands', islands),
      build.hookFile('starting', [names.fn('start_spots/islands')]),
    );
  }
  return files;
};

/** The ids the `start_spots` mechanic writes, for `gamesGeneratedIds`. */
export const startSpotsGeneratedIds: MechanicIds = (mechanic, element) => {
  const { spots, per } = readStartSpots(mechanic);
  if (spots.length === 0) return {};
  const places = per === 'player' || spots.some((spot) => spot.island !== undefined);
  return addGameIds(
    new IdList(),
    namesOf(element),
    [
      'start_spots/send',
      ...spots.map((_spot, k) => `start_spots/to/${k}`),
      ...(places ? ['start_spots/islands'] : []),
    ],
    ['player_in', ...(places ? ['starting'] : [])],
  ).done();
};
