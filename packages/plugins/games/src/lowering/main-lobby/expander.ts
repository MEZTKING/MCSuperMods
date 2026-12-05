/**
 * The main lobby's project expander (ADR 0132 D10; batch 3), as `floorAreaExpander` copies a
 * floor's area corners onto its game (`../game/mechanics/floor.ts`): the main lobby's list of
 * games is the only place a game is put behind it, and this expander writes each listed game's
 * `behind` from it before lowering, so nothing is typed twice. B886 also gives each listed game
 * its own per-player round score and places the games' arenas apart (B880 K44, GL44). B881 made
 * this file and registered the expander in the plugin's `projectExpanders`; while
 * {@link MAIN_LOBBY_KIND_LISTED} is `false` it writes no patch.
 */
import type { Element, ElementPatch, ProjectExpander } from '@msm/plugin-api';
import { MAIN_LOBBY_KIND_LISTED } from '../../kinds/main-lobby';

/** Writes each game's `behind` from the main lobby that lists it (B886). */
export const mainLobbyExpander: ProjectExpander = {
  id: 'msm.games.main-lobby',
  kinds: ['msm:main_lobby', 'msm:game'],
  expand: ({ elements }) => ({ patches: mainLobbyPatches(elements), problems: [] }),
};

/** The patches of {@link mainLobbyExpander}: none while the kind is not listed (B886 fills it). */
export function mainLobbyPatches(_elements: readonly Element[]): ElementPatch[] {
  if (!MAIN_LOBBY_KIND_LISTED) return [];
  return [];
}
