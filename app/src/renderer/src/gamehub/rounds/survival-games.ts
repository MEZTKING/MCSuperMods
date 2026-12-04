/**
 * Survival games's practice round (ADR 0132 D10; batch 2). B741 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link SURVIVAL_GAMES_ROUND_LISTED} is `false`. B746 writes the round and sets the flag when it lists
 * the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B746 lists the Survival games starter. */
export const SURVIVAL_GAMES_ROUND_LISTED = false;

export const SURVIVAL_GAMES_ROUND: RoundScript = {
  type: 'survival_games',
  starter: 'survival-games',
  players: [],
  steps: () => [],
};
