/**
 * The checks of a game's lobby fields from batch 2 (ADR 0132 D10; B745, the spike's K23, K26 and
 * K28): its team areas, its ready rule and its board. Pure; run by the game validator for every
 * game with a lobby. Codes:
 *
 * - `games.lobby.team-area-team` (error): a team area whose team is not one the lobby puts
 *   players into (the teams of the game's team bases, generators and shops), so walking in does
 *   nothing.
 * - `games.lobby.team-areas-overlap` (error): two team areas of different teams that overlap, so
 *   a player standing in both is moved from team to team every tick.
 * - `games.lobby.team-area-outside` (warning): a team area not wholly inside the lobby's area,
 *   so players walking to its outer part are put back.
 * - `games.lobby.ready-count` (error): a ready rule that needs a count with none given, or more
 *   players than a round may have, so the round never starts.
 * - `games.lobby.board-never-set` (warning): a board on an objective whose scores nothing in the
 *   project sets (a `dummy` or `trigger` objective no other element names by its id or its
 *   scoreboard name as a whole word, and no game keeps its best times on, B890), so it stays
 *   empty.
 * - `games.lobby.reserved-name` (error): a project objective whose path the lobby's own
 *   objectives use (`msm_ready`).
 *
 * The references themselves (an unknown team, area or objective) are the game validator's
 * `games.game.unknown-reference`.
 */
import type { Element, Json, JsonObject, Problem } from '@msm/plugin-api';
import { LOBBY_OBJECTIVE_PATHS } from './lowering/game/lobby';
import { bestObjectiveId, readCheckpoints } from './lowering/game/mechanics/checkpoints';
import { readGame } from './lowering/game/names';
import { blockPos, dataOf, isRecord } from './lowering/shared-functions';

/** Every code the lobby checks report. */
export const LOBBY_PROBLEM_CODES = Object.freeze([
  'games.lobby.team-area-team',
  'games.lobby.team-areas-overlap',
  'games.lobby.team-area-outside',
  'games.lobby.ready-count',
  'games.lobby.board-never-set',
  'games.lobby.reserved-name',
] as const);

type LobbyCode = (typeof LOBBY_PROBLEM_CODES)[number];

const AREA = 'msm:area';
const OBJECTIVE = 'msm:objective';

/** An area's box as its lowest and highest corners. */
type Box = readonly [readonly [number, number, number], readonly [number, number, number]];

const problem = (
  severity: Problem['severity'],
  code: LobbyCode,
  element: Element,
  path: string | undefined,
  message: string,
): Problem => ({
  severity,
  code,
  elementId: element.id,
  elementKind: element.kind,
  ...(path === undefined ? {} : { path }),
  message,
});

/** The box of the project's area `id`, if it has one. */
function boxOf(elements: readonly Element[], id: Json | undefined): Box | undefined {
  if (typeof id !== 'string') return undefined;
  const area = elements.find((one) => one.kind === AREA && one.id === id);
  if (area === undefined) return undefined;
  const from = blockPos(dataOf(area.data).from);
  const to = blockPos(dataOf(area.data).to);
  const low = [0, 1, 2].map((i) => Math.min(from[i] as number, to[i] as number));
  const high = [0, 1, 2].map((i) => Math.max(from[i] as number, to[i] as number));
  return [low as [number, number, number], high as [number, number, number]];
}

/** Whether two block boxes share a block. */
const overlaps = (a: Box, b: Box): boolean =>
  [0, 1, 2].every(
    (i) => (a[0][i] as number) <= (b[1][i] as number) && (b[0][i] as number) <= (a[1][i] as number),
  );

/** Whether box `inner` is wholly inside box `outer`. */
const inside = (inner: Box, outer: Box): boolean =>
  [0, 1, 2].every(
    (i) =>
      (inner[0][i] as number) >= (outer[0][i] as number) &&
      (inner[1][i] as number) <= (outer[1][i] as number),
  );

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether a JSON value names the objective `id` (B890): a string that is the id, or a line that
 * holds the id or its scoreboard `name` as a whole word (`demo.laps` in a command, not inside
 * `demo.laps_total`), found by the id rather than as any text that contains it.
 */
function mentions(value: Json | undefined, id: string, name: string): boolean {
  const word = new RegExp(
    `(?<![\\w.+:/-])(?:${escapeRegExp(id)}|${escapeRegExp(name)})(?![\\w.+:/-])`,
  );
  const walk = (one: Json | undefined): boolean => {
    if (typeof one === 'string') return one === id || word.test(one);
    if (Array.isArray(one)) return one.some(walk);
    if (isRecord(one)) return Object.values(one).some(walk);
    return false;
  };
  return walk(value);
}

/**
 * Whether a game of `elements` keeps its runners' best times on the objective `id` (B890): a
 * `checkpoints` mechanic with `keep_best` (on by default) writes `<ns>:<game path>/best`.
 */
function keepsBestOn(elements: readonly Element[], id: string): boolean {
  return elements.some((one) => {
    if (one.kind !== 'msm:game') return false;
    const mechanics = dataOf(one.data).mechanics;
    if (!Array.isArray(mechanics)) return false;
    const keeps = mechanics.some(
      (mechanic) =>
        isRecord(mechanic) && mechanic.type === 'checkpoints' && readCheckpoints(mechanic).keepBest,
    );
    return keeps && bestObjectiveId(readGame(one)) === id;
  });
}

/** The game's data with the lobby's board left out (so the board does not count as setting it). */
function withoutBoard(game: Element): JsonObject {
  const data = dataOf(game.data);
  const lobby = data.lobby;
  if (!isRecord(lobby)) return data;
  const { board: _board, ...rest } = lobby;
  return { ...data, lobby: rest };
}

/** The checks of one game's lobby (none when it has no lobby). */
export function checkLobby(game: Element, elements: readonly Element[]): Problem[] {
  const problems: Problem[] = [];
  const report = (
    severity: Problem['severity'],
    code: LobbyCode,
    path: string | undefined,
    message: string,
  ): void => {
    problems.push(problem(severity, code, game, path, message));
  };
  const data = dataOf(game.data);
  const lobby = data.lobby;
  if (!isRecord(lobby)) return problems;
  const model = readGame(game);
  const lobbyBox = boxOf(elements, lobby.area);

  // Team areas.
  const areas = Array.isArray(lobby.team_areas) ? lobby.team_areas : [];
  const placed: { team: string; box: Box; index: number }[] = [];
  areas.forEach((one, i) => {
    if (!isRecord(one)) return;
    const path = `/lobby/team_areas/${i}`;
    const team = typeof one.team === 'string' ? one.team : undefined;
    if (team !== undefined && !model.splitTeams.includes(team)) {
      report(
        'error',
        'games.lobby.team-area-team',
        `${path}/team`,
        model.splitTeams.length === 0
          ? `The lobby puts nobody into teams (no team base, generator or shop names a team, or teams are off), so walking into the area for ${team} does nothing.`
          : `${team} is not one of the teams the lobby puts players into (${model.splitTeams.join(', ')}), so walking into its area does nothing. Pick one of those.`,
      );
    }
    const box = boxOf(elements, one.area);
    if (box === undefined || team === undefined) return;
    for (const other of placed) {
      if (other.team !== team && overlaps(box, other.box)) {
        report(
          'error',
          'games.lobby.team-areas-overlap',
          `${path}/area`,
          `This area overlaps the area for ${other.team} (team area ${other.index + 1}), so a player standing in both would change team every tick. Move them apart.`,
        );
      }
    }
    placed.push({ team, box, index: i });
    if (lobbyBox !== undefined && !inside(box, lobbyBox)) {
      report(
        'warning',
        'games.lobby.team-area-outside',
        `${path}/area`,
        `The area for ${team} is not wholly inside the lobby's area, so players walking to its outer part are put back. Move it inside.`,
      );
    }
  });

  // Ready.
  if (isRecord(lobby.ready) && lobby.ready.needed === 'count') {
    const count = lobby.ready.count;
    if (typeof count !== 'number') {
      report(
        'error',
        'games.lobby.ready-count',
        '/lobby/ready/count',
        'Say how many players must be ready before a round starts.',
      );
    } else if (count > model.max) {
      report(
        'error',
        'games.lobby.ready-count',
        '/lobby/ready/count',
        `${count} players must be ready, more than a round can have (${model.max}), so the round never starts. Lower it.`,
      );
    }
  }

  // The board.
  if (isRecord(lobby.board) && typeof lobby.board.objective === 'string') {
    const id = lobby.board.objective;
    const objective = elements.find((one) => one.kind === OBJECTIVE && one.id === id);
    const criterion = objective === undefined ? undefined : dataOf(objective.data).criterion;
    const plain = criterion === undefined || criterion === 'dummy' || criterion === 'trigger';
    if (objective !== undefined && plain) {
      const colon = id.indexOf(':');
      const name = `${id.slice(0, colon)}.${id.slice(colon + 1).replaceAll('/', '.')}`;
      const set =
        keepsBestOn(elements, id) ||
        elements.some((one) => {
          // The objective itself and the game, by element: two may share an id (ADR 0156 D6).
          if (one === objective) return false;
          const value = one === game ? withoutBoard(one) : (one.data as Json);
          return mentions(value, id, name);
        });
      if (!set) {
        report(
          'warning',
          'games.lobby.board-never-set',
          '/lobby/board/objective',
          `Nothing in your project sets the scores of ${id}, so the board stays empty. Give it a criterion, or set it from a rule, a function or a win.`,
        );
      }
    }
  }
  return problems;
}

/** The project objectives whose paths the lobby's own objectives use (when a game exists). */
export function checkLobbyNames(elements: readonly Element[]): Problem[] {
  const problems: Problem[] = [];
  for (const objective of elements.filter((element) => element.kind === OBJECTIVE)) {
    const path = objective.id.slice(objective.id.indexOf(':') + 1);
    if (LOBBY_OBJECTIVE_PATHS.includes(path)) {
      problems.push(
        problem(
          'error',
          'games.lobby.reserved-name',
          objective,
          undefined,
          `A game's lobby keeps who is ready in an objective called ${path}. Give this one another id.`,
        ),
      );
    }
  }
  return problems;
}
