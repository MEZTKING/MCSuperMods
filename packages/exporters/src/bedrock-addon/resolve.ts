/**
 * The resolver of {@link BedrockRef}s (ADR 0155 D4, A2, A4): only the assembler resolves them,
 * so the large tables never enter the renderer and every plugin shares one resolver.
 *
 * - Minecraft's names: a name the facts' `notInPairedVersion` lists is answered first, with
 *   "Bedrock <version> has no block (or item) called ..." and never resolved to Convert a world's
 *   stand-in; then the measured block and item tables (an item is a name and a data value,
 *   keyed by `bedrockItemKey`; a field that takes a name only refuses a data value other than 0;
 *   items not carried are left out); biomes, mobs, effects and enchantments by the facts' names;
 *   Minecraft's own pictures and sounds are not checked yet (EL16).
 * - The project's names: a name goes when an element that goes defines it (its block, item or
 *   mob file in the behaviour pack, its sound event, its picture, its item tag), by the
 *   identifier rule of `identifiers.ts`.
 * - Function lines go through the command translator (D13).
 *
 * Owner: B1303.
 */

import type {
  BedrockAddonFacts,
  BedrockBlockState,
  BedrockBlockTables,
  BedrockItemTables,
  BedrockLeftOutReason,
  BedrockRef,
  BedrockRefForm,
  Json,
} from '@msm/plugin-api';
import { isBedrockRef } from '@msm/plugin-api';
import {
  bedrockIdentifier,
  bedrockPictureName,
  bedrockSoundEvent,
  namespaceOf,
  picturePath,
} from './identifiers';
import type { BedrockFunctionTranslation } from './index';

/** A resolved reference, or why it has no answer. @experimental */
export type BedrockRefAnswer =
  | { ok: true; value: Json }
  | {
      ok: false;
      reason: BedrockLeftOutReason;
      words: string;
      /** For function lines: the lines that do not carry. */
      lines?: readonly { line: number; reason: BedrockLeftOutReason; words: string }[];
      /**
       * The reference's own place in the element's data (`BedrockRef`'s `at`, ADR 0160 D6), for
       * the part the host leaves out; for function lines, the lines' list.
       */
      at?: string;
    };

/**
 * The project's names that go, as Bedrock identifiers (pictures and sounds by Java name; a
 * sound is answered by its Bedrock event name, `bedrockSoundEvent`).
 */
export interface ProvidedNames {
  blocks: ReadonlySet<string>;
  items: ReadonlySet<string>;
  entities: ReadonlySet<string>;
  itemTags: ReadonlySet<string>;
  /** Sound events of the sound entries that go. */
  sounds: ReadonlySet<string>;
  /** Project picture paths (`assets/<ns>/textures/<path>.png`). */
  pictures: ReadonlySet<string>;
  /** Project names left out, by Java id, so a reference to one says so. */
  leftOut: ReadonlySet<string>;
}

/** What the resolver reads. */
export interface ResolverInput {
  facts: BedrockAddonFacts;
  blockTables: BedrockBlockTables;
  itemTables: BedrockItemTables;
  provided: ProvidedNames;
  /** The command translator; absent or answering `undefined`: functions are not translated yet. */
  translate?: (lines: readonly string[], path: string) => BedrockFunctionTranslation | undefined;
}

const MINECRAFT = 'minecraft';
const AIR = 'minecraft:air';

/** Things in words, for the reason sentences. */
const THING: Readonly<Record<string, string>> = {
  item: 'item',
  block_state: 'block',
  biome: 'biome',
  item_tag: 'item tag',
  picture: 'picture',
  sound: 'sound',
  entity: 'mob',
  effect: 'effect',
  enchantment: 'enchantment',
};

function no(reason: BedrockLeftOutReason, words: string): BedrockRefAnswer {
  return { ok: false, reason, words };
}

/** The paired version as players know it: the second and third of its five numbers. */
export function bedrockVersionName(facts: BedrockAddonFacts): string {
  const [, minor = 0, patch = 0] = facts.version;
  return `${minor}.${patch}`;
}

/** The key of a Bedrock item: its name, and `:data` when the data value is not 0. */
export function bedrockItemKey(item: { name: string; data: number }): string {
  return item.data === 0 ? item.name : `${item.name}:${item.data}`;
}

/** The key of a Bedrock block state: `name[key=value,...]`, the states sorted by key. */
export function bedrockStateKey(state: BedrockBlockState): string {
  if (state.states.length === 0) return state.name;
  const parts = [...state.states]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([key, , value]) => `${key}=${value}`);
  return `${state.name}[${parts.join(',')}]`;
}

/**
 * A Java block state split into its name and its properties, sorted by key. The tables write a
 * state as {@link BuildingFacts} does: the properties sorted by key, those at their default left
 * out, so a default state is its bare name.
 */
function parseState(java: string): { name: string; props: readonly (readonly [string, string])[] } {
  const open = java.indexOf('[');
  if (open < 0 || !java.endsWith(']')) return { name: java, props: [] };
  const props = java
    .slice(open + 1, -1)
    .split(',')
    .filter((part) => part !== '')
    .map((part): [string, string] => {
      const equals = part.indexOf('=');
      return equals < 0 ? [part, ''] : [part.slice(0, equals), part.slice(equals + 1)];
    })
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { name: java.slice(0, open), props };
}

/** A state's table key from its name and some of its properties. */
function stateKey(name: string, props: readonly (readonly [string, string])[]): string {
  return props.length === 0 ? name : `${name}[${props.map(([k, v]) => `${k}=${v}`).join(',')}]`;
}

/**
 * The measured Bedrock state of a Java state written with or without its default properties:
 * the largest set of its properties that is a key of the table (a key never names a property
 * at its default, so that set leaves out exactly the defaults).
 */
function measuredState(
  tables: BedrockBlockTables,
  name: string,
  props: readonly (readonly [string, string])[],
): BedrockBlockState | undefined {
  const direct = tables.toBedrock[stateKey(name, props)];
  if (direct !== undefined || props.length === 0 || props.length > 12) return direct;
  const masks = Array.from({ length: 1 << props.length }, (_, mask) => mask).sort(
    (a, b) => bitCount(b) - bitCount(a) || a - b,
  );
  for (const mask of masks) {
    const kept = props.filter((_, i) => (mask >> i) & 1);
    const found = tables.toBedrock[stateKey(name, kept)];
    if (found !== undefined) return found;
  }
  return undefined;
}

function bitCount(value: number): number {
  let count = 0;
  for (let v = value; v > 0; v >>= 1) count += v & 1;
  return count;
}

/** Builds a resolver over the tables, the facts and the project's names. @experimental */
export function createResolver(input: ResolverInput): (ref: BedrockRef) => BedrockRefAnswer {
  const { facts, blockTables, itemTables, provided } = input;
  const version = bedrockVersionName(facts);
  const notCarried = new Set(itemTables.notCarried);
  const lateBlocks = new Set(facts.notInPairedVersion.blocks);
  const lateItems = new Set(facts.notInPairedVersion.items);
  /** A project name: its Bedrock identifier when an element that goes defines it. */
  const project = (
    java: string,
    names: ReadonlySet<string>,
    kind: string,
  ): { id: string } | BedrockRefAnswer => {
    const id = bedrockIdentifier(java, facts.identifiers).id;
    if (names.has(id)) return { id };
    if (provided.leftOut.has(java)) {
      return no('missing-name', `It needs ${java}, which does not go to Bedrock.`);
    }
    return no('missing-name', `Bedrock has no ${THING[kind] ?? kind} called ${java}.`);
  };

  const item = (java: string, form: BedrockRefForm): BedrockRefAnswer => {
    if (namespaceOf(java) !== MINECRAFT) {
      const found = project(java, provided.items, 'item');
      if ('ok' in found) return found;
      return { ok: true, value: form === 'data' ? 0 : found.id };
    }
    if (lateItems.has(java)) {
      return no('not-in-paired-version', `Bedrock ${version} has no item called ${java}.`);
    }
    const bedrock = itemTables.toBedrock[java];
    if (bedrock === undefined || notCarried.has(java) || bedrock.name === AIR) {
      return no('missing-name', `Bedrock has no item called ${java}.`);
    }
    switch (form) {
      case 'data':
        return { ok: true, value: bedrock.data };
      case 'key':
        return { ok: true, value: bedrockItemKey(bedrock) };
      case 'name_with_data':
        return { ok: true, value: bedrock.name };
      default:
        if (bedrock.data !== 0) {
          return no(
            'data-value',
            `Bedrock names ${java} by a name and a number, and this place takes a name only.`,
          );
        }
        return { ok: true, value: bedrock.name };
    }
  };

  const blockState = (java: string, form: BedrockRefForm): BedrockRefAnswer => {
    const state = parseState(java);
    if (namespaceOf(state.name) !== MINECRAFT) {
      const found = project(state.name, provided.blocks, 'block_state');
      if ('ok' in found) return found;
      if (state.props.length > 0 && form !== 'name' && form !== 'name_with_data') {
        return no('block-state', `Bedrock is not given the states of ${state.name} written here.`);
      }
      return { ok: true, value: form === 'data' ? {} : found.id };
    }
    if (lateBlocks.has(state.name)) {
      return no('not-in-paired-version', `Bedrock ${version} has no block called ${state.name}.`);
    }
    const bedrock = measuredState(blockTables, state.name, state.props);
    if (bedrock === undefined || (bedrock.name === AIR && state.name !== AIR)) {
      return no('missing-name', `Bedrock has no block called ${state.name}.`);
    }
    switch (form) {
      case 'data':
        return { ok: true, value: Object.fromEntries(bedrock.states.map(([k, , v]) => [k, v])) };
      case 'key':
        return { ok: true, value: bedrockStateKey(bedrock) };
      default:
        return { ok: true, value: bedrock.name };
    }
  };

  const named = (java: string, kind: string, list: readonly string[]): BedrockRefAnswer => {
    if (namespaceOf(java) === MINECRAFT) {
      return list.includes(java)
        ? { ok: true, value: java }
        : no('missing-name', `Bedrock has no ${THING[kind]} called ${java}.`);
    }
    if (kind === 'entity') {
      const found = project(java, provided.entities, kind);
      return 'ok' in found ? found : { ok: true, value: found.id };
    }
    return no('missing-name', `Bedrock has no ${THING[kind]} called ${java}.`);
  };

  const itemTag = (java: string): BedrockRefAnswer => {
    const tag = java.startsWith('#') ? java.slice(1) : java;
    if (namespaceOf(tag) === MINECRAFT) {
      return facts.recipes.ingredientTags.includes(tag)
        ? { ok: true, value: tag }
        : no('missing-name', `Bedrock has no item tag called #${tag}.`);
    }
    const found = project(tag, provided.itemTags, 'item_tag');
    return 'ok' in found ? found : { ok: true, value: found.id };
  };

  const picture = (java: string): BedrockRefAnswer => {
    const path = picturePath(java);
    if (provided.pictures.has(path)) {
      const name = bedrockPictureName(path, facts.identifiers);
      if (name !== undefined) return { ok: true, value: name };
    }
    if (namespaceOf(java.startsWith('assets/') ? (path.split('/')[1] ?? '') : java) === MINECRAFT) {
      return no(
        'not-checked',
        `MSM has not checked Bedrock's name for Minecraft's picture ${java} yet.`,
      );
    }
    return no('missing-name', `The project has no picture ${java}.`);
  };

  const sound = (java: string): BedrockRefAnswer => {
    if (provided.sounds.has(java)) return { ok: true, value: bedrockSoundEvent(java) };
    if (namespaceOf(java) === MINECRAFT) {
      return no(
        'not-checked',
        `MSM has not checked Bedrock's name for Minecraft's sound ${java} yet.`,
      );
    }
    return no('missing-name', `Bedrock has no sound called ${java}.`);
  };

  const functionLines = (java: Json): BedrockRefAnswer => {
    const body = java as { path?: unknown; lines?: unknown };
    const lines = Array.isArray(body?.lines) ? body.lines.filter((l) => typeof l === 'string') : [];
    const path = typeof body?.path === 'string' ? body.path : '';
    const answer = input.translate?.(lines as string[], path);
    if (answer === undefined) {
      return no('not-yet', 'Export to Bedrock does not translate functions yet.');
    }
    if ('lines' in answer) return { ok: true, value: [...answer.lines] };
    const first = answer.leftOut[0];
    return {
      ok: false,
      reason: first?.reason ?? 'no-command',
      words: 'A line of it has no Bedrock form, so the whole function is left out.',
      lines: answer.leftOut.slice(0, 3),
    };
  };

  return (ref: BedrockRef): BedrockRefAnswer => {
    const answer = answerOf(ref);
    const at = ref.$msm.at;
    return answer.ok || at === undefined ? answer : { ...answer, at };
  };

  function answerOf(ref: BedrockRef): BedrockRefAnswer {
    const { ref: kind, java, as } = ref.$msm;
    const form: BedrockRefForm = as ?? 'name';
    if (kind === 'function_lines') return functionLines(java);
    if (typeof java !== 'string')
      return no('missing-name', `A ${THING[kind] ?? kind} is not named.`);
    switch (kind) {
      case 'item':
        return item(java, form);
      case 'block_state':
        return blockState(java, form);
      case 'biome':
        return named(java, kind, facts.names.biomes);
      case 'entity':
        return named(java, kind, facts.names.entities);
      case 'effect':
        return named(java, kind, facts.names.effects);
      case 'enchantment':
        return named(java, kind, facts.names.enchantments);
      case 'item_tag':
        return itemTag(java);
      case 'picture':
        return picture(java);
      case 'sound':
        return sound(java);
      default:
        return no('missing-name', `Bedrock has no ${String(kind)} called ${java}.`);
    }
  }
}

/** A JSON value with every reference answered, and the first reference without an answer. */
export function resolveJson(
  value: Json,
  resolve: (ref: BedrockRef) => BedrockRefAnswer,
): { value: Json; failed?: Extract<BedrockRefAnswer, { ok: false }> } {
  let failed: Extract<BedrockRefAnswer, { ok: false }> | undefined;
  const walk = (node: Json): Json => {
    if (isBedrockRef(node)) {
      const answer = resolve(node);
      if (answer.ok) return answer.value;
      failed ??= answer;
      return null;
    }
    if (Array.isArray(node)) return node.map(walk);
    if (node !== null && typeof node === 'object') {
      const out: { [key: string]: Json } = {};
      for (const [key, child] of Object.entries(node)) out[key] = walk(child as Json);
      return out;
    }
    return node;
  };
  const resolved = walk(value);
  return failed === undefined ? { value: resolved } : { value: resolved, failed };
}
