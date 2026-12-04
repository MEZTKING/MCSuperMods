/**
 * Story Studio (ADR 0132 D4) for `msm:story`, loaded lazily by `./studios.tsx` once the games
 * plugin lists the kind (`STORY_KIND_LISTED`). B741 made this file as a stub so that the Studio's
 * registration never changes again; B742 builds it: the steps as a chart with **What the player
 * sees** beside it, the people, the start, each step's when and then in plain words, and **Play
 * from here** (its sections are named in `game-sections/common.ts`).
 *
 * @packageDocumentation
 */

import type { StudioProps } from '../types';
import { GamesStudioShell } from './shell';

/** The Story Studio (a stub until B742). */
export default function StoryStudio(props: StudioProps) {
  return (
    <GamesStudioShell studio={props} label="Story Studio" testId="story">
      <p className="text-muted text-sm" data-testid="story-not-ready">
        Telling a story in steps is not ready yet: this story is kept, but does nothing in this
        version.
      </p>
    </GamesStudioShell>
  );
}
