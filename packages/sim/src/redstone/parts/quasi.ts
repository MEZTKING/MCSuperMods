/**
 * Quasi-connectivity (ADR 0138 D7; plan briefs B1079 and B1092): a part of a family
 * `quasiConnectivity.parts` names (pistons, droppers and dispensers, B1076 R26) is also powered by
 * what would power a part standing in the block above it, but it acts on that power only when it
 * gets a neighbour update, and then holds its state until the next one (B900's `piston_qc` and
 * `order_bud`: power appearing or going two blocks away moves nothing until a block next to the
 * part changes).
 *
 * **What wakes it (B1076 R25, B1092).** The engine wakes the parts within two blocks of every
 * change and asks {@link quasiWakeCause} whether the change gave this part a neighbour update. A
 * change right next to the part is named by the facts' causes (`quasiConnectivity.wokenBy` and
 * `notWokenBy`): a block placed or broken beside it or in the space above it, dust beside it
 * changing strength and a note block beside it played wake it; a lamp beside it lighting and an
 * observer beside it firing with its output elsewhere do not; a block placed beside the space
 * above or diagonally does not. A part's own update reaches further, as R25's `qc_sources` lanes
 * measured: dust and a torch reach every block within two steps (dust or a torch pointing into the
 * space above moves the part at once), a repeater, a comparator and an observer the block in front
 * of them and the blocks beside that one (a repeater into the space above moves it a tick after
 * the repeater turns on), a lever or a button the blocks beside it and beside the block it is on.
 *
 * A change of the part's own direct power always comes with an update in the game (whatever
 * powers it touches it or a block next to it), so a part whose direct power has just gone looks
 * again too: this file keeps the direct power each part last saw.
 *
 * @packageDocumentation
 */

import type { RedstonePartFamily, RedstoneQuasiWakeCause } from '@msm/plugin-api';
import type { BlockPos, BlockState } from '../../types.js';
import type { RedstoneFactsIndex } from '../facts.js';
import { type Dir, dirOf, opposite, type PartContext, step } from './part.js';
import { supportOf } from './piston-structure.js';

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

/** A block that changed, as {@link quasiWakeCause} reads it. */
export interface ChangedBlock {
  /** Where it changed. */
  readonly pos: BlockPos;
  /** Its state now, or the state it had when it is gone (air). */
  readonly state: BlockState | null;
  /** Whether a block was placed, broken or replaced (not only a property changed). */
  readonly replaced: boolean;
}

/**
 * What a change at `changed` is to a quasi-connected part at `part` (see the file's comment): one
 * of the facts' causes, `own_update` when the changed part's own update reaches it (dust, a torch,
 * a diode, an observer's front, a lever's block), or `undefined` when it gives the part no
 * neighbour update.
 */
export function quasiWakeCause(
  facts: RedstoneFactsIndex,
  part: BlockPos,
  changed: ChangedBlock,
): RedstoneQuasiWakeCause | 'own_update' | undefined {
  const at = changed.pos;
  const dx = Math.abs(at.x - part.x);
  const dy = Math.abs(at.y - part.y);
  const dz = Math.abs(at.z - part.z);
  const distance = dx + dy + dz;
  if (distance === 0) return 'own_update';
  const state = changed.state;
  const family = state === null ? undefined : facts.familyOf(state.name);
  if (
    state !== null &&
    family !== undefined &&
    reaches(family, state, at, part, changed.replaced)
  ) {
    return 'own_update';
  }
  const above = step(part, 1);
  if (distance === 1) {
    if (changed.replaced || family === undefined) {
      return at.y > part.y ? 'block_placed_or_broken_above' : 'block_placed_or_broken_beside';
    }
    switch (family) {
      case 'lamp':
        return 'lamp_beside';
      case 'observer':
        return 'observer_beside_firing_elsewhere';
      case 'dust':
        return 'dust_beside_changes';
      case 'note_block':
        return 'note_block_beside_played';
      case 'repeater':
      case 'comparator':
        // A diode tells only the block in front of it and the blocks beside that one.
        return undefined;
      default:
        return 'block_placed_or_broken_beside';
    }
  }
  if (!changed.replaced) return undefined;
  if (Math.abs(at.x - above.x) + Math.abs(at.y - above.y) + Math.abs(at.z - above.z) === 1) {
    return 'block_beside_the_block_above';
  }
  return dx <= 1 && dy <= 1 && dz <= 1 ? 'diagonal_block' : undefined;
}

/** Whether a changed part's own update reaches `part` (see the file's comment). */
function reaches(
  family: RedstonePartFamily,
  state: BlockState,
  at: BlockPos,
  part: BlockPos,
  replaced: boolean,
): boolean {
  const near = (a: BlockPos, b: BlockPos) =>
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) <= 1;
  switch (family) {
    case 'dust':
    case 'torch':
      // Within two steps (the caller only asks for those).
      return true;
    case 'repeater':
    case 'comparator':
    case 'observer': {
      if (replaced) return false;
      const facing = dirOf(state.properties.facing);
      if (facing === undefined) return false;
      // A diode's `facing` names its input side; an observer's the side it watches.
      const front: Dir = opposite(facing);
      return near(step(at, front), part);
    }
    case 'lever':
    case 'button': {
      if (replaced) return false;
      const support = supportOf(family, state, at);
      return near(at, part) || (support !== undefined && near(support, part));
    }
    default:
      return false;
  }
}

/** Whether a change wakes a quasi-connected part (see {@link quasiWakeCause}). */
export function quasiWoken(
  facts: RedstoneFactsIndex,
  part: BlockPos,
  changed: ChangedBlock,
): boolean {
  const cause = quasiWakeCause(facts, part, changed);
  if (cause === undefined) return false;
  return cause === 'own_update' || facts.quasiWakes(cause);
}
