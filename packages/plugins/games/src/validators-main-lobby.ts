/**
 * `games.*` project validators of `msm:main_lobby` (ADR 0132 D10; batch 3). B881 made this file as
 * a stub; B886 fills it with the main lobby's own checks (at most one a mod, two to twelve of the
 * mod's own games, each listed once, pads and areas the project has, a pad for each game when
 * players choose by walking, the arenas apart). While {@link MAIN_LOBBY_KIND_LISTED} is `false`
 * the validator is not listed, and if run it reports one info problem per main lobby,
 * `games.not-ready`.
 */
import type { Problem, ProjectValidator } from '@msm/plugin-api';
import { MAIN_LOBBY_KIND_LISTED, mainLobbyKind } from './kinds/main-lobby';
import { notReady } from './validators-mechanics/not-ready';

/** The main lobby validator: each main lobby's checks (B886). */
export const mainLobbyValidator: ProjectValidator = {
  id: 'msm.games.main-lobby',
  kinds: [mainLobbyKind.id, 'msm:game', 'msm:area'],
  validate: (input) => {
    const problems: Problem[] = [];
    for (const lobby of input.elements.filter((element) => element.kind === mainLobbyKind.id)) {
      if (!MAIN_LOBBY_KIND_LISTED) problems.push(notReady(lobby.id, undefined, 'The main lobby'));
    }
    return problems;
  },
};
