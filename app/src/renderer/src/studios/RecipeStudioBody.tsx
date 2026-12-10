/**
 * The Recipe Studio's fields (`RecipeStudio.tsx` holds the shell and loads this on demand): the
 * crafting grid, the ingredient list or the cooking fields, the result and the recipe book, each
 * a section of its own (ADR 0148 D1: the first three and the result are the Studio's common
 * sections; the recipe book shows its title, its why and a More options). Each ingredient and
 * the result is named by its words (ADR 0143 D16), its id in the More options under it.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Button, iconButtonClass } from '../components/ui/Button';
import { MoreOptions } from '../components/ui/MoreOptions';
import {
  type FormProblem,
  IdDraftInput,
  IdInput,
  inputClass,
  isWithin,
  ProblemList,
} from '../forms';
import { RECIPE_GRID_COALESCE, type RecipeLayout, type RecipeStudioProps } from './RecipeStudio';
import {
  deriveRecipe,
  GRID_SIZE,
  type GridCell,
  gridFromRecipe,
  ingredientText,
  isFilled,
  parseIngredient,
  setCell,
} from './recipe-grid';
import { RECIPE_CATEGORY_WORDS, ThingChip } from './recipe-things';
import { WordsSelect } from './words-select';
import { Section } from './worldgen/parts';

type JsonObject = { [key: string]: Json };

function asObject(value: Json | undefined): JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}

/** At most nine ingredients fit a crafting grid. */
const MAX_SHAPELESS = GRID_SIZE * GRID_SIZE;

function problemsWithin(
  problems: readonly FormProblem[] | undefined,
  ...pointers: string[]
): FormProblem[] {
  return (problems ?? []).filter((problem) =>
    pointers.some((pointer) => isWithin(problem.path, pointer)),
  );
}

/** The fields of one recipe of `layout`. */
export default function RecipeStudioBody(props: {
  recipe: JsonObject;
  layout: RecipeLayout;
  onChange: RecipeStudioProps['onChange'];
  suggest: (text: string) => string[];
  problems: readonly FormProblem[] | undefined;
  categories: readonly string[] | undefined;
}) {
  const { recipe, layout, onChange, suggest, problems, categories } = props;
  return (
    <div className="flex flex-col gap-3 px-2" data-testid="recipe-body">
      {layout === 'shaped' && (
        <ShapedGrid recipe={recipe} onChange={onChange} suggest={suggest} problems={problems} />
      )}
      {layout === 'shapeless' && (
        <ShapelessList recipe={recipe} onChange={onChange} suggest={suggest} problems={problems} />
      )}
      {layout === 'cooking' && (
        <CookingFields recipe={recipe} onChange={onChange} suggest={suggest} problems={problems} />
      )}
      <ResultFields recipe={recipe} onChange={onChange} suggest={suggest} problems={problems} />
      <BookFields recipe={recipe} onChange={onChange} categories={categories} problems={problems} />
    </div>
  );
}

interface SectionProps {
  recipe: JsonObject;
  onChange: RecipeStudioProps['onChange'];
  suggest: (text: string) => string[];
  problems: readonly FormProblem[] | undefined;
}

function ShapedGrid({ recipe, onChange, suggest, problems }: SectionProps) {
  const grid = gridFromRecipe(recipe.pattern, recipe.key);
  const edit = (row: number, column: number, text: string) => {
    const next = setCell(grid, row, column, parseIngredient(text));
    const { pattern, key } = deriveRecipe(next, recipe.key);
    onChange('/pattern', pattern, { coalesce: RECIPE_GRID_COALESCE });
    onChange('/key', key, { coalesce: RECIPE_GRID_COALESCE });
  };
  return (
    <Section
      title="Crafting grid"
      testId="recipe-grid-section"
      why="Where each thing goes in the crafting table, square by square."
    >
      <div className="grid w-fit grid-cols-3 gap-1" data-testid="recipe-grid-plain">
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <ThingChip
              key={`${r}-${c}`}
              value={ingredientText(cell)}
              onPick={(id) => edit(r, c, id ?? '')}
              label={`Grid row ${r + 1} column ${c + 1}`}
              testId={`recipe-cell-plain-${r}-${c}`}
              emptyLabel="Empty"
              className="w-40"
            />
          )),
        )}
      </div>
      <p className="text-muted text-sm">
        Pick what goes in each square. Empty rows and columns are trimmed.
      </p>
      <ProblemList problems={problemsWithin(problems, '/pattern', '/key')} />
      <MoreOptions storageKey="recipe-grid">
        <div className="grid w-fit grid-cols-3 gap-1">
          {grid.map((row, r) =>
            row.map((cell, c) => (
              <IdInput
                key={`${r}-${c}`}
                value={ingredientText(cell)}
                onCommit={(text) => edit(r, c, text)}
                suggestions={suggest}
                label={`Grid row ${r + 1} column ${c + 1}`}
                testId={`recipe-cell-${r}-${c}`}
                placeholder="Empty"
                className={isFilled(cell) ? 'w-40 font-mono' : 'w-40 font-mono opacity-80'}
              />
            )),
          )}
        </div>
        <p className="text-muted text-sm">
          Type an item id, a #tag, or several ids separated by commas. Empty rows and columns are
          trimmed.
        </p>
      </MoreOptions>
    </Section>
  );
}

function ShapelessList({ recipe, onChange, suggest, problems }: SectionProps) {
  const items: Json[] = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  const [draft, setDraft] = useState('');
  const set = (next: Json[]) => onChange('/ingredients', next);
  const add = () => {
    const cell = parseIngredient(draft);
    if (cell === null || items.length >= MAX_SHAPELESS) return;
    set([...items, cell]);
    setDraft('');
  };
  const move = (from: number, to: number) => {
    const next = [...items];
    const [entry] = next.splice(from, 1);
    if (entry === undefined) return;
    next.splice(to, 0, entry);
    set(next);
  };
  const full = items.length >= MAX_SHAPELESS;
  return (
    <Section
      title="Ingredients"
      testId="recipe-ingredients-section"
      why="What goes in the crafting table, in any squares and any order."
    >
      <ol className="flex flex-col gap-1" data-testid="recipe-ingredients-plain">
        {items.map((item, index) => (
          <li key={index} className="flex items-center gap-1">
            <ThingChip
              value={ingredientText(item as GridCell)}
              onPick={(id) =>
                id === null
                  ? set(items.filter((_, i) => i !== index))
                  : onChange(`/ingredients/${index}`, id)
              }
              label={`Ingredient ${index + 1}`}
              testId={`recipe-ingredient-plain-${index}`}
              emptyLabel="Empty"
              className="w-56 max-w-full"
            />
            <button
              type="button"
              aria-label={`Move ingredient ${index + 1} up`}
              className={iconButtonClass}
              disabled={index === 0}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp size={14} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`Move ingredient ${index + 1} down`}
              className={iconButtonClass}
              disabled={index === items.length - 1}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown size={14} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`Remove ingredient ${index + 1}`}
              className={iconButtonClass}
              onClick={() => set(items.filter((_, i) => i !== index))}
            >
              <X size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      {!full && (
        <ThingChip
          value=""
          onPick={(id) => {
            if (id !== null) set([...items, id]);
          }}
          label="New ingredient"
          testId="recipe-ingredient-add"
          emptyLabel="Add an ingredient"
          className="w-56 max-w-full"
        />
      )}
      <ProblemList problems={problemsWithin(problems, '/ingredients')} />
      <MoreOptions storageKey="recipe-ingredients">
        <ol className="flex flex-col gap-1">
          {items.map((item, index) => (
            <li key={index} className="flex items-center gap-1">
              <IdInput
                value={ingredientText(item as GridCell)}
                onCommit={(text) => {
                  const cell = parseIngredient(text);
                  if (cell === null) set(items.filter((_, i) => i !== index));
                  else onChange(`/ingredients/${index}`, cell);
                }}
                suggestions={suggest}
                label={`Ingredient ${index + 1}`}
                testId={`recipe-ingredient-${index}`}
                className="max-w-72 font-mono"
              />
            </li>
          ))}
        </ol>
        <div className="flex items-center gap-1">
          <IdDraftInput
            value={draft}
            onChange={setDraft}
            onSubmit={add}
            suggestions={suggest}
            label="New ingredient"
            testId="recipe-ingredient-new"
            placeholder="minecraft:stick or #minecraft:planks"
            className="max-w-72 font-mono"
          />
          <Button onClick={add} disabled={full} aria-label="Add ingredient">
            <Plus size={14} aria-hidden />
            Add
          </Button>
        </div>
      </MoreOptions>
    </Section>
  );
}

function CookingFields({ recipe, onChange, suggest, problems }: SectionProps) {
  return (
    <Section
      title="Cooking"
      testId="recipe-cooking-section"
      why="What goes in to cook, how long it takes and the experience it gives."
    >
      <div className="flex flex-col gap-0.5 text-sm">
        <span aria-hidden>Ingredient</span>
        <ThingChip
          value={ingredientText((recipe.ingredient ?? null) as GridCell)}
          onPick={(id) => onChange('/ingredient', id ?? undefined)}
          label="Ingredient"
          testId="recipe-ingredient-plain"
          emptyLabel="Nothing yet"
          className="w-72 max-w-full"
        />
      </div>
      <ProblemList problems={problemsWithin(problems, '/ingredient')} />
      <MoreOptions storageKey="recipe-ingredient">
        <div className="flex flex-col gap-0.5 text-sm">
          <span aria-hidden>Ingredient</span>
          <IdInput
            value={ingredientText((recipe.ingredient ?? null) as GridCell)}
            onCommit={(text) => {
              const cell = parseIngredient(text);
              onChange('/ingredient', cell === null ? undefined : cell);
            }}
            suggestions={suggest}
            label="Ingredient"
            testId="recipe-ingredient"
            className="max-w-72 font-mono"
          />
        </div>
      </MoreOptions>
      <div className="flex flex-wrap gap-3">
        <NumberField
          label="Experience"
          pointer="/experience"
          value={recipe.experience}
          step={0.1}
          onChange={onChange}
          problems={problems}
        />
        <NumberField
          label="Cooking time (ticks)"
          pointer="/cookingtime"
          value={recipe.cookingtime}
          step={1}
          integer
          onChange={onChange}
          problems={problems}
        />
      </div>
    </Section>
  );
}

function ResultFields({ recipe, onChange, suggest, problems }: SectionProps) {
  const result = asObject(recipe.result);
  const hasResult = Object.hasOwn(recipe, 'result') && Object.keys(result).length > 0;
  const setResult = (key: string, value: Json | undefined) => {
    if (!hasResult) {
      if (value !== undefined) onChange('/result', { [key]: value });
      return;
    }
    onChange(`/result/${key}`, value);
  };
  const id = typeof result.id === 'string' ? result.id : '';
  return (
    <Section
      title="Result"
      testId="recipe-result-section"
      why="What the recipe makes, and how many."
    >
      <div className="flex flex-wrap items-end gap-2">
        {/* The wrapper sets the width: the input's own `w-full` would otherwise shrink it to
            the wrapper's content width (too narrow in the cooking layout). */}
        <div className="flex w-72 max-w-full flex-col gap-0.5 text-sm">
          <span aria-hidden>Item</span>
          <ThingChip
            value={id}
            onPick={(picked) => setResult('id', picked ?? '')}
            label="Result item"
            testId="recipe-result-plain"
            emptyLabel="Nothing yet"
          />
        </div>
        <NumberField
          label="Count"
          pointer="/result/count"
          value={result.count}
          step={1}
          integer
          min={1}
          onChange={(_pointer, value) => setResult('count', value)}
          problems={problems}
        />
      </div>
      <ProblemList
        problems={problemsWithin(problems, '/result').filter(
          (problem) => problem.path !== '/result/count',
        )}
      />
      <MoreOptions storageKey="recipe-result">
        {/* The wrapper sets the width: the input's own `w-full` would otherwise shrink it to
            the wrapper's content width (too narrow in the cooking layout). */}
        <div className="flex w-72 max-w-full flex-col gap-0.5 text-sm">
          <span aria-hidden>Item</span>
          <IdInput
            value={id}
            onCommit={(text) => setResult('id', text.trim())}
            suggestions={(text) => suggest(text).filter((entry) => !entry.startsWith('#'))}
            label="Result item"
            testId="recipe-result"
            className="font-mono"
          />
        </div>
      </MoreOptions>
    </Section>
  );
}

function BookFields({
  recipe,
  onChange,
  categories,
  problems,
}: {
  recipe: JsonObject;
  onChange: RecipeStudioProps['onChange'];
  categories: readonly string[] | undefined;
  problems: readonly FormProblem[] | undefined;
}) {
  const listId = useId();
  const listed = categories !== undefined && categories.length > 0;
  return (
    <Section
      title="Recipe book"
      testId="recipe-book-section"
      why="Which tab of the recipe book shows it, and which recipes it sits with."
    >
      <div className="flex flex-wrap gap-3">
        <TextField
          label="Group"
          pointer="/group"
          value={recipe.group}
          onChange={onChange}
          problems={problems}
        />
        {listed ? (
          <WordsSelect
            label="Category"
            value={typeof recipe.category === 'string' ? recipe.category : undefined}
            choices={categories}
            words={RECIPE_CATEGORY_WORDS}
            emptyLabel="None"
            testId="recipe-category"
            onChange={(value) => onChange('/category', value)}
          />
        ) : (
          <TextField
            label="Category"
            pointer="/category"
            value={recipe.category}
            onChange={onChange}
            problems={problems}
          />
        )}
      </div>
      {listed && (
        <>
          <ProblemList problems={problemsWithin(problems, '/category')} />
          <MoreOptions storageKey="recipe-category">
            <TextField
              label="Category id"
              pointer="/category"
              value={recipe.category}
              onChange={onChange}
              problems={problems}
              listId={listId}
            />
            <datalist id={listId}>
              {categories.map((entry) => (
                <option key={entry} value={entry} />
              ))}
            </datalist>
          </MoreOptions>
        </>
      )}
    </Section>
  );
}

/** An optional text field; clearing it removes the key. */
function TextField({
  label,
  pointer,
  value,
  onChange,
  problems,
  listId,
}: {
  label: string;
  pointer: string;
  value: Json | undefined;
  onChange: RecipeStudioProps['onChange'];
  problems: readonly FormProblem[] | undefined;
  listId?: string | undefined;
}) {
  const own = problemsWithin(problems, pointer);
  return (
    <label className="flex flex-col gap-0.5 text-sm">
      <span>{label}</span>
      <input
        type="text"
        aria-invalid={own.some((problem) => problem.severity === 'error')}
        className={`${inputClass} w-48`}
        spellCheck={false}
        list={listId}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) =>
          onChange(pointer, event.target.value === '' ? undefined : event.target.value, {
            coalesce: `typing:${pointer}`,
          })
        }
      />
      <ProblemList problems={own} />
    </label>
  );
}

/** An optional number field; clearing it removes the key. */
function NumberField({
  label,
  pointer,
  value,
  step,
  integer,
  min,
  onChange,
  problems,
}: {
  label: string;
  pointer: string;
  value: Json | undefined;
  step: number;
  integer?: boolean;
  min?: number;
  onChange: RecipeStudioProps['onChange'];
  problems: readonly FormProblem[] | undefined;
}) {
  const own = problemsWithin(problems, pointer);
  return (
    <label className="flex flex-col gap-0.5 text-sm">
      <span>{label}</span>
      <input
        type="number"
        aria-invalid={own.some((problem) => problem.severity === 'error')}
        className={`${inputClass} w-32`}
        step={step}
        min={min}
        value={typeof value === 'number' ? value : ''}
        onChange={(event) => {
          const text = event.target.value;
          if (text === '') {
            onChange(pointer, undefined, { coalesce: `typing:${pointer}` });
            return;
          }
          const parsed = integer === true ? Number.parseInt(text, 10) : Number(text);
          if (Number.isFinite(parsed)) {
            onChange(pointer, parsed, { coalesce: `typing:${pointer}` });
          }
        }}
      />
      <ProblemList problems={own} />
    </label>
  );
}
