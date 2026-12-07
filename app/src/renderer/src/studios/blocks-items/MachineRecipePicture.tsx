/**
 * The machine recipe picture (ADR 0142 D3; B1011): one row of the Inventory section's recipes
 * drawn as the machine's slots, every input on the left with its count, an arrow, and every
 * result on the right with its count and chance, followed by one sentence in plain words. For a
 * row with several inputs or results it also holds their fields; **Add an input** and **Add a
 * result** move a one-to-one row to that shape. It follows edits by itself.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { buttonClass } from '../../components/ui/Button';
import { IdField, NumberField } from '../structures/pickers';
import { ingredientFromText } from './inventory-model';
import {
  chanceWords,
  isManyShape,
  MAX_RECIPE_INPUTS,
  MAX_RECIPE_OUTPUTS,
  type RecipeInput,
  type RecipeOutput,
  recipeInputs,
  recipeOutputs,
  recipeSentence,
  withInput,
  withInputAdded,
  withOutput,
  withOutputAdded,
  withPartRemoved,
} from './machine-recipe-model';

/** Props of {@link MachineRecipePicture}. */
export interface MachineRecipePictureProps {
  entry: Json;
  /** The row's number from 1, for labels. */
  number: number;
  /** The test id prefix of the row, `block-machine-recipe-<index>`. */
  testId: string;
  suggest(registry: string, prefix: string): string[];
  /** Replaces the whole row as one edit. */
  onChange(next: Json): void;
}

const shortId = (id: string): string => {
  if (id === '') return '?';
  const colon = id.indexOf(':');
  return colon === -1 ? id : id.slice(colon + 1);
};

function Slot(props: { label: string; count: number; badge?: string; testId: string }) {
  return (
    <div
      className="relative grid size-12 place-items-center rounded border border-border bg-panel text-center text-[10px] leading-tight"
      data-testid={props.testId}
      title={props.label}
    >
      <span className="line-clamp-2 break-all px-0.5">{props.label}</span>
      {props.count > 1 && (
        <span className="absolute right-0.5 bottom-0 font-medium text-xs">{props.count}</span>
      )}
      {props.badge !== undefined && (
        <span className="absolute top-0 right-0 rounded bg-accent px-1 text-[9px] text-white">
          {props.badge}
        </span>
      )}
    </div>
  );
}

/** The picture of one recipe row, with the fields of its extra inputs and results. */
export function MachineRecipePicture(props: MachineRecipePictureProps) {
  const { entry, number, testId, suggest, onChange } = props;
  const inputs: RecipeInput[] = recipeInputs(entry);
  const outputs: RecipeOutput[] = recipeOutputs(entry);
  const many = isManyShape(entry);
  return (
    <div className="flex flex-col gap-1" data-testid={`${testId}-picture`}>
      <div
        className="flex flex-wrap items-center gap-2"
        role="img"
        aria-label={recipeSentence(entry)}
      >
        <div className="flex flex-wrap gap-1">
          {inputs.map((input, index) => (
            <Slot
              key={`in-${index}`}
              label={input.text === '' ? '?' : shortId(input.text)}
              count={input.count}
              testId={`${testId}-picture-input-${index}`}
            />
          ))}
        </div>
        <span aria-hidden className="text-lg text-muted">
          →
        </span>
        <div className="flex flex-wrap gap-1">
          {outputs.map((output, index) => (
            <Slot
              key={`out-${index}`}
              label={shortId(output.id)}
              count={output.count}
              {...(output.chance < 1 ? { badge: `${Math.round(output.chance * 100)}%` } : {})}
              testId={`${testId}-picture-output-${index}`}
            />
          ))}
        </div>
      </div>
      <p className="text-muted text-xs" data-testid={`${testId}-sentence`}>
        {recipeSentence(entry)}
      </p>
      {many && (
        <div className="flex flex-col gap-1" data-testid={`${testId}-parts`}>
          {inputs.map((input, index) => (
            <div key={`input-${index}`} className="flex flex-wrap items-end gap-1">
              <IdField
                label={`Recipe ${number} input ${index + 1}`}
                value={input.text}
                registry="item"
                suggest={suggest}
                testId={`${testId}-input-${index}`}
                onCommit={(text) =>
                  onChange(withInput(entry, index, { ingredient: ingredientFromText(text) }))
                }
              />
              <NumberField
                label={`Input ${index + 1} count`}
                value={input.count}
                integer
                allowEmpty
                testId={`${testId}-input-${index}-count`}
                onCommit={(value) => onChange(withInput(entry, index, { count: value }))}
              />
              {inputs.length > 1 && (
                <button
                  type="button"
                  className={buttonClass}
                  data-testid={`${testId}-input-${index}-remove`}
                  onClick={() => onChange(withPartRemoved(entry, 'ingredients', index))}
                >
                  Remove input
                </button>
              )}
            </div>
          ))}
          {outputs.map((output, index) => (
            <div key={`output-${index}`} className="flex flex-wrap items-end gap-1">
              <IdField
                label={`Recipe ${number} result ${index + 1}`}
                value={output.id}
                registry="item"
                suggest={suggest}
                testId={`${testId}-output-${index}`}
                onCommit={(text) => onChange(withOutput(entry, index, { id: text }))}
              />
              <NumberField
                label={`Result ${index + 1} count`}
                value={output.count}
                integer
                allowEmpty
                testId={`${testId}-output-${index}-count`}
                onCommit={(value) => onChange(withOutput(entry, index, { count: value }))}
              />
              <NumberField
                label={`Result ${index + 1} chance (0 to 1)`}
                value={output.chance}
                allowEmpty
                testId={`${testId}-output-${index}-chance`}
                onCommit={(value) => onChange(withOutput(entry, index, { chance: value }))}
              />
              <span className="text-muted text-xs">{chanceWords(output.chance)}</span>
              {outputs.length > 1 && (
                <button
                  type="button"
                  className={buttonClass}
                  data-testid={`${testId}-output-${index}-remove`}
                  onClick={() => onChange(withPartRemoved(entry, 'results', index))}
                >
                  Remove result
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className={buttonClass}
          disabled={inputs.length >= MAX_RECIPE_INPUTS}
          data-testid={`${testId}-add-input`}
          onClick={() => onChange(withInputAdded(entry))}
        >
          Add an input
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={outputs.length >= MAX_RECIPE_OUTPUTS}
          data-testid={`${testId}-add-output`}
          onClick={() => onChange(withOutputAdded(entry))}
        >
          Add a result
        </button>
      </div>
    </div>
  );
}

export default MachineRecipePicture;
