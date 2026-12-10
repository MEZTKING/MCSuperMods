/**
 * What starts each function (ADR 0154 D2, B1289), from the lowered files: the function tags the
 * game runs by itself (`#minecraft:load` when the world loads, `#minecraft:tick` every tick),
 * advancements' `rewards.function`, enchantments' `run_function` effects (an effect under a
 * `tick` component runs every tick for each one wearing it) and dialogs' `run_command` actions.
 * Calls and schedules from other functions are added by the call graph (`call-graph.ts`).
 *
 * Written for this check while ADR 0151's B1249 (`liveviews/functions/starters.ts`, in the app)
 * is not merged; when that graph moves into `@msm/sim`, one of the two goes.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { LOAD_TAG, TICK_TAG } from '../commands/functions.js';
import type { DataLookup } from '../tags/api.js';
import { createTagResolver } from '../tags/resolve.js';
import type { SimFiles } from '../types.js';
import {
  commandTokens,
  type PerfCall,
  type PerfFunction,
  type PerfTarget,
  readPerfLine,
} from './read.js';

/** How often a function can run (D2). */
export type PerfRate = 'every-tick' | 'often' | 'once' | 'nothing';

/** The rates from least to most. */
export const PERF_RATES: readonly PerfRate[] = Object.freeze([
  'nothing',
  'once',
  'often',
  'every-tick',
]);

/** Ranks a rate (`nothing` 0 to `every-tick` 3). */
export const rateRank = (rate: PerfRate): number => PERF_RATES.indexOf(rate);

/** One thing that starts a function. */
export type PerfStarter =
  | { readonly kind: 'load'; readonly tag: string }
  | { readonly kind: 'tick'; readonly tag: string }
  | { readonly kind: 'reward'; readonly advancement: string }
  | {
      readonly kind: 'enchantment';
      readonly enchantment: string;
      /** The effect component it sits under (`minecraft:tick`, `minecraft:post_attack`, ...). */
      readonly effect: string;
      readonly everyTick: boolean;
    }
  | { readonly kind: 'dialog'; readonly dialog: string }
  | {
      readonly kind: 'call';
      readonly from: string;
      readonly line: number;
      /** Through a function tag (`#ns:tag`). */
      readonly tag?: string;
    }
  | {
      readonly kind: 'schedule';
      readonly from: string;
      readonly line: number;
      /** Ticks, when the line says. */
      readonly delay?: number;
    };

/** The rate a starter gives by itself (calls and schedules take their caller's). */
export function starterRate(starter: PerfStarter): PerfRate | undefined {
  switch (starter.kind) {
    case 'tick':
      return 'every-tick';
    case 'enchantment':
      return starter.everyTick ? 'every-tick' : 'once';
    case 'load':
    case 'reward':
    case 'dialog':
      return 'once';
    default:
      return undefined;
  }
}

const decoder = new TextDecoder();

function readJson(raw: string | Uint8Array | undefined): Json | undefined {
  if (raw === undefined) return undefined;
  try {
    return JSON.parse(typeof raw === 'string' ? raw : decoder.decode(raw)) as Json;
  } catch {
    return undefined;
  }
}

const isObject = (value: Json | undefined): value is JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const normalise = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** A function tag's members in order, or `undefined` when the game would drop it. */
export type FunctionTagMembers = (tag: string) => readonly string[] | undefined;

/** Resolves function tags from the project's own files (`#` left off the id). */
export function functionTagMembers(
  files: SimFiles,
  target: PerfTarget,
  functions: ReadonlyMap<string, PerfFunction>,
): FunctionTagMembers {
  const { tags, function: folder } = target.folders.data;
  if (tags === undefined || folder === undefined) return () => undefined;
  const lookup: DataLookup = (wanted, one) => {
    const colon = one.indexOf(':');
    const ns = colon < 0 ? 'minecraft' : one.slice(0, colon);
    const path = colon < 0 ? one : one.slice(colon + 1);
    return readJson(files.get(`data/${ns}/${wanted}/${path}.json`));
  };
  const resolve = createTagResolver(lookup, {
    tagsFolder: tags,
    exists: (_registry, member) => functions.has(member),
  });
  const cache = new Map<string, readonly string[] | undefined>();
  return (tag) => {
    const id = normalise(tag.replace(/^#/, ''));
    if (cache.has(id)) return cache.get(id);
    const resolved = resolve(folder, id);
    const members = resolved.dropped ? undefined : resolved.members.map((member) => member.id);
    cache.set(id, members);
    return members;
  };
}

/** Files of one data folder, by id, sorted by path. */
function filesOf(files: SimFiles, folder: string | undefined): [string, Json][] {
  if (folder === undefined) return [];
  const pattern = new RegExp(`^data/([a-z0-9_.-]+)/${folder}/(.+)\\.json$`);
  const out: [string, Json][] = [];
  for (const path of [...files.keys()].sort()) {
    const match = pattern.exec(path);
    if (match === null) continue;
    const json = readJson(files.get(path));
    if (json !== undefined) out.push([`${match[1]}:${match[2]}`, json]);
  }
  return out;
}

/** Calls `visit` on every object inside `value`, with the first key under the root it sits in. */
function walk(value: Json, top: string, visit: (object: JsonObject, top: string) => void): void {
  if (Array.isArray(value)) {
    for (const one of value) walk(one, top, visit);
    return;
  }
  if (!isObject(value)) return;
  visit(value, top);
  for (const one of Object.values(value)) walk(one, top, visit);
}

const typeIs = (object: JsonObject, name: string): boolean =>
  typeof object.type === 'string' && (object.type === name || object.type.endsWith(`:${name}`));

/** The calls in a command typed into a dialog's action (a `/function`, an `execute ... run`). */
function commandCalls(command: string): readonly PerfCall[] {
  const text = command.trim().replace(/^\//, '');
  if (commandTokens(text).length === 0) return [];
  return readPerfLine(text, 1, false).calls;
}

/**
 * The starters the files name directly, by function id: the load and tick tags, advancement
 * rewards, enchantment effects and dialog actions (in that order, each sorted).
 */
export function perfStarters(
  files: SimFiles,
  target: PerfTarget,
  functions: ReadonlyMap<string, PerfFunction>,
  members: FunctionTagMembers = functionTagMembers(files, target, functions),
): Map<string, PerfStarter[]> {
  const out = new Map<string, PerfStarter[]>();
  const add = (id: string, starter: PerfStarter): void => {
    const list = out.get(id);
    if (list === undefined) out.set(id, [starter]);
    else list.push(starter);
  };
  for (const id of members(LOAD_TAG) ?? []) add(id, { kind: 'load', tag: `#${LOAD_TAG}` });
  for (const id of members(TICK_TAG) ?? []) add(id, { kind: 'tick', tag: `#${TICK_TAG}` });
  for (const [advancement, json] of filesOf(files, target.folders.data.advancement)) {
    if (!isObject(json) || !isObject(json.rewards)) continue;
    const fn = json.rewards.function;
    if (typeof fn === 'string') add(normalise(fn), { kind: 'reward', advancement });
  }
  for (const [enchantment, json] of filesOf(files, target.folders.data.enchantment)) {
    if (!isObject(json) || !isObject(json.effects)) continue;
    for (const [effect, list] of Object.entries(json.effects)) {
      walk(list, effect, (object, top) => {
        if (!typeIs(object, 'run_function') || typeof object.function !== 'string') return;
        const name = normalise(top);
        add(normalise(object.function), {
          kind: 'enchantment',
          enchantment,
          effect: name,
          everyTick: name.endsWith(':tick'),
        });
      });
    }
  }
  for (const [dialog, json] of filesOf(files, target.folders.data.dialog)) {
    walk(json, '', (object) => {
      if (!typeIs(object, 'run_command') || typeof object.command !== 'string') return;
      for (const call of commandCalls(object.command)) {
        if (call.id === undefined) continue;
        const ids = call.tag ? (members(call.id) ?? []) : [call.id];
        for (const id of ids) add(id, { kind: 'dialog', dialog });
      }
    });
  }
  return out;
}
