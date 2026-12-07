/**
 * Pure helpers of the machine recipe picture and its extra inputs and results (ADR 0142 D3;
 * B1011): a recipe row in either shape (one `ingredient` and `result`, or `ingredients` and
 * `results` with chances) read as one list of inputs and one of outputs, and the edits that move
 * a row from the first shape to the second when a second input or result is added. No React.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { asObject } from './blocks-items-model';
import { ingredientText, resultCountOf, resultIdOf } from './inventory-model';

type JsonObject = { [key: string]: Json };

/** One input of a recipe row as the picture draws it. */
export interface RecipeInput {
  /** The ingredient as text: an id, a `#tag` or ids separated by commas. */
  readonly text: string;
  readonly count: number;
}

/** One output of a recipe row as the picture draws it. */
export interface RecipeOutput {
  readonly id: string;
  readonly count: number;
  /** 0 to 1; 1 when it is always made. */
  readonly chance: number;
}

/** The most inputs and results a row holds (the machine's slots: 1 to 4 each, ADR 0142 D3). */
export const MAX_RECIPE_INPUTS = 4;
export const MAX_RECIPE_OUTPUTS = 4;

const num = (value: Json | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** Whether a row uses the several-inputs-and-results shape. */
export function isManyShape(entry: Json | undefined): boolean {
  const object = asObject(entry);
  return Array.isArray(object.ingredients) || Array.isArray(object.results);
}

/** Every input of a recipe row, in order. */
export function recipeInputs(entry: Json | undefined): RecipeInput[] {
  const object = asObject(entry);
  if (Array.isArray(object.ingredients)) {
    return object.ingredients.map((input) => {
      const fields = asObject(input);
      return { text: ingredientText(fields.ingredient), count: num(fields.count, 1) };
    });
  }
  return [{ text: ingredientText(object.ingredient), count: num(object.count, 1) }];
}

/** Every output of a recipe row, in order, with its chance. */
export function recipeOutputs(entry: Json | undefined): RecipeOutput[] {
  const object = asObject(entry);
  if (Array.isArray(object.results)) {
    return object.results.map((output) => {
      const fields = asObject(output);
      const item = fields.item;
      const id =
        typeof item === 'string'
          ? item
          : typeof asObject(item).id === 'string'
            ? (asObject(item).id as string)
            : '';
      const count = typeof item === 'string' ? 1 : num(asObject(item).count, 1);
      return { id, count, chance: Math.min(1, Math.max(0, num(fields.chance, 1))) };
    });
  }
  return [{ id: resultIdOf(entry), count: resultCountOf(entry), chance: 1 }];
}

/** The row in the several-inputs-and-results shape, keeping its time, experience and name. */
export function toManyShape(entry: Json | undefined): JsonObject {
  const object = { ...asObject(entry) };
  if (isManyShape(object)) return object;
  const ingredients: Json[] = recipeInputs(object).map((input) => ({
    ingredient: object.ingredient ?? input.text,
    ...(input.count === 1 ? {} : { count: input.count }),
  }));
  const results: Json[] = [{ item: object.result ?? '' }];
  delete object.ingredient;
  delete object.count;
  delete object.result;
  return { ...object, ingredients, results };
}

/** The row after adding an input (nothing past {@link MAX_RECIPE_INPUTS}). */
export function withInputAdded(entry: Json | undefined): JsonObject {
  const many = toManyShape(entry);
  const ingredients = Array.isArray(many.ingredients) ? many.ingredients : [];
  if (ingredients.length >= MAX_RECIPE_INPUTS) return many;
  return { ...many, ingredients: [...ingredients, { ingredient: '' }] };
}

/** The row after adding a result with a half chance (nothing past {@link MAX_RECIPE_OUTPUTS}). */
export function withOutputAdded(entry: Json | undefined): JsonObject {
  const many = toManyShape(entry);
  const results = Array.isArray(many.results) ? many.results : [];
  if (results.length >= MAX_RECIPE_OUTPUTS) return many;
  return { ...many, results: [...results, { item: '', chance: 0.5 }] };
}

/** The row after setting an input of the many shape (`text` as an ingredient, or its count). */
export function withInput(
  entry: Json | undefined,
  index: number,
  change: { ingredient?: Json; count?: number | undefined },
): JsonObject {
  const many = toManyShape(entry);
  const ingredients = (Array.isArray(many.ingredients) ? many.ingredients : []).map((input, at) => {
    if (at !== index) return input;
    const next = { ...asObject(input) };
    if (change.ingredient !== undefined) next.ingredient = change.ingredient;
    if ('count' in change) {
      if (change.count === undefined || change.count === 1) delete next.count;
      else next.count = change.count;
    }
    return next;
  });
  return { ...many, ingredients };
}

/** The row after setting a result of the many shape (item id, count or chance). */
export function withOutput(
  entry: Json | undefined,
  index: number,
  change: { id?: string; count?: number | undefined; chance?: number | undefined },
): JsonObject {
  const many = toManyShape(entry);
  const results = (Array.isArray(many.results) ? many.results : []).map((output, at) => {
    if (at !== index) return output;
    const next = { ...asObject(output) };
    const item = next.item;
    const id = change.id ?? (typeof item === 'string' ? item : String(asObject(item).id ?? ''));
    const count =
      'count' in change
        ? change.count
        : typeof item === 'string'
          ? 1
          : num(asObject(item).count, 1);
    const rest = typeof item === 'string' ? {} : { ...asObject(item) };
    delete rest.id;
    delete rest.count;
    next.item =
      (count === undefined || count === 1) && Object.keys(rest).length === 0
        ? id
        : { ...rest, id, ...(count === undefined || count === 1 ? {} : { count }) };
    if ('chance' in change) {
      if (change.chance === undefined || change.chance >= 1) delete next.chance;
      else next.chance = Math.max(0, change.chance);
    }
    return next;
  });
  return { ...many, results };
}

/** The row after removing input or result `index`; at least one of each stays. */
export function withPartRemoved(
  entry: Json | undefined,
  part: 'ingredients' | 'results',
  index: number,
): JsonObject {
  const many = toManyShape(entry);
  const list = Array.isArray(many[part]) ? (many[part] as Json[]) : [];
  if (list.length <= 1) return many;
  return { ...many, [part]: list.filter((_, at) => at !== index) };
}

/** A chance in words: "always", or a percentage. */
export function chanceWords(chance: number): string {
  if (chance >= 1) return 'always';
  const percent = Math.round(chance * 1000) / 10;
  return `${percent}% of the time`;
}

/** The recipe in one sentence, for the picture's label. */
export function recipeSentence(entry: Json | undefined): string {
  const inputs = recipeInputs(entry).filter((input) => input.text !== '');
  const outputs = recipeOutputs(entry).filter((output) => output.id !== '');
  if (inputs.length === 0 || outputs.length === 0)
    return 'Not finished: it needs an input and a result.';
  const left = inputs.map((input) => `${input.count} × ${input.text}`).join(' and ');
  const right = outputs
    .map(
      (output) =>
        `${output.count} × ${output.id}${output.chance < 1 ? ` (${chanceWords(output.chance)})` : ''}`,
    )
    .join(' and ');
  return `${left} make ${right}.`;
}
