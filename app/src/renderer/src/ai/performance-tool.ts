/**
 * The AI helper's read-only `performance_check` (ADR 0154 D12; B1295): what **Will it slow the
 * game?** reads in the mod's functions, in the page's words. The whole mod: its level, what runs
 * every tick, the heaviest functions with their biggest line, and the findings (paged by the
 * executor); one function: its level, how often it runs and its findings. Each finding with its
 * function, line, command, level, what it means and the suggestion; the id is given for the
 * helper's own reference, the words are the page's (`liveviews/perf/perf-words.ts`).
 *
 * Pure: it takes the lane's summary (`liveviews/perf/summary.ts`), which the window registers with
 * Things to fix's sources (`session/perf-checks.ts` `setPerfSummarySource`, from
 * `session/perf-doors.tsx`). It never runs the mod or the game and never gives milliseconds (D5).
 * The executor's handler only loads this chunk and calls {@link performanceCheck}, so the first
 * paint carries no more than that.
 *
 * @packageDocumentation
 */

import type { PerformanceCheckInput } from '@msm/ai';
import type { Project } from '@msm/core';
import type { PerfFinding } from '@msm/sim';
import {
  findingWords,
  LEVEL_WORDS,
  NOT_CHECKED,
  RATE_WORDS,
  RULE_OF_THUMB,
  suggestionWords,
} from '../liveviews/perf/perf-words';
import {
  findingsOf,
  modLevelOf,
  type PerfFunctionSummary,
  type PerfSummary,
} from '../liveviews/perf/summary';
import { perfSummarySource } from '../session/perf-checks';
import type { ProjectSession } from '../session/project-session';
import type { ToolErrorCode } from './tool-executor';

/** What the window's reading gives the tool: the lane's summary, or why there is none. */
export type PerformanceReading =
  | { readonly summary: PerfSummary }
  | { readonly unavailable: string };

/** How many functions the whole mod's lists name. */
const LISTED = 5;

/** One finding as the tool answers it. */
export interface PerformanceFindingItem {
  readonly function: string;
  readonly line: number;
  readonly command: string;
  readonly level: string;
  readonly finding: string;
  readonly suggestion: string;
  readonly id: string;
}

/** Why the tool has no answer: the reading's own sentence. */
export const PERFORMANCE_NO_WINDOW = 'The functions are read only in the app’s window.';

/**
 * Why there is no answer, with the executor's error code. Not the executor's `ToolError`: this
 * chunk imports nothing of the executor's module, so the first paint's chunks stay as they are.
 */
export class PerformanceCheckError extends Error {
  readonly code: Extract<ToolErrorCode, 'not_found' | 'performance_unavailable'>;
  constructor(code: PerformanceCheckError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

const findingItem = (finding: PerfFinding): PerformanceFindingItem => ({
  function: finding.function,
  line: finding.line,
  command: finding.text.trim(),
  level: LEVEL_WORDS[finding.level],
  finding: findingWords(finding),
  suggestion: suggestionWords(finding),
  id: finding.id,
});

/** The findings, Heavy first, then by function and line. */
const sorted = (findings: readonly PerfFinding[]): PerfFinding[] =>
  [...findings].sort(
    (a, b) =>
      (a.level === b.level ? 0 : a.level === 'heavy' ? -1 : b.level === 'heavy' ? 1 : 0) ||
      (a.function < b.function ? -1 : a.function > b.function ? 1 : 0) ||
      a.line - b.line,
  );

const functionLine = (fn: PerfFunctionSummary) => ({
  function: fn.id,
  level: LEVEL_WORDS[fn.level],
  runs: RATE_WORDS[fn.rate],
  commandsEachTime: fn.commands,
  ...(fn.biggestLine === undefined ? {} : { biggestLine: fn.biggestLine }),
  ...(fn.biggestText === undefined ? {} : { biggestCommand: fn.biggestText.trim() }),
});

/** The summary, or the reason there is none. */
function summaryOf(reading: PerformanceReading): PerfSummary {
  if ('unavailable' in reading) {
    throw new PerformanceCheckError('performance_unavailable', reading.unavailable);
  }
  return reading.summary;
}

/** The whole mod: its level, what runs every tick, the heaviest, and every finding (to page). */
export function performanceCheckWhole(reading: PerformanceReading) {
  const summary = summaryOf(reading);
  const everyTick = summary.functions.filter((fn) => fn.rate === 'every-tick');
  const heaviest = summary.functions
    .filter((fn) => fn.rate !== 'nothing' && fn.commands > 0)
    .sort((a, b) => b.commands - a.commands || (a.id < b.id ? -1 : 1))
    .slice(0, LISTED);
  return {
    level: LEVEL_WORDS[modLevelOf(summary)],
    estimate: RULE_OF_THUMB,
    functions: summary.functions.length,
    everyTick: everyTick.map(functionLine),
    heaviest: heaviest.map(functionLine),
    findings: summary.findings.length,
    notChecked: NOT_CHECKED,
    items: sorted(summary.findings).map(findingItem),
  };
}

/** One function: its level, how often it runs, and its findings (to page). */
export function performanceCheckOne(reading: PerformanceReading, functionId: string) {
  const summary = summaryOf(reading);
  const fn = summary.functions.find((one) => one.id === functionId);
  if (fn === undefined) {
    throw new PerformanceCheckError(
      'not_found',
      `The mod has no function ${functionId}; list_elements with kind minecraft:function lists them.`,
    );
  }
  return {
    ...functionLine(fn),
    estimate: RULE_OF_THUMB,
    items: findingsOf(summary, functionId).map(findingItem),
  };
}

/** The window's reading of the session's mod, through the registered source. */
async function sessionReading(
  session: Pick<ProjectSession, 'target' | 'lowerExpandedProject'>,
  project: Project,
): Promise<PerformanceReading> {
  const source = perfSummarySource();
  if (source === null) return { unavailable: PERFORMANCE_NO_WINDOW };
  const summary = await source({
    project,
    targetId: session.target.id,
    lower: () => session.lowerExpandedProject(),
  }).catch(() => null);
  return summary === null
    ? { unavailable: 'The mod’s functions could not be read just now. Try again.' }
    : { summary };
}

/**
 * The tool's answer (the executor's handler): the reading of `project` through the window's
 * registered source (or the reason there is none), then the whole mod or one function, its
 * findings paged by `page`. A failure is thrown as the executor's `ToolError` (`failure`), given
 * by the executor so this chunk imports nothing of its module.
 */
export async function performanceCheck(
  input: PerformanceCheckInput,
  project: Project,
  session: Pick<ProjectSession, 'target' | 'lowerExpandedProject'>,
  page: <T>(items: readonly T[], cursor: string | undefined) => { items: T[]; nextCursor?: string },
  failure: new (code: ToolErrorCode, message: string) => Error,
): Promise<{ value: object }> {
  const reading = await sessionReading(session, project);
  try {
    if (input.function !== undefined) {
      const { items, ...one } = performanceCheckOne(reading, input.function);
      return { value: { ...one, ...page(items, input.cursor) } };
    }
    const { items, ...whole } = performanceCheckWhole(reading);
    return { value: { ...whole, ...page(items, input.cursor) } };
  } catch (error) {
    if (error instanceof PerformanceCheckError) throw new failure(error.code, error.message);
    throw error;
  }
}
