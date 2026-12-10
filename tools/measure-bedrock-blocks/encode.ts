/**
 * Packs measured rows into a target's block tables module
 * (`packages/targets/<id>/src/conversion-facts/tables/measured.generated.ts`). The packed form
 * is `PackedBlockTables` of the target's `tables/unpack.ts`: coded by rule, a rule being the
 * fewest properties of a block that decide one thing the tables say about its states. The
 * rules are found here from the rows alone, and {@link packTables}' caller unpacks the result
 * and compares it with the rows before anything is written, so a rule can never say more or
 * less than what was measured.
 *
 * The same rows always give the same bytes: everything is in the blocks' order, and a raw
 * deflate stream has no header that could carry a time or a platform.
 *
 * Only erasable TypeScript syntax.
 */
import { deflateRawSync } from 'node:zlib';
import type { BedrockBlockState } from '@msm/plugin-api';
import type {
  BedrockItem,
  PackedItemChange,
  PackedItemTables,
} from '../../packages/targets/mc-26.3/src/conversion-facts/tables/items-unpack.ts';
import type {
  PackedBlockTables,
  PackedProperties,
  PackedRule,
  PackedShape,
} from '../../packages/targets/mc-26.3/src/conversion-facts/tables/unpack.ts';
import { type BlockList, parseState } from '../measure-building-facts/states.ts';
import { statesOf } from './plan.ts';

type Scalar = string | number | null;

/** One row a state of the target, in the order of `places` (see `plan.ts`). */
export interface TableRow {
  /** The Java state, in the facts' form. */
  java: string;
  bedrock: BedrockBlockState;
  /** The Java state that came back, in the facts' form. */
  back: string;
}

const PREFIX = 'minecraft:';
const TYPE_CODES = { byte: 'b', int: 'i', string: 's' } as const;

function bare(name: string): string {
  if (!name.startsWith(PREFIX)) throw new Error(`${name} is not in the minecraft namespace`);
  return name.slice(PREFIX.length);
}

/**
 * The rule for one value a state: the value itself when every state has it, else the fewest
 * properties (the first such set by number) whose values decide it, with one answer a
 * combination of their values.
 */
export function ruleOf(values: readonly Scalar[], sizes: readonly number[]): PackedRule {
  const first = values[0] as Scalar;
  if (values.every((value) => value === first)) return first;
  const masks = Array.from({ length: (1 << sizes.length) - 1 }, (_unused, i) => i + 1);
  const bits = (mask: number): number => mask.toString(2).replaceAll('0', '').length;
  masks.sort((a, b) => bits(a) - bits(b) || a - b);
  const digits = sizes.map(() => 0);
  for (const mask of masks) {
    let length = 1;
    for (let i = 0; i < sizes.length; i += 1)
      if ((mask & (1 << i)) !== 0) length *= sizes[i] as number;
    const table = new Array<Scalar | undefined>(length).fill(undefined);
    let decides = true;
    for (let state = 0; state < values.length && decides; state += 1) {
      let rest = state;
      for (let i = sizes.length - 1; i >= 0; i -= 1) {
        digits[i] = rest % (sizes[i] as number);
        rest = Math.floor(rest / (sizes[i] as number));
      }
      let index = 0;
      for (let i = 0; i < sizes.length; i += 1) {
        if ((mask & (1 << i)) !== 0) index = index * (sizes[i] as number) + (digits[i] as number);
      }
      if (table[index] === undefined) table[index] = values[state] as Scalar;
      else if (table[index] !== values[state]) decides = false;
    }
    if (decides) return [mask, ...(table as Scalar[])];
  }
  throw new Error('a value is not decided by the state it belongs to');
}

/** Interns values by their JSON text, in the order first met. */
class Interned<T> {
  readonly items: T[] = [];
  readonly #index = new Map<string, number>();

  add(item: T): number {
    const text = JSON.stringify(item);
    let index = this.#index.get(text);
    if (index === undefined) {
      index = this.items.length;
      this.items.push(item);
      this.#index.set(text, index);
    }
    return index;
  }
}

/** Packs the rows of a target; `rows` holds every state of `blocks` in the order of `places`. */
export function packTables(blocks: BlockList, rows: readonly TableRow[]): PackedBlockTables {
  const types: Record<string, 'b' | 'i' | 's'> = {};
  const noteType = (key: string, type: 'byte' | 'int' | 'string'): void => {
    const code = TYPE_CODES[type];
    if (types[key] !== undefined && types[key] !== code) {
      throw new Error(`the Bedrock state ${key} is stored as ${types[key]} and as ${code}`);
    }
    types[key] = code;
  };
  const layers = new Interned<PackedBlockTables['layers'][number]>();
  const properties = new Interned<PackedProperties>();
  const shapes = new Interned<PackedShape>();
  const packedBlocks: PackedBlockTables['blocks'] = [];
  let at = 0;
  for (const id of Object.keys(blocks).sort()) {
    const [allowed, defaults] = blocks[id] as BlockList[string];
    const keys = Object.keys(allowed).sort();
    const states = statesOf(allowed);
    const own = rows.slice(at, at + states.length);
    at += states.length;
    if (
      own.length !== states.length ||
      own.some((row) => parseState(row.java).name !== PREFIX + id)
    ) {
      throw new Error(`the rows do not hold every state of ${id} in order`);
    }
    const sizes = keys.map((key) => (allowed[key] as string[]).length);
    const rule = (values: Scalar[]): PackedRule => ruleOf(values, sizes);

    const stateKeys = new Set<string>();
    for (const { bedrock } of own) {
      for (const block of [bedrock, bedrock.layer2]) {
        for (const [key, type] of block?.states ?? []) noteType(key, type);
      }
      for (const [key] of bedrock.states) stateKeys.add(key);
    }
    const stateRules: PackedShape[1] = [...stateKeys]
      .sort()
      .map((key) => [
        key,
        rule(own.map(({ bedrock }) => bedrock.states.find(([name]) => name === key)?.[2] ?? null)),
      ]);
    const layerRule = rule(
      own.map(({ bedrock }) =>
        bedrock.layer2 === undefined
          ? null
          : layers.add([
              bare(bedrock.layer2.name),
              bedrock.layer2.states.map(([key, , value]) => [key, value]),
            ]),
      ),
    );

    const backs = own.map(({ back }) => {
      const parsed = parseState(back);
      const entry = blocks[bare(parsed.name)];
      if (entry === undefined) throw new Error(`${back} came back and is no block of the target`);
      return { name: bare(parsed.name), properties: { ...entry[1], ...parsed.properties } };
    });
    const backKeys = new Set(keys);
    for (const { properties: found } of backs)
      for (const key of Object.keys(found)) backKeys.add(key);
    const backRules: PackedShape[3] = [];
    for (const key of [...backKeys].sort()) {
      const values = backs.map(({ properties: found }) => found[key] ?? null);
      if (
        keys.includes(key) &&
        values.every((value, i) => value === (states[i] as Record<string, string>)[key])
      ) {
        continue;
      }
      backRules.push([key, rule(values)]);
    }

    const names = own.map(({ bedrock }) => bare(bedrock.name));
    const backNames = backs.map(({ name }) => name);
    packedBlocks.push([
      id,
      shapes.add([
        properties.add(
          keys.map((key) => [
            key,
            allowed[key] as string[],
            (allowed[key] as string[]).indexOf(defaults[key] as string),
          ]),
        ),
        stateRules,
        layerRule,
        backRules,
      ]),
      names.every((name) => name === id) ? 0 : rule(names),
      backNames.every((name) => name === id) ? 0 : rule(backNames),
    ]);
  }
  if (at !== rows.length) throw new Error(`${rows.length - at} rows belong to no block`);
  return {
    types: Object.fromEntries(Object.entries(types).sort(([a], [b]) => (a < b ? -1 : 1))),
    layers: layers.items,
    properties: properties.items,
    shapes: shapes.items,
    blocks: packedBlocks,
  };
}

/** One row an item of the target, sorted by the Java item. */
export interface ItemTableRow {
  /** The namespaced Java item. */
  java: string;
  /** The Bedrock item it became; `null` when the slot reached Bedrock empty. */
  bedrock: BedrockItem | null;
  /** The namespaced Java item that came back; `minecraft:air` when the slot came back empty. */
  back: string;
}

/**
 * Packs the item rows of a target; `rows` holds every item of the pass, sorted. The items that
 * are blocks of `blocks` are said by run lengths over the block names, the others by name.
 */
export function packItems(blocks: BlockList, rows: readonly ItemTableRow[]): PackedItemTables {
  const names = rows.map((row) => bare(row.java));
  if (names.some((name, i) => i > 0 && (names[i - 1] as string) >= name)) {
    throw new Error('the item rows are not sorted, or name an item twice');
  }
  const items = new Set(names);
  const blockNames = Object.keys(blocks).sort();
  const blockItems: number[] = [];
  let wanted = true;
  let run = 0;
  for (const name of blockNames) {
    if (items.has(name) === wanted) run += 1;
    else {
      blockItems.push(run);
      wanted = !wanted;
      run = 1;
    }
  }
  blockItems.push(run);
  const changed: PackedItemChange[] = [];
  for (const row of rows) {
    const own = row.java;
    const bedrock =
      row.bedrock === null ? null : row.bedrock.name === own ? 0 : bare(row.bedrock.name);
    const back =
      row.back === own
        ? 0
        : row.bedrock !== null && row.back === row.bedrock.name
          ? 1
          : bare(row.back);
    const data = row.bedrock?.data ?? 0;
    if (bedrock !== 0 || data !== 0 || back !== 0) changed.push([bare(own), bedrock, data, back]);
  }
  return {
    items: names.filter((name) => blocks[name] === undefined).join(' '),
    blockItems,
    changed,
  };
}

/** The deflated JSON of the packed tables, as base64. */
export function deflatedBase64(packed: PackedBlockTables | PackedItemTables): string {
  return deflateRawSync(Buffer.from(JSON.stringify(packed), 'utf8'), { level: 9 }).toString(
    'base64',
  );
}

/** The text of a target's `measured.generated.ts`; `mcVersion` names the target's game. */
export function tablesModule(
  id: string,
  mcVersion: string,
  note: string,
  packed: PackedBlockTables,
): string {
  return generatedModule(
    [
      `The block tables of ${id} (Minecraft ${mcVersion}) between its Java states and the paired`,
      `Bedrock version's, ${note}`,
      'Packed (`PackedBlockTables` of `unpack.ts`), deflated and written as base64. Generated by',
      '`node tools/measure-bedrock-blocks/index.ts`; never edit it by hand.',
    ],
    'MEASURED',
    packed,
  );
}

/** The text of a target's `items.generated.ts`; `mcVersion` names the target's game. */
export function itemsModule(
  id: string,
  mcVersion: string,
  note: string,
  packed: PackedItemTables,
): string {
  return generatedModule(
    [
      `The item tables of ${id} (Minecraft ${mcVersion}) between its Java items and the paired`,
      `Bedrock version's, ${note}`,
      'Packed (`PackedItemTables` of `items-unpack.ts`, read with the block tables of',
      '`measured.generated.ts`), deflated and written as base64. Generated by',
      '`node tools/measure-bedrock-blocks/index.ts`; never edit it by hand.',
    ],
    'ITEMS',
    packed,
  );
}

function generatedModule(
  sentences: readonly string[],
  constant: string,
  packed: PackedBlockTables | PackedItemTables,
): string {
  const words = sentences
    .join(' ')
    // A code span (`...`) is one word, so a line never breaks inside it.
    .match(/[^\s`]*`[^`]*`\S*|\S+/g) as string[];
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.length - 1;
    if (last >= 0 && `${lines[last]} ${word}`.length <= 93) lines[last] = `${lines[last]} ${word}`;
    else lines.push(word);
  }
  return [
    '/**',
    ...lines.map((line) => ` * ${line}`),
    ' */',
    `export const ${constant} =`,
    `  '${deflatedBase64(packed)}';`,
    '',
  ].join('\n');
}
