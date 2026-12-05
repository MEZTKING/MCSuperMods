/**
 * The game type Prison (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Mine ranks, sell blocks, rank up to get out."
 *
 * B881 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B888 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Prison starter's questions (D7): the name. */
export const PRISON_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Prison'),
]);

/** The Prison starter (not listed until B888). */
export const prisonStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'prison',
  title: 'Prison',
  description: 'Mine ranks, sell blocks, rank up to get out. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: PRISON_PARAMETERS,
  extra: { game: { category: 'economy', players: [1, 50] } },
};
