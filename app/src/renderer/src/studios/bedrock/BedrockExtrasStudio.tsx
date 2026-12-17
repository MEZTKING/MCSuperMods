/**
 * The Bedrock extras Studio for `msm:bedrock_extras` opened on its own (ADR 0160 D4, B1438): the
 * thing it adds to and which of its Bedrock files, then the same editor as the **Bedrock only**
 * section of that thing's Studio. Its live view is the On Bedrock tab of the thing it adds to,
 * with the extras merged.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { planLines, useBedrockPlan } from '../../bedrock-project/use-bedrock-plan';
import { ProblemsAt, TextField } from '../blocks-items/parts';
import type { StudioProps } from '../types';
import { WordsSelect } from '../words-select';
import { ExtrasEditor } from './ExtrasEditor';
import {
  EXTRAS_KIND,
  type ExtrasFile,
  FILE_WORDS,
  isExtrasFile,
  isObject,
  KIND_OF_FILE,
  mergeOf,
} from './extras-model';
import { type FactsReader, useAddonFacts, windowFacts, windowSession } from './window';

const defaultFacts = windowFacts();

/** The Studio; `readFacts` for tests. */
export function BedrockExtrasStudio(props: StudioProps & { readFacts?: FactsReader }) {
  const { element, problems, onChange } = props;
  const data = isObject(element.data) ? element.data : {};
  const forId = typeof data.for === 'string' ? data.for : '';
  const rawFile = typeof data.file === 'string' ? data.file : '';
  const file: ExtrasFile = isExtrasFile(rawFile) ? rawFile : 'block';
  const facts = useAddonFacts(props.target.id, props.readFacts ?? defaultFacts);
  const session = useMemo(() => windowSession(), []);
  const plan = useBedrockPlan(props.readFacts === undefined ? session : null);
  return (
    <section
      aria-label="Bedrock only settings Studio"
      data-testid="bedrock-extras-studio"
      className="flex flex-col gap-4"
    >
      <ProblemsAt problems={problems} pointer="" />
      <p className="text-muted text-xs">
        Bedrock components and values added to a block, item or mob of this mod. Java ignores them.
        You can also change them in that thing’s Studio, under More options, Bedrock only.
      </p>
      <div data-pointer="/for" className="flex flex-col gap-1">
        <TextField
          label="What they add to (its id)"
          value={forId}
          testId="bedrock-extras-for"
          onCommit={(next) => onChange('/for', next ?? '')}
        />
        <ProblemsAt problems={problems} pointer="/for" />
      </div>
      <div data-pointer="/file" className="flex flex-col gap-1">
        <WordsSelect
          label="Which Bedrock file"
          value={file}
          choices={Object.keys(KIND_OF_FILE)}
          words={FILE_WORDS}
          testId="bedrock-extras-file"
          onChange={(next) => onChange('/file', next ?? 'block')}
        />
        <ProblemsAt problems={problems} pointer="/file" />
      </div>
      <div data-pointer="/merge">
        <ExtrasEditor
          key={file}
          file={file}
          merge={mergeOf(element)}
          facts={facts === undefined || facts === null ? facts : (facts.components ?? null)}
          lines={planLines(plan, { id: element.id, kind: EXTRAS_KIND })}
          onMerge={(next, coalesce) =>
            onChange('/merge', next, coalesce === undefined ? undefined : { coalesce })
          }
        />
      </div>
    </section>
  );
}
