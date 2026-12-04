/**
 * Build battle's practice round (ADR 0132 D10; batch 2). B741 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link BUILD_BATTLE_ROUND_LISTED} is `false`. B748 writes the round and sets the flag when it lists
 * the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B748 lists the Build battle starter. */
export const BUILD_BATTLE_ROUND_LISTED = false;

export const BUILD_BATTLE_ROUND: RoundScript = {
  type: 'build_battle',
  starter: 'build-battle',
  players: [],
  steps: () => [],
};
