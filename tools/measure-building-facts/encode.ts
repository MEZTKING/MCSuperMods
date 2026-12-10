/**
 * Packs what was measured into the facts module of a target
 * (`packages/targets/<id>/src/building-facts/measured.generated.ts`): one palette of states
 * (each as the properties that are not at the block's default, with every block's defaults
 * beside it), the tables as indices into it, the old named states as each block's properties, all as JSON,
 * deflated and written as base64 text. The target's `building-facts/index.ts` unpacks it; the
 * packed form is its `PackedBuildingFacts`, repeated here because a tool does not import a
 * target package's inner module by path for a type.
 *
 * The same measurement always gives the same bytes: everything is sorted, and a raw deflate
 * stream has no header that could carry a time or a platform.
 *
 * Only erasable TypeScript syntax.
 */
import { deflateRawSync } from 'node:zlib';
import type { LeftOutReason, Measured, MeasuredField } from './measure.ts';
import { type BlockList, formatState, parseState, TargetStates } from './states.ts';

type PackedMap = [keys: string, states: number[]];

/** The packed form; see `PackedBuildingFacts` in a target's `building-facts/index.ts`. */
export interface Packed {
  stateBlocks: string;
  stateSets: string[];
  stateSetOf: number[];
  stateDefaults: string[];
  stateDefaultOf: number[];
  table: number[];
  cases: Record<'bed' | 'skull' | 'flowerPot' | 'banner' | 'note', PackedMap>;
  named: [block: string, properties: string[][]][];
  namedStates: number[];
  renames: [from: string, to: string | null, lastDataVersion: number][];
  blockEntityIds: Record<
    string,
    {
      id: string | null;
      fields?: Record<string, string | null>;
      forms: Record<string, MeasuredField>;
    }
  >;
  save: [statusKey: string, fullStatus: string, heightmaps: string[], regionFolder: string];
  blocks: string;
  leftOut: Partial<Record<LeftOutReason, string>>;
}

const PREFIX = 'minecraft:';

function bare(name: string): string {
  if (!name.startsWith(PREFIX)) throw new Error(`${name} is not in the minecraft namespace`);
  return name.slice(PREFIX.length);
}

/** Each number as its difference from the one before it. */
function differences(numbers: readonly number[]): number[] {
  return numbers.map((value, at) => value - (at === 0 ? 0 : (numbers[at - 1] as number)));
}

/** The case groups by the first part of a probe's key, and whether an answer is worth keeping. */
const CASE_GROUPS: Record<string, keyof Packed['cases']> = {
  bed: 'bed',
  skull: 'skull',
  pot: 'flowerPot',
  banner: 'banner',
  note: 'note',
};

/** The empty pot: what a flower pot becomes when its block entity names nothing it can hold. */
const EMPTY_POT = 'minecraft:flower_pot';

/** The members of the SNBT of a compound: each key with its value's text. */
export function snbtMembers(snbt: string): [key: string, value: string][] {
  if (!snbt.startsWith('{') || !snbt.endsWith('}')) throw new Error(`${snbt} is not a compound`);
  const members: [string, string][] = [];
  let depth = 0;
  let quote = '';
  let start = 1;
  let colon = -1;
  for (let at = 1; at < snbt.length; at++) {
    const character = snbt[at] as string;
    if (quote !== '') {
      if (character === '\\') at += 1;
      else if (character === quote) quote = '';
    } else if (character === '"' || character === "'") quote = character;
    else if (character === '{' || character === '[') depth += 1;
    else if (depth > 0 && (character === '}' || character === ']')) depth -= 1;
    else if (depth === 0 && character === ':' && colon < 0) colon = at;
    else if (depth === 0 && (character === ',' || at === snbt.length - 1)) {
      if (colon > start) members.push([snbt.slice(start, colon), snbt.slice(colon + 1, at)]);
      start = at + 1;
      colon = -1;
    }
  }
  return members;
}

/** `state` as the block `named` is, keeping its properties. */
function renamedState(state: string, named: string): string {
  const cut = state.indexOf('[');
  return parseState(named).name + (cut < 0 ? '' : state.slice(cut));
}

/**
 * The target's loader builds the cases a reader takes from fewer answers than there are
 * cases; this checks the answers allow it. A bed and a banner were asked about at data 0
 * only: the colour must change the block's name and nothing else. A skull on the floor was
 * asked at every rotation: the rotation must be the `rotation` property and nothing else.
 */
function checkCases(
  measured: Measured,
  cases: ReadonlyMap<keyof Packed['cases'], [string, string][]>,
): void {
  const tableAt = (id: number): string => measured.legacyTable[id * 16] as string;
  for (const [group, id, prefix] of [
    ['bed', 26, ''],
    ['banner', 176, 'standing:'],
    ['banner', 177, 'wall:'],
  ] as const) {
    for (const [key, state] of cases.get(group) ?? []) {
      if (key.startsWith(prefix) && renamedState(tableAt(id), state) !== state) {
        throw new Error(
          `${group} ${key}: ${state} differs from ${tableAt(id)} in more than its name`,
        );
      }
    }
  }
  const skulls = new Map(cases.get('skull'));
  for (const [key, state] of skulls) {
    const [data, type, rotation] = key.split(':') as [string, string, string];
    const { name, properties } = parseState(skulls.get(`${data}:${type}:0`) ?? '');
    const expected = formatState(name, rotation === '0' ? properties : { ...properties, rotation });
    if (parseState(state).name !== name || expected !== state) {
      throw new Error(`skull ${key}: ${state} is not ${expected}`);
    }
  }
}

export function packFacts(measured: Measured, blocks: BlockList): Packed {
  const target = new TargetStates(blocks);
  if (measured.legacyTable.length !== 4096) throw new Error('the legacy table is not 4,096 pairs');
  const cases = new Map<keyof Packed['cases'], [string, string][]>(
    Object.values(CASE_GROUPS).map((group) => [group, []]),
  );
  for (const [key, state] of Object.entries(measured.cases)) {
    const cut = key.indexOf(':');
    const group = CASE_GROUPS[key.slice(0, cut)];
    if (group === undefined) throw new Error(`no case group for ${key}`);
    if (group === 'flowerPot' && state === EMPTY_POT) continue;
    cases.get(group)?.push([key.slice(cut + 1), state]);
  }

  // One palette of states, by block: blocks that have the same set of property texts (every
  // stair, every bed) share one entry of `stateSets`.
  const textsByBlock = new Map<string, Set<string>>();
  for (const state of [
    ...measured.legacyTable,
    ...[...cases.values()].flat().map(([, to]) => to),
    ...measured.namedStates.map(([, to]) => to),
  ]) {
    const name = bare(state);
    const cut = name.indexOf('[');
    const block = cut < 0 ? name : name.slice(0, cut);
    let texts = textsByBlock.get(block);
    if (texts === undefined) {
      texts = new Set();
      textsByBlock.set(block, texts);
    }
    texts.add(cut < 0 ? '' : name.slice(cut + 1, -1));
  }
  const stateBlocks = [...textsByBlock.keys()].sort();
  const stateSets: string[] = [];
  const stateSetOf: number[] = [];
  const stateDefaults: string[] = [];
  const stateDefaultOf: number[] = [];
  const indexOf = new Map<string, number>();
  for (const block of stateBlocks) {
    const texts = [...(textsByBlock.get(block) as Set<string>)].sort();
    const set = texts.join('|');
    if (!stateSets.includes(set)) stateSets.push(set);
    stateSetOf.push(stateSets.indexOf(set));
    // The block's default state, so the target's loader can give every state in full.
    const full = target.full(`${PREFIX}${block}`);
    const defaults = full.includes('[') ? full.slice(full.indexOf('[') + 1, -1) : '';
    if (!stateDefaults.includes(defaults)) stateDefaults.push(defaults);
    stateDefaultOf.push(stateDefaults.indexOf(defaults));
    for (const text of texts) indexOf.set(text === '' ? block : `${block}[${text}]`, indexOf.size);
  }
  const index = (state: string): number => indexOf.get(bare(state)) as number;

  // The old named states by block; a block's states must be every combination of its
  // properties' values, which is how the game's own table holds them.
  const byBlock = new Map<string, Map<string, string>>();
  for (const [from, to] of measured.namedStates) {
    const cut = from.indexOf('[');
    const block = cut < 0 ? from : from.slice(0, cut);
    const text = cut < 0 ? '' : from.slice(cut + 1, -1);
    const sorted = Object.entries(parseState(from).properties).sort(([a], [b]) => (a < b ? -1 : 1));
    if (text !== sorted.map(([key, value]) => `${key}=${value}`).join(',')) {
      throw new Error(`${from}: the properties are not sorted`);
    }
    let states = byBlock.get(block);
    if (states === undefined) {
      states = new Map();
      byBlock.set(block, states);
    }
    states.set(text, to);
  }
  const named: Packed['named'] = [];
  const namedStates: number[] = [];
  for (const block of [...byBlock.keys()].sort()) {
    const states = byBlock.get(block) as Map<string, string>;
    const properties = new Map<string, Set<string>>();
    for (const text of states.keys()) {
      for (const pair of text === '' ? [] : text.split(',')) {
        const [key, value] = pair.split('=') as [string, string];
        let values = properties.get(key);
        if (values === undefined) {
          values = new Set();
          properties.set(key, values);
        }
        values.add(value);
      }
    }
    const lists = [...properties].map(([key, values]) => [key, ...[...values].sort()]);
    let combinations = [''];
    for (const [key, ...values] of lists) {
      combinations = combinations.flatMap((before) =>
        values.map((value) => `${before === '' ? '' : `${before},`}${key}=${value}`),
      );
    }
    if (combinations.length !== states.size || combinations.some((text) => !states.has(text))) {
      throw new Error(`${block}: its named states are not every combination of its properties`);
    }
    named.push([bare(block), lists]);
    for (const text of combinations) namedStates.push(index(states.get(text) as string));
  }

  const leftOut: Packed['leftOut'] = {};
  const reasons = Object.entries(measured.buildingBlocks.leftOut).sort(([a], [b]) =>
    a < b ? -1 : 1,
  );
  for (const reason of [...new Set(reasons.map(([, why]) => why))].sort()) {
    leftOut[reason] = reasons
      .filter(([, why]) => why === reason)
      .map(([name]) => bare(name))
      .join(' ');
  }
  const packedCases = {} as Packed['cases'];
  for (const [group, entries] of cases) {
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    packedCases[group] = [
      entries.map(([key]) => key).join('\n'),
      differences(entries.map(([, state]) => index(state))),
    ];
  }
  checkCases(measured, cases);
  const blockEntityIds: Packed['blockEntityIds'] = {};
  for (const old of Object.keys(measured.blockEntityIds).sort()) {
    const { id, fields } = measured.blockEntityIds[old] as Measured['blockEntityIds'][string];
    const forms: Record<string, MeasuredField> = {};
    const renamed: Record<string, string | null> = {};
    for (const field of Object.keys(fields).sort()) {
      const { from, to, state } = fields[field] as MeasuredField;
      forms[field] = state === undefined ? { from, to } : { from, to, state: target.full(state) };
      // A reader may rename a field or drop it, nothing else: drop one that went into the
      // block's state, rename one whose value came through as it was under another key.
      if (state !== undefined && to === null) renamed[field] = null;
      else if (to !== null) {
        const members = snbtMembers(to);
        const [only] = members;
        if (members.length === 1 && only !== undefined && only[1] === from && only[0] !== field) {
          renamed[field] = only[0];
        }
      }
    }
    blockEntityIds[old] =
      Object.keys(renamed).length === 0 ? { id, forms } : { id, fields: renamed, forms };
  }
  return {
    stateBlocks: stateBlocks.join(' '),
    stateSets,
    stateSetOf,
    stateDefaults,
    stateDefaultOf,
    table: differences(measured.legacyTable.map(index)),
    cases: packedCases,
    named,
    namedStates: differences(namedStates),
    renames: [...measured.renames]
      .sort((a, b) => (a.from < b.from ? -1 : 1))
      .map(({ from, to, lastDataVersion }) => [
        bare(from),
        to === null ? null : bare(to),
        lastDataVersion,
      ]),
    blockEntityIds,
    save: [
      measured.save.statusKey,
      measured.save.fullStatus,
      [...measured.save.heightmaps].sort(),
      measured.save.regionFolder,
    ],
    blocks: [...measured.buildingBlocks.blocks].sort().map(bare).join(' '),
    leftOut,
  };
}

/** The deflated JSON of the packed facts, as base64. */
export function deflatedBase64(packed: Packed): string {
  return deflateRawSync(Buffer.from(JSON.stringify(packed), 'utf8'), { level: 9 }).toString(
    'base64',
  );
}

/** The text of a target's `measured.generated.ts`; `mcVersion` names the game that answered. */
export function factsModule(id: string, mcVersion: string, packed: Packed): string {
  return [
    '/**',
    ` * What the dedicated server of ${id} (Minecraft ${mcVersion}) answered, packed`,
    ' * (`PackedBuildingFacts`), deflated and written as base64. Generated by',
    ' * `node tools/measure-building-facts/index.ts`; never edit it by hand.',
    ' */',
    'export const MEASURED =',
    `  '${deflatedBase64(packed)}';`,
    '',
  ].join('\n');
}
