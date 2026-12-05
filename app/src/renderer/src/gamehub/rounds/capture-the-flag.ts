/**
 * Capture the flag's practice round (ADR 0132 D10; batch 3). B881 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link CAPTURE_THE_FLAG_ROUND_LISTED} is `false`. B884 writes the round and sets the flag when it lists the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B884. */
export const CAPTURE_THE_FLAG_ROUND_LISTED = false;

export const CAPTURE_THE_FLAG_ROUND: RoundScript = {
  type: 'capture_the_flag',
  starter: 'capture-the-flag',
  players: [],
  steps: () => [],
};
