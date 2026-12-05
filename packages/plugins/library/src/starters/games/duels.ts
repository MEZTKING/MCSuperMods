/**
 * The game type Duels (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "One on one with a kit you choose, best of three."
 *
 * B881 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B885 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Duels starter's questions (D7): the name. */
export const DUELS_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Duels'),
]);

/** The Duels starter (not listed until B885). */
export const duelsStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'duels',
  title: 'Duels',
  description: 'One on one with a kit you choose, best of three. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: DUELS_PARAMETERS,
  extra: { game: { category: 'battle', players: [2, 2] } },
};
