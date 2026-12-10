/**
 * Vibrations a sculk sensor hears (ADR 0138 D14 and D21 as amended after the B1184 probe; plan
 * briefs B1084 and B1089). A sensor hears **game events**: the engine's own block changes, each
 * mapped onto the event the game sends for it, and the events the host and the engine's things
 * send ({@link Vibrations.gameEvent}: steps, landings, a mob hurt or dying, TNT, lightning). Every
 * number and list is the target's (`vibrations`, plugin API 1.48.0):
 *
 * - **Which events** (R46): the event table `vibrations.events`; an event a sensor does not hear
 *   (not in the tag `vibrations`) is dropped, and one the table marks `silencedBySneaking` is not
 *   heard from a sneaking player (a player who moves while sneaking sends no step at all, R48:
 *   the host sends none).
 * - **The engine's changes** (R47, `vibrations.causeEvents`): a block broken `block_destroy`, one
 *   the player places `block_place`, a lever, a button or a plate on and off, a piston pushing out
 *   and pulling back `block_activate` and `block_deactivate`, a door, a trapdoor or a fence gate
 *   `block_open` and `block_close` (the lower half of a door), a note block `note_block_play`,
 *   an empty dispenser firing `block_activate` (when it fires, `timing.dropperDispenser` after it
 *   was triggered). A block set by a command or a build, dust, lamps, repeaters, comparators,
 *   observers, torches, daylight detectors and the blocks a piston moves send nothing.
 * - **How strong and how soon** (R51): the strength by the distance `b` between the event's block
 *   (its point floored) and the sensor's, `max(1, 15 - floor(15 b / range))`, heard while
 *   `b <= range` (`range`, or `calibratedRange` for a calibrated sensor); the sensor turns active
 *   `max(1, floor(d) + 1 + delayAfterDistance)` ticks after the event's tick, `d` the exact
 *   distance from the event's point to the sensor's centre. A thing's event at the sensor's own
 *   block is heard at 15; a block's own event there is not.
 * - **The choice** (R51): of the events of one tick the nearest wins, and at equal distance the
 *   higher frequency; once one is on its way, and while the sensor is active and cooling down,
 *   nothing else is heard (those events are lost).
 * - **Occluding and dampening** (R52): a whole occluding block (`vibrations.occluders`, the
 *   wools) on the straight line from the event's point to the sensor's centre stops it; a step or
 *   a landing on a dampening block, and a dampening item landing anywhere
 *   (`vibrations.dampeners`), is sent but not heard.
 * - **A calibrated sensor** (R54): the signal into its back `k` (1 to 15) makes it hear frequency
 *   `k` only; with none it hears every frequency; a side input is ignored.
 * - **The comparator** (R53): a sensor keeps its last frequency (in its block data); a comparator
 *   reads it while the sensor is active ({@link sensorReading}); the comparator's own delay gives
 *   the reading's measured window (`comparatorReads`, 2 ticks after it turns active until 2 after
 *   its active phase ends).
 * - **Resonance** (R55): a resonator (`vibrations.resonance`, the amethyst block) beside a sensor
 *   that turns active sends `resonate_<frequency>` from its own centre in that tick, heard by
 *   other sensors by the same rules. A sensor turning on sends nothing else another sensor hears.
 * - **Before tick 0** (D22 as replaced, R56): {@link Vibrations.preTick} takes the events a build
 *   sends before the first tick (the parity harness's) and runs the sensors' phases from them.
 *
 * The sensor's own tick (on, cooling down, off again) is its part's (`parts/others.ts`). Without
 * the target's `vibrations` facts, or without its event table, nothing is heard and it is said.
 * Steps and other movement are "about right" for when they fall (RL19); shriekers, catalysts and
 * the warden do not hear (RL20).
 *
 * @packageDocumentation
 */

import type {
  JsonObject,
  RedstoneChangeCause,
  RedstoneVibrationEventFacts,
  RedstoneVibrationFacts,
  VibrationEventName,
} from '@msm/plugin-api';
import type { BlockPos, BlockState, Vec3 } from '../types.js';
import { factId } from './facts.js';
import { itemsAt } from './parts/hopper.js';
import { DIRS, dirOf, opposite, type PartContext, step } from './parts/part.js';
import type { RedstoneEngine, RedstoneGameEventSource, RedstoneTimedGameEvent } from './types.js';

/** Where a sensor keeps the frequency of the last vibration it heard (its block data). */
export const FREQUENCY_KEY = 'msmLastFrequency';

/** Whether a state is the calibrated sensor. */
export function isCalibrated(state: BlockState): boolean {
  return state.name === 'minecraft:calibrated_sculk_sensor';
}

/** The frequency of the last vibration the sensor at `pos` heard (0 before any). */
export function lastFrequency(ctx: Pick<PartContext, 'blockEntity'>, pos: BlockPos): number {
  return Vibrations.lastFrequency(ctx.blockEntity(pos));
}

/**
 * What a comparator reads from a sensor (R53): its last frequency while it is active, else 0 (the
 * comparator's own delay makes the measured window, `vibrations.comparatorReads`).
 */
export function sensorReading(ctx: PartContext, pos: BlockPos, state: BlockState): number {
  const facts = ctx.facts.vibrationFacts();
  if (facts?.events === undefined) return 0;
  const reads = facts.comparatorReads;
  const delay = ctx.facts.facts.timing.comparator;
  if (reads !== undefined && (reads.from !== delay || reads.until !== delay)) {
    ctx.say(
      'sculk_sensor.reading',
      "a comparator's reading of a sculk sensor at other times than its own delay after the sensor's phases",
    );
  }
  if ((state.properties.sculk_sensor_phase ?? 'inactive') !== 'active') return 0;
  return lastFrequency(ctx, pos);
}

/**
 * Sends a game event through the engine a part's context is (the engine is every part's
 * context; a context without game events sends none).
 */
export function sendGameEvent(
  ctx: PartContext,
  name: VibrationEventName,
  at: Vec3,
  source?: RedstoneGameEventSource,
  affected?: BlockState | null,
): void {
  (ctx as PartContext & Pick<RedstoneEngine, 'gameEvent'>).gameEvent?.(name, at, source, affected);
}

/** An event's words in What happened ("The sculk sensor hears footsteps"). */
const WORDS: Readonly<Record<string, string>> = {
  step: 'footsteps',
  swim: 'swimming',
  splash: 'a splash',
  hit_ground: 'something land',
  projectile_land: 'something land',
  projectile_shoot: 'a shot',
  block_destroy: 'a block break',
  block_place: 'a block placed',
  block_activate: 'something switch on',
  block_deactivate: 'something switch off',
  block_open: 'something open',
  block_close: 'something shut',
  block_change: 'a block change',
  note_block_play: 'a note block',
  container_open: 'a container open',
  container_close: 'a container shut',
  entity_damage: 'something hurt',
  entity_die: 'something die',
  entity_place: 'something put down',
  explode: 'an explosion',
  prime_fuse: 'a fuse lit',
  lightning_strike: 'lightning',
  eat: 'eating',
  drink: 'drinking',
  item_interact_finish: 'an item used',
  fluid_place: 'something poured',
  fluid_pickup: 'something scooped up',
};

/** The words of an event (see {@link WORDS}). */
export function heardWords(name: string): string {
  return WORDS[name] ?? (name.startsWith('resonate_') ? 'amethyst ring' : 'a vibration');
}

/** An event sent, waiting for the engine to settle. */
interface Sent {
  readonly name: string;
  readonly frequency: number;
  /** Its exact point in area coordinates. */
  readonly at: Vec3;
  /** The game time it carries (a step-phase event belongs to the tick before, R51). */
  readonly from: number;
  /** A thing or the player sent it (heard at the sensor's own block). */
  readonly bySomething: boolean;
  /** A block's own event: the cell it comes from (never heard by a sensor in that cell). */
  readonly cell?: BlockPos;
}

/** One vibration on its way to a sensor. */
interface Travelling {
  readonly pos: BlockPos;
  readonly from: number;
  readonly due: number;
  readonly distance: number;
  readonly power: number;
  readonly frequency: number;
  readonly name: string;
}

/** An empty dispenser that fires later (R47). */
interface Firing {
  readonly pos: BlockPos;
  readonly due: number;
}

/** The lists of the facts as sets, by facts object. */
interface Lists {
  readonly occluders: ReadonlySet<string> | undefined;
  readonly blocks: ReadonlySet<string>;
  readonly items: ReadonlySet<string>;
}

const LISTS = new WeakMap<RedstoneVibrationFacts, Lists>();

function listsOf(facts: RedstoneVibrationFacts): Lists {
  let lists = LISTS.get(facts);
  if (lists === undefined) {
    lists = {
      occluders: facts.occluders === undefined ? undefined : new Set(facts.occluders),
      blocks: new Set(facts.dampeners?.blocks ?? []),
      items: new Set(facts.dampeners?.items ?? []),
    };
    LISTS.set(facts, lists);
  }
  return lists;
}

const centre = (pos: BlockPos): Vec3 => ({ x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });

const same = (a: BlockPos, b: BlockPos) => a.x === b.x && a.y === b.y && a.z === b.z;

/** A sensor's phase. */
const phaseOf = (state: BlockState) => state.properties.sculk_sensor_phase ?? 'inactive';

/** The game event a block change sends, with whether a player sent it (R47). */
interface ChangeEvent {
  readonly name: VibrationEventName;
  readonly byPlayer: boolean;
}

/**
 * The game event the game sends for a change from `before` to `after` by `cause` (R47), or
 * `undefined` for a change that sends none (see the file's comment).
 */
export function changeEvent(
  ctx: PartContext,
  before: BlockState | null | undefined,
  after: BlockState | null | undefined,
  cause: RedstoneChangeCause | undefined,
): ChangeEvent | undefined {
  const was = before ?? null;
  const now = after ?? null;
  const event = (of: RedstoneChangeCause, on = true, byPlayer = false) => {
    const name = ctx.facts.causeEvent(of, on);
    return typeof name === 'string' ? { name, byPlayer } : undefined;
  };
  switch (cause) {
    case 'command':
    case 'set_without_event':
      return undefined;
    case 'block_destroy':
      return event('block_destroy');
    case 'block_place_by_player':
      return event('block_place_by_player', true, true);
    case 'piston':
      // Of a piston's own changes only its base pulling back sends here (its push sends by
      // its state); the moving blocks, its head and what lands send nothing. The head turning
      // into a moving piston as a sticky piston pulls back is of the piston family too, but the
      // game sends the pull-back from the base only (R47; parity case `vib_piston`, B1186).
      if (was === null || now?.name !== 'minecraft:moving_piston') return undefined;
      if (was.name === 'minecraft:piston_head') return undefined;
      return ctx.facts.familyOf(was.name) === 'piston' ? event('piston', false) : undefined;
    case 'player':
      if (was === null && now !== null) return event('block_place_by_player', true, true);
      if (was !== null && now === null) return event('block_destroy', true, true);
      return byFamily(ctx, was, now, event);
    case undefined:
      return byFamily(ctx, was, now, event);
    default: {
      // A host naming the change: on or off by the block now (a lever on, a door open).
      const props = now?.properties ?? {};
      return event(
        cause,
        props.open === 'true' || props.powered === 'true' || props.extended === 'true',
      );
    }
  }
}

/** A part's change of state by what the part is (a lever thrown, a door opened). */
function byFamily(
  ctx: PartContext,
  was: BlockState | null,
  now: BlockState | null,
  event: (of: RedstoneChangeCause, on?: boolean) => ChangeEvent | undefined,
): ChangeEvent | undefined {
  if (was === null || now === null || was.name !== now.name) return undefined;
  const changed = (property: string) => was.properties[property] !== now.properties[property];
  const isOn = (state: BlockState, property: string) => state.properties[property] === 'true';
  switch (ctx.facts.familyOf(now.name)) {
    case 'lever':
    case 'button':
      // A button sends what a lever sends (R47).
      return changed('powered') ? event('lever', isOn(now, 'powered')) : undefined;
    case 'plate': {
      // On when it starts to give a signal, off when it stops (R47: the item's plate).
      const signal = (state: BlockState) =>
        isOn(state, 'powered') || Number(state.properties.power ?? '0') > 0;
      return signal(was) !== signal(now) ? event('lever', signal(now)) : undefined;
    }
    case 'note_block':
      return (!isOn(was, 'powered') && isOn(now, 'powered')) || changed('note')
        ? event('note_block')
        : undefined;
    case 'door':
      // Both halves change; the game sends from the lower one.
      if (now.properties.half === 'upper') return undefined;
      return changed('open') ? event('door', isOn(now, 'open')) : undefined;
    case 'trapdoor':
      return changed('open') ? event('trapdoor', isOn(now, 'open')) : undefined;
    case 'fence_gate':
      // A fence gate sends what a door sends (R47).
      return changed('open') ? event('door', isOn(now, 'open')) : undefined;
    case 'piston':
      return !isOn(was, 'extended') && isOn(now, 'extended') ? event('piston') : undefined;
    default:
      return undefined;
  }
}

/**
 * Whether a whole occluding block stands on the straight line from `from` to `to` (R52), the
 * cells of either end left out; `occluders` by name without `minecraft:`, or the wools without
 * the list.
 */
export function lineBlocked(
  ctx: PartContext,
  from: Vec3,
  to: Vec3,
  occluders?: ReadonlySet<string>,
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  let x = Math.floor(from.x);
  let y = Math.floor(from.y);
  let z = Math.floor(from.z);
  const ex = Math.floor(to.x);
  const ey = Math.floor(to.y);
  const ez = Math.floor(to.z);
  const stepOf = (d: number) => (d > 0 ? 1 : d < 0 ? -1 : 0);
  const sx = stepOf(dx);
  const sy = stepOf(dy);
  const sz = stepOf(dz);
  const first = (p: number, cell: number, d: number) =>
    d > 0 ? (cell + 1 - p) / d : d < 0 ? (p - cell) / -d : Number.POSITIVE_INFINITY;
  let tx = first(from.x, x, dx);
  let ty = first(from.y, y, dy);
  let tz = first(from.z, z, dz);
  const ddx = sx === 0 ? Number.POSITIVE_INFINITY : 1 / Math.abs(dx);
  const ddy = sy === 0 ? Number.POSITIVE_INFINITY : 1 / Math.abs(dy);
  const ddz = sz === 0 ? Number.POSITIVE_INFINITY : 1 / Math.abs(dz);
  const sx0 = x;
  const sy0 = y;
  const sz0 = z;
  for (let guard = 0; guard < 128; guard++) {
    if (x === ex && y === ey && z === ez) return false;
    if (!(x === sx0 && y === sy0 && z === sz0)) {
      const cell = { x, y, z };
      if (ctx.inBounds(cell)) {
        const state = ctx.get(cell);
        if (state !== null) {
          const id = factId(state.name);
          if (occluders === undefined ? id.endsWith('_wool') : occluders.has(id)) return true;
        }
      }
    }
    if (tx <= ty && tx <= tz) {
      if (tx > 1) return false;
      x += sx;
      tx += ddx;
    } else if (ty <= tz) {
      if (ty > 1) return false;
      y += sy;
      ty += ddy;
    } else {
      if (tz > 1) return false;
      z += sz;
      tz += ddz;
    }
  }
  return false;
}

/** The signal a calibrated sensor gets from its back (its frequency to listen for), 0 to 15. */
export function calibratedInput(ctx: PartContext, pos: BlockPos, state: BlockState): number {
  const facing = dirOf(state.properties.facing);
  if (facing === undefined) return 0;
  const back = opposite(facing);
  return ctx.signalFrom(step(pos, back), opposite(back));
}

/** The vibrations of one engine's area (see the file's comment). */
export class Vibrations {
  /** The sensors in the area, by the engine's cell key. */
  private readonly sensors = new Map<number, BlockPos>();
  /** The vibration on its way to each sensor, by the sensor's key. */
  private readonly travelling = new Map<number, Travelling>();
  /** Events sent since the engine last settled. */
  private readonly sent: Sent[] = [];
  /** Events of the build given for later ticks ({@link preTick}). */
  private readonly queued: Sent[] = [];
  /** Empty dispensers that fire later. */
  private readonly firing: Firing[] = [];

  /** The frequency of the last vibration the sensor at `pos` heard (0 before any). */
  static lastFrequency(data: Readonly<Record<string, unknown>> | undefined): number {
    const value = data?.[FREQUENCY_KEY];
    return typeof value === 'number' ? value : 0;
  }

  /** The cell `key` holds a sensor. */
  track(key: number, pos: BlockPos): void {
    if (!this.sensors.has(key)) this.sensors.set(key, pos);
  }

  /** The cell `key` holds no sensor (any more). */
  untrack(key: number): void {
    if (this.sensors.size > 0 && this.sensors.delete(key)) this.travelling.delete(key);
  }

  /**
   * A block changed at `pos` by `cause`: the event it sends (R47) waits until the engine has
   * settled ({@link Vibrations.settled}), as the game makes the change, updates its neighbours
   * and only then sends it (a calibrated sensor's input is already there).
   */
  heard(
    ctx: PartContext,
    pos: BlockPos,
    before: BlockState | null | undefined,
    after: BlockState | null | undefined,
    cause?: RedstoneChangeCause,
  ): void {
    if (this.sensors.size === 0) return;
    const facts = this.factsOf(ctx);
    if (facts === undefined) return;
    if (
      before?.name === after?.name &&
      after != null &&
      before?.properties.triggered !== 'true' &&
      after.properties.triggered === 'true' &&
      ctx.facts.familyOf(after.name) === 'dispenser' &&
      !itemsAt(ctx, pos).some((one) => one.stack.count > 0)
    ) {
      this.firing.push({ pos, due: ctx.now + ctx.facts.facts.timing.dropperDispenser });
    }
    const event = changeEvent(ctx, before, after, cause);
    if (event === undefined) return;
    const known = ctx.facts.vibrationEvent(event.name);
    if (known === undefined || !known.heard) return;
    this.sent.push({
      name: known.name,
      frequency: known.frequency,
      at: centre(pos),
      from: ctx.now,
      bySomething: event.byPlayer,
      cell: pos,
    });
  }

  /**
   * A game event at the exact point `at` (area coordinates) from `source` (none for the world's
   * own change), concerning the block `affected` where it has one (a step's or a landing's block):
   * heard by the rules of the file's comment, once the engine settles.
   */
  gameEvent(
    ctx: PartContext,
    name: VibrationEventName,
    at: Vec3,
    source?: RedstoneGameEventSource,
    affected?: BlockState | null,
  ): void {
    if (this.sensors.size === 0) return;
    const one = this.accept(ctx, name, at, ctx.now, source, affected);
    if (one !== undefined) this.sent.push(one);
  }

  /**
   * The game events a build sent before tick 0, with their ticks (D22 as replaced, R56): an
   * event of a tick still to come waits for it; the sensors' phases run from the rest, so a sensor
   * is on or cooling down now as in the game (a comparator beside it follows after its own
   * delay).
   */
  preTick(ctx: PartContext, events: readonly RedstoneTimedGameEvent[]): void {
    const past: Sent[] = [];
    for (const one of events) {
      const from = one.phase === 'step' ? one.tick - 1 : one.tick;
      const sent = this.accept(ctx, one.name, one.at, from, one.source, one.affected);
      if (sent === undefined) continue;
      if (from >= ctx.now) this.queued.push(sent);
      else past.push(sent);
    }
    this.queued.sort((a, b) => a.from - b.from);
    if (past.length > 0) this.fastForward(ctx, past);
  }

  /** The engine has settled: the sensors in range hear the events sent since. */
  settled(ctx: PartContext): void {
    if (this.sent.length === 0) return;
    const facts = this.factsOf(ctx);
    const sent = this.sent.splice(0, this.sent.length);
    if (facts === undefined) return;
    for (const one of sent) this.reach(ctx, facts, one, this.travelling, undefined);
  }

  /**
   * The block-entities phase: the build's events of this tick go out, empty dispensers that fire
   * now send theirs, and vibrations that arrive turn their sensors on.
   */
  tick(ctx: PartContext): void {
    const facts = ctx.facts.vibrationFacts();
    if (this.queued.length > 0 && facts !== undefined) {
      while (this.queued.length > 0 && (this.queued[0] as Sent).from <= ctx.now) {
        this.reach(ctx, facts, this.queued.shift() as Sent, this.travelling, undefined);
      }
    }
    if (this.firing.length > 0) this.fire(ctx);
    if (this.travelling.size === 0) return;
    for (const [key, one] of [...this.travelling]) {
      if (one.due > ctx.now) continue;
      this.travelling.delete(key);
      const sensor = ctx.get(one.pos);
      if (sensor === null || ctx.facts.familyOf(sensor.name) !== 'sculk_sensor') continue;
      if (phaseOf(sensor) !== 'inactive') continue;
      const calibrated = isCalibrated(sensor);
      this.keepFrequency(ctx, one.pos, one.frequency);
      ctx.set(
        one.pos,
        ctx.with(sensor, { sculk_sensor_phase: 'active', power: String(one.power) }),
      );
      ctx.unschedule(one.pos);
      ctx.schedule(one.pos, activeTicks(ctx, facts, calibrated), 0);
      ctx.line(
        `${calibrated ? 'The calibrated sculk sensor' : 'The sculk sensor'} hears ${heardWords(one.name)} (strength ${one.power}).`,
      );
      if (facts !== undefined) this.resonate(ctx, facts, one.pos, one.frequency);
    }
  }

  /** How many sensors the area holds. */
  get sensorCount(): number {
    return this.sensors.size;
  }

  /** Forgets every vibration on its way (the engine is reset; it tracks the sensors again). */
  clear(): void {
    this.travelling.clear();
    this.sensors.clear();
    this.sent.length = 0;
    this.queued.length = 0;
    this.firing.length = 0;
  }

  // ---------------------------------------------------------------------------------------------

  /** The facts with the event table, or `undefined` (said once). */
  private factsOf(ctx: PartContext): RedstoneVibrationFacts | undefined {
    const facts = ctx.facts.vibrationFacts();
    if (facts === undefined) {
      ctx.say('sculk_sensor.hear', 'a sculk sensor hearing a vibration happens only in Minecraft');
      return undefined;
    }
    if (facts.events === undefined) {
      ctx.say(
        'sculk_sensor.events',
        "a sculk sensor hearing a vibration (the target has no table of the game's events)",
      );
      return undefined;
    }
    return facts;
  }

  /** An event as sent, or `undefined` when no sensor hears it (R46, R48, R52). */
  private accept(
    ctx: PartContext,
    name: VibrationEventName,
    at: Vec3,
    from: number,
    source: RedstoneGameEventSource | undefined,
    affected: BlockState | null | undefined,
  ): Sent | undefined {
    const facts = this.factsOf(ctx);
    if (facts === undefined) return undefined;
    const event: RedstoneVibrationEventFacts | undefined = ctx.facts.vibrationEvent(name);
    if (event === undefined || !event.heard) return undefined;
    if (source?.kind === 'player' && source.sneaking && event.silencedBySneaking) return undefined;
    const lists = listsOf(facts);
    if (affected != null && lists.blocks.has(factId(affected.name))) return undefined;
    if (
      source?.kind === 'thing' &&
      source.item !== undefined &&
      lists.items.has(factId(source.item))
    )
      return undefined;
    return {
      name: event.name,
      frequency: event.frequency,
      at,
      from,
      bySomething: source !== undefined,
    };
  }

  /**
   * One event reaches the sensors in range (see the file's comment), into `travelling`; `free`,
   * when given, says whether a sensor can hear at the event's tick (the fast-forward of
   * {@link preTick}); otherwise its phase now does.
   */
  private reach(
    ctx: PartContext,
    facts: RedstoneVibrationFacts,
    one: Sent,
    travelling: Map<number, Travelling>,
    free: ((key: number, from: number) => boolean) | undefined,
  ): void {
    const { at, from } = one;
    const bx = Math.floor(at.x);
    const by = Math.floor(at.y);
    const bz = Math.floor(at.z);
    const reachMost = Math.max(facts.range, facts.calibratedRange);
    for (const [key, pos] of this.sensors) {
      const ox = pos.x - bx;
      const oy = pos.y - by;
      const oz = pos.z - bz;
      const b2 = ox * ox + oy * oy + oz * oz;
      if (b2 > reachMost * reachMost) continue;
      if (one.cell !== undefined && same(one.cell, pos)) continue;
      if (b2 === 0 && !one.bySomething) continue;
      const sensor = ctx.get(pos);
      if (sensor === null || ctx.facts.familyOf(sensor.name) !== 'sculk_sensor') continue;
      if (free === undefined ? phaseOf(sensor) !== 'inactive' : !free(key, from)) continue;
      const calibrated = isCalibrated(sensor);
      const range = calibrated ? facts.calibratedRange : facts.range;
      const b = Math.sqrt(b2);
      if (b > range) continue;
      const power = Math.max(1, 15 - Math.floor((15 * b) / range));
      if (calibrated) {
        const input = calibratedInput(ctx, pos, sensor);
        if (input > 0 && input !== one.frequency) continue;
      }
      const distance = Math.hypot(pos.x + 0.5 - at.x, pos.y + 0.5 - at.y, pos.z + 0.5 - at.z);
      const waiting = travelling.get(key);
      if (waiting !== undefined) {
        if (waiting.from !== from) continue;
        const nearer = distance < waiting.distance - 1e-9;
        const tie = Math.abs(distance - waiting.distance) <= 1e-9;
        if (!nearer && !(tie && one.frequency > waiting.frequency)) continue;
      }
      if (facts.woolOnLineBlocks && lineBlocked(ctx, at, centre(pos), listsOf(facts).occluders)) {
        continue;
      }
      travelling.set(key, {
        pos,
        from,
        due: from + Math.max(1, Math.floor(distance) + 1 + facts.delayAfterDistance),
        distance,
        power,
        frequency: one.frequency,
        name: one.name,
      });
    }
  }

  /**
   * The build's events of past ticks (see {@link preTick}): each sensor's choice tick by tick,
   * then its phase now.
   */
  private fastForward(ctx: PartContext, past: Sent[]): void {
    const facts = this.factsOf(ctx);
    if (facts === undefined) return;
    past.sort((a, b) => a.from - b.from);
    const freeFrom = new Map<number, number>();
    for (const [key, pos] of this.sensors) {
      const state = ctx.get(pos);
      freeFrom.set(
        key,
        state !== null && phaseOf(state) === 'inactive' && !this.travelling.has(key)
          ? Number.NEGATIVE_INFINITY
          : Number.POSITIVE_INFINITY,
      );
    }
    const heard = new Map<number, Travelling>();
    for (let i = 0; i < past.length; ) {
      const from = (past[i] as Sent).from;
      const chosen = new Map<number, Travelling>();
      for (; i < past.length && (past[i] as Sent).from === from; i++) {
        this.reach(
          ctx,
          facts,
          past[i] as Sent,
          chosen,
          (key, at) => at >= (freeFrom.get(key) ?? 0),
        );
      }
      for (const [key, one] of chosen) {
        const state = ctx.get(one.pos) as BlockState;
        const active = activeTicks(ctx, facts, isCalibrated(state));
        freeFrom.set(key, one.due + active + facts.cooldownTicks);
        heard.set(key, one);
      }
    }
    for (const [key, one] of heard) {
      const state = ctx.get(one.pos) as BlockState;
      const active = activeTicks(ctx, facts, isCalibrated(state));
      const now = ctx.now;
      if (now < one.due) {
        this.travelling.set(key, one);
        continue;
      }
      this.keepFrequency(ctx, one.pos, one.frequency);
      ctx.unschedule(one.pos);
      if (now < one.due + active) {
        ctx.set(
          one.pos,
          ctx.with(state, { sculk_sensor_phase: 'active', power: String(one.power) }),
        );
        ctx.schedule(one.pos, one.due + active - now, 0);
      } else if (now < one.due + active + facts.cooldownTicks) {
        ctx.set(one.pos, ctx.with(state, { sculk_sensor_phase: 'cooldown', power: '0' }));
        ctx.schedule(one.pos, one.due + active + facts.cooldownTicks - now, 0);
      }
    }
  }

  /** Empty dispensers that fire now send `block_activate` from their centre (R47). */
  private fire(ctx: PartContext): void {
    const due = this.firing.filter((one) => one.due <= ctx.now);
    if (due.length === 0) return;
    this.firing.splice(0, this.firing.length, ...this.firing.filter((one) => one.due > ctx.now));
    for (const one of due) {
      const state = ctx.get(one.pos);
      if (state === null || ctx.facts.familyOf(state.name) !== 'dispenser') continue;
      if (itemsAt(ctx, one.pos).some((item) => item.stack.count > 0)) continue;
      const name = ctx.facts.causeEvent('dispenser');
      if (typeof name !== 'string') continue;
      const event = ctx.facts.vibrationEvent(name);
      if (event === undefined || !event.heard) continue;
      this.sent.push({
        name: event.name,
        frequency: event.frequency,
        at: centre(one.pos),
        from: one.due,
        bySomething: false,
        cell: one.pos,
      });
    }
  }

  /** A resonator beside a sensor that turned active sends `resonate_<frequency>` (R55). */
  private resonate(
    ctx: PartContext,
    facts: RedstoneVibrationFacts,
    pos: BlockPos,
    frequency: number,
  ): void {
    const resonance = facts.resonance;
    if (resonance === undefined || frequency <= 0) return;
    for (const d of DIRS) {
      const next = step(pos, d);
      if (!ctx.inBounds(next)) continue;
      const state = ctx.get(next);
      if (state === null || !resonance.resonators.includes(factId(state.name))) continue;
      const event = ctx.facts.vibrationEvent(`${resonance.eventPrefix}${frequency}`);
      if (event === undefined || !event.heard) continue;
      this.sent.push({
        name: event.name,
        frequency: event.frequency,
        at: centre(next),
        from: ctx.now,
        bySomething: false,
        cell: next,
      });
    }
  }

  /** The sensor keeps the frequency it heard (its block data, read by a comparator). */
  private keepFrequency(ctx: PartContext, pos: BlockPos, frequency: number): void {
    const data: JsonObject = { ...((ctx.blockEntity(pos) as JsonObject | undefined) ?? {}) };
    data[FREQUENCY_KEY] = frequency;
    ctx.setBlockEntity(pos, data);
  }
}

/** How long a sensor stays on (`vibrations.activeTicks`, or the timing facts without them). */
export function activeTicks(
  ctx: PartContext,
  facts: RedstoneVibrationFacts | undefined,
  calibrated: boolean,
): number {
  if (facts !== undefined) return calibrated ? facts.calibratedActiveTicks : facts.activeTicks;
  return ctx.facts.facts.timing.sculkSensorActive;
}

/** How long a sensor cools down (`vibrations.cooldownTicks`, or the timing facts). */
export function cooldownTicks(ctx: PartContext): number {
  return ctx.facts.vibrationFacts()?.cooldownTicks ?? ctx.facts.facts.timing.sculkSensorCooldown;
}
