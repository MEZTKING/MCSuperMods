/**
 * Quasi-connectivity (ADR 0138 D7; plan brief B1079): a part of a family `quasiConnectivity.parts`
 * names is also powered by what would power a part standing in the block above it, but it acts on
 * that power only when it gets a neighbour update (`actsOnlyOnANeighbourUpdate`, `wakesOn`), and
 * then holds its state until the next one (B900's `piston_qc` and `order_bud`: power appearing or
 * going two blocks away moves nothing until a block next to the part changes).
 *
 * The engine wakes the parts within two blocks of every change; it tells a part whether a block
 * right next to it changed (`PartContext.neighbourUpdated`). A change of the part's own direct
 * power always comes with an update in the game (whatever powers it touches it or a block next to
 * it), so a part whose direct power has just gone looks again too: this file keeps the direct
 * power each part last saw.
 *
 * @packageDocumentation
 */

import type { RedstonePartFamily } from '@msm/plugin-api';
import type { BlockPos } from '../../types.js';
import { type PartContext, step } from './part.js';

/** The direct power each quasi-connected part last saw, by engine and position. */
const lastDirect = new WeakMap<PartContext, Map<string, boolean>>();

const keyOf = (pos: BlockPos): string => `${pos.x},${pos.y},${pos.z}`;

/** Whether power reaches the block above `pos` (what would power a part standing there). */
export function poweredFromAbove(ctx: PartContext, pos: BlockPos): boolean {
  const above = step(pos, 1);
  if (!ctx.inBounds(above)) return false;
  return ctx.bestSignal(above, 0) > 0;
}

/** Whether a part of this family counts power from above at all (D7). */
export function quasiConnected(ctx: PartContext, family: RedstonePartFamily): boolean {
  return ctx.facts.quasiConnected(family);
}

/** What a quasi-connected part makes of its power now. */
export interface QuasiPower {
  /** Whether it acts as powered. */
  readonly powered: boolean;
  /** Whether it is powered from above only (What happened says so). */
  readonly fromAbove: boolean;
}

/**
 * Whether a part acts as powered now (see the file's comment): `direct` is the power it gets
 * itself, `isOn` the state it is in (a piston extended, a dropper triggered).
 */
export function quasiPower(
  ctx: PartContext,
  pos: BlockPos,
  family: RedstonePartFamily,
  direct: boolean,
  isOn: boolean,
): QuasiPower {
  if (!quasiConnected(ctx, family)) return { powered: direct, fromAbove: false };
  let seen = lastDirect.get(ctx);
  if (seen === undefined) {
    seen = new Map();
    lastDirect.set(ctx, seen);
  }
  const key = keyOf(pos);
  const was = seen.get(key);
  seen.set(key, direct);
  if (direct) return { powered: true, fromAbove: false };
  if (!ctx.facts.quasiWaitsForUpdate || ctx.neighbourUpdated(pos) || was === true) {
    const above = poweredFromAbove(ctx, pos);
    return { powered: above, fromAbove: above };
  }
  // No update reached it: it stays as it is.
  return { powered: isOn, fromAbove: false };
}

/** Whether the part counts as powered when its move or firing starts (direct or from above). */
export function poweredNow(
  ctx: PartContext,
  pos: BlockPos,
  family: RedstonePartFamily,
  direct: boolean,
): boolean {
  return direct || (quasiConnected(ctx, family) && poweredFromAbove(ctx, pos));
}

/** Forgets a part that is gone. */
export function forgetQuasi(ctx: PartContext, pos: BlockPos): void {
  lastDirect.get(ctx)?.delete(keyOf(pos));
}
