/**
 * Skyblock's practice round (ADR 0132 D10; batch 3). B881 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link SKYBLOCK_ROUND_LISTED} is `false`. B887 writes the round and sets the flag when it makes Skyblock a game type.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B887. */
export const SKYBLOCK_ROUND_LISTED = false;

export const SKYBLOCK_ROUND: RoundScript = {
  type: 'skyblock',
  starter: 'skyblock',
  players: [],
  steps: () => [],
};
