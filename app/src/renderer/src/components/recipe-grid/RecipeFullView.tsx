/**
 * A recipe of any type the target has, drawn read-only (B1228b; the recipe's live view): the
 * Recipe Studio's picture of `RecipeGridView` (its slot look, the crafting grid of a shaped recipe
 * read with `gridFromRecipe`, the ingredient list of a shapeless one, the input of a cooking or
 * stonecutting recipe, the three smithing slots), and for any other type each field that holds a
 * thing, labelled, then an arrow and the result; a special recipe says it is made in the game's
 * code, and the lines below say the cooking time and experience in words (`recipe-words.ts`).
 * Kept apart from `RecipeGridView`, which the preview panel draws in the first paint: this one
 * loads with the live view only, and reads no Studio module, so the view's chunk list (first-paint
 * bytes in the registry) stays short.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { type GridCell, gridFromRecipe, ingredientText, isFilled } from '../../studios/recipe-grid';
import {
  cookingWords,
  idWords,
  ingredientFields,
  recipeLayoutName,
  recipeResult,
  SPECIAL_RECIPE_WORDS,
  stationWords,
} from './recipe-words';

type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Props of {@link RecipeFullView}. */
export interface RecipeFullViewProps {
  /** The recipe element's data. */
  recipe: Json;
  /** A `data:` URL for an item id or `#tag`, or `undefined` to show its name in words. */
  icon?(id: string): string | undefined;
  /** A name for an item id or `#tag` (for the slot's label). */
  name?(id: string): string | undefined;
  /** Label of the picture, for example the recipe id. */
  label: string;
  /**
   * The target's cooking types (`TargetFacts.blocks.machineRecipeTypes`), so a cooking recipe
   * written without a time still gets its line; others get one when they have a time or
   * experience.
   */
  cookingTypes?: readonly string[];
}

/**
 * One slot, as `RecipeGridView` draws it (its look, at 12 px or more, broken only between
 * words): the picture when there is one, else the thing's name in words.
 */
function Slot(props: {
  cell: GridCell | undefined;
  icon: RecipeFullViewProps['icon'];
  name: RecipeFullViewProps['name'];
}) {
  const filled = props.cell !== undefined && isFilled(props.cell);
  const text = filled ? ingredientText(props.cell) : '';
  const id = typeof props.cell === 'string' ? props.cell : undefined;
  const src = id === undefined ? undefined : props.icon?.(id);
  // One item, a #tag or several ids: each in words ("Stick or Bone").
  const words = text
    .split(',')
    .filter((part) => part.trim() !== '')
    .map((part) => idWords(part))
    .join(' or ');
  const title = id === undefined ? words : (props.name?.(id) ?? words);
  return (
    <span
      role="img"
      aria-label={filled ? title : 'Empty slot'}
      title={filled ? title : undefined}
      className="flex size-16 items-center justify-center overflow-hidden rounded border border-border bg-bg p-0.5 text-center text-xs leading-tight [overflow-wrap:normal] [word-break:normal]"
    >
      {src !== undefined ? (
        <img alt="" src={src} className="size-10 [image-rendering:pixelated]" />
      ) : filled ? (
        title
      ) : null}
    </span>
  );
}

/** One labelled slot (a field of a recipe drawn by its fields). */
function LabelledSlot(props: { label: string; children: ReactNode }) {
  return (
    <span className="flex flex-col items-center gap-0.5">
      {props.children}
      <span className="text-xs text-muted">{props.label}</span>
    </span>
  );
}

/** Draws one recipe as slots, an arrow and the result, with its lines in words below. */
export function RecipeFullView(props: RecipeFullViewProps) {
  const recipe = isObject(props.recipe) ? props.recipe : {};
  const type = typeof recipe.type === 'string' ? recipe.type : '';
  const slot = (cell: GridCell | undefined, key: string | number) => (
    <Slot key={key} cell={cell} icon={props.icon} name={props.name} />
  );
  const layout = recipeLayoutName(recipe);
  const station = stationWords(type);
  const lines: string[] = [];
  let input: ReactNode;
  if (layout === 'shaped') {
    const grid = gridFromRecipe(recipe.pattern, recipe.key);
    input = (
      <span className="grid w-fit grid-cols-3 gap-0.5">
        {grid.flatMap((row, r) => row.map((cell, c) => slot(cell, `${r}-${c}`)))}
      </span>
    );
  } else if (layout === 'shapeless') {
    const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
    input = (
      <span className="grid w-fit grid-cols-3 gap-0.5">
        {Array.from({ length: Math.max(9, ingredients.length) }, (_, index) =>
          slot((ingredients[index] as GridCell | undefined) ?? null, index),
        )}
      </span>
    );
    if (ingredients.length > 0) lines.push('Put in any order.');
  } else if (layout === 'smithing') {
    input = (
      <span className="flex gap-0.5">
        {slot(recipe.template as GridCell | undefined, 'template')}
        {slot(recipe.base as GridCell | undefined, 'base')}
        {slot(recipe.addition as GridCell | undefined, 'addition')}
      </span>
    );
    if (typeof recipe.pattern === 'string') {
      lines.push(`Puts the ${idWords(recipe.pattern).toLowerCase()} trim on it.`);
    }
  } else if (layout === 'single') {
    input = slot(recipe.ingredient as GridCell | undefined, 'ingredient');
  } else {
    const fields = ingredientFields(recipe);
    input =
      fields.length === 0 ? null : (
        <span className="flex flex-wrap gap-1">
          {fields.map((field) => (
            <LabelledSlot key={field.key} label={field.label}>
              {slot(field.value as GridCell, field.key)}
            </LabelledSlot>
          ))}
        </span>
      );
    if (layout === 'special') lines.push(SPECIAL_RECIPE_WORDS);
    if (typeof recipe.material_count === 'number' && recipe.material_count > 1) {
      lines.push(`Takes ${recipe.material_count} of the material.`);
    }
  }
  const cooking = cookingWords(recipe, station, props.cookingTypes);
  if (cooking !== null) lines.push(cooking);
  const result = recipeResult(recipe);
  // A trim makes the same item it was given, trimmed.
  const resultCell: GridCell =
    result.id ?? (layout === 'smithing' ? ((recipe.base as GridCell | undefined) ?? null) : null);
  const hasResult = resultCell !== null || layout !== 'special';
  return (
    <figure
      aria-label={idWords(props.label)}
      className="m-0 flex flex-col gap-1 rounded border border-border p-2"
    >
      <figcaption className="text-sm text-muted">
        {idWords(props.label)} ({station})
      </figcaption>
      {(input !== null || hasResult) && (
        <span className="flex items-center gap-2">
          {input}
          {input !== null && hasResult && (
            <ArrowRight size={16} aria-hidden className="shrink-0 text-muted" />
          )}
          {hasResult && (
            <span className="relative" data-testid="recipe-result">
              {slot(resultCell, 'result')}
              {result.count > 1 && (
                <span className="absolute right-0.5 bottom-0 text-xs font-semibold">
                  {result.count}
                </span>
              )}
            </span>
          )}
        </span>
      )}
      {lines.map((line) => (
        <p key={line} className="m-0 max-w-prose text-sm" data-testid="recipe-line">
          {line}
        </p>
      ))}
    </figure>
  );
}
