/**
 * The main lobby's project expander (ADR 0132 D10; B886), as `floorAreaExpander` copies a floor's
 * area corners onto its game (`../game/mechanics/floor.ts`): the main lobby's list of games is the
 * only place a game is put behind it, and this expander writes, on the copies that are lowered,
 * validated and exported (never on the saved project, ADR 0082 D9, so an edit of the list and what
 * it does to the games are one undo step):
 *
 * - each listed game's `behind` (the main lobby's id), so the game starts held and keeps its own
 *   per-player round score (B883); a game listed on two main lobbies is behind the first (the
 *   validator reports the second);
 * - no `behind` on a game no main lobby lists (a `behind` typed by hand, or left from a list that
 *   changed): the game's whole data again without it, with the floor's corners
 *   ({@link floorAreaPatches}) kept, since a patch of the whole data replaces theirs;
 * - each listed game's name on the main lobby's entry when the entry has none (`name` absent means
 *   the game's own name), because a kind lowers one element at a time and the main lobby's menu,
 *   vote and board say the games' names.
 *
 * Pure and deterministic: the same elements give the same patches in the same order.
 */
import type { Element, ElementPatch, Json, JsonObject, ProjectExpander } from '@msm/plugin-api';
import { MAIN_LOBBY_KIND_LISTED } from '../../kinds/main-lobby';
import { floorAreaPatches } from '../game/mechanics/floor';
import { minesAreaPatches } from '../game/mechanics/mines';
import { kindIfShared } from '../kind-if-shared';
import { dataOf, isRecord } from '../shared-functions';

const MAIN_LOBBY = 'msm:main_lobby';
const GAME = 'msm:game';

/** Writes each game's `behind` from the main lobby that lists it (B886). */
export const mainLobbyExpander: ProjectExpander = {
  id: 'msm.games.main-lobby',
  kinds: [MAIN_LOBBY, GAME],
  expand: ({ elements }) => ({ patches: mainLobbyPatches(elements), problems: [] }),
};

/** Each game id and the main lobby (and the place in its list) that lists it first. */
export function listedGames(
  elements: readonly Element[],
): Map<string, { lobby: Element; index: number }> {
  const listed = new Map<string, { lobby: Element; index: number }>();
  for (const lobby of elements.filter((one) => one.kind === MAIN_LOBBY)) {
    const games = dataOf(lobby.data).games;
    if (!Array.isArray(games)) continue;
    games.forEach((entry, index) => {
      if (!isRecord(entry) || typeof entry.game !== 'string') return;
      if (!listed.has(entry.game)) listed.set(entry.game, { lobby, index });
    });
  }
  return listed;
}

/** The patches of {@link mainLobbyExpander}: none while the kind is not listed. */
export function mainLobbyPatches(elements: readonly Element[]): ElementPatch[] {
  if (!MAIN_LOBBY_KIND_LISTED) return [];
  const listed = listedGames(elements);
  const games = new Map<string, Element>(
    elements.filter((one) => one.kind === GAME).map((one) => [one.id, one]),
  );
  const patches: ElementPatch[] = [];
  const kindOf = kindIfShared(elements);

  // The main lobbies' entries: a name for each listed game whose entry has none.
  for (const lobby of elements.filter((one) => one.kind === MAIN_LOBBY)) {
    const list = dataOf(lobby.data).games;
    if (!Array.isArray(list)) continue;
    list.forEach((entry, index) => {
      if (!isRecord(entry) || typeof entry.game !== 'string') return;
      if (typeof entry.name === 'string' && entry.name !== '') return;
      const game = games.get(entry.game);
      const name = game === undefined ? undefined : dataOf(game.data).name;
      if (typeof name !== 'string' || name === '') return;
      patches.push({
        elementId: lobby.id,
        ...kindOf(lobby),
        path: ['games', index, 'name'],
        value: name,
        origin: { elementId: lobby.id, ...kindOf(lobby), pointer: `/games/${index}/game` },
      });
    });
  }

  // The games' side: `behind` written, or taken away.
  for (const game of games.values()) {
    const data = dataOf(game.data);
    const on = listed.get(game.id);
    if (on !== undefined) {
      if (data.behind === on.lobby.id) continue;
      patches.push({
        elementId: game.id,
        ...kindOf(game),
        path: ['behind'],
        value: on.lobby.id,
        origin: {
          elementId: on.lobby.id,
          ...kindOf(on.lobby),
          pointer: `/games/${on.index}/game`,
        },
      });
    } else if (data.behind !== undefined) {
      patches.push({
        elementId: game.id,
        ...kindOf(game),
        path: [],
        value: withoutBehind(game, elements),
        origin: { elementId: game.id, ...kindOf(game), pointer: '/behind' },
      });
    }
  }
  return patches;
}

/**
 * A game's data without `behind`, with the corners the floor's and the mines' own expanders would
 * write (B888's mines: a patch of the whole data replaces theirs).
 */
function withoutBehind(game: Element, elements: readonly Element[]): Json {
  const { behind: _behind, ...rest } = dataOf(game.data);
  const copy = structuredClone(rest) as JsonObject;
  for (const patch of [...floorAreaPatches(elements), ...minesAreaPatches(elements)]) {
    if (patch.elementId !== game.id) continue;
    if (patch.elementKind !== undefined && patch.elementKind !== game.kind) continue;
    let at: Json = copy;
    const path = patch.path;
    for (const key of path.slice(0, -1)) {
      if (!isRecord(at) && !Array.isArray(at)) break;
      at = (at as Record<string | number, Json>)[key as never] as Json;
    }
    if (isRecord(at) || Array.isArray(at)) {
      (at as Record<string | number, Json>)[path[path.length - 1] as never] = patch.value as Json;
    }
  }
  return copy;
}
