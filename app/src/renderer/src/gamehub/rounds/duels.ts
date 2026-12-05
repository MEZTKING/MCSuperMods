/**
 * Duels's practice round (ADR 0132 D10; batch 3). B881 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link DUELS_ROUND_LISTED} is `false`. B885 writes the round and sets the flag when it lists the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B885. */
export const DUELS_ROUND_LISTED = false;

export const DUELS_ROUND: RoundScript = {
  type: 'duels',
  starter: 'duels',
  players: [],
  steps: () => [],
};
