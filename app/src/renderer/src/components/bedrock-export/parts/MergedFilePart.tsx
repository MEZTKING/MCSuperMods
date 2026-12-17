/**
 * The file with the Bedrock only settings merged (ADR 0160 D4 and D8, B1438): under a block's,
 * item's or mob's view on the **On Bedrock** tab, each of its Bedrock files that has Bedrock
 * extras, as the add-on holds it, so the tab follows an edit to the extras by itself. Shown only
 * when the thing has extras, so the tab is unchanged otherwise.
 *
 * @packageDocumentation
 */

import { filesWithExtras, ROOT_OF_FILE } from '../../../studios/bedrock/extras-model';
import { fileJson } from '../on-bedrock-model';
import { PartHeading, type PartProps } from './shared';

/** The most characters of a file the view shows. */
const SHOWN = 8000;

/** The merged files, or nothing when the thing has no Bedrock only settings. */
export default function MergedFilePart(props: PartProps) {
  const { project, element, answer } = props;
  const roots = filesWithExtras(project, element.id, element.kind).map(
    (file) => ROOT_OF_FILE[file],
  );
  if (roots.length === 0) return null;
  const files = answer.files.filter((file) => {
    const json = fileJson(file);
    return (
      json !== null &&
      typeof json === 'object' &&
      !Array.isArray(json) &&
      roots.some((root) => Object.hasOwn(json, root))
    );
  });
  return (
    <div className="flex flex-col gap-2" data-testid="on-bedrock-merged">
      <PartHeading>With your Bedrock only settings</PartHeading>
      {files.length === 0 && (
        <p className="text-sm text-muted">The add-on holds no file for them to go into.</p>
      )}
      {files.map((file) => (
        <section key={`${file.pack}|${file.path}`} className="flex flex-col gap-1">
          <h4 className="text-xs text-muted">{file.path}</h4>
          {'text' in file && (
            <pre
              className="max-h-80 overflow-auto rounded border border-border p-2 text-xs"
              data-testid="on-bedrock-merged-text"
            >
              {file.text.slice(0, SHOWN)}
            </pre>
          )}
        </section>
      ))}
    </div>
  );
}
