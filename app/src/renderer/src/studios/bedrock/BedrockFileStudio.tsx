/**
 * The Bedrock file Studio for `msm:bedrock_file` (ADR 0160 D4, B1438): which pack the file goes
 * in, its place in the pack (with the behaviour pack's folders from the paired version's facts,
 * asked of main) and its whole text, a `.json` file's in the existing JSON editor. The file goes
 * into the add-on as written; Java ignores it. Its live view is the On Bedrock tab: the file's
 * text, and the drawing for a block, item or mob file.
 *
 * @packageDocumentation
 */

import { useId, useMemo } from 'react';
import { inputClass } from '../../forms';
import { ProblemsAt, TextField } from '../blocks-items/parts';
import type { StudioProps } from '../types';
import { WordsSelect } from '../words-select';
import { isObject } from './extras-model';
import { JsonText } from './JsonText';
import { type FactsReader, useAddonFacts, windowFacts } from './window';

/** The two packs in words. */
const PACK_WORDS: Readonly<Record<string, string>> = {
  behaviour: 'Behaviour pack',
  resources: 'Resource pack',
};

const defaultFacts = windowFacts();

/** The Studio; `readFacts` for tests. */
export function BedrockFileStudio(props: StudioProps & { readFacts?: FactsReader }) {
  const { element, problems, onChange } = props;
  const data = isObject(element.data) ? element.data : {};
  const pack = typeof data.pack === 'string' ? data.pack : '';
  const path = typeof data.path === 'string' ? data.path : '';
  const text = typeof data.text === 'string' ? data.text : '';
  const facts = useAddonFacts(props.target.id, props.readFacts ?? defaultFacts);
  const textId = useId();
  const folders = useMemo(
    () =>
      pack === 'behaviour'
        ? (facts?.behaviourFiles?.folders ?? []).map((folder) => `${folder.path}/`).sort()
        : [],
    [facts, pack],
  );
  const json = path.endsWith('.json');
  return (
    <section
      aria-label="Bedrock file Studio"
      data-testid="bedrock-file-studio"
      className="flex flex-col gap-4"
    >
      <ProblemsAt problems={problems} pointer="" />
      <p className="text-muted text-xs">
        A file of your own in the Bedrock add-on, exported as you write it. Java ignores it.
      </p>
      <div data-pointer="/pack" className="flex flex-col gap-1">
        <WordsSelect
          label="Which pack"
          value={pack}
          choices={['behaviour', 'resources']}
          words={PACK_WORDS}
          testId="bedrock-file-pack"
          onChange={(next) => onChange('/pack', next ?? 'behaviour')}
        />
        <ProblemsAt problems={problems} pointer="/pack" />
      </div>
      <div data-pointer="/path" className="flex flex-col gap-1">
        <TextField
          label="Its place in the pack"
          value={path}
          placeholder="trading/my_trades.json"
          testId="bedrock-file-path"
          onCommit={(next) => onChange('/path', next ?? '')}
        />
        {folders.length > 0 && (
          <p className="text-muted text-xs" data-testid="bedrock-file-folders">
            Folders the behaviour pack takes: {folders.join(', ')}
          </p>
        )}
        <ProblemsAt problems={problems} pointer="/path" />
      </div>
      <div data-pointer="/text" className="flex flex-col gap-1">
        {json ? (
          <JsonText
            label="Its text"
            value={text}
            json
            testId="bedrock-file-text"
            onText={(next) => onChange('/text', next, { coalesce: 'bedrock-file-text' })}
          />
        ) : (
          <div className="flex flex-col gap-0.5 text-xs">
            <label htmlFor={textId} className="text-muted">
              Its text
            </label>
            <textarea
              id={textId}
              className={`${inputClass} h-64 font-mono`}
              spellCheck={false}
              value={text}
              data-testid="bedrock-file-text"
              onChange={(event) =>
                onChange('/text', event.target.value, { coalesce: 'bedrock-file-text' })
              }
            />
          </div>
        )}
        <ProblemsAt problems={problems} pointer="/text" />
      </div>
    </section>
  );
}
