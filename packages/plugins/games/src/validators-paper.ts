/**
 * `games.paper.*` project validators of a game's Paper settings (ADR 0134 D5, D10; B785,
 * `lowering/game/paper.ts`). Pure; each reads one game. Codes, all errors:
 *
 * - `games.paper.fresh-world`: `fresh_world` on a game whose world cannot be copied fresh for each
 *   round: one with `own_islands` (the islands are the players' own), one that `keeps` some of
 *   what a round changed, or one behind a main lobby (the world is shared with the other games).
 * - `games.paper.real-time-ban`: the `hearts` mechanic's `real_time_ban` with an `at_zero` other
 *   than `kept_out` (nobody is kept out, so nobody is banned).
 * - `games.paper.chest-menu-trader`: `chest_menu` on a shop shown as a trader (a trader has its
 *   own trading screen, not a menu).
 */
import type { Element, Json, JsonObject, Problem, ProjectValidator } from '@msm/plugin-api';
import { gameKind } from './kinds/game';
import { dataOf, isRecord } from './lowering/shared-functions';

/** Every code the Paper settings' validator reports. */
export const PAPER_PROBLEM_CODES = Object.freeze([
  'games.paper.fresh-world',
  'games.paper.real-time-ban',
  'games.paper.chest-menu-trader',
] as const);

type PaperCode = (typeof PAPER_PROBLEM_CODES)[number];

const problem = (code: PaperCode, element: Element, path: string, message: string): Problem => ({
  severity: 'error',
  code,
  elementId: element.id,
  elementKind: element.kind,
  path,
  message,
});

const listOf = (value: Json | undefined): JsonObject[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const isOn = (value: Json | undefined, key: string): boolean =>
  isRecord(value) && value[key] === true;

/** The checks of one game's Paper settings. */
export function checkPaper(game: Element): Problem[] {
  const problems: Problem[] = [];
  const data = dataOf(game.data);
  const mechanics = listOf(data.mechanics);
  if (isOn(data.on_paper, 'fresh_world')) {
    const path = '/on_paper/fresh_world';
    if (mechanics.some((mechanic) => mechanic.type === 'own_islands')) {
      problems.push(
        problem(
          'games.paper.fresh-world',
          game,
          path,
          'A fresh world for each round would throw away the islands players own. Turn off "A fresh world each round", or take out "An island each".',
        ),
      );
    }
    if (Array.isArray(data.keeps) && data.keeps.length > 0) {
      problems.push(
        problem(
          'games.paper.fresh-world',
          game,
          path,
          'This game keeps some of what a round changed, but a fresh world for each round keeps nothing. Turn off "A fresh world each round", or keep nothing.',
        ),
      );
    }
    if (typeof data.behind === 'string' && data.behind !== '') {
      problems.push(
        problem(
          'games.paper.fresh-world',
          game,
          path,
          'This game is behind a main lobby, which shares its world with the other games, so a round cannot have a fresh world. Turn off "A fresh world each round".',
        ),
      );
    }
  }
  mechanics.forEach((mechanic, index) => {
    if (mechanic.type === 'hearts' && isOn(mechanic.on_paper, 'real_time_ban')) {
      if (mechanic.at_zero !== 'kept_out') {
        problems.push(
          problem(
            'games.paper.real-time-ban',
            game,
            `/mechanics/${index}/on_paper/real_time_ban`,
            'A ban for a real time needs players with no hearts left to be kept out for a time. Set what happens at no hearts to "Kept out for a time", or turn the ban off.',
          ),
        );
      }
    }
    if (mechanic.type === 'shop') {
      listOf(mechanic.shops).forEach((shop, s) => {
        if (shop.way === 'menu' || !isOn(shop.on_paper, 'chest_menu')) return;
        problems.push(
          problem(
            'games.paper.chest-menu-trader',
            game,
            `/mechanics/${index}/shops/${s}/on_paper/chest_menu`,
            `The shop "${typeof shop.name === 'string' ? shop.name : 'Shop'}" is a trader, which has its own trading screen, so it cannot be a chest menu. Show it as a menu, or turn the chest menu off.`,
          ),
        );
      });
    }
  });
  return problems;
}

/** The Paper settings' validator: every game's checks. */
export const paperValidator: ProjectValidator = {
  id: 'msm.games.paper',
  kinds: [gameKind.id],
  validate: (input) =>
    input.elements.filter((element) => element.kind === gameKind.id).flatMap(checkPaper),
};
