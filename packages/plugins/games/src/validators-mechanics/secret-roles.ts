/**
 * The checks of the `secret_roles` mechanic of `msm:game` (ADR 0132 D2; B747, the B740 spike's K24
 * and limits GL16, GL17). Codes:
 *
 * - `games.secret-roles.unknown-role` (error): a secret role, or a title's role, that is not one
 *   of the game's roles.
 * - `games.secret-roles.on-team` (warning): a secret role whose players join a team: everyone sees
 *   teams.
 * - `games.secret-roles.give-without-slot` (warning): a kit the game gives (a role's, or
 *   `kit_on`'s) has an item without a slot, given by `give`, which others see flying to the
 *   player (GL17).
 * - `games.secret-roles.loud` (warning): `quiet` is off, so advancement and death messages can
 *   give a role away (GL16).
 * - `games.secret-roles.no-rule` (warning): the target lists no game rule the mechanic turns off
 *   (`show_advancement_messages`, `show_death_messages`, `keep_inventory`).
 * - `games.secret-roles.no-title` (info): a secret role whose players are shown no title.
 */
import type { Element, JsonObject, Problem } from '@msm/plugin-api';
import { readKitOn } from '../lowering/game/mechanics/kit-on';
import { KEEP_RULE, QUIET_RULES, readSecretRoles } from '../lowering/game/mechanics/secret-roles';
import { readGame } from '../lowering/game/names';
import { dataOf, isRecord } from '../lowering/shared-functions';
import type { MechanicCheck } from './index';

/** Every code the secret roles check reports. */
export const SECRET_ROLES_PROBLEM_CODES = Object.freeze([
  'games.secret-roles.unknown-role',
  'games.secret-roles.on-team',
  'games.secret-roles.give-without-slot',
  'games.secret-roles.loud',
  'games.secret-roles.no-rule',
  'games.secret-roles.no-title',
] as const);

type Code = (typeof SECRET_ROLES_PROBLEM_CODES)[number];

/** The items of a kit that have no slot, by their index in the kit's `items`. */
export function itemsWithoutSlot(kit: Element): number[] {
  const items = dataOf(kit.data).items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((one, i) =>
    isRecord(one) &&
    typeof one.item === 'string' &&
    (typeof one.slot !== 'string' || one.slot === '')
      ? [i]
      : [],
  );
}

/** Checks one `secret_roles` mechanic. */
export const checkSecretRoles: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const report = (severity: Problem['severity'], code: Code, at: string, message: string) => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const model = readGame(game);
  const settings = readSecretRoles(mechanic);
  const roles = new Map(model.roles.map((role) => [role.id, role]));
  const listed = Array.isArray(mechanic.roles) ? mechanic.roles : [];
  listed.forEach((id, i) => {
    const role = typeof id === 'string' ? roles.get(id) : undefined;
    if (role === undefined) {
      report(
        'error',
        'games.secret-roles.unknown-role',
        `/roles/${i}`,
        `${JSON.stringify(id)} is not one of this game's roles. Pick one of its roles.`,
      );
      return;
    }
    if (role.team !== undefined) {
      report(
        'warning',
        'games.secret-roles.on-team',
        `/roles/${i}`,
        `The ${role.name} players join the team ${role.team}, and everyone sees who is on a team: leave the role without a team.`,
      );
    }
    if (!settings.titles.some((entry) => entry.role === role.id)) {
      report(
        'info',
        'games.secret-roles.no-title',
        '/titles',
        `The ${role.name} players are shown no title when a round starts (they are still told their role in the chat).`,
      );
    }
  });
  const titles = Array.isArray(mechanic.titles) ? mechanic.titles : [];
  titles.forEach((entry, i) => {
    if (!isRecord(entry) || typeof entry.role !== 'string' || roles.has(entry.role)) return;
    report(
      'error',
      'games.secret-roles.unknown-role',
      `/titles/${i}/role`,
      `${JSON.stringify(entry.role)} is not one of this game's roles. Pick one of its roles.`,
    );
  });
  // The kits the game gives: each role's, and kit_on's.
  const kitIds = new Set<string>();
  for (const role of model.roles) if (role.kit !== undefined) kitIds.add(role.kit);
  for (const one of model.mechanics.filter((entry) => entry.type === 'kit_on')) {
    const { start, respawn } = readKitOn(one);
    if (start !== undefined) kitIds.add(start);
    if (respawn !== undefined) kitIds.add(respawn);
  }
  for (const id of kitIds) {
    const kit = input.elements.find((one) => one.kind === 'msm:kit' && one.id === id);
    if (kit === undefined || itemsWithoutSlot(kit).length === 0) continue;
    report(
      'warning',
      'games.secret-roles.give-without-slot',
      '',
      `The kit ${kit.id} gives an item without a slot. Others see an item without a slot flying to the player: give each item a slot in the kit.`,
    );
  }
  if (!settings.quiet) {
    report(
      'warning',
      'games.secret-roles.loud',
      '/quiet',
      'Advancement and death messages stay on, so a message can give a role away (an advancement for a bow, a death message naming the killer).',
    );
  }
  const rules = input.target.gameRules?.forGames ?? [];
  const missing = [...(settings.quiet ? QUIET_RULES : []), KEEP_RULE].filter(
    (rule) => !rules.includes(rule),
  );
  if (missing.length > 0) {
    report(
      'warning',
      'games.secret-roles.no-rule',
      '',
      `This version of Minecraft lists no game rule ${missing.join(', ')}, so the game cannot turn it off for a round.`,
    );
  }
  return problems;
};
