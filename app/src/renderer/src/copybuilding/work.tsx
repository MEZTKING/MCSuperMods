/**
 * Small shared parts of Copy a building's steps (B1125): one job at a time with its line and the
 * sentences it ended with, the row that starts it, and a list of sentences from main.
 *
 * @packageDocumentation
 */

import { type ReactNode, useState } from 'react';
import { primaryButtonClass } from '../components/ui/Button';
import { sentencesOf } from './client';

/** A text field's or select's look. */
export const field = 'rounded-control border border-border-strong bg-surface px-2 py-1 text-sm';

/** The step's running job: its line while it runs (`null` when idle) and its sentences. */
export function useWork() {
  const [busy, setBusy] = useState<string | null>(null);
  const [problems, say] = useState<string[]>([]);
  return {
    busy,
    problems,
    say,
    /** Runs `job` (which may change its line); what it throws (not a cancel) becomes the step's sentences. */
    async run(line: string, job: (line: (text: string) => void) => Promise<void>): Promise<void> {
      setBusy(line);
      say([]);
      try {
        await job(setBusy);
      } catch (error) {
        say(sentencesOf(error));
      } finally {
        setBusy(null);
      }
    },
  };
}

/** A step's main button, its job's line beside it while it runs, and its sentences. */
export function StartRow(props: {
  work: ReturnType<typeof useWork>;
  label: string;
  testId: string;
  onStart(): void;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={primaryButtonClass}
          disabled={props.work.busy !== null}
          onClick={props.onStart}
          data-testid={props.testId}
        >
          {props.label}
        </button>
        {props.work.busy !== null && (
          <>
            <span role="status" className="text-muted text-sm">
              {props.work.busy}
            </span>
            {props.children}
          </>
        )}
      </div>
      <Sentences lines={props.work.problems} />
    </>
  );
}

/** Main's sentences, as an alert. */
export function Sentences(props: { lines: readonly string[] }) {
  if (props.lines.length === 0) return null;
  return (
    <ul role="alert" className="m-0 pl-5 text-error text-sm" data-testid="copy-building-problems">
      {props.lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}
