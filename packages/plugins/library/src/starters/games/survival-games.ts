/**
 * The game type Survival games (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Loot chests in an arena, a shrinking border, last one standing."
 *
 * B741 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B746 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Survival games starter's questions (D7): the name. */
export const SURVIVAL_GAMES_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Survival games'),
]);

/** The Survival games starter (not listed until B746). */
export const survivalGamesStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'survival-games',
  title: 'Survival games',
  description:
    'Loot chests in an arena, a shrinking border, last one standing. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: SURVIVAL_GAMES_PARAMETERS,
  extra: { game: { category: 'battle', players: [4, 24] } },
};
