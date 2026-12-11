/**
 * The argument rewrites the command table's rows name (ADR 0155 D13 and A10): each reads one
 * Java argument from a line's words and writes Bedrock's, or says why it cannot. Blocks with
 * their states go through the measured block tables, items, mobs, effects and enchantments
 * through the assembler's resolver, target selectors by the arguments Bedrock's have, text to
 * `rawtext`, times to ticks. Item and block arguments with components or NBT, and selectors
 * with an argument Bedrock lacks, are not carried.
 *
 * Owner: B1309.
 */

import { bedrockRef } from '@msm/plugin-api';
import { plainText, rawtext, readSnbt } from './text';
import type { CommandContext, Fail, Token } from './types';

/** A rewritten argument: the words to write and where the line goes on. */
export interface Rewritten {
  text: string;
  next: number;
  /** An item's data value; a block's states (`["key"=value]`, or nothing). */
  data?: number;
  states?: string;
  /** The data value `/clear` takes: the item's own, or -1 (any) when its name has no others. */
  clearData?: number;
}

/** What a rewrite reads. */
export interface Reader {
  tokens: readonly Token[];
  at: number;
  line: string;
  context: CommandContext;
  /** Translates the rest of the line as a command (for `/execute run`). */
  command(at: number): { text: string } | Fail;
}

type Rewrite = (read: Reader) => Rewritten | Fail;

const MINECRAFT = 'minecraft:';
const NUMBER = /^-?(?:\d+\.?\d*|\.\d+)$/;
const COORDINATE = /^(?:[~^](?:-?(?:\d+\.?\d*|\.\d+))?|-?(?:\d+\.?\d*|\.\d+))$/;
const WORD = /^[\w.+-]+$/;

/** A failure. */
export function fail(reason: Fail['reason'], words: string): Fail {
  return { reason, words };
}

/** Whether a rewrite answered. */
export function isFail(value: object): value is Fail {
  return 'reason' in value;
}

/** A namespaced Java id. */
export function javaId(text: string): string {
  return text.includes(':') ? text : `${MINECRAFT}${text}`;
}

/** A Bedrock name as commands write it: Minecraft's own without the namespace. */
function bare(name: string): string {
  return name.startsWith(MINECRAFT) ? name.slice(MINECRAFT.length) : name;
}

/** A failure for a value Bedrock reads another way (a Java line seldom has one). */
const OTHER = 'Bedrock reads this another way.';

/** A line Bedrock has no form of. */
const no = (words: string = OTHER): Fail => fail('no-command', words);

/** A rewrite of one word that matches `pattern`, written as `map` gives it. */
function one(
  pattern: RegExp,
  map: (text: string) => string | undefined = (text) => text,
  why?: string,
): Rewrite {
  return ({ tokens, at }) => {
    const text = tokens[at]?.text ?? '';
    const out = pattern.test(text) ? map(text) : undefined;
    return out === undefined ? no(why) : { text: out, next: at + 1 };
  };
}

/** A rewrite of `count` coordinates. */
function coordinates(count: number): Rewrite {
  return ({ tokens, at }) => {
    const words = tokens.slice(at, at + count).map((token) => token.text);
    const local = words.filter((word) => word.startsWith('^')).length;
    if (
      words.length < count ||
      !words.every((word) => COORDINATE.test(word)) ||
      (local !== 0 && local !== count)
    ) {
      return no();
    }
    return { text: words.join(' '), next: at + count };
  };
}

/** Java's minimum and maximum of a range (`1..5`, `..5`, `1..`, `3`). */
function range(text: string): [string | undefined, string | undefined] | undefined {
  const match = /^(-?(?:\d+(?:\.\d+)?|\.\d+))?(\.\.)?(-?(?:\d+(?:\.\d+)?|\.\d+))?$/.exec(text);
  if (match === null || text === '' || text === '..') return undefined;
  return match[2] === undefined ? [match[1], match[1]] : [match[1], match[3]];
}

/** Splits at commas outside brackets and quotes. */
function splitTop(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i] as string;
    if (quote !== '') {
      if (char === '\\') i += 1;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if ('[{('.includes(char)) depth += 1;
    else if (']})'.includes(char)) depth -= 1;
    else if (char === ',' && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out.map((part) => part.trim()).filter((part) => part !== '');
}

/** Java selector arguments whose range becomes Bedrock's minimum and maximum. */
const RANGES: Readonly<Record<string, readonly [string, string]>> = {
  distance: ['rm', 'r'],
  level: ['lm', 'l'],
  x_rotation: ['rxm', 'rx'],
  y_rotation: ['rym', 'ry'],
};

/** The selector arguments a row above reads, when their value is not one Bedrock takes. */
const KNOWN = new Set('x y z dx dy dz limit type tag name gamemode'.split(' '));

/**
 * A target: a player's name, or a selector with the arguments Bedrock's selectors have.
 * `holder` also takes `*` and any score holder's name (quoted when it is not a plain word).
 */
export function target(text: string, holder: boolean, context: CommandContext): Fail | string {
  if (holder && text === '*') return text;
  const selector = /^@([aeprs])(?:\[(.*)\])?$/s.exec(text);
  if (selector === null) {
    if (/^\w{1,16}$/.test(text)) return text;
    if (holder && !text.startsWith('@') && !/[\s"]/.test(text)) return JSON.stringify(text);
    return no(`Bedrock's commands have no target like ${text}.`);
  }
  const out: string[] = [];
  let limit: number | undefined;
  let sort = 'arbitrary';
  for (const argument of splitTop(selector[2] ?? '')) {
    const equals = argument.indexOf('=');
    const key = argument.slice(0, equals).trim();
    let value = argument.slice(equals + 1).trim();
    const not = value.startsWith('!');
    if (equals < 0) return no();
    const bounds = RANGES[key];
    if (bounds !== undefined) {
      const span = range(value);
      if (span === undefined) return no();
      if (span[0] !== undefined) out.push(`${bounds[0]}=${span[0]}`);
      if (span[1] !== undefined) out.push(`${bounds[1]}=${span[1]}`);
    } else if (['x', 'y', 'z', 'dx', 'dy', 'dz'].includes(key) && NUMBER.test(value)) {
      out.push(`${key}=${value}`);
    } else if (key === 'limit' && /^\d+$/.test(value)) limit = Number(value);
    else if (key === 'sort') sort = value;
    else if (key === 'type') {
      if (not) value = value.slice(1);
      if (value.startsWith('#')) return no("Bedrock's selectors take no mob tags.");
      const answer = context.resolve(bedrockRef('entity', javaId(value)));
      if (!answer.ok) return fail(answer.reason, answer.words);
      out.push(`type=${not ? '!' : ''}${String(answer.value)}`);
    } else if (key === 'tag' && WORD.test(not ? value.slice(1) : value)) {
      out.push(`tag=${value}`);
    } else if (key === 'name' && value !== '' && value !== '!') out.push(`name=${value}`);
    else if (key === 'gamemode' && /^!?(adventure|creative|spectator|survival)$/.test(value)) {
      out.push(`m=${value}`);
    } else if (key === 'scores' && /^\{(\s*\w+\s*=\s*[-\d.]+\s*,?)*\}$/.test(value)) {
      out.push(`scores=${value.replace(/\s/g, '')}`);
    } else if (key === 'scores') {
      return no("Bedrock's selectors read only scores with plain names.");
    } else return no(KNOWN.has(key) ? OTHER : `Bedrock's target selectors have no ${key}.`);
  }
  let base = selector[1] as string;
  if (limit !== undefined && sort === 'random') {
    // Bedrock's `@r` picks players at random, or mobs of the one type it is given.
    if (base !== 'a' && base !== 'r' && !out.some((one) => /^type=[^!]/.test(one))) {
      return no('Bedrock picks at random only players or mobs of one type.');
    }
    base = 'r';
    out.push(`c=${limit}`);
  } else if (limit !== undefined) {
    if (sort !== 'arbitrary' && sort !== 'nearest' && sort !== 'furthest') {
      return no('Bedrock sorts targets by distance only.');
    }
    out.push(`c=${sort === 'furthest' ? -limit : limit}`);
  } else if (sort !== 'arbitrary') {
    return no('Bedrock sorts targets only when it takes a number of them.');
  }
  return `@${base}${out.length === 0 ? '' : `[${out.join(',')}]`}`;
}

/** A selector or score holder rewrite. */
function targets(holder: boolean): Rewrite {
  return ({ tokens, at, context }) => {
    const out = target(tokens[at]?.text ?? '', holder, context);
    return typeof out === 'string' ? { text: out, next: at + 1 } : out;
  };
}

/** A Java item argument split into its id; components and NBT are refused. */
function itemId(text: string, predicate: boolean): string | Fail {
  if (predicate && (text === '*' || text.startsWith('#'))) {
    return no("Bedrock's commands take no item tags or wildcards.");
  }
  if (!/^[\w.:/-]+$/.test(text)) {
    return no("Bedrock's commands take no item components or NBT data.");
  }
  return javaId(text);
}

/** Bedrock item names that several Java items share by their data value. */
const variants = new WeakMap<object, Set<string>>();

function item(predicate: boolean): Rewrite {
  return ({ tokens, at, context }) => {
    const id = itemId(tokens[at]?.text ?? '', predicate);
    if (typeof id !== 'string') return id;
    const name = context.resolve(bedrockRef('item', id, 'name_with_data'));
    if (!name.ok) return fail(name.reason, name.words);
    const data = context.resolve(bedrockRef('item', id, 'data'));
    if (!data.ok) return fail(data.reason, data.words);
    let shared = variants.get(context.itemTables);
    if (shared === undefined) {
      shared = new Set();
      for (const one of Object.values(context.itemTables.toBedrock)) {
        if (one.data !== 0) shared.add(one.name);
      }
      variants.set(context.itemTables, shared);
    }
    const value = Number(data.value);
    return {
      text: bare(String(name.value)),
      next: at + 1,
      data: value,
      clearData: shared.has(String(name.value)) ? value : -1,
    };
  };
}

/** Writes a Bedrock block state's states as commands take them. */
function statesText(states: readonly (readonly [string, string, number | string])[]): string {
  if (states.length === 0) return '';
  const parts = states.map(([key, type, value]) => {
    const written =
      type === 'string'
        ? JSON.stringify(String(value))
        : type === 'byte'
          ? `${value === 1}`
          : value;
    return `${JSON.stringify(key)}=${written}`;
  });
  return `[${parts.join(',')}]`;
}

/**
 * A block to place. Minecraft's own: the measured state of the block with the properties
 * written (those left out at their default, as Java fills them), its states written out; the
 * project's own: its Bedrock identifier, through the resolver.
 */
const block: Rewrite = ({ tokens, at, context }) => {
  const text = tokens[at]?.text ?? '';
  const match = /^([\w.:/-]+)(?:\[([^\]]*)\])?$/.exec(text);
  if (match === null) return no("Bedrock's commands take no block NBT data.");
  const id = javaId(match[1] as string);
  const props = splitTop(match[2] ?? '').map((prop) => prop.replace(/\s/g, ''));
  if (!id.startsWith(MINECRAFT)) {
    if (props.length > 0) {
      return fail('block-state', `Bedrock is not given the states of ${id} written here.`);
    }
    const answer = context.resolve(bedrockRef('block_state', id));
    return answer.ok
      ? { text: String(answer.value), next: at + 1, states: '' }
      : fail(answer.reason, answer.words);
  }
  const late = context.facts.notInPairedVersion;
  if (late.blocks.includes(id)) {
    return fail(
      'not-in-paired-version',
      `Bedrock ${late.version ?? ''} has no block called ${id}.`,
    );
  }
  const table = context.blockTables.toBedrock;
  // The measured tables name a state by the properties not at their default.
  const set = props.filter((prop) => table[`${id}[${prop}]`] !== undefined).sort();
  const state = table[set.length === 0 ? id : `${id}[${set.join(',')}]`];
  if (state === undefined || (state.name === 'minecraft:air' && id !== 'minecraft:air')) {
    return fail('missing-name', `Bedrock has no block called ${text}.`);
  }
  if (state.layer2 !== undefined) {
    return fail('block-state', 'Bedrock places this block without the water it holds.');
  }
  return { text: bare(state.name), next: at + 1, states: statesText(state.states) };
};

/** A block a command tests for: any state of a block with one Bedrock name. */
const blockPredicate: Rewrite = ({ tokens, at, context }) => {
  const text = tokens[at]?.text ?? '';
  if (text.startsWith('#')) return no("Bedrock's commands take no block tags.");
  if (!/^[\w.:/-]+$/.test(text)) {
    return fail('block-state', 'Bedrock tests whole blocks here, not their states or NBT data.');
  }
  const answer = context.resolve(bedrockRef('block_state', javaId(text)));
  return answer.ok
    ? { text: bare(String(answer.value)), next: at + 1 }
    : fail(answer.reason, answer.words);
};

/** A vanilla or project name through the resolver: mobs, effects, enchantments. */
function named(kind: 'entity' | 'effect' | 'enchantment', strip: boolean): Rewrite {
  return ({ tokens, at, context }) => {
    const text = tokens[at]?.text ?? '';
    if (!/^[\w.:/-]+$/.test(text)) return no();
    const answer = context.resolve(bedrockRef(kind, javaId(text)));
    if (!answer.ok) return fail(answer.reason, answer.words);
    const name = String(answer.value);
    return { text: strip ? bare(name) : name, next: at + 1 };
  };
}

/** Java's time (`20`, `20t`, `1s`, `1d`) in ticks. */
function ticks(text: string): number | undefined {
  const match = /^(\d+(?:\.\d+)?)([tsd]?)$/.exec(text);
  if (match === null) return undefined;
  const value = Number(match[1]) * ({ '': 1, t: 1, s: 20, d: 24000 }[match[2] as string] ?? 1);
  return Number.isInteger(value) ? value : undefined;
}

/** A text component as `rawtext`. */
const text: Rewrite = ({ tokens, at, context }) => {
  const component = readSnbt(tokens[at]?.text ?? '');
  if (component === undefined) return no('The text is not read.');
  const out = rawtext(component, (java, holder) => {
    // A score's holder in `rawtext` is a JSON string: a name goes as written.
    if (holder && !java.startsWith('@') && !/\s/.test(java)) return { ok: true, value: java };
    const value = target(java, holder, context);
    return typeof value === 'string' ? { ok: true, value } : { ok: false, ...value };
  });
  return out.ok
    ? { text: JSON.stringify({ rawtext: out.value }), next: at + 1 }
    : fail(out.reason, out.words);
};

/** The rest of the line as a chat message, its selectors rewritten. */
const message: Rewrite = ({ tokens, at, line, context }) => {
  const start = tokens[at]?.start ?? line.length;
  let failed: Fail | undefined;
  const out = line.slice(start).replace(/@[aenprs](?:\[[^\]]*\])?/g, (selector) => {
    const value = target(selector, false, context);
    if (typeof value === 'string') return value;
    failed ??= value;
    return selector;
  });
  return failed ?? { text: out, next: tokens.length };
};

/** A function by its Java id, to its Bedrock path; noted as a call. */
const functionPath: Rewrite = ({ tokens, at, context }) => {
  const text = tokens[at]?.text ?? '';
  if (text.startsWith('#')) return fail('no-twin', 'Bedrock has no function tags.');
  if (!/^[\w.:/-]+$/.test(text)) return no();
  const id = javaId(text);
  context.calls.push(id);
  return { text: id.replace(':', '/'), next: at + 1 };
};

/**
 * A sound event by its Java id, to the name the add-on's sounds part writes it under
 * (`bedrockSoundEvent`, through the resolver): the project's own sounds that go; Minecraft's
 * are not checked yet.
 */
const sound: Rewrite = ({ tokens, at, context }) => {
  const text = tokens[at]?.text ?? '';
  if (!/^[\w.:/-]+$/.test(text)) return no();
  const answer = context.resolve(bedrockRef('sound', javaId(text)));
  return answer.ok
    ? { text: String(answer.value), next: at + 1 }
    : fail(answer.reason, answer.words);
};

/** Java's dimensions to Bedrock's names; the project's own have none. */
const DIMENSIONS: Readonly<Record<string, string>> = {
  'minecraft:overworld': 'overworld',
  'minecraft:the_end': 'the_end',
  'minecraft:the_nether': 'nether',
};

/** The rewrites by the names the command table's rows use. */
export const REWRITES: Readonly<Record<string, Rewrite>> = {
  anchor: one(/^(eyes|feet)$/),
  block,
  block_predicate: blockPredicate,
  bool: one(/^(true|false)$/),
  command: ({ at, tokens, command }) => {
    const out = command(at);
    return 'text' in out ? { text: out.text, next: tokens.length } : out;
  },
  count: one(/^\d+$/),
  criterion: one(
    /^dummy$/,
    undefined,
    'Bedrock counts scores only when commands set them (dummy).',
  ),
  dimension: one(
    /^[\w.:/-]+$/,
    (text) => DIMENSIONS[javaId(text)],
    'Bedrock has no such dimension.',
  ),
  display_slot: one(
    /^(list|sidebar|below_name)$/,
    (text) => text.replace('_', ''),
    'Bedrock has no such display slot.',
  ),
  duration: one(/^\d/, (text) => {
    const value = ticks(text);
    return value === undefined ? undefined : `${value}t`;
  }),
  effect: named('effect', true),
  enchantment: named('enchantment', true),
  entity_type: named('entity', false),
  float: one(NUMBER),
  function: functionPath,
  game_mode: one(/^(adventure|creative|spectator|survival)$/),
  holder: targets(true),
  int: one(/^-?\d+$/),
  item: item(false),
  item_predicate: item(true),
  message,
  no: one(/^false$/, () => '', 'Bedrock has no teams to keep together.'),
  objective: one(WORD, (name) => (/^\w+$/.test(name) ? name : JSON.stringify(name))),
  operation: one(/^(%=|\*=|\+=|-=|\/=|<|=|>|><)$/),
  plain_text: ({ tokens, at }) => {
    const component = readSnbt(tokens[at]?.text ?? '');
    const out = component === undefined ? undefined : plainText(component);
    if (out === undefined) return no('The text is not read.');
    return out.ok ? { text: JSON.stringify(out.value), next: at + 1 } : fail(out.reason, out.words);
  },
  pos: coordinates(3),
  range: one(/^(-?\d+(\.\.(-?\d+)?)?|\.\.-?\d+)$/),
  rotation: coordinates(2),
  sound,
  swizzle: one(/^(?!.*(.).*\1)[xyz]{1,3}$/),
  targets: targets(false),
  text,
  ticks: one(/^\d/, (word) => ticks(word)?.toString()),
  time_marker: one(/^(minecraft:)?(day|midnight|night|noon)$/, (word) =>
    word.replace(MINECRAFT, ''),
  ),
  vec2: coordinates(2),
  // Java hears a sound louder than 1 further away; Bedrock's volume goes from 0 to 1.
  volume: one(
    NUMBER,
    (text) => (Number(text) >= 0 && Number(text) <= 1 ? text : undefined),
    "Bedrock's /playsound takes a volume from 0 to 1.",
  ),
  word: one(WORD),
};
