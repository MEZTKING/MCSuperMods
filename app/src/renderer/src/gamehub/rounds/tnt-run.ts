/**
 * TNT run's practice round (ADR 0132 D10; batch 2). B741 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link TNT_RUN_ROUND_LISTED} is `false`. B747 writes the round and sets the flag when it lists
 * the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B747 lists the TNT run starter. */
export const TNT_RUN_ROUND_LISTED = false;

export const TNT_RUN_ROUND: RoundScript = {
  type: 'tnt_run',
  starter: 'tnt-run',
  players: [],
  steps: () => [],
};
