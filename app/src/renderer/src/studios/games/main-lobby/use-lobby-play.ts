/**
 * The Main lobby Studio's live view as a hook (B889): after each edit (120 ms of quiet, as the Game
 * Studio's round waits, so typing never waits on it) the main lobby and its games are lowered and a
 * visit is played headless (`lobby-play.ts`).
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { useEffect, useState } from 'react';
import { ROUND_DEBOUNCE_MS } from '../game-sections/use-round';
import { type LobbyPlay, type NoLobbyPlay, playLobbyOf } from './lobby-play';

/** How long after an edit the visit is played again: the Game Studio's pause. */
export const LOBBY_DEBOUNCE_MS = ROUND_DEBOUNCE_MS;

/** The visit of `lobby`, or `null` before the first one; `pick` is the game chosen (from 1). */
export function useLobbyPlay(
  project: Project,
  lobby: Element,
  target: Target,
  pick: number,
): LobbyPlay | NoLobbyPlay | null {
  const [state, setState] = useState<LobbyPlay | NoLobbyPlay | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      playLobbyOf({ project, lobby, target, pick }).then(
        (play) => {
          if (live) setState(play);
        },
        (error: unknown) => {
          if (live) {
            setState({
              reason: 'failed',
              message: error instanceof Error ? error.message : String(error),
            });
          }
        },
      );
    }, LOBBY_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project, lobby, target, pick]);
  return state;
}
