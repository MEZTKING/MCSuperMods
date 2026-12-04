/**
 * The game type Hide and seek (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Hiders blend in as blocks or mobs; seekers have a timer to find them."
 *
 * B741 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B748 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Hide and seek starter's questions (D7): the name. */
export const HIDE_AND_SEEK_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Hide and seek'),
]);

/** The Hide and seek starter (not listed until B748). */
export const hideAndSeekStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'hide-and-seek',
  title: 'Hide and seek',
  description:
    'Hiders blend in as blocks or mobs; seekers have a timer to find them. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: HIDE_AND_SEEK_PARAMETERS,
  extra: { game: { category: 'party', players: [3, 20] } },
};
