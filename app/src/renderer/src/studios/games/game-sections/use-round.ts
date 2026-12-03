/**
 * The Game Studio's live round as a hook (B732): after each edit (a short pause, so typing never
 * waits on it) the game and the pieces it names are lowered and the round is played headless
 * (`round-play.ts`). The files are kept for **What it is made of**.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { OutputFile, Target } from '@msm/plugin-api';
import { useEffect, useState } from 'react';
import {
  lowerRoundFiles,
  type NoRound,
  playRound,
  type RoundPlay,
  roundElements,
} from './round-play';

/** How long after an edit the round is played again. */
export const ROUND_DEBOUNCE_MS = 120;

/** The live round's state. */
export interface LiveRound {
  /** The lowered files, or `null` before the first lowering. */
  readonly files: readonly OutputFile[] | null;
  /** The elements lowered (the game and the pieces it names). */
  readonly elements: readonly Element[];
  /** The round, or `null` before the first one. */
  readonly play: RoundPlay | NoRound | null;
  /** Why the game could not be lowered, or `null`. */
  readonly error: string | null;
}

const NOTHING: LiveRound = { files: null, elements: [], play: null, error: null };

/** The live round of `game` in `project` on `target`; see the module comment. */
export function useLiveRound(project: Project, game: Element, target: Target): LiveRound {
  const [state, setState] = useState<LiveRound>(NOTHING);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      const elements = roundElements(project, game);
      lowerRoundFiles(elements, target).then(
        (files) => {
          if (!live) return;
          const play = playRound({ files, elements, gameId: game.id, target });
          setState({ files, elements, play, error: null });
        },
        (error: unknown) => {
          if (!live) return;
          setState({
            files: null,
            elements,
            play: null,
            error: error instanceof Error ? error.message : String(error),
          });
        },
      );
    }, ROUND_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project, game, target]);
  return state;
}
