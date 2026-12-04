/**
 * The command tree the command builder walks (B743): the target's Brigadier tree, the vendored
 * `commands.json` the offline function checker reads in main (`mcmetaCommands`, read here through
 * the preload's `targets.readVendored`, as the live views read the vendored registries), and a
 * command line as the steps of a walk down it.
 *
 * A walk is a list of steps, each a literal word or an argument's text. After a node, the next
 * choices are its children; a node that redirects (`execute as <targets>` back to `execute`,
 * `tp` to `teleport`) continues at its target's children; `execute ... run`, which the vendored
 * tree leaves without children, continues at the root, as Brigadier does.
 *
 * Pure: no React, no bridge.
 *
 * @packageDocumentation
 */

/** One node of the vendored Brigadier tree. */
export interface CommandNode {
  readonly type: 'root' | 'literal' | 'argument';
  readonly children?: Readonly<Record<string, CommandNode>>;
  readonly executable?: boolean;
  readonly parser?: string;
  readonly properties?: Readonly<Record<string, unknown>>;
  readonly redirect?: readonly string[];
}

/** One step of a walk: a literal word, or an argument and the text written for it. */
export type CommandStep =
  | { readonly kind: 'literal'; readonly name: string }
  | { readonly kind: 'argument'; readonly name: string; readonly value: string };

/** An argument child of a node, by its name. */
export interface ArgumentChoice {
  readonly name: string;
  readonly node: CommandNode;
}

/** What may come after a walk. */
export interface NextChoices {
  /** The literal words, sorted. */
  readonly literals: readonly string[];
  /** The arguments. */
  readonly arguments: readonly ArgumentChoice[];
  /** Whether the command can end here. */
  readonly canEnd: boolean;
}

const EMPTY: Readonly<Record<string, CommandNode>> = Object.freeze({});

/** Whether `value` looks like a Brigadier tree root. */
export function isCommandTree(value: unknown): value is CommandNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { children?: unknown }).children === 'object'
  );
}

/** The node at a path of names from the root, or `undefined`. */
export function nodeAtPath(tree: CommandNode, path: readonly string[]): CommandNode | undefined {
  let node: CommandNode | undefined = tree;
  for (const name of path) node = node?.children?.[name];
  return node;
}

/** The choices after `node`: its children, its redirect's, or the root's after `run`. */
export function childrenAfter(
  tree: CommandNode,
  node: CommandNode,
): Readonly<Record<string, CommandNode>> {
  if (node.redirect !== undefined) return nodeAtPath(tree, node.redirect)?.children ?? EMPTY;
  if (node.children !== undefined) return node.children;
  // `execute ... run` has neither children nor a redirect in the vendored tree: the root.
  if (node.type === 'literal' && node.executable !== true) return tree.children ?? EMPTY;
  return EMPTY;
}

/** The nodes of a walk, step by step; stops at the first step the tree does not have. */
export function walk(
  tree: CommandNode,
  steps: readonly CommandStep[],
): { nodes: CommandNode[]; valid: number } {
  const nodes: CommandNode[] = [];
  let current = tree;
  for (const step of steps) {
    const next = childrenAfter(tree, current)[step.name];
    if (next === undefined || (next.type === 'literal') !== (step.kind === 'literal')) break;
    nodes.push(next);
    current = next;
  }
  return { nodes, valid: nodes.length };
}

/** What may come after the walk `steps` (all of them valid). */
export function nextChoices(tree: CommandNode, steps: readonly CommandStep[]): NextChoices {
  const { nodes } = walk(tree, steps);
  const last = nodes.at(-1) ?? tree;
  const children = childrenAfter(tree, last);
  const literals: string[] = [];
  const args: ArgumentChoice[] = [];
  for (const [name, node] of Object.entries(children)) {
    if (node.type === 'literal') literals.push(name);
    else args.push({ name, node });
  }
  literals.sort();
  return {
    literals,
    arguments: args,
    canEnd: steps.length > 0 && last.executable === true,
  };
}

/** The command line of a walk. */
export function lineOf(steps: readonly CommandStep[]): string {
  return steps
    .map((step) => (step.kind === 'literal' ? step.name : step.value))
    .join(' ')
    .trim();
}

// --- Reading a line back into steps ---------------------------------------------------------

const OPEN = new Set(['[', '{', '(']);
const CLOSE = new Set([']', '}', ')']);

/** The end of one balanced word from `at`: brackets and quotes may hold spaces. */
function wordEnd(text: string, at: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = at; i < text.length; i += 1) {
    const ch = text[i] as string;
    if (quote !== null) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (OPEN.has(ch)) depth += 1;
    else if (CLOSE.has(ch)) depth = Math.max(0, depth - 1);
    else if (ch === ' ' && depth === 0) return i;
  }
  return text.length;
}

/** How many words an argument of `parser` takes; `Infinity` for the rest of the line. */
export function wordsOf(node: CommandNode): number {
  switch (node.parser) {
    case 'minecraft:vec3':
    case 'minecraft:block_pos':
      return 3;
    case 'minecraft:vec2':
    case 'minecraft:column_pos':
    case 'minecraft:rotation':
      return 2;
    case 'minecraft:message':
      return Number.POSITIVE_INFINITY;
    case 'brigadier:string':
      return node.properties?.type === 'greedy' ? Number.POSITIVE_INFINITY : 1;
    default:
      return 1;
  }
}

/** The text an argument takes from `at`, or `null` when nothing is there. */
function readArgument(
  text: string,
  at: number,
  node: CommandNode,
): { value: string; end: number } | null {
  if (at >= text.length) return null;
  const count = wordsOf(node);
  if (count === Number.POSITIVE_INFINITY) return { value: text.slice(at), end: text.length };
  let end = at;
  for (let n = 0; n < count; n += 1) {
    if (end >= text.length) return null;
    if (n > 0) end += 1;
    end = wordEnd(text, end);
  }
  return { value: text.slice(at, end), end };
}

/** A line read back into steps. */
export interface ReadLine {
  readonly steps: readonly CommandStep[];
  /** Whether every word was read into steps (the command may still need more). */
  readonly whole: boolean;
  /** Whether every word was read and the command can end there. */
  readonly complete: boolean;
}

/**
 * A command line as the steps of a walk: literals by their words, arguments by how many words
 * their parser takes (a position three, a message the rest of the line, anything else one
 * balanced word). Literals are tried before arguments, and the first reading that takes the whole
 * line and can end there wins; else the first that takes the whole line (a command not finished
 * yet); else the longest reading, with `whole` false.
 */
export function readLine(tree: CommandNode, line: string): ReadLine {
  const text = line.trim().replace(/^\/+/, '');
  let best: CommandStep[] = [];
  let unfinished: CommandStep[] | null = null;
  let budget = 4000;
  const go = (node: CommandNode, at: number, steps: CommandStep[]): CommandStep[] | null => {
    budget -= 1;
    if (budget < 0) return null;
    if (steps.length > best.length) best = steps;
    if (at >= text.length) {
      if (node.executable === true && steps.length > 0) return steps;
      unfinished ??= steps;
      return null;
    }
    const children = childrenAfter(tree, node);
    const end = wordEnd(text, at);
    const word = text.slice(at, end);
    const literal = children[word];
    if (literal !== undefined && literal.type === 'literal') {
      const found = go(literal, Math.min(text.length, end + 1), [
        ...steps,
        { kind: 'literal', name: word },
      ]);
      if (found !== null) return found;
    }
    for (const [name, child] of Object.entries(children)) {
      if (child.type !== 'argument') continue;
      const read = readArgument(text, at, child);
      if (read === null || read.value.trim() === '') continue;
      const found = go(child, Math.min(text.length, read.end + 1), [
        ...steps,
        { kind: 'argument', name, value: read.value },
      ]);
      if (found !== null) return found;
    }
    return null;
  };
  if (text === '') return { steps: [], whole: true, complete: false };
  const found = go(tree, 0, []);
  if (found !== null) return { steps: found, whole: true, complete: true };
  if (unfinished !== null) return { steps: unfinished, whole: true, complete: false };
  return { steps: best, whole: false, complete: false };
}
