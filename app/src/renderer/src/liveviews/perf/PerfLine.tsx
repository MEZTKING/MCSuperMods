/**
 * **How heavy it is** (ADR 0154 D1, D8; B1291): the Function editor's line under a function, beside
 * its marks: the function's level from reading its lines, how often it runs, and its top finding
 * with the suggestion, following edits as the lane `perf` reads each lowering (after the session's
 * lowering debounce). **See all** opens Will it slow the game?. Loaded lazily by the editor.
 *
 * Test ids: `perf-line` (with `data-level`, `data-count`: the readings seen), `perf-line-finding`,
 * `perf-line-open`.
 *
 * @packageDocumentation
 */

import { showPerfPage } from './open';
import { findingWords, LEVEL_WORDS, RATE_WORDS, suggestionWords } from './perf-words';
import { usePerfReading } from './reading';
import { findingsOf } from './summary';

/** Props of {@link PerfLine}. */
export interface PerfLineProps {
  /** The function's id (`ns:path`). */
  readonly functionId: string;
}

export default function PerfLine({ functionId }: PerfLineProps) {
  const summary = usePerfReading((state) => state.summary);
  const count = usePerfReading((state) => state.count);
  const fn = summary?.functions.find((one) => one.id === functionId);
  if (summary === null || fn === undefined) return null;
  const top = findingsOf(summary, functionId)[0];
  return (
    <p
      data-testid="perf-line"
      data-level={fn.level}
      data-count={count}
      className="m-0 flex flex-wrap items-baseline gap-x-2 text-xs"
    >
      <span className="font-medium">How heavy it is: {LEVEL_WORDS[fn.level]}</span>
      <span className="text-muted">{RATE_WORDS[fn.rate]}.</span>
      {top !== undefined && (
        <span data-testid="perf-line-finding" data-line={top.line}>
          Line {top.line}: {findingWords(top)} {suggestionWords(top)}
        </span>
      )}
      <button
        type="button"
        data-testid="perf-line-open"
        className="cursor-pointer text-accent hover:underline"
        onClick={() => showPerfPage()}
      >
        See all
      </button>
    </p>
  );
}
