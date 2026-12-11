/**
 * The rename dialog's function lines of a shared name (ADR 0156 D5): two things of different
 * kinds share the id, and a function line names it without saying which, so the lines are listed
 * unticked under one sentence and only the ticked ones follow the rename. A lazy chunk of
 * `RenameElementDialog.tsx`: few mods ever show it.
 *
 * @packageDocumentation
 */

import { type SharedNameLines, sharedNameSentence } from './shared-name-lines';

/** The unticked lines under {@link sharedNameSentence}; `ticked` holds the ticked lines' indexes. */
export default function SharedLinesField(props: {
  id: string;
  apart: SharedNameLines;
  ticked: ReadonlySet<number>;
  onTicked(next: ReadonlySet<number>): void;
}) {
  const { apart, ticked } = props;
  return (
    <fieldset
      className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0"
      data-testid="rename-shared-lines"
    >
      <legend className="mb-1 p-0 text-sm">{sharedNameSentence(props.id, apart)}</legend>
      {apart.lines.map((line, index) => (
        <label
          key={`${line.reference.fromKind ?? ''} ${line.reference.from}${line.reference.path}:${line.reference.range?.start ?? ''}`}
          className="flex min-w-0 items-start gap-2 text-sm"
        >
          <input
            type="checkbox"
            className="mt-1"
            data-testid={`rename-shared-line-${index}`}
            checked={ticked.has(index)}
            onChange={(event) => {
              const next = new Set(ticked);
              if (event.target.checked) next.add(index);
              else next.delete(index);
              props.onTicked(next);
            }}
          />
          <span className="flex min-w-0 flex-col">
            <span className="text-muted text-xs">{line.where}</span>
            <code className="font-mono text-xs [overflow-wrap:anywhere]">{line.text}</code>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
