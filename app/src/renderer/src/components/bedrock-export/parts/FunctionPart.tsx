/**
 * A function on Bedrock (ADR 0155 D12, D13; B1313): its lines side by side, Java's and
 * Bedrock's, each marked goes, changed or left out with the reason. A function with a line that
 * does not carry is left out whole, so then only Java's lines show, the ones that do not carry
 * marked.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { type FunctionRow, functionRows, javaLines, ON_BEDROCK_WORDS } from '../on-bedrock-model';
import type { PartProps } from './shared';

const MARKS: Readonly<Record<FunctionRow['mark'], string>> = {
  goes: ON_BEDROCK_WORDS.lineGoes,
  changed: ON_BEDROCK_WORDS.lineChanged,
  'left-out': ON_BEDROCK_WORDS.lineLeftOut,
  unchecked: '',
};

const MARK_CLASS: Readonly<Record<FunctionRow['mark'], string>> = {
  goes: 'text-muted',
  changed: 'text-accent',
  'left-out': 'text-error',
  unchecked: 'text-muted',
};

/** A function: Java's lines beside Bedrock's. */
export default function FunctionPart(props: PartProps) {
  const { answer, element } = props;
  const rows = useMemo(() => {
    const file = answer.files.find((entry) => entry.path.endsWith('.mcfunction'));
    const text = file !== undefined && 'text' in file ? file.text : undefined;
    return functionRows(javaLines(element.data), text, answer.leftOut);
  }, [answer, element.data]);
  const sideBySide = rows.some((row) => row.bedrock !== undefined);
  return (
    <div className="flex flex-col gap-2" data-testid="on-bedrock-function">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="w-8 font-normal" />
            <th className="font-normal">{ON_BEDROCK_WORDS.javaLines}</th>
            {sideBySide && <th className="font-normal">{ON_BEDROCK_WORDS.bedrockLines}</th>}
            <th className="w-20 font-normal" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.line}
              className="border-t border-border align-top"
              data-testid="on-bedrock-line"
              data-mark={row.mark}
            >
              <td className="pr-2 text-right text-muted">{row.line}</td>
              <td className="pr-2 font-mono break-all">{row.java}</td>
              {sideBySide && <td className="pr-2 font-mono break-all">{row.bedrock}</td>}
              <td className={MARK_CLASS[row.mark]}>
                {MARKS[row.mark]}
                {row.words !== undefined && <span className="block text-text">{row.words}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {answer.element?.status === 'left-out' && rows.some((row) => row.mark === 'left-out') && (
        <p className="text-xs text-muted">{ON_BEDROCK_WORDS.firstThree}</p>
      )}
    </div>
  );
}
