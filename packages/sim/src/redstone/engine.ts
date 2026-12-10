/**
 * The redstone signal engine (ADR 0138 D1 to D6; plan brief B902): a signal travels in the
 * preview tick for tick as the B900 spike measured it on both targets.
 *
 * **The tick (R1).** The host calls {@link RedstoneEngineImpl.tick} once a phase, in
 * `facts.phases` order. `player_actions` opens a tick: a player's use and any block the host
 * changes from then until `world_time` belong to the new tick and schedule from the old game
 * time, so a part they wake with delay `d` changes `d - 1` ticks later (the facts' timing note).
 * `world_time` moves the game time on; `scheduled_block_ticks` runs every tick due, lowest
 * priority first, then in the order they were scheduled; `block_events` starts pistons and plays
 * note blocks; `entities` lets plates and strings feel what stands on them; `block_entities`
 * finishes moving pistons and moves hoppers' items. The other phases have nothing here.
 *
 * **Inside a tick (F2, RL5).** One fixed order of the engine's own, compared with the game tick
 * by tick: after every change the engine settles all dust it touched at once (dust changes in the
 * same tick as its source, R2) and only then lets the other parts near the change look at their
 * power, so no part sees half-settled dust. A change wakes only the parts within two blocks of it
 * (the engine never scans the area a tick, D5).
 *
 * **Signals.** A part gives a weak signal and a strong one in each direction (its part file
 * says which). A block that conducts passes on the strongest strong signal it gets; dust's signal
 * into a block counts for parts but not for other dust (dust's signal is "weak", R2).
 *
 * **Neighbour updates (D7, B1079).** A part woken by a change right next to it (or of itself, or,
 * for a piston, next to its head) is told so (`neighbourUpdated`): a quasi-connected part acts on
 * power from above only then.
 *
 * **Item frames (D11, B1080).** Frames are held beside the blocks (`frames.ts`); a comparator
 * reads one through the block behind it. A frame hung or changed wakes the comparators by the
 * block it hangs on; one placed with a template (`placedQuietly`, `hangFrame` with `quiet`) wakes
 * nothing (B1076 R35). Each frame keeps the tick it was hung (its `stamp`), and the engine
 * calls `ItemFrames.tick` once a tick in the entities phase for the checks of R43 (plan brief
 * B1185's seam, filled by B1091).
 *
 * **Things (D13, B1084).** Items, arrows, minecarts, lit TNT, lightning and a killed mob's body
 * move in the entities phase before the parts feel them (`things.ts`); with the host's own
 * entities they are what plates, buttons, strings and detector rails feel.
 *
 * **Vibrations (D14, B1084).** Every block change is told to `vibrations.ts`; a sculk sensor in
 * range that hears it turns on in the block-entities phase, after pistons finish moving. A
 * game event the host or a part sends (`gameEvent`, ADR 0138 D21 as amended) goes to
 * `Vibrations.gameEvent` (plan brief B1185's seam, filled by B1089).
 *
 * **Later work (ADR 0138 "Stubs first").** Water and lava in the fluid tick phase (`flow.ts`).
 *
 * Every number comes from `TargetFacts.redstone` (D3) through {@link RedstoneFactsIndex}; the
 * engine holds none. What it does not model is said once (ADR 0085 D5) through the log.
 *
 * @packageDocumentation
 */

import type {
  Json,
  JsonObject,
  PreviewFacts,
  RedstoneItemFrameHandFacts,
  RedstonePhaseName,
  VibrationEventName,
} from '@msm/plugin-api';
import type { Actor } from '../events/actions.js';
import type { BlockPos, BlockState, Box, Vec3 } from '../types.js';
import { factId, RedstoneFactsIndex } from './facts.js';
import { RedstoneFlow } from './flow.js';
import { type FrameTickContext, frameSupport, ItemFrames } from './frames.js';
import { type DustLink, dustLinks, dustShape, isDust } from './parts/dust.js';
import { fillSignal, itemsAt, slotsAt } from './parts/hopper.js';
import { PARTS, projectPart } from './parts/index.js';
import { specialReading } from './parts/others.js';
import {
  DIRS,
  type Dir,
  dirOf,
  HORIZONTAL,
  opposite,
  type Part,
  type PartContext,
  type PistonMove,
  step,
} from './parts/part.js';
import { quasiWoken } from './parts/quasi.js';
import { outputSide } from './parts/repeater.js';
import { BlockEvents, TickSchedule } from './schedule.js';
import { RedstoneThings } from './things.js';
import { TraceRecorder } from './trace.js';
import type {
  HangFrameOptions,
  MovingPiston,
  RedstoneChangeCause,
  RedstoneEngine,
  RedstoneEngineOptions,
  RedstoneEntity,
  RedstoneFrameFacing,
  RedstoneGameEventSource,
  RedstoneItemFrame,
  RedstoneThingKind,
  RedstoneThingSummon,
  RedstoneThingView,
  RedstoneTraceEntry,
  RedstoneWorld,
} from './types.js';
import { Vibrations } from './vibrations.js';
import { partName, plainLine } from './words.js';

/** Dust powers as block states write them. */
const POWER_TEXT: readonly string[] = Array.from({ length: 16 }, (_, i) => String(i));

/** The default number of trace entries kept. */
export const DEFAULT_TRACE_LIMIT = 20_000;

/**
 * Offsets within two steps of a block (25 cells: itself, six neighbours and theirs); the first
 * seven are the block itself and its six neighbours.
 */
/** How many of {@link NEAR}'s first cells are the block itself and its six neighbours. */
const NEXT_TO = 7;

const NEAR: readonly (readonly [number, number, number])[] = (() => {
  const seen = new Set<string>();
  const out: [number, number, number][] = [];
  const unit: [number, number, number][] = [
    [0, -1, 0],
    [0, 1, 0],
    [0, 0, -1],
    [0, 0, 1],
    [-1, 0, 0],
    [1, 0, 0],
  ];
  const add = (x: number, y: number, z: number) => {
    const key = `${x},${y},${z}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push([x, y, z]);
  };
  add(0, 0, 0);
  for (const a of unit) add(a[0], a[1], a[2]);
  for (const a of unit) for (const b of unit) add(a[0] + b[0], a[1] + b[1], a[2] + b[2]);
  return out;
})();

interface Change {
  readonly key: number;
  /** Only a dust's power changed by settling (its network is already settled). */
  readonly dustOnly: boolean;
  /** The block now, or the one that went (what the neighbour update it sends depends on, D7). */
  readonly state: BlockState | null;
  /** Whether a block was placed, broken or replaced, not only a property changed. */
  readonly replaced: boolean;
  /** A block landing where a piston moved it. */
  readonly landing?: boolean;
  /** What changed it, where the host said (R39: a command updates only its own neighbours). */
  readonly cause?: RedstoneChangeCause | undefined;
}

/** `piston` when a change is a piston's move: a block landing, or a moving block or head. */
function pistonMoved(
  before: BlockState | null,
  after: BlockState | null,
  landing: boolean,
): RedstoneChangeCause | undefined {
  const moving = (state: BlockState | null) =>
    state?.name === 'minecraft:moving_piston' || state?.name === 'minecraft:piston_head';
  return landing || moving(before) || moving(after) ? 'piston' : undefined;
}

/** Whether a change from `before` to `after` replaced the block (not only its properties). */
function replacedBy(before: BlockState | null | undefined, after: BlockState | null | undefined) {
  return (before?.name ?? null) !== (after?.name ?? null);
}

/** The engine (see the file's comment). */
export class RedstoneEngineImpl implements RedstoneEngine, PartContext, FrameTickContext {
  readonly facts: RedstoneFactsIndex;
  private readonly world: RedstoneWorld;
  private readonly options: RedstoneEngineOptions;
  private readonly ticks = new TickSchedule();
  private readonly events = new BlockEvents();
  private readonly recorder: TraceRecorder;
  /** The game time of the last `world_time` phase. */
  private time: number;
  /** True from `world_time` until the tick's last phase: changes belong to `time`. */
  private afterTime = false;
  private readonly changes: Change[] = [];
  private readonly woken = new Set<number>();
  private readonly dirtyDust = new Set<number>();
  /** Blocks the Power tool powers by hand, as a lever would (B902). */
  private readonly forced = new Set<number>();
  private flushing = false;
  /** Computing what dust gets: dust gives no signal (R2: dust's power is weak). */
  private dustSilent = false;
  /** Cells holding a part, by key, with the part. */
  private readonly parts = new Map<number, Part>();
  private readonly moves = new Map<number, PistonMove>();
  /**
   * Beyond a commanded block's own neighbours, the cells its change reaches (R39): for a repeater
   * or comparator, the neighbours of the block in front of it; else none.
   */
  private commandReach(change: Change): (x: number, y: number, z: number) => boolean {
    const state = change.state;
    const family = state === null ? undefined : this.facts.familyOf(state.name);
    if (state === null || (family !== 'repeater' && family !== 'comparator')) return () => false;
    const front = step(this.posOf(change.key), outputSide(state));
    return (x, y, z) => Math.abs(x - front.x) + Math.abs(y - front.y) + Math.abs(z - front.z) <= 1;
  }

  /**
   * Whether a change is a part that gives no signal changing only its state (a lamp lighting):
   * it updates only its six neighbours (R39's `command_lever`: the lamp beside the dust lighting
   * does not reach the lamp diagonal to it).
   */
  private givesNoSignal(change: Change): boolean {
    if (change.replaced || change.dustOnly || change.state === null) return false;
    const part = this.partAt(change.state);
    return (
      part !== undefined &&
      part.family !== 'project' &&
      part.weak === undefined &&
      part.strong === undefined
    );
  }

  /** Pistons whose push a block moving into the way stopped (R29), not woken by its landing. */
  private readonly stalled = new Set<number>();
  /** Whether {@link setBlock} is landing a moved block. */
  private landing = false;
  private readonly said = new Set<string>();
  private readonly partCache = new WeakMap<BlockState, Part | null>();
  private readonly conductCache = new WeakMap<BlockState, boolean>();
  /** Cells holding a part that is not dust (what a change of dust's power can wake). */
  private readonly otherParts: Uint8Array;
  /** The tick each block last had a line in What happened (a clock says it once a second). */
  private readonly told = new Map<number, number>();
  /** Parts a block right next to them changed for (the game's neighbour update, D7). */
  private bumped = new Set<number>();
  /** The part whose `update` runs now because of a neighbour update, or -1. */
  private updatingBumped = -1;
  /** Parts that drop off a moved block later than the move's start (D10), by due tick. */
  private readonly drops: { key: number; due: number; name: string }[] = [];
  /** Item frames (D11, B1080). */
  readonly itemFrames = new ItemFrames();
  /** Water and lava flowing (D12; a stub until B1082). */
  readonly flow = new RedstoneFlow();
  /** Things (D13, B1084). */
  readonly things = new RedstoneThings();
  /** Vibrations (D14, B1084). */
  readonly vibrations = new Vibrations();

  constructor(options: RedstoneEngineOptions & { readonly world: RedstoneWorld }) {
    if (options.facts === undefined) throw new Error('The redstone engine needs facts.');
    this.options = options;
    this.facts = new RedstoneFactsIndex(options.facts);
    this.world = options.world;
    this.time = (options.startTick ?? 0) - 1;
    this.recorder = new TraceRecorder(options.traceLimit ?? DEFAULT_TRACE_LIMIT);
    this.otherParts = new Uint8Array(this.world.sizeX * this.world.sizeY * this.world.sizeZ);
    this.rescan();
  }

  // ---------------------------------------------------------------------------------------------
  // The public interface.

  /** The game time scheduling counts from now. */
  get now(): number {
    return this.time;
  }

  /** The tick the trace writes a change made now in. */
  get stamp(): number {
    return this.afterTime ? this.time : this.time + 1;
  }

  get project() {
    return this.options.project;
  }

  get piston() {
    return {
      start: (move: PistonMove) => this.moves.set(this.key(move.piston), move),
      moveOf: (pos: BlockPos) => this.moves.get(this.key(pos)),
      finish: (pos: BlockPos) => this.finishMove(this.key(pos), false),
      dropLater: (pos: BlockPos, state: BlockState, ticks: number) => {
        this.drops.push({ key: this.key(pos), due: this.time + ticks, name: state.name });
      },
      stall: (pos: BlockPos, stalled: boolean) => {
        if (stalled) this.stalled.add(this.key(pos));
        else this.stalled.delete(this.key(pos));
      },
    };
  }

  tick(phase: RedstonePhaseName): void {
    // Changes the host told of settle before the phase runs (a build placed block by block
    // settles once).
    this.flush();
    switch (phase) {
      case 'player_actions':
        this.afterTime = false;
        break;
      case 'world_time':
        this.time += 1;
        this.afterTime = true;
        break;
      case 'scheduled_block_ticks':
        this.runScheduled();
        break;
      case 'fluid_ticks':
        this.flow.tick(this);
        this.flush();
        break;
      case 'block_events':
        this.runDrops();
        this.runEvents();
        break;
      case 'entities':
        this.things.tick(this);
        this.flush();
        this.itemFrames.tick(this, this.time);
        this.flush();
        this.runEach('entities');
        break;
      case 'block_entities':
        this.runMoves();
        this.runEach('blockEntity');
        this.vibrations.tick(this);
        this.flush();
        break;
      default:
        break;
    }
    if (phase === this.facts.facts.phases[this.facts.facts.phases.length - 1]) {
      this.afterTime = false;
    }
  }

  onBlockChanged(
    pos: BlockPos,
    before: BlockState | undefined,
    after: BlockState | undefined,
    cause?: RedstoneChangeCause,
  ): void {
    if (!this.world.inBounds(pos)) return;
    const key = this.key(pos);
    if (before !== undefined && (after === undefined || before.name !== after.name)) {
      this.forced.delete(key);
      this.partAt(before)?.removed?.(this, pos, before);
      this.ticks.drop(key);
      if (this.moves.has(key) && after?.name !== 'minecraft:moving_piston') this.moves.delete(key);
    }
    this.index(key, after ?? null);
    this.recorder.note(this.stamp, pos, after ?? null);
    this.changes.push({
      key,
      dustOnly: false,
      state: after ?? before ?? null,
      replaced: replacedBy(before, after),
      cause,
    });
    this.observe(pos);
    this.flow.changed(this, pos);
    this.vibrations.heard(this, pos, before, after, cause);
    // A part placed or changed by hand looks at its own power too; one set by a command does
    // not (R39: a repeater set powered with no input turns off only when an update reaches it).
    if (
      cause !== 'command' &&
      (after === undefined || this.facts.familyOf(after.name) !== 'observer')
    )
      this.woken.add(key);
    if (after !== undefined && isDust(this, after)) this.dirtyDust.add(key);
    // Settled at the next phase or question, so a build told block by block settles once.
  }

  commandDone(): void {
    this.flush();
  }

  placedQuietly(
    pos: BlockPos,
    before: BlockState | undefined,
    after: BlockState | undefined,
  ): void {
    if (!this.world.inBounds(pos)) return;
    const key = this.key(pos);
    if (before !== undefined && (after === undefined || before.name !== after.name)) {
      this.forced.delete(key);
      this.ticks.drop(key);
      if (this.moves.has(key)) this.moves.delete(key);
    }
    this.index(key, after ?? null);
    this.recorder.note(this.stamp, pos, after ?? null);
    this.flow.changed(this, pos);
  }

  loaded(pos: BlockPos, before: BlockState | undefined, after: BlockState | undefined): void {
    if (!this.world.inBounds(pos)) return;
    const key = this.key(pos);
    if (before !== undefined && (after === undefined || before.name !== after.name)) {
      this.forced.delete(key);
      this.ticks.drop(key);
      this.moves.delete(key);
    }
    // Land wakes nothing: no fluid tick, no observer, no vibration, no trace line (B1093).
    this.index(key, after ?? null);
  }

  hangFrame(frame: RedstoneItemFrame, options: HangFrameOptions = {}): void {
    if (!this.world.inBounds(frame.pos)) return;
    this.flush();
    const before = this.itemFrames.at(frame.pos, frame.facing);
    this.itemFrames.put(frame, this.stamp);
    if (options.quiet === true) return;
    if (this.options.log !== undefined) {
      const line =
        before === undefined
          ? 'An item frame is hung up.'
          : before.item !== frame.item
            ? frame.item === undefined
              ? 'The item frame is emptied.'
              : 'Something is put in the item frame.'
            : before.rotation !== frame.rotation
              ? 'The item in the item frame is turned.'
              : undefined;
      if (line !== undefined) this.line(line);
    }
    this.frameChanged(frame);
  }

  takeFrame(
    pos: BlockPos,
    facing?: RedstoneFrameFacing,
    line = 'An item frame is taken down.',
  ): RedstoneItemFrame | undefined {
    this.flush();
    const frame = this.itemFrames.take(pos, facing);
    if (frame !== undefined) {
      this.line(line);
      this.frameChanged(frame);
    }
    return frame;
  }

  frames(): readonly RedstoneItemFrame[] {
    return this.itemFrames.list();
  }

  frameAt(pos: BlockPos, facing?: RedstoneFrameFacing): RedstoneItemFrame | undefined {
    return this.itemFrames.at(pos, facing);
  }

  gameEvent(
    name: VibrationEventName,
    at: Vec3,
    source?: RedstoneGameEventSource,
    affected?: BlockState | null,
  ): void {
    this.vibrations.gameEvent(this, name, at, source, affected);
  }

  /** The target's preview facts, once the host has them (`RedstoneEngineOptions.previewFacts`). */
  previewFacts(): PreviewFacts | undefined {
    return this.options.previewFacts?.();
  }

  /** Item frames by hand (`PreviewFacts.frames`), once the host has the preview facts. */
  frameHandFacts(): RedstoneItemFrameHandFacts | undefined {
    return this.facts.frameHandFacts(this.previewFacts());
  }

  /**
   * A frame changed: the comparators reading through the block it hangs on look again (the
   * game tells the comparators beside that block, and the ones a block further through a
   * conductor, B1076 R35). Nothing else is woken.
   */
  private frameChanged(frame: RedstoneItemFrame): void {
    const support = frameSupport(frame);
    for (const d of HORIZONTAL) {
      let at = step(support, d);
      if (!this.world.inBounds(at)) continue;
      let state = this.world.get(at);
      if (state !== null && this.conducts(at)) {
        at = step(at, d);
        if (!this.world.inBounds(at)) continue;
        state = this.world.get(at);
      }
      if (state !== null && this.facts.familyOf(state.name) === 'comparator') {
        this.woken.add(this.key(at));
      }
    }
    this.flush();
  }

  settle(positions: readonly BlockPos[]): void {
    for (const pos of positions) {
      const state = this.world.get(pos);
      if (state === null) continue;
      this.partAt(state)?.settle?.(this, pos, state);
    }
    this.flush();
  }

  signalAt(pos: BlockPos): number {
    this.flush();
    return this.bestSignal(pos);
  }

  powered(pos: BlockPos): boolean {
    this.flush();
    return this.bestSignal(pos) > 0;
  }

  strengthOf(pos: BlockPos): number {
    this.flush();
    const state = this.world.get(pos);
    if (state === null) return 0;
    return this.partAt(state)?.strength?.(this, pos, state) ?? 0;
  }

  use(pos: BlockPos, actor: Actor): boolean {
    this.flush();
    const state = this.world.get(pos);
    if (state === null) return false;
    const part = this.partAt(state);
    if (part?.use === undefined) return false;
    const taken = part.use(this, pos, state, actor);
    this.flush();
    return taken;
  }

  powerByHand(pos: BlockPos): boolean | undefined {
    this.flush();
    const state = this.world.get(pos);
    if (state === null || this.partAt(state) === undefined) return undefined;
    const key = this.key(pos);
    const on = !this.forced.has(key);
    if (on) this.forced.add(key);
    else this.forced.delete(key);
    this.woken.add(key);
    this.changes.push({ key, dustOnly: false, state, replaced: false });
    if (isDust(this, state)) this.dirtyDust.add(key);
    this.flush();
    return on;
  }

  dataChanged(pos: BlockPos): void {
    this.notify(pos);
  }

  closed(pos: BlockPos): void {
    this.flush();
    const state = this.world.get(pos);
    if (state === null) return;
    const data = this.blockEntity(pos);
    if (data === undefined || typeof data.msmOpenedBy !== 'number') return;
    const left = Math.max(0, data.msmOpenedBy - 1);
    this.setBlockEntity(pos, { ...data, msmOpenedBy: left });
    // The chest's signal changed: its neighbours hear of it, as when it opened (B904).
    const key = this.key(pos);
    this.woken.add(key);
    this.changes.push({ key, dustOnly: false, state, replaced: false });
    this.flush();
  }

  trace(): readonly RedstoneTraceEntry[] {
    this.flush();
    return this.recorder.entries();
  }

  movingPistons(): readonly MovingPiston[] {
    this.flush();
    const out: MovingPiston[] = [];
    for (const move of this.moves.values()) {
      const total = Math.max(1, move.ends - move.started);
      const progress = Math.min(1, Math.max(0, (this.time - move.started + 1) / total));
      out.push({ piston: move.piston, extending: move.extending, blocks: move.blocks, progress });
    }
    return out;
  }

  partCount(): number {
    return this.parts.size;
  }

  summon(thing: RedstoneThingSummon): string | undefined {
    this.flush();
    const id = this.things.summon(this, thing);
    this.flush();
    return id;
  }

  bodyLeft(box: Box): void {
    this.flush();
    this.things.bodyLeft(this, box);
  }

  removeThing(id: string): boolean {
    return this.things.remove(id);
  }

  removeThings(kind: RedstoneThingKind): number {
    return this.things.removeKind(kind);
  }

  thingViews(): readonly RedstoneThingView[] {
    return this.things.views(this.stamp);
  }

  reset(): void {
    this.ticks.clear();
    this.events.clear();
    this.moves.clear();
    this.stalled.clear();
    this.changes.length = 0;
    this.woken.clear();
    this.dirtyDust.clear();
    this.recorder.clear();
    this.told.clear();
    this.forced.clear();
    this.bumped.clear();
    this.drops.length = 0;
    this.itemFrames.clear();
    this.flow.clear();
    this.things.clear();
    this.vibrations.clear();
    this.rescan();
  }

  // ---------------------------------------------------------------------------------------------
  // PartContext.

  get(pos: BlockPos): BlockState | null {
    return this.world.get(pos);
  }

  set(pos: BlockPos, state: BlockState | null): void {
    this.setBlock(pos, state, false);
  }

  with(state: BlockState, props: Readonly<Record<string, string>>): BlockState {
    let same = true;
    for (const [k, v] of Object.entries(props)) {
      if (state.properties[k] !== v) {
        same = false;
        break;
      }
    }
    if (same) return state;
    return { name: state.name, properties: { ...state.properties, ...props } };
  }

  schedule(pos: BlockPos, delay: number, priority: number): void {
    if (!this.world.inBounds(pos)) return;
    this.ticks.add(this.key(pos), this.time + delay, priority);
  }

  scheduled(pos: BlockPos): boolean {
    return this.ticks.has(this.key(pos));
  }

  unschedule(pos: BlockPos): void {
    if (this.world.inBounds(pos)) this.ticks.drop(this.key(pos));
  }

  event(pos: BlockPos, type: string): void {
    this.events.add(this.key(pos), type);
  }

  blockEntity(pos: BlockPos): Record<string, Json> | undefined {
    return this.world.blockEntity(pos);
  }

  setBlockEntity(pos: BlockPos, data: JsonObject | undefined): void {
    this.world.setBlockEntity(pos, data);
  }

  conducts(pos: BlockPos): boolean {
    if (!this.world.inBounds(pos)) return this.world.isFloor?.(pos) === true;
    const state = this.world.get(pos);
    if (state === null) return false;
    let conducts = this.conductCache.get(state);
    if (conducts === undefined) {
      const own = state.name.startsWith('minecraft:')
        ? undefined
        : this.options.project?.conducts?.(state);
      conducts = own ?? this.facts.blockKind(state) === 'conductor';
      this.conductCache.set(state, conducts);
    }
    return conducts;
  }

  signalFrom(from: BlockPos, towards: Dir): number {
    const state = this.world.get(from);
    if (state === null) return 0;
    const own = this.weakOf(from, state, towards);
    if (own >= 15 || !this.conducts(from)) return own;
    return Math.max(own, this.strongInto(from));
  }

  bestSignal(pos: BlockPos, except?: Dir): number {
    if (this.forced.size > 0 && this.forced.has(this.key(pos))) return this.facts.facts.dust.max;
    let best = 0;
    for (const d of DIRS) {
      if (d === except) continue;
      const s = this.signalFrom(step(pos, d), opposite(d));
      if (s > best) {
        best = s;
        if (best >= 15) return 15;
      }
    }
    return best;
  }

  sideSignal(pos: BlockPos, side: Dir): number {
    const at = step(pos, side);
    const state = this.world.get(at);
    if (state === null) return 0;
    const family = this.facts.familyOf(state.name);
    if (family === 'redstone_block') return this.facts.facts.dust.max;
    if (family === 'dust') return Number(state.properties.power ?? '0');
    const part = this.partAt(state);
    return part?.strong?.(this, at, state, opposite(side)) ?? 0;
  }

  analog(pos: BlockPos, towards?: Dir): number | undefined {
    const state = this.world.get(pos);
    if (state === null) return undefined;
    const part = this.partAt(state);
    const own = part?.analog?.(this, pos, state, towards);
    if (own !== undefined) return own;
    const slots = slotsAt(this, state);
    if (slots !== undefined) return fillSignal(this, pos, slots);
    const special = specialReading(this, pos, state);
    if (special !== undefined) return special;
    const holding = itemsAt(this, pos)
      .filter((one) => one.stack.count > 0)
      .map((one) => `${factId(one.stack.id)} ${one.stack.count}`);
    return this.facts.otherReading(state, holding);
  }

  inBounds(pos: BlockPos): boolean {
    return this.world.inBounds(pos);
  }

  notify(pos: BlockPos): void {
    if (!this.world.inBounds(pos)) return;
    this.changes.push({
      key: this.key(pos),
      dustOnly: false,
      state: this.world.get(pos),
      replaced: false,
    });
    this.flush();
  }

  entitiesIn(box: Box): readonly RedstoneEntity[] {
    const host = this.options.entities?.() ?? [];
    const all = this.things.size === 0 ? host : [...host, ...this.things.entities(this.stamp)];
    return all.filter(
      (one) =>
        one.box[0] < box[3] &&
        one.box[3] > box[0] &&
        one.box[1] < box[4] &&
        one.box[4] > box[1] &&
        one.box[2] < box[5] &&
        one.box[5] > box[2],
    );
  }

  say(key: string, what: string): void {
    if (this.said.has(key)) return;
    this.said.add(key);
    this.options.log?.onlyInMinecraft(what);
  }

  line(text: string): void {
    this.options.log?.info(text);
  }

  nameOf(state: BlockState): string {
    return partName(state.name);
  }

  timeOfDay(): number {
    return this.options.timeOfDay?.() ?? 6000;
  }

  positionOf(actor: Actor): Vec3 | undefined {
    return this.options.positionOf?.(actor);
  }

  maxStackOf(item: string): number {
    return this.options.maxStackOf?.(item) ?? 64;
  }

  neighbourUpdated(pos: BlockPos): boolean {
    return this.updatingBumped >= 0 && this.updatingBumped === this.key(pos);
  }

  frameReading(pos: BlockPos, towards: Dir | undefined): number | undefined {
    if (!this.world.inBounds(pos)) return undefined;
    return this.itemFrames.reading(this, pos, towards);
  }

  // ---------------------------------------------------------------------------------------------
  // Signals.

  /** The part a state belongs to, or `undefined`. */
  partAt(state: BlockState): Part | undefined {
    const cached = this.partCache.get(state);
    if (cached !== undefined) return cached ?? undefined;
    let part: Part | undefined;
    const family = this.facts.familyOf(state.name);
    if (family !== undefined) part = PARTS[family];
    else if (!state.name.startsWith('minecraft:') && this.options.project !== undefined) {
      const project = this.options.project;
      if (
        project.emit?.(state) !== undefined ||
        project.listens?.(state) === true ||
        project.containerSlots?.(state) !== undefined
      ) {
        part = projectPart;
      }
    }
    this.partCache.set(state, part ?? null);
    return part;
  }

  private weakOf(pos: BlockPos, state: BlockState, towards: Dir): number {
    if (this.dustSilent && isDust(this, state)) return 0;
    const part = this.partAt(state);
    return part?.weak?.(this, pos, state, towards) ?? 0;
  }

  private strongOf(pos: BlockPos, towards: Dir): number {
    const state = this.world.get(pos);
    if (state === null) return 0;
    if (isDust(this, state)) return this.dustSilent ? 0 : this.weakOf(pos, state, towards);
    const part = this.partAt(state);
    return part?.strong?.(this, pos, state, towards) ?? 0;
  }

  /** The strongest strong signal a conducting block gets from its neighbours. */
  private strongInto(pos: BlockPos): number {
    let best = 0;
    for (const d of DIRS) {
      const s = this.strongOf(step(pos, d), opposite(d));
      if (s > best) {
        best = s;
        if (best >= 15) return 15;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------------------------
  // Changes and settling.

  private key(pos: BlockPos): number {
    return (pos.y * this.world.sizeZ + pos.z) * this.world.sizeX + pos.x;
  }

  private posOf(key: number): BlockPos {
    const { sizeX, sizeZ } = this.world;
    return {
      x: key % sizeX,
      z: Math.floor(key / sizeX) % sizeZ,
      y: Math.floor(key / (sizeX * sizeZ)),
    };
  }

  private index(key: number, state: BlockState | null): void {
    const part = state === null ? undefined : this.partAt(state);
    if (part === undefined) this.parts.delete(key);
    else this.parts.set(key, part);
    this.otherParts[key] = part !== undefined && part.family !== 'dust' ? 1 : 0;
    if (part?.family === 'sculk_sensor') this.vibrations.track(key, this.posOf(key));
    else this.vibrations.untrack(key);
  }

  private rescan(): void {
    this.parts.clear();
    this.otherParts.fill(0);
    const { sizeX, sizeY, sizeZ } = this.world;
    for (let y = 0; y < sizeY; y++) {
      for (let z = 0; z < sizeZ; z++) {
        for (let x = 0; x < sizeX; x++) {
          const state = this.world.get({ x, y, z });
          if (state !== null) this.index(this.key({ x, y, z }), state);
        }
      }
    }
  }

  /** Sets a block from inside the engine. */
  private setBlock(pos: BlockPos, state: BlockState | null, dustOnly: boolean): void {
    if (!this.world.inBounds(pos)) return;
    const before = this.world.get(pos);
    if (!this.world.set(pos, state)) return;
    const key = this.key(pos);
    if (before !== null && (state === null || before.name !== state.name)) {
      this.partAt(before)?.removed?.(this, pos, before);
      this.ticks.drop(key);
    }
    this.index(key, state);
    this.recorder.note(this.stamp, pos, state);
    this.changes.push({
      key,
      dustOnly,
      state: state ?? before,
      replaced: replacedBy(before, state),
      landing: this.landing,
    });
    this.observe(pos);
    this.flow.changed(this, pos);
    // A piston's move (its moving blocks, its head, what lands) is heard as `piston` (R38).
    this.vibrations.heard(this, pos, before, state, pistonMoved(before, state, this.landing));
    if (!dustOnly && state !== null && isDust(this, state)) this.dirtyDust.add(key);
    if (this.options.log !== undefined && !dustOnly) {
      const line = plainLine(before, state);
      if (line !== undefined && this.mayTell(key)) this.line(line);
    }
    if (state !== null && before !== null && state.name === before.name) {
      const project = this.options.project;
      const heard = (one: BlockState) => one.properties.powered ?? one.properties.lit;
      if (
        project?.powerChanged !== undefined &&
        heard(before) !== heard(state) &&
        this.partAt(state)?.family === 'project'
      ) {
        project.powerChanged(pos, heard(state) === 'true');
      }
    }
  }

  /** Whether a block may have a line now (at most one a second, so a clock does not flood the log). */
  private mayTell(key: number): boolean {
    const last = this.told.get(key);
    if (last !== undefined && this.stamp - last < 20) return false;
    this.told.set(key, this.stamp);
    return true;
  }

  /** Works through every change until nothing more moves (see the file's comment). */
  private flush(): void {
    if (this.flushing) return;
    this.flushing = true;
    try {
      let guard = 0;
      for (;;) {
        if (++guard > 1_000_000) throw new Error('The redstone engine did not settle.');
        if (this.changes.length > 0) {
          const list = this.changes.splice(0, this.changes.length);
          for (const change of list) this.spread(change);
          continue;
        }
        if (this.dirtyDust.size > 0) {
          this.settleDust();
          continue;
        }
        if (this.woken.size > 0) {
          const list = [...this.woken];
          this.woken.clear();
          const bumped = this.bumped;
          this.bumped = new Set();
          for (const key of list) {
            const pos = this.posOf(key);
            const state = this.world.get(pos);
            if (state === null) continue;
            const part = this.partAt(state);
            if (part === undefined || isDust(this, state)) continue;
            this.updatingBumped = bumped.has(key) ? key : -1;
            try {
              part.update?.(this, pos, state);
            } finally {
              this.updatingBumped = -1;
            }
          }
          continue;
        }
        // Settled: the vibrations sent meanwhile go out (a calibrated sensor's input is there).
        this.vibrations.settled(this);
        break;
      }
    } finally {
      this.flushing = false;
    }
  }

  /**
   * Observers watching a changed block see it at once, inside the change (the game tells them in
   * the same call that sets the block, R7): an observer that pulses schedules after what it saw.
   */
  private observe(pos: BlockPos): void {
    for (const d of DIRS) {
      const at = step(pos, d);
      if (!this.world.inBounds(at)) continue;
      const state = this.world.get(at);
      if (state === null || this.facts.familyOf(state.name) !== 'observer') continue;
      // The observer at `at` watches the block in its `facing`; that block is `pos`.
      if (dirOf(state.properties.facing) === opposite(d)) PARTS.observer.update?.(this, at, state);
    }
  }

  /** One change: dust and parts near it wake. */
  private spread(change: Change): void {
    const pos = this.posOf(change.key);
    const { sizeX, sizeY, sizeZ } = this.world;
    // A block set by a command updates only its own neighbours (R39), and a diode also those of
    // the block in front of it.
    const reach =
      change.cause === 'command'
        ? this.commandReach(change)
        : this.givesNoSignal(change)
          ? () => false
          : undefined;
    for (let i = 0; i < NEAR.length; i++) {
      const [dx, dy, dz] = NEAR[i] as readonly [number, number, number];
      const x = pos.x + dx;
      const y = pos.y + dy;
      const z = pos.z + dz;
      if (reach !== undefined && i >= NEXT_TO && !reach(x, y, z)) continue;
      // A block set by a command does not update itself (R39).
      if (i === 0 && change.cause === 'command') continue;
      if (x < 0 || y < 0 || z < 0 || x >= sizeX || y >= sizeY || z >= sizeZ) continue;
      const key = (y * sizeZ + z) * sizeX + x;
      // Dust's power changing (the network is settled) wakes only the other parts near it.
      if (change.dustOnly && this.otherParts[key] === 0) continue;
      const part = this.parts.get(key);
      if (part === undefined) continue;
      if (part.family === 'dust') {
        if (!change.dustOnly) this.dirtyDust.add(key);
      } else if (part.family !== 'observer') {
        // A push a moving block stopped is not tried again when that block lands (R29).
        if (change.landing === true && this.stalled.has(key)) continue;
        this.woken.add(key);
        // A quasi-connected part hears the change only if it gave it a neighbour update (D7, R25).
        if (part.family !== 'project' && this.facts.quasiConnected(part.family)) {
          if (quasiWoken(this.facts, { x, y, z }, { ...change, pos })) this.bumpNextTo(key, part);
        }
      }
    }
  }

  /**
   * A block right next to the part at `key` changed: the game's neighbour update (D7). A piston's
   * head passes it on to its base (B900's `order_bud`: power going beside the head of a
   * quasi-connected piston pulls it back).
   */
  private bumpNextTo(key: number, part: Part): void {
    this.bumped.add(key);
    if (part.family !== 'piston' || !this.facts.quasiHeadPassesUpdates) return;
    const pos = this.posOf(key);
    const state = this.world.get(pos);
    if (state === null || state.name !== 'minecraft:piston_head') return;
    const facing = dirOf(state.properties.facing);
    if (facing === undefined) return;
    const base = step(pos, opposite(facing));
    if (!this.world.inBounds(base)) return;
    const baseKey = this.key(base);
    this.bumped.add(baseKey);
    this.woken.add(baseKey);
  }

  /**
   * Settles every dirty piece of dust at once (R2). Only dust within `max / loss` links of a
   * dirty piece can change its power (a signal reaches no further), so the engine settles that
   * part of the network and holds the dust just past it at the power it has: a long line or a
   * field of dust costs what the change near it touches, not the whole network (D5).
   */
  private settleDust(): void {
    const dirty: number[] = [];
    for (const key of this.dirtyDust) {
      const state = this.world.get(this.posOf(key));
      if (state !== null && isDust(this, state)) dirty.push(key);
    }
    const dirtySet = new Set(dirty);
    this.dirtyDust.clear();
    if (dirty.length === 0) return;
    const { loss, max } = this.facts.facts.dust;
    const reach = Math.ceil(max / Math.max(1, loss));
    // The region: dust within `reach` links of a dirty piece, either way.
    const nodes: number[] = [];
    const depth: number[] = [];
    const at = new Map<number, number>();
    const links: DustLink[][] = [];
    for (const key of dirty) {
      at.set(key, nodes.length);
      nodes.push(key);
      depth.push(0);
    }
    for (let i = 0; i < nodes.length; i++) {
      const d = depth[i] as number;
      const own = d < reach ? dustLinks(this, this.posOf(nodes[i] as number)) : [];
      links.push(own);
      for (const other of own) {
        const okey = this.key(other.pos);
        if (!at.has(okey)) {
          at.set(okey, nodes.length);
          nodes.push(okey);
          depth.push(d + 1);
        }
      }
    }
    // What each piece inside gets: from outside the network, and from the held pieces at the edge.
    const n = nodes.length;
    const power = new Int8Array(n);
    const inside = (i: number) => (depth[i] as number) < reach;
    const buckets: number[][] = Array.from({ length: max + 1 }, () => []);
    this.dustSilent = true;
    for (let i = 0; i < n; i++) {
      if (!inside(i)) {
        const state = this.world.get(this.posOf(nodes[i] as number));
        power[i] = Number(state?.properties.power ?? '0');
        continue;
      }
      power[i] = this.bestSignal(this.posOf(nodes[i] as number));
    }
    this.dustSilent = false;
    for (let i = 0; i < n; i++) {
      if (!inside(i)) continue;
      for (const link of links[i] as DustLink[]) {
        if (!link.into) continue;
        const j = at.get(this.key(link.pos)) as number;
        if (inside(j)) continue;
        const from = (power[j] as number) - loss;
        if (from > (power[i] as number)) power[i] = from;
      }
    }
    for (let i = 0; i < n; i++) {
      const p = power[i] as number;
      if (inside(i) && p > 0) (buckets[p] as number[]).push(i);
    }
    for (let level = max; level > 0; level--) {
      const bucket = buckets[level] as number[];
      for (let b = 0; b < bucket.length; b++) {
        const i = bucket[b] as number;
        if (power[i] !== level) continue;
        const next = level - loss;
        if (next <= 0) continue;
        for (const link of links[i] as DustLink[]) {
          if (!link.out) continue;
          const j = at.get(this.key(link.pos)) as number;
          if (!inside(j) || (power[j] as number) >= next) continue;
          power[j] = next;
          (buckets[next] as number[]).push(j);
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (!inside(i)) continue;
      const key = nodes[i] as number;
      const pos = this.posOf(key);
      const state = this.world.get(pos);
      if (state === null) continue;
      // Only dust a change touched can change its shape; the rest only its power.
      const shaped = dirtySet.has(key) ? dustShape(this, pos, state) : state;
      const level = power[i] as number;
      const next =
        Number(shaped.properties.power ?? '0') === level
          ? shaped
          : this.with(shaped, { power: POWER_TEXT[level] as string });
      if (next !== state) this.setBlock(pos, next, shaped === state);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Phases.

  private runScheduled(): void {
    const due = this.ticks.takeDue(this.time);
    for (const one of due) {
      const pos = this.posOf(one.key);
      const state = this.world.get(pos);
      if (state === null) continue;
      this.partAt(state)?.tick?.(this, pos, state);
      this.flush();
    }
  }

  private runEvents(): void {
    for (let event = this.events.next(); event !== undefined; event = this.events.next()) {
      const pos = this.posOf(event.key);
      const state = this.world.get(pos);
      if (state === null) continue;
      this.partAt(state)?.event?.(this, pos, state, event.type);
      this.flush();
    }
  }

  private runEach(hook: 'entities' | 'blockEntity'): void {
    const list: [number, Part][] = [];
    // In the order the parts came into the area (the game ticks block entities in the order they
    // were added).
    for (const [key, part] of this.parts) if (part[hook] !== undefined) list.push([key, part]);
    for (const [key, part] of list) {
      const pos = this.posOf(key);
      const state = this.world.get(pos);
      if (state === null) continue;
      part[hook]?.(this, pos, state);
      this.flush();
    }
  }

  /** Parts due to drop off a moved block (D10) become air, if still there. */
  private runDrops(): void {
    if (this.drops.length === 0) return;
    const due = this.drops.filter((one) => one.due <= this.time);
    if (due.length === 0) return;
    const left = this.drops.filter((one) => one.due > this.time);
    this.drops.length = 0;
    this.drops.push(...left);
    for (const one of due) {
      const pos = this.posOf(one.key);
      const state = this.world.get(pos);
      if (state === null || state.name !== one.name) continue;
      this.setBlock(pos, null, false);
      this.line(`${partName(one.name).replace(/^t/, 'T')} drops off the block it was on.`);
      this.flush();
    }
  }

  private runMoves(): void {
    const ending = [...this.moves.entries()].filter(([, move]) => move.ends <= this.time);
    for (const [key] of ending) this.finishMove(key);
  }

  /** A piston move ends: its blocks land, the base and head take their final states. */
  private finishMove(key: number, settle = true): void {
    const move = this.moves.get(key);
    if (move === undefined) return;
    this.moves.delete(key);
    const moving = (pos: BlockPos) => this.world.get(pos)?.name === 'minecraft:moving_piston';
    const landed: BlockPos[] = [];
    for (const block of move.blocks) {
      if (moving(block.to)) {
        this.landing = true;
        this.setBlock(block.to, block.state, false);
        this.landing = false;
        landed.push(block.to);
      }
    }
    for (const pos of landed) {
      const state = this.world.get(pos);
      if (state !== null) this.partAt(state)?.landed?.(this, pos, state);
    }
    if (move.head !== undefined && moving(move.head.pos)) {
      this.setBlock(move.head.pos, move.head.state, false);
    }
    if (moving(move.piston) || !move.extending) {
      if (moving(move.piston)) this.setBlock(move.piston, move.base, false);
    }
    // The piston looks at its power again now it stands still.
    this.woken.add(key);
    if (settle) this.flush();
  }
}
