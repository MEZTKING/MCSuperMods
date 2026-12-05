/**
 * Main lobby Studio (ADR 0132; plan `docs/PLAN-game-studio.md` B889) for `msm:main_lobby`, loaded
 * lazily by `./studios.tsx` once the games plugin lists the kind (`MAIN_LOBBY_KIND_LISTED`). B881
 * made this file as a stub so that the Studio's registration never changes again; B889 builds it:
 * the lobby from above, its place and building, the games it offers with their pads and icons,
 * how players choose one, and what happens after a round (its sections are named in
 * `game-sections/common.ts`).
 *
 * @packageDocumentation
 */

import type { StudioProps } from '../types';
import { GamesStudioShell } from './shell';

/** The Main lobby Studio (a stub until B889). */
export default function MainLobbyStudio(props: StudioProps) {
  return (
    <GamesStudioShell studio={props} label="Main lobby Studio" testId="main-lobby">
      <p className="text-muted text-sm" data-testid="main-lobby-not-ready">
        A main lobby for several games is not ready yet: this lobby is kept, but does nothing in
        this version.
      </p>
    </GamesStudioShell>
  );
}
