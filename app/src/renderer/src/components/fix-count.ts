/**
 * One count of things to fix (ADR 0143 D20): a thing to fix is a problem of severity error or
 * warning; tips (everything else) are counted apart and never added to it. The status bar, the
 * Things to fix band and the dock's Problems tab all read {@link fixCounts}, so the three numbers
 * on one screen are always the same.
 *
 * @packageDocumentation
 */

import type { Problem } from '@msm/core';

/**
 * The problems without repeats (same severity, code, thing and its kind, place and message), in
 * their order.
 */
export function uniqueProblems(problems: readonly Problem[]): Problem[] {
  const seen = new Set<string>();
  return problems.filter((problem) => {
    // `join` writes a missing thing or place as nothing.
    const key = [
      problem.severity,
      problem.code,
      problem.elementId,
      // Two things may share an id (ADR 0156): each keeps its own problems.
      problem.elementKind,
      problem.path,
      problem.message,
    ].join('\u0000');
    return !seen.has(key) && seen.add(key) !== undefined;
  });
}

/** Whether a problem is a thing to fix (an error or a warning), not a tip. */
export function isToFix(problem: Problem): boolean {
  return problem.severity === 'error' || problem.severity === 'warning';
}

/** The two counts of {@link fixCounts}. */
export interface FixCounts {
  /** Errors and warnings, each once. */
  readonly toFix: number;
  /** Everything else (info), each once. */
  readonly tips: number;
}

/**
 * The things to fix and the tips among the live problems and those of the last export, each
 * problem counted once however often it is listed.
 */
export function fixCounts(
  problems: readonly Problem[],
  exportProblems: readonly Problem[] = [],
): FixCounts {
  const all = uniqueProblems([...problems, ...exportProblems]);
  const toFix = all.filter(isToFix).length;
  return { toFix, tips: all.length - toFix };
}
