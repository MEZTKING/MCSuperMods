/**
 * Command blocks in Try it (B744, ADR 0132 K29 and GL22): the three blocks run their command as
 * the game does, in the same tick order and with the same chain rules, so a game built from
 * command blocks plays in the preview.
 *
 * What it follows (K29, measured by B740 on both targets; the order of the steps is the game's
 * own `CommandBlock` code as the spike observed it):
 *
 * - A block is **active** while `auto` is set or it is powered. An impulse or repeating block
 *   that becomes active (a rising edge: the Power tool, a redstone signal reaching it, or
 *   `auto:1b` set by `setblock`, `data merge` or a placed template) checks its
 *   condition and is due: the game schedules its block tick one game tick on, and its block
 *   ticks come after the tick function, so a block that became active between ticks (your click,
 *   a command typed) or in the tick function runs in the next block ticks, and one made active by
 *   another command block runs a tick later. An impulse block runs once a rising edge; a
 *   repeating block runs every tick while it stays active.
 * - Command blocks run **after** the tick function, in the order they became due.
 * - When a head block runs, the chain follows its facing: each chain command block in front runs
 *   when it is active (a chain block with `auto:0b` needs its own power), then the walk turns to
 *   that block's own facing. The walk stops at a block that is not a chain command block, or at
 *   one that has already run this tick (a loop), and after `max_command_sequence_length` steps,
 *   with the game's warning.
 * - A **conditional** block reads the block behind it (opposite its facing): it runs only when
 *   that is a command block whose `SuccessCount` is above 0; a skipped conditional sets its own
 *   `SuccessCount` to 0. A repeating block uses the condition it checked a tick earlier, as the
 *   game does.
 * - `command_blocks_work` false: a block runs nothing and its `SuccessCount` is 0 (the chain is
 *   still walked).
 * - Commands run as the server at the block's centre, quietly, through the function engine.
 *   `SuccessCount` is 1 when the command succeeded and 0 when it failed (the game counts each
 *   success of a command that forks, such as `execute as @a`; the preview counts one).
 *
 * Power (B902, the B900 spike's R19): with the host's {@link CommandBlockHost.signal} (the
 * redstone engine's `powered`), a signal that travels powers a block as in the game (dust, a
 * repeater, a torch under it); the engine runs after the tick function and before the redstone
 * engine's scheduled ticks. Each run tells the host ({@link CommandBlockHost.outputChanged}), so
 * a comparator reading the block follows its `SuccessCount`. Without a `signal` the blocks right
 * beside a command block power it, as before (a host with no redstone facts).
 *
 * Approximations, said once as "Only in Minecraft": a block's output (`TrackOutput`,
 * `command_block_output`) and its custom name as the speaker of `say`.
 */
import type { JsonObject } from '@msm/plugin-api';
import type { SimTrace } from '../events/trace.js';
import type { BlockPos, BlockState, SimEffect, SimLog, Vec3 } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';
import {
  type CommandBlockInfo,
  type CommandBlockKind,
  commandBlockDefaults,
  commandBlockKind,
  FACING_STEPS,
  flag,
  numberField,
  readCommandBlock,
  stepAlong,
} from './data.js';

/** The game rule that turns command blocks on and off (K29). */
export const COMMAND_BLOCKS_WORK_RULE = 'command_blocks_work';

/** The game rule that caps a chain (K29). */
export const MAX_SEQUENCE_RULE = 'max_command_sequence_length';

/** The game's default for {@link MAX_SEQUENCE_RULE}. */
export const DEFAULT_MAX_SEQUENCE = 65_536;

/** How often a block that keeps running the same way is written to What happened (ticks). */
export const TRACE_EVERY_TICKS = 20;

/** How often a block that keeps running the same way lights again (ticks). */
export const LIGHT_EVERY_TICKS = 4;

/** What the engine borrows from the area. */
export interface CommandBlockHost {
  readonly world: SimWorld;
  readonly log: SimLog;
  /** What happened (each run, with its block). */
  readonly trace?: SimTrace;
  /** The tick now. */
  now(): number;
  /**
   * Runs one command as the server at `at` (area coordinates), quietly; true when it
   * succeeded.
   */
  run(command: string, at: Vec3): boolean;
  /** A game rule as commands set it, or `undefined` (its default). */
  rule(name: string): boolean | number | undefined;
  /** The target's game rule names, when known: a rule not among them keeps its default. */
  readonly knownRules?: readonly string[] | undefined;
  /** Shows an effect (the block lighting up or dimming). */
  effect?(effect: SimEffect): void;
  /**
   * Whether a redstone signal reaches the block at `pos` (the redstone engine's `powered`, B902).
   * Without it, or when it answers `undefined` (no redstone facts), only the blocks right beside
   * a command block power it.
   */
  signal?(pos: BlockPos): boolean | undefined;
  /** A block's `SuccessCount` may have changed (a comparator reading it looks again, B902). */
  outputChanged?(pos: BlockPos): void;
}

/** What a command block did last. */
export interface CommandBlockRun {
  /** The tick it ran or was skipped. */
  readonly tick: number;
  /** True when it ran its command; false when it was skipped (its condition not met). */
  readonly ran: boolean;
  /** Whether the command succeeded (its `SuccessCount` above 0). */
  readonly success: boolean;
}

/** A command block with what it did last, for the app's chip. */
export interface CommandBlockStatus extends CommandBlockInfo {
  readonly powered: boolean;
  readonly last?: CommandBlockRun;
}

interface Tracked {
  kind: CommandBlockKind;
  lastActive: boolean;
  lastSignal: boolean;
}

interface Due {
  readonly key: number;
  readonly pos: BlockPos;
  readonly kind: CommandBlockKind;
  readonly tick: number;
}

const KIND_WORDS: Readonly<Record<CommandBlockKind, string>> = Object.freeze({
  impulse: 'impulse command block',
  chain: 'chain command block',
  repeating: 'repeating command block',
});

/** Blocks that power a command block right beside them, always. */
const ALWAYS_POWER = new Set(['minecraft:redstone_block']);

/** Blocks that power a command block beside them while their `powered` property is true. */
const POWERED_WHEN = (name: string): boolean =>
  name === 'minecraft:lever' ||
  name.endsWith('_button') ||
  name.endsWith('_pressure_plate') ||
  name === 'minecraft:tripwire_hook' ||
  name === 'minecraft:detector_rail' ||
  name === 'minecraft:observer';

/** Blocks that power a command block beside them while lit. */
const LIT_WHEN = (name: string): boolean =>
  name === 'minecraft:redstone_torch' || name === 'minecraft:redstone_wall_torch';

/** Blocks that power a command block beside them while their `power` is above 0. */
const POWER_LEVEL = (name: string): boolean =>
  name === 'minecraft:redstone_wire' ||
  name === 'minecraft:light_weighted_pressure_plate' ||
  name === 'minecraft:heavy_weighted_pressure_plate' ||
  name === 'minecraft:daylight_detector' ||
  name === 'minecraft:target' ||
  name === 'minecraft:sculk_sensor' ||
  name === 'minecraft:calibrated_sculk_sensor';

/** Whether a block gives a redstone signal to the blocks beside it (see the module comment). */
export function givesSignal(state: BlockState | null): boolean {
  if (state === null) return false;
  if (ALWAYS_POWER.has(state.name)) return true;
  if (POWERED_WHEN(state.name)) return state.properties.powered === 'true';
  if (LIT_WHEN(state.name)) return state.properties.lit === 'true';
  if (POWER_LEVEL(state.name)) return Number(state.properties.power ?? '0') > 0;
  return false;
}

const SIDES = Object.values(FACING_STEPS);

/** The command blocks of an area; see the module comment. */
export class CommandBlockEngine {
  private readonly host: CommandBlockHost;
  private readonly tracked = new Map<number, Tracked>();
  private due: Due[] = [];
  private readonly lastRun = new Map<number, CommandBlockRun>();
  private readonly lastTraced = new Map<number, { tick: number; key: string }>();
  private readonly lastLit = new Map<number, { tick: number; key: string }>();
  private saidApprox = false;
  private readonly stop: () => void;
  /** How many commands command blocks ran (for tests and the frame-rate check). */
  runs = 0;

  constructor(host: CommandBlockHost) {
    this.host = host;
    const { world } = host;
    for (const { pos, state } of world.blocks()) this.seen(pos, state);
    this.stop = world.onChange((change) => this.seen(change.pos, change.state));
  }

  /** Stops listening to the world. */
  dispose(): void {
    this.stop();
  }

  /** Forgets everything (the area was cleared); blocks still standing are found again. */
  reset(): void {
    this.tracked.clear();
    this.due = [];
    this.lastRun.clear();
    this.lastTraced.clear();
    this.lastLit.clear();
    this.saidApprox = false;
    for (const { pos, state } of this.host.world.blocks()) this.seen(pos, state);
  }

  /** How many command blocks the area holds. */
  get count(): number {
    return this.tracked.size;
  }

  /** A command block with what it did last, or `undefined` when `pos` holds none. */
  status(pos: BlockPos): CommandBlockStatus | undefined {
    const { world } = this.host;
    const info = readCommandBlock(pos, world.get(pos), world.blockEntity(pos));
    if (info === undefined) return undefined;
    const last = this.lastRun.get(this.key(pos));
    return {
      ...info,
      powered: flag(world.blockEntity(pos)?.powered),
      ...(last === undefined ? {} : { last }),
    };
  }

  /**
   * One tick, after the tick function (K29): blocks that became active since the last tick are
   * due now, blocks due now run, then power is read again and blocks the runs made active are
   * due next tick (see the module comment).
   */
  tick(): void {
    const now = this.host.now();
    this.readPower(now);
    if (this.due.length > 0) {
      const ready = this.due.filter((one) => one.tick <= now);
      this.due = this.due.filter((one) => one.tick > now);
      for (const one of ready) this.runHead(one, now);
      this.readPower(now + 1);
    }
  }

  // -------------------------------------------------------------------------------------------

  private key(pos: BlockPos): number {
    const { world } = this.host;
    return (pos.y * world.sizeZ + pos.z) * world.sizeX + pos.x;
  }

  private posOf(key: number): BlockPos {
    const { world } = this.host;
    return {
      x: key % world.sizeX,
      z: Math.floor(key / world.sizeX) % world.sizeZ,
      y: Math.floor(key / (world.sizeX * world.sizeZ)),
    };
  }

  /** A block changed: command blocks are tracked, and get their data when they have none. */
  private seen(pos: BlockPos, state: BlockState | null): void {
    const key = this.key(pos);
    const kind = state === null ? undefined : commandBlockKind(state.name);
    if (kind === undefined) {
      if (this.tracked.delete(key)) {
        this.due = this.due.filter((one) => one.key !== key);
        this.lastRun.delete(key);
      }
      return;
    }
    const known = this.tracked.get(key);
    if (known !== undefined && known.kind === kind) return;
    // A command block placed beside a signal is not powered by it until a neighbour changes
    // (the game checks its power only on a neighbour update).
    this.tracked.set(key, { kind, lastActive: false, lastSignal: this.signalAround(pos) });
    this.due = this.due.filter((one) => one.key !== key);
    this.entityOf(pos);
  }

  /** A command block's data, made with the game's defaults when it has none. */
  private entityOf(pos: BlockPos): JsonObject | undefined {
    const { world } = this.host;
    const own = world.blockEntity(pos);
    if (own !== undefined) return own;
    const fresh = commandBlockDefaults();
    return world.setBlockEntity(pos, fresh) ? fresh : undefined;
  }

  private signalAround(pos: BlockPos): boolean {
    const signal = this.host.signal?.(pos);
    if (signal !== undefined) return signal;
    const { world } = this.host;
    for (const side of SIDES) {
      if (givesSignal(world.get({ x: pos.x + side.x, y: pos.y + side.y, z: pos.z + side.z }))) {
        return true;
      }
    }
    return false;
  }

  /** Reads power beside each block; an impulse or repeating block that became active is due at `at`. */
  private readPower(at: number): void {
    for (const [key, one] of this.tracked) {
      const pos = this.posOf(key);
      const data = this.entityOf(pos);
      if (data === undefined) continue;
      // A neighbour's signal sets `powered` when it changes (the game's neighbour update); the
      // Power tool and `data merge` set it directly and keep it until the signal changes.
      const signal = this.signalAround(pos);
      if (signal !== one.lastSignal) {
        one.lastSignal = signal;
        data.powered = signal ? 1 : 0;
      }
      const active = flag(data.auto) || flag(data.powered);
      if (active && !one.lastActive && one.kind !== 'chain' && !this.isDue(key)) {
        this.markConditionMet(pos);
        this.due.push({ key, pos, kind: one.kind, tick: at });
      }
      one.lastActive = active;
    }
  }

  private isDue(key: number): boolean {
    return this.due.some((one) => one.key === key);
  }

  /**
   * Checks a block's condition and keeps it in `conditionMet`: true for an unconditional block,
   * else whether the block behind it is a command block whose last run succeeded.
   */
  private markConditionMet(pos: BlockPos): boolean {
    const { world } = this.host;
    const state = world.get(pos);
    const data = this.entityOf(pos);
    if (state === null || data === undefined) return false;
    let met = true;
    if (state.properties.conditional === 'true') {
      const facing = state.properties.facing ?? 'north';
      const behind = stepAlong(pos, facing, -1);
      const back = world.get(behind);
      met =
        back !== null &&
        commandBlockKind(back.name) !== undefined &&
        numberField(world.blockEntity(behind)?.SuccessCount) > 0;
    }
    data.conditionMet = met ? 1 : 0;
    return met;
  }

  private ruleNumber(name: string, fallback: number): number {
    if (this.host.knownRules !== undefined && !this.host.knownRules.includes(name)) return fallback;
    const value = this.host.rule(name);
    return typeof value === 'number' ? value : fallback;
  }

  private ruleOn(name: string, fallback: boolean): boolean {
    if (this.host.knownRules !== undefined && !this.host.knownRules.includes(name)) return fallback;
    const value = this.host.rule(name);
    return typeof value === 'boolean' ? value : fallback;
  }

  /** A due impulse or repeating block runs (the game's scheduled block tick). */
  private runHead(one: Due, now: number): void {
    const { world } = this.host;
    const state = world.get(one.pos);
    if (state === null || commandBlockKind(state.name) !== one.kind) return;
    const data = this.entityOf(one.pos);
    if (data === undefined) return;
    const was = flag(data.conditionMet);
    if (one.kind === 'repeating') this.markConditionMet(one.pos);
    if (was) this.execute(one.pos, state, data, now);
    else if (state.properties.conditional === 'true') {
      data.SuccessCount = 0;
      this.record(one.pos, one.kind, data, now, false);
    }
    if (one.kind === 'repeating' && (flag(data.auto) || flag(data.powered))) {
      this.due.push({ ...one, tick: now + 1 });
    }
  }

  private execute(pos: BlockPos, state: BlockState, data: JsonObject, now: number): void {
    const kind = commandBlockKind(state.name) as CommandBlockKind;
    if (this.command(data) !== '') this.perform(pos, kind, data, now);
    else {
      data.SuccessCount = 0;
      this.record(pos, kind, data, now, true);
    }
    this.chain(pos, state.properties.facing ?? 'north', now);
  }

  private command(data: JsonObject): string {
    return typeof data.Command === 'string' ? data.Command.trim().replace(/^\//, '') : '';
  }

  /** Runs a block's command; false when it already ran this tick (the game's guard). */
  private perform(pos: BlockPos, kind: CommandBlockKind, data: JsonObject, now: number): boolean {
    const keepsTime = data.UpdateLastExecution === undefined || flag(data.UpdateLastExecution);
    if (keepsTime && numberField(data.LastExecution, -1) === now) return false;
    data.SuccessCount = 0;
    const command = this.command(data);
    let success = false;
    if (this.ruleOn(COMMAND_BLOCKS_WORK_RULE, true) && command !== '') {
      this.sayApprox();
      this.runs += 1;
      success = this.host.run(command, { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
      data.SuccessCount = success ? 1 : 0;
    }
    data.LastExecution = keepsTime ? now : -1;
    this.record(pos, kind, data, now, true);
    return true;
  }

  /** Walks the chain in front of a head block (see the module comment). */
  private chain(from: BlockPos, facing: string, now: number): void {
    const { world } = this.host;
    const max = this.ruleNumber(MAX_SEQUENCE_RULE, DEFAULT_MAX_SEQUENCE);
    let left = max;
    let pos = from;
    let dir = facing;
    while (left-- > 0) {
      pos = stepAlong(pos, dir);
      const state = world.get(pos);
      if (state === null || commandBlockKind(state.name) !== 'chain') break;
      const data = world.blockEntity(pos);
      if (data === undefined) break;
      if (flag(data.auto) || flag(data.powered)) {
        if (this.markConditionMet(pos)) {
          if (!this.perform(pos, 'chain', data, now)) break;
        } else if (state.properties.conditional === 'true') {
          data.SuccessCount = 0;
          this.record(pos, 'chain', data, now, false);
        }
      }
      dir = state.properties.facing ?? 'north';
    }
    if (left <= 0) {
      this.host.log.info(
        `Command Block chain tried to execute more than ${Math.max(max, 0)} steps!`,
      );
    }
  }

  /** Keeps what a block did, lights it and writes it to What happened (throttled). */
  private record(
    pos: BlockPos,
    kind: CommandBlockKind,
    data: JsonObject,
    now: number,
    ran: boolean,
  ): void {
    const key = this.key(pos);
    const success = numberField(data.SuccessCount) > 0;
    this.lastRun.set(key, { tick: now, ran, success });
    this.host.outputChanged?.(pos);
    const outcome = `${ran}:${success}`;
    const lit = this.lastLit.get(key);
    if (lit === undefined || lit.key !== outcome || now - lit.tick >= LIGHT_EVERY_TICKS) {
      this.lastLit.set(key, { tick: now, key: outcome });
      this.host.effect?.({
        kind: 'particle',
        id: 'minecraft:dust',
        position: { x: pos.x + 0.5, y: pos.y + 1.1, z: pos.z + 0.5 },
        options: {
          type: 'minecraft:dust',
          color: ran ? (success ? [0.35, 1, 0.35] : [1, 0.75, 0.3]) : [0.55, 0.55, 0.55],
          scale: 1.2,
        },
      });
    }
    const traced = this.lastTraced.get(key);
    if (
      kind === 'repeating' || kind === 'chain'
        ? traced !== undefined && traced.key === outcome && now - traced.tick < TRACE_EVERY_TICKS
        : false
    ) {
      return;
    }
    this.lastTraced.set(key, { tick: now, key: outcome });
    const where = `${pos.x}, ${pos.y}, ${pos.z}`;
    const command = this.command(data);
    const text = !ran
      ? `The ${KIND_WORDS[kind]} at ${where} was skipped: the block behind it had not succeeded.`
      : command === ''
        ? `The ${KIND_WORDS[kind]} at ${where} ran with no command.`
        : !this.ruleOn(COMMAND_BLOCKS_WORK_RULE, true)
          ? `The ${KIND_WORDS[kind]} at ${where} ran nothing: command blocks are turned off.`
          : `The ${KIND_WORDS[kind]} at ${where} ran /${command} (${success ? 'it worked' : 'it failed'}).`;
    const entry = {
      kind: ran ? ('action' as const) : ('skipped' as const),
      text,
      origin: {},
      action: 'command_block',
      pos: { x: pos.x, y: pos.y, z: pos.z },
    };
    if (this.host.trace !== undefined) this.host.trace.add(entry);
    else this.host.log.info(text);
  }

  private sayApprox(): void {
    if (this.saidApprox) return;
    this.saidApprox = true;
    this.host.log.onlyInMinecraft(
      "a command block's output and its name as the speaker of /say (the preview says each run in What happened)",
    );
  }
}
