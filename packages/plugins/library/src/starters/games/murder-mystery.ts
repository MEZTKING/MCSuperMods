/**
 * The game type Murder mystery (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "One murderer, one detective with a bow, everyone else survives the round."
 *
 * B741 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B747 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The Murder mystery starter's questions (D7): the name. */
export const MURDER_MYSTERY_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Murder mystery'),
]);

/** The Murder mystery starter (not listed until B747). */
export const murderMysteryStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'murder-mystery',
  title: 'Murder mystery',
  description:
    'One murderer, one detective with a bow, everyone else survives the round. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: MURDER_MYSTERY_PARAMETERS,
  extra: { game: { category: 'party', players: [4, 16] } },
};
