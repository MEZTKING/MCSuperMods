/**
 * The game type Build battle (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Build to a theme against the clock, then everyone votes."
 *
 * B741 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B748 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Build battle starter's questions (D7): the name. */
export const BUILD_BATTLE_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Build battle'),
]);

/** The Build battle starter (not listed until B748). */
export const buildBattleStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'build-battle',
  title: 'Build battle',
  description:
    'Build to a theme against the clock, then everyone votes. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: BUILD_BATTLE_PARAMETERS,
  extra: { game: { category: 'creative', players: [2, 16] } },
};
