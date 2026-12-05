/**
 * The mechanics of `msm:game` (ADR 0132 D2): a game type is a named set of mechanics, each
 * lowered by one file of this folder (B725: hearts, tracker, head start; B726: elimination, fall
 * out, floor, team base, generators, shop, border, kit on). The win conditions are the round's
 * (`../round.ts`, B724). B721 made this index and a stub per mechanic so that no later brief
 * edits it; the contract types below are shared by the round engine and every mechanic. B741
 * added batch 2's eleven mechanics the same way (start spots to voting, ADR 0132 D2): each file a
 * stub that lowers to nothing with a `*_LISTED` flag set to `false` until its brief (B746 to
 * B748) makes it work; {@link MECHANIC_LISTED} gathers the flags. B881 added batch 3's eight
 * (flag to own islands, ADR 0132 D12) the same way, each made to work by B884, B885, B887 or B888.
 */
import type { Element, JsonObject, OutputFile, TargetFacts } from '@msm/plugin-api';
import { lowerBorder } from './border';
import { CHECKPOINTS_LISTED, lowerCheckpoints } from './checkpoints';
import { DISGUISE_LISTED, lowerDisguise } from './disguise';
import { lowerElimination } from './elimination';
import { lowerFallOut } from './fall-out';
import { FLAG_LISTED, lowerFlag } from './flag';
import { lowerFloor } from './floor';
import { lowerGenerators } from './generators';
import { GRACE_LISTED, lowerGrace } from './grace';
import { lowerHeadStart } from './head-start';
import { HEALING_LISTED, lowerHealing } from './healing';
import { lowerHearts } from './hearts';
import { HILL_LISTED, lowerHill } from './hill';
import { KIT_CHOICE_LISTED, lowerKitChoice } from './kit-choice';
import { lowerKitOn } from './kit-on';
import { LOOT_REFILL_LISTED, lowerLootRefill } from './loot-refill';
import { lowerMines, MINES_LISTED } from './mines';
import { lowerOwnIslands, OWN_ISLANDS_LISTED } from './own-islands';
import { lowerPlots, PLOTS_LISTED } from './plots';
import { lowerRanks, RANKS_LISTED } from './ranks';
import { lowerSecretRoles, SECRET_ROLES_LISTED } from './secret-roles';
import { lowerSelling, SELLING_LISTED } from './selling';
import { lowerSeries, SERIES_LISTED } from './series';
import { lowerShop } from './shop';
import { lowerStartSpots, START_SPOTS_LISTED } from './start-spots';
import { lowerTeamBase } from './team-base';
import { lowerThemes, THEMES_LISTED } from './themes';
import { lowerTracker } from './tracker';
import { lowerVanishingFloor, VANISHING_FLOOR_LISTED } from './vanishing-floor';
import { lowerVoting, VOTING_LISTED } from './voting';

/** What every part of a game's lowering knows. */
export interface GameLoweringContext {
  /** The `msm:game` element being lowered. */
  readonly element: Element;
  /** The element's namespace, the generated functions' namespace. */
  readonly namespace: string;
  /** The facts of the target being exported for. */
  readonly target: TargetFacts;
}

/** Lowers one mechanic of a game (its entry in the game's `mechanics` list) to files. */
export type MechanicLowering = (mechanic: JsonObject, context: GameLoweringContext) => OutputFile[];

/**
 * The mechanic types this plugin knows (ADR 0132 D2, D12), in the Game Studio's order: batch 1's
 * eleven, then batch 2's eleven, then batch 3's eight (the schema's `MechanicType`, its
 * `MoreMechanicType`, then its `Batch3MechanicType`).
 */
export const MECHANIC_TYPES = Object.freeze([
  'hearts',
  'tracker',
  'head_start',
  'elimination',
  'fall_out',
  'floor',
  'team_base',
  'generators',
  'shop',
  'border',
  'kit_on',
  'start_spots',
  'loot_refill',
  'grace',
  'healing',
  'vanishing_floor',
  'checkpoints',
  'secret_roles',
  'disguise',
  'plots',
  'themes',
  'voting',
  'flag',
  'hill',
  'series',
  'kit_choice',
  'mines',
  'selling',
  'ranks',
  'own_islands',
] as const);

/** A mechanic type this plugin knows. */
export type MechanicType = (typeof MECHANIC_TYPES)[number];

/** The lowering of each mechanic type. */
export const MECHANIC_LOWERINGS: Readonly<Record<MechanicType, MechanicLowering>> = Object.freeze({
  hearts: lowerHearts,
  tracker: lowerTracker,
  head_start: lowerHeadStart,
  elimination: lowerElimination,
  fall_out: lowerFallOut,
  floor: lowerFloor,
  team_base: lowerTeamBase,
  generators: lowerGenerators,
  shop: lowerShop,
  border: lowerBorder,
  kit_on: lowerKitOn,
  start_spots: lowerStartSpots,
  loot_refill: lowerLootRefill,
  grace: lowerGrace,
  healing: lowerHealing,
  vanishing_floor: lowerVanishingFloor,
  checkpoints: lowerCheckpoints,
  secret_roles: lowerSecretRoles,
  disguise: lowerDisguise,
  plots: lowerPlots,
  themes: lowerThemes,
  voting: lowerVoting,
  flag: lowerFlag,
  hill: lowerHill,
  series: lowerSeries,
  kit_choice: lowerKitChoice,
  mines: lowerMines,
  selling: lowerSelling,
  ranks: lowerRanks,
  own_islands: lowerOwnIslands,
});

/**
 * Whether each mechanic is offered and lowers for real: batch 1's always, batch 2's and batch 3's
 * once its brief sets the flag in the mechanic's file (B741 and B881 made them all `false`). An unlisted mechanic
 * lowers to nothing and its check reports `games.not-ready`.
 */
export const MECHANIC_LISTED: Readonly<Record<MechanicType, boolean>> = Object.freeze({
  hearts: true,
  tracker: true,
  head_start: true,
  elimination: true,
  fall_out: true,
  floor: true,
  team_base: true,
  generators: true,
  shop: true,
  border: true,
  kit_on: true,
  start_spots: START_SPOTS_LISTED,
  loot_refill: LOOT_REFILL_LISTED,
  grace: GRACE_LISTED,
  healing: HEALING_LISTED,
  vanishing_floor: VANISHING_FLOOR_LISTED,
  checkpoints: CHECKPOINTS_LISTED,
  secret_roles: SECRET_ROLES_LISTED,
  disguise: DISGUISE_LISTED,
  plots: PLOTS_LISTED,
  themes: THEMES_LISTED,
  voting: VOTING_LISTED,
  flag: FLAG_LISTED,
  hill: HILL_LISTED,
  series: SERIES_LISTED,
  kit_choice: KIT_CHOICE_LISTED,
  mines: MINES_LISTED,
  selling: SELLING_LISTED,
  ranks: RANKS_LISTED,
  own_islands: OWN_ISLANDS_LISTED,
});

const isMechanicType = (value: unknown): value is MechanicType =>
  typeof value === 'string' && (MECHANIC_TYPES as readonly string[]).includes(value);

/**
 * Lowers one mechanic by its `type`; a type this plugin does not know lowers to nothing (the
 * game's validator reports it, B724).
 */
export function lowerMechanic(mechanic: JsonObject, context: GameLoweringContext): OutputFile[] {
  const type = mechanic.type;
  return isMechanicType(type) ? MECHANIC_LOWERINGS[type](mechanic, context) : [];
}
