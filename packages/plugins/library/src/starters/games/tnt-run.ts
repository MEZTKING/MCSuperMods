/**
 * The game type TNT run (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "The floor disappears behind you as you run; do not stop."
 *
 * B741 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B747 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The TNT run starter's questions (D7): the name. */
export const TNT_RUN_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('TNT run'),
]);

/** The TNT run starter (not listed until B747). */
export const tntRunStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'tnt-run',
  title: 'TNT run',
  description:
    'The floor disappears behind you as you run; do not stop. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: TNT_RUN_PARAMETERS,
  extra: { game: { category: 'minigame', players: [2, 16] } },
};
