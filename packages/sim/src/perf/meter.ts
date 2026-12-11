/**
 * The meter (ADR 0154 D4, B1290): what a measuring run's functions did, counted per function and
 * per tick from the function engine's hook (`FunctionEngine.measureWith`, the `CommandMeter` of
 * `commands/vanilla.ts`). It counts commands run, lines only the game runs (from their line:
 * "counted, not run"), the entities each selector looked at, the entities `execute as|at` ran the
 * rest for, NBT reads, blocks changed (and blocks a command changes outside the area), macro
 * calls with new or recent arguments, calls and their depth, schedules, and the ticks a run
 * reached the game's `max_command_sequence_length`.
 *
 * Each count goes to the function whose line is running (its own work; what it calls is counted
 * in the callee). The load run is counted apart from the ticks. A function's and the mod's level
 * is that of their **worst tick** (a scheduled hitch counts as much as steady work), Heavy when a
 * run reached the limit (`levels.ts`).
 *
 * The meter is the one impure piece of a measuring run: its time limit reads a clock the caller
 * passes in; nothing it counts depends on the clock.
 */

import type { JsonObject } from '@msm/plugin-api';
import type { CommandMeter } from '../commands/vanilla.js';
import {
  PERF_MACRO_RECENT,
  type PerfLevel,
  type PerfUnitCounts,
  perfLevel,
  perfUnits,
} from './levels.js';
import { type PerfLine, readPerfLine } from './read.js';

/** What the meter counts for one function (or the whole mod) over some ticks. */
export interface PerfCounts extends PerfUnitCounts {
  /** Times a function started (a call, a tag's member, a schedule). */
  readonly calls: number;
  /** Functions it scheduled. */
  readonly schedules: number;
}

type MutableCounts = { -readonly [K in keyof PerfCounts]: number };

const COUNT_KEYS: readonly (keyof PerfCounts)[] = Object.freeze([
  'commands',
  'notRun',
  'looks',
  'selected',
  'nbtReads',
  'playerNbtReads',
  'blocks',
  'blocksCounted',
  'macroNew',
  'macroRepeat',
  'calls',
  'schedules',
]);

const zero = (): MutableCounts => ({
  commands: 0,
  notRun: 0,
  looks: 0,
  selected: 0,
  nbtReads: 0,
  playerNbtReads: 0,
  blocks: 0,
  blocksCounted: 0,
  macroNew: 0,
  macroRepeat: 0,
  calls: 0,
  schedules: 0,
});

function addInto(into: MutableCounts, from: PerfCounts): void {
  for (const key of COUNT_KEYS) into[key] += from[key];
}

function reset(counts: MutableCounts): void {
  for (const key of COUNT_KEYS) counts[key] = 0;
}

/** The id the counts of lines outside any function go to (a typed line, a command block). */
export const PERF_OUTSIDE_FUNCTIONS = '';

/** One function's counts in a measuring run. */
export interface PerfFunctionMeter {
  /** The function's id ({@link PERF_OUTSIDE_FUNCTIONS} for lines outside functions). */
  readonly id: string;
  /** Its counts over the measured ticks (the load apart). */
  readonly counts: PerfCounts;
  /** Its counts in the load run. */
  readonly load: PerfCounts;
  /** Ticks it ran in. */
  readonly ticksRan: number;
  /** Its units over the measured ticks. */
  readonly units: number;
  /** Units a measured tick, on average. */
  readonly meanUnits: number;
  /** Its units in its worst tick, and that tick. */
  readonly worstUnits: number;
  readonly worstTick?: number;
  /** Its units in the load run. */
  readonly loadUnits: number;
  /** The deepest call it ran at (1: nothing called it). */
  readonly deepest: number;
  /** Ticks in which a run it started reached the limit and stopped. */
  readonly limitTicks: number;
  /** The commands of its lines only the game runs ("counted, not run"), sorted. */
  readonly notRunCommands: readonly string[];
  /** Its level: its worst tick's (Heavy when a run it started reached the limit). */
  readonly level: PerfLevel;
}

/** One measured tick of the whole mod. */
export interface PerfTickMeter {
  readonly tick: number;
  /** Commands run and counted that tick. */
  readonly commands: number;
  readonly units: number;
  /** A run reached the limit that tick. */
  readonly reachedLimit: boolean;
}

/** Everything a measuring run's meter counted. */
export interface PerfMeterReport {
  /** The measured ticks in order (the load apart). */
  readonly ticks: readonly PerfTickMeter[];
  /** Every function that ran, by worst tick (most first), then id. */
  readonly functions: readonly PerfFunctionMeter[];
  /** The load run: its counts, units and level. */
  readonly load: { readonly counts: PerfCounts; readonly units: number; readonly level: PerfLevel };
  /** The whole mod over the measured ticks. */
  readonly mod: {
    readonly counts: PerfCounts;
    readonly meanUnits: number;
    readonly worstUnits: number;
    readonly worstTick?: number;
    /** Ticks in which a run reached the limit. */
    readonly ticksAtLimit: number;
    /** The deepest call of the run. */
    readonly deepest: number;
    readonly level: PerfLevel;
  };
  /** The time limit stopped the run before its ticks were done. */
  readonly stoppedByTime: boolean;
}

/** How a meter is made. */
export interface PerfMeterOptions {
  /** The clock its time limit reads, in milliseconds. */
  readonly now: () => number;
  /** The most milliseconds the run may take; none when absent. */
  readonly timeLimitMs?: number;
}

/** How often (in commands) the meter reads its clock. */
const CLOCK_EVERY = 1024;

class Entry {
  readonly tick = zero();
  readonly total = zero();
  readonly load = zero();
  readonly notRun = new Set<string>();
  /** Recent macro argument sets, newest last. */
  readonly recent: string[] = [];
  ticksRan = 0;
  units = 0;
  worstUnits = 0;
  worstTick: number | undefined;
  deepest = 0;
  limitTicks = 0;
  limitThisTick = false;
  touched = false;

  readonly id: string;

  constructor(id: string) {
    this.id = id;
  }
}

/** The meter of one measuring run; see the module comment. */
export class PerfMeter implements CommandMeter {
  private readonly entries = new Map<string, Entry>();
  private readonly touched: Entry[] = [];
  private readonly ticks: PerfTickMeter[] = [];
  private readonly lines = new Map<string, PerfLine>();
  private readonly now: () => number;
  private readonly deadline: number;
  private phase: 'load' | 'tick' = 'load';
  private tickNumber = 0;
  private tickCommands = 0;
  private tickAtLimit = false;
  private loadAtLimit = false;
  private current: Entry;
  private sinceClock = 0;
  private stoppedNow = false;
  private deepestNow = 0;

  constructor(options: PerfMeterOptions) {
    this.now = options.now;
    this.deadline =
      options.timeLimitMs === undefined ? Infinity : options.now() + options.timeLimitMs;
    this.current = this.entry(PERF_OUTSIDE_FUNCTIONS);
  }

  /** True once the time limit has passed. */
  get stopped(): boolean {
    return this.stoppedNow;
  }

  /** Reads the clock now (between ticks); true when the time limit has passed. */
  checkTime(): boolean {
    if (!this.stoppedNow && this.now() > this.deadline) this.stoppedNow = true;
    return this.stoppedNow;
  }

  /** Counts from here on go to the load run. */
  beginLoad(): void {
    this.phase = 'load';
  }

  /** Counts from here on go to tick `tick`. */
  beginTick(tick: number): void {
    this.phase = 'tick';
    this.tickNumber = tick;
    this.tickCommands = 0;
    this.tickAtLimit = false;
  }

  /** Ends the tick begun last: each function's units, worst tick and limit, and the mod's. */
  endTick(): void {
    let units = 0;
    for (const entry of this.touched) {
      entry.touched = false;
      const own = perfUnits(entry.tick);
      units += own;
      if (entry.tick.calls > 0 || entry.tick.commands + entry.tick.notRun > 0) entry.ticksRan += 1;
      entry.units += own;
      if (entry.worstTick === undefined || own > entry.worstUnits) {
        entry.worstUnits = own;
        entry.worstTick = this.tickNumber;
      }
      if (entry.limitThisTick) entry.limitTicks += 1;
      entry.limitThisTick = false;
      addInto(entry.total, entry.tick);
      reset(entry.tick);
    }
    this.touched.length = 0;
    this.ticks.push({
      tick: this.tickNumber,
      commands: this.tickCommands,
      units,
      reachedLimit: this.tickAtLimit,
    });
  }

  // CommandMeter -----------------------------------------------------------------------------

  command(fn: string | undefined, line: number, text: string, ran: boolean): void {
    const entry = this.entry(fn ?? PERF_OUTSIDE_FUNCTIONS);
    this.current = entry;
    const counts = this.bucket(entry);
    this.tickCommands += 1;
    if (ran) counts.commands += 1;
    else {
      counts.notRun += 1;
      const read = this.read(text, line);
      entry.notRun.add(read.command);
      for (const change of read.blocks) {
        if (change.volume !== undefined) counts.blocksCounted += change.volume;
      }
    }
    this.sinceClock += 1;
    if (this.sinceClock >= CLOCK_EVERY) {
      this.sinceClock = 0;
      this.checkTime();
    }
  }

  enter(fn: string, depth: number): void {
    const entry = this.entry(fn);
    this.bucket(entry).calls += 1;
    if (depth > entry.deepest) entry.deepest = depth;
    if (depth > this.deepestNow) this.deepestNow = depth;
  }

  macroCall(fn: string, args: JsonObject): void {
    const entry = this.entry(fn);
    const key = JSON.stringify(args);
    const at = entry.recent.indexOf(key);
    const counts = this.bucket(entry);
    if (at >= 0) {
      counts.macroRepeat += 1;
      entry.recent.splice(at, 1);
    } else {
      counts.macroNew += 1;
      if (entry.recent.length >= PERF_MACRO_RECENT) entry.recent.shift();
    }
    entry.recent.push(key);
  }

  limitReached(fn: string): void {
    const entry = this.entry(fn);
    this.bucket(entry);
    if (this.phase === 'tick') {
      entry.limitThisTick = true;
      this.tickAtLimit = true;
    } else {
      // The load run reaching it: as heavy as can be, said by the load's level.
      this.loadAtLimit = true;
    }
  }

  looked(count: number): void {
    this.bucket(this.current).looks += count;
  }

  selected(count: number): void {
    this.bucket(this.current).selected += count;
  }

  nbtRead(player: boolean): void {
    const counts = this.bucket(this.current);
    if (player) counts.playerNbtReads += 1;
    else counts.nbtReads += 1;
  }

  blocks(changed: number, outside: number): void {
    const counts = this.bucket(this.current);
    counts.blocks += changed;
    counts.blocksCounted += outside;
  }

  scheduled(): void {
    this.bucket(this.current).schedules += 1;
  }

  // -------------------------------------------------------------------------------------------

  /** What the meter counted, in one report. */
  report(): PerfMeterReport {
    const measured = this.ticks.length;
    const functions: PerfFunctionMeter[] = [];
    const mod = zero();
    const load = zero();
    for (const entry of this.entries.values()) {
      addInto(mod, entry.total);
      addInto(load, entry.load);
      const used =
        entry.ticksRan > 0 ||
        entry.load.calls + entry.load.commands + entry.load.notRun > 0 ||
        entry.total.commands + entry.total.notRun > 0;
      if (!used) continue;
      const loadUnits = perfUnits(entry.load);
      functions.push({
        id: entry.id,
        counts: { ...entry.total },
        load: { ...entry.load },
        ticksRan: entry.ticksRan,
        units: entry.units,
        meanUnits: measured === 0 ? 0 : entry.units / measured,
        worstUnits: entry.worstUnits,
        ...(entry.worstTick === undefined ? {} : { worstTick: entry.worstTick }),
        loadUnits,
        deepest: entry.deepest,
        limitTicks: entry.limitTicks,
        notRunCommands: [...entry.notRun].sort(),
        level: perfLevel(entry.worstUnits, entry.limitTicks > 0),
      });
    }
    functions.sort(
      (a, b) => b.worstUnits - a.worstUnits || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    let worst = 0;
    let worstTick: number | undefined;
    let total = 0;
    let atLimit = 0;
    for (const tick of this.ticks) {
      total += tick.units;
      if (tick.reachedLimit) atLimit += 1;
      if (worstTick === undefined || tick.units > worst) {
        worst = tick.units;
        worstTick = tick.tick;
      }
    }
    const loadUnits = perfUnits(load);
    return {
      ticks: [...this.ticks],
      functions,
      load: { counts: load, units: loadUnits, level: perfLevel(loadUnits, this.loadAtLimit) },
      mod: {
        counts: mod,
        meanUnits: measured === 0 ? 0 : total / measured,
        worstUnits: worst,
        ...(worstTick === undefined ? {} : { worstTick }),
        ticksAtLimit: atLimit,
        deepest: this.deepestNow,
        level: perfLevel(worst, atLimit > 0),
      },
      stoppedByTime: this.stoppedNow,
    };
  }

  private entry(id: string): Entry {
    let entry = this.entries.get(id);
    if (entry === undefined) {
      entry = new Entry(id);
      this.entries.set(id, entry);
    }
    return entry;
  }

  /** The counts this phase adds to for `entry` (marking it touched in a tick). */
  private bucket(entry: Entry): MutableCounts {
    if (this.phase === 'load') return entry.load;
    if (!entry.touched) {
      entry.touched = true;
      this.touched.push(entry);
    }
    return entry.tick;
  }

  /** A line only the game runs, read once by its text (B1289's reading). */
  private read(text: string, line: number): PerfLine {
    let read = this.lines.get(text);
    if (read === undefined) {
      read = readPerfLine(text, line, false);
      this.lines.set(text, read);
    }
    return read;
  }
}
