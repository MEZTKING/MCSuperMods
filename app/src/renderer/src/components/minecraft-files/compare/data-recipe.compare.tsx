/**
 * Compare a recipe (ADR 0150 D7, B1228): Minecraft's crafting picture beside the user's, each
 * drawn by the Recipe Studio's read-only picture (`RecipeGridView`: the grid or the ingredients,
 * then the result), with the result in words under each. The user's side follows each edit.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { RecipeGridView } from '../../recipe-grid/RecipeGridView';
import { NoChange, NoMinecraftFile, TwoSides, useChangeSides } from './data-sides';
import type { CompareEntry, CompareSubject } from './index';

type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A recipe's result in words: "4 stone bricks", "stone bricks"; `null` without one. */
export function resultWords(recipe: Json | null): string | null {
  if (!isObject(recipe)) return null;
  const result = recipe.result;
  const id = isObject(result) ? result.id : typeof result === 'string' ? result : undefined;
  if (typeof id !== 'string') return null;
  const count = isObject(result) && typeof result.count === 'number' ? result.count : 1;
  const words = id.slice(id.indexOf(':') + 1).replace(/[_/]/g, ' ');
  return count === 1 ? words : `${count} ${words}`;
}

function Side({ recipe, label }: { recipe: Json; label: string }) {
  const result = resultWords(recipe);
  return (
    <>
      <RecipeGridView recipe={recipe} label={label} />
      {result !== null && <p className="text-muted text-xs">Makes {result}.</p>}
    </>
  );
}

/** Two crafting pictures side by side. */
export function RecipeCompare({ subject }: { subject: CompareSubject }) {
  const sides = useChangeSides(subject);
  if (sides === null) return <NoChange />;
  return (
    <TwoSides
      testId="compare-recipe"
      minecraft={
        sides.minecraft === null ? (
          <NoMinecraftFile />
        ) : (
          <Side recipe={sides.minecraft} label={sides.element.id} />
        )
      }
      yours={<Side recipe={sides.element.data} label={sides.element.id} />}
    />
  );
}

export const compare: CompareEntry = {
  id: 'recipe',
  place: 'side-by-side',
  order: 0,
  accepts: (subject) => subject.kindId === 'minecraft:recipe',
  component: RecipeCompare,
};
