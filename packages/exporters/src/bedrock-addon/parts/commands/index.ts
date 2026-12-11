/**
 * Commands: the translator from Java function lines to Bedrock's, whole functions only, over the
 * facts' command table (ADR 0155 D13, A10).
 *
 * A function goes only when every line carries (vetoable default 3): each command is matched
 * against the table's form rows and each argument rewritten (`forms.ts`, `rewrites.ts`,
 * `text.ts`); comments and blank lines go as written; a macro line (`$`) does not carry. A
 * function that runs or schedules another goes only when that one goes too, so the project's
 * functions are read together, once an export, from the elements the assembler holds.
 *
 * The assembler resolves a `function_lines` reference (the datapack plugin's lowering of a
 * function) through {@link translateFunction}, and writes the lines, or leaves the function out
 * with the first lines that did not carry.
 *
 * Owner: B1309.
 */

import { type BedrockLeftOutReason, isBedrockRef, type Json } from '@msm/plugin-api';
import type { BedrockAddonInput } from '../../index';
import { tokenize, translateCommand } from './forms';
import type { CommandContext, CommandResolve } from './types';

export { tokenize, translateCommand } from './forms';
export type { CommandRefAnswer, CommandResolve, Fail } from './types';

/** A line that does not carry: its number (from 1), the reason and one plain sentence. */
export interface NotCarriedLine {
  line: number;
  reason: BedrockLeftOutReason;
  words: string;
}

/** A function's Bedrock lines, or the lines that do not carry (at most the first three). */
export type FunctionTranslation =
  | { lines: readonly string[] }
  | { leftOut: readonly NotCarriedLine[] };

/** What the assembler gives beside a function's lines. */
export interface TranslateContext {
  /** The function's Java id, as its `function_lines` reference names it. */
  path: string;
  /** The assembler's resolver of references. */
  resolve: CommandResolve;
}

/** A function's own lines translated, and the functions each carried line runs. */
interface Own {
  result: FunctionTranslation;
  calls: readonly { id: string; line: number }[];
}

/** Each export's functions, read together on the first one asked for. */
const projects = new WeakMap<BedrockAddonInput, ReadonlyMap<string, FunctionTranslation>>();

/** The first three lines that do not carry. */
const FIRST = 3;

/**
 * A function's lines as Bedrock's (ADR 0155 D13): every command through the command table, or
 * the first three lines that do not carry, the whole function then left out.
 */
export function translateFunction(
  lines: readonly string[],
  input: BedrockAddonInput,
  context: TranslateContext,
): FunctionTranslation {
  const project = projectOf(input, context.resolve);
  const known = project.get(context.path);
  if (known !== undefined) return known;
  const own = translateLines(lines, contextOf(input, context.resolve));
  return finish(own, project, input) ?? own.result;
}

/** A function's own lines, without the functions it runs. */
export function translateLines(lines: readonly string[], context: CommandContext): Own {
  const out: string[] = [];
  const failed: NotCarriedLine[] = [];
  const calls: { id: string; line: number }[] = [];
  let pending = '';
  let first = 0;
  for (const [index, raw] of lines.entries()) {
    const text = raw.trim();
    if (pending === '' && (text === '' || text.startsWith('#'))) {
      out.push(text);
      continue;
    }
    if (pending === '') first = index + 1;
    // Java joins a line that ends with `\` to the next one; Bedrock gets it as one line.
    if (text.endsWith('\\')) {
      pending += text.slice(0, -1);
      continue;
    }
    const command = pending + text;
    pending = '';
    if (command.startsWith('$')) {
      failed.push({ line: first, reason: 'macro', words: 'Bedrock has no macro lines.' });
      continue;
    }
    context.calls = [];
    const translated = translateCommand(tokenize(command), command, context);
    if ('text' in translated) {
      out.push(translated.text);
      for (const id of context.calls) calls.push({ id, line: first });
    } else failed.push({ line: first, reason: translated.reason, words: translated.words });
  }
  if (pending !== '') {
    failed.push({ line: first, reason: 'no-command', words: 'The last line is not finished.' });
  }
  return {
    result: failed.length > 0 ? { leftOut: failed.slice(0, FIRST) } : { lines: out },
    calls,
  };
}

/** What the rewrites read, from the assembler's input. */
function contextOf(input: BedrockAddonInput, resolve: CommandResolve): CommandContext {
  return {
    facts: input.facts,
    blockTables: input.blockTables,
    itemTables: input.itemTables,
    resolve,
    calls: [],
  };
}

/** Every function of the export, each left out too when a function it runs does not go. */
function projectOf(
  input: BedrockAddonInput,
  resolve: CommandResolve,
): ReadonlyMap<string, FunctionTranslation> {
  const known = projects.get(input);
  if (known !== undefined) return known;
  const context = contextOf(input, resolve);
  const owns = new Map<string, Own>();
  for (const { element, lowering } of input.elements) {
    if (element.kind !== 'minecraft:function') continue;
    for (const file of lowering?.files ?? []) {
      if (!('lines' in file.contents) || !isBedrockRef(file.contents.lines)) continue;
      const java = file.contents.lines.$msm.java as { path?: Json; lines?: Json };
      if (typeof java?.path !== 'string' || !Array.isArray(java.lines)) continue;
      const lines = java.lines.filter((line): line is string => typeof line === 'string');
      owns.set(java.path, translateLines(lines, context));
    }
  }
  const project = new Map<string, FunctionTranslation>();
  for (const [id, own] of owns) project.set(id, own.result);
  // A function goes only when everything it runs goes; repeat until nothing changes.
  for (let changed = true; changed; ) {
    changed = false;
    for (const [id, own] of owns) {
      const out = finish(own, project, input);
      if (out !== undefined && 'lines' in (project.get(id) as FunctionTranslation)) {
        project.set(id, out);
        changed = true;
      }
    }
  }
  projects.set(input, project);
  return project;
}

/** The function left out when a function it runs does not go; `undefined` when all do. */
function finish(
  own: Own,
  project: ReadonlyMap<string, FunctionTranslation>,
  input: BedrockAddonInput,
): FunctionTranslation | undefined {
  if ('leftOut' in own.result) return undefined;
  const reserved = input.facts.identifiers.reserved;
  for (const call of own.calls) {
    const callee = project.get(call.id);
    const words =
      callee === undefined || reserved.includes(call.id.split(':')[0] as string)
        ? 'It runs a function the add-on does not have.'
        : 'leftOut' in callee
          ? 'It runs a function that does not go to Bedrock.'
          : undefined;
    if (words !== undefined) {
      return { leftOut: [{ line: call.line, reason: 'missing-name', words }] };
    }
  }
  return undefined;
}
