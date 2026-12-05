/**
 * What batch 3's games place (B882, ADR 0132 K39, K43; B880's GL29, GL30, GL38): `place template`
 * turned, mirrored and partly placed, `place feature` of an ore feature, and `place jigsaw` of a
 * pool's start piece with its processor list. Written from the commands' syntax and what B880
 * saw on both targets (a mine of 16 or 32 blocks across, one template an ore drawn by its
 * integrity and seed), never from the game's code.
 *
 * - A template turns about its corner (the position given) and mirrors before it turns: mirror
 *   `left_right` turns z round, `front_back` x, then `clockwise_90` takes x, z to -z, x,
 *   `counterclockwise_90` to z, -x and `180` to -x, -z. Turned blocks keep their own facing here.
 * - Integrity keeps each block of the template by a draw from the seed and the block's place in
 *   the template, so two passes with one seed keep the same places: the smaller share nests in
 *   the larger (GL30), as B880 saw ("iron replaced half the coal"). The game's own draws are not
 *   the preview's: shares match, the chosen blocks do not.
 * - An ore feature places a seeded clump of about its `size` blocks where its targets match; the
 *   shape of the game's veins is only in Minecraft (GL29).
 * - A jigsaw places one piece of its pool, chosen by weight, as it is: the game's random turn of
 *   the piece and the pieces its jigsaw blocks join are only in Minecraft (GL38). Rule processors
 *   of its processor list change the blocks it places; other processor types are said.
 *
 * Pure: the draws come from the seed given or from the area's seeded source.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import type { BlockPos } from '../types.js';

/** How a template is turned (`place template`'s rotation argument). */
export type TemplateRotation = 'none' | 'clockwise_90' | 'counterclockwise_90' | '180';

/** How a template is mirrored (`place template`'s mirror argument). */
export type TemplateMirror = 'none' | 'left_right' | 'front_back';

export const TEMPLATE_ROTATIONS: readonly TemplateRotation[] = Object.freeze([
  'none',
  'clockwise_90',
  'counterclockwise_90',
  '180',
]);

export const TEMPLATE_MIRRORS: readonly TemplateMirror[] = Object.freeze([
  'none',
  'left_right',
  'front_back',
]);

/** How a template is placed: turned, mirrored, partly (integrity) by a seed, its blocks changed. */
export interface PlaceOptions {
  readonly rotation?: TemplateRotation;
  readonly mirror?: TemplateMirror;
  /** The share of blocks placed, 0 to 1 (1 by default). */
  readonly integrity?: number;
  /** The seed the integrity draws from. */
  readonly seed?: number;
  /** Changes a block's state string before it is placed (a processor list), or `null` to skip it. */
  readonly change?: (state: string, at: BlockPos) => string | null;
}

/** A template's own position after the mirror and the turn, relative to its corner. */
export function turned(
  pos: BlockPos,
  rotation: TemplateRotation = 'none',
  mirror: TemplateMirror = 'none',
): BlockPos {
  let { x, z } = pos;
  if (mirror === 'left_right') z = -z;
  else if (mirror === 'front_back') x = -x;
  switch (rotation) {
    case 'clockwise_90':
      return { x: -z, y: pos.y, z: x };
    case 'counterclockwise_90':
      return { x: z, y: pos.y, z: -x };
    case '180':
      return { x: -x, y: pos.y, z: -z };
    default:
      return { x, y: pos.y, z };
  }
}

/**
 * A draw from 0 (included) to 1 (excluded) for a seed and a template position: the same seed
 * and place always draw the same number.
 */
export function placeDraw(seed: number, pos: BlockPos): number {
  let h = (seed | 0) ^ 0x9e3779b9;
  for (const n of [pos.x, pos.y, pos.z]) {
    h = Math.imul(h ^ (n | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}

/** Whether integrity keeps the block at a template position. */
export function keptByIntegrity(integrity: number, seed: number, pos: BlockPos): boolean {
  if (integrity >= 1) return true;
  if (integrity <= 0) return false;
  return placeDraw(seed, pos) < integrity;
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A block state's name: `minecraft:coal_ore[lit=false]` is `minecraft:coal_ore`. */
const nameOf = (state: string): string => {
  const at = state.indexOf('[');
  const bare = at < 0 ? state : state.slice(0, at);
  return bare.includes(':') ? bare : `minecraft:${bare}`;
};

/**
 * A worldgen block state as a state string: a string (26.x), `{id}` or `{Name, Properties}`;
 * `undefined` for anything else.
 */
export function worldgenState(value: Json | undefined): string | undefined {
  if (typeof value === 'string') return value.includes(':') ? value : `minecraft:${value}`;
  if (!isRecord(value)) return undefined;
  const id =
    typeof value.id === 'string' ? value.id : typeof value.Name === 'string' ? value.Name : '';
  if (id === '') return undefined;
  const properties = isRecord(value.Properties) ? value.Properties : undefined;
  const pairs =
    properties === undefined
      ? []
      : Object.entries(properties).map(([key, one]) => `${key}=${String(one)}`);
  const name = id.includes(':') ? id : `minecraft:${id}`;
  return pairs.length === 0 ? name : `${name}[${pairs.join(',')}]`;
}

/** What a rule test asks of the block it replaces. */
export interface RuleTestHost {
  /** A number from 0 to 1 for `random_*` tests. */
  draw(): number;
  /** A block tag's members, or `undefined` when it does not resolve. */
  blockTag(id: string): readonly string[] | undefined;
  /** Says once that a part is only in Minecraft. */
  only(what: string): void;
}

/** Whether a worldgen rule test (an ore target, a rule processor's input) holds for a block. */
export function ruleTestHolds(test: Json | undefined, state: string, host: RuleTestHost): boolean {
  if (!isRecord(test)) return false;
  const type = String(test.predicate_type ?? '').replace(/^minecraft:/, '');
  const name = nameOf(state);
  const blockIs = (value: Json | undefined): boolean =>
    typeof value === 'string' && nameOf(value) === name;
  const chance = (): boolean =>
    host.draw() < (typeof test.probability === 'number' ? test.probability : 1);
  switch (type) {
    case 'always_true':
      return true;
    case 'block_match':
      return blockIs(test.block);
    case 'random_block_match':
      return blockIs(test.block) && chance();
    case 'blockstate_match':
      return worldgenState(test.block_state) === state || blockIs(worldgenState(test.block_state));
    case 'random_blockstate_match':
      return blockIs(worldgenState(test.block_state)) && chance();
    case 'tag_match': {
      const tag = typeof test.tag === 'string' ? test.tag.replace(/^#/, '') : '';
      const members = host.blockTag(tag.includes(':') ? tag : `minecraft:${tag}`);
      if (members === undefined) {
        host.only(`the block tag #${tag} in a rule test (no file of it is known here)`);
        return false;
      }
      return members.includes(name);
    }
    default:
      host.only(`the rule test ${type || 'without a type'}`);
      return false;
  }
}

/**
 * The blocks an ore feature places: from `start`, a seeded clump of up to `size` cells, each
 * grown from one before it (the vein's own shape is only in Minecraft).
 */
export function oreClump(start: BlockPos, size: number, draw: () => number): BlockPos[] {
  const want = Math.max(0, Math.min(64, Math.round(size)));
  const out: BlockPos[] = [];
  const seen = new Set<string>();
  const key = (p: BlockPos): string => `${p.x},${p.y},${p.z}`;
  if (want === 0) return out;
  out.push(start);
  seen.add(key(start));
  const steps: readonly BlockPos[] = [
    { x: 1, y: 0, z: 0 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 },
  ];
  let tries = 0;
  while (out.length < want && tries < want * 20) {
    tries += 1;
    const from = out[Math.floor(draw() * out.length)] as BlockPos;
    const step = steps[Math.floor(draw() * steps.length)] as BlockPos;
    const next = { x: from.x + step.x, y: from.y + step.y, z: from.z + step.z };
    // Keep the clump within about a vein's reach of where it started.
    if (Math.abs(next.x - start.x) > 3 || Math.abs(next.y - start.y) > 3) continue;
    if (Math.abs(next.z - start.z) > 3 || seen.has(key(next))) continue;
    seen.add(key(next));
    out.push(next);
  }
  return out;
}

/** One ore target of an ore feature: what it replaces and with what. */
export interface OreTarget {
  readonly target: Json;
  readonly state: string;
}

/** An ore feature's size and targets, or why it is not one Try it places. */
export function readOreFeature(
  feature: Json,
): { readonly size: number; readonly targets: readonly OreTarget[] } | string {
  if (!isRecord(feature)) return 'a feature that is not an object';
  const type = String(feature.type ?? '').replace(/^minecraft:/, '');
  // 26.x writes the configuration flat; older files wrap it in `config`.
  const config = isRecord(feature.config) ? feature.config : feature;
  if (type !== 'ore' && type !== 'scattered_ore') return `the feature type ${type || 'none'}`;
  const targets: OreTarget[] = [];
  for (const one of Array.isArray(config.targets) ? config.targets : []) {
    if (!isRecord(one)) continue;
    const state = worldgenState(one.state);
    if (state !== undefined) targets.push({ target: one.target ?? null, state });
  }
  const size = typeof config.size === 'number' ? config.size : 0;
  return { size, targets };
}

/** A rule processor's rules, in order: input test, location test and the state put there. */
export interface ProcessorRule {
  readonly input: Json;
  readonly location: Json;
  readonly output: string;
}

/**
 * The rules of a processor list (`{processors: [...]}`, or the list itself): rule processors'
 * rules in order, and the other processor types by name (said, not run).
 */
export function readProcessorRules(list: Json): {
  readonly rules: readonly ProcessorRule[];
  readonly others: readonly string[];
} {
  const processors = Array.isArray(list)
    ? list
    : isRecord(list) && Array.isArray(list.processors)
      ? list.processors
      : [];
  const rules: ProcessorRule[] = [];
  const others: string[] = [];
  for (const one of processors) {
    if (!isRecord(one)) continue;
    const type = String(one.processor_type ?? '').replace(/^minecraft:/, '');
    if (type !== 'rule') {
      others.push(type || 'without a type');
      continue;
    }
    for (const rule of Array.isArray(one.rules) ? one.rules : []) {
      if (!isRecord(rule)) continue;
      const output = worldgenState(rule.output_state);
      if (output === undefined) continue;
      rules.push({
        input: rule.input_predicate ?? null,
        location: rule.location_predicate ?? { predicate_type: 'minecraft:always_true' },
        output,
      });
    }
  }
  return { rules, others };
}

/** The first rule whose tests hold for a block, as the rule processor applies them; else `state`. */
export function applyRules(
  rules: readonly ProcessorRule[],
  state: string,
  host: RuleTestHost,
): string {
  for (const rule of rules) {
    const location = isRecord(rule.location)
      ? String(rule.location.predicate_type ?? '').replace(/^minecraft:/, '')
      : 'always_true';
    if (location !== 'always_true') {
      host.only(`the location test ${location} of a rule processor (it is taken as true)`);
    }
    if (ruleTestHolds(rule.input, state, host)) return rule.output;
  }
  return state;
}

/** A template pool's pieces with their weights and processor lists. */
export interface PoolPiece {
  readonly location: string | undefined;
  readonly type: string;
  readonly weight: number;
  readonly processors: Json;
}

/** The pieces of a template pool. */
export function readPool(pool: Json): PoolPiece[] {
  if (!isRecord(pool) || !Array.isArray(pool.elements)) return [];
  return pool.elements.flatMap((entry): PoolPiece[] => {
    if (!isRecord(entry) || !isRecord(entry.element)) return [];
    const element = entry.element;
    const type = String(element.element_type ?? '').replace(/^minecraft:/, '');
    const location = typeof element.location === 'string' ? element.location : undefined;
    const weight = typeof entry.weight === 'number' && entry.weight > 0 ? entry.weight : 1;
    return [{ location, type, weight, processors: element.processors ?? null }];
  });
}

/** One piece by weight. */
export function pickByWeight<T extends { readonly weight: number }>(
  pieces: readonly T[],
  draw: number,
): T | undefined {
  const total = pieces.reduce((sum, one) => sum + one.weight, 0);
  let left = draw * total;
  for (const one of pieces) {
    left -= one.weight;
    if (left < 0) return one;
  }
  return pieces.at(-1);
}
