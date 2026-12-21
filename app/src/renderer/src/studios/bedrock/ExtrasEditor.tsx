/**
 * The editor of one Bedrock extras' `merge` (ADR 0160 D4, B1438), shared by the **Bedrock only**
 * section of the block, item, mob, recipe and loot table Studios and the Bedrock extras Studio:
 * the components added to the file (a spawn rule's conditions, B1446), each picked by name from
 * the paired Bedrock version's list (asked of main) with the words of its value's shape, its
 * value as JSON; a recipe's stations and priority (B1446); and everything the extras change as
 * JSON. A name the list does not hold is a warning, never a refusal: it goes as written. What the
 * Bedrock check says of the extras (the project's plan) is listed under them.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/core';
import type { BedrockComponentFacts } from '@msm/plugin-api';
import { useId, useState } from 'react';
import type { BedrockProjectLine } from '../../../../shared/bedrock-export';
import { lineWords } from '../../components/bedrock-export/on-bedrock-model';
import { Button } from '../../components/ui/Button';
import { inputClass } from '../../forms';
import {
  bareName,
  COMPONENT_LIST,
  componentKey,
  componentNames,
  componentShape,
  componentsOf,
  type ExtrasFile,
  isObject,
  jsonText,
  shapeWords,
  startValue,
  withComponent,
} from './extras-model';
import { JsonText } from './JsonText';
import { type RecipeChoice, RecipeFields } from './RecipeFields';

/** Props of {@link ExtrasEditor}. */
export interface ExtrasEditorProps {
  file: ExtrasFile;
  merge: JsonObject;
  /** The paired version's components: `undefined` while they come, `null` when not to be had. */
  facts: BedrockComponentFacts | null | undefined;
  /** What the Bedrock check says of the extras. */
  lines: readonly BedrockProjectLine[];
  /** Spawn rules: the facts' condition names (`undefined` while they come, `null` without). */
  conditions?: readonly string[] | null | undefined;
  /** A recipe: its body's key and stations (B1446). */
  recipe?: RecipeChoice;
  /** Hands on the new merge; edits with one `coalesce` key are one undo step. */
  onMerge(next: JsonObject, coalesce?: string): void;
}

/** One component: its name, its shape in words, its value. */
function ComponentRow(props: {
  name: string;
  value: Json;
  words: string;
  known: boolean;
  onValue(value: Json, coalesce: string): void;
  onRemove(): void;
}) {
  const id = useId();
  const source = jsonText(props.value);
  const [draft, setDraft] = useState(source);
  const [shown, setShown] = useState(source);
  const [bad, setBad] = useState(false);
  if (source !== shown) {
    setShown(source);
    try {
      if (JSON.stringify(JSON.parse(draft)) !== JSON.stringify(props.value)) {
        setDraft(source);
        setBad(false);
      }
    } catch {
      setDraft(source);
      setBad(false);
    }
  }
  return (
    <li
      className="flex flex-col gap-1 rounded border border-border p-2"
      data-testid="bedrock-component"
      data-name={props.name}
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-mono text-xs">
          {bareName(props.name)}
        </label>
        <Button type="button" onClick={props.onRemove} data-testid="bedrock-component-remove">
          Remove
        </Button>
      </div>
      <p
        className={props.known ? 'text-muted text-xs' : 'text-warning text-xs'}
        role={props.known ? undefined : 'status'}
        data-testid="bedrock-component-shape"
      >
        {props.words}
      </p>
      <textarea
        id={id}
        className={`${inputClass} min-h-12 font-mono`}
        spellCheck={false}
        value={draft}
        aria-invalid={bad}
        data-testid="bedrock-component-value"
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          try {
            const value = JSON.parse(text) as Json;
            setBad(false);
            props.onValue(value, `bedrock-component:${props.name}`);
          } catch {
            setBad(true);
          }
        }}
      />
      {bad && (
        <p role="status" className="text-warning text-xs">
          This is not JSON yet, so it is not used until it is.
        </p>
      )}
    </li>
  );
}

/** The components, the name picker and the whole change as JSON. */
export function ExtrasEditor(props: ExtrasEditorProps) {
  const { file, merge, facts } = props;
  const listId = useId();
  const nameId = useId();
  const [name, setName] = useState('');
  const spawn = file === 'spawn_rules';
  const hasList = COMPONENT_LIST[file] !== undefined || spawn;
  const components = componentsOf(merge, file);
  const conditions = props.conditions;
  const names = spawn ? (conditions ?? []).map(bareName) : componentNames(facts ?? undefined, file);
  const key = name.trim() === '' ? '' : componentKey(name);
  const shapeOf = (component: string) => {
    if (spawn) return conditions == null || conditions.includes(component) ? null : undefined;
    return facts === null || facts === undefined ? null : componentShape(facts, file, component);
  };
  const wordsOf = (component: string) => {
    const shape = shapeOf(component);
    return spawn && shape === undefined
      ? "Bedrock's list of spawn conditions does not name it, so it goes as you wrote it."
      : shapeWords(shape);
  };
  const list = spawn
    ? conditions === undefined
      ? undefined
      : conditions === null
        ? null
        : 1
    : facts;
  const add = () => {
    if (key === '' || Object.hasOwn(components, key)) return;
    props.onMerge(withComponent(merge, file, key, startValue(shapeOf(key))));
    setName('');
  };
  return (
    <div className="flex flex-col gap-3" data-testid="bedrock-extras-editor">
      {hasList && (
        <div className="flex flex-col gap-2">
          <h4 className="font-medium text-xs">{spawn ? 'Conditions' : 'Components'}</h4>
          {Object.keys(components).length === 0 ? (
            <p className="text-muted text-xs" data-testid="bedrock-components-none">
              None yet. Pick one below.
            </p>
          ) : (
            <ul className="flex flex-col gap-2" data-testid="bedrock-components">
              {Object.entries(components).map(([component, value]) => {
                const shape = shapeOf(component);
                return (
                  <ComponentRow
                    key={component}
                    name={component}
                    value={value}
                    words={wordsOf(component)}
                    known={shape !== undefined}
                    onValue={(next, coalesce) =>
                      props.onMerge(withComponent(merge, file, component, next), coalesce)
                    }
                    onRemove={() => props.onMerge(withComponent(merge, file, component, undefined))}
                  />
                );
              })}
            </ul>
          )}
          <div className="flex items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs">
              <label htmlFor={nameId} className="text-muted">
                {spawn ? 'Add a condition by its name' : 'Add a component by its name'}
              </label>
              <input
                id={nameId}
                className={inputClass}
                list={listId}
                value={name}
                placeholder={
                  list === undefined
                    ? 'Reading Bedrock’s list…'
                    : spawn
                      ? 'brightness_filter'
                      : 'map_color'
                }
                data-testid="bedrock-component-name"
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') add();
                }}
              />
              <datalist id={listId}>
                {names.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </div>
            <Button
              type="button"
              disabled={key === '' || Object.hasOwn(components, key)}
              onClick={add}
              data-testid="bedrock-component-add"
            >
              Add
            </Button>
          </div>
          {key !== '' && !Object.hasOwn(components, key) && (
            <p className="text-muted text-xs" data-testid="bedrock-component-name-shape">
              {wordsOf(key)}
            </p>
          )}
          {list === null && (
            <p className="text-muted text-xs" data-testid="bedrock-components-no-list">
              Bedrock’s list of {spawn ? 'spawn conditions' : 'components'} could not be read, so
              names are not checked here.
            </p>
          )}
        </div>
      )}
      {props.recipe !== undefined && (
        <RecipeFields merge={merge} choice={props.recipe} onMerge={props.onMerge} />
      )}
      {file === 'loot_table' && (
        <p className="text-muted text-xs" data-testid="bedrock-loot-words">
          Write it as the Bedrock loot table is laid out, for example a function in the first entry
          of the first pool:{' '}
          {'{"pools": [{"entries": [{"functions": [{"function": "set_data", "data": 1}]}]}]}'}. A
          list goes in item by item, so {'{}'} keeps MCSuperMods’ own item at that place.
        </p>
      )}
      <JsonText
        label={
          hasList || props.recipe !== undefined
            ? 'Everything it changes, as JSON'
            : 'What it changes, as JSON'
        }
        value={jsonText(merge)}
        testId="bedrock-extras-json"
        onText={(_text, json) => {
          if (isObject(json as Json)) props.onMerge(json as JsonObject, 'bedrock-extras-json');
        }}
      />
      {props.lines.length > 0 && (
        <ul
          className="flex flex-col gap-0.5 text-warning text-xs"
          data-testid="bedrock-extras-lines"
        >
          {props.lines.map((line, index) => (
            <li key={index}>{lineWords({ ...line, element: { id: '', kind: '' } })}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
