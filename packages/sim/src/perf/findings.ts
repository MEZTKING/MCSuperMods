/**
 * The findings of reading the lines (ADR 0154 D3, B1289): what in a project's functions can slow
 * the game, each with a stable id, its function and line, a level and the keys of its words and
 * suggestion (the app words them, B1291 and B1292), never run.
 *
 * | Id | Finds |
 * |---|---|
 * | `perf.all-entities` | `@e` with no `type`, `limit`, `distance`, `tag` or box, in a function that runs every tick or often |
 * | `perf.entities-squared` | a selector over many entities inside `execute as|at` over many entities (on its line, or the function is called under one) |
 * | `perf.execute-as-all` | `execute as|at @e` with no `limit`, every tick |
 * | `perf.big-fill` | `fill`, `clone` or `setblock` loops changing more than a tenth of `max_block_modifications`, or over it (the game refuses it) |
 * | `perf.recursion` | a cycle of calls with no condition before a call on some way round |
 * | `perf.schedule-every-tick` | `schedule function` with a wait of one tick from a function it starts, or from one that runs every tick |
 * | `perf.nbt-every-tick` | `data ... entity @e|@a` (or `@s` under `execute as @e|@a`), or `nbt=` in a selector, every tick; Heavy over many entities |
 * | `perf.macro-every-tick` | a macro function called every tick |
 * | `perf.long-tick` | a tick function whose worst case runs more than {@link PERF_LONG_TICK_COMMANDS} commands |
 * | `perf.over-limit` | a run that can reach more than `max_command_sequence_length` commands (the game stops it) |
 * | `perf.load-heavy` | a load function doing big-fill work or forceloading many chunks |
 *
 * The game's own limits come from the target's game rule defaults (`GameRuleFacts.defaults`);
 * without them the checks that need one are left out and the rule is listed as known only in
 * Minecraft. The thresholds below are MSM's rule of thumb (B1290 calibrates the levels against
 * B1288's measurements in the game).
 */

import { MAX_SEQUENCE_RULE } from '../command-blocks/engine.js';
import type { SimFiles } from '../types.js';
import { lineRuns, type PerfCallGraph, perfCallGraph, scopedOverMany } from './call-graph.js';
import {
  findsMany,
  looksAtAll,
  type PerfFunction,
  type PerfLine,
  type PerfTarget,
  readPerfFunctions,
} from './read.js';
import { functionTagMembers, type PerfRate, perfStarters } from './starters.js';

/** The game rule that caps the blocks one command may change. */
export const BLOCK_MODIFICATIONS_RULE = 'max_block_modifications';

/** A tick function's worst case above this many commands is `perf.long-tick` (MSM's rule of thumb). */
export const PERF_LONG_TICK_COMMANDS = 1_000;

/** Above this many it is Heavy (MSM's rule of thumb). */
export const PERF_HEAVY_TICK_COMMANDS = 10_000;

/** A block change above this share of `max_block_modifications` is big (ADR 0154 D3). */
export const PERF_BIG_FILL_SHARE = 0.1;

/** A load function forceloading more chunks than this is heavy (MSM's rule of thumb). */
export const PERF_MANY_FORCELOADED_CHUNKS = 64;

/** The words key for a game limit the target does not give. */
export const PERF_LIMIT_ONLY_IN_MINECRAFT = 'perf.limit.only-in-minecraft';

/** The finding ids (D3), in the table's order. */
export const PERF_FINDING_IDS = Object.freeze([
  'perf.all-entities',
  'perf.entities-squared',
  'perf.execute-as-all',
  'perf.big-fill',
  'perf.recursion',
  'perf.schedule-every-tick',
  'perf.nbt-every-tick',
  'perf.macro-every-tick',
  'perf.long-tick',
  'perf.over-limit',
  'perf.load-heavy',
] as const);

export type PerfFindingId = (typeof PERF_FINDING_IDS)[number];

/** A finding's level (B1290's Light, Busy and Heavy; a finding is at least Busy). */
export type PerfFindingLevel = 'busy' | 'heavy';

/** One finding. */
export interface PerfFinding {
  readonly id: PerfFindingId;
  /** The function it is in. */
  readonly function: string;
  /** Its line in the file, from 1. */
  readonly line: number;
  /** The line's text as written. */
  readonly text: string;
  readonly level: PerfFindingLevel;
  /** How often the function runs. */
  readonly rate: PerfRate;
  /** The words key (`<id>.words`). */
  readonly words: string;
  /** The suggestion key (`<id>.suggestion`). */
  readonly suggestion: string;
  /** The numbers the words use (`blocks`, `limit`, `commands`, `chunks`, `delay`, ...). */
  readonly numbers: Readonly<Record<string, number>>;
  /** Names the words use: a selector as written, a called function, a kind named elsewhere. */
  readonly names?: Readonly<Record<string, string>>;
  /** The functions concerned beside its own (a cycle's). */
  readonly functions?: readonly string[];
}

/** The game's limits the check compares with, from the target's game rule defaults. */
export interface PerfLimits {
  readonly maxBlockModifications?: number;
  readonly maxCommandSequenceLength?: number;
  /** The rules the target does not give: known only in Minecraft. */
  readonly unknown: readonly string[];
}

/** Reads the limits from the target's `gameRules.defaults`. */
export function perfLimits(target: PerfTarget): PerfLimits {
  const defaults = target.gameRules?.defaults ?? {};
  const number = (rule: string): number | undefined => {
    const value = defaults[rule];
    return typeof value === 'number' && value > 0 ? value : undefined;
  };
  const blocks = number(BLOCK_MODIFICATIONS_RULE);
  const sequence = number(MAX_SEQUENCE_RULE);
  return {
    ...(blocks === undefined ? {} : { maxBlockModifications: blocks }),
    ...(sequence === undefined ? {} : { maxCommandSequenceLength: sequence }),
    unknown: [
      ...(blocks === undefined ? [BLOCK_MODIFICATIONS_RULE] : []),
      ...(sequence === undefined ? [MAX_SEQUENCE_RULE] : []),
    ],
  };
}

const keyed = (id: PerfFindingId) => ({ words: `${id}.words`, suggestion: `${id}.suggestion` });

/** The findings of read functions over their graph, sorted by function, line and id. */
export function perfFindings(
  functions: ReadonlyMap<string, PerfFunction>,
  graph: PerfCallGraph,
  limits: PerfLimits,
): PerfFinding[] {
  const out: PerfFinding[] = [];
  const add = (
    id: PerfFindingId,
    fn: PerfFunction,
    line: PerfLine | undefined,
    level: PerfFindingLevel,
    numbers: Record<string, number> = {},
    names?: Record<string, string>,
    others?: readonly string[],
  ): void => {
    out.push({
      id,
      function: fn.id,
      line: line?.line ?? fn.lines[0]?.line ?? 1,
      text: line?.text ?? fn.lines[0]?.text ?? '',
      level,
      rate: graph.rates.get(fn.id) ?? 'nothing',
      ...keyed(id),
      numbers,
      ...(names === undefined ? {} : { names }),
      ...(others === undefined ? {} : { functions: others }),
    });
  };
  const blockLimit = limits.maxBlockModifications;
  const bigFill = blockLimit === undefined ? undefined : blockLimit * PERF_BIG_FILL_SHARE;
  const sequence = limits.maxCommandSequenceLength;

  for (const fn of functions.values()) {
    const rate = graph.rates.get(fn.id) ?? 'nothing';
    const everyTick = rate === 'every-tick';
    const often = everyTick || rate === 'often';
    const inherited = graph.underMany.has(fn.id);
    // Load work that runs once (a function also run often is judged as that).
    const atLoad = graph.fromLoad.has(fn.id) && !often;
    const kindNamed = fn.kinds.length === 1 ? { kind: fn.kinds[0] as string } : undefined;
    for (const line of fn.lines) {
      if (!lineRuns(line)) continue;

      // perf.all-entities: an unnarrowed @e in a function that runs often.
      if (often) {
        const all = line.selectors.find((use) => looksAtAll(use.selector));
        if (all !== undefined) {
          add(
            'perf.all-entities',
            fn,
            line,
            'busy',
            {},
            { selector: all.selector.text, ...kindNamed },
          );
        }
      }

      // perf.entities-squared: many inside many.
      const outer = line.selectors.findIndex(
        (use) => (use.role === 'as' || use.role === 'at') && findsMany(use.selector),
      );
      const innerFrom = outer >= 0 ? outer + 1 : inherited ? 0 : -1;
      if (innerFrom >= 0) {
        const inner = line.selectors.slice(innerFrom).find((use) => findsMany(use.selector));
        if (inner !== undefined) {
          add(
            'perf.entities-squared',
            fn,
            line,
            often ? 'heavy' : 'busy',
            {},
            {
              ...(outer >= 0
                ? {
                    outer: (line.selectors[outer] as (typeof line.selectors)[number]).selector.text,
                  }
                : {}),
              inner: inner.selector.text,
            },
          );
        }
      }

      // perf.execute-as-all: execute as|at @e with no limit, every tick.
      if (everyTick) {
        const scope = line.scopes.find(
          (use) =>
            use.selector.kind === 'e' &&
            !use.selector.arguments.some((arg) => arg.key === 'limit' && !arg.not),
        );
        if (scope !== undefined)
          add('perf.execute-as-all', fn, line, 'busy', {}, { selector: scope.selector.text });
      }

      // perf.big-fill and perf.load-heavy.
      if (bigFill !== undefined && blockLimit !== undefined) {
        for (const change of line.blocks) {
          if (change.volume === undefined || change.volume <= bigFill) continue;
          const over = change.volume > blockLimit;
          const numbers = { blocks: change.volume, limit: blockLimit };
          if (!over && atLoad) add('perf.load-heavy', fn, line, 'busy', numbers);
          else add('perf.big-fill', fn, line, over ? 'heavy' : 'busy', numbers);
        }
      }
      if (
        atLoad &&
        line.forceload?.chunks !== undefined &&
        line.forceload.chunks > PERF_MANY_FORCELOADED_CHUNKS
      ) {
        add('perf.load-heavy', fn, line, 'busy', { chunks: line.forceload.chunks });
      }

      // perf.nbt-every-tick.
      if (everyTick) {
        // `@s` under `execute as @e|@a` reads each one's NBT, as `entity @e|@a` does.
        const scopedOverAll = line.scopes.some(
          (use) => use.role === 'as' && (use.selector.kind === 'e' || use.selector.kind === 'a'),
        );
        const read = line.nbt.find(
          (one) =>
            one.form === 'selector' ||
            one.selector.kind === 'e' ||
            one.selector.kind === 'a' ||
            (one.selector.kind === 's' && scopedOverAll),
        );
        if (read !== undefined) {
          const many = findsMany(read.selector) || scopedOverMany(line) || inherited;
          add(
            'perf.nbt-every-tick',
            fn,
            line,
            many ? 'heavy' : 'busy',
            {},
            {
              selector: read.selector.text,
            },
          );
        }
      }
    }

    // Edges: schedules every tick and macro calls every tick.
    for (const edge of graph.out.get(fn.id) ?? []) {
      const line = fn.lines.find((one) => one.line === edge.line);
      if (edge.via === 'schedule' && edge.delay !== undefined && edge.delay <= 1) {
        // The scheduled function starts this one again: the two share a group.
        const startsIt = edge.to === fn.id || graph.groups.get(edge.to) === graph.groups.get(fn.id);
        if (startsIt || everyTick) {
          add(
            'perf.schedule-every-tick',
            fn,
            line,
            'busy',
            { delay: edge.delay },
            { scheduled: edge.to },
          );
        }
      }
      if (edge.via === 'call' && everyTick && functions.get(edge.to)?.macro === true) {
        add('perf.macro-every-tick', fn, line, 'busy', {}, { called: edge.to });
      }
    }

    // perf.long-tick: a tick function's worst case.
    const starters = graph.starters.get(fn.id) ?? [];
    const tickFunction = starters.some(
      (one) => one.kind === 'tick' || (one.kind === 'enchantment' && one.everyTick),
    );
    const cost = graph.costs.get(fn.id);
    if (tickFunction && cost !== undefined && cost.commands > PERF_LONG_TICK_COMMANDS) {
      const line = fn.lines.find((one) => one.line === cost.biggestLine);
      add('perf.long-tick', fn, line, cost.commands > PERF_HEAVY_TICK_COMMANDS ? 'heavy' : 'busy', {
        commands: cost.commands,
        loop: cost.loop ? 1 : 0,
        perEntity: cost.perEntity ? 1 : 0,
        ...(cost.biggestLineCommands === undefined
          ? {}
          : { lineCommands: cost.biggestLineCommands }),
      });
    }

    // perf.over-limit: where a run starts (not a plain call), more than the game's sequence.
    const startsRuns = starters.length === 0 || starters.some((one) => one.kind !== 'call');
    if (sequence !== undefined && startsRuns && cost !== undefined && cost.commands > sequence) {
      const line = fn.lines.find((one) => one.line === cost.biggestLine);
      add('perf.over-limit', fn, line, 'heavy', { commands: cost.commands, limit: sequence });
    }
  }

  // perf.recursion: a cycle that never stops by itself.
  for (const cycle of graph.cycles) {
    if (cycle.conditional) continue;
    const first = cycle.calls[0];
    const fn = first === undefined ? undefined : functions.get(first.function);
    if (first === undefined || fn === undefined) continue;
    const line = fn.lines.find((one) => one.line === first.line);
    add(
      'perf.recursion',
      fn,
      line,
      'heavy',
      { functions: cycle.functions.length },
      undefined,
      cycle.functions,
    );
  }

  return out.sort(
    (a, b) =>
      (a.function < b.function ? -1 : a.function > b.function ? 1 : 0) ||
      a.line - b.line ||
      PERF_FINDING_IDS.indexOf(a.id) - PERF_FINDING_IDS.indexOf(b.id),
  );
}

/** Everything the reading gives for one set of lowered files. */
export interface PerfReading {
  readonly functions: ReadonlyMap<string, PerfFunction>;
  readonly graph: PerfCallGraph;
  readonly limits: PerfLimits;
  readonly findings: readonly PerfFinding[];
}

/** Reads the project's functions, their starters, graph and findings (D3; never runs anything). */
export function readPerformance(files: SimFiles, target: PerfTarget): PerfReading {
  const functions = readPerfFunctions(files, target);
  const members = functionTagMembers(files, target, functions);
  const direct = perfStarters(files, target, functions, members);
  const graph = perfCallGraph(functions, direct, members);
  const limits = perfLimits(target);
  return { functions, graph, limits, findings: perfFindings(functions, graph, limits) };
}
