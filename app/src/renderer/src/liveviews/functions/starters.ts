/**
 * **What runs when** (ADR 0151 D9; B1249): the shape of the functions graph the live views worker
 * answers (`graph.ts` builds it there, from the lowered files through `@msm/sim`'s command
 * reader), and the tree the page **What this mod does** draws from it (`whats-in-mod/parts/
 * runs.part.tsx`), in groups by what starts each function:
 *
 * - **When the world loads** and **Every tick** (the `#minecraft:load` and `#minecraft:tick`
 *   function tags), **When a player earns an advancement** (its `rewards.function`), **When an
 *   enchantment works** (its `run_function` effects), **When a player presses a dialog button**
 *   (its `run_command` actions), **When a command block runs it** (a structure's command block);
 * - **Later**: what `schedule function` lines start;
 * - **When another function runs it**: each function run by others, with who runs it;
 * - **Nothing starts this**: functions no starter reaches, through any calls.
 *
 * Under each function, what it runs (`function`, `execute … run function`, a function tag's
 * members) and schedules, as a tree; a call back to a function on the way is marked as a loop and
 * not followed, and a function already shown in the group is not expanded again (so the tree
 * grows with the functions, not with the ways to reach them). A macro line naming the function
 * with a `$(…)` "runs a function named at the time".
 *
 * Pure and sim-free: the part's chunk imports this module and never `@msm/sim`'s values (the
 * worker alone takes them, ADR 0120 D12).
 *
 * @packageDocumentation
 */

/** The live views worker's lane of the graph. */
export const RUNS_LANE = 'whats-in-mod-runs';

/** What starts a function. */
export type RunsStarter =
  | { readonly kind: 'load' }
  | { readonly kind: 'tick' }
  | { readonly kind: 'reward'; readonly advancement: string; readonly title: string }
  | {
      readonly kind: 'enchantment';
      readonly enchantment: string;
      /** The effect component it sits under (`minecraft:post_attack`). */
      readonly effect: string;
      /** Under `minecraft:tick`: every tick for each one wearing it. */
      readonly everyTick: boolean;
    }
  | { readonly kind: 'dialog'; readonly dialog: string }
  | { readonly kind: 'command_block'; readonly structure: string }
  | { readonly kind: 'call'; readonly from: string; readonly line: number; readonly tag?: string }
  | {
      readonly kind: 'schedule';
      readonly from: string;
      readonly line: number;
      /** Ticks, when the line says. */
      readonly delay?: number;
    };

/** The kinds of starter that start a function by themselves (not another function). */
export type DirectStarterKind = Exclude<RunsStarter['kind'], 'call' | 'schedule'>;

/** One function of the mod, as the graph knows it. */
export interface RunsFunction {
  readonly id: string;
  /** The first command line (without a macro's `$`), or none for an empty function. */
  readonly first?: string;
  /** The words of a comment above the first command, when the file starts with one. */
  readonly comment?: string;
  /** It has macro lines (so it needs values to run). */
  readonly macro: boolean;
  /** Command lines in it. */
  readonly lines: number;
}

/** One call or schedule from a function's line. */
export interface RunsEdge {
  readonly to: string;
  readonly line: number;
  readonly via: 'call' | 'schedule';
  /** The function tag it went through (`#ns:tag`). */
  readonly tag?: string;
  /** A schedule's delay in ticks, when the line says. */
  readonly delay?: number;
}

/** A call or schedule whose function a macro names (`function $(name)`). */
export interface RunsDynamic {
  readonly from: string;
  readonly line: number;
  readonly via: 'call' | 'schedule';
}

/** The graph the worker answers. */
export interface FunctionGraph {
  /** Every function, sorted by id. */
  readonly functions: readonly RunsFunction[];
  /** What starts each function, by id (the files' own starters first, then calls, schedules). */
  readonly starters: Readonly<Record<string, readonly RunsStarter[]>>;
  /** Each function's calls and schedules, in line order. */
  readonly out: Readonly<Record<string, readonly RunsEdge[]>>;
  readonly dynamic: readonly RunsDynamic[];
  /** The loops: each a sorted list of functions that run one another round. */
  readonly cycles: readonly (readonly string[])[];
  /** Calls to a function the mod does not have. */
  readonly missing: readonly {
    readonly from: string;
    readonly line: number;
    readonly id: string;
  }[];
}

/** The job the page asks of the worker. */
export interface FunctionGraphInput {
  /**
   * The lowered files the graph reads, as text by path: functions (`.mcfunction`), function
   * tags, advancements, enchantments and dialogs.
   */
  readonly files: Readonly<Record<string, string>>;
  /** Each structure template's `block_entities` by template id (their command blocks). */
  readonly templates: Readonly<Record<string, unknown>>;
}

/** A function in the tree. */
export interface RunsNode {
  readonly id: string;
  /** How its parent starts it: `root` for a group's own function. */
  readonly via: 'root' | 'call' | 'schedule';
  /** The parent's line that runs it. */
  readonly line?: number;
  readonly tag?: string;
  readonly delay?: number;
  /** For a root: why it is in its group, in words. */
  readonly cause?: string;
  /** A call back to a function on the way here: a loop, not followed. */
  readonly loop: boolean;
  /** Shown already in this group: not expanded again. */
  readonly shownAbove: boolean;
  /** Not expanded: the tree is deep enough here. */
  readonly deeper: boolean;
  readonly children: readonly RunsNode[];
  /** Its lines that run a function named at the time (a macro). */
  readonly dynamic: readonly RunsDynamic[];
}

/** The key of a group. */
export type RunsGroupKey =
  | 'load'
  | 'tick'
  | 'reward'
  | 'enchantment'
  | 'dialog'
  | 'command_block'
  | 'later'
  | 'called'
  | 'nothing';

/** A group of the tree. */
export interface RunsGroup {
  readonly key: RunsGroupKey;
  readonly label: string;
  readonly roots: readonly RunsNode[];
}

/** The groups' headings, in the page's order. */
export const RUNS_GROUP_LABELS: Readonly<Record<RunsGroupKey, string>> = Object.freeze({
  load: 'When the world loads',
  tick: 'Every tick',
  reward: 'When a player earns an advancement',
  enchantment: 'When an enchantment works',
  dialog: 'When a player presses a dialog button',
  command_block: 'When a command block runs it',
  later: 'Later',
  called: 'When another function runs it',
  nothing: 'Nothing starts this',
});

/** The words of a call whose function a macro names. */
export const NAMED_AT_THE_TIME = 'Runs a function named at the time';

/** How deep a tree goes before "and what it runs". */
export const RUNS_TREE_DEPTH = 12;

/** A function's name in words: its path's parts (`game/round_start` is "Game / round start"). */
export function functionWords(id: string): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  const words = path
    .split('/')
    .filter((part) => part !== '')
    .map((part) => part.replace(/[_.-]+/g, ' ').trim())
    .filter((part) => part !== '')
    .join(' / ');
  return words === '' ? id : words.charAt(0).toUpperCase() + words.slice(1);
}

/** Any other id's name in words: its last part (`minecraft:post_attack` is "post attack"). */
function idWords(id: string): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  const last =
    path
      .split('/')
      .filter((part) => part !== '')
      .pop() ?? path;
  return last.replace(/[_.-]+/g, ' ').trim() || id;
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A delay in ticks in words ("1 second", "5 ticks"). */
export function delayWords(ticks: number | undefined): string {
  if (ticks === undefined) return 'some time';
  if (ticks % 20 === 0 && ticks > 0) {
    const seconds = ticks / 20;
    return `${seconds.toLocaleString('en-GB')} ${seconds === 1 ? 'second' : 'seconds'}`;
  }
  return `${ticks.toLocaleString('en-GB')} ${ticks === 1 ? 'tick' : 'ticks'}`;
}

/** Why a root is in its group, in words. */
export function starterWords(starter: RunsStarter): string {
  switch (starter.kind) {
    case 'load':
      return 'When the world loads, and after each reload.';
    case 'tick':
      return 'Every tick, 20 times a second.';
    case 'reward':
      return `When a player earns “${starter.title}”.`;
    case 'enchantment':
      return starter.everyTick
        ? `Every tick for each one wearing or holding something with the ${capital(idWords(starter.enchantment))} enchantment.`
        : `When the ${capital(idWords(starter.enchantment))} enchantment’s ${idWords(starter.effect)} effect happens.`;
    case 'dialog':
      return `When a player presses a button of the ${capital(idWords(starter.dialog))} dialog.`;
    case 'command_block':
      return `When a command block in the building ${capital(idWords(starter.structure))} runs.`;
    case 'schedule':
      return `${functionWords(starter.from)} schedules it ${delayWords(starter.delay)} later.`;
    case 'call':
      return `${functionWords(starter.from)} runs it.`;
  }
}

/** The direct starters' groups, in order. */
const DIRECT_GROUPS: readonly DirectStarterKind[] = Object.freeze([
  'load',
  'tick',
  'reward',
  'enchantment',
  'dialog',
  'command_block',
]);

/** The functions every direct starter reaches through calls and schedules. */
export function reachedFunctions(graph: FunctionGraph): Set<string> {
  const reached = new Set<string>();
  const stack: string[] = [];
  for (const fn of graph.functions) {
    const direct = (graph.starters[fn.id] ?? []).some(
      (starter) => starter.kind !== 'call' && starter.kind !== 'schedule',
    );
    if (direct) {
      reached.add(fn.id);
      stack.push(fn.id);
    }
  }
  while (stack.length > 0) {
    const id = stack.pop() as string;
    for (const edge of graph.out[id] ?? []) {
      if (reached.has(edge.to)) continue;
      reached.add(edge.to);
      stack.push(edge.to);
    }
  }
  return reached;
}

/** The names of a list in words ("A, B and C"). */
function listWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** Who runs a function, in words, or `undefined` when nothing does. */
export function calledByWords(starters: readonly RunsStarter[]): string | undefined {
  const callers = [
    ...new Set(
      starters
        .filter((starter) => starter.kind === 'call' || starter.kind === 'schedule')
        .map((starter) => functionWords((starter as { from: string }).from)),
    ),
  ].sort();
  if (callers.length === 0) return undefined;
  const shown =
    callers.length > 5 ? [...callers.slice(0, 5), `${callers.length - 5} more`] : callers;
  return `Run by ${listWords(shown)}.`;
}

/**
 * The tree's groups from a graph, empty groups left out. Each group expands a function the first
 * time it shows and marks the rest (`shownAbove`); a call back to a function on the way is a loop.
 */
export function runsTree(graph: FunctionGraph, depth = RUNS_TREE_DEPTH): RunsGroup[] {
  const dynamicOf = new Map<string, RunsDynamic[]>();
  for (const one of graph.dynamic) {
    const list = dynamicOf.get(one.from);
    if (list === undefined) dynamicOf.set(one.from, [one]);
    else list.push(one);
  }

  const expand = (
    id: string,
    head: Pick<RunsNode, 'via' | 'line' | 'tag' | 'delay' | 'cause'>,
    path: Set<string>,
    shown: Set<string>,
    level: number,
  ): RunsNode => {
    const base = {
      id,
      ...head,
      dynamic: [] as RunsDynamic[],
      children: [] as RunsNode[],
    };
    if (path.has(id)) return { ...base, loop: true, shownAbove: false, deeper: false };
    if (shown.has(id)) return { ...base, loop: false, shownAbove: true, deeper: false };
    const edges = graph.out[id] ?? [];
    const dynamic = dynamicOf.get(id) ?? [];
    if (level >= depth && (edges.length > 0 || dynamic.length > 0)) {
      return { ...base, loop: false, shownAbove: false, deeper: true };
    }
    shown.add(id);
    path.add(id);
    const children = edges.map((edge) =>
      expand(
        edge.to,
        {
          via: edge.via,
          line: edge.line,
          ...(edge.tag === undefined ? {} : { tag: edge.tag }),
          ...(edge.delay === undefined ? {} : { delay: edge.delay }),
        },
        path,
        shown,
        level + 1,
      ),
    );
    path.delete(id);
    return { ...base, dynamic, children, loop: false, shownAbove: false, deeper: false };
  };

  const groups: RunsGroup[] = [];
  for (const key of DIRECT_GROUPS) {
    const shown = new Set<string>();
    const roots: RunsNode[] = [];
    for (const fn of graph.functions) {
      for (const starter of graph.starters[fn.id] ?? []) {
        if (starter.kind !== key) continue;
        roots.push(
          expand(fn.id, { via: 'root', cause: starterWords(starter) }, new Set(), shown, 0),
        );
      }
    }
    if (roots.length > 0) groups.push({ key, label: RUNS_GROUP_LABELS[key], roots });
  }

  // Later: every function a schedule starts, with what it runs then.
  const later = new Set<string>();
  const laterRoots: RunsNode[] = [];
  for (const fn of graph.functions) {
    for (const starter of graph.starters[fn.id] ?? []) {
      if (starter.kind !== 'schedule') continue;
      laterRoots.push(
        expand(fn.id, { via: 'root', cause: starterWords(starter) }, new Set(), later, 0),
      );
    }
  }
  if (laterRoots.length > 0)
    groups.push({ key: 'later', label: RUNS_GROUP_LABELS.later, roots: laterRoots });

  // Run by others: each function another one runs, with who; its calls are in the trees above.
  const reached = reachedFunctions(graph);
  const called: RunsNode[] = [];
  const nothing: RunsNode[] = [];
  const flat = (id: string, cause: string): RunsNode => ({
    id,
    via: 'root',
    cause,
    loop: false,
    shownAbove: false,
    deeper: false,
    children: [],
    dynamic: dynamicOf.get(id) ?? [],
  });
  for (const fn of graph.functions) {
    const starters = graph.starters[fn.id] ?? [];
    const by = calledByWords(starters.filter((starter) => starter.kind === 'call'));
    if (!reached.has(fn.id)) {
      const callers = calledByWords(starters);
      nothing.push(
        flat(
          fn.id,
          callers === undefined
            ? 'No load or tick list, advancement, enchantment, dialog, command block or other function runs it.'
            : `${callers.replace(/\.$/, '')}, which nothing starts.`,
        ),
      );
    } else if (by !== undefined) {
      called.push(flat(fn.id, by));
    }
  }
  if (called.length > 0)
    groups.push({ key: 'called', label: RUNS_GROUP_LABELS.called, roots: called });
  if (nothing.length > 0)
    groups.push({ key: 'nothing', label: RUNS_GROUP_LABELS.nothing, roots: nothing });
  return groups;
}

/** The functions in a loop, for the marks on the tree. */
export function loopedFunctions(graph: FunctionGraph): Set<string> {
  return new Set(graph.cycles.flat());
}
