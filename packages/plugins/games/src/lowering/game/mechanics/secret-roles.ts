/**
 * The mechanic `secret_roles` of `msm:game` (ADR 0132 D2; batch 2): roles dealt by tags, a title to each player, the leaks closed (K24, GL16). B741 made this file as a
 * stub so that the mechanics' index never changes again; B747 gives it its lowering and sets
 * {@link SECRET_ROLES_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `secret_roles` and its lowering is real: `false` until B747. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const SECRET_ROLES_LISTED = false;

/** Lowers the `secret_roles` mechanic: nothing yet (B747). */
export const lowerSecretRoles: MechanicLowering = (): OutputFile[] => [];
