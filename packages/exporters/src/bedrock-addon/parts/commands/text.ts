/**
 * Java text components to Bedrock's `rawtext` (ADR 0155 D13): a component read as SNBT (JSON is
 * a part of it), each piece of text, selector or score with the style it inherits, the named
 * colours, bold, italic and obfuscated written as Bedrock's `§` codes. Anything Bedrock's text
 * cannot show the same (click and hover actions, translation keys, other colours, underline,
 * strikethrough, fonts) is not carried.
 *
 * Owner: B1309.
 */

import type { Json } from '@msm/plugin-api';
import type { Fail } from './types';

/** A component, or why it is not carried. */
type Read<T> = { ok: true; value: T } | ({ ok: false } & Fail);

/** Reads SNBT (and so JSON) into a JSON value; `undefined` when it is not SNBT MSM reads. */
export function readSnbt(source: string): Json | undefined {
  let at = 0;
  const space = (): void => {
    while (at < source.length && /\s/.test(source[at] as string)) at += 1;
  };
  const quoted = (): string | undefined => {
    const quote = source[at];
    let out = '';
    at += 1;
    while (at < source.length) {
      const char = source[at] as string;
      at += 1;
      if (char === quote) return out;
      if (char !== '\\') {
        out += char;
        continue;
      }
      const next = source[at] as string;
      at += 1;
      if (next === 'u') {
        out += String.fromCharCode(Number.parseInt(source.slice(at, at + 4), 16));
        at += 4;
      } else out += next === 'n' ? '\n' : next === 't' ? '\t' : next;
    }
    return undefined;
  };
  const value = (): Json | undefined => {
    space();
    const char = source[at];
    if (char === '"' || char === "'") return quoted();
    if (char === '{') {
      at += 1;
      const out: Record<string, Json> = {};
      space();
      if (source[at] === '}') {
        at += 1;
        return out;
      }
      for (;;) {
        space();
        const key = source[at] === '"' || source[at] === "'" ? quoted() : word();
        space();
        if (key === undefined || key === '' || source[at] !== ':') return undefined;
        at += 1;
        const item = value();
        if (item === undefined) return undefined;
        out[key] = item;
        space();
        if (source[at] === ',') at += 1;
        else if (source[at] === '}') {
          at += 1;
          return out;
        } else return undefined;
      }
    }
    if (char === '[') {
      at += 1;
      const out: Json[] = [];
      space();
      if (/^[BIL];/.test(source.slice(at, at + 2))) return undefined;
      if (source[at] === ']') {
        at += 1;
        return out;
      }
      for (;;) {
        const item = value();
        if (item === undefined) return undefined;
        out.push(item);
        space();
        if (source[at] === ',') at += 1;
        else if (source[at] === ']') {
          at += 1;
          return out;
        } else return undefined;
      }
    }
    const text = word();
    if (text === '') return undefined;
    if (text === 'true' || text === 'false') return text === 'true';
    const number = /^(-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?)[bslfd]?$/i.exec(text);
    return number ? Number(number[1]) : text;
  };
  const word = (): string => {
    const start = at;
    while (at < source.length && /[\w.+-]/.test(source[at] as string)) at += 1;
    return source.slice(start, at);
  };
  const out = value();
  space();
  return at === source.length ? out : undefined;
}

/** The text colours Bedrock writes with a `§` code, by their Java name. */
const COLOURS: Readonly<Record<string, string>> = {
  black: '0',
  dark_blue: '1',
  dark_green: '2',
  dark_aqua: '3',
  dark_red: '4',
  dark_purple: '5',
  gold: '6',
  gray: '7',
  dark_gray: '8',
  blue: '9',
  green: 'a',
  aqua: 'b',
  red: 'c',
  light_purple: 'd',
  yellow: 'e',
  white: 'f',
};

/** The styles Bedrock shows, with their codes. */
const STYLES: readonly (readonly [string, string])[] = [
  ['obfuscated', 'k'],
  ['bold', 'l'],
  ['italic', 'o'],
];

/** Keys a component may hold that change nothing Bedrock shows. */
const QUIET = new Set(['type', 'extra']);

interface Style {
  colour?: string;
  on: Record<string, boolean>;
}

/** One piece of a component: its Bedrock part and the codes of its style. */
interface Piece {
  part: Json;
  codes: string;
}

const no = (reason: Fail['reason'], words: string): { ok: false } & Fail => ({
  ok: false,
  reason,
  words,
});

/**
 * A component as Bedrock's `rawtext` list. `target` translates a selector or a score holder
 * written inside it.
 */
export function rawtext(
  component: Json,
  target: (java: string, holder: boolean) => Read<string>,
): Read<Json[]> {
  const pieces: Piece[] = [];
  const walk = (node: Json, inherited: Style): Fail | undefined => {
    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
      pieces.push({ part: { text: String(node) }, codes: codesOf(inherited) });
      return undefined;
    }
    if (Array.isArray(node)) {
      if (node.length === 0) return undefined;
      // The first piece is the parent of the rest: they take its style.
      const first = node[0] as Json;
      const base = first !== null && typeof first === 'object' && !Array.isArray(first);
      const style = base ? styleOf(first as Record<string, Json>, inherited) : inherited;
      if ('ok' in style) return style;
      for (const [index, child] of node.entries()) {
        const failed = walk(child, index === 0 ? inherited : style);
        if (failed) return failed;
      }
      return undefined;
    }
    if (node === null) return { reason: 'no-command', words: 'The text is empty.' };
    const style = styleOf(node, inherited);
    if ('ok' in style) return style;
    let part: Json;
    if ('text' in node) part = { text: String(node.text) };
    else if (typeof node.selector === 'string' && !('separator' in node)) {
      const selector = target(node.selector, false);
      if (!selector.ok) return selector;
      part = { selector: selector.value };
    } else if (
      node.score !== null &&
      typeof node.score === 'object' &&
      !Array.isArray(node.score) &&
      typeof node.score.name === 'string' &&
      typeof node.score.objective === 'string' &&
      !('value' in node.score)
    ) {
      const name = target(node.score.name, true);
      if (!name.ok) return name;
      if (!/^[\w.+-]+$/.test(node.score.objective)) {
        return { reason: 'no-command', words: 'Bedrock names this score another way.' };
      }
      part = { score: { name: name.value, objective: node.score.objective } };
    } else if ('translate' in node) {
      return { reason: 'no-command', words: "Bedrock's text cannot use Java's translation keys." };
    } else {
      return { reason: 'no-command', words: "Bedrock's text has no part of this kind." };
    }
    pieces.push({ part, codes: codesOf(style) });
    const extra = node.extra;
    if (extra !== undefined) {
      if (!Array.isArray(extra)) return { reason: 'no-command', words: 'The text is not read.' };
      for (const child of extra) {
        const failed = walk(child, style);
        if (failed) return failed;
      }
    }
    return undefined;
  };
  const failed = walk(component, { on: {} });
  if (failed) return { ok: false, ...failed };
  const out: Json[] = [];
  let current = '';
  for (const { part, codes } of pieces) {
    const prefix = codes === current ? '' : `${current === '' ? '' : '§r'}${codes}`;
    current = codes;
    const last = out[out.length - 1] as { text?: string } | undefined;
    const text = (part as { text?: string }).text;
    if (text !== undefined) {
      if (last?.text !== undefined) last.text += prefix + text;
      else out.push({ text: prefix + text });
      continue;
    }
    if (prefix !== '') {
      if (last?.text !== undefined) last.text += prefix;
      else out.push({ text: prefix });
    }
    out.push(part);
  }
  return { ok: true, value: out };
}

/** The plain words of a component without style, or why it has none. */
export function plainText(component: Json): Read<string> {
  const text = rawtext(component, () =>
    no('formatting', "Bedrock's scoreboard names are plain words."),
  );
  if (!text.ok) return text;
  const words = text.value.map((part) => (part as { text?: string }).text);
  if (words.some((word) => word === undefined || word.includes('§'))) {
    return no('formatting', "Bedrock's scoreboard names are plain words.");
  }
  return { ok: true, value: words.join('') };
}

/** A component's style over the one it inherits, or why Bedrock cannot show it. */
function styleOf(node: Record<string, Json>, inherited: Style): Style | ({ ok: false } & Fail) {
  const style: Style = { ...inherited, on: { ...inherited.on } };
  for (const [key, value] of Object.entries(node)) {
    if (QUIET.has(key) || key === 'text' || key === 'selector' || key === 'score') continue;
    if (key === 'translate' || key === 'with' || key === 'fallback') continue;
    if (key === 'color') {
      if (typeof value === 'string' && value in COLOURS) style.colour = value;
      else return no('formatting', 'Bedrock writes text in its 16 named colours only.');
      continue;
    }
    const flag = STYLES.find(([name]) => name === key);
    if (flag) {
      style.on[key] = value === true || value === 1;
      continue;
    }
    if (key === 'underlined' || key === 'strikethrough') {
      if (value === false || value === 0) continue;
      return no('formatting', "Bedrock's text has no underline or strikethrough.");
    }
    if (key === 'font' || key === 'shadow_color') {
      return no('formatting', "Bedrock's text has no fonts or shadow colours.");
    }
    if (/click|hover|insertion/i.test(key)) {
      return no('no-command', "Bedrock's text has no click or hover actions.");
    }
    return no('no-command', "Bedrock's text has nothing like this.");
  }
  return style;
}

/** The `§` codes of a style: the colour, then obfuscated, bold and italic. */
function codesOf(style: Style): string {
  let codes = style.colour === undefined ? '' : `§${COLOURS[style.colour]}`;
  for (const [name, code] of STYLES) if (style.on[name]) codes += `§${code}`;
  return codes;
}
