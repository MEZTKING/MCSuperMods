/**
 * A recipe's Bedrock only settings in plain words (ADR 0160 D4, B1446): **Where it is made**, a
 * tick for each of Minecraft's stations the facts name (starting from the stations the recipe's
 * Java type is made at), a crafting table of your own by its tag, and **Priority**, the whole
 * number Bedrock picks by among recipes of the same ingredients. Each writes the recipe body's `tags` or `priority`
 * in the extras' merge; everything else stays the JSON below.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/core';
import { useId, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { inputClass } from '../../forms';
import { valueWords } from '../words-select';
import { recipeField, withRecipeField } from './extras-model';

/** What the section knows of the recipe. */
export interface RecipeChoice {
  /** The key the recipe's body is written under. */
  root: string;
  /** Every station the facts name, sorted. */
  stations: readonly string[];
  /** The stations MCSuperMods makes it at without these settings. */
  made: readonly string[];
}

/** Station tags in words. */
const STATION_WORDS: Readonly<Record<string, string>> = {
  crafting_table: 'Crafting table',
  stonecutter: 'Stonecutter',
  furnace: 'Furnace',
  blast_furnace: 'Blast furnace',
  smoker: 'Smoker',
  campfire: 'Campfire',
  soul_campfire: 'Soul campfire',
  smithing_table: 'Smithing table',
  brewing_stand: 'Brewing stand',
};

const stationWords = (tag: string) => STATION_WORDS[tag] ?? valueWords(tag);

/** Props of {@link RecipeFields}. */
export interface RecipeFieldsProps {
  merge: JsonObject;
  choice: RecipeChoice;
  onMerge(next: JsonObject, coalesce?: string): void;
}

/** Where it is made and its priority. */
export function RecipeFields(props: RecipeFieldsProps) {
  const { merge, choice } = props;
  const ownId = useId();
  const priorityId = useId();
  const [own, setOwn] = useState('');
  const written = recipeField(merge, choice.root, 'tags');
  const tags: string[] = Array.isArray(written)
    ? written.filter((tag): tag is string => typeof tag === 'string')
    : [...choice.made];
  const shown = [...new Set([...choice.stations, ...tags])];
  const setTags = (next: readonly string[]) => {
    const same =
      next.length === choice.made.length && next.every((tag, i) => tag === choice.made[i]);
    props.onMerge(withRecipeField(merge, choice.root, 'tags', same ? undefined : [...next]));
  };
  const priority = recipeField(merge, choice.root, 'priority');
  const addOwn = () => {
    const tag = own.trim();
    if (tag === '' || tags.includes(tag)) return;
    setTags([...tags, tag]);
    setOwn('');
  };
  return (
    <div className="flex flex-col gap-3" data-testid="bedrock-recipe-fields">
      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium text-xs">Where it is made</legend>
        <p className="text-muted text-xs">
          Bedrock makes a recipe at the stations it names. A cooking station where Minecraft’s own
          recipes already cook this is not added.
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {shown.map((tag) => (
            <li key={tag}>
              <label className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={tags.includes(tag)}
                  data-testid="bedrock-recipe-station"
                  data-station={tag}
                  onChange={(event) =>
                    setTags(
                      event.target.checked
                        ? [...tags, tag]
                        : tags.filter((one: string) => one !== tag),
                    )
                  }
                />
                {stationWords(tag)}
              </label>
            </li>
          ))}
        </ul>
        <div className="flex items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs">
            <label htmlFor={ownId} className="text-muted">
              A crafting table of your own (its tag)
            </label>
            <input
              id={ownId}
              className={inputClass}
              value={own}
              placeholder="ruby_bench"
              data-testid="bedrock-recipe-own-station"
              onChange={(event) => setOwn(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addOwn();
              }}
            />
          </div>
          <Button type="button" disabled={own.trim() === ''} onClick={addOwn}>
            Add
          </Button>
        </div>
      </fieldset>
      <div className="flex flex-col gap-0.5 text-xs">
        <label htmlFor={priorityId} className="font-medium">
          Priority
        </label>
        <p className="text-muted">
          When two recipes take the same things, Bedrock picks between them by this whole number.
          Empty leaves it to Bedrock.
        </p>
        <input
          id={priorityId}
          type="number"
          step={1}
          className={`${inputClass} w-32`}
          value={typeof priority === 'number' ? String(priority) : ''}
          data-testid="bedrock-recipe-priority"
          onChange={(event) => {
            const text = event.target.value.trim();
            const value: Json | undefined =
              text === '' || !Number.isInteger(Number(text)) ? undefined : Number(text);
            props.onMerge(
              withRecipeField(merge, choice.root, 'priority', value),
              'bedrock-recipe-priority',
            );
          }}
        />
      </div>
    </div>
  );
}
