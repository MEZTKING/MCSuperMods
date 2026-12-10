/**
 * Reading the lines (ADR 0154 D3, B1289): each function of the lowered files read for what can
 * make it costly, without running anything. Every line goes through the engine's own
 * `compileLine` (or `lineSupport` for a macro line) to know whether the game would read it;
 * then this module reads its shape: the `execute` chain's `as`/`at` scopes in their order and
 * its conditions, the calls (`function`, `execute ... run function`, function tags, `if
 * function`), the schedules and their delays, every selector with its arguments, the commands
 * that change blocks with their volume where the coordinates allow it, NBT reads, `forceload`,
 * `return`, and whether a call has a condition before it.
 *
 * Pure: no world, no state. A line the game would not read (`kind: 'error'`) is kept with its
 * reason and no shape, since the game would not run it.
 */

import { type FunctionsTarget, readFunctions } from '../commands/functions.js';
import { compileLine, lineSupport } from '../commands/vanilla.js';
import type { SimFiles } from '../types.js';

/** The folders and game rules the reading needs (a `TargetFacts` fits). */
export interface PerfTarget extends FunctionsTarget {
  readonly folders: {
    readonly data: {
      readonly function?: string;
      readonly tags?: string;
      readonly advancement?: string;
      /** Where enchantments are read from (their `run_function` effects). */
      readonly enchantment?: string;
      /** Where dialogs are read from (their `run_command` actions). */
      readonly dialog?: string;
    };
  };
}

/** One argument of a selector (`type=!zombie` is `{ key: 'type', value: 'zombie', not: true }`). */
export interface PerfSelectorArgument {
  readonly key: string;
  readonly value: string;
  readonly not: boolean;
}

/** A selector as written, with its arguments. */
export interface PerfSelector {
  /** The text as written (`@e[type=zombie]`). */
  readonly text: string;
  /** `s`, `p`, `a`, `r`, `e`, `n`, or `name` for a player name or UUID. */
  readonly kind: string;
  readonly arguments: readonly PerfSelectorArgument[];
}

/** Where a selector stands in its line. */
export type PerfSelectorRole =
  /** `execute as` (and `rotated as`, `positioned as`, `facing entity`): runs the rest for each. */
  | 'as'
  /** `execute at`: runs the rest at each one's place. */
  | 'at'
  /** `execute if|unless entity`, a score holder in a condition. */
  | 'condition'
  /** `execute store ... entity`, a score holder stored into. */
  | 'store'
  /** Anywhere in the command after the `execute` chain. */
  | 'target';

/** A selector found in a line, in reading order. */
export interface PerfSelectorUse {
  readonly selector: PerfSelector;
  readonly role: PerfSelectorRole;
}

/** A call to a function (or a function tag). */
export interface PerfCall {
  /** The called id (`ns:path`, or `#ns:path` for a tag); `undefined` when a macro names it. */
  readonly id: string | undefined;
  readonly tag: boolean;
  /** Called with macro arguments (`{...}` or `with ...`). */
  readonly withArguments: boolean;
  /** `execute if|unless function`: the call is itself a condition. */
  readonly asCondition: boolean;
}

/** A `schedule function` (or `schedule clear`) line. */
export interface PerfSchedule {
  /** The scheduled id (`#` for a tag); `undefined` when a macro names it. */
  readonly id: string | undefined;
  readonly tag: boolean;
  /** The delay in ticks; `undefined` when a macro gives it or it does not read. */
  readonly delay: number | undefined;
  readonly clear: boolean;
}

/** A command that changes blocks. */
export interface PerfBlockChange {
  readonly command: 'fill' | 'clone' | 'setblock' | 'place';
  /** Blocks in its box; `undefined` when the coordinates do not tell (mixed, local or a macro). */
  readonly volume: number | undefined;
}

/** A read of an entity's NBT. */
export interface PerfNbtRead {
  /** `data` (`data get|modify|merge|remove entity`), `selector` (`nbt=`), `execute` (`if data entity`, `store ... entity`). */
  readonly form: 'data' | 'selector' | 'execute';
  readonly selector: PerfSelector;
}

/** One line of a function, read. */
export interface PerfLine {
  /** The line's number in the file, from 1. */
  readonly line: number;
  /** The text as written (without a macro's `$`). */
  readonly text: string;
  readonly macro: boolean;
  /** The command the line runs in the end (after `execute ... run`), or `execute` itself. */
  readonly command: string;
  /** What the engine's own reading says: it runs in Try it, only the game runs it, or the game would not read it. */
  readonly reads: 'runs' | 'game' | 'error';
  /** Why it does not run in Try it (`reads` is not `runs`). */
  readonly why?: string;
  /** The `execute as|at` scopes in order, outermost first. */
  readonly scopes: readonly PerfSelectorUse[];
  /** Every selector of the line in reading order (scopes included). */
  readonly selectors: readonly PerfSelectorUse[];
  /** `execute if|unless` parts in the chain. */
  readonly conditions: number;
  readonly calls: readonly PerfCall[];
  readonly schedules: readonly PerfSchedule[];
  readonly blocks: readonly PerfBlockChange[];
  readonly nbt: readonly PerfNbtRead[];
  /** A `forceload add`: the chunks it asks for, `undefined` when the coordinates do not tell. */
  readonly forceload?: { readonly chunks: number | undefined };
  /** Whether the line ends the function: never, always, or under a condition. */
  readonly returns: 'no' | 'always' | 'conditional';
  /** Whether a condition stands before its calls: on the line, or a conditional `return` above it. */
  readonly guarded: boolean;
  /** False for a line after a `return` that always ends the function. */
  readonly reachable: boolean;
}

/** A function, read. */
export interface PerfFunction {
  readonly id: string;
  readonly lines: readonly PerfLine[];
  /** Whether it has macro lines. */
  readonly macro: boolean;
  /** The entity kinds its selectors name (`type=` without `!`), sorted. */
  readonly kinds: readonly string[];
}

// ---------------------------------------------------------------------------------------------
// Tokens.

/** Splits a command at its spaces, keeping `[...]`, `{...}` and quoted text whole. */
export function commandTokens(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let start = -1;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i] as string;
    if (start < 0) {
      if (c === ' ' || c === '\t') continue;
      start = i;
    }
    if (quote !== '') {
      if (c === '\\') i += 1;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '{' || c === '(') depth += 1;
    else if (c === ']' || c === '}' || c === ')') depth = Math.max(0, depth - 1);
    else if ((c === ' ' || c === '\t') && depth === 0) {
      out.push(text.slice(start, i));
      start = -1;
    }
  }
  if (start >= 0) out.push(text.slice(start));
  return out;
}

/** Splits `a=1,b={c=2,d=3}` at its top-level commas. */
function splitTop(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote !== '') {
      if (c === '\\') i += 1;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '{' || c === '[') depth += 1;
    else if (c === '}' || c === ']') depth -= 1;
    else if (c === ',' && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out.map((part) => part.trim()).filter((part) => part !== '');
}

const SELECTOR = /^@([parsen])(?:\[(.*)\])?$/s;

/** Reads a selector (or a player name in a selector's place). */
export function readPerfSelector(text: string): PerfSelector {
  const match = SELECTOR.exec(text);
  if (match === null) return { text, kind: 'name', arguments: [] };
  const args: PerfSelectorArgument[] = [];
  for (const pair of splitTop(match[2] ?? '')) {
    const eq = pair.indexOf('=');
    if (eq < 0) continue;
    const raw = pair.slice(eq + 1).trim();
    const not = raw.startsWith('!');
    args.push({ key: pair.slice(0, eq).trim(), value: (not ? raw.slice(1) : raw).trim(), not });
  }
  return { text, kind: match[1] as string, arguments: args };
}

const isSelectorToken = (token: string): boolean => SELECTOR.test(token);

/** Whether a selector has an argument with this key (`not` included or not). */
export function selectorHas(selector: PerfSelector, key: string, positiveOnly = true): boolean {
  return selector.arguments.some((one) => one.key === key && (!positiveOnly || !one.not));
}

const BOX_KEYS = ['x', 'y', 'z', 'dx', 'dy', 'dz'];

/**
 * Whether a selector can find many entities: `@e` with no `limit`, no tag to look for and no
 * name (a kind or a distance still leaves many).
 */
export function findsMany(selector: PerfSelector): boolean {
  return (
    selector.kind === 'e' &&
    !selectorHas(selector, 'limit') &&
    !selectorHas(selector, 'tag') &&
    !selectorHas(selector, 'name')
  );
}

/**
 * Whether a selector looks at every entity: `@e` with no `type`, `limit`, `distance`, `tag` or
 * box (D3's `perf.all-entities`).
 */
export function looksAtAll(selector: PerfSelector): boolean {
  return (
    selector.kind === 'e' &&
    !selectorHas(selector, 'type') &&
    !selectorHas(selector, 'limit') &&
    !selectorHas(selector, 'distance') &&
    !selectorHas(selector, 'tag') &&
    !BOX_KEYS.some((key) => selectorHas(selector, key))
  );
}

// ---------------------------------------------------------------------------------------------
// Coordinates and delays.

interface Coord {
  readonly kind: 'abs' | 'rel' | 'local' | 'unknown';
  readonly n: number;
}

function readCoord(token: string | undefined): Coord {
  if (token === undefined || token.includes('$(')) return { kind: 'unknown', n: 0 };
  const head = token[0];
  if (head === '~' || head === '^') {
    const rest = token.slice(1);
    const n = rest === '' ? 0 : Number(rest);
    if (!Number.isFinite(n)) return { kind: 'unknown', n: 0 };
    return { kind: head === '~' ? 'rel' : 'local', n };
  }
  const n = Number(token);
  return Number.isFinite(n) ? { kind: 'abs', n } : { kind: 'unknown', n: 0 };
}

/** Blocks along one axis between two coordinates, when both are fixed or both relative. */
function span(a: Coord, b: Coord): number | undefined {
  if (a.kind !== b.kind || (a.kind !== 'abs' && a.kind !== 'rel')) return undefined;
  return Math.abs(Math.floor(a.n) - Math.floor(b.n)) + 1;
}

/** The blocks in the box of two corners (six tokens from `at`), or `undefined`. */
function boxVolume(tokens: readonly string[], at: number): number | undefined {
  let volume = 1;
  for (let axis = 0; axis < 3; axis += 1) {
    const one = span(readCoord(tokens[at + axis]), readCoord(tokens[at + 3 + axis]));
    if (one === undefined) return undefined;
    volume *= one;
  }
  return volume;
}

/** Chunks between two columns (four tokens from `at`: x z x z), or one column's chunk. */
function chunkCount(tokens: readonly string[], at: number): number | undefined {
  const x1 = readCoord(tokens[at]);
  const z1 = readCoord(tokens[at + 1]);
  if (tokens[at + 2] === undefined) return x1.kind === 'unknown' ? undefined : 1;
  const x2 = readCoord(tokens[at + 2]);
  const z2 = readCoord(tokens[at + 3]);
  if (x1.kind !== x2.kind || z1.kind !== z2.kind) return undefined;
  if (x1.kind !== 'abs' && x1.kind !== 'rel') return undefined;
  if (z1.kind !== 'abs' && z1.kind !== 'rel') return undefined;
  const cx = Math.abs(Math.floor(x1.n / 16) - Math.floor(x2.n / 16)) + 1;
  const cz = Math.abs(Math.floor(z1.n / 16) - Math.floor(z2.n / 16)) + 1;
  return cx * cz;
}

const TICKS_PER_UNIT: Readonly<Record<string, number>> = { t: 1, s: 20, d: 24_000, '': 1 };

/** A `schedule` time in ticks (`5`, `5t`, `0.5s`, `1d`), or `undefined`. */
export function scheduleDelay(token: string | undefined): number | undefined {
  if (token === undefined) return undefined;
  const match = /^([0-9]*\.?[0-9]+)([tsd]?)$/.exec(token);
  if (match === null) return undefined;
  const ticks = Number(match[1]) * (TICKS_PER_UNIT[match[2] as string] ?? 1);
  return Math.round(ticks);
}

// ---------------------------------------------------------------------------------------------
// Lines.

interface Shape {
  command: string;
  scopes: PerfSelectorUse[];
  selectors: PerfSelectorUse[];
  conditions: number;
  calls: PerfCall[];
  schedules: PerfSchedule[];
  blocks: PerfBlockChange[];
  nbt: PerfNbtRead[];
  forceload?: { readonly chunks: number | undefined };
  returns: 'no' | 'always' | 'conditional';
}

const dynamic = (token: string | undefined): boolean => token === undefined || token.includes('$(');

function callOf(
  token: string | undefined,
  rest: readonly string[],
  asCondition: boolean,
): PerfCall {
  const id = dynamic(token) ? undefined : (token as string);
  return {
    id: id === undefined ? undefined : normaliseCall(id),
    tag: token?.startsWith('#') === true,
    withArguments: rest.length > 0,
    asCondition,
  };
}

/** `foo` is `minecraft:foo`; `#foo` is `#minecraft:foo`. */
function normaliseCall(id: string): string {
  const tag = id.startsWith('#');
  const bare = tag ? id.slice(1) : id;
  const full = bare.includes(':') ? bare : `minecraft:${bare}`;
  return tag ? `#${full}` : full;
}

/** Adds a selector token (or a name in a selector's place) to the shape. */
function addSelector(shape: Shape, token: string | undefined, role: PerfSelectorRole): void {
  if (token === undefined || token === '*' || dynamic(token)) return;
  const selector = readPerfSelector(token);
  shape.selectors.push({ selector, role });
  if (role === 'as' || role === 'at') shape.scopes.push({ selector, role });
  if (selectorHas(selector, 'nbt', false)) shape.nbt.push({ form: 'selector', selector });
}

/** Number of tokens a `data` or `store` target takes (`block <pos>`, `entity <sel>`, `storage <id>`). */
function dataTarget(
  shape: Shape,
  tokens: readonly string[],
  at: number,
  form: PerfNbtRead['form'],
  role: PerfSelectorRole,
): number {
  const where = tokens[at];
  if (where === 'block') return 4;
  if (where === 'entity') {
    const token = tokens[at + 1];
    addSelector(shape, token, role);
    if (token !== undefined && !dynamic(token)) {
      shape.nbt.push({ form, selector: readPerfSelector(token) });
    }
    return 2;
  }
  return 2;
}

/** Reads `execute`'s chain from `at`; returns where the run command starts, or -1. */
function readExecute(shape: Shape, tokens: readonly string[], start: number): number {
  let i = start;
  while (i < tokens.length) {
    const sub = tokens[i];
    switch (sub) {
      case 'run':
        return i + 1;
      case 'as':
        addSelector(shape, tokens[i + 1], 'as');
        i += 2;
        break;
      case 'at':
        addSelector(shape, tokens[i + 1], 'at');
        i += 2;
        break;
      case 'positioned':
        if (tokens[i + 1] === 'as') {
          addSelector(shape, tokens[i + 2], 'at');
          i += 3;
        } else if (tokens[i + 1] === 'over') i += 3;
        else i += 4;
        break;
      case 'rotated':
        if (tokens[i + 1] === 'as') {
          addSelector(shape, tokens[i + 2], 'at');
          i += 3;
        } else i += 3;
        break;
      case 'facing':
        if (tokens[i + 1] === 'entity') {
          addSelector(shape, tokens[i + 2], 'at');
          i += 4;
        } else i += 4;
        break;
      case 'align':
      case 'anchored':
      case 'in':
      case 'on':
      case 'summon':
        i += 2;
        break;
      case 'if':
      case 'unless': {
        shape.conditions += 1;
        const what = tokens[i + 1];
        i += 2;
        switch (what) {
          case 'entity':
            addSelector(shape, tokens[i], 'condition');
            i += 1;
            break;
          case 'block':
            i += 4;
            break;
          case 'blocks':
            i += 10;
            break;
          case 'score':
            addSelector(shape, tokens[i], 'condition');
            if (tokens[i + 2] === 'matches') i += 4;
            else {
              addSelector(shape, tokens[i + 3], 'condition');
              i += 5;
            }
            break;
          case 'data':
            i += dataTarget(shape, tokens, i, 'execute', 'condition') + 1;
            break;
          case 'function':
            shape.calls.push(callOf(tokens[i], [], true));
            i += 1;
            break;
          case 'items':
            if (tokens[i] === 'entity') addSelector(shape, tokens[i + 1], 'condition');
            i += tokens[i] === 'block' ? 6 : 4;
            break;
          case 'biome':
            i += 4;
            break;
          case 'loaded':
            i += 3;
            break;
          default:
            // predicate, dimension and any newer test: one argument.
            i += 1;
        }
        break;
      }
      case 'store': {
        const into = tokens[i + 2];
        i += 3;
        if (into === 'score') {
          addSelector(shape, tokens[i], 'store');
          i += 2;
        } else if (into === 'bossbar') i += 2;
        else i += dataTarget(shape, tokens, i - 1, 'execute', 'store') + 2;
        break;
      }
      default:
        // An unknown part: the rest is not read (compileLine says what the game makes of it).
        return -1;
    }
  }
  return -1;
}

/** Reads one command (after `execute ... run`, or the whole line) into the shape. */
function readCommand(shape: Shape, tokens: readonly string[], start: number, depth: number): void {
  const head = tokens[start];
  if (head === undefined) return;
  shape.command = head;
  if (head === 'execute' && depth < 8) {
    const run = readExecute(shape, tokens, start + 1);
    if (run > 0) readCommand(shape, tokens, run, depth + 1);
    else shape.command = 'execute';
    return;
  }
  if (head === 'return') {
    const next = tokens[start + 1];
    shape.returns = shape.conditions > 0 ? 'conditional' : 'always';
    if (next === 'run' && depth < 8) {
      const before = shape.returns;
      readCommand(shape, tokens, start + 2, depth + 1);
      shape.returns = before;
    }
    return;
  }
  // Every selector after the chain is a target of the command.
  const scanFrom = start + 1;
  switch (head) {
    case 'function':
      shape.calls.push(callOf(tokens[start + 1], tokens.slice(start + 2), false));
      return;
    case 'schedule': {
      if (tokens[start + 1] === 'function') {
        const id = tokens[start + 2];
        shape.schedules.push({
          id: dynamic(id) ? undefined : normaliseCall(id as string),
          tag: id?.startsWith('#') === true,
          delay: scheduleDelay(tokens[start + 3]),
          clear: false,
        });
      } else if (tokens[start + 1] === 'clear') {
        const id = tokens[start + 2];
        shape.schedules.push({
          id: dynamic(id) ? undefined : normaliseCall(id as string),
          tag: id?.startsWith('#') === true,
          delay: undefined,
          clear: true,
        });
      }
      return;
    }
    case 'fill':
      shape.blocks.push({ command: 'fill', volume: boxVolume(tokens, start + 1) });
      break;
    case 'clone': {
      let at = start + 1;
      if (tokens[at] === 'from') at += 2;
      shape.blocks.push({ command: 'clone', volume: boxVolume(tokens, at) });
      break;
    }
    case 'setblock':
      shape.blocks.push({ command: 'setblock', volume: 1 });
      break;
    case 'place':
      shape.blocks.push({ command: 'place', volume: undefined });
      break;
    case 'forceload':
      if (tokens[start + 1] === 'add') shape.forceload = { chunks: chunkCount(tokens, start + 2) };
      return;
    case 'data': {
      for (let i = scanFrom; i < tokens.length; i += 1) {
        if (tokens[i] === 'entity') {
          i += dataTarget(shape, tokens, i, 'data', 'target') - 1;
        }
      }
      return;
    }
    default:
      break;
  }
  for (let i = scanFrom; i < tokens.length; i += 1) {
    const token = tokens[i] as string;
    if (isSelectorToken(token)) addSelector(shape, token, 'target');
  }
}

/** Reads one function line's shape (the text without a macro's `$`). */
export function readPerfLine(text: string, line: number, macro: boolean): PerfLine {
  const support = macro ? lineSupport(`$${text}`) : undefined;
  const compiled = macro ? undefined : compileLine(text);
  const reads: PerfLine['reads'] =
    support !== undefined
      ? support.runs
        ? 'runs'
        : // A macro line that reads with no sample value is the game's to judge.
          'game'
      : compiled?.ok === true
        ? 'runs'
        : compiled?.kind === 'error'
          ? 'error'
          : 'game';
  const why =
    support !== undefined
      ? support.why
      : compiled !== undefined && !compiled.ok
        ? compiled.why
        : undefined;
  const shape: Shape = {
    command: '',
    scopes: [],
    selectors: [],
    conditions: 0,
    calls: [],
    schedules: [],
    blocks: [],
    nbt: [],
    returns: 'no',
  };
  if (reads !== 'error') readCommand(shape, commandTokens(text.trim().replace(/^\//, '')), 0, 0);
  else shape.command = text.trim().replace(/^\//, '').split(' ', 1)[0] ?? '';
  return {
    line,
    text,
    macro,
    command: shape.command,
    reads,
    ...(why === undefined ? {} : { why }),
    scopes: shape.scopes,
    selectors: shape.selectors,
    conditions: shape.conditions,
    calls: shape.calls,
    schedules: shape.schedules,
    blocks: shape.blocks,
    nbt: shape.nbt,
    ...(shape.forceload === undefined ? {} : { forceload: shape.forceload }),
    returns: shape.returns,
    guarded: shape.conditions > 0,
    reachable: true,
  };
}

/** Reads the project's functions from the lowered files, by id, sorted. */
export function readPerfFunctions(files: SimFiles, target: PerfTarget): Map<string, PerfFunction> {
  const out = new Map<string, PerfFunction>();
  for (const [id, fn] of readFunctions(files, target)) {
    const lines: PerfLine[] = [];
    const kinds = new Set<string>();
    let guardedAbove = false;
    let ended = false;
    for (const one of fn.lines) {
      const read = readPerfLine(one.text, one.line, one.macro);
      const line: PerfLine = {
        ...read,
        guarded: read.guarded || guardedAbove,
        reachable: !ended,
      };
      lines.push(line);
      if (line.reads === 'error' || ended) continue;
      for (const use of line.selectors) {
        for (const arg of use.selector.arguments) {
          if (arg.key === 'type' && !arg.not && !arg.value.startsWith('#')) {
            kinds.add(arg.value.includes(':') ? arg.value : `minecraft:${arg.value}`);
          }
        }
      }
      if (line.returns === 'conditional') guardedAbove = true;
      if (line.returns === 'always') ended = true;
    }
    out.set(id, { id, lines, macro: fn.macro, kinds: [...kinds].sort() });
  }
  return out;
}
