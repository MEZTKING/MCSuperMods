/**
 * Prison's practice round (ADR 0132 D10; batch 3). B881 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link PRISON_ROUND_LISTED} is `false`. B888 writes the round and sets the flag when it lists the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B888. */
export const PRISON_ROUND_LISTED = false;

export const PRISON_ROUND: RoundScript = {
  type: 'prison',
  starter: 'prison',
  players: [],
  steps: () => [],
};
