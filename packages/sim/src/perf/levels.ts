/**
 * Light, Busy and Heavy (ADR 0154 D5, B1290): MSM's rule of thumb for how much a tick's work in
 * functions weighs, from the counts of a measuring run (`meter.ts`), calibrated once against the
 * game by the spike B1288. Work is counted in **units**, one unit the cost of one plain command;
 * each weight and threshold below names its source line in
 * `docs/reference/spikes/b1288/README.md` (measured on both targets, the same within noise, S12).
 *
 * The preview never says milliseconds (D5): a level is an estimate from running the functions in
 * the preview; real times come only from Measure in Minecraft (D7).
 */

/** A level: the findings' Busy and Heavy (B1289), and Light below them. */
export type PerfLevel = 'light' | 'busy' | 'heavy';

/** The levels from least to most. */
export const PERF_LEVELS: readonly PerfLevel[] = Object.freeze(['light', 'busy', 'heavy']);

/** The weight of each counted piece of work, in units of one plain command. */
export const PERF_UNITS = Object.freeze({
  /**
   * A command run, and a line only the game runs (counted from its line): 1. README line 48
   * ("A plain command | 1 | 1"); S4, line 32: 0.2 to 0.36 µs a command. A `function` line is a
   * command too (line 49: a call with its line 0.7 to 0.8).
   */
  command: 1,
  /**
   * Each entity a selector looks at (only those of the kinds `type=` names, and only those in
   * reach of a `distance=` bound): 0.05. README line 52 (0.035 to 0.075); S5, line 33.
   */
  look: 0.05,
  /**
   * Each entity `execute as|at` runs the rest for: 0.5, its command counted once on the line.
   * README line 54 (0.44 to 0.54 with its one command); S5, line 33.
   */
  selected: 0.5,
  /**
   * An entity's NBT read (`data get|modify entity`, `nbt=` for each entity it checks, `if data
   * entity`): 5. README line 57 (`nbt=` 4 to 7) and line 58 (`data get entity` of a marker 5 to
   * 6.5); S10, line 38.
   */
  nbtRead: 5,
  /** A player's NBT read: 25. README line 59 (25 to 31, with a path 23); S10, line 38. */
  playerNbtRead: 25,
  /**
   * Each block changed (in the area, or counted outside it): 10. README lines 60 to 62 (4 to 21; line 66 takes 10);
   * S7, line 35.
   */
  block: 10,
  /**
   * A macro call whose arguments were not among the function's recent ones: +10. README line 51
   * (+6 to +10 at the lower quartile); S8, line 36.
   */
  macroNew: 10,
  /** A macro call with arguments seen recently: +0.5. README line 50 (+0.35 to +0.6); S8, line 36. */
  macroRepeat: 0.5,
});

/**
 * How many argument sets the game keeps a macro function's lines for: 8. README line 36 (S8: "the
 * same set, or eight sets in turn: the game keeps recent instantiations").
 */
export const PERF_MACRO_RECENT = 8;

/**
 * The most units a tick for **Light**: 1,500. README line 70 ("up to 1,500 | up to 0.5 ms, 1 % of
 * the tick").
 */
export const PERF_LIGHT_MAX_UNITS = 1_500;

/**
 * The most units a tick for **Busy**: 15,000; above it is **Heavy**. README lines 71 and 72
 * ("1,500 to 15,000 | 0.5 to 5 ms"; "over 15,000, or any tick reaching
 * `max_command_sequence_length`").
 */
export const PERF_BUSY_MAX_UNITS = 15_000;

/** The counts a level is worked out from (one function's, or the whole mod's, in one tick). */
export interface PerfUnitCounts {
  /** Commands run. */
  readonly commands: number;
  /** Lines only the game runs, counted from their line. */
  readonly notRun: number;
  readonly looks: number;
  readonly selected: number;
  readonly nbtReads: number;
  readonly playerNbtReads: number;
  /** Blocks changed in the area. */
  readonly blocks: number;
  /** Blocks counted, not run (outside the area, or a line only the game runs). */
  readonly blocksCounted: number;
  readonly macroNew: number;
  readonly macroRepeat: number;
}

/** The units of some counts (see {@link PERF_UNITS}). */
export function perfUnits(counts: PerfUnitCounts): number {
  const u = PERF_UNITS;
  return (
    (counts.commands + counts.notRun) * u.command +
    counts.looks * u.look +
    counts.selected * u.selected +
    counts.nbtReads * u.nbtRead +
    counts.playerNbtReads * u.playerNbtRead +
    (counts.blocks + counts.blocksCounted) * u.block +
    counts.macroNew * u.macroNew +
    counts.macroRepeat * u.macroRepeat
  );
}

/**
 * The level of a tick's units: Light up to {@link PERF_LIGHT_MAX_UNITS}, Busy up to
 * {@link PERF_BUSY_MAX_UNITS}, Heavy above, and Heavy whenever a run reached the game's
 * `max_command_sequence_length` (README line 72).
 */
export function perfLevel(units: number, reachedLimit = false): PerfLevel {
  if (reachedLimit || units > PERF_BUSY_MAX_UNITS) return 'heavy';
  return units > PERF_LIGHT_MAX_UNITS ? 'busy' : 'light';
}

/** The higher of two levels. */
export const higherLevel = (a: PerfLevel, b: PerfLevel): PerfLevel =>
  PERF_LEVELS.indexOf(a) >= PERF_LEVELS.indexOf(b) ? a : b;
