/**
 * Unpacks the measured block tables (ADR 0146 A8) from the form `tools/measure-bedrock-blocks`
 * writes into `measured.generated.ts`. The same file in both built-in targets, as a target
 * may not import another.
 *
 * The packed form is coded by rule, not by state. A block's states are every combination of
 * its properties (the properties sorted by name, each property's values in the game's order,
 * the last property changing fastest), and each thing the tables say of a state (the Bedrock
 * name, each Bedrock state value, the second layer, the Java block that came back and each of
 * its properties) is a {@link PackedRule} over the fewest properties that decide it. Blocks
 * of one shape (every stairs, every wall) share their rules.
 */
import type { BedrockBlockState } from '@msm/plugin-api';

type Scalar = string | number | null;

/**
 * One value for every state of a block: a single value when it is the same for all, else
 * `[mask, ...values]`, where bit `i` of `mask` is set when the block's property `i` decides
 * and `values` holds one answer a combination of those properties' values, in the states'
 * order.
 */
export type PackedRule = Scalar | [mask: number, ...values: Scalar[]];

/** A block's properties, sorted by name: each with its values and the default's index. */
export type PackedProperties = [key: string, values: string[], defaultIndex: number][];

/** The rules blocks of one shape share. */
export type PackedShape = [
  /** Index into {@link PackedBlockTables.properties}. */
  properties: number,
  /** The Bedrock state's values, sorted by key; `null` where a state lacks the key. */
  states: [key: string, rule: PackedRule][],
  /** Index into {@link PackedBlockTables.layers}, or `null` without a second layer. */
  layer: PackedRule,
  /**
   * The properties of the Java state that came back, where they are not the state's own
   * value of the same name; `null` where what came back has no such property.
   */
  back: [key: string, rule: PackedRule][],
];

export interface PackedBlockTables {
  /** The stored type of each Bedrock state key: `b` a byte, `i` an int, `s` a string. */
  types: Record<string, 'b' | 'i' | 's'>;
  /** The second-layer blocks: a name without its namespace and its states. */
  layers: [name: string, states: [key: string, value: string | number][]][];
  properties: PackedProperties[];
  shapes: PackedShape[];
  /**
   * The Java blocks, sorted by name, names without their namespace: the block's shape, the
   * Bedrock name and the name of the Java block that came back (`0` for the block's own).
   */
  blocks: [name: string, shape: number, bedrock: PackedRule | 0, back: PackedRule | 0][];
}

export interface UnpackedBlockTables {
  toBedrock: Record<string, BedrockBlockState>;
  toJava: Record<string, string>;
  /** Every Java state to the Java state that came back for it: what `toJava` is chosen from. */
  back: Record<string, string>;
}

const NAMESPACE = 'minecraft:';
const TYPES = { b: 'byte', i: 'int', s: 'string' } as const;

/** A Bedrock state's key in the tables: the name, then its states as `key=value`. */
export function bedrockStateKey(block: Pick<BedrockBlockState, 'name' | 'states'>): string {
  if (block.states.length === 0) return block.name;
  return `${block.name}[${block.states.map(([key, , value]) => `${key}=${value}`).join(',')}]`;
}

/**
 * The key of {@link UnpackedBlockTables.toJava} for a Bedrock block: its state's key, and
 * after a `+` the key of the block in the second layer when there is one.
 */
export function bedrockTableKey(block: BedrockBlockState): string {
  const first = bedrockStateKey(block);
  return block.layer2 === undefined ? first : `${first}+${bedrockStateKey(block.layer2)}`;
}

/** How many properties of a Java state in the facts' form are off their defaults. */
function offDefault(state: string): number {
  let count = 0;
  for (let at = state.indexOf('='); at >= 0; at = state.indexOf('=', at + 1)) count += 1;
  return count;
}

function ruleAt(
  rule: PackedRule | 0,
  digits: readonly number[],
  sizes: readonly number[],
): Scalar | 0 {
  if (!Array.isArray(rule)) return rule;
  const mask = rule[0];
  let index = 0;
  for (let i = 0; i < sizes.length; i += 1) {
    if ((mask & (1 << i)) !== 0) index = index * (sizes[i] as number) + (digits[i] as number);
  }
  return rule[index + 1] as Scalar;
}

/**
 * The tables of a packed measurement. Where several Java states share a Bedrock state and
 * came back differently (a block entity decided), `toJava` holds the answer with the fewest
 * properties off their defaults, the first in the blocks' order among equals.
 */
export function unpackBlockTables(packed: PackedBlockTables): UnpackedBlockTables {
  const toBedrock: Record<string, BedrockBlockState> = {};
  const toJava: Record<string, string> = {};
  const back: Record<string, string> = {};
  const layers = packed.layers.map(([name, states]) => ({
    name: NAMESPACE + name,
    states: states.map(
      ([key, value]) => [key, TYPES[packed.types[key] as 'b' | 'i' | 's'], value] as const,
    ),
  }));
  const defaults = new Map<string, Map<string, string>>();
  for (const [name, shape] of packed.blocks) {
    const properties = packed.properties[
      (packed.shapes[shape] as PackedShape)[0]
    ] as PackedProperties;
    defaults.set(
      name,
      new Map(properties.map(([key, values, index]) => [key, values[index] as string])),
    );
  }
  /** A Java state in the facts' form: sorted properties, the ones at the default left out. */
  const javaState = (name: string, properties: readonly (readonly [string, string])[]): string => {
    const usual = defaults.get(name);
    const kept = properties.filter(([key, value]) => usual?.get(key) !== value);
    if (kept.length === 0) return NAMESPACE + name;
    return `${NAMESPACE}${name}[${kept.map(([key, value]) => `${key}=${value}`).join(',')}]`;
  };
  const seen = new Map<string, BedrockBlockState>();
  for (const [name, shapeIndex, bedrockName, backName] of packed.blocks) {
    const [propertiesIndex, stateRules, layerRule, backRules] = packed.shapes[
      shapeIndex
    ] as PackedShape;
    const properties = packed.properties[propertiesIndex] as PackedProperties;
    const sizes = properties.map(([, values]) => values.length);
    const count = sizes.reduce((product, size) => product * size, 1);
    const digits = sizes.map(() => 0);
    const backKeys = [
      ...new Set([...properties.map(([key]) => key), ...backRules.map(([key]) => key)]),
    ].sort();
    const backRule = new Map(backRules);
    const own = new Map(properties.map(([key], i) => [key, i]));
    for (let state = 0; state < count; state += 1) {
      let rest = state;
      for (let i = sizes.length - 1; i >= 0; i -= 1) {
        digits[i] = rest % (sizes[i] as number);
        rest = Math.floor(rest / (sizes[i] as number));
      }
      const valueAt = (i: number): string =>
        (properties[i] as PackedProperties[number])[1][digits[i] as number] as string;
      const java = javaState(
        name,
        properties.map(([key], i) => [key, valueAt(i)] as const),
      );

      const named = ruleAt(bedrockName, digits, sizes);
      const states: [string, 'byte' | 'int' | 'string', string | number][] = [];
      for (const [key, rule] of stateRules) {
        const value = ruleAt(rule, digits, sizes);
        if (value !== null) states.push([key, TYPES[packed.types[key] as 'b' | 'i' | 's'], value]);
      }
      const layer = ruleAt(layerRule, digits, sizes);
      let bedrock: BedrockBlockState = {
        name: NAMESPACE + (named === 0 ? name : (named as string)),
        states,
        ...(layer === null ? {} : { layer2: layers[layer as number] as (typeof layers)[number] }),
      };
      const key = bedrockTableKey(bedrock);
      const shared = seen.get(key);
      if (shared === undefined) seen.set(key, bedrock);
      else bedrock = shared;
      toBedrock[java] = bedrock;

      const backBlock = ruleAt(backName, digits, sizes);
      const backProperties: [string, string][] = [];
      for (const backKey of backKeys) {
        const rule = backRule.get(backKey);
        const value =
          rule === undefined ? valueAt(own.get(backKey) as number) : ruleAt(rule, digits, sizes);
        if (value !== null) backProperties.push([backKey, value as string]);
      }
      const came = javaState(backBlock === 0 ? name : (backBlock as string), backProperties);
      back[java] = came;
      const chosen = toJava[key];
      if (chosen === undefined || offDefault(came) < offDefault(chosen)) toJava[key] = came;
    }
  }
  return { toBedrock, toJava, back };
}

/** Base64 of a raw deflate stream of JSON text, back to the packed tables. */
export async function inflatePacked(base64: string): Promise<PackedBlockTables> {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  const text = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(text).text()) as PackedBlockTables;
}
