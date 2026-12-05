/**
 * The mechanic `healing` of `msm:game` (ADR 0132 D2; B746, the B740 spike's K24 and K31): whether
 * health comes back by itself, and where everyone's health is shown.
 *
 * - `natural: false` turns the game rule `natural_health_regeneration` off while a round is
 *   played (K31: no health back in 200 ticks with it off, 4.5 with it on), and back to what the
 *   round found when it ends or is stopped (B883: recorded at the start); only golden apples,
 *   potions and the like heal (UHC);
 * - `under_names` shows each player's health under their name (`setdisplay below_name`, K24: it
 *   reaches everyone, as wanted), `in_list` in the player list as hearts; both from the
 *   objective `<ns>.msm_health` of the criterion `health` (the health points rounded up), made
 *   at every load and shown when a round starts. The slots are emptied when the round ends or is
 *   stopped (B883, the B880 spike's K46), unless the game keeps its display slots
 *   (`keeps: ["display_slots"]`).
 *
 * The game rule is a version fact (`TargetFacts.gameRules.forGames`): on a target without it the
 * rule's lines are left out and the check says so.
 *
 * Functions under `<ns>:msm_games/game/<path>/healing/`: `load` (the objective, at every load,
 * when health is shown), `start` (hook `started`), `hand_back` (hooks `ended`, `stopped`, when
 * the rule is turned off or a slot is to be emptied).
 */
import type { Element, JsonObject, OutputFile, TargetFacts } from '@msm/plugin-api';
import { dataOf } from '../../shared-functions';
import { clearDisplayLine, putBackRule, recordRule } from '../hand-back';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  IdList,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
  plain,
} from './kill-pair';

/**
 * Whether the Game Studio offers `healing` and its lowering is real (B746). While it was
 * `false`, a game that had it lowered nothing for it and its check reported one info problem.
 */
export const HEALING_LISTED = true;

/** The game rule that lets health come back by itself. */
export const REGENERATION_RULE = 'natural_health_regeneration';

/** The objective path of everyone's health: `<ns>.msm_health`. */
export const HEALTH_OBJECTIVE = 'health';

/** Whether the target names the regeneration rule among the game types' rules. */
export const hasRegenerationRule = (target: TargetFacts): boolean =>
  target.gameRules?.forGames?.includes(REGENERATION_RULE) === true;

/** The settings of a `healing` mechanic, with the schema's meaning of each. */
export interface HealingSettings {
  readonly natural: boolean;
  readonly underNames: boolean;
  readonly inList: boolean;
}

/** Reads a `healing` mechanic (a missing field is the vanilla game's: healing, nothing shown). */
export function readHealing(mechanic: JsonObject): HealingSettings {
  return {
    natural: mechanic.natural !== false,
    underNames: mechanic.under_names === true,
    inList: mechanic.in_list === true,
  };
}

/** Lowers the `healing` mechanic. */
export const lowerHealing: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, form, target, namespace } = build;
  const { natural, underNames, inList } = readHealing(mechanic);
  const rule = !natural && hasRegenerationRule(target);
  const shown = underNames || inList;
  const health = mechanicObjective(namespace, HEALTH_OBJECTIVE);
  const start: string[] = [];
  const files: OutputFile[] = [];
  if (rule) {
    start.push(
      recordRule(build, REGENERATION_RULE),
      form('game_rule', { rule: REGENERATION_RULE, rule_value: 'false' }),
    );
  }
  if (underNames) start.push(form('objective_display', { slot: 'below_name', objective: health }));
  if (inList) start.push(form('objective_display', { slot: 'list', objective: health }));
  if (shown) {
    files.push(
      ...build.loadFiles('healing/load', [
        form('objective_add', {
          objective: health,
          criterion: 'health',
          display_name: plain('Health', { color: 'red' }),
        }),
        form('objective_render_type', { objective: health, render_type: 'hearts' }),
      ]),
    );
  }
  if (start.length > 0) {
    files.push(
      build.file('healing/start', start),
      build.hookFile('started', [names.fn('healing/start')]),
    );
  }
  const handBack = [
    ...(rule ? putBackRule(build, REGENERATION_RULE) : []),
    ...(build.keeps('display_slots')
      ? []
      : [
          ...(underNames ? [clearDisplayLine(build, 'below_name')] : []),
          ...(inList ? [clearDisplayLine(build, 'list')] : []),
        ]),
  ];
  if (handBack.length > 0) {
    files.push(
      build.file('healing/hand_back', handBack),
      build.hookFile('ended', [names.fn('healing/hand_back')]),
      build.hookFile('stopped', [names.fn('healing/hand_back')]),
    );
  }
  return files;
};

/** Whether the game element keeps its display slots (`keeps: ["display_slots"]`). */
const keepsSlots = (element: Element): boolean => {
  const keeps = dataOf(element.data).keeps;
  return Array.isArray(keeps) && keeps.includes('display_slots');
};

/** The ids the `healing` mechanic writes, for `gamesGeneratedIds` (every built-in target has the rule). */
export const healingGeneratedIds: MechanicIds = (mechanic, element) => {
  const { natural, underNames, inList } = readHealing(mechanic);
  const shown = underNames || inList;
  const names = namesOf(element);
  const functions: string[] = [];
  const hooks: string[] = [];
  if (shown) functions.push('load');
  if (!natural || shown) {
    functions.push('start');
    hooks.push('started');
  }
  if (!natural || (shown && !keepsSlots(element))) {
    functions.push('hand_back');
    hooks.push('ended', 'stopped');
  }
  const list = addGameIds(
    new IdList(),
    names,
    functions.map((name) => `healing/${name}`),
    hooks,
    shown,
  );
  if (shown) list.add('objective', mechanicObjective(names.namespace, HEALTH_OBJECTIVE));
  return list.done();
};
