/**
 * The Story Studio's live play-through as a hook (B742): 120 ms after an edit (so typing never
 * waits on it) the story and the pieces it names are lowered and played headless
 * (`story-play.ts`); the chart and **What the player sees** follow the result.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { useEffect, useState } from 'react';
import { lowerAndPlay, type StoryPlay } from './story-play';

/** How long after an edit the story is played again (the brief's 120 ms). */
export const STORY_PLAY_DEBOUNCE_MS = 120;

/** The live play-through's state. */
export interface LiveStory {
  /** The play-through, or `null` before the first one. */
  readonly play: StoryPlay | null;
  /** Why the story could not be played, or `null`. */
  readonly error: string | null;
}

const NOTHING: LiveStory = { play: null, error: null };

/** The live play-through of `story` in `project` on `target`; see the module comment. */
export function useStoryPlay(project: Project, story: Element, target: Target): LiveStory {
  const [state, setState] = useState<LiveStory>(NOTHING);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      lowerAndPlay(project, story, target).then(
        (play) => {
          if (live) setState({ play, error: null });
        },
        (error: unknown) => {
          if (live) {
            setState({ play: null, error: error instanceof Error ? error.message : String(error) });
          }
        },
      );
    }, STORY_PLAY_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project, story, target]);
  return state;
}
