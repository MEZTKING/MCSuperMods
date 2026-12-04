/**
 * The game type Parkour (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Checkpoints, a timer and a leaderboard on your own course."
 *
 * B741 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B747 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Parkour starter's questions (D7): the name. */
export const PARKOUR_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Parkour'),
]);

/** The Parkour starter (not listed until B747). */
export const parkourStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'parkour',
  title: 'Parkour',
  description:
    'Checkpoints, a timer and a leaderboard on your own course. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: PARKOUR_PARAMETERS,
  extra: { game: { category: 'course', players: [1, 50] } },
};
