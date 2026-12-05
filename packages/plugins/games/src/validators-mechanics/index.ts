/**
 * The checks of each mechanic of `msm:game` (ADR 0132 D2), one file per mechanic beside its
 * lowering in `../lowering/game/mechanics/` (B725 and B726 fill them). The game's validator
 * (`../validators-game.ts`, B724) runs the check of each mechanic a game has. B721 made this
 * index and the stubs so that no later brief edits it; B741 added batch 2's eleven (B746 to B748
 * fill them), each reporting `games.not-ready` while its mechanic is unlisted; B881 added batch 3's
 * eight the same way (B884, B885, B887 and B888 fill them).
 */
import type { Element, JsonObject, Problem, ValidationInput } from '@msm/plugin-api';
import type { MechanicType } from '../lowering/game/mechanics/index';
import { checkBorder } from './border';
import { checkCheckpoints } from './checkpoints';
import { checkDisguise } from './disguise';
import { checkElimination } from './elimination';
import { checkFallOut } from './fall-out';
import { checkFlag } from './flag';
import { checkFloor } from './floor';
import { checkGenerators } from './generators';
import { checkGrace } from './grace';
import { checkHeadStart } from './head-start';
import { checkHealing } from './healing';
import { checkHearts } from './hearts';
import { checkHill } from './hill';
import { checkKitChoice } from './kit-choice';
import { checkKitOn } from './kit-on';
import { checkLootRefill } from './loot-refill';
import { checkMines } from './mines';
import { checkOwnIslands } from './own-islands';
import { checkPlots } from './plots';
import { checkRanks } from './ranks';
import { checkSecretRoles } from './secret-roles';
import { checkSelling } from './selling';
import { checkSeries } from './series';
import { checkShop } from './shop';
import { checkStartSpots } from './start-spots';
import { checkTeamBase } from './team-base';
import { checkThemes } from './themes';
import { checkTracker } from './tracker';
import { checkVanishingFloor } from './vanishing-floor';
import { checkVoting } from './voting';

/** What a mechanic's check knows. */
export interface MechanicCheckContext {
  /** The `msm:game` element the mechanic belongs to. */
  readonly game: Element;
  /** The RFC 6901 pointer of the mechanic in the game's data, such as `/mechanics/0`. */
  readonly path: string;
  /** The project's elements, the target and the registry ids. */
  readonly input: ValidationInput;
}

/** Checks one mechanic of a game; problems carry the game's id and a path under the mechanic. */
export type MechanicCheck = (mechanic: JsonObject, context: MechanicCheckContext) => Problem[];

/** The check of each mechanic type. */
export const MECHANIC_CHECKS: Readonly<Record<MechanicType, MechanicCheck>> = Object.freeze({
  hearts: checkHearts,
  tracker: checkTracker,
  head_start: checkHeadStart,
  elimination: checkElimination,
  fall_out: checkFallOut,
  floor: checkFloor,
  team_base: checkTeamBase,
  generators: checkGenerators,
  shop: checkShop,
  border: checkBorder,
  kit_on: checkKitOn,
  start_spots: checkStartSpots,
  loot_refill: checkLootRefill,
  grace: checkGrace,
  healing: checkHealing,
  vanishing_floor: checkVanishingFloor,
  checkpoints: checkCheckpoints,
  secret_roles: checkSecretRoles,
  disguise: checkDisguise,
  plots: checkPlots,
  themes: checkThemes,
  voting: checkVoting,
  flag: checkFlag,
  hill: checkHill,
  series: checkSeries,
  kit_choice: checkKitChoice,
  mines: checkMines,
  selling: checkSelling,
  ranks: checkRanks,
  own_islands: checkOwnIslands,
});
