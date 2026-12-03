/**
 * A plugin's own Settings pages (ADR 0137 D2 `settingsPages`, B849), drawn by the host under the
 * plugin's card in Settings > Plugins. No plugin code runs here: the pages are data the host
 * checked (`plugins/settings-values.ts`), the values are kept by the host and handed to the
 * plugin as `context.settings` with its next request.
 *
 * - A page of `fields` is drawn with plain controls: a switch, a number, text, a list of choices
 *   or a colour, each with its label and help; fields marked `moreOptions` go under the page's
 *   More options (ADR 0130 D3).
 * - A page with a `schema` (an mcdoc type of the plugin's own schemas) is drawn with the schema
 *   form (`SchemaForm`); the fields the page labels come first with their plain labels, and the
 *   whole form, keys and all, is under More options as **Every setting**.
 * - Every word the plugin gave is shown in the user's language (`plugins/text.ts`).
 * - A page the host refused is one line saying why.
 *
 * @packageDocumentation
 */

import type { Json, SettingsField, SettingsPage } from '@msm/plugin-api';
import type { SchemaNode } from '@msm/schemas';
import { type ReactNode, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { SchemaForm } from '../../forms/SchemaForm';
import {
  type CheckedSettingsPage,
  fitsField,
  type PluginSettingsStore,
  pluginSettingsStore,
  type SettingsSchemaSource,
  settingsSchemaSource,
  settingsValues,
} from '../../plugins/settings-values';
import { NO_WORDS, type PluginWords, pluginLanguage, translate } from '../../plugins/text';
import { MoreOptions } from '../ui/MoreOptions';

/** Props of {@link PluginSettingsPage}. */
export interface PluginSettingsPageProps {
  pluginId: string;
  /** The plugin's name, in its own words. */
  pluginName: string;
  /** Its pages as the host checked them. */
  pages: readonly CheckedSettingsPage[];
  /** Its own words. */
  words?: PluginWords;
  /** The language of its words (default the system's). */
  language?: string;
  /** Where the values are kept (default the app's store). */
  store?: PluginSettingsStore;
  /** The schema context of schema pages (default the one `main.tsx` connected). */
  schemas?: SettingsSchemaSource | null;
}

type Say = (text: string) => string;

const inputClass = 'rounded border border-border bg-bg px-1.5 py-0.5 text-sm';

/** One field's control. */
function FieldControl(props: {
  field: SettingsField;
  value: Json;
  say: Say;
  testId: string;
  onChange(value: Json): void;
}) {
  const { field, value, say, testId } = props;
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const label = say(field.label);
  const help = field.help === undefined ? null : say(field.help);
  const helpLine =
    help === null ? null : (
      <p className="text-xs text-muted" id={`${id}-help`}>
        {help}
      </p>
    );
  const described = help === null ? undefined : `${id}-help`;
  if (field.type === 'boolean') {
    return (
      <div className="flex flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          <input
            id={id}
            type="checkbox"
            data-testid={testId}
            aria-describedby={described}
            checked={value === true}
            onChange={(event) => props.onChange(event.target.checked)}
          />
          <label htmlFor={id} className="text-sm">
            {label}
          </label>
        </span>
        {helpLine}
      </div>
    );
  }
  let control: ReactNode;
  switch (field.type) {
    case 'number': {
      const shown = draft ?? (typeof value === 'number' ? String(value) : '');
      const commit = (text: string) => {
        const next = Number(text);
        if (text.trim() !== '' && fitsField(field, next)) {
          setDraft(null);
          props.onChange(next);
        }
      };
      control = (
        <input
          id={id}
          type="number"
          data-testid={testId}
          aria-describedby={described}
          className={`${inputClass} w-28`}
          value={shown}
          {...(field.min === undefined ? {} : { min: field.min })}
          {...(field.max === undefined ? {} : { max: field.max })}
          {...(field.step === undefined ? {} : { step: field.step })}
          onChange={(event) => {
            setDraft(event.target.value);
            commit(event.target.value);
          }}
          onBlur={() => setDraft(null)}
        />
      );
      break;
    }
    case 'string':
      control = (
        <input
          id={id}
          type="text"
          data-testid={testId}
          aria-describedby={described}
          className={`${inputClass} w-64`}
          value={draft ?? (typeof value === 'string' ? value : '')}
          {...(field.maxLength === undefined ? {} : { maxLength: field.maxLength })}
          onChange={(event) => {
            setDraft(event.target.value);
            if (fitsField(field, event.target.value)) props.onChange(event.target.value);
          }}
          onBlur={() => setDraft(null)}
        />
      );
      break;
    case 'choice':
      control = (
        <select
          id={id}
          data-testid={testId}
          aria-describedby={described}
          className={inputClass}
          value={typeof value === 'string' ? value : field.default}
          onChange={(event) => props.onChange(event.target.value)}
        >
          {field.choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {say(choice.label)}
            </option>
          ))}
        </select>
      );
      break;
    case 'colour':
      control = (
        <input
          id={id}
          type="color"
          data-testid={testId}
          aria-describedby={described}
          className="h-7 w-12 cursor-pointer rounded border border-border bg-bg"
          value={typeof value === 'string' ? value : field.default}
          onChange={(event) => props.onChange(event.target.value)}
        />
      );
      break;
    default:
      control = null;
  }
  return (
    <div className="flex flex-col gap-0.5">
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
      {control}
      {helpLine}
    </div>
  );
}

/** The labelled top-level fields of a schema page, as plain settings fields. */
export function labelledSchemaFields(page: SettingsPage, node: SchemaNode): SettingsField[] {
  if (node.kind !== 'struct' || page.labels === undefined) return [];
  const out: SettingsField[] = [];
  for (const field of node.fields) {
    const label = page.labels[`/${field.key}`];
    if (label === undefined || field.key === '*') continue;
    const given = page.defaults?.[field.key];
    const base = {
      key: field.key,
      label,
      ...(field.desc === undefined ? {} : { help: field.desc }),
    };
    const type = field.type;
    if (type.kind === 'boolean') {
      out.push({ ...base, type: 'boolean', default: typeof given === 'boolean' ? given : false });
    } else if (type.kind === 'number') {
      out.push({
        ...base,
        type: 'number',
        default: typeof given === 'number' ? given : (type.range?.min ?? 0),
        ...(type.range?.min === undefined ? {} : { min: type.range.min }),
        ...(type.range?.max === undefined ? {} : { max: type.range.max }),
        ...(type.numberKind === 'float' || type.numberKind === 'double' ? {} : { step: 1 }),
      });
    } else if (type.kind === 'string' && type.idRegistry === undefined) {
      out.push({ ...base, type: 'string', default: typeof given === 'string' ? given : '' });
    } else if (
      type.kind === 'enum' &&
      type.values.length > 0 &&
      type.values.every((entry) => typeof entry.value === 'string')
    ) {
      const choices = type.values.map((entry) => ({
        value: String(entry.value),
        label: entry.desc ?? entry.identifier,
      }));
      out.push({
        ...base,
        type: 'choice',
        choices,
        default:
          typeof given === 'string' && choices.some((choice) => choice.value === given)
            ? given
            : (choices[0]?.value ?? ''),
      });
    }
  }
  return out;
}

/** Sets the value at an RFC 6901 pointer of `root`, returning the new top-level key and value. */
function setAt(
  root: Record<string, Json>,
  pointer: string,
  value: Json | undefined,
): { key: string; value: Json | undefined } | null {
  const parts = pointer
    .split('/')
    .slice(1)
    .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'));
  const key = parts[0];
  if (key === undefined || key === '') return null;
  if (parts.length === 1) return { key, value };
  const top = structuredClone(root[key] ?? {}) as Json;
  let into = top as Record<string, Json> | Json[];
  for (const part of parts.slice(1, -1)) {
    const next = (into as Record<string, Json>)[part];
    if (typeof next !== 'object' || next === null) return null;
    into = next as Record<string, Json>;
  }
  const last = parts[parts.length - 1] as string;
  if (Array.isArray(into)) {
    const index = last === '-' ? into.length : Number(last);
    if (value === undefined) into.splice(index, 1);
    else into[index] = value;
  } else if (value === undefined) delete into[last];
  else into[last] = value;
  return { key, value: top };
}

/** One schema page: its labelled fields, and the schema form under More options. */
function SchemaPage(props: {
  pluginId: string;
  page: SettingsPage;
  values: Record<string, Json>;
  say: Say;
  schemas: SettingsSchemaSource | null;
  onChange(key: string, value: Json | undefined): void;
}) {
  const { page, schemas } = props;
  const [node, setNode] = useState<SchemaNode | 'missing' | null>(null);
  useEffect(() => {
    let live = true;
    if (schemas === null || page.schema === undefined) {
      setNode('missing');
      return;
    }
    schemas()
      .then((context) => {
        if (live) setNode(context.schemaIndex.resolveSchemaRef(page.schema as string));
      })
      .catch(() => {
        if (live) setNode('missing');
      });
    return () => {
      live = false;
    };
  }, [schemas, page.schema]);
  if (node === null) return <p className="text-sm text-muted">Loading…</p>;
  if (node === 'missing') {
    return (
      <p className="text-sm text-muted" data-testid={`plugin-settings-${props.pluginId}-no-schema`}>
        These settings can be changed once a mod is open.
      </p>
    );
  }
  const labelled = labelledSchemaFields(page, node);
  const form = (
    <SchemaForm
      node={node}
      value={props.values}
      rootLabel={props.say(page.title)}
      onChange={(pointer, value) => {
        const change = setAt(props.values, pointer, value);
        if (change !== null) props.onChange(change.key, change.value);
      }}
    />
  );
  if (labelled.length === 0) return form;
  return (
    <div className="flex flex-col gap-1.5">
      {labelled.map((field) => (
        <FieldControl
          key={field.key}
          field={field}
          say={props.say}
          testId={`plugin-setting-${props.pluginId}-${field.key}`}
          value={props.values[field.key] ?? field.default}
          onChange={(value) => props.onChange(field.key, value)}
        />
      ))}
      <MoreOptions storageKey={`plugin-settings-${page.id}`} label="Every setting">
        {form}
      </MoreOptions>
    </div>
  );
}

/** A plugin's Settings pages. */
export function PluginSettingsPage(props: PluginSettingsPageProps) {
  const { pluginId, pages } = props;
  const store = props.store ?? pluginSettingsStore();
  const words = props.words ?? NO_WORDS;
  const language = props.language ?? pluginLanguage();
  const say = useCallback<Say>((text) => translate(words, language, text), [words, language]);
  const schemas = props.schemas === undefined ? settingsSchemaSource() : props.schemas;
  const [stored, setStored] = useState<Record<string, Json> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const read = () => {
      void store.stored(pluginId).then((values) => {
        if (live) setStored(values);
      });
    };
    read();
    const stop = store.subscribe((changed) => {
      if (changed === pluginId) read();
    });
    return () => {
      live = false;
      stop();
    };
  }, [store, pluginId]);

  const good = useMemo(() => pages.flatMap((entry) => (entry.ok ? [entry.page] : [])), [pages]);
  const values = useMemo(
    () => (stored === null ? null : settingsValues(good, stored)),
    [good, stored],
  );
  if (pages.length === 0) return null;

  const change = (key: string, value: Json | undefined): void => {
    setError(null);
    setStored((previous) => {
      const next = { ...(previous ?? {}) };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
    store.set(pluginId, key, value).catch((problem: unknown) => {
      setError(problem instanceof Error ? problem.message : String(problem));
    });
  };

  return (
    <div className="flex flex-col gap-2" data-testid={`plugin-settings-${pluginId}`}>
      {pages.map((entry, index) => {
        if (!entry.ok) {
          return (
            <p
              key={`refused-${index}`}
              className="text-sm text-error"
              data-testid={`plugin-settings-${pluginId}-refused`}
            >
              {say(entry.title)} cannot be shown: {entry.reason}
            </p>
          );
        }
        const { page } = entry;
        const fields = page.fields ?? [];
        const plain = fields.filter((field) => field.moreOptions !== true);
        const more = fields.filter((field) => field.moreOptions === true);
        const control = (field: SettingsField) => (
          <FieldControl
            key={field.key}
            field={field}
            say={say}
            testId={`plugin-setting-${pluginId}-${field.key}`}
            value={values?.[field.key] ?? field.default}
            onChange={(value) => change(field.key, value)}
          />
        );
        return (
          <section
            key={page.id}
            aria-label={say(page.title)}
            className="flex flex-col gap-1.5 rounded border border-border p-2"
            data-testid={`plugin-settings-page-${page.id}`}
          >
            <h5 className="text-sm font-semibold">{say(page.title)}</h5>
            {page.sentence !== undefined && (
              <p className="text-xs text-muted">{say(page.sentence)}</p>
            )}
            {values === null ? (
              <p className="text-sm text-muted">Loading…</p>
            ) : page.schema !== undefined ? (
              <SchemaPage
                pluginId={pluginId}
                page={page}
                values={values}
                say={say}
                schemas={schemas}
                onChange={change}
              />
            ) : (
              <>
                {plain.map(control)}
                {more.length > 0 && (
                  <MoreOptions storageKey={`plugin-settings-${page.id}`}>
                    {more.map(control)}
                  </MoreOptions>
                )}
              </>
            )}
          </section>
        );
      })}
      {error !== null && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}

export default PluginSettingsPage;
