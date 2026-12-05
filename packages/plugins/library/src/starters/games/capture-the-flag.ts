/**
 * The game type Capture the flag (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Take the other team’s banner to your base."
 *
 * B881 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B884 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Capture the flag starter's questions (D7): the name. */
export const CAPTURE_THE_FLAG_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Capture the flag'),
]);

/** The Capture the flag starter (not listed until B884). */
export const captureTheFlagStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'capture-the-flag',
  title: 'Capture the flag',
  description: 'Take the other team’s banner to your base. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: CAPTURE_THE_FLAG_PARAMETERS,
  extra: { game: { category: 'team', players: [4, 20] } },
};
