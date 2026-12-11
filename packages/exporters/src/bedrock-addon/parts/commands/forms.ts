/**
 * One command line to Bedrock's (ADR 0155 D13): the line split into words, matched against the
 * form rows of the facts' command table, each argument rewritten by the rewrite its row names,
 * and written in the row's Bedrock form; `/execute` subcommand by subcommand. A line no row
 * carries says why: the argument that did not pass, the row that names a missing part
 * (`execute store`), or the command Bedrock lacks.
 *
 * Owner: B1309.
 */

import type { BedrockCommandFacts, BedrockCommandRow } from '@msm/plugin-api';
import { fail, isFail, REWRITES, type Rewritten } from './rewrites';
import type { CommandContext, Fail, Token } from './types';

/** One slot of a form: an argument with its rewrite, or a choice of literals. */
interface Slot {
  optional: boolean;
  rewrite?: string;
  choices?: readonly string[];
}

/** A form row, read: its parts (a literal, or a slot's index), slots and Bedrock words. */
interface Form {
  parts: readonly (string | number)[];
  slots: readonly Slot[];
  /** The line goes on with more of `/execute`. */
  more: boolean;
  /** A condition (`if`, `unless`), after which `/execute` may end. */
  condition: boolean;
  out: readonly string[];
}

/** The table, read once per facts. */
interface Table {
  forms: ReadonlyMap<string, readonly Form[]>;
  /** The rows of parts and roots Bedrock lacks, as their words. */
  none: readonly string[][];
  /** The Java roots with a Bedrock root of the same name or another. */
  roots: ReadonlySet<string>;
}

const tables = new WeakMap<BedrockCommandFacts, Table>();

/** Reads a form row. */
function readForm(row: BedrockCommandRow): Form {
  const slots: Slot[] = [];
  const parts: (string | number)[] = [];
  let rewrite = 0;
  let more = false;
  for (const word of row.java.split(' ')) {
    const argument = /^(\[)?<(\w+)>\]?$/.exec(word);
    const optional = /^\[(.+)\]$/.exec(word);
    if (word === '...') more = true;
    else if (argument) {
      parts.push(slots.length);
      slots.push({ optional: argument[1] === '[', rewrite: row.rewrites[rewrite] ?? '' });
      rewrite += 1;
    } else if (optional || word.includes('|')) {
      parts.push(slots.length);
      const choices = (optional ? (optional[1] as string) : word).split('|');
      slots.push({ optional: optional !== null, choices });
    } else parts.push(word);
  }
  return {
    parts,
    slots,
    more,
    condition: row.java.startsWith('execute if|unless'),
    out: (row.bedrock ?? '').split(' '),
  };
}

/** The command table, read. */
function tableOf(facts: BedrockCommandFacts): Table {
  let table = tables.get(facts);
  if (table !== undefined) return table;
  const forms = new Map<string, Form[]>();
  const none: string[][] = [];
  const roots = new Set<string>();
  for (const row of facts.rows) {
    const words = row.java.split(' ');
    const root = words[0] as string;
    if (row.bedrock === null) none.push(words);
    else if (words.length === 1) roots.add(root);
    else forms.set(root, [...(forms.get(root) ?? []), readForm(row)]);
  }
  table = { forms, none, roots };
  tables.set(facts, table);
  return table;
}

/** Splits a line into words at spaces outside brackets, braces and quoted text. */
export function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  while (at < line.length) {
    if (/\s/.test(line[at] as string)) {
      at += 1;
      continue;
    }
    const start = at;
    let depth = 0;
    let quote = '';
    while (at < line.length) {
      const char = line[at] as string;
      if (quote !== '') {
        if (char === '\\') at += 1;
        else if (char === quote) quote = '';
      } else if ((char === '"' || char === "'") && (at === start || depth > 0)) quote = char;
      else if (char === '[' || char === '{') depth += 1;
      else if (char === ']' || char === '}') depth -= 1;
      else if (depth <= 0 && /\s/.test(char)) break;
      at += 1;
    }
    tokens.push({ text: line.slice(start, at), start });
  }
  return tokens;
}

type Match =
  | { ok: true; next: number; values: (Rewritten | undefined)[] }
  | { ok: false; depth: number; fail?: Fail };

/** Matches a form's parts after its root from the word `at`. */
function match(
  form: Form,
  tokens: readonly Token[],
  at: number,
  line: string,
  context: CommandContext,
  table: Table,
): Match {
  const values: (Rewritten | undefined)[] = [];
  let next = at;
  for (const part of form.parts.slice(1)) {
    const token = tokens[next];
    if (typeof part === 'string') {
      if (token?.text !== part) return { ok: false, depth: -1 };
      next += 1;
      continue;
    }
    const slot = form.slots[part] as Slot;
    if (token === undefined) {
      if (!slot.optional) return { ok: false, depth: -1 };
      values.push(undefined);
      continue;
    }
    if (slot.choices !== undefined) {
      if (!slot.choices.includes(token.text)) return { ok: false, depth: -1 };
      values.push({ text: token.text, next: next + 1 });
      next += 1;
      continue;
    }
    const rewrite = REWRITES[slot.rewrite ?? ''];
    const out = rewrite
      ? rewrite({
          tokens,
          at: next,
          line,
          context,
          command: (from) => translateCommand(tokens.slice(from), line, context, table),
        })
      : fail('no-command', 'MCSuperMods has no rewrite for this argument.');
    if (isFail(out)) return { ok: false, depth: next, fail: out };
    values.push(out);
    next = out.next;
  }
  if (!form.more && next < tokens.length) {
    const nbt = tokens[next]?.text.startsWith('{');
    return {
      ok: false,
      depth: next,
      ...(nbt ? { fail: fail('no-command', "Bedrock's commands take no NBT data.") } : {}),
    };
  }
  return { ok: true, next, values };
}

/** Writes a form's Bedrock words from its slots' values. */
function render(form: Form, values: readonly (Rewritten | undefined)[]): string {
  const out: { text: string; soft: boolean }[] = [];
  for (const word of form.out) {
    if (word === '...') continue;
    const slot = /^\$(\d+)(?::([cds]))?(?:\|([^?]*))?(\?)?(.*)$/.exec(word);
    if (slot === null) {
      out.push({ text: word, soft: false });
      continue;
    }
    const value = values[Number(slot[1]) - 1];
    let text: string;
    if (value === undefined) {
      if (slot[3] === undefined) break;
      text = slot[3];
    } else if (slot[2] === 'd') text = value.data ? String(value.data) : '';
    else if (slot[2] === 'c') text = String(value.clearData ?? -1);
    else if (slot[2] === 's') text = value.states ?? '';
    else text = value.text;
    if (text !== '') out.push({ text: text + (slot[5] ?? ''), soft: slot[4] === '?' });
  }
  while (out[out.length - 1]?.soft) out.pop();
  return out.map((word) => word.text).join(' ');
}

/** Why no row carries the words from `at` (the root's, or the `/execute` subcommand's). */
function why(table: Table, words: readonly string[], at: number): Fail {
  const path = at === 0 ? words : ['execute', ...words.slice(at)];
  const root = path[0] as string;
  let found: string[] | undefined;
  for (const none of table.none) {
    if (none.every((word, i) => path[i] === word) && none.length > (found?.length ?? 0)) {
      found = none;
    }
  }
  if (found !== undefined && found.length > 1) {
    return fail('no-command', `Bedrock's /${root} has no "${found.slice(1).join(' ')}".`);
  }
  if (found === undefined && table.roots.has(root)) {
    return fail('no-command', `This use of /${root} has no Bedrock form.`);
  }
  return fail('no-command', `Bedrock has no /${root} command.`);
}

/** One command (no leading slash) as Bedrock's, or why it does not carry. */
export function translateCommand(
  tokens: readonly Token[],
  line: string,
  context: CommandContext,
  table: Table = tableOf(context.facts.commands),
): { text: string } | Fail {
  const words = tokens.map((token) => token.text);
  const root = words[0] ?? '';
  const forms = table.forms.get(root) ?? [];
  let best: { depth: number; fail?: Fail } = { depth: -1 };
  const keep = (miss: { depth: number; fail?: Fail }): void => {
    if (miss.fail !== undefined && miss.depth > best.depth) best = miss;
  };
  if (root !== 'execute') {
    for (const form of forms) {
      const found = match(form, tokens, 1, line, context, table);
      if (found.ok) return { text: render(form, found.values) };
      keep(found);
    }
    return best.fail ?? why(table, words, 0);
  }
  const parts: string[] = [];
  let at = 1;
  let condition = false;
  while (at < tokens.length) {
    best = { depth: -1 };
    let next: number | undefined;
    for (const form of forms) {
      const found = match(form, tokens, at, line, context, table);
      if (!found.ok) {
        keep(found);
        continue;
      }
      parts.push(render(form, found.values).replace(/^execute /, ''));
      if (!form.more) return { text: `execute ${parts.join(' ')}` };
      next = found.next;
      condition = form.condition;
      break;
    }
    if (next === undefined) return best.fail ?? why(table, words, at);
    at = next;
  }
  return condition
    ? { text: `execute ${parts.join(' ')}` }
    : fail('no-command', 'This use of /execute has no Bedrock form.');
}

/** The table of a facts' commands, for tests. */
export { tableOf };
