/**
 * The values of a plugin's Settings pages (ADR 0137 D2 `settingsPages`, B849): kept by the host,
 * never by the plugin, and handed to it as `context.settings` with every request it answers.
 *
 * - **Where:** the plugin's own store on this computer (IndexedDB `msm-plugin-storage`, B842),
 *   in a record of its own beside the record its `storage` calls reach (key
 *   `<pluginId>` + {@link SETTINGS_RECORD_SUFFIX}). A plugin id has no NUL, so the plugin's own
 *   calls can never read or write it; a plugin needs no `storage` permission for its settings.
 * - **How long:** the values stay through a restart and through an update of the plugin (the
 *   record is keyed by its id). **Remove** with "also forget what it remembered" clears them
 *   ({@link PluginSettingsStore.forget}); a plain Remove keeps them for when it comes back.
 * - **What:** only the fields its pages declare, each checked against its field (a number in
 *   range, a choice it offers, `#rrggbb`, text within its length); a value that no longer fits,
 *   after an update changed a page, falls back to the field's default. Schema pages
 *   (`schema`) keep JSON values by their top-level key, with the page's `defaults`.
 *
 * @packageDocumentation
 */

import type { Json, SettingsField, SettingsPage } from '@msm/plugin-api';
import type { SchemaNode } from '@msm/schemas';
import {
  appStorageBackend,
  isJsonValue,
  type StorageBackend,
  type StoredValues,
  storedBytes,
} from './host-services/storage';
import { pluginLanguage } from './text';

/** Appended to a plugin's id for the record of its settings. */
export const SETTINGS_RECORD_SUFFIX = '\u0000settings';

/** Limits of the Settings pages a plugin may give. */
export const SETTINGS_LIMITS = Object.freeze({
  /** Pages a plugin. */
  pages: 4,
  /** Fields a page. */
  fields: 50,
  /** Characters of a text value when its field names no `maxLength`. */
  text: 2_000,
  /** Bytes of all of a plugin's settings values together. */
  bytes: 64 * 1024,
});

/** One page as the host checked it. */
export type CheckedSettingsPage =
  | { ok: true; page: SettingsPage }
  | { ok: false; title: string; reason: string };

const KEY = /^[A-Za-z0-9_.-]{1,64}$/;
const COLOUR = /^#[0-9a-fA-F]{6}$/;

/** Checks one field; `null` when it is fine, else the reason. */
function fieldProblem(field: unknown): string | null {
  if (typeof field !== 'object' || field === null || Array.isArray(field)) {
    return 'A setting is not described as one object.';
  }
  const item = field as Record<string, unknown>;
  if (typeof item.key !== 'string' || !KEY.test(item.key)) {
    return `A setting's key "${String(item.key)}" is not 1 to 64 letters, digits, dots, dashes or underscores.`;
  }
  if (typeof item.label !== 'string' || item.label.trim() === '') {
    return `The setting ${item.key} has no label.`;
  }
  switch (item.type) {
    case 'boolean':
      return typeof item.default === 'boolean'
        ? null
        : `${item.label}: the default is not on or off.`;
    case 'number': {
      if (typeof item.default !== 'number' || !Number.isFinite(item.default)) {
        return `${item.label}: the default is not a number.`;
      }
      for (const bound of ['min', 'max', 'step'] as const) {
        const value = item[bound];
        if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value))) {
          return `${item.label}: ${bound} is not a number.`;
        }
      }
      return null;
    }
    case 'string':
      if (typeof item.default !== 'string') return `${item.label}: the default is not text.`;
      if (
        item.maxLength !== undefined &&
        (typeof item.maxLength !== 'number' ||
          !Number.isInteger(item.maxLength) ||
          item.maxLength < 1)
      ) {
        return `${item.label}: the longest text is not a whole number.`;
      }
      return null;
    case 'choice': {
      const choices = item.choices;
      if (!Array.isArray(choices) || choices.length === 0) {
        return `${item.label}: there are no choices.`;
      }
      const values = new Set<string>();
      for (const choice of choices as unknown[]) {
        const entry = choice as { value?: unknown; label?: unknown } | null;
        if (typeof entry?.value !== 'string' || typeof entry.label !== 'string') {
          return `${item.label}: a choice has no value or label.`;
        }
        values.add(entry.value);
      }
      return typeof item.default === 'string' && values.has(item.default)
        ? null
        : `${item.label}: the default is not one of the choices.`;
    }
    case 'colour':
      return typeof item.default === 'string' && COLOUR.test(item.default)
        ? null
        : `${item.label}: the default is not a colour like #33aa66.`;
    default:
      return `${item.label}: "${String(item.type)}" is not a kind of setting.`;
  }
}

/**
 * Checks the Settings pages of one plugin: at most {@link SETTINGS_LIMITS}.pages pages, each
 * with an id in the plugin's namespace, a title and either fields or a schema; keys unique
 * across the plugin. A page that fails is refused with its reason; the others are kept.
 */
export function checkSettingsPages(
  pluginId: string,
  pages: readonly Readonly<Record<string, unknown>>[],
): CheckedSettingsPage[] {
  const out: CheckedSettingsPage[] = [];
  const keys = new Set<string>();
  const ids = new Set<string>();
  const namespace = pluginId.split('.')[0] ?? pluginId;
  pages.forEach((data, index) => {
    const title = typeof data.title === 'string' && data.title.trim() !== '' ? data.title : '';
    const refuse = (reason: string) =>
      out.push({ ok: false, title: title === '' ? `Page ${index + 1}` : title, reason });
    if (index >= SETTINGS_LIMITS.pages) {
      refuse(`A plugin may have at most ${SETTINGS_LIMITS.pages} pages of settings.`);
      return;
    }
    const id = data.id;
    if (typeof id !== 'string' || !(id === pluginId || id.startsWith(`${namespace}.`))) {
      refuse("Its id is not in the plugin's own namespace.");
      return;
    }
    if (ids.has(id)) {
      refuse('Another page of this plugin has the same id.');
      return;
    }
    if (title === '') {
      refuse('It has no title.');
      return;
    }
    const hasFields = Array.isArray(data.fields);
    const hasSchema = typeof data.schema === 'string' && data.schema !== '';
    if (hasFields === hasSchema) {
      refuse('It must have either a list of settings or a schema, not both or neither.');
      return;
    }
    if (hasFields) {
      const fields = data.fields as unknown[];
      if (fields.length > SETTINGS_LIMITS.fields) {
        refuse(`A page may have at most ${SETTINGS_LIMITS.fields} settings.`);
        return;
      }
      const pageKeys = new Set<string>();
      for (const field of fields) {
        const problem = fieldProblem(field);
        if (problem !== null) {
          refuse(problem);
          return;
        }
        const key = (field as SettingsField).key;
        if (keys.has(key) || pageKeys.has(key)) {
          refuse(`Two settings have the key ${key}.`);
          return;
        }
        pageKeys.add(key);
      }
      for (const key of pageKeys) keys.add(key);
    } else {
      const defaults = data.defaults;
      if (
        defaults !== undefined &&
        (typeof defaults !== 'object' ||
          defaults === null ||
          Array.isArray(defaults) ||
          !isJsonValue(defaults))
      ) {
        refuse('Its defaults are not one object of values.');
        return;
      }
      const labels = data.labels;
      if (
        labels !== undefined &&
        (typeof labels !== 'object' ||
          labels === null ||
          Array.isArray(labels) ||
          !Object.values(labels).every((label) => typeof label === 'string'))
      ) {
        refuse('Its labels are not one object of words.');
        return;
      }
    }
    ids.add(id);
    out.push({ ok: true, page: data as unknown as SettingsPage });
  });
  return out;
}

/** Whether `value` fits `field`. */
export function fitsField(field: SettingsField, value: Json | undefined): boolean {
  switch (field.type) {
    case 'boolean':
      return typeof value === 'boolean';
    case 'number':
      return (
        typeof value === 'number' &&
        Number.isFinite(value) &&
        (field.min === undefined || value >= field.min) &&
        (field.max === undefined || value <= field.max)
      );
    case 'string':
      return typeof value === 'string' && value.length <= (field.maxLength ?? SETTINGS_LIMITS.text);
    case 'choice':
      return typeof value === 'string' && field.choices.some((choice) => choice.value === value);
    case 'colour':
      return typeof value === 'string' && COLOUR.test(value);
    default:
      return false;
  }
}

/** The fields of the checked pages (schema pages have none). */
function fieldsOf(pages: readonly SettingsPage[]): SettingsField[] {
  return pages.flatMap((page) => [...(page.fields ?? [])]);
}

/**
 * The settings a plugin gets: each field's stored value when it still fits, else its default;
 * schema pages' stored values by key over their `defaults`. Keys no page declares are dropped.
 */
export function settingsValues(
  pages: readonly SettingsPage[],
  stored: Readonly<StoredValues>,
): Record<string, Json> {
  const out: Record<string, Json> = {};
  for (const page of pages) {
    if (page.schema === undefined) continue;
    for (const [key, value] of Object.entries(page.defaults ?? {})) out[key] = value;
  }
  const fieldKeys = new Set<string>();
  for (const field of fieldsOf(pages)) {
    fieldKeys.add(field.key);
    const value = Object.hasOwn(stored, field.key) ? stored[field.key] : undefined;
    out[field.key] = fitsField(field, value) ? (value as Json) : field.default;
  }
  // A schema page's values are checked by its form, not here: kept by key over its defaults.
  if (pages.some((page) => page.schema !== undefined)) {
    for (const [key, value] of Object.entries(stored)) {
      if (!fieldKeys.has(key) && key !== '__proto__') out[key] = value;
    }
  }
  return out;
}

/** The store of every plugin's settings values. */
export interface PluginSettingsStore {
  /** A plugin's stored values (`{}` before any were chosen). */
  stored(pluginId: string): Promise<StoredValues>;
  /** Sets one value (`undefined` puts the default back); resolves once it is kept. */
  set(pluginId: string, key: string, value: Json | undefined): Promise<void>;
  /** Forgets every value of a plugin (Remove with "also forget what it remembered"). */
  forget(pluginId: string): Promise<void>;
  /** Calls `listener` with the plugin's id after a change. */
  subscribe(listener: (pluginId: string) => void): () => void;
}

/**
 * A settings store over `backend` (default: the page's IndexedDB, as the plugins' own store).
 * Reads are cached; writes go in order, per plugin.
 */
export function createPluginSettingsStore(
  backend: StorageBackend = appStorageBackend(),
): PluginSettingsStore {
  const cache = new Map<string, Promise<StoredValues>>();
  const queues = new Map<string, Promise<void>>();
  const listeners = new Set<(pluginId: string) => void>();
  const record = (pluginId: string) => `${pluginId}${SETTINGS_RECORD_SUFFIX}`;
  const load = (pluginId: string): Promise<StoredValues> => {
    let values = cache.get(pluginId);
    if (values === undefined) {
      values = backend.load(record(pluginId)).catch(() => ({}));
      cache.set(pluginId, values);
    }
    return values;
  };
  const save = async (pluginId: string, next: StoredValues): Promise<void> => {
    cache.set(pluginId, Promise.resolve(next));
    const queued = (queues.get(pluginId) ?? Promise.resolve()).then(() =>
      backend.save(record(pluginId), next),
    );
    queues.set(
      pluginId,
      queued.catch(() => undefined),
    );
    await queued;
    for (const listener of [...listeners]) listener(pluginId);
  };
  return {
    async stored(pluginId) {
      return structuredClone(await load(pluginId));
    },
    async set(pluginId, key, value) {
      if (!KEY.test(key)) throw new Error(`"${key}" is not a setting's key.`);
      if (value !== undefined && !isJsonValue(value)) throw new Error('A setting must be JSON.');
      const next = { ...(await load(pluginId)) };
      if (value === undefined) delete next[key];
      else next[key] = value;
      if (storedBytes(next) > SETTINGS_LIMITS.bytes) {
        throw new Error('These settings are too large to keep.');
      }
      await save(pluginId, next);
    },
    async forget(pluginId) {
      await save(pluginId, {});
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

let shared: PluginSettingsStore | null = null;

/** The app's one settings store (the page's IndexedDB); tests pass their own. */
export function pluginSettingsStore(): PluginSettingsStore {
  shared ??= createPluginSettingsStore();
  return shared;
}

/** Replaces the app's store (tests). */
export function setPluginSettingsStore(store: PluginSettingsStore | null): void {
  shared = store;
}

/** What the settings read of the plugin registry. */
export interface PluginSettingsSource {
  appPoints(point: 'settingsPages'): readonly {
    pluginId: string;
    entry: { data: Readonly<Record<string, unknown>> };
  }[];
}

/** The checked Settings pages of one running plugin. */
export function pluginSettingsPages(
  source: PluginSettingsSource,
  pluginId: string,
): CheckedSettingsPage[] {
  const pages = source
    .appPoints('settingsPages')
    .filter((item) => item.pluginId === pluginId)
    .map((item) => item.entry.data);
  return checkSettingsPages(pluginId, pages);
}

/** The settings a plugin gets now: its pages' values over their defaults. */
export async function pluginSettings(
  source: PluginSettingsSource,
  store: PluginSettingsStore,
  pluginId: string,
): Promise<Record<string, Json>> {
  const pages = pluginSettingsPages(source, pluginId).flatMap((entry) =>
    entry.ok ? [entry.page] : [],
  );
  if (pages.length === 0) return {};
  return settingsValues(pages, await store.stored(pluginId));
}

/** Where a schema page's mcdoc types come from (the open session's schema context). */
export type SettingsSchemaSource = () => Promise<{
  schemaIndex: { resolveSchemaRef(path: string): SchemaNode };
}>;

let schemaSource: SettingsSchemaSource | null = null;

/** The schema context of the plugins' schema pages, once `main.tsx` connected it. */
export function settingsSchemaSource(): SettingsSchemaSource | null {
  return schemaSource;
}

/** What {@link connectPluginSettings} sets on the registry. */
export interface PluginSettingsRegistry extends PluginSettingsSource {
  setCallContext(
    source: {
      settings(pluginId: string): Promise<Readonly<Record<string, unknown>>>;
      language(): string;
    } | null,
  ): void;
}

/**
 * Connects the settings (B849): every app request of a plugin carries its settings and the
 * language of its words (`context.settings`, `context.language`), read when the request is
 * sent, so a change is seen by the next request; schema pages resolve their types through
 * `schemas`. Returns the undo.
 */
export function connectPluginSettings(
  registry: PluginSettingsRegistry,
  options: {
    store?: PluginSettingsStore;
    language?: () => string;
    schemas?: SettingsSchemaSource;
  } = {},
): () => void {
  const store = options.store ?? pluginSettingsStore();
  const language = options.language ?? (() => pluginLanguage());
  registry.setCallContext({
    settings: (pluginId) => pluginSettings(registry, store, pluginId),
    language,
  });
  schemaSource = options.schemas ?? null;
  return () => {
    registry.setCallContext(null);
    schemaSource = null;
  };
}
