/**
 * The game type Sky battles (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Start on your own sky island with loot chests; last one standing wins."
 *
 * B741 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B746 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Sky battles starter's questions (D7): the name. */
export const SKY_BATTLES_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Sky battles'),
]);

/** The Sky battles starter (not listed until B746). */
export const skyBattlesStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'sky-battles',
  title: 'Sky battles',
  description:
    'Start on your own sky island with loot chests; last one standing wins. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: SKY_BATTLES_PARAMETERS,
  extra: { game: { category: 'battle', players: [2, 12] } },
};
