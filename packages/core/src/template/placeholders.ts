/**
 * Placeholders (ADR 0161 D3 as found, B1450 KQ6): a template is saved with the mod's namespace
 * and its base name written as `{{namespace}}`, `{{name}}` and `{{Name}}`, and added to another
 * mod with that mod's names put back, so the references between the template's own elements
 * resolve in the new mod.
 *
 * The rule is textual, over every string of every element (values and keys) and over text
 * assets, because the reference index misses about a third of the strings that hold the
 * namespace (model texture ids, dotted keys, ids inside script and function text and SNBT):
 *
 * - `{{namespace}}`: the namespace where it is followed by `:`, `.` or `/` and not preceded by a
 *   letter, digit, `_` or `-` (`ruby:gem`, `item.ruby.gem`, `ruby/gem`; never `polished_ruby`).
 * - `{{name}}`: the base name only inside the mod's own tokens (starting `ns:`, `ns.` or
 *   `ns/`) and in asset paths, where it is a whole part between characters that are not letters
 *   or digits (`ruby_ore` yes, `rubyx` no); Minecraft's own ids are never touched.
 * - `{{Name}}`: the base name in title case ("Ruby Ore") where it stands as whole words, when it
 *   has three characters or more.
 *
 * Binary assets (PNG, Ogg) keep their bytes; their paths take placeholders like any path. The
 * reference index checks the result when a template is made (the renderer's model, B1458).
 *
 * @packageDocumentation
 */

import type {
  ContentBundle,
  ContentBundleAsset,
  ContentBundleElement,
  Json,
  ResourceLocation,
} from '@msm/plugin-api';
import { readTemplateEntries, type TemplateEntry } from './entries';
import {
  DISPLAY_NAME_PLACEHOLDER,
  isJsonObject,
  isTextAssetPath,
  NAME_PLACEHOLDER,
  NAMESPACE_PLACEHOLDER,
  PLACEHOLDER_PATTERN,
  TEMPLATE_REFUSED_KINDS,
  TemplateFormatError,
} from './format';

/** A template's base name: lower case letters, digits, `_` and `-`, as the last part of an id. */
export const TEMPLATE_NAME_PATTERN = /^[a-z0-9](?:[a-z0-9_-]{0,62}[a-z0-9])?$/;

const NAMESPACE = /^[a-z0-9_.-]+$/;
const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const DISPLAY_NAME_MIN = 3;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A base name as a display name: `ruby_ore` becomes `Ruby Ore` (the built-in templates' rule).
 *
 * @param name - The base name.
 */
export function templateDisplayName(name: string): string {
  return name
    .split(/[_\-.]+/)
    .filter((word) => word.length > 0)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(' ');
}

function checkNamespace(namespace: string): void {
  if (!NAMESPACE.test(namespace)) {
    throw new TemplateFormatError('The namespace', '', `${namespace} is not a namespace`);
  }
  if (namespace === 'minecraft') {
    throw new TemplateFormatError('The namespace', '', "minecraft is Minecraft's, not a mod's");
  }
}

function checkName(name: string): void {
  if (!TEMPLATE_NAME_PATTERN.test(name)) {
    throw new TemplateFormatError(
      'The name',
      '',
      `${name} must be lower case letters, digits, _ and -, starting and ending with a letter or digit`,
    );
  }
}

/** Writes placeholders into strings and paths for one namespace and base name. */
class PlaceholderWriter {
  private readonly token: RegExp;
  private readonly inner: RegExp;
  private readonly namespaceLength: number;

  constructor(namespace: string, name: string | null) {
    const ns = escapeRegExp(namespace);
    const own = `(?<![a-z0-9_\\-])${ns}[:./][a-z0-9_.\\-/]*`;
    const display = name === null ? '' : templateDisplayName(name);
    const parts = [`(${own})`];
    if (display.length >= DISPLAY_NAME_MIN) {
      parts.push(`((?<![A-Za-z0-9])${escapeRegExp(display)}(?![A-Za-z0-9]))`);
    }
    this.token = new RegExp(parts.join('|'), 'g');
    const innerParts = [`((?<![a-z0-9_\\-])${ns}(?=[:./]))`];
    if (name !== null) innerParts.push(`((?<![a-z0-9])${escapeRegExp(name)}(?![a-z0-9]))`);
    this.inner = new RegExp(innerParts.join('|'), 'g');
    this.namespaceLength = namespace.length;
  }

  /** The rest of an own token (or an own asset path): the namespace again and the base name. */
  rest(text: string): string {
    return text.replace(this.inner, (_match, namespace: string | undefined) =>
      namespace !== undefined ? NAMESPACE_PLACEHOLDER : NAME_PLACEHOLDER,
    );
  }

  /** Any string: own tokens and the display name. */
  text(text: string): string {
    return text.replace(this.token, (_match, own: string | undefined) => {
      if (own === undefined) return DISPLAY_NAME_PLACEHOLDER;
      const separator = own.charAt(this.namespaceLength);
      return `${NAMESPACE_PLACEHOLDER}${separator}${this.rest(own.slice(this.namespaceLength + 1))}`;
    });
  }
}

/** Maps every string of a JSON value, keys included, refusing two keys that become one. */
function mapJson(value: Json, map: (text: string) => string, where: string, at = ''): Json {
  if (typeof value === 'string') return map(value);
  if (Array.isArray(value)) return value.map((item, i) => mapJson(item, map, where, `${at}/${i}`));
  if (isJsonObject(value)) {
    const out: Record<string, Json> = {};
    for (const [key, item] of Object.entries(value)) {
      const mapped = map(key);
      if (Object.hasOwn(out, mapped)) {
        throw new TemplateFormatError(where, `${at}/${key}`, `gives the key ${mapped} twice`);
      }
      out[mapped] = mapJson(item as Json, map, where, `${at}/${key}`);
    }
    return out;
  }
  return value;
}

/** Refuses a source string that already holds a placeholder: it would be replaced on adding. */
function refusePlaceholders(text: string, where: string, field: string): void {
  if (PLACEHOLDER_PATTERN.test(text)) {
    throw new TemplateFormatError(
      where,
      field,
      'already holds {{namespace}}, {{name}} or {{Name}}',
    );
  }
}

function checkSource(value: Json, where: string, at: string): void {
  if (typeof value === 'string') refusePlaceholders(value, where, at);
  else if (Array.isArray(value)) {
    for (const [i, item] of value.entries()) checkSource(item, where, `${at}/${i}`);
  } else if (isJsonObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      refusePlaceholders(key, where, `${at}/${key}`);
      checkSource(item as Json, where, `${at}/${key}`);
    }
  }
}

function textOf(where: string, bytes: Uint8Array): string {
  try {
    return decoder.decode(bytes);
  } catch {
    throw new TemplateFormatError(where, '', 'is not UTF-8 text');
  }
}

/**
 * Writes the placeholders into a bundle (ADR 0161 D3 as found).
 *
 * @param bundle - The elements and assets to save, with the mod's own names.
 * @param namespace - The mod's namespace, written as `{{namespace}}`.
 * @param baseName - The template's base name, written as `{{name}}` and `{{Name}}`; `null` for
 *   a template without one (only the namespace is written).
 * @returns A new bundle; binary assets share their bytes with the source.
 * @throws {@link TemplateFormatError} for a pack metadata kind, a source that already holds a
 *   placeholder, or a namespace or name that is not one.
 */
export function toPlaceholders(
  bundle: ContentBundle,
  namespace: string,
  baseName: string | null,
): ContentBundle {
  checkNamespace(namespace);
  if (baseName !== null) checkName(baseName);
  const writer = new PlaceholderWriter(namespace, baseName);
  const write = (text: string): string => writer.text(text);
  const elements = bundle.elements.map((element): ContentBundleElement => {
    const where = `The element ${element.id}`;
    if (TEMPLATE_REFUSED_KINDS.includes(element.kind)) {
      throw new TemplateFormatError(
        where,
        '',
        "is the mod's own settings, which a template never holds",
      );
    }
    refusePlaceholders(element.id, where, 'id');
    checkSource(element.data, where, 'data');
    if (element.notes !== undefined) refusePlaceholders(element.notes, where, 'notes');
    for (const tag of element.tags ?? []) refusePlaceholders(tag, where, 'tags');
    const out: ContentBundleElement = {
      id: write(element.id) as ResourceLocation,
      kind: element.kind,
      data: mapJson(element.data, write, where, 'data'),
    };
    if (element.notes !== undefined) out.notes = write(element.notes);
    if (element.tags !== undefined) out.tags = element.tags.map(write);
    return out;
  });
  const assets = bundle.assets.map((asset): ContentBundleAsset => {
    const where = `The file ${asset.namespace}/${asset.path}`;
    refusePlaceholders(asset.path, where, '');
    const own = asset.namespace === namespace;
    const path = own ? writer.rest(asset.path) : writer.text(asset.path);
    let bytes = asset.bytes;
    if (isTextAssetPath(asset.path)) {
      const text = textOf(where, asset.bytes);
      refusePlaceholders(text, where, '');
      bytes = encoder.encode(writer.text(text));
    }
    return { namespace: own ? NAMESPACE_PLACEHOLDER : asset.namespace, path, bytes };
  });
  return { elements, assets };
}

/**
 * Puts a mod's names back into a template's placeholders (ADR 0161 D4: adding a template).
 *
 * @param source - The package's entries, or a bundle read from them.
 * @param namespace - The mod's namespace.
 * @param name - The name the user gave; `{{Name}}` becomes its display name.
 * @returns The elements and assets to add, in the template's order.
 * @throws {@link TemplateFormatError} when the package is not valid, the names are not, or two
 *   of the template's things end up with the same id.
 */
export function fromPlaceholders(
  source: ContentBundle | readonly TemplateEntry[],
  namespace: string,
  name: string,
): ContentBundle {
  checkNamespace(namespace);
  checkName(name);
  const bundle = Array.isArray(source)
    ? readTemplateEntries(source as readonly TemplateEntry[]).bundle
    : (source as ContentBundle);
  const display = templateDisplayName(name);
  const put = (text: string): string =>
    text
      .replaceAll(NAMESPACE_PLACEHOLDER, namespace)
      .replaceAll(NAME_PLACEHOLDER, name)
      .replaceAll(DISPLAY_NAME_PLACEHOLDER, display);
  const ids = new Set<string>();
  const elements = bundle.elements.map((element): ContentBundleElement => {
    const where = `The element ${element.id}`;
    const id = put(element.id);
    if (!ID.test(id)) throw new TemplateFormatError(where, 'id', `becomes ${id}, not an id`);
    const key = `${element.kind} ${id}`;
    if (ids.has(key)) {
      throw new TemplateFormatError(where, 'id', `becomes ${id}, which another of its things has`);
    }
    ids.add(key);
    const out: ContentBundleElement = {
      id: id as ResourceLocation,
      kind: element.kind,
      data: mapJson(element.data, put, where, 'data'),
    };
    if (element.notes !== undefined) out.notes = put(element.notes);
    if (element.tags !== undefined) out.tags = element.tags.map(put);
    return out;
  });
  const paths = new Set<string>();
  const assets = bundle.assets.map((asset): ContentBundleAsset => {
    const where = `The file ${asset.namespace}/${asset.path}`;
    const assetNamespace = put(asset.namespace);
    const path = put(asset.path);
    const key = `${assetNamespace}/${path}`;
    if (paths.has(key)) {
      throw new TemplateFormatError(where, '', `becomes ${key}, which another file has`);
    }
    paths.add(key);
    const bytes = isTextAssetPath(asset.path)
      ? encoder.encode(put(textOf(where, asset.bytes)))
      : asset.bytes;
    return { namespace: assetNamespace, path, bytes };
  });
  return { elements, assets };
}
