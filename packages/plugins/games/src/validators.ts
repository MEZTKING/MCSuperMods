import type { ProjectValidator } from '@msm/plugin-api';
import { GAME_KIND_LISTED } from './kinds/game';
import { KIT_KIND_LISTED } from './kinds/kit';
import { MAIN_LOBBY_KIND_LISTED } from './kinds/main-lobby';
import { STORY_KIND_LISTED } from './kinds/story';
import { gameValidator } from './validators-game';
import { kitValidator } from './validators-kit';
import { mainLobbyValidator } from './validators-main-lobby';
import { paperValidator } from './validators-paper';
import { storyValidator } from './validators-story';

/**
 * The games plugin's own project validators: the Game and map Studio's `msm:game` and `msm:kit`
 * (ADR 0132; B724 fills them), batch 2's `msm:story` (B742 fills it) and batch 3's
 * `msm:main_lobby` (B886 fills it), each listed once its kind is (B722, B742, B889), and a game's
 * Paper settings (B785, `validators-paper.ts`). The pieces' and the world setup's validators are in
 * `validators-pieces.ts` and `validators-world-setup.ts`.
 */
export const gamesValidators: readonly ProjectValidator[] = Object.freeze([
  ...(GAME_KIND_LISTED ? [gameValidator, paperValidator] : []),
  ...(KIT_KIND_LISTED ? [kitValidator] : []),
  ...(STORY_KIND_LISTED ? [storyValidator] : []),
  ...(MAIN_LOBBY_KIND_LISTED ? [mainLobbyValidator] : []),
]);
