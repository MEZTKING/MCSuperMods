/**
 * UHC's practice round (ADR 0132 D10; batch 2). B741 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link UHC_ROUND_LISTED} is `false`. B746 writes the round and sets the flag when it lists
 * the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B746 lists the UHC starter. */
export const UHC_ROUND_LISTED = false;

export const UHC_ROUND: RoundScript = {
  type: 'uhc',
  starter: 'uhc',
  players: [],
  steps: () => [],
};
