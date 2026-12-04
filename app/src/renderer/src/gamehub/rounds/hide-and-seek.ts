/**
 * Hide and seek's practice round (ADR 0132 D10; batch 2). B741 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link HIDE_AND_SEEK_ROUND_LISTED} is `false`. B748 writes the round and sets the flag when it lists
 * the type's starter.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B748 lists the Hide and seek starter. */
export const HIDE_AND_SEEK_ROUND_LISTED = false;

export const HIDE_AND_SEEK_ROUND: RoundScript = {
  type: 'hide_and_seek',
  starter: 'hide-and-seek',
  players: [],
  steps: () => [],
};
