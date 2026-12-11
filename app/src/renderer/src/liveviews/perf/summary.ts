/**
 * What the live views worker's lane `perf` answers (ADR 0154 D1, D8; B1291): the reading of a
 * mod's functions (`@msm/sim`'s `readPerformance`, B1289) cut down to plain data the page, the
 * Function editor's **How heavy it is** line and Things to fix need, so no `Map` or graph is
 * copied out of the worker.
 *
 * Sim-free on purpose (`@msm/sim` for types only): the worker makes a summary with
 * {@link summarisePerfReading}; the page's and the line's chunks read it.
 *
 * @packageDocumentation
 */

import type {
  PerfFinding,
  PerfLevel,
  PerfLimits,
  PerfRate,
  PerfReading,
  PerfRun,
  PerfScenario,
} from '@msm/sim';

/** One function of the mod, as the page lists it. */
export interface PerfFunctionSummary {
  readonly id: string;
  /** How often it can run (D2). */
  readonly rate: PerfRate;
  /** The commands one run of it can take through its calls (each loop once), read, not run. */
  readonly commands: number;
  /** A loop is on the way (counted once). */
  readonly loop: boolean;
  /** A call on the way runs for each of many mobs and things (counted once). */
  readonly perEntity: boolean;
  /** Its line with the largest share, its text and its share. */
  readonly biggestLine?: number;
  readonly biggestText?: string;
  readonly biggestCommands?: number;
  /** It takes values when it runs (`$` lines). */
  readonly macro: boolean;
  /** Its level from reading its lines: its worst finding's, Light without one. */
  readonly level: PerfLevel;
}

/** The lane's answer for one lowering. */
export interface PerfSummary {
  /** Every function, by id. */
  readonly functions: readonly PerfFunctionSummary[];
  readonly findings: readonly PerfFinding[];
  readonly limits: PerfLimits;
}

/** What the lane's reading takes: the lowered files it reads, as text by path. */
export interface PerfReadInput {
  readonly files: Readonly<Record<string, string>>;
}

/** What **Run it for ten seconds** takes (D4). */
export interface PerfRunInput {
  /** The lowered mod, as text (and the bytes of templates) by path. */
  readonly files: Readonly<Record<string, string | Uint8Array>>;
  readonly scenario: PerfScenario;
  /** Ticks after the load (200 by default, ten seconds). */
  readonly ticks?: number;
  /** A number that changes with every press, so a run is never answered from the cache. */
  readonly run: number;
}

/** The levels from least to most, as `@msm/sim` orders them. */
const ORDER: readonly PerfLevel[] = ['light', 'busy', 'heavy'];

/** The higher of two levels. */
export const higherPerfLevel = (a: PerfLevel, b: PerfLevel): PerfLevel =>
  ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b;

/** The reading cut down to {@link PerfSummary} (in the worker). */
export function summarisePerfReading(reading: PerfReading): PerfSummary {
  const levels = new Map<string, PerfLevel>();
  for (const finding of reading.findings) {
    levels.set(
      finding.function,
      higherPerfLevel(levels.get(finding.function) ?? 'light', finding.level),
    );
  }
  const functions: PerfFunctionSummary[] = [];
  for (const fn of reading.functions.values()) {
    const cost = reading.graph.costs.get(fn.id);
    const biggest =
      cost?.biggestLine === undefined
        ? undefined
        : fn.lines.find((line) => line.line === cost.biggestLine);
    functions.push({
      id: fn.id,
      rate: reading.graph.rates.get(fn.id) ?? 'nothing',
      commands: cost?.commands ?? 0,
      loop: cost?.loop ?? false,
      perEntity: cost?.perEntity ?? false,
      ...(cost?.biggestLine === undefined ? {} : { biggestLine: cost.biggestLine }),
      ...(biggest === undefined ? {} : { biggestText: biggest.text }),
      ...(cost?.biggestLineCommands === undefined
        ? {}
        : { biggestCommands: cost.biggestLineCommands }),
      macro: fn.macro,
      level: levels.get(fn.id) ?? 'light',
    });
  }
  functions.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { functions, findings: reading.findings, limits: reading.limits };
}

/** The mod's level from its reading: the worst of the functions that something starts. */
export function modLevelOf(summary: PerfSummary): PerfLevel {
  let level: PerfLevel = 'light';
  for (const fn of summary.functions) {
    if (fn.rate !== 'nothing') level = higherPerfLevel(level, fn.level);
  }
  for (const finding of summary.findings) {
    if (finding.id === 'perf.recursion' || finding.id === 'perf.over-limit') {
      level = higherPerfLevel(level, finding.level);
    }
  }
  return level;
}

/** A finding's key: its id, function and line. */
export const perfFindingKey = (finding: PerfFinding): string =>
  `${finding.id} ${finding.function} ${finding.line}`;

/** The findings of one function, Heavy first, then by line. */
export function findingsOf(summary: PerfSummary, functionId: string): PerfFinding[] {
  return summary.findings
    .filter((finding) => finding.function === functionId)
    .sort((a, b) => (a.level === b.level ? 0 : a.level === 'heavy' ? -1 : 1) || a.line - b.line);
}

export type { PerfRun };
