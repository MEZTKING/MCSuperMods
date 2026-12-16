/**
 * Inline data in a function's commands in 1.21.11's form (B1377b): the SNBT MSM writes inside a
 * command where 1.21.11 reads another shape. Four places, each converted by the JSON converter
 * of its format, so a command says the same as the file would:
 *
 * - an inline predicate (`execute if|unless predicate {…}`): `conditionDown` (`type` to
 *   `condition`, a time check's clock left out, an entity predicate's fixed fields);
 * - an inline item modifier (`item modify … {…}` or `[…]`): `itemModifierDown` (`type` to
 *   `function`);
 * - a block display's block state (`block_state:{…}` in entity data): `blockStateDown` (`id` and
 *   `properties` to `Name` and `Properties`);
 * - an item stack's components (`give <who> <item>[…]`, `item replace … with <item>[…]`, B1377c):
 *   `componentsDown` (a component 1.21.11 lacks left out with its sentence, `attack_animation`
 *   as `swing_animation`, the other shapes). A list the reader cannot read is left as it is when
 *   it names no component 1.21.11 reads differently, and keeps the function out when it does.
 *
 * The SNBT is read by a small reader of what MSM's writers produce (compounds, lists, quoted and
 * plain strings, booleans, numbers); a number with a type letter and a typed array are kept as
 * they were written. A value the reader cannot read (a macro line's `$(name)`, say) is left as it
 * is. A value already in 1.21.11's shape comes back as the same text, and a line without any of
 * the three comes back unchanged.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { isObject, type Notes } from './json';
import { itemModifierDown } from './loot';
import { componentsDown, olderComponent } from './other';
import { conditionDown } from './predicates';
import { blockStateDown } from './worldgen';

/** A value written as it was read (a typed number or array): the marker and the raw text. */
const RAW = '\u0000snbt:';

/** Where an inline value starts, and the converter of its format. */
const PLACES: readonly (readonly [RegExp, (value: Json, notes: Notes) => Json])[] = [
  [/\bpredicate (?=[{[])/g, conditionDown],
  [/\bitem modify (?:entity \S+|block \S+ \S+ \S+) \S+ (?=[{[])/g, itemModifierDown],
  [/\bblock_state:(?=\{)/g, (value) => blockStateDown(value)],
];

/** The end (exclusive) of the compound or list starting at `start`, or -1 when it never closes. */
function endOf(text: string, start: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index] as string;
    if (quote !== null) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '{' || char === '[') depth += 1;
    else if (char === '}' || char === ']') {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return -1;
}

/** Thrown by the reader on text it does not read. */
class Unread extends Error {}

/** Reads the SNBT `text` as JSON, typed numbers and arrays kept as {@link RAW} strings. */
export function readSnbt(text: string): Json {
  const [out, end] = readSnbtAt(text, 0);
  if (text.slice(end).trim() !== '') throw new Unread();
  return out;
}

/**
 * Reads one SNBT value of `text` from `start`: the value, and where the text after it starts.
 * Throws {@link Unread} on text it does not read.
 */
function readSnbtAt(text: string, start: number): readonly [Json, number] {
  let at = start;
  const space = (): void => {
    while (at < text.length && /\s/.test(text[at] as string)) at += 1;
  };
  const expect = (char: string): void => {
    space();
    if (text[at] !== char) throw new Unread();
    at += 1;
  };
  const quoted = (): string => {
    const quote = text[at] as string;
    let out = '';
    at += 1;
    while (at < text.length && text[at] !== quote) {
      if (text[at] === '\\') at += 1;
      out += text[at] ?? '';
      at += 1;
    }
    if (text[at] !== quote) throw new Unread();
    at += 1;
    return out;
  };
  const word = (): string => {
    const match = /^[A-Za-z0-9_\-.+]+/.exec(text.slice(at));
    if (match === null) throw new Unread();
    at += match[0].length;
    return match[0];
  };
  const value = (): Json => {
    space();
    const char = text[at];
    if (char === '{') {
      at += 1;
      const out: JsonObject = {};
      space();
      if (text[at] === '}') {
        at += 1;
        return out;
      }
      for (;;) {
        space();
        const key = text[at] === '"' || text[at] === "'" ? quoted() : word();
        expect(':');
        out[key] = value();
        space();
        if (text[at] === ',') at += 1;
        else if (text[at] === '}') {
          at += 1;
          return out;
        } else throw new Unread();
      }
    }
    if (char === '[') {
      if (/^\[[BIL];/.test(text.slice(at))) {
        const end = endOf(text, at);
        if (end === -1) throw new Unread();
        const raw = text.slice(at, end);
        at = end;
        return `${RAW}${raw}`;
      }
      at += 1;
      const out: Json[] = [];
      space();
      if (text[at] === ']') {
        at += 1;
        return out;
      }
      for (;;) {
        out.push(value());
        space();
        if (text[at] === ',') at += 1;
        else if (text[at] === ']') {
          at += 1;
          return out;
        } else throw new Unread();
      }
    }
    if (char === '"' || char === "'") return quoted();
    const plain = word();
    if (plain === 'true') return true;
    if (plain === 'false') return false;
    if (/^-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(plain)) return Number(plain);
    if (/^-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?[bslfd]$/i.test(plain)) return `${RAW}${plain}`;
    return plain;
  };
  const out = value();
  return [out, at];
}

const PLAIN_KEY = /^[A-Za-z0-9_\-.+]+$/;

/** `value` as SNBT, as MSM's writers write it; {@link RAW} strings as they were read. */
export function writeSnbt(value: Json): string {
  if (value === null) return '{}';
  if (typeof value === 'string')
    return value.startsWith(RAW) ? value.slice(RAW.length) : JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[${value.map(writeSnbt).join(',')}]`;
  return `{${Object.entries(value)
    .map(([key, entry]) => `${PLAIN_KEY.test(key) ? key : JSON.stringify(key)}:${writeSnbt(entry)}`)
    .join(',')}}`;
}

/** Whether two JSON values are equal, key order aside. */
function same(a: Json, b: Json): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => same(item, b[index] as Json))
    );
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && same(a[key] as Json, b[key] as Json))
  );
}

/** An item id as a command writes it, with or without its namespace. */
const ITEM_ID = '(?:[a-z0-9_.-]+:)?[a-z0-9_./-]+';

/**
 * Where a command gives an item stack with its components (`<item>[…]`): `give <who> <item>[…]`
 * and `item replace … with <item>[…]`. Each match ends where the component list starts.
 */
const STACK_PLACES: readonly RegExp[] = [
  new RegExp(`\\bgive (?:@[a-z](?:\\[[^\\]]*\\])?|[^\\s@[]\\S*) ${ITEM_ID}(?=\\[)`, 'g'),
  new RegExp(`\\bitem replace (?:entity|block) [^\\n]*? with ${ITEM_ID}(?=\\[)`, 'g'),
];

/** A component removed from a stack (`!name`), as its entry in a component map. */
const REMOVED: Json = {};

/**
 * The component list of an item stack in a command (`[name=value,!name,…]`) from `start` (its
 * `[`): each entry's name with its value ({@link REMOVED} for a removal, the name then starting
 * with `!`), and where the text after the list starts. Throws {@link Unread} on text it does not
 * read.
 */
function readComponents(text: string, start: number): readonly [[string, Json][], number] {
  const entries: [string, Json][] = [];
  let at = start + 1;
  const space = (): void => {
    while (at < text.length && /\s/.test(text[at] as string)) at += 1;
  };
  space();
  if (text[at] === ']') return [entries, at + 1];
  for (;;) {
    space();
    const name = /^!?[a-z0-9_.:/-]+/.exec(text.slice(at))?.[0];
    if (name === undefined) throw new Unread();
    at += name.length;
    space();
    if (name.startsWith('!')) entries.push([name, REMOVED]);
    else {
      if (text[at] !== '=') throw new Unread();
      const [value, end] = readSnbtAt(text, at + 1);
      entries.push([name, value]);
      at = end;
    }
    space();
    if (text[at] === ',') at += 1;
    else if (text[at] === ']') return [entries, at + 1];
    else throw new Unread();
  }
}

/** A component list as a command writes it. */
function writeComponents(map: JsonObject): string {
  return `[${Object.entries(map)
    .map(([name, value]) => (name.startsWith('!') ? name : `${name}=${writeSnbt(value)}`))
    .join(',')}]`;
}

/**
 * The component list `text` (from its `[` to its `]`) that the reader cannot read (a macro's
 * `$(name)`, say): as it is when it names no component 1.21.11 reads differently; refused, so the
 * function does not come, when it names one (MSM cannot rewrite what it cannot read).
 */
function unreadComponents(text: string, notes: Notes): void {
  for (const match of text.matchAll(/(?:^\[|,)\s*!?([a-z0-9_.:/-]+)/g)) {
    const name = match[1] as string;
    const older = olderComponent(name);
    if (older.is === 'new') notes.refuse(older.words);
    if (older.is === 'changed') {
      notes.refuse(`The item component "${name}" written in a way MSM cannot rewrite`);
    }
  }
}

/** One command line's item stacks with their components in 1.21.11's form. */
function stacksDown(line: string, notes: Notes): string {
  let out = line;
  for (const place of STACK_PLACES) {
    let from = 0;
    for (;;) {
      place.lastIndex = from;
      const match = place.exec(out);
      if (match === null) break;
      const start = match.index + match[0].length;
      let next: string;
      let end: number;
      try {
        const [entries, after] = readComponents(out, start);
        end = after;
        const read: JsonObject = Object.fromEntries(entries);
        const converted = componentsDown(structuredClone(read), notes);
        next =
          isObject(converted) && !same(read, converted)
            ? writeComponents(converted)
            : out.slice(start, end);
      } catch (error) {
        if (!(error instanceof Unread)) throw error;
        end = endOf(out, start);
        if (end === -1) break;
        next = out.slice(start, end);
        unreadComponents(next, notes);
      }
      out = out.slice(0, start) + next + out.slice(end);
      from = start + next.length;
    }
  }
  return out;
}

/** One command line with its inline data in 1.21.11's form. */
function lineDown(line: string, notes: Notes): string {
  let out = stacksDown(line, notes);
  for (const [place, convert] of PLACES) {
    let from = 0;
    for (;;) {
      place.lastIndex = from;
      const match = place.exec(out);
      if (match === null) break;
      const start = match.index + match[0].length;
      const end = endOf(out, start);
      if (end === -1) break;
      const text = out.slice(start, end);
      let next = text;
      try {
        const read = readSnbt(text);
        const converted = convert(structuredClone(read), notes);
        if (!same(read, converted)) next = writeSnbt(converted);
      } catch (error) {
        if (!(error instanceof Unread)) throw error;
      }
      out = out.slice(0, start) + next + out.slice(end);
      from = start + next.length;
    }
  }
  return out;
}

/**
 * A function's text in 1.21.11's form: each command line's inline predicates, item modifiers and
 * block display states converted; comments, blank lines and every other line as they are. What a
 * converter drops is noted in `notes`; what it refuses throws, so the function does not come.
 *
 * @param text - The function's text.
 * @param notes - Where the conversion notes what it leaves out.
 * @returns The text in 1.21.11's form; `text` itself when nothing changed.
 */
export function mcfunctionDown(text: string, notes: Notes): string {
  const lines = text.split('\n');
  let changed = false;
  const out = lines.map((line) => {
    if (line.trimStart().startsWith('#')) return line;
    const next = lineDown(line, notes);
    if (next !== line) changed = true;
    return next;
  });
  return changed ? out.join('\n') : text;
}
