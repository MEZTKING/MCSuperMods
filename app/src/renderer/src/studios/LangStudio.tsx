/**
 * The language file editor (Names and translations). Its common section (ADR 0148 D1, B1194)
 * lists every name and line of text by the thing it names ("Ruby, an item"), each with its
 * text to edit; its More options hold the language code and the generated map form over the
 * `minecraft:lang` element with a search box and "Add key". The form is a wrapper around
 * `SchemaForm`, not a separate model: the search only narrows the value the form shows, and
 * edits are merged back into the full file. A problem to show opens the More options.
 *
 * A change of Minecraft's words (the `minecraft` namespace, ADR 0150 D5, B1227) shows
 * **Minecraft's lines** in place of the names: every line of Minecraft's in the language, each with
 * the user's, the element holding only the changed lines (`lang/MinecraftLines.tsx`, a chunk of
 * its own).
 *
 * @packageDocumentation
 */

import type { Element, Json } from '@msm/core';
import type { SchemaNode } from '@msm/schemas';
import { Plus } from 'lucide-react';
import { lazy, type RefObject, Suspense, useEffect, useId, useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { MoreOptions } from '../components/ui/MoreOptions';
import {
  type ChangeOptions,
  type CompletionSource,
  type FormProblem,
  inputClass,
  isWithin,
  ProblemList,
  SchemaForm,
  type SchemaFormHandle,
} from '../forms';
import { plainIdWords } from './plain-things';
import { Section } from './worldgen/parts';

/** **Minecraft's lines** (B1227), a chunk of its own, for a change of Minecraft's words. */
const MinecraftLines = lazy(() => import('./lang/MinecraftLines'));

type JsonObject = { [key: string]: Json };

function asObject(value: Json): JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}

/** RFC 6901 pointer of a top-level key. */
export function keyPointer(key: string): string {
  return `/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
}

/** The entries whose key or text contains `query` (case-insensitive). */
export function filterLang(data: JsonObject, query: string): JsonObject {
  const needle = query.trim().toLowerCase();
  if (needle === '') return data;
  const out: JsonObject = {};
  for (const [key, value] of Object.entries(data)) {
    const text = typeof value === 'string' ? value : '';
    if (key.toLowerCase().includes(needle) || text.toLowerCase().includes(needle)) {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Merges a whole-object edit made on the filtered view back into the full file: visible keys
 * take their new values, removed or renamed visible keys go, new keys take the place of the
 * first one that went (so a rename keeps its position), and hidden keys are kept.
 */
export function mergeFiltered(full: JsonObject, visible: JsonObject, next: JsonObject): JsonObject {
  const added = Object.keys(next).filter((key) => !Object.hasOwn(visible, key));
  const addedSet = new Set(added);
  const out: JsonObject = {};
  let inserted = false;
  const insert = () => {
    if (inserted) return;
    inserted = true;
    for (const key of added) out[key] = next[key] as Json;
  };
  for (const [key, value] of Object.entries(full)) {
    if (!Object.hasOwn(visible, key)) {
      if (!addedSet.has(key)) out[key] = value;
    } else if (Object.hasOwn(next, key)) {
      out[key] = next[key] as Json;
    } else {
      insert();
    }
  }
  insert();
  return out;
}

/** Languages by code, in their English names (the code itself shows only in More options). */
const LANGUAGE_WORDS: Readonly<Record<string, string>> = Object.freeze({
  en_us: 'English (US)',
  en_gb: 'English (UK)',
  en_ca: 'English (Canada)',
  en_au: 'English (Australia)',
  de_de: 'German',
  fr_fr: 'French',
  fr_ca: 'French (Canada)',
  es_es: 'Spanish',
  es_mx: 'Spanish (Mexico)',
  it_it: 'Italian',
  pt_br: 'Portuguese (Brazil)',
  pt_pt: 'Portuguese',
  nl_nl: 'Dutch',
  pl_pl: 'Polish',
  ru_ru: 'Russian',
  uk_ua: 'Ukrainian',
  sv_se: 'Swedish',
  da_dk: 'Danish',
  fi_fi: 'Finnish',
  nb_no: 'Norwegian',
  cs_cz: 'Czech',
  tr_tr: 'Turkish',
  ja_jp: 'Japanese',
  ko_kr: 'Korean',
  zh_cn: 'Chinese (Simplified)',
  zh_tw: 'Chinese (Traditional)',
});

/** The language of a language file's id (`demo:en_us` reads "English (US)"), or `null`. */
export function languageWords(id: string): string | null {
  const code = id.slice(id.indexOf(':') + 1).toLowerCase();
  return LANGUAGE_WORDS[code] ?? null;
}

/** What the first part of a key names, as a word after the thing's name. */
const KEY_SORTS: Readonly<Record<string, string>> = Object.freeze({
  block: 'a block',
  item: 'an item',
  entity: 'a mob',
  effect: 'an effect',
  enchantment: 'an enchantment',
  biome: 'a biome',
  container: 'a container',
  itemGroup: 'a creative tab',
  key: 'a key',
  'key.categories': 'a group of keys',
  subtitles: 'a subtitle',
  death: 'a death message',
  advancements: 'an advancement',
  gamerule: 'a game rule',
  stat: 'a statistic',
  painting: 'a painting',
  jukebox_song: 'a song',
  trim_material: 'a trim material',
  trim_pattern: 'a trim pattern',
  instrument: 'a horn call',
  attribute: 'an attribute',
  potion: 'a potion',
  fluid: 'a liquid',
  dimension: 'a dimension',
  commands: 'a command',
});

/** Words of a key part: `ruby_block` reads "Ruby block". */
function partWords(part: string): string {
  const words = part.replace(/[_-]/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The words of a language key by the thing it names: `block.demo.ruby_block` reads "Ruby block"
 * with the sort "a block" (a project thing by its display name), `advancements.demo.root.title`
 * "Root (title)" with "an advancement", any other key its parts in words.
 */
export function langKeyWords(key: string): { name: string; sort: string | null } {
  const parts = key.split('.').filter((part) => part !== '');
  const first = parts[0] ?? '';
  const sort =
    first === 'key' && parts[1] === 'categories'
      ? (KEY_SORTS['key.categories'] ?? null)
      : (KEY_SORTS[first] ?? null);
  if (sort === null || parts.length < 3) {
    // A free key: its parts after the first (often a namespace) in words.
    const rest = parts.length > 1 ? parts.slice(1) : parts;
    return { name: partWords(rest.join(' ')) || key, sort: null };
  }
  const [, namespace = '', path = '', ...more] = parts;
  const extra =
    more.length > 0 ? ` (${more.map((part) => part.replace(/_/g, ' ')).join(' ')})` : '';
  const thing = plainIdWords(null, `${namespace}:${path}`);
  return { name: `${thing}${extra}`, sort };
}

/** Each name of the file by the thing it names, with its text to edit. */
function NamesByThing({
  data,
  problems,
  onChange,
}: {
  data: JsonObject;
  problems: readonly FormProblem[];
  onChange: LangStudioProps['onChange'];
}) {
  const keys = Object.keys(data);
  if (keys.length === 0) {
    return <p className="text-muted text-sm">No names yet. Add one under More options.</p>;
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="Names">
      {keys.map((key, index) => {
        const { name, sort } = langKeyWords(key);
        const value = data[key];
        const pointer = keyPointer(key);
        const own = problems.filter((problem) => isWithin(problem.path, pointer));
        return (
          <li key={key} className="flex flex-col gap-0.5" data-testid={`lang-name-${index}`}>
            <label className="flex flex-col gap-0.5 text-sm">
              <span>
                {name}
                {sort !== null && <span className="text-muted">, {sort}</span>}
              </span>
              <input
                type="text"
                className={`${inputClass} max-w-120`}
                aria-invalid={own.some((problem) => problem.severity === 'error')}
                value={typeof value === 'string' ? value : ''}
                onChange={(event) =>
                  onChange(pointer, event.target.value, { coalesce: `typing:${pointer}` })
                }
              />
            </label>
            <ProblemList problems={own} />
          </li>
        );
      })}
    </ul>
  );
}

/** Props of {@link LangStudio}. */
export interface LangStudioProps {
  element: Element;
  node: SchemaNode;
  problems: readonly FormProblem[];
  completions: CompletionSource;
  onChange(pointer: string, value: Json | undefined, options?: ChangeOptions): void;
  /** The whole form's handle, for focusing a field. */
  formRef: RefObject<SchemaFormHandle | null>;
  /**
   * A field the UI asked to focus (from the Problems panel), or `null`: it holds the More options
   * with the whole form open and focuses the field there, then calls {@link onFocused}.
   */
  focusPointer?: string | null | undefined;
  onFocused?: (() => void) | undefined;
}

/** Search, "Add key" and the generated map form for a language file. */
export function LangStudio({
  element,
  node,
  problems,
  completions,
  onChange,
  formRef,
  focusPointer,
  onFocused,
}: LangStudioProps) {
  const focusing = focusPointer !== null && focusPointer !== undefined;
  // The form is in the More options, held open while a field is asked for (same commit).
  useEffect(() => {
    if (focusPointer === null || focusPointer === undefined) return;
    const form = formRef.current;
    if (form === null) {
      onFocused?.();
      return;
    }
    void form.focusPointer(focusPointer).finally(() => onFocused?.());
  }, [focusPointer, formRef, onFocused]);
  const [query, setQuery] = useState('');
  const searchId = useId();
  const full = asObject(element.data);
  const visible = useMemo(() => filterLang(full, query), [full, query]);
  const filtering = query.trim() !== '';
  const candidate = query.trim();
  const canAdd = candidate !== '' && !Object.hasOwn(full, candidate);

  const change = (pointer: string, value: Json | undefined, options?: ChangeOptions) => {
    if (filtering && pointer === '' && value !== undefined) {
      onChange('', mergeFiltered(full, visible, asObject(value)), options);
    } else {
      onChange(pointer, value, options);
    }
  };

  const language = languageWords(element.id);
  const code = element.id.slice(element.id.indexOf(':') + 1);
  const minecraft = element.id.startsWith('minecraft:');
  return (
    <section aria-label="Language file" data-testid="lang-studio" className="flex flex-col gap-2">
      <div className="px-2">
        {minecraft ? (
          <Suspense
            fallback={<p className="text-muted text-sm">Loading Minecraft&apos;s lines…</p>}
          >
            <MinecraftLines
              element={element}
              language={language}
              keyWords={langKeyWords}
              onChange={onChange}
            />
          </Suspense>
        ) : (
          <Section
            title={language === null ? 'Names' : `Names in ${language}`}
            testId="lang-names"
            why="What players read for each thing of your mod, and for any of Minecraft's you rename."
          >
            <NamesByThing data={full} problems={problems} onChange={onChange} />
          </Section>
        )}
      </div>
      <div className="px-2">
        <MoreOptions storageKey="lang-keys" {...(focusing ? { open: true } : {})}>
          <p className="text-sm" data-testid="lang-code">
            Language code: <code className="font-mono">{code}</code>
          </p>
          <LangKeys
            full={full}
            visible={visible}
            filtering={filtering}
            query={query}
            setQuery={setQuery}
            searchId={searchId}
            canAdd={canAdd}
            candidate={candidate}
            change={change}
            onChange={onChange}
            node={node}
            problems={problems}
            completions={completions}
            rootLabel={element.id}
            formRef={formRef}
          />
        </MoreOptions>
      </div>
    </section>
  );
}

/** The keys: search or a new key, Add key, the count and the generated map form. */
function LangKeys({
  full,
  visible,
  filtering,
  query,
  setQuery,
  searchId,
  canAdd,
  candidate,
  change,
  onChange,
  node,
  problems,
  completions,
  rootLabel,
  formRef: ref,
}: {
  full: JsonObject;
  visible: JsonObject;
  filtering: boolean;
  query: string;
  setQuery(query: string): void;
  searchId: string;
  canAdd: boolean;
  candidate: string;
  change: LangStudioProps['onChange'];
  onChange: LangStudioProps['onChange'];
  node: SchemaNode;
  problems: readonly FormProblem[];
  completions: CompletionSource;
  rootLabel: string;
  formRef: RefObject<SchemaFormHandle | null>;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={searchId} className="text-sm">
          Search or new key
        </label>
        <input
          id={searchId}
          type="search"
          data-testid="lang-search"
          className="min-w-48 flex-1 rounded border border-border bg-bg px-2 py-1 text-sm"
          placeholder="block.my_mod.ruby_block"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button
          data-testid="lang-add-key"
          disabled={!canAdd}
          onClick={() => {
            onChange(keyPointer(candidate), '');
            setQuery('');
          }}
        >
          <Plus size={14} aria-hidden />
          Add key
        </Button>
      </div>
      <p className="text-xs text-muted">
        {Object.keys(full).length} key(s)
        {filtering ? `, ${Object.keys(visible).length} shown` : ''}
      </p>
      <div data-testid="schema-form">
        <SchemaForm
          ref={ref}
          node={node}
          value={visible}
          onChange={change}
          problems={problems}
          completions={completions}
          rootLabel={rootLabel}
        />
      </div>
    </>
  );
}
