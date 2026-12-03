/**
 * The main-area sections of the Game Studio and the Kit Studio (ADR 0130 D3, ADR 0132), read
 * by `../studios.tsx` without loading either Studio (B732).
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
