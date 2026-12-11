/**
 * **Fill it in for me** (ADR 0152 D5, D6; B1266): a button beside a text box that drafts its
 * words. The draft replaces an empty box at once; over words the user wrote it asks first. What
 * is in the box is what is sent.
 *
 * @packageDocumentation
 */

import { useState } from 'react';
import { Button } from '../../ui/Button';

/** The button's words. */
export const FILL_WORDS = {
  fill: 'Fill it in for me',
  working: 'Writing a draft…',
  ask: 'This replaces what you wrote. Replace it?',
  replace: 'Replace it',
  keep: 'Keep mine',
  failed: (reason: string) => `MCSuperMods could not write a draft: ${reason}`,
} as const;

type Fill =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'ask'; text: string }
  | { kind: 'failed'; message: string };

/** The button, its question and its failure line. */
export function FillItIn(props: {
  /** What the box holds now. */
  value: string;
  /** Makes the draft. */
  draft(): Promise<string>;
  /** Puts words in the box. */
  apply(text: string): void;
  testId: string;
}) {
  const [fill, setFill] = useState<Fill>({ kind: 'idle' });
  const press = async (): Promise<void> => {
    setFill({ kind: 'working' });
    try {
      const text = await props.draft();
      if (props.value.trim() === '') {
        props.apply(text);
        setFill({ kind: 'idle' });
      } else setFill({ kind: 'ask', text });
    } catch (problem) {
      setFill({
        kind: 'failed',
        message: FILL_WORDS.failed(problem instanceof Error ? problem.message : String(problem)),
      });
    }
  };
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        data-testid={props.testId}
        disabled={fill.kind === 'working'}
        onClick={() => void press()}
      >
        {fill.kind === 'working' ? FILL_WORDS.working : FILL_WORDS.fill}
      </Button>
      {fill.kind === 'ask' && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm" role="status">
          <span>{FILL_WORDS.ask}</span>
          <Button
            data-testid={`${props.testId}-replace`}
            onClick={() => {
              props.apply(fill.text);
              setFill({ kind: 'idle' });
            }}
          >
            {FILL_WORDS.replace}
          </Button>
          <Button data-testid={`${props.testId}-keep`} onClick={() => setFill({ kind: 'idle' })}>
            {FILL_WORDS.keep}
          </Button>
        </div>
      )}
      {fill.kind === 'failed' && (
        <p role="alert" className="text-error text-sm" data-testid={`${props.testId}-failed`}>
          {fill.message}
        </p>
      )}
    </div>
  );
}
