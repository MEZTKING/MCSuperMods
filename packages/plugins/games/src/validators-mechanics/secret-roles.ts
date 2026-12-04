/**
 * The checks of the `secret_roles` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B747 fills it. While {@link SECRET_ROLES_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { SECRET_ROLES_LISTED } from '../lowering/game/mechanics/secret-roles';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `secret_roles` mechanic. */
export const checkSecretRoles: MechanicCheck = (
  _mechanic: JsonObject,
  { game, path },
): Problem[] => (SECRET_ROLES_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Secret roles')]);
