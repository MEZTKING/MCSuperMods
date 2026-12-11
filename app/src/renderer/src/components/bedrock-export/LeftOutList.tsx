/**
 * **Left out** (ADR 0155 D1, D10): every element left out of the add-on and every part left out
 * of one that goes with changes, each with its sentence, and **Show** to open the thing in its
 * Studio.
 *
 * @packageDocumentation
 */

import type { BedrockElementRef } from '@msm/exporters/bedrock-addon';
import { compactButtonClass } from '../ui/Button';
import { BEDROCK_WORDS, type LeftOutRow } from './export-bedrock-model';

/** The list; "Nothing is left out." when it is empty. */
export function LeftOutList(props: {
  rows: readonly LeftOutRow[];
  onShow(element: BedrockElementRef): void;
}) {
  if (props.rows.length === 0) {
    return (
      <p className="text-muted text-sm" data-testid="bedrock-left-out-none">
        {BEDROCK_WORDS.noneLeftOut}
      </p>
    );
  }
  return (
    <ul
      className="m-0 flex max-h-60 list-none flex-col gap-1 overflow-auto p-0 text-sm"
      data-testid="bedrock-left-out-list"
    >
      {props.rows.map((row) => (
        <li
          key={row.key}
          className="flex items-start gap-2"
          data-testid="bedrock-left-out-row"
          data-whole={row.part === undefined}
        >
          <span className="min-w-0 flex-1">
            <span className="font-medium">{row.name}</span>
            {row.part !== undefined && <span>, {row.part}</span>}:{' '}
            <span className="text-muted">{row.words}</span>
          </span>
          <button
            type="button"
            className={`${compactButtonClass} shrink-0`}
            aria-label={`${BEDROCK_WORDS.show} ${row.name}`}
            data-testid="bedrock-left-out-show"
            onClick={() => props.onShow(row.element)}
          >
            {BEDROCK_WORDS.show}
          </button>
        </li>
      ))}
    </ul>
  );
}
