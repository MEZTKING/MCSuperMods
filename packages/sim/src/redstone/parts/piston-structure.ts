/**
 * What a piston moves (ADR 0138 D8 and D10; plan brief B1079): a pure resolver from the world, a
 * piston, its facing and whether it extends to the blocks that move, the blocks that break, or
 * the reason nothing moves; and the parts that drop off a block that moves away.
 *
 * **The structure (D8).** The block in front of the head (extending) or the block in front of the
 * head's place (a sticky piston pulling back) starts it. Every block in the structure pushes the
 * block in front of it in the direction of travel: air ends the line, a block the piston breaks
 * (`pistonTreats`) breaks, a block that will not move stops the push, any other block joins. A
 * sticky block (`pistons.sticking.blocks`) also takes every touching block that will move with it,
 * but a block it is named not to stick to (`notTogether`: slime and honey) and, when
 * `pullsGroundBelow` is false, the block under it; a touching block that will not move is left
 * behind unless `immovableNeighbourStopsPush` says it stops the push, and a touching block the
 * piston would break is left where it is. What a sticky block takes joins the structure like any
 * block, so a structure grows block by block. The whole structure counts toward
 * `pistons.pushLimit` (R8: 12 move, a 13th stops the push; R28: the blocks it breaks do not
 * count). A sticky block leaves a touching block the sweep says it does not drag
 * (`slimePullTreats`, R30: glazed terracotta) and an extended piston (it will not move), and takes a
 * retracted one (R29). A pull starts only with a block the sweep says is pulled (`pullTreats`).
 * Project blocks answer by their type through `project` (`projectOutcome`, D9). A that would leave the area
 * stops the push there (RL14: in Minecraft it may keep going). Without the sticking facts sticky
 * blocks move like any block and their pulling is said.
 *
 * **Parts on a moved block (D10).** A part that stands on or hangs from a block that moves away
 * drops when its family's `attached` facts name the face of that block it is on (`top`, `side`,
 * `bottom`), `dropsAfterTicks` after the move starts. A piston's base that extends stops being
 * whole on every side but its back, so the parts on those faces drop the same way (the
 * `conductors_lever` trace: a lever on the side of a piston drops as it pushes).
 *
 * Every number, list and rule comes from `TargetFacts.redstone` (D3); nothing here names a block.
 *
 * @packageDocumentation
 */

import type {
  RedstoneAttachedCarrier,
  RedstoneAttachedFace,
  RedstoneAttachedKind,
  RedstoneAttachedOutcome,
  RedstoneAttachedPlace,
  RedstonePartFamily,
} from '@msm/plugin-api';
import type { BlockPos, BlockState } from '../../types.js';
import type { ProjectPushAnswers, RedstoneFactsIndex } from '../facts.js';
import { DIRS, type Dir, dirOf, opposite, step } from './part.js';

/** What the resolver reads of the world. */
export interface StructureWorld {
  readonly facts: RedstoneFactsIndex;
  /** The project's own blocks, for what a piston does to them (`pistons.sweep.project`, D9). */
  readonly project?: ProjectPushAnswers | undefined;
  get(pos: BlockPos): BlockState | null;
  inBounds(pos: BlockPos): boolean;
}

/** One moved block: where it was, where it lands and its state. */
export interface MovedBlock {
  readonly from: BlockPos;
  readonly to: BlockPos;
  readonly state: BlockState;
}

/** Why nothing moves. */
export type StructureStop = 'too_many' | 'will_not_move' | 'edge';

/** What a piston move does, or why it cannot. */
export type StructurePlan =
  | {
      readonly ok: true;
      /** The moved blocks, in the order they joined the structure. */
      readonly moves: readonly MovedBlock[];
      /** The blocks the move breaks. */
      readonly breaks: readonly BlockPos[];
      /** Whether a sticky block took a neighbour with it. */
      readonly stuck: boolean;
    }
  | {
      readonly ok: false;
      readonly why: StructureStop;
      /** The block that will not move, where one stopped the push. */
      readonly at?: BlockPos;
    };

const keyOf = (pos: BlockPos): string => `${pos.x},${pos.y},${pos.z}`;
const same = (a: BlockPos, b: BlockPos): boolean => a.x === b.x && a.y === b.y && a.z === b.z;

/**
 * The blocks a piston at `piston` facing `facing` moves when it extends, or, `extending` false,
 * the blocks a sticky piston pulls back (see the file's comment). A pull that cannot move its
 * structure moves nothing (the caller retracts without it).
 */
export function resolveStructure(
  world: StructureWorld,
  piston: BlockPos,
  facing: Dir,
  extending: boolean,
): StructurePlan {
  const { facts } = world;
  const sticking = facts.facts.pistons.sticking;
  const limit = facts.facts.pistons.pushLimit;
  const travel: Dir = extending ? facing : opposite(facing);
  const head = step(piston, facing);
  const start = extending ? head : step(piston, facing, 2);
  /** Cells that are the piston's own: the base, and the head's place while it pulls back. */
  const own = (pos: BlockPos) => same(pos, piston) || same(pos, head);
  const empty = { ok: true as const, moves: [], breaks: [], stuck: false };
  if (!world.inBounds(start)) return extending ? { ok: false, why: 'edge' } : empty;
  const first = world.get(start);
  if (first === null) return empty;
  const { project } = world;
  if (!extending) {
    // A pull takes the block the head holds only where the sweep says it is pulled (R30).
    if (facts.pullTreats(first, project) !== 'moves') return empty;
  }
  const firstTreat = facts.pistonTreats(first, project);
  if (firstTreat !== 'moves') {
    if (!extending) return empty;
    if (firstTreat === 'stays') return { ok: false, why: 'will_not_move', at: start };
    return {
      ok: true,
      moves: [],
      breaks: withUpperHalves(world, [start], new Set()),
      stuck: false,
    };
  }

  const structure = new Map<string, MovedBlock>();
  const breaks = new Map<string, BlockPos>();
  const queue: BlockPos[] = [];
  let stuck = false;
  const join = (pos: BlockPos, state: BlockState): void => {
    structure.set(keyOf(pos), { from: pos, to: step(pos, travel), state });
    queue.push(pos);
  };
  join(start, first);
  for (let i = 0; i < queue.length; i++) {
    const pos = queue[i] as BlockPos;
    const state = (structure.get(keyOf(pos)) as MovedBlock).state;
    // The block in front of it, in the direction of travel.
    const front = step(pos, travel);
    const vacated = !extending && same(front, head);
    if (!structure.has(keyOf(front)) && !vacated) {
      if (same(front, piston)) return { ok: false, why: 'will_not_move' };
      if (!world.inBounds(front)) return { ok: false, why: 'edge' };
      const ahead = world.get(front);
      if (ahead !== null) {
        // A part on the face the block is pushed into breaks or stops the push (R31).
        const onFront = attachedOutcomeOf(world, pos, state, front, ahead, travel, travel);
        const treat =
          onFront === 'stops_push'
            ? 'stays'
            : onFront === 'breaks' || onFront === 'drops'
              ? 'breaks'
              : facts.pistonTreats(ahead, project);
        if (treat === 'stays') return { ok: false, why: 'will_not_move', at: front };
        if (treat === 'breaks') breaks.set(keyOf(front), front);
        else join(front, ahead);
      }
    }
    // A sticky block takes the blocks touching it.
    if (!facts.isSticky(state)) continue;
    for (const d of DIRS) {
      if (d === travel) continue;
      if (d === 0 && sticking?.pullsGroundBelow === false) continue;
      const next = step(pos, d);
      const key = keyOf(next);
      if (structure.has(key) || breaks.has(key) || own(next) || !world.inBounds(next)) continue;
      const other = world.get(next);
      if (other === null || !facts.sticksTo(state, other)) continue;
      // A part on the sticky block does what R31 measured: it rides it (`moves`) or is left to
      // `droppingOff` (drops or stays).
      const riding = attachedOutcomeOf(world, pos, state, next, other, d, travel);
      if (riding !== undefined) {
        if (riding === 'moves') {
          stuck = true;
          join(next, other);
        }
        continue;
      }
      const treat = facts.pistonTreats(other, project);
      if (treat === 'stays') {
        if (sticking?.immovableNeighbourStopsPush === true)
          return { ok: false, why: 'will_not_move', at: next };
        continue;
      }
      if (treat === 'breaks') continue;
      // A block the sweep names as not dragged by a sticky block stays (R30: glazed terracotta);
      // another sticky block is held back only by `notTogether`, asked above.
      if (!facts.isSticky(other) && facts.slimePullTreats(other, project) !== 'moves') continue;
      stuck = true;
      join(next, other);
    }
    if (structure.size > limit) return { ok: false, why: 'too_many' };
  }
  if (structure.size > limit) return { ok: false, why: 'too_many' };
  // A block the structure breaks that also moves (pushed in by one block, stuck to another) moves.
  for (const key of structure.keys()) breaks.delete(key);
  const broken = withUpperHalves(world, [...breaks.values()], new Set(structure.keys()));
  return { ok: true, moves: [...structure.values()], breaks: broken, stuck };
}

/**
 * The blocks a move breaks with the upper half of each door whose lower half it breaks: the game
 * breaks both halves in the same tick (the parity case `piston_movers`, B1186). Only doors: what
 * the game does to the other half of a tall plant, or to a bed's other part, when a push breaks
 * one is not recorded yet, and a push that breaks a door's upper half is not either. An upper half
 * that moves or already breaks is left to that.
 */
function withUpperHalves(
  world: StructureWorld,
  breaks: readonly BlockPos[],
  moving: ReadonlySet<string>,
): BlockPos[] {
  const out = [...breaks];
  const taken = new Set([...breaks.map(keyOf), ...moving]);
  for (const at of breaks) {
    const state = world.get(at);
    if (state === null || state.properties.half !== 'lower') continue;
    if (world.facts.familyOf(state.name) !== 'door') continue;
    const above = step(at, 1);
    if (!world.inBounds(above) || taken.has(keyOf(above))) continue;
    const upper = world.get(above);
    if (upper === null || upper.name !== state.name || upper.properties.half !== 'upper') continue;
    taken.add(keyOf(above));
    out.push(above);
  }
  return out;
}

/** The face of a block a part is on, seen from that block: the part is `d` from it. */
export function faceToward(d: Dir): RedstoneAttachedFace {
  return d === 1 ? 'top' : d === 0 ? 'bottom' : 'side';
}

/**
 * The block a part stands on or hangs from and its direction from the part, or `undefined` for
 * a part that needs no block (by the block state's own properties: `face` and `facing` for
 * levers and buttons, `facing` for wall torches and tripwire hooks, the block below for the rest
 * that stand).
 */
export function supportOf(
  family: RedstonePartFamily,
  state: BlockState,
  pos: BlockPos,
): BlockPos | undefined {
  const facing = dirOf(state.properties.facing);
  switch (family) {
    case 'lever':
    case 'button': {
      const face = state.properties.face;
      if (face === 'floor') return step(pos, 0);
      if (face === 'ceiling') return step(pos, 1);
      return facing === undefined ? undefined : step(pos, opposite(facing));
    }
    case 'torch':
      // A wall torch says where it faces; a standing one has no `facing`.
      return facing === undefined ? step(pos, 0) : step(pos, opposite(facing));
    case 'tripwire':
      if (!state.name.endsWith('_hook')) return undefined;
      return facing === undefined ? undefined : step(pos, opposite(facing));
    case 'door':
      return state.properties.half === 'upper' ? undefined : step(pos, 0);
    case 'dust':
    case 'repeater':
    case 'comparator':
    case 'plate':
    case 'rail':
      return step(pos, 0);
    default:
      return undefined;
  }
}

/** The moved block a part is on, as R31 names it (`attached.outcomes`' carriers). */
export function carrierOf(state: BlockState): RedstoneAttachedCarrier {
  const id = state.name.replace(/^minecraft:/, '');
  return id === 'slime_block' || id === 'honey_block' ? id : 'block';
}

/**
 * Where a part `d` from a block moving toward `travel` is (R31's places): on the face it is
 * pushed into (`front`), on top, below (`bottom`) or at a side; `undefined` at its back (the
 * piston's side).
 */
export function attachedPlaceOf(d: Dir, travel: Dir): RedstoneAttachedPlace | undefined {
  if (d === travel) return 'front';
  if (d === opposite(travel)) return undefined;
  return d === 1 ? 'top' : d === 0 ? 'bottom' : 'side';
}

/**
 * The block an attached part of R31's kind stands on or hangs from, by its state's own properties
 * (`face` and `facing` for levers and buttons, `facing` for wall torches, wall signs, ladders and
 * hooks, `hanging` for lanterns, above a hanging sign, below the rest), or `undefined` for the
 * upper half of a door.
 */
export function supportOfKind(
  kind: RedstoneAttachedKind,
  state: BlockState,
  pos: BlockPos,
): BlockPos | undefined {
  const facing = dirOf(state.properties.facing);
  switch (kind) {
    case 'lever':
    case 'button':
      return supportOf('lever', state, pos);
    case 'redstone_torch':
    case 'sign':
      return facing === undefined ? step(pos, 0) : step(pos, opposite(facing));
    case 'ladder':
    case 'tripwire_hook':
      return facing === undefined ? undefined : step(pos, opposite(facing));
    case 'hanging_sign':
      return step(pos, 1);
    case 'lantern':
      return state.properties.hanging === 'true' ? step(pos, 1) : step(pos, 0);
    case 'door':
      return state.properties.half === 'upper' ? undefined : step(pos, 0);
    default:
      return step(pos, 0);
  }
}

/**
 * What the part `part` at `at`, `d` from the moved block `moved` (moving toward `travel`), does
 * by R31's table (`attached.outcomes`): `undefined` when it is no part of the table, not on that
 * block, or the table has no answer for that place and carrier. Below a block a part hangs
 * (`bottom`, or `hanging_below` for lanterns and hanging signs). A part that cannot stand on the
 * carrier (honey where `honeyHoldsParts` is false) drops.
 */
export function attachedOutcomeOf(
  world: StructureWorld,
  moved: BlockPos,
  movedState: BlockState,
  at: BlockPos,
  part: BlockState,
  d: Dir,
  travel: Dir,
): RedstoneAttachedOutcome | undefined {
  const { facts } = world;
  const kind = facts.attachedKindOf(part);
  if (kind === undefined) return undefined;
  const support = supportOfKind(kind, part, at);
  if (support === undefined || !same(support, moved)) return undefined;
  const place = attachedPlaceOf(d, travel);
  if (place === undefined) return undefined;
  const carrier = carrierOf(movedState);
  const answer =
    facts.attachedOutcome(part, place, carrier) ??
    (place === 'bottom' ? facts.attachedOutcome(part, 'hanging_below', carrier) : undefined);
  if (answer !== undefined) return answer;
  // Measured on a plain block but not on this carrier: it cannot stand there, so it drops.
  const plain =
    facts.attachedOutcome(part, place, 'block') ??
    (place === 'bottom' ? facts.attachedOutcome(part, 'hanging_below', 'block') : undefined);
  return plain === undefined ? undefined : 'drops';
}

/** A part that drops off a moved block. */
export interface Dropping {
  readonly pos: BlockPos;
  readonly state: BlockState;
  /** Ticks after the move starts (`attached.parts[family].dropsAfterTicks`). */
  readonly after: number;
}

/**
 * The parts on the faces of the block at `moved` that drop when it moves away (see the file's
 * comment). `faces` limits the faces of the moved block that count (an extending base: all but
 * its back); `keep` skips cells that move or break themselves. Given `travel`, a part R31
 * measured (`attached.outcomes`) does what the table says for its place and the moved block: it
 * drops in the tick the move starts, or stays; the rest follow `attached.parts`.
 */
export function droppingOff(
  world: StructureWorld,
  moved: BlockPos,
  keep: (pos: BlockPos) => boolean,
  faces?: (d: Dir) => boolean,
  travel?: Dir,
): Dropping[] {
  const out: Dropping[] = [];
  const movedState = travel === undefined ? null : world.get(moved);
  for (const d of DIRS) {
    if (faces !== undefined && !faces(d)) continue;
    const at = step(moved, d);
    if (!world.inBounds(at) || keep(at)) continue;
    const state = world.get(at);
    if (state === null) continue;
    if (travel !== undefined && movedState !== null) {
      const outcome = attachedOutcomeOf(world, moved, movedState, at, state, d, travel);
      if (outcome !== undefined) {
        if (outcome === 'drops' || outcome === 'breaks') {
          out.push({ pos: at, state, after: 0 });
          // A door's upper half goes with its lower half.
          const above = step(at, 1);
          const upper = world.inBounds(above) ? world.get(above) : null;
          if (
            state.properties.half === 'lower' &&
            upper !== null &&
            upper.name === state.name &&
            upper.properties.half === 'upper'
          )
            out.push({ pos: above, state: upper, after: 0 });
        }
        continue;
      }
    }
    const family = world.facts.familyOf(state.name);
    if (family === undefined) continue;
    const rule = world.facts.attachedRule(family);
    if (rule === undefined || !rule.drops || !rule.faces.includes(faceToward(d))) continue;
    const support = supportOf(family, state, at);
    if (support === undefined || !same(support, moved)) continue;
    out.push({ pos: at, state, after: rule.dropsAfterTicks });
  }
  return out;
}
