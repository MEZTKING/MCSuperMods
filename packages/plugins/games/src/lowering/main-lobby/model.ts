/**
 * The main lobby read once with its defaults, and the names its lowering writes (ADR 0132 D10;
 * B886, the B880 spike's K44 and K45). A main lobby `<ns>:<path>` writes under
 * `<ns>:msm_games/main_lobby/<path>/`, keeps its state on holders `#<path>.<name>` of the
 * namespace's `<ns>.msm_game` (the games' own objective: no game id equals the lobby's, so the
 * holders never meet) and each player's visit number on the same objective (a game behind a main
 * lobby keeps its players' round numbers on its own `<ns>.msm_round.<path>` instead, B883, so the
 * player scores of `<ns>.msm_game` are the main lobby's).
 *
 * The triggers and the statistic are B881's reserved names: `<ns>.msm_pick` (the menu's buttons),
 * `<ns>.msm_game_vote` (the vote's template) and `<ns>.msm_menu` (the menu item's `used`
 * statistic, GL36). The board is the main lobby's own objective `<ns>.msm_board.<path>`; a
 * project objective may not take a path starting `msm_board.` (checked by the main lobby's
 * validator).
 */
import type { Element, Json, ResourceLocation } from '@msm/plugin-api';
import {
  blockPos,
  dataOf,
  dotted,
  gamesFunctionId,
  isRecord,
  splitId,
  str,
} from '../shared-functions';

/** How players choose the next game. */
export type MainLobbyChoose = 'walk' | 'menu' | 'vote' | 'in_order';

/** One game on the main lobby, as the lowering uses it. */
export interface MainLobbyGameModel {
  /** Its number in the list, from 1 (the menu's and the vote's value, B882's contract). */
  readonly number: number;
  /** The `msm:game` id. */
  readonly game: string;
  /** The name players see: the entry's `name`, which the expander copies from the game. */
  readonly name: string;
  readonly icon: string;
  /** The pad's `msm:area` id. */
  readonly pad: string | undefined;
}

/** A main lobby's data, read once with its defaults. */
export interface MainLobbyModel {
  readonly id: string;
  readonly namespace: string;
  readonly path: string;
  readonly name: string;
  readonly spawn: readonly [number, number, number];
  readonly area: string | undefined;
  readonly building:
    | { readonly structure: string; readonly at: readonly [number, number, number] }
    | undefined;
  /** The games whose id is an element id, in order. */
  readonly games: readonly MainLobbyGameModel[];
  readonly choose: MainLobbyChoose;
  readonly menuItem: { readonly name: string; readonly slot: number };
  readonly voteSeconds: number;
  readonly afterRound: 'back_here' | 'next_in_order';
  readonly board: { readonly title: string } | undefined;
  readonly welcome: string | undefined;
}

/** The seconds players stand on the pads (or wait in the lobby, in order) before a game is chosen. */
export const PICK_SECONDS = 10;

/** The vote's seconds when `vote_seconds` is absent. */
export const DEFAULT_VOTE_SECONDS = 30;

/** The menu item's name when `menu_item` is absent. */
export const DEFAULT_MENU_NAME = 'Choose a game';

/** The menu item's hotbar slot when `menu_item` is absent: the last one. */
export const DEFAULT_MENU_SLOT = 8;

/** The dimension the main lobby stands in (the format has no field for it). */
export const MAIN_LOBBY_DIMENSION = 'minecraft:overworld';

/** The objective path prefix of a main lobby's board: `msm_board.`. */
export const BOARD_OBJECTIVE_PREFIX = 'msm_board.';

const ELEMENT_ID = /^[a-z0-9_.-]+:[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/;
const ITEM_ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

const idOrUndefined = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && ELEMENT_ID.test(value) ? value : undefined;

const textOrUndefined = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const whole = (value: Json | undefined, fallback: number, min: number, max: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.trunc(value)))
    : fallback;

/** Reads a main lobby element with its defaults. */
export function readMainLobby(element: Element): MainLobbyModel {
  const { namespace, path } = splitId(element.id);
  const data = dataOf(element.data);
  const games: MainLobbyGameModel[] = [];
  const list: Json[] = Array.isArray(data.games) ? data.games : [];
  list.forEach((entry, i) => {
    if (!isRecord(entry)) return;
    const game = idOrUndefined(entry.game);
    if (game === undefined) return;
    const icon =
      typeof entry.icon === 'string' && ITEM_ID.test(entry.icon) ? entry.icon : 'minecraft:compass';
    games.push({
      number: i + 1,
      game,
      name: textOrUndefined(entry.name) ?? splitId(game).path,
      icon,
      pad: idOrUndefined(entry.pad),
    });
  });
  const choose = str(data.choose, 'walk');
  const menu = isRecord(data.menu_item) ? data.menu_item : undefined;
  const building = isRecord(data.building) ? data.building : undefined;
  const structure = textOrUndefined(building?.structure);
  const board = isRecord(data.board) ? data.board : undefined;
  return {
    id: element.id,
    namespace,
    path,
    name: str(data.name, 'Main lobby'),
    spawn: blockPos(data.spawn),
    area: idOrUndefined(data.area),
    building: structure === undefined ? undefined : { structure, at: blockPos(building?.at) },
    games,
    choose: choose === 'menu' || choose === 'vote' || choose === 'in_order' ? choose : 'walk',
    menuItem: {
      name: textOrUndefined(menu?.name) ?? DEFAULT_MENU_NAME,
      slot: whole(menu?.slot, DEFAULT_MENU_SLOT, 0, 8),
    },
    voteSeconds: whole(data.vote_seconds, DEFAULT_VOTE_SECONDS, 5, 300),
    afterRound: data.after_round === 'next_in_order' ? 'next_in_order' : 'back_here',
    board: board === undefined ? undefined : { title: textOrUndefined(board.title) ?? 'Games' },
    welcome: textOrUndefined(data.welcome),
  };
}

/** The generated names of one main lobby. */
export interface MainLobbyNames {
  /** The main lobby's function `<ns>:msm_games/main_lobby/<path>/<name>`. */
  fn(name: string): ResourceLocation;
  /** The path below `msm_games/` of the main lobby's function `<name>`. */
  path(name: string): string;
  /** The objective of the state and each player's visit number: `<ns>.msm_game`. */
  readonly objective: string;
  /** A holder of the main lobby on {@link objective}: `#<path>.<name>`. */
  holder(name: string): string;
  /** The menu's trigger: `<ns>.msm_pick`. */
  readonly pick: string;
  /** The vote's trigger: `<ns>.msm_game_vote`. */
  readonly vote: string;
  /** The menu item's `used` statistic: `<ns>.msm_menu`. */
  readonly menu: string;
  /** The board's objective: `<ns>.msm_board.<path>`. */
  readonly board: string;
  /** The board's line of game `number`: `<path>.<number>`. */
  boardLine(number: number): string;
  /** The `custom_data` key of the menu item: `msm_menu_<ns>`. */
  readonly menuKey: string;
}

/** The generated names of a main lobby `<ns>:<path>`. */
export function mainLobbyNames(namespace: string, path: string): MainLobbyNames {
  const root = `main_lobby/${path}`;
  return {
    fn: (name) => gamesFunctionId(namespace, `${root}/${name}`),
    path: (name) => `${root}/${name}`,
    objective: `${namespace}.msm_game`,
    holder: (name) => `#${dotted(path)}.${name}`,
    pick: `${namespace}.msm_pick`,
    vote: `${namespace}.msm_game_vote`,
    menu: `${namespace}.msm_menu`,
    board: `${namespace}.${BOARD_OBJECTIVE_PREFIX}${dotted(path)}`,
    boardLine: (number) => `${dotted(path)}.${number}`,
    menuKey: `msm_menu_${namespace.replaceAll(/[^a-z0-9_]/g, '_')}`,
  };
}
