/**
 * The checks of the `voting` mechanic of `msm:game` (ADR 0132 D2; B748, the B740 spike's K28).
 * Codes:
 *
 * - `games.voting.no-plots` (error): nothing to judge: the game has no `plots`; nothing is lowered.
 * - `games.voting.no-points` (warning): the votes count for no one: the game has no `most_points`
 *   win (they are kept on `<ns>.msm_points`).
 * - `games.voting.no-length` (warning): the round has no length, so judging starts only once every
 *   builder says they are done.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the voting check reports. */
export const VOTING_PROBLEM_CODES = Object.freeze([
  'games.voting.no-plots',
  'games.voting.no-points',
  'games.voting.no-length',
] as const);

/** Checks one `voting` mechanic. */
export const checkVoting: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] => {
  const problems: Problem[] = [];
  const model = readGame(game);
  if (!model.mechanics.some((one) => one.type === 'plots')) {
    problems.push({
      severity: 'error',
      code: 'games.voting.no-plots',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/type`,
      message: 'Votes judge the builders’ plots: add plots to the game first.',
    });
  }
  if (!model.wins.some((win) => win.type === 'most_points')) {
    problems.push({
      severity: 'warning',
      code: 'games.voting.no-points',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/type`,
      message:
        'The votes count for nobody: add the win "most points" with the objective the votes go to.',
    });
  }
  if (model.length === undefined) {
    problems.push({
      severity: 'warning',
      code: 'games.voting.no-length',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/type`,
      message:
        'The round has no length, so judging starts only once every builder says they are done. Give the round a length: the build time.',
    });
  }
  return problems;
};
