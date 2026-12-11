/**
 * A recipe on Bedrock (ADR 0155 D12; B1313): the existing recipe grid, with Bedrock's name of
 * each slot under it.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { RecipeGridView } from '../../recipe-grid/RecipeGridView';
import { fileJson, ON_BEDROCK_WORDS, recipeSlots } from '../on-bedrock-model';
import { PartHeading, type PartProps } from './shared';

const SLOT_WORDS: Readonly<Record<string, string>> = {
  result: 'Makes',
  input: 'Takes',
  base: 'Base',
  addition: 'Addition',
  template: 'Template',
};

/** A recipe: its grid and Bedrock's names. */
export default function RecipePart(props: PartProps) {
  const slots = useMemo(
    () => recipeSlots(props.answer.files.map(fileJson).find((json) => json !== undefined)),
    [props.answer],
  );
  return (
    <div className="flex flex-col gap-3" data-testid="on-bedrock-recipe">
      <RecipeGridView recipe={props.element.data} label={props.element.id} />
      <PartHeading>{ON_BEDROCK_WORDS.slots}</PartHeading>
      <ul className="flex flex-col gap-0.5 text-sm" data-testid="on-bedrock-slots">
        {slots.map((slot, index) => (
          <li key={index}>
            <span className="text-muted">{SLOT_WORDS[slot.slot] ?? slot.slot}: </span>
            <code>{slot.name}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}
