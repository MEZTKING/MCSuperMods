/**
 * The schema form's words (ADR 0148 D2): where the view is plain, a field's label is words made
 * from its key, a choice's value is words, and a type is named in words. One function and a
 * short table, not a hand-written label for every field of every kind; inside an open More
 * options and in Every setting the form shows the schema's own keys.
 *
 * @packageDocumentation
 */

import type { SchemaNode } from '@msm/schemas';
import { forbiddenIn } from '../components/ai/ai-words';
import { plainWordsIn } from '../studios/plain-things';
import { resolveNode } from './schema-utils';

/**
 * The schema's common abbreviations and the words the plain view never shows (ADR 0130 D2),
 * each as the words it reads.
 */
const WORDS: Readonly<Record<string, string>> = Object.freeze({
  min: 'minimum',
  max: 'maximum',
  id: 'ID',
  ids: 'IDs',
  nbt: 'NBT',
  rgb: 'RGB',
  argb: 'colour',
  xp: 'experience',
  uv: 'UV',
  pos: 'position',
  hp: 'health',
  fx: 'effects',
  json: 'text',
  element: 'part',
  elements: 'parts',
});

/** A namespaced id or key without its namespace, its `#` and its folders ("set_count"). */
function lastPart(text: string): string {
  const bare = text.startsWith('#') ? text.slice(1) : text;
  const path = bare.includes(':') ? bare.slice(bare.indexOf(':') + 1) : bare;
  const last =
    path
      .split('/')
      .filter((part) => part !== '')
      .pop() ?? path;
  return last.replace(/\.(png|json|ogg|nbt)$/, '');
}

/**
 * The words of a schema key: underscores, dots and camel case become spaces, the table's words
 * stand for its abbreviations, and the first letter is a capital (`min_inclusive` reads "Minimum
 * inclusive", `sends_telemetry_event` "Sends telemetry event"). A namespaced key reads its last
 * part ("minecraft:damage": "Damage").
 */
export function fieldWords(key: string): string {
  const words = lastPart(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_.-]+/)
    .filter((word) => word !== '')
    .map((word) => {
      const lower = word.toLowerCase();
      return WORDS[lower] ?? lower;
    });
  if (words.length === 0) return key;
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A choice's value in words: an id or enum value as {@link fieldWords}, `true` as "Yes". */
export function valueWords(value: string | number | boolean): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (value.trim() === '') return 'None';
  const words = fieldWords(value);
  return value.startsWith('#') ? `${words} (a group)` : words;
}

/** The kind of a (resolved) schema node in words, for the plain variant picker. */
export function plainTypeLabel(node: SchemaNode): string {
  switch (node.kind) {
    case 'string':
      return node.idRegistry === undefined ? 'Text' : 'A name';
    case 'number':
      return 'Number';
    case 'boolean':
      return 'On or off';
    case 'list':
    case 'tuple':
      return 'List';
    case 'enum':
      return 'Choice';
    case 'literal':
      return valueWords(node.value);
    case 'struct': {
      const type = node.fields.find((field) => field.key === 'type' && !field.optional);
      const literal = type === undefined ? undefined : resolveNode(type.type);
      if (literal?.kind === 'literal') return `${valueWords(literal.value)} settings`;
      return 'Settings';
    }
    default:
      return 'Other';
  }
}

/**
 * A field's mcdoc description as the plain view's help line: its first paragraph with each id in
 * words, or `undefined` when there is none or it still holds a word the plain view never shows
 * (a key, a file name or code is left to the tip inside More options).
 */
export function plainHelp(desc: string | undefined): string | undefined {
  const first = desc
    ?.trim()
    .split(/\n\s*\n/)[0]
    ?.replace(/\s+/g, ' ')
    .trim();
  if (first === undefined || first === '') return undefined;
  const words = plainWordsIn(first);
  if (forbiddenIn(words).length > 0 || /[`{}<>]|\b[a-z0-9]+_[a-z0-9_]+\b/.test(words)) {
    return undefined;
  }
  return words.charAt(0).toUpperCase() + words.slice(1);
}
