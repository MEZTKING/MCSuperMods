/**
 * The game type UHC (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "No natural healing, a shrinking border, golden apples only."
 *
 * B741 made this file as a stub so that the library's starter index never changes again: it is
 * not listed and builds an empty bundle. B746 fills it (the arena, the game and its mechanics)
 * and sets `listed`.
 */
import type { StarterParameter } from '@msm/plugin-api';
import { nameParameter } from './common';
import { emptyGameBundle, type GameTypeStarterSpec } from './spec';

/** The UHC starter's questions (D7): the name. */
export const UHC_PARAMETERS: readonly StarterParameter[] = Object.freeze([nameParameter('UHC')]);

/** The UHC starter (not listed until B746). */
export const uhcStarter: GameTypeStarterSpec = {
  listed: false,
  id: 'uhc',
  title: 'UHC',
  description:
    'No natural healing, a shrinking border, golden apples only. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: emptyGameBundle,
  parameters: UHC_PARAMETERS,
  extra: { game: { category: 'survival', players: [2, 50] } },
};
