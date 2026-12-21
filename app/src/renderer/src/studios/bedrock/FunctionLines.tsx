/**
 * A function's Bedrock only lines (ADR 0160 D4, B1446): lines added at the end of its Bedrock
 * `.mcfunction` file as written, one a line, kept as the extras' `append`. A function is lines,
 * not JSON, so this stands in for the components and the JSON of the other files. Typing is one
 * undo step; empty lines are not kept.
 *
 * @packageDocumentation
 */

import { useId, useState } from 'react';
import type { BedrockProjectLine } from '../../../../shared/bedrock-export';
import { lineWords } from '../../components/bedrock-export/on-bedrock-model';
import { inputClass } from '../../forms';

/** Props of {@link FunctionLines}. */
export interface FunctionLinesProps {
  lines: readonly string[];
  /** What the Bedrock check says of the extras. */
  notes: readonly BedrockProjectLine[];
  /** Hands on the new lines; typing shares one `coalesce` key. */
  onLines(next: string[], coalesce: string): void;
}

/** The text of the lines, one a line. */
const textOf = (lines: readonly string[]) => lines.join('\n');

/** The lines of a text: each line trimmed at its end, empty ones dropped. */
export function linesOf(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '');
}

/** The lines and what the check says of them. */
export function FunctionLines(props: FunctionLinesProps) {
  const id = useId();
  const [draft, setDraft] = useState(textOf(props.lines));
  const [shown, setShown] = useState(textOf(props.lines));
  const source = textOf(props.lines);
  if (source !== shown) {
    // Changed from outside (undo, another editor): follow it unless the draft says the same.
    setShown(source);
    if (textOf(linesOf(draft)) !== source) setDraft(source);
  }
  return (
    <div className="flex flex-col gap-2" data-testid="bedrock-function-lines">
      <label htmlFor={id} className="font-medium text-xs">
        Lines added at its end on Bedrock
      </label>
      <p className="text-muted text-xs">
        Bedrock commands, one a line, written as they stand after the function’s own lines. Bedrock
        reads them; Java never sees them.
      </p>
      <textarea
        id={id}
        className={`${inputClass} min-h-24 font-mono`}
        spellCheck={false}
        value={draft}
        placeholder="say Hello from Bedrock"
        data-testid="bedrock-function-lines-text"
        onChange={(event) => {
          setDraft(event.target.value);
          props.onLines(linesOf(event.target.value), 'bedrock-function-lines');
        }}
      />
      {props.notes.length > 0 && (
        <ul
          className="flex flex-col gap-0.5 text-warning text-xs"
          data-testid="bedrock-extras-lines"
        >
          {props.notes.map((line, index) => (
            <li key={index}>{lineWords({ ...line, element: { id: '', kind: '' } })}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
