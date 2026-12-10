/**
 * The checks of the `disguise` mechanic of `msm:game` (ADR 0132 D2; B748, the B740 spike's K22
 * and limit GL15). Codes:
 *
 * - `games.disguise.unknown-role` (error): the hiders' role, or the role a found hider joins, is
 *   not one of the game's roles (or both are the same); nothing is lowered.
 * - `games.disguise.no-look` (error): a block look with no block, or a mob look with no mob.
 * - `games.disguise.no-seekers` (error): found hiders join the seekers, but no seekers' role is
 *   picked.
 * - `games.disguise.no-team` (warning): an arrow or a hit on the body finds a hider only when the
 *   seekers' role has a team (the hurt is matched by the attacker's team).
 * - `games.disguise.name-tags` (warning): the hiders' names float above their disguise: their role
 *   has no team, or its team shows name tags to the other teams.
 * - `games.disguise.hider-kit` (warning): the hiders' role has a kit, but a disguise takes every
 *   item away (a held item would float in the air, GL15).
 */
import type { Element, JsonObject, Problem } from '@msm/plugin-api';
import { readDisguise } from '../lowering/game/mechanics/disguise';
import { readGame } from '../lowering/game/names';
import { isRecord } from '../lowering/shared-functions';
import type { MechanicCheck } from './index';

/** Every code the disguise check reports. */
export const DISGUISE_PROBLEM_CODES = Object.freeze([
  'games.disguise.unknown-role',
  'games.disguise.no-look',
  'games.disguise.no-seekers',
  'games.disguise.no-team',
  'games.disguise.name-tags',
  'games.disguise.hider-kit',
] as const);

/** The name tag settings that hide a hider's name from the seekers. */
const HIDDEN_NAMES: readonly string[] = ['never', 'hideForOtherTeams'];

/** Checks one `disguise` mechanic. */
export const checkDisguise: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const report = (
    severity: Problem['severity'],
    code: (typeof DISGUISE_PROBLEM_CODES)[number],
    field: string,
    message: string,
  ): void => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/${field}`,
      message,
    });
  };
  const model = readGame(game);
  const settings = readDisguise(mechanic);
  const hider = model.roles.find((role) => role.id === settings.role);
  if (hider === undefined) {
    report(
      'error',
      'games.disguise.unknown-role',
      'role',
      `The game has no role "${settings.role}" to disguise. Pick its hiders' role.`,
    );
  }
  if (settings.as === 'block' && settings.block === '') {
    report('error', 'games.disguise.no-look', 'block', 'Pick the block the hiders look like.');
  }
  if (settings.as === 'mob' && settings.mob === '') {
    report('error', 'games.disguise.no-look', 'mob', 'Pick the mob the hiders look like.');
  }
  const seeker =
    settings.seekerRole === undefined
      ? undefined
      : model.roles.find((role) => role.id === settings.seekerRole);
  if (settings.seekerRole !== undefined && (seeker === undefined || seeker.id === settings.role)) {
    report(
      'error',
      'games.disguise.unknown-role',
      'seeker_role',
      `"${settings.seekerRole}" is not one of the game's other roles. Pick the seekers' role.`,
    );
  } else if (settings.whenFound === 'seeker' && settings.seekerRole === undefined) {
    report(
      'error',
      'games.disguise.no-seekers',
      'seeker_role',
      'A found hider joins the seekers: pick the seekers’ role.',
    );
  }
  const byHurt = settings.foundBy.includes('arrow') || settings.foundBy.includes('body_hit');
  if (byHurt && seeker?.team === undefined) {
    report(
      'warning',
      'games.disguise.no-team',
      'found_by',
      'An arrow or a hit on the hider finds them only when the seekers’ role has a team. Give the seekers a team, or find hiders by a hit on their disguise.',
    );
  }
  if (hider !== undefined) {
    const team = hider.team === undefined ? undefined : teamOf(input.elements, hider.team);
    const tags = team !== undefined && isRecord(team.data) ? team.data.name_tags : undefined;
    if (team === undefined || typeof tags !== 'string' || !HIDDEN_NAMES.includes(tags)) {
      report(
        'warning',
        'games.disguise.name-tags',
        'role',
        team === undefined
          ? `The ${hider.name} have no team, so their names float above their disguise. Give them a team that hides name tags.`
          : `The ${hider.name}' team shows their names above their disguise. Set its name tags to "never".`,
      );
    }
    if (hider.kit !== undefined) {
      report(
        'warning',
        'games.disguise.hider-kit',
        'role',
        `The ${hider.name} get a kit, but a disguise takes every item away (a held item would float in the air).`,
      );
    }
  }
  return problems;
};

/** The project's `msm:team` element `id`. */
const teamOf = (elements: readonly Element[], id: string): Element | undefined =>
  elements.find((one) => one.kind === 'msm:team' && one.id === id);
