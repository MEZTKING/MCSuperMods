/**
 * The main lobby's practice round (ADR 0132 D10; batch 3). B881 made this file as a stub so that the
 * rounds' index never changes again: it has no players or steps and is not registered while
 * {@link MAIN_LOBBY_ROUND_LISTED} is `false`. B889 writes the round and sets the flag when it lists `msm:main_lobby`. Its `type` is not a game type: it plays the lobby that holds
 * several games (players choose one, play its round and come back), so `roundScriptFor` never
 * returns it for a game.
 */

import type { RoundScript } from './script';

/** Whether the round is registered: `false` until B889. */
export const MAIN_LOBBY_ROUND_LISTED = false;

export const MAIN_LOBBY_ROUND: RoundScript = {
  type: 'main_lobby',
  starter: 'main-lobby',
  players: [],
  steps: () => [],
};
