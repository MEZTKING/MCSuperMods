/**
 * `games.main-lobby.*` project validators of `msm:main_lobby` (ADR 0132 D10; B886). Pure; they
 * read the project's main lobbies, games, areas and objectives. While
 * {@link MAIN_LOBBY_KIND_LISTED} is `false` the validator is not listed, and if run it reports one
 * info problem per main lobby, `games.not-ready`. Codes (a plain sentence each in the message):
 *
 * - `games.main-lobby.two-lobbies` (error): a second main lobby; a mod has one.
 * - `games.main-lobby.too-few-games` (error): fewer than two games listed.
 * - `games.main-lobby.unknown-game` (error): a listed game the project does not have.
 * - `games.main-lobby.game-twice` (error): a game listed twice (or on two main lobbies).
 * - `games.main-lobby.pad-not-area` (error): a pad that is not an area of the project.
 * - `games.main-lobby.pads-overlap` (error): two pads whose boxes share a block.
 * - `games.main-lobby.pad-missing` (error): a game with no pad while players choose by walking.
 * - `games.main-lobby.endless-game` (warning): an endless game listed beside others: once chosen
 *   it never comes back to the main lobby.
 * - `games.main-lobby.unknown-area` (error): the main lobby's area is not an area of the project.
 * - `games.main-lobby.reserved-name` (error): a project objective whose path starts with
 *   `msm_board.`, the main lobby's board.
 */
import type { Element, Problem, ProjectValidator } from '@msm/plugin-api';
import { MAIN_LOBBY_KIND_LISTED, mainLobbyKind } from './kinds/main-lobby';
import { areaBox } from './lowering/area';
import { BOARD_OBJECTIVE_PREFIX } from './lowering/main-lobby/model';
import { dataOf, isRecord } from './lowering/shared-functions';
import { notReady } from './validators-mechanics/not-ready';

/** Every code the main lobby validator reports. */
export const MAIN_LOBBY_PROBLEM_CODES = Object.freeze([
  'games.main-lobby.two-lobbies',
  'games.main-lobby.too-few-games',
  'games.main-lobby.unknown-game',
  'games.main-lobby.game-twice',
  'games.main-lobby.pad-not-area',
  'games.main-lobby.pads-overlap',
  'games.main-lobby.pad-missing',
  'games.main-lobby.endless-game',
  'games.main-lobby.unknown-area',
  'games.main-lobby.reserved-name',
] as const);

type MainLobbyCode = (typeof MAIN_LOBBY_PROBLEM_CODES)[number];

const GAME = 'msm:game';
const AREA = 'msm:area';
const OBJECTIVE = 'msm:objective';

const problem = (
  severity: Problem['severity'],
  code: MainLobbyCode,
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

/** Whether two boxes share a block. */
function overlaps(
  a: { min: number[]; max: number[] },
  b: { min: number[]; max: number[] },
): boolean {
  return [0, 1, 2].every(
    (i) =>
      (a.min[i] as number) <= (b.max[i] as number) && (b.min[i] as number) <= (a.max[i] as number),
  );
}

/** The checks of one main lobby. */
function checkMainLobby(
  lobby: Element,
  elements: readonly Element[],
  seen: Set<string>,
): Problem[] {
  const problems: Problem[] = [];
  const data = dataOf(lobby.data);
  // Areas and games by id: each looked up within its own kind (ADR 0156 D6).
  const ofKind = (kind: string): Map<string, Element> =>
    new Map(elements.filter((one) => one.kind === kind).map((one) => [one.id, one]));
  const areas = ofKind(AREA);
  const games = ofKind(GAME);
  const list = Array.isArray(data.games) ? data.games : [];
  const entries = list.flatMap((entry, index) => (isRecord(entry) ? [{ entry, index }] : []));
  if (entries.length < 2) {
    problems.push(
      problem(
        'error',
        'games.main-lobby.too-few-games',
        lobby,
        '/games',
        'A main lobby lists at least two games for players to choose from. Add another game, or remove the main lobby.',
      ),
    );
  }
  if (typeof data.area === 'string' && !areas.has(data.area)) {
    problems.push(
      problem(
        'error',
        'games.main-lobby.unknown-area',
        lobby,
        '/area',
        `The main lobby's area ${data.area} is not an area of this mod.`,
      ),
    );
  }
  const walk = (data.choose ?? 'walk') === 'walk';
  const pads: { index: number; id: string; box: { min: number[]; max: number[] } }[] = [];
  const known: { index: number; game: Element }[] = [];
  for (const { entry, index } of entries) {
    const id = entry.game;
    if (typeof id !== 'string') continue;
    const game = games.get(id);
    if (game === undefined) {
      problems.push(
        problem(
          'error',
          'games.main-lobby.unknown-game',
          lobby,
          `/games/${index}/game`,
          `${id} is not a game of this mod, so it cannot be chosen.`,
        ),
      );
    } else if (seen.has(id)) {
      problems.push(
        problem(
          'error',
          'games.main-lobby.game-twice',
          lobby,
          `/games/${index}/game`,
          `${id} is listed more than once. List each game once.`,
        ),
      );
    } else known.push({ index, game });
    seen.add(id);
    const pad = entry.pad;
    if (typeof pad === 'string') {
      const area = areas.get(pad);
      if (area === undefined) {
        problems.push(
          problem(
            'error',
            'games.main-lobby.pad-not-area',
            lobby,
            `/games/${index}/pad`,
            `The pad ${pad} is not an area of this mod. Make an area for the pad and pick it.`,
          ),
        );
      } else pads.push({ index, id: pad, box: areaBox(area.data) });
    } else if (walk) {
      problems.push(
        problem(
          'error',
          'games.main-lobby.pad-missing',
          lobby,
          `/games/${index}`,
          `Players choose by walking onto a pad, and ${typeof id === 'string' ? id : 'this game'} has none, so it can never be chosen. Give it a pad.`,
        ),
      );
    }
  }
  pads.forEach((one, i) => {
    for (const other of pads.slice(0, i)) {
      if (one.id !== other.id && !overlaps(one.box, other.box)) continue;
      problems.push(
        problem(
          'error',
          'games.main-lobby.pads-overlap',
          lobby,
          `/games/${one.index}/pad`,
          `This pad overlaps the pad of game ${other.index + 1}, so a player could stand on both. Move one of them.`,
        ),
      );
      break;
    }
  });
  if (known.length >= 2) {
    for (const { index, game } of known) {
      const round = dataOf(game.data).round;
      if (!isRecord(round) || round.kind !== 'endless') continue;
      problems.push(
        problem(
          'warning',
          'games.main-lobby.endless-game',
          lobby,
          `/games/${index}/game`,
          `${game.id} never ends, so once it is chosen nobody comes back to the main lobby and the other games are never played (unless it is stopped).`,
        ),
      );
    }
  }
  return problems;
}

/** The main lobby validator: each main lobby's checks, and the project's. */
export const mainLobbyValidator: ProjectValidator = {
  id: 'msm.games.main-lobby',
  kinds: [mainLobbyKind.id, GAME, AREA, OBJECTIVE],
  validate: (input) => {
    const problems: Problem[] = [];
    const lobbies = input.elements.filter((element) => element.kind === mainLobbyKind.id);
    if (!MAIN_LOBBY_KIND_LISTED) {
      return lobbies.map((lobby) => notReady(lobby.id, undefined, 'The main lobby'));
    }
    const seen = new Set<string>();
    lobbies.forEach((lobby, i) => {
      if (i > 0) {
        problems.push(
          problem(
            'error',
            'games.main-lobby.two-lobbies',
            lobby,
            undefined,
            `A mod has one main lobby, and this is number ${i + 1} (${lobbies[0]?.id} is the first). List every game on the first one.`,
          ),
        );
      }
      problems.push(...checkMainLobby(lobby, input.elements, seen));
    });
    if (lobbies.length > 0) {
      for (const objective of input.elements.filter((element) => element.kind === OBJECTIVE)) {
        const path = objective.id.slice(objective.id.indexOf(':') + 1);
        if (!path.startsWith(BOARD_OBJECTIVE_PREFIX)) continue;
        problems.push(
          problem(
            'error',
            'games.main-lobby.reserved-name',
            objective,
            undefined,
            `The name ${objective.id} is kept for the main lobby's board. Rename the objective.`,
          ),
        );
      }
    }
    return problems;
  },
};
