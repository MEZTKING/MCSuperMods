/**
 * Murder mystery's practice round (ADR 0132 D10; batch 2). B741 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link MURDER_MYSTERY_ROUND_LISTED} is `false`. B747 writes the round and sets the flag when it lists
 * the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B747 lists the Murder mystery starter. */
export const MURDER_MYSTERY_ROUND_LISTED = false;

export const MURDER_MYSTERY_ROUND: RoundScript = {
  type: 'murder_mystery',
  starter: 'murder-mystery',
  players: [],
  steps: () => [],
};
