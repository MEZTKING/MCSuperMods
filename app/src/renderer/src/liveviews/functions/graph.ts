/**
 * **What runs when**'s graph (ADR 0151 D9; B1249), built in the live views worker from the
 * lowered files by `@msm/sim`'s command reader, the one Try it runs: each function's lines read
 * by `readPerfFunctions` (the engine's own `compileLine` and `lineSupport`), what starts them by
 * `perfStarters` (the load and tick tags, advancement rewards, enchantment `run_function`
 * effects, dialog `run_command` actions) and the calls and schedules by `perfCallGraph`
 * (`function`, `execute … run function`, function tags naming tags, `schedule function`), with
 * its loops. This module adds what the reading for ADR 0154 does not need: command blocks in a
 * structure template (their `Command`), a dialog's text click events (`action: run_command`),
 * the advancements' titles, the calls a macro names, and each function's first line and comment.
 *
 * Imported only by `worker.ts` (and tests): the page's chunk takes the types from `starters.ts`.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import {
  COMMAND_BLOCK_ENTITY_ID,
  functionTagMembers,
  type PerfTarget,
  parseSnbt,
  perfCallGraph,
  perfStarters,
  readAdvancements,
  readPerfFunctions,
  readPerfLine,
  readTemplateBlockEntities,
  type SimFiles,
} from '@msm/sim';
import type {
  FunctionGraph,
  FunctionGraphInput,
  RunsDynamic,
  RunsEdge,
  RunsFunction,
  RunsStarter,
} from './starters';

const isObject = (value: unknown): value is JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const normalise = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** The functions a command line runs or schedules (a dialog's or a command block's). */
function lineCalls(command: string): { id: string; tag: boolean; via: 'call' | 'schedule' }[] {
  const text = command.trim().replace(/^\//, '');
  if (text === '') return [];
  const read = readPerfLine(text, 1, false);
  if (read.reads === 'error') return [];
  const out: { id: string; tag: boolean; via: 'call' | 'schedule' }[] = [];
  for (const call of read.calls) {
    if (call.id !== undefined) out.push({ id: call.id, tag: call.tag, via: 'call' });
  }
  for (const schedule of read.schedules) {
    if (!schedule.clear && schedule.id !== undefined) {
      out.push({ id: schedule.id, tag: schedule.tag, via: 'schedule' });
    }
  }
  return out;
}

/** Calls `visit` on every object inside `value`. */
function walk(value: unknown, visit: (object: JsonObject) => void): void {
  if (Array.isArray(value)) {
    for (const one of value) walk(one, visit);
    return;
  }
  if (!isObject(value)) return;
  visit(value);
  for (const one of Object.values(value)) walk(one, visit);
}

/** The first command line and the comment above it, from a function file's text. */
function firstLines(text: string): { first?: string; comment?: string } {
  const comments: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') continue;
    if (line.startsWith('#')) {
      const words = line.replace(/^#+>?\s*/, '').trim();
      if (/[A-Za-z]/.test(words)) comments.push(words);
      continue;
    }
    const first = line.startsWith('$') ? line.slice(1) : line;
    return comments.length === 0 ? { first } : { first, comment: comments[0] as string };
  }
  return comments.length === 0 ? {} : { comment: comments[0] as string };
}

/**
 * The graph of the functions in `input` for a target's folders. Pure: the same files give the
 * same graph.
 */
export function functionGraph(input: FunctionGraphInput, target: PerfTarget): FunctionGraph {
  const files: SimFiles = new Map(Object.entries(input.files));
  const functions = readPerfFunctions(files, target);
  const members = functionTagMembers(files, target, functions);
  const direct = perfStarters(files, target, functions, members);
  const advancements = readAdvancements(files, target);

  // What the files start beyond what the reading for ADR 0154 knows.
  const extra = new Map<string, RunsStarter[]>();
  const add = (id: string, starter: RunsStarter): void => {
    if (!functions.has(id)) return;
    const list = extra.get(id);
    if (list === undefined) extra.set(id, [starter]);
    else list.push(starter);
  };
  const startAll = (command: string, starter: RunsStarter): void => {
    for (const call of lineCalls(command)) {
      const ids = call.tag ? (members(call.id) ?? []) : [normalise(call.id)];
      for (const id of ids) add(id, starter);
    }
  };
  // A dialog's text click events (`click_event: { action: 'run_command' }`); its actions
  // (`type: run_command`) are `perfStarters`'.
  const dialogFolder = target.folders.data.dialog;
  if (dialogFolder !== undefined) {
    const pattern = new RegExp(`^data/([a-z0-9_.-]+)/${dialogFolder}/(.+)\\.json$`);
    for (const path of Object.keys(input.files).sort()) {
      const match = pattern.exec(path);
      if (match === null) continue;
      let json: Json;
      try {
        json = JSON.parse(input.files[path] as string) as Json;
      } catch {
        continue;
      }
      const dialog = `${match[1]}:${match[2]}`;
      walk(json, (object) => {
        if (object.action !== 'run_command' && object.action !== 'minecraft:run_command') return;
        if (typeof object.command === 'string')
          startAll(object.command, { kind: 'dialog', dialog });
      });
    }
  }
  // Command blocks in structure templates.
  for (const structure of Object.keys(input.templates).sort()) {
    for (const entity of readTemplateBlockEntities(input.templates[structure], parseSnbt)) {
      const command = entity.data.Command;
      const id = entity.data.id;
      if (typeof command !== 'string') continue;
      if (typeof id === 'string' && normalise(id) !== COMMAND_BLOCK_ENTITY_ID) continue;
      startAll(command, { kind: 'command_block', structure });
    }
  }

  const graph = perfCallGraph(functions, direct, members);

  const ids = [...functions.keys()].sort();
  const starters: Record<string, RunsStarter[]> = {};
  const out: Record<string, RunsEdge[]> = {};
  const dynamic: RunsDynamic[] = [];
  const list: RunsFunction[] = [];
  const decoder = new TextDecoder();
  const folder = target.folders.data.function;
  for (const id of ids) {
    const fn = functions.get(id);
    if (fn === undefined) continue;
    const colon = id.indexOf(':');
    const raw = files.get(`data/${id.slice(0, colon)}/${folder}/${id.slice(colon + 1)}.mcfunction`);
    const text = raw === undefined ? '' : typeof raw === 'string' ? raw : decoder.decode(raw);
    list.push({ id, ...firstLines(text), macro: fn.macro, lines: fn.lines.length });
    const own: RunsStarter[] = [];
    for (const starter of graph.starters.get(id) ?? []) {
      switch (starter.kind) {
        case 'load':
        case 'tick':
          own.push({ kind: starter.kind });
          break;
        case 'reward': {
          const advancement = advancements.get(starter.advancement);
          own.push({
            kind: 'reward',
            advancement: starter.advancement,
            title:
              advancement === undefined || advancement.title === starter.advancement
                ? starter.advancement
                : advancement.title,
          });
          break;
        }
        default:
          own.push(starter);
      }
    }
    // The extra direct starters go before the calls and schedules.
    const firstLater = own.findIndex((one) => one.kind === 'call' || one.kind === 'schedule');
    const at = firstLater < 0 ? own.length : firstLater;
    own.splice(at, 0, ...(extra.get(id) ?? []));
    starters[id] = own;
    out[id] = (graph.out.get(id) ?? []).map((edge) => ({
      to: edge.to,
      line: edge.line,
      via: edge.via,
      ...(edge.tag === undefined ? {} : { tag: edge.tag }),
      ...(edge.delay === undefined ? {} : { delay: edge.delay }),
    }));
    for (const line of fn.lines) {
      if (line.reads === 'error' || !line.reachable) continue;
      for (const call of line.calls) {
        if (call.id === undefined) dynamic.push({ from: id, line: line.line, via: 'call' });
      }
      for (const schedule of line.schedules) {
        if (!schedule.clear && schedule.id === undefined) {
          dynamic.push({ from: id, line: line.line, via: 'schedule' });
        }
      }
    }
  }
  return {
    functions: list,
    starters,
    out,
    dynamic,
    cycles: graph.cycles.map((cycle) => [...cycle.functions]),
    missing: graph.missing.map((one) => ({ ...one })),
  };
}
