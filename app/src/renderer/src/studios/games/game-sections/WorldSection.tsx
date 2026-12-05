/**
 * **The world** (ADR 0132; plan `docs/PLAN-game-studio.md` B887): the world a Skyblock or One block game is played in: its `msm:world_setup` (the empty sky, the start island, the game rules), shown in the Game Studio of a game of the type `skyblock` or `one_block`. B881 made this file
 * as a stub so that the Game Studio never changes again for it: `../GameStudio.tsx` shows the
 * section only once {@link LISTED} is `true`, and the section itself says which games it is
 * for ({@link shownFor}). B887 fills it and sets the flag.
 *
 * @packageDocumentation
 */

import { Section } from '../../worldgen/parts';
import { textOf } from '../games-model';
import type { GameParts } from './fields';

/** Whether the Game Studio shows the section: `false` until B887. */
export const LISTED = false;

/** The game types the section is for. */
const TYPES: readonly string[] = ['skyblock', 'one_block'];

/** Whether the section is shown for `parts`' game. */
export const shownFor = (parts: GameParts): boolean => TYPES.includes(textOf(parts.game.type));

/** **The world**. */
export function WorldSection(props: { parts: GameParts }) {
  if (!shownFor(props.parts)) return null;
  return (
    <Section title="The world" testId="game-sky-world">
      <p className="text-muted text-sm" data-testid="game-sky-world-not-ready">
        This part is not ready yet: it is kept, but does nothing in this version.
      </p>
    </Section>
  );
}
