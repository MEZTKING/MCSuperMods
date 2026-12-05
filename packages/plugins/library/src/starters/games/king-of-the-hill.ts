/**
 * The game type King of the hill (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Hold the hill to score; first to the target wins."
 *
 * B881 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B884 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The King of the hill starter's questions (D7): the name. */
export const KING_OF_THE_HILL_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('King of the hill'),
]);

/** The King of the hill starter (not listed until B884). */
export const kingOfTheHillStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'king-of-the-hill',
  title: 'King of the hill',
  description: 'Hold the hill to score; first to the target wins. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: KING_OF_THE_HILL_PARAMETERS,
  extra: { game: { category: 'team', players: [2, 20] } },
};
