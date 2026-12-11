/**
 * Any other kind on Bedrock (ADR 0155 D12; B1313): the files it writes, each as the add-on
 * holds it (a function tag's `tick.json`).
 *
 * @packageDocumentation
 */

import { ON_BEDROCK_WORDS } from '../on-bedrock-model';
import { PartHeading, type PartProps } from './shared';

/** The most characters of a file the view shows. */
const SHOWN = 4000;

/** Its Bedrock files as text. */
export default function FilesPart(props: PartProps) {
  const { files } = props.answer;
  if (props.answer.element?.status === 'carried' || props.answer.element?.status === 'left-out') {
    return null;
  }
  return (
    <div className="flex flex-col gap-2" data-testid="on-bedrock-files">
      <PartHeading>{ON_BEDROCK_WORDS.files}</PartHeading>
      {files.length === 0 && <p className="text-sm text-muted">{ON_BEDROCK_WORDS.noFiles}</p>}
      {files.map((file) => (
        <section key={`${file.pack}|${file.path}`} className="flex flex-col gap-1">
          <h4 className="text-xs text-muted">{file.path}</h4>
          {'text' in file ? (
            <pre className="max-h-64 overflow-auto rounded border border-border p-2 text-xs">
              {file.text.slice(0, SHOWN)}
            </pre>
          ) : null}
        </section>
      ))}
    </div>
  );
}
