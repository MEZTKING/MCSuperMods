/**
 * The lowering of `msm:main_lobby` (ADR 0132 D10; batch 3): the main lobby's spawn, area and
 * building, how players choose the next game (pads, a menu, a vote, in order; the B880 spike's
 * K45), and the guards that hold every game but the chosen one (K44). B881 made this file as a
 * stub so that the kind's file never changes again; B886 fills it. Until then a main lobby lowers
 * to nothing.
 *
 * Names B886 starts from (each a game's or the main lobby's, so several games share one
 * namespace, K44): the triggers `<ns>.msm_pick` (the menu's buttons) and `<ns>.msm_game_vote`
 * (the vote's template), the statistic objective `<ns>.msm_menu`
 * (`minecraft.used:minecraft.carrot_on_a_stick`, GL36), the per-game round score
 * `<ns>.msm_round.<path>` of each listed game ({@link gameRoundObjective}), and the queue tag
 * `<ns>.game.<path>.next` (`GAME_QUEUE_TAG` of `../game/names.ts`).
 */
import type { Element, OutputFile, TargetFacts } from '@msm/plugin-api';
import { dotted } from '../shared-functions';

/**
 * The per-player round score of a game listed on a main lobby, `<ns>.msm_round.<path>` with the
 * path's `/` as `.`: each game behind a main lobby keeps its players' round numbers there in place
 * of the shared `<ns>.msm_game` (K44: one game's round number made another's `late` fire). The
 * game's validator reserves the prefix `msm_round.`.
 */
export function gameRoundObjective(namespace: string, gamePath: string): string {
  return `${namespace}.msm_round.${dotted(gamePath)}`;
}

/** Lowers one `msm:main_lobby`: nothing yet (B886). */
export function lowerMainLobby(_element: Element, _target: TargetFacts): OutputFile[] {
  return [];
}

/**
 * The ids a main lobby's lowering writes, for `gamesGeneratedIds`: none yet (B886 fills it with
 * the files {@link lowerMainLobby} writes).
 */
export function mainLobbyGeneratedIds(
  _element: Element,
  _add: (category: string, ...ids: string[]) => void,
): void {}
