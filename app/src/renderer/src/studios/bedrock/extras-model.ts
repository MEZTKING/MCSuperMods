/**
 * What the **Bedrock only** section and the Bedrock extras Studio know (ADR 0160 D4, B1438):
 * which Bedrock files a block, an item or a mob has, the `msm:bedrock_extras` element that adds
 * to one of them, the components inside its `merge` and the words for a component's value shape.
 * Pure: no React, no window.
 *
 * An extras element's `merge` is the part of the Bedrock file it changes, laid out as the file is
 * (`{ "minecraft:block": { "components": { "minecraft:map_color": "#ff0000" } } }`), so the
 * assembler merges it object by object (`@msm/exporters` `bedrock-addon/extras.ts`).
 *
 * @packageDocumentation
 */

import type { Element, Json, JsonObject, Project, ResourceLocation } from '@msm/core';
import type {
  BedrockComponentFacts,
  BedrockComponentShape,
  BedrockComponentValueShape,
} from '@msm/plugin-api';

/** The kind of Bedrock extras. */
export const EXTRAS_KIND = 'msm:bedrock_extras';
/** The kind of a Bedrock file of your own. */
export const FILE_KIND = 'msm:bedrock_file';

/** Which of an element's Bedrock files extras go into. */
export type ExtrasFile = 'block' | 'item' | 'entity' | 'spawn_rules' | 'client_entity';

/** The Bedrock files of each kind that has them, the first its main file. */
export const FILES_OF_KIND: Readonly<Record<string, readonly ExtrasFile[]>> = {
  'msm:block': ['block'],
  'msm:item': ['item'],
  'msm:entity': ['entity', 'spawn_rules', 'client_entity'],
};

/** The kind whose Bedrock file each file type is. */
export const KIND_OF_FILE: Readonly<Record<ExtrasFile, string>> = {
  block: 'msm:block',
  item: 'msm:item',
  entity: 'msm:entity',
  spawn_rules: 'msm:entity',
  client_entity: 'msm:entity',
};

/** Each file type in words. */
export const FILE_WORDS: Readonly<Record<ExtrasFile, string>> = {
  block: 'Block file',
  item: 'Item file',
  entity: 'Mob file',
  spawn_rules: 'Spawn rules',
  client_entity: 'Look on Bedrock',
};

/** The document key of each file type's body. */
export const ROOT_OF_FILE: Readonly<Record<ExtrasFile, string>> = {
  block: 'minecraft:block',
  item: 'minecraft:item',
  entity: 'minecraft:entity',
  spawn_rules: 'minecraft:spawn_rules',
  client_entity: 'minecraft:client_entity',
};

/** The facts' list of components for each file type that has one. */
export const COMPONENT_LIST: Readonly<Partial<Record<ExtrasFile, keyof BedrockComponentFacts>>> = {
  block: 'blocks',
  item: 'items',
  entity: 'entities',
};

const PREFIX = 'minecraft:';

/** Whether `value` is a JSON object. */
export const isObject = (value: Json | undefined): value is JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const text = (value: Json | undefined): string => (typeof value === 'string' ? value : '');

/** Whether a string names a file type. */
export function isExtrasFile(value: string): value is ExtrasFile {
  return Object.hasOwn(KIND_OF_FILE, value);
}

/** The Bedrock extras that add to `file` of the thing `id`, or `undefined`. */
export function findExtras(project: Project, id: string, file: ExtrasFile): Element | undefined {
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== EXTRAS_KIND || !isObject(element.data)) continue;
      if (text(element.data.for) === id && text(element.data.file) === file) return element;
    }
  }
  return undefined;
}

/** Every file type of `kind` that has Bedrock extras for the thing `id`. */
export function filesWithExtras(project: Project, id: string, kind: string): ExtrasFile[] {
  return (FILES_OF_KIND[kind] ?? []).filter((file) => findExtras(project, id, file) !== undefined);
}

/**
 * The block, item or mob an extras element adds to, or `undefined` when the mod has none by its
 * name and file.
 */
export function extrasSubject(project: Project, extras: Element): Element | undefined {
  if (!isObject(extras.data)) return undefined;
  const id = text(extras.data.for);
  const file = text(extras.data.file);
  if (id === '' || !isExtrasFile(file)) return undefined;
  const kind = KIND_OF_FILE[file];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.id === id && element.kind === kind) return element;
    }
  }
  return undefined;
}

/**
 * A free id for new extras of `file` for the thing `id`: the id with `_bedrock` (and the file's
 * name for a mob's other files), a number after it when taken. It is never another element's id,
 * so the thing's id stays its own and a rename rewrites its function lines as before (ADR 0156 D5).
 */
export function freeExtrasId(project: Project, id: string, file: ExtrasFile): ResourceLocation {
  const taken = new Set<string>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) taken.add(element.id);
  }
  const main = FILES_OF_KIND[KIND_OF_FILE[file]]?.[0] === file;
  const base = main ? `${id}_bedrock` : `${id}_bedrock_${file}`;
  if (!taken.has(base)) return base as ResourceLocation;
  for (let n = 2; ; n++) {
    const next = `${base}_${n}`;
    if (!taken.has(next)) return next as ResourceLocation;
  }
}

/** The data of new extras of `file` for the thing `id`, holding `merge`. */
export function newExtrasData(id: string, file: ExtrasFile, merge: JsonObject): JsonObject {
  return { file, for: id, merge };
}

/** An extras element's merge, `{}` when it holds none. */
export function mergeOf(extras: Element | undefined): JsonObject {
  return extras !== undefined && isObject(extras.data) && isObject(extras.data.merge)
    ? extras.data.merge
    : {};
}

/** The components a merge adds to the file's body, by their names as written. */
export function componentsOf(merge: JsonObject, file: ExtrasFile): JsonObject {
  const body = merge[ROOT_OF_FILE[file]];
  return isObject(body) && isObject(body.components) ? body.components : {};
}

/** A sorted copy of an object, keys in order (the project's files keep keys sorted). */
function sorted(object: JsonObject): JsonObject {
  const out: JsonObject = {};
  for (const key of Object.keys(object).sort()) out[key] = object[key] as Json;
  return out;
}

/**
 * The merge with the component `key` set to `value` (`undefined` takes it out). Empty
 * `components` and body objects left behind are taken out too.
 */
export function withComponent(
  merge: JsonObject,
  file: ExtrasFile,
  key: string,
  value: Json | undefined,
): JsonObject {
  const root = ROOT_OF_FILE[file];
  const body: JsonObject = isObject(merge[root]) ? { ...(merge[root] as JsonObject) } : {};
  const components: JsonObject = isObject(body.components) ? { ...body.components } : {};
  if (value === undefined) delete components[key];
  else components[key] = value;
  if (Object.keys(components).length === 0) delete body.components;
  else body.components = sorted(components);
  const next: JsonObject = { ...merge };
  if (Object.keys(body).length === 0) delete next[root];
  else next[root] = sorted(body);
  return sorted(next);
}

/** A component's name as the file writes it: `minecraft:` before a bare name. */
export function componentKey(name: string): string {
  const trimmed = name.trim();
  return trimmed.includes(':') ? trimmed : `${PREFIX}${trimmed}`;
}

/** A component's name without `minecraft:`, as the facts list it. */
export function bareName(key: string): string {
  return key.startsWith(PREFIX) ? key.slice(PREFIX.length) : key;
}

/** The component names the facts list for a file type, sorted; none for a file without a list. */
export function componentNames(
  facts: BedrockComponentFacts | undefined,
  file: ExtrasFile,
): readonly string[] {
  const list = COMPONENT_LIST[file];
  if (facts === undefined || list === undefined) return [];
  const names = list === 'entities' ? facts.entities : Object.keys(facts[list]);
  return [...names].sort();
}

/** The shape the facts give a component of a file type: `null` for a name they list without one,
 * `undefined` for a name they do not list. */
export function componentShape(
  facts: BedrockComponentFacts | undefined,
  file: ExtrasFile,
  key: string,
): BedrockComponentShape | null | undefined {
  const list = COMPONENT_LIST[file];
  if (facts === undefined || list === undefined) return null;
  const name = bareName(key);
  if (list === 'entities') return facts.entities.includes(name) ? null : undefined;
  const shapes = facts[list];
  return Object.hasOwn(shapes, name) ? (shapes[name] as BedrockComponentShape) : undefined;
}

/** A value to start a new component with, from its shape. */
export function startValue(shape: BedrockComponentValueShape | null | undefined): Json {
  if (shape === null || shape === undefined) return {};
  const kinds = shape.kinds;
  if (kinds.includes('object')) return {};
  if (shape.values !== undefined && shape.values.length > 0) return shape.values[0] as string;
  if (kinds.includes('boolean')) return true;
  if (kinds.some((kind) => kind === 'int' || kind === 'float' || kind === 'number')) return 0;
  if (kinds.some((kind) => kind === 'array' || kind.endsWith('Array'))) return [];
  if (kinds.some((kind) => kind.toLowerCase().includes('string'))) return '';
  return {};
}

/** The kinds of value in words. */
const KIND_WORDS: Readonly<Record<string, string>> = {
  boolean: 'true or false',
  int: 'a whole number',
  float: 'a number',
  number: 'a number',
  string: 'text',
  stringEnum: 'one of a few words',
  object: 'a set of fields',
  array: 'a list',
};

/** A value's shape in words, for the line under a component. */
export function shapeWords(shape: BedrockComponentShape | null | undefined): string {
  if (shape === undefined) {
    return "Bedrock's list of components does not name it, so it goes as you wrote it.";
  }
  if (shape === null) return 'Bedrock names it; write its value as Bedrock reads it.';
  const kinds = shape.kinds.map((kind) => KIND_WORDS[kind] ?? kind);
  let words = `It takes ${[...new Set(kinds)].join(' or ')}`;
  if (shape.values !== undefined && shape.values.length > 0) {
    words += `: ${shape.values.join(', ')}`;
  }
  const fields = shape.fields === undefined ? [] : Object.keys(shape.fields).sort();
  if (fields.length > 0) words += `. Its fields: ${fields.join(', ')}`;
  return `${words}.`;
}

/** JSON in the project's way: two spaces, keys as given. */
export function jsonText(value: Json): string {
  return JSON.stringify(value, null, 2);
}

/** `text` read as JSON, or `undefined` when it is not. */
export function readJson(source: string): Json | undefined {
  try {
    return JSON.parse(source) as Json;
  } catch {
    return undefined;
  }
}
