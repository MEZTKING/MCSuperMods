/**
 * The main-area sections of the Game Studio, the Kit Studio (ADR 0130 D3, ADR 0132; B732) and
 * the Story Studio (ADR 0132 D4; B741 names them, B742 builds them) and the Main lobby Studio
 * (B881 names them, B889 builds them), read by `../studios.tsx` without loading any of them.
 *
 * @packageDocumentation
 */

/** The Game Studio's sections in the main area: every one (each ends with its More options). */
export const GAME_COMMON_SECTIONS: readonly string[] = [
  'game-live',
  'game-hearts',
  'game-hearts-zero',
  'game-heart-items',
  'game-tracker',
  'game-head-start',
  'game-elimination',
  'game-fall-out',
  'game-floor',
  'game-team-base',
  'game-generators',
  'game-shop',
  'game-border',
  'game-kit-on',
  'game-start-spots',
  'game-loot-refill',
  'game-grace',
  'game-healing',
  'game-vanishing-floor',
  'game-checkpoints',
  'game-secret-roles',
  'game-disguise',
  'game-plots',
  'game-themes',
  'game-voting',
  'game-sky-world',
  'game-magic-block',
  'game-flag',
  'game-hill',
  'game-series',
  'game-kit-choice',
  'game-mines',
  'game-selling',
  'game-ranks',
  'game-own-islands',
  'game-roles',
  'game-lobby',
  'game-round',
  'game-add',
];

/** The Kit Studio's sections in the main area. */
export const KIT_COMMON_SECTIONS: readonly string[] = [
  'kit-live',
  'kit-general',
  'kit-items',
  'kit-armour',
  'kit-effects',
];

/**
 * The Story Studio's sections in the main area (B742 builds them): the steps as a chart with
 * what the player sees, when the story starts and its tab, its people, and its steps.
 */
export const STORY_COMMON_SECTIONS: readonly string[] = [
  'story-chart',
  'story-player-view',
  'story-start',
  'story-people',
  'story-steps',
];

/**
 * The Main lobby Studio's sections in the main area (B889 builds them): the lobby from above, its
 * place, the games it offers, how players choose one, and what happens after a round.
 */
export const MAIN_LOBBY_COMMON_SECTIONS: readonly string[] = [
  'main-lobby-live',
  'main-lobby-place',
  'main-lobby-games',
  'main-lobby-choose',
  'main-lobby-after',
];
