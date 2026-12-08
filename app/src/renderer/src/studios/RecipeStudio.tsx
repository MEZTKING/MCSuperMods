/**
 * Recipe Studio: a visual editor for the common recipe types over a `minecraft:recipe`
 * element's data. Shaped recipes get a 3x3 crafting grid (whose cells derive `pattern` and
 * `key`, see `recipe-grid.ts`), shapeless recipes an ingredient list, and the cooking family
 * one ingredient plus experience and cooking time. Any other type shows a notice: the host
 * renders the schema form instead. Presentational: props and callbacks only.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import {
  type ChangeOptions,
  type CompletionSource,
  type FormProblem,
  idSuggestions,
} from '../forms';

/** The Studio's fields, a chunk of their own (ADR 0143: new Studio code stays out of first paint). */
const RecipeBody = lazy(() => import('./RecipeStudioBody'));

type JsonObject = { [key: string]: Json };

/** Coalescing key that merges one grid edit's `pattern` and `key` changes. */
export const RECIPE_GRID_COALESCE = 'recipe-grid';

/** The recipe types this Studio edits, by layout. */
export type RecipeLayout = 'shaped' | 'shapeless' | 'cooking';

const LAYOUTS: Readonly<Record<string, RecipeLayout>> = {
  crafting_shaped: 'shaped',
  crafting_shapeless: 'shapeless',
  smelting: 'cooking',
  blasting: 'cooking',
  smoking: 'cooking',
  campfire_cooking: 'cooking',
};

/** The layout for a recipe `type` (with or without `minecraft:`), or `undefined`. */
export function recipeLayout(type: Json | undefined): RecipeLayout | undefined {
  if (typeof type !== 'string') return undefined;
  const bare = type.startsWith('minecraft:') ? type.slice('minecraft:'.length) : type;
  return Object.hasOwn(LAYOUTS, bare) ? LAYOUTS[bare] : undefined;
}

export interface RecipeStudioProps {
  data: Json;
  onChange(pointer: string, value: Json | undefined, options?: ChangeOptions): void;
  completions?: CompletionSource;
  problems?: readonly FormProblem[];
  /** Suggested `category` values for the current type (from the schema, by the host). */
  categories?: readonly string[];
  /** The schema form, shown instead of the Studio when "Advanced" is on. */
  children?: ReactNode;
}

function asObject(value: Json | undefined): JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}

export function RecipeStudio({
  data,
  onChange,
  completions,
  problems,
  categories,
  children,
}: RecipeStudioProps) {
  const [advanced, setAdvanced] = useState(false);
  const recipe = asObject(data);
  const layout = recipeLayout(recipe.type);
  const suggestItems = (text: string) =>
    idSuggestions(completions?.suggest.bind(completions), 'item', text);

  let body: ReactNode;
  if (advanced) {
    body = children ?? null;
  } else if (layout === undefined) {
    body = (
      <p role="status" className="px-2 text-muted text-sm">
        The Recipe Studio does not edit {JSON.stringify(recipe.type ?? null)} recipes; use the form.
      </p>
    );
  } else {
    body = (
      <Suspense fallback={<p className="px-2 text-muted text-sm">Loading the recipe…</p>}>
        <RecipeBody
          recipe={recipe}
          layout={layout}
          onChange={onChange}
          suggest={suggestItems}
          problems={problems}
          categories={categories}
        />
      </Suspense>
    );
  }

  return (
    <section aria-label="Recipe" data-testid="recipe-studio" className="flex flex-col gap-2">
      {layout !== undefined && (
        <label className="flex items-center gap-1.5 self-end px-2 text-sm">
          <input
            type="checkbox"
            className="size-[24px] shrink-0"
            data-testid="recipe-advanced-toggle"
            checked={advanced}
            onChange={(event) => setAdvanced(event.target.checked)}
          />
          Every setting
        </label>
      )}
      {body}
    </section>
  );
}
