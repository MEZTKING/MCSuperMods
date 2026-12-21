/**
 * **More options > Bedrock only** in the block, item, mob, recipe, loot table and function
 * Studios of a mod made for Bedrock or for both (ADR 0160 D4, B1438; the last three B1446):
 * Bedrock components and values added to the thing's Bedrock file (a recipe's stations and
 * priority, a spawn rule's conditions, a function's lines at its end), kept as a
 * `msm:bedrock_extras` element made on the first edit, so Java's element stays as it is. A mob
 * picks which of its three Bedrock files. The extras name the thing at `/for`, a typed
 * reference (`session/references.ts`), so renaming the thing renames what they name in the same
 * undo step. **Take these out** removes them. The On Bedrock tab shows the file with them merged.
 *
 * @packageDocumentation
 */

import type { Element, JsonObject, Project } from '@msm/core';
import { useMemo, useState } from 'react';
import { planLines, useBedrockPlan } from '../../bedrock-project/use-bedrock-plan';
import { Button } from '../../components/ui/Button';
import { WordsSelect } from '../words-select';
import { Section } from '../worldgen/parts';
import { ExtrasEditor } from './ExtrasEditor';
import {
  allStations,
  appendOf,
  EXTRAS_KIND,
  type ExtrasFile,
  FILE_WORDS,
  FILES_OF_KIND,
  filesWithExtras,
  findExtras,
  freeExtrasId,
  mergeOf,
  newExtrasData,
  recipeRoot,
  recipeStations,
  spawnConditions,
  WHY_OF_FILE,
} from './extras-model';
import { FunctionLines } from './FunctionLines';
import {
  type ExtrasWriter,
  type FactsReader,
  useAddonFacts,
  windowFacts,
  windowSession,
  windowWriter,
} from './window';

/** The section's why. */
export const BEDROCK_ONLY_WHY =
  'Bedrock components and values added to its Bedrock file. Java ignores them.';

/** Props of {@link BedrockOnlySection}. */
export interface BedrockOnlySectionProps {
  project: Project;
  element: Element;
  /** The target whose paired Bedrock version's facts name the components. */
  targetId: string;
  /** The edits; the window's session when absent. */
  writer?: ExtrasWriter | null;
  /** The facts; main's when absent. */
  readFacts?: FactsReader;
}

const defaultFacts = windowFacts();

/** The section (nothing for a kind without Bedrock files). */
export function BedrockOnlySection(props: BedrockOnlySectionProps) {
  const { project, element } = props;
  const files = FILES_OF_KIND[element.kind] ?? [];
  const writer = props.writer === undefined ? windowWriter() : props.writer;
  const session = useMemo(() => windowSession(), []);
  const plan = useBedrockPlan(props.writer === undefined ? session : null);
  const facts = useAddonFacts(props.targetId, props.readFacts ?? defaultFacts);
  const [chosen, setChosen] = useState<ExtrasFile | undefined>();
  const withExtras = filesWithExtras(project, element.id, element.kind);
  const file = chosen ?? withExtras[0] ?? files[0];
  if (file === undefined) return null;
  const extras = findExtras(project, element.id, file);
  const onMerge = (next: JsonObject, coalesce?: string) => {
    if (writer === null) return;
    if (extras === undefined) {
      writer.add(freeExtrasId(project, element.id, file), newExtrasData(element.id, file, next));
    } else {
      writer.set(extras.id, '/merge', next, coalesce);
    }
  };
  const onLines = (next: string[], coalesce: string) => {
    if (writer === null) return;
    if (extras === undefined) {
      if (next.length === 0) return;
      writer.add(
        freeExtrasId(project, element.id, file),
        newExtrasData(element.id, file, {}, next),
      );
    } else {
      writer.set(extras.id, '/append', next, coalesce);
    }
  };
  const merge = mergeOf(extras);
  const lines = extras === undefined ? [] : planLines(plan, { id: extras.id, kind: EXTRAS_KIND });
  return (
    <Section title="Bedrock only" testId="bedrock-only" why={WHY_OF_FILE[file] ?? BEDROCK_ONLY_WHY}>
      <div className="flex flex-col gap-3" data-testid="bedrock-only-body">
        {files.length > 1 && (
          <WordsSelect
            label="Which Bedrock file"
            value={file}
            choices={files}
            words={FILE_WORDS}
            testId="bedrock-only-file"
            onChange={(next) => setChosen(next as ExtrasFile | undefined)}
          />
        )}
        {file === 'function' ? (
          <FunctionLines lines={appendOf(extras)} notes={lines} onLines={onLines} />
        ) : (
          <ExtrasEditor
            // A new editor for each file, so drafts never cross from one to another.
            key={file}
            file={file}
            merge={merge}
            facts={facts === undefined || facts === null ? facts : (facts.components ?? null)}
            conditions={spawnConditions(facts)}
            {...(file === 'recipe'
              ? {
                  recipe: {
                    root: recipeRoot(merge, element.data, facts),
                    stations: allStations(facts),
                    made: recipeStations(element.data, facts),
                  },
                }
              : {})}
            lines={lines}
            onMerge={onMerge}
          />
        )}
        <p className="text-muted text-xs">The On Bedrock tab shows the file with these added.</p>
        {writer === null && (
          <p role="status" className="text-muted text-xs" data-testid="bedrock-only-read-only">
            These cannot be changed here.
          </p>
        )}
        {extras !== undefined && writer !== null && (
          <div>
            <Button
              type="button"
              data-testid="bedrock-only-remove"
              onClick={() => writer.remove(extras.id)}
            >
              Take these out
            </Button>
          </div>
        )}
      </div>
    </Section>
  );
}
