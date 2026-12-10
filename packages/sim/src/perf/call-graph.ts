/**
 * The call graph of a project's functions (ADR 0154 D2, D3; B1289): who calls and schedules
 * whom, from the read lines; the cycles, each with or without a condition before its calls; how
 * often each function can run (its rate, from its starters through the calls); and the worst
 * case of one call: the commands it runs through every call it makes, each loop counted once and
 * marked, never run.
 *
 * - **Edges:** a `function` line (also under `execute ... run` and `if function`) calls; a
 *   function tag calls each member; `schedule function` schedules. A line the game would not read,
 *   or one after a `return` that always ends the function, makes none.
 * - **Rates:** a call gives the callee its caller's rate; a schedule from a function running every
 *   tick or often is `often`; a function scheduled again by itself (or through what it starts) is
 *   `often`. With no starter at all a function's rate is `nothing`.
 * - **Worst case:** a function's commands are its lines that run plus, for each call line, the
 *   callee's worst case (each member of a tag); the functions of one cycle are counted once,
 *   together, and marked `loop`. A call under `execute as|at` over many entities is counted once
 *   and marked `perEntity`. Schedules are later ticks and do not count.
 */

import { findsMany, type PerfFunction, type PerfLine } from './read.js';
import {
  type FunctionTagMembers,
  PERF_RATES,
  type PerfRate,
  type PerfStarter,
  rateRank,
  starterRate,
} from './starters.js';

/** One call or schedule from a line. */
export interface PerfEdge {
  readonly from: string;
  readonly to: string;
  readonly line: number;
  readonly via: 'call' | 'schedule';
  /** The function tag it went through (`#ns:tag`). */
  readonly tag?: string;
  /** A condition stands before it (`execute if|unless`, a conditional `return` above). */
  readonly conditional: boolean;
  /** Made under `execute as|at` over many entities on its line. */
  readonly underMany: boolean;
  /** Called with macro arguments. */
  readonly withArguments: boolean;
  /** A schedule's delay in ticks, when the line says. */
  readonly delay?: number;
}

/** A call to a function the project does not have. */
export interface PerfMissing {
  readonly from: string;
  readonly line: number;
  readonly id: string;
}

/** A cycle of calls. */
export interface PerfCycle {
  /** Its functions, sorted. */
  readonly functions: readonly string[];
  /** Whether every way round has a condition before a call (`false`: it never stops by itself). */
  readonly conditional: boolean;
  /** The call lines that close it, sorted by function and line. */
  readonly calls: readonly { readonly function: string; readonly line: number }[];
}

/** The worst case of one call of a function (never run; read). */
export interface PerfCost {
  /** Commands it runs through all its calls, each loop once. */
  readonly commands: number;
  /** Blocks its fills, clones and setblocks change, where their boxes are known. */
  readonly blocks: number;
  /** Some block change's size is not known (a macro, local coordinates, `place`). */
  readonly blocksUnknown: boolean;
  /** A loop is on the way (counted once). */
  readonly loop: boolean;
  /** A call on the way runs for each of many entities (counted once). */
  readonly perEntity: boolean;
  /** Its line with the largest share, and that share. */
  readonly biggestLine?: number;
  readonly biggestLineCommands?: number;
}

/** The graph: edges, starters, rates, cycles and costs. */
export interface PerfCallGraph {
  readonly edges: readonly PerfEdge[];
  /** Edges out of each function, in line order. */
  readonly out: ReadonlyMap<string, readonly PerfEdge[]>;
  /** Every starter of each function (the files' own, then calls and schedules), for every function. */
  readonly starters: ReadonlyMap<string, readonly PerfStarter[]>;
  readonly rates: ReadonlyMap<string, PerfRate>;
  readonly cycles: readonly PerfCycle[];
  readonly costs: ReadonlyMap<string, PerfCost>;
  /** Functions called under `execute as|at` over many entities (on the way from any caller). */
  readonly underMany: ReadonlySet<string>;
  /** Functions run by the load tag, directly or through calls. */
  readonly fromLoad: ReadonlySet<string>;
  readonly missing: readonly PerfMissing[];
  /**
   * Each function's group: functions that start one another through calls and schedules share
   * one number (a strongly connected component), so `a` started by `b` starts `b` again when
   * their numbers match.
   */
  readonly groups: ReadonlyMap<string, number>;
}

/** Whether a line runs at all (reads, and is reached). */
export const lineRuns = (line: PerfLine): boolean => line.reads !== 'error' && line.reachable;

/** Whether a line's scopes run what follows for each of many entities. */
export const scopedOverMany = (line: PerfLine): boolean =>
  line.scopes.some((use) => findsMany(use.selector));

/** Strongly connected components (Tarjan, without recursion), in reverse topological order. */
export function stronglyConnected(
  nodes: readonly string[],
  next: (node: string) => readonly string[],
): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const out: string[][] = [];
  let counter = 0;
  for (const root of nodes) {
    if (index.has(root)) continue;
    const work: { node: string; children: readonly string[]; at: number }[] = [];
    const enter = (node: string): void => {
      index.set(node, counter);
      low.set(node, counter);
      counter += 1;
      stack.push(node);
      onStack.add(node);
      work.push({ node, children: next(node), at: 0 });
    };
    enter(root);
    while (work.length > 0) {
      const top = work[work.length - 1] as (typeof work)[number];
      if (top.at < top.children.length) {
        const child = top.children[top.at] as string;
        top.at += 1;
        if (!index.has(child)) enter(child);
        else if (onStack.has(child)) {
          low.set(top.node, Math.min(low.get(top.node) as number, index.get(child) as number));
        }
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent !== undefined) {
        low.set(parent.node, Math.min(low.get(parent.node) as number, low.get(top.node) as number));
      }
      if (low.get(top.node) === index.get(top.node)) {
        const component: string[] = [];
        for (;;) {
          const one = stack.pop() as string;
          onStack.delete(one);
          component.push(one);
          if (one === top.node) break;
        }
        out.push(component.sort());
      }
    }
  }
  return out;
}

const cap = (n: number): number => Math.min(n, Number.MAX_SAFE_INTEGER);

/** Builds the graph from the read functions, their direct starters and the tag resolver. */
export function perfCallGraph(
  functions: ReadonlyMap<string, PerfFunction>,
  direct: ReadonlyMap<string, readonly PerfStarter[]>,
  members: FunctionTagMembers,
): PerfCallGraph {
  const ids = [...functions.keys()].sort();
  const edges: PerfEdge[] = [];
  const out = new Map<string, PerfEdge[]>(ids.map((id) => [id, []]));
  const missing: PerfMissing[] = [];
  const targetsOf = (id: string, tag: boolean, from: string, line: number): string[] => {
    if (tag) {
      const list = members(id);
      if (list === undefined) missing.push({ from, line, id });
      return (list ?? []).filter((one) => functions.has(one));
    }
    if (!functions.has(id)) {
      missing.push({ from, line, id });
      return [];
    }
    return [id];
  };
  for (const id of ids) {
    const fn = functions.get(id) as PerfFunction;
    const list = out.get(id) as PerfEdge[];
    for (const line of fn.lines) {
      if (!lineRuns(line)) continue;
      const many = scopedOverMany(line);
      for (const call of line.calls) {
        if (call.id === undefined) continue;
        for (const to of targetsOf(call.id, call.tag, id, line.line)) {
          const edge: PerfEdge = {
            from: id,
            to,
            line: line.line,
            via: 'call',
            ...(call.tag ? { tag: call.id } : {}),
            conditional: line.guarded,
            underMany: many,
            withArguments: call.withArguments,
          };
          edges.push(edge);
          list.push(edge);
        }
      }
      for (const schedule of line.schedules) {
        if (schedule.clear || schedule.id === undefined) continue;
        for (const to of targetsOf(schedule.id, schedule.tag, id, line.line)) {
          const edge: PerfEdge = {
            from: id,
            to,
            line: line.line,
            via: 'schedule',
            ...(schedule.tag ? { tag: schedule.id } : {}),
            conditional: line.guarded,
            underMany: many,
            withArguments: false,
            ...(schedule.delay === undefined ? {} : { delay: schedule.delay }),
          };
          edges.push(edge);
          list.push(edge);
        }
      }
    }
  }

  // Starters: the files' own, then each call and schedule.
  const starters = new Map<string, PerfStarter[]>(
    ids.map((id) => [id, [...(direct.get(id) ?? [])]]),
  );
  for (const edge of edges) {
    (starters.get(edge.to) as PerfStarter[]).push(
      edge.via === 'call'
        ? {
            kind: 'call',
            from: edge.from,
            line: edge.line,
            ...(edge.tag === undefined ? {} : { tag: edge.tag }),
          }
        : {
            kind: 'schedule',
            from: edge.from,
            line: edge.line,
            ...(edge.delay === undefined ? {} : { delay: edge.delay }),
          },
    );
  }

  const calls = (id: string): readonly string[] =>
    (out.get(id) ?? []).filter((edge) => edge.via === 'call').map((edge) => edge.to);
  const all = (id: string): readonly string[] => (out.get(id) ?? []).map((edge) => edge.to);

  // Rates: a fixpoint from the direct starters through calls and schedules.
  const everything = stronglyConnected(ids, all);
  const componentOf = new Map<string, number>();
  everything.forEach((component, n) => {
    for (const one of component) componentOf.set(one, n);
  });
  const reschedules = new Set<number>();
  for (const edge of edges) {
    if (edge.via !== 'schedule') continue;
    const n = componentOf.get(edge.from) as number;
    if (n === componentOf.get(edge.to)) reschedules.add(n);
  }
  const rank = new Map<string, number>();
  const queue: string[] = [];
  for (const id of ids) {
    let best = 0;
    for (const starter of direct.get(id) ?? []) {
      const rate = starterRate(starter);
      if (rate !== undefined) best = Math.max(best, rateRank(rate));
    }
    rank.set(id, best);
    if (best > 0) queue.push(id);
  }
  const often = rateRank('often');
  while (queue.length > 0) {
    const from = queue.shift() as string;
    const have = rank.get(from) as number;
    for (const edge of out.get(from) ?? []) {
      const give = edge.via === 'schedule' ? Math.min(have, often) : have;
      if (give > (rank.get(edge.to) as number)) {
        rank.set(edge.to, give);
        queue.push(edge.to);
      }
    }
  }
  // A function scheduled again by itself, once started, runs often.
  for (const id of ids) {
    const n = componentOf.get(id) as number;
    if (reschedules.has(n) && (rank.get(id) as number) > 0 && (rank.get(id) as number) < often) {
      rank.set(id, often);
      queue.push(id);
    }
  }
  while (queue.length > 0) {
    const from = queue.shift() as string;
    const have = rank.get(from) as number;
    for (const edge of out.get(from) ?? []) {
      const give = edge.via === 'schedule' ? Math.min(have, often) : have;
      if (give > (rank.get(edge.to) as number)) {
        rank.set(edge.to, give);
        queue.push(edge.to);
      }
    }
  }
  const rates = new Map<string, PerfRate>(
    ids.map((id) => [id, PERF_RATES[rank.get(id) as number] as PerfRate]),
  );

  // Cycles of calls, and the ones with no condition on some way round.
  const cycles: PerfCycle[] = [];
  const callComponents = stronglyConnected(ids, calls);
  const isCycle = (
    component: readonly string[],
    next: (id: string) => readonly string[],
  ): boolean =>
    component.length > 1 || next(component[0] as string).includes(component[0] as string);
  const unguarded = (id: string): readonly string[] =>
    (out.get(id) ?? [])
      .filter((edge) => edge.via === 'call' && !edge.conditional)
      .map((edge) => edge.to);
  const closing = (component: readonly string[], onlyUnguarded: boolean): PerfCycle['calls'] => {
    const inside = new Set(component);
    const lines: { function: string; line: number }[] = [];
    const seen = new Set<string>();
    for (const id of component) {
      for (const edge of out.get(id) ?? []) {
        if (edge.via !== 'call' || !inside.has(edge.to)) continue;
        if (onlyUnguarded && edge.conditional) continue;
        const key = `${id}\n${edge.line}`;
        if (seen.has(key)) continue;
        seen.add(key);
        lines.push({ function: id, line: edge.line });
      }
    }
    return lines;
  };
  for (const component of callComponents) {
    if (!isCycle(component, calls)) continue;
    const inside = new Set(component);
    const loose = stronglyConnected(component, (id) =>
      unguarded(id).filter((to) => inside.has(to)),
    ).filter((one) => isCycle(one, unguarded));
    if (loose.length === 0) {
      cycles.push({ functions: component, conditional: true, calls: closing(component, false) });
    } else {
      for (const one of loose)
        cycles.push({ functions: one, conditional: false, calls: closing(one, true) });
    }
  }
  cycles.sort((a, b) => ((a.functions[0] as string) < (b.functions[0] as string) ? -1 : 1));

  // Under many entities: called under a scope over many, or by a function that is.
  const underMany = new Set<string>();
  const manyQueue: string[] = [];
  for (const edge of edges) {
    if (edge.via === 'call' && edge.underMany && !underMany.has(edge.to)) {
      underMany.add(edge.to);
      manyQueue.push(edge.to);
    }
  }
  while (manyQueue.length > 0) {
    const from = manyQueue.shift() as string;
    for (const to of calls(from)) {
      if (!underMany.has(to)) {
        underMany.add(to);
        manyQueue.push(to);
      }
    }
  }

  // From the load tag, through calls.
  const fromLoad = new Set<string>();
  const loadQueue: string[] = [];
  for (const id of ids) {
    if ((direct.get(id) ?? []).some((starter) => starter.kind === 'load')) {
      fromLoad.add(id);
      loadQueue.push(id);
    }
  }
  while (loadQueue.length > 0) {
    const from = loadQueue.shift() as string;
    for (const to of calls(from)) {
      if (!fromLoad.has(to)) {
        fromLoad.add(to);
        loadQueue.push(to);
      }
    }
  }

  // Worst case: components in reverse topological order (callees first).
  const costs = new Map<string, PerfCost>();
  const componentCost = new Map<number, PerfCost>();
  const callComponentOf = new Map<string, number>();
  callComponents.forEach((component, n) => {
    for (const one of component) callComponentOf.set(one, n);
  });
  callComponents.forEach((component, n) => {
    const inside = new Set(component);
    let commands = 0;
    let blocks = 0;
    let blocksUnknown = false;
    let loop = isCycle(component, calls);
    let perEntity = false;
    const biggest = new Map<string, { line: number; commands: number }>();
    for (const id of component) {
      const fn = functions.get(id) as PerfFunction;
      const byLine = new Map<number, PerfEdge[]>();
      for (const edge of out.get(id) ?? []) {
        if (edge.via !== 'call') continue;
        const list = byLine.get(edge.line);
        if (list === undefined) byLine.set(edge.line, [edge]);
        else list.push(edge);
      }
      for (const line of fn.lines) {
        if (!lineRuns(line)) continue;
        let share = 1;
        for (const change of line.blocks) {
          if (change.volume === undefined) blocksUnknown = true;
          else blocks = cap(blocks + change.volume);
        }
        for (const edge of byLine.get(line.line) ?? []) {
          if (edge.underMany) perEntity = true;
          if (inside.has(edge.to)) continue;
          const callee = componentCost.get(callComponentOf.get(edge.to) as number) as PerfCost;
          share = cap(share + callee.commands);
          blocks = cap(blocks + callee.blocks);
          blocksUnknown ||= callee.blocksUnknown;
          loop ||= callee.loop;
          perEntity ||= callee.perEntity;
        }
        commands = cap(commands + share);
        const best = biggest.get(id);
        if (best === undefined || share > best.commands) {
          biggest.set(id, { line: line.line, commands: share });
        }
      }
    }
    componentCost.set(n, { commands, blocks, blocksUnknown, loop, perEntity });
    for (const id of component) {
      const best = biggest.get(id);
      costs.set(id, {
        commands,
        blocks,
        blocksUnknown,
        loop,
        perEntity,
        ...(best === undefined
          ? {}
          : { biggestLine: best.line, biggestLineCommands: best.commands }),
      });
    }
  });

  return {
    edges,
    out,
    starters,
    rates,
    cycles,
    costs,
    underMany,
    fromLoad,
    missing,
    groups: componentOf,
  };
}
