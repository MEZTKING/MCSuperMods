/**
 * Vibrations a sculk sensor hears (ADR 0138 D14 as accepted after the spike, the B1076 spike's
 * R38; plan brief B1084). The engine tells {@link Vibrations.heard} of every block change it
 * makes or is told of; a sensor in range hears the ones R38 found heard in every run:
 *
 * - **Heard** (`vibrations.heard`): a block broken, a block the player places, a lever thrown, a
 *   piston starting to move (its base; the game hears it in the block-events phase, so one tick
 *   after a lever beside it), a note block played, a door or trapdoor opened or shut.
 * - **Not heard** (`vibrations.notHeard`): a block set without an event (a build's `place` step,
 *   `setblock`), dust, a lamp, a repeater, a dispenser; a block a piston moves or lands, an
 *   observer, a comparator. What the facts do not name (a fence gate) is said, not run.
 * - **When.** A change at game time `g`, `d` blocks away (centre to centre), reaches the sensor at
 *   `g + floor(d) + 1 + vibrations.delayAfterDistance` and turns it on in the block-entities
 *   phase, with power `max(1, 15 - floor(d * 15 / range))` (`vibrationPower`). Of the changes of
 *   one game time the nearest wins; while one is on its way, or while the sensor is on or cooling
 *   down, the sensor hears nothing (those changes are lost).
 * - **Wool** on the line between the two centres stops it (`vibrations.woolOnLineBlocks`).
 * - **A calibrated sensor** has twice the range and takes the signal from its back as the
 *   frequency it listens for (`vibrations.calibratedInputFrom`): with one, it hears only changes of
 *   that frequency (a block broken 12, a block placed by the player 13; the game's numbers, kept
 *   here as approximations); with none it hears every change.
 *
 * The sensor's own tick (on, cooling down, off again) is its part's (`parts/others.ts`). Without
 * the target's `vibrations` facts nothing is heard and the part says so.
 *
 * Out of the preview (R38): the stand-in player's own steps and moves, mobs and things moving,
 * and a comparator reading a sensor's last frequency (the cases `comparator_reads` and
 * `piston_movers` stay named in `test/redstone/not-matched/vibrations.ts`).
 *
 * **Game events (ADR 0138 D21 and D22 as amended; plan brief B1185's seams, filled by B1089).**
 * {@link Vibrations.gameEvent} takes a game event by its name at its exact point with its source
 * (`RedstoneEngine.gameEvent`), and {@link Vibrations.preTick} the events a build sends before
 * tick 0 (the B1184 probe's R56). Both are stubs: nothing is heard from them yet.
 *
 * @packageDocumentation
 */

import type {
  RedstoneChangeCause,
  RedstoneVibrationFacts,
  VibrationEventName,
} from '@msm/plugin-api';
import type { BlockPos, BlockState, Vec3 } from '../types.js';
import { dirOf, opposite, type PartContext, step } from './parts/part.js';
import type { RedstoneGameEventSource, RedstoneTimedGameEvent } from './types.js';

/** A calibrated sensor's frequencies for the kinds it can tell apart (the game's numbers). */
const FREQUENCY: Partial<Record<RedstoneChangeCause, number>> = {
  block_destroy: 12,
  block_place_by_player: 13,
};

/** Whether a block stops vibrations on a line through it (the game's wool tag). */
export function occludes(state: BlockState | null): boolean {
  return state?.name.endsWith('_wool') === true;
}

/** Whether a state is the calibrated sensor. */
export function isCalibrated(state: BlockState): boolean {
  return state.name === 'minecraft:calibrated_sculk_sensor';
}

/** A change a sensor could hear, sent before the engine settled. */
interface Sent {
  readonly pos: BlockPos;
  readonly kind: RedstoneChangeCause;
  /** The game time of the change. */
  readonly from: number;
}

/** One vibration on its way to a sensor. */
interface Travelling {
  readonly pos: BlockPos;
  /** The game time of the change it carries. */
  readonly from: number;
  /** The game time it arrives. */
  readonly due: number;
  readonly distance: number;
  readonly power: number;
}

/**
 * What kind of change the game hears from `before` to `after`, given the host's or the engine's
 * `cause`, or `undefined` for a change no sensor hears (see the file's comment).
 */
export function vibrationKind(
  ctx: PartContext,
  before: BlockState | null | undefined,
  after: BlockState | null | undefined,
  cause: RedstoneChangeCause | undefined,
): RedstoneChangeCause | undefined {
  const was = before ?? null;
  const now = after ?? null;
  switch (cause) {
    case 'command':
    case 'set_without_event':
      return undefined;
    case 'block_destroy':
    case 'block_place_by_player':
      return cause;
    case 'piston': {
      // Of a piston's own changes only its base starting to pull back is heard; the moving
      // blocks, its head and what lands are not.
      if (was === null || now?.name !== 'minecraft:moving_piston') return undefined;
      return ctx.facts.familyOf(was.name) === 'piston' ? 'piston' : undefined;
    }
    case 'player':
      if (was === null && now !== null) return 'block_place_by_player';
      if (was !== null && now === null) return 'block_destroy';
      return byFamily(ctx, was, now);
    case undefined:
      return byFamily(ctx, was, now);
    default:
      return cause;
  }
}

/** A change of a part's state by what the part is (a lever thrown, a door opened). */
function byFamily(
  ctx: PartContext,
  was: BlockState | null,
  now: BlockState | null,
): RedstoneChangeCause | undefined {
  if (was === null || now === null || was.name !== now.name) return undefined;
  const changed = (property: string) => was.properties[property] !== now.properties[property];
  switch (ctx.facts.familyOf(now.name)) {
    case 'lever':
      return changed('powered') ? 'lever' : undefined;
    case 'note_block':
      return (was.properties.powered !== 'true' && now.properties.powered === 'true') ||
        changed('note')
        ? 'note_block'
        : undefined;
    case 'door':
      return changed('open') ? 'door' : undefined;
    case 'trapdoor':
      return changed('open') ? 'trapdoor' : undefined;
    case 'fence_gate':
      if (changed('open')) {
        ctx.say(
          'vibrations.fence_gate',
          'a sculk sensor hearing a fence gate (not measured in the spike, R38)',
        );
      }
      return undefined;
    case 'piston':
      return was.properties.extended !== 'true' && now.properties.extended === 'true'
        ? 'piston'
        : undefined;
    default:
      return undefined;
  }
}

/** Whether wool stands on the line between the centres of `a` and `b` (not at either end). */
export function lineBlocked(ctx: PartContext, a: BlockPos, b: BlockPos): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const samples = Math.max(1, Math.ceil(length * 32));
  let last = '';
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const cell = {
      x: Math.floor(a.x + 0.5 + dx * t),
      y: Math.floor(a.y + 0.5 + dy * t),
      z: Math.floor(a.z + 0.5 + dz * t),
    };
    const id = `${cell.x},${cell.y},${cell.z}`;
    if (id === last) continue;
    last = id;
    if (
      (cell.x === a.x && cell.y === a.y && cell.z === a.z) ||
      (cell.x === b.x && cell.y === b.y && cell.z === b.z)
    ) {
      continue;
    }
    if (ctx.inBounds(cell) && occludes(ctx.get(cell))) return true;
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
  /** Changes sent since the engine last settled. */
  private readonly sent: Sent[] = [];

  /** The cell `key` holds a sensor. */
  track(key: number, pos: BlockPos): void {
    if (!this.sensors.has(key)) this.sensors.set(key, pos);
  }

  /** The cell `key` holds no sensor (any more). */
  untrack(key: number): void {
    if (this.sensors.size > 0 && this.sensors.delete(key)) this.travelling.delete(key);
  }

  /**
   * A block changed at `pos` by `cause` (R38): a change a sensor could hear waits until the
   * engine has settled ({@link Vibrations.settled}), as the game makes the change, updates its
   * neighbours and only then sends the vibration (a calibrated sensor's input is already there).
   */
  heard(
    ctx: PartContext,
    pos: BlockPos,
    before: BlockState | null | undefined,
    after: BlockState | null | undefined,
    cause?: RedstoneChangeCause,
  ): void {
    if (this.sensors.size === 0) return;
    const kind = vibrationKind(ctx, before, after, cause);
    if (kind === undefined) return;
    if (ctx.facts.vibrationFacts() === undefined) {
      ctx.say('sculk_sensor.hear', 'a sculk sensor hearing a vibration happens only in Minecraft');
      return;
    }
    if (!ctx.facts.vibrationHeard(kind)) return;
    this.sent.push({ pos, kind, from: ctx.now });
  }

  /**
   * A game event at the exact point `at` (area coordinates) from `source` (none for the world's
   * own change), concerning the block `affected` where it has one (ADR 0138 D21 as amended, the
   * B1184 probe's R46 to R52). Plan brief B1185's seam: hears nothing yet (B1089 fills it).
   */
  gameEvent(
    _ctx: PartContext,
    _name: VibrationEventName,
    _at: Vec3,
    _source?: RedstoneGameEventSource,
    _affected?: BlockState | null,
  ): void {}

  /**
   * The game events a build sent before tick 0, with their ticks (D22 as replaced, the B1184
   * probe's R56): the sensors' phases run from them, so a sensor is on or cooling down at tick 0
   * as in the game. Plan brief B1185's seam for the parity harness (B1186): runs nothing yet
   * (B1089 fills it).
   */
  preTick(_ctx: PartContext, _events: readonly RedstoneTimedGameEvent[]): void {}

  /** The engine has settled: the sensors in range hear the changes sent since. */
  settled(ctx: PartContext): void {
    if (this.sent.length === 0) return;
    const facts = ctx.facts.vibrationFacts();
    const sent = this.sent.splice(0, this.sent.length);
    if (facts === undefined) return;
    for (const one of sent) this.reach(ctx, facts, one);
  }

  /** One change reaches the sensors in range (see the file's comment). */
  private reach(ctx: PartContext, facts: RedstoneVibrationFacts, one: Sent): void {
    const { pos, kind, from } = one;
    for (const [key, at] of this.sensors) {
      if (at.x === pos.x && at.y === pos.y && at.z === pos.z) continue;
      const sensor = ctx.get(at);
      if (sensor === null || ctx.facts.familyOf(sensor.name) !== 'sculk_sensor') continue;
      if ((sensor.properties.sculk_sensor_phase ?? 'inactive') !== 'inactive') continue;
      const calibrated = isCalibrated(sensor);
      const distance = Math.hypot(at.x - pos.x, at.y - pos.y, at.z - pos.z);
      const power = ctx.facts.vibrationPower(distance, calibrated);
      if (power <= 0) continue;
      if (calibrated && !this.listensFor(ctx, at, sensor, kind)) continue;
      const waiting = this.travelling.get(key);
      if (waiting !== undefined && (waiting.from !== from || waiting.distance <= distance)) {
        continue;
      }
      if (facts.woolOnLineBlocks && lineBlocked(ctx, pos, at)) continue;
      this.travelling.set(key, {
        pos: at,
        from,
        due: from + Math.floor(distance) + 1 + facts.delayAfterDistance,
        distance,
        power,
      });
    }
  }

  /** The block-entities phase: vibrations that arrive turn their sensors on. */
  tick(ctx: PartContext): void {
    if (this.travelling.size === 0) return;
    const facts = ctx.facts.vibrationFacts();
    for (const [key, one] of [...this.travelling]) {
      if (one.due > ctx.now) continue;
      this.travelling.delete(key);
      const sensor = ctx.get(one.pos);
      if (sensor === null || ctx.facts.familyOf(sensor.name) !== 'sculk_sensor') continue;
      if ((sensor.properties.sculk_sensor_phase ?? 'inactive') !== 'inactive') continue;
      const calibrated = isCalibrated(sensor);
      ctx.set(
        one.pos,
        ctx.with(sensor, { sculk_sensor_phase: 'active', power: String(one.power) }),
      );
      ctx.unschedule(one.pos);
      ctx.schedule(one.pos, activeTicks(ctx, facts, calibrated), 0);
      ctx.line(
        `${calibrated ? 'The calibrated sculk sensor' : 'The sculk sensor'} hears a vibration (strength ${one.power}).`,
      );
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
  }

  /** Whether a calibrated sensor listens for a change of `kind` now (its back input). */
  private listensFor(
    ctx: PartContext,
    pos: BlockPos,
    state: BlockState,
    kind: RedstoneChangeCause,
  ): boolean {
    const input = calibratedInput(ctx, pos, state);
    if (input <= 0) return true;
    const frequency = FREQUENCY[kind];
    if (frequency === undefined) {
      ctx.say(
        'vibrations.frequency',
        "a calibrated sculk sensor's frequencies other than a block broken (12) and placed (13)",
      );
      return false;
    }
    return frequency === input;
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
