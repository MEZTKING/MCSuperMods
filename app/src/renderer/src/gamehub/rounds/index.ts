/**
 * The round scripts of the game types (ADR 0132 D10, B728): a short timed list of practice
 * players' actions per type ("Alex takes a heart from Sam"), read against the game itself and
 * played on its real lowered files, headless for the Game tab's live view
 * ({@link playRoundHeadless}) and in Try it by **Watch a round** ({@link RoundPlayer}). Batch 2's
 * eight types have a file each (B741's stubs), registered here once their file says so (B746 to
 * B748 set the flags when they list their starters), so this index never changes for them. Batch
 * 3's six types and the main lobby have a file each the same way (B881's stubs; B884, B885, B887,
 * B888 and B889 set the flags).
 *
 * @packageDocumentation
 */

import { BED_WARS_ROUND } from './bed-wars';
import { BUILD_BATTLE_ROUND, BUILD_BATTLE_ROUND_LISTED } from './build-battle';
import { CAPTURE_THE_FLAG_ROUND, CAPTURE_THE_FLAG_ROUND_LISTED } from './capture-the-flag';
import { DUELS_ROUND, DUELS_ROUND_LISTED } from './duels';
import { HIDE_AND_SEEK_ROUND, HIDE_AND_SEEK_ROUND_LISTED } from './hide-and-seek';
import { KING_OF_THE_HILL_ROUND, KING_OF_THE_HILL_ROUND_LISTED } from './king-of-the-hill';
import { LIFESTEAL_ROUND } from './lifesteal';
import { MAIN_LOBBY_ROUND, MAIN_LOBBY_ROUND_LISTED } from './main-lobby';
import { MANHUNT_ROUND } from './manhunt';
import { MURDER_MYSTERY_ROUND, MURDER_MYSTERY_ROUND_LISTED } from './murder-mystery';
import { ONE_BLOCK_ROUND, ONE_BLOCK_ROUND_LISTED } from './one-block';
import { PARKOUR_ROUND, PARKOUR_ROUND_LISTED } from './parkour';
import { PRISON_ROUND, PRISON_ROUND_LISTED } from './prison';
import type { RoundScript } from './script';
import { SKY_BATTLES_ROUND, SKY_BATTLES_ROUND_LISTED } from './sky-battles';
import { SKYBLOCK_ROUND, SKYBLOCK_ROUND_LISTED } from './skyblock';
import { SPLEEF_ROUND } from './spleef';
import { SURVIVAL_GAMES_ROUND, SURVIVAL_GAMES_ROUND_LISTED } from './survival-games';
import { TNT_RUN_ROUND, TNT_RUN_ROUND_LISTED } from './tnt-run';
import { UHC_ROUND, UHC_ROUND_LISTED } from './uhc';

export * from './facts';
export * from './run';
export * from './script';
export { BED_WARS_ROUND, LIFESTEAL_ROUND, MANHUNT_ROUND, SPLEEF_ROUND };

/** Batch 2's round scripts with whether each is registered yet, in the catalogue's order. */
const BATCH_2_ROUNDS: readonly (readonly [RoundScript, boolean])[] = [
  [SKY_BATTLES_ROUND, SKY_BATTLES_ROUND_LISTED],
  [TNT_RUN_ROUND, TNT_RUN_ROUND_LISTED],
  [HIDE_AND_SEEK_ROUND, HIDE_AND_SEEK_ROUND_LISTED],
  [MURDER_MYSTERY_ROUND, MURDER_MYSTERY_ROUND_LISTED],
  [BUILD_BATTLE_ROUND, BUILD_BATTLE_ROUND_LISTED],
  [PARKOUR_ROUND, PARKOUR_ROUND_LISTED],
  [SURVIVAL_GAMES_ROUND, SURVIVAL_GAMES_ROUND_LISTED],
  [UHC_ROUND, UHC_ROUND_LISTED],
];

/**
 * Batch 3's round scripts with whether each is registered yet, in the catalogue's order, then the
 * main lobby's (B881's stubs).
 */
const BATCH_3_ROUNDS: readonly (readonly [RoundScript, boolean])[] = [
  [CAPTURE_THE_FLAG_ROUND, CAPTURE_THE_FLAG_ROUND_LISTED],
  [KING_OF_THE_HILL_ROUND, KING_OF_THE_HILL_ROUND_LISTED],
  [DUELS_ROUND, DUELS_ROUND_LISTED],
  [SKYBLOCK_ROUND, SKYBLOCK_ROUND_LISTED],
  [ONE_BLOCK_ROUND, ONE_BLOCK_ROUND_LISTED],
  [PRISON_ROUND, PRISON_ROUND_LISTED],
  [MAIN_LOBBY_ROUND, MAIN_LOBBY_ROUND_LISTED],
];

/** The round script of each game type, by the type's starter id. */
export const ROUND_SCRIPTS: Readonly<Record<string, RoundScript>> = Object.freeze({
  'bed-wars': BED_WARS_ROUND,
  lifesteal: LIFESTEAL_ROUND,
  manhunt: MANHUNT_ROUND,
  spleef: SPLEEF_ROUND,
  ...Object.fromEntries(
    [...BATCH_2_ROUNDS, ...BATCH_3_ROUNDS]
      .filter(([, listed]) => listed)
      .map(([script]) => [script.starter, script]),
  ),
});

/** The round script for a game type (`msm:game`'s `type`), or `undefined` when none is written. */
export function roundScriptFor(type: string): RoundScript | undefined {
  return Object.values(ROUND_SCRIPTS).find((script) => script.type === type);
}
