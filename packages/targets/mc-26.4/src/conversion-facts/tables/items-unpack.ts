/**
 * Unpacks the measured item tables (ADR 0155 D7) from the form `tools/measure-bedrock-blocks`
 * writes into `items.generated.ts`. The same file in both built-in targets, as a target may not
 * import another.
 *
 * The packed form names the target's items through the block tables: every block of the
 * packed block tables that is also an item is said by run lengths over their sorted names, and
 * only the items that are no block are written out. An item is a stack of one without
 * components; it reaches Bedrock under its own name with data value 0 and comes back as
 * itself unless {@link PackedItemTables.changed} says otherwise.
 *
 * The local types here are the shape the plugin API is to take (B1302).
 */
import type { PackedBlockTables } from './unpack';

/**
 * One item whose Bedrock item or way back is not its own: the Java item, the Bedrock name
 * (`0` for the item's own, `null` when the slot reached Bedrock empty), the data value and
 * the Java item that came back (`0` for the item itself, `1` for the item of the Bedrock
 * name, `air` when the slot came back empty). Names are without their namespace.
 */
export type PackedItemChange = [
  java: string,
  bedrock: string | 0 | null,
  data: number,
  back: string | 0 | 1,
];

export interface PackedItemTables {
  /**
   * The items that are no block of the target, sorted, names without their namespace, each
   * after one space.
   */
  items: string;
  /**
   * Over the packed block tables' block names in their order: run lengths, alternately of
   * blocks that are items and of blocks that are not, starting with blocks that are.
   */
  blockItems: number[];
  /** The items whose Bedrock item or way back is not their own, sorted by the Java name. */
  changed: PackedItemChange[];
}

/** A Bedrock item: its namespaced name and its data value. */
export interface BedrockItem {
  name: string;
  data: number;
}

export interface UnpackedItemTables {
  /** Every Java item of the target that reaches Bedrock, to the Bedrock item it becomes. */
  toBedrock: Record<string, BedrockItem>;
  /**
   * Every Bedrock item the target's items become, by {@link bedrockItemKey}, to the Java item
   * that came back for it: a measured table, not the first turned round.
   */
  toJava: Record<string, string>;
  /** Every Java item to the Java item that came back for it (`minecraft:air` for none). */
  back: Record<string, string>;
  /** The Java items that reach Bedrock as an empty slot, sorted. */
  notCarried: string[];
}

const NAMESPACE = 'minecraft:';

/** A Bedrock item's key in the tables: the name, and `:` and the data value when it is not 0. */
export function bedrockItemKey(item: BedrockItem): string {
  return item.data === 0 ? item.name : `${item.name}:${item.data}`;
}

/** The target's items, namespaced and sorted, from the item tables and the block tables. */
export function itemNames(items: PackedItemTables, blocks: PackedBlockTables): string[] {
  const names = items.items === '' ? [] : items.items.split(' ');
  let at = 0;
  for (const [i, run] of items.blockItems.entries()) {
    if (i % 2 === 0) for (const [name] of blocks.blocks.slice(at, at + run)) names.push(name);
    at += run;
  }
  if (at !== blocks.blocks.length) throw new Error('the item tables do not fit the block tables');
  return names.sort().map((name) => NAMESPACE + name);
}

/**
 * The tables of a packed measurement. Where several Java items become one Bedrock item and came
 * back differently, `toJava` holds the item itself when it is one of them, else the first in
 * the items' order.
 */
export function unpackItemTables(
  items: PackedItemTables,
  blocks: PackedBlockTables,
): UnpackedItemTables {
  const changed = new Map(items.changed.map((change) => [NAMESPACE + change[0], change]));
  const toBedrock: Record<string, BedrockItem> = {};
  const toJava: Record<string, string> = {};
  const back: Record<string, string> = {};
  const notCarried: string[] = [];
  for (const java of itemNames(items, blocks)) {
    const change = changed.get(java);
    const named = change === undefined ? 0 : change[1];
    const backCode = change === undefined ? 0 : change[3];
    const came =
      backCode === 0 || (backCode === 1 && (named === 0 || named === null))
        ? java
        : NAMESPACE + (backCode === 1 ? named : backCode);
    back[java] = came;
    if (named === null) {
      notCarried.push(java);
      continue;
    }
    const item = { name: named === 0 ? java : NAMESPACE + named, data: change?.[2] ?? 0 };
    toBedrock[java] = item;
    const key = bedrockItemKey(item);
    if (toJava[key] === undefined || came === java) toJava[key] = came;
  }
  return { toBedrock, toJava, back, notCarried };
}

/** Base64 of a raw deflate stream of JSON text, back to the packed item tables. */
export async function inflatePackedItems(base64: string): Promise<PackedItemTables> {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  const text = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(text).text()) as PackedItemTables;
}
